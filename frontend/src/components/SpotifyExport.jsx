import React, { useState, useEffect } from 'react'
import { X, Music, ExternalLink, CheckCircle, AlertCircle, Loader } from 'lucide-react'
import { api } from '../hooks/useTracks'

export default function SpotifyExport({ playlist, onClose }) {
  const [step, setStep] = useState('connect') // connect | exporting | success | error
  const [result, setResult] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [accessToken, setAccessToken] = useState(null)
  const [spotifyUserId, setSpotifyUserId] = useState(null)

  // Check if we have spotify tokens from URL (after OAuth callback)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const token = params.get('access_token')
    const userId = params.get('spotify_user_id')

    if (token && userId) {
      setAccessToken(token)
      setSpotifyUserId(userId)
      setStep('ready')
      // Clean URL
      window.history.replaceState({}, '', window.location.pathname)
    }

    // Check localStorage for previously stored token
    const stored = localStorage.getItem('spotify_access_token')
    const storedUser = localStorage.getItem('spotify_user_id')
    const storedExpiry = localStorage.getItem('spotify_token_expiry')

    if (stored && storedUser && storedExpiry && Date.now() < Number(storedExpiry)) {
      setAccessToken(stored)
      setSpotifyUserId(storedUser)
      setStep('ready')
    }
  }, [])

  // Store token after redirect
  useEffect(() => {
    if (!accessToken) return
    const params = new URLSearchParams(window.location.search)
    const expiresIn = params.get('expires_in')
    if (expiresIn) {
      const expiry = Date.now() + Number(expiresIn) * 1000
      localStorage.setItem('spotify_access_token', accessToken)
      localStorage.setItem('spotify_user_id', spotifyUserId || '')
      localStorage.setItem('spotify_token_expiry', String(expiry))
    }
  }, [accessToken, spotifyUserId])

  const handleConnect = () => {
    // Store the current playlist ID so we can return to it after auth
    localStorage.setItem('spotify_export_playlist_id', playlist.id)
    window.location.href = '/api/spotify/auth'
  }

  const handleExport = async () => {
    if (!accessToken) return
    setStep('exporting')
    setErrorMsg('')

    try {
      const response = await api.post(`/spotify/export/${playlist.id}`, {
        access_token: accessToken,
        spotify_user_id: spotifyUserId,
      })

      setResult(response.data)
      setStep('success')
    } catch (err) {
      const msg =
        err.response?.data?.error ||
        err.message ||
        'Export failed. Please try again.'

      // If 401, clear stored token
      if (err.response?.status === 401) {
        localStorage.removeItem('spotify_access_token')
        localStorage.removeItem('spotify_user_id')
        localStorage.removeItem('spotify_token_expiry')
        setAccessToken(null)
        setStep('connect')
        setErrorMsg('Spotify session expired. Please reconnect.')
      } else {
        setErrorMsg(msg)
        setStep('error')
      }
    }
  }

  const handleDisconnect = () => {
    localStorage.removeItem('spotify_access_token')
    localStorage.removeItem('spotify_user_id')
    localStorage.removeItem('spotify_token_expiry')
    setAccessToken(null)
    setSpotifyUserId(null)
    setStep('connect')
  }

  return (
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal-box">
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  background: '#1DB954',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Music size={14} color="black" />
              </div>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>
                Export to Spotify
              </h2>
            </div>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
              Playlist: <span style={{ color: 'var(--text-secondary)' }}>{playlist.name}</span>
              {' · '}{playlist.track_count || 0} tracks
            </p>
          </div>
          <button
            onClick={onClose}
            className="btn btn-ghost"
            style={{ padding: 6 }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Step: Connect */}
        {(step === 'connect') && (
          <div>
            {errorMsg && (
              <div
                style={{
                  background: 'rgba(239,68,68,0.1)',
                  border: '1px solid rgba(239,68,68,0.3)',
                  borderRadius: 6,
                  padding: '10px 12px',
                  color: '#ef4444',
                  fontSize: 12,
                  marginBottom: 16,
                  display: 'flex',
                  gap: 8,
                  alignItems: 'flex-start',
                }}
              >
                <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                {errorMsg}
              </div>
            )}
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 20, lineHeight: 1.6 }}>
              Connect your Spotify account to export this playlist. You&apos;ll be redirected to Spotify to authorize.
            </p>
            <button
              onClick={handleConnect}
              className="btn"
              style={{
                width: '100%',
                justifyContent: 'center',
                background: '#1DB954',
                color: 'black',
                fontWeight: 700,
                fontSize: 13,
                padding: '10px 16px',
                border: 'none',
              }}
            >
              Connect Spotify
            </button>
          </div>
        )}

        {/* Step: Ready (has token) */}
        {step === 'ready' && (
          <div>
            <div
              style={{
                background: 'rgba(29,185,84,0.1)',
                border: '1px solid rgba(29,185,84,0.3)',
                borderRadius: 6,
                padding: '10px 12px',
                color: '#1DB954',
                fontSize: 12,
                marginBottom: 16,
                display: 'flex',
                gap: 8,
                alignItems: 'center',
              }}
            >
              <CheckCircle size={14} />
              Spotify connected {spotifyUserId ? `(${spotifyUserId})` : ''}
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 20, lineHeight: 1.6 }}>
              Ready to export <strong style={{ color: 'var(--text-primary)' }}>{playlist.name}</strong> to Spotify.
              We&apos;ll search for each track and create a private playlist.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={handleExport}
                className="btn"
                style={{
                  flex: 1,
                  justifyContent: 'center',
                  background: '#1DB954',
                  color: 'black',
                  fontWeight: 700,
                  fontSize: 13,
                  padding: '10px 16px',
                  border: 'none',
                }}
              >
                Export Now
              </button>
              <button
                onClick={handleDisconnect}
                className="btn btn-secondary"
                style={{ fontSize: 12 }}
              >
                Disconnect
              </button>
            </div>
          </div>
        )}

        {/* Step: Exporting */}
        {step === 'exporting' && (
          <div style={{ textAlign: 'center', padding: '20px 0' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
              <div className="spinner" style={{ width: 32, height: 32, borderTopColor: '#1DB954', borderWidth: 3 }} />
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, margin: 0 }}>
              Searching Spotify for tracks and creating playlist...
            </p>
            <p style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 8 }}>
              This may take a moment
            </p>
          </div>
        )}

        {/* Step: Success */}
        {step === 'success' && result && (
          <div>
            <div
              style={{
                background: 'rgba(29,185,84,0.1)',
                border: '1px solid rgba(29,185,84,0.3)',
                borderRadius: 6,
                padding: '14px',
                marginBottom: 16,
                textAlign: 'center',
              }}
            >
              <CheckCircle size={28} color="#1DB954" style={{ marginBottom: 10 }} />
              <div style={{ color: '#1DB954', fontWeight: 600, fontSize: 14, marginBottom: 4 }}>
                Playlist Created!
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                {result.tracks_found} of {result.tracks_total} tracks matched on Spotify
              </div>
            </div>

            {result.spotify_url && (
              <a
                href={result.spotify_url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  background: '#1DB954',
                  color: 'black',
                  fontWeight: 700,
                  fontSize: 13,
                  padding: '10px 16px',
                  border: 'none',
                  textDecoration: 'none',
                  display: 'flex',
                }}
              >
                Open in Spotify
                <ExternalLink size={14} style={{ marginLeft: 6 }} />
              </a>
            )}

            <button
              onClick={onClose}
              className="btn btn-secondary"
              style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
            >
              Done
            </button>
          </div>
        )}

        {/* Step: Error */}
        {step === 'error' && (
          <div>
            <div
              style={{
                background: 'rgba(239,68,68,0.1)',
                border: '1px solid rgba(239,68,68,0.3)',
                borderRadius: 6,
                padding: '14px',
                marginBottom: 16,
                display: 'flex',
                gap: 10,
                alignItems: 'flex-start',
              }}
            >
              <AlertCircle size={16} color="#ef4444" style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <div style={{ color: '#ef4444', fontWeight: 600, fontSize: 13, marginBottom: 4 }}>
                  Export Failed
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                  {errorMsg}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => setStep('ready')}
                className="btn btn-secondary"
                style={{ flex: 1, justifyContent: 'center' }}
              >
                Try Again
              </button>
              <button
                onClick={onClose}
                className="btn btn-ghost"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
