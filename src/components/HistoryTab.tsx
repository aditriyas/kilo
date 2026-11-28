import React, { useMemo, useState } from 'react';
import {
  Calendar, Clock, Dumbbell, Flame, Trash2, Trophy, TrendingUp, Activity,
  ChevronDown, ChevronUp, Search, Award,
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  RadarChart, PolarGrid, PolarAngleAxis, Radar,
} from 'recharts';
import type { CompletedWorkout, ExerciseTemplate } from '../types';
import { calcEstimated1RM } from '../lib/store';

interface Props {
  workouts: CompletedWorkout[];
  allExercises: ExerciseTemplate[];
  weightUnit: 'kg' | 'lbs';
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

export const HistoryTab: React.FC<Props> = ({ workouts, allExercises, weightUnit, onDeleteWorkout }) => {
  const [muscleRange, setMuscleRange] = useState<'7d' | '30d' | 'all'>('30d');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('volume');
  const [chartGroup, setChartGroup] = useState<ChartGroup>('session');
  const [timeRange, setTimeRange] = useState<TimeRange>('3m');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const exMap = useMemo(() => new Map(allExercises.map((e) => [e.id, e])), [allExercises]);

  // 1. Weekly Streak
  const weeklyStreak = useMemo(() => {
    if (workouts.length === 0) return 0;
    const weeks = new Set(workouts.map((w) => getWeekStartKey(new Date(w.startedAt))));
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
  }, [workouts]);

  // 2. Consistency Heatmap (Last 16 weeks = 112 days, GitHub style)
  const heatmapWeeks = useMemo(() => {
    const dayMap = new Map<string, { volume: number; count: number; titles: string[] }>();
    for (const w of workouts) {
      const d = new Date(w.startedAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const cur = dayMap.get(key) || { volume: 0, count: 0, titles: [] };
      cur.volume += w.totalVolume;
      cur.count += 1;
      cur.titles.push(w.title);
      dayMap.set(key, cur);
    }

    const maxVol = Math.max(1, ...Array.from(dayMap.values()).map((v) => v.volume));
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    // Align end to Sunday of current week
    const dayOfWeek = today.getDay(); // 0=Sun
    const end = new Date(today);
    end.setDate(today.getDate() + (dayOfWeek === 0 ? 0 : 7 - dayOfWeek));

    const weeks: Array<Array<{ key: string; label: string; volume: number; count: number; titles: string[]; level: number; future: boolean }>> = [];
    const totalWeeks = 16;
    const start = new Date(end);
    start.setDate(end.getDate() - totalWeeks * 7 + 1);

    for (let wIdx = 0; wIdx < totalWeeks; wIdx++) {
      const col = [];
      for (let dIdx = 0; dIdx < 7; dIdx++) {
        const cur = new Date(start);
        cur.setDate(start.getDate() + wIdx * 7 + dIdx);
        const key = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
        const info = dayMap.get(key);
        const vol = info?.volume || 0;
        let level = 0;
        if (vol > 0) {
          const ratio = vol / maxVol;
          level = ratio > 0.75 ? 4 : ratio > 0.45 ? 3 : ratio > 0.2 ? 2 : 1;
        }
        col.push({
          key,
          label: cur.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          volume: Math.round(vol),
          count: info?.count || 0,
          titles: info?.titles || [],
          level,
          future: cur.getTime() > today.getTime(),
        });
      }
      weeks.push(col);
    }
    return weeks;
  }, [workouts]);

  // 3. Multi-Metric Progression Chart Data
  const progressionData = useMemo(() => {
    const now = Date.now();
    const cutoff =
      timeRange === '1m' ? now - 30 * 86400000 : timeRange === '3m' ? now - 90 * 86400000 : 0;
    const filtered = [...workouts]
      .filter((w) => !cutoff || new Date(w.startedAt).getTime() >= cutoff)
      .reverse();

    const extractVal = (w: CompletedWorkout) => {
      if (chartMetric === 'volume') return Math.round(w.totalVolume);
      if (chartMetric === 'sets') return w.totalSets;
      if (chartMetric === 'duration') return Math.round(w.durationSec / 60);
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
  }, [workouts, chartMetric, chartGroup, timeRange]);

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
    if (!q) return workouts;
    return workouts.filter((w) => {
      if (w.title.toLowerCase().includes(q)) return true;
      return w.exercises.some((e) => (exMap.get(e.exerciseTemplateId)?.name || '').toLowerCase().includes(q));
    });
  }, [workouts, searchQuery, exMap]);

  const maxMuscleSets = Math.max(10, ...muscleBreakdown.map((m) => m.sets));
  const totalVolumeAll = useMemo(() => workouts.reduce((a, b) => a + b.totalVolume, 0), [workouts]);
  const avgDurationMin = useMemo(
    () => (workouts.length ? Math.round(workouts.reduce((a, b) => a + b.durationSec, 0) / workouts.length / 60) : 0),
    [workouts]
  );

  const metricLabel: Record<ChartMetric, string> = {
    volume: `Volume (${weightUnit})`,
    sets: 'Working Sets',
    duration: 'Duration (min)',
    reps: 'Total Reps',
  };

  const levelClass = (lvl: number, future: boolean) => {
    if (future) return 'bg-transparent border border-transparent';
    if (lvl === 0) return 'bg-[#161616] border border-[#242424]';
    if (lvl === 1) return 'bg-[#0e4429] border border-[#166534]';
    if (lvl === 2) return 'bg-[#006d32] border border-[#15803d]';
    if (lvl === 3) return 'bg-[#26a641] border border-[#22c55e]';
    return 'bg-[#3ecf8e] border border-[#6ee7b7]';
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#2e2e2e]">
        <h1 className="text-xl font-semibold text-[#ededed] tracking-tight">History & Analytics</h1>
        <p className="text-xs text-[#8f8f8f] mt-1">
          Consistency heatmap, muscle balance radar, progressive overload trends, and all-time PRs.
        </p>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg bg-[#1c1c1c] border border-[#2e2e2e] p-3.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[#707070]">Workouts</div>
          <div className="text-xl font-semibold font-mono text-[#ededed] mt-1">{workouts.length}</div>
        </div>
        <div className="rounded-lg bg-[#1c1c1c] border border-[#2e2e2e] p-3.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[#707070]">Total Volume</div>
          <div className="text-xl font-semibold font-mono text-[#3ecf8e] mt-1">
            {totalVolumeAll >= 1000 ? `${(totalVolumeAll / 1000).toFixed(1)}k` : Math.round(totalVolumeAll)}
            <span className="text-xs font-normal text-[#8f8f8f] ml-1">{weightUnit}</span>
          </div>
        </div>
        <div className="rounded-lg bg-[#1c1c1c] border border-[#2e2e2e] p-3.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[#707070] flex items-center gap-1">
            <Flame className="w-3 h-3 text-amber-400" /> Streak
          </div>
          <div className="text-xl font-semibold font-mono text-amber-400 mt-1">
            {weeklyStreak}
            <span className="text-xs font-normal text-[#8f8f8f] ml-1">wk</span>
          </div>
        </div>
        <div className="rounded-lg bg-[#1c1c1c] border border-[#2e2e2e] p-3.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[#707070]">Avg Session</div>
          <div className="text-xl font-semibold font-mono text-[#ededed] mt-1">
            {avgDurationMin}
            <span className="text-xs font-normal text-[#8f8f8f] ml-1">min</span>
          </div>
        </div>
      </div>

      {/* 1. Consistency Heatmap (GitHub-style 16 Weeks) */}
      <div className="rounded-lg bg-[#1c1c1c] border border-[#2e2e2e] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8f8f8f]">
            <Calendar className="w-3.5 h-3.5 text-[#3ecf8e]" /> Consistency Heatmap (16 Weeks)
          </div>
          <div className="flex items-center gap-1 text-[10px] text-[#707070]">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((l) => (
              <span key={l} className={`w-2.5 h-2.5 rounded-[2px] ${levelClass(l, false)}`} />
            ))}
            <span>More</span>
          </div>
        </div>
        <div className="overflow-x-auto pb-1">
          <div className="inline-flex gap-1.5 min-w-full justify-between">
            {heatmapWeeks.map((col, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-1.5">
                {col.map((cell) => (
                  <div
                    key={cell.key}
                    title={
                      cell.future
                        ? ''
                        : cell.count > 0
                        ? `${cell.label}: ${cell.titles.join(', ')} (${cell.volume.toLocaleString()} ${weightUnit})`
                        : `${cell.label}: Rest day`
                    }
                    className={`w-3.5 h-3.5 rounded-[3px] transition-transform hover:scale-125 ${levelClass(cell.level, cell.future)}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Multi-Metric Progression Area Chart */}
      {workouts.length > 0 && (
        <div className="rounded-lg bg-[#1c1c1c] border border-[#2e2e2e] p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8f8f8f]">
              <TrendingUp className="w-3.5 h-3.5 text-[#3ecf8e]" /> {metricLabel[chartMetric]}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex gap-0.5 bg-[#121212] p-0.5 rounded-md border border-[#2e2e2e]">
                {(['volume', 'sets', 'duration', 'reps'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setChartMetric(m)}
                    className={`px-2 py-1 rounded text-[10px] font-medium capitalize ${
                      chartMetric === m ? 'bg-[#232323] text-[#3ecf8e]' : 'text-[#8f8f8f] hover:text-[#ededed]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="flex gap-0.5 bg-[#121212] p-0.5 rounded-md border border-[#2e2e2e]">
                {(['session', 'week'] as const).map((g) => (
                  <button
                    key={g}
                    onClick={() => setChartGroup(g)}
                    className={`px-2 py-1 rounded text-[10px] font-medium capitalize ${
                      chartGroup === g ? 'bg-[#232323] text-[#ededed]' : 'text-[#8f8f8f] hover:text-[#ededed]'
                    }`}
                  >
                    {g === 'session' ? 'Session' : 'Weekly'}
                  </button>
                ))}
              </div>
              <div className="flex gap-0.5 bg-[#121212] p-0.5 rounded-md border border-[#2e2e2e]">
                {(['1m', '3m', 'all'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setTimeRange(r)}
                    className={`px-2 py-1 rounded text-[10px] font-mono uppercase ${
                      timeRange === r ? 'bg-[#006239] text-[#ededed]' : 'text-[#8f8f8f] hover:text-[#ededed]'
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
                    <stop offset="5%" stopColor="#3ecf8e" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#3ecf8e" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" stroke="#707070" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#707070" fontSize={10} tickLine={false} axisLine={false} width={44} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#171717',
                    borderColor: '#2e2e2e',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#ededed',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#3ecf8e"
                  strokeWidth={2}
                  fill="url(#kiloEmeraldGrad)"
                  dot={{ r: 3, fill: '#3ecf8e', strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: '#3ecf8e' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 3. Muscle Balance Radar + Working Sets Distribution */}
      {workouts.length > 0 && (
        <div className="rounded-lg bg-[#1c1c1c] border border-[#2e2e2e] p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8f8f8f]">
              <Activity className="w-3.5 h-3.5 text-[#3ecf8e]" /> Muscle Balance & Volume
            </div>
            <div className="flex gap-0.5 bg-[#121212] p-0.5 rounded-md border border-[#2e2e2e]">
              {(['7d', '30d', 'all'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setMuscleRange(r)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                    muscleRange === r ? 'bg-[#006239] text-[#ededed]' : 'text-[#8f8f8f] hover:text-[#ededed]'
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
                  <PolarGrid stroke="#2e2e2e" />
                  <PolarAngleAxis dataKey="zone" tick={{ fill: '#8f8f8f', fontSize: 11 }} />
                  <Radar dataKey="sets" stroke="#3ecf8e" fill="#3ecf8e" fillOpacity={0.25} strokeWidth={2} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#171717',
                      borderColor: '#2e2e2e',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2.5">
              {muscleBreakdown.length === 0 ? (
                <div className="text-xs text-[#707070] py-4 text-center">No working sets in this period.</div>
              ) : (
                muscleBreakdown.slice(0, 7).map((m) => (
                  <div key={m.muscle} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#ededed] font-medium">{m.muscle}</span>
                      <span className="text-[#8f8f8f] font-mono text-[11px]">{m.sets} sets</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#121212] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#3ecf8e] transition-all"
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
        <div className="rounded-lg bg-[#1c1c1c] border border-[#2e2e2e] p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8f8f8f]">
            <Award className="w-3.5 h-3.5 text-amber-400" /> All-Time Best Lifts (Est. 1RM)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {topPRs.map((pr, idx) => (
              <div
                key={idx}
                className="rounded-md bg-[#121212] border border-[#262626] px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#ededed] truncate">{pr.name}</div>
                  <div className="text-[11px] text-[#707070] font-mono mt-0.5">
                    {pr.maxWeight}{weightUnit} × {pr.reps} · {pr.date}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-semibold font-mono text-[#3ecf8e]">
                    {pr.est1rm} {weightUnit}
                  </div>
                  <div className="text-[9px] uppercase text-[#707070]">1RM</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Searchable & Expandable Past Workouts */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs font-medium uppercase tracking-wider text-[#8f8f8f]">
            Session Log ({filteredWorkouts.length})
          </div>
          {workouts.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#707070] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search workout or exercise..."
                className="w-full h-8 pl-8 pr-3 rounded-md bg-[#1c1c1c] border border-[#2e2e2e] text-xs text-[#ededed] placeholder-[#606060] focus:border-[#3ecf8e] outline-none"
              />
            </div>
          )}
        </div>

        {filteredWorkouts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#2e2e2e] bg-[#1c1c1c]/50 p-10 text-center space-y-2">
            <Dumbbell className="w-7 h-7 text-[#606060] mx-auto" />
            <p className="text-sm font-medium text-[#b4b4b4]">
              {workouts.length === 0 ? 'No completed workouts yet' : 'No workouts match your search'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredWorkouts.map((w) => {
              const isExpanded = expandedId === w.id;
              return (
                <div key={w.id} className="rounded-lg bg-[#1c1c1c] border border-[#2e2e2e] overflow-hidden">
                  <div className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        onClick={() => setExpandedId(isExpanded ? null : w.id)}
                        className="text-left flex-1 min-w-0"
                      >
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-semibold text-[#ededed] truncate">{w.title}</h3>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-[#707070] shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[#707070] shrink-0" />
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#8f8f8f] mt-1 font-mono">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {new Date(w.startedAt).toLocaleDateString('en-US', {
                              weekday: 'short', month: 'short', day: 'numeric',
                            })}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {fmtMin(w.durationSec)}
                          </span>
                          <span className="text-[#3ecf8e] font-medium">
                            {Math.round(w.totalVolume).toLocaleString()} {weightUnit}
                          </span>
                          <span>{w.totalSets} sets</span>
                          {w.prs.length > 0 && (
                            <span className="flex items-center gap-1 text-amber-400">
                              <Trophy className="w-3 h-3" /> {w.prs.length} PR
                            </span>
                          )}
                        </div>
                      </button>
                      <button
                        onClick={() => onDeleteWorkout(w.id)}
                        title="Delete workout"
                        className="p-1.5 rounded-md text-[#707070] hover:text-red-400 hover:bg-red-500/10 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {w.notes && <p className="text-xs text-[#8f8f8f] italic">"{w.notes}"</p>}

                    {/* Summary View vs Full Expanded Set-by-Set View */}
                    {!isExpanded ? (
                      <div className="space-y-1.5 pt-2.5 border-t border-[#262626]">
                        {w.exercises.map((ex) => {
                          const done = ex.sets.filter((s) => s.completed);
                          if (done.length === 0) return null;
                          const best = done.reduce(
                            (acc, s) => ((Number(s.weight) || 0) > (Number(acc.weight) || 0) ? s : acc),
                            done[0]
                          );
                          return (
                            <div key={ex.id} className="flex items-center justify-between text-xs">
                              <span className="text-[#d4d4d4] truncate pr-2">
                                <span className="font-mono text-[#707070] mr-1.5">{done.length}×</span>
                                {exMap.get(ex.exerciseTemplateId)?.name || ex.exerciseTemplateId}
                              </span>
                              <span className="text-[#8f8f8f] shrink-0 font-mono text-[11px]">
                                {best.weight || 0}{weightUnit} × {best.reps || 0}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="space-y-3 pt-3 border-t border-[#262626]">
                        {w.exercises.map((ex) => {
                          const done = ex.sets.filter((s) => s.completed);
                          if (done.length === 0) return null;
                          const exVol = done.reduce(
                            (sum, s) => sum + (s.type === 'warmup' ? 0 : (Number(s.weight) || 0) * (Number(s.reps) || 0)),
                            0
                          );
                          return (
                            <div key={ex.id} className="rounded-md bg-[#121212] border border-[#262626] p-3 space-y-2">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-[#3ecf8e]">
                                  {exMap.get(ex.exerciseTemplateId)?.name || ex.exerciseTemplateId}
                                </span>
                                <span className="font-mono text-[11px] text-[#707070]">
                                  {Math.round(exVol).toLocaleString()} {weightUnit}
                                </span>
                              </div>
                              <div className="space-y-1">
                                {done.map((s, idx) => (
                                  <div
                                    key={s.id}
                                    className="grid grid-cols-[36px_1fr_70px] items-center text-[11px] font-mono text-[#b4b4b4] py-0.5"
                                  >
                                    <span
                                      className={
                                        s.type === 'warmup'
                                          ? 'text-amber-400'
                                          : s.type === 'failure'
                                          ? 'text-red-400'
                                          : s.type === 'dropset'
                                          ? 'text-purple-400'
                                          : 'text-[#707070]'
                                      }
                                    >
                                      {s.type === 'warmup' ? 'W' : s.type === 'failure' ? 'F' : s.type === 'dropset' ? 'D' : idx + 1}
                                    </span>
                                    <span>
                                      {s.weight || 0} {weightUnit} × {s.reps || 0}
                                      {s.rpe ? `  @RPE ${s.rpe}` : ''}
                                    </span>
                                    <span className="text-right text-[#707070]">
                                      {s.weight && s.reps ? `${calcEstimated1RM(Number(s.weight), Number(s.reps))} 1RM` : ''}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
