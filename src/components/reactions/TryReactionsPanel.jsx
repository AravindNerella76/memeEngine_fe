import React, { useState } from 'react';
import { Check, Shuffle, Smile, Sparkles } from 'lucide-react';
import { smartReactionsApi } from '../../lib/studioApi';
import { folderLabel } from '../../lib/reactionLibrary';
import { Alert, Badge, Button, Card, CardHeader, Skeleton, cn } from '../../ui';

/**
 * "Try other reactions": pictures from the reaction library that fit this meme's punchline, each shown as the whole meme
 * with that picture in the reaction panel. Keeping one makes the next version; nothing else about the meme changes.
 */
export default function TryReactionsPanel({ meme, isCurrent, onApplied }) {
  const memeId = meme.memeId || meme.id;
  const [state, setState] = useState({ phase: 'idle', items: [], previews: {}, folders: [], interpreter: null, note: null });
  const [error, setError] = useState(null);
  const [applying, setApplying] = useState(null);

  const load = async (more = false) => {
    setError(null);
    setState(s => ({ ...s, phase: more ? 'more' : 'loading' }));
    try {
      const exclude = more ? state.items.map(i => i.imageId) : [];
      const r = await smartReactionsApi.suggest({ punchline: meme.content?.punchline || '', headline: meme.content?.headline, context: meme.content?.reactionContext, limit: 4, excludeIds: exclude });
      if (!r.items.length) {
        setState(s => ({ ...s, phase: 'done', note: r.note || (more ? 'No more pictures fit this punchline.' : 'No library pictures fit this punchline yet.'), interpreter: r.interpreter, folders: r.folders }));
        return;
      }
      const shown = r.items.slice(0, 4);
      const pv = await smartReactionsApi.previews(memeId, shown.map(i => i.imageId));
      const previews = Object.fromEntries(pv.previews.map(p => [p.imageId, p]));
      setState(s => ({
        phase: 'done',
        items: more ? [...s.items, ...shown] : shown,
        previews: { ...(more ? s.previews : {}), ...previews },
        folders: r.folders,
        interpreter: r.interpreter,
        note: r.note || null
      }));
    } catch (err) {
      setError(err.message);
      setState(s => ({ ...s, phase: s.items.length ? 'done' : 'idle' }));
    }
  };

  const keep = async item => {
    setApplying(item.imageId);
    setError(null);
    try {
      const updated = await smartReactionsApi.apply(memeId, item.imageId, meme.currentVersion || 1);
      setState({ phase: 'idle', items: [], previews: {}, folders: [], interpreter: null, note: null });
      onApplied(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setApplying(null);
    }
  };

  const busy = state.phase === 'loading' || state.phase === 'more';

  return (
    <Card pad="md">
      <CardHeader
        icon={Smile}
        title="Try other reactions"
        description="Pictures from your reaction library that fit this punchline, shown in the meme. Keep one to make it the next version."
        actions={
          state.phase === 'idle' && (
            <Button variant="dark" size="sm" onClick={() => load(false)} disabled={!isCurrent} title={!isCurrent ? 'Go to the newest version first' : undefined} leftIcon={<Sparkles className="h-4 w-4" />}>
              Suggest
            </Button>
          )
        }
      />
      {!isCurrent && state.phase === 'idle' && <p className="text-[12.5px] text-muted">Changes apply to the newest version. Restore this one first to change it.</p>}

      {state.phase === 'loading' && (
        <div className="grid grid-cols-2 gap-3" aria-busy="true" aria-label="Finding reactions">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="aspect-[4/5] !rounded-md" />
          ))}
        </div>
      )}

      {state.phase !== 'idle' && state.phase !== 'loading' && (
        <div className="space-y-3">
          {state.folders.length > 0 && (
            <p className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
              <Badge tone={state.interpreter === 'ai' ? 'marker' : 'outline'} size="sm">
                {state.interpreter === 'ai' ? 'AI pick' : 'From the words'}
              </Badge>
              {state.folders.map(f => (
                <span key={f.category} title={f.why}>
                  {folderLabel(f.category)}
                </span>
              ))}
            </p>
          )}
          {state.note && <p className="text-[12.5px] text-muted">{state.note}</p>}
          <ul className="grid grid-cols-2 gap-3">
            {state.items.map(item => {
              const pv = state.previews[item.imageId];
              return (
                <li key={item.imageId} className="flex flex-col gap-1.5">
                  <div className={cn('overflow-hidden rounded-md border-2 border-ink bg-ink', applying === item.imageId && 'opacity-60')}>
                    {pv?.image ? <img src={pv.image} alt={`The meme with a picture from ${folderLabel(item.category)}`} className="block w-full" loading="lazy" decoding="async" /> : <div className="grid aspect-[4/5] place-items-center p-3 text-center text-[12px] text-paper/70">{pv?.error || 'No preview'}</div>}
                  </div>
                  <p className="line-clamp-2 text-[11.5px] leading-snug text-muted" title={item.why}>
                    {item.why}
                  </p>
                  <Button size="sm" variant="secondary" onClick={() => keep(item)} loading={applying === item.imageId} disabled={Boolean(applying) || !pv?.image} leftIcon={<Check className="h-3.5 w-3.5" />}>
                    Keep this
                  </Button>
                </li>
              );
            })}
          </ul>
          <div className="flex justify-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => load(true)} loading={state.phase === 'more'} disabled={busy || Boolean(applying)} leftIcon={<Shuffle className="h-4 w-4" />}>
              More ideas
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setState({ phase: 'idle', items: [], previews: {}, folders: [], interpreter: null, note: null })} disabled={Boolean(applying)}>
              Close
            </Button>
          </div>
        </div>
      )}
      {error && (
        <Alert tone="bad" className="mt-3">
          {error}
        </Alert>
      )}
    </Card>
  );
}
