import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dumbbell, History, BookOpen, User, Play } from 'lucide-react';
import type { ActiveWorkout, AppState, CompletedWorkout, ExerciseTemplate, Routine } from './types';
import {
  getAllExercises,
  getPreviousPerformance,
  loadLocalState,
  pullCloudState,
  pushCloudState,
  saveLocalState,
  uid,
} from './lib/store';
import { supabase } from './lib/supabase';
import { RoutinesTab } from './components/RoutinesTab';
import { HistoryTab } from './components/HistoryTab';
import { ExercisesTab } from './components/ExercisesTab';
import { ProfileSettingsTab } from './components/ProfileSettingsTab';
import { ActiveWorkoutView } from './components/ActiveWorkoutView';
import { RoutineEditorModal } from './components/RoutineEditorModal';

type Tab = 'workout' | 'history' | 'exercises' | 'profile';

interface CloudUser {
  id: string;
  email?: string;
  fullName?: string;
  avatarUrl?: string;
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadLocalState());
  const [tab, setTab] = useState<Tab>('workout');
  const [workoutMinimized, setWorkoutMinimized] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<{ open: boolean; routine: Routine | null }>({
    open: false,
    routine: null,
  });
  const [seededExercises, setSeededExercises] = useState<ExerciseTemplate[]>([]);
  const [user, setUser] = useState<CloudUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const syncTimer = useRef<number | null>(null);

  // Lazy-load 873 seeded exercises with start/end demo images & instructions
  useEffect(() => {
    fetch('/exercises_db.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((data: ExerciseTemplate[]) => {
        if (Array.isArray(data)) setSeededExercises(data);
      })
      .catch(() => {});
  }, []);

  const allExercises = useMemo(() => {
    const base = getAllExercises(state);
    if (seededExercises.length === 0) return base;
    // Enrich builtin exercises with matching images/instructions from seeded DB if available
    const byNorm = new Map(
      seededExercises.map((e) => [e.name.toLowerCase().replace(/[^a-z0-9]/g, ''), e])
    );
    const enrichedBase = base.map((ex) => {
      if (ex.images && ex.images.length > 0) return ex;
      const norm = ex.name.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');
      const exact = byNorm.get(ex.name.toLowerCase().replace(/[^a-z0-9]/g, ''));
      const fuzzy = exact || seededExercises.find((se) => se.name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(norm));
      if (fuzzy) {
        return { ...ex, images: fuzzy.images, instructions: fuzzy.instructions };
      }
      return ex;
    });
    const existingNames = new Set(enrichedBase.map((e) => e.name.toLowerCase()));
    const extra = seededExercises.filter((e) => !existingNames.has(e.name.toLowerCase()));
    return [...enrichedBase, ...extra];
  }, [state.customExercises, seededExercises]);

  // Persist to localStorage + debounced cloud sync if signed in
  useEffect(() => {
    saveLocalState(state);
    if (user && supabase) {
      if (syncTimer.current) window.clearTimeout(syncTimer.current);
      syncTimer.current = window.setTimeout(async () => {
        setSyncStatus('syncing');
        const ok = await pushCloudState(user.id, state, user.email, user.fullName, user.avatarUrl);
        setSyncStatus(ok ? 'synced' : 'error');
      }, 1200);
    }
  }, [state, user]);

  // Listen for Supabase Google OAuth session
  useEffect(() => {
    if (!supabase) return;
    const handleSession = async (session: { user: { id: string; email?: string; user_metadata?: Record<string, string> } } | null) => {
      if (!session?.user) {
        setUser(null);
        setSyncStatus('idle');
        return;
      }
      const u: CloudUser = {
        id: session.user.id,
        email: session.user.email,
        fullName: session.user.user_metadata?.full_name || session.user.user_metadata?.name,
        avatarUrl: session.user.user_metadata?.avatar_url,
      };
      setUser(u);
      setSyncStatus('syncing');
      const cloud = await pullCloudState(u.id);
      if (cloud) {
        setState((prev) => ({
          ...prev,
          folders: cloud.folders ?? prev.folders,
          routines: cloud.routines ?? prev.routines,
          workouts: cloud.workouts ?? prev.workouts,
          customExercises: cloud.customExercises ?? prev.customExercises,
          measurements: cloud.measurements ?? prev.measurements,
          preferences: cloud.preferences ?? prev.preferences,
        }));
      } else {
        await pushCloudState(u.id, loadLocalState(), u.email, u.fullName, u.avatarUrl);
      }
      setSyncStatus('synced');
    };

    supabase.auth.getSession().then(({ data }) => handleSession(data.session as never));
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, session) => handleSession(session as never));
    return () => sub.subscription.unsubscribe();
  }, []);

  const handleGoogleLogin = async () => {
    if (!supabase) return;
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
  };

  const handleLogout = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
  };

  const handleSyncNow = async () => {
    if (!user) return;
    setSyncStatus('syncing');
    const ok = await pushCloudState(user.id, state, user.email, user.fullName, user.avatarUrl);
    setSyncStatus(ok ? 'synced' : 'error');
  };

  const startEmptyWorkout = () => {
    const active: ActiveWorkout = {
      id: uid('workout'),
      routineId: null,
      title: 'Evening Workout',
      notes: '',
      startedAt: new Date().toISOString(),
      exercises: [],
    };
    setState((prev) => ({ ...prev, activeWorkout: active }));
    setWorkoutMinimized(false);
  };

  const startRoutine = (routine: Routine) => {
    const active: ActiveWorkout = {
      id: uid('workout'),
      routineId: routine.id,
      title: routine.title,
      notes: '',
      startedAt: new Date().toISOString(),
      exercises: routine.exercises.map((re) => {
        const prevPerf = getPreviousPerformance(state.workouts, re.exerciseTemplateId);
        return {
          id: uid('aex'),
          exerciseTemplateId: re.exerciseTemplateId,
          notes: re.notes,
          restSeconds: re.restSeconds,
          supersetId: re.supersetId,
          sets: re.sets.map((s, idx) => ({
            id: uid('set'),
            type: s.type,
            weight: s.weight !== '' ? s.weight : prevPerf[idx]?.weight ?? '',
            reps: s.reps !== '' ? s.reps : prevPerf[idx]?.reps ?? '',
            previousWeight: prevPerf[idx]?.weight ?? (s.weight !== '' ? Number(s.weight) : null),
            previousReps: prevPerf[idx]?.reps ?? (s.reps !== '' ? Number(s.reps) : null),
            completed: false,
          })),
        };
      }),
    };
    setState((prev) => ({ ...prev, activeWorkout: active }));
    setWorkoutMinimized(false);
  };

  const finishWorkout = (completed: CompletedWorkout, updateRoutine: boolean) => {
    setState((prev) => {
      let nextRoutines = prev.routines;
      if (updateRoutine && completed.routineId) {
        nextRoutines = prev.routines.map((r) => {
          if (r.id !== completed.routineId) return r;
          return {
            ...r,
            updatedAt: new Date().toISOString(),
            exercises: completed.exercises.map((ex) => ({
              id: ex.id,
              exerciseTemplateId: ex.exerciseTemplateId,
              notes: ex.notes,
              restSeconds: ex.restSeconds,
              supersetId: ex.supersetId,
              sets: ex.sets.map((s) => ({
                id: s.id,
                type: s.type,
                weight: s.weight,
                reps: s.reps,
              })),
            })),
          };
        });
      }
      return {
        ...prev,
        routines: nextRoutines,
        workouts: [completed, ...prev.workouts],
        activeWorkout: null,
      };
    });
    setWorkoutMinimized(false);
    setTab('history');
  };

  const addCustomExercise = (ex: ExerciseTemplate) => {
    setState((prev) => ({ ...prev, customExercises: [ex, ...prev.customExercises] }));
  };

  const navItems: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
    { id: 'workout', label: 'Workout', icon: <Dumbbell className="w-5 h-5" /> },
    { id: 'history', label: 'History', icon: <History className="w-5 h-5" /> },
    { id: 'exercises', label: 'Exercises', icon: <BookOpen className="w-5 h-5" /> },
    { id: 'profile', label: 'Profile', icon: <User className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#121212] text-[#ededed] flex flex-col md:flex-row">
      {/* Desktop Sidebar (Supabase Studio style) */}
      <aside className="hidden md:flex md:w-56 md:flex-col md:fixed md:inset-y-0 bg-[#171717] border-r border-[#2e2e2e] px-3 py-4 justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <img src="/icon.svg" alt="Kilo" className="w-7 h-7 rounded-md" />
            <span className="text-sm font-semibold tracking-tight text-[#ededed]">Kilo</span>
          </div>

          <nav className="space-y-0.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] font-medium transition-colors ${
                  tab === item.id
                    ? 'bg-[#232323] text-[#ededed] border border-[#2e2e2e]'
                    : 'text-[#8f8f8f] hover:bg-[#1f1f1f] hover:text-[#ededed] border border-transparent'
                }`}
              >
                <span className={tab === item.id ? 'text-[#3ecf8e]' : 'text-[#707070]'}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        {user ? (
          <button
            onClick={() => setTab('profile')}
            className="w-full p-2 rounded-md bg-[#1c1c1c] hover:bg-[#232323] border border-[#2e2e2e] hover:border-[#3e3e3e] flex items-center gap-2.5 text-left transition-colors"
          >
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName || 'User'}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-full border border-[#2e2e2e] object-cover shrink-0"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-[#006239] border border-[#3ecf8e]/45 text-[#3ecf8e] text-xs font-semibold flex items-center justify-center shrink-0">
                {(user.fullName || user.email || 'U').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-[#ededed] truncate">
                {user.fullName || user.email?.split('@')[0] || 'Account'}
              </div>
              <div className="text-[10px] font-mono text-[#8f8f8f] flex items-center gap-1.5 mt-0.5">
                <span className={`w-1.5 h-1.5 rounded-full ${syncStatus === 'syncing' ? 'bg-amber-400 animate-pulse' : 'bg-[#3ecf8e]'}`} />
                <span className="truncate">{syncStatus === 'syncing' ? 'syncing...' : 'cloud synced'}</span>
              </div>
            </div>
          </button>
        ) : (
          <button
            onClick={handleGoogleLogin}
            className="w-full px-2.5 py-2 rounded-md bg-[#1c1c1c] hover:bg-[#232323] border border-[#2e2e2e] hover:border-[#3e3e3e] text-xs font-medium flex items-center justify-center gap-2 text-[#ededed] transition-colors"
          >
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            <span>Sign in with Google</span>
          </button>
        )}
      </aside>

      {/* Main Content */}
      <main className="flex-1 md:pl-56 pb-20 md:pb-12">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {tab === 'workout' && (
            <RoutinesTab
              folders={state.folders}
              routines={state.routines}
              allExercises={allExercises}
              onStartEmpty={startEmptyWorkout}
              onStartRoutine={startRoutine}
              onCreateRoutine={() => setEditingRoutine({ open: true, routine: null })}
              onEditRoutine={(r) => setEditingRoutine({ open: true, routine: r })}
              onDuplicateRoutine={(r) =>
                setState((prev) => ({
                  ...prev,
                  routines: [
                    { ...r, id: uid('routine'), title: `${r.title} (Copy)`, updatedAt: new Date().toISOString() },
                    ...prev.routines,
                  ],
                }))
              }
              onDeleteRoutine={(id) =>
                setState((prev) => ({ ...prev, routines: prev.routines.filter((r) => r.id !== id) }))
              }
              onCreateFolder={(name) =>
                setState((prev) => ({
                  ...prev,
                  folders: [...prev.folders, { id: uid('folder'), name, sortOrder: prev.folders.length }],
                }))
              }
              onDeleteFolder={(id) =>
                setState((prev) => ({
                  ...prev,
                  folders: prev.folders.filter((f) => f.id !== id),
                  routines: prev.routines.map((r) => (r.folderId === id ? { ...r, folderId: null } : r)),
                }))
              }
            />
          )}

          {tab === 'history' && (
            <HistoryTab
              workouts={state.workouts}
              allExercises={allExercises}
              weightUnit={state.preferences.weightUnit}
              onDeleteWorkout={(id) =>
                setState((prev) => ({ ...prev, workouts: prev.workouts.filter((w) => w.id !== id) }))
              }
            />
          )}

          {tab === 'exercises' && (
            <ExercisesTab
              allExercises={allExercises}
              workouts={state.workouts}
              weightUnit={state.preferences.weightUnit}
              onCreateCustom={addCustomExercise}
            />
          )}

          {tab === 'profile' && (
            <ProfileSettingsTab
              state={state}
              allExercises={allExercises}
              user={user}
              syncStatus={syncStatus}
              onGoogleLogin={handleGoogleLogin}
              onLogout={handleLogout}
              onSyncNow={handleSyncNow}
              onUpdatePrefs={(preferences) => setState((prev) => ({ ...prev, preferences }))}
              onAddMeasurement={(m) => setState((prev) => ({ ...prev, measurements: [m, ...prev.measurements] }))}
              onImportState={(next) => setState(next)}
              onImportHevyResult={(res) =>
                setState((prev) => ({
                  ...prev,
                  workouts: [...res.workouts, ...prev.workouts].sort(
                    (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
                  ),
                  customExercises: [...res.newCustomExercises, ...prev.customExercises],
                  folders: res.generatedFolder ? [res.generatedFolder, ...prev.folders] : prev.folders,
                  routines: [...res.generatedRoutines, ...prev.routines],
                }))
              }
            />
          )}
        </div>
      </main>

      {/* Minimized Active Workout Resume Pill */}
      {state.activeWorkout && workoutMinimized && (
        <button
          onClick={() => setWorkoutMinimized(false)}
          className="fixed bottom-16 md:bottom-6 right-4 left-4 md:left-auto md:w-80 z-30 h-11 px-4 rounded-md bg-[#006239] hover:bg-[#057a49] border border-[#3ecf8e]/50 text-[#ededed] flex items-center justify-between font-medium text-xs transition-colors"
        >
          <span className="flex items-center gap-2 truncate">
            <Play className="w-3.5 h-3.5 text-[#3ecf8e] fill-current shrink-0" />
            <span className="truncate">{state.activeWorkout.title}</span>
          </span>
          <span className="text-[11px] font-mono text-[#3ecf8e] bg-black/25 px-2 py-0.5 rounded shrink-0">Resume</span>
        </button>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-[#171717]/95 backdrop-blur-md border-t border-[#2e2e2e] px-2 py-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-4 gap-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 rounded-md text-[10px] font-medium gap-1 transition-colors ${
                tab === item.id ? 'text-[#3ecf8e]' : 'text-[#707070]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Full-Screen Live Active Workout */}
      {state.activeWorkout && !workoutMinimized && (
        <ActiveWorkoutView
          workout={state.activeWorkout}
          history={state.workouts}
          allExercises={allExercises}
          weightUnit={state.preferences.weightUnit}
          defaultRestSec={state.preferences.defaultRestSec}
          onChange={(updated) => setState((prev) => ({ ...prev, activeWorkout: updated }))}
          onFinish={finishWorkout}
          onDiscard={() => {
            setState((prev) => ({ ...prev, activeWorkout: null }));
            setWorkoutMinimized(false);
          }}
          onMinimize={() => setWorkoutMinimized(true)}
          onCreateCustomExercise={addCustomExercise}
        />
      )}

      {/* Create / Edit Routine Modal */}
      {editingRoutine.open && (
        <RoutineEditorModal
          initialRoutine={editingRoutine.routine}
          folders={state.folders}
          allExercises={allExercises}
          weightUnit={state.preferences.weightUnit}
          defaultRestSec={state.preferences.defaultRestSec}
          onSave={(saved) => {
            setState((prev) => {
              const exists = prev.routines.some((r) => r.id === saved.id);
              return {
                ...prev,
                routines: exists
                  ? prev.routines.map((r) => (r.id === saved.id ? saved : r))
                  : [saved, ...prev.routines],
              };
            });
            setEditingRoutine({ open: false, routine: null });
          }}
          onClose={() => setEditingRoutine({ open: false, routine: null })}
          onCreateCustomExercise={addCustomExercise}
        />
      )}
    </div>
  );
}
