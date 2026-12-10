import type { ExerciseTemplate, Routine, RoutineFolder } from '../types';
import type { RoutineConflict, RoutineConflictChoice } from '../lib/store';

interface Props {
  conflict: RoutineConflict;
  exercises: ExerciseTemplate[];
  folders: RoutineFolder[];
  onChoose: (choice: RoutineConflictChoice) => void;
}

export function RoutineConflictReview({ conflict, exercises, folders, onChoose }: Props) {
  const names = new Map(exercises.map(({ id, name }) => [id, name]));
  const versions = [
    { side: 'local', label: 'This device', routine: conflict.local },
    { side: 'cloud', label: 'Cloud', routine: conflict.cloud },
  ] as const;

  const details = (routine: Routine) => (
    <>
      <p className="text-sm font-semibold text-[var(--kilo-text)]">{routine.title}</p>
      <p className="text-xs text-[var(--kilo-secondary)]">
        {new Date(routine.updatedAt).toLocaleString()} · {routine.folderId ? folders.find(({ id }) => id === routine.folderId)?.name ?? 'In a folder' : 'No folder'}
      </p>
      {routine.notes && <p className="whitespace-pre-wrap text-xs text-[var(--kilo-text)]">{routine.notes}</p>}
      <ol className="space-y-2">
        {routine.exercises.map((exercise) => (
          <li key={exercise.id} className="border-t border-[var(--kilo-workout-line)] pt-2">
            <p className="text-xs font-semibold text-[var(--kilo-text)]">{names.get(exercise.exerciseTemplateId) ?? exercise.exerciseTemplateId}</p>
            <p className="text-xs text-[var(--kilo-secondary)]">
              Rest {exercise.restSeconds}s{exercise.holdSeconds ? ` · Hold ${exercise.holdSeconds}s` : ''}{exercise.bothSides ? ' · Both sides' : ''}
            </p>
            {exercise.notes && <p className="whitespace-pre-wrap text-xs text-[var(--kilo-secondary)]">{exercise.notes}</p>}
            <ul className="mt-1 text-xs tabular-nums text-[var(--kilo-secondary)]">
              {exercise.sets.map((set, index) => (
                <li key={set.id}>
                  Set {index + 1} · {set.type} · {set.weight === '' ? '—' : set.weight} weight · {set.reps === '' ? '—' : set.reps} reps
                  {set.rpe != null && set.rpe !== '' && ` · RPE ${set.rpe}`}
                  {set.durationSec != null && ` · ${set.durationSec}s`}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </>
  );

  return (
    <section aria-label="Routine sync conflict" className="space-y-3 rounded-lg border border-amber-400/35 bg-[var(--kilo-raised)] p-3">
      <h3 className="text-sm font-bold text-[var(--kilo-text)]">Review routine conflict</h3>
      <p className="text-xs text-[var(--kilo-secondary)]">
        Choose the version to use. If you choose Cloud, any edits on this device are kept as a separate routine named “(Local copy)”.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {versions.map(({ side, label, routine }) => (
          <div key={side} className="flex flex-col gap-2 rounded-md border border-[var(--kilo-workout-line)] bg-[var(--kilo-workout-card)] p-3">
            <h4 className="text-xs font-bold text-[var(--kilo-accent-bright)]">{label}</h4>
            {routine ? details(routine) : <p className="text-xs text-[var(--kilo-secondary)]">Routine deleted</p>}
            <button type="button" onClick={() => onChoose(side)} className="mt-auto min-h-10 rounded-md border border-emerald-400/45 px-2 text-xs font-semibold text-[var(--kilo-accent-bright)] hover:bg-emerald-400/10">
              {side === 'local' ? routine ? 'Use this device version' : 'Apply device deletion' : routine ? 'Use cloud version' : 'Keep cloud deletion'}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
