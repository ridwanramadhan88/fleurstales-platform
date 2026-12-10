import { useState, type FC } from 'react'
import type { OrderTableRow } from '../../types/orders'
import type { SaveOrderShipmentResult } from '../../data/shared/contracts'
import { useBilingualCopy } from '../../i18n/bilingualCopy'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog'
import { saveOrderShipment } from '../../data/orderShipment'
import { toast } from '../../hooks/use-toast'
import { useSettingsStore } from '../../store/settingsStore'
import {
  EXPEDITION_COURIER_LABEL,
  isValidTrackingNumber,
  normalizeTrackingNumber,
} from '../../domain/orderShipmentDomain'

interface Props {
  order: OrderTableRow
  open: boolean
  mode: 'start' | 'edit'
  onClose: () => void
  onSaved: (result: SaveOrderShipmentResult) => void
}

const fieldClass = 'h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20'

/** Kemas & kirim: JNE/J&T courier, resi and the real cost paid at the agent. */
export const OrderExpeditionShipmentDialog: FC<Props> = ({ order, open, mode, onClose, onSaved }) => {
  const copy = useBilingualCopy()
  const hasCourierAccount = useSettingsStore((state) =>
    Boolean(state.branches.find((branch) => branch.id === order.branch)?.courierPaymentAccountId))
  const [courier, setCourier] = useState<'jne_reg' | 'jnt_ez'>(order.shippingCourier ?? 'jne_reg')
  const [resi, setResi] = useState(order.shippingTrackingNumber ?? '')
  const [cost, setCost] = useState(order.deliveryActualCostIdr ? String(order.deliveryActualCostIdr) : '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSave = async () => {
    const amount = Number(cost.replace(/\D/g, ''))
    if (!isValidTrackingNumber(resi)) { setError(copy('Enter the resi (6–40 letters or digits).', 'Isi nomor resi (6–40 huruf atau angka).')); return }
    if (!cost.trim() || !Number.isFinite(amount) || amount < 0) { setError(copy('Enter the real shipping cost.', 'Isi ongkos kirim asli.')); return }
    setSaving(true)
    setError(null)
    try {
      const result = await saveOrderShipment(order, {
        provider: 'expedition',
        courier,
        trackingNumber: normalizeTrackingNumber(resi),
        actualCostIdr: amount,
      })
      if (!result.financeRecorded && amount > 0) {
        toast({
          title: copy('Shipment saved, cost not booked', 'Pengiriman tersimpan, ongkos belum dicatat'),
          description: result.financeReason === 'COURIER_PAYMENT_ACCOUNT_REQUIRED'
            ? copy('Set the courier payment account in Settings → Branches, then save the shipment again.', 'Atur "Akun bayar kurir" di Pengaturan cabang, lalu simpan pengiriman lagi.')
            : copy('The Finance expense could not be recorded.', 'Pengeluaran di Keuangan belum bisa dicatat.'),
        })
      } else {
        toast({ title: copy('Shipment saved', 'Pengiriman disimpan') })
      }
      onSaved(result)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : ''
      setError(message.includes('REVISION_CONFLICT')
        ? copy('This order just changed. Close and open it again.', 'Pesanan baru saja berubah. Tutup lalu buka lagi.')
        : message.includes('FINANCE_PERIOD_CLOSED')
          ? copy('This month in Finance is closed, so the cost cannot be booked.', 'Bulan ini di Keuangan sudah ditutup, ongkos tidak bisa dicatat.')
          : message.includes('ORDER_SHIPMENT_LOCKED')
            ? copy('This order can no longer be changed.', 'Pesanan ini tidak bisa diubah lagi.')
            : message.includes('EXPEDITION_TRACKING_NUMBER_INVALID')
              ? copy('The resi is not valid.', 'Nomor resi tidak valid.')
              : copy('Could not save. Try again.', 'Gagal menyimpan. Coba lagi.'))
    } finally {
      setSaving(false)
    }
  }

  const choice = (value: 'jne_reg' | 'jnt_ez') => (
    <button
      type="button"
      onClick={() => setCourier(value)}
      aria-pressed={courier === value}
      className={`h-11 flex-1 rounded-xl border text-sm font-medium transition ${courier === value ? 'border-primary bg-primary/10 text-primary' : 'border-border text-foreground/80 hover:bg-muted'}`}
    >
      {EXPEDITION_COURIER_LABEL[value]}
    </button>
  )

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose() }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === 'start' ? copy('Pack & ship', 'Kemas & kirim') : copy('Shipment', 'Pengiriman')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            {copy('Customer chose', 'Pelanggan memilih')}:{' '}
            <span className="font-semibold text-foreground">{order.shippingCourier ? EXPEDITION_COURIER_LABEL[order.shippingCourier] : '-'}</span>
            {' · '}
            {copy('Fee charged', 'Ongkir ditagih')}: <span className="font-semibold text-foreground">Rp {(order.deliveryFeeIdr ?? 0).toLocaleString('id-ID')}</span>
            {order.shippingWeightG ? <> · {Math.max(1, Math.round(order.shippingWeightG / 1000))} kg</> : null}
          </p>
          <p className="rounded-lg bg-muted px-3 py-2 text-xs">
            <span className="font-semibold">{order.recipientName}</span>{order.recipientPhone ? ` · ${order.recipientPhone}` : ''}
            <br />
            {order.deliveryAddress}
          </p>
          <div className="flex gap-2">
            {choice('jne_reg')}
            {choice('jnt_ez')}
          </div>
          <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
            {copy('Resi (tracking number)', 'Nomor resi')}
            <input value={resi} onChange={(event) => setResi(event.target.value)} autoCapitalize="characters" className={fieldClass} />
          </label>
          <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
            {copy('Real shipping cost (IDR)', 'Ongkos kirim asli (Rp)')}
            <input value={cost} onChange={(event) => setCost(event.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" className={fieldClass} />
          </label>
          {!hasCourierAccount && (
            <p className="rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">
              {copy('No courier payment account is set for this branch, so the cost will not be booked in Finance yet.', 'Akun bayar kurir cabang ini belum diatur, jadi ongkos belum akan dicatat di Keuangan.')}
            </p>
          )}
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <button type="button" onClick={onClose} disabled={saving} className="h-11 rounded-xl border border-border px-4 text-sm font-medium">
            {copy('Cancel', 'Batal')}
          </button>
          <button type="button" onClick={() => { void handleSave() }} disabled={saving} className="h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">
            {saving ? copy('Saving…', 'Menyimpan…') : copy('Save shipment', 'Simpan pengiriman')}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
