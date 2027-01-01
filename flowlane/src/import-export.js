import { board, state, uid } from './state.js';
import { toast } from './toasts.js';
import { commit, pushUndo, undo } from './persistence.js';
import { esc, syncCompleted } from './utils.js';

/* ============================================================
   IMPORT / EXPORT
   No control calls these at the moment — the header buttons were removed.
   Import them from here and attach them to a button to use them.
   ============================================================ */
export function exportBoard(){
  const data = JSON.stringify({ type:'flowlane-board', version:1, board: board() }, null, 2);
  const url = URL.createObjectURL(new Blob([data], { type:'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = board().name.toLowerCase().replace(/[^a-z0-9]+/g,'-') + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Board exported as JSON');
}
export function importBoard(file){
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const b = parsed.board || parsed;
      if (!b.columns || !b.tasks) throw new Error('shape');
      pushUndo();
      b.id = uid('b');
      b.name = (b.name || 'Imported board');
      b.activity = b.activity || [];
      syncCompleted(b, t => t.updatedAt || Date.now());
      state.boards.push(b);
      state.activeBoardId = b.id;
      commit('imported the board <b>' + esc(b.name) + '</b>');
      toast('Board imported', 'Undo', undo);
    } catch(err){
      toast('That file is not a Flowlane board export');
    }
  };
  reader.readAsText(file);
}
