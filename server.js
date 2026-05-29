const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', async (_req, res) => {
  try {
    await db.health();
    res.json({ status: 'ok', driver: db.driver });
  } catch {
    res.status(503).json({ status: 'error', message: 'Database unavailable' });
  }
});

app.get('/api/todos', async (_req, res) => {
  try {
    res.json(await db.findAll());
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch todos' });
  }
});

app.get('/api/todos/:id', async (req, res) => {
  try {
    const todo = await db.findById(req.params.id);
    if (!todo) {
      return res.status(404).json({ error: 'Todo not found' });
    }
    res.json(todo);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch todo' });
  }
});

app.post('/api/todos', async (req, res) => {
  const { title, description = '', reminder_enabled = true, reminder_interval_minutes = 15 } = req.body;
  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Title is required' });
  }
  const interval = parseInt(reminder_interval_minutes, 10);
  if (reminder_enabled && (isNaN(interval) || interval < 1 || interval > 1440)) {
    return res.status(400).json({ error: 'Reminder interval must be between 1 and 1440 minutes' });
  }
  try {
    const todo = await db.create(title.trim(), description.trim(), reminder_enabled, interval);
    res.status(201).json(todo);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create todo' });
  }
});

app.put('/api/todos/:id', async (req, res) => {
  const { title, description, completed, reminder_enabled, reminder_interval_minutes } = req.body;
  if (title !== undefined && !title.trim()) {
    return res.status(400).json({ error: 'Title cannot be empty' });
  }
  if (reminder_interval_minutes !== undefined) {
    const interval = parseInt(reminder_interval_minutes, 10);
    if (isNaN(interval) || interval < 1 || interval > 1440) {
      return res.status(400).json({ error: 'Reminder interval must be between 1 and 1440 minutes' });
    }
  }
  try {
    const todo = await db.update(req.params.id, {
      title: title !== undefined ? title.trim() : undefined,
      description: description !== undefined ? description.trim() : undefined,
      completed,
      reminder_enabled,
      reminder_interval_minutes,
    });
    if (!todo) {
      return res.status(404).json({ error: 'Todo not found' });
    }
    res.json(todo);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update todo' });
  }
});

app.delete('/api/todos/:id', async (req, res) => {
  try {
    const deleted = await db.remove(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Todo not found' });
    }
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete todo' });
  }
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

db.waitForDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Startup failed:', err.message);
    process.exit(1);
  });

process.on('SIGTERM', async () => {
  await db.close();
  process.exit(0);
});
