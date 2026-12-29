/* ═══════════════════════════════════════════════
   FOCUS — Personal Task Manager
   Main Application Logic
   ═══════════════════════════════════════════════ */

'use strict';

// ── State ──────────────────────────────────────
let tasks = [];
let editingTaskId = null;
let currentFilter = 'all';
let currentCat = 'all';
let calDate = new Date();
let calSelectedDate = null;
let selectedPriority = 'medium';
let searchQuery = '';

// ── Sample demo tasks ──
const DEMO_TASKS = [
  { id: uid(), title: 'Finish project report', desc: 'Complete the quarterly report and submit to manager', priority: 'high', category: 'work', dueDate: todayStr(), dueTime: '17:00', reminder: '30', tags: ['report', 'Q4'], completed: false, createdAt: Date.now() - 86400000 },
  { id: uid(), title: 'Morning workout', desc: '30 min cardio + 20 min weights', priority: 'medium', category: 'health', dueDate: todayStr(), dueTime: '07:00', reminder: '15', tags: ['fitness'], completed: true, createdAt: Date.now() - 172800000 },
  { id: uid(), title: 'Buy groceries', desc: 'Milk, eggs, bread, fruits, vegetables', priority: 'low', category: 'shopping', dueDate: tomorrowStr(), dueTime: '', reminder: 'none', tags: ['groceries'], completed: false, createdAt: Date.now() - 3600000 },
  { id: uid(), title: 'Read "Atomic Habits"', desc: 'Chapter 5-7: The 3rd and 4th Laws', priority: 'low', category: 'study', dueDate: tomorrowStr(), dueTime: '20:00', reminder: 'none', tags: ['reading', 'self-improvement'], completed: false, createdAt: Date.now() - 7200000 },
  { id: uid(), title: 'Pay electricity bill', desc: 'Due this month — online payment', priority: 'high', category: 'finance', dueDate: todayStr(), dueTime: '', reminder: '60', tags: ['bill'], completed: false, createdAt: Date.now() - 10000000 },
  { id: uid(), title: 'Call dentist', desc: 'Schedule 6-month checkup', priority: 'medium', category: 'health', dueDate: '', dueTime: '', reminder: 'none', tags: [], completed: false, createdAt: Date.now() - 43200000 },
];

// ── Utility Functions ──────────────────────────
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }
function todayStr()    { return new Date().toISOString().slice(0,10); }
function tomorrowStr() { const d = new Date(); d.setDate(d.getDate()+1); return d.toISOString().slice(0,10); }
function formatDate(str) {
  if (!str) return 'No due date';
  const d = new Date(str + 'T00:00:00');
  const today = new Date(); today.setHours(0,0,0,0);
  const diff = Math.round((d - today) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff < 0) return `${Math.abs(diff)}d overdue`;
  if (diff < 7) return `In ${diff} days`;
  return d.toLocaleDateString('en-US', { month:'short', day:'numeric' });
}
function isOverdue(task) {
  if (!task.dueDate || task.completed) return false;
  return task.dueDate < todayStr();
}
function isDueToday(task) { return task.dueDate === todayStr(); }
function isDueSoon(task) {
  if (!task.dueDate || task.completed) return false;
  const diff = (new Date(task.dueDate+' 00:00') - new Date()) / 86400000;
  return diff >= 0 && diff <= 1;
}

const CAT_COLORS = {
  work: '#7c3aed', personal: '#06b6d4', health: '#10b981',
  shopping: '#f59e0b', study: '#3b82f6', finance: '#ef4444',
};
const CAT_ICONS = {
  work: '💼', personal: '🏠', health: '💪', shopping: '🛒', study: '📚', finance: '💰',
};

// ── Storage ────────────────────────────────────
function saveTasks() { localStorage.setItem('focus_tasks', JSON.stringify(tasks)); }
function loadTasks() {
  const raw = localStorage.getItem('focus_tasks');
  if (raw) tasks = JSON.parse(raw);
  else { tasks = [...DEMO_TASKS]; saveTasks(); }
}
function saveSettings(key, val) { localStorage.setItem('focus_' + key, JSON.stringify(val)); }
function loadSetting(key, def) {
  const r = localStorage.getItem('focus_' + key);
  return r !== null ? JSON.parse(r) : def;
}

// ── Toast Notification ─────────────────────────
function showToast(msg, type = 'info', duration = 2800) {
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
  t.innerHTML = `<span>${icons[type]}</span><span>${msg}</span>`;
  c.appendChild(t);
  setTimeout(() => { t.classList.add('toast-out'); setTimeout(() => t.remove(), 300); }, duration);
}

// ── Splash Screen ──────────────────────────────
function initSplash() {
  setTimeout(() => {
    document.getElementById('splash').style.opacity = '0';
    document.getElementById('splash').style.transition = 'opacity 0.5s ease';
    setTimeout(() => {
      document.getElementById('splash').style.display = 'none';
      const app = document.getElementById('app');
      app.classList.remove('hidden');
      app.style.animation = 'fadeIn 0.4s ease';
      init();
    }, 500);
  }, 2200);
}

// ── Init ───────────────────────────────────────
function init() {
  loadTasks();
  applySettings();
  updateHeader();
  renderHome();
  initNav();
  initFAB();
  initSearch();
  initModal();
  initDetailModal();
  initCalendar();
  initProfile();
  updateStats();
}

// ── Header ─────────────────────────────────────
function updateHeader() {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning!' : hour < 17 ? 'Good Afternoon!' : 'Good Evening!';
  document.getElementById('greetingText').textContent = greeting + ' 👋';
  document.getElementById('headerDate').textContent = new Date().toLocaleDateString('en-US', { weekday:'short', month:'long', day:'numeric' });
}

// ── Navigation ─────────────────────────────────
function initNav() {
  document.querySelectorAll('.nav-item[data-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      const viewId = btn.dataset.view;
      showView(viewId);
      document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
}

function showView(viewId) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  const view = document.getElementById(viewId);
  if (view) {
    view.classList.add('active');
    if (viewId === 'analyticsView') renderAnalytics();
    if (viewId === 'calendarView') renderCalendar();
  }
}

// ── FAB ────────────────────────────────────────
function initFAB() {
  document.getElementById('fabBtn').addEventListener('click', () => openTaskModal());
}

// ── Search ─────────────────────────────────────
function initSearch() {
  const toggleBtn = document.getElementById('searchToggleBtn');
  const container = document.getElementById('searchContainer');
  const input = document.getElementById('searchInput');
  const clearBtn = document.getElementById('clearSearch');

  toggleBtn.addEventListener('click', () => {
    container.classList.toggle('hidden');
    if (!container.classList.contains('hidden')) input.focus();
  });

  clearBtn.addEventListener('click', () => {
    input.value = ''; searchQuery = '';
    container.classList.add('hidden');
    renderHome();
  });

  input.addEventListener('input', () => {
    searchQuery = input.value.toLowerCase();
    renderHome();
  });
}

// ── Stats Update ───────────────────────────────
function updateStats() {
  const all = tasks;
  const done = all.filter(t => t.completed);
  const today = all.filter(t => isDueToday(t) && !t.completed);
  const urgent = all.filter(t => t.priority === 'high' && !t.completed);

  document.getElementById('completedCount').textContent = done.length;
  document.getElementById('totalCount').textContent = all.length;
  document.getElementById('urgentCount').textContent = urgent.length;
  document.getElementById('todayCount').textContent = today.length;
  document.getElementById('doneCount').textContent = done.length;

  const pct = all.length ? Math.round(done.length / all.length * 100) : 0;
  document.getElementById('progressPct').textContent = pct + '%';
  const circum = 213.6;
  document.getElementById('progressCircle').style.strokeDashoffset = circum - (circum * pct / 100);

  const sub = pct === 100 ? 'All done! Amazing! 🎉' : pct > 60 ? 'Great progress! 💪' : pct > 30 ? 'Keep going! 🚀' : 'Let\'s get started! ✨';
  document.getElementById('progressSub').textContent = sub;

  // Notification badge
  document.getElementById('notifBadge').textContent = urgent.length + today.length;
  if (urgent.length + today.length === 0) document.getElementById('notifBadge').style.display = 'none';
  else document.getElementById('notifBadge').style.display = 'flex';
}

// ── Home Render ────────────────────────────────
function renderHome() {
  updateStats();
  const list = document.getElementById('taskList');
  const empty = document.getElementById('emptyState');

  let filtered = tasks;

  // Filter by tab
  const today = todayStr();
  const tomorrow = tomorrowStr();
  if (currentFilter === 'today') filtered = filtered.filter(t => t.dueDate === today);
  else if (currentFilter === 'upcoming') filtered = filtered.filter(t => t.dueDate > today && !t.completed);
  else if (currentFilter === 'completed') filtered = filtered.filter(t => t.completed);

  // Filter by category
  if (currentCat !== 'all') filtered = filtered.filter(t => t.category === currentCat);

  // Filter by search
  if (searchQuery) filtered = filtered.filter(t =>
    t.title.toLowerCase().includes(searchQuery) ||
    (t.desc && t.desc.toLowerCase().includes(searchQuery)) ||
    (t.tags && t.tags.some(g => g.toLowerCase().includes(searchQuery)))
  );

  // Sort: incomplete first, then by priority, then by due date
  filtered.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    const pOrder = { high: 0, medium: 1, low: 2 };
    if (pOrder[a.priority] !== pOrder[b.priority]) return pOrder[a.priority] - pOrder[b.priority];
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate) return -1; if (b.dueDate) return 1;
    return b.createdAt - a.createdAt;
  });

  // Clear existing task cards (preserve empty state)
  Array.from(list.children).forEach(child => { if (!child.id) child.remove(); });

  if (filtered.length === 0) {
    empty.style.display = 'flex';
    return;
  }
  empty.style.display = 'none';

  const frag = document.createDocumentFragment();
  filtered.forEach((task, i) => {
    const card = createTaskCard(task, i);
    frag.appendChild(card);
  });
  list.appendChild(frag);
}

function createTaskCard(task, index) {
  const card = document.createElement('div');
  card.className = `task-card ${task.priority} ${task.completed ? 'completed' : ''}`;
  card.dataset.id = task.id;
  card.style.animationDelay = `${index * 0.05}s`;

  const dueCls = isOverdue(task) ? 'overdue' : isDueSoon(task) ? 'due-soon' : '';
  const dueLabel = formatDate(task.dueDate);
  const timeLabel = task.dueTime ? ` · ${task.dueTime}` : '';

  const tagsHtml = task.tags && task.tags.length
    ? `<div class="task-tags">${task.tags.slice(0,3).map(t => `<span class="task-tag">#${t}</span>`).join('')}</div>` : '';

  card.innerHTML = `
    <button class="task-checkbox" data-id="${task.id}" title="${task.completed ? 'Mark incomplete' : 'Mark complete'}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
        <polyline points="20 6 9 17 4 12"/>
      </svg>
    </button>
    <div class="task-body">
      <div class="task-title">${escHtml(task.title)}</div>
      ${task.desc ? `<div class="task-desc">${escHtml(task.desc)}</div>` : ''}
      <div class="task-meta">
        <span class="task-cat">${CAT_ICONS[task.category] || ''} ${capitalize(task.category)}</span>
        ${task.dueDate ? `<span class="task-due ${dueCls}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          ${dueLabel}${timeLabel}
        </span>` : ''}
      </div>
      ${tagsHtml}
    </div>
    <div class="task-actions">
      <button class="task-action-btn edit-btn" data-id="${task.id}" title="Edit">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
      </button>
      <button class="task-action-btn delete-btn" data-id="${task.id}" title="Delete">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>
      </button>
    </div>
  `;

  // Checkbox toggle
  card.querySelector('.task-checkbox').addEventListener('click', e => {
    e.stopPropagation();
    toggleTask(task.id);
  });

  // Edit
  card.querySelector('.edit-btn').addEventListener('click', e => {
    e.stopPropagation();
    openTaskModal(task.id);
  });

  // Delete
  card.querySelector('.delete-btn').addEventListener('click', e => {
    e.stopPropagation();
    deleteTask(task.id);
  });

  // Open detail
  card.addEventListener('click', () => openDetailModal(task.id));

  return card;
}

// ── Filter Tabs ────────────────────────────────
document.querySelectorAll('.filter-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderHome();
  });
});

document.querySelectorAll('.cat-chip').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.cat-chip').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentCat = btn.dataset.cat;
    renderHome();
  });
});

// ── Task CRUD ──────────────────────────────────
function toggleTask(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.completed = !task.completed;
  if (task.completed) {
    task.completedAt = Date.now();
    showToast('Task completed! 🎉', 'success');
  } else {
    delete task.completedAt;
    showToast('Task marked as pending', 'info');
  }
  saveTasks();
  renderHome();
}

function deleteTask(id) {
  const idx = tasks.findIndex(t => t.id === id);
  if (idx === -1) return;
  tasks.splice(idx, 1);
  saveTasks();
  renderHome();
  closeDetailModal();
  showToast('Task deleted', 'error');
}

function saveTask(data) {
  if (editingTaskId) {
    const idx = tasks.findIndex(t => t.id === editingTaskId);
    if (idx !== -1) {
      tasks[idx] = { ...tasks[idx], ...data };
      showToast('Task updated ✏️', 'success');
    }
    editingTaskId = null;
  } else {
    const newTask = { id: uid(), completed: false, createdAt: Date.now(), ...data };
    tasks.unshift(newTask);
    showToast('Task added! ✅', 'success');
  }
  saveTasks();
  renderHome();
}

// ── Task Modal ─────────────────────────────────
function initModal() {
  document.getElementById('modalClose').addEventListener('click', closeTaskModal);
  document.getElementById('modalCancel').addEventListener('click', closeTaskModal);
  document.getElementById('modalSave').addEventListener('click', onSaveTask);
  document.getElementById('taskModal').addEventListener('click', e => {
    if (e.target === document.getElementById('taskModal')) closeTaskModal();
  });

  // Priority selector
  document.querySelectorAll('.pri-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.pri-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedPriority = btn.dataset.priority;
    });
  });
}

function openTaskModal(editId = null) {
  editingTaskId = editId;
  const modal = document.getElementById('taskModal');
  document.getElementById('modalTitle').textContent = editId ? 'Edit Task' : 'New Task';

  // Reset form
  document.getElementById('taskTitle').value = '';
  document.getElementById('taskDesc').value = '';
  document.getElementById('taskCategory').value = 'work';
  document.getElementById('taskDueDate').value = '';
  document.getElementById('taskDueTime').value = '';
  document.getElementById('taskReminder').value = 'none';
  document.getElementById('taskTags').value = '';
  selectedPriority = 'medium';
  document.querySelectorAll('.pri-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.priority === 'medium');
  });

  if (editId) {
    const task = tasks.find(t => t.id === editId);
    if (task) {
      document.getElementById('taskTitle').value = task.title;
      document.getElementById('taskDesc').value = task.desc || '';
      document.getElementById('taskCategory').value = task.category;
      document.getElementById('taskDueDate').value = task.dueDate || '';
      document.getElementById('taskDueTime').value = task.dueTime || '';
      document.getElementById('taskReminder').value = task.reminder || 'none';
      document.getElementById('taskTags').value = task.tags ? task.tags.join(', ') : '';
      selectedPriority = task.priority;
      document.querySelectorAll('.pri-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.priority === task.priority);
      });
    }
  } else {
    document.getElementById('taskDueDate').value = todayStr();
  }

  modal.classList.remove('hidden');
  setTimeout(() => document.getElementById('taskTitle').focus(), 300);
}

function closeTaskModal() {
  document.getElementById('taskModal').classList.add('hidden');
  editingTaskId = null;
}

function onSaveTask() {
  const title = document.getElementById('taskTitle').value.trim();
  if (!title) { showToast('Please enter a task title!', 'warning'); document.getElementById('taskTitle').focus(); return; }

  const tags = document.getElementById('taskTags').value
    .split(',').map(t => t.trim()).filter(Boolean);

  saveTask({
    title,
    desc: document.getElementById('taskDesc').value.trim(),
    priority: selectedPriority,
    category: document.getElementById('taskCategory').value,
    dueDate: document.getElementById('taskDueDate').value,
    dueTime: document.getElementById('taskDueTime').value,
    reminder: document.getElementById('taskReminder').value,
    tags,
  });
  closeTaskModal();
}

// ── Detail Modal ───────────────────────────────
function initDetailModal() {
  document.getElementById('detailClose').addEventListener('click', closeDetailModal);
  document.getElementById('detailModal').addEventListener('click', e => {
    if (e.target === document.getElementById('detailModal')) closeDetailModal();
  });
  document.getElementById('detailDelete').addEventListener('click', () => {
    const id = document.getElementById('detailModal').dataset.taskId;
    if (id) { deleteTask(id); closeDetailModal(); }
  });
  document.getElementById('detailEdit').addEventListener('click', () => {
    const id = document.getElementById('detailModal').dataset.taskId;
    closeDetailModal();
    openTaskModal(id);
  });
  document.getElementById('detailToggle').addEventListener('click', () => {
    const id = document.getElementById('detailModal').dataset.taskId;
    if (id) { toggleTask(id); closeDetailModal(); }
  });
}

function openDetailModal(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;

  const modal = document.getElementById('detailModal');
  modal.dataset.taskId = id;

  const priColors = { high: 'var(--high)', medium: 'var(--medium)', low: 'var(--low)' };
  const priBg = { high: 'var(--high-bg)', medium: 'var(--medium-bg)', low: 'var(--low-bg)' };
  const priLabels = { high: '🔴 High Priority', medium: '🟡 Medium Priority', low: '🟢 Low Priority' };

  const badge = document.getElementById('detailPriorityBadge');
  badge.textContent = priLabels[task.priority];
  badge.style.background = priBg[task.priority];
  badge.style.color = priColors[task.priority];
  badge.style.border = `1px solid ${priColors[task.priority]}50`;

  document.getElementById('detailTitle').textContent = task.title;
  document.getElementById('detailDesc').textContent = task.desc || 'No description added.';
  document.getElementById('detailCat').textContent = `${CAT_ICONS[task.category]} ${capitalize(task.category)}`;
  document.getElementById('detailDue').textContent = task.dueDate ? formatDate(task.dueDate) : 'No due date';
  document.getElementById('detailTime').textContent = task.dueTime || 'No time set';
  document.getElementById('detailTags').textContent = task.tags && task.tags.length ? task.tags.map(t => '#' + t).join(' ') : 'No tags';

  const statusEl = document.getElementById('detailStatus');
  if (task.completed) {
    statusEl.textContent = '✅ Completed';
    statusEl.className = 'detail-status completed';
    document.getElementById('detailToggle').textContent = '↩️ Mark Incomplete';
  } else {
    statusEl.textContent = '⏳ Pending';
    statusEl.className = 'detail-status pending';
    document.getElementById('detailToggle').textContent = '✅ Mark Complete';
  }

  modal.classList.remove('hidden');
}

function closeDetailModal() {
  document.getElementById('detailModal').classList.add('hidden');
}

// ── Calendar ───────────────────────────────────
function initCalendar() {
  document.getElementById('calPrev').addEventListener('click', () => {
    calDate = new Date(calDate.getFullYear(), calDate.getMonth() - 1, 1);
    renderCalendar();
  });
  document.getElementById('calNext').addEventListener('click', () => {
    calDate = new Date(calDate.getFullYear(), calDate.getMonth() + 1, 1);
    renderCalendar();
  });
  calSelectedDate = todayStr();
}

function renderCalendar() {
  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  document.getElementById('calMonthLabel').textContent =
    new Date(year, month, 1).toLocaleDateString('en-US', { month:'long', year:'numeric' });

  const grid = document.getElementById('calGrid');
  grid.innerHTML = '';

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = todayStr();

  // Days with tasks
  const taskDates = new Set(tasks.filter(t => t.dueDate).map(t => t.dueDate));

  // Fill blanks
  for (let i = 0; i < firstDay; i++) {
    const blank = document.createElement('div');
    blank.className = 'cal-day other-month';
    grid.appendChild(blank);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const btn = document.createElement('div');
    btn.className = 'cal-day';
    btn.textContent = d;
    if (dateStr === today) btn.classList.add('today');
    if (dateStr === calSelectedDate) btn.classList.add('selected');
    if (taskDates.has(dateStr)) {
      const dot = document.createElement('span');
      dot.className = 'day-dot';
      btn.appendChild(dot);
    }
    btn.addEventListener('click', () => {
      calSelectedDate = dateStr;
      renderCalendar();
      renderCalTasks(dateStr);
    });
    grid.appendChild(btn);
  }

  renderCalTasks(calSelectedDate || today);
}

function renderCalTasks(dateStr) {
  document.getElementById('calSelectedDate').textContent =
    dateStr === todayStr() ? 'Today' : new Date(dateStr+'T00:00').toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' });

  const calList = document.getElementById('calTaskList');
  calList.innerHTML = '';
  const dayTasks = tasks.filter(t => t.dueDate === dateStr);
  if (dayTasks.length === 0) {
    calList.innerHTML = '<div class="empty-state" style="padding:30px 20px"><div class="empty-icon">📅</div><h3>No tasks</h3><p>Nothing scheduled for this day</p></div>';
    return;
  }
  dayTasks.forEach((task, i) => {
    calList.appendChild(createTaskCard(task, i));
  });
}

// ── Analytics ──────────────────────────────────
function renderAnalytics() {
  const total = tasks.length;
  const done = tasks.filter(t => t.completed).length;
  const pending = total - done;
  const rate = total ? Math.round(done / total * 100) : 0;

  document.getElementById('ana-total').textContent = total;
  document.getElementById('ana-done').textContent = done;
  document.getElementById('ana-pending').textContent = pending;
  document.getElementById('ana-rate').textContent = rate + '%';

  // Priority bars
  const high   = tasks.filter(t => t.priority === 'high').length;
  const medium = tasks.filter(t => t.priority === 'medium').length;
  const low    = tasks.filter(t => t.priority === 'low').length;
  const maxP = Math.max(high, medium, low, 1);
  setTimeout(() => {
    document.getElementById('pbarHigh').style.width   = (high/maxP*100)+'%';
    document.getElementById('pbarMedium').style.width = (medium/maxP*100)+'%';
    document.getElementById('pbarLow').style.width    = (low/maxP*100)+'%';
  }, 100);
  document.getElementById('pvalHigh').textContent   = high;
  document.getElementById('pvalMedium').textContent = medium;
  document.getElementById('pvalLow').textContent    = low;

  // Category chart
  const catChart = document.getElementById('categoryChart');
  catChart.innerHTML = '';
  const cats = ['work','personal','health','shopping','study','finance'];
  const catCounts = cats.map(c => ({ cat: c, count: tasks.filter(t => t.category === c).length }))
    .filter(x => x.count > 0).sort((a,b) => b.count - a.count);
  const maxC = Math.max(...catCounts.map(x => x.count), 1);
  catCounts.forEach(({ cat, count }) => {
    const row = document.createElement('div');
    row.className = 'cat-chart-row';
    const pct = Math.round(count / maxC * 100);
    row.innerHTML = `
      <span style="width:70px;font-size:0.78rem">${CAT_ICONS[cat]} ${capitalize(cat)}</span>
      <div style="flex:1;background:var(--surface2);border-radius:6px;overflow:hidden;height:20px">
        <div style="height:100%;width:0%;background:${CAT_COLORS[cat]};border-radius:6px;transition:width 1s ease;display:flex;align-items:center;padding:0 8px" data-w="${pct}">
          <span style="font-size:0.65rem;color:white;font-weight:600;white-space:nowrap">${count}</span>
        </div>
      </div>
    `;
    catChart.appendChild(row);
  });
  setTimeout(() => {
    catChart.querySelectorAll('[data-w]').forEach(el => {
      el.style.width = el.dataset.w + '%';
    });
  }, 150);

  // Weekly activity chart
  const weekChart = document.getElementById('weekChart');
  weekChart.innerHTML = '';
  const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const today = new Date(); today.setHours(0,0,0,0);
  const weekData = days.map((day, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - today.getDay() + i);
    const dStr = d.toISOString().slice(0,10);
    const count = tasks.filter(t => t.completedAt &&
      new Date(t.completedAt).toISOString().slice(0,10) === dStr).length;
    return { day, count };
  });
  const maxW = Math.max(...weekData.map(x => x.count), 1);
  weekData.forEach(({ day, count }) => {
    const col = document.createElement('div');
    col.className = 'week-bar-col';
    const pct = count / maxW * 100;
    col.innerHTML = `
      <span class="week-bar-val">${count || ''}</span>
      <div class="week-bar-track">
        <div class="week-bar" style="height:${pct}%" data-h="${pct}"></div>
      </div>
      <span class="week-bar-label">${day}</span>
    `;
    weekChart.appendChild(col);
  });
}

// ── Profile / Settings ─────────────────────────
function initProfile() {
  // Color picker
  document.querySelectorAll('.color-dot').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.color-dot').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyThemeColor(btn.dataset.color);
      saveSettings('themeColor', btn.dataset.color);
    });
  });

  // Dark mode toggle
  document.getElementById('darkModeToggle').addEventListener('change', e => {
    document.body.classList.toggle('light', !e.target.checked);
    saveSettings('darkMode', e.target.checked);
  });

  // Export
  document.getElementById('exportBtn').addEventListener('click', exportTasks);

  // Clear
  document.getElementById('clearBtn').addEventListener('click', () => {
    if (confirm('Delete all tasks? This cannot be undone.')) {
      tasks = [];
      saveTasks();
      renderHome();
      showToast('All tasks cleared', 'error');
    }
  });

  applySettings();
}

function applySettings() {
  const color = loadSetting('themeColor', 'purple');
  applyThemeColor(color);
  document.querySelectorAll('.color-dot').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.color === color);
  });

  const darkMode = loadSetting('darkMode', true);
  document.body.classList.toggle('light', !darkMode);
  const toggle = document.getElementById('darkModeToggle');
  if (toggle) toggle.checked = darkMode;
}

const THEME_COLORS = {
  purple:  ['#7c3aed', '#9f67ff', '#06b6d4', '#22d3ee'],
  blue:    ['#2563eb', '#3b82f6', '#0ea5e9', '#38bdf8'],
  pink:    ['#db2777', '#ec4899', '#a855f7', '#c084fc'],
  emerald: ['#059669', '#10b981', '#0d9488', '#14b8a6'],
  orange:  ['#ea580c', '#f97316', '#d97706', '#fbbf24'],
};

function applyThemeColor(color) {
  const [a, a2, c, c2] = THEME_COLORS[color] || THEME_COLORS.purple;
  const root = document.documentElement;
  root.style.setProperty('--accent', a);
  root.style.setProperty('--accent2', a2);
  root.style.setProperty('--cyan', c);
  root.style.setProperty('--cyan2', c2);
}

function exportTasks() {
  const data = JSON.stringify(tasks, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `focus-tasks-${todayStr()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Tasks exported! 📤', 'success');
}

// ── Helpers ────────────────────────────────────
function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function capitalize(str) { return str ? str.charAt(0).toUpperCase() + str.slice(1) : ''; }

// ── Keyboard Shortcuts ─────────────────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeTaskModal(); closeDetailModal(); }
  if (e.key === 'n' && !e.ctrlKey && !e.metaKey && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
    openTaskModal();
  }
});

// ── Boot ───────────────────────────────────────
window.addEventListener('DOMContentLoaded', initSplash);
