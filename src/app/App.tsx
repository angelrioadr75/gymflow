import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { Activity, CalendarDays, ChartNoAxesCombined, Dumbbell, House, Layers3, Target, Settings } from 'lucide-react';
import HomePage from '../features/home/HomePage';
import ChooseWorkoutPage from '../features/home/ChooseWorkoutPage';
import ExercisesPage from '../features/exercises/ExercisesPage';
import GroupsPage from '../features/groups/GroupsPage';
import CalendarPage from '../features/calendar/CalendarPage';
import ProgressPage from '../features/statistics/ProgressPage';
import WorkoutPage from '../features/workout/WorkoutPage';
import PlanningPage from '../features/planning/PlanningPage';
import SettingsPage from '../features/settings/SettingsPage';
import CardioPage from '../features/cardio/CardioPage';
import CombinedPage from '../features/combined/CombinedPage';
import CombinedRunnerPage from '../features/combined/CombinedRunnerPage';
import { db, type AppPreferences } from '../database/db';

const navigation = [
  { to: '/inicio', label: 'Inicio', icon: House },
  { to: '/ejercicios', label: 'Ejercicios', icon: Dumbbell },
  { to: '/grupos', label: 'Grupos', icon: Layers3 },
  { to: '/cardio', label: 'Cardio', icon: Activity },
  { to: '/combinados', label: 'Combinados', icon: Layers3 },
  { to: '/calendario', label: 'Calendario', icon: CalendarDays },
  { to: '/progreso', label: 'Progreso', icon: ChartNoAxesCombined },
  { to: '/planificacion', label: 'Planificación', icon: Target },
  { to: '/ajustes', label: 'Ajustes', icon: Settings }
];

export default function App() {
  const preferences = useLiveQuery(async () => await db.settings.get('preferences') as AppPreferences | undefined, []);
  useEffect(() => { document.body.classList.toggle('gymflow-compact', preferences?.compactMode ?? false); }, [preferences?.compactMode]);
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Activity size={22} /></div>
          <div><strong>GymFlow</strong><span>Tu diario de entrenamiento</span></div>
        </div>
        <nav className="desktop-nav">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon size={19} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="offline-indicator"><span /> Datos guardados en este dispositivo</div>
          <div className="planning-sidebar-note">Organiza tus objetivos y controla tu frecuencia semanal.</div>
        </div>
      </aside>

      <main className="main-content">
        <header className="mobile-header">
          <div className="brand-mark"><Activity size={20} /></div>
          <strong>GymFlow</strong>
        </header>
        <Routes>
          <Route path="/inicio" element={<HomePage />} />
          <Route path="/elegir-entrenamiento" element={<ChooseWorkoutPage />} />
          <Route path="/ejercicios" element={<ExercisesPage />} />
          <Route path="/grupos" element={<GroupsPage />} />
          <Route path="/cardio" element={<CardioPage />} />
          <Route path="/combinados" element={<CombinedPage />} />
          <Route path="/combinados/sesion/:id" element={<CombinedRunnerPage />} />
          <Route path="/calendario" element={<CalendarPage />} />
          <Route path="/progreso" element={<ProgressPage />} />
          <Route path="/planificacion" element={<PlanningPage />} />
          <Route path="/ajustes" element={<SettingsPage />} />
          <Route path="/entrenamiento/:sessionId" element={<WorkoutPage />} />
          <Route path="*" element={<Navigate to="/inicio" replace />} />
        </Routes>
      </main>

      <nav className="mobile-nav">
        {navigation.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `mobile-nav-link ${isActive ? 'active' : ''}`}>
            <Icon size={20} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}