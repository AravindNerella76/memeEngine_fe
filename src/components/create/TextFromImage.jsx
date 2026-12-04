import React, { useRef, useState } from 'react';
import { ScanText } from 'lucide-react';
import { API_BASE, apiFetch } from '../../api';
import { ACCEPT_PICTURES } from '../../lib/heic';
import { Button, PhoneUploadButton, Spinner, useToast } from '../../ui';

/**
 * "Words from a picture" for one text field: the owner picks a screenshot (a tweet, a news card, a quote) and the AI's
 * reading of its words replaces the field's text, to be checked and edited there. POST /api/text/from-image.
 * `field`: headline | statement | punchline | topic | context | label (what to take from the picture).
 */
export default function TextFromImage({ field, onText, what = 'this field', disabled }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const read = async file => {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append('field', field);
      form.append('image', file, file.name || 'screenshot.jpg');
      let res;
      try {
        res = await apiFetch(`${API_BASE}/api/text/from-image`, { method: 'POST', body: form });
      } catch {
        throw new Error('Could not reach the server. Check the connection and try again.');
      }
      const data = await res.json().catch(() => ({}));
      if (res.status === 404) throw new Error('This server is an older version that cannot read pictures yet. Restart it after updating.');
      if (!res.ok) throw new Error(data.message || `The picture could not be read (status ${res.status}).`);
      if (!data.text) {
        toast.info('No words found in that picture.');
        return;
      }
      onText(data.text);
      toast.success(`Words read into ${what}. Check them before creating.`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={disabled || busy}
        onClick={() => input.current?.click()}
        aria-label={`Read ${what} from a picture`}
        title={`Read ${what} from a picture`}
      >
        {busy ? <Spinner className="h-4 w-4" /> : <ScanText className="h-4 w-4" />}
      </Button>
      <PhoneUploadButton iconOnly label={`Read ${what} from a picture on your phone`} disabled={disabled || busy} onPick={read} />
      <input
        ref={input}
        type="file"
        accept={ACCEPT_PICTURES}
        className="hidden"
        tabIndex={-1}
        onChange={e => {
          const f = e.target.files?.[0];
          e.target.value = '';
          read(f);
        }}
      />
    </>
  );
}
