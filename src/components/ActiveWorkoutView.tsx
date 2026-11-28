import React, { useEffect, useMemo, useState } from 'react';
import {
  Check, Clock, Plus, Trash2, Trophy, X, ChevronDown, Timer, SkipForward, Calculator, Flame,
} from 'lucide-react';
import type {
  ActiveExercise, ActiveSet, ActiveWorkout, CompletedWorkout, ExerciseTemplate, SetType,
} from '../types';
import { computeWorkoutPRs, getPreviousPerformance, playRestBeep, uid } from '../lib/store';
import { ExercisePickerModal } from './ExercisePickerModal';
import { ExerciseMedia } from './ExerciseMedia';
import { PlateCalculatorModal } from './PlateCalculatorModal';

interface Props {
  workout: ActiveWorkout;
  history: CompletedWorkout[];
  allExercises: ExerciseTemplate[];
  weightUnit: 'kg' | 'lbs';
  defaultRestSec: number;
  onChange: (updated: ActiveWorkout) => void;
  onFinish: (completed: CompletedWorkout, updateRoutine: boolean) => void;
  onDiscard: () => void;
  onMinimize: () => void;
  onCreateCustomExercise: (ex: ExerciseTemplate) => void;
}

const SET_CYCLE: SetType[] = ['normal', 'warmup', 'failure', 'dropset'];

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ActiveWorkoutView: React.FC<Props> = ({
  workout,
  history,
  allExercises,
  weightUnit,
  defaultRestSec,
  onChange,
  onFinish,
  onDiscard,
  onMinimize,
  onCreateCustomExercise,
}) => {
  const [elapsedSec, setElapsedSec] = useState(() =>
    Math.max(0, Math.floor((Date.now() - new Date(workout.startedAt).getTime()) / 1000))
  );
  const [restRemaining, setRestRemaining] = useState<number>(0);
  const [restTotal, setRestTotal] = useState<number>(0);
  const [showPicker, setShowPicker] = useState(false);
  const [infoExercise, setInfoExercise] = useState<ExerciseTemplate | null>(null);
  const [showPlateCalc, setShowPlateCalc] = useState(false);
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [updateRoutine, setUpdateRoutine] = useState(true);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const exMap = useMemo(() => new Map(allExercises.map((e) => [e.id, e])), [allExercises]);

  // Live workout elapsed timer
  useEffect(() => {
    const iv = setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - new Date(workout.startedAt).getTime()) / 1000)));
    }, 1000);
    return () => clearInterval(iv);
  }, [workout.startedAt]);

  // Auto rest timer countdown
  useEffect(() => {
    if (restRemaining <= 0) return;
    const iv = setInterval(() => {
      setRestRemaining((prev) => {
        if (prev <= 1) {
          playRestBeep();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [restRemaining > 0]);

  const stats = useMemo(() => {
    let volume = 0;
    let doneSets = 0;
    let totalSets = 0;
    for (const ex of workout.exercises) {
      for (const s of ex.sets) {
        totalSets++;
        if (s.completed) {
          doneSets++;
          if (s.type !== 'warmup') {
            volume += (Number(s.weight) || 0) * (Number(s.reps) || 0);
          }
        }
      }
    }
    return { volume: Math.round(volume), doneSets, totalSets };
  }, [workout]);

  const previewPRs = useMemo(
    () => (showFinishModal ? computeWorkoutPRs(workout, history, allExercises) : []),
    [showFinishModal, workout, history, allExercises]
  );

  const updateExercise = (exId: string, fn: (ex: ActiveExercise) => ActiveExercise) => {
    onChange({
      ...workout,
      exercises: workout.exercises.map((e) => (e.id === exId ? fn(e) : e)),
    });
  };

  const toggleSetComplete = (ex: ActiveExercise, setId: string) => {
    let turnedOn = false;
    updateExercise(ex.id, (cur) => ({
      ...cur,
      sets: cur.sets.map((s) => {
        if (s.id !== setId) return s;
        const next = !s.completed;
        if (next) turnedOn = true;
        // Auto-fill from previous if empty when checking off
        const weight = s.weight === '' && s.previousWeight ? s.previousWeight : s.weight;
        const reps = s.reps === '' && s.previousReps ? s.previousReps : s.reps;
        return { ...s, weight, reps, completed: next };
      }),
    }));
    if (turnedOn && ex.restSeconds > 0) {
      setRestTotal(ex.restSeconds);
      setRestRemaining(ex.restSeconds);
    }
  };

  const cycleSetType = (exId: string, setId: string) => {
    updateExercise(exId, (cur) => ({
      ...cur,
      sets: cur.sets.map((s) => {
        if (s.id !== setId) return s;
        const nextIdx = (SET_CYCLE.indexOf(s.type) + 1) % SET_CYCLE.length;
        return { ...s, type: SET_CYCLE[nextIdx] };
      }),
    }));
  };

  const addSet = (exId: string) => {
    updateExercise(exId, (cur) => {
      const last = cur.sets[cur.sets.length - 1];
      const newSet: ActiveSet = {
        id: uid('set'),
        type: 'normal',
        weight: last ? last.weight : '',
        reps: last ? last.reps : '',
        completed: false,
      };
      return { ...cur, sets: [...cur.sets, newSet] };
    });
  };

  const addWarmupSets = (exId: string) => {
    updateExercise(exId, (cur) => {
      const firstWorking = cur.sets.find((s) => s.type !== 'warmup' && (Number(s.weight) > 0 || (s.previousWeight && s.previousWeight > 0)));
      const workWeight = Number(firstWorking?.weight) || firstWorking?.previousWeight || 40;
      const roundTo = weightUnit === 'kg' ? 2.5 : 5;
      const snap = (w: number) => Math.max(roundTo, Math.round(w / roundTo) * roundTo);
      const warmups: ActiveSet[] = [
        { id: uid('wset'), type: 'warmup', weight: snap(workWeight * 0.5), reps: 8, completed: false },
        { id: uid('wset'), type: 'warmup', weight: snap(workWeight * 0.7), reps: 5, completed: false },
        { id: uid('wset'), type: 'warmup', weight: snap(workWeight * 0.85), reps: 2, completed: false },
      ];
      return { ...cur, sets: [...warmups, ...cur.sets] };
    });
  };

  const removeSet = (exId: string, setId: string) => {
    updateExercise(exId, (cur) => ({
      ...cur,
      sets: cur.sets.filter((s) => s.id !== setId),
    }));
  };

  const handleAddExercise = (template: ExerciseTemplate) => {
    const prev = getPreviousPerformance(history, template.id);
    const newEx: ActiveExercise = {
      id: uid('aex'),
      exerciseTemplateId: template.id,
      notes: '',
      restSeconds: defaultRestSec,
      sets: [
        {
          id: uid('set'),
          type: 'normal',
          weight: prev[0]?.weight ?? '',
          reps: prev[0]?.reps ?? '',
          previousWeight: prev[0]?.weight ?? null,
          previousReps: prev[0]?.reps ?? null,
          completed: false,
        },
      ],
    };
    onChange({ ...workout, exercises: [...workout.exercises, newEx] });
    setShowPicker(false);
  };

  const handleConfirmFinish = () => {
    const endedAt = new Date().toISOString();
    const prs = computeWorkoutPRs(workout, history, allExercises);
    const completed: CompletedWorkout = {
      id: workout.id,
      routineId: workout.routineId,
      title: workout.title.trim() || 'Workout',
      notes: workout.notes,
      startedAt: workout.startedAt,
      endedAt,
      durationSec: elapsedSec,
      totalVolume: stats.volume,
      totalSets: stats.doneSets,
      exercises: workout.exercises.filter((e) => e.sets.some((s) => s.completed)),
      prs,
    };
    onFinish(completed, Boolean(workout.routineId && updateRoutine));
  };

  const renderSetBadge = (set: ActiveSet, normalIndex: number) => {
    if (set.type === 'warmup') return <span className="text-amber-400 font-bold">W</span>;
    if (set.type === 'failure') return <span className="text-red-400 font-bold">F</span>;
    if (set.type === 'dropset') return <span className="text-purple-400 font-bold">D</span>;
    return <span className="text-gray-300 font-bold">{normalIndex}</span>;
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#0b0d12] flex flex-col">
      {/* Top Sticky Live Workout Bar */}
      <header className="shrink-0 bg-[#12151d]/95 backdrop-blur-md border-b border-white/8 px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={onMinimize}
              title="Minimize workout"
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
            <input
              type="text"
              value={workout.title}
              onChange={(e) => onChange({ ...workout, title: e.target.value })}
              className="bg-transparent text-base font-bold text-white outline-none truncate w-full focus:underline"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowPlateCalc(true)}
              title="Barbell Plate Calculator"
              className="p-2 rounded-xl bg-white/6 hover:bg-white/12 text-gray-300 hover:text-white"
            >
              <Calculator className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowFinishModal(true)}
              className="px-4 py-2 rounded-xl bg-[#1780f5] hover:bg-blue-600 text-white text-sm font-bold shadow-lg shadow-blue-500/20"
            >
              Finish
            </button>
          </div>
        </div>

        {/* Live Metrics Strip */}
        <div className="max-w-3xl mx-auto grid grid-cols-3 gap-2 mt-3 pt-2.5 border-t border-white/6 text-center">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Duration</div>
            <div className="text-sm font-bold text-[#1780f5] font-mono mt-0.5">{formatDuration(elapsedSec)}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Volume</div>
            <div className="text-sm font-bold text-white mt-0.5">
              {stats.volume.toLocaleString()} {weightUnit}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Sets</div>
            <div className="text-sm font-bold text-emerald-400 mt-0.5">
              {stats.doneSets} / {stats.totalSets}
            </div>
          </div>
        </div>
      </header>

      {/* Auto Rest Timer Floating Banner */}
      {restRemaining > 0 && (
        <div className="shrink-0 bg-[#1780f5]/15 border-b border-[#1780f5]/30 px-4 py-2.5">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Timer className="w-4 h-4 text-[#1780f5] animate-pulse" />
              <span className="text-xs font-semibold text-blue-200">Rest Timer</span>
              <span className="text-base font-extrabold font-mono text-white">{formatDuration(restRemaining)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setRestRemaining((r) => Math.max(0, r - 15))}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
              >
                -15s
              </button>
              <button
                onClick={() => setRestRemaining((r) => r + 15)}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
              >
                +15s
              </button>
              <button
                onClick={() => setRestRemaining(0)}
                className="px-2.5 py-1 rounded-lg bg-[#1780f5] hover:bg-blue-600 text-xs font-bold text-white flex items-center gap-1"
              >
                <SkipForward className="w-3.5 h-3.5" /> Skip
              </button>
            </div>
          </div>
          {restTotal > 0 && (
            <div className="max-w-3xl mx-auto mt-2 h-1 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#1780f5] transition-all duration-1000"
                style={{ width: `${Math.min(100, (restRemaining / restTotal) * 100)}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Exercises List */}
      <main className="flex-1 overflow-y-auto px-4 py-5">
        <div className="max-w-3xl mx-auto space-y-5 pb-20">
          {workout.exercises.length === 0 && (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#12151d]/60 p-10 text-center">
              <p className="text-sm text-gray-400">No exercises yet. Tap below to start logging!</p>
            </div>
          )}

          {workout.exercises.map((ex) => {
            const tmpl = exMap.get(ex.exerciseTemplateId);
            let normalCounter = 0;

            return (
              <div key={ex.id} className="rounded-2xl bg-[#12151d] border border-white/8 overflow-hidden">
                <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3 min-w-0">
                    {tmpl && (
                      <button
                        onClick={() => setInfoExercise(tmpl)}
                        title="View movement demo & form"
                        className="shrink-0 mt-0.5"
                      >
                        <ExerciseMedia images={tmpl.images} name={tmpl.name} size="thumb" />
                      </button>
                    )}
                    <div className="min-w-0">
                      <button
                        onClick={() => tmpl && setInfoExercise(tmpl)}
                        className="text-left text-sm sm:text-base font-bold text-[#3b9eff] hover:underline truncate block max-w-full"
                      >
                        {tmpl?.name || ex.exerciseTemplateId}
                      </button>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-xs text-gray-500">{tmpl?.muscleGroup}</span>
                      <label className="flex items-center gap-1 text-xs text-gray-400 cursor-pointer">
                        <Clock className="w-3.5 h-3.5 text-[#1780f5]" />
                        <span>Rest:</span>
                        <select
                          value={ex.restSeconds}
                          onChange={(e) =>
                            updateExercise(ex.id, (c) => ({ ...c, restSeconds: Number(e.target.value) }))
                          }
                          className="bg-transparent text-[#3b9eff] font-semibold outline-none cursor-pointer"
                        >
                          <option className="bg-[#12151d]" value={0}>OFF</option>
                          <option className="bg-[#12151d]" value={30}>30s</option>
                          <option className="bg-[#12151d]" value={60}>1:00</option>
                          <option className="bg-[#12151d]" value={90}>1:30</option>
                          <option className="bg-[#12151d]" value={120}>2:00</option>
                          <option className="bg-[#12151d]" value={150}>2:30</option>
                          <option className="bg-[#12151d]" value={180}>3:00</option>
                        </select>
                      </label>
                    </div>
                  </div>
                  </div>
                  <button
                    onClick={() =>
                      onChange({
                        ...workout,
                        exercises: workout.exercises.filter((item) => item.id !== ex.id),
                      })
                    }
                    title="Remove exercise"
                    className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Exercise Notes */}
                <div className="px-4 pb-3">
                  <input
                    type="text"
                    value={ex.notes}
                    onChange={(e) => updateExercise(ex.id, (c) => ({ ...c, notes: e.target.value }))}
                    placeholder="Add exercise notes..."
                    className="w-full text-xs text-gray-300 placeholder-gray-600 bg-transparent outline-none"
                  />
                </div>

                {/* Sets Table */}
                <div className="px-3 pb-3">
                  <div className="grid grid-cols-[44px_1fr_76px_68px_46px_32px] gap-2 px-1 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500 text-center">
                    <div>SET</div>
                    <div className="text-left pl-1">PREVIOUS</div>
                    <div>{weightUnit.toUpperCase()}</div>
                    <div>REPS</div>
                    <div>✓</div>
                    <div></div>
                  </div>

                  <div className="space-y-1.5">
                    {ex.sets.map((s) => {
                      if (s.type === 'normal') normalCounter++;
                      return (
                        <div
                          key={s.id}
                          className={`grid grid-cols-[44px_1fr_76px_68px_46px_32px] gap-2 items-center px-1 py-1.5 rounded-xl transition-colors ${
                            s.completed ? 'bg-emerald-500/12' : 'bg-white/[0.02]'
                          }`}
                        >
                          <button
                            onClick={() => cycleSetType(ex.id, s.id)}
                            title="Tap to cycle: Normal / Warmup (W) / Failure (F) / Drop (D)"
                            className="h-8 rounded-lg bg-white/5 hover:bg-white/10 text-xs flex items-center justify-center"
                          >
                            {renderSetBadge(s, normalCounter)}
                          </button>

                          <div className="text-xs text-gray-500 pl-1 truncate">
                            {s.previousWeight && s.previousReps
                              ? `${s.previousWeight}${weightUnit} × ${s.previousReps}`
                              : '—'}
                          </div>

                          <input
                            type="number"
                            inputMode="decimal"
                            step="any"
                            value={s.weight}
                            placeholder={s.previousWeight ? String(s.previousWeight) : '0'}
                            onChange={(e) =>
                              updateExercise(ex.id, (c) => ({
                                ...c,
                                sets: c.sets.map((item) =>
                                  item.id === s.id
                                    ? { ...item, weight: e.target.value === '' ? '' : Number(e.target.value) }
                                    : item
                                ),
                              }))
                            }
                            className="h-9 w-full rounded-lg bg-[#0b0d12] border border-white/10 text-center text-sm font-bold text-white focus:border-[#1780f5] outline-none"
                          />

                          <input
                            type="number"
                            inputMode="numeric"
                            value={s.reps}
                            placeholder={s.previousReps ? String(s.previousReps) : '0'}
                            onChange={(e) =>
                              updateExercise(ex.id, (c) => ({
                                ...c,
                                sets: c.sets.map((item) =>
                                  item.id === s.id
                                    ? { ...item, reps: e.target.value === '' ? '' : Number(e.target.value) }
                                    : item
                                ),
                              }))
                            }
                            className="h-9 w-full rounded-lg bg-[#0b0d12] border border-white/10 text-center text-sm font-bold text-white focus:border-[#1780f5] outline-none"
                          />

                          <button
                            onClick={() => toggleSetComplete(ex, s.id)}
                            className={`h-9 w-full rounded-lg flex items-center justify-center transition-all ${
                              s.completed
                                ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/25'
                                : 'bg-white/8 text-gray-400 hover:bg-white/15'
                            }`}
                          >
                            <Check className="w-4 h-4 stroke-[3]" />
                          </button>

                          <button
                            onClick={() => removeSet(ex.id, s.id)}
                            className="h-8 w-8 rounded-lg flex items-center justify-center text-gray-600 hover:text-red-400"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex gap-2 mt-2.5">
                    <button
                      onClick={() => addSet(ex.id)}
                      className="flex-1 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-gray-300 flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Set
                    </button>
                    <button
                      onClick={() => addWarmupSets(ex.id)}
                      title="Auto-generate 50% / 70% / 85% warm-up ramp sets"
                      className="px-3 h-9 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 text-xs font-bold text-amber-400 flex items-center justify-center gap-1"
                    >
                      <Flame className="w-3.5 h-3.5" /> Warm-up
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Bottom Actions */}
          <button
            onClick={() => setShowPicker(true)}
            className="w-full h-12 rounded-2xl bg-[#1780f5]/15 hover:bg-[#1780f5]/25 border border-[#1780f5]/30 text-[#3b9eff] font-bold text-sm flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" /> Add Exercise
          </button>

          <button
            onClick={() => {
              if (!confirmDiscard) {
                setConfirmDiscard(true);
                setTimeout(() => setConfirmDiscard(false), 3000);
              } else {
                onDiscard();
              }
            }}
            className={`w-full h-11 rounded-2xl font-bold text-sm transition-colors ${
              confirmDiscard
                ? 'bg-red-600 text-white'
                : 'bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20'
            }`}
          >
            {confirmDiscard ? 'Tap again to Discard Workout' : 'Discard Workout'}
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

      {/* Mid-Workout Movement Demo & Instructions Modal */}
      {infoExercise && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#14171f] border border-white/10 p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-white">{infoExercise.name}</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  {infoExercise.muscleGroup} · {infoExercise.equipment}
                </p>
              </div>
              <button onClick={() => setInfoExercise(null)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <ExerciseMedia images={infoExercise.images} name={infoExercise.name} size="hero" />
            {infoExercise.instructions && infoExercise.instructions.length > 0 && (
              <div className="rounded-xl bg-[#0b0d12] p-3.5 border border-white/6 space-y-1.5">
                <div className="text-[10px] font-bold uppercase text-gray-400">Form Guide</div>
                <ol className="text-xs text-gray-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                  {infoExercise.instructions.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>
      )}

      {showPlateCalc && (
        <PlateCalculatorModal weightUnit={weightUnit} onClose={() => setShowPlateCalc(false)} />
      )}

      {/* Finish Workout Summary Modal */}
      {showFinishModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#14171f] border border-white/10 p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Finish Workout</h2>
              <button onClick={() => setShowFinishModal(false)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl bg-[#0b0d12] p-3 border border-white/6">
                <div className="text-[10px] font-bold text-gray-500 uppercase">Duration</div>
                <div className="text-sm font-bold text-[#1780f5] mt-1">{formatDuration(elapsedSec)}</div>
              </div>
              <div className="rounded-xl bg-[#0b0d12] p-3 border border-white/6">
                <div className="text-[10px] font-bold text-gray-500 uppercase">Volume</div>
                <div className="text-sm font-bold text-white mt-1">
                  {stats.volume.toLocaleString()} {weightUnit}
                </div>
              </div>
              <div className="rounded-xl bg-[#0b0d12] p-3 border border-white/6">
                <div className="text-[10px] font-bold text-gray-500 uppercase">Sets</div>
                <div className="text-sm font-bold text-emerald-400 mt-1">{stats.doneSets}</div>
              </div>
            </div>

            {previewPRs.length > 0 && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                  <Trophy className="w-4 h-4" /> New Personal Records ({previewPRs.length})
                </div>
                {previewPRs.slice(0, 4).map((pr, i) => (
                  <div key={i} className="text-xs text-amber-100">
                    • {pr.exerciseName}: <span className="font-bold">{pr.value} {weightUnit}</span> ({pr.type.toUpperCase()})
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1.5">Workout Notes</label>
              <textarea
                rows={2}
                value={workout.notes}
                onChange={(e) => onChange({ ...workout, notes: e.target.value })}
                placeholder="How did the session feel?"
                className="w-full p-3 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-white outline-none focus:border-[#1780f5]"
              />
            </div>

            {workout.routineId && (
              <label className="flex items-center gap-2.5 text-xs text-gray-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={updateRoutine}
                  onChange={(e) => setUpdateRoutine(e.target.checked)}
                  className="w-4 h-4 accent-[#1780f5] rounded"
                />
                Update routine template with today's weights & sets
              </label>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                onClick={() => setShowFinishModal(false)}
                className="flex-1 h-11 rounded-xl bg-white/6 hover:bg-white/10 text-sm font-semibold text-gray-300"
              >
                Resume
              </button>
              <button
                onClick={handleConfirmFinish}
                disabled={stats.doneSets === 0}
                className="flex-1 h-11 rounded-xl bg-[#1780f5] hover:bg-blue-600 disabled:opacity-40 text-sm font-bold text-white"
              >
                Save Workout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
