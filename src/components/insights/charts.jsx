import React, { useId, useState } from 'react';
import { cn } from '../../ui';

/**
 * Small single-series charts for the Insights page, drawn with plain HTML/CSS (no chart library):
 *  - one series = one hue (the validated `viz` token), so no legend box: the card title names what is plotted;
 *  - bars at most 24 px thick, 4 px rounded data end, square at the baseline, 2 px surface gap between neighbours;
 *  - solid hairline gridlines and baseline; a value label only on the largest bar (the axis, tooltip and table carry
 *    the rest); every bar shows its value on hover AND keyboard focus; every chart has a table view.
 */

const compact = n => {
  if (n === null || n === undefined || Number.isNaN(n)) return '–';
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e4) return `${(n / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
  return Math.round(n).toLocaleString();
};

/**
 * A clean top for the axis at or above `max` whose half is clean too (the middle gridline is labelled): 1, 1.2, 1.6, 2,
 * 3, 4, 5, 6, 8 or 10 times a power of ten. Fine steps keep the tallest bar near the top instead of half the chart empty.
 */
function niceMax(max) {
  if (!(max > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 1.2, 1.6, 2, 3, 4, 5, 6, 8, 10]) if (m * p >= max) return m * p;
  return 10 * p;
}

/** The numbers behind a chart, as a table (the accessible twin of every chart). */
export function ChartTable({ rows, columns, caption }) {
  return (
    <details className="mt-3 rounded-md border border-line bg-paper/50 px-3 py-2 text-[12.5px]">
      <summary className="cursor-pointer font-semibold text-ink-3">Show the numbers</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line text-muted">
              {columns.map(c => (
                <th key={c.key} scope="col" className={cn('py-1.5 pr-3 font-semibold', c.numeric && 'text-right')}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.key} className="border-b border-line last:border-b-0">
                {columns.map(c => (
                  <td key={c.key} className={cn('py-1.5 pr-3 text-ink', c.numeric && 'tabular text-right font-mono')}>
                    {c.render ? c.render(r) : r[c.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/**
 * Vertical columns over a fixed set of slots (24 hours, 7 days). `data`: [{ key, label, value, posts }] in slot order;
 * a slot with no posts draws nothing. `tickEvery` thins the slot labels so they never collide.
 */
export function ColumnChart({ data, valueName, tickEvery = 1, plotHeight = 150 }) {
  const [hover, setHover] = useState(null);
  const id = useId();
  const max = Math.max(0, ...data.map(d => d.value || 0));
  const top = niceMax(max);
  const best = data.reduce((b, d) => ((d.value || 0) > (b?.value || 0) ? d : b), null);
  const active = data.find(d => d.key === hover);

  return (
    <div className="relative">
      <div className="flex gap-2">
        {/* y-axis ticks: 0, half and the top */}
        <div className="relative w-9 shrink-0 font-mono text-[10.5px] text-muted" style={{ height: plotHeight }} aria-hidden="true">
          {[1, 0.5, 0].map(f => (
            <span key={f} className="tabular absolute right-0 -translate-y-1/2" style={{ top: `${(1 - f) * 100}%` }}>
              {compact(top * f)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: plotHeight }}>
            {/* hairline gridlines (solid) and the baseline */}
            {[0, 0.5].map(f => (
              <div key={f} className="absolute inset-x-0 border-t border-line" style={{ top: `${f * 100}%` }} aria-hidden="true" />
            ))}
            <div className="absolute inset-x-0 bottom-0 border-t border-line-strong" aria-hidden="true" />
            <ol className="absolute inset-0 flex items-end gap-[2px]" aria-label={valueName}>
              {data.map(d => {
                const h = d.value > 0 ? Math.max(2, (d.value / top) * plotHeight) : 0;
                const isBest = best && d.key === best.key && d.value > 0;
                return (
                  <li key={d.key} className="relative flex h-full min-w-0 flex-1 items-end justify-center">
                    {d.posts > 0 ? (
                      <button
                        type="button"
                        className="group relative flex h-full w-full items-end justify-center outline-none"
                        onPointerEnter={() => setHover(d.key)}
                        onPointerLeave={() => setHover(h0 => (h0 === d.key ? null : h0))}
                        onFocus={() => setHover(d.key)}
                        onBlur={() => setHover(h0 => (h0 === d.key ? null : h0))}
                        aria-describedby={hover === d.key ? `${id}-tip` : undefined}
                        aria-label={`${d.label}: ${compact(d.value)} ${valueName}, ${d.posts} post${d.posts === 1 ? '' : 's'}`}
                      >
                        {isBest && (
                          <span className="tabular absolute font-mono text-[10.5px] font-semibold text-ink" style={{ bottom: h + 3 }} aria-hidden="true">
                            {compact(d.value)}
                          </span>
                        )}
                        <span
                          className={cn('block w-full max-w-[24px] rounded-t-[4px] bg-viz transition-[filter] group-hover:brightness-110 group-focus-visible:ring-2 group-focus-visible:ring-ink', hover && hover !== d.key && 'opacity-60')}
                          style={{ height: h }}
                          aria-hidden="true"
                        />
                      </button>
                    ) : (
                      <span className="sr-only">{`${d.label}: no posts`}</span>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
          {/* slot labels (the x-axis band is part of the chart's height: nothing is cut off) */}
          <div className="mt-1.5 flex gap-[2px]" aria-hidden="true">
            {data.map((d, i) => (
              <span key={d.key} className="min-w-0 flex-1 text-center font-mono text-[10.5px] text-muted">
                {i % tickEvery === 0 ? d.short ?? d.label : ''}
              </span>
            ))}
          </div>
        </div>
      </div>
      {active && (
        <div id={`${id}-tip`} role="tooltip" className="pointer-events-none absolute right-0 top-0 rounded-md border border-line bg-surface px-3 py-2 shadow-soft">
          <p className="text-[14px] font-bold text-ink">
            {compact(active.value)} <span className="text-[12px] font-medium text-muted">{valueName}</span>
          </p>
          <p className="text-[12px] text-muted">
            {active.label} · {active.posts} post{active.posts === 1 ? '' : 's'}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Ranked horizontal bars, largest first: a name, a bar and a figure per row (bars aligned; the bar drops under the
 * name on narrow screens). `data`: [{ key, label, value, posts, note? }].
 */
export function BarList({ data, valueName, empty }) {
  const max = Math.max(0, ...data.map(d => d.value || 0));
  if (!data.length) return <p className="py-6 text-center text-[13px] text-muted">{empty}</p>;
  return (
    <ul className="space-y-2.5" aria-label={valueName}>
      {data.map(d => (
        <li
          key={d.key}
          tabIndex={0}
          className="group grid grid-cols-1 items-center gap-x-3 gap-y-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ink sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto]"
          title={`${d.label}: ${compact(d.value)} ${valueName} (${d.posts} post${d.posts === 1 ? '' : 's'})`}
          aria-label={`${d.label}: ${compact(d.value)} ${valueName}, ${d.posts} post${d.posts === 1 ? '' : 's'}`}
        >
          <span className="truncate text-[13px] font-semibold text-ink">{d.label}</span>
          <span className="block h-3 w-full" aria-hidden="true">
            <span className="block h-full rounded-r-[4px] bg-viz transition-[filter] group-hover:brightness-110" style={{ width: `${max > 0 ? Math.max(1.5, ((d.value || 0) / max) * 100) : 0}%` }} />
          </span>
          <span className="whitespace-nowrap text-right text-[12.5px] text-muted">
            <strong className="text-ink">{compact(d.value)}</strong> · {d.posts} post{d.posts === 1 ? '' : 's'}
          </span>
        </li>
      ))}
    </ul>
  );
}

export { compact };
