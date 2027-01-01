import { supabase } from './supabase.js';

/* ============================================================
   STORAGE  (Supabase, with an unsaved copy kept in this browser)

   The database keeps boards, columns, tasks and so on in separate tables.
   The functions load_workspace and save_workspace turn them into the one
   `state` object the app uses, and back, in a single step.
   Every save names the version it was based on. If another device saved
   first, nothing is overwritten: the newer copy is loaded instead.
   ============================================================ */
const OLD_KEY = 'flowlane:v1';                 // boards made before sign-in existed
const OLD_TAKEN = 'flowlane:v1:imported-by';
const unsavedKey = id => 'flowlane:unsaved:' + id;

let userId = null;
let version = null;      // version of the row we last loaded or saved; null = no row yet
let queued = null;       // newest JSON still waiting to be sent
let busy = false;
let retryTimer = null;
let retryDelay = 3000;

const local = {
  get(k){ try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v){ try { localStorage.setItem(k, v); } catch { /* storage full or blocked */ } },
  del(k){ try { localStorage.removeItem(k); } catch { /* blocked */ } }
};
const parse = s => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
const keepUnsaved = json => local.set(unsavedKey(userId), '{"version":' + JSON.stringify(version) + ',"data":' + json + '}');
const dropUnsaved = () => local.del(unsavedKey(userId));

/** { version, data } for the signed-in person, or null before their first save. */
async function fetchRow(){
  const { data, error } = await supabase.rpc('load_workspace');
  if (error) throw error;
  return data;
}

/** Sends one copy. Returns the new version, or 'conflict' if another device saved first. */
async function push(json, base){
  const { data, error } = await supabase.rpc('save_workspace', { p_data: JSON.parse(json), p_base_version: base });
  if (error) throw error;
  return data ?? 'conflict';
}

async function pump(){
  if (busy || queued === null) return;
  busy = true;
  clearTimeout(retryTimer);
  const id = userId;
  Store.onStatus('saving');
  while (queued !== null && userId === id){
    const sending = queued;
    queued = null;
    try {
      const result = await push(sending, version);
      if (userId !== id) break;
      if (result === 'conflict'){
        const row = await fetchRow();
        if (userId !== id) break;
        queued = null;
        version = row ? row.version : null;
        dropUnsaved();
        if (row) Store.onRemote(row.data, true);
      } else {
        version = result;
        queued === null ? dropUnsaved() : keepUnsaved(queued);
      }
      retryDelay = 3000;
    } catch (err) {
      if (userId !== id) break;
      console.warn('Flowlane could not save, will retry:', err.message);
      queued ??= sending;
      Store.onStatus('offline');
      retryTimer = setTimeout(pump, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 60000);
      busy = false;
      return;
    }
  }
  busy = false;
  if (userId === id) Store.onStatus('saved');
}

export const Store = {
  /** Set by main.js. onRemote(data, lostEdit) receives a newer copy saved elsewhere. */
  onRemote(){},
  onStatus(){},

  /** Loads this person's boards. `isNew` means the result still has to be saved. */
  async open(id){
    userId = id; version = null; queued = null;
    const row = await fetchRow();
    const unsaved = parse(local.get(unsavedKey(id)));
    version = row ? row.version : null;
    if (unsaved?.data && unsaved.version === version) return { data: unsaved.data, isNew: true };
    if (row){
      dropUnsaved();
      return { data: row.data, isNew: false, lostEdit: !!unsaved };
    }
    // First sign-in: bring over boards already made in this browser, once.
    const old = local.get(OLD_TAKEN) ? null : parse(local.get(OLD_KEY));
    if (old) local.set(OLD_TAKEN, id);
    return { data: old, isNew: true, imported: !!old };
  },

  save(data){
    if (!userId) return;
    queued = JSON.stringify(data);
    keepUnsaved(queued);           // survives a closed tab or lost connection
    return pump();
  },

  /** Picks up changes made on another device, unless something here is still unsaved. */
  async refresh(){
    if (!userId || busy || queued !== null) return;
    const id = userId;
    const { data, error } = await supabase.from('workspaces').select('version').eq('user_id', id).maybeSingle();
    if (error || !data || data.version <= version) return;
    const row = await fetchRow().catch(() => null);
    if (!row || userId !== id || busy || queued !== null || row.version <= version) return;
    version = row.version;
    Store.onRemote(row.data, false);
  },

  retryNow(){ retryDelay = 3000; return pump(); },
  hasUnsaved: () => busy || queued !== null,
  close(){ clearTimeout(retryTimer); userId = null; queued = null; }
};
