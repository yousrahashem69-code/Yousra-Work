import { localDay } from './utils.js';
import { member } from './constants.js';

/* ============================================================
   STATE
   ============================================================ */
export let state = null;
export function setState(next){ state = next; }
export let ui = { page:'home', search:'', priority:'', assignee:'', label:'', due:'', status:'', sort:'manual' };

export const board  = () => state.boards.find(b => b.id === state.activeBoardId) || state.boards[0];
export const uid    = p => (p||'id') + '_' + Math.random().toString(36).slice(2,9) + Date.now().toString(36).slice(-3);
export const task   = id => board().tasks.find(t => t.id === id);
export const column = id => board().columns.find(c => c.id === id);

function seed(){
  const bId = uid('b');
  const c1 = uid('c'), c2 = uid('c'), c3 = uid('c');
  const now = Date.now(), day = 864e5;
  const d = off => { const x = new Date(now); x.setDate(x.getDate() + off); return localDay(x); };
  const mk = (o) => Object.assign({
    id: uid('t'), colId:c1, title:'', desc:'', priority:'medium', assignee:null, due:'',
    labels:[], checklist:[], comments:[], attachments:[], archived:false,
    createdAt: now, updatedAt: now, completedAt: null
  }, o);
  return {
    activeBoardId: bId,
    theme: 'light',
    me: 'u1',
    boards: [{
      id: bId, name: 'Product Launch',
      columns: [ {id:c1,title:'To Do',collapsed:false}, {id:c2,title:'In Progress',collapsed:false}, {id:c3,title:'Done',collapsed:false} ],
      tasks: [
        mk({ colId:c1, title:'Design the empty states', desc:'Cover boards with no tasks and search with no results.', priority:'high', assignee:'u2', due:d(3), labels:['Design'],
             checklist:[{id:uid('k'),text:'Sketch three variants',done:true},{id:uid('k'),text:'Pick copy for each',done:false}] }),
        mk({ colId:c1, title:'Write the launch announcement', desc:'Short post for the changelog plus an email version.', priority:'medium', assignee:'u4', due:d(9), labels:['Content'] }),
        mk({ colId:c1, title:'Fix overflow on long task titles', priority:'urgent', assignee:'u3', due:d(-2), labels:['Bug','Frontend'],
             comments:[{id:uid('m'),author:'u1',text:'Reproduced on Safari 17 as well.',at:now-36e5}] }),
        mk({ colId:c2, title:'Build the drag-and-drop engine', desc:'Reorder inside a column and move across columns with a live drop indicator.', priority:'high', assignee:'u1', due:d(1), labels:['Frontend'],
             checklist:[{id:uid('k'),text:'Card reorder',done:true},{id:uid('k'),text:'Cross-column move',done:true},{id:uid('k'),text:'Column reorder',done:false}],
             attachments:[{id:uid('a'),name:'dnd-spec.pdf',size:184320}] }),
        mk({ colId:c2, title:'Interview five beta customers', priority:'medium', assignee:'u5', due:d(5), labels:['Research'] }),
        mk({ colId:c3, title:'Set up the design tokens', desc:'Colour, spacing and radius scale shared across the app.', priority:'low', assignee:'u2', due:d(-6), labels:['Design','Frontend'], updatedAt: now - 2*day }),
        mk({ colId:c3, title:'Ship the dashboard statistics', priority:'medium', assignee:'u1', due:d(-1), labels:['Backend'], updatedAt: now - day })
      ],
      activity: [
        { id:uid('a'), who:'u1', text:'moved <b>Ship the dashboard statistics</b> to <b>Done</b>', at: now - 36e5 },
        { id:uid('a'), who:'u2', text:'created <b>Design the empty states</b>', at: now - 7*36e5 },
        { id:uid('a'), who:'u3', text:'edited <b>Fix overflow on long task titles</b>', at: now - 26*36e5 }
      ]
    }]
  };
}

/** Fills in anything missing from saved data, or starts from the sample board. */
export function normalise(s){
  if (!s || !Array.isArray(s.boards) || !s.boards.length) return seed();
  s.theme = s.theme === 'dark' ? 'dark' : 'light';
  s.me = member(s.me) ? s.me : 'u1';
  s.boards.forEach(b => {
    b.activity = b.activity || [];
    b.columns  = b.columns  || [];
    b.tasks    = (b.tasks || []).map(t => Object.assign({
      labels:[], checklist:[], comments:[], attachments:[], archived:false,
      priority:'medium', desc:'', due:'', createdAt:Date.now(), updatedAt:Date.now()
    }, t));
    // the database needs every task to belong to a column that exists
    const ids = new Set(b.columns.map(c => c.id));
    b.tasks = b.tasks.filter(t => ids.has(t.colId) || b.columns.length);
    b.tasks.forEach(t => { if (!ids.has(t.colId)) t.colId = b.columns[0].id; });
  });
  if (!s.boards.some(b => b.id === s.activeBoardId)) s.activeBoardId = s.boards[0].id;
  return s;
}
