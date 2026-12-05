/* ==========================================================================
   Peta Digital Desa Muncang — Sculpted Island Web GIS (v2)
   Fitur: Cutout eksklusif Desa Muncang, animasi kontur & pin, filter instan,
   pencarian cepat, kartu detail bersih, navigasi Google Maps gratis.
   ========================================================================== */

(function () {
  "use strict";

  const CFG = window.MUNCANG_CONFIG;
  const CATEGORY_MAP = new Map(CFG.categories.map((cat) => [cat.id, cat]));

  const state = {
    map: null,
    activeBasemap: "osm",
    basemapLayers: {},
    cutoutMode: true,
    maskLayer: null,
    boundaryShadowLayer: null,
    boundaryStrokeLayer: null,
    boundaryBounds: null,
    selectedCategory: "all",
    searchQuery: "",
    isDirectoryOpen: false,
    locations: [],
    markersById: new Map(),
    markerLayerGroup: null,
    selectedId: null,
    userLocationLayer: null,
    toastTimer: null,
    hasPlayedIntro: false
  };

  const dom = {
    atlasStage: document.getElementById("atlasStage"),
    loadingVeil: document.getElementById("loadingVeil"),
    brandHomeBtn: document.getElementById("brandHomeBtn"),
    searchInput: document.getElementById("searchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    directoryToggleBtn: document.getElementById("directoryToggleBtn"),
    visibleCountBadge: document.getElementById("visibleCountBadge"),
    errorBanner: document.getElementById("errorBanner"),
    errorMessage: document.getElementById("errorMessage"),
    retryLoadBtn: document.getElementById("retryLoadBtn"),
    directoryDrawer: document.getElementById("directoryDrawer"),
    drawerHeading: document.getElementById("drawerHeading"),
    drawerSubtext: document.getElementById("drawerSubtext"),
    closeDirectoryBtn: document.getElementById("closeDirectoryBtn"),
    directoryList: document.getElementById("directoryList"),
    directoryEmptyState: document.getElementById("directoryEmptyState"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),
    categoryStrip: document.getElementById("categoryStrip"),
    detailSheet: document.getElementById("detailSheet"),
    detailContent: document.getElementById("detailContent"),
    atlasStamp: document.getElementById("atlasStamp"),
    stampArea: document.getElementById("stampArea"),
    coordValue: document.getElementById("coordValue"),
    cutoutToggleBtn: document.getElementById("cutoutToggleBtn"),
    cutoutToggleLabel: document.getElementById("cutoutToggleLabel"),
    basemapOsmBtn: document.getElementById("basemapOsmBtn"),
    basemapSatBtn: document.getElementById("basemapSatBtn"),
    zoomInBtn: document.getElementById("zoomInBtn"),
    zoomOutBtn: document.getElementById("zoomOutBtn"),
    fitBoundaryBtn: document.getElementById("fitBoundaryBtn"),
    locateUserBtn: document.getElementById("locateUserBtn"),
    openInfoModalBtn: document.getElementById("openInfoModalBtn"),
    mobileInfoBtn: document.getElementById("mobileInfoBtn"),
    closeInfoModalBtn: document.getElementById("closeInfoModalBtn"),
    infoModalBackdrop: document.getElementById("infoModalBackdrop"),
    mapToast: document.getElementById("mapToast")
  };

  /* ========================================================================
     Utilities
     ======================================================================== */

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isMobile() {
    return window.matchMedia("(max-width: 680px)").matches;
  }

  function prefersReducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function formatCoords(lat, lng) {
    return `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
  }

  function formatAreaId(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return "8,97 km²";
    return `${num.toFixed(2).replace(".", ",")} km²`;
  }

  function showToast(message) {
    dom.mapToast.textContent = message;
    dom.mapToast.hidden = false;
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => {
      dom.mapToast.hidden = true;
    }, 2600);
  }

  function revealFontsCleanly() {
    const done = () => {
      document.body.classList.remove("fonts-loading");
      document.body.classList.add("fonts-ready");
    };
    if (document.fonts && document.fonts.ready) {
      Promise.race([
        document.fonts.ready,
        new Promise((resolve) => window.setTimeout(resolve, 400))
      ]).then(done);
    } else {
      done();
    }
  }

  /* ========================================================================
     Map Initialization & Panes
     ======================================================================== */

  function initMap() {
    const map = L.map("map", {
      center: CFG.map.defaultCenter,
      zoom: CFG.map.defaultZoom,
      minZoom: CFG.map.minZoom,
      maxZoom: CFG.map.maxZoom,
      zoomControl: false,
      maxBoundsViscosity: 0.75
    });

    // Dedicated panes so cutout mask sits cleanly above tiles but below boundary & markers
    map.createPane("cutoutPane");
    map.getPane("cutoutPane").style.zIndex = 360;
    map.getPane("cutoutPane").style.pointerEvents = "none";

    map.createPane("boundaryPane");
    map.getPane("boundaryPane").style.zIndex = 380;
    map.getPane("boundaryPane").style.pointerEvents = "none";

    state.basemapLayers.osm = L.tileLayer(CFG.basemaps.osm.url, CFG.basemaps.osm.options);
    state.basemapLayers.satellite = L.tileLayer(CFG.basemaps.satellite.url, CFG.basemaps.satellite.options);
    state.basemapLayers.osm.addTo(map);

    state.markerLayerGroup = L.layerGroup().addTo(map);
    state.map = map;

    map.on("mousemove", (evt) => {
      dom.coordValue.textContent = formatCoords(evt.latlng.lat, evt.latlng.lng);
    });

    map.on("click", () => {
      if (state.isDirectoryOpen) {
        setDirectoryOpen(false);
      }
    });

    const syncZoomClass = () => {
      dom.atlasStage.classList.toggle("is-zoomed-out", map.getZoom() <= 14);
    };
    map.on("zoomend", syncZoomClass);
    syncZoomClass();
  }

  function setBasemap(key) {
    if (!state.basemapLayers[key] || state.activeBasemap === key) return;

    state.map.removeLayer(state.basemapLayers[state.activeBasemap]);
    state.basemapLayers[key].addTo(state.map);
    state.activeBasemap = key;

    const isOsm = key === "osm";
    dom.basemapOsmBtn.classList.toggle("is-active", isOsm);
    dom.basemapOsmBtn.setAttribute("aria-pressed", String(isOsm));
    dom.basemapSatBtn.classList.toggle("is-active", !isOsm);
    dom.basemapSatBtn.setAttribute("aria-pressed", String(!isOsm));
    dom.atlasStage.classList.toggle("is-satellite", !isOsm);

    updateCutoutVisuals();
  }

  /* ========================================================================
     Sculpted Desa Muncang Cutout Mask & Animated Boundary Contour
     ======================================================================== */

  function extractOuterRings(geojson) {
    const rings = [];
    if (!geojson || !Array.isArray(geojson.features)) return rings;

    geojson.features.forEach((feature) => {
      const geom = feature.geometry;
      if (!geom) return;
      if (geom.type === "Polygon" && Array.isArray(geom.coordinates[0])) {
        rings.push(geom.coordinates[0].map(([lng, lat]) => [lat, lng]));
      } else if (geom.type === "MultiPolygon") {
        geom.coordinates.forEach((poly) => {
          if (Array.isArray(poly[0])) {
            rings.push(poly[0].map(([lng, lat]) => [lat, lng]));
          }
        });
      }
    });
    return rings;
  }

  function renderBoundaryAndCutout(geojson) {
    if (state.maskLayer) state.map.removeLayer(state.maskLayer);
    if (state.boundaryShadowLayer) state.map.removeLayer(state.boundaryShadowLayer);
    if (state.boundaryStrokeLayer) state.map.removeLayer(state.boundaryStrokeLayer);

    const firstProps = geojson.features && geojson.features[0] ? geojson.features[0].properties || {} : {};
    if (firstProps.LUASWH) {
      dom.stampArea.textContent = formatAreaId(firstProps.LUASWH);
    }

    // 1. Sculpted Cutout Mask (covers everything outside Desa Muncang cleanly!)
    const outerRings = extractOuterRings(geojson);
    if (outerRings.length > 0) {
      const worldRing = [
        [90, -180],
        [90, 180],
        [-90, 180],
        [-90, -180]
      ];
      state.maskLayer = L.polygon([worldRing, ...outerRings], {
        pane: "cutoutPane",
        stroke: false,
        fillColor: "#EAE7DF",
        fillOpacity: 1,
        interactive: false,
        className: "muncang-cutout-mask"
      }).addTo(state.map);
    }

    // 2. Soft Halo / Elevation Shadow underneath the Desa Muncang perimeter
    state.boundaryShadowLayer = L.geoJSON(geojson, {
      pane: "boundaryPane",
      interactive: false,
      style: {
        color: "#FFFFFF",
        weight: 6,
        opacity: 0.9,
        fill: false,
        className: "muncang-boundary-shadow"
      }
    }).addTo(state.map);

    // 3. Crisp Animated Perimeter Contour
    state.boundaryStrokeLayer = L.geoJSON(geojson, {
      pane: "boundaryPane",
      interactive: false,
      style: {
        color: "#142B44",
        weight: 2.75,
        opacity: 1,
        fill: false,
        className: "muncang-boundary-line"
      }
    }).addTo(state.map);

    state.boundaryBounds = state.boundaryStrokeLayer.getBounds();

    // Keep camera comfortably anchored to Desa Muncang's world
    state.map.setMaxBounds(state.boundaryBounds.pad(0.65));

    updateCutoutVisuals();
    fitToBoundary(false);
    playContourDrawAnimation();
  }

  function playContourDrawAnimation() {
    if (prefersReducedMotion() || !state.boundaryStrokeLayer) return;

    window.requestAnimationFrame(() => {
      state.boundaryStrokeLayer.eachLayer((layer) => {
        const path = layer._path;
        if (!path || typeof path.getTotalLength !== "function") return;
        const len = path.getTotalLength();
        path.style.strokeDasharray = `${len}`;
        path.style.strokeDashoffset = `${len}`;
        // Trigger reflow then animate smoothly
        path.getBoundingClientRect();
        path.classList.add("animate-draw");
      });
    });
  }

  function updateCutoutVisuals() {
    const isSat = state.activeBasemap === "satellite";
    const isCutout = state.cutoutMode;

    if (state.maskLayer) {
      state.maskLayer.setStyle({
        fillColor: isSat ? "#131A22" : "#EAE7DF",
        fillOpacity: isCutout ? 1 : (isSat ? 0.36 : 0.22)
      });
    }

    if (state.boundaryShadowLayer) {
      state.boundaryShadowLayer.setStyle({
        color: isSat ? "#0B1117" : "#FFFFFF",
        weight: isCutout ? 6 : 5,
        opacity: isSat ? 0.72 : 0.92
      });
    }

    if (state.boundaryStrokeLayer) {
      state.boundaryStrokeLayer.setStyle({
        color: isSat ? "#F2AF4A" : "#142B44",
        weight: 2.75,
        opacity: 1
      });
    }

    dom.cutoutToggleBtn.classList.toggle("is-active", isCutout);
    dom.cutoutToggleBtn.setAttribute("aria-pressed", String(isCutout));
    dom.cutoutToggleLabel.textContent = isCutout ? "Khusus Muncang" : "Lihat Sekitar";
  }

  function fitToBoundary(animate = true) {
    if (!state.boundaryBounds || !state.boundaryBounds.isValid()) return;
    const pad = isMobile() ? CFG.map.fitPaddingMobile : CFG.map.fitPaddingDesktop;
    state.map.fitBounds(state.boundaryBounds, {
      padding: pad,
      animate
    });
  }

  /* ========================================================================
     Locations & Bespoke Teardrop Pins
     ======================================================================== */

  function normalizeLocations(geojson) {
    if (!geojson || !Array.isArray(geojson.features)) return [];

    return geojson.features
      .filter((f) => f && f.geometry && f.geometry.type === "Point" && Array.isArray(f.geometry.coordinates))
      .map((feature, idx) => {
        const p = feature.properties || {};
        const [lng, lat] = feature.geometry.coordinates;
        const catId = CATEGORY_MAP.has(p.kategori) ? p.kategori : "infrastruktur";
        const cat = CATEGORY_MAP.get(catId);
        return {
          id: String(p.id || `lok-${idx + 1}`),
          nama: String(p.nama || "Lokasi Desa Muncang"),
          kategori: catId,
          categoryObj: cat,
          subkategori: String(p.subkategori || cat.label),
          dusun: String(p.dusun || "Desa Muncang"),
          alamat: String(p.alamat || "Desa Muncang, Kec. Sodonghilir, Kab. Tasikmalaya"),
          deskripsi: String(p.deskripsi || ""),
          foto: String(p.foto || "").trim(),
          kontak: String(p.kontak || "").trim(),
          jam_operasional: String(p.jam_operasional || "").trim(),
          sumber: String(p.sumber || ""),
          status_data: String(p.status_data || "estimasi_pra_kkn"),
          tanggal_survei: String(p.tanggal_survei || ""),
          lat: Number(lat),
          lng: Number(lng)
        };
      })
      .filter((loc) => Number.isFinite(loc.lat) && Number.isFinite(loc.lng));
  }

  function createTeardropPin(category, isSelected, staggerIndex) {
    const delayMs = state.hasPlayedIntro ? 0 : Math.min(staggerIndex * 40, 480);
    const selectedClass = isSelected ? " is-selected" : "";
    const strokeCol = isSelected ? "#F2AF4A" : "#FFFFFF";

    return L.divIcon({
      className: "muncang-pin-wrap",
      iconSize: [38, 46],
      iconAnchor: [19, 44],
      tooltipAnchor: [0, -44],
      html: `
        <div class="pin-anchor${selectedClass}" style="--pin-delay:${delayMs}ms;--pin-color:${category.color};">
          <span class="pin-sonar" aria-hidden="true"></span>
          <div class="pin-body">
            <svg width="38" height="46" viewBox="0 0 38 46" fill="none" aria-hidden="true">
              <path
                d="M19 2C9.61 2 2 9.61 2 19C2 30.8 16.5 41.9 18.2 43.2C18.67 43.55 19.33 43.55 19.8 43.2C21.5 41.9 36 30.8 36 19C36 9.61 28.39 2 19 2Z"
                fill="${category.color}"
                stroke="${strokeCol}"
                stroke-width="2.5"
              />
            </svg>
            <span class="pin-glyph">${category.icon}</span>
          </div>
        </div>
      `
    });
  }

  function getFilteredLocations() {
    const q = state.searchQuery.trim().toLowerCase();
    return state.locations.filter((loc) => {
      if (state.selectedCategory !== "all" && loc.kategori !== state.selectedCategory) {
        return false;
      }
      if (!q) return true;
      const blob = [
        loc.nama,
        loc.categoryObj.label,
        loc.subkategori,
        loc.dusun,
        loc.alamat,
        loc.deskripsi
      ].join(" ").toLowerCase();
      return blob.includes(q);
    });
  }

  function renderMarkers(filteredLocations) {
    state.markerLayerGroup.clearLayers();
    state.markersById.clear();

    filteredLocations.forEach((loc, idx) => {
      const isSelected = state.selectedId === loc.id;
      const marker = L.marker([loc.lat, loc.lng], {
        icon: createTeardropPin(loc.categoryObj, isSelected, idx),
        title: loc.nama,
        keyboard: true,
        zIndexOffset: isSelected ? 600 : 100
      });

      marker.bindTooltip(escapeHtml(loc.nama), {
        direction: "top",
        offset: [0, -2],
        className: "muncang-tooltip"
      });

      marker.on("click", (evt) => {
        L.DomEvent.stopPropagation(evt);
        selectLocation(loc.id, { panToMarker: true });
      });

      marker.addTo(state.markerLayerGroup);
      state.markersById.set(loc.id, marker);
    });

    state.hasPlayedIntro = true;
  }

  function refreshMarkerStyles() {
    state.markersById.forEach((marker, id) => {
      const loc = state.locations.find((item) => item.id === id);
      if (!loc) return;
      const isSelected = state.selectedId === id;
      marker.setIcon(createTeardropPin(loc.categoryObj, isSelected, 0));
      marker.setZIndexOffset(isSelected ? 600 : 100);
    });
  }

  /* ========================================================================
     UI Rendering: Category Strip, Directory Drawer, Detail Card
     ======================================================================== */

  function renderCategoryStrip() {
    const counts = new Map(CFG.categories.map((c) => [c.id, 0]));
    state.locations.forEach((loc) => {
      counts.set(loc.kategori, (counts.get(loc.kategori) || 0) + 1);
    });

    const isAll = state.selectedCategory === "all";
    const pills = [
      `<button type="button" class="cat-pill${isAll ? " is-active" : ""}" data-cat-id="all" aria-pressed="${isAll}">
        <span>Semua</span>
        <span class="cat-pill-count">${state.locations.length}</span>
      </button>`
    ];

    CFG.categories.forEach((cat) => {
      const count = counts.get(cat.id) || 0;
      const active = state.selectedCategory === cat.id;
      pills.push(`
        <button type="button" class="cat-pill${active ? " is-active" : ""}" data-cat-id="${cat.id}" aria-pressed="${active}">
          <span class="cat-pill-icon" style="background-color:${cat.color};" aria-hidden="true">${cat.icon}</span>
          <span>${escapeHtml(cat.shortLabel)}</span>
          <span class="cat-pill-count">${count}</span>
        </button>
      `);
    });

    dom.categoryStrip.innerHTML = pills.join("");
  }

  function renderDirectory(filteredLocations) {
    const visible = filteredLocations.length;
    const total = state.locations.length;

    dom.visibleCountBadge.textContent = String(visible);
    dom.drawerHeading.textContent = state.selectedCategory === "all"
      ? "Lokasi Desa Muncang"
      : CATEGORY_MAP.get(state.selectedCategory).label;
    dom.drawerSubtext.textContent = state.searchQuery.trim()
      ? `${visible} hasil dari ${total} titik`
      : `Menampilkan ${visible} lokasi`;

    if (visible === 0) {
      dom.directoryList.innerHTML = "";
      dom.directoryEmptyState.hidden = false;
      return;
    }

    dom.directoryEmptyState.hidden = true;
    dom.directoryList.innerHTML = filteredLocations.map((loc) => {
      const selected = state.selectedId === loc.id;
      const subText = [loc.dusun, loc.categoryObj.shortLabel].filter(Boolean).join(" — ");
      return `
        <li class="drawer-item">
          <button
            type="button"
            class="drawer-item-btn${selected ? " is-selected" : ""}"
            data-location-id="${escapeHtml(loc.id)}"
          >
            <span class="drawer-item-icon" style="background-color:${loc.categoryObj.color};" aria-hidden="true">${loc.categoryObj.icon}</span>
            <span class="drawer-item-body">
              <span class="drawer-item-name">${escapeHtml(loc.nama)}</span>
              <span class="drawer-item-sub">${escapeHtml(subText)}</span>
            </span>
          </button>
        </li>
      `;
    }).join("");
  }

  function buildScenePlaceholder(loc) {
    return `
      <div class="detail-scene" style="background-color:${loc.categoryObj.sceneBg};">
        <svg class="detail-scene-art" viewBox="0 0 360 200" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 140 Q90 90 180 132 T360 118 L360 200 L0 200 Z" fill="#FFFFFF"/>
          <path d="M0 165 Q120 125 220 158 T360 146 L360 200 L0 200 Z" fill="#FFFFFF" opacity="0.6"/>
          <circle cx="290" cy="52" r="24" fill="#FFFFFF" opacity="0.5"/>
          <path d="M24 34 L120 34 M24 46 L86 46" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
        </svg>
        <div class="detail-scene-badge" aria-hidden="true">${loc.categoryObj.icon}</div>
        <span class="detail-scene-caption">Foto lapangan akan dilengkapi saat survei KKN</span>
      </div>
    `;
  }

  function renderDetailCard(loc) {
    const gmapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${loc.lat},${loc.lng}`)}`;
    const coordStr = formatCoords(loc.lat, loc.lng);
    const isVerified = loc.status_data === "publik_tercatat" || loc.status_data === "terverifikasi_lapangan";
    const statusLabel = loc.status_data === "terverifikasi_lapangan"
      ? "Terverifikasi Lapangan"
      : isVerified
        ? "Data Referensi Resmi"
        : "Titik Estimasi Pra-KKN";

    const heroMedia = loc.foto
      ? `<img src="${escapeHtml(loc.foto)}" alt="Foto ${escapeHtml(loc.nama)}" loading="lazy" id="detailPhotoImg">`
      : buildScenePlaceholder(loc);

    const metaRows = [
      { label: "Kampung", value: loc.dusun },
      { label: "Alamat", value: loc.alamat },
      { label: "Koordinat", value: coordStr, tabular: true }
    ];
    if (loc.jam_operasional) metaRows.push({ label: "Jam Buka", value: loc.jam_operasional });
    if (loc.kontak) metaRows.push({ label: "Kontak", value: loc.kontak, tabular: true });
    if (loc.sumber) metaRows.push({ label: "Sumber", value: loc.sumber });

    dom.detailContent.innerHTML = `
      <div class="detail-hero" id="detailHeroBox">
        ${heroMedia}
        <button type="button" class="detail-close-fab" id="closeDetailBtn" aria-label="Tutup detail lokasi">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>

      <div class="detail-body">
        <div class="detail-tags">
          <span class="tag-cat" style="background-color:${loc.categoryObj.color};">${escapeHtml(loc.categoryObj.label)}</span>
          <span class="tag-status ${isVerified ? "is-verified" : "is-pending"}">${escapeHtml(statusLabel)}</span>
        </div>

        <h2 class="detail-title">${escapeHtml(loc.nama)}</h2>
        ${loc.subkategori ? `<p class="detail-subcat">${escapeHtml(loc.subkategori)}</p>` : ""}
        ${loc.deskripsi ? `<p class="detail-desc">${escapeHtml(loc.deskripsi)}</p>` : ""}

        <dl class="detail-meta">
          ${metaRows.map((row) => `
            <div class="detail-meta-item">
              <dt>${escapeHtml(row.label)}</dt>
              <dd class="${row.tabular ? "is-tabular" : ""}">${escapeHtml(row.value)}</dd>
            </div>
          `).join("")}
        </dl>

        <div class="detail-actions">
          <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="btn-primary">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="3 11 22 2 13 21 11 13 3 11"></polygon>
            </svg>
            <span>Rute Google Maps</span>
          </a>

          <button type="button" class="btn-outline" id="copyCoordBtn" title="Salin koordinat">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
            <span>Salin</span>
          </button>
        </div>
      </div>
    `;

    const imgEl = document.getElementById("detailPhotoImg");
    if (imgEl) {
      imgEl.addEventListener("error", () => {
        const box = document.getElementById("detailHeroBox");
        if (!box) return;
        const closeBtn = document.getElementById("closeDetailBtn");
        box.innerHTML = buildScenePlaceholder(loc);
        if (closeBtn) box.appendChild(closeBtn);
      });
    }

    const closeBtn = document.getElementById("closeDetailBtn");
    if (closeBtn) {
      closeBtn.addEventListener("click", closeDetail);
    }

    const copyBtn = document.getElementById("copyCoordBtn");
    if (copyBtn) {
      copyBtn.addEventListener("click", () => copyCoordinates(coordStr));
    }
  }

  function copyCoordinates(coordStr) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(coordStr)
        .then(() => showToast(`Koordinat disalin: ${coordStr}`))
        .catch(() => fallbackCopy(coordStr));
    } else {
      fallbackCopy(coordStr);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(`Koordinat disalin: ${text}`);
    } catch (_err) {
      showToast("Gagal menyalin koordinat.");
    }
    document.body.removeChild(ta);
  }

  /* ========================================================================
     State Transitions
     ======================================================================== */

  function syncAll() {
    const filtered = getFilteredLocations();
    renderMarkers(filtered);
    renderCategoryStrip();
    renderDirectory(filtered);
  }

  function setDirectoryOpen(open) {
    state.isDirectoryOpen = open;
    dom.directoryDrawer.hidden = !open;
    dom.directoryToggleBtn.classList.toggle("is-open", open);
    dom.directoryToggleBtn.setAttribute("aria-expanded", String(open));
    if (open && !dom.detailSheet.hidden) {
      closeDetail();
    }
  }

  function selectLocation(id, options = {}) {
    const loc = state.locations.find((item) => item.id === id);
    if (!loc) return;

    state.selectedId = id;
    setDirectoryOpen(false);
    refreshMarkerStyles();
    renderDetailCard(loc);

    dom.detailSheet.hidden = false;
    dom.atlasStamp.hidden = true;

    if (options.panToMarker) {
      const targetZoom = Math.max(state.map.getZoom(), 16);
      state.map.flyTo([loc.lat, loc.lng], targetZoom, {
        duration: prefersReducedMotion() ? 0 : 0.5
      });
    }
  }

  function closeDetail() {
    state.selectedId = null;
    dom.detailSheet.hidden = true;
    dom.atlasStamp.hidden = false;
    refreshMarkerStyles();
    renderDirectory(getFilteredLocations());
  }

  function resetAllFilters() {
    state.selectedCategory = "all";
    state.searchQuery = "";
    dom.searchInput.value = "";
    dom.clearSearchBtn.hidden = true;
    syncAll();
    fitToBoundary(true);
  }

  /* ========================================================================
     Geolocation
     ======================================================================== */

  function locateUser() {
    if (!navigator.geolocation) {
      showToast("Browser tidak mendukung deteksi lokasi.");
      return;
    }

    dom.locateUserBtn.classList.add("is-busy");
    showToast("Mencari lokasi Anda...");

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        dom.locateUserBtn.classList.remove("is-busy");
        const { latitude, longitude, accuracy } = pos.coords;

        if (state.userLocationLayer) {
          state.map.removeLayer(state.userLocationLayer);
        }

        const ring = L.circle([latitude, longitude], {
          radius: Math.min(accuracy, 220),
          color: "#1D6FA5",
          weight: 1.5,
          fillColor: "#1D6FA5",
          fillOpacity: 0.14
        });

        const dot = L.circleMarker([latitude, longitude], {
          radius: 7,
          color: "#FFFFFF",
          weight: 2.5,
          fillColor: "#1D6FA5",
          fillOpacity: 1
        }).bindTooltip("Lokasi Anda", { direction: "top", className: "muncang-tooltip" });

        state.userLocationLayer = L.layerGroup([ring, dot]).addTo(state.map);
        state.map.flyTo([latitude, longitude], Math.max(state.map.getZoom(), 16), { duration: 0.5 });
        showToast("Lokasi Anda ditampilkan pada peta.");
      },
      (err) => {
        dom.locateUserBtn.classList.remove("is-busy");
        showToast(
          err.code === err.PERMISSION_DENIED
            ? "Izin lokasi ditolak oleh browser."
            : "Gagal mendeteksi lokasi saat ini."
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  }

  /* ========================================================================
     Data Loading
     ======================================================================== */

  async function fetchJson(url) {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function loadMapData() {
    dom.errorBanner.hidden = true;
    dom.loadingVeil.classList.remove("is-hidden");

    try {
      const [boundaryGeoJson, locationsGeoJson] = await Promise.all([
        fetchJson(CFG.dataPaths.boundary),
        fetchJson(CFG.dataPaths.locations)
      ]);

      renderBoundaryAndCutout(boundaryGeoJson);
      state.locations = normalizeLocations(locationsGeoJson);
      syncAll();

      dom.loadingVeil.classList.add("is-hidden");
    } catch (err) {
      dom.loadingVeil.classList.add("is-hidden");
      dom.errorBanner.hidden = false;
      dom.errorMessage.textContent = window.location.protocol === "file:"
        ? "Jalankan lewat server lokal (npx serve .) atau GitHub Pages agar file GeoJSON dapat dimuat."
        : `Gagal memuat data peta (${err.message}).`;
    }
  }

  /* ========================================================================
     Events
     ======================================================================== */

  function bindEvents() {
    dom.brandHomeBtn.addEventListener("click", () => {
      closeDetail();
      fitToBoundary(true);
    });

    dom.searchInput.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      const hasText = state.searchQuery.trim().length > 0;
      dom.clearSearchBtn.hidden = !hasText;
      if (hasText && !state.isDirectoryOpen) {
        setDirectoryOpen(true);
      }
      syncAll();
    });

    dom.searchInput.addEventListener("focus", () => {
      if (state.searchQuery.trim().length > 0) {
        setDirectoryOpen(true);
      }
    });

    dom.clearSearchBtn.addEventListener("click", () => {
      state.searchQuery = "";
      dom.searchInput.value = "";
      dom.clearSearchBtn.hidden = true;
      syncAll();
      dom.searchInput.focus();
    });

    dom.directoryToggleBtn.addEventListener("click", () => {
      setDirectoryOpen(!state.isDirectoryOpen);
    });

    dom.closeDirectoryBtn.addEventListener("click", () => {
      setDirectoryOpen(false);
    });

    dom.categoryStrip.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-cat-id]");
      if (!btn) return;
      const id = btn.getAttribute("data-cat-id");
      state.selectedCategory = (state.selectedCategory === id && id !== "all") ? "all" : id;
      syncAll();
    });

    dom.directoryList.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-location-id]");
      if (!btn) return;
      selectLocation(btn.getAttribute("data-location-id"), { panToMarker: true });
    });

    dom.resetFiltersBtn.addEventListener("click", resetAllFilters);
    dom.retryLoadBtn.addEventListener("click", loadMapData);

    // Cutout mode toggle
    dom.cutoutToggleBtn.addEventListener("click", () => {
      state.cutoutMode = !state.cutoutMode;
      updateCutoutVisuals();
      showToast(state.cutoutMode ? "Mode fokus wilayah Desa Muncang aktif." : "Menampilkan wilayah sekitar Desa Muncang.");
    });

    // Basemap & Navigation
    dom.basemapOsmBtn.addEventListener("click", () => setBasemap("osm"));
    dom.basemapSatBtn.addEventListener("click", () => setBasemap("satellite"));
    dom.zoomInBtn.addEventListener("click", () => state.map.zoomIn());
    dom.zoomOutBtn.addEventListener("click", () => state.map.zoomOut());
    dom.fitBoundaryBtn.addEventListener("click", () => fitToBoundary(true));
    dom.locateUserBtn.addEventListener("click", locateUser);

    // Info modal
    const openModal = () => {
      dom.infoModalBackdrop.hidden = false;
      dom.closeInfoModalBtn.focus();
    };
    const closeModal = () => {
      dom.infoModalBackdrop.hidden = true;
    };

    dom.openInfoModalBtn.addEventListener("click", openModal);
    dom.mobileInfoBtn.addEventListener("click", openModal);
    dom.closeInfoModalBtn.addEventListener("click", closeModal);
    dom.infoModalBackdrop.addEventListener("click", (e) => {
      if (e.target === dom.infoModalBackdrop) closeModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (!dom.infoModalBackdrop.hidden) {
        closeModal();
      } else if (!dom.detailSheet.hidden) {
        closeDetail();
      } else if (state.isDirectoryOpen) {
        setDirectoryOpen(false);
      }
    });

    window.addEventListener("resize", () => {
      if (state.map) state.map.invalidateSize();
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    revealFontsCleanly();
    initMap();
    bindEvents();
    loadMapData();
  });
})();
