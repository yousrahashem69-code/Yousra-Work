import { $ } from './constants.js';
import { openTaskModal, saveTaskModal } from './task-modal.js';
import { undo } from './persistence.js';
import { closeMenu } from './menu.js';
import { closeOverlays, openOverlay } from './overlays.js';
import { go } from './app-events.js';
import { ui } from './state.js';
import { addColumn } from './column-actions.js';

/* ============================================================
   KEYBOARD SHORTCUTS
   ============================================================ */
addEventListener('keydown', e => {
  const typing = e.target.matches('input, textarea, select, [contenteditable="true"]');
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && $('#taskOverlay').classList.contains('open')){
    e.preventDefault(); return saveTaskModal();
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing){ e.preventDefault(); return undo(); }
  if (e.key === 'Escape'){ closeMenu(); closeOverlays(); if (typing) e.target.blur(); return; }
  if (typing) return;
  if (e.key === '/'){ e.preventDefault(); $('#search').focus(); return; }
  if (e.key === '?'){ openOverlay('#kbdOverlay'); return; }
  const k = e.key.toLowerCase();
  if (k === 'n'){ e.preventDefault(); go('board'); openTaskModal(null, null); }
  if (k === 'c' && ui.page === 'board') addColumn();
  if (k === 'd') $('#btnTheme').click();
  if (e.key === '1') go('home');
  if (e.key === '2') go('board');
});
