import { Store } from './storage.js';
import { board, setState, state, uid } from './state.js';
import { toast } from './toasts.js';
import { applyTheme, renderAll } from './render.js';
import { syncCompleted } from './utils.js';

/* ============================================================
   PERSISTENCE + UNDO
   ============================================================ */
export let undoStack = [];
let saveTimer = null;

export function save(){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 250);
}
export const savePending = () => saveTimer !== null;
/** Saves straight away if a save is waiting. */
export function flushSave(){
  if (saveTimer === null) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  Store.save(state);
}
/** After loading another device's version, old snapshots and waiting saves no longer apply. */
export function clearUndo(){
  undoStack.length = 0;
  clearTimeout(saveTimer);
  saveTimer = null;
}
export function pushUndo(){
  undoStack.push(JSON.stringify(state));
  if (undoStack.length > 30) undoStack.shift();
}
export function undo(){
  if (!undoStack.length) return toast('Nothing left to undo');
  setState(JSON.parse(undoStack.pop()));
  applyTheme(); renderAll(); save();
  toast('Change undone');
}
function log(text){
  const b = board();
  b.activity.unshift({ id:uid('a'), who:state.me, text, at:Date.now() });
  b.activity = b.activity.slice(0, 40);
}
/** commit(description) — update completion dates, log, persist and repaint in one step. */
export function commit(activityText){
  syncCompleted(board());
  if (activityText) log(activityText);
  save(); renderAll();
}
