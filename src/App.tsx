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
    <div className="min-h-screen bg-[#0b0d12] text-[#f3f4f6] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 bg-[#10131a] border-r border-white/8 p-4 justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2 pt-1">
            <img src="/icon.svg" alt="Kilo" className="w-9 h-9 rounded-xl shadow-lg shadow-blue-500/25" />
            <div>
              <div className="text-base font-extrabold tracking-tight text-white">Kilo</div>
              <div className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Workout Tracker</div>
            </div>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  tab === item.id
                    ? 'bg-[#1780f5]/15 text-[#3b9eff]'
                    : 'text-gray-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="px-2 py-2 rounded-xl bg-white/[0.03] border border-white/6 text-[11px] text-gray-400">
          {user ? (
            <span className="text-emerald-400 font-semibold">● Cloud Synced</span>
          ) : (
            <span>● Local Mode</span>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 md:pl-60 pb-24 md:pb-10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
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
          className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto md:w-80 z-30 h-12 px-4 rounded-2xl bg-[#1780f5] hover:bg-blue-600 text-white shadow-xl shadow-blue-500/30 flex items-center justify-between font-bold text-sm"
        >
          <span className="flex items-center gap-2 truncate">
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span className="truncate">{state.activeWorkout.title}</span>
          </span>
          <span className="text-xs bg-white/20 px-2 py-0.5 rounded-lg shrink-0">Resume</span>
        </button>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-[#10131a]/95 backdrop-blur-md border-t border-white/8 px-2 py-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-4 gap-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-bold gap-1 ${
                tab === item.id ? 'text-[#3b9eff]' : 'text-gray-500'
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
