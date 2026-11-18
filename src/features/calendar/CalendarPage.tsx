import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, CalendarDays, Clock3, Dumbbell } from 'lucide-react';
import { db, type WorkoutSession } from '../../database/db';

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function duration(session: WorkoutSession) {
  if (!session.finishedAt) return 'Sin duración';
  const seconds = Math.max(0, Math.floor((new Date(session.finishedAt).getTime() - new Date(session.startedAt).getTime()) / 1000));
  return `${Math.floor(seconds / 60)} min`;
}
function monthLabel(date: Date) {
  return new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(date);
}

export default function CalendarPage() {
  const sessions = useLiveQuery(() => db.sessions.where('status').equals('completed').toArray(), []) ?? [];
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState(() => dayKey(new Date()));

  const sessionsByDay = useMemo(() => {
    const result = new Map<string, WorkoutSession[]>();
    for (const session of sessions) {
      const key = dayKey(new Date(session.startedAt));
      result.set(key, [...(result.get(key) ?? []), session]);
    }
    return result;
  }, [sessions]);

  const firstWeekday = (visibleMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const selectedSessions = sessionsByDay.get(selectedDay) ?? [];
  const selectedDate = new Date(`${selectedDay}T12:00:00`);

  return (
    <div className="page">
      <div className="page-heading"><div><p className="eyebrow">HISTORIAL</p><h1>Calendario</h1><p className="muted">Consulta qué grupos has entrenado cada día.</p></div></div>
      {sessions.length === 0 ? (
        <div className="empty-state"><div className="empty-icon"><CalendarDays size={30}/></div><h3>Todavía no hay entrenamientos</h3><p>Cuando completes una sesión, aparecerá aquí junto con sus ejercicios, series y pesos.</p></div>
      ) : (
        <div className="history-layout">
          <section className="calendar-card">
            <div className="calendar-month-heading">
              <button className="icon-button" aria-label="Mes anterior" onClick={() => setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1))}><ChevronLeft size={19}/></button>
              <h2>{monthLabel(visibleMonth)}</h2>
              <button className="icon-button" aria-label="Mes siguiente" onClick={() => setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1))}><ChevronRight size={19}/></button>
            </div>
            <div className="calendar-grid">
              {['L','M','X','J','V','S','D'].map((day, i) => <div className="calendar-weekday" key={i}>{day}</div>)}
              {cells.map((day, i) => {
                if (!day) return <div className="calendar-day empty" key={`empty-${i}`}/>;
                const date = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), day);
                const key = dayKey(date);
                const hasSession = (sessionsByDay.get(key)?.length ?? 0) > 0;
                return <button key={key} className={`calendar-day ${selectedDay === key ? 'selected' : ''} ${key === dayKey(new Date()) ? 'today' : ''} ${hasSession ? 'has-session' : ''}`} onClick={() => setSelectedDay(key)}>
                  <span>{day}</span>{hasSession && <i/>}
                </button>;
              })}
            </div>
            <div className="calendar-legend"><span/><small>Día con entrenamiento</small></div>
          </section>
          <section className="calendar-day-detail">
            <p className="eyebrow">ENTRENAMIENTOS DEL DÍA</p>
            <h2>{new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(selectedDate)}</h2>
            {selectedSessions.length === 0 ? <p className="muted">No hay entrenamientos registrados este día.</p> : selectedSessions.map((session) => (
              <article className="history-session-card" key={session.id}>
                <div className="history-session-icon"><Dumbbell size={19}/></div>
                <div className="history-session-copy"><strong>{session.groupName}</strong><span><Clock3 size={13}/> {new Date(session.startedAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} · {duration(session)}</span></div>
              </article>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
