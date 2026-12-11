import { useEffect, useMemo, useState } from 'react'
import { bootstrapSharedData } from '../data/shared/bootstrap'
import { createStorefrontCatalogSettingsRepository } from '../data/shared/repositories'
import { DEFAULT_STOREFRONT_CATALOG_SETTINGS, type StorefrontCatalogSettings } from '../data/shared/contracts'

const CACHE_KEY = 'fleurstales.storefront-sales-settings.v1'

const readCache = (): StorefrontCatalogSettings | null => {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY)
    return raw ? { ...DEFAULT_STOREFRONT_CATALOG_SETTINGS, ...(JSON.parse(raw) as StorefrontCatalogSettings) } : null
  } catch {
    return null
  }
}

const writeCache = (settings: StorefrontCatalogSettings) => {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(settings))
  } catch {
    // Storage can be unavailable (private mode); the live value is still used.
  }
}

/**
 * Owner toggles for what the website sells. Returns null while the first
 * value is loading (and nothing is cached), so hidden products never flash.
 * Without Supabase (local/demo) everything is on sale.
 */
export const useStorefrontSalesSettings = (): StorefrontCatalogSettings | null => {
  const sharedData = useMemo(() => bootstrapSharedData(), [])
  const [settings, setSettings] = useState<StorefrontCatalogSettings | null>(() =>
    sharedData.enabled ? readCache() : DEFAULT_STOREFRONT_CATALOG_SETTINGS,
  )

  useEffect(() => {
    if (!sharedData.enabled) return
    let active = true
    createStorefrontCatalogSettingsRepository(sharedData.repositories.client)
      .get()
      .then((loaded) => {
        if (!active) return
        writeCache(loaded)
        setSettings(loaded)
      })
      .catch(() => {
        if (active) setSettings((current) => current ?? DEFAULT_STOREFRONT_CATALOG_SETTINGS)
      })
    return () => { active = false }
  }, [sharedData])

  return settings
}
