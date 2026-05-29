const { Pool } = require('pg');

let pool;

function getPool() {
  if (!pool) {
    pool = new Pool({
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      database: process.env.DB_NAME || 'todoapp',
      user: process.env.DB_USER || 'todo',
      password: process.env.DB_PASSWORD || 'todo',
      max: parseInt(process.env.DB_POOL_MAX || '10', 10),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
  }
  return pool;
}

async function init() {
  const client = await getPool().connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS todos (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT DEFAULT '',
        completed BOOLEAN DEFAULT FALSE,
        reminder_enabled BOOLEAN DEFAULT TRUE,
        reminder_interval_minutes INTEGER DEFAULT 15,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await client.query(`
      ALTER TABLE todos
      ADD COLUMN IF NOT EXISTS reminder_enabled BOOLEAN DEFAULT TRUE
    `);
    await client.query(`
      ALTER TABLE todos
      ADD COLUMN IF NOT EXISTS reminder_interval_minutes INTEGER DEFAULT 15
    `);
  } finally {
    client.release();
  }
}

async function health() {
  await getPool().query('SELECT 1');
}

async function findAll() {
  const { rows } = await getPool().query(
    'SELECT id, title, description, completed, reminder_enabled, reminder_interval_minutes, created_at, updated_at FROM todos ORDER BY created_at DESC'
  );
  return rows;
}

async function findById(id) {
  const { rows } = await getPool().query(
    'SELECT id, title, description, completed, reminder_enabled, reminder_interval_minutes, created_at, updated_at FROM todos WHERE id = $1',
    [id]
  );
  return rows[0] || null;
}

async function create(title, description, reminderEnabled = true, reminderIntervalMinutes = 15) {
  const interval = Math.max(1, Number(reminderIntervalMinutes) || 15);
  const { rows } = await getPool().query(
    `INSERT INTO todos (title, description, reminder_enabled, reminder_interval_minutes) VALUES ($1, $2, $3, $4)
     RETURNING id, title, description, completed, reminder_enabled, reminder_interval_minutes, created_at, updated_at`,
    [title, description, reminderEnabled !== false, interval]
  );
  return rows[0];
}

async function update(id, { title, description, completed, reminder_enabled, reminder_interval_minutes }) {
  const interval =
    reminder_interval_minutes !== undefined
      ? Math.max(1, Number(reminder_interval_minutes) || 15)
      : null;
  const { rows } = await getPool().query(
    `UPDATE todos SET
       title = COALESCE($1, title),
       description = COALESCE($2, description),
       completed = COALESCE($3, completed),
       reminder_enabled = COALESCE($4, reminder_enabled),
       reminder_interval_minutes = COALESCE($5, reminder_interval_minutes),
       updated_at = NOW()
     WHERE id = $6
     RETURNING id, title, description, completed, reminder_enabled, reminder_interval_minutes, created_at, updated_at`,
    [
      title !== undefined ? title : null,
      description !== undefined ? description : null,
      completed !== undefined ? completed : null,
      reminder_enabled !== undefined ? reminder_enabled : null,
      interval,
      id,
    ]
  );
  return rows[0] || null;
}

async function remove(id) {
  const { rowCount } = await getPool().query('DELETE FROM todos WHERE id = $1', [id]);
  return rowCount > 0;
}

async function close() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = { init, health, findAll, findById, create, update, remove, close };
