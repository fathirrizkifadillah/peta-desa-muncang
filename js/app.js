/* ==========================================================================
   Peta Digital Desa Muncang — Ultra-Light Zen Atlas (v3)
   Ringan (zero blur/filter lag, zero mousemove DOM churn), bersih,
   dengan Mode Peta Bersih untuk melihat Desa Muncang tanpa gangguan tombol.
   ========================================================================== */

(function () {
  "use strict";

  const CFG = window.MUNCANG_CONFIG;
  const CATEGORY_MAP = new Map(CFG.categories.map((cat) => [cat.id, cat]));

  const state = {
    map: null,
    activeBasemap: "osm",
    basemapLayers: {},
    cutoutMode: false,
    showPins: true,
    showDusun: true,
    zenMode: false,
    maskLayer: null,
    dusunGroup: null,
    dusunPolygonLayer: null,
    dusunLayersByName: new Map(),
    dusunLabelsByName: new Map(),
    dusunFeaturesByName: new Map(),
    selectedDusunName: null,
    hoveredDusunName: null,
    boundaryHaloLayer: null,
    boundaryStrokeLayer: null,
    boundaryBounds: null,
    selectedCategory: "all",
    searchQuery: "",
    openPanel: null, // null | 'filter' | 'directory'
    locations: [],
    markersById: new Map(),
    markerLayerGroup: null,
    selectedId: null,
    userCoords: null,
    userLocationLayer: null,
    measureMode: null, // null | 'distance' | 'area'
    measurePoints: [],
    measureLayerGroup: null,
    toastTimer: null
  };

  const dom = {
    atlasStage: document.getElementById("atlasStage"),
    loadingVeil: document.getElementById("loadingVeil"),
    brandHomeBtn: document.getElementById("brandHomeBtn"),
    searchInput: document.getElementById("searchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    filterToggleBtn: document.getElementById("filterToggleBtn"),
    filterActiveDot: document.getElementById("filterActiveDot"),
    directoryToggleBtn: document.getElementById("directoryToggleBtn"),
    visibleCountBadge: document.getElementById("visibleCountBadge"),
    activeFilterRow: document.getElementById("activeFilterRow"),
    activeFilterChip: document.getElementById("activeFilterChip"),
    clearCategoryChipBtn: document.getElementById("clearCategoryChipBtn"),
    errorBanner: document.getElementById("errorBanner"),
    errorMessage: document.getElementById("errorMessage"),
    retryLoadBtn: document.getElementById("retryLoadBtn"),

    filterPopover: document.getElementById("filterPopover"),
    resetFilterPopoverBtn: document.getElementById("resetFilterPopoverBtn"),
    categoryGrid: document.getElementById("categoryGrid"),
    togglePinsCheckbox: document.getElementById("togglePinsCheckbox"),
    toggleDusunCheckbox: document.getElementById("toggleDusunCheckbox"),
    toggleCutoutCheckbox: document.getElementById("toggleCutoutCheckbox"),
    startMeasureDistBtn: document.getElementById("startMeasureDistBtn"),
    startMeasureAreaBtn: document.getElementById("startMeasureAreaBtn"),

    measureBar: document.getElementById("measureBar"),
    measureModeLabel: document.getElementById("measureModeLabel"),
    measureValue: document.getElementById("measureValue"),
    measureUndoBtn: document.getElementById("measureUndoBtn"),
    measureDoneBtn: document.getElementById("measureDoneBtn"),

    infoStatsBars: document.getElementById("infoStatsBars"),
    infoDataStatusText: document.getElementById("infoDataStatusText"),

    directoryDrawer: document.getElementById("directoryDrawer"),
    drawerHeading: document.getElementById("drawerHeading"),
    drawerSubtext: document.getElementById("drawerSubtext"),
    closeDirectoryBtn: document.getElementById("closeDirectoryBtn"),
    directoryList: document.getElementById("directoryList"),
    directoryEmptyState: document.getElementById("directoryEmptyState"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),

    zenModeBtn: document.getElementById("zenModeBtn"),
    zenModeLabel: document.getElementById("zenModeLabel"),
    zenPinsBtn: document.getElementById("zenPinsBtn"),
    zenPinsLabel: document.getElementById("zenPinsLabel"),

    detailSheet: document.getElementById("detailSheet"),
    detailContent: document.getElementById("detailContent"),
    atlasStamp: document.getElementById("atlasStamp"),
    stampArea: document.getElementById("stampArea"),

    basemapOsmBtn: document.getElementById("basemapOsmBtn"),
    basemapSatBtn: document.getElementById("basemapSatBtn"),
    zoomInBtn: document.getElementById("zoomInBtn"),
    zoomOutBtn: document.getElementById("zoomOutBtn"),
    fitBoundaryBtn: document.getElementById("fitBoundaryBtn"),
    locateUserBtn: document.getElementById("locateUserBtn"),

    openInfoModalBtn: document.getElementById("openInfoModalBtn"),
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
    }, 2400);
  }

  function revealFontsCleanly() {
    const done = () => {
      document.body.classList.remove("fonts-loading");
      document.body.classList.add("fonts-ready");
    };
    if (document.fonts && document.fonts.ready) {
      Promise.race([
        document.fonts.ready,
        new Promise((resolve) => window.setTimeout(resolve, 350))
      ]).then(done);
    } else {
      done();
    }
  }

  /* ========================================================================
     Map Init (Lightweight, 60fps Pan & Zoom)
     ======================================================================== */

  function initMap() {
    const map = L.map("map", {
      center: CFG.map.defaultCenter,
      zoom: CFG.map.defaultZoom,
      minZoom: CFG.map.minZoom,
      maxZoom: CFG.map.maxZoom,
      zoomControl: false,
      maxBoundsViscosity: 0.75,
      fadeAnimation: true,
      markerZoomAnimation: true
    });

    map.createPane("cutoutPane");
    map.getPane("cutoutPane").style.zIndex = 360;
    map.getPane("cutoutPane").style.pointerEvents = "none";

    map.createPane("dusunPane");
    map.getPane("dusunPane").style.zIndex = 370;
    map.getPane("dusunPane").style.pointerEvents = "auto";

    map.createPane("boundaryPane");
    map.getPane("boundaryPane").style.zIndex = 380;
    map.getPane("boundaryPane").style.pointerEvents = "none";

    state.basemapLayers.osm = L.tileLayer(CFG.basemaps.osm.url, {
      ...CFG.basemaps.osm.options,
      updateWhenIdle: true,
      keepBuffer: 2
    });
    state.basemapLayers.satellite = L.tileLayer(CFG.basemaps.satellite.url, {
      ...CFG.basemaps.satellite.options,
      updateWhenIdle: true,
      keepBuffer: 2
    });
    state.basemapLayers.osm.addTo(map);

    state.markerLayerGroup = L.layerGroup().addTo(map);
    state.measureLayerGroup = L.layerGroup().addTo(map);
    state.map = map;

    map.on("click", (evt) => {
      if (state.measureMode) {
        addMeasurePoint(evt.latlng);
        return;
      }
      if (state.openPanel) setOpenPanel(null);
      if (state.selectedDusunName) closeDetail();
    });

    const syncZoomClass = () => {
      const z = map.getZoom();
      dom.atlasStage.classList.toggle("is-zoomed-out", z <= 14);
      updateLabelVisibility();
    };
    map.on("zoomend", syncZoomClass);
    syncZoomClass();
  }

  function updateLabelVisibility() {
    if (!state.map) return;
    const zoomedIn = state.map.getZoom() >= 16;
    const isFiltered = state.selectedCategory !== "all" || state.searchQuery.trim().length > 0;
    dom.atlasStage.classList.toggle("show-pin-labels", zoomedIn || isFiltered);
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
     Desa Muncang Cutout Mask & Lightweight Boundary Contour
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
    if (state.boundaryHaloLayer) state.map.removeLayer(state.boundaryHaloLayer);
    if (state.boundaryStrokeLayer) state.map.removeLayer(state.boundaryStrokeLayer);

    const firstProps = geojson.features && geojson.features[0] ? geojson.features[0].properties || {} : {};
    if (firstProps.LUASWH) {
      dom.stampArea.textContent = formatAreaId(firstProps.LUASWH);
    }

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
        smoothFactor: 1.5,
        interactive: false
      }).addTo(state.map);
    }

    // Flat crisp halo stroke (zero CSS filter lag)
    state.boundaryHaloLayer = L.geoJSON(geojson, {
      pane: "boundaryPane",
      interactive: false,
      style: {
        color: "#FFFFFF",
        weight: 6,
        opacity: 0.9,
        fill: false,
        smoothFactor: 1.5
      }
    }).addTo(state.map);

    state.boundaryStrokeLayer = L.geoJSON(geojson, {
      pane: "boundaryPane",
      interactive: false,
      style: {
        color: "#142B44",
        weight: 2.8,
        opacity: 1,
        fillColor: "#142B44",
        fillOpacity: 0.05,
        smoothFactor: 1.2,
        className: "muncang-boundary-line"
      }
    }).addTo(state.map);

    state.boundaryBounds = state.boundaryStrokeLayer.getBounds();
    state.map.setMaxBounds(state.boundaryBounds.pad(1.2));

    updateCutoutVisuals();
    fitToBoundary(false);
    playContourDrawOnce();
  }

  function playContourDrawOnce() {
    if (prefersReducedMotion() || !state.boundaryStrokeLayer) return;
    window.requestAnimationFrame(() => {
      state.boundaryStrokeLayer.eachLayer((layer) => {
        const path = layer._path;
        if (!path || typeof path.getTotalLength !== "function") return;
        const len = path.getTotalLength();
        path.style.strokeDasharray = `${len}`;
        path.style.strokeDashoffset = `${len}`;
        path.getBoundingClientRect();
        path.classList.add("animate-draw");

        // Clear dasharray once intro draw ends so zooming in NEVER creates missing border gaps
        const clearDash = () => {
          path.classList.remove("animate-draw");
          path.style.strokeDasharray = "";
          path.style.strokeDashoffset = "";
        };
        path.addEventListener("animationend", clearDash, { once: true });
        window.setTimeout(clearDash, 1050);
      });
    });
  }

  function updateCutoutVisuals() {
    const isSat = state.activeBasemap === "satellite";
    const isCutout = state.cutoutMode;

    if (state.maskLayer) {
      state.maskLayer.setStyle({
        fillColor: isSat ? "#0E151D" : "#142B44",
        fillOpacity: isCutout ? 1 : (isSat ? 0.44 : 0.24)
      });
      if (isCutout) {
        state.maskLayer.setStyle({
          fillColor: isSat ? "#131A22" : "#EAE7DF"
        });
      }
    }

    if (state.boundaryHaloLayer) {
      state.boundaryHaloLayer.setStyle({
        color: isSat ? "#0B1117" : "#FFFFFF",
        opacity: isSat ? 0.72 : 0.92
      });
    }

    if (state.boundaryStrokeLayer) {
      state.boundaryStrokeLayer.setStyle({
        color: isSat ? "#F2AF4A" : "#142B44",
        fillColor: isSat ? "#F2AF4A" : "#142B44",
        fillOpacity: isCutout ? 0 : (isSat ? 0.05 : 0.06)
      });
    }

    if (state.dusunPolygonLayer) {
      refreshDusunStyles();
    }

    dom.toggleCutoutCheckbox.checked = isCutout;
  }

  function pointInPolygonRing(lng, lat, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      if (((yi > lat) !== (yj > lat)) && (lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }

  function isLocationInDusunFeature(loc, feature) {
    if (!feature || !feature.geometry) return false;
    const g = feature.geometry;
    if (g.type === "Polygon" && Array.isArray(g.coordinates[0])) {
      return pointInPolygonRing(loc.lng, loc.lat, g.coordinates[0]);
    }
    if (g.type === "MultiPolygon") {
      return g.coordinates.some((poly) => Array.isArray(poly[0]) && pointInPolygonRing(loc.lng, loc.lat, poly[0]));
    }
    return false;
  }

  function buildDusunSilhouetteSvg(feature) {
    const geom = feature && feature.geometry;
    if (!geom) return "";
    const ring = geom.type === "Polygon"
      ? geom.coordinates[0]
      : (geom.type === "MultiPolygon" ? geom.coordinates[0][0] : null);
    if (!ring || ring.length < 3) return "";

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    ring.forEach(([x, y]) => {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    });
    const span = Math.max(maxX - minX, maxY - minY, 1e-6);
    const pad = 6;
    const size = 60 - pad * 2;
    const offX = pad + (size - ((maxX - minX) / span) * size) / 2;
    const offY = pad + (size - ((maxY - minY) / span) * size) / 2;

    const pts = ring
      .map(([x, y]) => {
        const px = offX + ((x - minX) / span) * size;
        const py = offY + ((maxY - y) / span) * size;
        return `${px.toFixed(1)},${py.toFixed(1)}`;
      })
      .join(" ");

    return `<svg width="52" height="52" viewBox="0 0 60 60" fill="none" aria-hidden="true"><polygon points="${pts}" fill="rgba(242,175,74,0.28)" stroke="#F2AF4A" stroke-width="2.4" stroke-linejoin="round"/></svg>`;
  }

  function getDusunStyle(name) {
    const isSat = state.activeBasemap === "satellite";
    const isSelected = state.selectedDusunName === name;
    const isHovered = state.hoveredDusunName === name;
    const hasSelection = Boolean(state.selectedDusunName);

    if (isSelected) {
      return {
        color: isSat ? "#F2AF4A" : "#C86D14",
        weight: 2.8,
        dashArray: null,
        opacity: 1,
        fillColor: isSat ? "#F2AF4A" : "#C86D14",
        fillOpacity: isSat ? 0.24 : 0.2
      };
    }

    if (isHovered) {
      return {
        color: isSat ? "#F2AF4A" : "#C86D14",
        weight: 2,
        dashArray: null,
        opacity: 0.9,
        fillColor: isSat ? "#F2AF4A" : "#C86D14",
        fillOpacity: isSat ? 0.16 : 0.13
      };
    }

    if (hasSelection) {
      return {
        color: isSat ? "#F2AF4A" : "#142B44",
        weight: 1.1,
        dashArray: "4 4",
        opacity: 0.28,
        fillColor: isSat ? "#0B1117" : "#142B44",
        fillOpacity: isSat ? 0.3 : 0.14
      };
    }

    return {
      color: isSat ? "#F2AF4A" : "#142B44",
      weight: 1.35,
      dashArray: "4 4",
      opacity: isSat ? 0.55 : 0.48,
      fillColor: isSat ? "#F2AF4A" : "#142B44",
      fillOpacity: 0.001
    };
  }

  function refreshDusunStyles() {
    state.dusunLayersByName.forEach((layer, name) => {
      layer.setStyle(getDusunStyle(name));
      if (state.selectedDusunName === name && typeof layer.bringToFront === "function") {
        layer.bringToFront();
      }
    });

    state.dusunLabelsByName.forEach((marker, name) => {
      const el = marker.getElement();
      const textEl = el ? el.querySelector(".dusun-label-text") : null;
      if (!textEl) return;
      const isSelected = state.selectedDusunName === name;
      const isDimmed = Boolean(state.selectedDusunName) && !isSelected;
      textEl.classList.toggle("is-selected", isSelected);
      textEl.classList.toggle("is-dimmed", isDimmed);
    });
  }

  function renderDusunBoundaries(geojson) {
    if (state.dusunGroup) {
      state.map.removeLayer(state.dusunGroup);
      state.dusunGroup = null;
      state.dusunPolygonLayer = null;
    }
    state.dusunLayersByName.clear();
    state.dusunLabelsByName.clear();
    state.dusunFeaturesByName.clear();

    if (!geojson || !Array.isArray(geojson.features)) return;

    const polyLayer = L.geoJSON(geojson, {
      pane: "dusunPane",
      interactive: true,
      style: (feature) => ({
        ...getDusunStyle(feature?.properties?.nama_dusun),
        smoothFactor: 1.2,
        className: "dusun-block-path"
      }),
      onEachFeature: (feature, layer) => {
        const name = feature?.properties?.nama_dusun;
        if (!name) return;

        state.dusunLayersByName.set(name, layer);
        state.dusunFeaturesByName.set(name, feature);

        layer.on("mouseover", () => {
          if (state.measureMode) return;
          state.hoveredDusunName = name;
          refreshDusunStyles();
        });

        layer.on("mouseout", () => {
          if (state.hoveredDusunName === name) {
            state.hoveredDusunName = null;
            refreshDusunStyles();
          }
        });

        layer.on("click", (evt) => {
          L.DomEvent.stopPropagation(evt);
          if (state.measureMode) {
            addMeasurePoint(evt.latlng);
            return;
          }
          if (state.selectedDusunName === name) {
            closeDetail();
          } else {
            selectDusun(name);
          }
        });
      }
    });

    const labels = [];
    polyLayer.eachLayer((layer) => {
      const props = layer.feature?.properties || {};
      const name = props.nama_dusun;
      if (!name) return;
      const center = (Number.isFinite(props.label_lat) && Number.isFinite(props.label_lng))
        ? [props.label_lat, props.label_lng]
        : layer.getBounds().getCenter();
      const shortName = name.replace(/^Dusun\s+/i, "");
      const labelMarker = L.marker(center, {
        interactive: false,
        keyboard: false,
        zIndexOffset: -200,
        icon: L.divIcon({
          className: "dusun-label-wrap",
          iconSize: [0, 0],
          html: `<span class="dusun-label-text">${escapeHtml(shortName)}</span>`
        })
      });
      state.dusunLabelsByName.set(name, labelMarker);
      labels.push(labelMarker);
    });

    state.dusunPolygonLayer = polyLayer;
    state.dusunGroup = L.layerGroup([polyLayer, ...labels]);
    if (state.showDusun) {
      state.dusunGroup.addTo(state.map);
    }
  }

  function renderDusunCard(name) {
    const feature = state.dusunFeaturesByName.get(name);
    const layer = state.dusunLayersByName.get(name);
    if (!feature || !layer) return;

    const props = feature.properties || {};
    const dusunLocations = state.locations.filter((loc) => isLocationInDusunFeature(loc, feature));

    const catCounts = new Map();
    dusunLocations.forEach((loc) => {
      catCounts.set(loc.kategori, (catCounts.get(loc.kategori) || 0) + 1);
    });

    const catSummaryHtml = CFG.categories
      .filter((c) => (catCounts.get(c.id) || 0) > 0)
      .map((c) => `
        <span class="dusun-cat-chip">
          <span class="dusun-cat-dot" style="background:${c.color};" aria-hidden="true"></span>
          <span>${escapeHtml(c.shortLabel)} ${catCounts.get(c.id)}</span>
        </span>
      `)
      .join("");

    const listHtml = dusunLocations.length > 0
      ? `<ul class="dusun-loc-list">
          ${dusunLocations.map((loc) => `
            <li class="dusun-loc-item">
              <button type="button" class="dusun-loc-btn" data-dusun-loc-id="${escapeHtml(loc.id)}">
                <span class="dusun-loc-icon" style="background:${loc.categoryObj.color};" aria-hidden="true">${loc.categoryObj.icon}</span>
                <span class="dusun-loc-text">
                  <span class="dusun-loc-name">${escapeHtml(loc.nama)}</span>
                  <span class="dusun-loc-sub">${escapeHtml(loc.subkategori || loc.categoryObj.label)}</span>
                </span>
              </button>
            </li>
          `).join("")}
        </ul>`
      : `<p class="dusun-empty-note">Belum ada lokasi terpetakan di dusun ini. Data lapangan KKN dapat ditambahkan lewat halaman Pengelola Data.</p>`;

    const luasStr = Number.isFinite(props.luas_km2)
      ? `± ${Number(props.luas_km2).toFixed(2).replace(".", ",")} km²`
      : "Indikatif";
    const pctStr = Number.isFinite(props.persen_desa)
      ? `${Number(props.persen_desa).toFixed(1).replace(".", ",")}% dari wilayah desa`
      : "Bagian Desa Muncang";

    dom.detailContent.innerHTML = `
      <div class="dusun-hero">
        <div class="dusun-silhouette-box">${buildDusunSilhouetteSvg(feature)}</div>
        <div class="dusun-hero-text">
          <span class="dusun-hero-kicker">Wilayah Kedusunan</span>
          <h2 class="dusun-hero-title">${escapeHtml(name)}</h2>
          <p class="dusun-hero-sub">Desa Muncang, Kec. Sodonghilir</p>
        </div>
        <button type="button" class="detail-close-fab" id="closeDetailBtn" aria-label="Tutup profil dusun">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>

      <dl class="dusun-metrics-grid">
        <div class="dusun-metric-cell">
          <dt>Luas Indikatif</dt>
          <dd>${escapeHtml(luasStr)}<span class="dusun-metric-note">${escapeHtml(pctStr)}</span></dd>
        </div>
        <div class="dusun-metric-cell">
          <dt>Lokasi Terpetakan</dt>
          <dd>${dusunLocations.length} titik<span class="dusun-metric-note">dari ${state.locations.length} total desa</span></dd>
        </div>
      </dl>

      <div class="detail-body">
        ${catSummaryHtml ? `<div class="dusun-cat-summary">${catSummaryHtml}</div>` : ""}
        <h3 class="dusun-loc-heading">Fasilitas &amp; Titik di ${escapeHtml(name)}</h3>
        ${listHtml}
        <p class="dusun-disclaimer">
          Luas &amp; batas dihitung dari data OpenStreetMap (2018) yang diselaraskan ke batas BIG (2023). Data RT/RW dan profil warga akan dilengkapi saat survei KKN.
        </p>
      </div>
    `;

    document.getElementById("closeDetailBtn")?.addEventListener("click", closeDetail);
    dom.detailContent.querySelectorAll("button[data-dusun-loc-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const locId = btn.getAttribute("data-dusun-loc-id");
        if (!state.showPins) {
          state.showPins = true;
          syncAll();
        }
        selectLocation(locId, { panToMarker: true });
      });
    });
  }

  function selectDusun(name) {
    const layer = state.dusunLayersByName.get(name);
    if (!layer) return;

    if (state.zenMode) setZenMode(false);
    if (state.measureMode) stopMeasurement();
    state.selectedId = null;
    state.selectedDusunName = name;
    syncUrlLocationParam(null);
    setOpenPanel(null);

    refreshDusunStyles();
    refreshMarkerStyles();
    renderDusunCard(name);

    dom.detailSheet.hidden = false;
    dom.atlasStamp.hidden = true;

    const bounds = layer.getBounds();
    if (bounds && bounds.isValid()) {
      const fitOpts = isMobile()
        ? {
            paddingTopLeft: [24, 76],
            paddingBottomRight: [24, Math.min(Math.round(window.innerHeight * 0.56), 460)],
            maxZoom: 15,
            animate: !prefersReducedMotion()
          }
        : {
            paddingTopLeft: [400, 76],
            paddingBottomRight: [64, 64],
            maxZoom: 16,
            animate: !prefersReducedMotion()
          };
      state.map.fitBounds(bounds, fitOpts);
    }
  }

  function fitToBoundary(animate = true) {
    if (!state.boundaryBounds || !state.boundaryBounds.isValid()) return;
    const pad = isMobile() ? [28, 76] : [56, 56];
    state.map.fitBounds(state.boundaryBounds, { padding: pad, animate });
  }

  /* ========================================================================
     Locations & Featherweight Teardrop Pins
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
          lat: Number(lat),
          lng: Number(lng)
        };
      })
      .filter((loc) => Number.isFinite(loc.lat) && Number.isFinite(loc.lng));
  }

  function createPinIcon(loc, isSelected) {
    const category = loc.categoryObj;
    const selectedClass = isSelected ? " is-selected" : "";
    let dimClass = "";
    if (state.selectedDusunName) {
      const dusunFeat = state.dusunFeaturesByName.get(state.selectedDusunName);
      if (dusunFeat && !isLocationInDusunFeature(loc, dusunFeat)) {
        dimClass = " is-outside-dusun";
      }
    }
    const strokeCol = isSelected ? "#F2AF4A" : "#FFFFFF";

    return L.divIcon({
      className: "muncang-pin-wrap",
      iconSize: [34, 42],
      iconAnchor: [17, 40],
      tooltipAnchor: [0, -40],
      html: `
        <div class="pin-anchor${selectedClass}${dimClass}" style="--pin-color:${category.color};">
          <span class="pin-sonar" aria-hidden="true"></span>
          <svg class="pin-shape" width="34" height="42" viewBox="0 0 34 42" fill="none" aria-hidden="true">
            <ellipse cx="17" cy="40" rx="6.5" ry="2" fill="rgba(20,43,68,0.25)"/>
            <path
              d="M17 2C8.72 2 2 8.72 2 17C2 27.3 14.8 37.2 16.3 38.4C16.72 38.72 17.28 38.72 17.7 38.4C19.2 37.2 32 27.3 32 17C32 8.72 25.28 2 17 2Z"
              fill="${category.color}"
              stroke="${strokeCol}"
              stroke-width="2.2"
            />
          </svg>
          <span class="pin-glyph">${category.icon}</span>
          <span class="pin-label">${escapeHtml(loc.nama)}</span>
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
        loc.alamat
      ].join(" ").toLowerCase();
      return blob.includes(q);
    });
  }

  function renderMarkers(filteredLocations) {
    state.markerLayerGroup.clearLayers();
    state.markersById.clear();

    if (!state.showPins) return;

    filteredLocations.forEach((loc) => {
      const isSelected = state.selectedId === loc.id;
      const marker = L.marker([loc.lat, loc.lng], {
        icon: createPinIcon(loc, isSelected),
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
        if (state.measureMode) {
          addMeasurePoint(evt.latlng);
          return;
        }
        selectLocation(loc.id, { panToMarker: true });
      });

      marker.addTo(state.markerLayerGroup);
      state.markersById.set(loc.id, marker);
    });
  }

  function refreshMarkerStyles() {
    state.markersById.forEach((marker, id) => {
      const loc = state.locations.find((item) => item.id === id);
      if (!loc) return;
      const isSelected = state.selectedId === id;
      marker.setIcon(createPinIcon(loc, isSelected));
      marker.setZIndexOffset(isSelected ? 600 : 100);
    });
  }

  /* ========================================================================
     UI Rendering: Filter Grid, Directory, Detail Sheet
     ======================================================================== */

  function renderCategoryGrid() {
    const counts = new Map(CFG.categories.map((c) => [c.id, 0]));
    state.locations.forEach((loc) => {
      counts.set(loc.kategori, (counts.get(loc.kategori) || 0) + 1);
    });

    const isAll = state.selectedCategory === "all";
    const items = [
      `<button type="button" class="filter-opt${isAll ? " is-active" : ""}" data-cat-id="all" aria-pressed="${isAll}">
        <span class="filter-opt-dot" style="background:#142B44;" aria-hidden="true"></span>
        <span class="filter-opt-label">Semua</span>
        <span class="filter-opt-count">${state.locations.length}</span>
      </button>`
    ];

    CFG.categories.forEach((cat) => {
      const active = state.selectedCategory === cat.id;
      items.push(`
        <button type="button" class="filter-opt${active ? " is-active" : ""}" data-cat-id="${cat.id}" aria-pressed="${active}">
          <span class="filter-opt-dot" style="background:${cat.color};" aria-hidden="true"></span>
          <span class="filter-opt-label">${escapeHtml(cat.shortLabel)}</span>
          <span class="filter-opt-count">${counts.get(cat.id) || 0}</span>
        </button>
      `);
    });

    dom.categoryGrid.innerHTML = items.join("");

    const hasCustomFilter = state.selectedCategory !== "all" || !state.showPins || state.cutoutMode;
    dom.filterActiveDot.hidden = !hasCustomFilter;

    if (state.selectedCategory !== "all") {
      const cat = CATEGORY_MAP.get(state.selectedCategory);
      dom.activeFilterChip.textContent = `Kategori: ${cat.label}`;
      dom.activeFilterRow.hidden = false;
    } else {
      dom.activeFilterRow.hidden = true;
    }
  }

  /* ========================================================================
     Geodesic Helpers: Distance, Area, WhatsApp & Deep Link URLs
     ======================================================================== */

  function haversineMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function geodesicAreaSqMeters(latlngs) {
    if (latlngs.length < 3) return 0;
    const R = 6378137;
    const toRad = (deg) => (deg * Math.PI) / 180;
    let total = 0;
    for (let i = 0; i < latlngs.length; i++) {
      const p1 = latlngs[i];
      const p2 = latlngs[(i + 1) % latlngs.length];
      total += toRad(p2.lng - p1.lng) * (2 + Math.sin(toRad(p1.lat)) + Math.sin(toRad(p2.lat)));
    }
    return Math.abs((total * R * R) / 2);
  }

  function formatDistanceId(meters) {
    if (!Number.isFinite(meters)) return "";
    if (meters < 1000) return `${Math.round(meters)} m`;
    return `${(meters / 1000).toFixed(2).replace(".", ",")} km`;
  }

  function formatAreaSqMetersId(sqMeters) {
    if (!Number.isFinite(sqMeters)) return "";
    if (sqMeters < 10000) return `${Math.round(sqMeters).toLocaleString("id-ID")} m²`;
    return `${(sqMeters / 10000).toFixed(2).replace(".", ",")} ha`;
  }

  function normalizeWhatsappNumber(raw) {
    if (!raw) return "";
    const digits = String(raw).replace(/\D/g, "");
    if (digits.length < 9) return "";
    if (digits.startsWith("62")) return digits;
    if (digits.startsWith("0")) return `62${digits.slice(1)}`;
    if (digits.startsWith("8")) return `62${digits}`;
    return digits;
  }

  function buildLocationShareUrl(id) {
    const url = new URL(window.location.href);
    url.searchParams.set("lokasi", id);
    return url.toString();
  }

  function syncUrlLocationParam(id) {
    if (!window.history || !window.history.replaceState) return;
    try {
      const url = new URL(window.location.href);
      if (id) url.searchParams.set("lokasi", id);
      else url.searchParams.delete("lokasi");
      window.history.replaceState(null, "", url.toString());
    } catch (_err) {
      // Ignore on restricted file:// origins
    }
  }

  /* ========================================================================
     Distance & Area Measurement Tool
     ======================================================================== */

  function startMeasurement(mode) {
    state.measureMode = mode;
    state.measurePoints = [];
    setOpenPanel(null);
    closeDetail();

    dom.atlasStage.classList.add("is-measuring");
    dom.measureBar.hidden = false;
    dom.measureModeLabel.textContent = mode === "area" ? "Ukur Luas Wilayah" : "Ukur Jarak";
    dom.startMeasureDistBtn.classList.toggle("is-active", mode === "distance");
    dom.startMeasureAreaBtn.classList.toggle("is-active", mode === "area");
    renderMeasurement();
  }

  function stopMeasurement() {
    state.measureMode = null;
    state.measurePoints = [];
    if (state.measureLayerGroup) state.measureLayerGroup.clearLayers();

    dom.atlasStage.classList.remove("is-measuring");
    dom.measureBar.hidden = true;
    dom.startMeasureDistBtn.classList.remove("is-active");
    dom.startMeasureAreaBtn.classList.remove("is-active");
  }

  function addMeasurePoint(latlng) {
    state.measurePoints.push(latlng);
    renderMeasurement();
  }

  function undoMeasurePoint() {
    if (state.measurePoints.length === 0) return;
    state.measurePoints.pop();
    renderMeasurement();
  }

  function renderMeasurement() {
    state.measureLayerGroup.clearLayers();
    const pts = state.measurePoints;
    dom.measureUndoBtn.disabled = pts.length === 0;

    if (pts.length === 0) {
      dom.measureValue.textContent = "Klik peta untuk mulai";
      return;
    }

    const color = state.activeBasemap === "satellite" ? "#F2AF4A" : "#C86D14";

    if (state.measureMode === "area" && pts.length >= 3) {
      L.polygon(pts, {
        color,
        weight: 2.5,
        fillColor: color,
        fillOpacity: 0.2,
        dashArray: "6 5",
        interactive: false
      }).addTo(state.measureLayerGroup);
    } else if (pts.length >= 2) {
      L.polyline(pts, {
        color,
        weight: 3,
        dashArray: "6 5",
        interactive: false
      }).addTo(state.measureLayerGroup);
    }

    pts.forEach((pt) => {
      L.circleMarker(pt, {
        radius: 5,
        color: "#FFFFFF",
        weight: 2,
        fillColor: color,
        fillOpacity: 1,
        interactive: false
      }).addTo(state.measureLayerGroup);
    });

    if (state.measureMode === "distance") {
      if (pts.length < 2) {
        dom.measureValue.textContent = "Pilih titik ke-2...";
        return;
      }
      let total = 0;
      for (let i = 1; i < pts.length; i++) {
        total += haversineMeters(pts[i - 1].lat, pts[i - 1].lng, pts[i].lat, pts[i].lng);
      }
      dom.measureValue.textContent = `${formatDistanceId(total)} (${pts.length} titik)`;
    } else {
      if (pts.length < 3) {
        dom.measureValue.textContent = `Tambah ${3 - pts.length} titik lagi...`;
        return;
      }
      const area = geodesicAreaSqMeters(pts);
      dom.measureValue.textContent = `${formatAreaSqMetersId(area)} (${pts.length} titik)`;
    }
  }

  function renderInfoStats() {
    if (!dom.infoStatsBars) return;
    const counts = new Map(CFG.categories.map((c) => [c.id, 0]));
    let officialCount = 0;
    let verifiedFieldCount = 0;
    let estimateCount = 0;

    state.locations.forEach((loc) => {
      counts.set(loc.kategori, (counts.get(loc.kategori) || 0) + 1);
      if (loc.status_data === "terverifikasi_lapangan") verifiedFieldCount++;
      else if (loc.status_data === "publik_tercatat") officialCount++;
      else estimateCount++;
    });

    const maxCount = Math.max(1, ...counts.values());
    dom.infoStatsBars.innerHTML = CFG.categories.map((cat) => {
      const val = counts.get(cat.id) || 0;
      const pct = Math.round((val / maxCount) * 100);
      return `
        <div class="stat-bar-row">
          <span class="stat-bar-label">${escapeHtml(cat.shortLabel)}</span>
          <div class="stat-bar-track" aria-hidden="true">
            <div class="stat-bar-fill" style="width:${pct}%;background:${cat.color};"></div>
          </div>
          <span class="stat-bar-val">${val}</span>
        </div>
      `;
    }).join("");

    if (dom.infoDataStatusText) {
      const parts = [];
      if (verifiedFieldCount > 0) parts.push(`${verifiedFieldCount} titik terverifikasi lapangan`);
      if (officialCount > 0) parts.push(`${officialCount} titik referensi publik (OpenStreetMap & Kemendikdasmen)`);
      if (estimateCount > 0) parts.push(`${estimateCount} titik estimasi pra-KKN`);
      dom.infoDataStatusText.textContent = `Total ${state.locations.length} lokasi (${parts.join(", ")}).`;
    }
  }

  function renderDirectory(filteredLocations) {
    const list = state.userCoords
      ? [...filteredLocations].sort((a, b) => {
          const da = haversineMeters(state.userCoords.lat, state.userCoords.lng, a.lat, a.lng);
          const db = haversineMeters(state.userCoords.lat, state.userCoords.lng, b.lat, b.lng);
          return da - db;
        })
      : filteredLocations;

    const visible = list.length;
    const total = state.locations.length;

    dom.visibleCountBadge.textContent = String(visible);
    dom.drawerHeading.textContent = state.selectedCategory === "all"
      ? "Lokasi Desa Muncang"
      : CATEGORY_MAP.get(state.selectedCategory).label;

    const baseSub = state.searchQuery.trim()
      ? `${visible} hasil dari ${total} titik`
      : `${visible} lokasi tersedia`;
    dom.drawerSubtext.textContent = state.userCoords
      ? `${baseSub} — urut terdekat`
      : baseSub;

    if (visible === 0) {
      dom.directoryList.innerHTML = "";
      dom.directoryEmptyState.hidden = false;
      return;
    }

    dom.directoryEmptyState.hidden = true;
    dom.directoryList.innerHTML = list.map((loc) => {
      const selected = state.selectedId === loc.id;
      const subText = [loc.dusun, loc.categoryObj.shortLabel].filter(Boolean).join(" — ");
      const distBadge = state.userCoords
        ? `<span class="drawer-item-dist">${formatDistanceId(haversineMeters(state.userCoords.lat, state.userCoords.lng, loc.lat, loc.lng))}</span>`
        : "";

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
            ${distBadge}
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
          <circle cx="290" cy="52" r="22" fill="#FFFFFF" opacity="0.5"/>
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
    if (state.userCoords) {
      const dist = haversineMeters(state.userCoords.lat, state.userCoords.lng, loc.lat, loc.lng);
      metaRows.unshift({ label: "Jarak", value: `± ${formatDistanceId(dist)} dari posisi Anda`, tabular: true });
    }
    if (loc.jam_operasional) metaRows.push({ label: "Jam Buka", value: loc.jam_operasional });
    if (loc.kontak) metaRows.push({ label: "Kontak", value: loc.kontak, tabular: true });
    if (loc.sumber) metaRows.push({ label: "Sumber", value: loc.sumber });

    const waNumber = normalizeWhatsappNumber(loc.kontak);
    const waText = encodeURIComponent(`Halo, saya melihat informasi ${loc.nama} dari Peta Digital Desa Muncang.`);
    const waBtnHtml = waNumber
      ? `<a href="https://wa.me/${waNumber}?text=${waText}" target="_blank" rel="noopener noreferrer" class="btn-whatsapp">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
          </svg>
          <span>Chat WhatsApp</span>
        </a>`
      : "";

    dom.detailContent.innerHTML = `
      <div class="detail-hero" id="detailHeroBox">
        ${heroMedia}
        <button type="button" class="detail-close-fab" id="closeDetailBtn" aria-label="Tutup detail lokasi">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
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

        <div class="detail-actions-stack">
          <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="btn-primary">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="3 11 22 2 13 21 11 13 3 11"></polygon>
            </svg>
            <span>Rute Google Maps</span>
          </a>

          ${waBtnHtml}

          <div class="detail-actions-secondary">
            <button type="button" class="btn-outline" id="shareLocationBtn">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="18" cy="5" r="3"></circle>
                <circle cx="6" cy="12" r="3"></circle>
                <circle cx="18" cy="19" r="3"></circle>
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
              </svg>
              <span>Bagikan</span>
            </button>

            <button type="button" class="btn-outline" id="copyCoordBtn">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
              </svg>
              <span>Salin Koordinat</span>
            </button>
          </div>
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

    document.getElementById("closeDetailBtn")?.addEventListener("click", closeDetail);
    document.getElementById("shareLocationBtn")?.addEventListener("click", () => shareLocation(loc));
    document.getElementById("copyCoordBtn")?.addEventListener("click", () => copyCoordinates(coordStr));
  }

  function shareLocation(loc) {
    const shareUrl = buildLocationShareUrl(loc.id);
    if (navigator.share) {
      navigator.share({
        title: `${loc.nama} — Peta Digital Desa Muncang`,
        text: `Lokasi ${loc.nama} (${loc.dusun}, Desa Muncang)`,
        url: shareUrl
      }).catch(() => {});
      return;
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl)
        .then(() => showToast("Tautan lokasi disalin."))
        .catch(() => showToast("Gagal menyalin tautan."));
    } else {
      showToast(shareUrl);
    }
  }

  function copyCoordinates(coordStr) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(coordStr)
        .then(() => showToast(`Koordinat disalin: ${coordStr}`))
        .catch(() => showToast("Gagal menyalin koordinat."));
    } else {
      showToast(`Koordinat: ${coordStr}`);
    }
  }

  /* ========================================================================
     State Transitions & Zen Clean Mode
     ======================================================================== */

  function syncAll() {
    const filtered = getFilteredLocations();
    renderMarkers(filtered);
    renderCategoryGrid();
    renderDirectory(filtered);
    renderInfoStats();
    updateLabelVisibility();
    dom.togglePinsCheckbox.checked = state.showPins;
    dom.zenPinsLabel.textContent = state.showPins ? "Sembunyikan Pin" : "Tampilkan Pin";
    dom.zenPinsBtn.setAttribute("aria-pressed", String(state.showPins));
  }

  function setOpenPanel(panelName) {
    state.openPanel = panelName;
    const isFilter = panelName === "filter";
    const isDir = panelName === "directory";

    dom.filterPopover.hidden = !isFilter;
    dom.directoryDrawer.hidden = !isDir;

    dom.filterToggleBtn.classList.toggle("is-active", isFilter);
    dom.filterToggleBtn.setAttribute("aria-expanded", String(isFilter));
    dom.directoryToggleBtn.classList.toggle("is-open", isDir);
    dom.directoryToggleBtn.setAttribute("aria-expanded", String(isDir));

    if (panelName && !dom.detailSheet.hidden) {
      closeDetail();
    }
  }

  function setZenMode(enabled) {
    state.zenMode = enabled;
    dom.atlasStage.classList.toggle("is-zen", enabled);
    dom.zenModeBtn.classList.toggle("is-active", enabled);
    dom.zenModeBtn.setAttribute("aria-pressed", String(enabled));
    dom.zenModeLabel.textContent = enabled ? "Tampilkan Menu" : "Peta Bersih";
    dom.zenPinsBtn.hidden = !enabled;

    if (enabled) {
      setOpenPanel(null);
      closeDetail();
    }
  }

  function selectLocation(id, options = {}) {
    const loc = state.locations.find((item) => item.id === id);
    if (!loc) return;

    if (state.zenMode) setZenMode(false);
    if (state.measureMode) stopMeasurement();
    state.selectedDusunName = null;
    state.selectedId = id;
    setOpenPanel(null);
    refreshDusunStyles();
    refreshMarkerStyles();
    renderDetailCard(loc);
    syncUrlLocationParam(id);

    dom.detailSheet.hidden = false;
    dom.atlasStamp.hidden = true;

    if (options.panToMarker) {
      const targetZoom = Math.max(state.map.getZoom(), 16);
      state.map.flyTo([loc.lat, loc.lng], targetZoom, {
        duration: prefersReducedMotion() ? 0 : 0.45
      });
    }
  }

  function closeDetail() {
    state.selectedId = null;
    state.selectedDusunName = null;
    dom.detailSheet.hidden = true;
    dom.atlasStamp.hidden = false;
    syncUrlLocationParam(null);
    refreshDusunStyles();
    refreshMarkerStyles();
    renderDirectory(getFilteredLocations());
  }

  function resetAllFilters() {
    state.selectedCategory = "all";
    state.searchQuery = "";
    state.showPins = true;
    state.showDusun = true;
    state.cutoutMode = false;
    dom.searchInput.value = "";
    dom.clearSearchBtn.hidden = true;
    dom.toggleDusunCheckbox.checked = true;
    if (state.dusunGroup && !state.map.hasLayer(state.dusunGroup)) {
      state.dusunGroup.addTo(state.map);
    }
    updateCutoutVisuals();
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
    showToast("Mencari lokasi Anda...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        state.userCoords = { lat: latitude, lng: longitude };
        if (state.userLocationLayer) state.map.removeLayer(state.userLocationLayer);

        const ring = L.circle([latitude, longitude], {
          radius: Math.min(accuracy, 200),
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
        state.map.flyTo([latitude, longitude], Math.max(state.map.getZoom(), 16), { duration: 0.45 });
        renderDirectory(getFilteredLocations());
        if (state.selectedId) {
          const cur = state.locations.find((item) => item.id === state.selectedId);
          if (cur) renderDetailCard(cur);
        }
        showToast("Lokasi Anda aktif — daftar diurutkan dari terdekat.");
      },
      (err) => {
        showToast(err.code === err.PERMISSION_DENIED ? "Izin lokasi ditolak." : "Lokasi gagal dideteksi.");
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
      const [boundaryGeoJson, locationsGeoJson, dusunGeoJson] = await Promise.all([
        fetchJson(CFG.dataPaths.boundary),
        fetchJson(CFG.dataPaths.locations),
        fetchJson(CFG.dataPaths.dusunBoundary).catch(() => null)
      ]);
      renderBoundaryAndCutout(boundaryGeoJson);
      if (dusunGeoJson) renderDusunBoundaries(dusunGeoJson);
      state.locations = normalizeLocations(locationsGeoJson);
      syncAll();
      dom.loadingVeil.classList.add("is-hidden");

      // Open shared deep-link location if ?lokasi=<id> is present in URL
      const deepLinkId = new URLSearchParams(window.location.search).get("lokasi");
      if (deepLinkId) {
        selectLocation(deepLinkId, { panToMarker: true });
      }
    } catch (err) {
      dom.loadingVeil.classList.add("is-hidden");
      dom.errorBanner.hidden = false;
      dom.errorMessage.textContent = window.location.protocol === "file:"
        ? "Jalankan lewat server lokal (npx serve .) atau GitHub Pages."
        : `Gagal memuat data peta (${err.message}).`;
    }
  }

  /* ========================================================================
     Events
     ======================================================================== */

  function bindEvents() {
    dom.brandHomeBtn.addEventListener("click", () => {
      setOpenPanel(null);
      closeDetail();
      fitToBoundary(true);
    });

    dom.searchInput.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      const hasText = state.searchQuery.trim().length > 0;
      dom.clearSearchBtn.hidden = !hasText;
      if (hasText && state.openPanel !== "directory") {
        setOpenPanel("directory");
      }
      syncAll();
    });

    dom.clearSearchBtn.addEventListener("click", () => {
      state.searchQuery = "";
      dom.searchInput.value = "";
      dom.clearSearchBtn.hidden = true;
      syncAll();
      dom.searchInput.focus();
    });

    dom.filterToggleBtn.addEventListener("click", () => {
      setOpenPanel(state.openPanel === "filter" ? null : "filter");
    });

    dom.directoryToggleBtn.addEventListener("click", () => {
      setOpenPanel(state.openPanel === "directory" ? null : "directory");
    });

    dom.closeDirectoryBtn.addEventListener("click", () => setOpenPanel(null));

    dom.categoryGrid.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-cat-id]");
      if (!btn) return;
      const id = btn.getAttribute("data-cat-id");
      state.selectedCategory = (state.selectedCategory === id && id !== "all") ? "all" : id;
      if (!state.showPins) state.showPins = true;
      syncAll();
      setOpenPanel(null);
    });

    dom.clearCategoryChipBtn.addEventListener("click", () => {
      state.selectedCategory = "all";
      syncAll();
    });

    dom.resetFilterPopoverBtn.addEventListener("click", () => {
      resetAllFilters();
      setOpenPanel(null);
    });

    dom.togglePinsCheckbox.addEventListener("change", (e) => {
      state.showPins = e.target.checked;
      if (!state.showPins && !dom.detailSheet.hidden) closeDetail();
      syncAll();
    });

    dom.toggleDusunCheckbox.addEventListener("change", (e) => {
      state.showDusun = e.target.checked;
      if (!state.showDusun && state.selectedDusunName) {
        closeDetail();
      }
      if (state.dusunGroup) {
        if (state.showDusun) state.dusunGroup.addTo(state.map);
        else state.map.removeLayer(state.dusunGroup);
      }
      renderCategoryGrid();
    });

    dom.toggleCutoutCheckbox.addEventListener("change", (e) => {
      state.cutoutMode = e.target.checked;
      updateCutoutVisuals();
      renderCategoryGrid();
    });

    // Measurement tool events
    dom.startMeasureDistBtn.addEventListener("click", () => startMeasurement("distance"));
    dom.startMeasureAreaBtn.addEventListener("click", () => startMeasurement("area"));
    dom.measureUndoBtn.addEventListener("click", undoMeasurePoint);
    dom.measureDoneBtn.addEventListener("click", stopMeasurement);

    dom.directoryList.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-location-id]");
      if (!btn) return;
      if (!state.showPins) {
        state.showPins = true;
        syncAll();
      }
      selectLocation(btn.getAttribute("data-location-id"), { panToMarker: true });
    });

    dom.resetFiltersBtn.addEventListener("click", resetAllFilters);
    dom.retryLoadBtn.addEventListener("click", loadMapData);

    // Zen Clean Map Mode
    dom.zenModeBtn.addEventListener("click", () => setZenMode(!state.zenMode));
    dom.zenPinsBtn.addEventListener("click", () => {
      state.showPins = !state.showPins;
      syncAll();
    });

    // Basemap & Controls
    dom.basemapOsmBtn.addEventListener("click", () => setBasemap("osm"));
    dom.basemapSatBtn.addEventListener("click", () => setBasemap("satellite"));
    dom.zoomInBtn.addEventListener("click", () => state.map.zoomIn());
    dom.zoomOutBtn.addEventListener("click", () => state.map.zoomOut());
    dom.fitBoundaryBtn.addEventListener("click", () => fitToBoundary(true));
    dom.locateUserBtn.addEventListener("click", locateUser);

    // Info Modal
    dom.openInfoModalBtn.addEventListener("click", () => {
      dom.infoModalBackdrop.hidden = false;
      dom.closeInfoModalBtn.focus();
    });
    dom.closeInfoModalBtn.addEventListener("click", () => {
      dom.infoModalBackdrop.hidden = true;
    });
    dom.infoModalBackdrop.addEventListener("click", (e) => {
      if (e.target === dom.infoModalBackdrop) dom.infoModalBackdrop.hidden = true;
    });

    // Keyboard shortcuts (Escape closes panels; H toggles Clean Mode)
    document.addEventListener("keydown", (e) => {
      const inInput = document.activeElement && (document.activeElement.tagName === "INPUT" || document.activeElement.tagName === "TEXTAREA");
      if (e.key === "Escape") {
        if (!dom.infoModalBackdrop.hidden) dom.infoModalBackdrop.hidden = true;
        else if (state.measureMode) stopMeasurement();
        else if (!dom.detailSheet.hidden) closeDetail();
        else if (state.openPanel) setOpenPanel(null);
        else if (state.zenMode) setZenMode(false);
      } else if (!inInput && (e.key === "h" || e.key === "H")) {
        setZenMode(!state.zenMode);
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
