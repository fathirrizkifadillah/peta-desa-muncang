/* ==========================================================================
   Konfigurasi Peta Digital Desa Muncang (v5)
   Palet: Priangan Indigo, Warm Ochre, River Cerulean, Kiln Sienna (tanpa klise hijau).
   ========================================================================== */

window.MUNCANG_CONFIG = {
  publicUrl: "https://peta-muncang.vedora.my.id/",
  // Opsional: isi URL Cloudflare Worker setelah deploy (lihat worker/README.md)
  // untuk mengaktifkan publikasi 1-klik langsung ke GitHub dari halaman kelola.html.
  // Contoh: "https://peta-muncang-admin-api.<subdomain>.workers.dev"
  adminApiUrl: "",
  villageCenterRefId: "gov-kantor-desa-muncang",
  // Endpoint Cloudflare Worker untuk publikasi otomatis 1-klik dari kelola.html ke GitHub.
  // Contoh: "https://peta-muncang-admin-api.<subdomain>.workers.dev"
  // Kosongkan ("") jika hanya memakai mode unduh GeoJSON manual (lihat panduan di worker/README.md).
  adminApiUrl: "",
  // Opsional: isi nomor WhatsApp admin desa / KKN (format 628xxx) agar Usulkan Lokasi
  // langsung mengarah ke chat admin. Jika kosong, pengguna bebas memilih kontak tujuan di WhatsApp.
  adminWhatsapp: "",
  // Opsional (Gratis Rp 0): URL Cloudflare Worker dari folder worker/ agar kelola.html
  // bisa mempublikasikan lokasi, data 9 dusun, profil desa & foto lapangan dalam 1 klik ke GitHub.
  // Contoh: "https://peta-muncang-admin-api.<akun>.workers.dev"
  adminApiUrl: "",
  // URL Cloudflare Worker untuk publikasi otomatis 1-klik dari kelola.html ke GitHub
  // (lihat panduan 5 menit di folder worker/README.md). Kosongkan untuk mode unduh manual.
  adminApiUrl: "",
  // Opsional: isi URL Cloudflare Worker (lihat folder worker/README.md) agar halaman admin
  // kelola.html bisa langsung memublikasikan perubahan data & foto ke GitHub dalam 1 klik.
  // Contoh: "https://peta-muncang-admin-api.akun-desa.workers.dev"
  adminApiUrl: "",

  dataPaths: {
    boundary: "data/batas-desa-muncang.geojson",
    dusunBoundary: "data/batas-dusun-muncang.geojson",
    locations: "data/lokasi-desa.geojson",
    roads: "data/jalan-muncang.geojson",
    rivers: "data/sungai-muncang.geojson",
    profile: "data/profil-desa-muncang.json"
  },

  map: {
    defaultCenter: [-7.458, 108.0828],
    defaultZoom: 14,
    minZoom: 12,
    maxZoom: 19,
    fitPaddingDesktop: [96, 84],
    fitPaddingMobile: [34, 136]
  },

  basemaps: {
    osm: {
      label: "Peta",
      url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      options: {
        maxNativeZoom: 19,
        maxZoom: 19,
        attribution: "&copy; <a href=\"https://www.openstreetmap.org/copyright\" target=\"_blank\" rel=\"noopener noreferrer\">OpenStreetMap</a>"
      }
    },
    topo: {
      label: "Topo",
      url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
      options: {
        maxNativeZoom: 17,
        maxZoom: 19,
        attribution: "Kartografi &copy; <a href=\"https://opentopomap.org\" target=\"_blank\" rel=\"noopener noreferrer\">OpenTopoMap</a> (SRTM)"
      }
    },
    satellite: {
      label: "Satelit",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      options: {
        maxNativeZoom: 17,
        maxZoom: 19,
        attribution: "Citra &copy; Esri, Maxar"
      }
    }
  },

  thematicModes: [
    {
      id: "none",
      label: "Standar",
      title: "Batas Standar",
      unit: "",
      source: ""
    },
    {
      id: "kepadatan",
      label: "Kepadatan",
      title: "Kepadatan Penduduk per Dusun (jiwa/km²)",
      unit: "jiwa/km²",
      shortUnit: "/km²",
      decimals: 0,
      ramp: ["#E5EDF4", "#B8CEE1", "#7BA1C5", "#3E6E9D", "#142B44"],
      source: "Estimasi proporsional 5.887 jiwa / 36 RT (Profil 2026) & luas BIG"
    },
    {
      id: "penduduk",
      label: "Penduduk",
      title: "Jumlah Penduduk per Dusun (jiwa)",
      unit: "jiwa",
      shortUnit: "jiwa",
      decimals: 0,
      ramp: ["#E5EDF4", "#B8CEE1", "#7BA1C5", "#3E6E9D", "#142B44"],
      source: "Estimasi proporsional 5.887 jiwa berdasarkan porsi 36 RT (Profil 2026)"
    },
    {
      id: "rt",
      label: "RT / RW",
      title: "Jumlah RT per Dusun (Profil 2026)",
      unit: "RT",
      shortUnit: "RT",
      decimals: 0,
      ramp: ["#E5EDF4", "#B8CEE1", "#7BA1C5", "#3E6E9D", "#142B44"],
      source: "Profil Desa Muncang Tahun 2026 (18 RW, 36 RT)"
    },
    {
      id: "pendidikan",
      label: "Pendidikan",
      title: "Satuan Pendidikan Resmi per Dusun",
      unit: "unit",
      shortUnit: "unit",
      decimals: 0,
      ramp: ["#F5EFE6", "#E9D1AF", "#DBA86A", "#C86D14", "#8A4608"],
      source: "Profil Desa Muncang 2026 (PAUD/RA, MDA/TKA, SD/MI, SLTP, SMK)"
    },
    {
      id: "kesehatan",
      label: "Kesehatan",
      title: "Sarana Kesehatan Resmi per Dusun",
      unit: "sarana",
      shortUnit: "sarana",
      decimals: 0,
      ramp: ["#F5ECEE", "#E6C5CC", "#D48E9D", "#BA4E63", "#8E1D31"],
      source: "Profil Desa Muncang 2026 (Posyandu, Pustu, Bidan, Paraji)"
    },
    {
      id: "elevasi",
      label: "Elevasi",
      title: "Ketinggian Rata-rata Dusun (mdpl)",
      unit: "mdpl",
      shortUnit: "mdpl",
      decimals: 0,
      ramp: ["#ECE6D7", "#DEC89F", "#CE9B60", "#B56A2B", "#7C3B17"],
      source: "Copernicus DEM GLO-90 (136 titik sampel)"
    },
    {
      id: "jalan",
      label: "Jalan",
      title: "Panjang Jalan Tercatat (km)",
      unit: "km",
      shortUnit: "km",
      decimals: 2,
      ramp: ["#E5EDF4", "#B8CEE1", "#7BA1C5", "#3E6E9D", "#142B44"],
      source: "Jaringan jalan OpenStreetMap v0.6"
    }
  ],

  categories: [
    {
      id: "pendidikan",
      label: "Pendidikan",
      shortLabel: "Pendidikan",
      color: "#C86D14",
      sceneBg: "#9C520C",
      icon: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M22 10L12 5 2 10l10 5 10-5z\"/><path d=\"M6 12.2v4.8c0 1.6 2.7 3 6 3s6-1.4 6-3v-4.8\"/><path d=\"M22 10v5\"/></svg>"
    },
    {
      id: "pemerintahan",
      label: "Pemerintahan",
      shortLabel: "Pemerintahan",
      color: "#142B44",
      sceneBg: "#142B44",
      icon: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 21h18\"/><path d=\"M4 10h16\"/><path d=\"M12 3l8 5v2H4V8l8-5z\"/><path d=\"M6 10v11\"/><path d=\"M10 10v11\"/><path d=\"M14 10v11\"/><path d=\"M18 10v11\"/></svg>"
    },
    {
      id: "keagamaan",
      label: "Keagamaan",
      shortLabel: "Keagamaan",
      color: "#0F766E",
      sceneBg: "#0D5D57",
      icon: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 2.5c2.2 2.4 4.5 4.4 4.5 7.5h-9c0-3.1 2.3-5.1 4.5-7.5z\"/><path d=\"M5 10h14v11H5z\"/><path d=\"M10 21v-5a2 2 0 0 1 4 0v5\"/></svg>"
    },
    {
      id: "kesehatan",
      label: "Kesehatan",
      shortLabel: "Kesehatan",
      color: "#C42B3B",
      sceneBg: "#9C1E2C",
      icon: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.95\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3.5\" y=\"3.5\" width=\"17\" height=\"17\" rx=\"4\"/><path d=\"M12 8v8\"/><path d=\"M8 12h8\"/></svg>"
    },
    {
      id: "pariwisata",
      label: "Pariwisata",
      shortLabel: "Wisata",
      color: "#1D6FA5",
      sceneBg: "#155580",
      icon: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 19l6-10 4 6.5 3-4.5 5 8H3z\"/><circle cx=\"17.5\" cy=\"6.5\" r=\"2\"/></svg>"
    },
    {
      id: "ekonomi_umkm",
      label: "Ekonomi",
      shortLabel: "Ekonomi",
      color: "#B84A27",
      sceneBg: "#91371B",
      icon: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 9l1.6-5h14.8L21 9\"/><path d=\"M4 9v11h16V9\"/><path d=\"M9.5 20v-6h5v6\"/></svg>"
    },
    {
      id: "infrastruktur",
      label: "Infrastruktur",
      shortLabel: "Infrastruktur",
      color: "#4A5568",
      sceneBg: "#374151",
      icon: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M2.5 16h19\"/><path d=\"M4 16c2.5-6 5.5-9 8-9s5.5 3 8 9\"/><path d=\"M8 16v4\"/><path d=\"M16 16v4\"/><path d=\"M12 7v9\"/></svg>"
    }
  ]
};
