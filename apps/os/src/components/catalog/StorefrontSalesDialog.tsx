/**
 * @file StorefrontSalesDialog.tsx
 * @description Owner toggles for what the website sells (Owner, 11 Des 2026):
 * the Regular and Seasonal groups (can be on together), each occasion — with a
 * "Seasonal" marker — and each arrangement type. Products are never changed;
 * switched-off ones are only hidden on the Storefront. Saved immediately.
 */
import { useEffect, useMemo, useState, type FC } from 'react'
import { useCatalogStore } from '../../store/catalogStore'
import { useBilingualCopy } from '../../i18n/bilingualCopy'
import { bootstrapSharedData } from '../../data/shared/bootstrap'
import { browserSupabaseTokenProvider } from '../../data/shared/supabaseSession'
import { createStorefrontCatalogSettingsRepository } from '../../data/shared/repositories'
import type { StorefrontCatalogSettings } from '../../data/shared/contracts'
import { Button } from '../ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog'

export interface StorefrontSalesDialogProps {
  open: boolean
  onClose: () => void
}

const toggleIn = (list: string[], value: string, on: boolean) =>
  on ? list.filter((item) => item !== value) : [...new Set([...list, value])]

const Toggle: FC<{ checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }> = ({ checked, onChange, label, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-primary' : 'bg-muted-foreground/30'}`}
  >
    <span className={`inline-block size-5 rounded-full bg-background shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
  </button>
)

export const StorefrontSalesDialog: FC<StorefrontSalesDialogProps> = ({ open, onClose }) => {
  const tr = useBilingualCopy()
  const categories = useCatalogStore((state) => state.categories)
  const arrangementTypes = useCatalogStore((state) => state.arrangementTypes)
  const products = useCatalogStore((state) => state.products)
  const shared = useMemo(() => bootstrapSharedData(browserSupabaseTokenProvider), [])
  const repository = useMemo(
    () => (shared.enabled ? createStorefrontCatalogSettingsRepository(shared.repositories.client) : null),
    [shared],
  )
  const [draft, setDraft] = useState<StorefrontCatalogSettings | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)

  useEffect(() => {
    if (!open || !repository) return
    let active = true
    setMessage(null)
    repository.get()
      .then((settings) => { if (active) setDraft(settings) })
      .catch(() => { if (active) setMessage({ text: tr('Website sales settings could not be loaded.', 'Pengaturan penjualan website tidak bisa dimuat.'), error: true }) })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, repository])

  const activeCountByOccasion = useMemo(() => {
    const counts = new Map<string, number>()
    for (const product of products) {
      if (!product.isActive) continue
      counts.set(product.category, (counts.get(product.category) ?? 0) + 1)
    }
    return counts
  }, [products])

  const activeCountByType = useMemo(() => {
    const counts = new Map<string, number>()
    for (const product of products) {
      if (!product.isActive || !product.productType) continue
      counts.set(product.productType, (counts.get(product.productType) ?? 0) + 1)
    }
    return counts
  }, [products])

  const update = (patch: Partial<StorefrontCatalogSettings>) => {
    if (!draft) return
    setDraft({ ...draft, ...patch })
    setMessage(null)
  }

  const save = async () => {
    if (!repository || !draft || busy) return
    setBusy(true)
    setMessage(null)
    try {
      setDraft(await repository.save(draft))
      setMessage({ text: tr('Saved. The website updates on the next page load.', 'Tersimpan. Website berubah saat halaman dimuat ulang.'), error: false })
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : ''
      setMessage({
        text: code.includes('NOT_AUTHORIZED')
          ? tr('You do not have access to change the catalog.', 'Anda tidak punya akses mengubah katalog.')
          : tr('Could not be saved. Try again.', 'Tidak bisa disimpan. Coba lagi.'),
        error: true,
      })
    } finally {
      setBusy(false)
    }
  }

  const seasonal = new Set(draft?.seasonalOccasionIds ?? [])
  const regularOccasions = categories.filter((category) => !seasonal.has(category.id))
  const seasonalOccasions = categories.filter((category) => seasonal.has(category.id))

  const occasionRow = (category: { id: string; name: string }, groupOn: boolean) => {
    if (!draft) return null
    const on = !draft.hiddenOccasionIds.includes(category.id)
    const isSeasonal = seasonal.has(category.id)
    const count = activeCountByOccasion.get(category.name) ?? 0
    return (
      <li key={category.id} className="flex items-center gap-3 rounded-xl border border-border px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className={`truncate text-sm font-medium ${groupOn && on ? 'text-foreground' : 'text-muted-foreground'}`}>{category.name}</p>
          <p className="text-2xs text-muted-foreground">{tr(`${count} active products`, `${count} produk aktif`)}</p>
        </div>
        <label className="flex items-center gap-1.5 text-2xs font-medium text-muted-foreground">
          <input
            type="checkbox"
            checked={isSeasonal}
            disabled={busy}
            onChange={(event) => update({ seasonalOccasionIds: toggleIn(draft.seasonalOccasionIds, category.id, !event.target.checked) })}
            className="size-4 rounded border-border"
          />
          {tr('Seasonal', 'Seasonal')}
        </label>
        <Toggle
          checked={on}
          disabled={busy}
          label={`${tr('Sell on website', 'Jual di website')}: ${category.name}`}
          onChange={(next) => update({ hiddenOccasionIds: toggleIn(draft.hiddenOccasionIds, category.id, next) })}
        />
      </li>
    )
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="max-h-[90vh] max-w-2xl gap-4 overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tr('Website sales', 'Penjualan website')}</DialogTitle>
          <DialogDescription>
            {tr(
              'Choose what the online shop sells. Products are not changed or archived — switched-off ones are only hidden on the website.',
              'Pilih apa yang dijual di toko online. Produk tidak diubah atau diarsipkan — yang dimatikan hanya disembunyikan di website.',
            )}
          </DialogDescription>
        </DialogHeader>

        {!repository && <p className="text-sm text-muted-foreground">{tr('Available when connected to the database.', 'Tersedia saat terhubung ke database.')}</p>}
        {repository && !draft && !message && <p className="text-sm text-muted-foreground">{tr('Loading…', 'Memuat…')}</p>}

        {draft && (
          <div className="space-y-5">
            <section className="grid gap-2 sm:grid-cols-2" aria-label={tr('Product groups', 'Kelompok produk')}>
              {([
                ['sellRegular', tr('Regular products', 'Produk reguler'), tr('Everyday flowers & gifts', 'Bunga & hadiah sehari-hari')],
                ['sellSeasonal', tr('Seasonal products', 'Produk seasonal'), tr('Christmas and other seasons', 'Christmas dan musim lainnya')],
              ] as const).map(([field, title, hint]) => (
                <div key={field} className="flex items-center gap-3 rounded-xl bg-surface-panel p-3 ring-1 ring-border/60">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground">{title}</p>
                    <p className="text-xs text-muted-foreground">{hint}</p>
                  </div>
                  <Toggle checked={draft[field]} disabled={busy} label={title} onChange={(next) => update({ [field]: next })} />
                </div>
              ))}
            </section>

            <section className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tr('Seasonal occasions', 'Momen seasonal')}</p>
              {seasonalOccasions.length > 0
                ? <ul className="space-y-2">{seasonalOccasions.map((category) => occasionRow(category, draft.sellSeasonal))}</ul>
                : <p className="text-xs text-muted-foreground">{tr('Tick "Seasonal" on an occasion below to make it seasonal.', 'Centang "Seasonal" pada momen di bawah untuk menjadikannya seasonal.')}</p>}
            </section>

            <section className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tr('Regular occasions', 'Momen reguler')}</p>
              <ul className="space-y-2">{regularOccasions.map((category) => occasionRow(category, draft.sellRegular))}</ul>
            </section>

            <section className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tr('Arrangement types', 'Jenis rangkaian')}</p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {arrangementTypes.map((type) => {
                  const on = !draft.hiddenArrangementTypes.some((hidden) => hidden.trim().toLowerCase() === type.trim().toLowerCase())
                  const count = activeCountByType.get(type) ?? 0
                  return (
                    <li key={type} className="flex items-center gap-3 rounded-xl border border-border px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className={`truncate text-sm font-medium ${on ? 'text-foreground' : 'text-muted-foreground'}`}>{type}</p>
                        <p className="text-2xs text-muted-foreground">{tr(`${count} active products`, `${count} produk aktif`)}</p>
                      </div>
                      <Toggle
                        checked={on}
                        disabled={busy}
                        label={`${tr('Sell on website', 'Jual di website')}: ${type}`}
                        onChange={(next) => update({
                          hiddenArrangementTypes: next
                            ? draft.hiddenArrangementTypes.filter((hidden) => hidden.trim().toLowerCase() !== type.trim().toLowerCase())
                            : [...draft.hiddenArrangementTypes, type],
                        })}
                      />
                    </li>
                  )
                })}
              </ul>
            </section>
          </div>
        )}

        {message && <p role={message.error ? 'alert' : 'status'} className={`text-xs ${message.error ? 'text-destructive' : 'text-success'}`}>{message.text}</p>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>{tr('Close', 'Tutup')}</Button>
          <Button type="button" onClick={() => void save()} disabled={!draft || busy}>
            {busy ? tr('Saving…', 'Menyimpan…') : tr('Save', 'Simpan')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
