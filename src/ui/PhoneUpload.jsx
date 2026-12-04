import React, { useEffect, useRef, useState } from 'react';
import { Smartphone } from 'lucide-react';
import Button from './Button';
import { Dialog } from './Dialog';
import Spinner from './Spinner';
import QrCode from '../auth/QrCode';
import { API_BASE, apiFetch } from '../api';

const BASE = `${API_BASE}/api/phone-upload`;
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;

/**
 * "Add from phone": a QR code that opens a send-only page on the phone; pictures sent there show up here and the one
 * clicked is used (with `multiple`, tick several and add them together). The link lasts a few minutes and is closed
 * with the dialog.
 */
function PhoneDialog({ multiple, onClose, onPick }) {
  const [ticked, setTicked] = useState([]); // picture ids, in the order they were ticked
  const [box, setBox] = useState(null); // { id, token, expiresInSeconds }
  const [pictures, setPictures] = useState([]); // { id, file, preview }
  const [error, setError] = useState('');
  const [round, setRound] = useState(0); // "new code" starts again
  const urls = useRef([]);

  useEffect(() => () => urls.current.forEach(u => URL.revokeObjectURL(u)), []);

  useEffect(() => {
    let live = true;
    let timer;
    let id = null;
    const have = new Set();
    setBox(null);
    setError('');

    const poll = async () => {
      try {
        const res = await apiFetch(`${BASE}/sessions/${id}`);
        if (res.status === 404) {
          if (live) setError('This code has ended.');
          return;
        }
        if (res.ok) {
          const { files } = await res.json();
          for (const f of files) {
            if (have.has(f.id)) continue;
            const got = await apiFetch(`${BASE}/sessions/${id}/files/${f.id}`);
            if (!got.ok || !live) continue;
            const blob = await got.blob();
            if (!live) return;
            const file = new File([blob], f.name, { type: blob.type });
            const preview = URL.createObjectURL(file);
            urls.current.push(preview);
            have.add(f.id);
            setPictures(list => [...list, { id: `${id}-${f.id}`, file, preview }]);
          }
        }
      } catch {
        /* offline for a moment: try again */
      }
      if (live) timer = setTimeout(poll, 2000);
    };

    // a short delay so React's double mount in development does not open two links
    timer = setTimeout(async () => {
      try {
        const res = await apiFetch(`${BASE}/sessions`, { method: 'POST' });
        if (!res.ok) throw new Error(res.status === 404 ? 'The server is an older version. Deploy the new one first.' : `Could not make a code (status ${res.status}).`);
        const made = await res.json();
        id = made.id;
        if (!live) {
          apiFetch(`${BASE}/sessions/${id}`, { method: 'DELETE' }).catch(() => {});
          return;
        }
        setBox(made);
        poll();
      } catch (e) {
        if (live) setError(e.message || 'Could not reach the server.');
      }
    }, 50);

    return () => {
      live = false;
      clearTimeout(timer);
      if (id) apiFetch(`${BASE}/sessions/${id}`, { method: 'DELETE' }).catch(() => {});
    };
  }, [round]);

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      icon={Smartphone}
      title="Add from your phone"
      description={`Scan the code with your phone's camera, choose photos, then ${multiple ? 'tick the ones to add' : 'click one here'}.`}
      footer={
        multiple && (
          <div className="flex justify-end">
            <Button
              variant="primary"
              disabled={!ticked.length}
              onClick={() => onPick(ticked.map(id => pictures.find(p => p.id === id)?.file).filter(Boolean))}
            >
              Add {ticked.length || ''} {ticked.length === 1 ? 'picture' : 'pictures'}
            </Button>
          </div>
        )
      }
    >
      <div className="flex flex-col items-center gap-4 text-center">
        {error ? (
          <>
            <p role="alert" className="text-[13px] text-bad">{error}</p>
            <Button size="sm" variant="secondary" onClick={() => setRound(r => r + 1)}>
              New code
            </Button>
          </>
        ) : box ? (
          <>
            <QrCode value={`${window.location.origin}/phone#${box.token}`} size={200} label="QR code that opens the upload page on your phone" className="rounded border border-line" />
            <p className="text-[12.5px] text-muted">The code works for {Math.round(box.expiresInSeconds / 60)} minutes and can only add pictures.</p>
            {LOCAL.test(window.location.hostname) && <p className="text-[12.5px] text-warn">You opened the studio as “localhost”, which your phone cannot reach. Use your hosted website address.</p>}
          </>
        ) : (
          <Spinner className="h-6 w-6 text-ink" />
        )}
        {pictures.length > 0 ? (
          <ul className="grid w-full grid-cols-3 gap-2">
            {pictures.map(p => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => (multiple ? setTicked(t => (t.includes(p.id) ? t.filter(id => id !== p.id) : [...t, p.id])) : onPick(p.file))}
                  aria-label={`${multiple ? 'Tick' : 'Use'} ${p.file.name}`}
                  aria-pressed={multiple ? ticked.includes(p.id) : undefined}
                  className={`relative block aspect-square w-full overflow-hidden rounded border-2 hover:border-ink focus-visible:border-ink ${ticked.includes(p.id) ? 'border-ink ring-[3px] ring-marker' : 'border-line'}`}
                >
                  <img src={p.preview} alt="" className="h-full w-full object-cover" />
                  {ticked.includes(p.id) && (
                    <span className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full border-2 border-ink bg-marker text-[12px] font-bold text-ink">{ticked.indexOf(p.id) + 1}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          box && !error && <p className="text-[13px] text-muted" role="status">Waiting for your photos…</p>
        )}
      </div>
    </Dialog>
  );
}

/** `onPick(file)`, or `onPick(files)` with `multiple`. `iconOnly` for tight rows next to a text field. */
export default function PhoneUploadButton({ disabled, onPick, multiple, iconOnly, label = 'add from your phone' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {iconOnly ? (
        <Button variant="ghost" size="icon-sm" disabled={disabled} onClick={() => setOpen(true)} aria-label={label} title={label}>
          <Smartphone className="h-4 w-4" />
        </Button>
      ) : (
        <button type="button" disabled={disabled} onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-3 underline decoration-marker decoration-2 underline-offset-2 hover:text-ink disabled:opacity-50">
          <Smartphone className="h-3.5 w-3.5" aria-hidden="true" /> {label}
        </button>
      )}
      {open && (
        <PhoneDialog
          multiple={multiple}
          onClose={() => setOpen(false)}
          onPick={picked => {
            setOpen(false);
            onPick(picked);
          }}
        />
      )}
    </>
  );
}
