import { commit, pushUndo, undo } from './persistence.js';
import { board, column, uid } from './state.js';
import { $ } from './constants.js';
import { esc } from './utils.js';
import { toast } from './toasts.js';

/* ============================================================
   COLUMN ACTIONS
   ============================================================ */
export function addColumn(){
  pushUndo();
  const c = { id:uid('c'), title:'New column', collapsed:false };
  board().columns.push(c);
  commit('added the column <b>New column</b>');
  const el = $('.column[data-id="'+c.id+'"] [data-col-title]');
  if (el){ el.focus(); document.getSelection().selectAllChildren(el); el.scrollIntoView({behavior:'smooth',inline:'center'}); }
}
export function deleteColumn(id){
  const b = board(), c = column(id); if (!c) return;
  pushUndo();
  const idx = b.columns.indexOf(c);
  const removed = b.tasks.filter(t => t.colId === id);
  b.columns.splice(idx, 1);
  b.tasks = b.tasks.filter(t => t.colId !== id);
  commit('deleted the column <b>' + esc(c.title) + '</b>');
  toast('Column “'+esc(c.title)+'” deleted with ' + removed.length + ' task' + (removed.length===1?'':'s'), 'Undo', undo);
}
export function moveColumn(id, dir){
  const b = board(), i = b.columns.findIndex(c => c.id === id), j = i + dir;
  if (j < 0 || j >= b.columns.length) return;
  pushUndo();
  const [c] = b.columns.splice(i, 1);
  b.columns.splice(j, 0, c);
  commit();
}
