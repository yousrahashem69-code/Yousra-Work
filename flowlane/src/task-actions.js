import { board, column, task, uid } from './state.js';
import { commit, pushUndo, undo, undoStack } from './persistence.js';
import { esc } from './utils.js';
import { toast } from './toasts.js';

/* ============================================================
   TASK ACTIONS
   ============================================================ */
export function deleteTask(id){
  const t = task(id); if (!t) return;
  pushUndo();
  const b = board(), i = b.tasks.indexOf(t);
  b.tasks.splice(i, 1);
  commit('deleted <b>' + esc(t.title) + '</b>');
  toast('Deleted “' + esc(t.title) + '”', 'Undo', () => { undoStack.pop(); b.tasks.splice(i, 0, t); commit(); });
}
export function duplicateTask(id){
  const t = task(id); if (!t) return;
  pushUndo();
  const copy = JSON.parse(JSON.stringify(t));
  copy.id = uid('t'); copy.title = t.title + ' (copy)'; copy.createdAt = copy.updatedAt = Date.now();
  copy.checklist.forEach(k => k.id = uid('k'));
  board().tasks.splice(board().tasks.indexOf(t) + 1, 0, copy);
  commit('duplicated <b>' + esc(t.title) + '</b>');
  toast('Task duplicated');
}
export function archiveTask(id, on = true){
  const t = task(id); if (!t) return;
  pushUndo(); t.archived = on; t.updatedAt = Date.now();
  commit((on ? 'archived ' : 'restored ') + '<b>' + esc(t.title) + '</b>');
  toast(on ? 'Task archived' : 'Task restored', 'Undo', undo);
}
export function setField(id, key, value, label){
  const t = task(id); if (!t) return;
  pushUndo(); t[key] = value; t.updatedAt = Date.now();
  commit('changed ' + label + ' on <b>' + esc(t.title) + '</b>');
}
export function moveTask(id, toColId, index){
  const b = board(), t = task(id); if (!t) return;
  pushUndo();
  const from = column(t.colId), to = column(toColId);
  const arr = b.tasks;
  arr.splice(arr.indexOf(t), 1);
  const colTasks = arr.filter(x => x.colId === toColId && !x.archived);
  t.colId = toColId; t.updatedAt = Date.now();
  const ref = (index === null || index === undefined) ? null : colTasks[index];
  if (ref) arr.splice(arr.indexOf(ref), 0, t);
  else if (colTasks.length) arr.splice(arr.indexOf(colTasks[colTasks.length-1]) + 1, 0, t);
  else arr.push(t);
  if (from && to && from.id !== to.id) commit('moved <b>'+esc(t.title)+'</b> to <b>'+esc(to.title)+'</b>');
  else commit();
}
