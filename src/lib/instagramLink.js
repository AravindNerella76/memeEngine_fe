import { API_BASE, apiFetch } from '../api';

/**
 * "Use this Instagram post": a pasted post link becomes the post's picture, as a File, so every form treats it exactly like
 * a picture you picked yourself. The server finds the picture through Instagram (backend: POST /api/links/instagram/picture).
 */

/** An Instagram post or Reel link inside some text (what a share sheet or "Copy link" gives). */
export const INSTAGRAM_POST_RE = /(?:https?:\/\/)?(?:www\.|m\.)?(?:instagram\.com|instagr\.am)\/(?:[A-Za-z0-9._]{1,30}\/)?(?:p|reel|reels|tv)\/[A-Za-z0-9_-]{5,40}\/?(?:\?[^\s]*)?/i;

export const findInstagramLink = text => {
  const m = String(text || '').match(INSTAGRAM_POST_RE);
  return m ? m[0] : null;
};

/** True while the person is typing into a field (a link pasted there is text, not a picture). */
export const isTypingTarget = target => Boolean(target?.closest?.('input, textarea, select, [contenteditable="true"], [contenteditable=""]'));

/**
 * The picture of the post at `url`: { file, note, quality, source, account }. `note` says when only a preview was
 * available or a video's cover is used. Throws an Error with the server's own words when it cannot be had.
 */
export async function instagramPictureFile(url) {
  const res = await apiFetch(`${API_BASE}/api/links/instagram/picture`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url })
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `The picture of that post could not be fetched (${res.status}).`);
  }
  const blob = await res.blob();
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || 'instagram.jpg';
  const rawNote = res.headers.get('X-Picture-Note');
  let note = null;
  try {
    note = rawNote ? decodeURIComponent(rawNote) : null;
  } catch {
    note = null;
  }
  return {
    file: new File([blob], name, { type: blob.type || 'image/jpeg' }),
    note,
    quality: res.headers.get('X-Picture-Quality') || 'full',
    source: res.headers.get('X-Picture-Source') || '',
    account: res.headers.get('X-Picture-Account') || ''
  };
}
