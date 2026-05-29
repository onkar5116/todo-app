const driver = process.env.DB_DRIVER || 'postgres';

function loadDb() {
  if (driver === 'json') {
    return require('./json-store');
  }
  return require('./postgres');
}

const db = loadDb();

async function waitForDb(retries = 30, delayMs = 2000) {
  for (let i = 0; i < retries; i++) {
    try {
      await db.init();
      console.log(`Database ready (${driver})`);
      return;
    } catch (err) {
      console.log(`Waiting for database... attempt ${i + 1}/${retries}`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw new Error('Could not connect to database');
}

module.exports = { ...db, waitForDb, driver };
