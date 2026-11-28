import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X, Clock } from 'lucide-react';
import type { ExerciseTemplate, Routine, RoutineExercise, RoutineFolder, SetType } from '../types';
import { uid } from '../lib/store';
import { ExercisePickerModal } from './ExercisePickerModal';

interface Props {
  initialRoutine: Routine | null;
  folders: RoutineFolder[];
  allExercises: ExerciseTemplate[];
  weightUnit: 'kg' | 'lbs';
  defaultRestSec: number;
  onSave: (routine: Routine) => void;
  onClose: () => void;
  onCreateCustomExercise: (ex: ExerciseTemplate) => void;
}

const SET_CYCLE: SetType[] = ['normal', 'warmup', 'failure', 'dropset'];

export const RoutineEditorModal: React.FC<Props> = ({
  initialRoutine,
  folders,
  allExercises,
  weightUnit,
  defaultRestSec,
  onSave,
  onClose,
  onCreateCustomExercise,
}) => {
  const [title, setTitle] = useState(initialRoutine?.title || '');
  const [folderId, setFolderId] = useState<string | null>(initialRoutine?.folderId ?? (folders[0]?.id || null));
  const [notes, setNotes] = useState(initialRoutine?.notes || '');
  const [exercises, setExercises] = useState<RoutineExercise[]>(initialRoutine?.exercises || []);
  const [showPicker, setShowPicker] = useState(false);

  const exMap = useMemo(() => new Map(allExercises.map((e) => [e.id, e])), [allExercises]);

  const handleAddExercise = (tmpl: ExerciseTemplate) => {
    setExercises((prev) => [
      ...prev,
      {
        id: uid('rex'),
        exerciseTemplateId: tmpl.id,
        notes: '',
        restSeconds: defaultRestSec,
        sets: [
          { id: uid('rs'), type: 'normal', weight: '', reps: 10 },
          { id: uid('rs'), type: 'normal', weight: '', reps: 10 },
          { id: uid('rs'), type: 'normal', weight: '', reps: 10 },
        ],
      },
    ]);
    setShowPicker(false);
  };

  const updateEx = (id: string, fn: (e: RoutineExercise) => RoutineExercise) => {
    setExercises((prev) => prev.map((e) => (e.id === id ? fn(e) : e)));
  };

  const handleSave = () => {
    if (!title.trim()) return;
    onSave({
      id: initialRoutine?.id || uid('routine'),
      folderId,
      title: title.trim(),
      notes,
      exercises,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#121212] flex flex-col">
      <header className="shrink-0 bg-[#1c1c1c] border-b border-[#2e2e2e] px-4 py-3.5">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <button onClick={onClose} className="text-sm font-semibold text-[#8f8f8f] hover:text-[#ededed]">
            Cancel
          </button>
          <h2 className="text-sm font-bold text-[#ededed]">
            {initialRoutine ? 'Edit Routine' : 'Create Routine'}
          </h2>
          <button
            onClick={handleSave}
            disabled={!title.trim()}
            className="px-4 py-1.5 rounded-md bg-[#006239] hover:bg-[#057a49] border border-[#3ecf8e]/45 disabled:opacity-40 text-sm font-bold text-[#ededed]"
          >
            Save
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-5">
        <div className="max-w-3xl mx-auto space-y-4 pb-16">
          <div className="rounded-lg bg-[#1c1c1c] border border-[#2e2e2e] p-4 space-y-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Routine title (e.g. Push Day)"
              className="w-full text-lg font-bold text-[#ededed] placeholder-gray-600 bg-transparent outline-none"
            />
            <div className="flex flex-wrap gap-3">
              <select
                value={folderId || ''}
                onChange={(e) => setFolderId(e.target.value || null)}
                className="h-9 px-3 rounded-md bg-[#121212] border border-[#2e2e2e] text-xs font-semibold text-[#b4b4b4] outline-none"
              >
                <option value="">No Folder</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Routine notes (optional)"
                className="flex-1 min-w-[180px] h-9 px-3 rounded-md bg-[#121212] border border-[#2e2e2e] text-xs text-[#b4b4b4] placeholder-gray-600 outline-none"
              />
            </div>
          </div>

          {exercises.map((ex) => {
            const tmpl = exMap.get(ex.exerciseTemplateId);
            let normalCount = 0;
            return (
              <div key={ex.id} className="rounded-lg bg-[#1c1c1c] border border-[#2e2e2e] p-4 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-sm font-bold text-[#3ecf8e]">{tmpl?.name || ex.exerciseTemplateId}</div>
                    <label className="flex items-center gap-1 text-xs text-[#8f8f8f] mt-1">
                      <Clock className="w-3.5 h-3.5 text-[#3ecf8e]" />
                      <span>Rest:</span>
                      <select
                        value={ex.restSeconds}
                        onChange={(e) => updateEx(ex.id, (c) => ({ ...c, restSeconds: Number(e.target.value) }))}
                        className="bg-transparent text-[#3ecf8e] font-semibold outline-none"
                      >
                        <option className="bg-[#1c1c1c]" value={0}>OFF</option>
                        <option className="bg-[#1c1c1c]" value={60}>1:00</option>
                        <option className="bg-[#1c1c1c]" value={90}>1:30</option>
                        <option className="bg-[#1c1c1c]" value={120}>2:00</option>
                        <option className="bg-[#1c1c1c]" value={150}>2:30</option>
                        <option className="bg-[#1c1c1c]" value={180}>3:00</option>
                      </select>
                    </label>
                  </div>
                  <button
                    onClick={() => setExercises((prev) => prev.filter((item) => item.id !== ex.id))}
                    className="p-1.5 rounded-lg text-[#707070] hover:text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="grid grid-cols-[44px_1fr_1fr_32px] gap-2 text-[10px] font-bold uppercase text-[#707070] text-center">
                    <div>SET</div>
                    <div>TARGET {weightUnit.toUpperCase()}</div>
                    <div>TARGET REPS</div>
                    <div></div>
                  </div>
                  {ex.sets.map((s) => {
                    if (s.type === 'normal') normalCount++;
                    return (
                      <div key={s.id} className="grid grid-cols-[44px_1fr_1fr_32px] gap-2 items-center">
                        <button
                          onClick={() =>
                            updateEx(ex.id, (c) => ({
                              ...c,
                              sets: c.sets.map((it) =>
                                it.id === s.id
                                  ? { ...it, type: SET_CYCLE[(SET_CYCLE.indexOf(it.type) + 1) % SET_CYCLE.length] }
                                  : it
                              ),
                            }))
                          }
                          className="h-9 rounded-lg bg-white/5 text-xs font-bold text-[#b4b4b4]"
                        >
                          {s.type === 'warmup' ? 'W' : s.type === 'failure' ? 'F' : s.type === 'dropset' ? 'D' : normalCount}
                        </button>
                        <input
                          type="number"
                          step="any"
                          value={s.weight}
                          placeholder="—"
                          onChange={(e) =>
                            updateEx(ex.id, (c) => ({
                              ...c,
                              sets: c.sets.map((it) =>
                                it.id === s.id ? { ...it, weight: e.target.value === '' ? '' : Number(e.target.value) } : it
                              ),
                            }))
                          }
                          className="h-9 rounded-lg bg-[#121212] border border-[#2e2e2e] text-center text-sm font-bold text-[#ededed] outline-none focus:border-[#3ecf8e]"
                        />
                        <input
                          type="number"
                          value={s.reps}
                          placeholder="10"
                          onChange={(e) =>
                            updateEx(ex.id, (c) => ({
                              ...c,
                              sets: c.sets.map((it) =>
                                it.id === s.id ? { ...it, reps: e.target.value === '' ? '' : Number(e.target.value) } : it
                              ),
                            }))
                          }
                          className="h-9 rounded-lg bg-[#121212] border border-[#2e2e2e] text-center text-sm font-bold text-[#ededed] outline-none focus:border-[#3ecf8e]"
                        />
                        <button
                          onClick={() =>
                            updateEx(ex.id, (c) => ({ ...c, sets: c.sets.filter((it) => it.id !== s.id) }))
                          }
                          className="h-8 w-8 flex items-center justify-center text-gray-600 hover:text-red-400"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <button
                  onClick={() =>
                    updateEx(ex.id, (c) => {
                      const last = c.sets[c.sets.length - 1];
                      return {
                        ...c,
                        sets: [...c.sets, { id: uid('rs'), type: 'normal', weight: last?.weight ?? '', reps: last?.reps ?? 10 }],
                      };
                    })
                  }
                  className="w-full h-9 rounded-md bg-white/5 hover:bg-white/10 text-xs font-bold text-[#b4b4b4] flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Set
                </button>
              </div>
            );
          })}

          <button
            onClick={() => setShowPicker(true)}
            className="w-full h-12 rounded-lg bg-[#1c1c1c] hover:bg-[#232323] border border-[#3ecf8e]/35 text-[#3ecf8e] font-bold text-sm flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" /> Add Exercise
          </button>
        </div>
      </main>

      {showPicker && (
        <ExercisePickerModal
          exercises={allExercises}
          onSelect={handleAddExercise}
          onCreateCustom={onCreateCustomExercise}
          onClose={() => setShowPicker(false)}
        />
      )}
    </div>
  );
};
