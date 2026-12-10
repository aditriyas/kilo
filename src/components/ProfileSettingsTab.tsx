import React, { useMemo, useState } from 'react';
import {
  Cloud, CloudOff, Download, LogOut, RefreshCw, Scale, Upload, CheckCircle2, FileSpreadsheet, Trash2, AlertTriangle,
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import type { AppState, BodyMeasurement, ExerciseTemplate, UserPreferences } from '../types';
import { isSupabaseConfigured } from '../lib/supabase';
import { exportWorkoutsToHevyCSV, uid } from '../lib/store';
import { importHevyCSV, type HevyImportResult } from '../lib/hevyImport';
import type { RoutineConflict, RoutineConflictChoice } from '../lib/store';
import { RoutineConflictReview } from './RoutineConflictReview';
import { THEME_OPTIONS, type ThemePreference } from '../lib/theme';

interface CloudUser {
  id: string;
  email?: string;
  fullName?: string;
  avatarUrl?: string;
}

interface Props {
  themePreference: ThemePreference;
  onThemeChange: (value: ThemePreference) => void;
  state: AppState;
  allExercises: ExerciseTemplate[];
  user: CloudUser | null;
  syncStatus: 'idle' | 'pending' | 'syncing' | 'synced' | 'error';
  syncError?: string;
  routineConflict: RoutineConflict | null;
  onResolveRoutineConflict: (choice: RoutineConflictChoice) => void;
  onOpenAuth: () => void;
  onGoogleLogin: () => void;
  onLogout: () => void;
  onSyncNow: () => void;
  onResetRoutinesAndHistory: () => Promise<{ ok: boolean; error?: string }>;
  onUpdatePrefs: (prefs: UserPreferences) => void;
  onAddMeasurement: (m: BodyMeasurement) => void;
  onImportState: (next: AppState) => void;
  onImportHevyResult: (result: HevyImportResult) => void;
}

export const ProfileSettingsTab: React.FC<Props> = ({
  themePreference,
  onThemeChange,
  state,
  allExercises,
  user,
  syncStatus,
  syncError,
  routineConflict,
  onResolveRoutineConflict,
  onOpenAuth,
  onGoogleLogin,
  onLogout,
  onSyncNow,
  onResetRoutinesAndHistory,
  onUpdatePrefs,
  onAddMeasurement,
  onImportState,
  onImportHevyResult,
}) => {
  const [weight, setWeight] = useState('');
  const [bf, setBf] = useState('');
  const [importMsg, setImportMsg] = useState('');
  const [hevyAutoRoutines, setHevyAutoRoutines] = useState(true);
  const [hevyStatus, setHevyStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [wipeMsg, setWipeMsg] = useState<{ ok: boolean; msg: string } | null>(null);

  const weightChartData = useMemo(
    () =>
      [...state.measurements]
        .filter((m) => m.weightKg !== '')
        .reverse()
        .slice(-14)
        .map((m) => ({ date: m.date.slice(5), weight: Number(m.weightKg) })),
    [state.measurements]
  );

  const handleDownloadCSV = () => {
    const csv = exportWorkoutsToHevyCSV(state.workouts, allExercises);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kilo-workouts-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const handleDownloadJSON = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kilo-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && Array.isArray(parsed.routines) && Array.isArray(parsed.workouts)) {
          onImportState(parsed);
          setImportMsg('Backup imported successfully!');
          setTimeout(() => setImportMsg(''), 3000);
        }
      } catch {
        setImportMsg('Invalid backup JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const handleImportHevyCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const result = importHevyCSV(String(reader.result), allExercises, hevyAutoRoutines);
        onImportHevyResult(result);
        setHevyStatus({
          ok: true,
          msg: `Imported ${result.workouts.length} workouts (${result.totalSets} sets)${
            result.generatedRoutines.length > 0 ? ` + ${result.generatedRoutines.length} routines` : ''
          }!`,
        });
      } catch (err) {
        setHevyStatus({ ok: false, msg: err instanceof Error ? err.message : 'Failed to parse Hevy CSV.' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAddMeasurement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!weight) return;
    onAddMeasurement({
      id: uid('meas'),
      date: new Date().toISOString().slice(0, 10),
      weightKg: Number(weight),
      bodyFatPct: bf ? Number(bf) : '',
    });
    setWeight('');
    setBf('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[var(--kilo-text)] tracking-tight">Profile & Settings</h1>
        <p className="text-xs text-[var(--kilo-muted)] mt-0.5">Cloud sync with Google Login, measurements, and data export.</p>
      </div>

      {/* Cloud Sync & Google Login Card */}
      <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {user ? (
              <Cloud className="w-5 h-5 text-[var(--kilo-accent)]" />
            ) : (
              <CloudOff className="w-5 h-5 text-[var(--kilo-dim)]" />
            )}
            <div>
              <div className="text-sm font-bold text-[var(--kilo-text)]">
                {user ? user.fullName || user.email : 'Cloud Sync (Supabase + Google)'}
              </div>
              <div className="text-xs text-[var(--kilo-muted)]">
                {user
                  ? `${user.email} · ${syncStatus === 'pending' ? 'Sync pending' : syncStatus === 'syncing' ? 'Syncing…' : syncStatus === 'synced' ? 'Synced to Cloud' : syncStatus === 'error' ? 'Sync needs attention' : 'Connected'}`
                  : isSupabaseConfigured
                  ? 'Sign in with Google to sync across iPhone & PC.'
                  : 'Running in Local Mode — add VITE_SUPABASE_URL & ANON_KEY in .env to enable Google Login.'}
              </div>
            </div>
          </div>
        </div>

        {user ? (
          <div className="space-y-2.5">
            {syncError && (
              <div className="p-2.5 rounded-md bg-red-500/10 border border-red-500/25 text-xs text-[var(--kilo-danger)]">
                Sync error: {syncError}
              </div>
            )}
            {routineConflict && (
              <RoutineConflictReview conflict={routineConflict} exercises={allExercises} folders={state.folders} onChoose={onResolveRoutineConflict} />
            )}
            <div className="flex gap-2.5">
              {!routineConflict && <button
                onClick={onSyncNow}
                className="flex-1 h-10 rounded-md bg-[var(--kilo-field)] hover:bg-[var(--kilo-field-hover)] border border-[var(--kilo-line-strong)] text-[var(--kilo-accent)] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                {syncStatus === 'error' ? 'Retry Sync' : 'Sync Now'}
              </button>}
              <button
                onClick={onLogout}
                className="px-4 h-10 rounded-md bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-[var(--kilo-danger)] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              onClick={onGoogleLogin}
              disabled={!isSupabaseConfigured}
              className="w-full h-10 rounded-md bg-[var(--kilo-text)] hover:bg-[var(--kilo-text-alt)] disabled:opacity-40 text-[var(--kilo-canvas)] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Continue with Google
            </button>
            <button
              onClick={onOpenAuth}
              disabled={!isSupabaseConfigured}
              className="w-full h-10 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 disabled:opacity-40 text-[var(--kilo-text)] text-xs font-medium flex items-center justify-center transition-colors"
            >
              Sign In or Create Account with Email
            </button>
          </div>
        )}
      </div>

      {/* Migrate from Hevy Card */}
      <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-accent)]/35 p-5 space-y-3.5">
        <div className="flex items-start gap-2.5">
          <FileSpreadsheet className="w-5 h-5 text-[var(--kilo-accent)] shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold text-[var(--kilo-text)]">Migrate All Data from Hevy</div>
            <div className="text-xs text-[var(--kilo-muted)] mt-0.5 leading-relaxed">
              In Hevy app: <span className="text-[var(--kilo-text)] font-semibold">Settings → Export & Import Data → Export Workouts</span>, then upload <code className="text-[var(--kilo-accent)]">workouts.csv</code> here. All history, sets, weights, reps, RPE & previous records transfer automatically.
            </div>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-[var(--kilo-secondary)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={hevyAutoRoutines}
            onChange={(e) => setHevyAutoRoutines(e.target.checked)}
            className="w-4 h-4 accent-[var(--kilo-accent)] rounded"
          />
          Also auto-create Routines from my latest Hevy workouts
        </label>

        <label className="w-full h-11 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 text-[var(--kilo-text)] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ">
          <Upload className="w-4 h-4" /> Import Hevy workouts.csv
          <input type="file" accept=".csv,text/csv" onChange={handleImportHevyCSV} className="hidden" />
        </label>

        {hevyStatus && (
          <div className={`text-xs font-semibold flex items-center gap-1.5 ${hevyStatus.ok ? 'text-[var(--kilo-accent)]' : 'text-[var(--kilo-danger)]'}`}>
            {hevyStatus.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{hevyStatus.msg}</span>
          </div>
        )}
      </div>

      {/* Body Measurements */}
      <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--kilo-text)]">
          <Scale className="w-4 h-4 text-[var(--kilo-accent)]" /> Body Measurements
        </div>
        <form onSubmit={handleAddMeasurement} className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            placeholder={`Weight (${state.preferences.weightUnit})`}
            className="h-10 w-full min-w-0 px-3 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-sm text-[var(--kilo-text)] outline-none focus:border-[var(--kilo-accent)]"
          />
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            value={bf}
            onChange={(e) => setBf(e.target.value)}
            placeholder="Body Fat %"
            className="h-10 w-full min-w-0 px-3 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-sm text-[var(--kilo-text)] outline-none focus:border-[var(--kilo-accent)]"
          />
          <button
            type="submit"
            className="col-span-2 sm:col-span-1 px-4 h-10 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 text-[var(--kilo-text)] text-xs font-bold"
          >
            Log
          </button>
        </form>
        {weightChartData.length >= 2 && (
          <div className="h-36 pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weightChartData}>
                <XAxis dataKey="date" stroke="#6b7280" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis domain={['dataMin - 1', 'dataMax + 1']} stroke="#6b7280" fontSize={10} tickLine={false} axisLine={false} width={34} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--kilo-card)',
                    borderColor: 'var(--kilo-line)',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Line type="monotone" dataKey="weight" stroke="var(--kilo-accent)" strokeWidth={2.5} dot={{ r: 3.5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        {state.measurements.length > 0 && (
          <div className="space-y-1.5 pt-1">
            {state.measurements.slice(0, 5).map((m) => (
              <div key={m.id} className="flex items-center justify-between text-xs px-3 py-2 rounded-md bg-[var(--kilo-canvas)]">
                <span className="text-[var(--kilo-muted)]">{m.date}</span>
                <span className="font-bold text-[var(--kilo-text)]">
                  {m.weightKg} {state.preferences.weightUnit}
                  {m.bodyFatPct ? ` · ${m.bodyFatPct}% BF` : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Preferences */}
      <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-5 space-y-4">
        <div className="text-sm font-bold text-[var(--kilo-text)]">Preferences</div>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-xs font-semibold text-[var(--kilo-secondary)]">Appearance</legend>
          <div className="flex gap-2">
            {THEME_OPTIONS.map((option) => (
              <button key={option} type="button" aria-pressed={themePreference === option} onClick={() => onThemeChange(option)}
                className="min-h-10 flex-1 rounded-md border border-[var(--kilo-line)] bg-[var(--kilo-field)] px-3 text-xs font-semibold capitalize text-[var(--kilo-text)] aria-pressed:border-[var(--kilo-accent)] aria-pressed:bg-[var(--kilo-accent-fill)]">
                {option}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="flex items-center justify-between">
          <span className="text-xs text-[var(--kilo-secondary)]">Weight Unit</span>
          <div className="flex gap-1 bg-[var(--kilo-canvas)] p-1 rounded-md border border-[var(--kilo-line)]">
            {(['kg', 'lbs'] as const).map((u) => (
              <button
                key={u}
                onClick={() => onUpdatePrefs({ ...state.preferences, weightUnit: u })}
                className={`px-3.5 py-1 rounded-lg text-xs font-bold uppercase ${
                  state.preferences.weightUnit === u ? 'bg-[var(--kilo-accent-fill)] text-[var(--kilo-text)]' : 'text-[var(--kilo-muted)]'
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-[var(--kilo-secondary)]">Default Rest Timer</span>
          <select
            value={state.preferences.defaultRestSec}
            onChange={(e) => onUpdatePrefs({ ...state.preferences, defaultRestSec: Number(e.target.value) })}
            className="h-9 px-3 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-xs font-bold text-[var(--kilo-text)] outline-none"
          >
            <option value={60}>1:00</option>
            <option value={90}>1:30</option>
            <option value={120}>2:00</option>
            <option value={150}>2:30</option>
            <option value={180}>3:00</option>
          </select>
        </div>
      </div>

      {/* Data Export / Import */}
      <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-5 space-y-3">
        <div className="text-sm font-bold text-[var(--kilo-text)]">Data & Backup</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            onClick={handleDownloadCSV}
            className="h-10 rounded-md bg-[var(--kilo-overlay)]/6 hover:bg-[var(--kilo-overlay)]/12 text-xs font-bold text-[var(--kilo-text)] flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export Workouts CSV
          </button>
          <button
            onClick={handleDownloadJSON}
            className="h-10 rounded-md bg-[var(--kilo-overlay)]/6 hover:bg-[var(--kilo-overlay)]/12 text-xs font-bold text-[var(--kilo-text)] flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Backup JSON
          </button>
          <label className="h-10 rounded-md bg-[var(--kilo-overlay)]/6 hover:bg-[var(--kilo-overlay)]/12 text-xs font-bold text-[var(--kilo-text)] flex items-center justify-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Import JSON
            <input type="file" accept="application/json" onChange={handleImportJSON} className="hidden" />
          </label>
        </div>
        {importMsg && (
          <div className="text-xs text-[var(--kilo-accent)] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> {importMsg}
          </div>
        )}
      </div>

      {/* Danger Zone: Cleanse Routines & History for Fresh Re-Import */}
      <div className="rounded-lg bg-[var(--kilo-card)] border border-red-500/25 p-5 space-y-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[var(--kilo-danger)] shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold text-[var(--kilo-danger)]">Reset Routines & History</div>
            <p className="text-xs text-[var(--kilo-muted)] mt-0.5 leading-relaxed">
              Permanently delete all routines, folders, custom exercises, and workout history from this device and Supabase cloud. Ideal before doing a clean Hevy CSV re-import. (Body measurements & preferences are kept.)
            </p>
          </div>
        </div>

        {!confirmWipe ? (
          <button
            type="button"
            onClick={() => {
              setConfirmWipe(true);
              setWipeMsg(null);
            }}
            className="h-9 px-3.5 rounded-md bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-xs font-semibold text-[var(--kilo-danger)] flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear All Routines & History
          </button>
        ) : (
          <div className="p-3 rounded-md bg-red-500/10 border border-red-500/30 space-y-2.5">
            <div className="text-xs text-[var(--kilo-danger)] font-medium">
              Are you sure? This will wipe {state.workouts.length} workout(s) and {state.routines.length} routine(s) locally & in cloud.
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={wiping}
                onClick={async () => {
                  setWiping(true);
                  const res = await onResetRoutinesAndHistory();
                  setWiping(false);
                  setConfirmWipe(false);
                  setWipeMsg(
                    res.ok
                      ? { ok: true, msg: 'All routines, folders & workout history cleared! Ready for fresh import.' }
                      : { ok: false, msg: res.error || 'Failed to clear cloud data.' }
                  );
                }}
                className="h-9 px-3.5 rounded-md bg-red-600 hover:bg-red-500 disabled:opacity-50 text-xs font-bold text-white flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> {wiping ? 'Clearing...' : 'Yes, Wipe Everything'}
              </button>
              <button
                type="button"
                disabled={wiping}
                onClick={() => setConfirmWipe(false)}
                className="h-9 px-3.5 rounded-md bg-[var(--kilo-field)] hover:bg-[var(--kilo-field-hover)] border border-[var(--kilo-line-strong)] text-xs font-medium text-[var(--kilo-secondary)]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {wipeMsg && (
          <div className={`text-xs font-semibold flex items-center gap-1.5 ${wipeMsg.ok ? 'text-[var(--kilo-accent)]' : 'text-[var(--kilo-danger)]'}`}>
            {wipeMsg.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{wipeMsg.msg}</span>
          </div>
        )}
      </div>
    </div>
  );
};
