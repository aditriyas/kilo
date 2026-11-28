import React, { useMemo, useState } from 'react';
import { Search, Plus, X, TrendingUp } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import type { CompletedWorkout, Equipment, ExerciseTemplate, MuscleGroup } from '../types';
import { calcEstimated1RM, uid } from '../lib/store';
import { ExerciseMedia } from './ExerciseMedia';

interface Props {
  allExercises: ExerciseTemplate[];
  workouts: CompletedWorkout[];
  weightUnit: 'kg' | 'lbs';
  onCreateCustom: (ex: ExerciseTemplate) => void;
}

const MUSCLES: Array<MuscleGroup | 'All'> = [
  'All', 'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps',
  'Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Core', 'Cardio', 'Full Body',
];

const EQUIPMENTS: Equipment[] = [
  'Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Smith Machine', 'Kettlebell', 'Bands', 'Other',
];

export const ExercisesTab: React.FC<Props> = ({ allExercises, workouts, weightUnit, onCreateCustom }) => {
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | 'All'>('All');
  const [limit, setLimit] = useState(60);
  const [selected, setSelected] = useState<ExerciseTemplate | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [newMuscle, setNewMuscle] = useState<MuscleGroup>('Chest');
  const [newEquip, setNewEquip] = useState<Equipment>('Dumbbell');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allExercises.filter((e) => {
      if (muscle !== 'All' && e.muscleGroup !== muscle) return false;
      if (q && !e.name.toLowerCase().includes(q) && !e.muscleGroup.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allExercises, query, muscle]);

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
          <h1 className="text-2xl font-extrabold text-white tracking-tight">Exercises</h1>
          <p className="text-xs text-gray-400 mt-0.5">{allExercises.length} exercises · Tap any to view 1RM progress</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="h-9 px-3.5 rounded-xl bg-[#1780f5] hover:bg-blue-600 text-xs font-bold text-white flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Custom
        </button>
      </div>

      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search exercises..."
            className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#12151d] border border-white/10 text-sm text-white placeholder-gray-500 focus:border-[#1780f5] outline-none"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {MUSCLES.map((m) => (
            <button
              key={m}
              onClick={() => setMuscle(m)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                muscle === m ? 'bg-[#1780f5] text-white' : 'bg-white/5 text-gray-400 hover:bg-white/10'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-[#12151d] border border-white/8 divide-y divide-white/5 overflow-hidden">
        {filtered.slice(0, limit).map((ex) => (
          <button
            key={ex.id}
            onClick={() => setSelected(ex)}
            className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/5 text-left transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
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
                <div className="text-xs text-gray-500 mt-0.5">
                  {ex.muscleGroup} · {ex.equipment}
                </div>
              </div>
            </div>
            <TrendingUp className="w-4 h-4 text-gray-600 shrink-0" />
          </button>
        ))}
        {filtered.length > limit && (
          <button
            onClick={() => setLimit((l) => l + 80)}
            className="w-full py-3.5 text-xs font-bold text-[#3b9eff] hover:bg-white/5"
          >
            Load more exercises ({filtered.length - limit} remaining)
          </button>
        )}
      </div>

      {/* Exercise Detail + Animated Demo + Instructions + 1RM Chart Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#14171f] border border-white/10 p-5 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-white">{selected.name}</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  {selected.muscleGroup} · {selected.equipment}
                </p>
              </div>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <ExerciseMedia images={selected.images} name={selected.name} size="hero" />

            {selected.instructions && selected.instructions.length > 0 && (
              <div className="rounded-xl bg-[#0b0d12] p-3.5 border border-white/6 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">How To Perform</div>
                <ol className="text-xs text-gray-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                  {selected.instructions.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
            )}

            {selectedHistory.length === 0 ? (
              <div className="rounded-xl bg-[#0b0d12] p-8 text-center text-xs text-gray-500">
                No logged sets for this exercise yet. Complete a workout to see your 1RM & strength progression!
              </div>
            ) : (
              <>
                <div className="rounded-xl bg-[#0b0d12] p-3.5 border border-white/6">
                  <div className="text-[10px] font-bold uppercase text-gray-400 mb-2">
                    Estimated 1RM Progression ({weightUnit})
                  </div>
                  <div className="h-44">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={selectedHistory}>
                        <XAxis dataKey="date" stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} width={40} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#14171f',
                            borderColor: 'rgba(255,255,255,0.1)',
                            borderRadius: '10px',
                            fontSize: '12px',
                          }}
                        />
                        <Line type="monotone" dataKey="est1rm" stroke="#1780f5" strokeWidth={2.5} dot={{ r: 4 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase text-gray-500">Recent Sessions</div>
                  {[...selectedHistory].reverse().map((pt, idx) => (
                    <div key={idx} className="rounded-xl bg-[#0b0d12] px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <span className="text-gray-400 font-semibold">{pt.date}</span>
                      <span className="text-gray-200 font-mono">{pt.sets}</span>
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
            className="w-full max-w-md rounded-2xl bg-[#14171f] border border-white/10 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Create Custom Exercise</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-gray-400 hover:text-white">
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
              className="w-full h-11 px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-white outline-none focus:border-[#1780f5]"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={newMuscle}
                onChange={(e) => setNewMuscle(e.target.value as MuscleGroup)}
                className="h-11 px-3 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-white outline-none"
              >
                {MUSCLES.filter((m) => m !== 'All').map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
              <select
                value={newEquip}
                onChange={(e) => setNewEquip(e.target.value as Equipment)}
                className="h-11 px-3 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-white outline-none"
              >
                {EQUIPMENTS.map((eq) => (
                  <option key={eq} value={eq}>{eq}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="w-full h-11 rounded-xl bg-[#1780f5] text-white text-sm font-bold">
              Save Exercise
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
