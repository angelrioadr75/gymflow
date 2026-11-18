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
};

export type WorkoutSetProgress = {
  weightKg: number;
  completed: boolean;
  completedAt?: string;
  completedReps: number[];
  ladderBlockIndex: number;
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
