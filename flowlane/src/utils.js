import { board, column } from './state.js';

/* ============================================================
   UTILITIES
   ============================================================ */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** YYYY-MM-DD in the computer's own time zone (toISOString would give the UTC day). */
export const localDay = dt => dt.getFullYear() + '-' + String(dt.getMonth()+1).padStart(2,'0') + '-' + String(dt.getDate()).padStart(2,'0');
export const todayStr = () => localDay(new Date());
/** Whole days from today to a due date. Rounded, because clock changes make some days 23 or 25 hours. */
export const daysUntil = due => Math.round((new Date(due+'T00:00:00') - new Date(todayStr()+'T00:00:00')) / 864e5);

export function fmtDate(d){
  if (!d) return '';
  const dt = new Date(d + 'T00:00:00');
  const opts = { month:'short', day:'numeric' };
  if (dt.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return dt.toLocaleDateString(undefined, opts);
}
export function dueState(t){
  if (!t.due || isDone(t)) return '';
  const diff = daysUntil(t.due);
  if (diff < 0) return 'due-over';
  if (diff <= 2) return 'due-soon';
  return '';
}
export function relTime(ts){
  const s = (Date.now() - ts)/1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s/60) + 'm ago';
  if (s < 86400) return Math.floor(s/3600) + 'h ago';
  if (s < 604800) return Math.floor(s/86400) + 'd ago';
  return new Date(ts).toLocaleDateString(undefined,{month:'short',day:'numeric'});
}
/** Buckets a column into todo / progress / done for the dashboard. */
export function kindOf(col, cols = board().columns){
  const i = cols.indexOf(col), t = (col.title||'').toLowerCase();
  if (/done|complete|shipped|finish/.test(t)) return 'done';
  if (/progress|doing|review|active/.test(t)) return 'progress';
  if (/to.?do|backlog|todo|inbox|new/.test(t)) return 'todo';
  return i === 0 ? 'todo' : (i === cols.length-1 ? 'done' : 'progress');
}
export const isDone = t => { const c = column(t.colId); return c ? kindOf(c) === 'done' : false; };
/** Keeps completedAt in step with the board: set when a task reaches a done column, cleared when it leaves. */
export function syncCompleted(b, when = () => Date.now()){
  const done = new Set(b.columns.filter(c => kindOf(c, b.columns) === 'done').map(c => c.id));
  b.tasks.forEach(t => {
    if (!done.has(t.colId)) t.completedAt = null;
    else if (!t.completedAt) t.completedAt = when(t);
  });
}
export const progressOf = t => t.checklist.length ? Math.round(t.checklist.filter(k=>k.done).length / t.checklist.length * 100) : 0;
