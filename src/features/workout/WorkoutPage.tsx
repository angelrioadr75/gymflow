import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type WorkoutExerciseLog, type WorkoutSetProgress, type AppPreferences } from '../../database/db';
import { fromKg, toKg } from '../../utils/weight';
import { Check, CheckCircle2, Clock3, Dumbbell, SkipForward, Timer, Trophy } from 'lucide-react';

function formatClock(totalSeconds: number) {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function WorkoutPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const session = useLiveQuery(() => sessionId ? db.sessions.get(sessionId) : undefined, [sessionId]);
  const preferences = useLiveQuery(async () => await db.settings.get('preferences') as AppPreferences | undefined, []);
  const weightUnit = preferences?.weightUnit ?? 'kg';
  const logs = useLiveQuery(
    () => sessionId ? db.workoutLogs.where('sessionId').equals(sessionId).sortBy('position') : Promise.resolve([] as WorkoutExerciseLog[]),
    [sessionId]
  );

  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [timerEndAt, setTimerEndAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [timerLabel, setTimerLabel] = useState('Descanso');
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  const remaining = timerEndAt ? Math.max(0, Math.ceil((timerEndAt - now) / 1000)) : 0;

  useEffect(() => {
    if (timerEndAt && remaining <= 0) {
      setTimerEndAt(null);
    }
  }, [timerEndAt, remaining]);

  const selectedLog = logs?.find((item) => item.id === selectedLogId) ?? null;
  const selectedExerciseSets = selectedLog?.setProgress ?? [];
  const currentSetIndex = selectedExerciseSets.findIndex((item) => !item.completed);
  const currentSet = currentSetIndex >= 0 ? selectedExerciseSets[currentSetIndex] : null;
  const completedCount = (logs ?? []).filter((item) => item.status === 'completed').length;
  const totalCount = logs?.length ?? 0;
  const sessionElapsed = session ? Math.max(0, Math.floor((now - new Date(session.startedAt).getTime()) / 1000)) : 0;

  const nextLadderStep = selectedLog && currentSet && selectedLog.configuration.mode === 'ladder'
    ? selectedLog.configuration.ladderSteps[currentSet.ladderBlockIndex]
    : undefined;
  const expectedReps = selectedLog && currentSet && selectedLog.configuration.mode !== 'ladder'
    ? (selectedLog.configuration.mode === 'equal'
      ? selectedLog.configuration.repsPerSet[0] ?? 12
      : selectedLog.configuration.repsPerSet[currentSetIndex] ?? 12)
    : undefined;

  const isResting = timerEndAt !== null;

  function startTimer(seconds: number, label: string) {
    if (seconds <= 0) {
      setTimerEndAt(null);
      return;
    }
    setTimerLabel(label);
    setNow(Date.now());
    setTimerEndAt(Date.now() + seconds * 1000);
  }

  async function selectExercise(log: WorkoutExerciseLog) {
    if (log.status === 'completed') return;
    if (selectedLogId && selectedLogId !== log.id && selectedLog?.status !== 'completed') {
      const ok = window.confirm('El ejercicio actual no está marcado como terminado. ¿Quieres cambiar de ejercicio de todos modos?');
      if (!ok) return;
    }
    setTimerEndAt(null);
    setSelectedLogId(log.id);
    if (log.status === 'pending') {
      await db.workoutLogs.update(log.id, { status: 'in_progress', startedAt: new Date().toISOString() });
    }
  }

  async function updateSetProgress(next: WorkoutSetProgress[]) {
    if (!selectedLog) return;
    await db.workoutLogs.update(selectedLog.id, { setProgress: next });
  }

  async function updateCurrentWeight(value: number) {
    if (!selectedLog || currentSetIndex < 0) return;
    const next = selectedExerciseSets.map((set, index) => index === currentSetIndex ? { ...set, weightKg: toKg(value, weightUnit) } : set);
    await updateSetProgress(next);
  }

  async function completeNormalSet() {
    if (!selectedLog || !currentSet || currentSetIndex < 0) return;
    const next = selectedExerciseSets.map((set, index) => index === currentSetIndex
      ? { ...set, completed: true, completedAt: new Date().toISOString() }
      : set);
    await updateSetProgress(next);
    if (currentSetIndex < selectedExerciseSets.length - 1) {
      startTimer(selectedLog.configuration.restBetweenSetsSeconds, 'Descanso entre series');
    } else {
    }
  }

  async function completeLadderBlock() {
    if (!selectedLog || !currentSet || !nextLadderStep || currentSetIndex < 0) return;
    const nextBlockIndex = currentSet.ladderBlockIndex + 1;
    const ladderFinished = nextBlockIndex >= selectedLog.configuration.ladderSteps.length;
    const next = selectedExerciseSets.map((set, index) => index === currentSetIndex
      ? {
          ...set,
          completedReps: [...set.completedReps, nextLadderStep.reps],
          ladderBlockIndex: nextBlockIndex,
          completed: ladderFinished,
          completedAt: ladderFinished ? new Date().toISOString() : undefined
        }
      : set);
    await updateSetProgress(next);

    if (!ladderFinished) {
      startTimer(nextLadderStep.restAfterSeconds, 'Descanso entre bloques');
    } else if (currentSetIndex < selectedExerciseSets.length - 1) {
      startTimer(selectedLog.configuration.restBetweenSetsSeconds, 'Descanso entre series');
    } else {
    }
  }

  async function finishExercise() {
    if (!selectedLog) return;
    const allSetsDone = selectedLog.setProgress.every((set) => set.completed);
    if (!allSetsDone) {
      const ok = window.confirm('Todavía quedan series pendientes. ¿Quieres marcar igualmente este ejercicio como terminado?');
      if (!ok) return;
    }
    await db.workoutLogs.update(selectedLog.id, {
      status: 'completed',
      completedAt: new Date().toISOString()
    });
    setSelectedLogId(null);
    setTimerEndAt(null);
    const hasMoreExercises = (logs ?? []).some((item) => item.id !== selectedLog.id && item.status !== 'completed');
    if (hasMoreExercises) {
      startTimer(selectedLog.configuration.restBetweenExercisesSeconds, 'Descanso entre ejercicios');
    }
  }

  async function finishSession() {
    if (!session) return;
    await db.sessions.update(session.id, {
      status: 'completed',
      finishedAt: new Date().toISOString()
    });
    setShowFinishConfirm(false);
    navigate(session.combinedSessionId ? `/combinados/sesion/${session.combinedSessionId}` : '/inicio');
  }

  if (!sessionId) return <Navigate to="/inicio" replace />;
  if (session === undefined || logs === undefined) return <div className="page"><p className="muted">Cargando entrenamiento...</p></div>;
  if (!session) return <div className="page"><h1>Entrenamiento no encontrado</h1><Link to="/grupos">Volver a grupos</Link></div>;
  if (session.status !== 'in_progress') return <div className="page"><div className="workout-finished"><Trophy size={42}/><h1>Entrenamiento finalizado</h1><p>{session.groupName}</p><Link className="primary-button" to={session.combinedSessionId ? `/combinados/sesion/${session.combinedSessionId}` : "/inicio"}> {session.combinedSessionId ? "Volver al combinado" : "Volver al inicio"}</Link></div></div>;

  return (
    <div className="page workout-page">
      <div className="workout-topline">
        <div className="workout-session-meta"><span><Clock3 size={15}/> {formatClock(sessionElapsed)}</span><span>{completedCount}/{totalCount} ejercicios terminados</span></div>
      </div>

      <div className="workout-heading">
        <div><p className="eyebrow">ENTRENAMIENTO EN CURSO</p><h1>{session.groupName}</h1><p className="muted">Elige tú el ejercicio que quieres realizar. No hay un orden obligatorio.</p></div>
        <button className="finish-session-button" onClick={() => setShowFinishConfirm(true)}><CheckCircle2 size={17}/> Finalizar sesión</button>
      </div>

      <div className="workout-layout">
        <section className="workout-exercise-panel">
          <div className="workout-panel-title"><div><h2>Ejercicios de esta sesión</h2><p>Selecciona manualmente el siguiente ejercicio.</p></div><span>{completedCount} de {totalCount}</span></div>
          <div className="workout-exercise-list">
            {(logs ?? []).map((log) => (
              <button key={log.id} className={`workout-exercise-item ${selectedLogId === log.id ? 'selected' : ''} ${log.status === 'completed' ? 'done' : ''}`} onClick={() => void selectExercise(log)} disabled={log.status === 'completed' || isResting}>
                <span className="workout-list-thumb">{log.image ? <img src={log.image} alt=""/> : <Dumbbell size={19}/>}</span>
                <span className="workout-list-copy"><strong>{log.exerciseName}</strong><small>{log.muscleGroup} · {log.equipment}</small></span>
                {log.status === 'completed' ? <CheckCircle2 className="workout-done-icon" size={19}/> : selectedLogId === log.id ? <span className="workout-current-tag">En curso</span> : <span className="workout-pending-tag">Pendiente</span>}
              </button>
            ))}
          </div>
          {completedCount === totalCount && <div className="all-exercises-done"><CheckCircle2 size={18}/> Todos los ejercicios están marcados como terminados. Finaliza la sesión cuando quieras.</div>}
        </section>

        <section className="workout-main-panel">
          {!selectedLog ? (
            isResting ? (
              <div className="rest-panel rest-between-exercises">
                <div className="rest-icon"><Timer size={28}/></div><p className="eyebrow">{timerLabel.toUpperCase()}</p><div className="rest-clock">{formatClock(remaining)}</div><p>Cuando termine el descanso podrás elegir manualmente el siguiente ejercicio.</p>
                <button className="secondary-button" onClick={() => setTimerEndAt(null)}><SkipForward size={16}/> Saltar descanso</button>
              </div>
            ) : (
              <div className="workout-empty"><div className="empty-icon"><Dumbbell size={29}/></div><h2>¿Qué ejercicio vas a hacer?</h2><p>Selecciona uno de la lista. Cuando termines, márcalo como terminado y elige el siguiente.</p></div>
            )
          ) : (
            <>
              <div className="active-exercise-header">
                <div>{selectedLog.image ? <img src={selectedLog.image} alt={selectedLog.exerciseName}/> : <div className="active-exercise-placeholder"><Dumbbell size={28}/></div>}</div>
                <div><p className="eyebrow">EJERCICIO ACTUAL</p><h2>{selectedLog.exerciseName}</h2><span>{selectedLog.muscleGroup} · {selectedLog.equipment}</span></div>
              </div>

              {isResting ? (
                <div className="rest-panel">
                  <div className="rest-icon"><Timer size={28}/></div><p className="eyebrow">{timerLabel.toUpperCase()}</p><div className="rest-clock">{formatClock(remaining)}</div><p>Recupera y prepárate para continuar.</p>
                </div>
              ) : currentSet ? (
                <div className="current-set-panel">
                  <div className="set-progress-line"><span>SERIE {currentSetIndex + 1} DE {selectedLog.configuration.seriesCount}</span><span>{selectedLog.configuration.mode === 'ladder' ? `BLOQUE ${(currentSet.ladderBlockIndex + 1)} DE ${selectedLog.configuration.ladderSteps.length}` : 'SERIE NORMAL'}</span></div>
                  {selectedLog.configuration.mode === 'ladder' && nextLadderStep ? (
                    <>
                      <p className="next-action-label">AHORA HAZ</p><div className="target-reps">{nextLadderStep.reps}<small>repeticiones</small></div>
                      <p className="set-instruction">Completa este bloque y pulsa el botón para iniciar el descanso indicado.</p>
                    </>
                  ) : (
                    <>
                      <p className="next-action-label">AHORA HAZ</p><div className="target-reps">{expectedReps}<small>repeticiones</small></div>
                      <p className="set-instruction">Realiza las repeticiones indicadas y marca la serie como completada.</p>
                    </>
                  )}
                  <label className="weight-entry">Peso de esta serie ({weightUnit})<input type="number" min="0" max="1000" step="0.5" value={Number(fromKg(currentSet.weightKg, weightUnit).toFixed(2))} onChange={(e) => void updateCurrentWeight(Number(e.target.value))}/></label>
                  {selectedLog.configuration.mode === 'ladder'
                    ? <button className="primary-button complete-set-button" onClick={() => void completeLadderBlock()}><Check size={18}/> Bloque completado</button>
                    : <button className="primary-button complete-set-button" onClick={() => void completeNormalSet()}><Check size={18}/> Serie completada</button>}
                  {selectedLog.configuration.mode === 'ladder' && <div className="ladder-progress-summary">Bloques completados en esta serie: {currentSet.completedReps.length} de {selectedLog.configuration.ladderSteps.length}</div>}
                  <div className="set-progress-summary">{selectedExerciseSets.filter((set) => set.completed).length} de {selectedExerciseSets.length} series completadas</div>
                </div>
              ) : (
                <div className="exercise-ready-to-finish"><CheckCircle2 size={34}/><h3>Series completadas</h3><p>Has terminado todas las series de este ejercicio. Márcalo manualmente como terminado para elegir el siguiente.</p></div>
              )}

              <div className="exercise-finish-row">
                <button className="finish-exercise-button" onClick={() => void finishExercise()}><CheckCircle2 size={17}/> Terminar ejercicio</button>
              </div>
            </>
          )}
        </section>
      </div>

      {showFinishConfirm && <div className="modal-backdrop"><section className="exercise-modal small-modal" role="dialog" aria-modal="true">
        <div className="modal-heading"><div><p className="eyebrow">FIN DE ENTRENAMIENTO</p><h2>¿Finalizar la sesión?</h2></div></div>
        <p className="muted finish-confirm-copy">Se guardará la sesión con {completedCount} de {totalCount} ejercicios terminados. Esta acción no se realizará automáticamente.</p>
        <div className="modal-actions"><button className="secondary-button" onClick={() => setShowFinishConfirm(false)}>Seguir entrenando</button><button className="primary-button" onClick={() => void finishSession()}>Finalizar sesión</button></div>
      </section></div>}
    </div>
  );
}
