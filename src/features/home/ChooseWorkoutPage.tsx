import { useLiveQuery } from 'dexie-react-hooks';
import { Activity, ArrowRight, Dumbbell, Layers3 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { db } from '../../database/db';

export default function ChooseWorkoutPage() {
  const plans = useLiveQuery(() => db.combinedSessions.where('status').equals('planned').reverse().sortBy('startedAt'), []) ?? [];
  return <div className="page choose-workout-page">
    <div className="page-heading">
      <div><p className="eyebrow">EMPEZAR A ENTRENAR</p><h1>Elegir entrenamiento</h1><p className="muted">Selecciona el tipo de sesión que quieres realizar.</p></div>
    </div>
    <div className="choose-workout-grid">
      <Link to="/grupos" className="choose-workout-card">
        <div className="choose-workout-icon strength"><Dumbbell size={25}/></div>
        <div className="choose-workout-copy"><h2>Fuerza</h2><p>Elige uno de tus grupos de ejercicios y empieza tu entrenamiento.</p></div>
        <ArrowRight size={20} className="choose-workout-arrow"/>
      </Link>
      <Link to="/cardio" className="choose-workout-card">
        <div className="choose-workout-icon cardio"><Activity size={25}/></div>
        <div className="choose-workout-copy"><h2>Cardio</h2><p>Selecciona una rutina de cinta y realiza tus intervalos.</p></div>
        <ArrowRight size={20} className="choose-workout-arrow"/>
      </Link>
    </div>
    <section className="choose-combined-section">
      <div className="section-heading"><div><h2>Entrenamientos combinados</h2><p className="muted">Planes que has preparado con fuerza y cardio.</p></div><Link className="text-link" to="/combinados">Gestionar planes <ArrowRight size={15}/></Link></div>
      {plans.length === 0 ? <div className="choose-combined-empty"><Layers3 size={24}/><div><strong>Aún no tienes planes combinados</strong><p className="muted">Crea uno en el apartado Combinados y aparecerá aquí.</p></div><Link className="secondary-button" to="/combinados">Crear plan</Link></div> :
        <div className="choose-plan-list">{plans.map(plan => <article className="choose-plan-card" key={plan.id}>
          <div className="choose-plan-icon"><Layers3 size={21}/></div>
          <div className="choose-plan-info"><strong>{plan.name}</strong><span>{plan.plannedBlocks?.length ?? plan.blockIds.length} bloques · Plan combinado</span><div className="choose-plan-chips">{(plan.plannedBlocks ?? []).map((block, index) => <span key={`${block.type}-${block.id}-${index}`}>{block.type === 'strength' ? <Dumbbell size={12}/> : <Activity size={12}/>} {block.name}</span>)}</div></div>
          <Link className="secondary-button" to={`/combinados?plan=${encodeURIComponent(plan.id)}`}>Iniciar / Ver plan <ArrowRight size={15}/></Link>
        </article>)}</div>}
    </section>
  </div>;
}
