/** Helpers for staff-side job views (timer, duration summary, maps link). */

const IST = 'Asia/Kolkata';

/** "HH:MM:SS" from a millisecond duration (hours may exceed 24). */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** "Xh Ym" between two ISO timestamps; '' if either is missing/invalid. */
export function formatDuration(startIso?: string | null, endIso?: string | null): string {
  if (!startIso || !endIso) return '';
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return '';
  const totalMin = Math.floor((end - start) / 60000);
  return `${Math.floor(totalMin / 60)}h ${totalMin % 60}m`;
}

/** Time of day in en-IN / Asia/Kolkata, e.g. "18 Dec, 02:30 pm". */
export function formatIstTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    timeZone: IST,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/** Join non-empty address parts into one comma-separated line. */
export function joinAddress(parts: Array<string | null | undefined>): string {
  return parts
    .filter((p) => p != null && String(p).trim() !== '')
    .map((p) => String(p).trim())
    .join(', ');
}

/** Google Maps directions URL for an address string; '' when the address is empty. */
export function mapsDirectionsUrl(address: string): string {
  const a = address.trim();
  if (!a) return '';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(a)}`;
}
