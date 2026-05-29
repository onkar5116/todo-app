const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'todos.json');

function ensureFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ nextId: 1, todos: [] }, null, 2));
  }
}

function readStore() {
  ensureFile();
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function writeStore(store) {
  ensureFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

function toRow(todo) {
  return {
    id: todo.id,
    title: todo.title,
    description: todo.description,
    completed: todo.completed,
    reminder_enabled: todo.reminder_enabled !== false,
    reminder_interval_minutes: todo.reminder_interval_minutes || 15,
    created_at: todo.created_at,
    updated_at: todo.updated_at,
  };
}

async function init() {
  ensureFile();
}

async function health() {
  readStore();
}

async function findAll() {
  const store = readStore();
  return store.todos
    .map(toRow)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

async function findById(id) {
  const store = readStore();
  const todo = store.todos.find((t) => t.id === Number(id));
  return todo ? toRow(todo) : null;
}

async function create(title, description, reminderEnabled = true, reminderIntervalMinutes = 15) {
  const store = readStore();
  const now = new Date().toISOString();
  const todo = {
    id: store.nextId++,
    title,
    description,
    completed: false,
    reminder_enabled: reminderEnabled !== false,
    reminder_interval_minutes: Math.max(1, Number(reminderIntervalMinutes) || 15),
    created_at: now,
    updated_at: now,
  };
  store.todos.push(todo);
  writeStore(store);
  return toRow(todo);
}

async function update(id, { title, description, completed, reminder_enabled, reminder_interval_minutes }) {
  const store = readStore();
  const todo = store.todos.find((t) => t.id === Number(id));
  if (!todo) return null;

  if (title !== undefined) todo.title = title;
  if (description !== undefined) todo.description = description;
  if (completed !== undefined) todo.completed = completed;
  if (reminder_enabled !== undefined) todo.reminder_enabled = reminder_enabled;
  if (reminder_interval_minutes !== undefined) {
    todo.reminder_interval_minutes = Math.max(1, Number(reminder_interval_minutes) || 15);
  }
  todo.updated_at = new Date().toISOString();

  writeStore(store);
  return toRow(todo);
}

async function remove(id) {
  const store = readStore();
  const index = store.todos.findIndex((t) => t.id === Number(id));
  if (index === -1) return false;
  store.todos.splice(index, 1);
  writeStore(store);
  return true;
}

async function close() {}

module.exports = { init, health, findAll, findById, create, update, remove, close };
