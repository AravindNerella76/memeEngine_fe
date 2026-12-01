import React, { useId } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '../../ui';

/** The limits of the slider, in percent of the canvas height. Below, the face is lost; above, the subjects are. */
export const REACTION_SIZE = { min: 25, max: 55 };

/**
 * How much of the canvas the reaction panel takes. `value` is a percentage, or null for automatic (the picture's own
 * shape, or the chosen layout's size: `layoutPercent`).
 */
export default function ReactionSize({ value, onChange, layoutPercent }) {
  const id = useId();
  const shown = value ?? layoutPercent ?? 42;
  const clamped = Math.min(REACTION_SIZE.max, Math.max(REACTION_SIZE.min, shown));
  const pct = ((clamped - REACTION_SIZE.min) / (REACTION_SIZE.max - REACTION_SIZE.min)) * 100;
  const auto = value == null;
  return (
    <div className="mt-4 space-y-1.5">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-semibold text-ink">
          Reaction panel size
        </label>
        <div className="flex items-center gap-2">
          <span className="tabular font-mono text-[12px] font-semibold text-ink">
            {auto ? (layoutPercent ? `Layout's own (${layoutPercent}%)` : 'Automatic') : `${value}% of the height`}
          </span>
          {!auto && (
            <Button variant="ghost" size="sm" onClick={() => onChange(null)} leftIcon={<RotateCcw className="h-3.5 w-3.5" />}>
              Automatic
            </Button>
          )}
        </div>
      </div>
      <input
        id={id}
        type="range"
        min={REACTION_SIZE.min}
        max={REACTION_SIZE.max}
        step={1}
        value={clamped}
        onChange={e => onChange(Number(e.target.value))}
        className="range w-full"
        style={{ '--pct': `${pct}%` }}
        aria-valuetext={auto ? 'Automatic' : `${value} percent of the height`}
      />
      <div className="flex justify-between text-[11.5px] text-muted">
        <span>More room for the pictures</span>
        <span>Bigger reaction</span>
      </div>
    </div>
  );
}
