import { useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Exercise } from '../../database/db';
import { Dumbbell, Plus, Search, Pencil, Trash2, X, ImagePlus, Filter } from 'lucide-react';

const muscleGroups = ['Pecho', 'Espalda', 'Piernas', 'Hombros', 'Bíceps', 'Tríceps', 'Abdominales', 'Glúteos', 'Gemelos', 'Antebrazos', 'Cuerpo completo', 'Otros'];
const equipmentTypes = ['Máquina', 'Mancuernas', 'Barra', 'Polea', 'Peso corporal', 'Bandas elásticas', 'Kettlebell', 'Otro'];

type FormState = {
  name: string;
  description: string;
  muscleGroup: string;
  equipment: string;
  image: string;
  notes: string;
};

const emptyForm: FormState = {
  name: '',
  description: '',
  muscleGroup: 'Pecho',
  equipment: 'Máquina',
  image: '',
  notes: ''
};

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });
}

export default function ExercisesPage() {
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray(), []);
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState('Todos');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [imageError, setImageError] = useState('');

  const filteredExercises = useMemo(() => {
    const list = exercises ?? [];
    const term = search.trim().toLocaleLowerCase('es');
    return list.filter((exercise) => {
      const matchesSearch = !term ||
        exercise.name.toLocaleLowerCase('es').includes(term) ||
        exercise.muscleGroup.toLocaleLowerCase('es').includes(term) ||
        exercise.equipment.toLocaleLowerCase('es').includes(term);
      const matchesMuscle = muscleFilter === 'Todos' || exercise.muscleGroup === muscleFilter;
      return matchesSearch && matchesMuscle;
    });
  }, [exercises, search, muscleFilter]);

  function openNewForm() {
    setEditingId(null);
    setForm(emptyForm);
    setImageError('');
    setIsFormOpen(true);
  }

  function openEditForm(exercise: Exercise) {
    setEditingId(exercise.id);
    setForm({
      name: exercise.name,
      description: exercise.description,
      muscleGroup: exercise.muscleGroup,
      equipment: exercise.equipment,
      image: exercise.image ?? '',
      notes: exercise.notes
    });
    setImageError('');
    setIsFormOpen(true);
  }

  async function handleImage(file?: File) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setImageError('Selecciona un archivo de imagen.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageError('La imagen no puede superar los 5 MB.');
      return;
    }
    try {
      const dataUrl = await readImage(file);
      setForm((current) => ({ ...current, image: dataUrl }));
      setImageError('');
    } catch {
      setImageError('No se pudo cargar la imagen.');
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) return;

    const existing = editingId ? await db.exercises.get(editingId) : undefined;
    const exercise: Exercise = {
      id: editingId ?? crypto.randomUUID(),
      name,
      description: form.description.trim(),
      muscleGroup: form.muscleGroup,
      equipment: form.equipment,
      image: form.image || undefined,
      notes: form.notes.trim(),
      createdAt: existing?.createdAt ?? new Date().toISOString()
    };

    await db.exercises.put(exercise);
    setIsFormOpen(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  async function handleDelete(exercise: Exercise) {
    const confirmed = window.confirm(`¿Quieres eliminar "${exercise.name}" de tu biblioteca?`);
    if (confirmed) await db.exercises.delete(exercise.id);
  }

  return (
    <div className="page">
      <div className="page-heading split">
        <div>
          <p className="eyebrow">BIBLIOTECA</p>
          <h1>Ejercicios</h1>
          <p className="muted">Crea tu catálogo personal de ejercicios.</p>
        </div>
        <button className="primary-button" onClick={openNewForm}><Plus size={18} /> Nuevo ejercicio</button>
      </div>

      <div className="exercise-toolbar">
        <label className="search-box exercise-search">
          <Search size={18} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por nombre, músculo o equipamiento..." />
        </label>
        <label className="filter-box">
          <Filter size={17} />
          <select value={muscleFilter} onChange={(event) => setMuscleFilter(event.target.value)}>
            <option value="Todos">Todos los músculos</option>
            {muscleGroups.map((group) => <option key={group} value={group}>{group}</option>)}
          </select>
        </label>
      </div>

      <div className="exercise-count">{filteredExercises.length} {filteredExercises.length === 1 ? 'ejercicio' : 'ejercicios'} {search || muscleFilter !== 'Todos' ? 'encontrados' : 'en tu biblioteca'}</div>

      {!exercises?.length ? (
        <div className="empty-state">
          <div className="empty-icon"><Dumbbell size={30} /></div>
          <h3>Tu biblioteca está vacía</h3>
          <p>Añade tu primer ejercicio. Después podrás incorporarlo a tantos grupos de entrenamiento como quieras.</p>
          <button className="primary-button empty-action" onClick={openNewForm}><Plus size={17} /> Crear primer ejercicio</button>
        </div>
      ) : filteredExercises.length === 0 ? (
        <div className="empty-state compact-empty"><h3>No hay resultados</h3><p>Prueba con otro término o cambia el filtro muscular.</p></div>
      ) : (
        <div className="exercise-grid">
          {filteredExercises.map((exercise) => (
            <article className="exercise-card" key={exercise.id}>
              <div className="exercise-image">
                {exercise.image ? <img src={exercise.image} alt={exercise.name} /> : <div className="exercise-placeholder"><Dumbbell size={30} /></div>}
                <span className="exercise-muscle">{exercise.muscleGroup}</span>
              </div>
              <div className="exercise-card-body">
                <div className="exercise-card-title"><h3>{exercise.name}</h3><span>{exercise.equipment}</span></div>
                {exercise.description && <p>{exercise.description}</p>}
                <div className="exercise-card-actions">
                  <button className="secondary-button" onClick={() => openEditForm(exercise)}><Pencil size={15} /> Editar</button>
                  <button className="icon-button danger-button" title="Eliminar ejercicio" aria-label={`Eliminar ${exercise.name}`} onClick={() => void handleDelete(exercise)}><Trash2 size={17} /></button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {isFormOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsFormOpen(false); }}>
          <section className="exercise-modal" role="dialog" aria-modal="true" aria-labelledby="exercise-form-title">
            <div className="modal-heading">
              <div><p className="eyebrow">{editingId ? 'BIBLIOTECA' : 'NUEVO ELEMENTO'}</p><h2 id="exercise-form-title">{editingId ? 'Editar ejercicio' : 'Crear ejercicio'}</h2></div>
              <button className="icon-button" onClick={() => setIsFormOpen(false)} aria-label="Cerrar"><X size={20}/></button>
            </div>
            <form onSubmit={handleSubmit}>
              <label className="form-label">Nombre del ejercicio *
                <input required maxLength={80} autoFocus value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Ej. Press de pecho" />
              </label>
              <div className="form-row">
                <label className="form-label">Grupo muscular
                  <select value={form.muscleGroup} onChange={(event) => setForm({ ...form, muscleGroup: event.target.value })}>
                    {muscleGroups.map((group) => <option key={group}>{group}</option>)}
                  </select>
                </label>
                <label className="form-label">Equipamiento
                  <select value={form.equipment} onChange={(event) => setForm({ ...form, equipment: event.target.value })}>
                    {equipmentTypes.map((type) => <option key={type}>{type}</option>)}
                  </select>
                </label>
              </div>
              <label className="form-label">Descripción
                <textarea rows={2} maxLength={500} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Descripción breve del ejercicio..." />
              </label>
              <label className="form-label">Observaciones personales
                <textarea rows={2} maxLength={500} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Ajustes, técnica o indicaciones..." />
              </label>
              <div className="form-label">Fotografía <span className="muted inline-muted">(opcional, máximo 5 MB)</span>
                <label className="image-upload">
                  {form.image ? <img src={form.image} alt="Vista previa del ejercicio" /> : <><ImagePlus size={23}/><span>Añadir fotografía</span></>}
                  <input type="file" accept="image/*" onChange={(event) => void handleImage(event.target.files?.[0])} />
                </label>
                {form.image && <button type="button" className="text-button" onClick={() => setForm({ ...form, image: '' })}>Quitar fotografía</button>}
                {imageError && <span className="field-error">{imageError}</span>}
              </div>
              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={() => setIsFormOpen(false)}>Cancelar</button>
                <button type="submit" className="primary-button">{editingId ? 'Guardar cambios' : 'Guardar ejercicio'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
