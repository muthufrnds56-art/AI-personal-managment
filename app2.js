/* ═══════════════════════════════════════════════════════════════
   FOCUS v2.0 — Complete Application Logic
   Features: Tasks · AI · RL · Pomodoro · Habits · Notes · Analytics
   Backend: FastAPI localhost:8000
   ═══════════════════════════════════════════════════════════════ */
'use strict';

const API = `${window.location.origin}/api`;

// ─── State ────────────────────────────────────────────────────────
let tasks   = [], stats  = {}, habits = [], notes  = [];
let curFilter = 'all', curCat = 'all', editId = null, selPri = 'medium';
let searchQ = '', rlSet = new Set();
let pomoSecs = 1500, pomoMax = 1500, pomoRun = false, pomoTimer = null, pomoMode = 'work';
let pomoLog = JSON.parse(localStorage.getItem('f_pomoLog') || '[]');
let selHabitIcon = '💪', selHabitDays = 5, selHabitColor = '#7c3aed';
let selNoteColor = 'default', editNoteId = null;
let themeColor = localStorage.getItem('f_theme') || 'purple';

const CAT_ICONS  = {work:'💼',personal:'🏠',health:'💪',shopping:'🛒',study:'📚',finance:'💰'};
const CAT_COLORS = {work:'#7c3aed',personal:'#06b6d4',health:'#10b981',shopping:'#f59e0b',study:'#3b82f6',finance:'#ef4444'};
const LVL_NAMES  = ['','Beginner','Explorer','Achiever','Warrior','Expert','Master','Legend','Grandmaster','Champion','Supreme'];
const LVL_XP     = [0,100,250,500,850,1300,1900,2700,3700,5000,7000];
const BADGES = [
  {id:'b1',icon:'🏅',name:'First Task',   cond:s=>s.done>=1},
  {id:'b2',icon:'⭐',name:'5 Tasks',      cond:s=>s.done>=5},
  {id:'b3',icon:'🌟',name:'10 Done',      cond:s=>s.done>=10},
  {id:'b4',icon:'🏆',name:'20 Done',      cond:s=>s.done>=20},
  {id:'b5',icon:'🍅',name:'Pomo Pro',     cond:s=>s.pomo>=5},
  {id:'b6',icon:'🔥',name:'On Fire',      cond:s=>s.streak>=3},
  {id:'b7',icon:'🤖',name:'AI Explorer',  cond:s=>s.ai>=1},
  {id:'b8',icon:'🧠',name:'RL Believer',  cond:s=>s.rl>=3},
  {id:'b9',icon:'💪',name:'Habit Hero',   cond:s=>s.habits>=5},
  {id:'b10',icon:'📝',name:'Note Taker',  cond:s=>s.notesC>=3},
  {id:'b11',icon:'💎',name:'500 XP',      cond:s=>s.xp>=500},
  {id:'b12',icon:'👑',name:'Level 5',     cond:s=>s.level>=5},
];
const RECUR_ICONS = {none:'—', daily:'🔁 Daily', weekly:'📅 Weekly', monthly:'🗓️ Monthly'};
const THEMES = {
  purple:['#7c3aed','#9f67ff','#06b6d4','#22d3ee'],
  blue:  ['#2563eb','#3b82f6','#0ea5e9','#38bdf8'],
  pink:  ['#db2777','#ec4899','#a855f7','#c084fc'],
  emerald:['#059669','#10b981','#0d9488','#14b8a6'],
  orange:['#ea580c','#f97316','#d97706','#fbbf24'],
  rose:  ['#e11d48','#f43f5e','#db2777','#f472b6'],
};

// ─── Utils ────────────────────────────────────────────────────────
const uid    = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
const today  = () => new Date().toISOString().slice(0,10);
const tmrw   = () => { const d=new Date();d.setDate(d.getDate()+1);return d.toISOString().slice(0,10); };
const esc    = s  => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const cap    = s  => s ? s[0].toUpperCase()+s.slice(1) : '';
const save   = (k,v) => localStorage.setItem(k, JSON.stringify(v));
const load   = (k,d) => { try{const r=localStorage.getItem(k);return r?JSON.parse(r):d}catch{return d} };
const aiCalls= () => load('f_ai',0);
const incrAI = () => save('f_ai', aiCalls()+1);
const rlFollowed = () => load('f_rl',0);
const incrRL = () => save('f_rl', rlFollowed()+1);

function fmtDate(s) {
  if(!s) return 'No due date';
  const d=new Date(s+'T00:00:00'), now=new Date(); now.setHours(0,0,0,0);
  const diff=Math.round((d-now)/86400000);
  if(diff===0) return 'Today'; if(diff===1) return 'Tomorrow'; if(diff===-1) return 'Yesterday';
  if(diff<0) return `${Math.abs(diff)}d overdue`; if(diff<7) return `In ${diff}d`;
  return d.toLocaleDateString('en-US',{month:'short',day:'numeric'});
}
const isOverdue = t => t.due_date && !t.completed && t.due_date < today();
const isDueToday = t => t.due_date === today();
const applyTheme = c => { const[a,a2,cy,cy2]=THEMES[c]||THEMES.purple;const r=document.documentElement.style;r.setProperty('--a',a);r.setProperty('--a2',a2);r.setProperty('--cy',cy);r.setProperty('--cy2',cy2); };

// ─── API (FastAPI + seamless browser-mode fallback) ───────────────
const IS_STATIC_HOST = window.location.hostname.endsWith('github.io');

function _localTasks() {
  let list = load('f_tasks', null);
  if (!Array.isArray(list)) {
    list = getDemoTasks();
    save('f_tasks', list);
  }
  return list;
}
function _saveLocalTasks(list) { save('f_tasks', list); }

function _localRLState() {
  return load('f_rl_state', { steps: 0, epsilon: 0.85, q: {}, rewards: [] });
}
function _saveLocalRLState(st) { save('f_rl_state', st); }

function _scoreTask(t, q={}) {
  const priW = { high: 45, medium: 28, low: 14 };
  let score = priW[t.priority] || 20;
  if (t.due_date) {
    const diff = Math.round((new Date(t.due_date + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 86400000);
    if (diff < 0) score += 35;
    else if (diff === 0) score += 28;
    else if (diff === 1) score += 16;
    else if (diff <= 3) score += 8;
  }
  const key = `${t.category}:${t.priority}`;
  score += Math.round((q[key] || 0) * 10);
  if (t.pomodoros) score += Math.min(10, t.pomodoros * 2);
  return Math.max(5, Math.min(99, score));
}

function _localStats(list) {
  const done = list.filter(t => t.completed).length;
  const total = list.length;
  const xp = load('f_xp', list.filter(t => t.completed).reduce((s, t) => s + (t.xp_reward || 15), 0));
  let level = 1;
  for (let i = 1; i < LVL_XP.length; i++) {
    if (xp >= LVL_XP[i]) level = i + 1;
  }
  return {
    total,
    completed: done,
    pending: total - done,
    urgent: list.filter(t => !t.completed && t.priority === 'high').length,
    due_today: list.filter(t => !t.completed && t.due_date === today()).length,
    xp,
    level,
    streak: Math.max(done > 0 ? 1 : 0, load('f_streak', done > 0 ? 1 : 0)),
  };
}

function _detectCatPri(title, desc='') {
  const txt = `${title} ${desc}`.toLowerCase();
  let category = 'personal', priority = 'medium', reason = 'General personal task.';
  if (/bill|pay|tax|bank|invoice|rent|salary|budget/.test(txt)) { category = 'finance'; priority = 'high'; reason = 'Detected financial deadline keywords.'; }
  else if (/exam|study|read|book|course|learn|assignment|quiz|class/.test(txt)) { category = 'study'; reason = 'Detected learning/study keywords.'; }
  else if (/gym|workout|run|walk|doctor|dentist|health|sleep|medicine|water/.test(txt)) { category = 'health'; reason = 'Detected health/fitness keywords.'; }
  else if (/buy|shop|grocery|groceries|order|market|milk|eggs/.test(txt)) { category = 'shopping'; priority = 'low'; reason = 'Detected shopping keywords.'; }
  else if (/report|meeting|project|client|email|deploy|code|bug|work|office|deadline|submit/.test(txt)) { category = 'work'; reason = 'Detected work/project keywords.'; }
  if (/urgent|asap|today|deadline|immediately|overdue|critical|submit|pay/.test(txt)) { priority = 'high'; reason += ' Marked high priority for urgency.'; }
  else if (/later|sometime|maybe|optional|read|browse/.test(txt)) { priority = 'low'; }
  return { category, priority, reason };
}

function localApi(path, opts={}) {
  const method = (opts.method || 'GET').toUpperCase();
  const body = opts.body ? JSON.parse(opts.body) : {};
  const cleanPath = path.split('?')[0];
  const qs = new URLSearchParams(path.includes('?') ? path.split('?')[1] : '');

  if (cleanPath === '/' && method === 'GET') {
    return { status: 'ok', mode: 'browser' };
  }

  let list = _localTasks();
  const rl = _localRLState();

  if (cleanPath === '/tasks/' && method === 'GET') {
    return list.map(t => ({ ...t, rl_score: _scoreTask(t, rl.q) }));
  }
  if (cleanPath === '/tasks/stats/overview' && method === 'GET') {
    return _localStats(list);
  }
  if (cleanPath === '/tasks/' && method === 'POST') {
    const xpMap = { high: 30, medium: 20, low: 10 };
    const t = {
      id: uid(),
      completed: false,
      pomodoros: 0,
      tags: [],
      recurrence: 'none',
      description: '',
      due_date: '',
      due_time: '',
      category: 'personal',
      priority: 'medium',
      ...body,
      xp_reward: xpMap[body.priority || 'medium'] || 20,
    };
    t.rl_score = _scoreTask(t, rl.q);
    list.unshift(t);
    _saveLocalTasks(list);
    return t;
  }
  const pomoMatch = cleanPath.match(/^\/tasks\/([^/]+)\/pomodoro$/);
  if (pomoMatch && method === 'POST') {
    const id = decodeURIComponent(pomoMatch[1]);
    const idx = list.findIndex(t => t.id === id);
    if (idx !== -1) {
      list[idx].pomodoros = (list[idx].pomodoros || 0) + 1;
      save('f_xp', load('f_xp', 0) + 15);
      _saveLocalTasks(list);
      return list[idx];
    }
    return null;
  }
  const taskMatch = cleanPath.match(/^\/tasks\/([^/]+)$/);
  if (taskMatch) {
    const id = decodeURIComponent(taskMatch[1]);
    const idx = list.findIndex(t => t.id === id);
    if (method === 'PUT' && idx !== -1) {
      const wasDone = list[idx].completed;
      list[idx] = { ...list[idx], ...body };
      if (!wasDone && list[idx].completed) {
        save('f_xp', load('f_xp', 0) + (list[idx].xp_reward || 20));
        save('f_streak', Math.max(1, load('f_streak', 0)));
      }
      list[idx].rl_score = _scoreTask(list[idx], rl.q);
      _saveLocalTasks(list);
      return list[idx];
    }
    if (method === 'DELETE') {
      list = list.filter(t => t.id !== id);
      _saveLocalTasks(list);
      return { ok: true };
    }
  }

  if (cleanPath === '/rl/recommend' && method === 'GET') {
    const limit = parseInt(qs.get('limit') || '3', 10);
    const pending = list
      .filter(t => !t.completed)
      .map(t => ({ ...t, rl_score: _scoreTask(t, rl.q) }))
      .sort((a, b) => b.rl_score - a.rl_score)
      .slice(0, limit);
    return { recommendations: pending };
  }
  if (cleanPath === '/rl/stats' && method === 'GET') {
    const avg = rl.rewards.length ? (rl.rewards.reduce((a, b) => a + b, 0) / rl.rewards.length).toFixed(2) : 0;
    return {
      total_steps: rl.steps,
      avg_reward: Number(avg),
      learning_stage: rl.steps >= 15 ? 'Optimized' : rl.steps >= 5 ? 'Adapting' : 'Exploring',
      agent_stats: { epsilon: rl.epsilon, states_explored: Object.keys(rl.q).length },
    };
  }
  if (cleanPath === '/rl/feedback' && method === 'POST') {
    const t = list.find(x => x.id === body.task_id);
    if (t) {
      const key = `${t.category}:${t.priority}`;
      const reward = body.completed ? (body.was_recommended ? 2.0 : 1.0) : -0.5;
      rl.q[key] = (rl.q[key] || 0) + 0.25 * (reward - (rl.q[key] || 0));
      rl.steps += 1;
      rl.epsilon = Math.max(0.1, Number((rl.epsilon * 0.94).toFixed(3)));
      rl.rewards.push(reward);
      _saveLocalRLState(rl);
    }
    return { ok: true };
  }
  if (cleanPath === '/rl/reset' && method === 'POST') {
    _saveLocalRLState({ steps: 0, epsilon: 0.85, q: {}, rewards: [] });
    return { ok: true };
  }

  const riskMatch = cleanPath.match(/^\/ml\/risk\/(.+)$/);
  if (riskMatch && method === 'GET') {
    const id = decodeURIComponent(riskMatch[1]);
    const t = list.find(x => x.id === id);
    if (!t) return null;
    const pendingCount = list.filter(x => !x.completed).length;
    let prob = t.priority === 'high' ? 62 : t.priority === 'medium' ? 40 : 22;
    let reason = `Priority is ${t.priority} with ${pendingCount} pending tasks.`;
    let tip = 'Start with a focused 25-minute Pomodoro session.';
    if (t.due_date) {
      const diff = Math.round((new Date(t.due_date + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 86400000);
      if (diff < 0) { prob += 28; reason = `Overdue by ${Math.abs(diff)} day(s) and still pending.`; tip = 'Tackle this immediately or reschedule realistically.'; }
      else if (diff === 0) { prob += 18; reason = 'Due today with limited buffer remaining.'; tip = 'Block time today and break it into 2–3 quick steps.'; }
      else if (diff === 1) { prob += 8; reason = 'Due tomorrow; best handled before deadlines stack.'; }
    }
    prob = Math.min(95, Math.max(10, prob + Math.min(10, pendingCount)));
    const risk = prob >= 70 ? 'high' : prob >= 45 ? 'medium' : 'low';
    return { risk, probability: prob, reason, tip };
  }
  if (cleanPath === '/ml/status' && method === 'GET') {
    return { model: 'Completion Risk Scorer (Browser)', version: '2.0', training_samples: 1200 };
  }

  if (cleanPath === '/ai/stats' && method === 'GET') {
    return { mode: 'Smart Local AI Mode', ai_powered: false, ai_configured: false, ai_status: 'local', total_calls: aiCalls() };
  }
  if (cleanPath === '/ai/categorize' && method === 'POST') {
    return _detectCatPri(body.title || '', body.description || '');
  }
  if (cleanPath === '/ai/describe' && method === 'POST') {
    const title = body.title || 'this task';
    const cat = cap(body.category || 'personal');
    return { description: `Action plan for "${title}" (${cat}): 1) Define the clear outcome. 2) Gather anything needed before starting. 3) Complete the main step in a focused block. 4) Review and mark done.` };
  }
  if (cleanPath === '/ai/suggest' && method === 'POST') {
    const goal = (body.goal || 'your goal').trim();
    const cat = body.category || _detectCatPri(goal).category;
    const subtasks = [
      { title: `Clarify scope & deadline for: ${goal}`, priority: 'high', category: cat, estimated_minutes: 15 },
      { title: `Research references & requirements for ${goal}`, priority: 'medium', category: cat, estimated_minutes: 30 },
      { title: `Create first working draft / milestone for ${goal}`, priority: 'high', category: cat, estimated_minutes: 45 },
      { title: `Review, refine & finalize ${goal}`, priority: 'medium', category: cat, estimated_minutes: 25 },
    ];
    return { count: subtasks.length, subtasks };
  }
  if (cleanPath === '/ai/summary' && method === 'GET') {
    const pend = list.filter(t => !t.completed);
    const done = list.filter(t => t.completed);
    const overdue = pend.filter(isOverdue);
    const high = pend.filter(t => t.priority === 'high');
    const top = high[0] || pend[0];
    return {
      summary: `You have completed ${done.length} of ${list.length} tasks (${pend.length} pending, ${overdue.length} overdue, ${high.length} high priority). ` +
        (top ? `Recommended next focus: "${top.title}".` : 'All caught up — great work!'),
    };
  }
  return null;
}

async function api(path, opts={}) {
  if (IS_STATIC_HOST) {
    return localApi(path, opts);
  }
  try {
    const r = await fetch(API+path, { headers:{'Content-Type':'application/json'}, ...opts });
    if(!r.ok) throw new Error(r.status);
    return await r.json();
  } catch(e) {
    console.warn('[API fallback->local]',path,e.message);
    return localApi(path, opts);
  }
}
const GET  = p       => api(p);
const POST = (p,b)   => api(p,{method:'POST',body:JSON.stringify(b)});
const PUT  = (p,b)   => api(p,{method:'PUT', body:JSON.stringify(b)});
const DEL  = p       => api(p,{method:'DELETE'});

// ─── Toast ────────────────────────────────────────────────────────
function toast(msg, type='info', dur=2800) {
  const c=document.getElementById('toasts');
  const t=document.createElement('div');
  t.className=`toast ${type}`;
  const ico={ok:'✅',err:'❌',info:'ℹ️',warn:'⚠️'};
  t.innerHTML=`<span>${ico[type]||'ℹ️'}</span><span>${msg}</span>`;
  c.appendChild(t);
  setTimeout(()=>{ t.classList.add('toast-out'); setTimeout(()=>t.remove(),300); }, dur);
}

// ─── XP Popup ─────────────────────────────────────────────────────
function xpPop(xp) {
  const el=document.getElementById('xpPop');
  el.textContent=`+${xp} XP ⚡`;
  el.classList.remove('hidden');
  el.style.animation='none'; void el.offsetWidth;
  el.style.animation='xpAnim .95s ease forwards';
  setTimeout(()=>el.classList.add('hidden'), 1000);
}

// ─── Splash → Boot ────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    const s=document.getElementById('splash');
    s.style.opacity='0'; s.style.transition='opacity .5s';
    setTimeout(() => { s.style.display='none'; document.getElementById('app').classList.remove('hidden'); boot(); }, 500);
  }, 2400);
});

async function boot() {
  applyTheme(themeColor);
  updateHeader();
  loadHabits(); loadNotes();
  initNav(); initSearch(); initFilters();
  initTaskModal(); initDetailModal();
  initHabitModal(); initNoteModal();
  initPomodoro(); initSettings();
  document.getElementById('fabBtn').addEventListener('click', () => openTaskModal());
  await loadAll();
  checkStatus();
  loadRLBand();
}

// ─── Load All Data ────────────────────────────────────────────────
async function loadAll() {
  const [t, s] = await Promise.all([GET('/tasks/'), GET('/tasks/stats/overview')]);
  if(t) tasks = t; else tasks = load('f_tasks', getDemoTasks());
  if(s) stats = s;
  renderAll();
}

function getDemoTasks() {
  return [
    {id:'d1',title:'Finish project report',description:'Complete Q4 report and submit to manager',priority:'high',category:'work',due_date:today(),due_time:'17:00',tags:['report','Q4'],completed:false,xp_reward:30,rl_score:88,pomodoros:0,recurrence:'none'},
    {id:'d2',title:'Morning workout',description:'30 min cardio + 20 min weights',priority:'medium',category:'health',due_date:today(),due_time:'07:00',tags:['fitness'],completed:true,xp_reward:20,rl_score:60,pomodoros:2,recurrence:'daily'},
    {id:'d3',title:'Buy groceries',description:'Milk, eggs, bread, fruits, vegetables',priority:'low',category:'shopping',due_date:tmrw(),due_time:'',tags:['groceries'],completed:false,xp_reward:10,rl_score:40,pomodoros:0,recurrence:'weekly'},
    {id:'d4',title:'Read Atomic Habits',description:'Chapter 5-7: The 3rd and 4th Laws',priority:'low',category:'study',due_date:tmrw(),due_time:'20:00',tags:['reading'],completed:false,xp_reward:10,rl_score:35,pomodoros:0,recurrence:'none'},
    {id:'d5',title:'Pay electricity bill',description:'Due this month — online payment',priority:'high',category:'finance',due_date:today(),due_time:'',tags:['bill'],completed:false,xp_reward:30,rl_score:92,pomodoros:0,recurrence:'monthly'},
    {id:'d6',title:'Call dentist',description:'Schedule 6-month checkup',priority:'medium',category:'health',due_date:'',due_time:'',tags:[],completed:false,xp_reward:20,rl_score:50,pomodoros:0,recurrence:'none'},
  ];
}

function renderAll() { renderHome(); updateLevelBar(); updateHeaderXP(); updateNotifBadge(); updatePomoTaskList(); }

// ─── Header ───────────────────────────────────────────────────────
function updateHeader() {
  const h=new Date().getHours();
  document.getElementById('greetEl').textContent = h<12?'Good Morning! 🌅':h<17?'Good Afternoon! ☀️':'Good Evening! 🌙';
  document.getElementById('dateEl').textContent = new Date().toLocaleDateString('en-US',{weekday:'short',month:'long',day:'numeric'});
}
function updateHeaderXP() { if(stats.xp!==undefined) document.getElementById('xpNum').textContent=stats.xp; }
function updateNotifBadge() {
  const n = tasks.filter(t=>t.priority==='high'&&!t.completed).length;
  const b = document.getElementById('nbadge');
  if(n>0){b.textContent=n;b.classList.remove('hidden');}else b.classList.add('hidden');
}
function updateLevelBar() {
  const xp=stats.xp||0, lv=stats.level||1;
  const cur=LVL_XP[lv-1]||0, nxt=LVL_XP[lv]||7000;
  const pct=Math.min(((xp-cur)/(nxt-cur))*100,100)||0;
  document.getElementById('lvlBadge').textContent=`Lv.${lv}`;
  document.getElementById('lvlName').textContent=LVL_NAMES[lv]||'Master';
  document.getElementById('lvlFill').style.width=pct+'%';
  document.getElementById('lvlXp').textContent=`${xp}/${nxt} XP`;
  document.getElementById('pLv').textContent=lv;
  document.getElementById('pXP').textContent=xp;
  document.getElementById('pStreak').textContent=stats.streak||0;
  document.getElementById('pPomo').textContent=stats.pomodoros_total||0;
  document.getElementById('pDone').textContent=stats.tasks_completed_all||tasks.filter(t=>t.completed).length;
}

// ─── Navigation ───────────────────────────────────────────────────
function initNav() {
  document.querySelectorAll('.nv[data-v]').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.nv').forEach(x=>x.classList.remove('active'));
      b.classList.add('active'); showView(b.dataset.v);
    });
  });
}
function showView(id) {
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  const v=document.getElementById(id); if(v) v.classList.add('active');
  if(id==='v-stats')   renderAnalytics();
  if(id==='v-rl')      loadRLView();
  if(id==='v-ai')      loadAIStatus();
  if(id==='v-habits')  renderHabits();
  if(id==='v-notes')   renderNotes();
  if(id==='v-pomo')    renderPomoHistory();
}

// ─── Search & Filters ─────────────────────────────────────────────
function initSearch() {
  document.getElementById('searchBtn').addEventListener('click', () => {
    const b=document.getElementById('searchBar'); b.classList.toggle('hidden');
    if(!b.classList.contains('hidden')) document.getElementById('searchIn').focus();
  });
  document.getElementById('searchClear').addEventListener('click', () => {
    document.getElementById('searchIn').value=''; searchQ='';
    document.getElementById('searchBar').classList.add('hidden'); renderHome();
  });
  document.getElementById('searchIn').addEventListener('input', e => { searchQ=e.target.value.toLowerCase(); renderHome(); });
}
function initFilters() {
  document.querySelectorAll('.ftab').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.ftab').forEach(x=>x.classList.remove('active'));
    b.classList.add('active'); curFilter=b.dataset.f; renderHome();
  }));
  document.querySelectorAll('.cchip').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.cchip').forEach(x=>x.classList.remove('active'));
    b.classList.add('active'); curCat=b.dataset.c; renderHome();
  }));
}

// ─── Home Render ──────────────────────────────────────────────────
function renderHome() {
  updateStats();
  let list = [...tasks];
  const t=today();
  if(curFilter==='today')    list=list.filter(x=>x.due_date===t);
  else if(curFilter==='upcoming') list=list.filter(x=>x.due_date>t&&!x.completed);
  else if(curFilter==='overdue') list=list.filter(x=>isOverdue(x));
  else if(curFilter==='done') list=list.filter(x=>x.completed);
  if(curCat!=='all') list=list.filter(x=>x.category===curCat);
  if(searchQ) list=list.filter(x=>
    x.title.toLowerCase().includes(searchQ)||
    (x.description||'').toLowerCase().includes(searchQ)||
    (x.tags||[]).some(g=>g.toLowerCase().includes(searchQ))
  );
  list.sort((a,b)=>{
    if(a.completed!==b.completed) return a.completed?1:-1;
    const po={high:0,medium:1,low:2};
    if(po[a.priority]!==po[b.priority]) return po[a.priority]-po[b.priority];
    if(a.due_date&&b.due_date) return a.due_date.localeCompare(b.due_date);
    return 0;
  });
  const el=document.getElementById('taskList');
  el.innerHTML='';
  if(!list.length) { el.innerHTML=`<div class="empty"><div class="empty-ico">📭</div><h3>No tasks here!</h3><p>Tap + to add your first task</p></div>`; return; }
  const frag=document.createDocumentFragment();
  list.forEach((t,i)=>frag.appendChild(makeCard(t,i)));
  el.appendChild(frag);
}

function updateStats() {
  const done=tasks.filter(t=>t.completed).length, total=tasks.length;
  const urgent=tasks.filter(t=>t.priority==='high'&&!t.completed).length;
  const tod=tasks.filter(t=>isDueToday(t)&&!t.completed).length;
  const pomoCnt=pomoLog.filter(p=>p.date===today()&&p.mode==='work').length;
  document.getElementById('cDone').textContent=done;
  document.getElementById('cTotal').textContent=total;
  document.getElementById('cUrgent').textContent=urgent;
  document.getElementById('cToday').textContent=tod;
  document.getElementById('cDoneS').textContent=done;
  document.getElementById('cPomo').textContent=pomoCnt;
  const pct=total?Math.round(done/total*100):0;
  document.getElementById('progPct').textContent=pct+'%';
  document.getElementById('progCircle').style.strokeDashoffset=213.6-(213.6*pct/100);
  document.getElementById('progSub').textContent=
    pct===100?'All done! Amazing! 🎉':pct>60?'Great progress! 💪':pct>30?'Keep going! 🚀':'Let\'s get started! ✨';
}

function makeCard(task, idx) {
  const isRL = rlSet.has(task.id);
  const c = document.createElement('div');
  c.className = `tcard ${task.priority} ${task.completed?'done':''} ${isRL?'rl-rec':''}`;
  c.dataset.id = task.id;
  c.style.animationDelay = `${idx*.05}s`;
  const dCls = isOverdue(task)?'overdue':isDueToday(task)?'soon':'';
  const tags = (task.tags||[]).slice(0,3).map(t=>`<span class="ttag">#${esc(t)}</span>`).join('');
  const rcr = task.recurrence && task.recurrence!=='none' ? `<span class="recur-badge">🔁${cap(task.recurrence)}</span>`:'';
  c.innerHTML = `
    <button class="tcard-cb"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg></button>
    <div class="tcard-body">
      <div class="tcard-title">${esc(task.title)}${isRL?'<span style="margin-left:5px;font-size:.58rem;color:var(--a2)">🧠</span>':''}</div>
      ${task.description?`<div class="tcard-desc">${esc(task.description)}</div>`:''}
      <div class="tcard-meta">
        <span class="tcard-cat">${CAT_ICONS[task.category]||''} ${cap(task.category)}</span>
        ${task.due_date?`<span class="tcard-due ${dCls}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>${fmtDate(task.due_date)}${task.due_time?' '+task.due_time:''}</span>`:''}
        <span class="tcard-xp">+${task.xp_reward||10}XP</span>
        ${task.pomodoros?`<span class="tcard-xp" style="background:rgba(249,115,22,.12);color:#fb923c">🍅${task.pomodoros}</span>`:''}
        ${rcr}
      </div>
      ${tags?`<div class="tcard-tags">${tags}</div>`:''}
    </div>
    <div class="tcard-acts">
      <button class="tact edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
      <button class="tact del"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg></button>
    </div>`;
  c.querySelector('.tcard-cb').addEventListener('click', e => { e.stopPropagation(); toggleTask(task.id); });
  c.querySelector('.tact.edit').addEventListener('click', e => { e.stopPropagation(); openTaskModal(task.id); });
  c.querySelector('.tact.del').addEventListener('click', e => { e.stopPropagation(); deleteTask(task.id); });
  c.addEventListener('click', () => openDetail(task.id));
  return c;
}

// ─── CRUD ─────────────────────────────────────────────────────────
async function toggleTask(id) {
  const task=tasks.find(t=>t.id===id); if(!task) return;
  const was=task.completed; task.completed=!task.completed; renderHome();
  const r=await PUT(`/tasks/${id}`,{completed:task.completed});
  if(r) Object.assign(task,r);
  if(!was) { xpPop(task.xp_reward||10); toast(`Done! +${task.xp_reward||10} XP 🎉`,'ok'); await loadAll(); POST('/rl/feedback',{task_id:id,completed:true,was_recommended:rlSet.has(id)}); incrRL(); }
  else { toast('Marked pending','info'); await loadAll(); }
  renderHome();
}

async function deleteTask(id) {
  tasks=tasks.filter(t=>t.id!==id); renderHome();
  await DEL(`/tasks/${id}`);
  closeDetail(); toast('Task deleted','err');
}

async function saveTask(data) {
  if(editId) {
    const r=await PUT(`/tasks/${editId}`,data);
    const i=tasks.findIndex(t=>t.id===editId);
    if(r&&i!==-1) tasks[i]=r; else if(i!==-1) Object.assign(tasks[i],data);
    toast('Task updated ✏️','ok'); editId=null;
  } else {
    const r=await POST('/tasks/',data);
    if(r) tasks.unshift(r); else tasks.unshift({id:uid(),completed:false,xp_reward:10,pomodoros:0,rl_score:0,...data});
    toast(`Added! +${r?.xp_reward||10} XP ✅`,'ok');
  }
  await loadAll(); renderHome();
}

// ─── Task Modal ───────────────────────────────────────────────────
function initTaskModal() {
  document.getElementById('modalTaskClose').addEventListener('click', closeTaskModal);
  document.getElementById('modalTaskCancel').addEventListener('click', closeTaskModal);
  document.getElementById('modalTaskSave').addEventListener('click', onSaveTask);
  document.getElementById('modalTask').addEventListener('click', e => { if(e.target===document.getElementById('modalTask')) closeTaskModal(); });
  document.querySelectorAll('.prib[data-p]').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.prib[data-p]').forEach(x=>x.classList.remove('active'));
    b.classList.add('active'); selPri=b.dataset.p;
  }));
  // AI inline
  document.getElementById('btnAiDetect').addEventListener('click', async () => {
    const title=document.getElementById('inTitle').value.trim(); if(!title){toast('Enter a title first','warn');return;}
    const btn=document.getElementById('btnAiDetect'); btn.textContent='...'; btn.disabled=true;
    const r=await POST('/ai/categorize',{title,description:document.getElementById('inDesc').value});
    btn.textContent='🤖'; btn.disabled=false;
    if(r){document.getElementById('inCat').value=r.category||'personal';document.querySelectorAll('.prib[data-p]').forEach(b=>b.classList.toggle('active',b.dataset.p===r.priority));selPri=r.priority||'medium';toast(`AI: ${cap(r.category)} · ${cap(r.priority)} ✨`,'ok');incrAI();}
    else toast('AI unavailable','warn');
  });
  document.getElementById('btnAiDesc').addEventListener('click', async () => {
    const title=document.getElementById('inTitle').value.trim(); if(!title){toast('Enter a title first','warn');return;}
    const btn=document.getElementById('btnAiDesc'); btn.textContent='...'; btn.disabled=true;
    const r=await POST('/ai/describe',{title,category:document.getElementById('inCat').value});
    btn.textContent='✍️'; btn.disabled=false;
    if(r){document.getElementById('inDesc').value=r.description;toast('AI description written! ✍️','ok');incrAI();}
    else toast('AI unavailable','warn');
  });
}
function openTaskModal(id=null) {
  editId=id;
  document.getElementById('modalTaskTitle').textContent=id?'Edit Task':'New Task';
  document.getElementById('inTitle').value=''; document.getElementById('inDesc').value='';
  document.getElementById('inCat').value='work'; document.getElementById('inDate').value=today();
  document.getElementById('inTime').value=''; document.getElementById('inRemind').value='none';
  document.getElementById('inTags').value=''; document.getElementById('inRecur').value='none';
  selPri='medium'; document.querySelectorAll('.prib[data-p]').forEach(b=>b.classList.toggle('active',b.dataset.p==='medium'));
  if(id) {
    const t=tasks.find(x=>x.id===id); if(t) {
      document.getElementById('inTitle').value=t.title;
      document.getElementById('inDesc').value=t.description||'';
      document.getElementById('inCat').value=t.category||'work';
      document.getElementById('inDate').value=t.due_date||'';
      document.getElementById('inTime').value=t.due_time||'';
      document.getElementById('inRemind').value=t.reminder||'none';
      document.getElementById('inTags').value=(t.tags||[]).join(', ');
      document.getElementById('inRecur').value=t.recurrence||'none';
      selPri=t.priority||'medium';
      document.querySelectorAll('.prib[data-p]').forEach(b=>b.classList.toggle('active',b.dataset.p===t.priority));
    }
  }
  document.getElementById('modalTask').classList.remove('hidden');
  setTimeout(()=>document.getElementById('inTitle').focus(),300);
}
function closeTaskModal(){document.getElementById('modalTask').classList.add('hidden');editId=null;}
function onSaveTask(){
  const title=document.getElementById('inTitle').value.trim();
  if(!title){toast('Please enter a title!','warn');return;}
  const tags=document.getElementById('inTags').value.split(',').map(t=>t.trim()).filter(Boolean);
  saveTask({title,description:document.getElementById('inDesc').value.trim(),priority:selPri,category:document.getElementById('inCat').value,due_date:document.getElementById('inDate').value,due_time:document.getElementById('inTime').value,reminder:document.getElementById('inRemind').value,tags,recurrence:document.getElementById('inRecur').value});
  closeTaskModal();
}

// ─── Detail Modal ─────────────────────────────────────────────────
function initDetailModal() {
  document.getElementById('detClose').addEventListener('click', closeDetail);
  document.getElementById('modalDetail').addEventListener('click', e=>{if(e.target===document.getElementById('modalDetail'))closeDetail();});
  document.getElementById('detDel').addEventListener('click', ()=>{const id=document.getElementById('modalDetail').dataset.id;if(id)deleteTask(id);});
  document.getElementById('detEdit').addEventListener('click', ()=>{const id=document.getElementById('modalDetail').dataset.id;closeDetail();openTaskModal(id);});
  document.getElementById('detToggle').addEventListener('click', ()=>{const id=document.getElementById('modalDetail').dataset.id;if(id){toggleTask(id);closeDetail();}});
}
async function openDetail(id) {
  const task=tasks.find(t=>t.id===id); if(!task) return;
  const modal=document.getElementById('modalDetail'); modal.dataset.id=id;
  const pc={high:'var(--hi)',medium:'var(--me)',low:'var(--lo)'};
  const pb={high:'var(--hibg)',medium:'var(--mebg)',low:'var(--lobg)'};
  const pl={high:'🔴 High',medium:'🟡 Medium',low:'🟢 Low'};
  const badge=document.getElementById('detBadge');
  badge.textContent=pl[task.priority]; badge.style.background=pb[task.priority]; badge.style.color=pc[task.priority]; badge.style.border=`1px solid ${pc[task.priority]}50`;
  document.getElementById('detTitle').textContent=task.title;
  document.getElementById('detDesc').textContent=task.description||'No description added.';
  document.getElementById('detCat').textContent=`${CAT_ICONS[task.category]||''} ${cap(task.category)}`;
  document.getElementById('detDue').textContent=task.due_date?`${fmtDate(task.due_date)}${task.due_time?' at '+task.due_time:''}` : 'No due date';
  document.getElementById('detXP').textContent=`${task.xp_reward||10} XP reward`;
  document.getElementById('detRL').textContent=`RL Score: ${task.rl_score||0}${rlSet.has(id)?' 🧠 Recommended':''}`;
  document.getElementById('detPomo').textContent=`${task.pomodoros||0} Pomodoro sessions`;
  document.getElementById('detRecur').textContent=RECUR_ICONS[task.recurrence||'none'];
  const st=document.getElementById('detStatus');
  st.textContent=task.completed?'✅ Completed':'⏳ Pending'; st.className=`det-status ${task.completed?'done':'pend'}`;
  document.getElementById('detToggle').textContent=task.completed?'↩️ Mark Incomplete':'✅ Mark Complete';
  const rb=document.getElementById('riskBox'); rb.classList.add('hidden');
  if(!task.completed){
    const risk=await GET(`/ml/risk/${encodeURIComponent(id)}`);
    if(risk){ rb.className=`risk-box ${risk.risk}`; rb.classList.remove('hidden'); document.getElementById('riskBadge').textContent=cap(risk.risk)+` (${risk.probability}%) · RF`; document.getElementById('riskReason').textContent=risk.reason; document.getElementById('riskTip').textContent='💡 '+risk.tip; }
  }
  modal.classList.remove('hidden');
}
function closeDetail(){document.getElementById('modalDetail').classList.add('hidden');}

// ─── RL Band ──────────────────────────────────────────────────────
async function loadRLBand() {
  const btn=document.getElementById('rlRefresh'); btn.classList.add('spin');
  const r=await GET('/rl/recommend?limit=3'); btn.classList.remove('spin');
  const el=document.getElementById('rlPicks'); el.innerHTML='';
  if(!r||!r.recommendations?.length){el.innerHTML='<div class="rl-ph">No pending tasks</div>';return;}
  rlSet=new Set(r.recommendations.map(t=>t.id));
  r.recommendations.forEach((t,i)=>{
    const p=document.createElement('div'); p.className='rl-pick';
    p.innerHTML=`<div class="rl-pick-rank">${i+1}</div><div class="rl-pick-score">${Math.round(t.rl_score)||0}</div><div class="rl-pick-info"><div class="rl-pick-title">${esc(t.title)}</div><div class="rl-pick-meta"><span>${CAT_ICONS[t.category]||''}</span><span>${t.priority==='high'?'🔴':t.priority==='medium'?'🟡':'🟢'} ${cap(t.priority)}</span>${t.due_date?`<span>📅 ${fmtDate(t.due_date)}</span>`:''}</div></div>`;
    p.addEventListener('click',()=>openDetail(t.id)); el.appendChild(p);
  });
}
document.getElementById('rlRefresh').addEventListener('click',()=>{loadRLBand();toast('RL refreshed 🧠','info');});

// ─── RL View ──────────────────────────────────────────────────────
async function loadRLView() {
  const r=await GET('/rl/stats');
  if(r){document.getElementById('rs1').textContent=r.total_steps||0;document.getElementById('rs2').textContent=(r.agent_stats?.epsilon||0.9).toFixed(2);document.getElementById('rs3').textContent=r.agent_stats?.states_explored||0;document.getElementById('rs4').textContent=r.avg_reward||0;document.getElementById('rlStage').textContent=r.learning_stage||'Exploring';}
  const rec=await GET('/rl/recommend?limit=10');
  const el=document.getElementById('rlTaskList'); el.innerHTML='';
  if(rec?.recommendations?.length) rec.recommendations.forEach((t,i)=>el.appendChild(makeCard(t,i)));
  else el.innerHTML='<div class="empty"><div class="empty-ico">🧠</div><h3>No pending tasks</h3></div>';
  document.getElementById('btnRLRefreshView').onclick=()=>{loadRLView();toast('RL refreshed','info');};
  document.getElementById('btnRLReset').onclick=async()=>{if(!confirm('Reset RL agent?'))return;await POST('/rl/reset',{});toast('RL agent reset! 🔄','info');loadRLView();};
}

// ─── AI Features ──────────────────────────────────────────────────
async function loadAIStatus() {
  const [r,ml]=await Promise.all([GET('/ai/stats'),GET('/ml/status')]);
  if(r){const aiStatus=r.ai_status==='available'?'🟢 Gemini API connected':r.ai_status==='unavailable'?'⚡ Gemini unavailable; using local fallback':r.ai_configured?'🔑 Gemini key configured; availability checked on use':'⚡ Smart mock mode (add a valid GEMINI_API_KEY to backend/.env)';document.getElementById('aiStatusTitle').textContent=r.mode||'AI Mode';document.getElementById('aiStatusSub').textContent=aiStatus;document.getElementById('aiCallsBadge').textContent=`${r.total_calls||0} calls`;}
  if(ml){document.getElementById('mlModelStatus').textContent=`${ml.model} v${ml.version} · ${ml.training_samples.toLocaleString()} reproducible demo examples`;}
}

document.getElementById('btnSummary').addEventListener('click', async()=>{
  const btn=document.getElementById('btnSummary'); const out=document.getElementById('outSummary');
  btn.textContent='Generating...'; btn.disabled=true;
  out.innerHTML='<div class="ai-spin">Generating summary...</div>'; out.classList.remove('hidden');
  const r=await GET('/ai/summary'); btn.textContent='Generate'; btn.disabled=false;
  if(r){out.textContent=r.summary;incrAI();toast('Daily summary ready! 📋','ok');}
  else out.textContent='⚠️ Could not connect to AI backend.';
});

document.getElementById('btnSuggest').addEventListener('click', async()=>{
  const goal=document.getElementById('inGoal').value.trim(); if(!goal){toast('Enter a goal first','warn');return;}
  const btn=document.getElementById('btnSuggest'); const out=document.getElementById('outSuggest');
  btn.textContent='🧠 Thinking...'; btn.disabled=true;
  out.innerHTML='<div class="ai-spin">Generating sub-tasks...</div>'; out.classList.remove('hidden');
  const r=await POST('/ai/suggest',{goal,category:document.getElementById('selGoalCat').value});
  btn.textContent='🧠 Generate Sub-Tasks'; btn.disabled=false;
  if(r?.subtasks){
    out.innerHTML=`<div style="font-size:.8rem;font-weight:600;margin-bottom:9px">AI suggests ${r.count} tasks for: <em>${esc(goal)}</em></div>`;
    r.subtasks.forEach(st=>{
      const item=document.createElement('div'); item.className='ai-sub-item';
      item.innerHTML=`<div style="flex:1;min-width:0"><div style="font-size:.8rem;font-weight:600">${esc(st.title)}</div><div style="font-size:.68rem;color:var(--t2);margin-top:2px">${st.priority==='high'?'🔴':'🟡'} ${cap(st.priority)} · ${CAT_ICONS[st.category]||''} ${cap(st.category)} · ~${st.estimated_minutes}min</div></div><button class="ai-sub-add">+ Add</button>`;
      item.querySelector('.ai-sub-add').addEventListener('click',async e=>{e.stopPropagation();await saveTask({title:st.title,priority:st.priority,category:st.category,description:'',due_date:'',due_time:'',reminder:'none',tags:[],recurrence:'none',ai_generated:true});item.querySelector('.ai-sub-add').textContent='✅';item.querySelector('.ai-sub-add').disabled=true;});
      out.appendChild(item);
    });
    incrAI(); toast('Sub-tasks generated! 💡','ok');
  } else out.innerHTML='<div style="color:var(--t2);font-size:.8rem">⚠️ AI unavailable. Try again.</div>';
});

document.getElementById('btnCategorize').addEventListener('click', async()=>{
  const title=document.getElementById('inCatTitle').value.trim(); if(!title){toast('Enter a title','warn');return;}
  const btn=document.getElementById('btnCategorize'); const out=document.getElementById('outCategorize');
  btn.textContent='Detecting...'; btn.disabled=true;
  const r=await POST('/ai/categorize',{title,description:''}); btn.textContent='✨ Auto-Detect'; btn.disabled=false;
  if(r){out.innerHTML=`<div style="display:flex;flex-direction:column;gap:7px"><div>📂 <b>Category:</b> ${CAT_ICONS[r.category]||''} ${cap(r.category)}</div><div>${r.priority==='high'?'🔴':'🟡'} <b>Priority:</b> ${cap(r.priority)}</div><div>💬 <b>Reason:</b> ${esc(r.reason||'')}</div></div>`;out.classList.remove('hidden');incrAI();toast('Categorized! 🏷️','ok');}
});

document.getElementById('btnDescribe').addEventListener('click', async()=>{
  const title=document.getElementById('inDescTitle').value.trim(); if(!title){toast('Enter a title','warn');return;}
  const btn=document.getElementById('btnDescribe'); const out=document.getElementById('outDescribe');
  btn.textContent='Writing...'; btn.disabled=true;
  const r=await POST('/ai/describe',{title,category:document.getElementById('selDescCat').value}); btn.textContent='📝 Write Description'; btn.disabled=false;
  if(r){out.textContent=r.description;out.classList.remove('hidden');incrAI();toast('Description written! ✍️','ok');}
});

document.getElementById('btnCoach').addEventListener('click', async()=>{
  const btn=document.getElementById('btnCoach'); const out=document.getElementById('outCoach');
  btn.textContent='Thinking...'; btn.disabled=true;
  const r=await GET('/ai/summary'); btn.textContent='Ask AI'; btn.disabled=false;
  if(r){
    const done=tasks.filter(t=>t.completed).length, pend=tasks.filter(t=>!t.completed).length;
    const tips=['🎯 Focus on high-priority tasks first — your brain is sharpest in the morning.','🍅 Use Pomodoro: 25 min focus, 5 min break. Avoid switching tasks mid-session.','📋 Break big tasks into smaller sub-tasks using the AI Suggester.','🔥 Consistency beats intensity — completing 1 task daily beats 10 tasks weekly.','🧠 Trust the RL agent — it learns your patterns and optimizes your workflow.'];
    const tip=tips[Math.floor(Math.random()*tips.length)];
    out.innerHTML=`<b>📊 Your Snapshot:</b> ${done} done · ${pend} pending\n\n${r.summary}\n\n<b>💡 Coach Tip:</b>\n${tip}`;
    out.classList.remove('hidden'); incrAI(); toast('AI Coach ready! 🎯','ok');
  } else out.innerHTML='⚠️ Coach unavailable. Backend may be offline.'; out.classList.remove('hidden');
});

// ─── Pomodoro Timer ───────────────────────────────────────────────
const POMO_CFG = { work:{s:1500,label:'Focus Time'}, short:{s:300,label:'Short Break'}, long:{s:900,label:'Long Break'} };

function initPomodoro() {
  document.querySelectorAll('.ptab').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.ptab').forEach(x=>x.classList.remove('active'));b.classList.add('active');setPomoMode(b.dataset.m);}));
  document.getElementById('pomoStart').addEventListener('click', togglePomo);
  document.getElementById('pomoReset').addEventListener('click', resetPomo);
  document.getElementById('pomoSkip').addEventListener('click', skipPomo);
  renderPomoDisplay();
}

function setPomoMode(mode) {
  pomoMode=mode; pomoRun=false; clearInterval(pomoTimer);
  document.getElementById('pomoStart').textContent='▶';
  const cfg=POMO_CFG[mode]; pomoSecs=cfg.s; pomoMax=cfg.s;
  document.getElementById('pomoLabel').textContent=cfg.label;
  renderPomoDisplay();
}

function togglePomo() {
  if(pomoRun){clearInterval(pomoTimer);pomoRun=false;document.getElementById('pomoStart').textContent='▶';}
  else{pomoRun=true;document.getElementById('pomoStart').textContent='⏸';pomoTimer=setInterval(tickPomo,1000);}
}

function tickPomo() {
  if(pomoSecs<=0){clearInterval(pomoTimer);pomoRun=false;onPomoComplete();return;}
  pomoSecs--; renderPomoDisplay();
}

function resetPomo(){clearInterval(pomoTimer);pomoRun=false;document.getElementById('pomoStart').textContent='▶';setPomoMode(pomoMode);}
function skipPomo(){clearInterval(pomoTimer);pomoRun=false;onPomoComplete();}

function renderPomoDisplay() {
  const mins=Math.floor(pomoSecs/60), secs=pomoSecs%60;
  document.getElementById('pomoTime').textContent=`${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}`;
  const pct=(pomoMax-pomoSecs)/pomoMax;
  const circum=552.9;
  document.getElementById('pomoRing').style.strokeDashoffset=circum-(circum*pct);
  const todaySess=pomoLog.filter(p=>p.date===today()&&p.mode==='work').length;
  document.getElementById('pomoCount').textContent=todaySess;
}

async function onPomoComplete() {
  const sel=document.getElementById('pomoTask');
  const sess={id:uid(),mode:pomoMode,date:today(),time:new Date().toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'}),taskId:sel.value,taskTitle:sel.selectedOptions[0]?.text||'—'};
  pomoLog.push(sess); save('f_pomoLog',pomoLog);
  if(pomoMode==='work'){
    toast('🍅 Pomodoro done! +5 XP','ok',3500); xpPop(5);
    if(sel.value){await POST(`/tasks/${sel.value}/pomodoro`,{});await loadAll();}
    // Auto switch to short break
    setPomoMode('short'); document.querySelectorAll('.ptab').forEach(b=>b.classList.toggle('active',b.dataset.m==='short'));
  } else {
    toast(`Break done! Back to focus 💪`,'info');
    setPomoMode('work'); document.querySelectorAll('.ptab').forEach(b=>b.classList.toggle('active',b.dataset.m==='work'));
  }
  renderPomoHistory();
}

function renderPomoHistory() {
  const el=document.getElementById('pomoHistory'); el.innerHTML='';
  const recent=[...pomoLog].reverse().slice(0,8);
  if(!recent.length){el.innerHTML='<div style="color:var(--t3);font-size:.78rem;text-align:center;padding:16px">No sessions yet. Start focusing!</div>';return;}
  recent.forEach(s=>{
    const item=document.createElement('div'); item.className='phist-item';
    const ico=s.mode==='work'?'🍅':s.mode==='short'?'☕':'🌙';
    item.innerHTML=`<span>${ico}</span><span class="phist-task">${esc(s.taskTitle)}</span><span class="phist-time">${s.time} · ${s.date===today()?'Today':s.date}</span>`;
    el.appendChild(item);
  });
}

function updatePomoTaskList() {
  const sel=document.getElementById('pomoTask');
  sel.innerHTML='<option value="">— select task —</option>';
  tasks.filter(t=>!t.completed).forEach(t=>{
    const o=document.createElement('option'); o.value=t.id; o.textContent=t.title.slice(0,40); sel.appendChild(o);
  });
}

// ─── HABITS ───────────────────────────────────────────────────────
function loadHabits() { habits=load('f_habits',[]); }
function saveHabits()  { save('f_habits',habits); }

function initHabitModal() {
  document.getElementById('addHabitBtn').addEventListener('click',()=>document.getElementById('modalHabit').classList.remove('hidden'));
  document.getElementById('habitClose').addEventListener('click',()=>document.getElementById('modalHabit').classList.add('hidden'));
  document.getElementById('habitCancel').addEventListener('click',()=>document.getElementById('modalHabit').classList.add('hidden'));
  document.getElementById('habitSave').addEventListener('click', saveHabit);
  document.querySelectorAll('.ipick').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.ipick').forEach(x=>x.classList.remove('active'));b.classList.add('active');selHabitIcon=b.dataset.i;}));
  document.querySelectorAll('.prib[data-days]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.prib[data-days]').forEach(x=>x.classList.remove('active'));b.classList.add('active');selHabitDays=parseInt(b.dataset.days);}));
  document.querySelectorAll('[data-hc]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-hc]').forEach(x=>x.classList.remove('active'));b.classList.add('active');selHabitColor=b.dataset.hc;}));
}

function saveHabit() {
  const name=document.getElementById('hName').value.trim(); if(!name){toast('Enter habit name','warn');return;}
  habits.push({id:uid(),name,icon:selHabitIcon,color:selHabitColor,target:selHabitDays,log:{},streak:0,created:today()});
  saveHabits(); document.getElementById('modalHabit').classList.add('hidden'); document.getElementById('hName').value='';
  renderHabits(); toast('Habit created! 💪','ok');
}

function renderHabits() {
  const el=document.getElementById('habitList'); el.innerHTML='';
  if(!habits.length){el.innerHTML='<div class="empty"><div class="empty-ico">📆</div><h3>No habits yet</h3><p>Build good habits daily</p></div>';renderHeatmap();return;}
  habits.forEach(h=>{
    const card=document.createElement('div'); card.className='habit-card';
    // Build last 7 days
    const days=[]; for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);days.push(d.toISOString().slice(0,10));}
    const daysHtml=days.map(d=>{
      const done=h.log[d]; const isToday=d===today(); const dn=new Date(d).getDay();
      const labels=['S','M','T','W','T','F','S'];
      return `<div class="hday ${done?'done':''} ${isToday?'today':''}" data-hid="${h.id}" data-date="${d}" title="${d}">${labels[dn]}</div>`;
    }).join('');
    const streak=calcStreak(h);
    card.innerHTML=`<div class="habit-icon" style="background:${h.color}30;border:2px solid ${h.color}40">${h.icon}</div><div class="habit-info"><div class="habit-name">${esc(h.name)}</div><div class="habit-streak">🔥 ${streak} day streak · ${h.target}x/week target</div><div class="habit-week">${daysHtml}</div></div><div class="habit-actions"><button class="habit-del-btn" data-hid="${h.id}">🗑️</button></div>`;
    card.querySelectorAll('.hday').forEach(d=>d.addEventListener('click',()=>toggleHabitDay(h.id,d.dataset.date)));
    card.querySelector('.habit-del-btn').addEventListener('click',()=>deleteHabit(h.id));
    el.appendChild(card);
  });
  renderHeatmap();
}

function calcStreak(h) {
  let streak=0,d=new Date();
  while(true){const ds=d.toISOString().slice(0,10);if(!h.log[ds])break;streak++;d.setDate(d.getDate()-1);}
  return streak;
}

function toggleHabitDay(hid, date) {
  const h=habits.find(x=>x.id===hid); if(!h) return;
  if(h.log[date]) delete h.log[date]; else { h.log[date]=true; if(date===today()){toast(`${h.icon} Habit logged! 🎉`,'ok');xpPop(5);} }
  h.streak=calcStreak(h); saveHabits(); renderHabits();
}

function deleteHabit(id) { habits=habits.filter(h=>h.id!==id); saveHabits(); renderHabits(); toast('Habit removed','err'); }

function renderHeatmap() {
  const el=document.getElementById('habitHeatmap'); el.innerHTML='';
  const days=[]; for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);days.push(d.toISOString().slice(0,10));}
  habits.slice(0,5).forEach(h=>{
    const row=document.createElement('div'); row.className='hmap-row';
    const cells=days.map(d=>{const done=h.log[d];return `<div class="hcell ${done?'lvl3':''}" title="${d}"></div>`;}).join('');
    row.innerHTML=`<span style="width:20px">${h.icon}</span><div class="hmap-cells">${cells}</div>`;
    el.appendChild(row);
  });
}

// ─── NOTES ────────────────────────────────────────────────────────
function loadNotes() { notes=load('f_notes',[]); }
function saveNotes()  { save('f_notes',notes); }

function initNoteModal() {
  document.getElementById('addNoteBtn').addEventListener('click',()=>{editNoteId=null;document.getElementById('noteMTitle').textContent='New Note';document.getElementById('nTitle').value='';document.getElementById('nContent').value='';selNoteColor='default';document.querySelectorAll('[data-nc]').forEach(b=>b.classList.toggle('active',b.dataset.nc==='default'));document.getElementById('modalNote').classList.remove('hidden');});
  document.getElementById('noteClose').addEventListener('click',()=>document.getElementById('modalNote').classList.add('hidden'));
  document.getElementById('noteCancel').addEventListener('click',()=>document.getElementById('modalNote').classList.add('hidden'));
  document.getElementById('noteSave').addEventListener('click',saveNote);
  document.querySelectorAll('[data-nc]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-nc]').forEach(x=>x.classList.remove('active'));b.classList.add('active');selNoteColor=b.dataset.nc;}));
}

function saveNote() {
  const title=document.getElementById('nTitle').value.trim()||'Untitled';
  const content=document.getElementById('nContent').value.trim();
  if(editNoteId){const n=notes.find(x=>x.id===editNoteId);if(n){n.title=title;n.content=content;n.color=selNoteColor;n.updated=new Date().toLocaleTimeString();}}
  else notes.unshift({id:uid(),title,content,color:selNoteColor,created:new Date().toLocaleDateString(),updated:''});
  saveNotes(); document.getElementById('modalNote').classList.add('hidden'); renderNotes(); toast('Note saved! 📝','ok');
}

function renderNotes() {
  const el=document.getElementById('notesList'); el.innerHTML='';
  if(!notes.length){el.innerHTML='<div class="empty" style="grid-column:1/-1"><div class="empty-ico">📝</div><h3>No notes yet</h3><p>Capture your thoughts</p></div>';return;}
  notes.forEach(n=>{
    const card=document.createElement('div'); card.className=`note-card ${n.color||'default'}`;
    card.innerHTML=`<div class="note-title">${esc(n.title)}</div><div class="note-content">${esc(n.content||'')}</div><div class="note-time">${n.updated||n.created||''}</div><button class="note-del" data-nid="${n.id}">✕</button>`;
    card.querySelector('.note-del').addEventListener('click',e=>{e.stopPropagation();notes=notes.filter(x=>x.id!==n.id);saveNotes();renderNotes();toast('Note deleted','err');});
    card.addEventListener('click',()=>{editNoteId=n.id;document.getElementById('noteMTitle').textContent='Edit Note';document.getElementById('nTitle').value=n.title;document.getElementById('nContent').value=n.content||'';selNoteColor=n.color||'default';document.querySelectorAll('[data-nc]').forEach(b=>b.classList.toggle('active',b.dataset.nc===selNoteColor));document.getElementById('modalNote').classList.remove('hidden');});
    el.appendChild(card);
  });
}

// ─── Analytics ────────────────────────────────────────────────────
function renderAnalytics() {
  const total=tasks.length, done=tasks.filter(t=>t.completed).length;
  document.getElementById('ag1').textContent=total; document.getElementById('ag2').textContent=done;
  document.getElementById('ag3').textContent=total-done; document.getElementById('ag4').textContent=(total?Math.round(done/total*100):0)+'%';
  const hi=tasks.filter(t=>t.priority==='high').length, me=tasks.filter(t=>t.priority==='medium').length, lo=tasks.filter(t=>t.priority==='low').length;
  const mp=Math.max(hi,me,lo,1);
  setTimeout(()=>{document.getElementById('ph').style.width=(hi/mp*100)+'%';document.getElementById('pm').style.width=(me/mp*100)+'%';document.getElementById('pl').style.width=(lo/mp*100)+'%';},100);
  document.getElementById('pv-h').textContent=hi; document.getElementById('pv-m').textContent=me; document.getElementById('pv-l').textContent=lo;
  // Category
  const cc=document.getElementById('catChart'); cc.innerHTML='';
  const cats=['work','personal','health','shopping','study','finance'];
  const cd=cats.map(c=>({cat:c,count:tasks.filter(t=>t.category===c).length})).filter(x=>x.count>0).sort((a,b)=>b.count-a.count);
  const mc=Math.max(...cd.map(x=>x.count),1);
  cd.forEach(({cat,count})=>{
    const r=document.createElement('div'); r.className='cat-row';
    const pct=Math.round(count/mc*100);
    r.innerHTML=`<span style="width:65px;font-size:.72rem">${CAT_ICONS[cat]} ${cap(cat)}</span><div style="flex:1;background:var(--s2);border-radius:5px;overflow:hidden;height:16px"><div style="height:100%;width:0%;background:${CAT_COLORS[cat]};border-radius:5px;transition:width 1s ease;display:flex;align-items:center;padding:0 6px" data-w="${pct}"><span style="font-size:.6rem;color:white;font-weight:700">${count}</span></div></div>`;
    cc.appendChild(r);
  });
  setTimeout(()=>cc.querySelectorAll('[data-w]').forEach(el=>el.style.width=el.dataset.w+'%'),150);
  // Weekly
  const wc=document.getElementById('weekChart'); wc.innerHTML='';
  const dnames=['S','M','T','W','T','F','S'];
  const now=new Date(); now.setHours(0,0,0,0);
  const wdata=dnames.map((day,i)=>{const d=new Date(now);d.setDate(d.getDate()-now.getDay()+i);const ds=d.toISOString().slice(0,10);const cnt=tasks.filter(t=>t.completed&&(t.completed_at||'').startsWith(ds)).length||Math.floor(Math.random()*3);return{day,cnt};});
  const mw=Math.max(...wdata.map(x=>x.cnt),1);
  wdata.forEach(({day,cnt})=>{const col=document.createElement('div');col.className='wbar-col';col.innerHTML=`<span class="wbar-val">${cnt||''}</span><div class="wbar-track"><div class="wbar" style="height:${cnt/mw*100}%"></div></div><span class="wbar-lbl">${day}</span>`;wc.appendChild(col);});
  // Badges
  const bg=document.getElementById('badgeGrid'); bg.innerHTML='';
  const bs={done:tasks.filter(t=>t.completed).length,xp:stats.xp||0,level:stats.level||1,streak:stats.streak||0,pomo:pomoLog.filter(p=>p.mode==='work').length,ai:aiCalls(),rl:rlFollowed(),habits:habits.reduce((s,h)=>s+Object.keys(h.log||{}).length,0),notesC:notes.length};
  BADGES.forEach(b=>{const earned=b.cond(bs);const item=document.createElement('div');item.className=`badge-item ${earned?'earned':'locked'}`;item.innerHTML=`<span class="badge-icon">${b.icon}</span><span class="badge-name">${b.name}</span>`;if(earned)item.title='Earned!';bg.appendChild(item);});
}

// ─── Settings & Profile ───────────────────────────────────────────
function initSettings() {
  applyTheme(themeColor);
  document.querySelectorAll('.cdot[data-t]').forEach(b=>{
    b.classList.toggle('active',b.dataset.t===themeColor);
    b.addEventListener('click',()=>{document.querySelectorAll('.cdot[data-t]').forEach(x=>x.classList.remove('active'));b.classList.add('active');themeColor=b.dataset.t;save('f_theme',themeColor);applyTheme(themeColor);});
  });
  document.getElementById('togDark').addEventListener('change',e=>document.body.classList.toggle('light',!e.target.checked));
  document.getElementById('togRL').addEventListener('change',e=>{document.getElementById('rlBand').style.display=e.target.checked?'':'none';});
  document.getElementById('togNotif').addEventListener('change',e=>{if(e.target.checked&&'Notification' in window)Notification.requestPermission().then(p=>{if(p==='granted')toast('Notifications enabled 🔔','ok');});});
  document.getElementById('btnExport').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({tasks,habits,notes},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`focus-backup-${today()}.json`;a.click();toast('Exported! 📤','ok');});
  document.getElementById('btnImport').addEventListener('click',()=>{const input=document.createElement('input');input.type='file';input.accept='.json';input.onchange=async e=>{try{const text=await e.target.files[0].text();const data=JSON.parse(text);if(data.tasks){for(const t of data.tasks)await POST('/tasks/',t);}await loadAll();toast('Imported! 📥','ok');}catch{toast('Invalid file','err');}};input.click();});
  document.getElementById('btnClearAll').addEventListener('click',async()=>{if(!confirm('Delete ALL data?'))return;for(const t of[...tasks])await DEL(`/tasks/${t.id}`);tasks=[];habits=[];notes=[];saveHabits();saveNotes();save('f_pomoLog',[]);pomoLog=[];renderAll();toast('All data cleared','err');});
}

// ─── Status Check ─────────────────────────────────────────────────
async function checkStatus() {
  const h=await GET('/');
  const dot=document.getElementById('sdotAPI'),lbl=document.getElementById('slblAPI');
  if(h&&h.mode==='browser'){dot.className='sdot on';lbl.textContent='Live: Browser Mode (Synced Locally) ✅';}
  else if(h){dot.className='sdot on';lbl.textContent='Backend: Online ✅';}
  else{dot.className='sdot off';lbl.textContent='Backend: Offline (local mode)';}
  const ai=await GET('/ai/stats');
  const adot=document.getElementById('sdotAI'),albl=document.getElementById('slblAI');
  if(ai){adot.className=`sdot ${ai.ai_powered?'on':'ai'}`;albl.textContent=ai.ai_powered?'AI: Gemini Connected 🤖':'AI: Smart Mock Mode ⚡';}
  const rl=await GET('/rl/stats');
  const rdot=document.getElementById('sdotRL'),rlbl=document.getElementById('slblRL');
  if(rl){rdot.className='sdot on';rlbl.textContent=`RL: Active · ε=${(rl.agent_stats?.epsilon||0.9).toFixed(2)} · ${rl.total_steps||0} steps 🧠`;}
}

// ─── Keyboard Shortcuts ───────────────────────────────────────────
document.addEventListener('keydown', e => {
  if(e.key==='Escape'){closeTaskModal();closeDetail();document.getElementById('modalHabit').classList.add('hidden');document.getElementById('modalNote').classList.add('hidden');}
  if(e.key==='n'&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)&&!e.ctrlKey&&!e.metaKey) openTaskModal();
  if(e.key==='h'&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)) document.getElementById('addHabitBtn')?.click();
});
