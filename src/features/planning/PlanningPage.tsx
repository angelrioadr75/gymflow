import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Activity, CalendarCheck, CalendarDays, Check, Clock3, Dumbbell, Target, TrendingUp, ChevronDown, ChevronUp } from 'lucide-react';
import { db, type PlanningSettings } from '../../database/db';

function localDayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function startOfWeek(date: Date) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return result;
}
function daysBetween(from: Date, to: Date) {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  return Math.max(0, Math.floor((b - a) / 86400000));
}
function relativeDate(value: string | null, today: Date) {
  if (!value) return 'Todavía no entrenado';
  const days = daysBetween(new Date(value), today);
  if (days === 0) return 'Entrenado hoy';
  if (days === 1) return 'Ayer';
  return `Hace ${days} días`;
}
function weekDayLabel(date: Date) {
  return new Intl.DateTimeFormat('es-ES', { weekday: 'short' }).format(date).replace('.', '');
}

export default function PlanningPage() {
  const sessions = useLiveQuery(() => db.sessions.where('status').equals('completed').toArray(), []) ?? [];
  const logs = useLiveQuery(() => db.workoutLogs.toArray(), []) ?? [];
  const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? [];
  const settings = useLiveQuery(async () => await db.settings.get('planning') as PlanningSettings | undefined, []);
  const [weeklyGoal, setWeeklyGoal] = useState(3);
  const [plannedDays, setPlannedDays] = useState<number[]>([]);
  const [expandedMuscle, setExpandedMuscle] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setWeeklyGoal(settings.weeklyTrainingGoal);
      setPlannedDays(Array.isArray(settings.plannedTrainingDays) ? settings.plannedTrainingDays : []);
    }
  }, [settings]);

  const today = new Date();
  const monday = startOfWeek(today);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return date;
  });

  const sessionIds = useMemo(() => new Set(sessions.map((session) => session.id)), [sessions]);
  const completedLogs = useMemo(() => logs.filter((log) => sessionIds.has(log.sessionId) && log.setProgress.some((set) => set.completed)), [logs, sessionIds]);

  const weeklySessions = useMemo(() => sessions.filter((session) => {
    const date = new Date(session.startedAt);
    return date >= monday && date < new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + 1);
  }), [sessions, monday.getTime(), sunday.getTime()]);

  const trainingDays = useMemo(() => new Set(weeklySessions.map((session) => localDayKey(new Date(session.startedAt)))), [weeklySessions]);
  const progress = Math.min(100, Math.round((trainingDays.size / Math.max(1, weeklyGoal)) * 100));
  const remaining = Math.max(0, weeklyGoal - trainingDays.size);

  const muscleGroups = useMemo(() => {
    const names = new Set<string>();
    exercises.forEach((exercise) => { if (exercise.muscleGroup.trim()) names.add(exercise.muscleGroup.trim()); });
    completedLogs.forEach((log) => { if (log.muscleGroup.trim()) names.add(log.muscleGroup.trim()); });
    const sessionById = new Map(sessions.map((session) => [session.id, session]));
    return [...names].map((name) => {
      const matchingLogs = completedLogs.filter((log) => log.muscleGroup.toLocaleLowerCase('es') === name.toLocaleLowerCase('es'));
      const dates = matchingLogs.map((log) => sessionById.get(log.sessionId)?.startedAt).filter((value): value is string => Boolean(value)).sort((a, b) => b.localeCompare(a));
      const uniqueExercises = new Set(matchingLogs.map((log) => log.exerciseId));
      const history = sessions.filter((session) => matchingLogs.some((log) => log.sessionId === session.id)).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
      const recentCount = matchingLogs.filter((log) => {
        const session = sessionById.get(log.sessionId);
        return session ? daysBetween(new Date(session.startedAt), today) <= 6 : false;
      }).length;
      return { name, lastTrainedAt: dates[0] ?? null, exerciseCount: uniqueExercises.size, recentCount, history };
    }).sort((a, b) => {
      if (!a.lastTrainedAt && b.lastTrainedAt) return -1;
      if (a.lastTrainedAt && !b.lastTrainedAt) return 1;
      return a.name.localeCompare(b.name, 'es');
    });
  }, [exercises, completedLogs, sessions, today.toDateString()]);

  const saveGoal = async () => {
    setSaving(true);
    try {
      await db.settings.put({ id: 'planning', weeklyTrainingGoal: weeklyGoal, plannedTrainingDays: [...plannedDays].sort((a, b) => a - b) });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2200);
    } finally {
      setSaving(false);
    }
  };

  const togglePlannedDay = (index: number) => {
    setPlannedDays((current) => current.includes(index) ? current.filter((day) => day !== index) : [...current, index].sort((a, b) => a - b));
    setSaved(false);
  };
  const weekLabel = `${new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(monday)} – ${new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(sunday)}`;

  return (
    <div className="page">
      <div className="page-heading">
        <div><p className="eyebrow">ORGANIZA TU RUTINA</p><h1>Planificación</h1><p className="muted">Define tu frecuencia semanal y consulta cuándo has entrenado cada grupo muscular.</p></div>
      </div>

      <section className="planning-week-card">
        <div className="planning-week-top">
          <div><p className="eyebrow">OBJETIVO SEMANAL</p><h2>{trainingDays.size} de {weeklyGoal} días de entrenamiento</h2><p>{remaining === 0 ? '¡Objetivo semanal conseguido!' : `Te ${remaining === 1 ? 'queda' : 'quedan'} ${remaining} ${remaining === 1 ? 'día' : 'días'} para alcanzar tu objetivo.`}</p></div>
          <div className="planning-target-icon"><Target size={27}/></div>
        </div>
        <div className="planning-progress-track"><div className="planning-progress-fill" style={{ width: `${progress}%` }}/></div>
        <div className="planning-progress-caption"><span>{progress}% completado</span><span>{weekLabel}</span></div>
        <div className="planning-week-days">
          {weekDays.map((date, index) => {
            const key = localDayKey(date);
            const trained = trainingDays.has(key);
            const isToday = key === localDayKey(today);
            const isFuture = date > new Date(today.getFullYear(), today.getMonth(), today.getDate());
            const planned = plannedDays.includes(index);
            return <div className={`planning-day ${trained ? 'trained' : ''} ${isToday ? 'today' : ''} ${isFuture ? 'future' : ''} ${planned ? 'planned' : ''}`} key={key}>
              <span>{weekDayLabel(date)}</span><strong>{date.getDate()}</strong><i>{trained ? <Check size={12}/> : planned ? <Target size={11}/> : null}</i>
            </div>;
          })}
        </div>
        {plannedDays.length > 0 && <p className="planning-week-legend"><span className="legend-trained"/> Entrenado <span className="legend-planned"/> Planificado</p>}
      </section>

      <section className="progress-section planning-goal-section">
        <div className="section-heading"><div><h2><CalendarCheck size={18}/> Configurar frecuencia</h2><p className="muted">Elige cuántos días quieres entrenar y distribúyelos como prefieras. Puedes cambiar el plan cuando quieras.</p></div></div>
        <div className="planning-goal-controls">
          <label htmlFor="weekly-goal">Días de entrenamiento por semana</label>
          <div className="planning-goal-actions">
            <select id="weekly-goal" value={weeklyGoal} onChange={(event) => { setWeeklyGoal(Number(event.target.value)); setSaved(false); }}>
              {[1, 2, 3, 4, 5, 6, 7].map((value) => <option value={value} key={value}>{value} {value === 1 ? 'día' : 'días'}</option>)}
            </select>
          </div>
          <small>Se cuentan los días distintos con al menos una sesión finalizada. Las sesiones sin finalizar no cuentan.</small>
        </div>
        <div className="planned-days-editor">
          <div><strong>Distribución semanal prevista</strong><small>Selecciona los días en los que normalmente te gustaría entrenar. Es orientativo: puedes entrenar cualquier otro día.</small></div>
          <div className="planned-days-options">{['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map((day, index) => <button type="button" key={day} className={`planned-day-option ${plannedDays.includes(index) ? 'selected' : ''}`} onClick={() => togglePlannedDay(index)} aria-pressed={plannedDays.includes(index)}><span>{day}</span>{plannedDays.includes(index) && <Check size={14}/>}</button>)}</div>
          <div className="planned-days-footer"><span>{plannedDays.length ? `${plannedDays.length} ${plannedDays.length === 1 ? 'día seleccionado' : 'días seleccionados'}` : 'Sin días prefijados'}</span><button className="primary-button" onClick={saveGoal} disabled={saving || weeklyGoal < 1 || weeklyGoal > 7}>{saved ? <><Check size={16}/> Guardado</> : saving ? 'Guardando…' : 'Guardar planificación'}</button></div>
        </div>
      </section>

      <section className="progress-section">
        <div className="section-heading"><div><h2><Dumbbell size={18}/> Seguimiento de grupos musculares</h2><p className="muted">Consulta la última vez que entrenaste cada grupo presente en tu biblioteca.</p></div></div>
        {muscleGroups.length === 0 ? <div className="planning-empty"><Activity size={24}/><strong>Aún no hay grupos musculares</strong><p>Añade ejercicios a tu biblioteca para que aparezcan aquí.</p></div> : <div className="muscle-tracking-grid">
          {muscleGroups.map((group) => {
            const daysAgo = group.lastTrainedAt ? daysBetween(new Date(group.lastTrainedAt), today) : null;
            const expanded = expandedMuscle === group.name;
            return <article className={`muscle-tracking-card ${expanded ? 'expanded' : ''}`} key={group.name}>
              <button className="muscle-card-toggle" onClick={() => setExpandedMuscle(expanded ? null : group.name)} aria-expanded={expanded}>
                <span className="muscle-card-heading"><span className="muscle-card-icon"><Dumbbell size={17}/></span><strong>{group.name}</strong></span>
                <span className={`muscle-last-trained ${group.lastTrainedAt ? '' : 'never'}`}><Clock3 size={15}/><span>{relativeDate(group.lastTrainedAt, today)}</span></span>
                <span className="muscle-card-footer"><span>{group.exerciseCount} {group.exerciseCount === 1 ? 'ejercicio registrado' : 'ejercicios registrados'}</span><span>{daysAgo === null ? 'Sin historial' : daysAgo === 0 ? '0 días' : `${daysAgo} ${daysAgo === 1 ? 'día' : 'días'} desde el último`}</span></span>
                <span className="muscle-card-chevron">{expanded ? <ChevronUp size={17}/> : <ChevronDown size={17}/>}</span>
              </button>
              {expanded && <div className="muscle-history"><strong>Historial de entrenamientos</strong>{group.history.length === 0 ? <p className="muted">Todavía no hay sesiones finalizadas para este grupo muscular.</p> : group.history.map((session) => {
                const matching = completedLogs.filter((log) => log.sessionId === session.id && log.muscleGroup.toLocaleLowerCase('es') === group.name.toLocaleLowerCase('es'));
                return <div className="muscle-history-row" key={session.id}><span className="muscle-history-date">{new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(session.startedAt))}</span><span>{session.groupName}</span><small>{matching.length} {matching.length === 1 ? 'ejercicio' : 'ejercicios'}</small></div>;
              })}</div>}
            </article>;
          })}
        </div>}
      </section>

      <section className="progress-section planning-recent-section">
        <div className="section-heading"><div><h2><TrendingUp size={18}/> Actividad de esta semana</h2><p className="muted">Sesiones finalizadas desde el lunes.</p></div></div>
        {weeklySessions.length === 0 ? <p className="muted">Todavía no has registrado entrenamientos esta semana.</p> : <div className="planning-session-list">{[...weeklySessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).map((session) => <article className="planning-session-row" key={session.id}><span className="planning-session-icon"><CalendarDays size={17}/></span><div><strong>{session.groupName}</strong><small>{new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(session.startedAt))}</small></div><span className="planning-session-time">{new Date(session.startedAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</span></article>)}</div>}
      </section>
    </div>
  );
}
