import { boardEl } from './drag-drop.js';
import { addColumn, deleteColumn, moveColumn } from './column-actions.js';
import { openTaskModal } from './task-modal.js';
import { commit, pushUndo } from './persistence.js';
import { board, column, task } from './state.js';
import { openMenu } from './menu.js';
import { archiveTask, deleteTask, duplicateTask, moveTask, setField } from './task-actions.js';
import { MEMBERS, PRIORITIES } from './constants.js';
import { esc } from './utils.js';

/* board delegation: clicks */
boardEl.addEventListener('click', e => {
  const col = e.target.closest('.column');
  if (e.target.closest('#btnAddColumn')) return addColumn();
  if (e.target.closest('[data-col-add]')) return openTaskModal(null, col.dataset.id);
  if (e.target.closest('[data-col-expand]')){ pushUndo(); column(col.dataset.id).collapsed = false; return commit(); }
  if (e.target.closest('[data-col-menu]')){
    const r = e.target.closest('[data-col-menu]').getBoundingClientRect();
    const c = column(col.dataset.id);
    return openMenu(r.left - 150, r.bottom + 6, [
      { label:'Rename column', icon:'i-pencil', onClick: () => {
          const el = col.querySelector('[data-col-title]'); el.focus(); document.getSelection().selectAllChildren(el); } },
      { label:'Add task', icon:'i-plus', onClick: () => openTaskModal(null, c.id) },
      { label:c.collapsed ? 'Expand column' : 'Collapse column', icon:c.collapsed ? 'i-chev-r' : 'i-chev-l',
        onClick: () => { pushUndo(); c.collapsed = !c.collapsed; commit(); } },
      { sep:true },
      { label:'Move left',  icon:'i-chev-l', onClick: () => moveColumn(c.id, -1) },
      { label:'Move right', icon:'i-chev-r', onClick: () => moveColumn(c.id, 1) },
      { sep:true },
      { label:'Delete column', icon:'i-trash', danger:true, onClick: () => deleteColumn(c.id) }
    ]);
  }
  const card = e.target.closest('.task');
  if (!card || e.target.closest('[contenteditable="true"]')) return;
  // a click on the title waits a beat: a second click means "rename" instead of "open"
  if (e.target.closest('[data-title]')){
    clearTimeout(openTimer);
    openTimer = setTimeout(() => openTaskModal(card.dataset.id), 200);
  } else openTaskModal(card.dataset.id);
});
let openTimer = null;

/* board delegation: right-click context menu on a card */
boardEl.addEventListener('contextmenu', e => {
  const card = e.target.closest('.task');
  if (!card) return;
  e.preventDefault();
  const id = card.dataset.id, t = task(id);
  openMenu(e.clientX, e.clientY, [
    { label:'Open details', icon:'i-board', onClick: () => openTaskModal(id) },
    { label:'Rename', icon:'i-pencil', onClick: () => startInlineTitle(card) },
    { label:'Duplicate', icon:'i-copy', onClick: () => duplicateTask(id) },
    { sep:true },
    { header:'Priority' },
    ...Object.entries(PRIORITIES).map(([k,v]) => ({ label:v, icon:'i-flag', check:t.priority===k, onClick: () => setField(id,'priority',k,'priority') })),
    { sep:true },
    { header:'Assignee' },
    ...MEMBERS.map(m => ({ label:m.name, icon:'i-user', check:t.assignee===m.id, onClick: () => setField(id,'assignee',m.id,'the assignee') })),
    { label:'Unassigned', icon:'i-user', check:!t.assignee, onClick: () => setField(id,'assignee',null,'the assignee') },
    { sep:true },
    { header:'Move to' },
    ...board().columns.filter(c => c.id !== t.colId).map(c => ({ label:c.title, icon:'i-board', onClick: () => moveTask(id, c.id, null) })),
    { sep:true },
    { label:'Archive', icon:'i-archive', onClick: () => archiveTask(id) },
    { label:'Delete task', icon:'i-trash', danger:true, onClick: () => deleteTask(id) }
  ]);
});

/* inline title editing on cards */
function startInlineTitle(card){
  const h = card.querySelector('[data-title]');
  card.draggable = false;
  h.setAttribute('contenteditable','true');
  h.focus();
  document.getSelection().selectAllChildren(h);
}
boardEl.addEventListener('dblclick', e => {
  const h = e.target.closest('[data-title]');
  if (!h) return;
  clearTimeout(openTimer);
  startInlineTitle(h.closest('.task'));
});
boardEl.addEventListener('keydown', e => {
  const h = e.target.closest('[data-title], [data-col-title]');
  if (!h) return;
  if (e.key === 'Enter'){ e.preventDefault(); h.blur(); }
  if (e.key === 'Escape'){
    // put the old name back before leaving the field, because leaving it saves whatever it holds
    e.preventDefault();
    h.textContent = h.matches('[data-title]') ? task(h.closest('.task').dataset.id).title : column(h.closest('.column').dataset.id).title;
    h.blur();
  }
}, true);
boardEl.addEventListener('blur', e => {
  const h = e.target;
  if (h.matches?.('[data-title]')){
    const card = h.closest('.task'), t = task(card.dataset.id);
    const v = h.textContent.trim();
    h.setAttribute('contenteditable','false'); card.draggable = true;
    if (v && t && v !== t.title){ pushUndo(); t.title = v; t.updatedAt = Date.now(); commit('renamed a task to <b>'+esc(v)+'</b>'); }
    else h.textContent = t ? t.title : v;
  }
  if (h.matches?.('[data-col-title]')){
    const c = column(h.closest('.column').dataset.id);
    const v = h.textContent.trim();
    if (v && c && v !== c.title){ pushUndo(); c.title = v; commit('renamed a column to <b>'+esc(v)+'</b>'); }
    else if (c) h.textContent = c.title;
  }
}, true);
