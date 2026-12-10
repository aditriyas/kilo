import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Plus,
  Volume2,
  VolumeX,
  Wind,
  Check,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ActiveWorkout, CompletedWorkout, ExerciseTemplate } from '../types';
import { playYogaChime } from '../data/yoga';

interface Props {
  workout: ActiveWorkout;
  allExercises: ExerciseTemplate[];
  onFinish: (completed: CompletedWorkout) => void;
  onDiscard: () => void;
  onMinimize: () => void;
}

interface FlowStep {
  key: string;
  exerciseIndex: number;
  exerciseTemplateId: string;
  name: string;
  sanskritName?: string;
  focusArea?: string;
  breathCue?: string;
  instructions?: string[];
  side: 'left' | 'right' | null;
  durationSec: number;
}

function fmtMMSS(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const ActiveYogaView: React.FC<Props> = ({
  workout,
  allExercises,
  onFinish,
  onDiscard,
  onMinimize,
}) => {
  const exMap = useMemo(() => new Map(allExercises.map((e) => [e.id, e])), [allExercises]);

  const steps: FlowStep[] = useMemo(() => {
    const list: FlowStep[] = [];
    workout.exercises.forEach((ex, idx) => {
      const tmpl = exMap.get(ex.exerciseTemplateId);
      const dur = ex.holdSeconds || ex.sets[0]?.durationSec || tmpl?.defaultHoldSec || 45;
      const both = ex.bothSides ?? tmpl?.bothSides ?? false;
      const base = {
        exerciseIndex: idx,
        exerciseTemplateId: ex.exerciseTemplateId,
        name: tmpl?.name || ex.exerciseTemplateId,
        sanskritName: tmpl?.sanskritName,
        focusArea: tmpl?.focusArea,
        breathCue: tmpl?.breathCue,
        instructions: tmpl?.instructions,
        durationSec: dur,
      };
      if (both) {
        list.push({ ...base, key: `${ex.id}-L`, side: 'left' });
        list.push({ ...base, key: `${ex.id}-R`, side: 'right' });
      } else {
        list.push({ ...base, key: ex.id, side: null });
      }
    });
    return list;
  }, [workout.exercises, exMap]);

  const progressKey = `kilo_yoga_progress_${workout.id}`;
  const savedProgress = useMemo(() => {
    try {
      const raw = sessionStorage.getItem(progressKey);
      if (!raw) return null;
      return JSON.parse(raw) as { stepIdx?: number; completedKeys?: string[] };
    } catch {
      return null;
    }
  }, [progressKey]);

  const [stepIdx, setStepIdx] = useState(() =>
    savedProgress?.stepIdx !== undefined && savedProgress.stepIdx < steps.length ? savedProgress.stepIdx : 0
  );
  const [remainingSec, setRemainingSec] = useState(() => steps[stepIdx]?.durationSec || 45);
  const [isPlaying, setIsPlaying] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const [completedKeys, setCompletedKeys] = useState<Set<string>>(
    () => new Set(savedProgress?.completedKeys || [])
  );
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showFinish, setShowFinish] = useState(false);
  const [notes, setNotes] = useState(workout.notes || '');
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;

  useEffect(() => {
    try {
      sessionStorage.setItem(
        progressKey,
        JSON.stringify({ stepIdx, completedKeys: Array.from(completedKeys) })
      );
    } catch {}
  }, [progressKey, stepIdx, completedKeys]);

  const currentStep = steps[stepIdx] || null;
  const nextStep = steps[stepIdx + 1] || null;

  // Overall elapsed timer
  useEffect(() => {
    const startMs = new Date(workout.startedAt).getTime();
    const id = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [workout.startedAt]);

  // Pose countdown timer with auto-advance + singing bowl chime
  useEffect(() => {
    if (!isPlaying || showFinish || !currentStep) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev > 1) return prev - 1;
        // Step completed!
        setCompletedKeys((old) => new Set(old).add(currentStep.key));
        if (soundRef.current) playYogaChime();

        if (stepIdx < steps.length - 1) {
          const nextIdx = stepIdx + 1;
          setStepIdx(nextIdx);
          return steps[nextIdx].durationSec;
        } else {
          setIsPlaying(false);
          setShowFinish(true);
          return 0;
        }
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, showFinish, stepIdx, steps, currentStep]);

  const goToStep = (idx: number) => {
    if (idx < 0 || idx >= steps.length) return;
    setStepIdx(idx);
    setRemainingSec(steps[idx].durationSec);
  };

  const handleCompleteAndNext = () => {
    if (currentStep) {
      setCompletedKeys((old) => new Set(old).add(currentStep.key));
    }
    if (soundOn) playYogaChime();
    if (stepIdx < steps.length - 1) {
      goToStep(stepIdx + 1);
    } else {
      setIsPlaying(false);
      setShowFinish(true);
    }
  };

  const handleSaveSession = () => {
    const endedAt = new Date().toISOString();
    const totalHoldSec = steps.reduce((acc, s) => acc + (completedKeys.has(s.key) ? s.durationSec : 0), 0);
    const finalDuration = Math.max(60, elapsedSec || totalHoldSec);

    const completedExercises = workout.exercises.map((ex) => {
      const dur = ex.holdSeconds || ex.sets[0]?.durationSec || 45;
      return {
        ...ex,
        holdSeconds: dur,
        sets: [
          {
            id: ex.sets[0]?.id || `${ex.id}-s1`,
            type: 'normal' as const,
            weight: '' as const,
            reps: '' as const,
            durationSec: dur * (ex.bothSides ? 2 : 1),
            completed: true,
          },
        ],
      };
    });

    const completed: CompletedWorkout = {
      id: workout.id,
      routineId: workout.routineId,
      title: workout.title,
      notes: notes.trim(),
      sessionType: 'yoga',
      yogaStyle: workout.yogaStyle || 'Vinyasa',
      startedAt: workout.startedAt,
      endedAt,
      durationSec: finalDuration,
      totalVolume: 0,
      totalSets: Math.max(1, completedKeys.size || steps.length),
      exercises: completedExercises,
      prs: [],
    };
    onFinish(completed);
  };

  const totalDur = currentStep?.durationSec || 1;
  const pct = Math.max(0, Math.min(100, ((totalDur - remainingSec) / totalDur) * 100));
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);

  if (showFinish) {
    return (
      <div className="fixed inset-0 z-50 bg-[var(--kilo-canvas)] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-xl bg-[var(--kilo-surface)] border border-[var(--kilo-line)] p-6 space-y-5">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-full bg-[var(--kilo-accent-fill)]/40 border border-[var(--kilo-accent)]/45 text-[var(--kilo-accent)] flex items-center justify-center mx-auto">
              <Sparkles className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-semibold text-[var(--kilo-text)]">Practice Complete</h2>
            <p className="text-xs text-[var(--kilo-muted)]">{workout.title}</p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--kilo-dim)]">Duration</div>
              <div className="text-base font-semibold font-mono text-[var(--kilo-accent)] mt-1">
                {Math.max(1, Math.round(elapsedSec / 60))}m
              </div>
            </div>
            <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--kilo-dim)]">Poses</div>
              <div className="text-base font-semibold font-mono text-[var(--kilo-text)] mt-1">
                {completedKeys.size}/{steps.length}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--kilo-dim)]">Style</div>
              <div className="text-xs font-semibold text-[var(--kilo-text)] mt-2 truncate">
                {workout.yogaStyle || 'Yoga'}
              </div>
            </div>
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-wider text-[var(--kilo-muted)] block mb-1.5">
              Practice Notes (Optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="How did your body & breath feel today?"
              className="w-full rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] p-2.5 text-xs text-[var(--kilo-text)] placeholder-[var(--kilo-placeholder)] outline-none focus:border-[var(--kilo-accent)]"
            />
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setShowFinish(false)}
              className="flex-1 h-10 rounded-md bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-line)] text-xs font-medium text-[var(--kilo-secondary)]"
            >
              Back to Flow
            </button>
            <button
              onClick={handleSaveSession}
              className="flex-1 h-10 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 text-xs font-semibold text-[var(--kilo-text)]"
            >
              Save Practice
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[var(--kilo-canvas)] flex flex-col">
      {/* Top Bar */}
      <header className="shrink-0 bg-[var(--kilo-surface)] border-b border-[var(--kilo-line)] px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={onMinimize}
              className="p-1.5 rounded-md bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-line)] text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]"
              title="Minimize"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--kilo-text)] truncate">{workout.title}</div>
              <div className="text-[11px] font-mono text-[var(--kilo-muted)]">
                {workout.yogaStyle || 'Yoga'} · {fmtMMSS(elapsedSec)} elapsed
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setSoundOn((v) => !v)}
              title={soundOn ? 'Mute chime' : 'Enable chime'}
              className="p-2 rounded-md bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-line)] text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]"
            >
              {soundOn ? <Volume2 className="w-3.5 h-3.5 text-[var(--kilo-accent)]" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => {
                setIsPlaying(false);
                setShowFinish(true);
              }}
              className="h-8 px-3 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 text-xs font-semibold text-[var(--kilo-text)]"
            >
              Finish
            </button>
          </div>
        </div>
      </header>

      {/* Main Guided Player */}
      <main className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-2xl mx-auto space-y-6 pb-10">
          {/* Overall Progress Strip */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-[var(--kilo-muted)]">
              <span>
                Pose {Math.min(stepIdx + 1, steps.length)} of {steps.length}
              </span>
              <span>{completedKeys.size} completed</span>
            </div>
            <div className="flex gap-1">
              {steps.map((s, idx) => (
                <button
                  key={s.key}
                  onClick={() => goToStep(idx)}
                  title={s.name}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    completedKeys.has(s.key)
                      ? 'bg-[var(--kilo-accent)]'
                      : idx === stepIdx
                      ? 'bg-[var(--kilo-accent)]/60'
                      : 'bg-[var(--kilo-line-subtle)]'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Centerpiece Countdown Ring + Pose Info */}
          {currentStep && (
            <div className="rounded-xl bg-[var(--kilo-surface)] border border-[var(--kilo-line)] p-6 sm:p-8 text-center space-y-5">
              <div className="flex items-center justify-center gap-2 flex-wrap">
                {currentStep.focusArea && (
                  <span className="px-2 py-0.5 rounded bg-[var(--kilo-card)] border border-[var(--kilo-line)] text-[10px] font-mono uppercase tracking-wider text-[var(--kilo-muted)]">
                    {currentStep.focusArea}
                  </span>
                )}
                {currentStep.side && (
                  <span className="px-2.5 py-0.5 rounded bg-[var(--kilo-accent-fill)]/35 border border-[var(--kilo-accent)]/45 text-[10px] font-mono uppercase tracking-wider text-[var(--kilo-accent)]">
                    {currentStep.side === 'left' ? 'Left Side' : 'Right Side'}
                  </span>
                )}
              </div>

              <div>
                <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--kilo-text)] tracking-tight">
                  {currentStep.name}
                </h1>
                {currentStep.sanskritName && (
                  <p className="text-xs italic text-[var(--kilo-dim)] mt-1">{currentStep.sanskritName}</p>
                )}
              </div>

              {/* Radial Countdown */}
              <div className="relative w-48 h-48 mx-auto flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 200 200">
                  <circle
                    cx="100"
                    cy="100"
                    r={radius}
                    fill="none"
                    stroke="var(--kilo-field-alt)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r={radius}
                    fill="none"
                    stroke="var(--kilo-accent)"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className="transition-[stroke-dashoffset] duration-700 ease-linear"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="text-4xl font-semibold font-mono text-[var(--kilo-text)] tracking-tight">
                    {fmtMMSS(remainingSec)}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--kilo-dim)] mt-1">
                    {isPlaying ? 'HOLD & BREATHE' : 'PAUSED'}
                  </div>
                </div>
              </div>

              {/* Breathing Cue */}
              {currentStep.breathCue && (
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] text-xs text-[var(--kilo-secondary)] max-w-md">
                  <Wind className="w-3.5 h-3.5 text-[var(--kilo-accent)] shrink-0" />
                  <span>{currentStep.breathCue}</span>
                </div>
              )}

              {/* Playback Controls */}
              <div className="flex items-center justify-center gap-2.5 pt-1">
                <button
                  onClick={() => goToStep(stepIdx - 1)}
                  disabled={stepIdx === 0}
                  className="h-10 w-10 rounded-md bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-line)] disabled:opacity-35 flex items-center justify-center text-[var(--kilo-text)]"
                  title="Previous pose"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setIsPlaying((v) => !v)}
                  className="h-11 px-6 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 text-xs font-semibold text-[var(--kilo-text)] flex items-center gap-2"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                  {isPlaying ? 'Pause' : 'Resume'}
                </button>
                <button
                  onClick={() => setRemainingSec((s) => s + 15)}
                  className="h-10 px-3 rounded-md bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-line)] text-xs font-mono text-[var(--kilo-text)] flex items-center gap-1"
                  title="Add 15 seconds"
                >
                  <Plus className="w-3 h-3" /> 15s
                </button>
                <button
                  onClick={handleCompleteAndNext}
                  className="h-10 w-10 rounded-md bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-line)] flex items-center justify-center text-[var(--kilo-text)]"
                  title="Next pose"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>

              {/* Alignment Cues */}
              {currentStep.instructions && currentStep.instructions.length > 0 && (
                <div className="text-left rounded-lg bg-[var(--kilo-canvas)] border border-[var(--kilo-field-alt)] p-3.5 space-y-1.5">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--kilo-dim)]">
                    Alignment Cues
                  </div>
                  <ul className="space-y-1 text-xs text-[var(--kilo-muted)] list-disc pl-4">
                    {currentStep.instructions.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Up Next Card */}
          {nextStep && (
            <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--kilo-dim)]">Up Next</div>
                <div className="text-xs font-semibold text-[var(--kilo-text)] truncate mt-0.5">
                  {nextStep.name}
                  {nextStep.side ? ` (${nextStep.side === 'left' ? 'Left' : 'Right'})` : ''}
                </div>
              </div>
              <span className="text-xs font-mono text-[var(--kilo-accent)] shrink-0">{fmtMMSS(nextStep.durationSec)}</span>
            </div>
          )}

          {/* Full Sequence List */}
          <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--kilo-line)] flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--kilo-muted)]">
                Sequence ({steps.length})
              </span>
              <button
                onClick={onDiscard}
                className="text-[11px] text-[var(--kilo-dim)] hover:text-[var(--kilo-danger)] flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" /> Discard
              </button>
            </div>
            <div className="divide-y divide-[var(--kilo-line-subtle)]">
              {steps.map((s, idx) => {
                const done = completedKeys.has(s.key);
                const active = idx === stepIdx;
                return (
                  <button
                    key={s.key}
                    onClick={() => goToStep(idx)}
                    className={`w-full px-4 py-2.5 flex items-center justify-between text-left transition-colors ${
                      active ? 'bg-[var(--kilo-field)]' : 'hover:bg-[var(--kilo-field)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono shrink-0 ${
                          done
                            ? 'bg-[var(--kilo-accent-fill)] text-[var(--kilo-accent)]'
                            : active
                            ? 'border border-[var(--kilo-accent)] text-[var(--kilo-accent)]'
                            : 'bg-[var(--kilo-surface)] text-[var(--kilo-dim)]'
                        }`}
                      >
                        {done ? <Check className="w-3 h-3" /> : idx + 1}
                      </span>
                      <span className={`text-xs truncate ${active ? 'text-[var(--kilo-text)] font-semibold' : 'text-[var(--kilo-secondary)]'}`}>
                        {s.name}
                        {s.side && (
                          <span className="text-[var(--kilo-dim)] ml-1">({s.side === 'left' ? 'L' : 'R'})</span>
                        )}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[var(--kilo-dim)] shrink-0">{fmtMMSS(s.durationSec)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
