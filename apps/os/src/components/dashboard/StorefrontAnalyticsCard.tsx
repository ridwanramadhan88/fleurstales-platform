/**
 * @file StorefrontAnalyticsCard.tsx
 * @description Owner home: simple website analytics — visitors, product
 * views, add to cart, checkout and orders, the funnel between them, the most
 * viewed products, where visitors came from and which ad campaigns brought
 * them. Data comes from the storefront's own anonymous events (no personal
 * data) and website orders. Owner only; the RPC refuses every other role.
 */

import { useEffect, useState, type FC } from 'react'
import { BarChart3, RefreshCw } from 'lucide-react'
import { fetchStorefrontAnalytics } from '../../data/storefrontAnalyticsSupabase'
import {
  adCampaignName,
  percentOf,
  resolveStorefrontAnalyticsRange,
  type StorefrontAnalytics,
  type StorefrontAnalyticsRange,
  type StorefrontAnalyticsSource,
} from '../../domain/storefrontAnalyticsDomain'
import { useBilingualCopy } from '../../i18n/bilingualCopy'
import { surfaceCardClass } from '../ui/card'

const idr = new Intl.NumberFormat('id-ID')

const RANGES: StorefrontAnalyticsRange[] = ['today', '7d', '30d']

export const StorefrontAnalyticsCard: FC = () => {
  const tr = useBilingualCopy()
  const [range, setRange] = useState<StorefrontAnalyticsRange>('7d')
  const [data, setData] = useState<StorefrontAnalytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    const { from, to } = resolveStorefrontAnalyticsRange(range)
    void fetchStorefrontAnalytics(from, to)
      .then((result) => { if (!cancelled) setData(result) })
      .catch(() => {
        if (!cancelled) setError(tr('Website analytics could not be loaded. Try again.', 'Analitik website tidak bisa dimuat. Coba lagi.'))
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, reloadKey])

  const rangeLabel = (value: StorefrontAnalyticsRange): string => ({
    today: tr('Today', 'Hari ini'),
    '7d': tr('7 days', '7 hari'),
    '30d': tr('30 days', '30 hari'),
  })[value]

  const sourceLabel = (label: string): string => {
    if (label === 'langsung') return tr('Direct / unknown', 'Langsung / tidak diketahui')
    if (label === 'instagram') return 'Instagram'
    if (label === 'facebook') return 'Facebook'
    if (label === 'whatsapp') return 'WhatsApp'
    if (label === 'google') return 'Google'
    return label
  }

  const campaignLabel = (label: string): string => {
    const name = adCampaignName(label)
    return name ? tr(name.en, name.id) : label
  }

  const totals = data?.totals
  const funnel = data?.funnel
  const maxVisitors = Math.max(1, ...(data?.daily ?? []).map((day) => day.visitors))

  const funnelSteps = funnel ? [
    { label: tr('Visited the website', 'Mengunjungi website'), value: funnel.visitors },
    { label: tr('Opened a product', 'Membuka produk'), value: funnel.viewedProduct },
    { label: tr('Added to cart', 'Menambah ke keranjang'), value: funnel.addedToCart },
    { label: tr('Started checkout', 'Mulai checkout'), value: funnel.startedCheckout },
    { label: tr('Placed an order', 'Membuat pesanan'), value: funnel.purchased },
    { label: tr('Tapped WhatsApp on a product', 'Klik WhatsApp di produk'), value: funnel.clickedWhatsapp, whatsapp: true },
  ] : []

  const sourceRows = (rows: StorefrontAnalyticsSource[], labelOf: (label: string) => string) => (
    <ul className="mt-2 divide-y divide-border/60">
      {rows.map((row) => (
        <li key={row.label} className="flex items-center justify-between gap-3 py-2 text-sm">
          <span className="min-w-0 truncate text-foreground">{labelOf(row.label)}</span>
          <span className="shrink-0 tabular-nums text-muted-foreground">
            {`${row.visitors} ${tr('visitors', 'pengunjung')} · ${row.addedToCart} ${tr('cart', 'keranjang')} · ${row.whatsapp} WA · ${row.purchased} ${tr('bought', 'beli')}`}
          </span>
        </li>
      ))}
    </ul>
  )

  return (
    <section aria-label={tr('Website analytics', 'Analitik website')} className={`${surfaceCardClass('standard')} p-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <BarChart3 className="size-4 shrink-0 text-primary" />
          <h2 className="text-sm font-semibold text-foreground">{tr('Website analytics', 'Analitik website')}</h2>
        </div>
        <div className="flex items-center gap-1">
          <div role="radiogroup" aria-label={tr('Period', 'Periode')} className="inline-flex rounded-full bg-muted p-0.5">
            {RANGES.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={range === value}
                onClick={() => setRange(value)}
                className={`min-h-9 rounded-full px-3 text-xs font-semibold ${range === value ? 'bg-surface-card text-foreground shadow-ios-sm' : 'text-muted-foreground'}`}
              >
                {rangeLabel(value)}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label={tr('Refresh', 'Muat ulang')}
            onClick={() => setReloadKey((key) => key + 1)}
            className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
      {!error && loading && !data && <p className="mt-3 text-sm text-muted-foreground">{tr('Loading…', 'Memuat…')}</p>}

      {totals && funnel && (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: tr('Visitors', 'Pengunjung'), value: idr.format(totals.visitors) },
              { label: tr('Product views', 'Produk dilihat'), value: idr.format(totals.productViews) },
              { label: tr('Added to cart', 'Masuk keranjang'), value: idr.format(totals.addToCart) },
              { label: tr('WhatsApp taps', 'Klik WhatsApp'), value: idr.format(totals.whatsappClicks) },
              { label: tr('Website orders', 'Pesanan website'), value: idr.format(totals.orders), hint: `Rp ${idr.format(totals.revenueIdr)}`, wide: true },
            ].map((tile) => (
              <div key={tile.label} className={`rounded-xl bg-muted/50 p-3 ${tile.wide ? 'col-span-2 sm:col-span-1' : ''}`}>
                <dt className="text-xs text-muted-foreground">{tile.label}</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums text-foreground">{tile.value}</dd>
                {tile.hint && <dd className="text-xs tabular-nums text-muted-foreground">{tile.hint}</dd>}
              </div>
            ))}
          </dl>

          {totals.visitors === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              {tr('No website visits recorded in this period yet.', 'Belum ada kunjungan website yang tercatat di periode ini.')}
            </p>
          ) : (
            <>
              <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tr('Visitor journey', 'Perjalanan pengunjung')}</h3>
              <ol className="mt-2 space-y-2">
                {funnelSteps.map((step) => {
                  const pct = percentOf(step.value, funnel.visitors)
                  return (
                    <li key={step.label}>
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-foreground">{step.label}</span>
                        <span className="tabular-nums text-muted-foreground">{`${idr.format(step.value)} · ${pct}%`}</span>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-muted">
                        <div className={`h-2 rounded-full ${step.whatsapp ? 'bg-emerald-600/70' : 'bg-primary/70'}`} style={{ width: `${Math.max(step.value > 0 ? 2 : 0, pct)}%` }} />
                      </div>
                    </li>
                  )
                })}
              </ol>

              {data.daily.length > 1 && (
                <>
                  <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tr('Visitors per day', 'Pengunjung per hari')}</h3>
                  <div className="mt-2 flex items-end gap-1" role="list">
                    {data.daily.map((day) => (
                      <div
                        key={day.day}
                        role="listitem"
                        className="flex flex-1 flex-col items-center gap-1"
                        title={`${day.day} · ${day.visitors} ${tr('visitors', 'pengunjung')} · ${day.addToCart} ${tr('cart', 'keranjang')} · ${day.orders} ${tr('orders', 'pesanan')}`}
                      >
                        <div className="flex h-16 w-full items-end">
                          <div className={`w-full rounded-t ${day.visitors > 0 ? 'bg-primary/70' : 'bg-muted'}`} style={{ height: `${Math.max(4, (day.visitors / maxVisitors) * 100)}%` }} />
                        </div>
                        {data.daily.length <= 10 && <span className="text-[10px] text-muted-foreground">{day.day.slice(8)}</span>}
                      </div>
                    ))}
                  </div>
                </>
              )}

              {data.topProducts.length > 0 && (
                <>
                  <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tr('Most viewed products', 'Produk paling sering dilihat')}</h3>
                  <ul className="mt-2 divide-y divide-border/60">
                    {data.topProducts.map((product) => (
                      <li key={product.productCode} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <span className="min-w-0 truncate text-foreground">{product.name}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {`${product.views} ${tr('views', 'dilihat')} · ${product.added} ${tr('to cart', 'ke keranjang')}${product.whatsapp > 0 ? ` · ${product.whatsapp} WA` : ''}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {data.sources.length > 0 && (
                <>
                  <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tr('Where visitors came from', 'Asal pengunjung')}</h3>
                  {sourceRows(data.sources, sourceLabel)}
                </>
              )}

              {data.campaigns.length > 0 && (
                <>
                  <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tr('Ad campaigns', 'Kampanye iklan')}</h3>
                  {sourceRows(data.campaigns, campaignLabel)}
                </>
              )}

              <p className="mt-4 text-xs text-muted-foreground">
                {`${tr('Devices', 'Perangkat')}: ${tr('phone', 'HP')} ${percentOf(data.devices.mobile, totals.visitors)}% · ${tr('tablet', 'tablet')} ${percentOf(data.devices.tablet, totals.visitors)}% · ${tr('computer', 'komputer')} ${percentOf(data.devices.desktop, totals.visitors)}%`}
              </p>
            </>
          )}
        </>
      )}
    </section>
  )
}
