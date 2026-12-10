import React, { useMemo, useState } from 'react';
import {
  Trophy,
  Flame,
  TrendingUp,
  TrendingDown,
  Minus,
  Check,
  Copy,
  X,
  Sparkles,
  Award,
} from 'lucide-react';
import type { CompletedWorkout, ExerciseTemplate } from '../types';
import { isYogaSession } from '../data/yoga';
import { getWorkoutEffectiveVolume } from '../lib/store';

interface Props {
  workout: CompletedWorkout;
  allWorkouts: CompletedWorkout[];
  allExercises: ExerciseTemplate[];
  weightUnit: 'kg' | 'lbs';
  bodyWeightKg?: number;
  onClose: () => void;
}

interface VolumeComparison {
  emoji: string;
  label: string;
  weightKg: number;
  fact: string;
}

const VOLUME_OBJECTS: VolumeComparison[] = [
  { emoji: '🎹', label: 'Grand Piano', weightKg: 350, fact: 'Concert grand piano' },
  { emoji: '🐻', label: 'Grizzly Bear', weightKg: 500, fact: 'Full-grown male grizzly' },
  { emoji: '🚗', label: 'Compact Car', weightKg: 1300, fact: 'Standard hatchback car' },
  { emoji: '🦏', label: 'White Rhinoceros', weightKg: 2300, fact: 'Adult white rhino' },
  { emoji: '🦛', label: 'Hippopotamus', weightKg: 3500, fact: 'Adult river hippo' },
  { emoji: '🐘', label: 'African Elephant', weightKg: 6000, fact: 'Largest land mammal on Earth' },
  { emoji: '🚌', label: 'School Bus', weightKg: 11000, fact: 'Full-size yellow school bus' },
  { emoji: '🚒', label: 'Fire Truck', weightKg: 18000, fact: 'Loaded pumper fire engine' },
  { emoji: '🐋', label: 'Humpback Whale', weightKg: 30000, fact: 'Adult humpback whale' },
];

function pickVolumeEquivalent(volumeKg: number): { obj: VolumeComparison; ratio: number } {
  if (volumeKg <= 0) return { obj: VOLUME_OBJECTS[0], ratio: 0 };
  // Pick the object closest in magnitude (so multiplier is nicely around 0.8x - 2.5x)
  let best = VOLUME_OBJECTS[0];
  let bestDiff = Infinity;
  for (const obj of VOLUME_OBJECTS) {
    const ratio = volumeKg / obj.weightKg;
    const score = Math.abs(Math.log2(Math.max(0.1, ratio / 1.15)));
    if (score < bestDiff) {
      bestDiff = score;
      best = obj;
    }
  }
  return { obj: best, ratio: volumeKg / best.weightKg };
}

function getWeekStartKey(d: Date): string {
  const copy = new Date(d);
  const day = copy.getDay();
  const diff = copy.getDate() - day + (day === 0 ? -6 : 1);
  copy.setDate(diff);
  return `${copy.getFullYear()}-${String(copy.getMonth() + 1).padStart(2, '0')}-${String(copy.getDate()).padStart(2, '0')}`;
}

function fmtDur(sec: number): string {
  const m = Math.max(1, Math.round(sec / 60));
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${m}m`;
}

export const WorkoutSummaryModal: React.FC<Props> = ({
  workout,
  allWorkouts,
  allExercises,
  weightUnit,
  bodyWeightKg = 0,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const yoga = isYogaSession(workout);
  const exNameMap = useMemo(() => new Map(allExercises.map((e) => [e.id, e.name])), [allExercises]);
  const effectiveVol = useMemo(
    () => getWorkoutEffectiveVolume(workout, exNameMap, bodyWeightKg),
    [workout, exNameMap, bodyWeightKg]
  );

  const totalReps = useMemo(() => {
    let reps = 0;
    for (const ex of workout.exercises) {
      for (const s of ex.sets) {
        if (s.completed && s.type !== 'warmup') {
          reps += Number(s.reps) || 0;
        }
      }
    }
    return reps;
  }, [workout]);

  // Ensure current workout is included in history calculations
  const historyWithCurrent = useMemo(() => {
    const exists = allWorkouts.some((w) => w.id === workout.id);
    return exists ? allWorkouts : [workout, ...allWorkouts];
  }, [allWorkouts, workout]);

  const workoutNumber = useMemo(() => {
    const sameType = historyWithCurrent.filter((w) => isYogaSession(w) === yoga);
    const sorted = [...sameType].sort(
      (a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime()
    );
    const idx = sorted.findIndex((w) => w.id === workout.id);
    return idx >= 0 ? idx + 1 : sameType.length;
  }, [historyWithCurrent, workout.id, yoga]);

  // Previous comparable session (same title first, otherwise most recent of same type before this one)
  const prevComparison = useMemo(() => {
    const curMs = new Date(workout.startedAt).getTime();
    const older = historyWithCurrent
      .filter((w) => w.id !== workout.id && isYogaSession(w) === yoga && new Date(w.startedAt).getTime() <= curMs)
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

    const sameTitle = older.find((w) => w.title.trim().toLowerCase() === workout.title.trim().toLowerCase());
    const prev = sameTitle || older[0] || null;
    if (!prev) return null;

    const volDiff = Math.round(workout.totalVolume - prev.totalVolume);
    const volPct = prev.totalVolume > 0 ? Math.round((volDiff / prev.totalVolume) * 1000) / 10 : null;
    const setDiff = workout.totalSets - prev.totalSets;
    const durDiffMin = Math.round((workout.durationSec - prev.durationSec) / 60);

    return {
      prevTitle: prev.title,
      prevDate: new Date(prev.startedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      sameRoutine: Boolean(sameTitle),
      volDiff,
      volPct,
      setDiff,
      durDiffMin,
    };
  }, [historyWithCurrent, workout, yoga]);

  // Consistency: weekly streak + 7-day Mon-Sun strip + this week / month count
  const consistency = useMemo(() => {
    const weeks = new Set(historyWithCurrent.map((w) => getWeekStartKey(new Date(w.startedAt))));
    let streak = 0;
    const cursor = new Date();
    if (!weeks.has(getWeekStartKey(cursor))) {
      cursor.setDate(cursor.getDate() - 7);
    }
    while (weeks.has(getWeekStartKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 7);
    }

    const now = new Date();
    const weekStart = new Date(now);
    const day = weekStart.getDay();
    weekStart.setDate(weekStart.getDate() - day + (day === 0 ? -6 : 1));
    weekStart.setHours(0, 0, 0, 0);

    const activeDayKeys = new Set(
      historyWithCurrent.map((w) => {
        const d = new Date(w.startedAt);
        return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      })
    );

    const weekDays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, i) => {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const isToday =
        d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
      return { label, done: activeDayKeys.has(key), isToday };
    });

    const thisWeekCount = historyWithCurrent.filter(
      (w) => new Date(w.startedAt).getTime() >= weekStart.getTime()
    ).length;

    const thisMonthCount = historyWithCurrent.filter((w) => {
      const d = new Date(w.startedAt);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }).length;

    return { streak, weekDays, thisWeekCount, thisMonthCount };
  }, [historyWithCurrent]);

  // Volume comparison in kg
  const volumeKg = weightUnit === 'lbs' ? effectiveVol / 2.20462 : effectiveVol;
  const volEquiv = useMemo(() => pickVolumeEquivalent(volumeKg), [volumeKg]);

  const handleCopySummary = async () => {
    const lines = [
      `Kilo — ${workout.title} (#${workoutNumber})`,
      yoga
        ? `Duration: ${fmtDur(workout.durationSec)} · ${workout.exercises.length} poses · ${workout.yogaStyle || 'Yoga'}`
        : `Volume: ${Math.round(workout.totalVolume).toLocaleString()} ${weightUnit} (${volEquiv.ratio.toFixed(1)}× ${volEquiv.obj.label} ${volEquiv.obj.emoji})`,
      !yoga ? `Sets: ${workout.totalSets} · Reps: ${totalReps} · Duration: ${fmtDur(workout.durationSec)}` : '',
      `Streak: ${consistency.streak} week${consistency.streak === 1 ? '' : 's'} 🔥 (${consistency.thisWeekCount} sessions this week)`,
      workout.prs.length > 0 ? `PRs: ${workout.prs.length} new personal record(s) 🏆` : '',
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const renderDelta = (val: number, suffix: string, pct?: number | null) => {
    if (val === 0) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--kilo-muted)]">
          <Minus className="w-3 h-3" /> Same
        </span>
      );
    }
    const positive = val > 0;
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-mono font-medium ${
          positive ? 'text-[var(--kilo-accent)]' : 'text-[var(--kilo-danger)]'
        }`}
      >
        {positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
        {positive ? '+' : ''}
        {val.toLocaleString()}
        {suffix}
        {pct !== undefined && pct !== null ? ` (${positive ? '+' : ''}${pct}%)` : ''}
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl bg-[var(--kilo-surface)] border border-[var(--kilo-line)] overflow-hidden shadow-2xl shadow-black/70 max-h-[92vh] flex flex-col">
        {/* Top Celebration Header */}
        <div className="px-5 py-4 border-b border-[var(--kilo-line)] flex items-start justify-between gap-3 bg-[var(--kilo-panel)]">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[var(--kilo-accent-fill)]/35 border border-[var(--kilo-accent)]/40 text-[10px] font-mono uppercase tracking-wider text-[var(--kilo-accent)]">
              {yoga ? <Sparkles className="w-3 h-3" /> : <Award className="w-3 h-3" />}
              {yoga ? `Yoga Session #${workoutNumber}` : `Workout #${workoutNumber} Complete`}
            </div>
            <h2 className="text-base font-semibold text-[var(--kilo-text)] truncate">{workout.title}</h2>
            <div className="text-[11px] font-mono text-[var(--kilo-dim)]">
              {new Date(workout.startedAt).toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-[var(--kilo-dim)] hover:text-[var(--kilo-text)] hover:bg-[var(--kilo-line-subtle)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Summary Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* 1. Core Metrics Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            {yoga ? (
              <>
                <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--kilo-dim)]">Duration</div>
                  <div className="text-lg font-semibold font-mono text-[var(--kilo-accent)] mt-0.5">
                    {fmtDur(workout.durationSec)}
                  </div>
                </div>
                <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--kilo-dim)]">Poses</div>
                  <div className="text-lg font-semibold font-mono text-[var(--kilo-text)] mt-0.5">
                    {workout.exercises.length}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--kilo-dim)]">Total Volume</div>
                  <div className="text-lg font-semibold font-mono text-[var(--kilo-accent)] mt-0.5">
                    {effectiveVol.toLocaleString()}
                    <span className="text-xs font-normal text-[var(--kilo-muted)] ml-1">{weightUnit}</span>
                  </div>
                </div>
                <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--kilo-dim)]">Duration</div>
                  <div className="text-lg font-semibold font-mono text-[var(--kilo-text)] mt-0.5">
                    {fmtDur(workout.durationSec)}
                  </div>
                </div>
                <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--kilo-dim)]">Total Sets</div>
                  <div className="text-lg font-semibold font-mono text-[var(--kilo-text)] mt-0.5">{workout.totalSets}</div>
                </div>
                <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--kilo-dim)]">Total Reps</div>
                  <div className="text-lg font-semibold font-mono text-[var(--kilo-text)] mt-0.5">
                    {totalReps.toLocaleString()}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* 2. Fun Volume Equivalent Card (African Elephant, School Bus, etc.) */}
          {!yoga && workout.totalVolume > 0 && (
            <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-accent)]/30 p-3.5 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-lg bg-[var(--kilo-accent-fill)]/30 border border-[var(--kilo-accent)]/35 flex items-center justify-center text-2xl shrink-0">
                {volEquiv.obj.emoji}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--kilo-accent)]">
                  Heavy Lifting Milestone
                </div>
                <div className="text-xs text-[var(--kilo-text)] mt-0.5 leading-snug">
                  You lifted the equivalent of{' '}
                  <span className="font-semibold font-mono text-[var(--kilo-accent)]">
                    {volEquiv.ratio >= 10 ? Math.round(volEquiv.ratio) : volEquiv.ratio.toFixed(1)}×
                  </span>{' '}
                  <span className="font-semibold">{volEquiv.obj.label}</span>!
                </div>
                <div className="text-[11px] text-[var(--kilo-dim)] mt-0.5">{volEquiv.obj.fact}</div>
              </div>
            </div>
          )}

          {yoga && (
            <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-accent)]/30 p-3.5 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-lg bg-[var(--kilo-accent-fill)]/30 border border-[var(--kilo-accent)]/35 flex items-center justify-center text-2xl shrink-0">
                🧘
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--kilo-accent)]">
                  Mindful Practice
                </div>
                <div className="text-xs text-[var(--kilo-text)] mt-0.5 leading-snug">
                  ~<span className="font-semibold font-mono text-[var(--kilo-accent)]">{Math.max(12, Math.round((workout.durationSec / 60) * 12))}</span>{' '}
                  deep, calm breaths completed in this session.
                </div>
                <div className="text-[11px] text-[var(--kilo-dim)] mt-0.5">
                  Style: {workout.yogaStyle || 'Yoga & Mobility'}
                </div>
              </div>
            </div>
          )}

          {/* 3. Comparison vs Previous Session */}
          {prevComparison && (
            <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--kilo-muted)]">
                  vs {prevComparison.sameRoutine ? 'Last' : 'Previous'} ({prevComparison.prevDate})
                </span>
                <span className="text-[11px] text-[var(--kilo-dim)] truncate max-w-[160px]">{prevComparison.prevTitle}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[var(--kilo-line-subtle)]">
                {!yoga && (
                  <div>
                    <div className="text-[10px] text-[var(--kilo-dim)]">Volume</div>
                    <div className="mt-0.5">{renderDelta(prevComparison.volDiff, ` ${weightUnit}`, prevComparison.volPct)}</div>
                  </div>
                )}
                <div>
                  <div className="text-[10px] text-[var(--kilo-dim)]">{yoga ? 'Poses' : 'Sets'}</div>
                  <div className="mt-0.5">{renderDelta(prevComparison.setDiff, '')}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--kilo-dim)]">Duration</div>
                  <div className="mt-0.5">{renderDelta(prevComparison.durDiffMin, 'm')}</div>
                </div>
              </div>
            </div>
          )}

          {/* 4. Consistency & Streak Card */}
          <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-[var(--kilo-warning)]" />
                <div>
                  <div className="text-xs font-semibold text-[var(--kilo-text)]">
                    {consistency.streak} Week Streak
                  </div>
                  <div className="text-[11px] text-[var(--kilo-dim)] font-mono">
                    {consistency.thisWeekCount} this week · {consistency.thisMonthCount} this month
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {consistency.weekDays.map((d, i) => (
                <div key={i} className="flex flex-col items-center gap-1">
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center text-[11px] font-mono border ${
                      d.done
                        ? 'bg-[var(--kilo-accent-fill)] border-[var(--kilo-accent)]/50 text-[var(--kilo-accent)]'
                        : d.isToday
                        ? 'bg-[var(--kilo-field)] border-[var(--kilo-outline-hover)] text-[var(--kilo-text)]'
                        : 'bg-[var(--kilo-canvas)] border-[var(--kilo-field-alt)] text-[var(--kilo-placeholder)]'
                    }`}
                  >
                    {d.done ? <Check className="w-3.5 h-3.5" /> : d.label}
                  </div>
                  <span className="text-[9px] font-mono text-[var(--kilo-placeholder)]">{d.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 5. Personal Records (PRs) */}
          {workout.prs.length > 0 && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 p-3.5 space-y-1.5">
              <div className="text-xs font-semibold text-[var(--kilo-warning)] flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" /> {workout.prs.length} New Personal Record{workout.prs.length > 1 ? 's' : ''}!
              </div>
              {workout.prs.slice(0, 4).map((pr, idx) => (
                <div key={idx} className="text-xs text-[var(--kilo-text)] font-mono flex items-center justify-between gap-2">
                  <span className="truncate">{pr.exerciseName}</span>
                  <span className="text-[var(--kilo-warning)] font-semibold shrink-0">
                    {pr.value} {weightUnit} ({pr.type.toUpperCase()})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-[var(--kilo-line)] flex items-center gap-2 bg-[var(--kilo-panel)]">
          <button
            onClick={handleCopySummary}
            className="h-9 px-3.5 rounded-md bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-line)] text-xs font-medium text-[var(--kilo-secondary)] hover:text-[var(--kilo-text)] flex items-center gap-1.5 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[var(--kilo-accent)]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied!' : 'Copy Summary'}
          </button>
          <button
            onClick={onClose}
            className="flex-1 h-9 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 text-xs font-semibold text-[var(--kilo-text)] transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
