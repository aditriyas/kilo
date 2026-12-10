import type { ExerciseTemplate, Routine, RoutineFolder } from '../types';

export const BUILTIN_EXERCISES: ExerciseTemplate[] = [
  // Chest
  { id: 'ex-bench-barbell', name: 'Bench Press (Barbell)', muscleGroup: 'Chest', equipment: 'Barbell' },
  { id: 'ex-bench-db', name: 'Bench Press (Dumbbell)', muscleGroup: 'Chest', equipment: 'Dumbbell' },
  { id: 'ex-bench-smith', name: 'Bench Press (Smith Machine)', muscleGroup: 'Chest', equipment: 'Smith Machine' },
  { id: 'ex-incline-bench-barbell', name: 'Incline Bench Press (Barbell)', muscleGroup: 'Chest', equipment: 'Barbell' },
  { id: 'ex-incline-bench-db', name: 'Incline Bench Press (Dumbbell)', muscleGroup: 'Chest', equipment: 'Dumbbell' },
  { id: 'ex-incline-smith', name: 'Incline Bench Press (Smith Machine)', muscleGroup: 'Chest', equipment: 'Smith Machine' },
  { id: 'ex-incline-chest-machine', name: 'Incline Chest Press (Machine)', muscleGroup: 'Chest', equipment: 'Machine' },
  { id: 'ex-chest-press-machine', name: 'Chest Press (Machine)', muscleGroup: 'Chest', equipment: 'Machine' },
  { id: 'ex-pec-deck', name: 'Butterfly / Pec Deck (Machine)', muscleGroup: 'Chest', equipment: 'Machine' },
  { id: 'ex-seated-chest-fly-cable', name: 'Seated Chest Flys (Cable)', muscleGroup: 'Chest', equipment: 'Cable' },
  { id: 'ex-cable-fly', name: 'Cable Fly Crossovers', muscleGroup: 'Chest', equipment: 'Cable' },
  { id: 'ex-chest-fly-db', name: 'Chest Fly (Dumbbell)', muscleGroup: 'Chest', equipment: 'Dumbbell' },
  { id: 'ex-chest-dip', name: 'Chest Dip', muscleGroup: 'Chest', equipment: 'Bodyweight' },
  {
    id: 'ex-dip-assisted', name: 'Chest Dip (Assisted)', muscleGroup: 'Chest', equipment: 'Machine',
    demoUrl: 'https://weighttraining.guide/exercises/machine-assisted-chest-dip/',
    instructions: [
      'Select the counterweight, grip the dip handles, and step or kneel onto the assist pad.',
      'Lean slightly forward and bend your elbows to lower yourself under control.',
      'Push through the handles to return to the start while keeping the pad under control.',
    ],
  },
  { id: 'ex-pushup', name: 'Push Up', muscleGroup: 'Chest', equipment: 'Bodyweight' },

  // Back
  { id: 'ex-deadlift', name: 'Deadlift (Barbell)', muscleGroup: 'Back', equipment: 'Barbell' },
  { id: 'ex-pullup', name: 'Pull Up', muscleGroup: 'Back', equipment: 'Bodyweight' },
  {
    id: 'ex-pullup-assisted', name: 'Pull Up (Assisted)', muscleGroup: 'Back', equipment: 'Machine',
    demoUrl: 'https://weighttraining.guide/exercises/assisted-pull-up/',
    instructions: [
      'Select the counterweight, grasp the overhead handles with an overhand grip, and mount the assist pad.',
      'Drive your elbows down to pull your chin toward the handles without swinging.',
      'Lower under control until your arms are extended, then repeat.',
    ],
  },
  { id: 'ex-chinup-assisted', name: 'Chin Up (Assisted)', muscleGroup: 'Back', equipment: 'Machine' },
  { id: 'ex-lat-pulldown', name: 'Lat Pulldown (Cable)', muscleGroup: 'Back', equipment: 'Cable' },
  { id: 'ex-lat-pulldown-machine', name: 'Lat Pulldown (Machine)', muscleGroup: 'Back', equipment: 'Machine' },
  { id: 'ex-lat-pulldown-close', name: 'Lat Pulldown - Close Grip (Cable)', muscleGroup: 'Back', equipment: 'Cable' },
  { id: 'ex-seated-cable-row', name: 'Seated Cable Row - V Grip', muscleGroup: 'Back', equipment: 'Cable' },
  { id: 'ex-seated-cable-row-bar', name: 'Seated Cable Row - Bar Grip', muscleGroup: 'Back', equipment: 'Cable' },
  { id: 'ex-iso-lateral-row', name: 'Iso-Lateral Row (Machine)', muscleGroup: 'Back', equipment: 'Machine' },
  { id: 'ex-barbell-row', name: 'Bent Over Row (Barbell)', muscleGroup: 'Back', equipment: 'Barbell' },
  { id: 'ex-db-row', name: 'Single Arm Dumbbell Row', muscleGroup: 'Back', equipment: 'Dumbbell' },
  { id: 'ex-tbar-row', name: 'T-Bar Row (Machine)', muscleGroup: 'Back', equipment: 'Machine' },
  { id: 'ex-chest-supported-row', name: 'Chest Supported Row (Machine)', muscleGroup: 'Back', equipment: 'Machine' },
  { id: 'ex-straight-arm-pulldown', name: 'Straight Arm Lat Pulldown (Cable)', muscleGroup: 'Back', equipment: 'Cable' },
  { id: 'ex-face-pull', name: 'Face Pull (Cable)', muscleGroup: 'Back', equipment: 'Cable' },
  { id: 'ex-back-extension', name: 'Back Extension (Hyperextension)', muscleGroup: 'Back', equipment: 'Bodyweight' },

  // Shoulders
  { id: 'ex-ohp-barbell', name: 'Overhead Press (Barbell)', muscleGroup: 'Shoulders', equipment: 'Barbell' },
  { id: 'ex-ohp-smith', name: 'Overhead Press (Smith Machine)', muscleGroup: 'Shoulders', equipment: 'Smith Machine' },
  { id: 'ex-shoulder-press-db', name: 'Seated Shoulder Press (Dumbbell)', muscleGroup: 'Shoulders', equipment: 'Dumbbell' },
  { id: 'ex-shoulder-press-machine', name: 'Shoulder Press (Machine)', muscleGroup: 'Shoulders', equipment: 'Machine' },
  { id: 'ex-lateral-raise-db', name: 'Lateral Raise (Dumbbell)', muscleGroup: 'Shoulders', equipment: 'Dumbbell' },
  { id: 'ex-lateral-raise-cable', name: 'Lateral Raise (Cable)', muscleGroup: 'Shoulders', equipment: 'Cable' },
  { id: 'ex-lateral-raise-machine', name: 'Lateral Raise (Machine)', muscleGroup: 'Shoulders', equipment: 'Machine' },
  { id: 'ex-rear-delt-fly', name: 'Reverse Fly / Rear Delt (Machine)', muscleGroup: 'Shoulders', equipment: 'Machine' },
  { id: 'ex-rear-delt-cable', name: 'Rear Delt Reverse Fly (Cable)', muscleGroup: 'Shoulders', equipment: 'Cable' },
  { id: 'ex-shrug-db', name: 'Shrug (Dumbbell)', muscleGroup: 'Shoulders', equipment: 'Dumbbell' },

  // Biceps
  { id: 'ex-bicep-curl-barbell', name: 'Bicep Curl (Barbell)', muscleGroup: 'Biceps', equipment: 'Barbell' },
  { id: 'ex-ez-bar-curl', name: 'EZ Bar Biceps Curl', muscleGroup: 'Biceps', equipment: 'Barbell' },
  { id: 'ex-bicep-curl-db', name: 'Bicep Curl (Dumbbell)', muscleGroup: 'Biceps', equipment: 'Dumbbell' },
  { id: 'ex-bicep-curl-machine', name: 'Bicep Curl (Machine)', muscleGroup: 'Biceps', equipment: 'Machine' },
  { id: 'ex-incline-db-curl', name: 'Incline Dumbbell Curl', muscleGroup: 'Biceps', equipment: 'Dumbbell' },
  { id: 'ex-seated-incline-curl-db', name: 'Seated Incline Curl (Dumbbell)', muscleGroup: 'Biceps', equipment: 'Dumbbell' },
  { id: 'ex-hammer-curl', name: 'Hammer Curl (Dumbbell)', muscleGroup: 'Biceps', equipment: 'Dumbbell' },
  { id: 'ex-preacher-curl', name: 'Preacher Curl (Machine)', muscleGroup: 'Biceps', equipment: 'Machine' },
  { id: 'ex-cable-curl', name: 'Bicep Curl (Cable)', muscleGroup: 'Biceps', equipment: 'Cable' },

  // Triceps
  { id: 'ex-tricep-pushdown-rope', name: 'Triceps Rope Pushdown (Cable)', muscleGroup: 'Triceps', equipment: 'Cable' },
  { id: 'ex-tricep-pushdown-bar', name: 'Triceps Pushdown - Straight Bar', muscleGroup: 'Triceps', equipment: 'Cable' },
  { id: 'ex-overhead-tricep-cable', name: 'Overhead Triceps Extension (Cable)', muscleGroup: 'Triceps', equipment: 'Cable' },
  { id: 'ex-tricep-ext-machine', name: 'Triceps Extension (Machine)', muscleGroup: 'Triceps', equipment: 'Machine' },
  { id: 'ex-skullcrusher', name: 'Skullcrusher (EZ Bar)', muscleGroup: 'Triceps', equipment: 'Barbell' },
  { id: 'ex-tricep-dip', name: 'Triceps Dip (Machine)', muscleGroup: 'Triceps', equipment: 'Machine' },
  { id: 'ex-seated-dip-machine', name: 'Seated Dip Machine', muscleGroup: 'Triceps', equipment: 'Machine' },

  // Quadriceps
  { id: 'ex-squat-barbell', name: 'Squat (Barbell)', muscleGroup: 'Quadriceps', equipment: 'Barbell' },
  { id: 'ex-hack-squat', name: 'Hack Squat (Machine)', muscleGroup: 'Quadriceps', equipment: 'Machine' },
  { id: 'ex-leg-press', name: 'Leg Press (Machine)', muscleGroup: 'Quadriceps', equipment: 'Machine' },
  { id: 'ex-leg-press-horizontal', name: 'Leg Press Horizontal (Machine)', muscleGroup: 'Quadriceps', equipment: 'Machine' },
  { id: 'ex-leg-extension', name: 'Leg Extension (Machine)', muscleGroup: 'Quadriceps', equipment: 'Machine' },
  { id: 'ex-bulgarian-split', name: 'Bulgarian Split Squat (Dumbbell)', muscleGroup: 'Quadriceps', equipment: 'Dumbbell' },
  { id: 'ex-smith-squat', name: 'Squat (Smith Machine)', muscleGroup: 'Quadriceps', equipment: 'Smith Machine' },

  // Hamstrings & Glutes
  { id: 'ex-rdl-barbell', name: 'Romanian Deadlift (Barbell)', muscleGroup: 'Hamstrings', equipment: 'Barbell' },
  { id: 'ex-rdl-db', name: 'Romanian Deadlift (Dumbbell)', muscleGroup: 'Hamstrings', equipment: 'Dumbbell' },
  { id: 'ex-lying-leg-curl', name: 'Lying Leg Curl (Machine)', muscleGroup: 'Hamstrings', equipment: 'Machine' },
  { id: 'ex-seated-leg-curl', name: 'Seated Leg Curl (Machine)', muscleGroup: 'Hamstrings', equipment: 'Machine' },
  { id: 'ex-hip-thrust', name: 'Hip Thrust (Barbell)', muscleGroup: 'Glutes', equipment: 'Barbell' },
  { id: 'ex-hip-abduction', name: 'Hip Abduction (Machine)', muscleGroup: 'Glutes', equipment: 'Machine' },
  { id: 'ex-hip-adduction', name: 'Hip Adduction (Machine)', muscleGroup: 'Glutes', equipment: 'Machine' },

  // Calves
  { id: 'ex-standing-calf', name: 'Standing Calf Raise (Machine)', muscleGroup: 'Calves', equipment: 'Machine' },
  { id: 'ex-seated-calf', name: 'Seated Calf Raise (Machine)', muscleGroup: 'Calves', equipment: 'Machine' },

  // Core & Cardio
  { id: 'ex-cable-crunch', name: 'Cable Crunch', muscleGroup: 'Core', equipment: 'Cable' },
  { id: 'ex-ab-crunch-machine', name: 'Ab Crunch Machine', muscleGroup: 'Core', equipment: 'Machine' },
  { id: 'ex-hanging-leg-raise', name: 'Hanging Leg Raise', muscleGroup: 'Core', equipment: 'Bodyweight' },
  { id: 'ex-ab-wheel', name: 'Ab Wheel Rollout', muscleGroup: 'Core', equipment: 'Other' },
  { id: 'ex-plank', name: 'Plank', muscleGroup: 'Core', equipment: 'Bodyweight' },
  { id: 'ex-treadmill', name: 'Incline Treadmill Walk', muscleGroup: 'Cardio', equipment: 'Machine' },
];

export const SEED_FOLDERS: RoutineFolder[] = [
  { id: 'folder-ppl', name: 'PPL Split', sortOrder: 0 },
];

export const SEED_ROUTINES: Routine[] = [
  {
    id: 'routine-push',
    folderId: 'folder-ppl',
    title: 'Push Day (Chest / Shoulders / Triceps)',
    notes: 'Focus on controlled eccentric and progressive overload.',
    updatedAt: new Date().toISOString(),
    exercises: [
      {
        id: 're-1',
        exerciseTemplateId: 'ex-incline-bench-db',
        notes: '30 degree bench angle',
        restSeconds: 120,
        sets: [
          { id: 's1', type: 'warmup', weight: 16, reps: 12 },
          { id: 's2', type: 'normal', weight: 26, reps: 10 },
          { id: 's3', type: 'normal', weight: 26, reps: 10 },
          { id: 's4', type: 'normal', weight: 26, reps: 9 },
        ],
      },
      {
        id: 're-2',
        exerciseTemplateId: 'ex-chest-press-machine',
        notes: '',
        restSeconds: 90,
        sets: [
          { id: 's5', type: 'normal', weight: 60, reps: 10 },
          { id: 's6', type: 'normal', weight: 60, reps: 10 },
          { id: 's7', type: 'failure', weight: 60, reps: 8 },
        ],
      },
      {
        id: 're-3',
        exerciseTemplateId: 'ex-lateral-raise-cable',
        notes: 'Keep tension at bottom',
        restSeconds: 60,
        sets: [
          { id: 's8', type: 'normal', weight: 10, reps: 15 },
          { id: 's9', type: 'normal', weight: 10, reps: 15 },
          { id: 's10', type: 'normal', weight: 10, reps: 14 },
        ],
      },
      {
        id: 're-4',
        exerciseTemplateId: 'ex-tricep-pushdown-rope',
        notes: '',
        restSeconds: 60,
        sets: [
          { id: 's11', type: 'normal', weight: 25, reps: 12 },
          { id: 's12', type: 'normal', weight: 25, reps: 12 },
          { id: 's13', type: 'dropset', weight: 17.5, reps: 15 },
        ],
      },
    ],
  },
  {
    id: 'routine-pull',
    folderId: 'folder-ppl',
    title: 'Pull Day (Back / Biceps)',
    notes: 'Pull with elbows, full stretch at top.',
    updatedAt: new Date().toISOString(),
    exercises: [
      {
        id: 're-5',
        exerciseTemplateId: 'ex-lat-pulldown',
        notes: '',
        restSeconds: 90,
        sets: [
          { id: 's14', type: 'warmup', weight: 35, reps: 12 },
          { id: 's15', type: 'normal', weight: 55, reps: 10 },
          { id: 's16', type: 'normal', weight: 55, reps: 10 },
          { id: 's17', type: 'normal', weight: 55, reps: 9 },
        ],
      },
      {
        id: 're-6',
        exerciseTemplateId: 'ex-seated-cable-row',
        notes: '',
        restSeconds: 90,
        sets: [
          { id: 's18', type: 'normal', weight: 50, reps: 10 },
          { id: 's19', type: 'normal', weight: 50, reps: 10 },
          { id: 's20', type: 'normal', weight: 50, reps: 10 },
        ],
      },
      {
        id: 're-7',
        exerciseTemplateId: 'ex-incline-db-curl',
        notes: '',
        restSeconds: 60,
        sets: [
          { id: 's21', type: 'normal', weight: 12, reps: 12 },
          { id: 's22', type: 'normal', weight: 12, reps: 12 },
          { id: 's23', type: 'normal', weight: 12, reps: 10 },
        ],
      },
    ],
  },
  {
    id: 'routine-legs',
    folderId: 'folder-ppl',
    title: 'Leg Day (Quads / Hams / Calves)',
    notes: 'Full depth & controlled tempo.',
    updatedAt: new Date().toISOString(),
    exercises: [
      {
        id: 're-8',
        exerciseTemplateId: 'ex-hack-squat',
        notes: '',
        restSeconds: 150,
        sets: [
          { id: 's24', type: 'warmup', weight: 40, reps: 10 },
          { id: 's25', type: 'normal', weight: 80, reps: 8 },
          { id: 's26', type: 'normal', weight: 80, reps: 8 },
          { id: 's27', type: 'normal', weight: 80, reps: 8 },
        ],
      },
      {
        id: 're-9',
        exerciseTemplateId: 'ex-seated-leg-curl',
        notes: '',
        restSeconds: 90,
        sets: [
          { id: 's28', type: 'normal', weight: 45, reps: 12 },
          { id: 's29', type: 'normal', weight: 45, reps: 12 },
          { id: 's30', type: 'normal', weight: 45, reps: 11 },
        ],
      },
      {
        id: 're-10',
        exerciseTemplateId: 'ex-leg-extension',
        notes: '',
        restSeconds: 75,
        sets: [
          { id: 's31', type: 'normal', weight: 50, reps: 12 },
          { id: 's32', type: 'normal', weight: 50, reps: 12 },
          { id: 's33', type: 'failure', weight: 50, reps: 10 },
        ],
      },
    ],
  },
];
