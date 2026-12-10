import React, { useMemo, useState } from 'react';
import { FolderPlus, Play, Plus, Edit3, Trash2, Copy, Folder, Zap, Sparkles, Clock, ChevronDown, ChevronRight } from 'lucide-react';
import type { ExerciseTemplate, Routine, RoutineFolder } from '../types';
import { getRoutineYogaDurationSec, isYogaSession } from '../data/yoga';

interface Props {
  folders: RoutineFolder[];
  routines: Routine[];
  allExercises: ExerciseTemplate[];
  onStartEmpty: () => void;
  onQuickLogYoga: () => void;
  onLoadStarterYoga: () => void;
  onStartRoutine: (routine: Routine) => void;
  onCreateRoutine: (defaultType?: 'strength' | 'yoga') => void;
  onEditRoutine: (routine: Routine) => void;
  onDuplicateRoutine: (routine: Routine) => void;
  onDeleteRoutine: (id: string) => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (id: string) => void;
}

export const RoutinesTab: React.FC<Props> = ({
  folders,
  routines,
  allExercises,
  onStartEmpty,
  onQuickLogYoga,
  onLoadStarterYoga,
  onStartRoutine,
  onCreateRoutine,
  onEditRoutine,
  onDuplicateRoutine,
  onDeleteRoutine,
  onCreateFolder,
  onDeleteFolder,
}) => {
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [activityFilter, setActivityFilter] = useState<'all' | 'strength' | 'yoga'>('all');
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem('kilo_collapsed_folders_v1');
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch {
      return new Set();
    }
  });

  const toggleFolder = (id: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem('kilo_collapsed_folders_v1', JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
  };
  const exMap = useMemo(() => new Map(allExercises.map((e) => [e.id, e.name])), [allExercises]);

  const hasAnyYoga = useMemo(() => routines.some((r) => isYogaSession(r)), [routines]);

  const visibleRoutines = useMemo(() => {
    if (activityFilter === 'all') return routines;
    return routines.filter((r) => (activityFilter === 'yoga' ? isYogaSession(r) : !isYogaSession(r)));
  }, [routines, activityFilter]);

  const visibleFolders = useMemo(() => {
    if (activityFilter === 'all') return folders;
    return folders.filter((f) => visibleRoutines.some((r) => r.folderId === f.id));
  }, [folders, visibleRoutines, activityFilter]);

  const unfoldered = visibleRoutines.filter(
    (r) => !r.folderId || !folders.some((f) => f.id === r.folderId)
  );

  const renderCard = (r: Routine) => {
    const yoga = isYogaSession(r);
    const yogaMin = yoga ? Math.max(1, Math.round(getRoutineYogaDurationSec(r) / 60)) : 0;
    const preview = r.exercises
      .map((e) => exMap.get(e.exerciseTemplateId) || e.exerciseTemplateId)
      .slice(0, 4)
      .join(', ');
    const extra = r.exercises.length > 4 ? ` +${r.exercises.length - 4}` : '';

    return (
      <div
        key={r.id}
        className="rounded-lg bg-[var(--kilo-workout-card)] border border-[var(--kilo-workout-line)] hover:border-[var(--kilo-workout-outline)] p-4 flex flex-col justify-between gap-4 transition-colors"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-sm font-semibold text-[var(--kilo-text)] leading-snug">{r.title}</h3>
                {yoga && (
                  <span className="px-1.5 py-0.5 rounded bg-[var(--kilo-accent-fill)]/35 border border-[var(--kilo-accent)]/35 text-[10px] font-mono text-[var(--kilo-accent)] uppercase">
                    {r.yogaStyle || 'Yoga'}
                  </span>
                )}
              </div>
              {yoga && (
                <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--kilo-dim)] mt-1">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[var(--kilo-accent)]" /> ~{yogaMin} min
                  </span>
                  <span>·</span>
                  <span>{r.exercises.length} poses</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                onClick={() => onEditRoutine(r)}
                title="Edit routine"
                className="p-1.5 rounded-md text-[var(--kilo-dim)] hover:text-[var(--kilo-text)] hover:bg-[var(--kilo-line-subtle)] transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onDuplicateRoutine(r)}
                title="Duplicate routine"
                className="p-1.5 rounded-md text-[var(--kilo-dim)] hover:text-[var(--kilo-text)] hover:bg-[var(--kilo-line-subtle)] transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onDeleteRoutine(r.id)}
                title="Delete routine"
                className="p-1.5 rounded-md text-[var(--kilo-dim)] hover:text-[var(--kilo-danger)] hover:bg-red-500/10 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <p className="text-xs text-[var(--kilo-muted)] mt-1.5 line-clamp-2 leading-relaxed">
            {preview || (yoga ? 'No poses added yet' : 'No exercises added yet')}
            {extra && <span className="text-[var(--kilo-dim)] font-mono">{extra}</span>}
          </p>
        </div>

        <button
          onClick={() => onStartRoutine(r)}
          className="w-full h-9 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 text-[var(--kilo-text)] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors active:scale-[0.99]"
        >
          {yoga ? (
            <>
              <Sparkles className="w-3.5 h-3.5 text-[var(--kilo-accent)]" /> Start Yoga Flow
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 text-[var(--kilo-accent)] fill-current" /> Start Routine
            </>
          )}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-[var(--kilo-line)]">
        <div>
          <h1 className="text-xl font-semibold text-[var(--kilo-text)] tracking-tight">Workout & Yoga</h1>
          <p className="text-xs text-[var(--kilo-muted)] mt-1">Start a strength routine, guided yoga flow, or quick session log.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onQuickLogYoga}
            className="h-9 px-3 rounded-md bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-line)] hover:border-[var(--kilo-accent)]/40 text-[var(--kilo-text)] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--kilo-accent)]" /> Quick Log Yoga
          </button>
          <button
            onClick={onStartEmpty}
            className="h-9 px-3 rounded-md bg-[var(--kilo-field)] hover:bg-[var(--kilo-field-hover)] border border-[var(--kilo-line-strong)] text-[var(--kilo-text)] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <Zap className="w-3.5 h-3.5 text-[var(--kilo-accent)]" /> Empty Workout
          </button>
        </div>
      </div>

      {/* Activity Filter + Routines Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-0.5 rounded-md bg-[var(--kilo-surface)] border border-[var(--kilo-line)]">
          {(['all', 'strength', 'yoga'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setActivityFilter(f)}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                activityFilter === f
                  ? 'bg-[var(--kilo-line-subtle)] text-[var(--kilo-text)]'
                  : 'text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]'
              }`}
            >
              {f === 'all' ? `All (${routines.length})` : f === 'strength' ? 'Strength' : 'Yoga & Mobility'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setNewFolderOpen((v) => !v)}
            className="h-8 px-2.5 rounded-md bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-line)] text-xs font-medium text-[var(--kilo-secondary-alt)] hover:text-[var(--kilo-text)] flex items-center gap-1.5 transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" /> Folder
          </button>
          <button
            onClick={() => onCreateRoutine(activityFilter === 'yoga' ? 'yoga' : 'strength')}
            className="h-8 px-3 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 text-xs font-medium text-[var(--kilo-text)] flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--kilo-accent)]" />
            {activityFilter === 'yoga' ? 'New Yoga Flow' : 'New Routine'}
          </button>
        </div>
      </div>

      {/* 1-click Starter Yoga Flows Banner (for existing users who don't have Yoga flows yet) */}
      {!hasAnyYoga && activityFilter !== 'strength' && (
        <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-[var(--kilo-accent)] shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-[var(--kilo-text)]">Starter Yoga & Mobility Flows Available</div>
              <p className="text-[11px] text-[var(--kilo-muted)] mt-0.5">
                Load 4 guided sequences: Morning Mobility, Post-Lift Recovery, Full Body Vinyasa, and Evening Yin.
              </p>
            </div>
          </div>
          <button
            onClick={onLoadStarterYoga}
            className="h-8 px-3 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 text-xs font-medium text-[var(--kilo-text)] shrink-0"
          >
            + Load 4 Yoga Flows
          </button>
        </div>
      )}

      {newFolderOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!folderName.trim()) return;
            onCreateFolder(folderName.trim());
            setFolderName('');
            setNewFolderOpen(false);
          }}
          className="flex gap-2 p-2.5 rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)]"
        >
          <input
            type="text"
            autoFocus
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            placeholder="Folder name (e.g. Upper / Lower Split or Yoga)"
            className="flex-1 h-8 px-2.5 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-xs text-[var(--kilo-text)] placeholder-[var(--kilo-placeholder)] outline-none focus:border-[var(--kilo-accent)]"
          />
          <button
            type="submit"
            className="px-3 h-8 rounded-md bg-[var(--kilo-accent-fill)] border border-[var(--kilo-accent)]/45 text-[var(--kilo-text)] text-xs font-medium"
          >
            Create
          </button>
        </form>
      )}

      {/* Folders */}
      {visibleFolders.map((folder) => {
        const list = visibleRoutines.filter((r) => r.folderId === folder.id);
        const isCollapsed = collapsedFolders.has(folder.id);
        return (
          <div key={folder.id} className="space-y-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => toggleFolder(folder.id)}
                className="flex items-center gap-1.5 text-xs font-medium text-[var(--kilo-secondary)] hover:text-[var(--kilo-text)] transition-colors"
              >
                {isCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--kilo-dim)]" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--kilo-dim)]" />
                )}
                <Folder className="w-3.5 h-3.5 text-[var(--kilo-accent)]" />
                <span>{folder.name}</span>
                <span className="text-[11px] font-mono text-[var(--kilo-dim)]">({list.length})</span>
              </button>
              <button
                onClick={() => onDeleteFolder(folder.id)}
                className="text-[11px] text-[var(--kilo-placeholder)] hover:text-[var(--kilo-danger)] transition-colors"
              >
                Delete folder
              </button>
            </div>
            {!isCollapsed && (
              list.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[var(--kilo-line)] p-5 text-center text-xs text-[var(--kilo-dim)]">
                  No routines in this folder yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{list.map(renderCard)}</div>
              )
            )}
          </div>
        );
      })}

      {/* Unfoldered Routines */}
      {unfoldered.length > 0 && (
        <div className="space-y-3">
          {visibleFolders.length > 0 && (
            <div className="text-xs font-medium uppercase tracking-wider text-[var(--kilo-dim)]">Other Routines</div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{unfoldered.map(renderCard)}</div>
        </div>
      )}
    </div>
  );
};
