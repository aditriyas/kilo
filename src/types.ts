export type MuscleGroup =
  | 'Chest'
  | 'Back'
  | 'Shoulders'
  | 'Biceps'
  | 'Triceps'
  | 'Quadriceps'
  | 'Hamstrings'
  | 'Glutes'
  | 'Calves'
  | 'Core'
  | 'Full Body'
  | 'Cardio';

export type Equipment =
  | 'Barbell'
  | 'Dumbbell'
  | 'Machine'
  | 'Cable'
  | 'Bodyweight'
  | 'Smith Machine'
  | 'Kettlebell'
  | 'Bands'
  | 'Other';

export type SetType = 'normal' | 'warmup' | 'failure' | 'dropset';

export interface ExerciseTemplate {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: Equipment;
  isCustom?: boolean;
  notes?: string;
  images?: string[];
  instructions?: string[];
  level?: string;
}

export interface RoutineSet {
  id: string;
  type: SetType;
  weight: number | '';
  reps: number | '';
  rpe?: number | '';
}

export interface RoutineExercise {
  id: string;
  exerciseTemplateId: string;
  notes: string;
  restSeconds: number;
  supersetId?: string | null;
  sets: RoutineSet[];
}

export interface RoutineFolder {
  id: string;
  name: string;
  sortOrder: number;
}

export interface Routine {
  id: string;
  folderId: string | null;
  title: string;
  notes: string;
  exercises: RoutineExercise[];
  updatedAt: string;
}

export interface ActiveSet extends RoutineSet {
  completed: boolean;
  previousWeight?: number | null;
  previousReps?: number | null;
}

export interface ActiveExercise {
  id: string;
  exerciseTemplateId: string;
  notes: string;
  restSeconds: number;
  supersetId?: string | null;
  sets: ActiveSet[];
}

export interface ActiveWorkout {
  id: string;
  routineId: string | null;
  title: string;
  notes: string;
  startedAt: string; // ISO
  exercises: ActiveExercise[];
}

export interface WorkoutPR {
  exerciseTemplateId: string;
  exerciseName: string;
  type: 'weight' | '1rm' | 'volume';
  value: number;
}

export interface CompletedWorkout {
  id: string;
  routineId: string | null;
  title: string;
  notes: string;
  startedAt: string;
  endedAt: string;
  durationSec: number;
  totalVolume: number;
  totalSets: number;
  exercises: ActiveExercise[];
  prs: WorkoutPR[];
}

export interface BodyMeasurement {
  id: string;
  date: string; // YYYY-MM-DD
  weightKg: number | '';
  bodyFatPct?: number | '';
  notes?: string;
}

export interface UserPreferences {
  weightUnit: 'kg' | 'lbs';
  defaultRestSec: number;
}

export interface AppState {
  folders: RoutineFolder[];
  routines: Routine[];
  workouts: CompletedWorkout[];
  customExercises: ExerciseTemplate[];
  measurements: BodyMeasurement[];
  activeWorkout: ActiveWorkout | null;
  preferences: UserPreferences;
}
