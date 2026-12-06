import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Activity, ArrowDown, ArrowUp, Check, ClipboardList, Dumbbell, Layers3, Plus, Trash2, Waves } from 'lucide-react';
import { db, type CombinedSession } from '../../database/db';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

type Block = { id: string; type: 'strength' | 'cardio'; name: string };

export default function CombinedPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const selectedPlanId = searchParams.get('plan');
  const groups = useLiveQuery(() => db.groups.orderBy('name').toArray(), []) ?? [];
  const routines = useLiveQuery(() => db.cardioRoutines.orderBy('name').toArray(), []) ?? [];
  const plans = useLiveQuery(() => db.combinedSessions.orderBy('startedAt').reverse().toArray(), []) ?? [];
  const [name, setName] = useState('');
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [kind, setKind] = useState<'strength' | 'cardio'>('strength');
  const [selectedId, setSelectedId] = useState('');
  const [message, setMessage] = useState('');
  const options = useMemo(() => kind === 'strength' ? groups.map(x => ({ id: x.id, name: x.name })) : routines.map(x => ({ id: x.id, name: x.name })), [kind, groups, routines]);
  const saved = plans.filter(p => p.status === 'planned');

  function addBlock() {
    const item = options.find(x => x.id === selectedId);
    if (!item) return;
    if (blocks.some(x => x.id === item.id && x.type === kind)) { setMessage('Ese bloque ya está incluido en el plan.'); return; }
    setBlocks(v => [...v, { ...item, type: kind }]); setSelectedId(''); setMessage('');
  }
  function move(index: number, delta: -1 | 1) {
    setBlocks(v => { const target = index + delta; if (target < 0 || target >= v.length) return v; const next = [...v]; [next[index], next[target]] = [next[target], next[index]]; return next; });
  }
  async function save() {
    if (!name.trim()) { setMessage('Escribe un nombre para el entrenamiento.'); return; }
    if (blocks.length < 2) { setMessage('Añade al menos dos bloques para crear un combinado.'); return; }
    const plan: CombinedSession = { id: crypto.randomUUID(), name: name.trim(), startedAt: new Date().toISOString(), status: 'planned', blockIds: blocks.map(x => x.id), plannedBlocks: blocks.map(x => ({ ...x })) };
    await db.combinedSessions.add(plan); setName(''); setBlocks([]); setMessage('Plan guardado correctamente.');
  }
  async function startPlan(plan: CombinedSession) {
    if (!plan.plannedBlocks?.length) { setMessage('Este plan no tiene bloques configurados.'); return; }
    const ongoing = await db.combinedSessions.where('status').equals('in_progress').first();
    if (ongoing) { navigate(`/combinados/sesion/${ongoing.id}`); return; }
    const id = crypto.randomUUID();
    await db.combinedSessions.add({ id, name: plan.name, startedAt: new Date().toISOString(), status: 'in_progress', blockIds: plan.plannedBlocks.map(() => ''), plannedBlocks: structuredClone(plan.plannedBlocks), currentBlockIndex: 0 });
    navigate(`/combinados/sesion/${id}`);
  }
  async function remove(plan: CombinedSession) {
    if (window.confirm(`¿Eliminar el plan «${plan.name}»? No se borrarán sesiones realizadas.`)) await db.combinedSessions.delete(plan.id);
  }

  return <div className="page combined-page">
    <div className="page-heading"><div><p className="eyebrow">FUERZA + CARDIO</p><h1>Entrenamientos combinados</h1><p className="muted">Diseña una sesión con varios bloques y decide el orden antes de empezar.</p></div></div>
    <section className="combined-section">
      <div className="combined-section-heading"><div className="combined-heading-icon"><ClipboardList size={20}/></div><div><h2>Crear un plan</h2><p>Combina tus grupos de fuerza y tus rutinas de cardio.</p></div></div>
      <div className="combined-form-card">
        <label className="combined-label" htmlFor="combined-name">Nombre del entrenamiento</label>
        <input id="combined-name" className="combined-input" value={name} onChange={e => setName(e.target.value)} placeholder="Ej. Fuerza + cinta" maxLength={60}/>
        <div className="combined-picker-grid">
          <div><label className="combined-label" htmlFor="block-kind">Tipo de bloque</label><select id="block-kind" className="combined-input" value={kind} onChange={e => { setKind(e.target.value as 'strength' | 'cardio'); setSelectedId(''); }}><option value="strength">Fuerza · Grupo</option><option value="cardio">Cardio · Rutina</option></select></div>
          <div><label className="combined-label" htmlFor="block-select">Selecciona un bloque</label><select id="block-select" className="combined-input" value={selectedId} onChange={e => setSelectedId(e.target.value)}><option value="">Elige una opción...</option>{options.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
        </div>
        <button className="primary-button combined-add-button" onClick={addBlock} disabled={!selectedId}><Plus size={17}/> Añadir bloque</button>
        {kind === 'strength' && groups.length === 0 && <p className="combined-hint">Todavía no tienes grupos de fuerza. Créalo primero en «Grupos».</p>}
        {kind === 'cardio' && routines.length === 0 && <p className="combined-hint">Todavía no tienes rutinas de cardio. Créala primero en «Cardio».</p>}
      </div>
      <div className="combined-order-header"><div><h3>Orden del entrenamiento</h3><p className="muted">Usa las flechas para cambiar la secuencia.</p></div><span className="combined-count">{blocks.length} {blocks.length === 1 ? 'bloque' : 'bloques'}</span></div>
      {blocks.length === 0 ? <div className="combined-empty"><div className="combined-empty-icon"><Layers3 size={25}/></div><strong>Tu entrenamiento está vacío</strong><p>Añade al menos dos bloques para preparar un combinado.</p></div> :
        <ol className="combined-block-list">{blocks.map((b, i) => { const strength = b.type === 'strength'; const Icon = strength ? Dumbbell : Activity; return <li className="combined-block-card" key={`${b.type}-${b.id}`}><span className="combined-block-number">{i + 1}</span><div className={`combined-block-icon ${strength ? 'strength' : 'cardio'}`}><Icon size={19}/></div><div className="combined-block-info"><strong>{b.name}</strong><span>{strength ? 'Fuerza · Grupo de ejercicios' : 'Cardio · Rutina de intervalos'}</span></div><div className="combined-block-actions"><button className="icon-button" aria-label={`Subir ${b.name}`} title="Subir" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={17}/></button><button className="icon-button" aria-label={`Bajar ${b.name}`} title="Bajar" disabled={i === blocks.length - 1} onClick={() => move(i, 1)}><ArrowDown size={17}/></button><button className="icon-button danger" aria-label={`Quitar ${b.name}`} title="Quitar" onClick={() => setBlocks(v => v.filter((_, j) => j !== i))}><Trash2 size={17}/></button></div></li>; })}</ol>}
      <div className="combined-save-row"><button className="primary-button" onClick={() => void save()} disabled={!name.trim() || blocks.length < 2}><Check size={17}/> Guardar plan</button>{message && <span className="combined-feedback" role="status">{message}</span>}</div>
    </section>
    <section className="combined-section">
      <div className="combined-section-heading"><div className="combined-heading-icon"><ClipboardList size={20}/></div><div><h2>Planes guardados</h2><p>Tus combinaciones listas para utilizar.</p></div><span className="combined-count">{saved.length}</span></div>
      {saved.length === 0 ? <div className="combined-empty compact"><div className="combined-empty-icon"><Waves size={24}/></div><strong>Aún no tienes planes guardados</strong><p>Cuando guardes tu primera combinación, aparecerá aquí.</p></div> :
        <div className="combined-saved-list">{saved.map(p => <article className={`combined-saved-card ${selectedPlanId === p.id ? 'selected' : ''}`} key={p.id} id={`plan-${p.id}`}><div className="combined-saved-top"><div><h3>{p.name}</h3><p>{p.plannedBlocks?.length ?? p.blockIds.length} bloques · {selectedPlanId === p.id ? 'Plan seleccionado' : 'Plan preparado'}</p></div><button className="icon-button danger" aria-label={`Eliminar ${p.name}`} title="Eliminar plan" onClick={() => void remove(p)}><Trash2 size={17}/></button></div><button className="primary-button" onClick={() => void startPlan(p)}><Check size={16}/> Iniciar entrenamiento</button><div className="combined-saved-flow">{(p.plannedBlocks ?? []).map((b, i) => <span className="combined-saved-chip" key={`${b.type}-${b.id}-${i}`}>{b.type === 'strength' ? <Dumbbell size={14}/> : <Activity size={14}/>} {b.name}</span>)}</div></article>)}</div>}
      <p className="combined-footnote">Puedes iniciar un plan guardado o continuar una sesión en curso.</p>
      {plans.filter(p => p.status === 'in_progress').map(p => <p key={p.id}><Link className="primary-button" to={`/combinados/sesion/${p.id}`}>Continuar: {p.name}</Link></p>)}
    </section>
  </div>;
}
