export type SessionType = 'strength' | 'yoga';

export type YogaStyle =
  | 'Vinyasa'
  | 'Hatha'
  | 'Yin'
  | 'Restorative'
  | 'Power'
  | 'Mobility'
  | 'Breathwork';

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
  | 'Cardio'
  | 'Yoga'
  | 'Mobility';

export type Equipment =
  | 'Barbell'
  | 'Dumbbell'
  | 'Machine'
  | 'Cable'
  | 'Bodyweight'
  | 'Smith Machine'
  | 'Kettlebell'
  | 'Bands'
  | 'Mat'
  | 'Other';

export type SetType = 'normal' | 'warmup' | 'failure' | 'dropset';

export interface ExerciseTemplate {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: Equipment;
  category?: SessionType;
  sanskritName?: string;
  focusArea?: string;
  defaultHoldSec?: number;
  bothSides?: boolean;
  breathCue?: string;
  isCustom?: boolean;
  notes?: string;
  images?: string[];
  demoUrl?: string;
  instructions?: string[];
  level?: string;
}

export interface RoutineSet {
  id: string;
  type: SetType;
  weight: number | '';
  reps: number | '';
  rpe?: number | '';
  durationSec?: number;
}

export interface RoutineExercise {
  id: string;
  exerciseTemplateId: string;
  notes: string;
  restSeconds: number;
  supersetId?: string | null;
  holdSeconds?: number;
  bothSides?: boolean;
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
  sessionType?: SessionType;
  yogaStyle?: YogaStyle;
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
  holdSeconds?: number;
  bothSides?: boolean;
  sets: ActiveSet[];
}

export interface ActiveWorkout {
  id: string;
  routineId: string | null;
  title: string;
  notes: string;
  sessionType?: SessionType;
  yogaStyle?: YogaStyle;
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
  sessionType?: SessionType;
  yogaStyle?: YogaStyle;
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
