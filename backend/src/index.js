require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { runMigrations } = require('./db');
const { startScheduler, runSync } = require('./sync/scheduler');

const tracksRouter = require('./routes/tracks');
const playlistsRouter = require('./routes/playlists');
const spotifyRouter = require('./routes/spotify');

const app = express();
const PORT = process.env.PORT || 3001;
const IS_PROD = process.env.NODE_ENV === 'production';

app.use(cors());
app.use(express.json());

app.use('/api/tracks', tracksRouter);
app.use('/api/playlists', playlistsRouter);
app.use('/api/spotify', spotifyRouter);

app.post('/api/sync', async (req, res) => {
  try {
    const results = await runSync();
    res.json({ success: true, results });
  } catch (err) {
    console.error('Manual sync error:', err.message);
    res.status(500).json({ error: 'Sync failed', message: err.message });
  }
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Serve built frontend in production
if (IS_PROD) {
  const frontendDist = path.join(__dirname, '../../frontend/dist');
  app.use(express.static(frontendDist));
  app.get('*', (req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

async function start() {
  try {
    await runMigrations();
    startScheduler();
    app.listen(PORT, () => {
      console.log(`House Finesse Scout backend running on port ${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

start();
