import { getSupabaseAuthClient } from '../api/supabaseAuth'
import { parseStorefrontAnalytics, type StorefrontAnalytics } from '../domain/storefrontAnalyticsDomain'

/** Website analytics summary (Owner only; the RPC refuses everyone else). */
export const fetchStorefrontAnalytics = async (from: string, to: string): Promise<StorefrontAnalytics | null> => {
  const client = getSupabaseAuthClient()
  if (!client) return null
  const { data, error } = await client.rpc('get_storefront_analytics', { p_from: from, p_to: to })
  if (error) throw new Error(error.message)
  return parseStorefrontAnalytics(data)
}
