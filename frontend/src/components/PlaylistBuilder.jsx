import React, { useState, useEffect } from 'react'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Plus, Play, X, Save, Music, ChevronDown } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { usePlaylists, usePlaylist, api } from '../hooks/useTracks'
import SpotifyExport from './SpotifyExport'

function SortableTrackRow({ track, onPlay, onRemove, isPlaying }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: track.id,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    background: isPlaying ? 'var(--row-playing)' : isDragging ? 'var(--bg-tertiary)' : 'transparent',
  }

  return (
    <div
      ref={setNodeRef}
      style={{
        ...style,
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: '5px 10px',
        borderBottom: '1px solid var(--border-subtle)',
        borderRadius: isDragging ? 4 : 0,
      }}
    >
      <span
        className="drag-handle"
        {...attributes}
        {...listeners}
        style={{ cursor: 'grab', color: 'var(--text-muted)', flexShrink: 0, display: 'flex', alignItems: 'center' }}
      >
        <GripVertical size={14} />
      </span>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: '11px',
            color: isPlaying ? 'var(--accent-teal)' : 'var(--text-primary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            fontWeight: isPlaying ? 600 : 400,
          }}
        >
          {track.title}
        </div>
        <div
          style={{
            fontSize: '10px',
            color: 'var(--text-muted)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {track.artist}
        </div>
      </div>

      <button
        className="btn btn-ghost"
        style={{ padding: 4, flexShrink: 0, color: 'var(--text-muted)' }}
        onClick={() => onPlay(track)}
        title="Play"
      >
        <Play size={11} />
      </button>

      <button
        className="btn btn-ghost"
        style={{ padding: 4, flexShrink: 0, color: 'var(--text-muted)' }}
        onClick={() => onRemove(track.id)}
        title="Remove"
      >
        <X size={11} />
      </button>
    </div>
  )
}

export default function PlaylistBuilder({ currentTrack, isPlaying, onTrackPlay, onPlayTrack, onPlayAll, onPlaylistSelect }) {
  // Support both onTrackPlay and onPlayTrack prop names
  const playTrack = onPlayTrack || onTrackPlay
  const [isCollapsed, setIsCollapsed] = useState(false)
  const onToggleCollapse = () => setIsCollapsed((v) => !v)
  const queryClient = useQueryClient()
  const { data: playlists = [], isLoading: playlistsLoading } = usePlaylists()

  const [selectedPlaylistId, setSelectedPlaylistId] = useState(null)
  const [tracks, setTracks] = useState([])
  const [isDirty, setIsDirty] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [showSpotifyExport, setShowSpotifyExport] = useState(false)
  const [showNewPlaylistInput, setShowNewPlaylistInput] = useState(false)
  const [newPlaylistName, setNewPlaylistName] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [activeId, setActiveId] = useState(null)
  const [error, setError] = useState('')

  const { data: playlistData, isLoading: playlistLoading } = usePlaylist(selectedPlaylistId)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  // Sync tracks from API
  useEffect(() => {
    if (playlistData?.tracks) {
      setTracks(playlistData.tracks)
      setIsDirty(false)
    }
  }, [playlistData])

  // Auto-select first playlist
  useEffect(() => {
    if (playlists.length > 0 && !selectedPlaylistId) {
      setSelectedPlaylistId(playlists[0].id)
    }
  }, [playlists, selectedPlaylistId])

  // Restore playlist selection after export
  useEffect(() => {
    const exportId = localStorage.getItem('spotify_export_playlist_id')
    if (exportId && playlists.some((p) => p.id === exportId)) {
      setSelectedPlaylistId(exportId)
      localStorage.removeItem('spotify_export_playlist_id')
    }
  }, [playlists])

  // Notify parent of selected playlist
  useEffect(() => {
    onPlaylistSelect?.(selectedPlaylistId)
  }, [selectedPlaylistId, onPlaylistSelect])

  // Listen for add-track events from the track table
  useEffect(() => {
    const handler = async (e) => {
      const { track } = e.detail
      if (!selectedPlaylistId || !track) return
      try {
        await api.post(`/playlists/${selectedPlaylistId}/tracks`, { track_id: track.id })
        queryClient.invalidateQueries({ queryKey: ['playlist', selectedPlaylistId] })
        queryClient.invalidateQueries({ queryKey: ['playlists'] })
      } catch (err) {
        setError(`Failed to add "${track.title}"`)
      }
    }
    window.addEventListener('scout:add-track', handler)
    return () => window.removeEventListener('scout:add-track', handler)
  }, [selectedPlaylistId, queryClient])

  const currentPlaylist = playlists.find((p) => p.id === selectedPlaylistId)

  const handleDragStart = (event) => setActiveId(event.active.id)

  const handleDragEnd = (event) => {
    const { active, over } = event
    setActiveId(null)
    if (!over || active.id === over.id) return

    setTracks((prev) => {
      const oldIdx = prev.findIndex((t) => t.id === active.id)
      const newIdx = prev.findIndex((t) => t.id === over.id)
      return arrayMove(prev, oldIdx, newIdx)
    })
    setIsDirty(true)
  }

  const handleRemoveTrack = async (trackId) => {
    if (!selectedPlaylistId) return
    try {
      await api.delete(`/playlists/${selectedPlaylistId}/tracks/${trackId}`)
      setTracks((prev) => prev.filter((t) => t.id !== trackId))
      queryClient.invalidateQueries({ queryKey: ['playlists'] })
    } catch (err) {
      setError('Failed to remove track')
    }
  }

  const handleSaveReorder = async () => {
    if (!selectedPlaylistId || !isDirty) return
    setIsSaving(true)
    try {
      const reorderData = tracks.map((t, idx) => ({ track_id: t.id, position: idx }))
      await api.put(`/playlists/${selectedPlaylistId}/tracks/reorder`, { tracks: reorderData })
      setIsDirty(false)
      queryClient.invalidateQueries({ queryKey: ['playlist', selectedPlaylistId] })
    } catch (err) {
      setError('Failed to save order')
    } finally {
      setIsSaving(false)
    }
  }

  const handlePlayAll = () => {
    if (tracks.length > 0) {
      const first = tracks.find((t) => t.preview_url) || tracks[0]
      playTrack?.(first, tracks)
      onPlayAll?.(tracks)
    }
  }

  const handleCreatePlaylist = async (e) => {
    e.preventDefault()
    if (!newPlaylistName.trim()) return
    setIsCreating(true)
    try {
      const response = await api.post('/playlists', { name: newPlaylistName.trim() })
      const newPlaylist = response.data.playlist
      queryClient.invalidateQueries({ queryKey: ['playlists'] })
      setSelectedPlaylistId(newPlaylist.id)
      setNewPlaylistName('')
      setShowNewPlaylistInput(false)
    } catch (err) {
      setError('Failed to create playlist')
    } finally {
      setIsCreating(false)
    }
  }

  const handleDeletePlaylist = async () => {
    if (!selectedPlaylistId) return
    if (!window.confirm(`Delete playlist "${currentPlaylist?.name}"?`)) return
    try {
      await api.delete(`/playlists/${selectedPlaylistId}`)
      queryClient.invalidateQueries({ queryKey: ['playlists'] })
      setSelectedPlaylistId(null)
      setTracks([])
    } catch (err) {
      setError('Failed to delete playlist')
    }
  }

  const activeTrack = activeId ? tracks.find((t) => t.id === activeId) : null

  if (isCollapsed) {
    return (
      <button
        onClick={onToggleCollapse}
        style={{
          width: 28,
          background: 'var(--bg-secondary)',
          borderLeft: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          border: 'none',
          borderLeft: '1px solid var(--border)',
          writingMode: 'vertical-rl',
          color: 'var(--text-muted)',
          fontSize: '11px',
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          fontFamily: 'inherit',
          gap: 8,
          padding: '12px 4px',
        }}
        title="Show Playlist Builder"
      >
        <Music size={12} style={{ transform: 'rotate(90deg)', writingMode: 'initial' }} />
        Playlist
      </button>
    )
  }

  return (
    <div
      style={{
        width: 300,
        flexShrink: 0,
        background: 'var(--bg-secondary)',
        borderLeft: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '10px 12px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span
            style={{
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: 'var(--text-muted)',
            }}
          >
            Playlists
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              className="btn btn-ghost"
              style={{ padding: '3px 6px', fontSize: 11 }}
              onClick={() => setShowNewPlaylistInput((v) => !v)}
              title="New Playlist"
            >
              <Plus size={13} />
            </button>
            <button
              className="btn btn-ghost"
              style={{ padding: '3px 6px', fontSize: 11, color: 'var(--text-muted)' }}
              onClick={onToggleCollapse}
              title="Collapse"
            >
              <ChevronDown size={13} style={{ transform: 'rotate(-90deg)' }} />
            </button>
          </div>
        </div>

        {/* New playlist input */}
        {showNewPlaylistInput && (
          <form onSubmit={handleCreatePlaylist} style={{ display: 'flex', gap: 6 }}>
            <input
              className="input"
              autoFocus
              placeholder="Playlist name..."
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              style={{ flex: 1 }}
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isCreating || !newPlaylistName.trim()}
              style={{ padding: '6px 10px', flexShrink: 0 }}
            >
              {isCreating ? '...' : 'Add'}
            </button>
          </form>
        )}

        {/* Playlist selector */}
        {playlists.length > 0 && (
          <select
            className="select"
            value={selectedPlaylistId || ''}
            onChange={(e) => setSelectedPlaylistId(e.target.value || null)}
            style={{ width: '100%' }}
          >
            {playlists.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.track_count})
              </option>
            ))}
          </select>
        )}

        {playlists.length === 0 && !playlistsLoading && (
          <div style={{ color: 'var(--text-muted)', fontSize: 11, textAlign: 'center', padding: '8px 0' }}>
            No playlists yet
          </div>
        )}
      </div>

      {/* Action buttons */}
      {selectedPlaylistId && (
        <div
          style={{
            padding: '8px 12px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            gap: 6,
            flexWrap: 'wrap',
          }}
        >
          <button
            className="btn btn-ghost"
            style={{ padding: '4px 8px', fontSize: 11, flex: 1 }}
            onClick={handlePlayAll}
            disabled={tracks.length === 0}
            title="Play all tracks"
          >
            <Play size={11} />
            Play All
          </button>

          {isDirty && (
            <button
              className="btn btn-primary"
              style={{ padding: '4px 8px', fontSize: 11 }}
              onClick={handleSaveReorder}
              disabled={isSaving}
              title="Save track order"
            >
              <Save size={11} />
              {isSaving ? '...' : 'Save'}
            </button>
          )}

          <button
            className="btn"
            style={{
              padding: '4px 8px',
              fontSize: 11,
              background: '#1DB954',
              color: 'black',
              border: 'none',
              fontWeight: 600,
            }}
            onClick={() => setShowSpotifyExport(true)}
            disabled={tracks.length === 0}
            title="Export to Spotify"
          >
            Spotify
          </button>

          <button
            className="btn btn-ghost"
            style={{ padding: '4px 8px', fontSize: 11, color: '#ef4444' }}
            onClick={handleDeletePlaylist}
            title="Delete playlist"
          >
            <X size={11} />
          </button>
        </div>
      )}

      {/* Error */}
      {error && (
        <div
          style={{
            padding: '8px 12px',
            background: 'rgba(239,68,68,0.1)',
            color: '#ef4444',
            fontSize: 11,
            display: 'flex',
            gap: 6,
            alignItems: 'center',
          }}
        >
          {error}
          <button
            onClick={() => setError('')}
            style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444' }}
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* Track list */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {playlistLoading ? (
          <div className="empty-state" style={{ padding: '30px 20px' }}>
            <div className="spinner" />
          </div>
        ) : tracks.length === 0 ? (
          <div className="empty-state" style={{ padding: '30px 20px' }}>
            <Music size={28} strokeWidth={1} />
            <div style={{ fontSize: 12 }}>
              {selectedPlaylistId
                ? 'Playlist is empty. Add tracks from the table.'
                : 'Select or create a playlist.'}
            </div>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={tracks.map((t) => t.id)}
              strategy={verticalListSortingStrategy}
            >
              {tracks.map((track) => (
                <SortableTrackRow
                  key={track.id}
                  track={track}
                  onPlay={(t) => playTrack?.(t, tracks)}
                  onRemove={handleRemoveTrack}
                  isPlaying={currentTrack?.id === track.id && isPlaying}
                />
              ))}
            </SortableContext>

            <DragOverlay>
              {activeTrack && (
                <div
                  style={{
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--border)',
                    borderRadius: 4,
                    padding: '5px 10px',
                    fontSize: 11,
                    color: 'var(--text-primary)',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
                  }}
                >
                  {activeTrack.title} — {activeTrack.artist}
                </div>
              )}
            </DragOverlay>
          </DndContext>
        )}
      </div>

      {/* Footer */}
      {tracks.length > 0 && (
        <div
          style={{
            padding: '8px 12px',
            borderTop: '1px solid var(--border)',
            color: 'var(--text-muted)',
            fontSize: '10px',
            textAlign: 'center',
          }}
        >
          {tracks.length} track{tracks.length !== 1 ? 's' : ''}
          {isDirty && ' · unsaved changes'}
        </div>
      )}

      {/* Spotify Export Modal */}
      {showSpotifyExport && currentPlaylist && (
        <SpotifyExport
          playlist={{ ...currentPlaylist, track_count: tracks.length }}
          onClose={() => setShowSpotifyExport(false)}
        />
      )}
    </div>
  )
}
