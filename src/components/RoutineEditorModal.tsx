import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2, X, Clock, Sparkles, Dumbbell, GripVertical, ChevronUp, ChevronDown, ArrowUpDown, Check } from 'lucide-react';
import type { ExerciseTemplate, Routine, RoutineExercise, RoutineFolder, SessionType, SetType, YogaStyle } from '../types';
import { YOGA_STYLES, isYogaSession } from '../data/yoga';
import { uid } from '../lib/store';
import { ExercisePickerModal } from './ExercisePickerModal';
import { ExerciseMedia } from './ExerciseMedia';

interface Props {
  initialRoutine: Routine | null;
  defaultSessionType?: SessionType;
  folders: RoutineFolder[];
  allExercises: ExerciseTemplate[];
  weightUnit: 'kg' | 'lbs';
  defaultRestSec: number;
  onSave: (routine: Routine) => void;
  onClose: () => void;
  onCreateCustomExercise: (ex: ExerciseTemplate) => void;
}

const SET_CYCLE: SetType[] = ['normal', 'warmup', 'failure', 'dropset'];

export const RoutineEditorModal: React.FC<Props> = ({
  initialRoutine,
  defaultSessionType = 'strength',
  folders,
  allExercises,
  weightUnit,
  defaultRestSec,
  onSave,
  onClose,
  onCreateCustomExercise,
}) => {
  const [sessionType, setSessionType] = useState<SessionType>(
    initialRoutine ? (isYogaSession(initialRoutine) ? 'yoga' : 'strength') : defaultSessionType
  );
  const [yogaStyle, setYogaStyle] = useState<YogaStyle>(initialRoutine?.yogaStyle || 'Vinyasa');
  const [title, setTitle] = useState(initialRoutine?.title || '');
  const [folderId, setFolderId] = useState<string | null>(initialRoutine?.folderId ?? (folders[0]?.id || null));
  const [notes, setNotes] = useState(initialRoutine?.notes || '');
  const [exercises, setExercises] = useState<RoutineExercise[]>(initialRoutine?.exercises || []);
  const [showPicker, setShowPicker] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const [dragState, setDragState] = useState<{
    id: string;
    startIdx: number;
    currentIdx: number;
    startY: number;
    deltaY: number;
  } | null>(null);

  const ROW_PITCH = 60; // 52px row height + 8px gap
  const holdTimerRef = useRef<number | null>(null);
  const holdCleanupRef = useRef<(() => void) | null>(null);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (holdCleanupRef.current) {
      holdCleanupRef.current();
      holdCleanupRef.current = null;
    }
  };

  useEffect(() => clearHoldTimer, []);

  const handleCardPointerDown = (
    e: React.PointerEvent,
    id: string,
    idx: number,
    immediate = false,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!immediate) {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, input, select, textarea, a, label')) return;
    } else {
      e.preventDefault();
      e.stopPropagation();
    }

    clearHoldTimer();
    const startX = e.clientX;
    const startY = e.clientY;

    const activate = () => {
      clearHoldTimer();
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(15);
        } catch {
          // ignore
        }
      }
      setDragState({
        id,
        startIdx: idx,
        currentIdx: idx,
        startY,
        deltaY: 0,
      });
    };

    if (immediate) {
      activate();
      return;
    }

    const onHoldMove = (mv: PointerEvent) => {
      if (Math.hypot(mv.clientX - startX, mv.clientY - startY) > 8) {
        clearHoldTimer();
      }
    };
    const onHoldEnd = () => clearHoldTimer();

    window.addEventListener('pointermove', onHoldMove);
    window.addEventListener('pointerup', onHoldEnd);
    window.addEventListener('pointercancel', onHoldEnd);
    holdCleanupRef.current = () => {
      window.removeEventListener('pointermove', onHoldMove);
      window.removeEventListener('pointerup', onHoldEnd);
      window.removeEventListener('pointercancel', onHoldEnd);
    };
    holdTimerRef.current = window.setTimeout(activate, 350);
  };

  const moveExercise = (from: number, to: number) => {
    if (from === to || to < 0 || to >= exercises.length) return;
    setExercises((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  // Smooth 60fps pointer drag: held item tracks cursor/finger 1:1 while other rows glide with cubic-bezier easing
  useEffect(() => {
    if (!dragState) return;
    const onMove = (e: PointerEvent) => {
      const deltaY = e.clientY - dragState.startY;
      const offsetSlots = Math.round(deltaY / ROW_PITCH);
      const targetIdx = Math.max(0, Math.min(exercises.length - 1, dragState.startIdx + offsetSlots));
      setDragState((prev) => (prev ? { ...prev, deltaY, currentIdx: targetIdx } : null));
    };
    const onUp = () => {
      setDragState((prev) => {
        if (prev && prev.startIdx !== prev.currentIdx) {
          moveExercise(prev.startIdx, prev.currentIdx);
        }
        return null;
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [Boolean(dragState), exercises.length]);

  const exMap = useMemo(() => new Map(allExercises.map((e) => [e.id, e])), [allExercises]);

  const handleAddExercise = (tmpl: ExerciseTemplate) => {
    if (sessionType === 'yoga') {
      const hold = tmpl.defaultHoldSec || 45;
      setExercises((prev) => [
        ...prev,
        {
          id: uid('rex'),
          exerciseTemplateId: tmpl.id,
          notes: '',
          restSeconds: 5,
          holdSeconds: hold,
          bothSides: Boolean(tmpl.bothSides),
          sets: [{ id: uid('rs'), type: 'normal', weight: '', reps: '', durationSec: hold }],
        },
      ]);
    } else {
      setExercises((prev) => [
        ...prev,
        {
          id: uid('rex'),
          exerciseTemplateId: tmpl.id,
          notes: '',
          restSeconds: defaultRestSec,
          sets: [
            { id: uid('rs'), type: 'normal', weight: '', reps: 10 },
            { id: uid('rs'), type: 'normal', weight: '', reps: 10 },
            { id: uid('rs'), type: 'normal', weight: '', reps: 10 },
          ],
        },
      ]);
    }
    setShowPicker(false);
  };

  const updateEx = (id: string, fn: (e: RoutineExercise) => RoutineExercise) => {
    setExercises((prev) => prev.map((e) => (e.id === id ? fn(e) : e)));
  };

  const handleSave = () => {
    if (!title.trim()) return;
    onSave({
      id: initialRoutine?.id || uid(sessionType === 'yoga' ? 'routine-yoga' : 'routine'),
      folderId,
      title: title.trim(),
      notes,
      sessionType,
      yogaStyle: sessionType === 'yoga' ? yogaStyle : undefined,
      exercises,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-[var(--kilo-canvas)] flex flex-col">
      <header className="shrink-0 bg-[var(--kilo-card)] border-b border-[var(--kilo-line)] px-4 pb-3.5 pt-[max(0.875rem,env(safe-area-inset-top))]">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <button onClick={onClose} className="text-sm font-semibold text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]">
            Cancel
          </button>
          <h2 className="text-sm font-bold text-[var(--kilo-text)]">
            {initialRoutine ? 'Edit Routine' : 'Create Routine'}
          </h2>
          <button
            onClick={handleSave}
            disabled={!title.trim()}
            className="px-4 py-1.5 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 disabled:opacity-40 text-sm font-bold text-[var(--kilo-text)]"
          >
            Save
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-5">
        <div className="max-w-3xl mx-auto space-y-4 pb-16">
          <div className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-4 space-y-3">
            {/* Strength vs Yoga Flow Type Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex p-0.5 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)]">
                <button
                  type="button"
                  onClick={() => setSessionType('strength')}
                  className={`px-3 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors ${
                    sessionType === 'strength' ? 'bg-[var(--kilo-line-subtle)] text-[var(--kilo-text)]' : 'text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]'
                  }`}
                >
                  <Dumbbell className="w-3.5 h-3.5 text-[var(--kilo-accent)]" /> Strength Routine
                </button>
                <button
                  type="button"
                  onClick={() => setSessionType('yoga')}
                  className={`px-3 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors ${
                    sessionType === 'yoga' ? 'bg-[var(--kilo-accent-fill)] text-[var(--kilo-text)]' : 'text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--kilo-accent)]" /> Yoga Flow
                </button>
              </div>
              {sessionType === 'yoga' && (
                <select
                  value={yogaStyle}
                  onChange={(e) => setYogaStyle(e.target.value as YogaStyle)}
                  className="h-8 px-2.5 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-xs font-medium text-[var(--kilo-accent)] outline-none"
                >
                  {YOGA_STYLES.map((st) => (
                    <option key={st} value={st} className="bg-[var(--kilo-card)]">
                      Style: {st}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={sessionType === 'yoga' ? 'Flow title (e.g. Morning Mobility 15m)' : 'Routine title (e.g. Push Day)'}
              className="w-full text-lg font-bold text-[var(--kilo-text)] placeholder-gray-600 bg-transparent outline-none"
            />
            <div className="flex flex-wrap gap-3">
              <select
                value={folderId || ''}
                onChange={(e) => setFolderId(e.target.value || null)}
                className="h-9 px-3 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-xs font-semibold text-[var(--kilo-secondary)] outline-none"
              >
                <option value="">No Folder</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={sessionType === 'yoga' ? 'Flow intention / notes (optional)' : 'Routine notes (optional)'}
                className="flex-1 min-w-[180px] h-9 px-3 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-xs text-[var(--kilo-secondary)] placeholder-gray-600 outline-none"
              />
            </div>
          </div>

          {exercises.length > 1 && (
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--kilo-dim)]">
                {exercises.length} {sessionType === 'yoga' ? 'Poses' : 'Exercises'}
              </span>
              <button
                type="button"
                onClick={() => setReorderMode((v) => !v)}
                className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 border transition-colors ${
                  reorderMode
                    ? 'bg-[var(--kilo-accent-fill)] border-[var(--kilo-accent)]/45 text-[var(--kilo-text)]'
                    : 'bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border-[var(--kilo-line)] text-[var(--kilo-secondary)] hover:text-[var(--kilo-text)]'
                }`}
              >
                {reorderMode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--kilo-accent)]" /> Done Reordering
                  </>
                ) : (
                  <>
                    <ArrowUpDown className="w-3.5 h-3.5 text-[var(--kilo-accent)]" /> Reorder
                  </>
                )}
              </button>
            </div>
          )}

          <div className={`${reorderMode || dragState !== null ? 'relative space-y-2' : 'space-y-4'} ${dragState ? 'touch-none select-none' : ''}`}>
          {dragState && (
            <div
              aria-hidden="true"
              style={{
                top: `${dragState.currentIdx * ROW_PITCH}px`,
              }}
              className="pointer-events-none absolute left-0 right-0 h-[52px] rounded-lg border border-dashed border-[var(--kilo-accent)]/65 bg-[var(--kilo-accent-fill)]/15 shadow-inner transition-[top] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] z-0 flex items-center justify-end px-3"
            >
              <span className="text-[11px] font-medium text-[var(--kilo-accent)]/80">
                Drop #{dragState.currentIdx + 1}
              </span>
            </div>
          )}
          {exercises.map((ex, idx) => {
            const tmpl = exMap.get(ex.exerciseTemplateId);
            const isDragging = dragState?.id === ex.id;
            const isCompact = reorderMode || dragState !== null;

            // Hevy-style compact 1-line view (auto-activated while holding/dragging or in Reorder mode)
            if (isCompact) {
              let shiftY = 0;
              if (dragState && !isDragging) {
                if (dragState.startIdx < dragState.currentIdx && idx > dragState.startIdx && idx <= dragState.currentIdx) {
                  shiftY = -ROW_PITCH;
                } else if (dragState.startIdx > dragState.currentIdx && idx >= dragState.currentIdx && idx < dragState.startIdx) {
                  shiftY = ROW_PITCH;
                }
              }

              return (
                <div
                  key={ex.id}
                  style={{
                    transform: isDragging
                      ? `translateY(${dragState!.deltaY}px) scale(1.02)`
                      : `translateY(${shiftY}px)`,
                    zIndex: isDragging ? 20 : 1,
                  }}
                  className={`relative h-[52px] rounded-lg bg-[var(--kilo-card)] border ${
                    isDragging
                      ? 'border-[var(--kilo-accent)] ring-1 ring-[var(--kilo-accent)]/50 bg-[var(--kilo-field)] shadow-2xl shadow-black/70 opacity-95'
                      : 'border-[var(--kilo-line)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
                  } px-3 flex items-center justify-between gap-3 select-none`}
                >
                  <div
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setDragState({
                        id: ex.id,
                        startIdx: idx,
                        currentIdx: idx,
                        startY: e.clientY,
                        deltaY: 0,
                      });
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1 touch-none cursor-grab active:cursor-grabbing"
                  >
                    <GripVertical className={`w-4 h-4 shrink-0 ${isDragging ? 'text-[var(--kilo-accent)]' : 'text-[var(--kilo-placeholder)]'}`} />
                    <ExerciseMedia images={tmpl?.images} name={tmpl?.name || ex.exerciseTemplateId} size="thumb" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-[var(--kilo-accent)] truncate">
                        <span className="text-[11px] font-mono text-[var(--kilo-dim)] mr-1.5">{idx + 1}.</span>
                        {tmpl?.name || ex.exerciseTemplateId}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveExercise(idx, idx - 1)}
                      title="Move up"
                      className="p-1.5 rounded text-[var(--kilo-muted)] hover:text-[var(--kilo-text)] hover:bg-[var(--kilo-line-subtle)] disabled:opacity-25"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === exercises.length - 1}
                      onClick={() => moveExercise(idx, idx + 1)}
                      title="Move down"
                      className="p-1.5 rounded text-[var(--kilo-muted)] hover:text-[var(--kilo-text)] hover:bg-[var(--kilo-line-subtle)] disabled:opacity-25"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            }

            if (sessionType === 'yoga') {
              const holdSec = ex.holdSeconds || ex.sets[0]?.durationSec || tmpl?.defaultHoldSec || 45;
              const both = Boolean(ex.bothSides);
              return (
                <div
                  key={ex.id}
                  onPointerDown={(e) => handleCardPointerDown(e, ex.id, idx, false)}
                  className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-4 space-y-3 transition-colors select-none"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <button
                        type="button"
                        onPointerDown={(e) => handleCardPointerDown(e, ex.id, idx, true)}
                        title="Hold & drag to reorder"
                        className="mt-0.5 p-0.5 text-[var(--kilo-placeholder)] hover:text-[var(--kilo-text)] touch-none cursor-grab active:cursor-grabbing shrink-0"
                      >
                        <GripVertical className="w-4 h-4" />
                      </button>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--kilo-accent)] flex items-center gap-2">
                          <span className="text-[11px] font-mono text-[var(--kilo-dim)]">{idx + 1}.</span>
                          <span className="truncate">{tmpl?.name || ex.exerciseTemplateId}</span>
                        </div>
                        {tmpl?.sanskritName && (
                          <div className="text-[11px] italic text-[var(--kilo-dim)] mt-0.5">{tmpl.sanskritName}</div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveExercise(idx, idx - 1)}
                        title="Move up"
                        className="p-1 rounded text-[var(--kilo-dim)] hover:text-[var(--kilo-text)] disabled:opacity-25"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === exercises.length - 1}
                        onClick={() => moveExercise(idx, idx + 1)}
                        title="Move down"
                        className="p-1 rounded text-[var(--kilo-dim)] hover:text-[var(--kilo-text)] disabled:opacity-25"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExercises((prev) => prev.filter((item) => item.id !== ex.id))}
                        className="p-1.5 rounded-lg text-[var(--kilo-dim)] hover:text-[var(--kilo-danger)]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-mono text-[var(--kilo-muted)] mr-1">Hold:</span>
                      {[30, 45, 60, 90, 120].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() =>
                            updateEx(ex.id, (c) => ({
                              ...c,
                              holdSeconds: sec,
                              sets: [{ id: c.sets[0]?.id || uid('rs'), type: 'normal', weight: '', reps: '', durationSec: sec }],
                            }))
                          }
                          className={`px-2 py-1 rounded text-[11px] font-mono border ${
                            holdSec === sec
                              ? 'bg-[var(--kilo-accent-fill)] border-[var(--kilo-accent)]/50 text-[var(--kilo-text)]'
                              : 'bg-[var(--kilo-canvas)] border-[var(--kilo-line)] text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                      <input
                        type="number"
                        min={5}
                        max={600}
                        value={holdSec}
                        onChange={(e) => {
                          const v = Math.max(5, Number(e.target.value) || 30);
                          updateEx(ex.id, (c) => ({
                            ...c,
                            holdSeconds: v,
                            sets: [{ id: c.sets[0]?.id || uid('rs'), type: 'normal', weight: '', reps: '', durationSec: v }],
                          }));
                        }}
                        className="w-16 h-7 px-2 rounded bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-xs font-mono text-center text-[var(--kilo-text)] outline-none focus:border-[var(--kilo-accent)]"
                      />
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs text-[var(--kilo-secondary)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={both}
                        onChange={(e) => updateEx(ex.id, (c) => ({ ...c, bothSides: e.target.checked }))}
                        className="accent-[var(--kilo-accent)]"
                      />
                      <span>Both sides (L/R)</span>
                    </label>
                  </div>
                </div>
              );
            }

            let normalCount = 0;
            return (
              <div
                key={ex.id}
                onPointerDown={(e) => handleCardPointerDown(e, ex.id, idx, false)}
                className="rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-4 space-y-3 transition-colors select-none"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <button
                      type="button"
                      onPointerDown={(e) => handleCardPointerDown(e, ex.id, idx, true)}
                      title="Hold & drag to reorder"
                      className="mt-0.5 p-0.5 text-[var(--kilo-placeholder)] hover:text-[var(--kilo-text)] touch-none cursor-grab active:cursor-grabbing shrink-0"
                    >
                      <GripVertical className="w-4 h-4" />
                    </button>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[var(--kilo-accent)] flex items-center gap-1.5">
                        <span className="text-[11px] font-mono text-[var(--kilo-dim)]">{idx + 1}.</span>
                        <span className="truncate">{tmpl?.name || ex.exerciseTemplateId}</span>
                      </div>
                      <label className="flex items-center gap-1 text-xs text-[var(--kilo-muted)] mt-1">
                        <Clock className="w-3.5 h-3.5 text-[var(--kilo-accent)]" />
                        <span>Rest:</span>
                        <select
                          value={ex.restSeconds}
                          onChange={(e) => updateEx(ex.id, (c) => ({ ...c, restSeconds: Number(e.target.value) }))}
                          className="bg-transparent text-[var(--kilo-accent)] font-semibold outline-none"
                        >
                          <option className="bg-[var(--kilo-card)]" value={0}>OFF</option>
                          <option className="bg-[var(--kilo-card)]" value={60}>1:00</option>
                          <option className="bg-[var(--kilo-card)]" value={90}>1:30</option>
                          <option className="bg-[var(--kilo-card)]" value={120}>2:00</option>
                          <option className="bg-[var(--kilo-card)]" value={150}>2:30</option>
                          <option className="bg-[var(--kilo-card)]" value={180}>3:00</option>
                        </select>
                      </label>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveExercise(idx, idx - 1)}
                      title="Move up"
                      className="p-1 rounded text-[var(--kilo-dim)] hover:text-[var(--kilo-text)] disabled:opacity-25"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === exercises.length - 1}
                      onClick={() => moveExercise(idx, idx + 1)}
                      title="Move down"
                      className="p-1 rounded text-[var(--kilo-dim)] hover:text-[var(--kilo-text)] disabled:opacity-25"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExercises((prev) => prev.filter((item) => item.id !== ex.id))}
                      className="p-1.5 rounded-lg text-[var(--kilo-dim)] hover:text-[var(--kilo-danger)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="grid grid-cols-[40px_minmax(0,1fr)_minmax(0,1fr)_32px] gap-2 text-[10px] font-bold uppercase text-[var(--kilo-dim)] text-center">
                    <div>SET</div>
                    <div>TARGET {weightUnit.toUpperCase()}</div>
                    <div>TARGET REPS</div>
                    <div></div>
                  </div>
                  {ex.sets.map((s) => {
                    if (s.type === 'normal') normalCount++;
                    return (
                      <div key={s.id} className="grid grid-cols-[40px_minmax(0,1fr)_minmax(0,1fr)_32px] gap-2 items-center">
                        <button
                          onClick={() =>
                            updateEx(ex.id, (c) => ({
                              ...c,
                              sets: c.sets.map((it) =>
                                it.id === s.id
                                  ? { ...it, type: SET_CYCLE[(SET_CYCLE.indexOf(it.type) + 1) % SET_CYCLE.length] }
                                  : it
                              ),
                            }))
                          }
                          className="h-9 rounded-lg bg-[var(--kilo-overlay)]/5 text-xs font-bold text-[var(--kilo-secondary)]"
                        >
                          {s.type === 'warmup' ? 'W' : s.type === 'failure' ? 'F' : s.type === 'dropset' ? 'D' : normalCount}
                        </button>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          value={s.weight}
                          placeholder="—"
                          onChange={(e) =>
                            updateEx(ex.id, (c) => ({
                              ...c,
                              sets: c.sets.map((it) =>
                                it.id === s.id ? { ...it, weight: e.target.value === '' ? '' : Number(e.target.value) } : it
                              ),
                            }))
                          }
                          className="h-9 w-full min-w-0 rounded-lg bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-center text-sm font-bold text-[var(--kilo-text)] outline-none focus:border-[var(--kilo-accent)]"
                        />
                        <input
                          type="number"
                          inputMode="numeric"
                          value={s.reps}
                          placeholder="10"
                          onChange={(e) =>
                            updateEx(ex.id, (c) => ({
                              ...c,
                              sets: c.sets.map((it) =>
                                it.id === s.id ? { ...it, reps: e.target.value === '' ? '' : Number(e.target.value) } : it
                              ),
                            }))
                          }
                          className="h-9 w-full min-w-0 rounded-lg bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-center text-sm font-bold text-[var(--kilo-text)] outline-none focus:border-[var(--kilo-accent)]"
                        />
                        <button
                          onClick={() =>
                            updateEx(ex.id, (c) => ({ ...c, sets: c.sets.filter((it) => it.id !== s.id) }))
                          }
                          className="h-8 w-8 flex items-center justify-center text-gray-600 hover:text-[var(--kilo-danger)]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <button
                  onClick={() =>
                    updateEx(ex.id, (c) => {
                      const last = c.sets[c.sets.length - 1];
                      return {
                        ...c,
                        sets: [...c.sets, { id: uid('rs'), type: 'normal', weight: last?.weight ?? '', reps: last?.reps ?? 10 }],
                      };
                    })
                  }
                  className="w-full h-9 rounded-md bg-[var(--kilo-overlay)]/5 hover:bg-[var(--kilo-overlay)]/10 text-xs font-bold text-[var(--kilo-secondary)] flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Set
                </button>
              </div>
            );
          })}
          </div>

          <button
            onClick={() => setShowPicker(true)}
            className="w-full h-12 rounded-lg bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-accent)]/35 text-[var(--kilo-accent)] font-bold text-sm flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" /> {sessionType === 'yoga' ? 'Add Yoga Pose' : 'Add Exercise'}
          </button>
        </div>
      </main>

      {showPicker && (
        <ExercisePickerModal
          exercises={allExercises}
          defaultCategory={sessionType === 'yoga' ? 'yoga' : 'all'}
          onSelect={handleAddExercise}
          onCreateCustom={onCreateCustomExercise}
          onClose={() => setShowPicker(false)}
        />
      )}
    </div>
  );
};
