# Peta Digital Desa Muncang

Sistem Informasi Geografis (Web GIS) berbasis web untuk **Desa Muncang, Kecamatan Sodonghilir, Kabupaten Tasikmalaya, Jawa Barat**. Dibangun sebagai program kerja bidang teknologi KKN Mahasiswa Universitas Siliwangi dengan prinsip biaya operasional nol, tanpa build tool, dan siap dipublikasikan langsung melalui GitHub Pages.

## Struktur Folder

```text
peta-desa-muncang/
├── index.html                        # Halaman utama aplikasi Web GIS
├── css/
│   └── styles.css                    # Gaya responsif desktop & smartphone
├── js/
│   ├── config.js                     # Konfigurasi basemap, 7 kategori & ikon
│   └── app.js                        # Logika peta interaktif Leaflet
├── vendor/
│   └── leaflet/                      # Salinan aset Leaflet 1.9.4 (lokal, tanpa CDN)
├── data/
│   ├── batas-desa-muncang.geojson    # Poligon batas administrasi desa (BIG, indikatif)
│   └── lokasi-desa.geojson           # Titik lokasi fasilitas, UMKM, wisata, dll.
├── assets/
│   └── foto/                         # Foto lapangan terkompresi (.jpg / .webp)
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

Untuk pengelola data (tim KKN / perangkat desa), tersedia alat bantu visual terpisah pada halaman `kelola.html` (tidak ditautkan di tampilan publik). Perubahan baru akan tampil di website setelah file `data/lokasi-desa.geojson` hasil ekspor diunggah ke repository GitHub oleh pemegang akses.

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
