/* ==========================================================================
   Konfigurasi Peta Digital Desa Muncang (v2)
   Palet: Priangan Indigo, Warm Ochre, River Cerulean, Kiln Sienna (tanpa klise hijau).
   ========================================================================== */

window.MUNCANG_CONFIG = {
  dataPaths: {
    boundary: "data/batas-desa-muncang.geojson",
    dusunBoundary: "data/batas-dusun-muncang.geojson",
    locations: "data/lokasi-desa.geojson"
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
      label: "Ekonomi & UMKM",
      shortLabel: "UMKM",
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
