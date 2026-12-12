import { describe, expect, it } from 'vitest'
import { translateUiText } from './translateUiText'

describe('natural Indonesian UI copy', () => {
  it('translates common actions into concise Indonesian', () => {
    expect(translateUiText('Save', 'id')).toBe('Simpan')
    expect(translateUiText('Save changes', 'id')).toBe('Simpan perubahan')
    expect(translateUiText('Edit', 'id')).toBe('Ubah')
    expect(translateUiText('Create pending entry', 'id')).toBe('Buat entri yang menunggu verifikasi')
  })

  it('translates operational workflow states consistently', () => {
    expect(translateUiText('Confirmed', 'id')).toBe('Dikonfirmasi')
    expect(translateUiText('Rejected', 'id')).toBe('Ditolak')
    expect(translateUiText('Not assigned', 'id')).toBe('Belum ditugaskan')
    expect(translateUiText('Processing', 'id')).toBe('Diproses')
  })

  it('uses Indonesian business terminology instead of mixed English labels', () => {
    expect(translateUiText('Dashboard', 'id')).toBe('Ringkasan')
    expect(translateUiText('Orders', 'id')).toBe('Pesanan')
    expect(translateUiText('Finance', 'id')).toBe('Keuangan')
    expect(translateUiText('Revenue', 'id')).toBe('Pendapatan')
    expect(translateUiText('Payroll', 'id')).toBe('Penggajian')
    expect(translateUiText('Inventory', 'id')).toBe('Inventaris')
    expect(translateUiText('Customer', 'id')).toBe('Pelanggan')
    expect(translateUiText('Branch', 'id')).toBe('Cabang')
  })

  it('uses natural Indonesian instead of mixed-language sentences', () => {
    expect(translateUiText('Waiting for Finance confirmation.', 'id')).toBe('Menunggu konfirmasi dari tim Keuangan.')
    expect(translateUiText('Inventory is disabled.', 'id')).toBe('Fitur stok nonaktif.')
    expect(translateUiText('Finance rejected this order.', 'id')).toBe('Pesanan ini ditolak oleh tim Keuangan.')
    expect(translateUiText('Pilih Branch sebelum Create Order.', 'id')).toBe('Pilih cabang untuk membuat pesanan.')
    expect(translateUiText('Order di-Reject Finance.', 'id')).toBe('Pesanan ditolak oleh tim Keuangan.')
  })

  it('polishes legacy-only copy through the canonical source', () => {
    expect(translateUiText('Employee warning review', 'id')).toBe('Peninjauan peringatan karyawan')
    expect(translateUiText('Delivery late', 'id')).toBe('Pengiriman terlambat')
    expect(translateUiText('Create a new staff account.', 'id')).toBe('Buat akun staf baru.')
    expect(translateUiText('Base salary is set per employee.', 'id')).toBe('Gaji pokok diatur per staf.')
    expect(translateUiText('Ready proposed. Waiting for Admin confirmation.', 'id')).toBe(
      'Status Siap telah diajukan. Menunggu konfirmasi Admin.',
    )
  })

  it('uses the reviewed source only as a polished lowest-priority fallback', () => {
    expect(translateUiText('Branch vs Branch', 'id')).toBe('Cabang vs cabang')
    expect(translateUiText('Period vs Previous Period', 'id')).toBe('Periode vs periode sebelumnya')
    expect(translateUiText('Revenue vs Expense', 'id')).toBe('Pendapatan vs pengeluaran')
    expect(translateUiText('Single view', 'id')).toBe('Tampilan tunggal')
  })

  it('translates dynamic operational copy without legacy English terms', () => {
    expect(translateUiText('Showing 3 of 8', 'id')).toBe('Menampilkan 3 dari 8')
    expect(translateUiText('4 results', 'id')).toBe('4 hasil')
    expect(translateUiText('2 to review', 'id')).toBe('2 perlu ditinjau')
    expect(translateUiText('1 item · 1 line', 'id')).toBe('1 item · 1 baris')
    expect(translateUiText('Review Attendance', 'id')).toBe('Tinjau Kehadiran')
    expect(translateUiText('Branch: Kedamaian', 'id')).toBe('Cabang: Kedamaian')
  })

  it('covers customer storefront and order tracking copy', () => {
    expect(translateUiText('You’ll get', 'id')).toBe('Kamu akan dapat')
    expect(translateUiText('All Flowers', 'id')).toBe('Semua Bunga')
    expect(translateUiText('Track your Fleurstales order', 'id')).toBe('Lacak pesanan Fleurstales Anda')
    expect(translateUiText('Customer & fulfillment', 'id')).toBe('Pelanggan & pemenuhan')
    expect(translateUiText('Open cart, 3 items', 'id')).toBe('Buka keranjang, 3 item')
  })

  it('preserves text-node boundary whitespace around translated copy', () => {
    expect(translateUiText('Save ', 'id')).toBe('Simpan ')
    expect(translateUiText(' Save changes', 'id')).toBe(' Simpan perubahan')
    expect(translateUiText('\tConfirmed\n', 'id')).toBe('\tDikonfirmasi\n')
    expect(`${translateUiText('Save ', 'id')}2026-09-03`).toBe('Simpan 2026-09-03')
    expect(translateUiText('   ', 'id')).toBe('   ')
  })

  it('translates staff-facing role names while preserving technical identifiers', () => {
    expect(translateUiText('Owner', 'id')).toBe('Pemilik')
    expect(translateUiText('Admin', 'id')).toBe('Admin')
    expect(translateUiText('HR', 'id')).toBe('SDM')
    expect(translateUiText('Florist', 'id')).toBe('Perangkai Bunga')
    expect(translateUiText('WhatsApp', 'id')).toBe('WhatsApp')
    expect(translateUiText('SKU', 'id')).toBe('SKU')
    expect(translateUiText('PDF', 'id')).toBe('PDF')
    expect(translateUiText('CSV', 'id')).toBe('CSV')
  })

  it('translates V2 audit batch 1 EXACT findings with the current contract', () => {
    expect(translateUiText('Future', 'id')).toBe('Mendatang')
    expect(translateUiText('Custom', 'id')).toBe('Kustom')
    expect(translateUiText('All', 'id')).toBe('Semua')
    expect(translateUiText('Assign Florists', 'id')).toBe('Tugaskan perangkai bunga')
    expect(translateUiText('Return to HR', 'id')).toBe('Kembalikan ke SDM')
    expect(translateUiText('Finance modules', 'id')).toBe('Modul Keuangan')
    expect(translateUiText('Customer reviews', 'id')).toBe('Ulasan pelanggan')
    expect(translateUiText('Review order', 'id')).toBe('Tinjau Pesanan')
    expect(translateUiText('Refund queue', 'id')).toBe('Antrean pengembalian dana')
    expect(translateUiText('Needs confirmation', 'id')).toBe('Perlu konfirmasi')
  })

  it('translates dashboard compare-period patterns', () => {
    expect(translateUiText('Revenue (confirmed) · Last 7 days', 'id')).toBe(
      'Pendapatan terkonfirmasi · Last 7 days',
    )
    expect(translateUiText('Revenue est. · Last 7 days', 'id')).toBe('Estimasi pendapatan · Last 7 days')
    expect(translateUiText('Orders confirmed · Last 7 days', 'id')).toBe('Pesanan terkonfirmasi · Last 7 days')
  })

  it('translates payroll modal titles while preserving staff names', () => {
    expect(translateUiText('Dewi payroll', 'id')).toBe('Penggajian Dewi')
    expect(translateUiText('Adjust Dewi', 'id')).toBe('Sesuaikan Dewi')
    expect(translateUiText('Resolve Dewi', 'id')).toBe('Selesaikan Dewi')
    expect(translateUiText('Final payroll', 'id')).toBe('Penggajian final')
  })

  it('translates refund and search dynamics while preserving business data', () => {
    expect(translateUiText('KDM-2026-0001 is now recorded as refunded.', 'id')).toBe(
      'KDM-2026-0001 kini tercatat sebagai dana dikembalikan.',
    )
    expect(translateUiText('KDM-2026-0001 returned to Paid.', 'id')).toBe('KDM-2026-0001 kembali ke Lunas.')
    expect(translateUiText('No customers match "Budi".', 'id')).toBe(
      'Tidak ada pelanggan yang cocok dengan "Budi".',
    )
  })

  it('translates refactored single-node dynamics while preserving variables', () => {
    expect(translateUiText('Showing 3 of 8 active orders.', 'id')).toBe('Menampilkan 3 dari 8 pesanan aktif.')
    expect(translateUiText('Showing 1 of 1 active order.', 'id')).toBe('Menampilkan 1 dari 1 pesanan aktif.')
    expect(translateUiText('2 decisions waiting for you.', 'id')).toBe('2 keputusan menunggu Anda.')
    expect(translateUiText('Availability for Today · 19:00', 'id')).toBe('Ketersediaan untuk Hari ini · 19:00')
    expect(translateUiText('3 recommended · 5 active', 'id')).toBe('3 direkomendasikan · 5 aktif')
    expect(translateUiText('Approved points and estimated bonus for 2026-09.', 'id')).toBe(
      'Poin disetujui dan estimasi bonus untuk 2026-09.',
    )
    expect(translateUiText('Your shift ends at 18:00. Capture a new selfie to check out.', 'id')).toBe(
      'Shift berakhir 18:00. Ambil selfie baru untuk absen pulang.',
    )
    expect(translateUiText('After payment is confirmed, Process Order becomes available.', 'id')).toBe(
      'Setelah pembayaran dikonfirmasi, Process Order tersedia.',
    )
    expect(translateUiText('+5 points · order_reward', 'id')).toBe('+5 poin · order_reward')
    expect(translateUiText('HR reason: approved by manager on call', 'id')).toBe('Alasan SDM: approved by manager on call')
    expect(translateUiText('Value score 87/100', 'id')).toBe('Skor nilai 87/100')
    expect(translateUiText('Check-in 09:05', 'id')).toBe('Absen masuk 09:05')
    expect(translateUiText('Check-out 18:00', 'id')).toBe('Absen pulang 18:00')
    expect(translateUiText('Accepted within 100 m of this pin.', 'id')).toBe(
      'Dalam radius 100 m dari pin ini.',
    )
  })

  it('translates declarative-confirmation dialog copy while preserving business data', () => {
    expect(translateUiText('Remove type', 'id')).toBe('Hapus jenis')
    expect(translateUiText('Remove occasion', 'id')).toBe('Hapus momen')
    expect(translateUiText('Delete voucher?', 'id')).toBe('Hapus voucher?')
    expect(translateUiText('Delete stock items?', 'id')).toBe('Hapus item stok?')
    expect(translateUiText('Cancel order for Budi? This can be undone from the toast immediately after.', 'id')).toBe(
      'Batalkan pesanan Budi? Ini dapat diurungkan dari toast segera setelahnya.',
    )
    expect(translateUiText('Remove “Anniversary”?', 'id')).toBe('Hapus “Anniversary”?')
    expect(translateUiText('No active products use this occasion.', 'id')).toBe(
      'Tidak ada produk aktif yang memakai momen ini.',
    )
    expect(
      translateUiText(
        'No active products use this occasion. 2 inactive products will have this occasion removed. 1 whose main occasion is removed will move to Uncategorized.',
        'id',
      ),
    ).toBe(
      'Tidak ada produk aktif yang memakai momen ini. 2 produk nonaktif ikut kehilangan momen ini. 1 di antaranya pindah ke Tanpa kategori.',
    )
    expect(translateUiText('Delete voucher "BDAY20"? This cannot be undone.', 'id')).toBe(
      'Hapus voucher "BDAY20"? Ini tidak dapat dibatalkan.',
    )
    expect(translateUiText('Removed occasion “Anniversary”.', 'id')).toBe('Momen “Anniversary” dihapus.')
    expect(translateUiText('Delete 3 products? This cannot be undone.', 'id')).toBe(
      'Hapus 3 produk? Ini tidak dapat dibatalkan.',
    )
    expect(translateUiText('Delete 2 items? This cannot be undone.', 'id')).toBe(
      'Hapus 2 item? Ini tidak dapat dibatalkan.',
    )
  })

  it('translates batch-3 screenshot findings with the current contract', () => {
    expect(translateUiText('Manage business, people, and operational defaults.', 'id')).toBe(
      'Kelola setelan bisnis, staf, dan operasional.',
    )
    expect(translateUiText('Business health and key actions.', 'id')).toBe(
      'Kesehatan bisnis dan aksi penting.',
    )
    expect(
      translateUiText('Branches, customers, payment method, and order sources', 'id'),
    ).toBe('Cabang, pelanggan, metode pembayaran, dan sumber pesanan')
    expect(translateUiText('Customer Review', 'id')).toBe('Ulasan Pelanggan')
    expect(translateUiText('VIP rules', 'id')).toBe('Aturan VIP')
    expect(translateUiText('Needs attention', 'id')).toBe('Perlu perhatian')
    expect(translateUiText('Search employees by name, phone, role, or ID…', 'id')).toBe(
      'Cari karyawan berdasarkan nama, telepon, peran, atau ID…',
    )
    expect(translateUiText('Approved', 'id')).toBe('Disetujui')
    expect(translateUiText('Branch split', 'id')).toBe('Pecahan cabang')
    expect(translateUiText('Open', 'id')).toBe('Terbuka')
    expect(translateUiText('all', 'id')).toBe('Semua')
    expect(translateUiText('active', 'id')).toBe('Aktif')
    expect(translateUiText('inactive', 'id')).toBe('Nonaktif')
    expect(translateUiText('all branches', 'id')).toBe('semua cabang')
  })

  it('translates composed count/date helpers while preserving business data', () => {
    expect(translateUiText('5 orders', 'id')).toBe('5 pesanan')
    expect(translateUiText('Rp 1165000 lifetime', 'id')).toBe('Total Rp 1165000')
    expect(translateUiText('· Last Mar 2026', 'id')).toBe('· Terakhir Mar 2026')
    expect(translateUiText('· Score 45', 'id')).toBe('· Skor 45')
    expect(translateUiText('0852 · Since Mar 2026', 'id')).toBe('0852 · Sejak Mar 2026')
    expect(translateUiText('+2 vs yesterday', 'id')).toBe('+2 vs kemarin.')
    expect(translateUiText('3 open problems', 'id')).toBe('3 masalah terbuka')
    expect(translateUiText('29 Aug – 11 Sep · Finance confirmed', 'id')).toBe(
      '29 Aug – 11 Sep · Dikonfirmasi Keuangan',
    )
    expect(translateUiText('29 Aug – 11 Sep · Confirmed + Rp 1000 pending', 'id')).toBe(
      '29 Aug – 11 Sep · Terkonfirmasi + Rp 1000 tertunda',
    )
    expect(translateUiText('29 Aug – 11 Sep · confirmed orders', 'id')).toBe(
      '29 Aug – 11 Sep · pesanan terkonfirmasi',
    )
    expect(translateUiText('29 Aug – 11 Sep · per confirmed order', 'id')).toBe(
      '29 Aug – 11 Sep · per pesanan terkonfirmasi',
    )
  })

  it('covers the pre-release catalog and order copy audit', () => {
    expect(translateUiText('Choose a product from catalog', 'id')).toBe('Pilih produk dari katalog')
    expect(translateUiText('Select product', 'id')).toBe('Pilih produk')
    expect(translateUiText('Order items', 'id')).toBe('Item pesanan')
    expect(translateUiText('Add product', 'id')).toBe('Tambah produk')
    expect(translateUiText('Manage occasions', 'id')).toBe('Kelola momen')
    expect(translateUiText('172 products', 'id')).toBe('172 produk')
    expect(translateUiText('No products found', 'id')).toBe('Produk tidak ditemukan')
    expect(translateUiText('No products match this collection. Try a different category or type.', 'id')).toBe('Tidak ada produk yang cocok dengan koleksi ini. Coba kategori atau jenis lain.')
    expect(translateUiText('Primary navigation', 'id')).toBe('Navigasi utama')
    expect(translateUiText('Select branch first', 'id')).toBe('Pilih cabang terlebih dahulu')
    expect(translateUiText('New order unavailable', 'id')).toBe('Pesanan baru tidak tersedia')
    expect(translateUiText('Choose a branch to create an order', 'id')).toBe('Pilih cabang untuk membuat pesanan')
    expect(translateUiText('orders waiting for reconciliation', 'id')).toBe('pesanan menunggu rekonsiliasi')
    expect(translateUiText('Open reconciliation', 'id')).toBe('Buka rekonsiliasi')
    expect(translateUiText('No active branch assignment was found for your shift.', 'id')).toBe('Belum ada cabang untuk sif Anda. Minta SDM atau Pemilik memperbarui jadwal.')
    expect(translateUiText('Today · 14:00', 'id')).toBe('Hari ini · 14:00')
    expect(translateUiText('Tomorrow · 09:00', 'id')).toBe('Besok · 09:00')
    expect(translateUiText('03 Oct', 'id')).toBe('3 Okt')
    expect(translateUiText('Delivery · 21 Sep · 10:00', 'id')).toBe('Pengiriman · 21 Sep · 10:00')
    expect(translateUiText('Availability for Today · 14:00', 'id')).toBe('Ketersediaan untuk Hari ini · 14:00')
    expect(translateUiText('Process Order', 'id')).toBe('Proses Pesanan')
    expect(translateUiText('Review & confirm', 'id')).toBe('Tinjau & konfirmasi')
    expect(translateUiText('Pickup · Tomorrow · 08:30', 'id')).toBe('Pengambilan · Besok · 08:30')
    expect(translateUiText('Message customer', 'id')).toBe('Kirim pesan ke pelanggan')
    expect(translateUiText('Private payment proof · max 300 KB after compression.', 'id')).toBe('Bukti pembayaran privat · maks 300 KB setelah dikompres.')
    expect(translateUiText('4:5 crop · max 100 KB after compression', 'id')).toBe('Potongan 4:5 · maks 100 KB setelah dikompres')
    expect(translateUiText('After payment is confirmed, the order can go into production.', 'id')).toBe('Setelah pembayaran dikonfirmasi, pesanan bisa masuk produksi.')
    expect(translateUiText('Agus is not scheduled at this branch and order time. OFF on this date.', 'id')).toBe('Agus tidak terjadwal di cabang dan waktu pesanan ini. Libur pada tanggal ini.')
    expect(translateUiText('Search order #, customer, phone…', 'id')).toBe('Cari nomor pesanan, pelanggan, telepon…')
    expect(translateUiText('Search orders…', 'id')).toBe('Cari pesanan…')
    expect(translateUiText('New order', 'id')).toBe('Pesanan baru')
    expect(translateUiText('Save draft', 'id')).toBe('Simpan draf')
    expect(translateUiText('Review order', 'id')).toBe('Tinjau Pesanan')
    expect(translateUiText('Confirm & create', 'id')).toBe('Konfirmasi & buat')
    expect(translateUiText('Customer name is required.', 'id')).toBe('Nama pelanggan wajib diisi.')
    expect(translateUiText('Complete 2 highlighted fields before review.', 'id')).toBe('Lengkapi 2 kolom yang ditandai sebelum meninjau pesanan.')
    expect(translateUiText('Review order · Rp 350.000', 'id')).toBe('Tinjau Pesanan · Rp 350.000')
  })

  it('returns original English when selected', () => {
    expect(translateUiText('Inventory is disabled.', 'en')).toBe('Inventory is disabled.')
    expect(translateUiText('Track your Fleurstales order', 'en')).toBe('Track your Fleurstales order')
  })
  it('covers previously untranslated operational copy (bulk audit Sep 2026)', () => {
    expect(translateUiText('Track workload, drafts, and orders that need attention.', 'id')).toBe(
      'Pantau beban kerja, draf, dan pesanan yang perlu perhatian.',
    )
    expect(translateUiText('Copy, adjust, validate, and publish weekly branch assignments.', 'id')).toBe(
      'Salin, sesuaikan, validasi, dan terbitkan penugasan cabang mingguan.',
    )
    expect(translateUiText('No check-in was recorded after the scheduled start time.', 'id')).toBe(
      'Tidak ada absen masuk yang tercatat setelah jam mulai yang dijadwalkan.',
    )
    expect(translateUiText('Employee checked in on a scheduled day off.', 'id')).toBe(
      'Karyawan absen masuk pada hari libur terjadwal.',
    )
    expect(translateUiText('Confirm PAID', 'id')).toBe('Konfirmasi Lunas')
    expect(translateUiText('Review note \u00b7 Optional', 'id')).toBe('Catatan tinjauan \u00b7 Opsional')
    expect(translateUiText('All paid orders', 'id')).toBe('Semua pesanan lunas')
    expect(translateUiText('Good morning', 'id')).toBe('Selamat pagi')
    expect(translateUiText('Assign & start', 'id')).toBe('Tugaskan & mulai')
    expect(translateUiText('5 staff payroll(s) will be included after generation.', 'id')).toBe(
      '5 penggajian staf akan disertakan setelah pembuatan.',
    )
    expect(translateUiText('Private Finance evidence \u00b7 max 300 KB after compression.', 'id')).toBe(
      'Bukti privat Keuangan \u00b7 maks. 300 KB setelah kompresi.',
    )
  })
})

describe('admin audit copy (2026-10-18)', () => {
  it.each([
    ['Review & next-order promo', 'Ulasan & promo pesanan berikutnya'],
    ['Discount (%)', 'Diskon (%)'],
    ['Minimum order (IDR)', 'Minimum pesanan (Rp)'],
    ['Save settings', 'Simpan pengaturan'],
    ['Current minimum: Rp 300.000', 'Minimum saat ini: Rp 300.000'],
    ['Use 07:00', 'Pakai 07:00'],
    ['No payment has been recorded yet.', 'Belum ada pembayaran yang tercatat.'],
    ['Your Fleurstales access settings were updated.', 'Pengaturan akses Fleurstales Anda telah diperbarui.'],
    ['Access settings updated', 'Pengaturan akses diperbarui'],
    ['2 completed orders', '2 pesanan selesai'],
    ['Choose a different photo', 'Pilih foto lain'],
    ['Order not saved', 'Pesanan tidak tersimpan'],
    ['orders moved to Processing', 'pesanan pindah ke Diproses'],
    ['KDM-2026-0007 verified', 'KDM-2026-0007 terverifikasi'],
    ['Paid from account', 'Dibayar dari akun'],
    ['Select account', 'Pilih akun'],
    ['FINANCE_GENERAL_ORDERS_READ_ONLY', 'Keuangan hanya dapat mengubah pembayaran dan pengembalian dana pesanan ini.'],
    ['KDM-2026-0001 was refunded from the selected account.', 'Dana KDM-2026-0001 sudah dikembalikan dari akun yang dipilih.'],
    ["Cancel order for Dita? The paid amount moves to Finance's refund queue; Finance returns the money and records it.", 'Batalkan pesanan Dita? Nominal yang sudah dibayar masuk ke antrean pengembalian dana Keuangan; Keuangan mengembalikan uangnya dan mencatatnya.'],
    ['Order cancelled after payment.', 'Pesanan dibatalkan setelah dibayar.'],
    ['No orders match this filter yet.', 'Belum ada pesanan yang cocok dengan filter ini.'],
    ['Order payment', 'Pembayaran pesanan'],
    ['Order refund', 'Pengembalian dana pesanan'],
    ['Full payment verified before production start', 'Pembayaran penuh dikonfirmasi sebelum produksi dimulai'],
    ['Request or resend the completed-order review link.', 'Minta atau kirim ulang tautan ulasan pesanan selesai.'],
    ['No review submitted for this order.', 'Belum ada ulasan untuk pesanan ini.'],
    ['The link opens the completed tracking page and review form', 'Tautan membuka halaman pelacakan pesanan selesai dan formulir ulasan.'],
    ['Available 07:00–16:00', 'Tersedia 07:00–16:00'],
    ['Order KDM-2026-0001 details', 'Detail pesanan KDM-2026-0001'],
    ['SESSION_REQUIRED', 'Sesi Anda sudah berakhir. Muat ulang halaman lalu masuk kembali.'],
    ['No payments to reconcile yet', 'Belum ada pembayaran untuk direkonsiliasi'],
    ['3 unassigned', '3 belum ditugaskan'],
    ['2 visits', '2 kunjungan'],
    ['4 work · 3 OFF', '4 masuk · 3 OFF'],
    ['Missing: Email pemulihan', 'Belum lengkap: Email pemulihan'],
    ['Inactive · separation date not recorded (legacy)', 'Nonaktif · tanggal berhenti belum tercatat (data lama)'],
    ['Remove permanently', 'Hapus permanen'],
    ['Review one employee area at a time.', 'Tinjau satu bagian karyawan dalam satu waktu.'],
    ['Zizi joined or left during this period. Confirm salary treatment before Finance review.', 'Zizi masuk atau keluar pada periode ini. Konfirmasi perlakuan gaji sebelum ditinjau Keuangan.'],
    ['Week of 2026-09-07 · View your assignment', 'Minggu 2026-09-07 · Lihat tugas Anda'],
  ])('translates %s', (source, expected) => {
    expect(translateUiText(source, 'id')).toBe(expected)
  })

  it('translates Christmas order messages with the new order numbers', () => {
    expect(translateUiText('KDM-26-12-11-001 moved to Delivered', 'id')).toBe('KDM-26-12-11-001 dipindahkan ke Terkirim')
    expect(translateUiText('READY_STOCK_BRANCH_ONLY', 'id')).toBe('Produk Christmas (stok siap) hanya tersedia di cabang Kedamaian.')
    expect(translateUiText('PRODUCT_OUT_OF_STOCK:Wine Box', 'id')).toBe('Stok Wine Box tidak cukup untuk jumlah ini.')
  })
})
