import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Activity, Copy, Pencil, Plus, Save, Trash2, Play, Pause, SkipForward, Square, Clock3, Route, Gauge, TrendingUp } from 'lucide-react';
import { db, type CardioInterval, type CardioRoutine, type CardioSession, type CardioIntervalLog } from '../../database/db';

const inputStyle: React.CSSProperties = { width: '100%', padding: '11px 12px', borderRadius: 10, border: '1px solid var(--border, #334155)', background: 'var(--surface, #111827)', color: 'inherit' };
const newInterval = (): CardioInterval => ({ id: crypto.randomUUID(), durationSeconds: 300, speedKmh: 5, inclinePercent: 0 });
const fmt = (seconds: number) => `${String(Math.floor(Math.max(0, seconds) / 60)).padStart(2, '0')}:${String(Math.max(0, seconds) % 60).padStart(2, '0')}`;
const distanceFor = (logs: CardioIntervalLog[]) => logs.reduce((sum, log) => sum + log.speedKmh * log.elapsedSeconds / 3600, 0);

export default function CardioPage() {
  const routines = useLiveQuery(() => db.cardioRoutines.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const sessions = useLiveQuery(() => db.cardioSessions.orderBy('startedAt').reverse().toArray(), []) ?? [];
  const activeFromDb = useLiveQuery(() => db.cardioSessions.where('status').equals('in_progress').first(), []);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [intervals, setIntervals] = useState<CardioInterval[]>([newInterval()]);
  const [error, setError] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [paused, setPaused] = useState(false);
  const [sessionBusy, setSessionBusy] = useState(false);
  // Evita que el efecto de fin de intervalo actúe mientras se inicializa o recupera una sesión.
  const [timerReady, setTimerReady] = useState(false);

  const activeSession = sessions.find((session) => session.id === activeId) ?? activeFromDb;
  const activeRoutine = activeSession?.routineId ? routines.find((item) => item.id === activeSession.routineId) : undefined;
  const currentIndex = activeSession?.currentIntervalIndex ?? 0;
  const currentInterval = activeSession?.intervalLogs[currentIndex];
  const nextInterval = activeSession && activeRoutine?.intervals[currentIndex + 1];

  useEffect(() => {
    if (!activeFromDb || activeId) return;
    // Primero recuperamos el índice y el tiempo guardados; solo después habilitamos el temporizador.
    setTimerReady(false);
    setActiveId(activeFromDb.id);
    setPaused(activeFromDb.isPaused ?? false);
    setSecondsLeft(Math.max(0, activeFromDb.currentIntervalRemainingSeconds ?? activeFromDb.intervalLogs[activeFromDb.currentIntervalIndex ?? 0]?.durationSeconds ?? 0));
    setTimerReady(true);
  }, [activeFromDb?.id, activeId]);

  useEffect(() => {
    if (!timerReady || !activeSession || paused || activeSession.status !== 'in_progress') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timerReady, activeSession?.id, paused, activeSession?.status]);

  useEffect(() => {
    if (!timerReady || !activeSession || paused || activeSession.status !== 'in_progress') return;
    const persist = async () => {
      const current = await db.cardioSessions.get(activeSession.id);
      if (!current || current.status !== 'in_progress') return;
      const index = current.currentIntervalIndex ?? 0;
      const logs = current.intervalLogs.map((log, i) => i === index ? { ...log, elapsedSeconds: Math.min(log.durationSeconds, Math.max(0, log.durationSeconds - secondsLeft)) } : log);
      await db.cardioSessions.update(current.id, { intervalLogs: logs, currentIntervalRemainingSeconds: secondsLeft });
    };
    void persist();
  }, [secondsLeft]);

  useEffect(() => {
    if (!timerReady || secondsLeft !== 0 || !activeSession || paused || activeSession.status !== 'in_progress' || sessionBusy) return;
    if (currentIndex + 1 < activeSession.intervalLogs.length) void advanceInterval();
    else void finishSession();
  }, [timerReady, secondsLeft, activeSession?.id, currentIndex, activeSession?.status, paused, sessionBusy]);

  function reset() { setEditingId(null); setName(''); setDescription(''); setIntervals([newInterval()]); setError(''); }
  function edit(routine: CardioRoutine) { setEditingId(routine.id); setName(routine.name); setDescription(routine.description); setIntervals(routine.intervals.map((item) => ({ ...item }))); setError(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function updateInterval(id: string, field: keyof Omit<CardioInterval, 'id'>, value: number) { setIntervals((items) => items.map((item) => item.id === id ? { ...item, [field]: value } : item)); }
  async function save() {
    if (!name.trim()) { setError('Escribe un nombre para la rutina.'); return; }
    if (!intervals.length || intervals.some((item) => !Number.isFinite(item.durationSeconds) || item.durationSeconds <= 0 || !Number.isFinite(item.speedKmh) || item.speedKmh < 0 || !Number.isFinite(item.inclinePercent) || item.inclinePercent < 0)) { setError('Revisa los intervalos: la duración debe ser mayor que cero y velocidad e inclinación no pueden ser negativas.'); return; }
    const now = new Date().toISOString();
    const existing = editingId ? await db.cardioRoutines.get(editingId) : undefined;
    await db.cardioRoutines.put({ id: editingId ?? crypto.randomUUID(), name: name.trim(), description: description.trim(), intervals, createdAt: existing?.createdAt ?? now, updatedAt: now });
    reset();
  }
  async function duplicate(routine: CardioRoutine) { const now = new Date().toISOString(); await db.cardioRoutines.add({ ...routine, id: crypto.randomUUID(), name: `${routine.name} (copia)`, intervals: routine.intervals.map((item) => ({ ...item, id: crypto.randomUUID() })), createdAt: now, updatedAt: now }); }
  async function remove(routine: CardioRoutine) { if (window.confirm(`¿Eliminar la rutina «${routine.name}»? Las sesiones ya realizadas no se borrarán.`)) await db.cardioRoutines.delete(routine.id); }

  async function startRoutine(routine: CardioRoutine) {
    if (activeSession) { window.alert('Ya hay un entrenamiento de cardio en curso. Termínalo antes de iniciar otro.'); return; }
    const now = new Date().toISOString();
    const logs: CardioIntervalLog[] = routine.intervals.map((item, position) => ({ ...item, position, startedAt: position === 0 ? now : '', elapsedSeconds: 0 }));
    const session: CardioSession = { id: crypto.randomUUID(), routineId: routine.id, routineName: routine.name, startedAt: now, status: 'in_progress', intervalLogs: logs, durationSeconds: 0, distanceKm: 0, averageSpeedKmh: 0, maxSpeedKmh: 0, maxInclinePercent: 0, currentIntervalIndex: 0, currentIntervalRemainingSeconds: routine.intervals[0].durationSeconds, isPaused: false };
    setTimerReady(false);
    await db.cardioSessions.add(session);
    setActiveId(session.id);
    setSecondsLeft(routine.intervals[0].durationSeconds);
    setPaused(false);
    setTimerReady(true);
  }

  async function advanceInterval() {
    if (!activeSession || sessionBusy) return;
    setSessionBusy(true);
    try {
      const next = currentIndex + 1;
      const nextItem = activeSession.intervalLogs[next];
      if (!nextItem) { await finishSession(); return; }
      const now = new Date().toISOString();
      const logs = activeSession.intervalLogs.map((log, i) => i === currentIndex ? { ...log, elapsedSeconds: Math.max(log.elapsedSeconds, log.durationSeconds - secondsLeft), finishedAt: now } : i === next ? { ...log, startedAt: now } : log);
      await db.cardioSessions.update(activeSession.id, { intervalLogs: logs, currentIntervalIndex: next, currentIntervalRemainingSeconds: nextItem.durationSeconds });
      setSecondsLeft(nextItem.durationSeconds);
    } finally { setSessionBusy(false); }
  }

  async function togglePause() {
    if (!activeSession) return;
    const nextPaused = !paused;
    await db.cardioSessions.update(activeSession.id, { isPaused: nextPaused, currentIntervalRemainingSeconds: secondsLeft });
    setPaused(nextPaused);
  }

  async function finishSession() {
    if (!activeSession || sessionBusy) return;
    setSessionBusy(true);
    try {
      const now = new Date().toISOString();
      const index = currentIndex;
      const logs = activeSession.intervalLogs.map((log, i) => i === index ? { ...log, elapsedSeconds: Math.max(log.elapsedSeconds, log.durationSeconds - secondsLeft), finishedAt: now } : log);
      const durationSeconds = logs.reduce((sum, log) => sum + log.elapsedSeconds, 0);
      const distanceKm = distanceFor(logs);
      const averageSpeedKmh = durationSeconds ? distanceKm * 3600 / durationSeconds : 0;
      const usedLogs = logs.filter((log) => log.elapsedSeconds > 0);
      const maxSpeedKmh = usedLogs.length ? Math.max(...usedLogs.map((log) => log.speedKmh)) : 0;
      const maxInclinePercent = usedLogs.length ? Math.max(...usedLogs.map((log) => log.inclinePercent)) : 0;
      await db.cardioSessions.update(activeSession.id, { intervalLogs: logs, finishedAt: now, status: 'completed', durationSeconds, distanceKm, averageSpeedKmh, maxSpeedKmh, maxInclinePercent, currentIntervalRemainingSeconds: secondsLeft, isPaused: true });
      setActiveId(null); setPaused(false); setSecondsLeft(0); setTimerReady(false);
    } finally { setSessionBusy(false); }
  }

  const completedSessions = useMemo(() => sessions.filter((item) => item.status === 'completed'), [sessions]);
  const totals = useMemo(() => ({ distance: completedSessions.reduce((sum, item) => sum + item.distanceKm, 0), seconds: completedSessions.reduce((sum, item) => sum + item.durationSeconds, 0) }), [completedSessions]);

  return <div className="page">
    <div className="page-heading"><div><p className="eyebrow">ENTRENAMIENTO CARDIOVASCULAR</p><h1>Cinta de correr</h1><p className="muted">Diseña rutinas, ejecuta intervalos y guarda tus entrenamientos.</p></div></div>

    {activeSession && <section className="settings-section" style={{ maxWidth: 850, borderColor: '#2788df' }}>
      <div className="settings-section-title"><div className="settings-section-icon"><Activity size={19}/></div><div><h2>Entrenamiento en curso</h2><p>{activeSession.routineName} · Ajusta la cinta manualmente siguiendo los intervalos.</p></div></div>
      {currentInterval ? <>
        <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))', margin: '18px 0' }}>
          <div className="stat-card"><small>TIEMPO RESTANTE</small><strong style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(secondsLeft)}</strong><small>Tramo {currentIndex + 1} de {activeSession.intervalLogs.length}</small></div>
          <div className="stat-card"><small>VELOCIDAD</small><strong>{currentInterval.speedKmh.toFixed(1)}</strong><small>km/h</small></div>
          <div className="stat-card"><small>INCLINACIÓN</small><strong>{currentInterval.inclinePercent.toFixed(1)}%</strong><small>Tramo actual</small></div>
        </div>
        {nextInterval && <p className="muted" style={{ marginBottom: 16 }}>Siguiente: {nextInterval.speedKmh} km/h · {nextInterval.inclinePercent}% · {fmt(nextInterval.durationSeconds)}</p>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="primary-button" onClick={() => void togglePause()}>{paused ? <Play size={16}/> : <Pause size={16}/>} {paused ? 'Reanudar' : 'Pausar'}</button>
          <button className="secondary-button" disabled={sessionBusy || currentIndex >= activeSession.intervalLogs.length - 1} onClick={() => void advanceInterval()}><SkipForward size={16}/> Saltar tramo</button>
          <button className="secondary-button" disabled={sessionBusy} onClick={() => { if (window.confirm('¿Finalizar y guardar este entrenamiento?')) void finishSession(); }}><Square size={15}/> Finalizar</button>
        </div>
      </> : <p className="muted">Preparando el intervalo…</p>}
    </section>}

    <section className="settings-section" style={{ maxWidth: 850 }}><div className="settings-section-title"><div className="settings-section-icon"><Activity size={19}/></div><div><h2>{editingId ? 'Editar rutina' : 'Crear rutina'}</h2><p>La cinta se ajusta manualmente; GymFlow te irá indicando los cambios de cada intervalo.</p></div></div>
      <div style={{ display: 'grid', gap: 14 }}><label>Nombre de la rutina<input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Caminata con inclinación" /></label><label>Descripción<textarea style={inputStyle} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Objetivo o notas (opcional)" /></label>
        <div><div className="section-heading"><div><h3>Intervalos</h3><p className="muted">Configura duración, velocidad e inclinación de cada tramo.</p></div><button className="secondary-button" onClick={() => setIntervals((items) => [...items, newInterval()])}><Plus size={16}/> Añadir tramo</button></div>
          <div style={{ display: 'grid', gap: 10 }}>{intervals.map((item, index) => <div key={item.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(75px, .7fr) repeat(3, minmax(75px, 1fr)) auto', gap: 8, alignItems: 'end', padding: 12, border: '1px solid var(--border, #334155)', borderRadius: 12 }}><strong style={{ paddingBottom: 10 }}>Tramo {index + 1}</strong><label><small>Duración (min)</small><input style={inputStyle} type="number" min="0.1" step="0.5" value={item.durationSeconds / 60} onChange={(e) => updateInterval(item.id, 'durationSeconds', Math.round(Number(e.target.value) * 60))}/></label><label><small>Velocidad (km/h)</small><input style={inputStyle} type="number" min="0" step="0.1" value={item.speedKmh} onChange={(e) => updateInterval(item.id, 'speedKmh', Number(e.target.value))}/></label><label><small>Inclinación (%)</small><input style={inputStyle} type="number" min="0" step="0.5" value={item.inclinePercent} onChange={(e) => updateInterval(item.id, 'inclinePercent', Number(e.target.value))}/></label><button className="icon-button" aria-label={`Eliminar tramo ${index + 1}`} disabled={intervals.length === 1} onClick={() => setIntervals((items) => items.filter((part) => part.id !== item.id))}><Trash2 size={17}/></button></div>)}</div>
        </div>{error && <p role="alert" style={{ color: '#f87171' }}>{error}</p>}<div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}><button className="primary-button" onClick={() => void save()}><Save size={16}/> Guardar rutina</button>{editingId && <button className="secondary-button" onClick={reset}>Cancelar</button>}</div>
      </div>
    </section>

    <div className="section-heading"><div><h2>Mis rutinas</h2><p className="muted">{routines.length} {routines.length === 1 ? 'rutina guardada' : 'rutinas guardadas'}</p></div></div>
    {routines.length === 0 ? <div className="empty-state"><Activity size={28}/><p>Aún no has creado rutinas de cinta.</p></div> : <div style={{ display: 'grid', gap: 12, maxWidth: 850 }}>{routines.map((routine) => { const seconds = routine.intervals.reduce((sum, item) => sum + item.durationSeconds, 0); return <article className="settings-action-card" key={routine.id}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'start' }}><div><h3>{routine.name}</h3>{routine.description && <p>{routine.description}</p>}<p className="muted">{routine.intervals.length} tramos · {Math.round(seconds / 60)} min · {routine.intervals[0]?.speedKmh ?? 0} km/h inicial</p></div><Activity size={22}/></div><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button className="primary-button" disabled={!!activeSession} onClick={() => void startRoutine(routine)}><Play size={15}/> Iniciar</button><button className="secondary-button" onClick={() => edit(routine)}><Pencil size={15}/> Editar</button><button className="secondary-button" onClick={() => void duplicate(routine)}><Copy size={15}/> Duplicar</button><button className="secondary-button" onClick={() => void remove(routine)}><Trash2 size={15}/> Eliminar</button></div></article>; })}</div>}

    <section style={{ maxWidth: 850, marginTop: 30 }}><div className="section-heading"><div><h2>Resumen de cardio</h2><p className="muted">Tus entrenamientos de cinta completados.</p></div></div>
      <div className="stat-grid" style={{ marginBottom: 18 }}><div className="stat-card"><div className="stat-icon blue"><Activity size={18}/></div><span className="muted">Sesiones</span><strong>{completedSessions.length}</strong></div><div className="stat-card"><div className="stat-icon green"><Route size={18}/></div><span className="muted">Distancia total</span><strong>{totals.distance.toFixed(2)} km</strong></div><div className="stat-card"><div className="stat-icon orange"><Clock3 size={18}/></div><span className="muted">Tiempo total</span><strong>{Math.floor(totals.seconds / 60)} min</strong></div></div>
      {completedSessions.length === 0 ? <p className="muted">Cuando termines una sesión de cardio, aparecerá aquí.</p> : <div style={{ display: 'grid', gap: 10 }}>{completedSessions.map((session) => <article className="settings-action-card" key={session.id}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><div><h3>{session.routineName}</h3><p className="muted">{new Date(session.startedAt).toLocaleDateString('es-ES')} · {new Date(session.startedAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</p></div><strong>{session.distanceKm.toFixed(2)} km</strong></div><div className="muted" style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}><span><Clock3 size={14}/> {Math.floor(session.durationSeconds / 60)} min</span><span><Gauge size={14}/> {session.averageSpeedKmh.toFixed(1)} km/h media</span><span><TrendingUp size={14}/> {session.maxSpeedKmh.toFixed(1)} km/h máxima</span><span>Inclinación máx. {session.maxInclinePercent}%</span></div></article>)}</div>}
    </section>
  </div>;
}