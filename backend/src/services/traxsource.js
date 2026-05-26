const RSSParser = require('rss-parser');
const { query } = require('../db');

const parser = new RSSParser({
  customFields: {
    item: [
      ['dc:creator', 'creator'],
      ['itunes:duration', 'duration'],
      ['media:content', 'mediaContent', { keepArray: false }],
    ],
  },
  timeout: 15000,
});

const TRAXSOURCE_FEEDS = [
  { url: 'https://www.traxsource.com/rss/genre/13', genre: 'House' },
  { url: 'https://www.traxsource.com/rss/genre/15', genre: 'Deep House' },
  { url: 'https://www.traxsource.com/rss/genre/16', genre: 'Tech House' },
];

const SIXTY_DAYS_AGO = () => {
  const d = new Date();
  d.setDate(d.getDate() - 60);
  return d;
};

function extractTraxsourceId(link) {
  if (!link) return null;
  const match = link.match(/\/track\/(\d+)/);
  return match ? match[1] : null;
}

function extractArtworkFromContent(item) {
  if (item.mediaContent && item.mediaContent.$) {
    return item.mediaContent.$.url || null;
  }
  if (item.enclosure && item.enclosure.url) {
    return item.enclosure.url;
  }
  // Try extracting from content/description HTML
  const content = item.content || item.contentSnippet || '';
  const imgMatch = content.match(/<img[^>]+src="([^"]+)"/);
  return imgMatch ? imgMatch[1] : null;
}

function parseTraxsourceItem(item, genre) {
  const title = (item.title || '').trim();
  const artist = (item.creator || item.author || item.dc || '').trim() || 'Unknown Artist';
  const link = item.link || item.guid || '';
  const sourceId = extractTraxsourceId(link);

  let releaseDate = null;
  if (item.pubDate) {
    const parsed = new Date(item.pubDate);
    if (!isNaN(parsed.getTime())) {
      releaseDate = parsed.toISOString().split('T')[0];
    }
  }

  return {
    title: title || 'Unknown Title',
    artist,
    label: null,
    genre,
    release_date: releaseDate,
    bpm: null,
    key: null,
    preview_url: null,
    buy_url_traxsource: link || null,
    buy_url_beatport: null,
    source: 'traxsource',
    source_id: sourceId,
    artwork_url: extractArtworkFromContent(item),
  };
}

async function fetchFeed(feedConfig) {
  const { url, genre } = feedConfig;
  try {
    console.log(`Fetching Traxsource feed: ${url}`);
    const feed = await parser.parseURL(url);
    const cutoff = SIXTY_DAYS_AGO();
    const tracks = [];

    for (const item of feed.items || []) {
      const pubDate = item.pubDate ? new Date(item.pubDate) : null;
      if (pubDate && pubDate < cutoff) continue;

      const track = parseTraxsourceItem(item, genre);
      if (track.title && track.source_id) {
        tracks.push(track);
      }
    }

    console.log(`Traxsource ${genre}: found ${tracks.length} recent tracks`);
    return tracks;
  } catch (err) {
    console.error(`Error fetching Traxsource feed ${url}:`, err.message);
    return [];
  }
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
      console.error(`Error upserting track "${track.title}":`, err.message);
    }
  }

  return { inserted, skipped };
}

async function syncTraxsource() {
  console.log('Starting Traxsource sync...');
  const allTracks = [];

  for (const feedConfig of TRAXSOURCE_FEEDS) {
    const tracks = await fetchFeed(feedConfig);
    allTracks.push(...tracks);
  }

  // Deduplicate by source_id
  const seen = new Set();
  const deduped = allTracks.filter((t) => {
    if (!t.source_id || seen.has(t.source_id)) return false;
    seen.add(t.source_id);
    return true;
  });

  console.log(`Traxsource: ${deduped.length} unique tracks to upsert`);
  const result = await upsertTracks(deduped);
  console.log(`Traxsource sync complete: ${result.inserted} inserted, ${result.skipped} skipped`);
  return result;
}

module.exports = { syncTraxsource };
