import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Activity, ArrowDown, ArrowUp, CheckCircle2, Dumbbell, Pause, Play, Plus, SkipForward, Trash2 } from 'lucide-react';
import { db, type CardioIntervalLog, type CardioSession, type CombinedSession, type WorkoutExerciseLog, type WorkoutSession } from '../../database/db';

type Block = NonNullable<CombinedSession['plannedBlocks']>[number];
const fmt = (n: number) => `${Math.floor(Math.max(0, n) / 60)}:${String(Math.max(0, n) % 60).padStart(2, '0')}`;

export default function CombinedRunnerPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const session = useLiveQuery(() => id ? db.combinedSessions.get(id) : undefined, [id]);
  const strength = useLiveQuery<WorkoutSession[]>(() => id ? db.sessions.where('combinedSessionId').equals(id).toArray() : Promise.resolve([] as WorkoutSession[]), [id]) ?? [];
  const cardio = useLiveQuery<CardioSession[]>(() => id ? db.cardioSessions.where('combinedSessionId').equals(id).toArray() : Promise.resolve([] as CardioSession[]), [id]) ?? [];
  const groups = useLiveQuery(() => db.groups.toArray(), []) ?? [];
  const routines = useLiveQuery(() => db.cardioRoutines.toArray(), []) ?? [];
  const [kind, setKind] = useState<'strength' | 'cardio'>('strength');
  const [choice, setChoice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const blocks = session?.plannedBlocks ?? [];
  const index = session?.currentBlockIndex ?? 0;
  const block = blocks[index];
  const childId = session?.blockIds[index];
  const activeStrength = strength.find(s => s.id === childId);
  const activeCardio = cardio.find(s => s.id === childId);
  const choices = kind === 'strength' ? groups : routines;

  // Pausa el cardio al salir de esta pantalla; al volver, el tiempo sigue guardado.
  useEffect(() => {
    const activeId = activeCardio?.id;
    return () => { if (activeId) void db.cardioSessions.update(activeId, { isPaused: true }); };
  }, [activeCardio?.id]);

  useEffect(() => {
    if (!activeCardio || activeCardio.status !== 'in_progress' || activeCardio.isPaused || busy) return;
    const timer = window.setInterval(async () => {
      const current = await db.cardioSessions.get(activeCardio.id);
      if (!current || current.status !== 'in_progress' || current.isPaused) return;
      const i = current.currentIntervalIndex ?? 0;
      const left = Math.max(0, (current.currentIntervalRemainingSeconds ?? current.intervalLogs[i]?.durationSeconds ?? 0) - 1);
      const logs = current.intervalLogs.map((log, j) => j === i ? { ...log, elapsedSeconds: Math.min(log.durationSeconds, log.durationSeconds - left) } : log);
      if (left > 0) await db.cardioSessions.update(current.id, { intervalLogs: logs, currentIntervalRemainingSeconds: left });
      else if (i + 1 < logs.length) {
        logs[i].finishedAt = new Date().toISOString();
        logs[i + 1].startedAt = new Date().toISOString();
        await db.cardioSessions.update(current.id, { intervalLogs: logs, currentIntervalIndex: i + 1, currentIntervalRemainingSeconds: logs[i + 1].durationSeconds });
      } else await completeCardio(current, logs);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCardio?.id, activeCardio?.isPaused, activeCardio?.status, busy]);

  async function completeCardio(current: CardioSession, logs = current.intervalLogs) {
    const durationSeconds = logs.reduce((sum, log) => sum + log.elapsedSeconds, 0);
    const distanceKm = logs.reduce((sum, log) => sum + log.speedKmh * log.elapsedSeconds / 3600, 0);
    const used = logs.filter(x => x.elapsedSeconds > 0);
    await db.transaction('rw', db.cardioSessions, db.combinedSessions, async () => {
      await db.cardioSessions.update(current.id, {
        status: 'completed', finishedAt: new Date().toISOString(), isPaused: true, intervalLogs: logs,
        durationSeconds, distanceKm, averageSpeedKmh: durationSeconds ? distanceKm * 3600 / durationSeconds : 0,
        maxSpeedKmh: used.length ? Math.max(...used.map(x => x.speedKmh)) : 0,
        maxInclinePercent: used.length ? Math.max(...used.map(x => x.inclinePercent)) : 0
      });
      if (session) await db.combinedSessions.update(session.id, { currentBlockIndex: index + 1 });
    });
  }

  async function startBlock() {
    if (!session || !block || busy) return;
    setBusy(true); setError('');
    try {
      const now = new Date().toISOString();
      if (block.type === 'strength') {
        const members = await db.groupExercises.where('groupId').equals(block.id).toArray();
        const exercises = await db.exercises.bulkGet(members.map(x => x.exerciseId));
        const newId = crypto.randomUUID();
        const logs: WorkoutExerciseLog[] = members.flatMap((member, position) => {
          const exercise = exercises[position];
          if (!exercise) return [];
          const configuration = structuredClone(member.configuration);
          return [{ id: crypto.randomUUID(), sessionId: newId, exerciseId: exercise.id, exerciseName: exercise.name, muscleGroup: exercise.muscleGroup, equipment: exercise.equipment, image: exercise.image, configuration, status: 'pending' as const, position,
            setProgress: Array.from({ length: configuration.seriesCount }, (_, j) => ({ weightKg: configuration.initialWeights[j] ?? 0, completed: false, completedReps: [], ladderBlockIndex: 0 })) }];
        });
        if (!logs.length) { setError('El grupo no tiene ejercicios disponibles.'); return; }
        await db.transaction('rw', db.sessions, db.workoutLogs, db.combinedSessions, async () => {
          await db.sessions.add({ id: newId, groupId: block.id, groupName: block.name, startedAt: now, status: 'in_progress', notes: '', combinedSessionId: session.id });
          await db.workoutLogs.bulkAdd(logs);
          const ids = [...session.blockIds]; ids[index] = newId;
          await db.combinedSessions.update(session.id, { blockIds: ids });
        });
        navigate(`/entrenamiento/${newId}`);
      } else {
        const routine = await db.cardioRoutines.get(block.id);
        if (!routine?.intervals.length) { setError('La rutina de cardio ya no existe o no tiene intervalos.'); return; }
        const newId = crypto.randomUUID();
        const logs: CardioIntervalLog[] = routine.intervals.map((x, position) => ({ ...x, position, startedAt: position === 0 ? now : '', elapsedSeconds: 0 }));
        await db.transaction('rw', db.cardioSessions, db.combinedSessions, async () => {
          await db.cardioSessions.add({ id: newId, routineId: routine.id, routineName: routine.name, startedAt: now, status: 'in_progress', intervalLogs: logs, durationSeconds: 0, distanceKm: 0, averageSpeedKmh: 0, maxSpeedKmh: 0, maxInclinePercent: 0, currentIntervalIndex: 0, currentIntervalRemainingSeconds: logs[0].durationSeconds, isPaused: true, combinedSessionId: session.id });
          const ids = [...session.blockIds]; ids[index] = newId;
          await db.combinedSessions.update(session.id, { blockIds: ids });
        });
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'No se ha podido iniciar el bloque.'); }
    finally { setBusy(false); }
  }

  async function advanceStrength() {
    if (!session || !activeStrength || activeStrength.status !== 'completed') return;
    await db.combinedSessions.update(session.id, { currentBlockIndex: index + 1 });
  }
  async function addBlock() {
    if (!session || !choice) return;
    const selected = choices.find(x => x.id === choice);
    if (!selected) return;
    const updated: Block[] = [...blocks, { id: selected.id, type: kind, name: selected.name }];
    await db.combinedSessions.update(session.id, { plannedBlocks: updated, blockIds: [...session.blockIds, ''] });
    setChoice('');
  }
  // El bloque actual también se puede reorganizar o quitar mientras no se haya iniciado.
  // En cuanto tiene una sesión hija asociada, queda bloqueado junto con los anteriores.
  const firstEditableIndex = childId ? index + 1 : index;

  async function moveBlock(i: number, direction: -1 | 1) {
    const target = i + direction;
    if (!session || i < firstEditableIndex || target < firstEditableIndex || target >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[target]] = [next[target], next[i]];
    const ids = [...session.blockIds];
    [ids[i], ids[target]] = [ids[target], ids[i]];
    await db.combinedSessions.update(session.id, { plannedBlocks: next, blockIds: ids });
  }
  async function removeBlock(i: number) {
    if (!session || i < firstEditableIndex || session.blockIds[i]) return;
    const nextBlocks = blocks.filter((_, j) => i !== j);
    const nextIds = session.blockIds.filter((_, j) => i !== j);
    const nextIndex = i < index ? Math.max(0, index - 1) : index;
    await db.combinedSessions.update(session.id, {
      plannedBlocks: nextBlocks,
      blockIds: nextIds,
      currentBlockIndex: nextIndex
    });
  }
  async function finishCombined() {
    if (!session || index < blocks.length) return;
    await db.combinedSessions.update(session.id, { status: 'completed', finishedAt: new Date().toISOString() });
    navigate('/calendario');
  }
  if (!session) return <div className="page"><h1>Sesión no encontrada</h1><Link to="/combinados">Volver a combinados</Link></div>;
  return <div className="page combined-page">
    <div className="page-heading"><div><p className="eyebrow">SESIÓN COMBINADA EN CURSO</p><h1>{session.name}</h1><p className="muted">Bloque {Math.min(index + 1, blocks.length)} de {blocks.length} · Tu progreso se guarda en este dispositivo.</p></div></div>
    <section className="combined-section">
      <h2>Secuencia del entrenamiento</h2>
      <ol className="combined-block-list">{blocks.map((b, i) => <li className="combined-block-card" key={`${b.type}-${b.id}-${i}`}>
        <span className="combined-block-number">{i + 1}</span><div className={`combined-block-icon ${b.type}`} >{b.type === 'strength' ? <Dumbbell size={18}/> : <Activity size={18}/>}</div>
        <div className="combined-block-info"><strong>{b.name}</strong><span>{i < index ? 'Completado' : i === index ? 'Bloque actual' : 'Pendiente'} · {b.type === 'strength' ? 'Fuerza' : 'Cardio'}</span></div>
        {i >= firstEditableIndex && <div className="combined-block-actions"><button className="icon-button" disabled={i === firstEditableIndex} onClick={() => void moveBlock(i, -1)} aria-label="Subir"><ArrowUp size={16}/></button><button className="icon-button" disabled={i === blocks.length - 1} onClick={() => void moveBlock(i, 1)} aria-label="Bajar"><ArrowDown size={16}/></button><button className="icon-button danger" disabled={Boolean(session.blockIds[i])} onClick={() => void removeBlock(i)} aria-label="Quitar"><Trash2 size={16}/></button></div>}
      </li>)}</ol>
      {index >= blocks.length ? <div className="combined-empty"><CheckCircle2 size={32}/><h3>Todos los bloques completados</h3><button className="primary-button" onClick={() => void finishCombined()}>Finalizar combinado</button></div> : <div className="combined-form-card">
        <h3>{block?.name}</h3>
        {!childId && <button className="primary-button" disabled={busy} onClick={() => void startBlock()}><Play size={17}/> Iniciar bloque de {block.type === 'strength' ? 'fuerza' : 'cardio'}</button>}
        {activeStrength?.status === 'in_progress' && <Link className="primary-button" to={`/entrenamiento/${activeStrength.id}`}>Continuar fuerza</Link>}
        {activeStrength?.status === 'completed' && <button className="primary-button" onClick={() => void advanceStrength()}><SkipForward size={17}/> Siguiente bloque</button>}
        {activeCardio?.status === 'in_progress' && <div style={{ display: 'grid', gap: 14, marginTop: 16 }}>
          <div className="stat-grid"><div className="stat-card"><small>TIEMPO RESTANTE</small><strong>{fmt(activeCardio.currentIntervalRemainingSeconds ?? 0)}</strong></div><div className="stat-card"><small>TRAMO</small><strong>{(activeCardio.currentIntervalIndex ?? 0) + 1}/{activeCardio.intervalLogs.length}</strong></div><div className="stat-card"><small>VELOCIDAD · INCLINACIÓN</small><strong>{activeCardio.intervalLogs[activeCardio.currentIntervalIndex ?? 0]?.speedKmh ?? 0} km/h · {activeCardio.intervalLogs[activeCardio.currentIntervalIndex ?? 0]?.inclinePercent ?? 0}%</strong></div></div>
          <div className="combined-save-row"><button className="primary-button" onClick={() => void db.cardioSessions.update(activeCardio.id, { isPaused: !activeCardio.isPaused })}>{activeCardio.isPaused ? <Play size={17}/> : <Pause size={17}/>} {activeCardio.isPaused ? 'Continuar' : 'Pausar'}</button><button className="secondary-button" onClick={() => void completeCardio(activeCardio)}><CheckCircle2 size={17}/> Terminar bloque</button></div>
          <p className="muted">Ajusta manualmente la cinta. Al salir de esta pantalla, el temporizador se pausa para evitar perder intervalos.</p>
        </div>}
      </div>}
      {error && <p role="alert" className="combined-feedback">{error}</p>}
    </section>
    {session.status === 'in_progress' && <section className="combined-section"><div className="combined-section-heading"><div className="combined-heading-icon"><Plus size={19}/></div><div><h2>Añadir otro bloque</h2><p>Puedes incorporar grupos o rutinas durante el entrenamiento.</p></div></div>
      <div className="combined-picker-grid"><select className="combined-input" value={kind} onChange={e => { setKind(e.target.value as 'strength' | 'cardio'); setChoice(''); }}><option value="strength">Fuerza</option><option value="cardio">Cardio</option></select><select className="combined-input" value={choice} onChange={e => setChoice(e.target.value)}><option value="">Elige un bloque...</option>{choices.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
      <button className="primary-button" disabled={!choice} onClick={() => void addBlock()}><Plus size={17}/> Añadir al final</button>
    </section>}
    <Link className="secondary-button" to="/inicio">Salir (sesión guardada)</Link>
  </div>;
}
