const axios = require('axios');
const cheerio = require('cheerio');
const { query } = require('../db');

// Genre pages validated against:
// https://www.traxsource.com/genre/4/house/featured?cn=tracks&ipp=10&period=30d&gf=4
const GENRES = [
  { id: 4,  slug: 'house',      name: 'House' },
  { id: 14, slug: 'deep-house', name: 'Deep House' },
  { id: 11, slug: 'tech-house', name: 'Tech House' },
];

const PERIOD = '60d';
const IPP    = 100;

// Headers that mimic a real browser — required to get past Cloudflare's bot check
const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
    '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept':
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,' +
    'image/webp,image/apng,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Cache-Control':   'no-cache',
  'Pragma':          'no-cache',
  'Sec-Fetch-Dest':  'document',
  'Sec-Fetch-Mode':  'navigate',
  'Sec-Fetch-Site':  'none',
  'Upgrade-Insecure-Requests': '1',
};

const SIXTY_DAYS_AGO = () => {
  const d = new Date();
  d.setDate(d.getDate() - 60);
  return d;
};

function buildGenreUrl(genre) {
  return (
    `https://www.traxsource.com/genre/${genre.id}/${genre.slug}/featured` +
    `?cn=tracks&ipp=${IPP}&period=${PERIOD}&gf=${genre.id}`
  );
}

// ─── Primary: extract Nuxt.js SSR state ────────────────────────────────────

function extractNuxtState(html) {
  // Nuxt 2 embeds state as window.__NUXT__={...}
  const match = html.match(/window\.__NUXT__\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

function findTracksInState(obj, depth = 0) {
  if (depth > 8 || !obj || typeof obj !== 'object') return null;

  // An array of objects that look like tracks
  if (Array.isArray(obj) && obj.length > 0) {
    const sample = obj[0];
    if (
      sample &&
      typeof sample === 'object' &&
      ('track_id' in sample || 'trackId' in sample || 'traxId' in sample) &&
      ('title' in sample || 'name' in sample)
    ) {
      return obj;
    }
  }

  for (const val of Object.values(obj)) {
    const found = findTracksInState(val, depth + 1);
    if (found) return found;
  }
  return null;
}

function normalizeNuxtTrack(t, genreName) {
  const id =
    String(t.track_id || t.trackId || t.traxId || t.id || '');
  const artists = Array.isArray(t.artists)
    ? t.artists.map((a) => a.name || a.artist_name || '').filter(Boolean).join(', ')
    : t.artist || t.artistName || '';

  let releaseDate = t.release_date || t.releaseDate || null;
  if (releaseDate) {
    const d = new Date(releaseDate);
    releaseDate = isNaN(d) ? null : d.toISOString().split('T')[0];
  }

  const bpm = t.bpm ? parseInt(t.bpm, 10) : null;

  return {
    title:               (t.title || t.name || 'Unknown').trim(),
    artist:              artists || 'Unknown Artist',
    label:               t.label?.name || t.labelName || null,
    genre:               t.genre?.name || t.genreName || genreName,
    release_date:        releaseDate,
    bpm:                 isNaN(bpm) ? null : bpm,
    key:                 t.key_signature || t.keySignature || t.key || null,
    preview_url:         t.mp3 || t.preview_url || t.previewUrl || null,
    buy_url_traxsource:  t.track_url
      ? `https://www.traxsource.com${t.track_url}`
      : id ? `https://www.traxsource.com/track/${id}` : null,
    buy_url_beatport:    null,
    source:              'traxsource',
    source_id:           id || null,
    artwork_url:         t.image_full || t.imageFull || t.image_thumb || t.imageThumb || null,
  };
}

// ─── Fallback: cheerio CSS selector parsing ────────────────────────────────

function extractTracksWithCheerio(html, genreName) {
  const $ = cheerio.load(html);
  const tracks = [];

  // Traxsource renders tracks in .trk-row or .track-cell containers
  $('[class*="trk-row"], [class*="track-cell"], .trk-cell').each((_, el) => {
    const $el = $(el);

    const sourceId =
      $el.attr('data-id') ||
      $el.attr('data-track-id') ||
      $el.find('[data-id]').first().attr('data-id') ||
      null;

    const title =
      $el.find('[class*="title"] a, .title').first().text().trim() || null;

    const artist =
      $el.find('[class*="artists"] a, .artists a').map((__, a) => $(a).text().trim()).get().join(', ') ||
      $el.find('[class*="artist"]').first().text().trim() ||
      null;

    const label =
      $el.find('[class*="label"] a, .label a').first().text().trim() || null;

    const bpmText =
      $el.find('[class*="bpm"], .bpm').first().text().trim();
    const bpm = bpmText ? parseInt(bpmText, 10) : null;

    const key =
      $el.find('[class*="key"], .key').first().text().trim() || null;

    const previewUrl =
      $el.find('[data-mp3], [data-preview]').first().attr('data-mp3') ||
      $el.find('[data-mp3], [data-preview]').first().attr('data-preview') ||
      null;

    const artworkUrl =
      $el.find('img[class*="art"], img[class*="cover"]').first().attr('src') ||
      null;

    const trackHref =
      $el.find('a[href*="/track/"]').first().attr('href') ||
      null;

    if (!title || !sourceId) return;

    tracks.push({
      title,
      artist:              artist || 'Unknown Artist',
      label:               label || null,
      genre:               genreName,
      release_date:        null,
      bpm:                 isNaN(bpm) ? null : bpm,
      key:                 key || null,
      preview_url:         previewUrl,
      buy_url_traxsource:  trackHref
        ? `https://www.traxsource.com${trackHref}`
        : `https://www.traxsource.com/track/${sourceId}`,
      buy_url_beatport:    null,
      source:              'traxsource',
      source_id:           sourceId,
      artwork_url:         artworkUrl,
    });
  });

  return tracks;
}

// ─── Fetch & parse one genre page ──────────────────────────────────────────

async function fetchGenre(genre) {
  const url = buildGenreUrl(genre);
  console.log(`[traxsource] Fetching: ${url}`);

  let html;
  try {
    const resp = await axios.get(url, {
      headers: BROWSER_HEADERS,
      timeout: 20000,
      decompress: true,
    });
    html = resp.data;
  } catch (err) {
    console.error(`[traxsource] HTTP error for ${genre.name}: ${err.message}`);
    return [];
  }

  if (typeof html !== 'string') {
    console.error(`[traxsource] Unexpected response type for ${genre.name}`);
    return [];
  }

  // Strategy 1 — Nuxt __NUXT__ state
  const nuxtState = extractNuxtState(html);
  if (nuxtState) {
    const rawTracks = findTracksInState(nuxtState);
    if (rawTracks && rawTracks.length > 0) {
      console.log(`[traxsource] ${genre.name}: found ${rawTracks.length} tracks via __NUXT__`);
      const cutoff = SIXTY_DAYS_AGO();
      return rawTracks
        .map((t) => normalizeNuxtTrack(t, genre.name))
        .filter((t) => {
          if (!t.source_id) return false;
          if (!t.release_date) return true; // include if date unknown
          return new Date(t.release_date) >= cutoff;
        });
    }
  }

  // Strategy 2 — cheerio CSS selector fallback
  console.log(`[traxsource] ${genre.name}: __NUXT__ not found, trying cheerio selectors`);
  const tracks = extractTracksWithCheerio(html, genre.name);
  if (tracks.length > 0) {
    console.log(`[traxsource] ${genre.name}: found ${tracks.length} tracks via cheerio`);
    return tracks;
  }

  console.warn(`[traxsource] ${genre.name}: no tracks extracted — page may require JS rendering`);
  return [];
}

// ─── DB upsert ─────────────────────────────────────────────────────────────

async function upsertTracks(tracks) {
  let inserted = 0;
  let skipped  = 0;

  for (const track of tracks) {
    try {
      const result = await query(
        `INSERT INTO tracks
           (title, artist, label, genre, release_date, bpm, key,
            preview_url, buy_url_traxsource, buy_url_beatport,
            source, source_id, artwork_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (source, source_id) DO NOTHING`,
        [
          track.title,
          track.artist,
          track.label,
          track.genre,
          track.release_date,
          track.bpm,
          track.key,
          track.preview_url,
          track.buy_url_traxsource,
          track.buy_url_beatport,
          track.source,
          track.source_id,
          track.artwork_url,
        ]
      );
      if (result.rowCount > 0) inserted++;
      else skipped++;
    } catch (err) {
      console.error(`[traxsource] DB error for "${track.title}": ${err.message}`);
    }
  }

  return { inserted, skipped };
}

// ─── Public entry point ────────────────────────────────────────────────────

async function syncTraxsource() {
  console.log('[traxsource] Starting sync...');
  const allTracks = [];

  for (const genre of GENRES) {
    const tracks = await fetchGenre(genre);
    allTracks.push(...tracks);
    // Polite delay between requests
    await new Promise((r) => setTimeout(r, 1500));
  }

  // Deduplicate by source_id across genres
  const seen   = new Set();
  const deduped = allTracks.filter((t) => {
    if (!t.source_id || seen.has(t.source_id)) return false;
    seen.add(t.source_id);
    return true;
  });

  console.log(`[traxsource] ${deduped.length} unique tracks to upsert`);
  const result = await upsertTracks(deduped);
  console.log(
    `[traxsource] Sync complete: ${result.inserted} inserted, ${result.skipped} skipped`
  );
  return result;
}

module.exports = { syncTraxsource };
