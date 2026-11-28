import React, { useMemo, useState } from 'react';
import { FolderPlus, Play, Plus, Edit3, Trash2, Copy, Folder, Zap } from 'lucide-react';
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
    const extra = r.exercises.length > 4 ? ` +${r.exercises.length - 4}` : '';

    return (
      <div
        key={r.id}
        className="rounded-lg bg-[#1c1c1c] border border-[#2e2e2e] hover:border-[#3e3e3e] p-4 flex flex-col justify-between gap-4 transition-colors"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#ededed] leading-snug">{r.title}</h3>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                onClick={() => onEditRoutine(r)}
                title="Edit routine"
                className="p-1.5 rounded-md text-[#707070] hover:text-[#ededed] hover:bg-[#262626] transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onDuplicateRoutine(r)}
                title="Duplicate routine"
                className="p-1.5 rounded-md text-[#707070] hover:text-[#ededed] hover:bg-[#262626] transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onDeleteRoutine(r.id)}
                title="Delete routine"
                className="p-1.5 rounded-md text-[#707070] hover:text-red-400 hover:bg-red-500/10 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <p className="text-xs text-[#8f8f8f] mt-1.5 line-clamp-2 leading-relaxed">
            {preview || 'No exercises added yet'}
            {extra && <span className="text-[#707070] font-mono">{extra}</span>}
          </p>
        </div>

        <button
          onClick={() => onStartRoutine(r)}
          className="w-full h-9 rounded-md bg-[#006239] hover:bg-[#057a49] border border-[#3ecf8e]/45 text-[#ededed] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors active:scale-[0.99]"
        >
          <Play className="w-3.5 h-3.5 text-[#3ecf8e] fill-current" /> Start Routine
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-[#2e2e2e]">
        <div>
          <h1 className="text-xl font-semibold text-[#ededed] tracking-tight">Workout</h1>
          <p className="text-xs text-[#8f8f8f] mt-1">Start a live routine or organize your training splits.</p>
        </div>
        <button
          onClick={onStartEmpty}
          className="h-9 px-3.5 rounded-md bg-[#232323] hover:bg-[#2a2a2a] border border-[#363636] text-[#ededed] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
        >
          <Zap className="w-3.5 h-3.5 text-[#3ecf8e]" /> Empty Workout
        </button>
      </div>

      {/* Routines Toolbar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-medium uppercase tracking-wider text-[#8f8f8f]">Routines</h2>
          <span className="text-[11px] font-mono text-[#707070] bg-[#1c1c1c] border border-[#2e2e2e] px-1.5 py-0.5 rounded">
            {routines.length}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setNewFolderOpen((v) => !v)}
            className="h-8 px-2.5 rounded-md bg-[#1c1c1c] hover:bg-[#232323] border border-[#2e2e2e] text-xs font-medium text-[#a0a0a0] hover:text-[#ededed] flex items-center gap-1.5 transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" /> Folder
          </button>
          <button
            onClick={onCreateRoutine}
            className="h-8 px-3 rounded-md bg-[#006239] hover:bg-[#057a49] border border-[#3ecf8e]/45 text-xs font-medium text-[#ededed] flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#3ecf8e]" /> New Routine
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
          className="flex gap-2 p-2.5 rounded-lg bg-[#1c1c1c] border border-[#2e2e2e]"
        >
          <input
            type="text"
            autoFocus
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            placeholder="Folder name (e.g. Upper / Lower Split)"
            className="flex-1 h-8 px-2.5 rounded-md bg-[#121212] border border-[#2e2e2e] text-xs text-[#ededed] placeholder-[#606060] outline-none focus:border-[#3ecf8e]"
          />
          <button
            type="submit"
            className="px-3 h-8 rounded-md bg-[#006239] border border-[#3ecf8e]/45 text-[#ededed] text-xs font-medium"
          >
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
              <div className="flex items-center gap-2 text-xs font-medium text-[#d4d4d4]">
                <Folder className="w-3.5 h-3.5 text-[#3ecf8e]" />
                <span>{folder.name}</span>
                <span className="text-[11px] font-mono text-[#707070]">({list.length})</span>
              </div>
              <button
                onClick={() => onDeleteFolder(folder.id)}
                className="text-[11px] text-[#606060] hover:text-red-400 transition-colors"
              >
                Delete folder
              </button>
            </div>
            {list.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#2e2e2e] p-5 text-center text-xs text-[#707070]">
                No routines in this folder yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{list.map(renderCard)}</div>
            )}
          </div>
        );
      })}

      {/* Unfoldered Routines */}
      {unfoldered.length > 0 && (
        <div className="space-y-3">
          {folders.length > 0 && (
            <div className="text-xs font-medium uppercase tracking-wider text-[#707070]">Other Routines</div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{unfoldered.map(renderCard)}</div>
        </div>
      )}
    </div>
  );
};
