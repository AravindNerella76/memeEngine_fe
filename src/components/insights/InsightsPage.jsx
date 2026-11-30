import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, CalendarClock, Clock, ExternalLink, Info, RefreshCw, TrendingUp } from 'lucide-react';
import { API_BASE } from '../../api';
import { browserTimeZone, insightsApi } from '../../lib/studioApi';
import { folderLabel } from '../../lib/reactionLibrary';
import { Alert, Button, Card, CardHeader, Chips, EmptyState, PageHeader, Skeleton, cn, friendlyDate, useDocumentTitle, useToast } from '../../ui';
import { BarList, ChartTable, ColumnChart, compact } from './charts';

const RANGES = [
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
  { value: 365, label: 'Year' }
];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** "20:00" or "8:00 PM", as the phone or computer shows times. */
const hourLabel = h => new Date(2026, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** One headline number (proportional figures: they are read alone, not in a column). */
function Stat({ label, value, note }) {
  return (
    <div className="rounded-md border border-line bg-surface p-3.5">
      <dt className="font-mono text-micro uppercase text-muted">{label}</dt>
      <dd className="mt-1 text-[26px] font-extrabold leading-none text-ink">{value}</dd>
      {note && <p className="mt-1 text-[11.5px] text-muted">{note}</p>}
    </div>
  );
}

/**
 * How the memes are doing on Instagram: headline numbers, which hours and days work, which kinds of memes and which
 * reaction folders get the most interactions, and the best posts. Numbers come from Instagram (refreshed every
 * 6 hours by the server, or now with Refresh).
 */
export default function InsightsPage() {
  useDocumentTitle('Insights');
  const toast = useToast();
  const [days, setDays] = useState(90);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await insightsApi.overview(days));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      const r = await insightsApi.refresh(true);
      if (r.problem) toast.error(r.problem);
      else toast.success(r.checked ? `Fresh numbers for ${r.updated} post${r.updated === 1 ? '' : 's'}${r.remaining ? ` (${r.remaining} more on the next refresh)` : ''}.` : 'Nothing to refresh yet.');
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRefreshing(false);
    }
  };

  const hours = useMemo(() => {
    const by = new Map((data?.byHour || []).map(b => [Number(b.key), b]));
    return Array.from({ length: 24 }, (_, h) => ({ key: String(h), label: hourLabel(h), short: String(h), value: by.get(h)?.avgInteractions || 0, posts: by.get(h)?.posts || 0 }));
  }, [data]);
  const weekdays = useMemo(() => {
    const by = new Map((data?.byWeekday || []).map(b => [Number(b.key), b]));
    return DAYS.map((d, i) => ({ key: String(i), label: d, value: by.get(i)?.avgInteractions || 0, posts: by.get(i)?.posts || 0 }));
  }, [data]);
  const toList = (buckets, label = b => b.label) => (buckets || []).map(b => ({ key: b.key, label: label(b), value: b.avgInteractions, posts: b.posts }));

  const t = data?.totals;
  const noReach = data?.needsInsightsPermission;
  const bestHours = data?.bestHours;

  return (
    <div>
      <PageHeader
        eyebrow="Instagram"
        title="Insights"
        description="How your memes are doing: which hours, days, meme types and reaction folders get the most likes, comments, saves and shares."
        actions={
          <Button variant="secondary" onClick={refresh} loading={refreshing} leftIcon={<RefreshCw className="h-4 w-4" />}>
            Refresh numbers
          </Button>
        }
      />

      {/* one filter row, above everything it scopes */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Chips label="Time range" value={days} onChange={setDays} options={RANGES} size="sm" />
        <span className="text-[12px] text-muted">
          Times in {browserTimeZone()}
          {data?.lastRefreshedAt ? ` · Instagram numbers: ${friendlyDate(data.lastRefreshedAt)}` : ''}
        </span>
      </div>

      {error && (
        <Alert tone="bad" className="mb-4">
          {error}
        </Alert>
      )}
      {data?.problem && (
        <Alert tone="warn" className="mb-4" action={<Link to="/settings?section=instagram" className="text-[13px] font-semibold underline decoration-marker decoration-2 underline-offset-2">Settings</Link>}>
          {data.problem}
        </Alert>
      )}
      {noReach && (
        <Alert tone="info" icon={Info} className="mb-4" title="Reach, saves and shares need one more permission">
          Instagram gives likes and comments with the current connection. For reach, saves and shares, add <code className="font-mono text-[12px]">instagram_manage_insights</code> to the app's Facebook Login for Business configuration in Meta's developer dashboard, then reconnect Instagram in Settings.
        </Alert>
      )}

      {!data && loading ? (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-24 w-full !rounded-lg" />
          <Skeleton className="h-64 w-full !rounded-lg" />
        </div>
      ) : data && t.posts === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No Instagram posts in this time yet"
          action={
            <Button as={Link} to="/planner" variant="dark" leftIcon={<CalendarClock className="h-4 w-4" />}>
              Open the planner
            </Button>
          }
        >
          Posts the studio puts on Instagram (now or planned) show up here with their numbers.
        </EmptyState>
      ) : data ? (
        <div className={cn('space-y-6 transition-opacity', loading && 'opacity-60')} aria-busy={loading || undefined}>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Posts" value={compact(t.posts)} note={t.withNumbers < t.posts ? `${t.withNumbers} with numbers` : undefined} />
            <Stat label="Likes" value={compact(t.likes)} />
            <Stat label="Comments" value={compact(t.comments)} />
            <Stat label="Reach" value={noReach && !t.reach ? '–' : compact(t.reach)} note={noReach && !t.reach ? 'needs permission' : 'accounts reached'} />
            <Stat label="Saves" value={noReach && !t.saved ? '–' : compact(t.saved)} />
            <Stat label="Shares" value={noReach && !t.shares ? '–' : compact(t.shares)} />
          </dl>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card pad="md">
              <CardHeader
                icon={Clock}
                title="Interactions per post, by posting hour"
                description={
                  bestHours?.basis === 'your posts'
                    ? `Best hours so far: ${bestHours.hours.map(h => hourLabel(h.hour)).join(', ')} (an hour needs two or more posts to count).`
                    : 'Post at a few different times: once two or more posts share an hour, the best hours show here and in the planner.'
                }
              />
              <ColumnChart data={hours} valueName="interactions per post" tickEvery={3} />
              <ChartTable
                caption="Interactions per post by posting hour"
                rows={hours.filter(h => h.posts > 0)}
                columns={[
                  { key: 'label', label: 'Hour' },
                  { key: 'posts', label: 'Posts', numeric: true },
                  { key: 'value', label: 'Interactions per post', numeric: true, render: r => compact(r.value) }
                ]}
              />
            </Card>

            <Card pad="md">
              <CardHeader icon={CalendarClock} title="Interactions per post, by day" />
              <ColumnChart data={weekdays} valueName="interactions per post" />
              <ChartTable
                caption="Interactions per post by day of the week"
                rows={weekdays.filter(d => d.posts > 0)}
                columns={[
                  { key: 'label', label: 'Day' },
                  { key: 'posts', label: 'Posts', numeric: true },
                  { key: 'value', label: 'Interactions per post', numeric: true, render: r => compact(r.value) }
                ]}
              />
            </Card>

            <Card pad="md">
              <CardHeader icon={BarChart3} title="Interactions per post, by meme type" />
              <BarList data={toList(data.byMemeType, b => b.label.replace(/^\w/, c => c.toUpperCase()))} valueName="interactions per post" empty="No meme types yet." />
            </Card>

            <Card pad="md">
              <CardHeader icon={BarChart3} title="Interactions per post, by reaction folder" description="Memes whose reaction picture came from your library." />
              <BarList data={toList(data.byReactionCategory, b => folderLabel(b.label))} valueName="interactions per post" empty="No posts used a picture from the reaction library yet." />
              {data.byKind.length > 1 && (
                <div className="mt-5 border-t border-line pt-4">
                  <p className="mb-2.5 font-mono text-micro uppercase text-muted">Pictures and Reels</p>
                  <BarList data={toList(data.byKind)} valueName="interactions per post" empty="" />
                </div>
              )}
            </Card>
          </div>

          <Card pad="md">
            <CardHeader icon={TrendingUp} title="Best posts" description="Most interactions (likes, comments, saves, shares) in this time." />
            <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.top.map((p, i) => (
                <li key={`${p.memeId}-${p.publishedAt}`} className="flex gap-3 rounded-md border border-line bg-paper/60 p-3">
                  <Link to={`/meme/${p.memeId}`} className="shrink-0" title="Open the meme">
                    <img src={`${API_BASE}${p.thumbUrl}`} alt="" loading="lazy" decoding="async" className="h-[90px] w-[72px] rounded border-2 border-ink bg-ink object-cover" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-micro uppercase text-muted">
                      #{i + 1} · {p.kind === 'reel' ? 'Reel' : 'Picture'} · {friendlyDate(p.publishedAt)}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[13px] font-semibold leading-snug text-ink">{p.headline || p.punchline}</p>
                    <p className="mt-1 text-[12px] text-muted">
                      <strong className="text-ink">{compact(p.interactions)}</strong> interactions · {compact(p.metrics?.likes)} likes
                      {typeof p.metrics?.reach === 'number' ? ` · ${compact(p.metrics.reach)} reach` : ''}
                    </p>
                    {p.permalink && (
                      <a href={p.permalink} target="_blank" rel="noreferrer noopener" className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-ink underline decoration-marker decoration-2 underline-offset-2">
                        Instagram <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
