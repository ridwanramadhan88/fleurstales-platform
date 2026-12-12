import { useEffect, useState } from 'react'
import type { WilayahZone } from '../domain/wilayahDomain'

const cache = new Map<string, WilayahZone>()

/**
 * Loads the address list for one shipping zone on demand. Returns null while
 * loading, or when the list cannot be loaded (the form then falls back to
 * typing the address).
 */
export const useWilayahZone = (zoneId: string): { data: WilayahZone | null; failed: boolean } => {
  const [state, setState] = useState<{ zoneId: string; data: WilayahZone | null; failed: boolean }>(
    { zoneId, data: cache.get(zoneId) ?? null, failed: false },
  )

  useEffect(() => {
    if (!zoneId) return
    const cached = cache.get(zoneId)
    if (cached) {
      setState({ zoneId, data: cached, failed: false })
      return
    }
    let cancelled = false
    setState({ zoneId, data: null, failed: false })
    fetch(`/wilayah/${encodeURIComponent(zoneId)}.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`wilayah ${response.status}`)
        return response.json() as Promise<WilayahZone>
      })
      .then((data) => {
        if (!Array.isArray(data?.regencies)) throw new Error('wilayah format')
        cache.set(zoneId, data)
        if (!cancelled) setState({ zoneId, data, failed: false })
      })
      .catch(() => {
        if (!cancelled) setState({ zoneId, data: null, failed: true })
      })
    return () => {
      cancelled = true
    }
  }, [zoneId])

  return state.zoneId === zoneId ? { data: state.data, failed: state.failed } : { data: null, failed: false }
}
