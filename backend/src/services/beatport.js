const axios = require('axios');
const { query } = require('../db');

const BEATPORT_API_BASE = 'https://api.beatport.com/v4';
const BEATPORT_TOKEN_URL = 'https://api.beatport.com/v4/auth/o/token/';

// Genre IDs: 5=House, 9=Deep House, 11=Tech House
const BEATPORT_GENRE_IDS = '5,11,9';

const GENRE_MAP = {
  5: 'House',
  9: 'Deep House',
  11: 'Tech House',
};

let cachedToken = null;
let tokenExpiry = null;

async function getAccessToken() {
  const now = Date.now();
  if (cachedToken && tokenExpiry && now < tokenExpiry) {
    return cachedToken;
  }

  const clientId = process.env.BEATPORT_CLIENT_ID;
  const clientSecret = process.env.BEATPORT_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('BEATPORT_CLIENT_ID and BEATPORT_CLIENT_SECRET are required');
  }

  try {
    const params = new URLSearchParams();
    params.append('grant_type', 'client_credentials');
    params.append('client_id', clientId);
    params.append('client_secret', clientSecret);

    const response = await axios.post(BEATPORT_TOKEN_URL, params, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 10000,
    });

    cachedToken = response.data.access_token;
    // Expire 60 seconds before actual expiry for safety
    tokenExpiry = now + (response.data.expires_in - 60) * 1000;
    console.log('Beatport: obtained new access token');
    return cachedToken;
  } catch (err) {
    console.error('Beatport auth error:', err.response?.data || err.message);
    throw new Error('Failed to obtain Beatport access token');
  }
}

function formatDateParam(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().split('T')[0];
}

function mapBeatportGenre(genreId) {
  return GENRE_MAP[genreId] || 'House';
}

function mapBeatportTrack(item) {
  const artist = item.artists
    ? item.artists.map((a) => a.name).join(', ')
    : 'Unknown Artist';
  const label = item.release?.label?.name || item.label?.name || null;
  const genre = item.genre ? mapBeatportGenre(item.genre.id) : null;
  const releaseDate = item.release?.new_release_date || item.new_release_date || null;
  const previewUrl = item.preview?.mp3?.url || item.preview_url || null;
  const artworkUrl =
    item.release?.image?.uri ||
    item.image?.uri ||
    item.artwork_url ||
    null;

  return {
    title: item.name || item.title || 'Unknown Title',
    artist,
    label,
    genre,
    release_date: releaseDate || null,
    bpm: item.bpm || null,
    key: item.key?.camelot_number
      ? `${item.key.camelot_number}${item.key.camelot_letter}`
      : item.key?.name || null,
    preview_url: previewUrl,
    buy_url_traxsource: null,
    buy_url_beatport: item.slug
      ? `https://www.beatport.com/track/${item.slug}/${item.id}`
      : null,
    source: 'beatport',
    source_id: String(item.id),
    artwork_url: artworkUrl,
  };
}

async function fetchTracks(accessToken) {
  const releaseDateAfter = formatDateParam(60);
  let allTracks = [];
  let page = 1;
  const pageSize = 100;

  while (true) {
    try {
      const response = await axios.get(`${BEATPORT_API_BASE}/catalog/tracks/`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        params: {
          genre_id: BEATPORT_GENRE_IDS,
          release_date_after: releaseDateAfter,
          page_size: pageSize,
          page,
          order_by: '-publish_date',
        },
        timeout: 15000,
      });

      const data = response.data;
      const results = data.results || data.tracks || [];
      allTracks = allTracks.concat(results.map(mapBeatportTrack));

      console.log(
        `Beatport: page ${page}, got ${results.length} tracks, total so far: ${allTracks.length}`
      );

      // Stop if no next page or we've hit a reasonable limit
      if (!data.next || results.length < pageSize || allTracks.length >= 500) {
        break;
      }
      page++;
    } catch (err) {
      if (err.response?.status === 401) {
        // Token expired — clear cache and let caller retry once
        cachedToken = null;
        tokenExpiry = null;
        console.error('Beatport: 401 Unauthorized — token cleared');
      } else {
        console.error(
          'Beatport fetch error:',
          err.response?.data || err.message
        );
      }
      break;
    }
  }

  return allTracks;
}

async function upsertTracks(tracks) {
  let inserted = 0;
  let skipped = 0;

  for (const track of tracks) {
    try {
      const result = await query(
        `INSERT INTO tracks (title, artist, label, genre, release_date, bpm, key,
          preview_url, buy_url_traxsource, buy_url_beatport, source, source_id, artwork_url)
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
      console.error(`Error upserting Beatport track "${track.title}":`, err.message);
    }
  }

  return { inserted, skipped };
}

async function syncBeatport() {
  console.log('Starting Beatport sync...');

  if (!process.env.BEATPORT_CLIENT_ID || !process.env.BEATPORT_CLIENT_SECRET) {
    console.log('Beatport credentials not configured, skipping sync.');
    return { inserted: 0, skipped: 0 };
  }

  let accessToken;
  try {
    accessToken = await getAccessToken();
  } catch (err) {
    console.error('Beatport sync aborted:', err.message);
    return { inserted: 0, skipped: 0 };
  }

  let tracks = await fetchTracks(accessToken);

  // If we got a 401 during fetch, try once more with fresh token
  if (tracks.length === 0 && !cachedToken) {
    try {
      accessToken = await getAccessToken();
      tracks = await fetchTracks(accessToken);
    } catch (err) {
      console.error('Beatport sync retry failed:', err.message);
      return { inserted: 0, skipped: 0 };
    }
  }

  console.log(`Beatport: ${tracks.length} tracks to upsert`);
  const result = await upsertTracks(tracks);
  console.log(
    `Beatport sync complete: ${result.inserted} inserted, ${result.skipped} skipped`
  );
  return result;
}

module.exports = { syncBeatport };
