import React, { useMemo, useState } from 'react';
import { Search, Plus, X, Dumbbell, Eye } from 'lucide-react';
import type { Equipment, ExerciseTemplate, MuscleGroup } from '../types';
import { uid } from '../lib/store';
import { ExerciseMedia } from './ExerciseMedia';

interface Props {
  exercises: ExerciseTemplate[];
  onSelect: (exercise: ExerciseTemplate) => void;
  onCreateCustom: (exercise: ExerciseTemplate) => void;
  onClose: () => void;
}

const MUSCLES: Array<MuscleGroup | 'All'> = [
  'All', 'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps',
  'Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Core', 'Cardio', 'Full Body',
];

const EQUIPMENTS: Equipment[] = [
  'Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Smith Machine', 'Kettlebell', 'Bands', 'Other',
];

export const ExercisePickerModal: React.FC<Props> = ({ exercises, onSelect, onCreateCustom, onClose }) => {
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | 'All'>('All');
  const [previewEx, setPreviewEx] = useState<ExerciseTemplate | null>(null);
  const [limit, setLimit] = useState(60);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMuscle, setNewMuscle] = useState<MuscleGroup>('Chest');
  const [newEquip, setNewEquip] = useState<Equipment>('Dumbbell');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((e) => {
      if (muscle !== 'All' && e.muscleGroup !== muscle) return false;
      if (q && !e.name.toLowerCase().includes(q) && !e.muscleGroup.toLowerCase().includes(q) && !e.equipment.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [exercises, query, muscle]);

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
      <div className="w-full max-w-lg bg-[#14171f] border border-white/10 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[88vh] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/8">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-[#1780f5]" />
            {creating ? 'Create Custom Exercise' : 'Add Exercise'}
          </h2>
          <div className="flex items-center gap-2">
            {!creating && (
              <button
                onClick={() => setCreating(true)}
                className="text-xs font-semibold text-[#1780f5] hover:text-blue-400 px-2.5 py-1.5 rounded-lg bg-[#1780f5]/10"
              >
                + Custom
              </button>
            )}
            <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {creating ? (
          <form onSubmit={handleCreate} className="p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1.5">Exercise Name</label>
              <input
                type="text"
                autoFocus
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Cable Crossover High-to-Low"
                className="w-full h-11 px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-white focus:border-[#1780f5] outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-1.5">Muscle Group</label>
                <select
                  value={newMuscle}
                  onChange={(e) => setNewMuscle(e.target.value as MuscleGroup)}
                  className="w-full h-11 px-3 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-white focus:border-[#1780f5] outline-none"
                >
                  {MUSCLES.filter((m) => m !== 'All').map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-1.5">Equipment</label>
                <select
                  value={newEquip}
                  onChange={(e) => setNewEquip(e.target.value as Equipment)}
                  className="w-full h-11 px-3 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-white focus:border-[#1780f5] outline-none"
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
                className="flex-1 h-11 rounded-xl bg-white/6 text-gray-300 text-sm font-semibold hover:bg-white/10"
              >
                Back
              </button>
              <button
                type="submit"
                className="flex-1 h-11 rounded-xl bg-[#1780f5] text-white text-sm font-semibold hover:bg-blue-600"
              >
                Save & Add
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="p-4 space-y-3 border-b border-white/6">
              <div className="relative">
                <Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search exercise, muscle, or equipment..."
                  className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-white placeholder-gray-500 focus:border-[#1780f5] outline-none"
                />
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {MUSCLES.map((m) => (
                  <button
                    key={m}
                    onClick={() => setMuscle(m)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      muscle === m
                        ? 'bg-[#1780f5] text-white'
                        : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-white/5">
              {previewEx && (
                <div className="p-4 bg-[#0e1118] border-b border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-bold text-white">{previewEx.name}</div>
                      <div className="text-xs text-gray-400">{previewEx.muscleGroup} · {previewEx.equipment}</div>
                    </div>
                    <button onClick={() => setPreviewEx(null)} className="text-gray-400 hover:text-white p-1">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <ExerciseMedia images={previewEx.images} name={previewEx.name} size="hero" />
                  {previewEx.instructions && previewEx.instructions.length > 0 && (
                    <ol className="text-xs text-gray-300 space-y-1 list-decimal list-inside max-h-28 overflow-y-auto">
                      {previewEx.instructions.slice(0, 5).map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  )}
                  <button
                    onClick={() => onSelect(previewEx)}
                    className="w-full h-9 rounded-xl bg-[#1780f5] hover:bg-blue-600 text-white text-xs font-bold"
                  >
                    + Add "{previewEx.name}"
                  </button>
                </div>
              )}

              {filtered.length === 0 ? (
                <div className="p-8 text-center text-sm text-gray-500">
                  No exercises found.
                  <button
                    onClick={() => {
                      setNewName(query);
                      setCreating(true);
                    }}
                    className="block mx-auto mt-3 px-4 py-2 rounded-xl bg-[#1780f5]/15 text-[#1780f5] font-semibold"
                  >
                    + Create "{query || 'Custom Exercise'}"
                  </button>
                </div>
              ) : (
                <>
                  {filtered.slice(0, limit).map((ex) => (
                    <div
                      key={ex.id}
                      className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-white/5 transition-colors"
                    >
                      <button
                        onClick={() => onSelect(ex)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <ExerciseMedia images={ex.images} name={ex.name} size="thumb" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white flex items-center gap-2 truncate">
                            <span className="truncate">{ex.name}</span>
                            {ex.isCustom && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 font-bold shrink-0">
                                CUSTOM
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-gray-400 mt-0.5">
                            {ex.muscleGroup} · {ex.equipment}
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        {ex.images && ex.images.length > 0 && (
                          <button
                            onClick={() => setPreviewEx(ex)}
                            title="Preview movement demo"
                            className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/10"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => onSelect(ex)}
                          title="Add exercise"
                          className="p-2 rounded-lg text-[#1780f5] hover:bg-[#1780f5]/15"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {filtered.length > limit && (
                    <button
                      onClick={() => setLimit((l) => l + 80)}
                      className="w-full py-3 text-xs font-bold text-[#3b9eff] hover:bg-white/5"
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
