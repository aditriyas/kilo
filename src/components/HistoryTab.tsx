import React, { useMemo, useState } from 'react';
import {
  Calendar, Dumbbell, Flame, Trash2, Trophy, TrendingUp, Activity,
  ChevronRight, ChevronLeft, ArrowLeft, Search, Award, Sparkles,
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  RadarChart, PolarGrid, PolarAngleAxis, Radar,
} from 'recharts';
import type { CompletedWorkout, ExerciseTemplate } from '../types';
import { calcEstimated1RM, calcSetVolume, getWorkoutEffectiveVolume } from '../lib/store';
import { isYogaSession } from '../data/yoga';

interface Props {
  workouts: CompletedWorkout[];
  allExercises: ExerciseTemplate[];
  weightUnit: 'kg' | 'lbs';
  bodyWeightKg?: number;
  selectedWorkoutId: string | null;
  onSelectWorkout: (id: string | null) => void;
  onOpenSummary?: (workout: CompletedWorkout) => void;
  onDeleteWorkout: (id: string) => void;
}

type ChartMetric = 'volume' | 'sets' | 'duration' | 'reps';
type ChartGroup = 'session' | 'week';
type TimeRange = '1m' | '3m' | 'all';

function fmtMin(sec: number): string {
  const m = Math.round(sec / 60);
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${m}m`;
}

function getWeekStartKey(d: Date): string {
  const copy = new Date(d);
  const day = copy.getDay();
  const diff = copy.getDate() - day + (day === 0 ? -6 : 1);
  copy.setDate(diff);
  return `${copy.getFullYear()}-${String(copy.getMonth() + 1).padStart(2, '0')}-${String(copy.getDate()).padStart(2, '0')}`;
}

export const HistoryTab: React.FC<Props> = ({
  workouts,
  allExercises,
  weightUnit,
  bodyWeightKg = 0,
  selectedWorkoutId,
  onSelectWorkout,
  onOpenSummary,
  onDeleteWorkout,
}) => {
  const [activityFilter, setActivityFilter] = useState<'all' | 'strength' | 'yoga'>('all');
  const [muscleRange, setMuscleRange] = useState<'7d' | '30d' | 'all'>('30d');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('volume');
  const [chartGroup, setChartGroup] = useState<ChartGroup>('session');
  const [timeRange, setTimeRange] = useState<TimeRange>('3m');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selectedHeatCell, setSelectedHeatCell] = useState<{
    key: string;
    label: string;
    volume: number;
    durationMin: number;
    count: number;
    titles: string[];
  } | null>(null);
  const PAGE_SIZE = 5;

  const exMap = useMemo(() => new Map(allExercises.map((e) => [e.id, e])), [allExercises]);
  const exNameMap = useMemo(() => new Map(allExercises.map((e) => [e.id, e.name])), [allExercises]);
  const wVol = (w: CompletedWorkout) => getWorkoutEffectiveVolume(w, exNameMap, bodyWeightKg);

  const scopedWorkouts = useMemo(() => {
    if (activityFilter === 'all') return workouts;
    return workouts.filter((w) => (activityFilter === 'yoga' ? isYogaSession(w) : !isYogaSession(w)));
  }, [workouts, activityFilter]);

  const strengthWorkouts = useMemo(() => workouts.filter((w) => !isYogaSession(w)), [workouts]);
  const yogaWorkouts = useMemo(() => workouts.filter((w) => isYogaSession(w)), [workouts]);
  const effectiveMetric: ChartMetric = activityFilter === 'yoga' ? 'duration' : chartMetric;

  // 1. Weekly Streak (scoped by All / Strength / Yoga filter)
  const weeklyStreak = useMemo(() => {
    if (scopedWorkouts.length === 0) return 0;
    const weeks = new Set(scopedWorkouts.map((w) => getWeekStartKey(new Date(w.startedAt))));
    let streak = 0;
    const cursor = new Date();
    if (!weeks.has(getWeekStartKey(cursor))) {
      cursor.setDate(cursor.getDate() - 7);
    }
    while (weeks.has(getWeekStartKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 7);
    }
    return streak;
  }, [scopedWorkouts]);

  // 2. Consistency Heatmap (Last 16 weeks = 112 days, GitHub style — combines Strength & Yoga)
  const { heatmapWeeks, heatmapMonths } = useMemo(() => {
    const dayMap = new Map<string, { volume: number; durationMin: number; count: number; titles: string[] }>();
    for (const w of scopedWorkouts) {
      const d = new Date(w.startedAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const cur = dayMap.get(key) || { volume: 0, durationMin: 0, count: 0, titles: [] };
      cur.volume += wVol(w);
      cur.durationMin += Math.round((w.durationSec || 0) / 60);
      cur.count += 1;
      cur.titles.push(w.title);
      dayMap.set(key, cur);
    }

    const maxScore = Math.max(
      1,
      ...Array.from(dayMap.values()).map((v) => (v.volume > 0 ? v.volume : v.durationMin * 100))
    );
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    // Align end to Sunday of current week
    const dayOfWeek = today.getDay(); // 0=Sun
    const end = new Date(today);
    end.setDate(today.getDate() + (dayOfWeek === 0 ? 0 : 7 - dayOfWeek));

    const weeks: Array<
      Array<{
        key: string;
        label: string;
        volume: number;
        durationMin: number;
        count: number;
        titles: string[];
        level: number;
        future: boolean;
      }>
    > = [];
    const monthLabels: string[] = [];
    let lastMonth = -1;
    const totalWeeks = 16;
    const start = new Date(end);
    start.setDate(end.getDate() - totalWeeks * 7 + 1);

    for (let wIdx = 0; wIdx < totalWeeks; wIdx++) {
      const col = [];
      const weekFirstDate = new Date(start);
      weekFirstDate.setDate(start.getDate() + wIdx * 7);
      const m = weekFirstDate.getMonth();
      if (m !== lastMonth) {
        monthLabels.push(weekFirstDate.toLocaleDateString('en-US', { month: 'short' }));
        lastMonth = m;
      } else {
        monthLabels.push('');
      }

      for (let dIdx = 0; dIdx < 7; dIdx++) {
        const cur = new Date(start);
        cur.setDate(start.getDate() + wIdx * 7 + dIdx);
        const key = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
        const info = dayMap.get(key);
        const vol = info?.volume || 0;
        const score = info ? (vol > 0 ? vol : Math.max(1, info.durationMin) * 100) : 0;
        let level = 0;
        if (score > 0) {
          const ratio = score / maxScore;
          level = ratio > 0.75 ? 4 : ratio > 0.45 ? 3 : ratio > 0.2 ? 2 : 1;
        }
        col.push({
          key,
          label: cur.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
          volume: Math.round(vol),
          durationMin: info?.durationMin || 0,
          count: info?.count || 0,
          titles: info?.titles || [],
          level,
          future: cur.getTime() > today.getTime(),
        });
      }
      weeks.push(col);
    }
    return { heatmapWeeks: weeks, heatmapMonths: monthLabels };
  }, [scopedWorkouts, exNameMap, bodyWeightKg]);

  // 3. Multi-Metric Progression Chart Data
  const progressionData = useMemo(() => {
    const now = Date.now();
    const cutoff =
      timeRange === '1m' ? now - 30 * 86400000 : timeRange === '3m' ? now - 90 * 86400000 : 0;
    const source = activityFilter === 'yoga' ? yogaWorkouts : strengthWorkouts;
    const filtered = [...source]
      .filter((w) => !cutoff || new Date(w.startedAt).getTime() >= cutoff)
      .reverse();

    const extractVal = (w: CompletedWorkout) => {
      if (effectiveMetric === 'volume') return wVol(w);
      if (effectiveMetric === 'sets') return w.totalSets;
      if (effectiveMetric === 'duration') return Math.round(w.durationSec / 60);
      let reps = 0;
      for (const ex of w.exercises) {
        for (const s of ex.sets) {
          if (s.completed && s.type !== 'warmup') reps += Number(s.reps) || 0;
        }
      }
      return reps;
    };

    if (chartGroup === 'session') {
      return filtered.slice(-24).map((w) => ({
        label: new Date(w.startedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        value: extractVal(w),
        title: w.title,
      }));
    }

    const byWeek = new Map<string, number>();
    for (const w of filtered) {
      const wk = getWeekStartKey(new Date(w.startedAt));
      byWeek.set(wk, (byWeek.get(wk) || 0) + extractVal(w));
    }
    return Array.from(byWeek.entries()).map(([wk, val]) => ({
      label: new Date(wk + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      value: Math.round(val),
      title: `Week of ${wk}`,
    }));
  }, [strengthWorkouts, yogaWorkouts, activityFilter, effectiveMetric, chartGroup, timeRange]);

  // 4. Muscle Distribution & 6-Zone Radar Data
  const { muscleBreakdown, radarData } = useMemo(() => {
    const now = Date.now();
    const cutoff =
      muscleRange === '7d' ? now - 7 * 86400000 : muscleRange === '30d' ? now - 30 * 86400000 : 0;
    const counts = new Map<string, number>();
    const zones: Record<string, number> = {
      Chest: 0,
      Back: 0,
      Shoulders: 0,
      Legs: 0,
      Arms: 0,
      Core: 0,
    };

    for (const w of workouts) {
      if (cutoff && new Date(w.startedAt).getTime() < cutoff) continue;
      for (const ex of w.exercises) {
        const mg = exMap.get(ex.exerciseTemplateId)?.muscleGroup || 'Other';
        const workingSets = ex.sets.filter((s) => s.completed && s.type !== 'warmup').length;
        if (workingSets <= 0) continue;
        counts.set(mg, (counts.get(mg) || 0) + workingSets);
        if (mg === 'Chest') zones.Chest += workingSets;
        else if (mg === 'Back') zones.Back += workingSets;
        else if (mg === 'Shoulders') zones.Shoulders += workingSets;
        else if (mg === 'Quadriceps' || mg === 'Hamstrings' || mg === 'Glutes' || mg === 'Calves') zones.Legs += workingSets;
        else if (mg === 'Biceps' || mg === 'Triceps') zones.Arms += workingSets;
        else if (mg === 'Core') zones.Core += workingSets;
      }
    }

    return {
      muscleBreakdown: Array.from(counts.entries())
        .map(([muscle, sets]) => ({ muscle, sets }))
        .sort((a, b) => b.sets - a.sets),
      radarData: Object.entries(zones).map(([zone, sets]) => ({ zone, sets })),
    };
  }, [workouts, exMap, muscleRange]);

  // 5. All-Time Personal Records Leaderboard (Top 6 by Est 1RM)
  const topPRs = useMemo(() => {
    const best = new Map<
      string,
      { name: string; muscle: string; maxWeight: number; reps: number; est1rm: number; date: string }
    >();
    for (const w of workouts) {
      for (const ex of w.exercises) {
        const tmpl = exMap.get(ex.exerciseTemplateId);
        const name = tmpl?.name || ex.exerciseTemplateId;
        const muscle = tmpl?.muscleGroup || '';
        for (const s of ex.sets) {
          if (!s.completed || s.type === 'warmup') continue;
          const wt = Number(s.weight) || 0;
          const rp = Number(s.reps) || 0;
          if (wt <= 0 || rp <= 0) continue;
          const orm = calcEstimated1RM(wt, rp);
          const cur = best.get(ex.exerciseTemplateId);
          if (!cur || orm > cur.est1rm) {
            best.set(ex.exerciseTemplateId, {
              name,
              muscle,
              maxWeight: wt,
              reps: rp,
              est1rm: orm,
              date: new Date(w.startedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            });
          }
        }
      }
    }
    return Array.from(best.values())
      .sort((a, b) => b.est1rm - a.est1rm)
      .slice(0, 6);
  }, [workouts, exMap]);

  // 6. Filtered Workouts List
  const filteredWorkouts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return scopedWorkouts;
    return scopedWorkouts.filter((w) => {
      if (w.title.toLowerCase().includes(q)) return true;
      return w.exercises.some((e) => (exMap.get(e.exerciseTemplateId)?.name || '').toLowerCase().includes(q));
    });
  }, [scopedWorkouts, searchQuery, exMap]);

  const selectedWorkout = useMemo(
    () => (selectedWorkoutId ? workouts.find((w) => w.id === selectedWorkoutId) || null : null),
    [selectedWorkoutId, workouts]
  );

  const totalPages = Math.max(1, Math.ceil(filteredWorkouts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedWorkouts = useMemo(
    () => filteredWorkouts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredWorkouts, safePage]
  );

  const maxMuscleSets = Math.max(10, ...muscleBreakdown.map((m) => m.sets));
  const totalVolumeAll = useMemo(() => strengthWorkouts.reduce((a, b) => a + wVol(b), 0), [strengthWorkouts, exNameMap, bodyWeightKg]);
  const totalYogaMinutes = useMemo(
    () => Math.round(yogaWorkouts.reduce((a, b) => a + (b.durationSec || 0), 0) / 60),
    [yogaWorkouts]
  );
  const avgDurationMin = useMemo(
    () =>
      scopedWorkouts.length
        ? Math.round(scopedWorkouts.reduce((a, b) => a + b.durationSec, 0) / scopedWorkouts.length / 60)
        : 0,
    [scopedWorkouts]
  );

  const metricLabel: Record<ChartMetric, string> = {
    volume: `Volume (${weightUnit})`,
    sets: 'Working Sets',
    duration: 'Duration (min)',
    reps: 'Total Reps',
  };

  const levelClass = (lvl: number, future: boolean) => {
    if (future) return 'bg-transparent border border-transparent';
    if (lvl === 0) return 'bg-[var(--kilo-heat-none)] border border-[var(--kilo-line)]';
    if (lvl === 1) return 'bg-[var(--kilo-heat-low)] border border-[var(--kilo-accent)]/25';
    if (lvl === 2) return 'bg-[var(--kilo-heat-medium)] border border-[var(--kilo-accent)]/35';
    if (lvl === 3) return 'bg-[var(--kilo-heat-high)] border border-[var(--kilo-accent)]/50';
    return 'bg-[var(--kilo-accent)] border border-[var(--kilo-accent-bright)]';
  };

  // Dedicated Full Workout / Yoga Detail Page
  if (selectedWorkout) {
    const w = selectedWorkout;
    const isYoga = isYogaSession(w);
    const sessionMuscles = Array.from(
      new Set(
        w.exercises
          .filter((e) => e.sets.some((s) => s.completed))
          .map((e) => {
            const t = exMap.get(e.exerciseTemplateId);
            return isYoga ? t?.focusArea || t?.muscleGroup : t?.muscleGroup;
          })
          .filter(Boolean)
      )
    ) as string[];

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-[var(--kilo-line)]">
          <button
            onClick={() => onSelectWorkout(null)}
            className="h-8 px-2.5 rounded-md bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-line)] text-xs font-medium text-[var(--kilo-text)] flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to History
          </button>
          <div className="flex items-center gap-2">
            {onOpenSummary && (
              <button
                onClick={() => onOpenSummary(w)}
                className="h-8 px-2.5 rounded-md bg-[var(--kilo-accent-fill)]/35 hover:bg-[var(--kilo-accent-fill)]/55 border border-[var(--kilo-accent)]/40 text-xs font-medium text-[var(--kilo-accent)] flex items-center gap-1.5 transition-colors"
              >
                <Award className="w-3.5 h-3.5" /> Summary Card
              </button>
            )}
            <button
              onClick={() => {
                onDeleteWorkout(w.id);
                onSelectWorkout(null);
              }}
              className="h-8 px-2.5 rounded-md bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-xs font-medium text-[var(--kilo-danger)] flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Session
            </button>
          </div>
        </div>

        <div>
          <h1 className="text-xl font-semibold text-[var(--kilo-text)] tracking-tight">{w.title}</h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--kilo-muted)] mt-1.5 font-mono">
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[var(--kilo-accent)]" />
              {new Date(w.startedAt).toLocaleDateString('en-US', {
                weekday: 'long', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
              })}
            </span>
          </div>
          {sessionMuscles.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {sessionMuscles.map((m) => (
                <span
                  key={m}
                  className="px-2 py-0.5 rounded bg-[var(--kilo-card)] border border-[var(--kilo-line)] text-[11px] font-medium text-[var(--kilo-secondary)]"
                >
                  {m}
                </span>
              ))}
            </div>
          )}
          {w.notes && (
            <p className="mt-3 p-3 rounded-md bg-[var(--kilo-card)] border border-[var(--kilo-line)] text-xs text-[var(--kilo-secondary)] italic">
              "{w.notes}"
            </p>
          )}
        </div>

        {/* Session KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3.5">
            <div className="text-[10px] font-medium uppercase text-[var(--kilo-dim)]">Duration</div>
            <div className="text-lg font-semibold font-mono text-[var(--kilo-text)] mt-1">{fmtMin(w.durationSec)}</div>
          </div>
          <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3.5">
            <div className="text-[10px] font-medium uppercase text-[var(--kilo-dim)]">Total Volume</div>
            <div className="text-lg font-semibold font-mono text-[var(--kilo-accent)] mt-1">
              {wVol(w).toLocaleString()} {weightUnit}
            </div>
          </div>
          <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3.5">
            <div className="text-[10px] font-medium uppercase text-[var(--kilo-dim)]">Completed Sets</div>
            <div className="text-lg font-semibold font-mono text-[var(--kilo-text)] mt-1">{w.totalSets}</div>
          </div>
          <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3.5">
            <div className="text-[10px] font-medium uppercase text-[var(--kilo-dim)]">Records</div>
            <div className="text-lg font-semibold font-mono text-[var(--kilo-warning)] mt-1">{w.prs.length} PR</div>
          </div>
        </div>

        {w.prs.length > 0 && (
          <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 p-4 space-y-1.5">
            <div className="text-xs font-semibold text-[var(--kilo-warning)] flex items-center gap-1.5">
              <Trophy className="w-4 h-4" /> Personal Records Achieved
            </div>
            {w.prs.map((pr, idx) => (
              <div key={idx} className="text-xs text-[var(--kilo-text)] font-mono">
                • {pr.exerciseName} — <span className="text-[var(--kilo-warning)] font-semibold">{pr.value} {weightUnit}</span> ({pr.type.toUpperCase()})
              </div>
            ))}
          </div>
        )}

        {/* Full Exercise-by-Exercise Breakdown */}
        <div className="space-y-3">
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--kilo-muted)]">
            Exercises ({w.exercises.filter((e) => e.sets.some((s) => s.completed)).length})
          </div>
          {w.exercises.map((ex) => {
            const done = ex.sets.filter((s) => s.completed);
            if (done.length === 0) return null;
            const tmpl = exMap.get(ex.exerciseTemplateId);
            if (isYoga) {
              const holdSec = ex.holdSeconds || done[0]?.durationSec || tmpl?.defaultHoldSec || 45;
              const totalSec = holdSec * (ex.bothSides ? 2 : 1);
              return (
                <div key={ex.id} className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--kilo-accent)] truncate">
                      {tmpl?.name || ex.exerciseTemplateId}
                    </div>
                    <div className="text-[11px] text-[var(--kilo-dim)] mt-0.5 truncate">
                      {tmpl?.sanskritName ? `${tmpl.sanskritName} · ` : ''}
                      {tmpl?.focusArea || 'Yoga'}
                      {ex.bothSides ? ' · Both sides (L/R)' : ''}
                    </div>
                    {ex.notes && <div className="text-xs text-[var(--kilo-muted)] italic mt-1">{ex.notes}</div>}
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <div className="text-xs font-semibold text-[var(--kilo-text)]">
                      {totalSec >= 60 ? `${Math.round(totalSec / 60)}m` : `${totalSec}s`}
                    </div>
                    {ex.bothSides && <div className="text-[10px] text-[var(--kilo-dim)]">{holdSec}s × 2</div>}
                  </div>
                </div>
              );
            }

            const exVol = done.reduce(
              (sum, s) =>
                sum +
                (s.type === 'warmup'
                  ? 0
                  : calcSetVolume(tmpl?.name || ex.exerciseTemplateId, Number(s.weight) || 0, Number(s.reps) || 0, bodyWeightKg)),
              0
            );
            let normalNum = 0;

            return (
              <div key={ex.id} className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--kilo-line-subtle)] flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[var(--kilo-accent)]">{tmpl?.name || ex.exerciseTemplateId}</div>
                    <div className="text-[11px] text-[var(--kilo-dim)]">
                      {tmpl?.muscleGroup || 'Exercise'} {tmpl?.equipment ? `· ${tmpl.equipment}` : ''}
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-xs font-semibold text-[var(--kilo-text)]">{Math.round(exVol).toLocaleString()} {weightUnit}</div>
                    <div className="text-[10px] text-[var(--kilo-dim)]">{done.length} sets</div>
                  </div>
                </div>

                {ex.notes && (
                  <div className="px-4 py-2 bg-[var(--kilo-surface)] border-b border-[var(--kilo-line-subtle)] text-xs text-[var(--kilo-muted)] italic">
                    {ex.notes}
                  </div>
                )}

                <div className="px-4 py-2.5">
                  <div className="grid grid-cols-[44px_1fr_1fr_64px_84px] text-[10px] font-medium uppercase text-[var(--kilo-dim)] pb-1.5 border-b border-[var(--kilo-line-subtle)]">
                    <div>SET</div>
                    <div>WEIGHT</div>
                    <div>REPS</div>
                    <div>RPE</div>
                    <div className="text-right">EST 1RM</div>
                  </div>
                  <div className="divide-y divide-[var(--kilo-field)]">
                    {done.map((s) => {
                      if (s.type === 'normal') normalNum++;
                      const orm = s.weight && s.reps ? calcEstimated1RM(Number(s.weight), Number(s.reps)) : 0;
                      return (
                        <div
                          key={s.id}
                          className="grid grid-cols-[44px_1fr_1fr_64px_84px] items-center py-2 text-xs font-mono"
                        >
                          <span
                            className={
                              s.type === 'warmup'
                                ? 'text-[var(--kilo-warning)] font-semibold'
                                : s.type === 'failure'
                                ? 'text-[var(--kilo-danger)] font-semibold'
                                : s.type === 'dropset'
                                ? 'text-[var(--kilo-purple)] font-semibold'
                                : 'text-[var(--kilo-muted)]'
                            }
                          >
                            {s.type === 'warmup' ? 'W' : s.type === 'failure' ? 'F' : s.type === 'dropset' ? 'D' : normalNum}
                          </span>
                          <span className="text-[var(--kilo-text)] font-medium">
                            {s.weight !== '' ? `${s.weight} ${weightUnit}` : '—'}
                          </span>
                          <span className="text-[var(--kilo-text)]">{s.reps !== '' ? s.reps : '—'}</span>
                          <span className="text-[var(--kilo-muted)]">{s.rpe || '—'}</span>
                          <span className="text-right text-[var(--kilo-accent)]">{orm > 0 ? `${orm} ${weightUnit}` : '—'}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[var(--kilo-line)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--kilo-text)] tracking-tight">History & Analytics</h1>
          <p className="text-xs text-[var(--kilo-muted)] mt-1">
            Consistency heatmap, muscle balance radar, progressive overload trends, and yoga practice stats.
          </p>
        </div>
        <div className="flex items-center gap-1 p-0.5 rounded-md bg-[var(--kilo-surface)] border border-[var(--kilo-line)] w-fit">
          {(['all', 'strength', 'yoga'] as const).map((f) => (
            <button
              key={f}
              onClick={() => {
                setActivityFilter(f);
                setPage(1);
              }}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                activityFilter === f ? 'bg-[var(--kilo-line-subtle)] text-[var(--kilo-text)]' : 'text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]'
              }`}
            >
              {f === 'all' ? 'All' : f === 'strength' ? 'Strength' : 'Yoga'}
            </button>
          ))}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--kilo-dim)]">
            {activityFilter === 'yoga' ? 'Yoga Sessions' : 'Workouts'}
          </div>
          <div className="text-xl font-semibold font-mono text-[var(--kilo-text)] mt-1">{scopedWorkouts.length}</div>
        </div>
        <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--kilo-dim)]">
            {activityFilter === 'yoga' ? 'Yoga Time' : 'Total Volume'}
          </div>
          <div className="text-xl font-semibold font-mono text-[var(--kilo-accent)] mt-1">
            {activityFilter === 'yoga' ? (
              <>
                {totalYogaMinutes}
                <span className="text-xs font-normal text-[var(--kilo-muted)] ml-1">min</span>
              </>
            ) : (
              <>
                {totalVolumeAll >= 1000 ? `${(totalVolumeAll / 1000).toFixed(1)}k` : Math.round(totalVolumeAll)}
                <span className="text-xs font-normal text-[var(--kilo-muted)] ml-1">{weightUnit}</span>
              </>
            )}
          </div>
        </div>
        <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--kilo-dim)] flex items-center gap-1">
            <Flame className="w-3 h-3 text-[var(--kilo-warning)]" /> Streak
          </div>
          <div className="text-xl font-semibold font-mono text-[var(--kilo-warning)] mt-1">
            {weeklyStreak}
            <span className="text-xs font-normal text-[var(--kilo-muted)] ml-1">wk</span>
          </div>
        </div>
        <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-3.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--kilo-dim)]">Avg Session</div>
          <div className="text-xl font-semibold font-mono text-[var(--kilo-text)] mt-1">
            {avgDurationMin}
            <span className="text-xs font-normal text-[var(--kilo-muted)] ml-1">min</span>
          </div>
        </div>
      </div>

      {/* 1. Consistency Heatmap (GitHub-style 16 Weeks) */}
      <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[var(--kilo-muted)]">
            <Calendar className="w-3.5 h-3.5 text-[var(--kilo-accent)]" /> Consistency Heatmap (16 Weeks)
          </div>
          <div className="flex items-center gap-1 text-[10px] text-[var(--kilo-dim)]">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((l) => (
              <span key={l} className={`w-2.5 h-2.5 rounded-[2px] ${levelClass(l, false)}`} />
            ))}
            <span>More</span>
          </div>
        </div>
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[440px]">
            {/* Month Labels Row */}
            <div className="flex items-center gap-2 mb-1.5">
              <div className="w-7 shrink-0" />
              <div className="flex-1 grid grid-cols-16 gap-1.5">
                {heatmapMonths.map((m, idx) => (
                  <div key={idx} className="text-[10px] font-mono text-[var(--kilo-dim)] leading-none">
                    {m}
                  </div>
                ))}
              </div>
            </div>

            {/* Day Labels + 16x7 Grid */}
            <div className="flex gap-2">
              <div className="w-7 shrink-0 flex flex-col justify-between py-0.5 text-[9px] font-mono text-[var(--kilo-placeholder)]">
                <span>Mon</span>
                <span></span>
                <span>Wed</span>
                <span></span>
                <span>Fri</span>
                <span></span>
                <span>Sun</span>
              </div>
              <div className="flex-1 grid grid-cols-16 gap-1.5">
                {heatmapWeeks.map((col, wIdx) => (
                  <div key={wIdx} className="flex flex-col gap-1.5">
                    {col.map((cell) => (
                      <button
                        key={cell.key}
                        type="button"
                        disabled={cell.future}
                        onMouseEnter={() => !cell.future && setSelectedHeatCell(cell)}
                        onClick={() => !cell.future && setSelectedHeatCell(cell)}
                        title={
                          cell.future
                            ? ''
                            : cell.count > 0
                            ? `${cell.label}: ${cell.titles.join(', ')} (${cell.volume.toLocaleString()} ${weightUnit})`
                            : `${cell.label}: Rest day`
                        }
                        className={`w-3.5 h-3.5 rounded-[3px] transition-transform hover:scale-125 ${
                          selectedHeatCell?.key === cell.key ? 'ring-1 ring-[var(--kilo-text)]' : ''
                        } ${levelClass(cell.level, cell.future)}`}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="text-[11px] font-mono text-[var(--kilo-muted)] pt-1 border-t border-[var(--kilo-line-subtle)] flex items-center justify-between gap-2">
          {selectedHeatCell ? (
            <>
              <span className="truncate">
                <span className="text-[var(--kilo-text)]">{selectedHeatCell.label}</span>
                {' · '}
                {selectedHeatCell.count > 0 ? selectedHeatCell.titles.join(', ') : 'Rest day'}
              </span>
              {selectedHeatCell.count > 0 && (
                <span className="text-[var(--kilo-accent)] shrink-0">
                  {selectedHeatCell.volume > 0
                    ? `${selectedHeatCell.volume.toLocaleString()} ${weightUnit}`
                    : `${selectedHeatCell.durationMin} min`}
                </span>
              )}
            </>
          ) : (
            <span className="text-[var(--kilo-placeholder)]">Hover or tap any square to see date, workout & volume</span>
          )}
        </div>
      </div>

      {/* 2. Multi-Metric Progression Area Chart */}
      {workouts.length > 0 && (
        <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[var(--kilo-muted)]">
              <TrendingUp className="w-3.5 h-3.5 text-[var(--kilo-accent)]" /> {metricLabel[chartMetric]}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex gap-0.5 bg-[var(--kilo-canvas)] p-0.5 rounded-md border border-[var(--kilo-line)]">
                {(['volume', 'sets', 'duration', 'reps'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setChartMetric(m)}
                    className={`px-2 py-1 rounded text-[10px] font-medium capitalize ${
                      chartMetric === m ? 'bg-[var(--kilo-field)] text-[var(--kilo-accent)]' : 'text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="flex gap-0.5 bg-[var(--kilo-canvas)] p-0.5 rounded-md border border-[var(--kilo-line)]">
                {(['session', 'week'] as const).map((g) => (
                  <button
                    key={g}
                    onClick={() => setChartGroup(g)}
                    className={`px-2 py-1 rounded text-[10px] font-medium capitalize ${
                      chartGroup === g ? 'bg-[var(--kilo-field)] text-[var(--kilo-text)]' : 'text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]'
                    }`}
                  >
                    {g === 'session' ? 'Session' : 'Weekly'}
                  </button>
                ))}
              </div>
              <div className="flex gap-0.5 bg-[var(--kilo-canvas)] p-0.5 rounded-md border border-[var(--kilo-line)]">
                {(['1m', '3m', 'all'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setTimeRange(r)}
                    className={`px-2 py-1 rounded text-[10px] font-mono uppercase ${
                      timeRange === r ? 'bg-[var(--kilo-accent-fill)] text-[var(--kilo-text)]' : 'text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={progressionData}>
                <defs>
                  <linearGradient id="kiloEmeraldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--kilo-accent)" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="var(--kilo-accent)" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" stroke="var(--kilo-dim)" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--kilo-dim)" fontSize={10} tickLine={false} axisLine={false} width={44} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--kilo-surface)',
                    borderColor: 'var(--kilo-line)',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: 'var(--kilo-text)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="var(--kilo-accent)"
                  strokeWidth={2}
                  fill="url(#kiloEmeraldGrad)"
                  dot={{ r: 3, fill: 'var(--kilo-accent)', strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: 'var(--kilo-accent)' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 3. Muscle Balance Radar + Working Sets Distribution */}
      {workouts.length > 0 && (
        <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[var(--kilo-muted)]">
              <Activity className="w-3.5 h-3.5 text-[var(--kilo-accent)]" /> Muscle Balance & Volume
            </div>
            <div className="flex gap-0.5 bg-[var(--kilo-canvas)] p-0.5 rounded-md border border-[var(--kilo-line)]">
              {(['7d', '30d', 'all'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setMuscleRange(r)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                    muscleRange === r ? 'bg-[var(--kilo-accent-fill)] text-[var(--kilo-text)]' : 'text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData}>
                  <PolarGrid stroke="var(--kilo-line)" />
                  <PolarAngleAxis dataKey="zone" tick={{ fill: 'var(--kilo-muted)', fontSize: 11 }} />
                  <Radar dataKey="sets" stroke="var(--kilo-accent)" fill="var(--kilo-accent)" fillOpacity={0.25} strokeWidth={2} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--kilo-surface)',
                      borderColor: 'var(--kilo-line)',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2.5">
              {muscleBreakdown.length === 0 ? (
                <div className="text-xs text-[var(--kilo-dim)] py-4 text-center">No working sets in this period.</div>
              ) : (
                muscleBreakdown.slice(0, 7).map((m) => (
                  <div key={m.muscle} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--kilo-text)] font-medium">{m.muscle}</span>
                      <span className="text-[var(--kilo-muted)] font-mono text-[11px]">{m.sets} sets</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--kilo-canvas)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--kilo-accent)] transition-all"
                        style={{ width: `${Math.min(100, (m.sets / maxMuscleSets) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. All-Time Personal Records Leaderboard */}
      {topPRs.length > 0 && (
        <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[var(--kilo-muted)]">
            <Award className="w-3.5 h-3.5 text-[var(--kilo-warning)]" /> All-Time Best Lifts (Est. 1RM)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {topPRs.map((pr, idx) => (
              <div
                key={idx}
                className="rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line-subtle)] px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--kilo-text)] truncate">{pr.name}</div>
                  <div className="text-[11px] text-[var(--kilo-dim)] font-mono mt-0.5">
                    {pr.maxWeight}{weightUnit} × {pr.reps} · {pr.date}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-semibold font-mono text-[var(--kilo-accent)]">
                    {pr.est1rm} {weightUnit}
                  </div>
                  <div className="text-[9px] uppercase text-[var(--kilo-dim)]">1RM</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Paginated Session Log (click any row to open Detail Page) */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--kilo-muted)]">
            Session Log ({filteredWorkouts.length})
          </div>
          {workouts.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[var(--kilo-dim)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search workout or exercise..."
                className="w-full h-8 pl-8 pr-3 rounded-md bg-[var(--kilo-card)] border border-[var(--kilo-line)] text-xs text-[var(--kilo-text)] placeholder-[var(--kilo-placeholder)] focus:border-[var(--kilo-accent)] outline-none"
              />
            </div>
          )}
        </div>

        {filteredWorkouts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--kilo-line)] bg-[var(--kilo-card)]/50 p-10 text-center space-y-2">
            <Dumbbell className="w-7 h-7 text-[var(--kilo-placeholder)] mx-auto" />
            <p className="text-sm font-medium text-[var(--kilo-secondary)]">
              {workouts.length === 0 ? 'No completed workouts yet' : 'No workouts match your search'}
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] divide-y divide-[var(--kilo-line-subtle)] overflow-hidden">
              {paginatedWorkouts.map((w) => {
                const exNames = w.exercises
                  .filter((e) => e.sets.some((s) => s.completed))
                  .map((e) => exMap.get(e.exerciseTemplateId)?.name || e.exerciseTemplateId);
                const preview = exNames.slice(0, 3).join(', ');
                const extra = exNames.length > 3 ? ` +${exNames.length - 3}` : '';

                const yoga = isYogaSession(w);
                return (
                  <button
                    key={w.id}
                    onClick={() => onSelectWorkout(w.id)}
                    className="w-full px-4 py-3.5 hover:bg-[var(--kilo-field)] text-left flex items-center justify-between gap-3 transition-colors group"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--kilo-text)] group-hover:text-[var(--kilo-accent)] truncate transition-colors">
                          {w.title}
                        </span>
                        {yoga && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--kilo-accent-fill)]/35 border border-[var(--kilo-accent)]/35 text-[var(--kilo-accent)] text-[10px] font-mono shrink-0">
                            <Sparkles className="w-2.5 h-2.5" /> {w.yogaStyle || 'Yoga'}
                          </span>
                        )}
                        {w.prs.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-[var(--kilo-warning)] text-[10px] font-mono font-medium shrink-0">
                            <Trophy className="w-2.5 h-2.5" /> {w.prs.length} PR
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--kilo-dim)] truncate mt-0.5">
                        {preview || (yoga ? 'Yoga Practice' : 'No exercises')}
                        {extra && <span className="font-mono text-[var(--kilo-muted)]">{extra}</span>}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--kilo-muted)] mt-1.5 font-mono">
                        <span>
                          {new Date(w.startedAt).toLocaleDateString('en-US', {
                            weekday: 'short', month: 'short', day: 'numeric',
                          })}
                        </span>
                        <span>{fmtMin(w.durationSec)}</span>
                        {yoga ? (
                          <span className="text-[var(--kilo-accent)]">{w.exercises.length} poses</span>
                        ) : (
                          <>
                            <span className="text-[var(--kilo-accent)]">
                              {wVol(w).toLocaleString()} {weightUnit}
                            </span>
                            <span>{w.totalSets} sets</span>
                          </>
                        )}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--kilo-placeholder)] group-hover:text-[var(--kilo-text)] shrink-0 transition-colors" />
                  </button>
                );
              })}
            </div>

            {/* Clean Supabase-Style Pagination Bar */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-mono text-[var(--kilo-dim)]">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredWorkouts.length)} of{' '}
                  {filteredWorkouts.length}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    className="h-8 px-2.5 rounded-md bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-line)] disabled:opacity-35 text-xs text-[var(--kilo-text)] flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </button>
                  <span className="px-2.5 text-xs font-mono text-[var(--kilo-muted)]">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    className="h-8 px-2.5 rounded-md bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-line)] disabled:opacity-35 text-xs text-[var(--kilo-text)] flex items-center gap-1"
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
