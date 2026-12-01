import React, { useEffect, useState } from 'react';
import { Clapperboard, Download, Instagram, RefreshCw, Sparkles, ZoomIn } from 'lucide-react';
import { API_BASE } from '../../api';
import { videoApi } from '../../lib/studioApi';
import { Alert, Button, Card, CardHeader, Chips, Select, Skeleton, formatBytes } from '../../ui';

const STYLES = [
  { value: 'reveal', label: 'Punchline reveal', icon: Sparkles, title: 'The meme with the reaction hidden, then the punchline appears' },
  { value: 'zoom', label: 'Slow zoom', icon: ZoomIn, title: 'The whole meme with a slow push-in' }
];

/**
 * A 9:16 video of the version on screen, for Instagram Reels and WhatsApp Status: make it, watch it, download it, or
 * post it as a Reel (now or planned). The server makes it with ffmpeg; when ffmpeg is missing this says how to add it.
 */
export default function VideoPanel({ memeId, version, onPostReel }) {
  const [status, setStatus] = useState(null);
  const [video, setVideo] = useState(undefined); // undefined = loading, null = none yet
  const [style, setStyle] = useState('reveal');
  const [seconds, setSeconds] = useState(8);
  const [making, setMaking] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    setVideo(undefined);
    setError(null);
    Promise.all([videoApi.status().catch(() => null), videoApi.get(memeId, version).catch(() => null)]).then(([s, v]) => {
      if (!alive) return;
      setStatus(s);
      setVideo(v);
      if (v?.style) setStyle(v.style);
    });
    return () => {
      alive = false;
    };
  }, [memeId, version]);

  const make = async () => {
    setMaking(true);
    setError(null);
    try {
      setVideo(await videoApi.make(memeId, { version, style, seconds }));
    } catch (err) {
      setError(err.message);
      if (err.code === 'video_unavailable') setStatus(s => ({ ...(s || {}), available: false, problem: err.message }));
    } finally {
      setMaking(false);
    }
  };

  const recheck = async () => {
    setChecking(true);
    try {
      setStatus(await videoApi.status(true));
    } catch (err) {
      setError(err.message);
    } finally {
      setChecking(false);
    }
  };

  const unavailable = status && !status.available;

  return (
    <Card pad="md">
      <CardHeader icon={Clapperboard} title="Video for Reels and Status" description="A 9:16 video of this version, a few seconds long, for Instagram Reels and WhatsApp Status." />

      {video === undefined ? (
        <Skeleton className="h-24 w-full !rounded-md" />
      ) : video ? (
        <div className="space-y-3">
          <div className="stage-dots mx-auto flex aspect-[9/16] max-h-[420px] items-center justify-center rounded-lg border-2 border-ink p-2">
            <video key={video.createdAt} src={`${API_BASE}${video.url}`} className="max-h-full max-w-full rounded-sm border-2 border-ink bg-ink" controls muted playsInline loop preload="metadata" />
          </div>
          <p className="text-center font-mono text-[11.5px] text-muted">
            {video.style === 'reveal' ? 'Punchline reveal' : 'Slow zoom'} · {video.seconds}s · {formatBytes(video.bytes)} · v{version}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <Button as="a" variant="dark" href={`${API_BASE}${video.url}`} download={`kanyaraasi_${String(memeId).slice(0, 8)}_v${version}.mp4`} leftIcon={<Download className="h-4 w-4" />}>
              MP4
            </Button>
            <Button variant="primary" onClick={() => onPostReel(video.url)} leftIcon={<Instagram className="h-4 w-4" />}>
              Post as Reel
            </Button>
          </div>
          <details className="group rounded-md border border-line bg-paper/60 px-3 py-2">
            <summary className="cursor-pointer text-[13px] font-semibold text-ink">Make it again differently</summary>
            <div className="mt-3 space-y-3">
              <Chips label="Video style" size="sm" tone="marker" value={style} onChange={setStyle} options={STYLES} />
              <div className="flex items-center gap-2.5">
                <Select aria-label="Length" value={seconds} onChange={e => setSeconds(Number(e.target.value))} className="!w-auto !py-2 !text-[13px]">
                  {[6, 8, 10, 15].map(s => (
                    <option key={s} value={s}>
                      {s} seconds
                    </option>
                  ))}
                </Select>
                <Button variant="secondary" onClick={make} loading={making} disabled={unavailable} leftIcon={<RefreshCw className="h-4 w-4" />}>
                  Make again
                </Button>
              </div>
            </div>
          </details>
        </div>
      ) : (
        <div className="space-y-3">
          {unavailable ? (
            <Alert
              tone="warn"
              title="This server cannot make videos yet"
              action={
                <Button size="sm" variant="secondary" onClick={recheck} loading={checking}>
                  Check again
                </Button>
              }
            >
              {status.problem}
            </Alert>
          ) : (
            <>
              <Chips label="Video style" size="sm" tone="marker" value={style} onChange={setStyle} options={STYLES} />
              <div className="flex flex-wrap items-center gap-2.5">
                <Select aria-label="Length" value={seconds} onChange={e => setSeconds(Number(e.target.value))} className="!w-auto !py-2 !text-[13px]">
                  {[6, 8, 10, 15].map(s => (
                    <option key={s} value={s}>
                      {s} seconds
                    </option>
                  ))}
                </Select>
                <Button variant="dark" className="flex-1" onClick={make} loading={making} leftIcon={<Clapperboard className="h-4 w-4" />}>
                  {making ? 'Making the video…' : 'Make video'}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
      {error && !unavailable && (
        <Alert tone="bad" className="mt-3">
          {error}
        </Alert>
      )}
    </Card>
  );
}
