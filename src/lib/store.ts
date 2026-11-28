import type { AppState, ActiveExercise, ActiveWorkout, BodyMeasurement, CompletedWorkout, ExerciseTemplate, WorkoutPR } from '../types';
import { BUILTIN_EXERCISES, SEED_FOLDERS, SEED_ROUTINES } from '../data/exercises';
import { SEED_YOGA_FOLDERS, SEED_YOGA_ROUTINES, YOGA_POSES, isYogaSession } from '../data/yoga';
import { supabase } from './supabase';

const STORAGE_KEY = 'hevy_webapp_state_v1';
const PENDING_WORKOUTS_KEY = 'kilo_pending_workouts_v1';

export function getPendingWorkoutIds(): Set<string> {
  try {
    const raw = localStorage.getItem(PENDING_WORKOUTS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr) : new Set();
  } catch {
    return new Set();
  }
}

export function addPendingWorkoutId(id: string): void {
  try {
    const cur = getPendingWorkoutIds();
    cur.add(id);
    localStorage.setItem(PENDING_WORKOUTS_KEY, JSON.stringify(Array.from(cur)));
  } catch {}
}

export function clearPendingWorkoutIds(): void {
  try {
    localStorage.removeItem(PENDING_WORKOUTS_KEY);
  } catch {}
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getDefaultState(): AppState {
  return {
    folders: [...SEED_FOLDERS, ...SEED_YOGA_FOLDERS],
    routines: [...SEED_ROUTINES, ...SEED_YOGA_ROUTINES],
    workouts: [],
    customExercises: [],
    measurements: [],
    activeWorkout: null,
    preferences: {
      weightUnit: 'kg',
      defaultRestSec: 90,
    },
  };
}

export function getEmptyState(): AppState {
  return {
    folders: [],
    routines: [],
    workouts: [],
    customExercises: [],
    measurements: [],
    activeWorkout: null,
    preferences: {
      weightUnit: 'kg',
      defaultRestSec: 90,
    },
  };
}

export function clearLocalState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function loadRawLocalState(): AppState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      ...getEmptyState(),
      ...parsed,
      preferences: {
        ...getDefaultState().preferences,
        ...(parsed.preferences || {}),
      },
    };
  } catch {
    return null;
  }
}

export function loadLocalState(): AppState {
  return loadRawLocalState() ?? getDefaultState();
}

export function saveLocalState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function calcEstimated1RM(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return weight;
  // Epley formula (same as Hevy)
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export function isAssistedExercise(name: string): boolean {
  return /\(\s*assisted\s*\)/i.test(name);
}

export function getLatestBodyWeightKg(measurements: BodyMeasurement[]): number {
  for (const m of measurements) {
    const w = Number(m.weightKg);
    if (!isNaN(w) && w > 0) return w;
  }
  return 0;
}

/**
 * Hevy-exact set volume:
 * - For "(Assisted)" exercises (e.g. Pull Up (Assisted)), uses (bodyWeight - assistanceWeight) * reps when bodyWeight is logged.
 * - Otherwise uses weight * reps.
 */
export function calcSetVolume(
  exerciseName: string,
  weight: number,
  reps: number,
  bodyWeightKg = 0
): number {
  if (reps <= 0) return 0;
  if (isAssistedExercise(exerciseName) && bodyWeightKg > 0) {
    return Math.max(0, bodyWeightKg - Math.max(0, weight)) * reps;
  }
  if (weight <= 0) return 0;
  return weight * reps;
}

export function calcExercisesVolume(
  exercises: ActiveExercise[],
  exNameMap: Map<string, string>,
  bodyWeightKg = 0
): number {
  let vol = 0;
  for (const ex of exercises) {
    const name = exNameMap.get(ex.exerciseTemplateId) || ex.exerciseTemplateId;
    for (const s of ex.sets) {
      if (!s.completed || s.type === 'warmup') continue;
      vol += calcSetVolume(name, Number(s.weight) || 0, Number(s.reps) || 0, bodyWeightKg);
    }
  }
  return Math.round(vol * 10) / 10;
}

export function getWorkoutEffectiveVolume(
  workout: CompletedWorkout,
  exNameMap: Map<string, string>,
  bodyWeightKg = 0
): number {
  if (workout.exercises.length === 0) return workout.totalVolume;
  const computed = calcExercisesVolume(workout.exercises, exNameMap, bodyWeightKg);
  return computed > 0 ? computed : workout.totalVolume;
}

export function getPreviousPerformance(
  workouts: CompletedWorkout[],
  exerciseTemplateId: string
): Array<{ weight: number; reps: number }> {
  for (const w of workouts) {
    const ex = w.exercises.find((e) => e.exerciseTemplateId === exerciseTemplateId);
    if (ex) {
      const done = ex.sets.filter((s) => s.completed && Number(s.weight) > 0 && Number(s.reps) > 0);
      if (done.length > 0) {
        return done.map((s) => ({ weight: Number(s.weight), reps: Number(s.reps) }));
      }
    }
  }
  return [];
}

export function computeWorkoutPRs(
  active: ActiveWorkout,
  history: CompletedWorkout[],
  allExercises: ExerciseTemplate[]
): WorkoutPR[] {
  const prs: WorkoutPR[] = [];
  const exMap = new Map(allExercises.map((e) => [e.id, e.name]));

  for (const ex of active.exercises) {
    const completedSets = ex.sets.filter(
      (s) => s.completed && s.type !== 'warmup' && Number(s.weight) > 0 && Number(s.reps) > 0
    );
    if (completedSets.length === 0) continue;

    let prevMaxWeight = 0;
    let prevMax1RM = 0;
    let prevMaxVol = 0;

    for (const w of history) {
      for (const we of w.exercises) {
        if (we.exerciseTemplateId !== ex.exerciseTemplateId) continue;
        let vol = 0;
        for (const s of we.sets) {
          if (!s.completed || s.type === 'warmup') continue;
          const wt = Number(s.weight) || 0;
          const rp = Number(s.reps) || 0;
          if (wt > prevMaxWeight) prevMaxWeight = wt;
          const orm = calcEstimated1RM(wt, rp);
          if (orm > prevMax1RM) prevMax1RM = orm;
          vol += wt * rp;
        }
        if (vol > prevMaxVol) prevMaxVol = vol;
      }
    }

    let curMaxWeight = 0;
    let curMax1RM = 0;
    let curVol = 0;
    for (const s of completedSets) {
      const wt = Number(s.weight) || 0;
      const rp = Number(s.reps) || 0;
      if (wt > curMaxWeight) curMaxWeight = wt;
      const orm = calcEstimated1RM(wt, rp);
      if (orm > curMax1RM) curMax1RM = orm;
      curVol += wt * rp;
    }

    const name = exMap.get(ex.exerciseTemplateId) || 'Exercise';
    if (curMaxWeight > prevMaxWeight && prevMaxWeight > 0) {
      prs.push({ exerciseTemplateId: ex.exerciseTemplateId, exerciseName: name, type: 'weight', value: curMaxWeight });
    }
    if (curMax1RM > prevMax1RM && prevMax1RM > 0) {
      prs.push({ exerciseTemplateId: ex.exerciseTemplateId, exerciseName: name, type: '1rm', value: curMax1RM });
    }
    if (curVol > prevMaxVol && prevMaxVol > 0) {
      prs.push({ exerciseTemplateId: ex.exerciseTemplateId, exerciseName: name, type: 'volume', value: Math.round(curVol) });
    }
  }
  return prs;
}

export function playRestBeep(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [0, 0.22].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime + offset);
      gain.gain.setValueAtTime(0.18, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.19);
    });
  } catch {
    // ignore audio block
  }
}

export function exportWorkoutsToHevyCSV(workouts: CompletedWorkout[], allExercises: ExerciseTemplate[]): string {
  const exMap = new Map(allExercises.map((e) => [e.id, e.name]));
  const header = [
    'title',
    'start_time',
    'end_time',
    'description',
    'exercise_title',
    'superset_id',
    'exercise_notes',
    'set_index',
    'set_type',
    'weight_kg',
    'reps',
    'rpe',
  ].join(',');

  const rows: string[] = [header];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  for (const w of workouts) {
    for (const ex of w.exercises) {
      const exName = exMap.get(ex.exerciseTemplateId) || ex.exerciseTemplateId;
      ex.sets.forEach((s, idx) => {
        if (!s.completed) return;
        rows.push(
          [
            esc(w.title),
            esc(w.startedAt),
            esc(w.endedAt),
            esc(w.notes),
            esc(exName),
            esc(ex.supersetId || ''),
            esc(ex.notes),
            idx,
            esc(s.type),
            s.weight === '' ? '' : s.weight,
            s.reps === '' ? '' : s.reps,
            s.rpe === '' || s.rpe === undefined ? '' : s.rpe,
          ].join(',')
        );
      });
    }
  }
  return rows.join('\n');
}

// ---------- Cloud Sync with Supabase ----------

export type PullCloudResult =
  | { status: 'ok'; isExistingUser: boolean; data: Partial<AppState> }
  | { status: 'error' };

export async function pullCloudState(userId: string): Promise<PullCloudResult> {
  if (!supabase) return { status: 'error' };
  try {
    const [foldersRes, routinesRes, workoutsRes, customExRes, measRes, profRes] = await Promise.all([
      supabase.from('routine_folders').select('*').eq('user_id', userId).order('sort_order'),
      supabase.from('routines').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
      supabase.from('workouts').select('*').eq('user_id', userId).order('started_at', { ascending: false }),
      supabase.from('custom_exercises').select('*').eq('user_id', userId),
      supabase.from('body_measurements').select('*').eq('user_id', userId).order('recorded_date', { ascending: false }),
      supabase.from('user_profiles').select('*').eq('id', userId).maybeSingle(),
    ]);

    if (foldersRes.error || routinesRes.error || workoutsRes.error || profRes.error) {
      return { status: 'error' };
    }

    const folders = (foldersRes.data || []).map((f) => ({
      id: f.id,
      name: f.name,
      sortOrder: f.sort_order ?? 0,
    }));
    const routines = (routinesRes.data || []).map((r) => {
      const base = {
        id: r.id,
        folderId: r.folder_id,
        title: r.title,
        notes: r.notes || '',
        exercises: r.exercises || [],
        updatedAt: r.updated_at,
      };
      return {
        ...base,
        sessionType: isYogaSession(base) ? ('yoga' as const) : ('strength' as const),
      };
    });
    const workouts = (workoutsRes.data || []).map((w) => {
      const base = {
        id: w.id,
        routineId: w.routine_id,
        title: w.title,
        notes: w.notes || '',
        startedAt: w.started_at,
        endedAt: w.ended_at,
        durationSec: w.duration_sec || 0,
        totalVolume: Number(w.total_volume) || 0,
        totalSets: w.total_sets || 0,
        exercises: w.exercises || [],
        prs: w.prs || [],
      };
      return {
        ...base,
        sessionType: isYogaSession(base) ? ('yoga' as const) : ('strength' as const),
      };
    });
    const customExercises = (customExRes.data || []).map((e) => ({
      id: e.id,
      name: e.name,
      muscleGroup: e.muscle_group,
      equipment: e.equipment,
      notes: e.notes || '',
      isCustom: true,
    }));
    const measurements = (measRes.data || []).map((m) => ({
      id: m.id,
      date: m.recorded_date,
      weightKg: m.weight_kg ?? '',
      bodyFatPct: m.body_fat_pct ?? '',
      notes: m.notes || '',
    }));

    const isExistingUser =
      Boolean(profRes.data) ||
      folders.length > 0 ||
      routines.length > 0 ||
      workouts.length > 0 ||
      customExercises.length > 0 ||
      measurements.length > 0;

    return {
      status: 'ok',
      isExistingUser,
      data: {
        folders,
        routines,
        workouts,
        customExercises,
        measurements,
        preferences: profRes.data
          ? {
              weightUnit: profRes.data.weight_unit || 'kg',
              defaultRestSec: profRes.data.default_rest_sec || 90,
            }
          : undefined,
      },
    };
  } catch {
    return { status: 'error' };
  }
}

export function scopeIdForUser(userId: string, id: string): string {
  const prefix = userId.slice(0, 8);
  if (id.startsWith(`${prefix}-`)) return id;
  if (
    id.startsWith('folder-ppl') ||
    id.startsWith('folder-yoga') ||
    id.startsWith('routine-push') ||
    id.startsWith('routine-pull') ||
    id.startsWith('routine-legs') ||
    id.startsWith('routine-yoga-') ||
    id.startsWith('hevy-')
  ) {
    return `${prefix}-${id}`;
  }
  return id;
}

export function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of items) {
    if (!map.has(item.id)) map.set(item.id, item);
  }
  return Array.from(map.values());
}

/**
 * Deduplicate workouts by both canonical ID and (title + startedAt) fingerprint.
 * Returns { unique, removedIds } so any duplicate cloud rows can also be cleaned up.
 */
export function dedupeWorkouts(workouts: CompletedWorkout[]): {
  unique: CompletedWorkout[];
  removedIds: string[];
} {
  const seenIds = new Set<string>();
  const seenFingerprints = new Set<string>();
  const unique: CompletedWorkout[] = [];
  const removedIds: string[] = [];

  for (const w of workouts) {
    const startMs = new Date(w.startedAt).getTime();
    const fp = `${w.title.trim().toLowerCase()}__${isNaN(startMs) ? w.startedAt : Math.round(startMs / 1000)}`;
    if (seenIds.has(w.id) || seenFingerprints.has(fp)) {
      if (!seenIds.has(w.id)) removedIds.push(w.id);
      continue;
    }
    seenIds.add(w.id);
    seenFingerprints.add(fp);
    unique.push(w);
  }
  return { unique, removedIds };
}

export async function deleteCloudRow(
  table: 'workouts' | 'routines' | 'routine_folders' | 'custom_exercises' | 'body_measurements',
  id: string
): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from(table).delete().eq('id', id);
  } catch {
    // ignore offline delete
  }
}

export async function wipeCloudWorkoutsAndRoutines(
  userId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: true };
  try {
    const [wRes, rRes, fRes, cRes] = await Promise.all([
      supabase.from('workouts').delete().eq('user_id', userId),
      supabase.from('routines').delete().eq('user_id', userId),
      supabase.from('routine_folders').delete().eq('user_id', userId),
      supabase.from('custom_exercises').delete().eq('user_id', userId),
    ]);
    const err = wRes.error || rRes.error || fRes.error || cRes.error;
    if (err) return { ok: false, error: err.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Failed to wipe cloud data' };
  }
}

export async function pushCloudState(
  userId: string,
  state: AppState,
  email?: string,
  fullName?: string,
  avatarUrl?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const scopeId = (id: string) => scopeIdForUser(userId, id);

  try {
    const pRes = await supabase.from('user_profiles').upsert({
      id: userId,
      email: email || null,
      full_name: fullName || null,
      avatar_url: avatarUrl || null,
      weight_unit: state.preferences.weightUnit,
      default_rest_sec: state.preferences.defaultRestSec,
      updated_at: new Date().toISOString(),
    });
    if (pRes.error) return { ok: false, error: `Profile: ${pRes.error.message}` };

    const folderRows = dedupeById(
      state.folders.map((f) => ({ id: scopeId(f.id), user_id: userId, name: f.name, sort_order: f.sortOrder }))
    );
    const folderIdSet = new Set(folderRows.map((f) => f.id));
    if (folderRows.length > 0) {
      const fRes = await supabase.from('routine_folders').upsert(folderRows);
      if (fRes.error) return { ok: false, error: `Folders: ${fRes.error.message}` };
    }

    if (state.routines.length > 0) {
      const rRows = dedupeById(
        state.routines.map((r) => {
          const mappedFolder = r.folderId ? scopeId(r.folderId) : null;
          return {
            id: scopeId(r.id),
            user_id: userId,
            folder_id: mappedFolder && folderIdSet.has(mappedFolder) ? mappedFolder : null,
            title: r.title,
            notes: r.notes || '',
            exercises: r.exercises,
            updated_at: r.updatedAt,
          };
        })
      );
      for (let i = 0; i < rRows.length; i += 40) {
        const rRes = await supabase.from('routines').upsert(rRows.slice(i, i + 40));
        if (rRes.error) return { ok: false, error: `Routines: ${rRes.error.message}` };
      }
    }

    if (state.workouts.length > 0) {
      const wRows = dedupeById(
        state.workouts.map((w) => ({
          id: scopeId(w.id),
          user_id: userId,
          routine_id: w.routineId ? scopeId(w.routineId) : null,
          title: w.title,
          notes: w.notes || '',
          started_at: w.startedAt,
          ended_at: w.endedAt,
          duration_sec: Math.round(w.durationSec || 0),
          total_volume: Math.round(w.totalVolume || 0),
          total_sets: Math.round(w.totalSets || 0),
          exercises: w.exercises,
          prs: w.prs || [],
        }))
      );
      for (let i = 0; i < wRows.length; i += 40) {
        const wRes = await supabase.from('workouts').upsert(wRows.slice(i, i + 40));
        if (wRes.error) return { ok: false, error: `Workouts: ${wRes.error.message}` };
      }
    }

    if (state.customExercises.length > 0) {
      const cRows = dedupeById(
        state.customExercises.map((e) => ({
          id: e.id,
          user_id: userId,
          name: e.name,
          muscle_group: e.muscleGroup,
          equipment: e.equipment,
          notes: e.notes || '',
        }))
      );
      for (let i = 0; i < cRows.length; i += 50) {
        const cRes = await supabase.from('custom_exercises').upsert(cRows.slice(i, i + 50));
        if (cRes.error) return { ok: false, error: `Exercises: ${cRes.error.message}` };
      }
    }

    if (state.measurements.length > 0) {
      const mRows = dedupeById(
        state.measurements.map((m) => ({
          id: m.id,
          user_id: userId,
          recorded_date: m.date,
          weight_kg: m.weightKg === '' ? null : Number(m.weightKg),
          body_fat_pct: m.bodyFatPct === '' || m.bodyFatPct === undefined ? null : Number(m.bodyFatPct),
          notes: m.notes || '',
        }))
      );
      const mRes = await supabase.from('body_measurements').upsert(mRows);
      if (mRes.error) return { ok: false, error: `Measurements: ${mRes.error.message}` };
    }

    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Cloud sync failed' };
  }
}

export function getAllExercises(state: AppState): ExerciseTemplate[] {
  return [...state.customExercises, ...BUILTIN_EXERCISES, ...YOGA_POSES];
}
