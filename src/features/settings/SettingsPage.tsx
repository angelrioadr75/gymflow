import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, CheckCircle2, Database, Download, HardDrive, Info, RotateCcw, Settings2, Upload, Weight } from 'lucide-react';
import { db, type AppPreferences } from '../../database/db';
import type { WeightUnit } from '../../utils/weight';

const APP_VERSION = '1.1.0';
const TABLE_NAMES = ['exercises', 'groups', 'groupExercises', 'sessions', 'workoutLogs', 'settings', 'cardioRoutines', 'cardioSessions', 'combinedSessions'] as const;
const LEGACY_TABLE_NAMES = ['exercises', 'groups', 'groupExercises', 'sessions', 'workoutLogs', 'settings'] as const;
type BackupPayload = {
  app: 'GymFlow';
  schemaVersion: 1;
  exportedAt: string;
  data: Record<(typeof LEGACY_TABLE_NAMES)[number], unknown[]> & Partial<Record<'cardioRoutines' | 'cardioSessions' | 'combinedSessions', unknown[]>>;
};

function defaultPreferences(): AppPreferences {
  return { id: 'preferences', weightUnit: 'kg', compactMode: false };
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function validateBackup(value: unknown): value is BackupPayload {
  if (!isRecord(value) || value.app !== 'GymFlow' || value.schemaVersion !== 1 || !isRecord(value.data)) return false;
  const data = value.data;
  return LEGACY_TABLE_NAMES.every((name) => Array.isArray(data[name])) &&
    ['cardioRoutines', 'cardioSessions', 'combinedSessions'].every((name) => data[name] === undefined || Array.isArray(data[name]));
}

export default function SettingsPage() {
  const preferences = useLiveQuery(async () => await db.settings.get('preferences') as AppPreferences | undefined, []) ?? defaultPreferences();
  const [message, setMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const counts = useLiveQuery(async () => ({
    exercises: await db.exercises.count(),
    groups: await db.groups.count(),
    sessions: await db.sessions.count(),
    logs: await db.workoutLogs.count()
  }), []) ?? { exercises: 0, groups: 0, sessions: 0, logs: 0 };

  async function savePreference(key: 'weightUnit' | 'compactMode', value: WeightUnit | boolean) {
    const current = await db.settings.get('preferences') as AppPreferences | undefined;
    const next = { ...defaultPreferences(), ...current, [key]: value } as AppPreferences;
    await db.settings.put(next);
    setMessage({ type: 'success', text: 'Preferencias guardadas en este dispositivo.' });
  }

  async function exportBackup() {
    setBusy(true);
    setMessage(null);
    try {
      const [exercises, groups, groupExercises, sessions, workoutLogs, settings, cardioRoutines, cardioSessions, combinedSessions] = await Promise.all([
        db.exercises.toArray(), db.groups.toArray(), db.groupExercises.toArray(), db.sessions.toArray(), db.workoutLogs.toArray(), db.settings.toArray(), db.cardioRoutines.toArray(), db.cardioSessions.toArray(), db.combinedSessions.toArray()
      ]);
      const backup: BackupPayload = {
        app: 'GymFlow', schemaVersion: 1, exportedAt: new Date().toISOString(),
        data: { exercises, groups, groupExercises, sessions, workoutLogs, settings, cardioRoutines, cardioSessions, combinedSessions }
      };
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `gymflow-copia-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setMessage({ type: 'success', text: 'Copia de seguridad descargada correctamente.' });
    } catch {
      setMessage({ type: 'error', text: 'No se ha podido crear la copia de seguridad. Inténtalo de nuevo.' });
    } finally { setBusy(false); }
  }

  async function importBackup(file?: File) {
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      if (file.size > 50 * 1024 * 1024) throw new Error('El archivo supera el límite de 50 MB.');
      const parsed: unknown = JSON.parse(await file.text());
      if (!validateBackup(parsed)) throw new Error('El archivo no es una copia de seguridad válida de GymFlow.');
      const rowArrays = parsed.data as Record<string, unknown[]>;
      for (const name of TABLE_NAMES) {
        const rows = rowArrays[name] ?? [];
        if (!Array.isArray(rows) || rows.some((row) => !isRecord(row) || typeof row.id !== 'string')) {
          throw new Error(`La copia contiene registros no válidos en ${name}.`);
        }
      }
      const confirmed = window.confirm('La restauración sustituirá todos los datos actuales de GymFlow por los de la copia. Se recomienda descargar primero una copia de seguridad del estado actual. ¿Quieres continuar?');
      if (!confirmed) return;
      await db.transaction('rw', [db.exercises, db.groups, db.groupExercises, db.sessions, db.workoutLogs, db.settings, db.cardioRoutines, db.cardioSessions, db.combinedSessions], async () => {
        await Promise.all([db.exercises.clear(), db.groups.clear(), db.groupExercises.clear(), db.sessions.clear(), db.workoutLogs.clear(), db.settings.clear(), db.cardioRoutines.clear(), db.cardioSessions.clear(), db.combinedSessions.clear()]);
        if (rowArrays.exercises.length) await db.exercises.bulkAdd(rowArrays.exercises as never[]);
        if (rowArrays.groups.length) await db.groups.bulkAdd(rowArrays.groups as never[]);
        if (rowArrays.groupExercises.length) await db.groupExercises.bulkAdd(rowArrays.groupExercises as never[]);
        if (rowArrays.sessions.length) await db.sessions.bulkAdd(rowArrays.sessions as never[]);
        if (rowArrays.workoutLogs.length) await db.workoutLogs.bulkAdd(rowArrays.workoutLogs as never[]);
        if (rowArrays.settings.length) await db.settings.bulkAdd(rowArrays.settings as never[]);
        if (rowArrays.cardioRoutines?.length) await db.cardioRoutines.bulkAdd(rowArrays.cardioRoutines as never[]);
        if (rowArrays.cardioSessions?.length) await db.cardioSessions.bulkAdd(rowArrays.cardioSessions as never[]);
        if (rowArrays.combinedSessions?.length) await db.combinedSessions.bulkAdd(rowArrays.combinedSessions as never[]);
      });
      setMessage({ type: 'success', text: 'Copia restaurada correctamente. GymFlow ya contiene los datos recuperados.' });
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'No se ha podido restaurar la copia.' });
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  return <div className="page settings-page">
    <div className="page-heading"><div><p className="eyebrow">PERSONALIZA TU APLICACIÓN</p><h1>Ajustes</h1><p className="muted">Configura GymFlow y protege tus datos de entrenamiento.</p></div></div>

    {message && <div className={`settings-feedback ${message.type}`} role="status">{message.type === 'success' ? <CheckCircle2 size={18}/> : <AlertTriangle size={18}/>}<span>{message.text}</span></div>}

    <section className="settings-section">
      <div className="settings-section-title"><div className="settings-section-icon"><Database size={19}/></div><div><h2>Copias de seguridad</h2><p>Guarda todos tus datos en un archivo que podrás recuperar más adelante.</p></div></div>
      <div className="settings-backup-grid">
        <article className="settings-action-card"><div className="settings-action-icon"><Download size={20}/></div><h3>Crear copia de seguridad</h3><p>Descarga ejercicios, grupos, configuraciones, sesiones, pesos, estadísticas y preferencias.</p><button className="primary-button" onClick={() => void exportBackup()} disabled={busy}><Download size={16}/> Descargar copia</button></article>
        <article className="settings-action-card"><div className="settings-action-icon"><RotateCcw size={20}/></div><h3>Restaurar copia</h3><p>Recupera GymFlow desde un archivo JSON creado anteriormente. Sustituirá los datos actuales.</p><button className="secondary-button" onClick={() => fileInput.current?.click()} disabled={busy}><Upload size={16}/> Seleccionar archivo</button><input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(event) => void importBackup(event.target.files?.[0])}/></article>
      </div>
      <p className="settings-note"><AlertTriangle size={14}/> Recomendación: descarga una copia periódicamente y guárdala también fuera del dispositivo.</p>
    </section>

    <section className="settings-section">
      <div className="settings-section-title"><div className="settings-section-icon"><Settings2 size={19}/></div><div><h2>Preferencias</h2><p>Adapta la presentación de los datos a tu forma de entrenar.</p></div></div>
      <div className="settings-preference-row"><div className="settings-preference-label"><Weight size={18}/><div><strong>Unidad de peso</strong><span>Los datos se guardan internamente en kilogramos y se convierten al mostrarlos.</span></div></div><select value={preferences.weightUnit} onChange={(event) => void savePreference('weightUnit', event.target.value as WeightUnit)} aria-label="Unidad de peso"><option value="kg">Kilogramos (kg)</option><option value="lb">Libras (lb)</option></select></div>
      <div className="settings-preference-row"><div className="settings-preference-label"><Settings2 size={18}/><div><strong>Diseño compacto</strong><span>Reduce ligeramente los espacios entre elementos.</span></div></div><label className="settings-switch"><input type="checkbox" checked={preferences.compactMode} onChange={(event) => void savePreference('compactMode', event.target.checked)}/><span/></label></div>
    </section>

    <section className="settings-section">
      <div className="settings-section-title"><div className="settings-section-icon"><HardDrive size={19}/></div><div><h2>Datos de este dispositivo</h2><p>Resumen del contenido almacenado localmente en GymFlow.</p></div></div>
      <div className="settings-data-grid"><div><strong>{counts.exercises}</strong><span>Ejercicios</span></div><div><strong>{counts.groups}</strong><span>Grupos</span></div><div><strong>{counts.sessions}</strong><span>Sesiones</span></div><div><strong>{counts.logs}</strong><span>Registros de ejercicios</span></div></div>
      <p className="settings-note"><Info size={14}/> Los datos se almacenan en este navegador. Borrar sus datos de sitio puede eliminarlos; conserva siempre una copia de seguridad.</p>
    </section>

    <section className="settings-section settings-about"><div className="settings-section-title"><div className="settings-section-icon"><Info size={19}/></div><div><h2>Acerca de GymFlow</h2><p>Tu diario personal de entrenamiento.</p></div></div><div className="settings-about-row"><div><strong>GymFlow</strong><span>Aplicación de seguimiento de entrenamiento</span></div><span className="settings-version">Versión {APP_VERSION}</span></div><div className="settings-about-row"><div><strong>Almacenamiento</strong><span>Base de datos local IndexedDB (Dexie)</span></div><span className="settings-version">En este dispositivo</span></div></section>
  </div>;
}
