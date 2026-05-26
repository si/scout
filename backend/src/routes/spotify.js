const express = require('express');
const router = express.Router();
const axios = require('axios');
const { query } = require('../db');
const spotifyService = require('../services/spotify');

const SPOTIFY_AUTH_BASE = 'https://accounts.spotify.com';
const SPOTIFY_SCOPES = 'playlist-modify-private playlist-read-private';

// GET /api/spotify/auth — redirect to Spotify OAuth
router.get('/auth', (req, res) => {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const redirectUri = process.env.SPOTIFY_REDIRECT_URI;

  if (!clientId || !redirectUri) {
    return res.status(500).json({ error: 'Spotify not configured' });
  }

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: SPOTIFY_SCOPES,
    redirect_uri: redirectUri,
    state: 'scout_' + Date.now(),
  });

  res.redirect(`${SPOTIFY_AUTH_BASE}/authorize?${params.toString()}`);
});

// GET /api/spotify/callback — exchange code for tokens
router.get('/callback', async (req, res) => {
  const { code, error, state } = req.query;

  if (error) {
    return res.status(400).json({ error: `Spotify auth denied: ${error}` });
  }

  if (!code) {
    return res.status(400).json({ error: 'No authorization code received' });
  }

  try {
    const clientId = process.env.SPOTIFY_CLIENT_ID;
    const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
    const redirectUri = process.env.SPOTIFY_REDIRECT_URI;

    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const params = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    });

    const tokenResponse = await axios.post(
      `${SPOTIFY_AUTH_BASE}/api/token`,
      params,
      {
        headers: {
          Authorization: `Basic ${credentials}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        timeout: 10000,
      }
    );

    const { access_token, refresh_token, expires_in } = tokenResponse.data;

    // Get user profile
    const userProfile = await spotifyService.getCurrentUser(access_token);

    // Redirect to frontend with tokens (in production use secure session/httpOnly cookies)
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const callbackParams = new URLSearchParams({
      access_token,
      refresh_token: refresh_token || '',
      expires_in: String(expires_in),
      spotify_user_id: userProfile.id,
      display_name: userProfile.display_name || userProfile.id,
    });

    res.redirect(`${frontendUrl}/spotify-callback?${callbackParams.toString()}`);
  } catch (err) {
    console.error('Spotify callback error:', err.response?.data || err.message);
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    res.redirect(`${frontendUrl}/spotify-callback?error=auth_failed`);
  }
});

// POST /api/spotify/export/:playlistId — export playlist to Spotify
router.post('/export/:playlistId', async (req, res) => {
  try {
    const { playlistId } = req.params;
    const { access_token, spotify_user_id } = req.body;

    if (!access_token) {
      return res.status(400).json({ error: 'access_token is required' });
    }

    // Fetch the playlist and its tracks
    const playlistResult = await query(
      `SELECT * FROM playlists WHERE id = $1`,
      [playlistId]
    );

    if (playlistResult.rows.length === 0) {
      return res.status(404).json({ error: 'Playlist not found' });
    }

    const playlist = playlistResult.rows[0];

    const tracksResult = await query(
      `SELECT t.title, t.artist
       FROM playlist_tracks pt
       JOIN tracks t ON t.id = pt.track_id
       WHERE pt.playlist_id = $1
       ORDER BY pt.position ASC`,
      [playlistId]
    );

    if (tracksResult.rows.length === 0) {
      return res.status(400).json({ error: 'Playlist has no tracks' });
    }

    // Get user ID if not provided
    let userId = spotify_user_id;
    if (!userId) {
      const userProfile = await spotifyService.getCurrentUser(access_token);
      userId = userProfile.id;
    }

    // Search for each track on Spotify
    console.log(`Exporting ${tracksResult.rows.length} tracks to Spotify...`);
    const spotifyTrackIds = [];

    for (const track of tracksResult.rows) {
      const spotifyId = await spotifyService.searchTrack(
        track.title,
        track.artist,
        access_token
      );
      if (spotifyId) {
        spotifyTrackIds.push(spotifyId);
      } else {
        console.log(`Spotify: track not found - "${track.title}" by ${track.artist}`);
      }
    }

    if (spotifyTrackIds.length === 0) {
      return res.status(422).json({
        error: 'None of the tracks could be found on Spotify',
      });
    }

    // Create the Spotify playlist
    const result = await spotifyService.createPlaylist(
      userId,
      playlist.name,
      spotifyTrackIds,
      access_token
    );

    // Save Spotify playlist info to DB
    await query(
      `UPDATE playlists
       SET spotify_playlist_id = $1, spotify_playlist_url = $2, updated_at = NOW()
       WHERE id = $3`,
      [result.id, result.url, playlistId]
    );

    res.json({
      spotify_url: result.url,
      spotify_playlist_id: result.id,
      tracks_found: spotifyTrackIds.length,
      tracks_total: tracksResult.rows.length,
    });
  } catch (err) {
    console.error(`POST /api/spotify/export/${req.params.playlistId} error:`, err.message);
    res.status(500).json({ error: err.message || 'Failed to export to Spotify' });
  }
});

module.exports = router;
