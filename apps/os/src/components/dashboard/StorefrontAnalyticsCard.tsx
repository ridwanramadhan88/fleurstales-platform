/**
 * @file StorefrontAnalyticsCard.tsx
 * @description Owner home: simple website analytics — visitors, product
 * views, add to cart, checkout and orders, the funnel between them, the most
 * viewed products, where visitors came from and what each ad campaign and ad
 * brought. The headline totals are compared with the equally long period
 * before, and the Owner can pick their own dates. Data comes from the storefront's own anonymous events (no personal
 * data) and website orders. Owner only; the RPC refuses every other role.
 */

import { useEffect, useState, type FC } from 'react'
import { BarChart3, CalendarDays, RefreshCw } from 'lucide-react'
import type { DateRange } from 'react-day-picker'
import { fetchStorefrontAnalytics } from '../../data/storefrontAnalyticsSupabase'
import {
  dayToLocalDate,
  localDateToDay,
  percentChange,
  percentOf,
  resolveStorefrontAnalyticsRange,
  storefrontAnalyticsSelectableDays,
  type StorefrontAnalytics,
  type StorefrontAnalyticsDates,
  type StorefrontAnalyticsRange,
  type StorefrontAnalyticsSource,
} from '../../domain/storefrontAnalyticsDomain'
import { useBilingualCopy } from '../../i18n/bilingualCopy'
import { useUiLanguage } from '../../i18n/uiLanguage'
import { Calendar } from '../ui/calendar'
import { surfaceCardClass } from '../ui/card'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover'

const idr = new Intl.NumberFormat('id-ID')

type PresetRange = Exclude<StorefrontAnalyticsRange, 'custom'>
const RANGES: PresetRange[] = ['today', '7d', '30d']

export const StorefrontAnalyticsCard: FC = () => {
  const tr = useBilingualCopy()
  const [range, setRange] = useState<StorefrontAnalyticsRange>('7d')
  const [customDates, setCustomDates] = useState<StorefrontAnalyticsDates | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [draft, setDraft] = useState<DateRange | undefined>(undefined)
  const language = useUiLanguage((state) => state.language)
  const [data, setData] = useState<StorefrontAnalytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    const { from, to } = range === 'custom' && customDates ? customDates : resolveStorefrontAnalyticsRange(range === 'custom' ? '7d' : range)
    void fetchStorefrontAnalytics(from, to)
      .then((result) => { if (!cancelled) setData(result) })
      .catch(() => {
        if (!cancelled) setError(tr('Website analytics could not be loaded. Try again.', 'Analitik website tidak bisa dimuat. Coba lagi.'))
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, customDates, reloadKey])

  const rangeLabel = (value: PresetRange): string => ({
    today: tr('Today', 'Hari ini'),
    '7d': tr('7 days', '7 hari'),
    '30d': tr('30 days', '30 hari'),
  })[value]

  const formatDays = (from: string, to: string): string => {
    const format = new Intl.DateTimeFormat(language === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short' })
    const first = format.format(dayToLocalDate(from))
    return from === to ? first : `${first} – ${format.format(dayToLocalDate(to))}`
  }

  const selectable = storefrontAnalyticsSelectableDays()
  const pickDates = (picked: DateRange | undefined) => {
    setDraft(picked)
    if (!picked?.from || !picked.to) return
    setCustomDates({ from: localDateToDay(picked.from), to: localDateToDay(picked.to) })
    setRange('custom')
    setPickerOpen(false)
  }

  const sourceLabel = (label: string): string => {
    if (label === 'langsung') return tr('Direct / unknown', 'Langsung / tidak diketahui')
    if (label === 'instagram') return 'Instagram'
    if (label === 'facebook') return 'Facebook'
    if (label === 'whatsapp') return 'WhatsApp'
    if (label === 'google') return 'Google'
    return label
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

  const sourceDetail = (row: StorefrontAnalyticsSource): string =>
    `${row.viewedProduct} ${tr('opened a product', 'buka produk')} (${percentOf(row.viewedProduct, row.visitors)}%) · ${row.addedToCart} ${tr('cart', 'keranjang')} · ${row.whatsapp} WA · ${row.purchased} ${tr('bought', 'beli')}`

  const sourceRow = (row: StorefrontAnalyticsSource, label: string) => (
    <>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 break-words text-foreground">{label}</span>
        <span className="shrink-0 tabular-nums text-foreground">{`${idr.format(row.visitors)} ${tr('visitors', 'pengunjung')}`}</span>
      </div>
      <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{sourceDetail(row)}</p>
    </>
  )

  const previous = data?.previous ?? null
  const changeLine = (current: number, before: number, format: (value: number) => string) => {
    const change = percentChange(current, before)
    const tone = current > before ? 'text-emerald-700 dark:text-emerald-400' : current < before ? 'text-destructive' : 'text-muted-foreground'
    const arrow = current > before ? '↑' : current < before ? '↓' : '='
    return (
      <dd className="mt-1 text-xs tabular-nums text-muted-foreground">
        <span className={`font-semibold ${tone}`}>{change === null ? arrow : `${arrow} ${Math.abs(change)}%`}</span>
        {` ${tr('from', 'dari')} ${format(before)}`}
      </dd>
    )
  }

  return (
    <section aria-label={tr('Website analytics', 'Analitik website')} className={`${surfaceCardClass('standard')} p-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <BarChart3 className="size-4 shrink-0 text-primary" />
          <h2 className="text-sm font-semibold text-foreground">{tr('Website analytics', 'Analitik website')}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-1">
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
          <Popover open={pickerOpen} onOpenChange={(open) => { setDraft(undefined); setPickerOpen(open) }}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={tr('Pick dates', 'Pilih tanggal')}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${range === 'custom' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}
              >
                <CalendarDays className="size-4 shrink-0" />
                {range === 'custom' && customDates ? formatDays(customDates.from, customDates.to) : tr('Dates', 'Tanggal')}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-[min(21rem,calc(100vw-2rem))] border border-border bg-surface-popover p-3" align="end">
              <p className="mb-2 text-xs text-muted-foreground">
                {draft?.from
                  ? tr('Now tap the last day. For one day, tap the same date again.', 'Sekarang ketuk hari terakhir. Untuk satu hari, ketuk tanggal yang sama lagi.')
                  : tr('Tap the first day.', 'Ketuk hari pertama.')}
              </p>
              <Calendar
                initialFocus
                mode="range"
                className="p-0"
                numberOfMonths={1}
                defaultMonth={dayToLocalDate(range === 'custom' && customDates ? customDates.to : selectable.to)}
                fromDate={dayToLocalDate(selectable.from)}
                toDate={dayToLocalDate(selectable.to)}
                // Here past days are the ones to pick; only days without data fade.
                modifiersClassNames={{ past: '' }}
                classNames={{ day_disabled: 'text-muted-foreground opacity-30' }}
                selected={draft}
                onSelect={pickDates}
              />
            </PopoverContent>
          </Popover>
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
              { label: tr('Visitors', 'Pengunjung'), value: idr.format(totals.visitors), current: totals.visitors, before: previous?.visitors },
              { label: tr('Product views', 'Produk dilihat'), value: idr.format(totals.productViews), current: totals.productViews, before: previous?.productViews },
              { label: tr('Added to cart', 'Masuk keranjang'), value: idr.format(totals.addToCart), current: totals.addToCart, before: previous?.addToCart },
              { label: tr('WhatsApp taps', 'Klik WhatsApp'), value: idr.format(totals.whatsappClicks), current: totals.whatsappClicks, before: previous?.whatsappClicks },
              { label: tr('Website orders', 'Pesanan website'), value: idr.format(totals.orders), current: totals.orders, before: previous?.orders, hint: `Rp ${idr.format(totals.revenueIdr)}`, wide: true },
            ].map((tile) => (
              <div key={tile.label} className={`rounded-xl bg-muted/50 p-3 ${tile.wide ? 'col-span-2 sm:col-span-1' : ''}`}>
                <dt className="text-xs text-muted-foreground">{tile.label}</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums text-foreground">{tile.value}</dd>
                {tile.hint && <dd className="text-xs tabular-nums text-muted-foreground">{tile.hint}</dd>}
                {tile.before !== undefined && changeLine(tile.current, tile.before, idr.format)}
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">
            {previous
              ? `${tr('Compared with', 'Dibandingkan dengan')} ${formatDays(previous.from, previous.to)}${data.to === selectable.to ? tr(', up to the same time of day', ', sampai jam yang sama') : ''}.`
              : tr('No comparison yet: there is no complete earlier period on record.', 'Belum ada pembanding: periode sebelumnya belum tercatat lengkap.')}
          </p>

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
                  <div className={`mt-2 flex items-end ${data.daily.length > 31 ? 'gap-px' : 'gap-1'}`} role="list">
                    {data.daily.map((day) => (
                      <div
                        key={day.day}
                        role="listitem"
                        className="flex min-w-0 flex-1 flex-col items-center gap-1"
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
                  <ul className="mt-2 divide-y divide-border/60">
                    {data.sources.map((row) => <li key={row.label} className="py-2">{sourceRow(row, sourceLabel(row.label))}</li>)}
                  </ul>
                </>
              )}

              {data.campaigns.length > 0 && (
                <>
                  <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tr('Ad campaigns and ads', 'Kampanye dan iklan')}</h3>
                  <ul className="mt-2 divide-y divide-border/60">
                    {data.campaigns.map((row) => {
                      const ads = data.ads.filter((ad) => ad.campaign === row.label)
                      return (
                        <li key={row.label} className="py-2">
                          {sourceRow(row, row.label)}
                          {ads.length > 0 && (
                            <ul aria-label={`${tr('Ads in', 'Iklan di')} ${row.label}`} className="mt-2 space-y-2 border-l-2 border-border pl-3">
                              {ads.map((ad) => <li key={ad.label}>{sourceRow(ad, ad.label)}</li>)}
                            </ul>
                          )}
                        </li>
                      )
                    })}
                  </ul>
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
