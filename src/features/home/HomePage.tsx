import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, CalendarCheck, Dumbbell, Plus, Timer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { db, type WorkoutSession } from '../../database/db';

function minutes(session: WorkoutSession) {
  if (!session.finishedAt) return 0;
  return Math.max(0, Math.floor((new Date(session.finishedAt).getTime() - new Date(session.startedAt).getTime()) / 60000));
}
function dateKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}
export default function HomePage() {
  const sessions = useLiveQuery(() => db.sessions.where('status').equals('completed').toArray(), []) ?? [];
  const thisWeek = useMemo(() => {
    const now = new Date();
    const monday = new Date(now);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const keys = new Set(sessions.map((session) => {
      const date = new Date(session.startedAt);
      return date >= monday && date <= now ? dateKey(date) : '';
    }).filter(Boolean));
    return keys.size;
  }, [sessions]);
  const totalMinutes = sessions.reduce((sum, session) => sum + minutes(session), 0);
  const durationLabel = totalMinutes >= 60 ? `${Math.floor(totalMinutes / 60)} h ${totalMinutes % 60} min` : `${totalMinutes} min`;
  return (
    <div className="page">
      <div className="page-heading">
        <div><p className="eyebrow">TU ESPACIO DE ENTRENAMIENTO</p><h1>Hola, vamos a entrenar.</h1><p className="muted">Prepara tu sesión y lleva el control de tu progreso.</p></div>
      </div>
      <section className="hero-card">
        <div className="hero-copy">
          <span className="pill"><span className="pulse-dot" /> LISTO PARA EMPEZAR</span>
          <h2>Tu próximo entrenamiento<br />empieza aquí.</h2>
          <p>Selecciona un grupo y decide libremente qué ejercicio quieres hacer primero.</p>
          <Link className="primary-button" to="/elegir-entrenamiento">Elegir entrenamiento <ArrowRight size={18} /></Link>
        </div>
        <div className="hero-icon"><Dumbbell size={76} strokeWidth={1.2} /></div>
      </section>
      <div className="section-heading"><div><h2>Tu actividad</h2><p className="muted">{sessions.length ? 'Resumen de tus entrenamientos finalizados.' : 'Tu resumen aparecerá aquí cuando empieces a entrenar.'}</p></div></div>
      <div className="stat-grid">
        <div className="stat-card"><div className="stat-icon blue"><Dumbbell size={19}/></div><span className="muted">Sesiones</span><strong>{sessions.length}</strong><small>Entrenamientos registrados</small></div>
        <div className="stat-card"><div className="stat-icon green"><CalendarCheck size={19}/></div><span className="muted">Esta semana</span><strong>{thisWeek}</strong><small>Días de entrenamiento</small></div>
        <div className="stat-card"><div className="stat-icon orange"><Timer size={19}/></div><span className="muted">Tiempo total</span><strong>{sessions.length ? durationLabel : '—'}</strong><small>Duración acumulada</small></div>
      </div>
      <div className="quick-links">
        <Link to="/ejercicios" className="quick-card"><div className="quick-icon"><Plus size={20}/></div><div><strong>Añadir ejercicios</strong><span>Construye tu biblioteca</span></div><ArrowRight size={18}/></Link>
        <Link to="/grupos" className="quick-card"><div className="quick-icon"><Dumbbell size={20}/></div><div><strong>Preparar grupos</strong><span>Organiza tus rutinas</span></div><ArrowRight size={18}/></Link>
      </div>
    </div>
  );
}
