# Hachinet NOC — Monitoring & Manajemen RT/RW Net

Aplikasi manajemen dan monitoring RT/RW Net berbasis **React + Vite + Express + TypeScript** untuk pemantauan Router MikroTik, OLT EPON/GPON, ODC/ODP FTTH, pelanggan PPPoE, voucher hotspot, tagihan & WA Gateway, serta tiket gangguan.

## Fitur Utama

- **Ringkasan NOC & Real-Time Live**: Streaming telemetri langsung (SSE), trafik bandwidth live, grafik donat status pelanggan (Aktif / Offline / Isolir), dan peringatan redaman optik.
- **Registrasi & Aktivasi**: Formulir pendaftaran calon pelanggan dengan pengambilan titik koordinat GPS langsung, serta menu **Aktivasi & Lihat SN OLT** otomatis untuk SN yang terdeteksi dan belum teraktivasi.
- **Pelanggan PPPoE & Kontrol ONT**: View Pelanggan lengkap, reboot ONT, ganti modem, unconfig/reconfig, sandi acak PPPoE MikroTik, diagnostik optik/port ONT, serta akses **Console Modem** langsung dari IP modem.
- **Topologi & ODP**: Hierarki `RouterOS (MikroTik) -> ODC -> ODP -> Pelanggan` dengan data pelanggan tertanam di dalam setiap ODP, filter jalur aktif/loss, dan trace jalur.
- **Router & OLT EPON/GPON**: Monitoring MikroTik, OLT EPON/GPON real-time, Auto-Find ONU baru, serta uji Ping & Port Probe.
- **VPN & Sinkron Otomatis MikroTik**: Pengaturan koneksi VPN dan sinkronisasi otomatis ke MikroTik.
- **Tagihan, Keuangan & WA Gateway**: Pembayaran invoice, auto buka isolir, pengeluaran operasional, WA Gateway (Fonnte, Wablas, Baileys, Whacenter), dan blast tagihan WA.
- **Manajemen Akun & Developer**: Aktivasi akun Developer pertama saat boot, kelola akun Admin/Teknisi/Billing/Operator, dan ganti nama & password akun.

## Deploy ke GitHub

1. Jika menggunakan **Google AI Studio**, klik ikon **GitHub** di pojok kanan atas untuk menghubungkan akun GitHub Anda dan menyimpan repositori langsung.
2. Atau unduh kode proyek (Download ZIP), ekstrak di komputer Anda, lalu jalankan:

```bash
git init
git add .
git commit -m "Initial commit Hachinet NOC"
git branch -M main
git remote add origin https://github.com/USERNAME_ANDA/hachinet-noc.git
git push -u origin main
```

## Menjalankan di VPS / Server Lokal

Persyaratan: **Node.js 20+** dan **npm**.

```bash
git clone https://github.com/USERNAME_ANDA/hachinet-noc.git
cd hachinet-noc
npm install
npm run build
npm start
```

Server berjalan secara default di port `3000`. Untuk berjalan terus-menerus di VPS, gunakan PM2:

```bash
npm install -g pm2
pm2 start "npm start" --name hachinet-noc
pm2 save
```
