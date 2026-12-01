import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Square } from 'lucide-react';
import { smartReactionsApi } from '../../lib/studioApi';
import { refreshReactions } from '../../lib/reactionLibrary';
import { Button, useToast } from '../../ui';

/**
 * "Auto-tag with AI": the AI looks at every picture that has no AI tags yet and notes its moods, what is happening, and
 * any text printed on it (never who the people are; the owner's own tags are never changed). Runs on the server in the
 * background; this shows its progress and can stop it.
 */
export default function AutoTagButton({ disabled, onFinished }) {
  const toast = useToast();
  const [status, setStatus] = useState(null);
  const [starting, setStarting] = useState(false);
  const wasRunning = useRef(false);

  // where things stand (also after a reload while a run is going)
  useEffect(() => {
    smartReactionsApi.tagStatus().then(setStatus, () => {});
  }, []);

  // follow a running job
  useEffect(() => {
    if (!status?.running) return undefined;
    wasRunning.current = true;
    const t = setInterval(() => smartReactionsApi.tagStatus().then(setStatus, () => {}), 2000);
    return () => clearInterval(t);
  }, [status?.running]);

  useEffect(() => {
    if (status && !status.running && wasRunning.current) {
      wasRunning.current = false;
      refreshReactions();
      onFinished?.();
      if (status.tagged) toast.success(`Tagged ${status.tagged} picture${status.tagged === 1 ? '' : 's'}${status.failed ? ` (${status.failed} could not be tagged${status.lastError ? `: ${status.lastError}` : ''})` : ''}${status.remaining ? `. ${status.remaining} more on the next run.` : '.'}`);
      else if (status.failed) toast.error(status.lastError || 'The pictures could not be tagged.');
    }
  }, [status, onFinished, toast]);

  const start = async () => {
    setStarting(true);
    try {
      const r = await smartReactionsApi.startTagging({ onlyUntagged: true });
      setStatus(r.status);
      if (!r.started && !r.status.running) toast.info('Every picture already has AI tags.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setStarting(false);
    }
  };

  const stop = async () => {
    try {
      setStatus(await smartReactionsApi.stopTagging());
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (status?.running) {
    return (
      <Button variant="secondary" onClick={stop} leftIcon={<Square className="h-3.5 w-3.5" />} title="Stop auto-tagging">
        <span role="status">
          Tagging {status.done} of {status.total}
        </span>
      </Button>
    );
  }
  return (
    <Button variant="secondary" onClick={start} loading={starting} disabled={disabled} leftIcon={<Sparkles className="h-4 w-4" />} title="Let the AI tag moods, situations and printed text, so search and suggestions work better">
      Auto-tag with AI
    </Button>
  );
}
