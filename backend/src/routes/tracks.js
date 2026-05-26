const express = require('express');
const router = express.Router();
const { query } = require('../db');

// GET /api/tracks
router.get('/', async (req, res) => {
  try {
    const {
      search,
      genre,
      label,
      artist,
      source,
      date_from,
      date_to,
      sort_by = 'release_date',
      sort_dir = 'desc',
      limit = 200,
      offset = 0,
    } = req.query;

    const conditions = [];
    const params = [];
    let paramIndex = 1;

    if (search) {
      conditions.push(
        `(title ILIKE $${paramIndex} OR artist ILIKE $${paramIndex} OR label ILIKE $${paramIndex})`
      );
      params.push(`%${search}%`);
      paramIndex++;
    }

    if (genre) {
      // Support comma-separated genres
      const genres = genre.split(',').map((g) => g.trim()).filter(Boolean);
      if (genres.length === 1) {
        conditions.push(`genre ILIKE $${paramIndex}`);
        params.push(`%${genres[0]}%`);
        paramIndex++;
      } else {
        const genrePlaceholders = genres.map((_, i) => `$${paramIndex + i}`);
        conditions.push(`genre ILIKE ANY(ARRAY[${genrePlaceholders.join(',')}])`);
        genres.forEach((g) => { params.push(`%${g}%`); paramIndex++; });
      }
    }

    if (label) {
      conditions.push(`label ILIKE $${paramIndex}`);
      params.push(`%${label}%`);
      paramIndex++;
    }

    if (artist) {
      conditions.push(`artist ILIKE $${paramIndex}`);
      params.push(`%${artist}%`);
      paramIndex++;
    }

    if (source && source !== 'both') {
      conditions.push(`source = $${paramIndex}`);
      params.push(source);
      paramIndex++;
    }

    if (date_from) {
      conditions.push(`release_date >= $${paramIndex}`);
      params.push(date_from);
      paramIndex++;
    }

    if (date_to) {
      conditions.push(`release_date <= $${paramIndex}`);
      params.push(date_to);
      paramIndex++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Validate sort params to prevent injection
    const allowedSortFields = ['bpm', 'release_date', 'artist', 'title', 'created_at'];
    const allowedSortDirs = ['asc', 'desc'];
    const safeSortBy = allowedSortFields.includes(sort_by) ? sort_by : 'release_date';
    const safeSortDir = allowedSortDirs.includes(sort_dir.toLowerCase()) ? sort_dir.toLowerCase() : 'desc';

    const safeLimit = Math.min(parseInt(limit, 10) || 200, 500);
    const safeOffset = parseInt(offset, 10) || 0;

    // Get total count
    const countResult = await query(
      `SELECT COUNT(*) FROM tracks ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].count, 10);

    // Get paginated results
    const tracksResult = await query(
      `SELECT * FROM tracks ${whereClause}
       ORDER BY ${safeSortBy} ${safeSortDir} NULLS LAST, created_at DESC
       LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, safeLimit, safeOffset]
    );

    res.json({ tracks: tracksResult.rows, total });
  } catch (err) {
    console.error('GET /api/tracks error:', err.message);
    res.status(500).json({ error: 'Failed to fetch tracks' });
  }
});

module.exports = router;
