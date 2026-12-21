# Backend Publikasi Otomatis — Cloudflare Worker (Rp 0/bulan)

Folder ini berisi Cloudflare Worker ringan tanpa dependensi (`worker/index.js`) agar halaman admin `kelola.html` dapat langsung menyimpan perubahan data lokasi, profil 9 dusun, profil desa, dan foto lapangan ke repository GitHub dalam **1 klik** — tanpa database yang tidur (*auto-pause*) dan tetap 100% gratis.

## Keamanan yang Sudah Diterapkan
- **Token GitHub tidak pernah ada di browser:** tersimpan terenkripsi sebagai Cloudflare Worker Secret.
- **Hanya 3 file data + foto lapangan yang boleh ditulis:**
  - `data/lokasi-desa.geojson`
  - `data/batas-dusun-muncang.geojson` (divalidasi tetap tepat 9 dusun)
  - `data/profil-desa-muncang.json`
  - `assets/foto/<slug>.(webp|jpg|jpeg|png)` (maks. 450 KB)
  - File kode (`.html`, `.js`, `.css`) **ditolak mutlak** di sisi server.
- **Sesi HMAC-SHA256 stateless (8 jam)** & **CORS allowlist ketat** hanya untuk domain peta resmi.
- **1 commit atomik per publikasi** via GitHub Git Data API — jika Operator Desa salah input, perubahan bisa di-*undo* kapan saja dari riwayat commit GitHub.

---

## Panduan Pasang Sekali Jalan (± 5 Menit, Gratis Selamanya)

### 1. Buat Fine-Grained Personal Access Token di GitHub
1. Buka **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Isi nama token (mis. `peta-muncang-admin-worker`) dan masa berlaku (disarankan 1 tahun, perbarui setahun sekali saat evaluasi desa).
3. Pada **Repository access**, pilih **Only select repositories** → pilih `peta-desa-muncang` saja.
4. Pada **Permissions → Repository permissions**, set hanya:
   - **Contents:** `Read and write`
   - (Izin lainnya biarkan `No access`).
5. Klik **Generate token** dan salin nilai `github_pat_...` tersebut.

### 2. Deploy Worker ke Cloudflare Free Tier
Pastikan sudah punya akun gratis di [dash.cloudflare.com](https://dash.cloudflare.com), lalu jalankan dari folder `worker/`:

```powershell
cd worker
npx wrangler login
npx wrangler deploy
```

Setelah deploy selesai, Wrangler akan menampilkan URL Worker Anda, misalnya:
`https://peta-muncang-admin-api.<subdomain-anda>.workers.dev`

### 3. Simpan 3 Secret di Cloudflare (Tidak Masuk Git)
Jalankan 3 perintah berikut di folder `worker/`:

```powershell
# 1) Tempel token GitHub Fine-Grained dari langkah 1
npx wrangler secret put GITHUB_TOKEN

# 2) Tempel hash SHA-256 kata sandi pengelola (64 karakter hex)
#    (Bisa pakai hash yang sama dengan kelola.html, atau buat sandi baru lalu hash via PowerShell/SHA-256)
npx wrangler secret put ADMIN_PASSWORD_HASH

# 3) Tempel string acak panjang (>= 32 karakter) untuk tanda tangan token sesi
npx wrangler secret put SESSION_SECRET
```

> **Tip membuat SHA-256 sandi baru di PowerShell:**
> ```powershell
> [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes("SANDI_BARU_DESA"))).Replace("-","").ToLower()
> ```

### 4. Hubungkan ke `js/config.js`
Buka `js/config.js` di root repository, lalu isi `adminApiUrl` dengan URL Worker Anda:

```js
adminApiUrl: "https://peta-muncang-admin-api.<subdomain-anda>.workers.dev",
```

Commit & push `js/config.js`. Selesai! Mulai saat itu, Operator Desa cukup membuka `https://peta-muncang.vedora.my.id/kelola.html`, masuk dengan kata sandi, mengedit data/foto, dan menekan **Publikasikan ke Website** — tanpa pernah membuka GitHub atau menyentuh JSON lagi.

> **Catatan (opsional):** Anda juga dapat menguji URL Worker langsung dari tab **Publikasi** di `kelola.html` sebelum menuliskannya permanen ke `js/config.js`.
