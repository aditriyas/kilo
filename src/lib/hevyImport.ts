import type {
  ActiveExercise,
  ActiveSet,
  CompletedWorkout,
  ExerciseTemplate,
  Routine,
  RoutineFolder,
  SetType,
} from '../types';
import { uid } from './store';

/** RFC-4180 compliant CSV parser (handles quoted commas & newlines inside notes) */
function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        // skip CR
      } else if (ch === '\n') {
        row.push(field);
        if (row.some((c) => c.trim() !== '')) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
  }
  return rows;
}

function parseHevyDate(raw: string): Date {
  if (!raw) return new Date();
  // Hevy formats like "27 Nov 2026, 18:30" or ISO string
  const cleaned = raw.replace(',', '').trim();
  const d = new Date(cleaned);
  if (!isNaN(d.getTime())) return d;
  return new Date();
}

function normalizeSetType(raw: string): SetType {
  const v = (raw || '').toLowerCase().trim();
  if (v === 'warmup' || v === 'w') return 'warmup';
  if (v === 'failure' || v === 'f') return 'failure';
  if (v === 'dropset' || v === 'drop' || v === 'd') return 'dropset';
  return 'normal';
}

export interface HevyImportResult {
  workouts: CompletedWorkout[];
  newCustomExercises: ExerciseTemplate[];
  generatedRoutines: Routine[];
  generatedFolder: RoutineFolder | null;
  totalSets: number;
}

export function importHevyCSV(
  csvText: string,
  existingExercises: ExerciseTemplate[],
  alsoGenerateRoutines: boolean
): HevyImportResult {
  const rows = parseCSV(csvText);
  if (rows.length < 2) {
    throw new Error('CSV file appears empty or invalid.');
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => headers.indexOf(name);

  const iTitle = col('title');
  const iStart = col('start_time');
  const iEnd = col('end_time');
  const iDesc = col('description');
  const iExTitle = col('exercise_title');
  const iSuperset = col('superset_id');
  const iExNotes = col('exercise_notes');
  const iSetType = col('set_type');
  const iWeightKg = col('weight_kg');
  const iWeightLbs = col('weight_lbs');
  const iReps = col('reps');
  const iRpe = col('rpe');

  if (iTitle === -1 || iExTitle === -1) {
    throw new Error('Not a valid Hevy workouts.csv file (missing title / exercise_title columns).');
  }

  // Build lookup map of existing exercises by normalized name
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const exByNorm = new Map<string, ExerciseTemplate>();
  for (const ex of existingExercises) {
    exByNorm.set(norm(ex.name), ex);
  }
  const newCustomExercises: ExerciseTemplate[] = [];

  const resolveExercise = (exTitle: string): string => {
    const key = norm(exTitle);
    // Exact full-name match ONLY (never strip equipment/variation like "(Assisted)" or "(Smith Machine)")
    const exact = exByNorm.get(key);
    if (exact) return exact.id;

    // Smart muscle group & equipment inference for any Hevy exercise not yet in builtin DB
    const low = exTitle.toLowerCase();
    let guessedMuscle: ExerciseTemplate['muscleGroup'] = 'Full Body';
    if (/bench|chest|pec|fly|push up|pushup/.test(low)) guessedMuscle = 'Chest';
    else if (/row|pulldown|pull up|pullup|chin up|chinup|lat|deadlift|shrug|back/.test(low)) guessedMuscle = 'Back';
    else if (/shoulder|lateral|delt|overhead|arnold|military|face pull/.test(low)) guessedMuscle = 'Shoulders';
    else if (/bicep|curl|hammer|preacher/.test(low)) guessedMuscle = 'Biceps';
    else if (/tricep|pushdown|skullcrusher|dip|extension.*cable/.test(low)) guessedMuscle = 'Triceps';
    else if (/squat|leg press|leg extension|lunge|quad/.test(low)) guessedMuscle = 'Quadriceps';
    else if (/rdl|romanian|leg curl|hamstring/.test(low)) guessedMuscle = 'Hamstrings';
    else if (/hip thrust|glute|abduction|adduction/.test(low)) guessedMuscle = 'Glutes';
    else if (/calf|calves/.test(low)) guessedMuscle = 'Calves';
    else if (/crunch|plank|ab |abs|core|leg raise/.test(low)) guessedMuscle = 'Core';
    else if (/run|treadmill|bike|cardio|walk/.test(low)) guessedMuscle = 'Cardio';

    let guessedEquip: ExerciseTemplate['equipment'] = 'Other';
    if (/smith/.test(low)) guessedEquip = 'Smith Machine';
    else if (/cable/.test(low)) guessedEquip = 'Cable';
    else if (/dumbbell/.test(low)) guessedEquip = 'Dumbbell';
    else if (/barbell|ez bar/.test(low)) guessedEquip = 'Barbell';
    else if (/machine|assisted/.test(low)) guessedEquip = 'Machine';
    else if (/kettlebell/.test(low)) guessedEquip = 'Kettlebell';
    else if (/band/.test(low)) guessedEquip = 'Bands';
    else if (/bodyweight/.test(low)) guessedEquip = 'Bodyweight';

    const slug = exTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);

    // Preserve the exact Hevy exercise name so variations are NEVER wrongly converted
    const created: ExerciseTemplate = {
      id: `ex-hevy-${slug}`,
      name: exTitle.trim(),
      muscleGroup: guessedMuscle,
      equipment: guessedEquip,
      isCustom: true,
    };
    exByNorm.set(key, created);
    newCustomExercises.push(created);
    return created.id;
  };

  // Group rows into workouts by (title + start_time)
  interface WorkoutAcc {
    title: string;
    startRaw: string;
    endRaw: string;
    notes: string;
    exercises: Map<string, ActiveExercise>;
  }

  const workoutMap = new Map<string, WorkoutAcc>();
  let totalSets = 0;

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const title = (row[iTitle] || 'Imported Workout').trim();
    const startRaw = iStart >= 0 ? (row[iStart] || '').trim() : '';
    const endRaw = iEnd >= 0 ? (row[iEnd] || '').trim() : '';
    const desc = iDesc >= 0 ? (row[iDesc] || '').trim() : '';
    const exTitle = (row[iExTitle] || '').trim();
    if (!exTitle) continue;

    const wKey = `${title}__${startRaw}`;
    let wAcc = workoutMap.get(wKey);
    if (!wAcc) {
      wAcc = { title, startRaw, endRaw, notes: desc, exercises: new Map() };
      workoutMap.set(wKey, wAcc);
    }

    const templateId = resolveExercise(exTitle);
    const supersetId = iSuperset >= 0 ? (row[iSuperset] || '').trim() || null : null;
    const exNotes = iExNotes >= 0 ? (row[iExNotes] || '').trim() : '';

    const exKey = `${templateId}__${exTitle}`;
    let exAcc = wAcc.exercises.get(exKey);
    if (!exAcc) {
      exAcc = {
        id: uid('aex'),
        exerciseTemplateId: templateId,
        notes: exNotes,
        restSeconds: 90,
        supersetId,
        sets: [],
      };
      wAcc.exercises.set(exKey, exAcc);
    }

    let weightVal: number | '' = '';
    if (iWeightKg >= 0 && row[iWeightKg] !== undefined && row[iWeightKg].trim() !== '') {
      const n = Number(row[iWeightKg]);
      if (!isNaN(n)) weightVal = n;
    } else if (iWeightLbs >= 0 && row[iWeightLbs] !== undefined && row[iWeightLbs].trim() !== '') {
      const n = Number(row[iWeightLbs]);
      if (!isNaN(n)) weightVal = Math.round((n / 2.20462) * 10) / 10;
    }

    let repsVal: number | '' = '';
    if (iReps >= 0 && row[iReps] !== undefined && row[iReps].trim() !== '') {
      const n = Number(row[iReps]);
      if (!isNaN(n)) repsVal = n;
    }

    let rpeVal: number | '' = '';
    if (iRpe >= 0 && row[iRpe] !== undefined && row[iRpe].trim() !== '') {
      const n = Number(row[iRpe]);
      if (!isNaN(n)) rpeVal = n;
    }

    const setObj: ActiveSet = {
      id: uid('set'),
      type: normalizeSetType(iSetType >= 0 ? row[iSetType] : 'normal'),
      weight: weightVal,
      reps: repsVal,
      rpe: rpeVal,
      completed: true,
    };
    exAcc.sets.push(setObj);
    totalSets++;
  }

  const workouts: CompletedWorkout[] = [];
  for (const wAcc of workoutMap.values()) {
    const startDate = parseHevyDate(wAcc.startRaw);
    const endDate = wAcc.endRaw ? parseHevyDate(wAcc.endRaw) : new Date(startDate.getTime() + 3600000);
    const durationSec = Math.max(60, Math.round((endDate.getTime() - startDate.getTime()) / 1000));
    const exercises = Array.from(wAcc.exercises.values());

    let totalVolume = 0;
    let doneSets = 0;
    for (const ex of exercises) {
      for (const s of ex.sets) {
        doneSets++;
        if (s.type !== 'warmup') {
          totalVolume += (Number(s.weight) || 0) * (Number(s.reps) || 0);
        }
      }
    }

    const slug = (s: string) =>
      s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32);
    const deterministicId = `hevy-${slug(wAcc.title)}-${startDate.getTime()}`;

    workouts.push({
      id: deterministicId,
      routineId: null,
      title: wAcc.title,
      notes: wAcc.notes,
      startedAt: startDate.toISOString(),
      endedAt: endDate.toISOString(),
      durationSec,
      totalVolume: Math.round(totalVolume),
      totalSets: doneSets,
      exercises,
      prs: [],
    });
  }

  // Sort newest first
  workouts.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

  // Optionally generate routines from the latest instance of each unique workout title
  const generatedRoutines: Routine[] = [];
  let generatedFolder: RoutineFolder | null = null;
  if (alsoGenerateRoutines && workouts.length > 0) {
    generatedFolder = {
      id: uid('folder-hevy'),
      name: 'Imported from Hevy',
      sortOrder: 0,
    };
    const seenTitles = new Set<string>();
    for (const w of workouts) {
      const tKey = w.title.toLowerCase();
      if (seenTitles.has(tKey)) continue;
      seenTitles.add(tKey);
      if (generatedRoutines.length >= 12) break;
      generatedRoutines.push({
        id: uid('routine-hevy'),
        folderId: generatedFolder.id,
        title: w.title,
        notes: w.notes,
        updatedAt: w.startedAt,
        exercises: w.exercises.map((ex) => ({
          id: uid('rex'),
          exerciseTemplateId: ex.exerciseTemplateId,
          notes: ex.notes,
          restSeconds: ex.restSeconds,
          supersetId: ex.supersetId,
          sets: ex.sets.map((s) => ({
            id: uid('rs'),
            type: s.type,
            weight: s.weight,
            reps: s.reps,
            rpe: s.rpe,
          })),
        })),
      });
    }
  }

  return { workouts, newCustomExercises, generatedRoutines, generatedFolder, totalSets };
}
