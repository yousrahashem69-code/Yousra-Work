import { board, state, ui, uid } from './state.js';
import { applyTheme, renderAll, renderBoard, renderChrome } from './render.js';
import { $, $$, MEMBERS } from './constants.js';
import { openMenu } from './menu.js';
import { commit, pushUndo, save, undo } from './persistence.js';
import { openTaskModal } from './task-modal.js';
import { openArchive } from './overlays.js';
import { toast } from './toasts.js';
import { esc } from './utils.js';

/* ============================================================
   EVENT WIRING
   ============================================================ */
export function go(page){ ui.page = page; renderChrome(); $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('open'); }

$$('.nav-item[data-page]').forEach(n => n.onclick = () => go(n.dataset.page));
$('#btnGoBoard').onclick = e => {
  // one board: go straight there. More than one: pick which board to open.
  if (state.boards.length < 2) return go('board');
  const r = e.currentTarget.getBoundingClientRect();
  openMenu(r.right - 250, r.bottom + 8, [
    { header:'Open board' },
    ...state.boards.map(bd => {
      const n = bd.tasks.filter(t => !t.archived).length;
      return {
        label: bd.name + ' · ' + n + (n === 1 ? ' task' : ' tasks'),
        icon:'i-board',
        check: bd.id === state.activeBoardId,
        onClick: () => { state.activeBoardId = bd.id; save(); renderAll(); go('board'); }
      };
    })
  ]);
};
$('#btnMenu').onclick = () => { $('#sidebar').classList.toggle('open'); $('#scrim').classList.toggle('open'); };
$('#scrim').onclick = () => { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('open'); };
$('#btnNewTask').onclick = () => openTaskModal(null, null);
$('#btnNewTaskTop').onclick = () => { go('board'); openTaskModal(null, null); };
$('#btnArchive').onclick = openArchive;
$('#btnTheme').onclick = () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; applyTheme(); renderChrome(); save(); };

$('#btnWhoami').onclick = e => {
  const r = e.currentTarget.getBoundingClientRect();
  openMenu(r.left, r.top - 8 - MEMBERS.length*36, MEMBERS.map(m => ({
    label:m.name, icon:'i-user', check: m.id === state.me,
    onClick: () => { state.me = m.id; save(); renderChrome(); }
  })).concat([{ header:'Activity is recorded under this name' }]));
};

$('#search').addEventListener('input', e => { ui.search = e.target.value; renderBoard(); renderChrome(); });
[['#fPriority','priority'],['#fAssignee','assignee'],['#fLabel','label'],['#fDue','due'],['#fStatus','status'],['#fSort','sort']]
  .forEach(([sel,key]) => $(sel).addEventListener('change', e => { ui[key] = e.target.value; renderBoard(); renderChrome(); }));
$('#btnClearFilters').onclick = () => {
  Object.assign(ui, { search:'', priority:'', assignee:'', label:'', due:'', status:'' });
  $('#search').value = '';
  renderBoard(); renderChrome();
};
function renameBoardInline(){
  go('board');
  const t = $('#boardTitle');
  t.focus(); document.getSelection().selectAllChildren(t);
  t.scrollIntoView({ behavior:'smooth', block:'center' });
}
function newBoard(){
  pushUndo();
  const nb = { id:uid('b'), name:'Untitled board', activity:[],
    columns:[{id:uid('c'),title:'To Do',collapsed:false},{id:uid('c'),title:'In Progress',collapsed:false},{id:uid('c'),title:'Done',collapsed:false}], tasks:[] };
  state.boards.push(nb); state.activeBoardId = nb.id;
  commit(); go('board'); renameBoardInline();
  toast('Board created — name it above');
}
function deleteBoard(){
  if (state.boards.length < 2){
    toast('This is your only board. Create another one before deleting it.');
    return;
  }
  pushUndo();
  const b = board(), i = state.boards.indexOf(b);
  state.boards.splice(i, 1);
  state.activeBoardId = state.boards[Math.max(0, i-1)].id;
  commit('deleted the board <b>' + esc(b.name) + '</b>');
  toast('Board “' + esc(b.name) + '” deleted', 'Undo', undo, 9000);
}
$('#btnBoardMenu').onclick = e => {
  const r = e.currentTarget.getBoundingClientRect();
  const b = board();
  const n = b.tasks.length;
  const short = b.name.length > 22 ? b.name.slice(0,22) + '…' : b.name;
  openMenu(r.right - 190, r.bottom + 8, [
    { label:'Delete board…', icon:'i-trash', danger:true, onClick: () => {
        if (state.boards.length < 2) return deleteBoard();
        openMenu(r.right - 250, r.bottom + 8, [
          { note:'Delete “'+short+'” and its '+n+' task'+(n===1?'':'s')+'? You can undo this straight after.' },
          { label:'Yes, delete this board', icon:'i-trash', danger:true, onClick: deleteBoard },
          { label:'Keep the board', icon:'i-x' }
        ]);
      } }
  ]);
};
$('#boardSwitcher').onchange = e => {
  if (e.target.value === '__new') return newBoard();
  state.activeBoardId = e.target.value;
  save(); renderAll();
};

/* board name inline edit */
const btitle = $('#boardTitle');
btitle.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); btitle.blur(); } });
btitle.addEventListener('blur', () => {
  const v = btitle.textContent.trim();
  if (!v){ btitle.textContent = board().name; return; }
  if (v !== board().name){ pushUndo(); board().name = v; commit('renamed the board to <b>'+esc(v)+'</b>'); }
});
