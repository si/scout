const tracksTable = `
  CREATE TABLE IF NOT EXISTS tracks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    label TEXT,
    genre TEXT,
    release_date DATE,
    bpm INTEGER,
    key TEXT,
    preview_url TEXT,
    buy_url_traxsource TEXT,
    buy_url_beatport TEXT,
    source TEXT NOT NULL,
    source_id TEXT,
    artwork_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(source, source_id)
  );
`;

const playlistsTable = `
  CREATE TABLE IF NOT EXISTS playlists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    spotify_playlist_id TEXT,
    spotify_playlist_url TEXT
  );
`;

const playlistTracksTable = `
  CREATE TABLE IF NOT EXISTS playlist_tracks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    playlist_id UUID REFERENCES playlists(id) ON DELETE CASCADE,
    track_id UUID REFERENCES tracks(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    added_at TIMESTAMPTZ DEFAULT NOW()
  );
`;

const migrations = [tracksTable, playlistsTable, playlistTracksTable];

module.exports = { migrations };
