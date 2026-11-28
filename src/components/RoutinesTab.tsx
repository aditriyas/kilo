import React, { useMemo, useState } from 'react';
import { FolderPlus, Play, Plus, Edit3, Trash2, Copy, FolderOpen, Zap } from 'lucide-react';
import type { ExerciseTemplate, Routine, RoutineFolder } from '../types';

interface Props {
  folders: RoutineFolder[];
  routines: Routine[];
  allExercises: ExerciseTemplate[];
  onStartEmpty: () => void;
  onStartRoutine: (routine: Routine) => void;
  onCreateRoutine: () => void;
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
  const exMap = useMemo(() => new Map(allExercises.map((e) => [e.id, e.name])), [allExercises]);

  const unfoldered = routines.filter((r) => !r.folderId || !folders.some((f) => f.id === r.folderId));

  const renderCard = (r: Routine) => {
    const preview = r.exercises
      .map((e) => exMap.get(e.exerciseTemplateId) || e.exerciseTemplateId)
      .slice(0, 4)
      .join(', ');
    const extra = r.exercises.length > 4 ? ` +${r.exercises.length - 4} more` : '';

    return (
      <div
        key={r.id}
        className="rounded-2xl bg-[#12151d] border border-white/8 hover:border-white/15 p-4 flex flex-col justify-between gap-3.5 transition-all"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-base font-bold text-white leading-snug">{r.title}</h3>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => onEditRoutine(r)}
                title="Edit routine"
                className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10"
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                onClick={() => onDuplicateRoutine(r)}
                title="Duplicate routine"
                className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10"
              >
                <Copy className="w-4 h-4" />
              </button>
              <button
                onClick={() => onDeleteRoutine(r.id)}
                title="Delete routine"
                className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          <p className="text-xs text-gray-400 mt-1.5 line-clamp-2">
            {preview || 'No exercises added yet'}
            {extra}
          </p>
        </div>

        <button
          onClick={() => onStartRoutine(r)}
          className="w-full h-10 rounded-xl bg-[#1780f5] hover:bg-blue-600 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md shadow-blue-500/20 transition-all active:scale-[0.98]"
        >
          <Play className="w-4 h-4 fill-current" /> Start Routine
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Quick Start Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">Workout</h1>
          <p className="text-xs text-gray-400 mt-0.5">Start a live routine or build your training split.</p>
        </div>
        <button
          onClick={onStartEmpty}
          className="h-11 px-5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
        >
          <Zap className="w-4 h-4 text-[#1780f5]" /> Start Empty Workout
        </button>
      </div>

      {/* Routines Toolbar */}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400">My Routines ({routines.length})</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setNewFolderOpen((v) => !v)}
            className="h-9 px-3 rounded-xl bg-white/6 hover:bg-white/12 text-xs font-semibold text-gray-200 flex items-center gap-1.5"
          >
            <FolderPlus className="w-3.5 h-3.5" /> New Folder
          </button>
          <button
            onClick={onCreateRoutine}
            className="h-9 px-3.5 rounded-xl bg-[#1780f5]/15 hover:bg-[#1780f5]/25 border border-[#1780f5]/35 text-xs font-bold text-[#3b9eff] flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> New Routine
          </button>
        </div>
      </div>

      {newFolderOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!folderName.trim()) return;
            onCreateFolder(folderName.trim());
            setFolderName('');
            setNewFolderOpen(false);
          }}
          className="flex gap-2 p-3 rounded-2xl bg-[#12151d] border border-white/10"
        >
          <input
            type="text"
            autoFocus
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            placeholder="Folder name (e.g. Upper / Lower Split)"
            className="flex-1 h-9 px-3 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-white outline-none focus:border-[#1780f5]"
          />
          <button type="submit" className="px-4 h-9 rounded-xl bg-[#1780f5] text-white text-xs font-bold">
            Create
          </button>
        </form>
      )}

      {/* Folders */}
      {folders.map((folder) => {
        const list = routines.filter((r) => r.folderId === folder.id);
        return (
          <div key={folder.id} className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-gray-200">
                <FolderOpen className="w-4 h-4 text-[#1780f5]" />
                <span>{folder.name}</span>
                <span className="text-xs text-gray-500">({list.length})</span>
              </div>
              <button
                onClick={() => onDeleteFolder(folder.id)}
                className="text-xs text-gray-600 hover:text-red-400"
              >
                Delete folder
              </button>
            </div>
            {list.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 p-5 text-center text-xs text-gray-500">
                No routines in this folder yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">{list.map(renderCard)}</div>
            )}
          </div>
        );
      })}

      {/* Unfoldered Routines */}
      {unfoldered.length > 0 && (
        <div className="space-y-3">
          {folders.length > 0 && (
            <div className="text-xs font-bold uppercase tracking-wider text-gray-500">Other Routines</div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">{unfoldered.map(renderCard)}</div>
        </div>
      )}
    </div>
  );
};
