import React, { useMemo, useState } from 'react';
import { Calculator, X } from 'lucide-react';

interface Props {
  weightUnit: 'kg' | 'lbs';
  initialWeight?: number;
  onClose: () => void;
}

interface PlateDef {
  weight: number;
  color: string;
  height: string;
}

const KG_PLATES: PlateDef[] = [
  { weight: 25, color: 'bg-red-500 text-[var(--kilo-text)]', height: 'h-20' },
  { weight: 20, color: 'bg-blue-500 text-[var(--kilo-text)]', height: 'h-20' },
  { weight: 15, color: 'bg-yellow-400 text-black', height: 'h-16' },
  { weight: 10, color: 'bg-emerald-500 text-[var(--kilo-text)]', height: 'h-14' },
  { weight: 5, color: 'bg-gray-100 text-black', height: 'h-12' },
  { weight: 2.5, color: 'bg-zinc-700 text-[var(--kilo-text)]', height: 'h-10' },
  { weight: 1.25, color: 'bg-zinc-500 text-[var(--kilo-text)]', height: 'h-8' },
];

const LBS_PLATES: PlateDef[] = [
  { weight: 45, color: 'bg-blue-500 text-[var(--kilo-text)]', height: 'h-20' },
  { weight: 35, color: 'bg-yellow-400 text-black', height: 'h-16' },
  { weight: 25, color: 'bg-emerald-500 text-[var(--kilo-text)]', height: 'h-14' },
  { weight: 10, color: 'bg-gray-100 text-black', height: 'h-12' },
  { weight: 5, color: 'bg-zinc-700 text-[var(--kilo-text)]', height: 'h-10' },
  { weight: 2.5, color: 'bg-zinc-500 text-[var(--kilo-text)]', height: 'h-8' },
];

export const PlateCalculatorModal: React.FC<Props> = ({ weightUnit, initialWeight, onClose }) => {
  const defaultBar = weightUnit === 'kg' ? 20 : 45;
  const [target, setTarget] = useState<string>(String(initialWeight || (weightUnit === 'kg' ? 80 : 185)));
  const [barWeight, setBarWeight] = useState<number>(defaultBar);

  const platesDef = weightUnit === 'kg' ? KG_PLATES : LBS_PLATES;

  const { perSide, remainder, achieved } = useMemo(() => {
    const t = Number(target) || 0;
    if (t <= barWeight) return { perSide: [] as PlateDef[], remainder: 0, achieved: barWeight };
    let rem = (t - barWeight) / 2;
    const picked: PlateDef[] = [];
    for (const p of platesDef) {
      while (rem + 0.001 >= p.weight) {
        picked.push(p);
        rem = Math.round((rem - p.weight) * 100) / 100;
      }
    }
    const total = barWeight + picked.reduce((a, b) => a + b.weight * 2, 0);
    return { perSide: picked, remainder: rem * 2, achieved: Math.round(total * 100) / 100 };
  }, [target, barWeight, platesDef]);

  const groupedCounts = useMemo(() => {
    const m = new Map<number, number>();
    for (const p of perSide) m.set(p.weight, (m.get(p.weight) || 0) + 1);
    return Array.from(m.entries());
  }, [perSide]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-lg bg-[var(--kilo-card)] border border-[var(--kilo-line)] p-5 space-y-5 shadow-xl shadow-black/60">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--kilo-text)] flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[var(--kilo-accent)]" /> Barbell Plate Calculator
          </h2>
          <button onClick={onClose} className="text-[var(--kilo-muted)] hover:text-[var(--kilo-text)]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] font-bold uppercase text-[var(--kilo-muted)] mb-1">
              Target Weight ({weightUnit})
            </label>
            <input
              type="number"
              step="any"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="w-full h-11 px-3 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-base font-semibold text-[var(--kilo-text)] outline-none focus:border-[var(--kilo-accent)]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-[var(--kilo-muted)] mb-1">
              Bar Weight ({weightUnit})
            </label>
            <select
              value={barWeight}
              onChange={(e) => setBarWeight(Number(e.target.value))}
              className="w-full h-11 px-3 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] text-sm font-bold text-[var(--kilo-text)] outline-none"
            >
              {weightUnit === 'kg' ? (
                <>
                  <option value={20}>20 kg (Olympic)</option>
                  <option value={15}>15 kg (Women's)</option>
                  <option value={10}>10 kg (EZ / Light)</option>
                  <option value={0}>0 kg (Machine / Smith)</option>
                </>
              ) : (
                <>
                  <option value={45}>45 lbs (Olympic)</option>
                  <option value={35}>35 lbs (Women's)</option>
                  <option value={25}>25 lbs (EZ / Light)</option>
                  <option value={0}>0 lbs (Machine)</option>
                </>
              )}
            </select>
          </div>
        </div>

        {/* Visual Barbell Sleeve (One Side) */}
        <div className="rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line-subtle)] p-4 space-y-3">
          <div className="text-[10px] font-bold uppercase text-[var(--kilo-muted)] text-center">
            Plates Per Side ({achieved} {weightUnit} total)
          </div>

          <div className="h-24 flex items-center justify-center">
            <div className="h-2.5 w-10 bg-zinc-500 rounded-l" />
            <div className="h-5 w-2 bg-zinc-400 rounded-sm" />
            {perSide.length === 0 ? (
              <div className="px-4 text-xs text-[var(--kilo-dim)]">Empty bar</div>
            ) : (
              <div className="flex items-center gap-1 px-1">
                {perSide.map((p, idx) => (
                  <div
                    key={idx}
                    className={`${p.height} w-7 rounded-md ${p.color} flex items-center justify-center text-[10px] font-semibold shadow-md`}
                  >
                    {p.weight}
                  </div>
                ))}
              </div>
            )}
            <div className="h-2.5 flex-1 max-w-[48px] bg-zinc-600 rounded-r" />
          </div>

          {groupedCounts.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {groupedCounts.map(([w, count]) => (
                <span
                  key={w}
                  className="px-2.5 py-1 rounded-lg bg-[var(--kilo-overlay)]/8 text-xs font-bold text-[var(--kilo-text)]"
                >
                  {count} × {w}{weightUnit}
                </span>
              ))}
            </div>
          )}

          {remainder > 0 && (
            <div className="text-[11px] text-[var(--kilo-warning)] text-center">
              Remaining {remainder}{weightUnit} cannot be loaded with standard plates.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
