import { useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'

const api = axios.create({ baseURL: '/api' })

export function useTracks(filters = {}) {
  const {
    search = '',
    genre = '',
    label = '',
    artist = '',
    source = '',
    date_from = '',
    date_to = '',
    sort_by = 'release_date',
    sort_dir = 'desc',
    bpm_min = '',
    bpm_max = '',
    limit = 200,
    offset = 0,
  } = filters

  const params = {}
  if (search) params.search = search
  if (genre) params.genre = genre
  if (label) params.label = label
  if (artist) params.artist = artist
  if (source && source !== 'both') params.source = source
  if (date_from) params.date_from = date_from
  if (date_to) params.date_to = date_to
  if (sort_by) params.sort_by = sort_by
  if (sort_dir) params.sort_dir = sort_dir
  if (limit) params.limit = limit
  if (offset) params.offset = offset

  return useQuery({
    queryKey: ['tracks', params],
    queryFn: async () => {
      const response = await api.get('/tracks', { params })
      let tracks = response.data.tracks || []

      // Apply BPM filter client-side (or we could pass to backend)
      if (bpm_min !== '' || bpm_max !== '') {
        const min = bpm_min !== '' ? Number(bpm_min) : 0
        const max = bpm_max !== '' ? Number(bpm_max) : Infinity
        tracks = tracks.filter((t) => {
          if (!t.bpm) return bpm_min === ''
          return t.bpm >= min && t.bpm <= max
        })
      }

      return { tracks, total: response.data.total }
    },
    placeholderData: (prev) => prev,
  })
}

export function useInvalidateTracks() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: ['tracks'] })
}

export function usePlaylists() {
  return useQuery({
    queryKey: ['playlists'],
    queryFn: async () => {
      const response = await api.get('/playlists')
      return response.data.playlists || []
    },
  })
}

export function usePlaylist(id) {
  return useQuery({
    queryKey: ['playlist', id],
    queryFn: async () => {
      if (!id) return null
      const response = await api.get(`/playlists/${id}`)
      return response.data
    },
    enabled: !!id,
  })
}

export { api }
