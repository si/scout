const express = require('express');
const router = express.Router();
const { query } = require('../db');

// GET /api/playlists — list all playlists with track count
router.get('/', async (req, res) => {
  try {
    const result = await query(`
      SELECT p.*,
             COUNT(pt.id)::int AS track_count
      FROM playlists p
      LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
      GROUP BY p.id
      ORDER BY p.updated_at DESC
    `);
    res.json({ playlists: result.rows });
  } catch (err) {
    console.error('GET /api/playlists error:', err.message);
    res.status(500).json({ error: 'Failed to fetch playlists' });
  }
});

// POST /api/playlists — create a new playlist
router.post('/', async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Playlist name is required' });
    }

    const result = await query(
      `INSERT INTO playlists (name) VALUES ($1) RETURNING *`,
      [name.trim()]
    );
    res.status(201).json({ playlist: result.rows[0] });
  } catch (err) {
    console.error('POST /api/playlists error:', err.message);
    res.status(500).json({ error: 'Failed to create playlist' });
  }
});

// GET /api/playlists/:id — get playlist with full track details ordered by position
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const playlistResult = await query(
      `SELECT * FROM playlists WHERE id = $1`,
      [id]
    );
    if (playlistResult.rows.length === 0) {
      return res.status(404).json({ error: 'Playlist not found' });
    }

    const tracksResult = await query(
      `SELECT t.*, pt.position, pt.added_at, pt.id AS playlist_track_id
       FROM playlist_tracks pt
       JOIN tracks t ON t.id = pt.track_id
       WHERE pt.playlist_id = $1
       ORDER BY pt.position ASC`,
      [id]
    );

    res.json({
      playlist: playlistResult.rows[0],
      tracks: tracksResult.rows,
    });
  } catch (err) {
    console.error(`GET /api/playlists/${req.params.id} error:`, err.message);
    res.status(500).json({ error: 'Failed to fetch playlist' });
  }
});

// PUT /api/playlists/:id — update playlist name
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Playlist name is required' });
    }

    const result = await query(
      `UPDATE playlists SET name = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [name.trim(), id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Playlist not found' });
    }

    res.json({ playlist: result.rows[0] });
  } catch (err) {
    console.error(`PUT /api/playlists/${req.params.id} error:`, err.message);
    res.status(500).json({ error: 'Failed to update playlist' });
  }
});

// DELETE /api/playlists/:id
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await query(
      `DELETE FROM playlists WHERE id = $1 RETURNING id`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Playlist not found' });
    }

    res.json({ deleted: true, id });
  } catch (err) {
    console.error(`DELETE /api/playlists/${req.params.id} error:`, err.message);
    res.status(500).json({ error: 'Failed to delete playlist' });
  }
});

// POST /api/playlists/:id/tracks — add track to playlist
router.post('/:id/tracks', async (req, res) => {
  try {
    const { id } = req.params;
    const { track_id, position } = req.body;

    if (!track_id) {
      return res.status(400).json({ error: 'track_id is required' });
    }

    // Verify playlist exists
    const playlistCheck = await query(
      `SELECT id FROM playlists WHERE id = $1`,
      [id]
    );
    if (playlistCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Playlist not found' });
    }

    // If no position given, append to end
    let pos = position;
    if (pos === undefined || pos === null) {
      const maxPosResult = await query(
        `SELECT COALESCE(MAX(position), -1) + 1 AS next_pos FROM playlist_tracks WHERE playlist_id = $1`,
        [id]
      );
      pos = maxPosResult.rows[0].next_pos;
    }

    const result = await query(
      `INSERT INTO playlist_tracks (playlist_id, track_id, position)
       VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING
       RETURNING *`,
      [id, track_id, pos]
    );

    // Update playlist updated_at
    await query(`UPDATE playlists SET updated_at = NOW() WHERE id = $1`, [id]);

    res.status(201).json({ playlist_track: result.rows[0] });
  } catch (err) {
    console.error(`POST /api/playlists/${req.params.id}/tracks error:`, err.message);
    res.status(500).json({ error: 'Failed to add track to playlist' });
  }
});

// DELETE /api/playlists/:id/tracks/:trackId
router.delete('/:id/tracks/:trackId', async (req, res) => {
  try {
    const { id, trackId } = req.params;

    const result = await query(
      `DELETE FROM playlist_tracks
       WHERE playlist_id = $1 AND track_id = $2
       RETURNING id`,
      [id, trackId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Track not found in playlist' });
    }

    // Update playlist updated_at
    await query(`UPDATE playlists SET updated_at = NOW() WHERE id = $1`, [id]);

    res.json({ deleted: true });
  } catch (err) {
    console.error(
      `DELETE /api/playlists/${req.params.id}/tracks/${req.params.trackId} error:`,
      err.message
    );
    res.status(500).json({ error: 'Failed to remove track from playlist' });
  }
});

// PUT /api/playlists/:id/tracks/reorder — reorder tracks
router.put('/:id/tracks/reorder', async (req, res) => {
  try {
    const { id } = req.params;
    const { tracks } = req.body;

    if (!Array.isArray(tracks)) {
      return res.status(400).json({ error: 'tracks must be an array of { track_id, position }' });
    }

    // Update each track position
    for (const item of tracks) {
      await query(
        `UPDATE playlist_tracks SET position = $1
         WHERE playlist_id = $2 AND track_id = $3`,
        [item.position, id, item.track_id]
      );
    }

    await query(`UPDATE playlists SET updated_at = NOW() WHERE id = $1`, [id]);

    res.json({ reordered: true });
  } catch (err) {
    console.error(`PUT /api/playlists/${req.params.id}/tracks/reorder error:`, err.message);
    res.status(500).json({ error: 'Failed to reorder tracks' });
  }
});

module.exports = router;
