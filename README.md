# Peta Digital Desa Muncang

Sistem Informasi Geografis (Web GIS) berbasis web untuk **Desa Muncang, Kecamatan Sodonghilir, Kabupaten Tasikmalaya, Jawa Barat**. Dibangun sebagai program kerja bidang teknologi KKN Mahasiswa Universitas Siliwangi dengan prinsip biaya operasional nol, tanpa build tool, dan siap dipublikasikan langsung melalui GitHub Pages.

## Struktur Folder

```text
peta-desa-muncang/
├── index.html                        # Halaman utama Web GIS publik (dukungan PWA)
├── kelola.html                       # Pengelola data GeoJSON (dilindungi sandi, tidak ditautkan di publik)
├── manifest.webmanifest              # Manifest aplikasi web progresif (PWA)
├── sw.js                             # Service Worker offline-first (precache shell, data & tile peta)
├── css/
│   ├── styles.css                    # Gaya responsif desktop, mobile & cetak A4/A3 kartografi
│   └── kelola.css                    # Gaya halaman pengelola data
├── js/
│   ├── config.js                     # Konfigurasi basemap (OSM/Topo/Satelit), kategori, tematik, WA & Worker URL
│   ├── app.js                        # Logika peta interaktif Leaflet, tematik, Cek Wilayah, usulan & cetak PDF
│   └── kelola.js                     # Dasbor pengelola 4-tab (Lokasi+Foto WebP, 9 Dusun, Profil & Publikasi 1-Klik)
├── vendor/
│   └── leaflet/                      # Salinan aset Leaflet 1.9.4 (lokal, tanpa CDN)
├── worker/
│   ├── index.js                      # Cloudflare Worker gratis (Rp 0, 0 auto-pause) untuk auto-publish atomik ke GitHub
│   ├── wrangler.toml                 # Konfigurasi deploy Wrangler Cloudflare Workers (tanpa secret)
│   └── README.md                     # Panduan pasang Cloudflare Worker & Fine-Grained Token (± 5 menit)
├── data/
│   ├── batas-desa-muncang.geojson    # Poligon batas administrasi desa (BIG Verifikasi Teknis 2023)
│   ├── batas-dusun-muncang.geojson   # 9 dusun (OSM 2018 selaras BIG 2023) + Kawil, RW/RT, pendidikan/kesehatan 2026 & DEM
│   ├── profil-desa-muncang.json      # Profil Desa Muncang Tahun 2026 (demografi, BUMDesa, potensi, infrastruktur, perangkat & BPD)
│   ├── jalan-muncang.geojson         # Jaringan jalan desa 21,37 km geodesik WGS84 (OSM v0.6 dipotong batas BIG 2023)
│   ├── sungai-muncang.geojson        # Aliran Sungai Ci Longgan 3,50 km geodesik WGS84 (OSM v0.6 dipotong batas BIG 2023)
│   └── lokasi-desa.geojson           # 41 titik fasilitas, sekolah, masjid, ekonomi/UMKM, wisata & infrastruktur
├── assets/
│   ├── icon-muncang.svg              # Ikon & emblem peta vektor
│   ├── icon-192.png                  # Ikon PWA 192x192
│   ├── icon-512.png                  # Ikon PWA 512x512
│   ├── icon-maskable-512.png         # Ikon PWA maskable Android 512x512
│   ├── apple-touch-icon.png          # Ikon layar utama iOS 180x180
│   ├── qr-peta-muncang.svg           # QR Code statis vektor menuju peta-muncang.vedora.my.id
│   └── foto/                         # Foto lapangan terkompresi (.webp / .jpg)
└── README.md
```

## Menjalankan Secara Lokal

Karena browser memblokir pembacaan file GeoJSON jika `index.html` dibuka langsung lewat `file://`, jalankan melalui server statis ringan di folder project:

```powershell
# Opsi 1: Node.js (npx)
npx serve .

# Opsi 2: Python
python -m http.server 8080
```

Lalu buka alamat lokal yang ditampilkan di browser (misalnya `http://localhost:8080`).

## Cara Memperbarui Data Lokasi

Semua titik lokasi disimpan di `data/lokasi-desa.geojson` dalam format GeoJSON standar (`EPSG:4326` / WGS 84). Kode website tidak perlu diubah saat menambah atau mengedit lokasi.

Untuk pengelola data (tim KKN / Operator Desa), tersedia dasbor visual terpisah pada halaman `kelola.html` (dilindungi kata sandi dan tidak ditautkan di tampilan publik) yang mencakup 4 tab: **Lokasi** (dengan kompresi foto lapangan WebP otomatis), **9 Dusun** (Kawil, RW/RT, sensus penduduk & sarana), **Profil Desa**, serta **Publikasi**.

Agar Operator Desa dapat menekan **Publikasikan ke Website** dalam 1 klik tanpa menyentuh GitHub (Rp 0/bulan, tanpa *auto-pause*), pasang Cloudflare Worker di folder `worker/` mengikuti panduan pada [worker/README.md](worker/README.md) lalu isi `adminApiUrl` pada `js/config.js`. Bila Worker belum dipasang atau sedang offline, seluruh file tetap dapat diunduh manual dari tab **Publikasi**.

### Memperbarui Data Sensus Penduduk per Dusun & Nomor WA Admin
- **Data Penduduk per Dusun:** Mode peta tematik **Penduduk** dan **Kepadatan** saat ini sudah aktif menggunakan estimasi proporsional dari 5.887 jiwa / 36 RT resmi Profil Desa 2026. Untuk menggantinya dengan sensus pasti per dusun, isi properti `penduduk` (dan `kk`) pada masing-masing dusun di `data/batas-dusun-muncang.geojson`; tampilan otomatis beralih dari label estimasi (`±`) ke angka pasti.
- **Nomor WhatsApp Pengelola:** Isi `adminWhatsapp` di `js/config.js` (format `628xxx`) agar tombol **Kirim via WhatsApp** pada fitur **Usulkan Lokasi** langsung menuju chat admin desa/tim KKN.

### Skema Atribut Setiap Titik (`properties`)

| Field | Wajib | Keterangan |
|---|---|---|
| `id` | Ya | Kode unik lokasi (contoh: `gov-01`, `umkm-04`) |
| `nama` | Ya | Nama lokasi yang ditampilkan di peta dan daftar |
| `kategori` | Ya | Salah satu dari: `pemerintahan`, `pendidikan`, `keagamaan`, `kesehatan`, `ekonomi_umkm`, `pariwisata`, `infrastruktur` |
| `subkategori` | Tidak | Jenis spesifik (contoh: `SDN`, `Masjid Jami`, `Olahan Pangan`) |
| `dusun` | Disarankan | Nama dusun/kampung lokasi |
| `alamat` | Ya | Alamat singkat atau patokan lokasi |
| `deskripsi` | Disarankan | Informasi singkat mengenai fasilitas atau produk UMKM |
| `foto` | Tidak | Path relatif foto di `assets/foto/` (contoh: `assets/foto/balai-desa.jpg`) |
| `kontak` | Tidak | Nomor telepon/WhatsApp (khususnya UMKM atau layanan publik) |
| `jam_operasional` | Tidak | Jam layanan/buka |
| `sumber` | Tidak | Asal data (contoh: `Survei Lapangan KKN UNSIL` atau `Data Referensi Kemendikdasmen`) |
| `status_data` | Disarankan | Salah satu dari: `terverifikasi_lapangan`, `publik_tercatat`, atau `estimasi_pra_kkn` |
| `tanggal_survei` | Tidak | Tanggal pendataan (`YYYY-MM-DD`) |

> **Catatan:** Pastikan urutan koordinat pada GeoJSON selalu `[bujur/longitude, lintang/latitude]`, contoh: `[108.0812, -7.4692]`. Saat mengekspor dari QGIS, pilih format **GeoJSON** dengan CRS **EPSG:4326 - WGS 84**.

## Publikasi Gratis ke GitHub Pages

1. Unggah seluruh isi folder project (kecuali `node_modules/`) ke repository GitHub.
2. Buka **Settings → Pages** pada repository.
3. Pada bagian **Build and deployment**, pilih **Deploy from a branch**, pilih branch `main` dan folder `/ (root)`, lalu klik **Save**.
4. Website akan otomatis aktif dalam beberapa menit tanpa biaya server atau API berbayar.
