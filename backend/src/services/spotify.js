const axios = require('axios');

const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';

/**
 * Search for a track on Spotify by title and artist.
 * Returns the first matching Spotify track ID, or null.
 */
async function searchTrack(title, artist, accessToken) {
  try {
    const q = encodeURIComponent(`track:${title} artist:${artist}`);
    const response = await axios.get(`${SPOTIFY_API_BASE}/search`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      params: { q: `track:${title} artist:${artist}`, type: 'track', limit: 1 },
      timeout: 8000,
    });

    const tracks = response.data?.tracks?.items;
    if (tracks && tracks.length > 0) {
      return tracks[0].id;
    }
    return null;
  } catch (err) {
    console.error(
      `Spotify search error for "${title}" by "${artist}":`,
      err.response?.data?.error?.message || err.message
    );
    return null;
  }
}

/**
 * Create a Spotify playlist, add tracks to it, and return { id, url }.
 */
async function createPlaylist(userId, name, trackIds, accessToken) {
  try {
    // Create the playlist
    const createRes = await axios.post(
      `${SPOTIFY_API_BASE}/users/${userId}/playlists`,
      {
        name,
        public: false,
        description: 'Created by House Finesse Scout',
      },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      }
    );

    const playlistId = createRes.data.id;
    const playlistUrl = createRes.data.external_urls?.spotify;

    // Add tracks in batches of 100 (Spotify API limit)
    const uris = trackIds.map((id) => `spotify:track:${id}`);
    for (let i = 0; i < uris.length; i += 100) {
      const batch = uris.slice(i, i + 100);
      await axios.post(
        `${SPOTIFY_API_BASE}/playlists/${playlistId}/tracks`,
        { uris: batch },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );
    }

    return { id: playlistId, url: playlistUrl };
  } catch (err) {
    console.error(
      'Spotify createPlaylist error:',
      err.response?.data?.error?.message || err.message
    );
    throw new Error(
      err.response?.data?.error?.message || 'Failed to create Spotify playlist'
    );
  }
}

/**
 * Get the current Spotify user's profile (returns userId).
 */
async function getCurrentUser(accessToken) {
  try {
    const response = await axios.get(`${SPOTIFY_API_BASE}/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 8000,
    });
    return response.data;
  } catch (err) {
    console.error(
      'Spotify getCurrentUser error:',
      err.response?.data?.error?.message || err.message
    );
    throw new Error('Failed to get Spotify user profile');
  }
}

module.exports = { searchTrack, createPlaylist, getCurrentUser };
