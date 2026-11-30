import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarClock, ChevronLeft, ChevronRight, Clapperboard, ExternalLink, ImageIcon, RefreshCw, Send, Sparkles, X } from 'lucide-react';
import { API_BASE } from '../../api';
import { POST_STATUS, insightsApi, localInputToIso, scheduleApi, toLocalInput, whenText } from '../../lib/studioApi';
import { Alert, Badge, Button, Card, CardHeader, Dialog, EmptyState, Input, PageHeader, Skeleton, Textarea, cn, useConfirm, useDocumentTitle, useToast } from '../../ui';

const DAY_MS = 86_400_000;

/** Monday 00:00 of the week `date` is in (the browser's own zone). */
function startOfWeek(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const shift = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - shift);
  return d;
}

const dayKey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Change the caption of a planned post. */
function CaptionDialog({ post, onClose, onSaved }) {
  const [caption, setCaption] = useState(post?.caption || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => setCaption(post?.caption || ''), [post]);
  if (!post) return null;
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      onSaved(await scheduleApi.update(post.postId, { caption }));
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog
      open
      onClose={saving ? () => {} : onClose}
      title="Change the caption"
      icon={Sparkles}
      size="lg"
      footer={
        <div className="flex justify-end gap-2.5">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} loading={saving} disabled={!caption.trim() || caption.length > 2200}>
            Save caption
          </Button>
        </div>
      }
    >
      <Textarea rows={9} value={caption} onChange={e => setCaption(e.target.value)} className="telugu-input !text-[15px]" aria-label="Caption" data-autofocus />
      <p className={cn('mt-1.5 text-right font-mono text-[12px]', caption.length > 2200 ? 'font-bold text-bad' : 'text-muted')}>{caption.length.toLocaleString()} / 2,200</p>
      {error && <Alert tone="bad">{error}</Alert>}
    </Dialog>
  );
}

/** One planned post: what, when, its state, and what can be done with it now. */
function PostCard({ post, onChanged, onEditCaption }) {
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const [retiming, setRetiming] = useState(false);
  const [when, setWhen] = useState(toLocalInput(post.scheduledFor));
  const status = POST_STATUS[post.status] || { label: post.status, tone: 'neutral' };
  const open = post.status === 'scheduled' || post.status === 'failed';

  const run = async (what, fn) => {
    setBusy(what);
    try {
      await fn();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  const postNow = () =>
    run('now', async () => {
      onChanged(await scheduleApi.publishNow(post.postId));
      toast.info('Posting it now. You will get a notification when it is on Instagram.');
    });

  const cancel = async () => {
    const ok = await confirm({ title: 'Cancel this planned post?', body: 'It will not be posted. You can plan it again later by giving it a new time.', confirmLabel: 'Cancel the post', cancelLabel: 'Keep it', tone: 'danger' });
    if (ok) run('cancel', async () => (await scheduleApi.cancel(post.postId), onChanged({ ...post, status: 'cancelled' })));
  };

  const saveTime = () =>
    run('time', async () => {
      const iso = localInputToIso(when);
      if (!iso) throw new Error('Choose a date and time.');
      onChanged(await scheduleApi.update(post.postId, { scheduledFor: iso }));
      setRetiming(false);
    });

  return (
    <li className={cn('flex gap-3 rounded-md border bg-surface p-3', post.status === 'failed' ? 'border-bad/40' : 'border-line')}>
      <Link to={`/meme/${post.memeId}`} className="shrink-0" title="Open the meme">
        {post.meme ? (
          <img src={`${API_BASE}${post.meme.thumbUrl}`} alt="" loading="lazy" decoding="async" className="h-[100px] w-20 rounded border-2 border-ink bg-ink object-cover" />
        ) : (
          <span className="grid h-[100px] w-20 place-items-center rounded border-2 border-dashed border-line-strong text-center text-[10px] text-muted">deleted</span>
        )}
      </Link>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[14px] font-bold text-ink">{whenText(post.scheduledFor)}</span>
          <Badge tone={status.tone} size="sm" dot>
            {status.label}
          </Badge>
          <Badge tone="outline" size="sm" icon={post.kind === 'reel' ? Clapperboard : ImageIcon}>
            {post.kind === 'reel' ? 'Reel' : 'Picture'} · v{post.versionNumber}
          </Badge>
          {post.attempts > 1 && post.status === 'scheduled' && (
            <Badge tone="warn" size="sm">
              retry {post.attempts}
            </Badge>
          )}
        </div>
        {post.meme?.headline && <p className="truncate text-[12.5px] font-semibold text-ink-3">{post.meme.headline}</p>}
        <p className="telugu-text line-clamp-2 whitespace-pre-line text-[12.5px] leading-snug text-muted">{post.caption}</p>
        {post.lastError && post.status !== 'published' && (
          <p className="flex items-start gap-1.5 text-[12px] font-medium text-bad">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {post.lastError}
          </p>
        )}
        {retiming ? (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Input type="datetime-local" value={when} min={toLocalInput(new Date(Date.now() + 2 * 60_000))} onChange={e => setWhen(e.target.value)} className="!w-auto !py-1.5 font-mono !text-[13px]" aria-label="New date and time" />
            <Button size="sm" variant="dark" onClick={saveTime} loading={busy === 'time'}>
              Save
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setRetiming(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {post.status === 'published' && post.permalink && (
              <Button as="a" size="sm" variant="secondary" href={post.permalink} target="_blank" rel="noreferrer noopener" rightIcon={<ExternalLink className="h-3 w-3" />}>
                View on Instagram
              </Button>
            )}
            {open && (
              <Button size="sm" variant={post.status === 'failed' ? 'primary' : 'secondary'} onClick={postNow} loading={busy === 'now'} leftIcon={<Send className="h-3.5 w-3.5" />}>
                {post.status === 'failed' ? 'Try again now' : 'Post now'}
              </Button>
            )}
            {(open || post.status === 'cancelled') && (
              <Button size="sm" variant="secondary" onClick={() => setRetiming(true)} leftIcon={<CalendarClock className="h-3.5 w-3.5" />}>
                {post.status === 'cancelled' ? 'Plan again' : 'Change time'}
              </Button>
            )}
            {open && (
              <Button size="sm" variant="secondary" onClick={() => onEditCaption(post)}>
                Caption
              </Button>
            )}
            {open && (
              <Button size="sm" variant="ghost" onClick={cancel} loading={busy === 'cancel'} leftIcon={<X className="h-3.5 w-3.5" />}>
                Cancel
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * The content calendar: what goes out on Instagram this week (and which posts need attention), with the times that
 * work best for the page. The server posts on time even with every app closed.
 */
export default function PlannerPage() {
  useDocumentTitle('Planner');
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [week, setWeek] = useState({ loaded: false, items: [], counts: null, warnings: [] });
  const [failed, setFailed] = useState([]);
  const [times, setTimes] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const from = weekStart.toISOString();
      const to = new Date(weekStart.getTime() + 7 * DAY_MS - 1).toISOString();
      const [w, f] = await Promise.all([scheduleApi.list({ from, to }), scheduleApi.list({ status: 'failed' })]);
      setWeek({ loaded: true, items: w.items, counts: w.counts, warnings: w.warnings });
      setFailed(f.items);
    } catch (err) {
      setError(err.message);
      setWeek(w => ({ ...w, loaded: true }));
    }
  }, [weekStart]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    insightsApi.bestTimes(6).then(setTimes, () => setTimes(null));
  }, []);
  // a post on its way changes state by itself: look again while one is "publishing" or due within the minute
  useEffect(() => {
    const soon = week.items.some(p => p.status === 'publishing' || (p.status === 'scheduled' && new Date(p.scheduledFor).getTime() - Date.now() < 60_000));
    if (!soon) return undefined;
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [week.items, load]);

  const replace = updated => {
    setWeek(w => ({ ...w, items: w.items.map(p => (p.postId === updated.postId ? { ...p, ...updated } : p)) }));
    setFailed(list => (updated.status === 'failed' ? list.map(p => (p.postId === updated.postId ? updated : p)) : list.filter(p => p.postId !== updated.postId)));
    setTimeout(load, 300); // a new time may move it to another week
  };

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(weekStart.getTime() + i * DAY_MS)), [weekStart]);
  const byDay = useMemo(() => {
    const m = new Map();
    for (const p of week.items) {
      const k = dayKey(new Date(p.scheduledFor));
      (m.get(k) || m.set(k, []).get(k)).push(p);
    }
    return m;
  }, [week.items]);
  const today = dayKey(new Date());
  const thisWeek = startOfWeek(new Date()).getTime() === weekStart.getTime();
  const label = `${days[0].toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${days[6].toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;

  return (
    <div>
      <PageHeader
        eyebrow="Instagram"
        title="Planner"
        description="Posts the studio will put on Instagram for you, at the time you chose, even with every app closed. Plan one from any meme with Schedule."
        actions={
          <Button variant="secondary" onClick={load} leftIcon={<RefreshCw className="h-4 w-4" />}>
            Refresh
          </Button>
        }
      />

      {week.warnings.map(w => (
        <Alert key={w} tone="warn" className="mb-4" action={<Link to="/settings?section=instagram" className="text-[13px] font-semibold underline decoration-marker decoration-2 underline-offset-2">Settings</Link>}>
          {w}
        </Alert>
      ))}
      {error && (
        <Alert tone="bad" className="mb-4">
          {error}
        </Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          {failed.length > 0 && (
            <Card pad="md" className="border-bad/40">
              <CardHeader icon={AlertTriangle} title="Needs your attention" description="These posts could not go out. The reason is under each one; fix it and try again, or give it a new time." />
              <ul className="space-y-2.5">
                {failed.map(p => (
                  <PostCard key={p.postId} post={p} onChanged={replace} onEditCaption={setEditing} />
                ))}
              </ul>
            </Card>
          )}

          <Card pad="md">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-micro uppercase text-muted">{thisWeek ? 'This week' : 'Week of'}</p>
                <h2 className="text-[18px] font-bold text-ink">{label}</h2>
              </div>
              <div className="flex items-center gap-1.5">
                <Button size="icon-sm" variant="secondary" onClick={() => setWeekStart(new Date(weekStart.getTime() - 7 * DAY_MS))} aria-label="Previous week">
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                {!thisWeek && (
                  <Button size="sm" variant="secondary" onClick={() => setWeekStart(startOfWeek(new Date()))}>
                    Today
                  </Button>
                )}
                <Button size="icon-sm" variant="secondary" onClick={() => setWeekStart(new Date(weekStart.getTime() + 7 * DAY_MS))} aria-label="Next week">
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {!week.loaded ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }, (_, i) => (
                  <Skeleton key={i} className="h-28 w-full !rounded-md" />
                ))}
              </div>
            ) : week.items.length === 0 ? (
              <EmptyState icon={CalendarClock} title="Nothing planned this week" className="!py-10">
                Open a meme and choose <strong>Schedule</strong> to plan it for a good time.
              </EmptyState>
            ) : (
              <ol className="space-y-5">
                {days.map(d => {
                  const posts = (byDay.get(dayKey(d)) || []).sort((a, b) => new Date(a.scheduledFor) - new Date(b.scheduledFor));
                  if (!posts.length) return null;
                  return (
                    <li key={d.toISOString()}>
                      <p className={cn('mb-2 flex items-center gap-2 font-mono text-micro uppercase', dayKey(d) === today ? 'font-bold text-ink' : 'text-muted')}>
                        {dayKey(d) === today && <span className="h-2 w-2 rounded-full bg-marker ring-[1.5px] ring-ink" aria-hidden="true" />}
                        {d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}
                      </p>
                      <ul className="space-y-2.5">
                        {posts.map(p => (
                          <PostCard key={p.postId} post={p} onChanged={replace} onEditCaption={setEditing} />
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>

        <aside className="space-y-4">
          {week.counts && (
            <Card pad="sm">
              <dl className="grid grid-cols-3 gap-2 text-center">
                {[
                  ['Planned', week.counts.scheduled + week.counts.publishing],
                  ['Posted', week.counts.published],
                  ['Failed', week.counts.failed]
                ].map(([k, v]) => (
                  <div key={k} className="rounded-md bg-paper-2/70 p-2">
                    <dd className="tabular text-[22px] font-extrabold text-ink">{v}</dd>
                    <dt className="font-mono text-micro uppercase text-muted">{k}</dt>
                  </div>
                ))}
              </dl>
            </Card>
          )}
          <Card pad="md">
            <CardHeader icon={Sparkles} title="Good times to post" description={times?.basis === 'your posts' ? 'When your own posts got the most likes, comments, saves and shares.' : 'Evening times that suit a Telugu audience, until your own posts show what works best.'} />
            {times?.slots?.length ? (
              <ul className="space-y-1.5">
                {times.slots.map(s => (
                  <li key={s.at} className="flex items-center justify-between gap-2 rounded-md border border-line bg-paper/60 px-3 py-2 text-[13px]">
                    <span className="font-semibold text-ink">{whenText(s.at)}</span>
                    {s.posts > 0 && <span className="font-mono text-[11px] text-muted">{s.avgInteractions} avg</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <Skeleton className="h-24 w-full !rounded-md" />
            )}
            <p className="mt-3 text-[12px] text-muted">
              See what works on the <Link to="/insights" className="font-semibold text-ink underline decoration-marker decoration-2 underline-offset-2">Insights</Link> page.
            </p>
          </Card>
        </aside>
      </div>

      <CaptionDialog post={editing} onClose={() => setEditing(null)} onSaved={replace} />
    </div>
  );
}
