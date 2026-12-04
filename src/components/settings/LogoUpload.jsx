import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Upload } from 'lucide-react';
import { API_BASE, apiFetch } from '../../api';
import { Button, useToast, PhoneUploadButton } from '../../ui';

/**
 * The logo stamped on memes: the one in use, a new upload, or back to the built-in one. Saved on the server at once
 * (not with the rest of Settings), and used from the next meme drawn. GET/POST/DELETE /api/brand/logo.
 */
export default function LogoUpload() {
  const [info, setInfo] = useState(null);
  const [src, setSrc] = useState(null);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      const res = await apiFetch(`${API_BASE}/api/brand/logo/info`);
      if (!res.ok) return; // an older server: the section simply shows no logo controls' state
      const next = await res.json();
      setInfo(next);
      if (next.source === 'none') return setSrc(null);
      const img = await apiFetch(`${API_BASE}/api/brand/logo`);
      if (img.ok) setSrc(URL.createObjectURL(await img.blob()));
    } catch {
      /* offline: try again on the next visit */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => () => src && URL.revokeObjectURL(src), [src]);

  const send = async (init, done) => {
    setBusy(true);
    try {
      const res = await apiFetch(`${API_BASE}/api/brand/logo`, init);
      const data = await res.json().catch(() => ({}));
      if (res.status === 404) throw new Error('This server is an older version that cannot change the logo yet. Restart it after updating.');
      if (!res.ok) throw new Error(data.message || `The logo could not be saved (status ${res.status}).`);
      toast.success(done);
      await load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const upload = file => {
    if (!file) return;
    const form = new FormData();
    form.append('image', file, file.name || 'logo.png');
    send({ method: 'POST', body: form }, 'New logo saved. The next meme you make uses it.');
  };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="grid h-24 w-56 place-items-center rounded border border-line-strong bg-[repeating-conic-gradient(#d4d4d4_0%_25%,#f4f4f4_0%_50%)] bg-[length:16px_16px] p-2">
        {src ? <img src={src} alt="Your logo" className="max-h-full max-w-full object-contain" /> : <span className="text-[12px] text-muted">No logo</span>}
      </div>
      <div className="space-y-2">
        <p className="text-[12px] text-muted">
          {info?.source === 'uploaded'
            ? `Your uploaded logo (${info.width} × ${info.height}).`
            : info?.source === 'built-in'
              ? 'The built-in logo.'
              : 'No logo yet.'}{' '}
          A PNG with a transparent background looks best. Its shape is kept.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="dark" size="sm" loading={busy} onClick={() => input.current?.click()} leftIcon={<Upload className="h-3.5 w-3.5" />}>
            Upload new logo
          </Button>
          <PhoneUploadButton disabled={busy} onPick={upload} />
          {info?.source === 'uploaded' && (
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => send({ method: 'DELETE' }, 'Back to the built-in logo.')} leftIcon={<RotateCcw className="h-3.5 w-3.5" />}>
              Use the built-in logo
            </Button>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        className="hidden"
        tabIndex={-1}
        onChange={e => {
          const f = e.target.files?.[0];
          e.target.value = '';
          upload(f);
        }}
      />
    </div>
  );
}
