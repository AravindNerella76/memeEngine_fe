import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarClock, Check, CheckCircle2, Clapperboard, Copy, ExternalLink, Hash, ImageIcon, Instagram, Sparkles, Upload } from 'lucide-react';
import { instagramApi } from './settings/settingsModel';
import { API_BASE } from '../api';
import { insightsApi, localInputToIso, scheduleApi, toLocalInput, videoApi, whenText } from '../lib/studioApi';
import { Alert, Badge, Button, Chips, Dialog, Input, Spinner, Textarea, cn } from '../ui';

const DEFAULT_HASHTAGS = [
  '#telugumemes',
  '#kanyaraasi_memes',
  '#telugucinema',
  '#tollywood',
  '#memes',
  '#telugujokes',
  '#trending',
  '#funnymemes',
  '#hyderabad',
  '#andhrapradesh'
];

/** The first suggested moment, else the next full hour at least 30 minutes away. */
function defaultWhen(slots) {
  if (slots?.length) return toLocalInput(slots[0].at);
  const d = new Date(Date.now() + 30 * 60_000);
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  return toLocalInput(d);
}

/**
 * Publish a meme version to Instagram: now, or at a chosen time (the server posts it then, with the studio closed).
 * When the version has a video, it can go out as a Reel instead of a picture post.
 */
export default function InstagramPublishModal({ isOpen, onClose, meme, versionNumber, onPublished, onScheduled, initialKind = 'image', initialMode = 'now', videoUrl = null }) {
  const [account, setAccount] = useState(null);
  const [loadingAccount, setLoadingAccount] = useState(true);

  // Caption state
  const [caption, setCaption] = useState('');
  const [selectedHashtags, setSelectedHashtags] = useState(['#telugumemes', '#kanyaraasi_memes', '#telugucinema', '#memes', '#trending']);
  const [customHashtag, setCustomHashtag] = useState('');

  // What and when
  const [kind, setKind] = useState(initialKind);
  const [mode, setMode] = useState('now');
  const [when, setWhen] = useState('');
  const [times, setTimes] = useState(null);

  // Publishing state
  const [publishing, setPublishing] = useState(false);
  const [publishProgress, setPublishProgress] = useState('');
  const [error, setError] = useState(null);
  const [publishResult, setPublishResult] = useState(null);
  const [scheduled, setScheduled] = useState(null);
  const [copied, setCopied] = useState(false);

  // Load connected Instagram account info and the suggested posting times
  useEffect(() => {
    if (!isOpen) return;

    setPublishResult(null);
    setScheduled(null);
    setError(null);
    setLoadingAccount(true);
    setKind(initialKind === 'reel' && videoUrl ? 'reel' : 'image');
    setMode(initialMode === 'later' ? 'later' : 'now');

    instagramApi
      .getAccount()
      .then(res => {
        if (res.connected && res.account) {
          setAccount(res.account);
        } else {
          setAccount(null);
        }
      })
      .catch(err => {
        setError(err.message || 'Could not verify Instagram connection.');
      })
      .finally(() => setLoadingAccount(false));

    insightsApi
      .bestTimes(4)
      .then(t => {
        setTimes(t);
        setWhen(defaultWhen(t.slots));
      })
      .catch(() => setWhen(w => w || defaultWhen()));
  }, [isOpen, initialKind, initialMode, videoUrl]);

  // Prepopulate caption from meme topic and punchline
  useEffect(() => {
    if (!meme) return;
    const punchline = meme.content?.punchline || '';
    const headline = meme.content?.headline || '';
    const topic = meme.content?.topic || '';

    const lines = [];
    if (punchline) lines.push(punchline);
    if (headline && headline !== punchline) lines.push(`\n${headline}`);
    // "Untitled meme" is the server's name for a meme made with no words: not caption material
    if (topic && topic !== headline && topic !== punchline && topic !== 'Untitled meme') lines.push(`\n📌 ${topic}`);
    lines.push('\nFollow @kanyaraasi_memes for more Telugu memes & comedy! 🎯');

    setCaption(lines.join('\n'));
  }, [meme]);

  if (!isOpen || !meme) return null;

  // Active version details
  const targetVerNum = versionNumber || meme.currentVersion || 1;
  const versions = meme.versions || [];
  const activeVer = versions.find(v => v.versionNumber === targetVerNum) || {
    outputUrls: meme.outputUrls,
    design: meme.design
  };

  const imageUrl = activeVer.outputUrls?.jpeg || activeVer.outputUrls?.png || meme.outputUrls?.jpeg || meme.outputUrls?.png;
  const fullImageUrl = `${API_BASE}${imageUrl}`;
  const isReel = kind === 'reel' && Boolean(videoUrl);
  const later = mode === 'later';

  // Full composite caption including hashtags
  const fullCaption = `${caption.trim()}\n\n${selectedHashtags.join(' ')}`.trim();
  const charCount = fullCaption.length;
  const hashtagCount = (fullCaption.match(/#[a-zA-Z0-9_]+/g) || []).length;

  const whenIso = later ? localInputToIso(when) : null;
  const whenProblem = later ? (!whenIso ? 'Choose a date and time.' : new Date(whenIso).getTime() < Date.now() + 60_000 ? 'Choose a time at least a minute from now (or post it now).' : null) : null;

  const toggleHashtag = tag => {
    if (selectedHashtags.includes(tag)) {
      setSelectedHashtags(selectedHashtags.filter(t => t !== tag));
    } else {
      if (hashtagCount >= 30) return;
      setSelectedHashtags([...selectedHashtags, tag]);
    }
  };

  const addCustomHashtag = e => {
    e.preventDefault();
    let tag = customHashtag.trim();
    if (!tag) return;
    if (!tag.startsWith('#')) tag = `#${tag}`;
    if (!selectedHashtags.includes(tag) && hashtagCount < 30) {
      setSelectedHashtags([...selectedHashtags, tag]);
    }
    setCustomHashtag('');
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(fullCaption);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handlePublish = async () => {
    if (!account) {
      setError('Please connect your Instagram account in Settings first.');
      return;
    }
    if (charCount > 2200) {
      setError('Caption exceeds Instagram 2,200 character limit.');
      return;
    }
    if (hashtagCount > 30) {
      setError('Instagram allows at most 30 hashtags per post.');
      return;
    }

    setPublishing(true);
    setError(null);
    setPublishProgress(isReel ? 'Sending the video to Instagram. Instagram prepares videos before posting them, which can take a few minutes…' : 'Uploading and creating the Instagram media container…');

    try {
      const res = isReel
        ? await videoApi.publishNow(meme.memeId || meme.id, { version: targetVerNum, caption: fullCaption })
        : await instagramApi.publish({
            memeId: meme.memeId || meme.id,
            versionNumber: targetVerNum,
            caption: fullCaption
          });

      setPublishResult(res);
      setPublishProgress('');
      if (onPublished && !isReel) onPublished(res);
    } catch (err) {
      setError(err.message || 'Failed to publish to Instagram. Check backend logs.');
      setPublishProgress('');
    } finally {
      setPublishing(false);
    }
  };

  const handleSchedule = async () => {
    if (whenProblem) {
      setError(whenProblem);
      return;
    }
    setPublishing(true);
    setError(null);
    try {
      const res = await scheduleApi.create({ memeId: meme.memeId || meme.id, versionNumber: targetVerNum, caption: fullCaption, scheduledFor: whenIso, kind: isReel ? 'reel' : 'image' });
      setScheduled(res);
      if (onScheduled) onScheduled(res.post);
    } catch (err) {
      setError(err.message || 'The post could not be planned.');
    } finally {
      setPublishing(false);
    }
  };

  const captionOk = charCount <= 2200 && hashtagCount <= 30 && caption.trim().length > 0;
  const canPublish = !publishing && account && captionOk;
  const canSchedule = !publishing && captionOk && !whenProblem;
  const done = publishResult || scheduled;

  return (
    <Dialog
      open
      onClose={publishing ? () => {} : onClose}
      size="xl"
      icon={Instagram}
      title={
        <span className="flex items-center gap-2.5">
          {later ? 'Plan an Instagram post' : 'Publish to Instagram'}
          <Badge tone="ink" mono size="sm">
            v{targetVerNum}
          </Badge>
        </span>
      }
      description={later ? 'The server posts it at the time you choose, even with the studio closed.' : 'Post this version straight to the feed.'}
      footer={
        done ? (
          <div className="flex justify-end">
            <Button variant="dark" onClick={onClose} data-autofocus>
              Close
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <Button variant="secondary" onClick={handleCopyCaption} leftIcon={copied ? <Check className="h-4 w-4 text-ok" /> : <Copy className="h-4 w-4" />}>
              {copied ? 'Copied' : 'Copy caption'}
            </Button>
            {later ? (
              <Button variant="primary" className="flex-1" onClick={handleSchedule} loading={publishing} disabled={!canSchedule} leftIcon={<CalendarClock className="h-4 w-4" />}>
                {publishing ? 'Planning…' : `Plan ${isReel ? 'Reel' : 'post'} for ${whenIso ? whenText(whenIso) : '…'}`}
              </Button>
            ) : (
              <Button variant="primary" className="flex-1" onClick={handlePublish} loading={publishing} disabled={!canPublish} leftIcon={<Upload className="h-4 w-4" />}>
                {publishing ? 'Publishing…' : isReel ? 'Post Reel now' : 'Publish now'}
              </Button>
            )}
          </div>
        )
      }
    >
      {scheduled ? (
        <div className="space-y-6 py-6 text-center">
          <span className="mx-auto grid h-16 w-16 -rotate-3 place-items-center rounded-lg border-2 border-ink bg-marker shadow-hard">
            <CalendarClock className="h-8 w-8" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h3 className="text-[24px] font-extrabold">Planned</h3>
            <p className="text-[14px] text-muted">
              {scheduled.post.kind === 'reel' ? 'The Reel' : 'The post'} goes out <strong className="text-ink">{whenText(scheduled.post.scheduledFor)}</strong>. You will get a notification when it is on Instagram.
            </p>
          </div>
          {scheduled.warnings?.map(w => (
            <Alert key={w} tone="warn" className="mx-auto max-w-md text-left">
              {w}
            </Alert>
          ))}
          <Button as={Link} to="/planner" variant="dark" onClick={onClose} leftIcon={<CalendarClock className="h-4 w-4" />}>
            Open the planner
          </Button>
        </div>
      ) : publishResult ? (
        <div className="space-y-6 py-6 text-center">
          <span className="mx-auto grid h-16 w-16 -rotate-3 place-items-center rounded-lg border-2 border-ink bg-marker shadow-hard">
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h3 className="text-[24px] font-extrabold">It's live</h3>
            <p className="text-[14px] text-muted">
              Your {isReel ? 'Reel' : 'meme'} is now on <strong className="text-ink">@{publishResult.username}</strong>.
            </p>
          </div>

          {publishResult.permalink && (
            <Button as="a" variant="dark" href={publishResult.permalink} target="_blank" rel="noreferrer noopener" leftIcon={<Instagram className="h-4 w-4" />} rightIcon={<ExternalLink className="h-3.5 w-3.5" />}>
              View post on Instagram
            </Button>
          )}

          <dl className="mx-auto max-w-sm space-y-1 rounded-md border border-line bg-paper/60 p-4 text-left text-[13px]">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Post ID</dt>
              <dd className="font-mono text-[12px]">{publishResult.mediaId}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Published</dt>
              <dd className="font-medium">{new Date(publishResult.publishedAt).toLocaleString()}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Version</dt>
              <dd className="font-mono text-[12px]">v{publishResult.versionNumber}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: image or video + target account */}
          <div className="space-y-4 lg:col-span-5">
            {isReel ? (
              <div className="stage-dots relative mx-auto flex aspect-[9/16] max-h-[60vh] items-center justify-center rounded-lg border-2 border-ink p-3">
                <video src={`${API_BASE}${videoUrl}`} className="max-h-full max-w-full rounded-sm border-2 border-ink bg-ink shadow-hard-marker" controls muted playsInline loop autoPlay />
                <span className="absolute bottom-2 right-2 rounded-full bg-ink/80 px-2 py-0.5 font-mono text-[10px] text-paper/80">9:16 · reel</span>
              </div>
            ) : (
              <div className="stage-dots relative flex aspect-[4/5] items-center justify-center rounded-lg border-2 border-ink p-3">
                <img src={fullImageUrl} alt="Meme to publish" className="max-h-full max-w-full rounded-sm border-2 border-ink bg-ink object-contain shadow-hard-marker" />
                <span className="absolute bottom-2 right-2 rounded-full bg-ink/80 px-2 py-0.5 font-mono text-[10px] text-paper/80">4:5 · feed</span>
              </div>
            )}

            <div className="flex items-center gap-3 rounded-md border border-line bg-paper/60 p-3.5">
              {loadingAccount ? (
                <span className="flex items-center gap-2 text-[13px] text-muted" role="status">
                  <Spinner /> Checking the account…
                </span>
              ) : account ? (
                <>
                  {account.profilePictureUrl ? (
                    <img src={account.profilePictureUrl} alt="" className="h-10 w-10 shrink-0 rounded-full border-2 border-ink object-cover" />
                  ) : (
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-purple-600 text-white">
                      <Instagram className="h-5 w-5" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate text-[14px] font-bold">
                      @{account.username} <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
                    </p>
                    <p className="font-mono text-[11px] text-muted">Connected · ready to publish</p>
                  </div>
                </>
              ) : (
                <span className="flex items-center gap-2 text-[13px] font-medium text-bad">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Not connected. Connect it in Settings → Instagram{later ? ' before the planned time.' : '.'}
                </span>
              )}
            </div>
          </div>

          {/* Right: what, when, caption, hashtags */}
          <div className="space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              {videoUrl && (
                <Chips
                  label="What to post"
                  size="sm"
                  tone="marker"
                  value={kind}
                  onChange={setKind}
                  options={[
                    { value: 'image', label: 'Picture post', icon: ImageIcon },
                    { value: 'reel', label: 'Reel (video)', icon: Clapperboard }
                  ]}
                />
              )}
              <Chips
                label="When to post"
                size="sm"
                tone="marker"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'now', label: 'Post now', icon: Upload },
                  { value: 'later', label: 'Schedule', icon: CalendarClock }
                ]}
              />
            </div>

            {later && (
              <div className="space-y-2.5 rounded-md border border-line bg-paper/60 p-3.5">
                <label htmlFor="ig-when" className="flex items-center gap-1.5 text-[13px] font-semibold">
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" /> Date and time
                </label>
                <Input id="ig-when" type="datetime-local" value={when} min={toLocalInput(new Date(Date.now() + 2 * 60_000))} onChange={e => setWhen(e.target.value)} invalid={Boolean(whenProblem)} className="font-mono !text-[14px]" />
                {times?.slots?.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[12px] text-muted">{times.basis === 'your posts' ? 'When your posts did best:' : 'Good evening times (until your own posts show what works best):'}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {times.slots.map(s => {
                        const value = toLocalInput(s.at);
                        return (
                          <button
                            key={s.at}
                            type="button"
                            onClick={() => setWhen(value)}
                            aria-pressed={when === value}
                            title={s.posts ? `${s.posts} earlier posts at this hour, ${s.avgInteractions} interactions on average` : undefined}
                            className={cn('rounded-full border px-3 py-1 text-[12px] font-semibold transition-all', when === value ? 'border-ink bg-marker-soft text-ink shadow-hard-sm' : 'border-line-strong bg-surface text-muted hover:border-ink hover:text-ink')}
                          >
                            {whenText(s.at)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {whenProblem && when && <p className="text-[12px] font-medium text-bad">{whenProblem}</p>}
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="ig-caption" className="flex items-center gap-1.5 text-[13px] font-semibold">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Caption
                </label>
                <span className={cn('tabular font-mono text-[12px]', charCount > 2200 ? 'font-bold text-bad' : charCount > 2000 ? 'font-semibold text-warn' : 'text-muted')}>
                  {charCount.toLocaleString()} / 2,200
                </span>
              </div>
              <Textarea
                id="ig-caption"
                rows={7}
                value={caption}
                onChange={e => setCaption(e.target.value)}
                placeholder="Write a caption for your meme…"
                className="telugu-input !text-[15px] !leading-relaxed"
                invalid={charCount > 2200}
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                  <Hash className="h-3.5 w-3.5" aria-hidden="true" /> Hashtags
                </span>
                <span className={cn('tabular font-mono text-[12px]', hashtagCount > 25 ? 'font-semibold text-warn' : 'text-muted')}>{hashtagCount} / 30</span>
              </div>

              <div className="thin-scrollbar flex max-h-32 flex-wrap gap-1.5 overflow-y-auto pb-1">
                {Array.from(new Set([...DEFAULT_HASHTAGS, ...selectedHashtags])).map(tag => {
                  const active = selectedHashtags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleHashtag(tag)}
                      aria-pressed={active}
                      className={cn(
                        'rounded-full border px-3 py-1 font-mono text-[12px] font-medium transition-all',
                        active ? 'border-ink bg-marker-soft text-ink shadow-hard-sm' : 'border-line-strong bg-surface text-muted hover:border-ink hover:text-ink'
                      )}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={addCustomHashtag} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={customHashtag}
                  onChange={e => setCustomHashtag(e.target.value)}
                  placeholder="Add your own hashtag"
                  aria-label="Add a custom hashtag"
                  className="field !py-2 font-mono !text-[13px]"
                />
                <Button type="submit" variant="secondary" disabled={!customHashtag.trim() || hashtagCount >= 30}>
                  Add
                </Button>
              </form>
            </div>

            {error && <Alert tone="bad">{error}</Alert>}
            {publishing && !later && (
              <Alert tone="info" icon={Upload}>
                <span role="status">{publishProgress || 'Publishing to Instagram…'}</span>
              </Alert>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
