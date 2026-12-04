import React, { useState } from 'react';
import { Upload } from 'lucide-react';
import { API_BASE } from '../api';
import { ACCEPT_PICTURES } from '../lib/heic';
import Spinner from '../ui/Spinner';

/**
 * The page the QR code opens on the phone (/phone#<token>). No sign-in: the token only lets it add pictures to the
 * computer that showed the code. The token stays after the "#", so it is never part of a request address or a log.
 */
export default function PhoneSendPage() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [sent, setSent] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const send = async list => {
    setBusy(true);
    setError('');
    for (const file of list) {
      const form = new FormData();
      form.append('image', file, file.name || 'photo.jpg');
      try {
        const res = await fetch(`${API_BASE}/api/phone-upload/send`, { method: 'POST', headers: { 'X-Upload-Token': token }, body: form });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setError(data.message || `That picture could not be sent (status ${res.status}).`);
          break;
        }
        setSent(n => n + 1);
      } catch {
        setError('Could not reach the server. Check the connection and try again.');
        break;
      }
    }
    setBusy(false);
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-5 px-5 py-10 text-center">
      <h1 className="font-display text-[24px] font-extrabold text-ink">Send photos to your computer</h1>
      {!token ? (
        <p role="alert" className="text-[14px] text-bad">Open this page by scanning the QR code on your computer.</p>
      ) : (
        <>
          <label className="flex w-full cursor-pointer flex-col items-center gap-3 rounded-lg border-2 border-dashed border-line-strong bg-surface px-6 py-12 focus-within:ring-[3px] focus-within:ring-marker">
            <input
              type="file"
              multiple
              accept={ACCEPT_PICTURES}
              className="sr-only"
              disabled={busy}
              onChange={e => {
                const list = [...(e.target.files || [])];
                e.target.value = '';
                if (list.length) send(list);
              }}
            />
            {busy ? <Spinner className="h-7 w-7 text-ink" /> : <Upload className="h-7 w-7 text-ink" aria-hidden="true" />}
            <span className="text-[16px] font-semibold text-ink">{busy ? 'Sending…' : 'Choose photos'}</span>
          </label>
          <p aria-live="polite" className="text-[14px] text-ink-3">
            {sent > 0 && `${sent} sent. Now click the picture on your computer.`}
          </p>
          {error && <p role="alert" className="text-[14px] text-bad">{error}</p>}
        </>
      )}
    </main>
  );
}
