export const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
export const fromKey = (k) => new Date(`${k}T12:00:00`);
export const addDays = (k, n) => {
  const d = fromKey(k);
  d.setDate(d.getDate() + n);
  return dayKey(d);
};
export const daysBetween = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 86400000);

/** 3:42 (no am/pm, like the notifications) or with am/pm when `ampm`. */
export function clock(iso, ampm = true) {
  const d = new Date(iso);
  const h = d.getHours();
  return `${h % 12 || 12}:${pad(d.getMinutes())}${ampm ? (h < 12 ? 'a' : 'p') : ''}`;
}
/** "7:30" → "7:30a" */
export function hhmmLabel(t) {
  const [h, m] = String(t || '0:0').split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)}${h < 12 ? 'a' : 'p'}`;
}
export const toMin = (t) => {
  const [h, m] = String(t || '0:0').split(':').map(Number);
  return h * 60 + m;
};

/** "12m", "2h 5m", "3d" */
export function ago(ms, compact = false) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24 && compact) return m % 60 ? `${h}h${String(m % 60).padStart(2, '0')}` : `${h}h`;
  if (h < 24) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
  return `${Math.floor(h / 24)}d`;
}
export const dur = (min) => (min < 60 ? `${Math.round(min)} min` : `${Math.floor(min / 60)}h ${Math.round(min % 60)}m`);

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function dayLabel(k) {
  const today = dayKey();
  if (k === today) return 'Today';
  if (k === addDays(today, -1)) return 'Yesterday';
  const d = fromKey(k);
  return `${DOW[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()}`;
}
export const shortDate = (k) => {
  const d = fromKey(k);
  return `${MON[d.getMonth()]} ${d.getDate()}`;
};
export const longDate = (k) => {
  const d = fromKey(k);
  return `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};

/** "11 wks", "5 mo", "1 yr 2 mo" from a birthday key. */
export function ageLabel(birthday, on = dayKey()) {
  if (!birthday) return '';
  const days = daysBetween(birthday, on);
  if (days < 0) return '';
  if (days < 7 * 16) return `${Math.floor(days / 7)} wks`;
  const months = Math.floor(days / 30.44);
  if (months < 12) return `${months} mo`;
  const y = Math.floor(months / 12);
  return months % 12 ? `${y} yr ${months % 12} mo` : `${y} yr`;
}
export const weekOfLife = (birthday, on = dayKey()) => (birthday ? Math.floor(daysBetween(birthday, on) / 7) : null);

/** An ISO time moved by some minutes, never past now and never before `min` (an ISO time). */
export function shiftTime(iso, minutes, min) {
  let t = Math.min(new Date(iso).getTime() + minutes * 60000, Math.max(Date.now(), new Date(iso).getTime()));
  if (min) t = Math.max(t, new Date(min).getTime() + 60000);
  return new Date(t).toISOString();
}

/** A datetime-local input value for an ISO time, and back. */
export const toLocalInput = (iso) => {
  const d = new Date(iso);
  return `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const fromLocalInput = (v) => new Date(v).toISOString();
