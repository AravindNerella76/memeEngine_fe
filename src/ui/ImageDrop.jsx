import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link2, RefreshCw, Trash2, Upload } from 'lucide-react';
import Button from './Button';
import { Kbd } from './Badge';
import { MOD_KEY } from '../app/platform';
import { cn } from './cn';
import Spinner from './Spinner';
import PhoneUploadButton from './PhoneUpload';
import { ACCEPT_PICTURES, isHeicFile, isPictureFile, toBrowserImage } from '../lib/heic';
import { instagramPictureFile } from '../lib/instagramLink';

export function formatBytes(n) {
  if (typeof n !== 'number' || Number.isNaN(n)) return '';
  if (n >= 1048576) return `${(n / 1048576).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** Any picture the studio takes, iPhone photos (HEIC) included: they are converted when picked (see lib/heic.js). */
export const isImageFile = isPictureFile;
export const makeImageItem = file => ({ file, preview: URL.createObjectURL(file), name: file.name });

/** State for one picked image. Frees the browser's preview URL when the image is replaced or the page closes. */
export function useImageSlot() {
  const [item, setItem] = useState(null);
  const latest = useRef(null);
  latest.current = item;
  const set = useCallback(next => {
    const prev = latest.current;
    if (prev?.preview && prev.preview !== next?.preview) URL.revokeObjectURL(prev.preview);
    setItem(next);
  }, []);
  useEffect(
    () => () => {
      if (latest.current?.preview) URL.revokeObjectURL(latest.current.preview);
    },
    []
  );
  return [item, set];
}

/**
 * "…or an Instagram post link": the post's picture becomes the picked image (with a note when only a preview was
 * available). Folded away until asked for, so the drop zone stays the main way in.
 */
function LinkRow({ disabled, onPicked, onReject, compact }) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const use = async e => {
    e.preventDefault();
    if (!link.trim() || busy) return;
    setBusy(true);
    try {
      const { file, note } = await instagramPictureFile(link.trim());
      onPicked({ ...makeImageItem(file), note });
      setLink('');
      setOpen(false);
    } catch (err) {
      onReject?.(err.message);
    } finally {
      setBusy(false);
    }
  };
  if (!open) {
    return (
      <button type="button" disabled={disabled} onClick={() => setOpen(true)} className={cn('inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-3 underline decoration-marker decoration-2 underline-offset-2 hover:text-ink disabled:opacity-50', compact ? '' : 'mx-auto')}>
        <Link2 className="h-3.5 w-3.5" aria-hidden="true" /> or use an Instagram post link
      </button>
    );
  }
  return (
    <form onSubmit={use} className="flex gap-2">
      <input
        type="url"
        inputMode="url"
        autoFocus
        value={link}
        onChange={e => setLink(e.target.value)}
        placeholder="https://www.instagram.com/p/…"
        aria-label="Instagram post link"
        className="field min-w-0 flex-1 !py-2 font-mono !text-[13px]"
        disabled={busy || disabled}
      />
      <Button type="submit" variant="dark" size="sm" className="h-[42px]" loading={busy} disabled={!link.trim() || disabled}>
        Use
      </Button>
      <Button type="button" variant="ghost" size="sm" className="h-[42px]" onClick={() => setOpen(false)} disabled={busy}>
        Cancel
      </Button>
    </form>
  );
}

/**
 * Drop zone / picked-image card. Accepts a click, a drag from the desktop, (via the parent) a paste, or an Instagram post
 * link (`allowLink`).
 * value: { file, preview, name, note? } | null     onChange(next | null)     onReject(message)
 */
export default function ImageDrop({ value, onChange, onReject, title, hint, icon: Icon = Upload, thumbClass = 'h-28 w-24', showPasteHint, disabled, note, className, allowLink = true }) {
  const [over, setOver] = useState(false);
  const [dims, setDims] = useState(null);
  const [converting, setConverting] = useState(null); // the iPhone photo being turned into a JPEG
  const depth = useRef(0);

  useEffect(() => {
    if (!value?.preview) {
      setDims(null);
      return undefined;
    }
    let live = true;
    const img = new Image();
    img.onload = () => live && setDims({ w: img.naturalWidth, h: img.naturalHeight });
    img.src = value.preview;
    return () => {
      live = false;
    };
  }, [value?.preview]);

  const take = async files => {
    const file = files && files[0];
    if (!file || converting) return;
    if (!isPictureFile(file)) {
      onReject?.('That file is not an image. Use a JPG, PNG, WEBP or iPhone (HEIC) photo.');
      return;
    }
    if (!isHeicFile(file)) {
      onChange(makeImageItem(file));
      return;
    }
    setConverting(file.name || 'photo.heic');
    try {
      onChange(makeImageItem(await toBrowserImage(file)));
    } catch (e) {
      onReject?.(e.message);
    } finally {
      setConverting(null);
    }
  };

  const drag = {
    onDragEnter: e => {
      e.preventDefault();
      depth.current += 1;
      setOver(true);
    },
    onDragOver: e => e.preventDefault(),
    onDragLeave: () => {
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setOver(false);
    },
    onDrop: e => {
      e.preventDefault();
      depth.current = 0;
      setOver(false);
      if (!disabled) take(e.dataTransfer.files);
    }
  };

  const input = (
    <input
      type="file"
      accept={ACCEPT_PICTURES}
      className="sr-only"
      disabled={disabled || Boolean(converting)}
      onChange={e => {
        take(e.target.files);
        e.target.value = '';
      }}
    />
  );

  if (!value) {
    const zone = (
      <label
        {...drag}
        className={cn(
          'group relative flex flex-col items-center justify-center gap-3.5 rounded-lg border-2 border-dashed px-6 py-10 text-center transition-all duration-150 focus-within:ring-[3px] focus-within:ring-marker',
          over ? 'scale-[1.01] border-ink bg-marker-soft' : 'border-line-strong bg-paper/50 hover:border-ink hover:bg-marker-soft/50',
          disabled && 'pointer-events-none opacity-50',
          converting && 'pointer-events-none border-ink bg-marker-soft/60',
          className
        )}
      >
        {input}
        <span className={cn('grid h-12 w-12 place-items-center rounded-md border-2 border-ink bg-marker shadow-hard-sm transition-transform duration-200 group-hover:-rotate-3 group-hover:scale-105', over && '-rotate-6 scale-110')} aria-hidden="true">
          {converting ? <Spinner className="h-5 w-5 text-ink" /> : <Icon className="h-5 w-5 text-ink" />}
        </span>
        <span aria-live="polite">
          <span className="block text-[15px] font-semibold text-ink">{converting ? 'Converting your iPhone photo…' : over ? 'Drop it here' : title}</span>
          <span className="mt-1 block max-w-xs text-[13px] leading-snug text-muted">{converting ? `${converting} is HEIC, which most browsers cannot show. Turning it into a JPEG at full quality.` : hint}</span>
        </span>
        {showPasteHint && (
          <span className="kbd-hint inline-flex items-center gap-1.5 text-[12px] text-muted">
            <Kbd>{MOD_KEY}</Kbd>
            <Kbd>V</Kbd>
            <span>pastes a screenshot (or an Instagram link) straight in</span>
          </span>
        )}
      </label>
    );
    if (!allowLink) return zone;
    return (
      <div className="flex flex-col gap-2">
        {zone}
        <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
          <LinkRow disabled={disabled} onPicked={onChange} onReject={onReject} />
          <PhoneUploadButton disabled={disabled || Boolean(converting)} onPick={file => take([file])} />
        </div>
      </div>
    );
  }

  return (
    <div {...drag} className={cn('relative flex items-center gap-4 rounded-lg border border-line bg-paper/60 p-3 transition-colors', over && 'border-ink bg-marker-soft', className)}>
      <div className={cn('relative shrink-0 overflow-hidden rounded border-2 border-ink bg-ink shadow-hard-sm', thumbClass)}>
        <img src={value.preview} alt="" className="h-full w-full object-cover" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold text-ink" title={value.name}>
          {value.name}
        </p>
        <p className="mt-0.5 font-mono text-[12px] text-muted">
          {dims ? `${dims.w} × ${dims.h}` : '…'}
          {value.file?.size ? ` · ${formatBytes(value.file.size)}` : ''}
        </p>
        {note && <p className="mt-1 text-[12px] leading-snug text-muted">{note}</p>}
        {value.note && <p className="mt-1 text-[12px] font-medium leading-snug text-warn">{value.note}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            as="label"
            variant="secondary"
            size="sm"
            disabled={disabled}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            className="focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink"
          >
            Replace
            {input}
          </Button>
          <Button variant="ghost" size="sm" disabled={disabled} onClick={() => onChange(null)} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>
            Remove
          </Button>
        </div>
        <div className="mt-2">
          <PhoneUploadButton disabled={disabled} onPick={file => take([file])} />
        </div>
        {allowLink && (
          <div className="mt-2">
            <LinkRow compact disabled={disabled} onPicked={onChange} onReject={onReject} />
          </div>
        )}
      </div>
      {over && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-lg bg-marker/90 text-[14px] font-bold text-ink">Drop to replace</div>
      )}
    </div>
  );
}
