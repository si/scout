import { useState, useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import TrackTable from './components/TrackTable'
import PlaylistBuilder from './components/PlaylistBuilder'
import AudioPlayer from './components/AudioPlayer'
import { api } from './hooks/useTracks'

export default function App() {
  const qc = useQueryClient()
  const [currentTrack, setCurrentTrack] = useState(null)
  const [currentPlaylist, setCurrentPlaylist] = useState([])
  const [isPlaying, setIsPlaying] = useState(false)
  const [activePlaylistId, setActivePlaylistId] = useState(null)
  const [playlistCollapsed, setPlaylistCollapsed] = useState(false)

  const handlePlay = useCallback((track, trackList) => {
    if (currentTrack?.id === track.id) {
      setIsPlaying((v) => !v)
    } else {
      setCurrentTrack(track)
      setCurrentPlaylist(trackList || [track])
      setIsPlaying(true)
    }
  }, [currentTrack])

  const handlePlayAll = useCallback((tracks) => {
    if (!tracks || tracks.length === 0) return
    const first = tracks.find((t) => t.preview_url) || tracks[0]
    setCurrentTrack(first)
    setCurrentPlaylist(tracks)
    setIsPlaying(!!first.preview_url)
  }, [])

  const handleTrackChange = useCallback((track) => {
    setCurrentTrack(track)
    setIsPlaying(!!track.preview_url)
  }, [])

  const handleAddToPlaylist = useCallback(async (track) => {
    if (!activePlaylistId) {
      // If no playlist selected, show a gentle nudge in the playlist panel
      // We'll emit a custom event that PlaylistBuilder listens for
      window.dispatchEvent(new CustomEvent('scout:add-track', { detail: { track } }))
      return
    }
    try {
      await api.post(`/playlists/${activePlaylistId}/tracks`, { track_id: track.id })
      qc.invalidateQueries({ queryKey: ['playlist', activePlaylistId] })
    } catch (err) {
      console.error('Failed to add track to playlist:', err)
    }
  }, [activePlaylistId, qc])

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        background: 'var(--bg-primary)',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <header
        style={{
          borderBottom: '1px solid var(--border)',
          padding: '0 16px',
          height: 48,
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          background: 'var(--bg-secondary)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <span
            style={{
              fontSize: 14,
              fontWeight: 700,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: 'var(--text-primary)',
            }}
          >
            House Finesse
          </span>
          <span
            style={{
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: 'var(--accent-teal)',
            }}
          >
            Scout
          </span>
        </div>

        <div
          style={{
            marginLeft: 'auto',
            fontSize: '10px',
            color: 'var(--text-muted)',
            letterSpacing: '0.04em',
          }}
        >
          House · Deep House · Tech House
        </div>
      </header>

      {/* Main content */}
      <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
        {/* Track table */}
        <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <TrackTable
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            onPlay={handlePlay}
            onAddToPlaylist={handleAddToPlaylist}
          />
        </div>

        {/* Playlist builder */}
        <PlaylistBuilder
          currentTrack={currentTrack}
          onTrackPlay={handlePlay}
          isCollapsed={playlistCollapsed}
          onToggleCollapse={() => setPlaylistCollapsed((v) => !v)}
          onPlaylistSelect={setActivePlaylistId}
        />
      </div>

      {/* Audio player */}
      <AudioPlayer
        currentTrack={currentTrack}
        playlist={currentPlaylist}
        isPlaying={isPlaying}
        setIsPlaying={setIsPlaying}
        onTrackChange={handleTrackChange}
      />
    </div>
  )
}
