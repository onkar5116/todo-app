const API = '/api/todos';
const STORAGE_KEY = 'todoDefaultReminderMinutes';
const LAST_REMINDED_KEY = 'todoLastReminded';

let todos = [];
let editingId = null;
let currentFilter = 'all';
let reminderTimer = null;
let lastReminded = loadLastReminded();
let activeNotificationIds = new Set();
let swRegistration = null;

const form = document.getElementById('todo-form');
const titleInput = document.getElementById('title');
const descriptionInput = document.getElementById('description');
const reminderCheckbox = document.getElementById('reminder-enabled');
const reminderPreset = document.getElementById('reminder-preset');
const reminderInterval = document.getElementById('reminder-interval');
const reminderIntervalGroup = document.getElementById('reminder-interval-group');
const defaultReminderPreset = document.getElementById('default-reminder-preset');
const defaultReminderInterval = document.getElementById('default-reminder-interval');
const nextReminderInfo = document.getElementById('next-reminder-info');
const submitBtn = document.getElementById('submit-btn');
const cancelBtn = document.getElementById('cancel-btn');
const todoList = document.getElementById('todo-list');
const emptyState = document.getElementById('empty-state');
const statsEl = document.getElementById('stats');
const errorBanner = document.getElementById('error-banner');
const notificationStatus = document.getElementById('notification-status');
const enableNotificationsBtn = document.getElementById('enable-notifications-btn');
const previewReminderBtn = document.getElementById('preview-reminder-btn');

function showError(message) {
  errorBanner.textContent = message;
  errorBanner.classList.remove('hidden');
  setTimeout(() => errorBanner.classList.add('hidden'), 4000);
}

async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function loadLastReminded() {
  try {
    return JSON.parse(localStorage.getItem(LAST_REMINDED_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveLastReminded() {
  localStorage.setItem(LAST_REMINDED_KEY, JSON.stringify(lastReminded));
}

function getDefaultInterval() {
  const stored = parseInt(localStorage.getItem(STORAGE_KEY), 10);
  return stored >= 1 ? stored : 15;
}

function setDefaultInterval(minutes) {
  localStorage.setItem(STORAGE_KEY, String(minutes));
}

function formatInterval(minutes) {
  if (minutes < 60) return `${minutes} min`;
  if (minutes % 60 === 0) return `${minutes / 60} hr`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs} hr ${mins} min`;
}

function getTaskInterval(todo) {
  return todo.reminder_interval_minutes || getDefaultInterval();
}

function getReminderTasks() {
  return todos.filter((t) => !t.completed && t.reminder_enabled !== false);
}

function getDueTasks() {
  const now = Date.now();
  return getReminderTasks().filter((todo) => {
    const intervalMs = getTaskInterval(todo) * 60000;
    const last = lastReminded[todo.id] || 0;
    return now - last >= intervalMs;
  });
}

function getMsUntilNextReminder() {
  const now = Date.now();
  let soonest = Infinity;

  getReminderTasks().forEach((todo) => {
    const intervalMs = getTaskInterval(todo) * 60000;
    const last = lastReminded[todo.id] || 0;
    const remaining = intervalMs - (now - last);
    if (remaining < soonest) soonest = remaining;
  });

  return soonest === Infinity ? null : Math.max(0, soonest);
}

function readIntervalFromControls(presetEl, intervalEl) {
  if (presetEl.value === 'custom') {
    return Math.max(1, Math.min(1440, parseInt(intervalEl.value, 10) || 15));
  }
  return parseInt(presetEl.value, 10);
}

function syncPresetControls(presetEl, intervalEl, minutes) {
  const presets = ['5', '10', '15', '30', '60', '120'];
  const value = String(minutes);
  if (presets.includes(value)) {
    presetEl.value = value;
    intervalEl.classList.add('hidden');
  } else {
    presetEl.value = 'custom';
    intervalEl.value = minutes;
    intervalEl.classList.remove('hidden');
  }
}

function toggleReminderIntervalVisibility() {
  reminderIntervalGroup.classList.toggle('hidden', !reminderCheckbox.checked);
}

function updateNotificationStatus(permission) {
  enableNotificationsBtn.classList.add('hidden');
  notificationStatus.classList.remove('granted', 'denied');

  if (!('Notification' in window)) {
    notificationStatus.textContent = 'Chrome notifications are not supported in this browser.';
    return;
  }

  if (permission === 'granted') {
    notificationStatus.textContent = 'Chrome notifications enabled — reminders appear on your desktop.';
    notificationStatus.classList.add('granted');
  } else if (permission === 'denied') {
    notificationStatus.textContent =
      'Notifications blocked. Click the lock icon in Chrome address bar → Site settings → Allow notifications.';
    notificationStatus.classList.add('denied');
  } else {
    notificationStatus.textContent = 'Enable Chrome notifications to get desktop reminders (bottom-right of Windows).';
    enableNotificationsBtn.classList.remove('hidden');
  }
}

async function initNotifications() {
  if (!('serviceWorker' in navigator)) {
    updateNotificationStatus('unsupported');
    return;
  }

  try {
    swRegistration = await navigator.serviceWorker.register('/sw.js');
    updateNotificationStatus(Notification.permission);

    navigator.serviceWorker.addEventListener('message', (event) => {
      const { type, todoId } = event.data || {};
      if (type === 'REMINDER_DISMISSED' && todoId) {
        markReminderShown(todoId);
      }
      if (type === 'TODO_DONE' && todoId) {
        markReminderShown(todoId);
        loadTodos();
      }
    });
  } catch (err) {
    console.error(err);
    notificationStatus.textContent = 'Could not register notification service.';
  }
}

async function requestNotificationPermission() {
  if (!('Notification' in window)) return false;
  const result = await Notification.requestPermission();
  updateNotificationStatus(result);
  if (result !== 'granted') {
    showError('Please allow notifications in Chrome to get desktop reminders.');
  }
  return result === 'granted';
}

function markReminderShown(todoId) {
  lastReminded[todoId] = Date.now();
  saveLastReminded();
  activeNotificationIds.delete(todoId);
  updateCountdown();
}

async function showChromeNotification(todo, { preview = false } = {}) {
  if (Notification.permission !== 'granted') {
    const granted = await requestNotificationPermission();
    if (!granted) return false;
  }

  if (!swRegistration) {
    swRegistration = await navigator.serviceWorker.ready;
  }

  const message = todo.description
    ? todo.description
    : `Repeats every ${formatInterval(getTaskInterval(todo))}`;

  await swRegistration.showNotification('To-Do App · Task Reminder', {
    body: `${todo.title}\n${message}`,
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag: preview ? 'todo-preview' : `todo-${todo.id}`,
    renotify: true,
    requireInteraction: true,
    silent: false,
    data: { todoId: todo.id, preview },
    actions: preview
      ? []
      : [
          { action: 'done', title: 'Mark done' },
          { action: 'dismiss', title: 'Dismiss' },
        ],
  });

  if (!preview) {
    activeNotificationIds.add(todo.id);
  }
  return true;
}

async function showReminderNotifications(tasks) {
  if (tasks.length === 0) return;

  for (const todo of tasks) {
    if (!activeNotificationIds.has(todo.id)) {
      await showChromeNotification(todo);
    }
  }
}

async function previewReminderNotification() {
  const tasks = getReminderTasks();
  const sample =
    tasks.length > 0
      ? tasks[0]
      : {
          id: 'preview',
          title: 'Sample task reminder',
          description: 'This appears as a Chrome desktop notification.',
          reminder_interval_minutes: getDefaultInterval(),
        };

  const shown = await showChromeNotification(sample, { preview: true });
  if (shown) {
    notificationStatus.textContent = 'Sent! Check the bottom-right of your Windows screen.';
    notificationStatus.classList.add('granted');
    setTimeout(() => updateNotificationStatus(Notification.permission), 4000);
  }
}

function updateCountdown() {
  const remaining = getMsUntilNextReminder();
  const dueCount = getDueTasks().length;

  if (dueCount > 0) {
    nextReminderInfo.textContent = `${dueCount} task${dueCount > 1 ? 's' : ''} due for reminder now`;
    return;
  }

  if (remaining === null) {
    nextReminderInfo.textContent = 'No active reminders';
    return;
  }

  const mins = Math.floor(remaining / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  nextReminderInfo.textContent = `Next reminder in ${mins}:${secs.toString().padStart(2, '0')}`;
}

function startReminderScheduler() {
  if (reminderTimer) clearInterval(reminderTimer);

  reminderTimer = setInterval(() => {
    const due = getDueTasks().filter((t) => !activeNotificationIds.has(t.id));
    if (due.length > 0) {
      showReminderNotifications(due);
    }
    updateCountdown();
  }, 1000);

  updateCountdown();
}

async function loadTodos() {
  try {
    todos = await request(API);
    render();
  } catch (err) {
    showError(err.message);
  }
}

function filteredTodos() {
  if (currentFilter === 'active') return todos.filter((t) => !t.completed);
  if (currentFilter === 'completed') return todos.filter((t) => t.completed);
  return todos;
}

function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function render() {
  const visible = filteredTodos();
  todoList.innerHTML = '';

  visible.forEach((todo) => {
    const li = document.createElement('li');
    li.className = `todo-item${todo.completed ? ' completed' : ''}`;
    li.dataset.id = todo.id;

    const reminderOn = todo.reminder_enabled !== false && !todo.completed;
    const interval = getTaskInterval(todo);

    li.innerHTML = `
      <input type="checkbox" class="todo-checkbox" ${todo.completed ? 'checked' : ''} aria-label="Toggle complete">
      <div class="todo-content">
        <div class="todo-title">${escapeHtml(todo.title)}</div>
        ${todo.description ? `<div class="todo-description">${escapeHtml(todo.description)}</div>` : ''}
        <div class="todo-meta">Updated ${formatDate(todo.updated_at)}</div>
        ${!todo.completed ? `<span class="todo-reminder-badge${reminderOn ? '' : ' off'}">${reminderOn ? `⏰ Every ${formatInterval(interval)}` : 'Reminder off'}</span>` : ''}
      </div>
      <div class="todo-actions">
        ${!todo.completed ? `<button class="btn-icon btn-reminder${reminderOn ? ' active' : ''}" aria-label="Toggle reminder">${reminderOn ? '🔔' : '🔕'}</button>` : ''}
        <button class="btn-icon btn-edit" aria-label="Edit">Edit</button>
        <button class="btn-icon btn-delete" aria-label="Delete">Delete</button>
      </div>
    `;

    li.querySelector('.todo-checkbox').addEventListener('change', () =>
      toggleComplete(todo.id, !todo.completed)
    );
    const reminderBtn = li.querySelector('.btn-reminder');
    if (reminderBtn) {
      reminderBtn.addEventListener('click', () =>
        toggleReminder(todo.id, todo.reminder_enabled === false)
      );
    }
    li.querySelector('.btn-edit').addEventListener('click', () => startEdit(todo));
    li.querySelector('.btn-delete').addEventListener('click', () => deleteTodo(todo.id));

    todoList.appendChild(li);
  });

  emptyState.classList.toggle('hidden', visible.length > 0);
  const active = todos.filter((t) => !t.completed).length;
  const reminded = getReminderTasks().length;
  statsEl.textContent = `${todos.length} total · ${active} active · ${todos.length - active} completed · ${reminded} with reminders`;
  updateCountdown();
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function resetForm() {
  editingId = null;
  form.reset();
  reminderCheckbox.checked = true;
  syncPresetControls(reminderPreset, reminderInterval, getDefaultInterval());
  toggleReminderIntervalVisibility();
  submitBtn.textContent = 'Add Task';
  cancelBtn.classList.add('hidden');
}

function startEdit(todo) {
  editingId = todo.id;
  titleInput.value = todo.title;
  descriptionInput.value = todo.description || '';
  reminderCheckbox.checked = todo.reminder_enabled !== false;
  syncPresetControls(reminderPreset, reminderInterval, getTaskInterval(todo));
  toggleReminderIntervalVisibility();
  submitBtn.textContent = 'Save Changes';
  cancelBtn.classList.remove('hidden');
  titleInput.focus();
}

async function createTodo(title, description, reminder_enabled, reminder_interval_minutes) {
  const todo = await request(API, {
    method: 'POST',
    body: JSON.stringify({ title, description, reminder_enabled, reminder_interval_minutes }),
  });
  todos.unshift(todo);
  render();
}

async function updateTodo(id, data) {
  const todo = await request(`${API}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  const idx = todos.findIndex((t) => t.id === id);
  if (idx !== -1) todos[idx] = todo;
  render();
}

async function toggleComplete(id, completed) {
  try {
    await updateTodo(id, { completed });
  } catch (err) {
    showError(err.message);
    loadTodos();
  }
}

async function toggleReminder(id, enable) {
  try {
    await updateTodo(id, { reminder_enabled: enable });
  } catch (err) {
    showError(err.message);
  }
}

async function deleteTodo(id) {
  if (!confirm('Delete this task?')) return;
  try {
    await request(`${API}/${id}`, { method: 'DELETE' });
    todos = todos.filter((t) => t.id !== id);
    delete lastReminded[id];
    saveLastReminded();
    if (editingId === id) resetForm();
    render();
  } catch (err) {
    showError(err.message);
  }
}

function setupPresetControl(presetEl, intervalEl, onChange) {
  presetEl.addEventListener('change', () => {
    if (presetEl.value === 'custom') {
      intervalEl.classList.remove('hidden');
      intervalEl.focus();
    } else {
      intervalEl.classList.add('hidden');
      intervalEl.value = presetEl.value;
    }
    onChange();
  });

  intervalEl.addEventListener('input', onChange);
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = titleInput.value.trim();
  const description = descriptionInput.value.trim();
  const reminder_enabled = reminderCheckbox.checked;
  const reminder_interval_minutes = reminder_enabled
    ? readIntervalFromControls(reminderPreset, reminderInterval)
    : getDefaultInterval();
  if (!title) return;

  try {
    if (editingId) {
      await updateTodo(editingId, { title, description, reminder_enabled, reminder_interval_minutes });
    } else {
      await createTodo(title, description, reminder_enabled, reminder_interval_minutes);
    }
    resetForm();
  } catch (err) {
    showError(err.message);
  }
});

cancelBtn.addEventListener('click', resetForm);

reminderCheckbox.addEventListener('change', toggleReminderIntervalVisibility);

setupPresetControl(reminderPreset, reminderInterval, () => {});

setupPresetControl(defaultReminderPreset, defaultReminderInterval, () => {
  const minutes = readIntervalFromControls(defaultReminderPreset, defaultReminderInterval);
  setDefaultInterval(minutes);
  if (!editingId) {
    syncPresetControls(reminderPreset, reminderInterval, minutes);
  }
  updateCountdown();
});

document.querySelectorAll('.filter-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    render();
  });
});

previewReminderBtn.addEventListener('click', previewReminderNotification);
enableNotificationsBtn.addEventListener('click', requestNotificationPermission);

syncPresetControls(defaultReminderPreset, defaultReminderInterval, getDefaultInterval());
syncPresetControls(reminderPreset, reminderInterval, getDefaultInterval());
toggleReminderIntervalVisibility();
initNotifications();
loadTodos();
startReminderScheduler();
