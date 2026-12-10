import React, { useState } from 'react';
import { X, Sparkles, Clock } from 'lucide-react';
import type { CompletedWorkout, YogaStyle } from '../types';
import { YOGA_FOCUS_AREAS, YOGA_STYLES } from '../data/yoga';
import { uid } from '../lib/store';

interface Props {
  onSave: (completed: CompletedWorkout) => void;
  onClose: () => void;
}

const DURATION_PRESETS = [15, 20, 30, 45, 60, 75, 90];

export const QuickYogaLogModal: React.FC<Props> = ({ onSave, onClose }) => {
  const [style, setStyle] = useState<YogaStyle>('Vinyasa');
  const [title, setTitle] = useState('');
  const [durationMin, setDurationMin] = useState(45);
  const [selectedFocus, setSelectedFocus] = useState<string[]>(['Full Body']);
  const [notes, setNotes] = useState('');

  const toggleFocus = (area: string) => {
    setSelectedFocus((prev) =>
      prev.includes(area) ? (prev.length > 1 ? prev.filter((a) => a !== area) : prev) : [...prev, area]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const durationSec = Math.max(60, Math.round(durationMin * 60));
    const endedAt = new Date();
    const startedAt = new Date(endedAt.getTime() - durationSec * 1000);
    const finalTitle = title.trim() || `${style} Yoga Practice`;
    const focusNote = selectedFocus.length > 0 ? `Focus: ${selectedFocus.join(', ')}` : '';
    const combinedNotes = [focusNote, notes.trim()].filter(Boolean).join(' · ');

    const completed: CompletedWorkout = {
      id: uid('yoga-log'),
      routineId: null,
      title: finalTitle,
      notes: combinedNotes,
      sessionType: 'yoga',
      yogaStyle: style,
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      durationSec,
      totalVolume: 0,
      totalSets: 1,
      exercises: [
        {
          id: uid('aex'),
          exerciseTemplateId: 'yoga-studio-practice',
          notes: `${style}${selectedFocus.length ? ` · ${selectedFocus.join(', ')}` : ''}`,
          restSeconds: 0,
          holdSeconds: durationSec,
          sets: [
            {
              id: uid('set'),
              type: 'normal',
              weight: '',
              reps: '',
              durationSec,
              completed: true,
            },
          ],
        },
      ],
      prs: [],
    };
    onSave(completed);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl bg-[var(--kilo-surface)] border border-[var(--kilo-line)] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--kilo-line)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--kilo-accent)]" />
            <h2 className="text-sm font-semibold text-[var(--kilo-text)]">Quick Log Yoga Session</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-[var(--kilo-dim)] hover:text-[var(--kilo-text)] hover:bg-[var(--kilo-field)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-[var(--kilo-muted)] block mb-1.5">
              Style
            </label>
            <div className="flex flex-wrap gap-1.5">
              {YOGA_STYLES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStyle(s)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                    style === s
                      ? 'bg-[var(--kilo-accent-fill)] border-[var(--kilo-accent)]/50 text-[var(--kilo-text)]'
                      : 'bg-[var(--kilo-card)] border-[var(--kilo-line)] text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-[var(--kilo-muted)] block mb-1.5">
              Session Title (Optional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`${style} Yoga Practice`}
              className="w-full h-9 px-3 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-xs text-[var(--kilo-text)] placeholder-[var(--kilo-placeholder)] outline-none focus:border-[var(--kilo-accent)]"
            />
          </div>

          <div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-[var(--kilo-muted)] flex items-center justify-between mb-1.5">
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3 text-[var(--kilo-accent)]" /> Duration (Minutes)
              </span>
              <span className="font-mono text-[var(--kilo-accent)]">{durationMin} min</span>
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {DURATION_PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDurationMin(m)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono border transition-colors ${
                    durationMin === m
                      ? 'bg-[var(--kilo-field)] border-[var(--kilo-accent)]/50 text-[var(--kilo-accent)]'
                      : 'bg-[var(--kilo-card)] border-[var(--kilo-line)] text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
            <input
              type="number"
              min={1}
              max={300}
              value={durationMin}
              onChange={(e) => setDurationMin(Math.max(1, Number(e.target.value) || 1))}
              className="w-28 h-8 px-2.5 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-xs font-mono text-[var(--kilo-text)] outline-none focus:border-[var(--kilo-accent)]"
            />
          </div>

          <div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-[var(--kilo-muted)] block mb-1.5">
              Focus Areas
            </label>
            <div className="flex flex-wrap gap-1.5">
              {YOGA_FOCUS_AREAS.map((area) => {
                const active = selectedFocus.includes(area);
                return (
                  <button
                    key={area}
                    type="button"
                    onClick={() => toggleFocus(area)}
                    className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
                      active
                        ? 'bg-[var(--kilo-field)] border-[var(--kilo-accent)]/50 text-[var(--kilo-text)]'
                        : 'bg-[var(--kilo-card)] border-[var(--kilo-line)] text-[var(--kilo-dim)] hover:text-[var(--kilo-secondary)]'
                    }`}
                  >
                    {area}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-[var(--kilo-muted)] block mb-1.5">
              Notes (Optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Studio class, YouTube flow, energy level..."
              className="w-full rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] p-2.5 text-xs text-[var(--kilo-text)] placeholder-[var(--kilo-placeholder)] outline-none focus:border-[var(--kilo-accent)]"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--kilo-line)] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-md bg-[var(--kilo-card)] hover:bg-[var(--kilo-field)] border border-[var(--kilo-line)] text-xs font-medium text-[var(--kilo-secondary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-9 px-4 rounded-md bg-[var(--kilo-accent-fill)] hover:bg-[var(--kilo-accent-hover)] border border-[var(--kilo-accent)]/45 text-xs font-semibold text-[var(--kilo-text)]"
          >
            Log Yoga Session
          </button>
        </div>
      </form>
    </div>
  );
};
