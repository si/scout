import { useState } from 'react'
import { Play, Pause, Plus, ExternalLink, ArrowUpDown, ArrowUp, ArrowDown, RefreshCw } from 'lucide-react'
import { useTracks } from '../hooks/useTracks'
import FilterPanel from './FilterPanel'
import axios from 'axios'

const COLUMNS = [
  { key: 'play', label: '', width: 40, sortable: false },
  { key: 'artwork', label: '', width: 36, sortable: false },
  { key: 'title', label: 'Title', width: null, sortable: true },
  { key: 'artist', label: 'Artist', width: 160, sortable: true },
  { key: 'label', label: 'Label', width: 140, sortable: false },
  { key: 'genre', label: 'Genre', width: 110, sortable: false },
  { key: 'bpm', label: 'BPM', width: 60, sortable: true },
  { key: 'key', label: 'Key', width: 60, sortable: false },
  { key: 'release_date', label: 'Released', width: 90, sortable: true },
  { key: 'source', label: 'Source', width: 80, sortable: false },
  { key: 'buy', label: 'Buy', width: 56, sortable: false },
  { key: 'add', label: '', width: 36, sortable: false },
]

function SortIcon({ col, sortBy, sortDir }) {
  if (!col.sortable) return null
  if (sortBy !== col.key)
    return <ArrowUpDown size={10} style={{ opacity: 0.4, marginLeft: 4, flexShrink: 0 }} />
  return sortDir === 'asc'
    ? <ArrowUp size={10} style={{ color: '#9b6dff', marginLeft: 4, flexShrink: 0 }} />
    : <ArrowDown size={10} style={{ color: '#9b6dff', marginLeft: 4, flexShrink: 0 }} />
}

function formatDate(dateStr) {
  if (!dateStr) return '—'
  try {
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })
  } catch { return dateStr }
}

export default function TrackTable({ currentTrack, isPlaying, onPlay, onAddToPlaylist }) {
  const [filters, setFilters] = useState({
    search: '',
    genre: '',
    label: '',
    artist: '',
    source: '',
    date_from: '',
    date_to: '',
    bpm_min: '',
    bpm_max: '',
    sort_by: 'release_date',
    sort_dir: 'desc',
  })
  const [syncing, setSyncing] = useState(false)
  const [syncMsg, setSyncMsg] = useState('')

  const { data, isLoading, error, refetch } = useTracks(filters)
  const tracks = data?.tracks || []
  const total = data?.total || 0

  function handleSort(col) {
    if (!col.sortable) return
    setFilters((f) => ({
      ...f,
      sort_by: col.key,
      sort_dir: f.sort_by === col.key && f.sort_dir === 'desc' ? 'asc' : 'desc',
    }))
  }

  function handlePlayRow(track) {
    if (currentTrack?.id === track.id) {
      onPlay(track, !isPlaying ? tracks : null)
    } else {
      onPlay(track, tracks)
    }
  }

  async function handleSync() {
    setSyncing(true)
    setSyncMsg('')
    try {
      const res = await axios.post('/api/sync')
      const r = res.data.results
      const inserted =
        (r?.traxsource?.inserted || 0) + (r?.beatport?.inserted || 0)
      setSyncMsg(`Sync complete — ${inserted} new tracks`)
      refetch()
    } catch (err) {
      setSyncMsg('Sync failed. Check API keys.')
    } finally {
      setSyncing(false)
      setTimeout(() => setSyncMsg(''), 5000)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      {/* Top bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '10px 14px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg-secondary)',
          flexShrink: 0,
        }}
      >
        <input
          className="input"
          style={{ flex: 1, maxWidth: 320 }}
          placeholder="Search title, artist, label..."
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
        />

        <span style={{ color: 'var(--text-muted)', fontSize: '11px', marginLeft: 'auto', whiteSpace: 'nowrap' }}>
          {isLoading ? 'Loading...' : `${tracks.length} / ${total} tracks`}
        </span>

        {syncMsg && (
          <span style={{ color: 'var(--accent-teal)', fontSize: '11px', whiteSpace: 'nowrap' }}>
            {syncMsg}
          </span>
        )}

        <button
          className="btn btn-secondary"
          onClick={handleSync}
          disabled={syncing}
          title="Sync tracks from Traxsource & Beatport"
        >
          <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
          {syncing ? 'Syncing...' : 'Sync'}
        </button>
      </div>

      <FilterPanel filters={filters} onChange={setFilters} />

      {/* Table scroll container */}
      <div style={{ flex: 1, overflowY: 'auto', overflowX: 'auto' }}>
        {error ? (
          <div className="empty-state">
            <span style={{ color: '#ef4444' }}>Failed to load tracks.</span>
            <button className="btn btn-secondary" onClick={refetch}>Retry</button>
          </div>
        ) : isLoading ? (
          <div className="empty-state">
            <div className="spinner" />
            <span>Loading tracks...</span>
          </div>
        ) : tracks.length === 0 ? (
          <div className="empty-state">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.5">
              <circle cx="9" cy="18" r="3"/><circle cx="15" cy="16" r="3"/>
              <polyline points="12 18 12 2 22 6"/>
            </svg>
            <span style={{ fontSize: '13px' }}>No tracks found</span>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {filters.search || filters.genre || filters.label || filters.artist
                ? 'Try adjusting your filters'
                : 'Hit Sync to pull tracks from Traxsource & Beatport'}
            </span>
            {!filters.search && !filters.genre && (
              <button
                className="btn btn-primary"
                onClick={handleSync}
                disabled={syncing}
                style={{ marginTop: 8 }}
              >
                <RefreshCw size={13} />
                {syncing ? 'Syncing...' : 'Run First Sync'}
              </button>
            )}
          </div>
        ) : (
          <table className="track-table" style={{ tableLayout: 'fixed', minWidth: 800 }}>
            <colgroup>
              {COLUMNS.map((col) => (
                <col key={col.key} style={col.width ? { width: col.width } : {}} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    onClick={() => handleSort(col)}
                    style={{
                      cursor: col.sortable ? 'pointer' : 'default',
                      userSelect: 'none',
                      textAlign: col.key === 'bpm' ? 'right' : 'left',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                      {col.label}
                      <SortIcon col={col} sortBy={filters.sort_by} sortDir={filters.sort_dir} />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tracks.map((track) => {
                const isActive = currentTrack?.id === track.id
                const hasPreview = !!track.preview_url
                return (
                  <tr
                    key={track.id}
                    className={`track-row${isActive ? ' playing' : ''}`}
                  >
                    {/* Play button */}
                    <td style={{ padding: '4px 6px' }}>
                      <button
                        onClick={() => handlePlayRow(track)}
                        disabled={!hasPreview}
                        title={hasPreview ? '' : 'No preview available'}
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: '50%',
                          border: 'none',
                          background: isActive ? '#9b6dff' : hasPreview ? 'var(--bg-tertiary)' : 'transparent',
                          color: isActive ? 'white' : hasPreview ? 'var(--text-secondary)' : 'var(--text-muted)',
                          cursor: hasPreview ? 'pointer' : 'not-allowed',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          opacity: hasPreview ? 1 : 0.35,
                          transition: 'all 0.1s',
                        }}
                      >
                        {isActive && isPlaying ? (
                          <Pause size={12} />
                        ) : (
                          <Play size={12} style={{ marginLeft: 1 }} />
                        )}
                      </button>
                    </td>

                    {/* Artwork */}
                    <td style={{ padding: '4px 4px' }}>
                      <div
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 3,
                          background: 'var(--bg-tertiary)',
                          overflow: 'hidden',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        {track.artwork_url ? (
                          <img
                            src={track.artwork_url}
                            alt=""
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            onError={(e) => { e.target.style.display = 'none' }}
                            loading="lazy"
                          />
                        ) : null}
                      </div>
                    </td>

                    {/* Title */}
                    <td>
                      <span
                        className="truncate-cell"
                        style={{
                          color: isActive ? 'var(--accent-teal)' : 'var(--text-primary)',
                          fontSize: '12px',
                          fontWeight: isActive ? 500 : 400,
                          display: 'block',
                        }}
                        title={track.title}
                      >
                        {track.title}
                      </span>
                    </td>

                    {/* Artist */}
                    <td>
                      <span
                        className="truncate-cell"
                        style={{ color: 'var(--text-secondary)', fontSize: '12px', display: 'block' }}
                        title={track.artist}
                      >
                        {track.artist}
                      </span>
                    </td>

                    {/* Label */}
                    <td>
                      <span
                        className="truncate-cell"
                        style={{ color: 'var(--text-muted)', fontSize: '11px', display: 'block' }}
                        title={track.label}
                      >
                        {track.label || '—'}
                      </span>
                    </td>

                    {/* Genre */}
                    <td>
                      <span
                        className="truncate-cell"
                        style={{ color: 'var(--text-muted)', fontSize: '11px', display: 'block' }}
                      >
                        {track.genre || '—'}
                      </span>
                    </td>

                    {/* BPM */}
                    <td style={{ textAlign: 'right' }}>
                      <span style={{ color: 'var(--text-secondary)', fontSize: '12px', fontVariantNumeric: 'tabular-nums' }}>
                        {track.bpm || '—'}
                      </span>
                    </td>

                    {/* Key */}
                    <td>
                      <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
                        {track.key || '—'}
                      </span>
                    </td>

                    {/* Release Date */}
                    <td>
                      <span style={{ color: 'var(--text-muted)', fontSize: '11px', fontVariantNumeric: 'tabular-nums' }}>
                        {formatDate(track.release_date)}
                      </span>
                    </td>

                    {/* Source */}
                    <td>
                      <span className={`badge-${track.source}`}>
                        {track.source === 'traxsource' ? 'TRAX' : 'BP'}
                      </span>
                    </td>

                    {/* Buy links */}
                    <td>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {track.buy_url_traxsource && (
                          <a
                            href={track.buy_url_traxsource}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Buy on Traxsource"
                            style={{ color: 'var(--accent-teal)', opacity: 0.7, display: 'flex' }}
                          >
                            <ExternalLink size={12} />
                          </a>
                        )}
                        {track.buy_url_beatport && (
                          <a
                            href={track.buy_url_beatport}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Buy on Beatport"
                            style={{ color: 'var(--accent-orange)', opacity: 0.7, display: 'flex' }}
                          >
                            <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    </td>

                    {/* Add to playlist */}
                    <td style={{ padding: '4px 6px' }}>
                      <button
                        onClick={() => onAddToPlaylist(track)}
                        title="Add to playlist"
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: 3,
                          border: '1px solid var(--border)',
                          background: 'transparent',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          transition: 'all 0.1s',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.borderColor = '#9b6dff'
                          e.currentTarget.style.color = '#9b6dff'
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.borderColor = 'var(--border)'
                          e.currentTarget.style.color = 'var(--text-muted)'
                        }}
                      >
                        <Plus size={12} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
