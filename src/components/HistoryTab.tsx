import React, { useMemo, useState } from 'react';
import { Calendar, Clock, Dumbbell, Flame, Trash2, Trophy, TrendingUp, Activity } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import type { CompletedWorkout, ExerciseTemplate } from '../types';

interface Props {
  workouts: CompletedWorkout[];
  allExercises: ExerciseTemplate[];
  weightUnit: 'kg' | 'lbs';
  onDeleteWorkout: (id: string) => void;
}

function fmtMin(sec: number): string {
  const m = Math.round(sec / 60);
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${m}m`;
}

export const HistoryTab: React.FC<Props> = ({ workouts, allExercises, weightUnit, onDeleteWorkout }) => {
  const [muscleRange, setMuscleRange] = useState<'7d' | '30d' | 'all'>('7d');
  const exMap = useMemo(() => new Map(allExercises.map((e) => [e.id, e])), [allExercises]);

  const chartData = useMemo(() => {
    return [...workouts]
      .slice(0, 10)
      .reverse()
      .map((w) => ({
        date: new Date(w.startedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        volume: Math.round(w.totalVolume),
      }));
  }, [workouts]);

  // Weekly Streak calculation (consecutive ISO weeks with >= 1 workout)
  const weeklyStreak = useMemo(() => {
    if (workouts.length === 0) return 0;
    const getWeekKey = (d: Date) => {
      const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
      tmp.setUTCDate(tmp.getUTCDate() + 4 - (tmp.getUTCDay() || 7));
      const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
      const weekNo = Math.ceil((((tmp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
      return `${tmp.getUTCFullYear()}-${weekNo}`;
    };
    const weeks = new Set(workouts.map((w) => getWeekKey(new Date(w.startedAt))));
    let streak = 0;
    const cursor = new Date();
    // Allow current week or last week to start streak
    if (!weeks.has(getWeekKey(cursor))) {
      cursor.setDate(cursor.getDate() - 7);
    }
    while (weeks.has(getWeekKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 7);
    }
    return streak;
  }, [workouts]);

  // Muscle Group Set Distribution (Hevy Pro feature!)
  const muscleBreakdown = useMemo(() => {
    const now = Date.now();
    const cutoff =
      muscleRange === '7d' ? now - 7 * 86400000 : muscleRange === '30d' ? now - 30 * 86400000 : 0;
    const counts = new Map<string, number>();
    for (const w of workouts) {
      if (cutoff && new Date(w.startedAt).getTime() < cutoff) continue;
      for (const ex of w.exercises) {
        const mg = exMap.get(ex.exerciseTemplateId)?.muscleGroup || 'Other';
        const workingSets = ex.sets.filter((s) => s.completed && s.type !== 'warmup').length;
        if (workingSets > 0) counts.set(mg, (counts.get(mg) || 0) + workingSets);
      }
    }
    return Array.from(counts.entries())
      .map(([muscle, sets]) => ({ muscle, sets }))
      .sort((a, b) => b.sets - a.sets);
  }, [workouts, exMap, muscleRange]);

  const maxMuscleSets = Math.max(10, ...muscleBreakdown.map((m) => m.sets));
  const totalVolumeAll = useMemo(() => workouts.reduce((a, b) => a + b.totalVolume, 0), [workouts]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-white tracking-tight">History & Analytics</h1>
        <p className="text-xs text-gray-400 mt-0.5">Full lifetime history, muscle set distribution, and volume progression.</p>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-[#12151d] border border-white/8 p-4">
          <div className="text-[10px] font-bold uppercase text-gray-500">Workouts</div>
          <div className="text-xl font-extrabold text-white mt-1">{workouts.length}</div>
        </div>
        <div className="rounded-2xl bg-[#12151d] border border-white/8 p-4">
          <div className="text-[10px] font-bold uppercase text-gray-500">Total Volume</div>
          <div className="text-xl font-extrabold text-[#3b9eff] mt-1">
            {totalVolumeAll >= 1000 ? `${(totalVolumeAll / 1000).toFixed(1)}k` : Math.round(totalVolumeAll)}{' '}
            <span className="text-xs font-semibold text-gray-400">{weightUnit}</span>
          </div>
        </div>
        <div className="rounded-2xl bg-[#12151d] border border-white/8 p-4">
          <div className="text-[10px] font-bold uppercase text-gray-500 flex items-center gap-1">
            <Flame className="w-3 h-3 text-amber-400" /> Streak
          </div>
          <div className="text-xl font-extrabold text-amber-400 mt-1">
            {weeklyStreak} <span className="text-xs font-semibold text-gray-400">wk</span>
          </div>
        </div>
      </div>

      {/* Muscle Distribution (Sets per Muscle Group) */}
      {workouts.length > 0 && (
        <div className="rounded-2xl bg-[#12151d] border border-white/8 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400">
              <Activity className="w-4 h-4 text-emerald-400" /> Muscle Distribution (Working Sets)
            </div>
            <div className="flex gap-1 bg-[#0b0d12] p-0.5 rounded-lg border border-white/8">
              {(['7d', '30d', 'all'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setMuscleRange(r)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                    muscleRange === r ? 'bg-[#1780f5] text-white' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {muscleBreakdown.length === 0 ? (
            <div className="text-xs text-gray-500 py-3 text-center">No working sets logged in this period.</div>
          ) : (
            <div className="space-y-2">
              {muscleBreakdown.map((m) => (
                <div key={m.muscle} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-200 font-semibold">{m.muscle}</span>
                    <span className="text-gray-400 font-mono">{m.sets} sets</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#0b0d12] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#1780f5] to-emerald-400 transition-all"
                      style={{ width: `${Math.min(100, (m.sets / maxMuscleSets) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Volume Progression Chart */}
      {chartData.length > 0 && (
        <div className="rounded-2xl bg-[#12151d] border border-white/8 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">
            <TrendingUp className="w-4 h-4 text-[#1780f5]" /> Recent Session Volume ({weightUnit})
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="date" stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} width={45} />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  contentStyle={{
                    backgroundColor: '#14171f',
                    borderColor: 'rgba(255,255,255,0.1)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="volume" fill="#1780f5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Past Workouts List */}
      {workouts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/12 bg-[#12151d]/50 p-10 text-center space-y-2">
          <Dumbbell className="w-8 h-8 text-gray-600 mx-auto" />
          <p className="text-sm font-semibold text-gray-300">No completed workouts yet</p>
          <p className="text-xs text-gray-500">Start a routine from the Workout tab to log your first session.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {workouts.map((w) => (
            <div key={w.id} className="rounded-2xl bg-[#12151d] border border-white/8 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white">{w.title}</h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-gray-400 mt-1">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {new Date(w.startedAt).toLocaleDateString('en-US', {
                        weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
                      })}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {fmtMin(w.durationSec)}
                    </span>
                    <span className="font-semibold text-gray-200">
                      {Math.round(w.totalVolume).toLocaleString()} {weightUnit}
                    </span>
                    {w.prs.length > 0 && (
                      <span className="flex items-center gap-1 text-amber-400 font-bold">
                        <Trophy className="w-3.5 h-3.5" /> {w.prs.length} PR
                      </span>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => onDeleteWorkout(w.id)}
                  title="Delete workout"
                  className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {w.notes && <p className="text-xs text-gray-400 italic">"{w.notes}"</p>}

              <div className="space-y-1.5 pt-2 border-t border-white/6">
                {w.exercises.map((ex) => {
                  const done = ex.sets.filter((s) => s.completed);
                  if (done.length === 0) return null;
                  const best = done.reduce(
                    (acc, s) => ((Number(s.weight) || 0) > (Number(acc.weight) || 0) ? s : acc),
                    done[0]
                  );
                  return (
                    <div key={ex.id} className="flex items-center justify-between text-xs">
                      <span className="text-gray-200 font-medium truncate pr-2">
                        {done.length} × {exMap.get(ex.exerciseTemplateId)?.name || ex.exerciseTemplateId}
                      </span>
                      <span className="text-gray-400 shrink-0 font-mono">
                        Best: {best.weight || 0}{weightUnit} × {best.reps || 0}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
