import Dexie, { type EntityTable } from 'dexie';

export type Exercise = {
  id: string;
  name: string;
  description: string;
  muscleGroup: string;
  equipment: string;
  image?: string;
  notes: string;
  createdAt: string;
};

export type ExerciseGroup = {
  id: string;
  name: string;
  description: string;
  createdAt: string;
};

export type LadderStep = {
  reps: number;
  restAfterSeconds: number;
};

export type ExerciseConfiguration = {
  mode: 'equal' | 'different' | 'ladder';
  seriesCount: number;
  repsPerSet: number[];
  ladderSteps: LadderStep[];
  initialWeights: number[];
  restBetweenSetsSeconds: number;
  restBetweenExercisesSeconds: number;
};

export type GroupExercise = {
  id: string;
  groupId: string;
  exerciseId: string;
  configuration: ExerciseConfiguration;
  addedAt: string;
};

export type WorkoutSession = {
  id: string;
  groupId?: string;
  groupName: string;
  startedAt: string;
  finishedAt?: string;
  status: 'in_progress' | 'completed' | 'interrupted';
  notes: string;
  /** Identificador de la sesión combinada a la que pertenece, si procede. */
  combinedSessionId?: string;
};

export type WorkoutSetProgress = {
  weightKg: number;
  completed: boolean;
  completedAt?: string;
  completedReps: number[];
  ladderBlockIndex: number;
};


export type CardioInterval = {
  id: string;
  durationSeconds: number;
  speedKmh: number;
  inclinePercent: number;
};

export type CardioRoutine = {
  id: string;
  name: string;
  description: string;
  intervals: CardioInterval[];
  createdAt: string;
  updatedAt: string;
};

export type CardioIntervalLog = CardioInterval & {
  position: number;
  startedAt: string;
  finishedAt?: string;
  elapsedSeconds: number;
};

export type CardioSession = {
  id: string;
  routineId?: string;
  routineName: string;
  startedAt: string;
  finishedAt?: string;
  status: 'in_progress' | 'completed' | 'interrupted';
  intervalLogs: CardioIntervalLog[];
  durationSeconds: number;
  distanceKm: number;
  averageSpeedKmh: number;
  maxSpeedKmh: number;
  maxInclinePercent: number;
  currentIntervalIndex?: number;
  currentIntervalRemainingSeconds?: number;
  isPaused?: boolean;
  /** Identificador de la sesión combinada a la que pertenece, si procede. */
  combinedSessionId?: string;
};

export type CombinedSession = {
  id: string;
  name: string;
  startedAt: string;
  finishedAt?: string;
  status: 'planned' | 'in_progress' | 'completed' | 'interrupted';
  blockIds: string[];
  /** Bloque que debe ejecutarse a continuación dentro del combinado. */
  currentBlockIndex?: number;
  /** Orden planificado y tipo de cada bloque; los IDs apuntan a grupos o rutinas. */
  plannedBlocks?: Array<{ id: string; type: 'strength' | 'cardio'; name: string }>;
};

export type PlanningSettings = {
  id: 'planning';
  weeklyTrainingGoal: number;
  plannedTrainingDays?: number[];
};

export type AppPreferences = {
  id: 'preferences';
  weightUnit: 'kg' | 'lb';
  compactMode: boolean;
};

// Tipo común para la tabla settings: permite almacenar ambos registros
// sin que TypeScript pierda las propiedades específicas de cada uno.
export type AppSetting = {
  id: 'planning' | 'preferences';
  weeklyTrainingGoal?: number;
  plannedTrainingDays?: number[];
  weightUnit?: 'kg' | 'lb';
  compactMode?: boolean;
};

export type WorkoutExerciseLog = {
  id: string;
  sessionId: string;
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  equipment: string;
  image?: string;
  configuration: ExerciseConfiguration;
  status: 'pending' | 'in_progress' | 'completed';
  startedAt?: string;
  completedAt?: string;
  setProgress: WorkoutSetProgress[];
  position: number;
};

class GymDatabase extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>;
  groups!: EntityTable<ExerciseGroup, 'id'>;
  groupExercises!: EntityTable<GroupExercise, 'id'>;
  sessions!: EntityTable<WorkoutSession, 'id'>;
  workoutLogs!: EntityTable<WorkoutExerciseLog, 'id'>;
  settings!: EntityTable<AppSetting, 'id'>;
  cardioRoutines!: EntityTable<CardioRoutine, 'id'>;
  cardioSessions!: EntityTable<CardioSession, 'id'>;
  combinedSessions!: EntityTable<CombinedSession, 'id'>;

  constructor() {
    super('GymFlowDatabase');
    this.version(1).stores({
      exercises: 'id, name, muscleGroup, equipment, createdAt',
      groups: 'id, name, createdAt',
      sessions: 'id, groupId, startedAt, status'
    });
    this.version(2).stores({
      exercises: 'id, name, muscleGroup, equipment, createdAt',
      groups: 'id, name, createdAt',
      groupExercises: 'id, groupId, exerciseId, [groupId+exerciseId], addedAt',
      sessions: 'id, groupId, startedAt, status'
    });
    this.version(3).stores({
      exercises: 'id, name, muscleGroup, equipment, createdAt',
      groups: 'id, name, createdAt',
      groupExercises: 'id, groupId, exerciseId, [groupId+exerciseId], addedAt',
      sessions: 'id, groupId, startedAt, status',
      workoutLogs: 'id, sessionId, exerciseId, status, position'
    });
    this.version(4).stores({
      exercises: 'id, name, muscleGroup, equipment, createdAt',
      groups: 'id, name, createdAt',
      groupExercises: 'id, groupId, exerciseId, [groupId+exerciseId], addedAt',
      sessions: 'id, groupId, startedAt, status',
      workoutLogs: 'id, sessionId, exerciseId, status, position',
      settings: 'id'
    });
    this.version(5).stores({
      exercises: 'id, name, muscleGroup, equipment, createdAt',
      groups: 'id, name, createdAt',
      groupExercises: 'id, groupId, exerciseId, [groupId+exerciseId], addedAt',
      sessions: 'id, groupId, startedAt, status',
      workoutLogs: 'id, sessionId, exerciseId, status, position',
      settings: 'id'
    });
    // v6 añade almacenamiento para cardio y sesiones combinadas sin alterar
    // las tablas ni los registros de fuerza existentes.
    this.version(6).stores({
      exercises: 'id, name, muscleGroup, equipment, createdAt',
      groups: 'id, name, createdAt',
      groupExercises: 'id, groupId, exerciseId, [groupId+exerciseId], addedAt',
      sessions: 'id, groupId, startedAt, status',
      workoutLogs: 'id, sessionId, exerciseId, status, position',
      settings: 'id',
      cardioRoutines: 'id, name, createdAt, updatedAt',
      cardioSessions: 'id, routineId, startedAt, status',
      combinedSessions: 'id, startedAt, status'
    });
    // v7 añade la relación opcional con una sesión combinada. Los registros
    // anteriores conservan sus datos y siguen siendo sesiones independientes.
    this.version(7).stores({
      exercises: 'id, name, muscleGroup, equipment, createdAt',
      groups: 'id, name, createdAt',
      groupExercises: 'id, groupId, exerciseId, [groupId+exerciseId], addedAt',
      sessions: 'id, groupId, startedAt, status, combinedSessionId',
      workoutLogs: 'id, sessionId, exerciseId, status, position',
      settings: 'id',
      cardioRoutines: 'id, name, createdAt, updatedAt',
      cardioSessions: 'id, routineId, startedAt, status, combinedSessionId',
      combinedSessions: 'id, startedAt, status'
    });
    // v8 permite guardar planes combinados sin iniciarlos todavía.
    this.version(8).stores({
      exercises: 'id, name, muscleGroup, equipment, createdAt',
      groups: 'id, name, createdAt',
      groupExercises: 'id, groupId, exerciseId, [groupId+exerciseId], addedAt',
      sessions: 'id, groupId, startedAt, status, combinedSessionId',
      workoutLogs: 'id, sessionId, exerciseId, status, position',
      settings: 'id',
      cardioRoutines: 'id, name, createdAt, updatedAt',
      cardioSessions: 'id, routineId, startedAt, status, combinedSessionId',
      combinedSessions: 'id, startedAt, status'
    });
  }
}

export const db = new GymDatabase();

export function createDefaultConfiguration(): ExerciseConfiguration {
  return {
    mode: 'equal',
    seriesCount: 3,
    repsPerSet: [12, 12, 12],
    ladderSteps: [
      { reps: 3, restAfterSeconds: 15 },
      { reps: 4, restAfterSeconds: 15 },
      { reps: 5, restAfterSeconds: 15 },
      { reps: 6, restAfterSeconds: 15 },
      { reps: 7, restAfterSeconds: 0 }
    ],
    initialWeights: [0, 0, 0],
    restBetweenSetsSeconds: 120,
    restBetweenExercisesSeconds: 90
  };
}
