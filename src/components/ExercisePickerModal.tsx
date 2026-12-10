import React, { useId, useMemo, useRef, useState } from 'react';
import { Search, Plus, X, Dumbbell, Eye } from 'lucide-react';
import type { Equipment, ExerciseTemplate, MuscleGroup } from '../types';
import { uid } from '../lib/store';
import { useDialogAccessibility } from '../lib/useDialogAccessibility';
import { ExerciseMedia } from './ExerciseMedia';

interface Props {
  exercises: ExerciseTemplate[];
  defaultCategory?: 'all' | 'strength' | 'yoga';
  onSelect: (exercise: ExerciseTemplate) => void;
  onCreateCustom: (exercise: ExerciseTemplate) => void;
  onClose: () => void;
}

const MUSCLES: Array<MuscleGroup | 'All'> = [
  'All', 'Yoga', 'Mobility', 'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps',
  'Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Core', 'Cardio', 'Full Body',
];

const EQUIPMENTS: Equipment[] = [
  'Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Mat', 'Smith Machine', 'Kettlebell', 'Bands', 'Other',
];

export const ExercisePickerModal: React.FC<Props> = ({
  exercises,
  defaultCategory = 'all',
  onSelect,
  onCreateCustom,
  onClose,
}) => {
  const [category, setCategory] = useState<'all' | 'strength' | 'yoga'>(defaultCategory);
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | 'All'>('All');
  const [previewEx, setPreviewEx] = useState<ExerciseTemplate | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const closePreview = () => {
    setPreviewEx(null);
    previewTrigger.current?.focus();
  };
  useDialogAccessibility(true, dialog, previewEx ? closePreview : onClose);
  const [limit, setLimit] = useState(60);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMuscle, setNewMuscle] = useState<MuscleGroup>(defaultCategory === 'yoga' ? 'Yoga' : 'Chest');
  const [newEquip, setNewEquip] = useState<Equipment>(defaultCategory === 'yoga' ? 'Mat' : 'Dumbbell');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((e) => {
      const isYoga = e.category === 'yoga' || e.muscleGroup === 'Yoga' || e.muscleGroup === 'Mobility';
      if (category === 'yoga' && !isYoga) return false;
      if (category === 'strength' && isYoga) return false;
      if (muscle !== 'All' && e.muscleGroup !== muscle) return false;
      if (
        q &&
        !e.name.toLowerCase().includes(q) &&
        !(e.sanskritName || '').toLowerCase().includes(q) &&
        !(e.focusArea || '').toLowerCase().includes(q) &&
        !e.muscleGroup.toLowerCase().includes(q) &&
        !e.equipment.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [exercises, category, query, muscle]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const ex: ExerciseTemplate = {
      id: uid('ex-custom'),
      name: newName.trim(),
      muscleGroup: newMuscle,
      equipment: newEquip,
      isCustom: true,
    };
    onCreateCustom(ex);
    onSelect(ex);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="w-full max-w-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] rounded-t-xl sm:rounded-lg shadow-xl shadow-black/60 flex flex-col max-h-[88vh] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--kilo-line)]">
          <h2 id={titleId} className="text-base font-bold text-[var(--kilo-text)] flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-[var(--kilo-accent)]" />
            {creating ? 'Create Custom Exercise' : 'Add Exercise'}
          </h2>
          <div className="flex items-center gap-2">
            {!creating && (
              <button
                onClick={() => setCreating(true)}
                className="text-xs font-semibold text-[var(--kilo-accent)] hover:text-[var(--kilo-accent-bright)] px-2.5 py-1.5 rounded-lg bg-[var(--kilo-accent)]/10"
              >
                + Custom
              </button>
            )}
            <button aria-label="Close exercise picker" onClick={onClose} className="p-1.5 rounded-lg text-[var(--kilo-muted)] hover:text-[var(--kilo-text)] hover:bg-[var(--kilo-overlay)]/10">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {creating ? (
          <form onSubmit={handleCreate} className="p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--kilo-muted)] mb-1.5">Exercise Name</label>
              <input
                type="text"
                aria-label="Exercise name"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Cable Crossover High-to-Low"
                className="w-full h-11 px-3.5 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-sm text-[var(--kilo-text)] focus:border-[var(--kilo-accent)] outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--kilo-muted)] mb-1.5">Muscle Group</label>
                <select
                  aria-label="Muscle group"
                  value={newMuscle}
                  onChange={(e) => setNewMuscle(e.target.value as MuscleGroup)}
                  className="w-full h-11 px-3 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-sm text-[var(--kilo-text)] focus:border-[var(--kilo-accent)] outline-none"
                >
                  {MUSCLES.filter((m) => m !== 'All').map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--kilo-muted)] mb-1.5">Equipment</label>
                <select
                  aria-label="Equipment"
                  value={newEquip}
                  onChange={(e) => setNewEquip(e.target.value as Equipment)}
                  className="w-full h-11 px-3 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-sm text-[var(--kilo-text)] focus:border-[var(--kilo-accent)] outline-none"
                >
                  {EQUIPMENTS.map((eq) => (
                    <option key={eq} value={eq}>{eq}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="flex-1 h-11 rounded-md bg-[var(--kilo-overlay)]/6 text-[var(--kilo-secondary)] text-sm font-semibold hover:bg-[var(--kilo-overlay)]/10"
              >
                Back
              </button>
              <button
                type="submit"
                className="flex-1 h-11 rounded-md bg-[var(--kilo-accent-fill)] text-[var(--kilo-text)] text-sm font-semibold hover:bg-blue-600"
              >
                Save & Add
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="p-4 space-y-3 border-b border-[var(--kilo-line-subtle)]">
              <div className="flex items-center gap-1 p-0.5 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] w-fit">
                {(['all', 'strength', 'yoga'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategory(cat);
                      setMuscle('All');
                    }}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                      category === cat ? 'bg-[var(--kilo-line-subtle)] text-[var(--kilo-text)]' : 'text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]'
                    }`}
                  >
                    {cat === 'all' ? 'All' : cat === 'strength' ? 'Strength' : 'Yoga & Mobility'}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--kilo-dim)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  data-dialog-focus
                  aria-label="Search exercises"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={category === 'yoga' ? 'Search yoga pose, Sanskrit, or focus area...' : 'Search exercise, muscle, or equipment...'}
                  className="w-full h-10 pl-10 pr-4 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-sm text-[var(--kilo-text)] placeholder-gray-500 focus:border-[var(--kilo-accent)] outline-none"
                />
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {MUSCLES.map((m) => (
                  <button
                    key={m}
                    onClick={() => setMuscle(m)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      muscle === m
                        ? 'bg-[var(--kilo-accent-fill)] text-[var(--kilo-text)]'
                        : 'bg-[var(--kilo-overlay)]/5 text-[var(--kilo-muted)] hover:bg-[var(--kilo-overlay)]/10 hover:text-[var(--kilo-text)]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-[var(--kilo-line-subtle)]">
              {previewEx && (
                <div className="p-4 bg-[var(--kilo-surface)] border-b border-[var(--kilo-line)] space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 ref={previewHeading} tabIndex={-1} className="text-sm font-bold text-[var(--kilo-text)]">{previewEx.name}</h3>
                      <div className="text-xs text-[var(--kilo-muted)]">{previewEx.muscleGroup} · {previewEx.equipment}</div>
                    </div>
                    <button aria-label="Close form guide" onClick={closePreview} className="text-[var(--kilo-muted)] hover:text-[var(--kilo-text)] p-1">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {(Boolean(previewEx.images?.length) || previewEx.demoUrl) && <ExerciseMedia images={previewEx.images} demoUrl={previewEx.demoUrl} name={previewEx.name} size="hero" />}
                  {previewEx.instructions && previewEx.instructions.length > 0 && (
                    <ol className="text-xs text-[var(--kilo-secondary)] space-y-1 list-decimal list-inside leading-relaxed">
                      {previewEx.instructions.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  )}
                  <button
                    onClick={() => onSelect(previewEx)}
                    className="w-full h-9 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 text-[var(--kilo-text)] text-xs font-bold"
                  >
                    + Add "{previewEx.name}"
                  </button>
                </div>
              )}

              {filtered.length === 0 ? (
                <div className="p-8 text-center text-sm text-[var(--kilo-dim)]">
                  No exercises found.
                  <button
                    onClick={() => {
                      setNewName(query);
                      setCreating(true);
                    }}
                    className="block mx-auto mt-3 px-4 py-2 rounded-md bg-[var(--kilo-accent)]/12 text-[var(--kilo-accent)] font-semibold"
                  >
                    + Create "{query || 'Custom Exercise'}"
                  </button>
                </div>
              ) : (
                <>
                  {filtered.slice(0, limit).map((ex) => (
                    <div
                      key={ex.id}
                      className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--kilo-overlay)]/5 transition-colors"
                    >
                      <button
                        onClick={() => onSelect(ex)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <ExerciseMedia images={ex.images} name={ex.name} size="thumb" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[var(--kilo-text)] flex items-center gap-2 truncate">
                            <span className="truncate">{ex.name}</span>
                            {ex.isCustom && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-[var(--kilo-purple)] font-bold shrink-0">
                                CUSTOM
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--kilo-muted)] mt-0.5">
                            {ex.muscleGroup} · {ex.equipment}
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        {Boolean(ex.images?.length || ex.instructions?.length) && (
                          <button
                            onClick={(event) => {
                              previewTrigger.current = event.currentTarget;
                              setPreviewEx(ex);
                              requestAnimationFrame(() => previewHeading.current?.focus());
                            }}
                            aria-label={`View form guide for ${ex.name}`}
                            className="p-2 rounded-lg text-[var(--kilo-muted)] hover:text-[var(--kilo-text)] hover:bg-[var(--kilo-overlay)]/10"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => onSelect(ex)}
                          aria-label={`Add ${ex.name}`}
                          className="p-2 rounded-lg text-[var(--kilo-accent)] hover:bg-[var(--kilo-accent)]/12"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {filtered.length > limit && (
                    <button
                      onClick={() => setLimit((l) => l + 80)}
                      className="w-full py-3 text-xs font-bold text-[var(--kilo-accent)] hover:bg-[var(--kilo-overlay)]/5"
                    >
                      Show more ({filtered.length - limit} remaining)
                    </button>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
