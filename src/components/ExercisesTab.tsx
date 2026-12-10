import React, { useMemo, useRef, useState } from 'react';
import { Search, Plus, X, TrendingUp, Wind, Sparkles } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import type { CompletedWorkout, Equipment, ExerciseTemplate, MuscleGroup } from '../types';
import { calcEstimated1RM, uid } from '../lib/store';
import { useDialogAccessibility } from '../lib/useDialogAccessibility';
import { ExerciseMedia } from './ExerciseMedia';

interface Props {
  allExercises: ExerciseTemplate[];
  workouts: CompletedWorkout[];
  weightUnit: 'kg' | 'lbs';
  onCreateCustom: (ex: ExerciseTemplate) => void;
}

const MUSCLES: Array<MuscleGroup | 'All'> = [
  'All', 'Yoga', 'Mobility', 'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps',
  'Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Core', 'Cardio', 'Full Body',
];

const EQUIPMENTS: Equipment[] = [
  'Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Mat', 'Smith Machine', 'Kettlebell', 'Bands', 'Other',
];

export const ExercisesTab: React.FC<Props> = ({ allExercises, workouts, weightUnit, onCreateCustom }) => {
  const [category, setCategory] = useState<'all' | 'strength' | 'yoga'>('all');
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | 'All'>('All');
  const [limit, setLimit] = useState(60);
  const [selected, setSelected] = useState<ExerciseTemplate | null>(null);
  const exerciseDialog = useRef<HTMLDivElement>(null);
  useDialogAccessibility(Boolean(selected), exerciseDialog, () => setSelected(null));
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [newMuscle, setNewMuscle] = useState<MuscleGroup>('Chest');
  const [newEquip, setNewEquip] = useState<Equipment>('Dumbbell');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allExercises.filter((e) => {
      const isYoga = e.category === 'yoga' || e.muscleGroup === 'Yoga' || e.muscleGroup === 'Mobility';
      if (category === 'yoga' && !isYoga) return false;
      if (category === 'strength' && isYoga) return false;
      if (muscle !== 'All' && e.muscleGroup !== muscle) return false;
      if (
        q &&
        !e.name.toLowerCase().includes(q) &&
        !(e.sanskritName || '').toLowerCase().includes(q) &&
        !(e.focusArea || '').toLowerCase().includes(q) &&
        !e.muscleGroup.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allExercises, category, query, muscle]);

  const selectedHistory = useMemo(() => {
    if (!selected) return [];
    const pts: Array<{ date: string; maxWeight: number; est1rm: number; sets: string }> = [];
    for (const w of [...workouts].reverse()) {
      const ex = w.exercises.find((e) => e.exerciseTemplateId === selected.id);
      if (!ex) continue;
      const done = ex.sets.filter((s) => s.completed && s.type !== 'warmup' && Number(s.weight) > 0);
      if (done.length === 0) continue;
      let maxW = 0;
      let max1rm = 0;
      for (const s of done) {
        const wt = Number(s.weight) || 0;
        const rp = Number(s.reps) || 0;
        if (wt > maxW) maxW = wt;
        const orm = calcEstimated1RM(wt, rp);
        if (orm > max1rm) max1rm = orm;
      }
      pts.push({
        date: new Date(w.startedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        maxWeight: maxW,
        est1rm: max1rm,
        sets: done.map((s) => `${s.weight}${weightUnit}×${s.reps}`).join(', '),
      });
    }
    return pts;
  }, [selected, workouts, weightUnit]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreateCustom({
      id: uid('ex-custom'),
      name: name.trim(),
      muscleGroup: newMuscle,
      equipment: newEquip,
      isCustom: true,
    });
    setName('');
    setShowCreate(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--kilo-text)] tracking-tight">Exercises</h1>
          <p className="text-xs text-[var(--kilo-muted)] mt-0.5">{allExercises.length} exercises · Tap any to view 1RM progress</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="h-9 px-3.5 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 text-xs font-bold text-[var(--kilo-text)] flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Custom
        </button>
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-1 p-0.5 rounded-md bg-[var(--kilo-surface)] border border-[var(--kilo-line)] w-fit">
          {(['all', 'strength', 'yoga'] as const).map((cat) => (
            <button
              key={cat}
              onClick={() => {
                setCategory(cat);
                setMuscle('All');
              }}
              className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                category === cat ? 'bg-[var(--kilo-line-subtle)] text-[var(--kilo-text)]' : 'text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]'
              }`}
            >
              {cat === 'all' ? `All (${allExercises.length})` : cat === 'strength' ? 'Strength' : 'Yoga & Mobility'}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--kilo-dim)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={category === 'yoga' ? 'Search yoga poses, Sanskrit name, focus area...' : 'Search exercises or yoga poses...'}
            className="w-full h-10 pl-10 pr-4 rounded-md bg-[var(--kilo-card)] border border-[var(--kilo-line)] text-sm text-[var(--kilo-text)] placeholder-gray-500 focus:border-[var(--kilo-accent)] outline-none"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {MUSCLES.map((m) => (
            <button
              key={m}
              onClick={() => setMuscle(m)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                muscle === m ? 'bg-[var(--kilo-accent-fill)] text-[var(--kilo-text)]' : 'bg-[var(--kilo-overlay)]/5 text-[var(--kilo-muted)] hover:bg-[var(--kilo-overlay)]/10'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] divide-y divide-[var(--kilo-line-subtle)] overflow-hidden">
        {filtered.slice(0, limit).map((ex) => (
          <button
            key={ex.id}
            onClick={() => setSelected(ex)}
            className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--kilo-overlay)]/5 text-left transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <ExerciseMedia images={ex.images} name={ex.name} size="thumb" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--kilo-text)] flex items-center gap-2 truncate">
                  <span className="truncate">{ex.name}</span>
                  {ex.category === 'yoga' && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--kilo-accent-fill)]/35 border border-[var(--kilo-accent)]/35 text-[var(--kilo-accent)] font-mono shrink-0">
                      {ex.focusArea || 'Yoga'}
                    </span>
                  )}
                  {ex.isCustom && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-[var(--kilo-purple)] font-bold shrink-0">
                      CUSTOM
                    </span>
                  )}
                </div>
                <div className="text-xs text-[var(--kilo-dim)] mt-0.5 truncate">
                  {ex.sanskritName
                    ? `${ex.sanskritName} · ${ex.defaultHoldSec || 45}s${ex.bothSides ? ' (L/R)' : ''}`
                    : `${ex.muscleGroup} · ${ex.equipment}`}
                </div>
              </div>
            </div>
            <TrendingUp className="w-4 h-4 text-gray-600 shrink-0" />
          </button>
        ))}
        {filtered.length > limit && (
          <button
            onClick={() => setLimit((l) => l + 80)}
            className="w-full py-3.5 text-xs font-bold text-[var(--kilo-accent)] hover:bg-[var(--kilo-overlay)]/5"
          >
            Load more exercises ({filtered.length - limit} remaining)
          </button>
        )}
      </div>

      {/* Exercise Detail + Animated Demo + Instructions + 1RM Chart Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div ref={exerciseDialog} role="dialog" aria-modal="true" aria-labelledby="exercise-detail-title" tabIndex={-1} className="w-full max-w-lg rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-5 space-y-4 max-h-[88vh] overflow-y-auto overscroll-contain">
            <div className="flex items-start justify-between">
              <div>
                <h2 id="exercise-detail-title" className="text-base font-bold text-[var(--kilo-text)] flex items-center gap-2">
                  {selected.category === 'yoga' && <Sparkles className="w-4 h-4 text-[var(--kilo-accent)]" />}
                  {selected.name}
                </h2>
                <p className="text-xs text-[var(--kilo-muted)] mt-0.5">
                  {selected.sanskritName ? `${selected.sanskritName} · ` : ''}
                  {selected.focusArea || selected.muscleGroup} · {selected.equipment}
                  {selected.defaultHoldSec ? ` · ${selected.defaultHoldSec}s${selected.bothSides ? ' each side' : ''}` : ''}
                </p>
              </div>
              <button aria-label="Close exercise details" onClick={() => setSelected(null)} className="text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]">
                <X className="w-5 h-5" />
              </button>
            </div>

            {selected.breathCue && (
              <div className="rounded-md bg-[var(--kilo-accent-fill)]/20 border border-[var(--kilo-accent)]/30 px-3.5 py-2.5 flex items-center gap-2 text-xs text-[var(--kilo-secondary)]">
                <Wind className="w-4 h-4 text-[var(--kilo-accent)] shrink-0" />
                <span>{selected.breathCue}</span>
              </div>
            )}

            {(selected.category !== 'yoga' || Boolean(selected.images?.length)) && (
              <ExerciseMedia images={selected.images} demoUrl={selected.demoUrl} name={selected.name} size="hero" />
            )}

            {selected.instructions && selected.instructions.length > 0 && (
              <div className="rounded-md bg-[var(--kilo-canvas)] p-3.5 border border-[var(--kilo-line-subtle)] space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--kilo-muted)]">How To Perform</div>
                <ol className="text-xs text-[var(--kilo-secondary)] space-y-1.5 list-decimal list-inside leading-relaxed">
                  {selected.instructions.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
            )}

            {selectedHistory.length === 0 ? (
              <div className="rounded-md bg-[var(--kilo-canvas)] p-8 text-center text-xs text-[var(--kilo-dim)]">
                No logged sets for this exercise yet. Complete a workout to see your 1RM & strength progression!
              </div>
            ) : (
              <>
                <div className="rounded-md bg-[var(--kilo-canvas)] p-3.5 border border-[var(--kilo-line-subtle)]">
                  <div className="text-[10px] font-bold uppercase text-[var(--kilo-muted)] mb-2">
                    Estimated 1RM Progression ({weightUnit})
                  </div>
                  <div className="h-44">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={selectedHistory}>
                        <XAxis dataKey="date" stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} width={40} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'var(--kilo-card)',
                            borderColor: 'var(--kilo-line)',
                            borderRadius: '10px',
                            fontSize: '12px',
                          }}
                        />
                        <Line type="monotone" dataKey="est1rm" stroke="var(--kilo-accent)" strokeWidth={2.5} dot={{ r: 4 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase text-[var(--kilo-dim)]">Recent Sessions</div>
                  {[...selectedHistory].reverse().map((pt, idx) => (
                    <div key={idx} className="rounded-md bg-[var(--kilo-canvas)] px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <span className="text-[var(--kilo-muted)] font-semibold">{pt.date}</span>
                      <span className="text-[var(--kilo-text)] font-mono">{pt.sets}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Create Custom Exercise Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--kilo-text)]">Create Custom Exercise</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Exercise name"
              className="w-full h-11 px-3.5 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-sm text-[var(--kilo-text)] outline-none focus:border-[var(--kilo-accent)]"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={newMuscle}
                onChange={(e) => setNewMuscle(e.target.value as MuscleGroup)}
                className="h-11 px-3 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-sm text-[var(--kilo-text)] outline-none"
              >
                {MUSCLES.filter((m) => m !== 'All').map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
              <select
                value={newEquip}
                onChange={(e) => setNewEquip(e.target.value as Equipment)}
                className="h-11 px-3 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-sm text-[var(--kilo-text)] outline-none"
              >
                {EQUIPMENTS.map((eq) => (
                  <option key={eq} value={eq}>{eq}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="w-full h-11 rounded-md bg-[var(--kilo-accent-fill)] text-[var(--kilo-text)] text-sm font-bold">
              Save Exercise
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
