import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dumbbell, History, BookOpen, User, Play } from 'lucide-react';
import type { ActiveWorkout, AppState, CompletedWorkout, ExerciseTemplate, Routine } from './types';
import {
  addPendingWorkoutId,
  applyRoutineConflictChoice,
  clearLocalState,
  clearPendingWorkoutIds,
  dedupeById,
  dedupeWorkouts,
  getAllExercises,
  getCloudCache,
  getDefaultState,
  getEmptyState,
  getLatestBodyWeightKg,
  getPendingWorkoutIds,
  getPreviousPerformance,
  getRoutineAdditions,
  loadLocalState,
  loadRawLocalState,
  markCloudCache,
  pullCloudState,
  pushCloudState,
  saveLocalState,
  scopeIdForUser,
  uid,
  wipeCloudWorkoutsAndRoutines,
  type CloudState,
  type RoutineConflict,
  type RoutineConflictChoice,
} from './lib/store';
import { supabase } from './lib/supabase';
import { RoutinesTab } from './components/RoutinesTab';
import { HistoryTab } from './components/HistoryTab';
import { ExercisesTab } from './components/ExercisesTab';
import { ProfileSettingsTab } from './components/ProfileSettingsTab';
import { ActiveWorkoutView } from './components/ActiveWorkoutView';
import { ActiveYogaView } from './components/ActiveYogaView';
import { QuickYogaLogModal } from './components/QuickYogaLogModal';
import { WorkoutSummaryModal } from './components/WorkoutSummaryModal';
import { RoutineEditorModal } from './components/RoutineEditorModal';
import { AuthModal } from './components/AuthModal';
import { SEED_YOGA_FOLDERS, SEED_YOGA_ROUTINES, isYogaSession } from './data/yoga';
import { CATALOG_NAMES } from './data/exerciseCatalogNames';
import { useThemePreference } from './lib/theme';

type Tab = 'workout' | 'history' | 'exercises' | 'profile';

interface RouteState {
  tab: Tab;
  workoutId: string | null;
}

function parseRoute(pathname: string): RouteState {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/history') return { tab: 'history', workoutId: null };
  if (clean.startsWith('/history/')) {
    const id = decodeURIComponent(clean.slice('/history/'.length));
    return { tab: 'history', workoutId: id || null };
  }
  if (clean === '/exercises') return { tab: 'exercises', workoutId: null };
  if (clean === '/profile') return { tab: 'profile', workoutId: null };
  return { tab: 'workout', workoutId: null };
}

function buildPath(tab: Tab, workoutId: string | null = null): string {
  if (tab === 'history' && workoutId) return `/history/${encodeURIComponent(workoutId)}`;
  return `/${tab}`;
}

interface CloudUser {
  id: string;
  email?: string;
  fullName?: string;
  avatarUrl?: string;
}

export default function App() {
  const { preference: themePreference, setPreference: setThemePreference } = useThemePreference();
  const [guestMode, setGuestMode] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('kilo_guest_mode') === '1';
    } catch {
      return false;
    }
  });
  const [state, setState] = useState<AppState>(() => {
    if (!supabase) return loadLocalState();
    try {
      return sessionStorage.getItem('kilo_guest_mode') === '1' ? loadLocalState(true) : getEmptyState();
    } catch {
      return getEmptyState();
    }
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  const cloudSyncedStateRef = useRef<AppState | null>(null);
  const cloudBaselineRef = useRef<CloudState | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(() => !supabase);
  const [route, setRoute] = useState<RouteState>(() => parseRoute(window.location.pathname));
  const tab = route.tab;

  const navigate = (nextTab: Tab, workoutId: string | null = null) => {
    const targetPath = buildPath(nextTab, workoutId);
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    setRoute({ tab: nextTab, workoutId });
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const onPopState = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    // Normalize root "/" to "/workout" unless Supabase OAuth callback params are present
    const hasAuthCallback =
      window.location.hash.includes('access_token') || window.location.search.includes('code=');
    if (window.location.pathname === '/' && !hasAuthCallback) {
      window.history.replaceState(null, '', '/workout');
    }
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const titles: Record<Tab, string> = {
      workout: 'Workout — Kilo',
      history: route.workoutId ? 'Session Detail — Kilo' : 'History — Kilo',
      exercises: 'Exercises — Kilo',
      profile: 'Profile — Kilo',
    };
    document.title = titles[route.tab];
  }, [route]);
  const [workoutMinimized, setWorkoutMinimized] = useState(false);
  const [quickYogaOpen, setQuickYogaOpen] = useState(false);
  const [summaryWorkout, setSummaryWorkout] = useState<CompletedWorkout | null>(null);
  const [editingRoutine, setEditingRoutine] = useState<{
    open: boolean;
    routine: Routine | null;
    defaultType?: 'strength' | 'yoga';
  }>({
    open: false,
    routine: null,
    defaultType: 'strength',
  });
  const [seededExercises, setSeededExercises] = useState<ExerciseTemplate[]>([]);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [user, setUser] = useState<CloudUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'pending' | 'syncing' | 'synced' | 'error'>('idle');
  const [syncError, setSyncError] = useState<string>('');
  const [routineConflict, setRoutineConflict] = useState<RoutineConflict | null>(null);
  const syncTimer = useRef<number | null>(null);
  const hydratingRef = useRef(false);
  const sessionUserRef = useRef<string | null | undefined>(undefined);
  const pushQueueRef = useRef<Promise<void>>(Promise.resolve());
  const syncPausedRef = useRef(false);

  const syncSnapshot = React.useCallback((account: CloudUser, snapshot: AppState, explicit = false) => {
    const run = async () => {
      if (sessionUserRef.current !== account.id || stateRef.current !== snapshot || hydratingRef.current) return;
      if (!explicit && (syncPausedRef.current || cloudSyncedStateRef.current === snapshot)) return;
      const pending = getPendingWorkoutIds();
      const included = new Set(snapshot.workouts.map((workout) => scopeIdForUser(account.id, workout.id)));
      const acknowledged = [...pending].filter((id) => included.has(scopeIdForUser(account.id, id)));
      setSyncStatus('syncing');
      const result = await pushCloudState(account.id, snapshot, account.email, account.fullName, account.avatarUrl, cloudBaselineRef.current);
      if (sessionUserRef.current !== account.id) return;
      setRoutineConflict(result.ok ? null : result.conflict ?? null);
      if (!result.ok && result.conflict) syncPausedRef.current = true;
      if (result.ok) {
        cloudBaselineRef.current = snapshot;
        syncPausedRef.current = false;
        clearPendingWorkoutIds(acknowledged);
        if (stateRef.current === snapshot) {
          cloudSyncedStateRef.current = snapshot;
          if (saveLocalState(snapshot)) markCloudCache(account.id, false);
        }
      }
      if (stateRef.current !== snapshot && (result.ok || !result.conflict)) return;
      setSyncStatus(result.ok ? 'synced' : 'error');
      setSyncError(result.ok ? '' : result.error || 'Sync failed');
    };
    pushQueueRef.current = pushQueueRef.current.then(run, run);
    return pushQueueRef.current;
  }, []);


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
      const name = CATALOG_NAMES[ex.id] ?? ex.name;
      const match = byNorm.get(name.toLowerCase().replace(/[^a-z0-9]/g, ''));
      if (match) {
        return { ...ex, images: match.images, instructions: ex.instructions?.length ? ex.instructions : match.instructions };
      }
      return ex;
    });
    const existingNames = new Set(enrichedBase.map((e) => e.name.toLowerCase()));
    const extra = seededExercises.filter((e) => !existingNames.has(e.name.toLowerCase()));
    return [...enrichedBase, ...extra];
  }, [state.customExercises, seededExercises]);

  // Persist to localStorage + debounced cloud sync if signed in
  useEffect(() => {
    if (hydratingRef.current) return;
    if (supabase && (!authReady || (!user && !guestMode))) return;
    const baseline = cloudBaselineRef.current;
    const needsSync = !baseline || state.folders !== baseline.folders || state.routines !== baseline.routines ||
      state.workouts !== baseline.workouts || state.customExercises !== baseline.customExercises ||
      state.measurements !== baseline.measurements || state.preferences !== baseline.preferences;
    if (user && !needsSync && !syncPausedRef.current) cloudSyncedStateRef.current = state;
    if (!saveLocalState(state, guestMode && Boolean(supabase)) || (user && !markCloudCache(user.id, needsSync, baseline))) {
      setSyncStatus('error');
      setSyncError('Unable to save changes in this browser');
      return;
    }
    if (!user || !needsSync || syncPausedRef.current) return;
    setSyncStatus('pending');
    const timer = window.setTimeout(() => { void syncSnapshot(user, state); }, 600);
    syncTimer.current = timer;
    return () => window.clearTimeout(timer);
  }, [state, user, guestMode, authReady, syncSnapshot]);

  // Warn before accidentally closing/refreshing tab during an active workout/yoga session
  useEffect(() => {
    if (!state.activeWorkout) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [state.activeWorkout]);

  // Listen for Supabase Auth session (Google & Email/Password)
  useEffect(() => {
    if (!supabase) return;
    // Clean up empty OAuth trailing hash (#)
    if (window.location.hash === '#') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    let mounted = true;
    const handleSession = async (session: { user: { id: string; email?: string; user_metadata?: Record<string, string> } } | null) => {
      if (!mounted) return;
      const userId = session?.user.id ?? null;
      if (sessionUserRef.current === userId) return;
      sessionUserRef.current = userId;
      setRoutineConflict(null);
      cloudSyncedStateRef.current = null;
      cloudBaselineRef.current = null;
      syncPausedRef.current = false;
      if (!session?.user) {
        hydratingRef.current = false;
        setUser(null);
        const isGuest = (() => {
          try {
            return sessionStorage.getItem('kilo_guest_mode') === '1';
          } catch {
            return false;
          }
        })();
        if (!isGuest) setState(getEmptyState());
        setSyncStatus('idle');
        setAuthReady(true);
        return;
      }
      try {
        sessionStorage.removeItem('kilo_guest_mode');
      } catch {}
      setGuestMode(false);
      const u: CloudUser = {
        id: session.user.id,
        email: session.user.email,
        fullName: session.user.user_metadata?.full_name || session.user.user_metadata?.name,
        avatarUrl: session.user.user_metadata?.avatar_url,
      };
      hydratingRef.current = true;
      setUser(u);
      setSyncStatus('syncing');
      const pullRes = await pullCloudState(u.id);
      if (!mounted || sessionUserRef.current !== u.id) return;
      const cache = getCloudCache();
      const rawLocal = (!cache || cache.userId === u.id) ? loadRawLocalState() : null;
      const sc = (id: string) => scopeIdForUser(u.id, id);

      if (pullRes.status === 'error') {
        // Offline / network error: keep local cache without pushing
        const offline = rawLocal ?? getEmptyState();
        cloudBaselineRef.current = cache?.baseline ?? (rawLocal && !cache?.dirty ? rawLocal : null);
        syncPausedRef.current = !cloudBaselineRef.current || Boolean(cache?.dirty);
        if (!syncPausedRef.current) cloudSyncedStateRef.current = offline;
        setState(offline);
        setSyncStatus('error');
        setSyncError('Offline or unable to reach cloud');
        hydratingRef.current = false;
        setAuthReady(true);
        return;
      }

      const pendingIds = getPendingWorkoutIds();
      const localChangesPending = cache?.userId === u.id && cache.dirty && rawLocal;
      if (localChangesPending) {
        cloudBaselineRef.current = cache.baseline ?? null;
        syncPausedRef.current = true;
        setState(rawLocal);
        setSyncStatus('error');
        setSyncError('This browser has pending changes. Use Sync Now to retry.');
      } else if (pullRes.isExistingUser) {
        const cloud = pullRes.data;
        const pendingWorkouts = (rawLocal?.workouts || [])
          .filter((workout) => pendingIds.has(workout.id) || pendingIds.has(sc(workout.id)))
          .map((workout) => ({ ...workout, id: sc(workout.id), routineId: workout.routineId ? sc(workout.routineId) : null }));
        const syncedState: AppState = {
          folders: dedupeById(cloud.folders || []),
          routines: dedupeById(cloud.routines || []),
          workouts: dedupeById([...pendingWorkouts, ...(cloud.workouts || [])]).sort(
            (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
          ),
          customExercises: dedupeById(cloud.customExercises || []),
          measurements: dedupeById(cloud.measurements || []),
          activeWorkout: rawLocal?.activeWorkout || null,
          preferences: cloud.preferences ?? rawLocal?.preferences ?? getDefaultState().preferences,
        };
        cloudBaselineRef.current = pendingWorkouts.length
          ? { ...syncedState, workouts: dedupeById(cloud.workouts || []) }
          : syncedState;
        if (!pendingWorkouts.length) cloudSyncedStateRef.current = syncedState;
        setState(syncedState);
        setSyncStatus(pendingWorkouts.length ? 'syncing' : 'synced');
        setSyncError('');
      } else {
        const base = rawLocal ?? getDefaultState();
        setState({
          ...base,
          folders: dedupeById(base.folders.map((folder) => ({ ...folder, id: sc(folder.id) }))),
          routines: dedupeById(base.routines.map((routine) => ({
            ...routine, id: sc(routine.id), folderId: routine.folderId ? sc(routine.folderId) : null,
          }))),
          workouts: dedupeById(base.workouts.map((workout) => ({
            ...workout, id: sc(workout.id), routineId: workout.routineId ? sc(workout.routineId) : null,
          }))),
        });
      }
      hydratingRef.current = false;
      setAuthReady(true);
    };

    let authTimer: number | undefined;
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED') return;
      window.clearTimeout(authTimer);
      authTimer = window.setTimeout(() => { void handleSession(session); }, 0);
    });
    return () => {
      mounted = false;
      window.clearTimeout(authTimer);
      sub.subscription.unsubscribe();
    };
  }, []);

  // Auto-refresh from Supabase when returning to the PWA / browser tab
  useEffect(() => {
    if (!user || !supabase) return;
    let active = true;
    let pulling = false;
    const onVisible = async () => {
      if (document.visibilityState !== 'visible' || hydratingRef.current || pulling) return;
      const localSnapshot = stateRef.current;
      if (localSnapshot !== cloudSyncedStateRef.current || getPendingWorkoutIds().size) return;
      pulling = true;
      const pullRes = await pullCloudState(user.id);
      pulling = false;
      if (!active || sessionUserRef.current !== user.id || stateRef.current !== localSnapshot) return;
      if (pullRes.status !== 'ok' || !pullRes.isExistingUser) return;
      const cloud = pullRes.data;
      const next: AppState = {
        folders: dedupeById(cloud.folders || []),
        routines: dedupeById(cloud.routines || []),
        workouts: dedupeById(cloud.workouts || []),
        customExercises: dedupeById(cloud.customExercises || []),
        measurements: dedupeById(cloud.measurements || []),
        activeWorkout: localSnapshot.activeWorkout,
        preferences: cloud.preferences ?? localSnapshot.preferences,
      };
      cloudBaselineRef.current = next;
      cloudSyncedStateRef.current = next;
      setSyncStatus('synced');
      setSyncError('');
      setState((prev) => prev === localSnapshot ? next : prev);
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [user]);

  const handleGoogleLogin = async () => {
    if (!supabase) return;
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
  };

  const handleContinueAsGuest = () => {
    try {
      sessionStorage.setItem('kilo_guest_mode', '1');
    } catch {}
    setGuestMode(true);
    setState(loadLocalState(true));
  };

  const handleLogout = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    try {
      sessionStorage.removeItem('kilo_guest_mode');
    } catch {}
    setGuestMode(false);
    if (!getCloudCache()?.dirty) clearLocalState();
    setState(getEmptyState());
    setUser(null);
    setSyncStatus('idle');
    setSyncError('');
  };

  const handleSyncNow = async () => {
    if (!user || routineConflict) return;
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    await syncSnapshot(user, state, true);
  };

  const resolveRoutineConflict = (choice: RoutineConflictChoice) => {
    if (!user || !routineConflict || syncStatus === 'syncing') return;
    const local = state.routines.find((routine) => scopeIdForUser(user.id, routine.id) === routineConflict.id) ?? null;
    if (local !== routineConflict.local) {
      setRoutineConflict({ ...routineConflict, local });
      setSyncError('The local routine changed. Review the updated versions before choosing.');
      return;
    }

    const resolved = applyRoutineConflictChoice(user.id, state, cloudBaselineRef.current, routineConflict, choice);
    if (!saveLocalState(resolved.state) || !markCloudCache(user.id, true, resolved.baseline)) {
      setSyncError('Unable to save the resolution in this browser. Your local version is still open.');
      return;
    }
    cloudBaselineRef.current = resolved.baseline;
    cloudSyncedStateRef.current = null;
    syncPausedRef.current = false;
    setRoutineConflict(null);
    setSyncError('');
    setSyncStatus('pending');
    setState(resolved.state);
  };

  const handleResetRoutinesAndHistory = async (): Promise<{ ok: boolean; error?: string }> => {
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    hydratingRef.current = true;
    try {
      if (user && supabase) {
        await pushQueueRef.current;
        setSyncStatus('syncing');
        const res = await wipeCloudWorkoutsAndRoutines(user.id);
        if (!res.ok) {
          setSyncStatus('error');
          setSyncError(res.error || 'Reset failed');
          return res;
        }
      }
      setState((prev) => {
        const cleaned: AppState = {
          ...prev,
          folders: [],
          routines: [],
          workouts: [],
          customExercises: [],
          activeWorkout: null,
        };
        saveLocalState(cleaned);
        return cleaned;
      });
      setRoutineConflict(null);
      setSyncStatus(user ? 'synced' : 'idle');
      setSyncError('');
      return { ok: true };
    } finally {
      hydratingRef.current = false;
    }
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
    const yoga = isYogaSession(routine);
    const active: ActiveWorkout = {
      id: uid(yoga ? 'yoga' : 'workout'),
      routineId: routine.id,
      title: routine.title,
      notes: routine.notes || '',
      sessionType: yoga ? 'yoga' : 'strength',
      yogaStyle: routine.yogaStyle,
      startedAt: new Date().toISOString(),
      exercises: routine.exercises.map((re) => {
        const prevPerf = yoga ? [] : getPreviousPerformance(state.workouts, re.exerciseTemplateId);
        return {
          id: uid('aex'),
          exerciseTemplateId: re.exerciseTemplateId,
          notes: re.notes,
          restSeconds: re.restSeconds,
          supersetId: re.supersetId,
          holdSeconds: re.holdSeconds,
          bothSides: re.bothSides,
          sets: re.sets.map((s, idx) => ({
            id: uid('set'),
            type: s.type,
            weight: s.weight !== '' ? s.weight : prevPerf[idx]?.weight ?? '',
            reps: s.reps !== '' ? s.reps : prevPerf[idx]?.reps ?? '',
            durationSec: s.durationSec ?? re.holdSeconds,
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

  const handleLoadStarterYoga = () => {
    setState((prev) => {
      const sc = (id: string) => (user ? scopeIdForUser(user.id, id) : id);
      const nextFolders = dedupeById([
        ...prev.folders,
        ...SEED_YOGA_FOLDERS.map((f) => ({ ...f, id: sc(f.id) })),
      ]);
      const nextRoutines = dedupeById([
        ...prev.routines,
        ...SEED_YOGA_ROUTINES.map((r) => ({
          ...r,
          id: sc(r.id),
          folderId: r.folderId ? sc(r.folderId) : null,
        })),
      ]);
      return { ...prev, folders: nextFolders, routines: nextRoutines };
    });
  };

  const finishWorkout = (completed: CompletedWorkout, updateRoutine: boolean) => {
    addPendingWorkoutId(completed.id);
    setState((prev) => {
      let nextRoutines = prev.routines;
      if (updateRoutine && completed.routineId) {
        nextRoutines = prev.routines.map((r) => {
          if (r.id !== completed.routineId) return r;
          const additions = getRoutineAdditions(r, completed.exercises);
          if (!additions.length) return r;
          return {
            ...r,
            updatedAt: new Date().toISOString(),
            exercises: [
              ...r.exercises,
              ...additions.map((ex) => ({
                  id: ex.id,
                  exerciseTemplateId: ex.exerciseTemplateId,
                  notes: ex.notes,
                  restSeconds: ex.restSeconds,
                  supersetId: ex.supersetId,
                  holdSeconds: ex.holdSeconds,
                  bothSides: ex.bothSides,
                  sets: ex.sets.filter((s) => s.completed).map((s) => ({
                    id: s.id,
                    type: s.type,
                    weight: s.weight,
                    reps: s.reps,
                    rpe: s.rpe,
                    durationSec: s.durationSec,
                  })),
                })),
            ],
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
    setSummaryWorkout(completed);
    navigate('history');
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

  // Auth Gate: require login before showing any routines, presets, or workout data
  if (supabase && !authReady) {
    return (
      <div className="min-h-screen bg-[var(--kilo-canvas)] text-[var(--kilo-text)] flex flex-col items-center justify-center gap-3">
        <img src="/icon.svg" alt="Kilo" className="w-9 h-9 rounded-md" />
        <div className="text-xs font-mono text-[var(--kilo-dim)] animate-pulse">Loading Kilo...</div>
      </div>
    );
  }

  if (supabase && !user && !guestMode) {
    return (
      <AuthModal
        fullPage
        onClose={() => {}}
        onGoogleLogin={handleGoogleLogin}
        onContinueAsGuest={handleContinueAsGuest}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[var(--kilo-canvas)] text-[var(--kilo-text)] flex flex-col md:flex-row">
      {/* Desktop Sidebar (Supabase Studio style) */}
      <aside className="hidden md:flex md:w-56 md:flex-col md:fixed md:inset-y-0 bg-[var(--kilo-surface)] border-r border-[var(--kilo-line)] px-3 py-4 justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <img src="/icon.svg" alt="Kilo" className="w-7 h-7 rounded-md" />
            <span className="text-sm font-semibold tracking-tight text-[var(--kilo-text)]">Kilo</span>
          </div>

          <nav className="space-y-0.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] font-medium transition-colors ${
                  tab === item.id
                    ? 'bg-[var(--kilo-field)] text-[var(--kilo-text)] border border-[var(--kilo-line)]'
                    : 'text-[var(--kilo-muted)] hover:bg-[var(--kilo-field)] hover:text-[var(--kilo-text)] border border-transparent'
                }`}
              >
                <span className={tab === item.id ? 'text-[var(--kilo-accent)]' : 'text-[var(--kilo-dim)]'}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        {user ? (
          <button
            onClick={() => navigate('profile')}
            className="w-full p-2 rounded-md bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-line)] hover:border-[var(--kilo-outline-hover)] flex items-center gap-2.5 text-left transition-colors"
          >
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName || 'User'}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-full border border-[var(--kilo-line)] object-cover shrink-0"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-[var(--kilo-accent-fill)] border border-[var(--kilo-accent)]/45 text-[var(--kilo-accent)] text-xs font-semibold flex items-center justify-center shrink-0">
                {(user.fullName || user.email || 'U').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-[var(--kilo-text)] truncate">
                {user.fullName || user.email?.split('@')[0] || 'Account'}
              </div>
              <div className="text-[10px] font-mono text-[var(--kilo-muted)] flex items-center gap-1.5 mt-0.5">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    syncStatus === 'error'
                      ? 'bg-red-500'
                      : syncStatus === 'syncing' || syncStatus === 'pending'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-[var(--kilo-accent)]'
                  }`}
                />
                <span className="truncate">
                  {routineConflict ? 'review routine conflict' : syncStatus === 'error' ? 'sync error' : syncStatus === 'pending' ? 'sync pending' : syncStatus === 'syncing' ? 'syncing…' : syncStatus === 'synced' ? 'cloud synced' : 'connected'}
                </span>
              </div>
            </div>
          </button>
        ) : (
          <button
            onClick={() => setShowAuthModal(true)}
            className="w-full px-2.5 py-2 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 text-xs font-medium flex items-center justify-center gap-2 text-[var(--kilo-text)] transition-colors"
          >
            <span>Sign In / Sign Up</span>
          </button>
        )}
      </aside>

      {/* Main Content */}
      <main className="flex-1 md:pl-56 pt-[env(safe-area-inset-top)] pb-20 md:pb-12 overflow-x-hidden">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {tab === 'workout' && (
            <RoutinesTab
              folders={state.folders}
              routines={state.routines}
              allExercises={allExercises}
              onStartEmpty={startEmptyWorkout}
              onQuickLogYoga={() => setQuickYogaOpen(true)}
              onLoadStarterYoga={handleLoadStarterYoga}
              onStartRoutine={startRoutine}
              onCreateRoutine={(defaultType) =>
                setEditingRoutine({ open: true, routine: null, defaultType: defaultType || 'strength' })
              }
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
              onDeleteRoutine={(id) => {
                setState((prev) => ({ ...prev, routines: prev.routines.filter((r) => r.id !== id) }));
              }}
              onCreateFolder={(name) =>
                setState((prev) => ({
                  ...prev,
                  folders: [...prev.folders, { id: uid('folder'), name, sortOrder: prev.folders.length }],
                }))
              }
              onDeleteFolder={(id) => {
                setState((prev) => ({
                  ...prev,
                  folders: prev.folders.filter((f) => f.id !== id),
                  routines: prev.routines.map((r) => (r.folderId === id ? { ...r, folderId: null, updatedAt: new Date().toISOString() } : r)),
                }));
              }}
            />
          )}

          {tab === 'history' && (
            <HistoryTab
              workouts={state.workouts}
              allExercises={allExercises}
              weightUnit={state.preferences.weightUnit}
              bodyWeightKg={getLatestBodyWeightKg(state.measurements)}
              selectedWorkoutId={route.workoutId}
              onSelectWorkout={(id) => navigate('history', id)}
              onOpenSummary={(w) => setSummaryWorkout(w)}
              onDeleteWorkout={(id) => {
                setState((prev) => ({ ...prev, workouts: prev.workouts.filter((w) => w.id !== id) }));
              }}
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
              themePreference={themePreference}
              onThemeChange={setThemePreference}
              state={state}
              allExercises={allExercises}
              user={user}
              syncStatus={syncStatus}
              syncError={syncError}
              routineConflict={routineConflict}
              onResolveRoutineConflict={resolveRoutineConflict}
              onOpenAuth={() => setShowAuthModal(true)}
              onGoogleLogin={handleGoogleLogin}
              onLogout={handleLogout}
              onSyncNow={handleSyncNow}
              onResetRoutinesAndHistory={handleResetRoutinesAndHistory}
              onUpdatePrefs={(preferences) => setState((prev) => ({ ...prev, preferences }))}
              onAddMeasurement={(m) => setState((prev) => ({ ...prev, measurements: [m, ...prev.measurements] }))}
              onImportState={(next) => setState(next)}
              onImportHevyResult={(res) => {
                setState((prev) => {
                  const importedWorkouts = user
                    ? res.workouts.map((w) => ({ ...w, id: scopeIdForUser(user.id, w.id) }))
                    : res.workouts;
                  const { unique: mergedWorkouts } = dedupeWorkouts(
                    [...importedWorkouts, ...prev.workouts].sort(
                      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
                    )
                  );
                  const next: AppState = {
                    ...prev,
                    workouts: mergedWorkouts,
                    customExercises: dedupeById([...res.newCustomExercises, ...prev.customExercises]),
                    folders: dedupeById(res.generatedFolder ? [res.generatedFolder, ...prev.folders] : prev.folders),
                    routines: dedupeById([...res.generatedRoutines, ...prev.routines]),
                  };
                  return next;
                });
              }}
            />
          )}
        </div>
      </main>

      {/* Minimized Active Workout Resume Pill */}
      {state.activeWorkout && workoutMinimized && (
        <button
          onClick={() => setWorkoutMinimized(false)}
          className="fixed bottom-16 md:bottom-6 right-4 left-4 md:left-auto md:w-80 z-30 h-11 px-4 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/50 text-[var(--kilo-text)] flex items-center justify-between font-medium text-xs transition-colors"
        >
          <span className="flex items-center gap-2 truncate">
            <Play className="w-3.5 h-3.5 text-[var(--kilo-accent)] fill-current shrink-0" />
            <span className="truncate">{state.activeWorkout.title}</span>
          </span>
          <span className="text-[11px] font-mono text-[var(--kilo-accent)] bg-black/25 px-2 py-0.5 rounded shrink-0">Resume</span>
        </button>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-[var(--kilo-surface)]/95 backdrop-blur-md border-t border-[var(--kilo-line)] px-2 py-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-4 gap-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 rounded-md text-[10px] font-medium gap-1 transition-colors ${
                tab === item.id ? 'text-[var(--kilo-accent)]' : 'text-[var(--kilo-dim)]'
              }`}
            >
              {item.id === 'profile' && user ? (
                user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.fullName || 'Profile'}
                    referrerPolicy="no-referrer"
                    className={`w-5 h-5 rounded-full object-cover border ${
                      tab === 'profile' ? 'border-[var(--kilo-accent)] ring-1 ring-[var(--kilo-accent)]/50' : 'border-[var(--kilo-outline-hover)]'
                    }`}
                  />
                ) : (
                  <div
                    className={`w-5 h-5 rounded-full bg-[var(--kilo-accent-fill)] text-[var(--kilo-accent)] text-[10px] font-semibold flex items-center justify-center border ${
                      tab === 'profile' ? 'border-[var(--kilo-accent)] ring-1 ring-[var(--kilo-accent)]/50' : 'border-[var(--kilo-accent)]/40'
                    }`}
                  >
                    {(user.fullName || user.email || 'U').charAt(0).toUpperCase()}
                  </div>
                )
              ) : (
                item.icon
              )}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Full-Screen Live Active Workout or Guided Yoga Flow */}
      {state.activeWorkout && !workoutMinimized && (
        isYogaSession(state.activeWorkout) ? (
          <ActiveYogaView
            workout={state.activeWorkout}
            allExercises={allExercises}
            onFinish={(completed) => finishWorkout(completed, false)}
            onDiscard={() => {
              setState((prev) => ({ ...prev, activeWorkout: null }));
              setWorkoutMinimized(false);
            }}
            onMinimize={() => setWorkoutMinimized(true)}
          />
        ) : (
          <ActiveWorkoutView
            workout={state.activeWorkout}
            routine={state.routines.find((routine) => routine.id === state.activeWorkout?.routineId)}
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
        )
      )}

      {/* Quick Studio Yoga Log Modal */}
      {quickYogaOpen && (
        <QuickYogaLogModal
          onSave={(completed) => {
            setQuickYogaOpen(false);
            finishWorkout(completed, false);
          }}
          onClose={() => setQuickYogaOpen(false)}
        />
      )}

      {/* Create / Edit Routine Modal */}
      {editingRoutine.open && (
        <RoutineEditorModal
          initialRoutine={editingRoutine.routine}
          defaultSessionType={editingRoutine.defaultType}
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
      {/* Post-Workout Celebration & Summary Card Modal */}
      {summaryWorkout && (
        <WorkoutSummaryModal
          workout={summaryWorkout}
          allWorkouts={state.workouts}
          allExercises={allExercises}
          weightUnit={state.preferences.weightUnit}
          bodyWeightKg={getLatestBodyWeightKg(state.measurements)}
          onClose={() => setSummaryWorkout(null)}
        />
      )}

      {/* Email / Password & Google Auth Modal */}
      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onGoogleLogin={handleGoogleLogin}
        />
      )}
    </div>
  );
}
