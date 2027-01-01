import { $ } from './constants.js';
import { draft, renderAttachments, renderChecklist, renderComments, renderLabelPicker, saveTaskModal } from './task-modal.js';
import { state, uid } from './state.js';
import { toast } from './toasts.js';
import { closeOverlays } from './overlays.js';
import { archiveTask, deleteTask, duplicateTask } from './task-actions.js';

/* task modal wiring */
$('#tLabels').addEventListener('click', e => {
  const b = e.target.closest('[data-label]'); if (!b) return;
  const n = b.dataset.label;
  const i = draft.labels.indexOf(n);
  i > -1 ? draft.labels.splice(i,1) : draft.labels.push(n);
  renderLabelPicker();
});
$('#btnAddCheck').onclick = addCheckItem;
$('#checkInput').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); addCheckItem(); } });
function addCheckItem(){
  const v = $('#checkInput').value.trim(); if (!v) return;
  draft.checklist.push({ id:uid('k'), text:v, done:false });
  $('#checkInput').value = '';
  renderChecklist(); $('#checkInput').focus();
}
$('#tChecklist').addEventListener('change', e => {
  const c = e.target.closest('[data-check]'); if (!c) return;
  const k = draft.checklist.find(k => k.id === c.dataset.check);
  k.done = c.checked; renderChecklist();
});
$('#tChecklist').addEventListener('click', e => {
  const d = e.target.closest('[data-check-del]'); if (!d) return;
  e.preventDefault();
  draft.checklist = draft.checklist.filter(k => k.id !== d.dataset.checkDel);
  renderChecklist();
});
$('#tChecklist').addEventListener('blur', e => {
  const s = e.target.closest?.('[data-check-text]'); if (!s) return;
  const k = draft.checklist.find(k => k.id === s.dataset.checkText);
  if (k) k.text = s.textContent.trim() || k.text;
}, true);
$('#btnAttach').onclick = () => $('#fileAttach').click();
$('#fileAttach').onchange = e => {
  [...e.target.files].forEach(f => draft.attachments.push({ id:uid('a'), name:f.name, size:f.size }));
  e.target.value = ''; renderAttachments();
  toast('Files are linked by name — nothing is uploaded');
};
$('#tAttachments').addEventListener('click', e => {
  const d = e.target.closest('[data-attach-del]'); if (!d) return;
  draft.attachments = draft.attachments.filter(a => a.id !== d.dataset.attachDel);
  renderAttachments();
});
$('#btnAddComment').onclick = addComment;
$('#commentInput').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); addComment(); } });
function addComment(){
  const v = $('#commentInput').value.trim(); if (!v) return;
  draft.comments.push({ id:uid('m'), author:state.me, text:v, at:Date.now() });
  $('#commentInput').value = ''; renderComments();
}
$('#btnSaveTask').onclick = saveTaskModal;
$('#btnDuplicate').onclick   = () => { const id = draft.id; closeOverlays(); duplicateTask(id); };
$('#btnArchiveTask').onclick = () => { const id = draft.id; closeOverlays(); archiveTask(id, true); };
$('#btnDeleteTask').onclick  = () => { const id = draft.id; closeOverlays(); deleteTask(id); };
