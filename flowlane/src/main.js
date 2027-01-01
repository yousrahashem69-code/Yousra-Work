import './styles.css';
import { supabase } from './supabase.js';
import { showView, wireAuth } from './auth.js';
import { normalise, setState, state } from './state.js';
import { Store } from './storage.js';
import { syncCompleted } from './utils.js';
import { applyTheme, renderAll } from './render.js';
import { clearUndo, flushSave, save, savePending } from './persistence.js';
import { closeOverlays } from './overlays.js';
import { closeMenu } from './menu.js';
import { toast } from './toasts.js';
import { $ } from './constants.js';

/* ============================================================
   INIT
   ============================================================ */
let started = false;
let signingOut = false;

function show(data){
  setState(normalise(data));
  // Tasks finished before completedAt existed: their last edit is the best date available.
  state.boards.forEach(b => syncCompleted(b, t => t.updatedAt));
  applyTheme();
  renderAll();
}

Store.onStatus = s => {
  $('#saveStatus').textContent = { saving:'Saving…', saved:'All changes saved', offline:'Not saved yet, retrying…' }[s];
  $('#saveStatus').dataset.status = s;
};
Store.onRemote = (data, lostEdit) => {
  closeOverlays(); closeMenu(); clearUndo();
  show(data);
  toast(lostEdit ? 'These boards were changed on another device. The newer version is loaded, so please redo your last change.'
                 : 'Updated with changes from another device');
};

async function start(user){
  if (started) return;
  started = true;
  showView('loading');
  try {
    const result = await Store.open(user.id);
    show(result.data);
    await import('./events.js');
    $('#accountEmail').textContent = user.email;
    Store.onStatus('saved');
    showView('app');
    if (result.isNew) save();
    if (result.imported) toast('The boards from this browser are now saved to your account');
    if (result.lostEdit) toast('An unsaved change from this browser was dropped because a newer version was saved on another device.');
  } catch (err) {
    started = false;
    console.error('Flowlane could not load:', err);
    showView('failed');
  }
}

async function signOut(){
  if (signingOut) return;
  flushSave();
  if (Store.hasUnsaved()) await Store.retryNow();
  for (let i = 0; i < 30 && Store.hasUnsaved(); i++) await new Promise(r => setTimeout(r, 100));
  signingOut = true;
  Store.close();
  await supabase.auth.signOut({ scope:'local' });
  location.reload();
}

wireAuth(start);
$('#btnSignOut').onclick = signOut;
$('#btnRetry').onclick = () => location.reload();

supabase.auth.onAuthStateChange(event => {
  // Signed out in another tab, or the session ended.
  if (event === 'SIGNED_OUT' && started && !signingOut) location.reload();
});
addEventListener('pagehide', () => { if (started) flushSave(); });
addEventListener('online', () => { if (started) Store.retryNow(); });
document.addEventListener('visibilitychange', () => {
  const busy = savePending() || document.querySelector('.overlay.open, [contenteditable="true"]:focus');
  if (started && !document.hidden && !busy) Store.refresh();
});

(async function init(){
  const { data } = await supabase.auth.getSession();
  if (data.session) start(data.session.user);
  else showView('auth');
})();
