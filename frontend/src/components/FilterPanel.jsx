import React, { useState } from 'react'
import { ChevronDown, ChevronUp, X } from 'lucide-react'

const GENRES = ['House', 'Deep House', 'Tech House']

export default function FilterPanel({ filters, onChange }) {
  const [open, setOpen] = useState(true)

  const set = (key, value) => onChange({ ...filters, [key]: value })

  const hasActiveFilters =
    filters.genre ||
    filters.label ||
    filters.source ||
    filters.date_from ||
    filters.date_to ||
    filters.bpm_min ||
    filters.bpm_max

  const clearAll = () => {
    onChange({
      ...filters,
      genre: '',
      label: '',
      source: '',
      date_from: '',
      date_to: '',
      bpm_min: '',
      bpm_max: '',
    })
  }

  return (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="btn btn-ghost"
        style={{
          width: '100%',
          justifyContent: 'space-between',
          padding: '8px 14px',
          borderRadius: 0,
          borderBottom: open ? '1px solid var(--border-subtle)' : 'none',
          color: 'var(--text-secondary)',
          fontSize: '11px',
          letterSpacing: '0.05em',
          textTransform: 'uppercase',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          Filters
          {hasActiveFilters && (
            <span
              style={{
                background: 'var(--accent-purple)',
                color: 'white',
                borderRadius: '10px',
                padding: '1px 6px',
                fontSize: '9px',
                fontWeight: 700,
                letterSpacing: '0.04em',
              }}
            >
              ACTIVE
            </span>
          )}
        </span>
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>

      {open && (
        <div
          style={{
            padding: '12px 14px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            alignItems: 'flex-end',
            background: 'var(--bg-secondary)',
          }}
        >
          {/* Genre */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Genre
            </label>
            <select
              className="select"
              style={{ minWidth: 130 }}
              value={filters.genre || ''}
              onChange={(e) => set('genre', e.target.value)}
            >
              <option value="">All Genres</option>
              {GENRES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          {/* Source */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Source
            </label>
            <select
              className="select"
              style={{ minWidth: 140 }}
              value={filters.source || ''}
              onChange={(e) => set('source', e.target.value)}
            >
              <option value="">All Sources</option>
              <option value="traxsource">Traxsource</option>
              <option value="beatport">Beatport</option>
            </select>
          </div>

          {/* Label */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Label
            </label>
            <input
              className="input"
              style={{ width: 160 }}
              placeholder="Filter by label..."
              value={filters.label || ''}
              onChange={(e) => set('label', e.target.value)}
            />
          </div>

          {/* Date From */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              From Date
            </label>
            <input
              className="input"
              type="date"
              style={{ width: 140, colorScheme: 'dark' }}
              value={filters.date_from || ''}
              onChange={(e) => set('date_from', e.target.value)}
            />
          </div>

          {/* Date To */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              To Date
            </label>
            <input
              className="input"
              type="date"
              style={{ width: 140, colorScheme: 'dark' }}
              value={filters.date_to || ''}
              onChange={(e) => set('date_to', e.target.value)}
            />
          </div>

          {/* BPM Range */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              BPM Range
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                className="input"
                type="number"
                style={{ width: 70 }}
                placeholder="Min"
                min="60"
                max="200"
                value={filters.bpm_min || ''}
                onChange={(e) => set('bpm_min', e.target.value)}
              />
              <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>–</span>
              <input
                className="input"
                type="number"
                style={{ width: 70 }}
                placeholder="Max"
                min="60"
                max="200"
                value={filters.bpm_max || ''}
                onChange={(e) => set('bpm_max', e.target.value)}
              />
            </div>
          </div>

          {/* Clear button */}
          {hasActiveFilters && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label style={{ fontSize: '10px', color: 'transparent', userSelect: 'none' }}>.</label>
              <button
                onClick={clearAll}
                className="btn btn-ghost"
                style={{ color: 'var(--accent-orange)', borderColor: 'rgba(255,124,42,0.3)', gap: 4 }}
              >
                <X size={12} />
                Clear
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
