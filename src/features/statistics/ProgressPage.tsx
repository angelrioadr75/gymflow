import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Activity, Award, CalendarDays, ChartNoAxesCombined, ChevronDown, ChevronUp, Clock3, Dumbbell, Trophy, Weight } from 'lucide-react';
import { db, type WorkoutExerciseLog, type WorkoutSession, type AppPreferences } from '../../database/db';
import { formatWeight as formatWeightForUnit, fromKg, type WeightUnit } from '../../utils/weight';

function sessionDuration(session: WorkoutSession) {
  if (!session.finishedAt) return 0;
  return Math.max(0, Math.floor((new Date(session.finishedAt).getTime() - new Date(session.startedAt).getTime()) / 60000));
}
function repsForSet(log: WorkoutExerciseLog, setIndex: number) {
  const set = log.setProgress[setIndex];
  if (!set?.completed) return 0;
  if (log.configuration.mode === 'ladder') return set.completedReps.reduce((sum, reps) => sum + reps, 0);
  return log.configuration.mode === 'equal'
    ? (log.configuration.repsPerSet[0] ?? 0)
    : (log.configuration.repsPerSet[setIndex] ?? 0);
}
function formatMinutes(value: number) {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return hours ? `${hours} h ${minutes} min` : `${minutes} min`;
}
function dateLabel(value: string, includeYear = true) {
  return new Intl.DateTimeFormat('es-ES', includeYear
    ? { day: 'numeric', month: 'short', year: 'numeric' }
    : { day: 'numeric', month: 'short' }).format(new Date(value));
}
function formatWeight(value: number, unit: WeightUnit) {
  return formatWeightForUnit(value, unit);
}

type ExerciseSessionPoint = {
  session: WorkoutSession;
  logs: WorkoutExerciseLog[];
  maxWeight: number;
  volume: number;
  sets: number;
  reps: number;
};

function ExerciseChart({ points, unit }: { points: ExerciseSessionPoint[]; unit: WeightUnit }) {
  const values = points.map((point) => point.maxWeight);
  const min = Math.min(0, ...values);
  const max = Math.max(1, ...values);
  const range = Math.max(1, max - min);
  const chartPoints = values.map((value, index) => ({
    x: points.length === 1 ? 300 : 42 + (index / (points.length - 1)) * 516,
    y: 174 - ((value - min) / range) * 132,
    value
  }));
  const polyline = chartPoints.map((point) => `${point.x},${point.y}`).join(' ');
  return (
    <div className="exercise-chart-wrap">
      <div className="exercise-chart-heading"><strong>Evolución del peso máximo por sesión</strong><span>{points.length} {points.length === 1 ? 'sesión' : 'sesiones'}</span></div>
      <svg className="exercise-chart" viewBox="0 0 600 220" role="img" aria-label="Gráfica de evolución del peso máximo">
        {[42, 86, 130, 174].map((y) => <line key={y} x1="42" y1={y} x2="558" y2={y} stroke="#263e56" strokeDasharray="4 5" />)}
        <polyline points={polyline} fill="none" stroke="#3999f2" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        {chartPoints.map((point, index) => <g key={`${points[index].session.id}-point`}>
          <circle cx={point.x} cy={point.y} r="6" fill="#0d1c2c" stroke="#64b8ff" strokeWidth="3" />
          <text x={point.x} y={Math.max(18, point.y - 13)} textAnchor="middle" fill="#dcecff" fontSize="11" fontWeight="700">{fromKg(point.value, unit).toLocaleString('es-ES', { maximumFractionDigits: 2 })} {unit}</text>
          <text x={point.x} y="202" textAnchor="middle" fill="#8ca6bf" fontSize="10">{dateLabel(points[index].session.startedAt, false)}</text>
        </g>)}
      </svg>
      {points.length === 1 && <p className="muted exercise-chart-note">Cuando registres más sesiones, podrás ver la evolución de este ejercicio.</p>}
    </div>
  );
}

export default function ProgressPage() {
  const sessions = useLiveQuery(() => db.sessions.where('status').equals('completed').toArray(), []) ?? [];
  const preferences = useLiveQuery(async () => await db.settings.get('preferences') as AppPreferences | undefined, []);
  const weightUnit = preferences?.weightUnit ?? 'kg';
  const logs = useLiveQuery(() => db.workoutLogs.toArray(), []) ?? [];
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const completedIds = useMemo(() => new Set(sessions.map((session) => session.id)), [sessions]);
  const completedLogs = useMemo(() => logs.filter((log) => completedIds.has(log.sessionId)), [logs, completedIds]);
  const sessionMap = useMemo(() => new Map(sessions.map((session) => [session.id, session])), [sessions]);

  const exerciseData = useMemo(() => {
    const grouped = new Map<string, { id: string; name: string; muscle: string; logs: WorkoutExerciseLog[] }>();
    for (const log of completedLogs) {
      const entry = grouped.get(log.exerciseId) ?? { id: log.exerciseId, name: log.exerciseName, muscle: log.muscleGroup, logs: [] };
      entry.logs.push(log);
      grouped.set(log.exerciseId, entry);
    }
    return [...grouped.values()].map((exercise) => {
      const bySession = new Map<string, WorkoutExerciseLog[]>();
      for (const log of exercise.logs) bySession.set(log.sessionId, [...(bySession.get(log.sessionId) ?? []), log]);
      const points: ExerciseSessionPoint[] = [...bySession.entries()].map(([sessionId, sessionLogs]) => {
        const session = sessionMap.get(sessionId);
        if (!session) return null;
        let maxWeight = 0;
        let volume = 0;
        let sets = 0;
        let reps = 0;
        for (const log of sessionLogs) {
          log.setProgress.forEach((set, index) => {
            if (!set.completed) return;
            const count = repsForSet(log, index);
            sets++;
            reps += count;
            volume += set.weightKg * count;
            maxWeight = Math.max(maxWeight, set.weightKg);
          });
        }
        return { session, logs: sessionLogs, maxWeight, volume, sets, reps };
      }).filter((point): point is ExerciseSessionPoint => point !== null).sort((a, b) => a.session.startedAt.localeCompare(b.session.startedAt));
      const maxWeight = Math.max(0, ...points.map((point) => point.maxWeight));
      const bestVolume = Math.max(0, ...points.map((point) => point.volume));
      const totalSets = points.reduce((sum, point) => sum + point.sets, 0);
      const totalReps = points.reduce((sum, point) => sum + point.reps, 0);
      return { ...exercise, points, maxWeight, bestVolume, totalSets, totalReps, totalVolume: points.reduce((sum, point) => sum + point.volume, 0) };
    }).sort((a, b) => b.maxWeight - a.maxWeight || a.name.localeCompare(b.name));
  }, [completedLogs, sessionMap]);

  const totals = useMemo(() => ({
    completedSets: exerciseData.reduce((sum, item) => sum + item.totalSets, 0),
    reps: exerciseData.reduce((sum, item) => sum + item.totalReps, 0),
    volume: exerciseData.reduce((sum, item) => sum + item.totalVolume, 0)
  }), [exerciseData]);
  const totalMinutes = sessions.reduce((sum, session) => sum + sessionDuration(session), 0);
  const latestSessions = [...sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 8);
  const selectedExercise = exerciseData.find((item) => item.id === selectedExerciseId) ?? null;
  const selectedSession = sessions.find((session) => session.id === selectedSessionId) ?? null;
  const selectedSessionLogs = selectedSession ? logs.filter((log) => log.sessionId === selectedSession.id).sort((a, b) => a.position - b.position) : [];
  const bestExercise = exerciseData.reduce<(typeof exerciseData)[number] | null>((best, item) => !best || item.maxWeight > best.maxWeight ? item : best, null);

  return (
    <div className="page">
      <div className="page-heading"><div><p className="eyebrow">EVOLUCIÓN</p><h1>Progreso</h1><p className="muted">Sigue la evolución de tus cargas y entrenamientos.</p></div></div>
      {sessions.length === 0 ? (
        <div className="empty-state"><div className="empty-icon"><ChartNoAxesCombined size={30}/></div><h3>Tus estadísticas aparecerán aquí</h3><p>Cuando finalices una sesión, registraremos tus pesos y repeticiones para mostrar tu evolución.</p></div>
      ) : (
        <>
          <div className="stat-grid progress-stat-grid">
            <div className="stat-card"><div className="stat-icon blue"><Dumbbell size={19}/></div><span className="muted">Sesiones</span><strong>{sessions.length}</strong><small>Entrenamientos finalizados</small></div>
            <div className="stat-card"><div className="stat-icon green"><Trophy size={19}/></div><span className="muted">Series completadas</span><strong>{totals.completedSets}</strong><small>{totals.reps} repeticiones registradas</small></div>
            <div className="stat-card"><div className="stat-icon orange"><Clock3 size={19}/></div><span className="muted">Tiempo entrenando</span><strong>{formatMinutes(totalMinutes)}</strong><small>Duración acumulada</small></div>
          </div>

          <section className="progress-section">
            <div className="section-heading"><div><h2><Trophy size={18}/> Récords personales</h2><p className="muted">Tus mejores marcas registradas hasta ahora.</p></div></div>
            {bestExercise ? <div className="personal-record-grid">
              <article className="personal-record-card"><span><Award size={17}/> Mayor peso utilizado</span><strong>{formatWeight(bestExercise.maxWeight, weightUnit)}</strong><small>{bestExercise.name}</small></article>
              <article className="personal-record-card"><span><Activity size={17}/> Mayor volumen en un ejercicio y sesión</span><strong>{formatWeight(Math.max(...exerciseData.map((item) => item.bestVolume)), weightUnit)}</strong><small>{exerciseData.find((item) => item.bestVolume === Math.max(...exerciseData.map((entry) => entry.bestVolume)))?.name}</small></article>
              <article className="personal-record-card"><span><Weight size={17}/> Volumen total registrado</span><strong>{formatWeight(totals.volume, weightUnit)}</strong><small>Todos los ejercicios y sesiones</small></article>
            </div> : <p className="muted">Todavía no hay series completadas para calcular récords.</p>}
          </section>

          <section className="progress-section">
            <div className="section-heading"><div><h2>Historial por ejercicio</h2><p className="muted">Selecciona un ejercicio para consultar sus cargas, gráficas y sesiones anteriores.</p></div></div>
            {exerciseData.length === 0 ? <p className="muted">Todavía no hay ejercicios con series completadas.</p> : <div className="exercise-history-list">
              {exerciseData.map((item) => <button className={`exercise-history-row ${selectedExerciseId === item.id ? 'active' : ''}`} key={item.id} onClick={() => setSelectedExerciseId(selectedExerciseId === item.id ? null : item.id)}>
                <span className="exercise-history-icon"><Dumbbell size={18}/></span><span className="exercise-history-name"><strong>{item.name}</strong><small>{item.muscle} · {item.points.length} {item.points.length === 1 ? 'sesión' : 'sesiones'}</small></span><span className="exercise-history-best"><strong>{formatWeight(item.maxWeight, weightUnit)}</strong><small>Peso máximo</small></span>{selectedExerciseId === item.id ? <ChevronUp size={18}/> : <ChevronDown size={18}/>}
              </button>)}
            </div>}
          </section>

          {selectedExercise && <section className="progress-section exercise-detail-section">
            <div className="section-heading"><div><p className="eyebrow">DETALLE DEL EJERCICIO</p><h2>{selectedExercise.name}</h2><p className="muted">{selectedExercise.muscle} · {selectedExercise.totalSets} series · {selectedExercise.totalReps} repeticiones · {formatWeight(selectedExercise.totalVolume, weightUnit)} de volumen</p></div><button className="secondary-button compact-button" onClick={() => setSelectedExerciseId(null)}>Cerrar</button></div>
            <ExerciseChart points={selectedExercise.points} unit={weightUnit}/>
            <h3 className="history-subheading">Comparación entre sesiones</h3>
            <div className="exercise-session-comparison">{[...selectedExercise.points].reverse().map((point) => <article className="exercise-session-point" key={point.session.id}><div><strong>{dateLabel(point.session.startedAt)}</strong><small>{point.session.groupName}</small></div><span><b>{formatWeight(point.maxWeight, weightUnit)}</b><small>Peso máximo</small></span><span><b>{point.sets}</b><small>Series</small></span><span><b>{formatWeight(point.volume, weightUnit)}</b><small>Volumen</small></span></article>)}</div>
          </section>}

          <section className="progress-section">
            <div className="section-heading"><div><h2><CalendarDays size={18}/> Últimos entrenamientos</h2><p className="muted">Abre una sesión para consultar todos sus ejercicios, series, repeticiones y pesos.</p></div></div>
            <div className="recent-session-list">{latestSessions.map((session) => <div className="recent-session-block" key={session.id}>
              <button className="recent-session-item recent-session-button" onClick={() => setSelectedSessionId(selectedSessionId === session.id ? null : session.id)} aria-expanded={selectedSessionId === session.id}>
                <div><strong>{session.groupName}</strong><span>{dateLabel(session.startedAt)} · {new Date(session.startedAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</span></div><b>{sessionDuration(session)} min</b>{selectedSessionId === session.id ? <ChevronUp size={17}/> : <ChevronDown size={17}/>}
              </button>
              {selectedSessionId === session.id && <div className="session-detail-content">
                <div className="session-detail-meta"><span><Clock3 size={14}/> {sessionDuration(session)} minutos</span><span><Dumbbell size={14}/> {selectedSessionLogs.length} ejercicios</span></div>
                {selectedSessionLogs.map((log) => <article className="session-exercise-detail" key={log.id}>
                  <div className="session-exercise-title"><strong>{log.exerciseName}</strong><span>{log.status === 'completed' ? 'Terminado' : 'Incompleto'}</span></div>
                  {log.setProgress.map((set, index) => <div className="session-set-row" key={`${log.id}-${index}`}><span>Serie {index + 1}</span><strong>{set.completed ? `${repsForSet(log, index)} repeticiones` : 'No completada'}</strong><b>{formatWeight(set.weightKg, weightUnit)}</b>{log.configuration.mode === 'ladder' && set.completed && <small>Escalera: {set.completedReps.join(' · ')}</small>}</div>)}
                </article>)}
              </div>}
            </div>)}</div>
          </section>
        </>
      )}
    </div>
  );
}
