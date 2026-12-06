
import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Clock3,
  Dumbbell,
  Activity
} from 'lucide-react';
import {
  db,
  type WorkoutSession,
  type CardioSession,
  type CombinedSession
} from '../../database/db';

type CalendarEntry =
  | { type: 'strength'; session: WorkoutSession }
  | { type: 'cardio'; session: CardioSession }
  | { type: 'combined'; session: CombinedSession };

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function strengthDuration(session: Pick<WorkoutSession, 'startedAt' | 'finishedAt'>) {
  if (!session.finishedAt) return 'Sin duración';

  const seconds = Math.max(
    0,
    Math.floor(
      (new Date(session.finishedAt).getTime() -
        new Date(session.startedAt).getTime()) / 1000
    )
  );

  return `${Math.floor(seconds / 60)} min`;
}

function cardioDuration(session: CardioSession) {
  const seconds = Math.max(0, session.durationSeconds ?? 0);

  if (seconds < 60) return `${seconds} s`;

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  return remainingSeconds > 0
    ? `${minutes} min ${remainingSeconds} s`
    : `${minutes} min`;
}

function monthLabel(date: Date) {
  return new Intl.DateTimeFormat('es-ES', {
    month: 'long',
    year: 'numeric'
  }).format(date);
}

export default function CalendarPage() {
  const strengthSessions =
    useLiveQuery(
      () => db.sessions.where('status').equals('completed').toArray(),
      []
    ) ?? [];

  const cardioSessions =
    useLiveQuery(
      () => db.cardioSessions.where('status').equals('completed').toArray(),
      []
    ) ?? [];

  const combinedSessions = useLiveQuery(() => db.combinedSessions.where('status').equals('completed').toArray(), []) ?? [];

  const [visibleMonth, setVisibleMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );

  const [selectedDay, setSelectedDay] = useState(() => dayKey(new Date()));

  const sessionsByDay = useMemo(() => {
    const result = new Map<string, CalendarEntry[]>();

    for (const session of strengthSessions.filter(s => !s.combinedSessionId)) {
      const key = dayKey(new Date(session.startedAt));
      const entry: CalendarEntry = { type: 'strength', session };

      result.set(key, [...(result.get(key) ?? []), entry]);
    }

    for (const session of cardioSessions.filter(s => !s.combinedSessionId)) {
      const key = dayKey(new Date(session.startedAt));
      const entry: CalendarEntry = { type: 'cardio', session };

      result.set(key, [...(result.get(key) ?? []), entry]);
    }

    for (const session of combinedSessions) {
      const key = dayKey(new Date(session.startedAt));
      result.set(key, [...(result.get(key) ?? []), { type: 'combined', session }]);
    }
    for (const entries of result.values()) {
      entries.sort((a, b) => {
        return new Date(a.session.startedAt).getTime() -
          new Date(b.session.startedAt).getTime();
      });
    }

    return result;
  }, [strengthSessions, cardioSessions, combinedSessions]);

  const firstWeekday = (visibleMonth.getDay() + 6) % 7;

  const daysInMonth = new Date(
    visibleMonth.getFullYear(),
    visibleMonth.getMonth() + 1,
    0
  ).getDate();

  const cells: (number | null)[] = [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1)
  ];

  while (cells.length % 7) cells.push(null);

  const selectedSessions = sessionsByDay.get(selectedDay) ?? [];
  const selectedDate = new Date(`${selectedDay}T12:00:00`);

  const totalSessions = strengthSessions.filter(s => !s.combinedSessionId).length + cardioSessions.filter(s => !s.combinedSessionId).length + combinedSessions.length;

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">HISTORIAL</p>
          <h1>Calendario</h1>
          <p className="muted">
            Consulta tus entrenamientos de fuerza y cardio cada día.
          </p>
        </div>
      </div>

      {totalSessions === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <CalendarDays size={30} />
          </div>
          <h3>Todavía no hay entrenamientos</h3>
          <p>
            Cuando completes una sesión de fuerza o cardio,
            aparecerá aquí junto con sus detalles.
          </p>
        </div>
      ) : (
        <div className="history-layout">
          <section className="calendar-card">
            <div className="calendar-month-heading">
              <button
                className="icon-button"
                aria-label="Mes anterior"
                onClick={() =>
                  setVisibleMonth(
                    new Date(
                      visibleMonth.getFullYear(),
                      visibleMonth.getMonth() - 1,
                      1
                    )
                  )
                }
              >
                <ChevronLeft size={19} />
              </button>

              <h2>{monthLabel(visibleMonth)}</h2>

              <button
                className="icon-button"
                aria-label="Mes siguiente"
                onClick={() =>
                  setVisibleMonth(
                    new Date(
                      visibleMonth.getFullYear(),
                      visibleMonth.getMonth() + 1,
                      1
                    )
                  )
                }
              >
                <ChevronRight size={19} />
              </button>
            </div>

            <div className="calendar-grid">
              {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((day, i) => (
                <div className="calendar-weekday" key={i}>
                  {day}
                </div>
              ))}

              {cells.map((day, i) => {
                if (!day) {
                  return (
                    <div
                      className="calendar-day empty"
                      key={`empty-${i}`}
                    />
                  );
                }

                const date = new Date(
                  visibleMonth.getFullYear(),
                  visibleMonth.getMonth(),
                  day
                );

                const key = dayKey(date);
                const hasSession =
                  (sessionsByDay.get(key)?.length ?? 0) > 0;

                return (
                  <button
                    key={key}
                    className={`calendar-day ${
                      selectedDay === key ? 'selected' : ''
                    } ${
                      key === dayKey(new Date()) ? 'today' : ''
                    } ${
                      hasSession ? 'has-session' : ''
                    }`}
                    onClick={() => setSelectedDay(key)}
                  >
                    <span>{day}</span>
                    {hasSession && <i />}
                  </button>
                );
              })}
            </div>

            <div className="calendar-legend">
              <span />
              <small>Día con entrenamiento</small>
            </div>
          </section>

          <section className="calendar-day-detail">
            <p className="eyebrow">ENTRENAMIENTOS DEL DÍA</p>

            <h2>
              {new Intl.DateTimeFormat('es-ES', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric'
              }).format(selectedDate)}
            </h2>

            {selectedSessions.length === 0 ? (
              <p className="muted">
                No hay entrenamientos registrados este día.
              </p>
            ) : (
              selectedSessions.map((entry) => {
                const isCardio = entry.type === 'cardio';

                const name = entry.type === 'combined' ? entry.session.name : entry.type === 'cardio' ? entry.session.routineName : entry.session.groupName;

                const duration = entry.type === 'cardio' ? cardioDuration(entry.session) : strengthDuration(entry.session);

                return (
                  <article
                    className="history-session-card"
                    key={`${entry.type}-${entry.session.id}`}
                  >
                    <div className="history-session-icon">
                      {isCardio ? (
                        <Activity size={19} />
                      ) : (
                        <Dumbbell size={19} />
                      )}
                    </div>

                    <div className="history-session-copy">
                      <strong>{name}</strong>

                      <span>
                        <Clock3 size={13} />
                        {new Date(
                          entry.session.startedAt
                        ).toLocaleTimeString('es-ES', {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                        {' · '}
                        {duration}
                        {' · '}
                        {entry.type === 'combined' ? `Combinado · ${entry.session.plannedBlocks?.length ?? 0} bloques` : isCardio ? 'Cardio' : 'Fuerza'}
                      </span>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        </div>
      )}
    </div>
  );
}
