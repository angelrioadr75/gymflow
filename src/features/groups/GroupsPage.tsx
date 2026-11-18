import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, createDefaultConfiguration, type Exercise, type ExerciseConfiguration, type ExerciseGroup, type GroupExercise, type WorkoutExerciseLog, type AppPreferences } from '../../database/db';
import { fromKg, toKg, formatWeight } from '../../utils/weight';
import { Layers3, Plus, Pencil, Trash2, X, Dumbbell, Settings2, ArrowLeft, Search } from 'lucide-react';

type GroupForm = { name: string; description: string };
const emptyGroupForm: GroupForm = { name: '', description: '' };


export default function GroupsPage() {
  const navigate = useNavigate();
  const groups = useLiveQuery(() => db.groups.orderBy('name').toArray(), []);
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray(), []);
  const workoutLogs = useLiveQuery(() => db.workoutLogs.toArray(), []) ?? [];
  const completedSessions = useLiveQuery(() => db.sessions.where('status').equals('completed').toArray(), []) ?? [];
  const preferences = useLiveQuery(async () => await db.settings.get('preferences') as AppPreferences | undefined, []);
  const weightUnit = preferences?.weightUnit ?? 'kg';
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const groupExercises = useLiveQuery(
    () => selectedGroupId ? db.groupExercises.where('groupId').equals(selectedGroupId).toArray() : Promise.resolve([] as GroupExercise[]),
    [selectedGroupId]
  );

  const [groupModal, setGroupModal] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupForm, setGroupForm] = useState<GroupForm>(emptyGroupForm);
  const [addModal, setAddModal] = useState(false);
  const [exerciseSearch, setExerciseSearch] = useState('');
  const [configModal, setConfigModal] = useState(false);
  const [configTarget, setConfigTarget] = useState<GroupExercise | null>(null);
  const [config, setConfig] = useState<ExerciseConfiguration>(createDefaultConfiguration());

  const selectedGroup = groups?.find((group) => group.id === selectedGroupId);
  const exerciseMap = useMemo(() => new Map((exercises ?? []).map((exercise) => [exercise.id, exercise])), [exercises]);
  const previousPerformance = useMemo(() => {
    if (!configTarget) return null;
    const completedIds = new Set(completedSessions.map((session) => session.id));
    const candidates = workoutLogs.filter((log) => log.exerciseId === configTarget.exerciseId && completedIds.has(log.sessionId))
      .map((log) => ({ log, session: completedSessions.find((session) => session.id === log.sessionId) }))
      .filter((item) => Boolean(item.session) && item.log.setProgress.some((set) => set.completed))
      .sort((a, b) => ((b.session?.finishedAt ?? b.session?.startedAt) ?? '').localeCompare((a.session?.finishedAt ?? a.session?.startedAt) ?? ''));
    const latest = candidates[0];
    if (!latest?.session) return null;
    const sets = latest.log.setProgress.map((set, index) => ({ ...set, index })).filter((set) => set.completed);
    return { date: latest.session.finishedAt ?? latest.session.startedAt, sets };
  }, [configTarget, workoutLogs, completedSessions]);
  const attachedIds = new Set((groupExercises ?? []).map((item) => item.exerciseId));
  const availableExercises = (exercises ?? []).filter((exercise) =>
    !attachedIds.has(exercise.id) &&
    `${exercise.name} ${exercise.muscleGroup} ${exercise.equipment}`.toLocaleLowerCase('es').includes(exerciseSearch.toLocaleLowerCase('es').trim())
  );

  function openCreateGroup() {
    setEditingGroupId(null);
    setGroupForm(emptyGroupForm);
    setGroupModal(true);
  }

  function openEditGroup(group: ExerciseGroup) {
    setEditingGroupId(group.id);
    setGroupForm({ name: group.name, description: group.description });
    setGroupModal(true);
  }

  async function saveGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = groupForm.name.trim();
    if (!name) return;
    const existing = editingGroupId ? await db.groups.get(editingGroupId) : undefined;
    const group: ExerciseGroup = {
      id: editingGroupId ?? crypto.randomUUID(),
      name,
      description: groupForm.description.trim(),
      createdAt: existing?.createdAt ?? new Date().toISOString()
    };
    await db.groups.put(group);
    setGroupModal(false);
    setGroupForm(emptyGroupForm);
  }

  async function deleteGroup(group: ExerciseGroup) {
    if (!window.confirm(`¿Eliminar el grupo "${group.name}"? Los ejercicios de la biblioteca no se eliminarán.`)) return;
    await db.transaction('rw', db.groups, db.groupExercises, async () => {
      await db.groupExercises.where('groupId').equals(group.id).delete();
      await db.groups.delete(group.id);
    });
    if (selectedGroupId === group.id) setSelectedGroupId(null);
  }

  async function addExercise(exercise: Exercise) {
    if (!selectedGroupId) return;
    const item: GroupExercise = {
      id: crypto.randomUUID(),
      groupId: selectedGroupId,
      exerciseId: exercise.id,
      configuration: createDefaultConfiguration(),
      addedAt: new Date().toISOString()
    };
    await db.groupExercises.add(item);
  }

  function openConfiguration(item: GroupExercise) {
    setConfigTarget(item);
    setConfig(structuredClone(item.configuration));
    setConfigModal(true);
  }

  function updateSeriesCount(count: number) {
    const safeCount = Math.max(1, Math.min(20, count));
    setConfig((current) => ({
      ...current,
      seriesCount: safeCount,
      repsPerSet: Array.from({ length: safeCount }, (_, index) => current.repsPerSet[index] ?? current.repsPerSet.at(-1) ?? 12),
      initialWeights: Array.from({ length: safeCount }, (_, index) => current.initialWeights[index] ?? current.initialWeights.at(-1) ?? 0)
    }));
  }

  function updateRep(index: number, value: number) {
    setConfig((current) => ({ ...current, repsPerSet: current.repsPerSet.map((rep, i) => i === index ? value : rep) }));
  }

  function updateWeight(index: number, value: number) {
    setConfig((current) => ({ ...current, initialWeights: current.initialWeights.map((weight, i) => i === index ? toKg(value, weightUnit) : weight) }));
  }

  function updateLadderStep(index: number, key: 'reps' | 'restAfterSeconds', value: number) {
    setConfig((current) => ({
      ...current,
      ladderSteps: current.ladderSteps.map((step, i) => i === index ? { ...step, [key]: value } : step)
    }));
  }

  function addLadderStep() {
    setConfig((current) => [...current.ladderSteps, { reps: (current.ladderSteps.at(-1)?.reps ?? 0) + 1, restAfterSeconds: 15 }].length > 20
      ? current
      : { ...current, ladderSteps: [...current.ladderSteps, { reps: (current.ladderSteps.at(-1)?.reps ?? 0) + 1, restAfterSeconds: 15 }] });
  }

  function removeLadderStep(index: number) {
    setConfig((current) => current.ladderSteps.length <= 1 ? current : { ...current, ladderSteps: current.ladderSteps.filter((_, i) => i !== index) });
  }

  function applyPreviousWeights() {
    if (!previousPerformance?.sets.length) return;
    setConfig((current) => ({
      ...current,
      initialWeights: current.initialWeights.map((weight, index) => previousPerformance.sets[index]?.weightKg ?? weight)
    }));
  }

  async function saveConfiguration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!configTarget) return;
    await db.groupExercises.update(configTarget.id, { configuration: config });
    setConfigModal(false);
    setConfigTarget(null);
  }


  async function startWorkout() {
    if (!selectedGroup || !groupExercises?.length) return;
    const exerciseRecords = await db.exercises.bulkGet(groupExercises.map((item) => item.exerciseId));
    const now = new Date().toISOString();
    const sessionId = crypto.randomUUID();
    const logs: WorkoutExerciseLog[] = groupExercises.flatMap((item, index) => {
      const exercise = exerciseRecords[index];
      if (!exercise) return [];
      const configuration = structuredClone(item.configuration);
      return [{
        id: crypto.randomUUID(),
        sessionId,
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        muscleGroup: exercise.muscleGroup,
        equipment: exercise.equipment,
        image: exercise.image,
        configuration,
        status: 'pending' as const,
        setProgress: Array.from({ length: configuration.seriesCount }, (_, setIndex) => ({
          weightKg: configuration.initialWeights[setIndex] ?? 0,
          completed: false,
          completedReps: [],
          ladderBlockIndex: 0
        })),
        position: index
      }];
    });
    if (!logs.length) {
      window.alert('Este grupo no tiene ejercicios disponibles para iniciar.');
      return;
    }
    await db.transaction('rw', db.sessions, db.workoutLogs, async () => {
      await db.sessions.add({
        id: sessionId,
        groupId: selectedGroup.id,
        groupName: selectedGroup.name,
        startedAt: now,
        status: 'in_progress',
        notes: ''
      });
      await db.workoutLogs.bulkAdd(logs);
    });
    navigate(`/entrenamiento/${sessionId}`);
  }

  async function removeExercise(item: GroupExercise) {
    const exercise = exerciseMap.get(item.exerciseId);
    if (!window.confirm(`¿Quitar "${exercise?.name ?? 'este ejercicio'}" de este grupo?`)) return;
    await db.groupExercises.delete(item.id);
  }

  return (
    <div className="page">
      {selectedGroup ? (
        <>
          <div className="page-heading">
            <button className="back-link" onClick={() => setSelectedGroupId(null)}><ArrowLeft size={16}/> Volver a grupos</button>
            <div className="group-detail-heading">
              <div><p className="eyebrow">GRUPO DE ENTRENAMIENTO</p><h1>{selectedGroup.name}</h1><p className="muted">{selectedGroup.description || 'Selecciona los ejercicios que formarán parte de este grupo.'}</p></div>
              <div className="group-detail-buttons">
                <button className="secondary-button" onClick={() => { setExerciseSearch(''); setAddModal(true); }}><Plus size={18}/> Añadir ejercicio</button>
                <button className="primary-button" onClick={() => void startWorkout()} disabled={!groupExercises?.length}><Dumbbell size={18}/> Iniciar entrenamiento</button>
              </div>
            </div>
          </div>
          <div className="group-detail-note"><Dumbbell size={17}/><span>Esta lista organiza el grupo, pero <strong>no establece un orden obligatorio</strong>. Durante el entrenamiento elegirás cada ejercicio manualmente.</span></div>
          {!groupExercises?.length ? (
            <div className="empty-state"><div className="empty-icon"><Dumbbell size={30}/></div><h3>Este grupo todavía no tiene ejercicios</h3><p>Añade ejercicios de tu biblioteca y configura series, repeticiones y descansos para este grupo.</p><button className="primary-button empty-action" onClick={() => setAddModal(true)}><Plus size={17}/> Añadir primer ejercicio</button></div>
          ) : (
            <div className="group-exercise-list">
              {groupExercises.map((item) => {
                const exercise = exerciseMap.get(item.exerciseId);
                if (!exercise) return null;
                const c = item.configuration;
                const summary = c.mode === 'equal'
                  ? `${c.seriesCount} series · ${c.repsPerSet[0] ?? 12} repeticiones`
                  : c.mode === 'different'
                    ? `${c.seriesCount} series · ${c.repsPerSet.join(' / ')} repeticiones`
                    : `${c.seriesCount} series · Escalera ${c.ladderSteps.map((step) => step.reps).join('-')}`;
                return <article className="group-exercise-card" key={item.id}>
                  <div className="group-exercise-thumb">{exercise.image ? <img src={exercise.image} alt={exercise.name}/> : <Dumbbell size={24}/>}</div>
                  <div className="group-exercise-info"><h3>{exercise.name}</h3><span>{exercise.muscleGroup} · {exercise.equipment}</span><p>{summary}</p></div>
                  <div className="group-exercise-actions"><button className="secondary-button" onClick={() => openConfiguration(item)}><Settings2 size={15}/> Configurar</button><button className="icon-button danger-button" title="Quitar del grupo" onClick={() => void removeExercise(item)}><Trash2 size={17}/></button></div>
                </article>;
              })}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="page-heading split">
            <div><p className="eyebrow">PLANIFICACIÓN</p><h1>Grupos</h1><p className="muted">Organiza tus ejercicios en rutinas flexibles.</p></div>
            <button className="primary-button" onClick={openCreateGroup}><Plus size={18}/> Nuevo grupo</button>
          </div>
          {!groups?.length ? (
            <div className="empty-state"><div className="empty-icon"><Layers3 size={30}/></div><h3>Aún no tienes grupos</h3><p>Crea grupos como Pecho, Espalda o Piernas. Después añadirás ejercicios de tu biblioteca y configurarás cómo quieres entrenarlos.</p><button className="primary-button empty-action" onClick={openCreateGroup}><Plus size={17}/> Crear primer grupo</button></div>
          ) : (
            <div className="group-grid">
              {groups.map((group) => {
                return <article className="group-card" key={group.id}>
                  <div className="group-card-top"><div className="group-icon"><Layers3 size={22}/></div><div className="group-card-actions"><button className="icon-button" title="Editar grupo" onClick={() => openEditGroup(group)}><Pencil size={16}/></button><button className="icon-button danger-button" title="Eliminar grupo" onClick={() => void deleteGroup(group)}><Trash2 size={16}/></button></div></div>
                  <h3>{group.name}</h3><p>{group.description || 'Sin descripción'}</p>
                  <div className="group-card-bottom"><span>Grupo de entrenamiento</span><button className="text-link-button" onClick={() => setSelectedGroupId(group.id)}>Gestionar <span>→</span></button></div>
                </article>;
              })}
            </div>
          )}
        </>
      )}

      {groupModal && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setGroupModal(false); }}><section className="exercise-modal small-modal" role="dialog" aria-modal="true">
        <div className="modal-heading"><div><p className="eyebrow">PLANIFICACIÓN</p><h2>{editingGroupId ? 'Editar grupo' : 'Crear grupo'}</h2></div><button className="icon-button" onClick={() => setGroupModal(false)}><X size={20}/></button></div>
        <form onSubmit={(e) => void saveGroup(e)}>
          <label className="form-label">Nombre del grupo *<input autoFocus required maxLength={60} value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} placeholder="Ej. Pecho"/></label>
          <label className="form-label">Descripción<textarea rows={3} maxLength={300} value={groupForm.description} onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })} placeholder="Ej. Rutina de pecho y ejercicios complementarios"/></label>
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setGroupModal(false)}>Cancelar</button><button type="submit" className="primary-button">{editingGroupId ? 'Guardar cambios' : 'Crear grupo'}</button></div>
        </form>
      </section></div>}

      {addModal && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setAddModal(false); }}><section className="exercise-modal" role="dialog" aria-modal="true">
        <div className="modal-heading"><div><p className="eyebrow">BIBLIOTECA</p><h2>Añadir ejercicios</h2></div><button className="icon-button" onClick={() => setAddModal(false)}><X size={20}/></button></div>
        <label className="search-box exercise-search"><Search size={18}/><input value={exerciseSearch} onChange={(e) => setExerciseSearch(e.target.value)} placeholder="Buscar ejercicios..."/></label>
        {!exercises?.length ? <div className="empty-state compact-empty"><h3>No tienes ejercicios todavía</h3><p>Primero crea ejercicios en la sección Ejercicios.</p></div> : !availableExercises.length ? <div className="empty-state compact-empty"><h3>No hay ejercicios disponibles</h3><p>Quizá ya has añadido todos los ejercicios de la biblioteca a este grupo.</p></div> : <div className="available-exercise-list">
          {availableExercises.map((exercise) => <div className="available-exercise" key={exercise.id}><div className="available-thumb">{exercise.image ? <img src={exercise.image} alt={exercise.name}/> : <Dumbbell size={19}/>}</div><div className="available-info"><strong>{exercise.name}</strong><span>{exercise.muscleGroup} · {exercise.equipment}</span></div><button className="icon-button add-round" title={`Añadir ${exercise.name}`} onClick={() => void addExercise(exercise)}><Plus size={18}/></button></div>)}
        </div>}
        <div className="modal-actions"><button className="primary-button" onClick={() => setAddModal(false)}>Terminar</button></div>
      </section></div>}

      {configModal && configTarget && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setConfigModal(false); }}><section className="exercise-modal config-modal" role="dialog" aria-modal="true">
        <div className="modal-heading"><div><p className="eyebrow">CONFIGURACIÓN DEL EJERCICIO</p><h2>{exerciseMap.get(configTarget.exerciseId)?.name}</h2></div><button className="icon-button" onClick={() => setConfigModal(false)}><X size={20}/></button></div>
        <form onSubmit={(e) => void saveConfiguration(e)}>
          <label className="form-label">Modalidad de entrenamiento
            <select value={config.mode} onChange={(e) => setConfig({ ...config, mode: e.target.value as ExerciseConfiguration['mode'] })}>
              <option value="equal">Repeticiones iguales</option><option value="different">Repeticiones diferentes</option><option value="ladder">Series en escalera</option>
            </select>
          </label>
          <label className="form-label">Número de series
            <input type="number" min="1" max="20" value={config.seriesCount} onChange={(e) => updateSeriesCount(Number(e.target.value))}/>
          </label>
          {config.mode === 'equal' && <div className="config-panel"><h3>Repeticiones en todas las series</h3><label className="mini-field">Repeticiones por serie<input type="number" min="1" max="500" value={config.repsPerSet[0] ?? 12} onChange={(e) => { const value = Number(e.target.value); setConfig((current) => ({ ...current, repsPerSet: Array.from({ length: current.seriesCount }, () => value) })); }}/></label></div>}
          {config.mode === 'different' && <div className="config-panel"><h3>Repeticiones de cada serie</h3><div className="config-series-grid">{config.repsPerSet.map((rep, index) => <label className="mini-field" key={index}>Serie {index + 1}<input type="number" min="1" max="500" value={rep} onChange={(e) => updateRep(index, Number(e.target.value))}/></label>)}</div></div>}
          {config.mode === 'ladder' && <div className="config-panel"><div className="config-panel-heading"><h3>Bloques de la escalera</h3><button type="button" className="text-link-button" onClick={addLadderStep}><Plus size={14}/> Añadir bloque</button></div>
            {config.ladderSteps.map((step, index) => <div className="ladder-config-row" key={index}><span className="ladder-index">{index + 1}</span><label className="mini-field">Repeticiones<input type="number" min="1" max="500" value={step.reps} onChange={(e) => updateLadderStep(index, 'reps', Number(e.target.value))}/></label><label className="mini-field">Descanso después (seg.)<input type="number" min="0" max="3600" value={step.restAfterSeconds} onChange={(e) => updateLadderStep(index, 'restAfterSeconds', Number(e.target.value))}/></label><button type="button" className="icon-button danger-button" disabled={config.ladderSteps.length <= 1} onClick={() => removeLadderStep(index)}><Trash2 size={15}/></button></div>)}
          </div>}
          {previousPerformance && <div className="previous-performance-panel"><div><strong>Último entrenamiento de este ejercicio</strong><span>{new Date(previousPerformance.date).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div><div className="previous-weight-list">{previousPerformance.sets.map((set) => <span key={set.index}>Serie {set.index + 1}: <b>{formatWeight(set.weightKg, weightUnit)}</b></span>)}</div><button type="button" className="text-link-button" onClick={applyPreviousWeights}>Usar estos pesos como referencia</button></div>}
          <div className="config-panel"><h3>Peso inicial por serie ({weightUnit})</h3><p className="muted config-help">Es una referencia inicial. Durante el entrenamiento podrás modificar el peso de cada serie.</p><div className="config-series-grid">{config.initialWeights.map((weight, index) => <label className="mini-field" key={index}>Serie {index + 1}<input type="number" min="0" max="1000" step="0.5" value={fromKg(weight, weightUnit)} onChange={(e) => updateWeight(index, Number(e.target.value))}/></label>)}</div></div>
          <div className="form-row"><label className="form-label">Descanso entre series (seg.)<input type="number" min="0" max="3600" value={config.restBetweenSetsSeconds} onChange={(e) => setConfig({ ...config, restBetweenSetsSeconds: Number(e.target.value) })}/></label><label className="form-label">Descanso entre ejercicios (seg.)<input type="number" min="0" max="3600" value={config.restBetweenExercisesSeconds} onChange={(e) => setConfig({ ...config, restBetweenExercisesSeconds: Number(e.target.value) })}/></label></div>
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setConfigModal(false)}>Cancelar</button><button type="submit" className="primary-button">Guardar configuración</button></div>
        </form>
      </section></div>}
    </div>
  );
}
