import { API_BASE, apiFetch } from '../api';
import { cachedJSON, invalidate } from './queryCache';

/**
 * The planner, insights, video and smart-reaction endpoints (backend: /api/schedule, /api/insights, /api/memes/:id/video,
 * /api/reactions/suggest|auto-tag, /api/memes/:id/reaction). The server validates everything again; these only shape requests.
 */
async function request(method, path, body) {
  const res = await apiFetch(`${API_BASE}${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data.message.join(' ') : data?.message;
    const err = new Error(msg || `The server said no (${res.status}).`);
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return data;
}

const qs = obj => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** The browser's time zone ("Asia/Kolkata"): hours and days in insights are grouped in it. */
export const browserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

// ---- times ------------------------------------------------------------------------------------

const pad = n => String(n).padStart(2, '0');

/** A Date as the value of <input type="datetime-local"> (the browser's own zone). */
export function toLocalInput(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The value of a datetime-local input as an exact moment the server cannot misread (ISO 8601 in UTC). */
export function localInputToIso(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** "Tue 1 Dec, 7:30 pm" (today / tomorrow spelled out). */
export function whenText(iso, { withDay = true } = {}) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (!withDay) return time;
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(d, today)) return `Today, ${time}`;
  if (sameDay(d, tomorrow)) return `Tomorrow, ${time}`;
  return `${d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
}

// ---- planner ----------------------------------------------------------------------------------

export const scheduleApi = {
  list: ({ from, to, status, memeId, limit } = {}) => request('GET', `/api/schedule${qs({ from, to, status, memeId, limit })}`),
  create: body => request('POST', '/api/schedule', body),
  update: (postId, patch) => request('PUT', `/api/schedule/${postId}`, patch),
  cancel: postId => request('DELETE', `/api/schedule/${postId}`),
  publishNow: postId => request('POST', `/api/schedule/${postId}/publish-now`)
};

export const POST_STATUS = {
  scheduled: { label: 'Planned', tone: 'info' },
  publishing: { label: 'Posting now', tone: 'warn' },
  published: { label: 'Posted', tone: 'ok' },
  failed: { label: 'Failed', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'outline' }
};

// ---- insights ---------------------------------------------------------------------------------

export const insightsApi = {
  overview: (days = 90) => request('GET', `/api/insights/overview${qs({ tz: browserTimeZone(), days })}`),
  /** Suggested posting moments (cached a minute: the planner and the publish dialog both ask). */
  bestTimes: (count = 4) => cachedJSON(`/api/insights/best-times${qs({ tz: browserTimeZone(), count })}`, { ttl: 60_000 }),
  refresh: (force = false) => request('POST', '/api/insights/refresh', { force }).finally(() => invalidate(`${API_BASE}/api/insights`))
};

// ---- video ------------------------------------------------------------------------------------

export const videoApi = {
  status: (recheck = false) => (recheck ? request('GET', '/api/video/status?recheck=1') : cachedJSON('/api/video/status', { ttl: 60_000 })),
  /** The video already made for a version, or null. */
  get: (memeId, version) =>
    request('GET', `/api/memes/${memeId}/video${qs({ version })}`).catch(err => {
      if (err.status === 404) return null;
      throw err;
    }),
  make: (memeId, { version, style, seconds }) => request('POST', `/api/memes/${memeId}/video`, { version, style, seconds }),
  publishNow: (memeId, { version, caption, force }) => request('POST', `/api/memes/${memeId}/video/publish`, { version, caption, force })
};

// ---- smart reactions --------------------------------------------------------------------------

export const smartReactionsApi = {
  suggest: ({ punchline, headline, context, limit = 8, excludeIds = [] }) => request('POST', '/api/reactions/suggest', { punchline, headline: headline || undefined, context: context || undefined, limit, excludeIds }),
  tagStatus: () => request('GET', '/api/reactions/auto-tag'),
  startTagging: ({ onlyUntagged = true, ids } = {}) => request('POST', '/api/reactions/auto-tag', { onlyUntagged, ...(ids ? { ids } : {}) }),
  stopTagging: () => request('POST', '/api/reactions/auto-tag/stop'),
  /** The meme with each picture as its reaction, small, rendered in memory. */
  previews: (memeId, imageIds) => request('POST', `/api/memes/${memeId}/reaction/previews`, { imageIds }),
  /** Keep one: the next version of the meme. */
  apply: (memeId, imageId, baseVersion) => request('POST', `/api/memes/${memeId}/reaction`, { imageId, baseVersion }).finally(() => invalidate(`${API_BASE}/api/memes`))
};

/** Mood names as people say them. */
export const moodLabel = m => (m ? m.charAt(0).toUpperCase() + m.slice(1) : '');
