import React, { useRef, useState, useEffect } from 'react'
import { Play, Pause, SkipBack, SkipForward } from 'lucide-react'

export default function AudioPlayer({ currentTrack, playlist, onTrackChange, isPlaying, setIsPlaying }) {
  const audioRef = useRef(null)
  const [progress, setProgress] = useState(0)
  const [duration, setDuration] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const progressBarRef = useRef(null)

  const hasPreview = currentTrack && !!currentTrack.preview_url

  // Handle track change
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    if (currentTrack && currentTrack.preview_url) {
      audio.src = currentTrack.preview_url
      audio.load()
      if (isPlaying) {
        audio.play().catch((err) => {
          console.error('Audio play error:', err.message)
          setIsPlaying(false)
        })
      }
    } else {
      audio.src = ''
      setIsPlaying(false)
      setProgress(0)
      setDuration(0)
    }
  }, [currentTrack])

  // Handle play/pause
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !hasPreview) return

    if (isPlaying) {
      audio.play().catch((err) => {
        console.error('Audio play error:', err.message)
        setIsPlaying(false)
      })
    } else {
      audio.pause()
    }
  }, [isPlaying])

  const handleTimeUpdate = () => {
    const audio = audioRef.current
    if (!audio || isDragging) return
    if (audio.duration) {
      setProgress(audio.currentTime / audio.duration)
      setDuration(audio.duration)
    }
  }

  const handleLoadedMetadata = () => {
    const audio = audioRef.current
    if (audio) setDuration(audio.duration)
  }

  const handleEnded = () => {
    handleNext()
  }

  const handleProgressClick = (e) => {
    if (!progressBarRef.current || !audioRef.current || !duration) return
    const rect = progressBarRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const ratio = Math.max(0, Math.min(1, x / rect.width))
    audioRef.current.currentTime = ratio * duration
    setProgress(ratio)
  }

  const handlePrev = () => {
    if (!playlist || playlist.length === 0 || !currentTrack) return
    const idx = playlist.findIndex((t) => t.id === currentTrack.id)
    if (idx > 0) onTrackChange(playlist[idx - 1])
    else if (idx === -1 && playlist.length > 0) onTrackChange(playlist[0])
  }

  const handleNext = () => {
    if (!playlist || playlist.length === 0 || !currentTrack) return
    const idx = playlist.findIndex((t) => t.id === currentTrack.id)
    if (idx < playlist.length - 1) onTrackChange(playlist[idx + 1])
    else setIsPlaying(false)
  }

  const togglePlay = () => {
    if (!hasPreview) return
    setIsPlaying((v) => !v)
  }

  const formatTime = (seconds) => {
    if (!seconds || isNaN(seconds)) return '0:00'
    const m = Math.floor(seconds / 60)
    const s = Math.floor(seconds % 60)
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  const currentTime = duration * progress

  return (
    <div
      style={{
        position: 'sticky',
        bottom: 0,
        background: 'var(--bg-secondary)',
        borderTop: '1px solid var(--border)',
        zIndex: 50,
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '0 16px',
        height: 64,
        minHeight: 64,
      }}
    >
      <audio
        ref={audioRef}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleEnded}
        preload="metadata"
      />

      {/* Artwork */}
      <div
        style={{
          width: 40,
          height: 40,
          borderRadius: 4,
          background: 'var(--bg-tertiary)',
          border: '1px solid var(--border)',
          overflow: 'hidden',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {currentTrack?.artwork_url ? (
          <img
            src={currentTrack.artwork_url}
            alt=""
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            onError={(e) => { e.target.style.display = 'none' }}
          />
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2">
            <circle cx="9" cy="18" r="3"/><circle cx="15" cy="16" r="3"/>
            <polyline points="12 18 12 2 22 6"/>
          </svg>
        )}
      </div>

      {/* Track info */}
      <div style={{ minWidth: 0, flex: '0 0 220px' }}>
        {currentTrack ? (
          <>
            <div
              style={{
                color: 'var(--text-primary)',
                fontSize: '12px',
                fontWeight: 500,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {currentTrack.title}
            </div>
            <div
              style={{
                color: 'var(--text-muted)',
                fontSize: '11px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                marginTop: 2,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <span>{currentTrack.artist}</span>
              {currentTrack.source && (
                <span className={`badge-${currentTrack.source}`} style={{ flexShrink: 0 }}>
                  {currentTrack.source === 'traxsource' ? 'TRAX' : 'BP'}
                </span>
              )}
            </div>
          </>
        ) : (
          <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
            No track selected
          </div>
        )}
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        <button
          className="btn btn-ghost"
          style={{ padding: '6px', color: 'var(--text-secondary)' }}
          onClick={handlePrev}
          disabled={!currentTrack}
          title="Previous"
        >
          <SkipBack size={16} />
        </button>

        <button
          onClick={togglePlay}
          disabled={!hasPreview}
          title={hasPreview ? (isPlaying ? 'Pause' : 'Play') : 'No preview available'}
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            background: hasPreview ? 'var(--accent-purple)' : 'var(--bg-tertiary)',
            border: 'none',
            cursor: hasPreview ? 'pointer' : 'not-allowed',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: hasPreview ? 'white' : 'var(--text-muted)',
            flexShrink: 0,
            transition: 'background 0.15s',
            opacity: hasPreview ? 1 : 0.5,
          }}
        >
          {isPlaying ? <Pause size={16} /> : <Play size={16} style={{ marginLeft: 1 }} />}
        </button>

        <button
          className="btn btn-ghost"
          style={{ padding: '6px', color: 'var(--text-secondary)' }}
          onClick={handleNext}
          disabled={!currentTrack}
          title="Next"
        >
          <SkipForward size={16} />
        </button>
      </div>

      {/* Progress bar */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <span style={{ color: 'var(--text-muted)', fontSize: '10px', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
          {formatTime(currentTime)}
        </span>

        <div
          ref={progressBarRef}
          className="progress-bar"
          onClick={handleProgressClick}
          style={{ cursor: hasPreview ? 'pointer' : 'default' }}
        >
          <div
            className="progress-fill"
            style={{ width: `${progress * 100}%` }}
          />
        </div>

        <span style={{ color: 'var(--text-muted)', fontSize: '10px', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
          {formatTime(duration)}
        </span>
      </div>

      {/* BPM / Key info */}
      {currentTrack && (
        <div style={{ display: 'flex', gap: 12, flexShrink: 0 }}>
          {currentTrack.bpm && (
            <div style={{ textAlign: 'center' }}>
              <div style={{ color: 'var(--text-muted)', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>BPM</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '12px', fontWeight: 600 }}>{currentTrack.bpm}</div>
            </div>
          )}
          {currentTrack.key && (
            <div style={{ textAlign: 'center' }}>
              <div style={{ color: 'var(--text-muted)', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Key</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '12px', fontWeight: 600 }}>{currentTrack.key}</div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
