/* ==========================================================================
   Peta Digital Desa Muncang — Kartografi Priangan Atlas (v5)
   100% statis, ringan (zero blur/filter lag), data spasial terverifikasi:
   - Batas Desa BIG 2023 + 9 Dusun interaktif & Peta Tematik (Choropleth)
   - Basemap Peta (OSM), Topografi (OpenTopoMap), Satelit (Esri)
   - Overlay Aliran Sungai Ci Longgan & Jaringan Jalan Desa (OSM v0.6)
   - Cari Terdekat + Jarak ke Kantor Desa + Photo Lightbox
   - Usulkan Lokasi / Koreksi Data (Auto-Koordinat + Auto-Dusun + WA/GeoJSON)
   - Mode Cetak Peta Kartografi (Skala Dinamis, Arah Utara, Legenda, QR Statis)
   ========================================================================== */

(function () {
  "use strict";

  const CFG = window.MUNCANG_CONFIG;
  const CATEGORY_MAP = new Map(CFG.categories.map((cat) => [cat.id, cat]));
  const THEMATIC_MAP = new Map(CFG.thematicModes.map((m) => [m.id, m]));

  const state = {
    map: null,
    activeBasemap: "osm",
    basemapLayers: {},
    cutoutMode: false,
    showPins: true,
    showDusun: true,
    showRivers: true,
    showRoads: false,
    thematicMode: "none",
    zenMode: false,
    printMode: false,

    boundaryRings: [],
    maskLayer: null,
    dusunGroup: null,
    dusunPolygonLayer: null,
    dusunVeilLayer: null,
    dusunFocusShadowLayer: null,
    dusunFocusLayer: null,
    dusunFocusRoadLayer: null,
    dusunFocusStrokeLayer: null,
    dusunLiftRafId: null,
    dusunFocusName: null,
    dusunLayersByName: new Map(),
    dusunLabelsByName: new Map(),
    dusunFeaturesByName: new Map(),
    selectedDusunName: null,
    returnToDusunName: null,
    hoveredDusunName: null,
    riversLayer: null,
    riversData: null,
    roadsLayer: null,
    roadsData: null,
    boundaryHaloLayer: null,
    boundaryStrokeLayer: null,
    boundaryBounds: null,

    selectedCategory: "all",
    searchQuery: "",
    openPanel: null, // null | 'filter' | 'directory'
    locations: [],
    villageProfile: null,
    activeDossierTab: "summary",
    markersById: new Map(),
    markerLayerGroup: null,
    selectedId: null,

    userCoords: null,
    userLocationLayer: null,
    nearestLineLayer: null,

    measureMode: null, // null | 'distance' | 'area'
    measurePoints: [],
    measureLayerGroup: null,

    suggestMode: false,
    suggestLatLng: null,
    suggestMarker: null,
    suggestCorrectionTarget: null, // null = new location, or loc object = correction

    inspectMode: false,
    inspectLatLng: null,
    inspectMarker: null,
    inspectElevationM: null,
    inspectReqSeq: 0,

    deferredInstallPrompt: null,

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
    thematicModeGrid: document.getElementById("thematicModeGrid"),
    togglePinsCheckbox: document.getElementById("togglePinsCheckbox"),
    toggleDusunCheckbox: document.getElementById("toggleDusunCheckbox"),
    toggleRiversCheckbox: document.getElementById("toggleRiversCheckbox"),
    toggleRoadsCheckbox: document.getElementById("toggleRoadsCheckbox"),
    toggleCutoutCheckbox: document.getElementById("toggleCutoutCheckbox"),
    startInspectBtn: document.getElementById("startInspectBtn"),
    startMeasureDistBtn: document.getElementById("startMeasureDistBtn"),
    startMeasureAreaBtn: document.getElementById("startMeasureAreaBtn"),
    startSuggestBtn: document.getElementById("startSuggestBtn"),
    openPrintModeBtn: document.getElementById("openPrintModeBtn"),

    thematicLegend: document.getElementById("thematicLegend"),
    thematicLegendTitle: document.getElementById("thematicLegendTitle"),
    closeThematicBtn: document.getElementById("closeThematicBtn"),
    thematicRampBar: document.getElementById("thematicRampBar"),
    thematicRampTicks: document.getElementById("thematicRampTicks"),
    thematicLegendSource: document.getElementById("thematicLegendSource"),

    measureBar: document.getElementById("measureBar"),
    measureModeLabel: document.getElementById("measureModeLabel"),
    measureValue: document.getElementById("measureValue"),
    measureUndoBtn: document.getElementById("measureUndoBtn"),
    measureDoneBtn: document.getElementById("measureDoneBtn"),

    suggestBar: document.getElementById("suggestBar"),
    suggestBarMode: document.getElementById("suggestBarMode"),
    suggestBarValue: document.getElementById("suggestBarValue"),
    suggestUseGpsBtn: document.getElementById("suggestUseGpsBtn"),
    suggestContinueBtn: document.getElementById("suggestContinueBtn"),
    suggestCancelBtn: document.getElementById("suggestCancelBtn"),

    inspectBar: document.getElementById("inspectBar"),
    inspectBarValue: document.getElementById("inspectBarValue"),
    inspectUseGpsBtn: document.getElementById("inspectUseGpsBtn"),
    inspectDoneBtn: document.getElementById("inspectDoneBtn"),

    suggestModalBackdrop: document.getElementById("suggestModalBackdrop"),
    suggestModalTitle: document.getElementById("suggestModalTitle"),
    suggestModalSub: document.getElementById("suggestModalSub"),
    closeSuggestModalBtn: document.getElementById("closeSuggestModalBtn"),
    suggestCoordDisplay: document.getElementById("suggestCoordDisplay"),
    suggestDusunDisplay: document.getElementById("suggestDusunDisplay"),
    suggestRepickBtn: document.getElementById("suggestRepickBtn"),
    suggestOutsideNote: document.getElementById("suggestOutsideNote"),
    suggestForm: document.getElementById("suggestForm"),
    suggestNamaInput: document.getElementById("suggestNamaInput"),
    suggestKategoriSelect: document.getElementById("suggestKategoriSelect"),
    suggestDusunInput: document.getElementById("suggestDusunInput"),
    suggestCatatanInput: document.getElementById("suggestCatatanInput"),
    suggestKontakInput: document.getElementById("suggestKontakInput"),
    suggestFormError: document.getElementById("suggestFormError"),
    suggestCopyBtn: document.getElementById("suggestCopyBtn"),
    suggestDownloadBtn: document.getElementById("suggestDownloadBtn"),

    photoLightboxBackdrop: document.getElementById("photoLightboxBackdrop"),
    closePhotoLightboxBtn: document.getElementById("closePhotoLightboxBtn"),
    photoLightboxImg: document.getElementById("photoLightboxImg"),
    photoLightboxCaption: document.getElementById("photoLightboxCaption"),

    printControlsBar: document.getElementById("printControlsBar"),
    printTitleInput: document.getElementById("printTitleInput"),
    printResetFrameBtn: document.getElementById("printResetFrameBtn"),
    triggerWindowPrintBtn: document.getElementById("triggerWindowPrintBtn"),
    exitPrintModeBtn: document.getElementById("exitPrintModeBtn"),
    printHeaderBand: document.getElementById("printHeaderBand"),
    printSheetTitle: document.getElementById("printSheetTitle"),
    printSheetSub: document.getElementById("printSheetSub"),
    printScaleCaption: document.getElementById("printScaleCaption"),
    printScaleBar: document.getElementById("printScaleBar"),
    printScaleMid: document.getElementById("printScaleMid"),
    printScaleMax: document.getElementById("printScaleMax"),
    printFooterBand: document.getElementById("printFooterBand"),
    printLegendContent: document.getElementById("printLegendContent"),
    printMetaContent: document.getElementById("printMetaContent"),

    infoStatsBars: document.getElementById("infoStatsBars"),
    infoDataStatusText: document.getElementById("infoDataStatusText"),
    infoSuggestBtn: document.getElementById("infoSuggestBtn"),
    infoPrintBtn: document.getElementById("infoPrintBtn"),
    installPwaBtn: document.getElementById("installPwaBtn"),
    installPwaLabel: document.getElementById("installPwaLabel"),
    dossierTabs: document.getElementById("dossierTabs"),
    dossierScrollBody: document.getElementById("dossierScrollBody"),
    dossierPanelSummary: document.getElementById("dossierPanelSummary"),
    dossierPanelEconomy: document.getElementById("dossierPanelEconomy"),
    dossierPanelGov: document.getElementById("dossierPanelGov"),
    dossierPanelData: document.getElementById("dossierPanelData"),
    dossierEconomyContent: document.getElementById("dossierEconomyContent"),
    dossierGovContent: document.getElementById("dossierGovContent"),

    directoryDrawer: document.getElementById("directoryDrawer"),
    drawerHeading: document.getElementById("drawerHeading"),
    drawerSubtext: document.getElementById("drawerSubtext"),
    closeDirectoryBtn: document.getElementById("closeDirectoryBtn"),
    nearestStrip: document.getElementById("nearestStrip"),
    directoryList: document.getElementById("directoryList"),
    directoryEmptyState: document.getElementById("directoryEmptyState"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),

    zenModeBtn: document.getElementById("zenModeBtn"),
    zenModeLabel: document.getElementById("zenModeLabel"),
    zenPinsBtn: document.getElementById("zenPinsBtn"),
    zenPinsLabel: document.getElementById("zenPinsLabel"),

    detailSheet: document.getElementById("detailSheet"),
    sheetExpandBtn: document.getElementById("sheetExpandBtn"),
    detailSheetBar: document.getElementById("detailSheetBar"),
    detailBackBtn: document.getElementById("detailBackBtn"),
    detailBackLabel: document.getElementById("detailBackLabel"),
    detailBarCloseBtn: document.getElementById("detailBarCloseBtn"),
    detailContent: document.getElementById("detailContent"),
    atlasStamp: document.getElementById("atlasStamp"),
    stampArea: document.getElementById("stampArea"),

    basemapOsmBtn: document.getElementById("basemapOsmBtn"),
    basemapTopoBtn: document.getElementById("basemapTopoBtn"),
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

  function formatNumberId(val, decimals = 0) {
    const num = Number(val);
    if (!Number.isFinite(num)) return "-";
    if (decimals === 0) return Math.round(num).toLocaleString("id-ID");
    return num.toFixed(decimals).replace(".", ",");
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
        new Promise((resolve) => window.setTimeout(resolve, 350))
      ]).then(done);
    } else {
      done();
    }
  }

  function getVillageCenterLocation() {
    return state.locations.find((loc) => loc.id === CFG.villageCenterRefId) || null;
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
      zoomSnap: 0.25,
      zoomDelta: 0.5,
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

    map.createPane("hydroPane");
    map.getPane("hydroPane").style.zIndex = 374;

    map.createPane("roadPane");
    map.getPane("roadPane").style.zIndex = 376;

    map.createPane("dusunVeilPane");
    map.getPane("dusunVeilPane").style.zIndex = 378;
    map.getPane("dusunVeilPane").style.pointerEvents = "none";

    map.createPane("boundaryPane");
    map.getPane("boundaryPane").style.zIndex = 380;
    map.getPane("boundaryPane").style.pointerEvents = "none";

    map.createPane("dusunShadowPane");
    map.getPane("dusunShadowPane").style.zIndex = 381;
    map.getPane("dusunShadowPane").style.pointerEvents = "none";

    map.createPane("dusunFocusPane");
    map.getPane("dusunFocusPane").style.zIndex = 382;
    map.getPane("dusunFocusPane").style.pointerEvents = "none";

    map.createPane("dusunFocusStrokePane");
    map.getPane("dusunFocusStrokePane").style.zIndex = 383;
    map.getPane("dusunFocusStrokePane").style.pointerEvents = "none";

    map.createPane("vectorPane");
    map.getPane("vectorPane").style.zIndex = 385;
    map.getPane("vectorPane").style.pointerEvents = "none";

    state.basemapLayers.osm = L.tileLayer(CFG.basemaps.osm.url, {
      ...CFG.basemaps.osm.options,
      updateWhenIdle: true,
      keepBuffer: 2
    });
    state.basemapLayers.topo = L.tileLayer(CFG.basemaps.topo.url, {
      ...CFG.basemaps.topo.options,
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
    state.nearestLineLayer = L.layerGroup().addTo(map);
    state.map = map;

    map.on("click", (evt) => {
      if (state.inspectMode) {
        inspectPointAt(evt.latlng.lat, evt.latlng.lng);
        return;
      }
      if (state.suggestMode) {
        setSuggestPoint(evt.latlng.lat, evt.latlng.lng);
        return;
      }
      if (state.measureMode) {
        addMeasurePoint(evt.latlng);
        return;
      }
      if (state.openPanel) setOpenPanel(null);
      if (state.selectedDusunName) closeDetail({ resetView: true });
    });

    const syncZoomClass = () => {
      const z = map.getZoom();
      dom.atlasStage.classList.toggle("is-zoomed-out", z <= 14);
      updateLabelVisibility();
      if (state.printMode) updatePrintScaleBar();
    };
    map.on("zoomend", syncZoomClass);
    map.on("moveend", () => {
      if (state.printMode) updatePrintScaleBar();
    });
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

    const btnMap = {
      osm: dom.basemapOsmBtn,
      topo: dom.basemapTopoBtn,
      satellite: dom.basemapSatBtn
    };
    Object.entries(btnMap).forEach(([k, btn]) => {
      if (!btn) return;
      const active = k === key;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    dom.atlasStage.classList.toggle("is-satellite", key === "satellite");
    dom.atlasStage.classList.toggle("is-topo", key === "topo");

    updateCutoutVisuals();
    refreshOverlayStyles();
  }

  /* ========================================================================
     Desa Muncang Cutout Mask, Boundary, Hydrology & Roads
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

  function extractGeoJsonLngLatRings(geojson) {
    const rings = [];
    if (!geojson || !Array.isArray(geojson.features)) return rings;
    geojson.features.forEach((feature) => {
      const geom = feature.geometry;
      if (!geom) return;
      if (geom.type === "Polygon" && Array.isArray(geom.coordinates[0])) {
        rings.push(geom.coordinates[0]);
      } else if (geom.type === "MultiPolygon") {
        geom.coordinates.forEach((poly) => {
          if (Array.isArray(poly[0])) rings.push(poly[0]);
        });
      }
    });
    return rings;
  }

  function isPointInVillageBoundary(lat, lng) {
    if (!state.boundaryRings.length) return true;
    return state.boundaryRings.some((ring) => pointInPolygonRing(lng, lat, ring));
  }

  function detectDusunAtLatLng(lat, lng) {
    for (const [name, feature] of state.dusunFeaturesByName.entries()) {
      if (isLocationInDusunFeature({ lat, lng }, feature)) {
        return name;
      }
    }
    return null;
  }

  function renderBoundaryAndCutout(geojson) {
    if (state.maskLayer) state.map.removeLayer(state.maskLayer);
    if (state.boundaryHaloLayer) state.map.removeLayer(state.boundaryHaloLayer);
    if (state.boundaryStrokeLayer) state.map.removeLayer(state.boundaryStrokeLayer);

    state.boundaryRings = extractGeoJsonLngLatRings(geojson);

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

  function getRiverStyle() {
    const isSat = state.activeBasemap === "satellite";
    return {
      color: isSat ? "#58B4E8" : "#1D6FA5",
      weight: isSat ? 3.2 : 2.8,
      opacity: isSat ? 0.92 : 0.85,
      lineCap: "round",
      lineJoin: "round"
    };
  }

  function getRoadStyle(feature) {
    const isSat = state.activeBasemap === "satellite";
    const kelas = feature?.properties?.kelas || "residential";
    if (kelas === "tertiary") {
      return {
        color: isSat ? "#F2AF4A" : "#C86D14",
        weight: 2.8,
        opacity: 0.92,
        lineCap: "round"
      };
    }
    if (kelas === "unclassified") {
      return {
        color: isSat ? "#F7D38C" : "#8F4A07",
        weight: 2.1,
        opacity: 0.84,
        lineCap: "round"
      };
    }
    return {
      color: isSat ? "#E2E8F0" : "#3E5369",
      weight: kelas === "service" ? 1.2 : 1.55,
      opacity: isSat ? 0.72 : 0.68,
      dashArray: kelas === "service" ? "3 3" : null,
      lineCap: "round"
    };
  }

  function renderRivers(geojson) {
    state.riversData = geojson || null;
    if (state.riversLayer) {
      state.map.removeLayer(state.riversLayer);
      state.riversLayer = null;
    }
    if (!geojson || !Array.isArray(geojson.features)) return;

    state.riversLayer = L.geoJSON(geojson, {
      pane: "hydroPane",
      style: getRiverStyle,
      onEachFeature: (feature, layer) => {
        const p = feature.properties || {};
        const label = p.nama ? `Sungai ${p.nama}` : "Aliran Sungai";
        const km = Number.isFinite(p.panjang_km) ? ` (${formatNumberId(p.panjang_km, 2)} km di Desa Muncang)` : "";
        layer.bindTooltip(`${escapeHtml(label)}${km}`, {
          sticky: true,
          className: "muncang-tooltip"
        });
      }
    });

    if (state.showRivers) {
      state.riversLayer.addTo(state.map);
    }
  }

  function renderRoads(geojson) {
    state.roadsData = geojson || null;
    if (state.roadsLayer) {
      state.map.removeLayer(state.roadsLayer);
      state.roadsLayer = null;
    }
    if (!geojson || !Array.isArray(geojson.features)) return;

    state.roadsLayer = L.geoJSON(geojson, {
      pane: "roadPane",
      style: getRoadStyle,
      onEachFeature: (feature, layer) => {
        const p = feature.properties || {};
        const label = p.nama || p.label_kelas || "Jalan Desa";
        const km = Number.isFinite(p.panjang_km) ? ` (${formatNumberId(p.panjang_km, 2)} km)` : "";
        layer.bindTooltip(`${escapeHtml(label)}${km}`, {
          sticky: true,
          className: "muncang-tooltip"
        });
      }
    });

    if (state.showRoads) {
      state.roadsLayer.addTo(state.map);
    }
  }

  function refreshOverlayStyles() {
    if (state.riversLayer) state.riversLayer.setStyle(getRiverStyle);
    if (state.roadsLayer) state.roadsLayer.setStyle(getRoadStyle);
  }

  function updateCutoutVisuals() {
    const isSat = state.activeBasemap === "satellite";
    const isCutout = state.cutoutMode;

    if (state.maskLayer) {
      state.maskLayer.setStyle({
        fillColor: isCutout ? (isSat ? "#131A22" : "#EAE7DF") : (isSat ? "#0E151D" : "#142B44"),
        fillOpacity: isCutout ? 1 : (isSat ? 0.44 : 0.24)
      });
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
        fillOpacity: (isCutout || state.thematicMode !== "none") ? 0 : (isSat ? 0.05 : 0.06)
      });
    }

    if (state.dusunPolygonLayer) {
      refreshDusunStyles();
    }

    dom.toggleCutoutCheckbox.checked = isCutout;
  }

  /* ========================================================================
     9 Dusun Polygons & Data-Driven Thematic Choropleth Engine
     ======================================================================== */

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

  function getDusunPopInfo(p) {
    if (!p) return { jiwa: null, kk: null, kepadatan: null, isEstimate: true };
    const luas = Number(p.luas_km2);
    if (p.penduduk != null && Number.isFinite(Number(p.penduduk)) && Number(p.penduduk) > 0) {
      const jiwa = Number(p.penduduk);
      const kk = (p.kk != null && Number.isFinite(Number(p.kk)) && Number(p.kk) > 0) ? Number(p.kk) : null;
      const kepadatan = (Number.isFinite(luas) && luas > 0) ? Math.round(jiwa / luas) : null;
      return { jiwa, kk, kepadatan, isEstimate: false };
    }
    const jiwa = Number.isFinite(Number(p.estimasi_penduduk_rt)) ? Number(p.estimasi_penduduk_rt) : null;
    const kk = Number.isFinite(Number(p.estimasi_kk_rt)) ? Number(p.estimasi_kk_rt) : null;
    const kepadatan = Number.isFinite(Number(p.kepadatan_estimasi_jiwa_km2))
      ? Number(p.kepadatan_estimasi_jiwa_km2)
      : ((jiwa != null && Number.isFinite(luas) && luas > 0) ? Math.round(jiwa / luas) : null);
    return { jiwa, kk, kepadatan, isEstimate: true };
  }

  function getDusunThematicValue(name, modeId) {
    const feature = state.dusunFeaturesByName.get(name);
    if (!feature) return null;
    const p = feature.properties || {};

    if (modeId === "kepadatan") return getDusunPopInfo(p).kepadatan;
    if (modeId === "penduduk") return getDusunPopInfo(p).jiwa;
    if (modeId === "rt") return Number.isFinite(Number(p.jumlah_rt)) ? Number(p.jumlah_rt) : null;
    if (modeId === "pendidikan") return Number.isFinite(Number(p.total_pendidikan)) ? Number(p.total_pendidikan) : null;
    if (modeId === "kesehatan") return Number.isFinite(Number(p.total_kesehatan)) ? Number(p.total_kesehatan) : null;
    if (modeId === "elevasi") return Number.isFinite(Number(p.elevasi_rata_mdpl)) ? Number(p.elevasi_rata_mdpl) : null;
    if (modeId === "luas") return Number.isFinite(Number(p.luas_km2)) ? Number(p.luas_km2) : null;
    if (modeId === "jalan") return Number.isFinite(Number(p.jalan_km)) ? Number(p.jalan_km) : null;
    if (modeId === "titik") return state.locations.filter((loc) => isLocationInDusunFeature(loc, feature)).length;
    return null;
  }

  function hasExactPopulationData() {
    for (const feature of state.dusunFeaturesByName.values()) {
      const val = feature?.properties?.penduduk;
      if (val != null && Number.isFinite(Number(val)) && Number(val) > 0) return true;
    }
    return false;
  }

  function getThematicDomain(modeId) {
    const values = [];
    for (const name of state.dusunFeaturesByName.keys()) {
      const v = getDusunThematicValue(name, modeId);
      if (v != null && Number.isFinite(v)) values.push(v);
    }
    if (!values.length) return { min: 0, max: 1 };
    const min = Math.min(...values);
    const max = Math.max(...values);
    return { min, max: max === min ? min + 1 : max };
  }

  function getChoroplethColor(value, modeObj, domain) {
    if (value == null || !Number.isFinite(value) || !modeObj || !modeObj.ramp) return "#EAE7DF";
    const t = Math.max(0, Math.min(1, (value - domain.min) / (domain.max - domain.min)));
    const idx = Math.min(modeObj.ramp.length - 1, Math.floor(t * modeObj.ramp.length));
    return modeObj.ramp[idx];
  }

  function formatThematicCompact(value, modeObj, forMapLabel = false) {
    if (value == null || !Number.isFinite(value)) return "";
    const isEstMode = (modeObj.id === "penduduk" || modeObj.id === "kepadatan") && !hasExactPopulationData();
    const prefix = isEstMode ? "±" : "";
    const unit = forMapLabel && modeObj.shortUnit ? modeObj.shortUnit : (modeObj.unit || "");
    const sep = unit.startsWith("/") ? "" : " ";
    return `${prefix}${formatNumberId(value, modeObj.decimals || 0)}${unit ? sep + unit : ""}`.trim();
  }

  function renderThematicModeGrid() {
    if (!dom.thematicModeGrid) return;
    dom.thematicModeGrid.innerHTML = CFG.thematicModes.map((m) => {
      const active = state.thematicMode === m.id;
      return `
        <button
          type="button"
          class="thematic-opt${active ? " is-active" : ""}"
          data-thematic-id="${m.id}"
          aria-pressed="${active}"
        >${escapeHtml(m.label)}</button>
      `;
    }).join("");
  }

  function renderThematicLegend() {
    const active = state.thematicMode !== "none" && state.showDusun;
    dom.atlasStage.classList.toggle("is-thematic", active);

    if (!active || !dom.detailSheet.hidden) {
      dom.thematicLegend.hidden = true;
      return;
    }

    const modeObj = THEMATIC_MAP.get(state.thematicMode);
    if (!modeObj || !modeObj.ramp) {
      dom.thematicLegend.hidden = true;
      return;
    }

    const domain = getThematicDomain(state.thematicMode);
    const mid = (domain.min + domain.max) / 2;

    dom.thematicLegendTitle.textContent = modeObj.title;
    dom.thematicRampBar.innerHTML = modeObj.ramp
      .map((hex) => `<span style="background:${hex};"></span>`)
      .join("");
    dom.thematicRampTicks.innerHTML = `
      <span>${escapeHtml(formatThematicCompact(domain.min, modeObj, false))}</span>
      <span>${escapeHtml(formatThematicCompact(mid, modeObj, false))}</span>
      <span>${escapeHtml(formatThematicCompact(domain.max, modeObj, false))}</span>
    `;
    let sourceText = modeObj.source;
    if ((modeObj.id === "penduduk" || modeObj.id === "kepadatan") && hasExactPopulationData()) {
      sourceText = "Sensus penduduk per dusun Pemerintah Desa Muncang & luas BIG";
    }
    dom.thematicLegendSource.textContent = sourceText;
    dom.thematicLegend.hidden = false;
  }

  function setThematicMode(modeId) {
    if (!THEMATIC_MAP.has(modeId)) return;
    state.thematicMode = modeId;

    if (modeId !== "none" && !state.showDusun) {
      state.showDusun = true;
      dom.toggleDusunCheckbox.checked = true;
      if (state.dusunGroup && !state.map.hasLayer(state.dusunGroup)) {
        state.dusunGroup.addTo(state.map);
      }
    }

    renderThematicModeGrid();
    updateCutoutVisuals();
    refreshDusunStyles();
    renderThematicLegend();
    renderCategoryGrid();

    if (modeId !== "none" && state.map && state.map.getZoom() >= 15) {
      fitToBoundary(true);
    }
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

  function getDusunFocusStyles(name) {
    const isThematic = state.thematicMode !== "none";

    if (isThematic) {
      const modeObj = THEMATIC_MAP.get(state.thematicMode);
      const domain = getThematicDomain(state.thematicMode);
      const val = getDusunThematicValue(name, state.thematicMode);
      const fillCol = getChoroplethColor(val, modeObj, domain);
      return {
        fill: {
          stroke: false,
          fill: true,
          fillColor: fillCol,
          fillOpacity: 1
        },
        stroke: {
          fill: false,
          stroke: true,
          color: "#FFFFFF",
          weight: 3.4,
          dashArray: null,
          opacity: 1
        }
      };
    }

    return {
      fill: {
        stroke: false,
        fill: true,
        fillColor: "#C86D14",
        fillOpacity: 1
      },
      stroke: {
        fill: false,
        stroke: true,
        color: "#FFFFFF",
        weight: 3.4,
        dashArray: null,
        opacity: 1
      }
    };
  }

  function clipCoordsToDusun(coords, dusunFeature) {
    if (!Array.isArray(coords) || coords.length < 2) return [];
    const inPoly = (pt) => isLocationInDusunFeature({ lng: pt[0], lat: pt[1] }, dusunFeature);
    const findEdge = (a, b, aIn) => {
      let lo = 0, hi = 1;
      for (let k = 0; k < 8; k++) {
        const mid = (lo + hi) / 2;
        const m = [a[0] + (b[0] - a[0]) * mid, a[1] + (b[1] - a[1]) * mid];
        if (inPoly(m) === aIn) lo = mid;
        else hi = mid;
      }
      const t = (lo + hi) / 2;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    };

    const segments = [];
    let current = [];

    for (let i = 0; i < coords.length - 1; i++) {
      const a = coords[i];
      const b = coords[i + 1];
      const aIn = inPoly(a);
      const bIn = inPoly(b);

      if (aIn && bIn) {
        if (current.length === 0) current.push(a);
        current.push(b);
      } else if (aIn && !bIn) {
        if (current.length === 0) current.push(a);
        current.push(findEdge(a, b, true));
        if (current.length >= 2) segments.push(current);
        current = [];
      } else if (!aIn && bIn) {
        const entry = findEdge(a, b, false);
        current = [entry, b];
      }
    }
    if (current.length >= 2) segments.push(current);
    return segments;
  }

  function clipLinesGeoJsonToDusun(geojson, dusunFeature) {
    const outFeatures = [];
    if (!geojson || !Array.isArray(geojson.features)) {
      return { type: "FeatureCollection", features: outFeatures };
    }
    geojson.features.forEach((f) => {
      const g = f && f.geometry;
      if (!g) return;
      const coordSets = g.type === "LineString"
        ? [g.coordinates]
        : (g.type === "MultiLineString" ? g.coordinates : []);
      coordSets.forEach((coords) => {
        const clipped = clipCoordsToDusun(coords, dusunFeature);
        clipped.forEach((seg) => {
          outFeatures.push({
            type: "Feature",
            properties: f.properties || {},
            geometry: { type: "LineString", coordinates: seg }
          });
        });
      });
    });
    return { type: "FeatureCollection", features: outFeatures };
  }

  function buildDusunFocusRoadsLayer(dusunFeature) {
    const group = L.layerGroup();

    // 1. Clipped Ci Longgan river inside this dusun
    if (state.riversData) {
      const clippedRivers = clipLinesGeoJsonToDusun(state.riversData, dusunFeature);
      if (clippedRivers.features.length > 0) {
        L.geoJSON(clippedRivers, {
          pane: "dusunFocusPane",
          interactive: false,
          style: {
            color: "rgba(13, 31, 51, 0.35)",
            weight: 5.5,
            opacity: 1,
            lineCap: "round",
            lineJoin: "round",
            className: "dusun-focus-path dusun-focus-overlay"
          }
        }).addTo(group);
        L.geoJSON(clippedRivers, {
          pane: "dusunFocusPane",
          interactive: false,
          style: {
            color: "#38BDF8",
            weight: 3.2,
            opacity: 0.98,
            lineCap: "round",
            lineJoin: "round",
            className: "dusun-focus-path dusun-focus-overlay"
          }
        }).addTo(group);
      }
    }

    // 2. Clipped OSM village roads inside this dusun (dark casing + crisp white core)
    if (state.roadsData) {
      const clippedRoads = clipLinesGeoJsonToDusun(state.roadsData, dusunFeature);
      if (clippedRoads.features.length > 0) {
        L.geoJSON(clippedRoads, {
          pane: "dusunFocusPane",
          interactive: false,
          style: (feat) => {
            const kelas = feat?.properties?.kelas || "residential";
            const w = kelas === "tertiary" ? 5.2 : (kelas === "unclassified" ? 4.0 : 2.8);
            return {
              color: "rgba(20, 43, 68, 0.38)",
              weight: w,
              opacity: 1,
              lineCap: "round",
              lineJoin: "round",
              className: "dusun-focus-path dusun-focus-overlay"
            };
          }
        }).addTo(group);

        L.geoJSON(clippedRoads, {
          pane: "dusunFocusPane",
          interactive: false,
          style: (feat) => {
            const kelas = feat?.properties?.kelas || "residential";
            const w = kelas === "tertiary" ? 3.2 : (kelas === "unclassified" ? 2.3 : (kelas === "service" ? 1.3 : 1.6));
            return {
              color: kelas === "tertiary" ? "#FFFFFF" : "rgba(255, 255, 255, 0.92)",
              weight: w,
              opacity: 1,
              dashArray: kelas === "service" ? "4 3" : null,
              lineCap: "round",
              lineJoin: "round",
              className: "dusun-focus-path dusun-focus-overlay"
            };
          }
        }).addTo(group);
      }
    }

    return group;
  }

  function getDusunVeilStyle() {
    const isSat = state.activeBasemap === "satellite";
    return {
      stroke: false,
      fill: true,
      fillColor: isSat ? "#080D14" : "#0D1F33",
      fillOpacity: isSat ? 0.48 : 0.34
    };
  }

  function buildDusunVeilLayer(feature) {
    const geom = feature && feature.geometry;
    if (!geom) return null;
    const rings = [];
    if (geom.type === "Polygon" && Array.isArray(geom.coordinates[0])) {
      rings.push(geom.coordinates[0].map(([lng, lat]) => [lat, lng]));
    } else if (geom.type === "MultiPolygon") {
      geom.coordinates.forEach((poly) => {
        if (Array.isArray(poly[0])) rings.push(poly[0].map(([lng, lat]) => [lat, lng]));
      });
    }
    if (!rings.length) return null;

    const worldRing = [
      [90, -180],
      [90, 180],
      [-90, 180],
      [-90, -180]
    ];

    return L.polygon([worldRing, ...rings], {
      pane: "dusunVeilPane",
      interactive: false,
      smoothFactor: 1.5,
      ...getDusunVeilStyle()
    });
  }

  function buildDusunShadowLayer(feature) {
    const group = L.layerGroup();
    L.geoJSON(feature, {
      pane: "dusunShadowPane",
      interactive: false,
      style: {
        stroke: false,
        fill: true,
        fillColor: "#0D1F33",
        fillOpacity: 0.16,
        smoothFactor: 1.4,
        className: "dusun-shadow-ambient"
      }
    }).addTo(group);

    L.geoJSON(feature, {
      pane: "dusunShadowPane",
      interactive: false,
      style: {
        stroke: false,
        fill: true,
        fillColor: "#0D1F33",
        fillOpacity: 0.28,
        smoothFactor: 1.4,
        className: "dusun-shadow-contact"
      }
    }).addTo(group);

    return group;
  }

  function clearDusunFocusLayers() {
    if (state.dusunLiftRafId) {
      window.cancelAnimationFrame(state.dusunLiftRafId);
      state.dusunLiftRafId = null;
    }
    dom.atlasStage.classList.remove("is-dusun-lifted");
    if (state.dusunVeilLayer) {
      state.map.removeLayer(state.dusunVeilLayer);
      state.dusunVeilLayer = null;
    }
    if (state.dusunFocusShadowLayer) {
      state.map.removeLayer(state.dusunFocusShadowLayer);
      state.dusunFocusShadowLayer = null;
    }
    if (state.dusunFocusLayer) {
      state.map.removeLayer(state.dusunFocusLayer);
      state.dusunFocusLayer = null;
    }
    if (state.dusunFocusRoadLayer) {
      state.map.removeLayer(state.dusunFocusRoadLayer);
      state.dusunFocusRoadLayer = null;
    }
    if (state.dusunFocusStrokeLayer) {
      state.map.removeLayer(state.dusunFocusStrokeLayer);
      state.dusunFocusStrokeLayer = null;
    }
    state.dusunFocusName = null;
  }

  function syncDusunFocusLayer() {
    const activeName = state.showDusun ? state.selectedDusunName : null;
    dom.atlasStage.classList.toggle("has-dusun-focus", Boolean(activeName));

    if (!activeName) {
      clearDusunFocusLayers();
      return;
    }

    const focusStyles = getDusunFocusStyles(activeName);

    if (state.dusunFocusLayer && state.dusunFocusStrokeLayer && state.dusunFocusName === activeName) {
      state.dusunFocusLayer.setStyle(focusStyles.fill);
      state.dusunFocusStrokeLayer.setStyle(focusStyles.stroke);
      if (state.dusunVeilLayer) state.dusunVeilLayer.setStyle(getDusunVeilStyle());
      return;
    }

    clearDusunFocusLayers();

    const feature = state.dusunFeaturesByName.get(activeName);
    if (!feature) return;

    state.dusunFocusName = activeName;

    const veil = buildDusunVeilLayer(feature);
    if (veil) state.dusunVeilLayer = veil.addTo(state.map);

    state.dusunFocusShadowLayer = buildDusunShadowLayer(feature).addTo(state.map);

    state.dusunFocusLayer = L.geoJSON(feature, {
      pane: "dusunFocusPane",
      interactive: false,
      style: {
        ...focusStyles.fill,
        smoothFactor: 1.2,
        className: "dusun-focus-fill"
      }
    }).addTo(state.map);

    state.dusunFocusRoadLayer = buildDusunFocusRoadsLayer(feature).addTo(state.map);

    state.dusunFocusStrokeLayer = L.geoJSON(feature, {
      pane: "dusunFocusStrokePane",
      interactive: false,
      style: {
        ...focusStyles.stroke,
        smoothFactor: 1.2,
        className: "dusun-focus-stroke"
      }
    }).addTo(state.map);

    // Trigger compositor-only single-pane lift on next painted frame (zero forced reflow)
    state.dusunLiftRafId = window.requestAnimationFrame(() => {
      state.dusunLiftRafId = window.requestAnimationFrame(() => {
        state.dusunLiftRafId = null;
        if (state.dusunFocusName === activeName) {
          dom.atlasStage.classList.add("is-dusun-lifted");
        }
      });
    });
  }

  function setHoveredDusun(nextName) {
    const prevName = state.hoveredDusunName;
    if (prevName === nextName) return;
    state.hoveredDusunName = nextName;
    if (prevName) {
      const prevLayer = state.dusunLayersByName.get(prevName);
      if (prevLayer) prevLayer.setStyle(getDusunStyle(prevName));
    }
    if (nextName) {
      const nextLayer = state.dusunLayersByName.get(nextName);
      if (nextLayer) nextLayer.setStyle(getDusunStyle(nextName));
    }
  }

  function getDusunStyle(name) {
    const isSat = state.activeBasemap === "satellite";
    const isSelected = state.selectedDusunName === name;
    const isHovered = state.hoveredDusunName === name;
    const hasSelection = Boolean(state.selectedDusunName);
    const isThematic = state.thematicMode !== "none";

    // Recessed footprint underneath the lifted dusun piece in dusunFocusPane
    if (isSelected) {
      return {
        color: isSat ? "rgba(255,255,255,0.35)" : "rgba(20,43,68,0.35)",
        weight: 1.2,
        dashArray: "4 4",
        opacity: 0.7,
        fillColor: isSat ? "#0B1117" : "#142B44",
        fillOpacity: 0.14
      };
    }

    if (isThematic) {
      const modeObj = THEMATIC_MAP.get(state.thematicMode);
      const domain = getThematicDomain(state.thematicMode);
      const val = getDusunThematicValue(name, state.thematicMode);
      const fillCol = getChoroplethColor(val, modeObj, domain);

      if (isHovered) {
        return {
          color: isSat ? "#FFFFFF" : "#142B44",
          weight: 2.2,
          dashArray: null,
          opacity: 0.95,
          fillColor: fillCol,
          fillOpacity: isSat ? 0.58 : 0.68
        };
      }
      return {
        color: isSat ? "rgba(255,255,255,0.68)" : "rgba(20,43,68,0.65)",
        weight: 1.3,
        dashArray: null,
        opacity: hasSelection ? 0.55 : 0.85,
        fillColor: fillCol,
        fillOpacity: hasSelection ? 0.42 : (isSat ? 0.48 : 0.56)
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
        opacity: 0.34,
        fillColor: isSat ? "#0B1117" : "#142B44",
        fillOpacity: isSat ? 0.32 : 0.16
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
    const isThematic = state.thematicMode !== "none";
    const modeObj = isThematic ? THEMATIC_MAP.get(state.thematicMode) : null;

    state.dusunLayersByName.forEach((layer, name) => {
      layer.setStyle(getDusunStyle(name));
      if (state.selectedDusunName === name && typeof layer.bringToFront === "function") {
        layer.bringToFront();
      }
    });

    syncDusunFocusLayer();

    state.dusunLabelsByName.forEach((marker, name) => {
      marker.setZIndexOffset(isThematic ? 750 : -200);
      const shortName = name.replace(/^Dusun\s+/i, "");
      const metricText = isThematic && modeObj
        ? `<span class="dusun-label-metric">${escapeHtml(formatThematicCompact(getDusunThematicValue(name, state.thematicMode), modeObj, true))}</span>`
        : "";
      const el = marker.getElement();
      const textEl = el ? el.querySelector(".dusun-label-text") : null;
      if (!textEl) return;
      textEl.innerHTML = `${escapeHtml(shortName)}${metricText}`;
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
          if (state.measureMode || state.suggestMode || state.inspectMode) return;
          setHoveredDusun(name);
        });

        layer.on("mouseout", () => {
          if (state.hoveredDusunName === name) {
            setHoveredDusun(null);
          }
        });

        layer.on("click", (evt) => {
          L.DomEvent.stopPropagation(evt);
          if (state.inspectMode) {
            inspectPointAt(evt.latlng.lat, evt.latlng.lng);
            return;
          }
          if (state.suggestMode) {
            setSuggestPoint(evt.latlng.lat, evt.latlng.lng);
            return;
          }
          if (state.measureMode) {
            addMeasurePoint(evt.latlng);
            return;
          }
          if (state.selectedDusunName === name) {
            closeDetail({ resetView: true });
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

    renderThematicModeGrid();
  }

  function renderDusunCard(name) {
    const feature = state.dusunFeaturesByName.get(name);
    const layer = state.dusunLayersByName.get(name);
    if (!feature || !layer) return;

    const props = feature.properties || {};
    const dusunLocations = state.locations.filter((loc) => isLocationInDusunFeature(loc, feature));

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
      : `<p class="dusun-empty-note">Belum ada lokasi terpetakan di dusun ini. Gunakan tombol di bawah untuk mengusulkan lokasi baru.</p>`;

    const luasStr = Number.isFinite(props.luas_km2)
      ? `${formatNumberId(props.luas_km2, 2)} km²`
      : "Indikatif";
    const pctStr = Number.isFinite(props.persen_desa)
      ? `${formatNumberId(props.persen_desa, 1)}% luas desa`
      : "Bagian Desa Muncang";

    const elevRangeStr = (Number.isFinite(props.elevasi_min_mdpl) && Number.isFinite(props.elevasi_max_mdpl))
      ? `${props.elevasi_min_mdpl}–${props.elevasi_max_mdpl} mdpl`
      : "-";
    const elevAvgStr = Number.isFinite(props.elevasi_rata_mdpl)
      ? `rata-rata ${props.elevasi_rata_mdpl} mdpl`
      : "Copernicus DEM";

    const roadStr = Number.isFinite(props.jalan_km)
      ? `${formatNumberId(props.jalan_km, 2)} km`
      : "-";
    const riverNote = Number.isFinite(props.sungai_km) && props.sungai_km > 0
      ? `Ci Longgan ${formatNumberId(props.sungai_km, 2)} km`
      : "Jalan tercatat OSM";

    const kawilStr = props.kawil ? `Kepala Wilayah: ${props.kawil}` : "Desa Muncang, Kec. Sodonghilir";
    const adminStr = (Number.isFinite(props.jumlah_rw) && Number.isFinite(props.jumlah_rt))
      ? `${props.jumlah_rw} RW, ${props.jumlah_rt} RT`
      : "Profil 2026";

    const pop = getDusunPopInfo(props);
    const popPrefix = pop.isEstimate ? "± " : "";
    const popJiwaStr = pop.jiwa != null ? `${popPrefix}${formatNumberId(pop.jiwa, 0)} jiwa` : "-";
    const popSubStr = pop.kk != null
      ? `${popPrefix}${formatNumberId(pop.kk, 0)} KK${pop.isEstimate ? " (est. porsi RT)" : ""}`
      : (pop.isEstimate ? "estimasi porsi 36 RT" : "Profil Desa 2026");
    const popDensStr = pop.kepadatan != null ? `${popPrefix}${formatNumberId(pop.kepadatan, 0)} /km²` : "-";
    const popDensNote = pop.isEstimate ? "estimasi jiwa per km²" : "jiwa per km²";

    const eduObj = props.sarana_pendidikan || {};
    const hltObj = props.sarana_kesehatan || {};
    const eduParts = [];
    if (eduObj.paud_ra) eduParts.push(`PAUD/RA (${eduObj.paud_ra})`);
    if (eduObj.mda_tka) eduParts.push(`MDA/TKA (${eduObj.mda_tka})`);
    if (eduObj.sd_mi) eduParts.push(`SD/MI (${eduObj.sd_mi})`);
    if (eduObj.sltp_mts) eduParts.push(`SLTP/MTs (${eduObj.sltp_mts})`);
    if (eduObj.smk) eduParts.push(`SMK (${eduObj.smk})`);

    const hltParts = [];
    if (hltObj.posyandu) hltParts.push(`Posyandu (${hltObj.posyandu})`);
    if (hltObj.pustu) hltParts.push(`Pustu (${hltObj.pustu})`);
    if (hltObj.bidan) hltParts.push(`Bidan (${hltObj.bidan})`);
    if (hltObj.paraji) hltParts.push(`Paraji (${hltObj.paraji})`);

    dom.detailContent.innerHTML = `
      <div class="dusun-hero">
        <div class="dusun-silhouette-box">${buildDusunSilhouetteSvg(feature)}</div>
        <div class="dusun-hero-text">
          <h2 class="dusun-hero-title">${escapeHtml(name)}</h2>
          <p class="dusun-hero-sub">${escapeHtml(kawilStr)}</p>
        </div>
      </div>

      <dl class="dusun-metrics-grid is-six">
        <div class="dusun-metric-cell">
          <dt>Penduduk</dt>
          <dd>${escapeHtml(popJiwaStr)}<span class="dusun-metric-note">${escapeHtml(popSubStr)}</span></dd>
        </div>
        <div class="dusun-metric-cell">
          <dt>Kepadatan</dt>
          <dd>${escapeHtml(popDensStr)}<span class="dusun-metric-note">${escapeHtml(popDensNote)}</span></dd>
        </div>
        <div class="dusun-metric-cell">
          <dt>Administrasi</dt>
          <dd>${escapeHtml(adminStr)}<span class="dusun-metric-note">Profil Desa 2026</span></dd>
        </div>
        <div class="dusun-metric-cell">
          <dt>Luas Indikatif</dt>
          <dd>${escapeHtml(luasStr)}<span class="dusun-metric-note">${escapeHtml(pctStr)}</span></dd>
        </div>
        <div class="dusun-metric-cell">
          <dt>Elevasi Wilayah</dt>
          <dd>${escapeHtml(elevRangeStr)}<span class="dusun-metric-note">${escapeHtml(elevAvgStr)}</span></dd>
        </div>
        <div class="dusun-metric-cell">
          <dt>Jaringan Jalan</dt>
          <dd>${escapeHtml(roadStr)}<span class="dusun-metric-note">${escapeHtml(riverNote)}</span></dd>
        </div>
      </dl>

      <div class="detail-body">
        <dl class="dusun-official-list">
          <div class="dusun-official-row">
            <dt>Pendidikan</dt>
            <dd>${escapeHtml(eduParts.length ? eduParts.join(", ") : "Belum tercatat di Profil 2026")}</dd>
          </div>
          <div class="dusun-official-row">
            <dt>Kesehatan</dt>
            <dd>${escapeHtml(hltParts.length ? hltParts.join(", ") : "Belum tercatat di Profil 2026")}</dd>
          </div>
        </dl>

        <h3 class="dusun-loc-heading">Titik Terpetakan di ${escapeHtml(name)} (${dusunLocations.length} dari ${state.locations.length})</h3>
        ${listHtml}
        <div class="dusun-action-row">
          <button type="button" class="btn-outline" id="dusunSuggestBtn">Usulkan titik di ${escapeHtml(name)}</button>
        </div>
        <p class="dusun-disclaimer">
          Kepala Wilayah, RW/RT, pendidikan &amp; kesehatan bersumber dari Profil Desa 2026. ${pop.isEstimate ? "Angka penduduk & kepadatan dusun merupakan estimasi proporsional dari 5.887 jiwa berdasarkan porsi 36 RT hingga sensus per dusun tersedia." : "Angka penduduk berasal dari sensus per dusun Pemerintah Desa Muncang."}
        </p>
      </div>
    `;

    document.getElementById("dusunSuggestBtn")?.addEventListener("click", () => {
      const center = layer.getBounds().getCenter();
      startSuggestMode({ initialLatLng: center, suggestedDusun: name });
    });
    dom.detailContent.querySelectorAll("button[data-dusun-loc-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const locId = btn.getAttribute("data-dusun-loc-id");
        if (!state.showPins) {
          state.showPins = true;
          syncAll();
        }
        selectLocation(locId, { panToMarker: true, fromDusun: name });
      });
    });
  }

  function updateDetailSheetBar() {
    if (!dom.detailSheet || !dom.detailBackBtn || !dom.detailBackLabel) return;
    if (state.selectedDusunName) {
      dom.detailSheet.classList.add("is-dusun-view");
      dom.detailBackLabel.textContent = "Kembali ke Peta";
      dom.detailBackBtn.setAttribute("aria-label", "Kembali ke tampilan peta desa");
      return;
    }

    if (state.inspectMode && state.inspectLatLng) {
      dom.detailSheet.classList.add("is-dusun-view");
      dom.detailBackLabel.textContent = "Selesai Cek Wilayah";
      dom.detailBackBtn.setAttribute("aria-label", "Selesai cek wilayah dan kembali ke peta");
      return;
    }

    dom.detailSheet.classList.remove("is-dusun-view");
    if (state.returnToDusunName) {
      dom.detailBackLabel.textContent = `Kembali ke ${state.returnToDusunName}`;
      dom.detailBackBtn.setAttribute("aria-label", `Kembali ke ${state.returnToDusunName}`);
    } else {
      dom.detailBackLabel.textContent = "Kembali ke Peta";
      dom.detailBackBtn.setAttribute("aria-label", "Kembali ke tampilan peta");
    }
  }

  function setSheetExpanded(expanded) {
    if (!dom.detailSheet) return;
    const isExp = Boolean(expanded) && isMobile();
    dom.detailSheet.classList.toggle("is-expanded", isExp);
    if (dom.sheetExpandBtn) {
      dom.sheetExpandBtn.setAttribute("aria-expanded", String(isExp));
    }
  }

  function getMobilePeekSheetHeight() {
    return Math.round(window.innerHeight * 0.46);
  }

  function flyToLocationWithSheetOffset(loc) {
    if (!state.map || !loc) return;
    const targetZoom = Math.max(state.map.getZoom(), isMobile() ? 16 : 16.25);
    const pinPt = state.map.project([loc.lat, loc.lng], targetZoom);
    let shiftedPt = pinPt;

    if (isMobile()) {
      const sheetH = getMobilePeekSheetHeight();
      const topHudH = 66;
      const offsetY = Math.round((sheetH - topHudH) / 2);
      shiftedPt = L.point(pinPt.x, pinPt.y + offsetY);
    } else {
      // Desktop left detail sheet occupies ~370px; center pin in open right canvas
      shiftedPt = L.point(pinPt.x - 185, pinPt.y);
    }

    const targetCenter = state.map.unproject(shiftedPt, targetZoom);
    state.map.flyTo(targetCenter, targetZoom, {
      duration: prefersReducedMotion() ? 0 : 0.45
    });
  }

  function selectDusun(name) {
    const layer = state.dusunLayersByName.get(name);
    if (!layer) return;

    if (state.zenMode) setZenMode(false);
    if (state.measureMode) stopMeasurement();
    clearNearestLine();
    state.selectedId = null;
    state.returnToDusunName = null;
    state.selectedDusunName = name;
    syncUrlLocationParam(null);
    setOpenPanel(null);

    refreshDusunStyles();
    refreshMarkerStyles();
    renderDusunCard(name);
    updateDetailSheetBar();
    setSheetExpanded(false);
    dom.detailContent.scrollTop = 0;

    dom.detailSheet.hidden = false;
    dom.atlasStamp.hidden = true;
    dom.thematicLegend.hidden = true;

    const bounds = layer.getBounds();
    if (bounds && bounds.isValid()) {
      const fitOpts = isMobile()
        ? {
            paddingTopLeft: [18, 74],
            paddingBottomRight: [18, getMobilePeekSheetHeight() + 20],
            maxZoom: 15.5,
            animate: !prefersReducedMotion()
          }
        : {
            paddingTopLeft: [396, 72],
            paddingBottomRight: [56, 56],
            maxZoom: 16,
            animate: !prefersReducedMotion()
          };
      state.map.fitBounds(bounds, fitOpts);
    }
  }

  function fitToBoundary(animate = true) {
    if (!state.boundaryBounds || !state.boundaryBounds.isValid()) return;
    if (state.printMode) {
      state.map.fitBounds(state.boundaryBounds, { padding: [20, 20], animate });
      return;
    }
    if (isMobile()) {
      state.map.fitBounds(state.boundaryBounds, {
        paddingTopLeft: [16, 72],
        paddingBottomRight: [16, 78],
        animate
      });
      return;
    }
    state.map.fitBounds(state.boundaryBounds, { padding: [52, 52], animate });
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
        if (state.inspectMode) {
          inspectPointAt(evt.latlng.lat, evt.latlng.lng);
          return;
        }
        if (state.suggestMode) {
          setSuggestPoint(evt.latlng.lat, evt.latlng.lng);
          return;
        }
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
     1-Click Nearest Facility Finder
     ======================================================================== */

  function clearNearestLine() {
    if (state.nearestLineLayer) {
      state.nearestLineLayer.clearLayers();
    }
  }

  function findNearestByCategory(catId) {
    const candidates = state.locations.filter((loc) => loc.kategori === catId);
    if (!candidates.length) {
      showToast("Belum ada titik pada kategori tersebut.");
      return;
    }

    const kantorDesa = getVillageCenterLocation();
    let origin = state.userCoords;
    let originLabel = "posisi GPS Anda";

    if (!origin) {
      if (catId === "pemerintahan" && kantorDesa) {
        if (!state.showPins) {
          state.showPins = true;
          syncAll();
        }
        selectLocation(kantorDesa.id, { panToMarker: true });
        showToast("Menampilkan Kantor Desa Muncang.");
        return;
      }
      if (kantorDesa) {
        origin = { lat: kantorDesa.lat, lng: kantorDesa.lng };
        originLabel = "Kantor Desa";
      } else {
        const c = state.map.getCenter();
        origin = { lat: c.lat, lng: c.lng };
        originLabel = "pusat tampilan peta";
      }
    }

    let nearest = candidates[0];
    let bestDist = Infinity;
    candidates.forEach((loc) => {
      const d = haversineMeters(origin.lat, origin.lng, loc.lat, loc.lng);
      if (d < bestDist) {
        bestDist = d;
        nearest = loc;
      }
    });

    if (!state.showPins) {
      state.showPins = true;
      syncAll();
    }

    selectLocation(nearest.id, { panToMarker: false });

    clearNearestLine();
    if (bestDist > 20) {
      const lineColor = state.activeBasemap === "satellite" ? "#F2AF4A" : "#C86D14";
      L.polyline([[origin.lat, origin.lng], [nearest.lat, nearest.lng]], {
        pane: "vectorPane",
        color: lineColor,
        weight: 2.6,
        dashArray: "7 6",
        opacity: 0.92,
        interactive: false
      }).addTo(state.nearestLineLayer);

      L.circleMarker([origin.lat, origin.lng], {
        pane: "vectorPane",
        radius: 5,
        color: "#FFFFFF",
        weight: 2,
        fillColor: "#142B44",
        fillOpacity: 1,
        interactive: false
      }).addTo(state.nearestLineLayer);

      const pairBounds = L.latLngBounds([[origin.lat, origin.lng], [nearest.lat, nearest.lng]]);
      const fitOpts = isMobile()
        ? {
            paddingTopLeft: [36, 84],
            paddingBottomRight: [36, Math.min(Math.round(window.innerHeight * 0.56), 440)],
            maxZoom: 16,
            animate: !prefersReducedMotion()
          }
        : {
            paddingTopLeft: [400, 84],
            paddingBottomRight: [80, 80],
            maxZoom: 16,
            animate: !prefersReducedMotion()
          };
      state.map.fitBounds(pairBounds, fitOpts);
    } else {
      state.map.flyTo([nearest.lat, nearest.lng], 16, { duration: prefersReducedMotion() ? 0 : 0.4 });
    }

    const hint = state.userCoords ? "" : " (aktifkan GPS untuk ukur dari lokasi Anda)";
    showToast(`Terdekat dari ${originLabel}: ${nearest.nama} (${formatDistanceId(bestDist)})${hint}`);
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

    const hasCustomFilter =
      state.selectedCategory !== "all" ||
      state.thematicMode !== "none" ||
      !state.showPins ||
      state.showRoads ||
      !state.showRivers ||
      state.cutoutMode;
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
     Cek Wilayah & Kawilku (Point Administrative, Elevation & Nearest Report)
     ======================================================================== */

  function formatTravelEtaId(meters) {
    if (!Number.isFinite(meters)) return "";
    // Rural hillside road winding factor (~1.3x straight line)
    const roadM = meters * 1.3;
    if (meters <= 850) {
      const walkMin = Math.max(1, Math.round(roadM / 66.7));
      return `± ${walkMin} mnt jalan`;
    }
    const motorMin = Math.max(1, Math.round(roadM / 400));
    return `± ${motorMin} mnt motor`;
  }

  function findNearestFromPoint(lat, lng, predicate) {
    let best = null;
    let bestDist = Infinity;
    state.locations.forEach((loc) => {
      if (!predicate(loc)) return;
      const d = haversineMeters(lat, lng, loc.lat, loc.lng);
      if (d < bestDist) {
        bestDist = d;
        best = loc;
      }
    });
    return best ? { loc: best, dist: bestDist } : null;
  }

  function createInspectPinIcon() {
    return L.divIcon({
      className: "muncang-pin-wrap",
      iconSize: [34, 34],
      iconAnchor: [17, 17],
      html: `
        <svg width="34" height="34" viewBox="0 0 34 34" fill="none" aria-hidden="true">
          <circle cx="17" cy="17" r="14" fill="rgba(194, 94, 10, 0.16)" stroke="#C25E0A" stroke-width="2"/>
          <circle cx="17" cy="17" r="6" fill="#112236" stroke="#FFFFFF" stroke-width="2.2"/>
          <line x1="17" y1="1.5" x2="17" y2="7" stroke="#C25E0A" stroke-width="2" stroke-linecap="round"/>
          <line x1="17" y1="27" x2="17" y2="32.5" stroke="#C25E0A" stroke-width="2" stroke-linecap="round"/>
          <line x1="1.5" y1="17" x2="7" y2="17" stroke="#C25E0A" stroke-width="2" stroke-linecap="round"/>
          <line x1="27" y1="17" x2="32.5" y2="17" stroke="#C25E0A" stroke-width="2" stroke-linecap="round"/>
        </svg>
      `
    });
  }

  function clearInspectMarker() {
    if (state.inspectMarker && state.map) {
      state.map.removeLayer(state.inspectMarker);
    }
    state.inspectMarker = null;
  }

  function startInspectMode(options = {}) {
    if (state.measureMode) stopMeasurement();
    if (state.suggestMode) cancelSuggestMode();
    if (state.zenMode) setZenMode(false);
    dom.infoModalBackdrop.hidden = true;
    setOpenPanel(null);
    closeDetail();

    state.inspectMode = true;
    state.inspectLatLng = null;
    state.inspectElevationM = null;
    clearInspectMarker();

    dom.atlasStage.classList.add("is-inspecting");
    dom.startInspectBtn?.classList.add("is-active");
    if (dom.inspectBar) dom.inspectBar.hidden = false;
    if (dom.inspectBarValue) {
      dom.inspectBarValue.textContent = "Klik titik di peta atau tekan Posisi Saya";
    }

    if (options.latLng) {
      inspectPointAt(options.latLng.lat, options.latLng.lng);
    }
  }

  function stopInspectMode(options = {}) {
    state.inspectMode = false;
    state.inspectLatLng = null;
    state.inspectElevationM = null;
    state.inspectReqSeq += 1;
    clearInspectMarker();

    dom.atlasStage.classList.remove("is-inspecting");
    dom.startInspectBtn?.classList.remove("is-active");
    if (dom.inspectBar) dom.inspectBar.hidden = true;

    if (options.closeCard && !state.selectedId && !state.selectedDusunName) {
      setSheetExpanded(false);
      dom.detailSheet.hidden = true;
      dom.detailSheet.classList.remove("is-dusun-view");
      dom.atlasStamp.hidden = false;
      renderThematicLegend();
    }
  }

  async function fetchPointElevation(lat, lng, seq) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 3500) : null;
    try {
      const url = `https://api.open-meteo.com/v1/elevation?latitude=${lat.toFixed(5)}&longitude=${lng.toFixed(5)}`;
      const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (!res.ok) return;
      const data = await res.json();
      const val = Array.isArray(data.elevation) ? Number(data.elevation[0]) : NaN;
      if (!Number.isFinite(val) || seq !== state.inspectReqSeq || !state.inspectMode) return;

      const rounded = Math.round(val);
      state.inspectElevationM = rounded;
      const valEl = document.getElementById("inspectElevVal");
      const noteEl = document.getElementById("inspectElevNote");
      if (valEl) valEl.textContent = `${formatNumberId(rounded, 0)} mdpl`;
      if (noteEl) noteEl.textContent = "Copernicus DEM 90m (titik ini)";
    } catch (_err) {
      const noteEl = document.getElementById("inspectElevNote");
      if (noteEl && seq === state.inspectReqSeq) {
        noteEl.textContent = "Rata-rata dusun (Copernicus DEM)";
      }
    } finally {
      if (timer) window.clearTimeout(timer);
    }
  }

  function inspectPointAt(lat, lng) {
    if (!state.map) return;
    const seq = ++state.inspectReqSeq;
    state.inspectMode = true;
    state.inspectLatLng = L.latLng(lat, lng);
    state.inspectElevationM = null;
    state.selectedId = null;
    state.selectedDusunName = null;
    state.returnToDusunName = null;
    clearNearestLine();
    setOpenPanel(null);
    refreshDusunStyles();
    refreshMarkerStyles();

    dom.atlasStage.classList.add("is-inspecting");
    dom.startInspectBtn?.classList.add("is-active");
    if (dom.inspectBar) dom.inspectBar.hidden = true;

    clearInspectMarker();
    state.inspectMarker = L.marker([lat, lng], {
      icon: createInspectPinIcon(),
      zIndexOffset: 760,
      interactive: false
    }).addTo(state.map);

    const inVillage = isPointInVillageBoundary(lat, lng);
    const dusunName = inVillage ? detectDusunAtLatLng(lat, lng) : null;
    const dusunFeature = dusunName ? state.dusunFeaturesByName.get(dusunName) : null;
    const props = dusunFeature ? (dusunFeature.properties || {}) : null;
    const pop = props ? getDusunPopInfo(props) : null;
    const coordStr = formatCoords(lat, lng);

    const nearestKantor = findNearestFromPoint(lat, lng, (loc) => loc.id === CFG.villageCenterRefId);
    const nearestHealth = findNearestFromPoint(lat, lng, (loc) => loc.kategori === "kesehatan");
    const nearestSchool = findNearestFromPoint(lat, lng, (loc) => loc.kategori === "pendidikan");
    const nearestMosque = findNearestFromPoint(lat, lng, (loc) => loc.kategori === "keagamaan");
    const nearestRows = [
      nearestKantor ? { role: "Kantor Pemerintahan Desa", ...nearestKantor } : null,
      nearestHealth ? { role: "Fasilitas Kesehatan Terdekat", ...nearestHealth } : null,
      nearestSchool ? { role: "Sekolah / Madrasah Terdekat", ...nearestSchool } : null,
      nearestMosque ? { role: "Masjid Terdekat", ...nearestMosque } : null
    ].filter(Boolean);

    const heroKicker = inVillage
      ? "Dalam Wilayah Desa Muncang (Batas BIG 2023)"
      : "Di Luar Batas Administrasi Desa Muncang";
    const heroTitle = dusunName
      ? dusunName
      : (inVillage ? "Wilayah Desa Muncang" : "Luar Wilayah Desa Muncang");
    const heroSub = props
      ? `Kepala Wilayah: ${props.kawil || "-"} · ${props.jumlah_rw || "-"} RW, ${props.jumlah_rt || "-"} RT`
      : (nearestKantor
          ? `± ${formatDistanceId(nearestKantor.dist)} dari Kantor Desa Muncang`
          : "Kec. Sodonghilir, Kab. Tasikmalaya");

    const initElevVal = props && Number.isFinite(props.elevasi_rata_mdpl)
      ? `± ${props.elevasi_rata_mdpl} mdpl`
      : "Memuat...";
    const initElevNote = props && Number.isFinite(props.elevasi_rata_mdpl)
      ? "Mengambil elevasi titik eksak..."
      : "Copernicus DEM 90m";

    const kantorDistStr = nearestKantor ? `± ${formatDistanceId(nearestKantor.dist)}` : "-";
    const kantorEtaStr = nearestKantor ? formatTravelEtaId(nearestKantor.dist) : "Jarak garis lurus";

    const metricsHtml = props
      ? `
        <dl class="dusun-metrics-grid">
          <div class="dusun-metric-cell">
            <dt>Ketinggian Tanah</dt>
            <dd><span id="inspectElevVal">${escapeHtml(initElevVal)}</span><span class="dusun-metric-note" id="inspectElevNote">${escapeHtml(initElevNote)}</span></dd>
          </div>
          <div class="dusun-metric-cell">
            <dt>Ke Kantor Desa</dt>
            <dd>${escapeHtml(kantorDistStr)}<span class="dusun-metric-note">${escapeHtml(kantorEtaStr)}</span></dd>
          </div>
          <div class="dusun-metric-cell">
            <dt>Penduduk Dusun</dt>
            <dd>${escapeHtml(pop && pop.jiwa != null ? `${pop.isEstimate ? "± " : ""}${formatNumberId(pop.jiwa, 0)} jiwa` : "-")}<span class="dusun-metric-note">${escapeHtml(pop && pop.kepadatan != null ? `${pop.isEstimate ? "± " : ""}${formatNumberId(pop.kepadatan, 0)} /km²` : "Profil Desa 2026")}</span></dd>
          </div>
          <div class="dusun-metric-cell">
            <dt>Rentang Elevasi Dusun</dt>
            <dd>${escapeHtml(Number.isFinite(props.elevasi_min_mdpl) && Number.isFinite(props.elevasi_max_mdpl) ? `${props.elevasi_min_mdpl}–${props.elevasi_max_mdpl} mdpl` : "-")}<span class="dusun-metric-note">${escapeHtml(Number.isFinite(props.luas_km2) ? `Luas ${formatNumberId(props.luas_km2, 2)} km²` : "Copernicus DEM")}</span></dd>
          </div>
        </dl>
      `
      : `
        <dl class="dusun-metrics-grid">
          <div class="dusun-metric-cell">
            <dt>Ketinggian Tanah</dt>
            <dd><span id="inspectElevVal">${escapeHtml(initElevVal)}</span><span class="dusun-metric-note" id="inspectElevNote">${escapeHtml(initElevNote)}</span></dd>
          </div>
          <div class="dusun-metric-cell">
            <dt>Ke Kantor Desa</dt>
            <dd>${escapeHtml(kantorDistStr)}<span class="dusun-metric-note">${escapeHtml(kantorEtaStr)}</span></dd>
          </div>
        </dl>
      `;

    const nearestListHtml = nearestRows.length
      ? `<ul class="inspect-nearest-list">
          ${nearestRows.map((item) => `
            <li class="inspect-nearest-item">
              <button type="button" class="inspect-nearest-btn" data-inspect-loc-id="${escapeHtml(item.loc.id)}">
                <span class="inspect-nearest-left">
                  <span class="inspect-nearest-role">${escapeHtml(item.role)}</span>
                  <span class="inspect-nearest-name">${escapeHtml(item.loc.nama)}</span>
                </span>
                <span class="inspect-nearest-right">
                  <span class="inspect-nearest-dist">± ${escapeHtml(formatDistanceId(item.dist))}</span>
                  <span class="inspect-nearest-eta">${escapeHtml(formatTravelEtaId(item.dist))}</span>
                </span>
              </button>
            </li>
          `).join("")}
        </ul>`
      : "";

    dom.detailContent.innerHTML = `
      <div class="inspect-hero${inVillage ? "" : " is-outside"}">
        <span class="inspect-hero-kicker">${escapeHtml(heroKicker)}</span>
        <h2 class="inspect-hero-title">${escapeHtml(heroTitle)}</h2>
        <p class="inspect-hero-sub">${escapeHtml(heroSub)}</p>
        <p class="inspect-coords-line">Koordinat: ${escapeHtml(coordStr)}</p>
      </div>

      ${metricsHtml}

      <div class="detail-body">
        <h3 class="dusun-loc-heading">Fasilitas Terdekat dari Titik Ini</h3>
        ${nearestListHtml}

        <div class="inspect-actions">
          ${dusunName ? `<button type="button" class="btn-primary" id="inspectOpenDusunBtn">Lihat Profil ${escapeHtml(dusunName)}</button>` : ""}
          <div class="inspect-actions-row">
            <button type="button" class="btn-outline" id="inspectCopySummaryBtn">Salin Info Wilayah</button>
            <button type="button" class="btn-outline" id="inspectGpsBtn">Cek Posisi GPS</button>
          </div>
          <button type="button" class="detail-correct-btn" id="inspectSuggestHereBtn">Usulkan lokasi baru tepat di titik ini</button>
        </div>

        <p class="inspect-tip">
          Klik titik lain di peta kapan saja untuk mengecek dusun, Kepala Wilayah, ketinggian tanah, dan fasilitas terdekatnya.
        </p>
      </div>
    `;

    document.getElementById("inspectOpenDusunBtn")?.addEventListener("click", () => {
      if (!dusunName) return;
      stopInspectMode();
      selectDusun(dusunName);
    });

    document.getElementById("inspectCopySummaryBtn")?.addEventListener("click", () => {
      const elevSummary = state.inspectElevationM != null
        ? `${state.inspectElevationM} mdpl`
        : (props && Number.isFinite(props.elevasi_rata_mdpl) ? `± ${props.elevasi_rata_mdpl} mdpl` : "-");
      const lines = [
        "CEK WILAYAH — PETA DIGITAL DESA MUNCANG",
        `Wilayah: ${dusunName ? `${dusunName}, Desa Muncang, Kec. Sodonghilir` : (inVillage ? "Desa Muncang, Kec. Sodonghilir" : "Di luar batas Desa Muncang (BIG 2023)")}`,
        props && props.kawil ? `Kepala Wilayah: ${props.kawil} (${props.jumlah_rw} RW, ${props.jumlah_rt} RT)` : null,
        `Ketinggian: ${elevSummary}`,
        `Koordinat: ${coordStr}`,
        nearestKantor ? `Jarak ke Kantor Desa: ± ${formatDistanceId(nearestKantor.dist)} (${formatTravelEtaId(nearestKantor.dist)})` : null,
        nearestSchool ? `Sekolah Terdekat: ${nearestSchool.loc.nama} (± ${formatDistanceId(nearestSchool.dist)})` : null,
        `Google Maps: https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`
      ].filter(Boolean).join("\n");

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(lines)
          .then(() => showToast("Info wilayah & Kawil disalin."))
          .catch(() => showToast("Gagal menyalin info wilayah."));
      } else {
        showToast(`${heroTitle} — ${coordStr}`);
      }
    });

    document.getElementById("inspectGpsBtn")?.addEventListener("click", () => {
      locateUser((gLat, gLng) => {
        inspectPointAt(gLat, gLng);
      });
    });

    document.getElementById("inspectSuggestHereBtn")?.addEventListener("click", () => {
      stopInspectMode();
      startSuggestMode({ initialLatLng: L.latLng(lat, lng), suggestedDusun: dusunName });
    });

    dom.detailContent.querySelectorAll("button[data-inspect-loc-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const locId = btn.getAttribute("data-inspect-loc-id");
        stopInspectMode();
        if (!state.showPins) {
          state.showPins = true;
          syncAll();
        }
        selectLocation(locId, { panToMarker: true });
      });
    });

    updateDetailSheetBar();
    setSheetExpanded(false);
    dom.detailContent.scrollTop = 0;
    dom.detailSheet.hidden = false;
    dom.atlasStamp.hidden = true;
    dom.thematicLegend.hidden = true;

    flyToLocationWithSheetOffset({ lat, lng });
    fetchPointElevation(lat, lng, seq);
  }

  /* ========================================================================
     Distance & Area Measurement Tool
     ======================================================================== */

  function startMeasurement(mode) {
    if (state.inspectMode) stopInspectMode();
    if (state.suggestMode) cancelSuggestMode();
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
        pane: "vectorPane",
        color,
        weight: 2.5,
        fillColor: color,
        fillOpacity: 0.2,
        dashArray: "6 5",
        interactive: false
      }).addTo(state.measureLayerGroup);
    } else if (pts.length >= 2) {
      L.polyline(pts, {
        pane: "vectorPane",
        color,
        weight: 3,
        dashArray: "6 5",
        interactive: false
      }).addTo(state.measureLayerGroup);
    }

    pts.forEach((pt) => {
      L.circleMarker(pt, {
        pane: "vectorPane",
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

  /* ========================================================================
     Usulkan Lokasi / Koreksi Data (Zero-Backend Community Contribution)
     ======================================================================== */

  function populateSuggestCategories() {
    if (!dom.suggestKategoriSelect) return;
    dom.suggestKategoriSelect.innerHTML = CFG.categories
      .map((cat) => `<option value="${cat.id}">${escapeHtml(cat.label)}</option>`)
      .join("");
  }

  function createSuggestPinIcon() {
    return L.divIcon({
      className: "muncang-pin-wrap",
      iconSize: [34, 42],
      iconAnchor: [17, 40],
      html: `
        <svg width="34" height="42" viewBox="0 0 34 42" fill="none" aria-hidden="true">
          <ellipse cx="17" cy="40" rx="6.5" ry="2" fill="rgba(20,43,68,0.28)"/>
          <path d="M17 2C8.72 2 2 8.72 2 17C2 27.3 14.8 37.2 16.3 38.4C16.72 38.72 17.28 38.72 17.7 38.4C19.2 37.2 32 27.3 32 17C32 8.72 25.28 2 17 2Z" fill="#C86D14" stroke="#FFFFFF" stroke-width="2.4"/>
          <circle cx="17" cy="17" r="5" fill="#FFFFFF"/>
        </svg>
      `
    });
  }

  function startSuggestMode(options = {}) {
    if (state.inspectMode) stopInspectMode();
    if (state.measureMode) stopMeasurement();
    if (state.zenMode) setZenMode(false);
    dom.infoModalBackdrop.hidden = true;
    setOpenPanel(null);
    closeDetail();

    state.suggestCorrectionTarget = options.correctionLoc || null;
    state.suggestMode = true;
    state.suggestLatLng = null;
    clearSuggestMarker();

    dom.atlasStage.classList.add("is-suggesting");
    dom.suggestBar.hidden = false;
    dom.suggestBarMode.textContent = state.suggestCorrectionTarget
      ? `Koreksi Posisi: ${state.suggestCorrectionTarget.nama}`
      : "Usulkan Lokasi Baru";
    dom.suggestBarValue.textContent = "Klik titik pada peta atau gunakan GPS";
    dom.suggestContinueBtn.disabled = true;

    if (options.initialLatLng) {
      setSuggestPoint(options.initialLatLng.lat, options.initialLatLng.lng);
    }
  }

  function clearSuggestMarker() {
    if (state.suggestMarker) {
      state.map.removeLayer(state.suggestMarker);
      state.suggestMarker = null;
    }
  }

  function cancelSuggestMode() {
    state.suggestMode = false;
    state.suggestLatLng = null;
    state.suggestCorrectionTarget = null;
    clearSuggestMarker();
    dom.atlasStage.classList.remove("is-suggesting");
    dom.suggestBar.hidden = true;
    dom.suggestModalBackdrop.hidden = true;
  }

  function setSuggestPoint(lat, lng) {
    state.suggestLatLng = { lat: Number(lat), lng: Number(lng) };
    const dusun = detectDusunAtLatLng(lat, lng);
    const inside = isPointInVillageBoundary(lat, lng);

    if (state.suggestMarker) {
      state.suggestMarker.setLatLng([lat, lng]);
    } else {
      state.suggestMarker = L.marker([lat, lng], {
        draggable: true,
        icon: createSuggestPinIcon(),
        zIndexOffset: 700
      }).addTo(state.map);
      state.suggestMarker.on("dragend", () => {
        const p = state.suggestMarker.getLatLng();
        setSuggestPoint(p.lat, p.lng);
      });
    }

    const regionText = dusun || (inside ? "Desa Muncang" : "Di luar batas Desa Muncang");
    dom.suggestBarValue.textContent = `${formatCoords(lat, lng)} — ${regionText}`;
    dom.suggestContinueBtn.disabled = false;
  }

  function openSuggestModal(prefillLoc = null) {
    if (prefillLoc) {
      state.suggestCorrectionTarget = prefillLoc;
      state.suggestLatLng = { lat: prefillLoc.lat, lng: prefillLoc.lng };
      dom.infoModalBackdrop.hidden = true;
      setOpenPanel(null);
      closeDetail();
    }
    if (!state.suggestLatLng) return;

    const { lat, lng } = state.suggestLatLng;
    const detectedDusun = detectDusunAtLatLng(lat, lng);
    const inside = isPointInVillageBoundary(lat, lng);
    const target = state.suggestCorrectionTarget;

    dom.suggestModalTitle.textContent = target ? "Laporkan Koreksi Data" : "Usulkan Lokasi Baru";
    dom.suggestModalSub.textContent = target
      ? `Perbarui informasi atau posisi untuk ${target.nama}`
      : "Kirim titik lokasi beserta koordinat akurat ke pengelola peta desa";

    dom.suggestCoordDisplay.textContent = formatCoords(lat, lng);
    dom.suggestDusunDisplay.textContent = detectedDusun || (inside ? "Desa Muncang" : "Luar Batas Desa Muncang");
    dom.suggestOutsideNote.hidden = inside;

    dom.suggestNamaInput.value = target ? target.nama : "";
    dom.suggestKategoriSelect.value = target ? target.kategori : "ekonomi_umkm";
    dom.suggestDusunInput.value = target ? target.dusun : (detectedDusun || "");
    dom.suggestCatatanInput.value = "";
    dom.suggestKontakInput.value = target ? (target.kontak || "") : "";
    dom.suggestFormError.hidden = true;

    dom.suggestBar.hidden = true;
    dom.atlasStage.classList.remove("is-suggesting");
    state.suggestMode = false;
    dom.suggestModalBackdrop.hidden = false;
    dom.suggestNamaInput.focus();
  }

  function buildSuggestionPayload() {
    const nama = dom.suggestNamaInput.value.trim();
    if (!nama) {
      dom.suggestFormError.textContent = "Nama lokasi wajib diisi.";
      dom.suggestFormError.hidden = false;
      dom.suggestNamaInput.focus();
      return null;
    }
    dom.suggestFormError.hidden = true;

    const catId = dom.suggestKategoriSelect.value || "ekonomi_umkm";
    const cat = CATEGORY_MAP.get(catId) || CFG.categories[0];
    const dusun = dom.suggestDusunInput.value.trim() || "Desa Muncang";
    const catatan = dom.suggestCatatanInput.value.trim();
    const kontak = dom.suggestKontakInput.value.trim();
    const { lat, lng } = state.suggestLatLng;
    const isCorrection = Boolean(state.suggestCorrectionTarget);
    const today = new Date().toISOString().slice(0, 10);

    const slug = nama.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24) || "usulan";
    const featureId = isCorrection ? state.suggestCorrectionTarget.id : `${catId.slice(0, 3)}-${slug}`;

    const geojson = {
      type: "FeatureCollection",
      metadata: {
        tipe: isCorrection ? "koreksi_warga" : "usulan_warga",
        sumber_aplikasi: CFG.publicUrl,
        tanggal_kirim: today
      },
      features: [
        {
          type: "Feature",
          properties: {
            id: featureId,
            nama,
            kategori: catId,
            subkategori: cat.label,
            dusun,
            alamat: `${dusun}, Desa Muncang, Kec. Sodonghilir, Kab. Tasikmalaya`,
            deskripsi: catatan || (isCorrection ? "Koreksi data dari warga." : "Usulan titik lokasi dari warga Desa Muncang."),
            foto: "",
            kontak,
            jam_operasional: "",
            sumber: isCorrection ? "Koreksi Warga via Peta Digital" : "Usulan Warga via Peta Digital",
            status_data: "terverifikasi_lapangan",
            tanggal_survei: today
          },
          geometry: {
            type: "Point",
            coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))]
          }
        }
      ]
    };

    const gmapsLink = `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
    const lines = [
      isCorrection ? "[KOREKSI DATA — PETA DESA MUNCANG]" : "[USULAN LOKASI — PETA DESA MUNCANG]",
      `Nama: ${nama}`,
      `Kategori: ${cat.label}`,
      `Wilayah: ${dusun}`,
      `Koordinat: ${lat.toFixed(6)}, ${lng.toFixed(6)}`,
      `Pratinjau Peta: ${gmapsLink}`
    ];
    if (catatan) lines.push(`Keterangan: ${catatan}`);
    if (kontak) lines.push(`Kontak: ${kontak}`);
    lines.push(`Dikirim dari: ${CFG.publicUrl}`);

    return {
      nama,
      slug,
      reportText: lines.join("\n"),
      geojson
    };
  }

  /* ========================================================================
     Cartographic Print Mode (A4/A3 Landscape Ready + Dynamic Scale + QR)
     ======================================================================== */

  function updatePrintScaleBar() {
    if (!state.map || !dom.printScaleBar) return;
    const centerLat = state.map.getCenter().lat;
    const zoom = state.map.getZoom();
    const metersPerPixel = (156543.03392 * Math.cos((centerLat * Math.PI) / 180)) / Math.pow(2, zoom);

    // Target bar width around 90-140px with clean round geographic distances
    const niceSteps = [50, 100, 200, 250, 500, 1000, 2000, 5000];
    let chosenMeters = 500;
    for (const step of niceSteps) {
      const px = step / metersPerPixel;
      if (px >= 76 && px <= 155) {
        chosenMeters = step;
        break;
      }
      if (px < 76) chosenMeters = step;
    }

    const barWidthPx = Math.max(68, Math.min(160, Math.round(chosenMeters / metersPerPixel)));
    dom.printScaleBar.style.width = `${barWidthPx}px`;
    dom.printScaleMid.textContent = formatDistanceId(chosenMeters / 2);
    dom.printScaleMax.textContent = formatDistanceId(chosenMeters);

    const approxDenom = Math.round((metersPerPixel * 96) / 0.0254);
    const roundedDenom = Math.max(1000, Math.round(approxDenom / 500) * 500);
    dom.printScaleCaption.textContent = `Skala indikatif 1 : ${roundedDenom.toLocaleString("id-ID")}`;
  }

  function renderPrintFooterMeta() {
    const legendItems = [
      `<span class="print-leg-item"><span class="print-leg-line" style="border-top-color:#142B44;border-top-width:3px;"></span>Batas Desa (BIG 2023)</span>`
    ];
    if (state.showDusun) {
      legendItems.push(`<span class="print-leg-item"><span class="print-leg-line" style="border-top-color:#142B44;border-top-style:dashed;"></span>Batas 9 Dusun (Indikatif)</span>`);
    }
    if (state.showRivers) {
      legendItems.push(`<span class="print-leg-item"><span class="print-leg-line" style="border-top-color:#1D6FA5;"></span>Sungai Ci Longgan</span>`);
    }
    if (state.showRoads) {
      legendItems.push(`<span class="print-leg-item"><span class="print-leg-line" style="border-top-color:#C86D14;"></span>Jaringan Jalan (OSM)</span>`);
    }

    if (state.thematicMode !== "none") {
      const m = THEMATIC_MAP.get(state.thematicMode);
      if (m && m.ramp) {
        const domain = getThematicDomain(state.thematicMode);
        legendItems.push(
          `<span class="print-leg-item"><span class="print-leg-swatch" style="background:${m.ramp[0]};border:1px solid #142B44;"></span><span class="print-leg-swatch" style="background:${m.ramp[2]};"></span><span class="print-leg-swatch" style="background:${m.ramp[4]};"></span>Tematik: ${escapeHtml(m.label)} (${escapeHtml(formatThematicCompact(domain.min, m))} – ${escapeHtml(formatThematicCompact(domain.max, m))})</span>`
        );
      }
    }

    if (state.showPins) {
      const counts = new Map();
      getFilteredLocations().forEach((loc) => {
        counts.set(loc.kategori, (counts.get(loc.kategori) || 0) + 1);
      });
      CFG.categories.forEach((cat) => {
        const c = counts.get(cat.id) || 0;
        if (c > 0) {
          legendItems.push(
            `<span class="print-leg-item"><span class="print-leg-swatch" style="background:${cat.color};border-radius:50%;"></span>${escapeHtml(cat.shortLabel)} (${c})</span>`
          );
        }
      });
    }

    dom.printLegendContent.innerHTML = legendItems.join("");

    const dateStr = new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(new Date());

    const basemapLabel = CFG.basemaps[state.activeBasemap]?.label || "Peta";
    dom.printMetaContent.innerHTML = `
      Profil Desa Muncang 2026 (9 Dusun, 18 RW, 36 RT; 5.887 jiwa, 2.002 KK; luas profil 926,5 ha).
      Batas Administrasi: BIG Verifikasi Teknis 2023 (BA 31.2/PBW/IGD.04.05/8/2023, poligon 8,97 km²).
      Jalan (21,37 km), Sungai Ci Longgan (3,50 km), Elevasi Copernicus DEM (250–731 mdpl). Peta dasar: ${escapeHtml(basemapLabel)}.
      Dicetak ${escapeHtml(dateStr)} — KKN Universitas Siliwangi &amp; Pemerintah Desa Muncang.
    `;
  }

  /* ========================================================================
     Official Village Profile Dossier (Profil Desa Muncang Tahun 2026)
     ======================================================================== */

  function setDossierTab(tabId) {
    state.activeDossierTab = tabId;
    const panels = {
      summary: dom.dossierPanelSummary,
      economy: dom.dossierPanelEconomy,
      gov: dom.dossierPanelGov,
      data: dom.dossierPanelData
    };

    dom.dossierTabs?.querySelectorAll("button[data-dossier-tab]").forEach((btn) => {
      const isMatch = btn.getAttribute("data-dossier-tab") === tabId;
      btn.classList.toggle("is-active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
    });

    Object.entries(panels).forEach(([key, panel]) => {
      if (panel) panel.hidden = key !== tabId;
    });

    if (dom.dossierScrollBody) {
      dom.dossierScrollBody.scrollTop = 0;
    }
  }

  function renderVillageProfileDossier(profile) {
    if (!profile) return;

    // Tab 2: Ekonomi, BUMDesa, Potensi & Infrastruktur
    if (dom.dossierEconomyContent) {
      const potensi = Array.isArray(profile.potensi_unggulan) ? profile.potensi_unggulan : [];
      const bum = profile.bumdesa || {};
      const unitUsaha = Array.isArray(bum.unit_usaha) ? bum.unit_usaha : [];
      const pengurusBum = Array.isArray(bum.pengurus) ? bum.pengurus : [];
      const eko = Array.isArray(profile.sarana_ekonomi) ? profile.sarana_ekonomi : [];
      const infra = profile.infrastruktur || {};
      const roads = Array.isArray(infra.jalan_roda_4) ? infra.jalan_roda_4 : [];
      const bridges = Array.isArray(infra.jembatan) ? infra.jembatan : [];
      const dams = Array.isArray(infra.dam_pertanian) ? infra.dam_pertanian : [];
      const totalRoadM = roads.reduce((acc, r) => acc + (Number(r.panjang_m) || 0), 0);

      dom.dossierEconomyContent.innerHTML = `
        <section class="dossier-block">
          <h3 class="info-section-title">Potensi &amp; Produk Unggulan Desa</h3>
          <div class="potensi-list">
            ${potensi.map((item) => `
              <article class="potensi-item">
                <h4 class="potensi-judul">${escapeHtml(item.judul)}</h4>
                <p class="potensi-sektor">${escapeHtml(item.sektor)}</p>
                <p class="potensi-desc">${escapeHtml(item.deskripsi)}</p>
              </article>
            `).join("")}
          </div>
        </section>

        <section class="dossier-block">
          <h3 class="info-section-title">${escapeHtml(bum.nama || "BUM Desa")}</h3>
          <p class="dossier-submeta">SK Kepengurusan No. ${escapeHtml(bum.nomor_sk || "-")} &bull; Periode ${escapeHtml(bum.periode || "-")}</p>
          <p class="dossier-copy">${escapeHtml(bum.deskripsi || "")}</p>
          <ul class="bumdes-units">
            ${unitUsaha.map((u) => `
              <li>
                <strong>${escapeHtml(u.nama)}</strong>
                <span>${escapeHtml(u.deskripsi)}</span>
              </li>
            `).join("")}
          </ul>
          <details class="infra-accordion">
            <summary>Susunan Kepengurusan BUMDesa (${pengurusBum.length} orang)</summary>
            <table class="civic-table">
              <thead><tr><th>Jabatan</th><th>Nama</th></tr></thead>
              <tbody>
                ${pengurusBum.map((p) => `<tr><td>${escapeHtml(p.jabatan)}</td><td><strong>${escapeHtml(p.nama)}</strong></td></tr>`).join("")}
              </tbody>
            </table>
          </details>
        </section>

        <section class="dossier-block">
          <h3 class="info-section-title">Sarana Ekonomi &amp; Tenaga Kerja (Profil 2026)</h3>
          <table class="civic-table">
            <thead>
              <tr>
                <th>Sektor / Potensi</th>
                <th class="is-num">Unit</th>
                <th class="is-num">Tenaga Kerja</th>
              </tr>
            </thead>
            <tbody>
              ${eko.map((row) => `
                <tr>
                  <td>${escapeHtml(row.jenis)}</td>
                  <td class="is-num">${row.unit != null ? formatNumberId(row.unit, 0) : "—"}</td>
                  <td class="is-num">${formatNumberId(row.tenaga_kerja, 0)} org</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </section>

        <section class="dossier-block">
          <h3 class="info-section-title">Inventaris Infrastruktur Desa (Profil 2026)</h3>
          <div class="infra-stack">
            <details class="infra-accordion">
              <summary>12 Ruas Jalan Roda 4 (${formatNumberId(Math.round((totalRoadM / 1000) * 100) / 100, 2)} km)</summary>
              <table class="civic-table">
                <thead><tr><th>Ruas Jalan</th><th class="is-num">Panjang</th><th>Konstruksi</th></tr></thead>
                <tbody>
                  ${roads.map((r) => `
                    <tr>
                      <td>${escapeHtml(r.ruas)}</td>
                      <td class="is-num">${formatNumberId(r.panjang_m, 0)} m</td>
                      <td>${escapeHtml(r.konstruksi)}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </details>

            <details class="infra-accordion">
              <summary>${bridges.length} Jembatan Permanen</summary>
              <table class="civic-table">
                <thead><tr><th>Nama Jembatan</th><th class="is-num">Panjang</th><th>Konstruksi</th></tr></thead>
                <tbody>
                  ${bridges.map((b) => `
                    <tr>
                      <td>${escapeHtml(b.nama)}</td>
                      <td class="is-num">${formatNumberId(b.panjang_m, 0)} m</td>
                      <td>${escapeHtml(b.konstruksi)}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </details>

            <details class="infra-accordion">
              <summary>${dams.length} Dam / Sumber Air Pertanian</summary>
              <table class="civic-table">
                <thead><tr><th>Nama Dam</th><th class="is-num">Lebar</th><th>Konstruksi</th></tr></thead>
                <tbody>
                  ${dams.map((d) => `
                    <tr>
                      <td>${escapeHtml(d.nama)}</td>
                      <td class="is-num">${formatNumberId(d.lebar_m, 0)} m</td>
                      <td>${escapeHtml(d.konstruksi)}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </details>
          </div>
        </section>
      `;
    }

    // Tab 3: Pemerintahan Desa, 9 Kepala Wilayah (Clickable to Map!), BPD & Arah Kebijakan
    if (dom.dossierGovContent) {
      const gov = profile.pemerintahan || {};
      const perangkat = Array.isArray(gov.pimpinan_perangkat) ? gov.pimpinan_perangkat : [];
      const kawils = Array.isArray(gov.kepala_wilayah) ? gov.kepala_wilayah : [];
      const bpd = Array.isArray(gov.bpd) ? gov.bpd : [];
      const policy = profile.kebijakan_pembangunan || {};
      const misi = Array.isArray(policy.misi) ? policy.misi : [];
      const prioritas = Array.isArray(policy.prioritas) ? policy.prioritas : [];

      dom.dossierGovContent.innerHTML = `
        <section class="dossier-block">
          <h3 class="info-section-title">9 Kepala Wilayah (Klik untuk Fokus ke Dusun)</h3>
          <ul class="kawil-list">
            ${kawils.map((k) => `
              <li>
                <button type="button" class="kawil-btn" data-focus-dusun="${escapeHtml(k.dusun)}">
                  <span class="kawil-main">
                    <strong>${escapeHtml(k.dusun)}</strong>
                    <span>${escapeHtml(k.nama)}</span>
                  </span>
                  <span class="kawil-meta">${k.rw} RW, ${k.rt} RT</span>
                </button>
              </li>
            `).join("")}
          </ul>
        </section>

        <section class="dossier-block">
          <h3 class="info-section-title">Aparatur Pemerintah Desa (${perangkat.length} orang)</h3>
          <table class="civic-table">
            <thead><tr><th>Jabatan</th><th>Nama</th></tr></thead>
            <tbody>
              ${perangkat.map((p) => `<tr><td>${escapeHtml(p.jabatan)}</td><td><strong>${escapeHtml(p.nama)}</strong></td></tr>`).join("")}
            </tbody>
          </table>
        </section>

        <section class="dossier-block">
          <details class="infra-accordion">
            <summary>Badan Permusyawaratan Desa / BPD (${bpd.length} orang)</summary>
            <table class="civic-table">
              <thead><tr><th>Jabatan</th><th>Nama</th></tr></thead>
              <tbody>
                ${bpd.map((p) => `<tr><td>${escapeHtml(p.jabatan)}</td><td><strong>${escapeHtml(p.nama)}</strong></td></tr>`).join("")}
              </tbody>
            </table>
          </details>
        </section>

        <section class="dossier-block">
          <h3 class="info-section-title">Misi &amp; Arah Pembangunan (5 Tahun)</h3>
          <ul class="policy-list">
            ${misi.map((m) => `<li>${escapeHtml(m)}</li>`).join("")}
          </ul>
          <details class="infra-accordion">
            <summary>Prioritas Pembangunan Desa (${prioritas.length} program)</summary>
            <ul class="policy-list is-nested">
              ${prioritas.map((pr) => `<li>${escapeHtml(pr)}</li>`).join("")}
            </ul>
          </details>
        </section>
      `;

      dom.dossierGovContent.querySelectorAll("button[data-focus-dusun]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const dusunName = btn.getAttribute("data-focus-dusun");
          dom.infoModalBackdrop.hidden = true;
          if (!state.showDusun) {
            state.showDusun = true;
            dom.toggleDusunCheckbox.checked = true;
            if (state.dusunGroup && !state.map.hasLayer(state.dusunGroup)) {
              state.dusunGroup.addTo(state.map);
            }
          }
          selectDusun(dusunName);
        });
      });
    }
  }

  function enterPrintMode() {
    if (state.inspectMode) stopInspectMode();
    if (state.measureMode) stopMeasurement();
    if (state.suggestMode) cancelSuggestMode();
    if (state.zenMode) setZenMode(false);
    dom.infoModalBackdrop.hidden = true;
    setOpenPanel(null);
    closeDetail();

    state.printMode = true;
    dom.atlasStage.classList.add("is-print-mode");
    dom.printControlsBar.hidden = false;
    dom.printHeaderBand.hidden = false;
    dom.printFooterBand.hidden = false;

    const customTitle = dom.printTitleInput.value.trim() || "PETA WILAYAH DESA MUNCANG";
    dom.printSheetTitle.textContent = customTitle;
    renderPrintFooterMeta();

    window.setTimeout(() => {
      state.map.invalidateSize();
      fitToBoundary(false);
      updatePrintScaleBar();
    }, 60);
  }

  function exitPrintMode() {
    state.printMode = false;
    dom.atlasStage.classList.remove("is-print-mode");
    dom.printControlsBar.hidden = true;
    dom.printHeaderBand.hidden = true;
    dom.printFooterBand.hidden = true;

    window.setTimeout(() => {
      state.map.invalidateSize();
      renderThematicLegend();
    }, 60);
  }

  /* ========================================================================
     Info Stats, Directory & Detail Card Rendering
     ======================================================================== */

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

  function openPhotoLightbox(src, caption) {
    dom.photoLightboxImg.src = src;
    dom.photoLightboxImg.alt = caption;
    dom.photoLightboxCaption.textContent = caption;
    dom.photoLightboxBackdrop.hidden = false;
    dom.closePhotoLightboxBtn.focus();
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

    const hasPhoto = Boolean(loc.foto);
    const heroHtml = hasPhoto
      ? `<div class="detail-hero has-photo" id="detailHeroBox">
          <img src="${escapeHtml(loc.foto)}" alt="Foto ${escapeHtml(loc.nama)}" loading="lazy" id="detailPhotoImg">
          <span class="detail-photo-zoom-hint">Perbesar foto</span>
        </div>`
      : "";

    const metaRows = [
      { label: "Kampung", value: loc.dusun },
      { label: "Alamat", value: loc.alamat },
      { label: "Koordinat", value: coordStr, tabular: true }
    ];

    const kantorDesa = getVillageCenterLocation();
    if (kantorDesa && loc.id !== kantorDesa.id) {
      const distDesa = haversineMeters(kantorDesa.lat, kantorDesa.lng, loc.lat, loc.lng);
      metaRows.unshift({ label: "Dari Desa", value: `± ${formatDistanceId(distDesa)} dari Kantor Desa`, tabular: true });
    }
    if (state.userCoords) {
      const distUser = haversineMeters(state.userCoords.lat, state.userCoords.lng, loc.lat, loc.lng);
      metaRows.unshift({ label: "Jarak Anda", value: `± ${formatDistanceId(distUser)} dari posisi GPS`, tabular: true });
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
      ${heroHtml}

      <div class="detail-body">
        <div class="detail-kicker-line">
          <span class="detail-cat-dot" style="background-color:${loc.categoryObj.color};" aria-hidden="true"></span>
          <span class="detail-cat-text">${escapeHtml(loc.categoryObj.label)}</span>
          <span class="detail-kicker-sep" aria-hidden="true">/</span>
          <span class="detail-status-text">${escapeHtml(statusLabel)}</span>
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

        <div class="detail-correct-row">
          <button type="button" class="detail-correct-btn" id="reportCorrectionBtn">Laporkan koreksi data lokasi ini</button>
        </div>
      </div>
    `;

    const imgEl = document.getElementById("detailPhotoImg");
    const heroBox = document.getElementById("detailHeroBox");
    if (imgEl && heroBox) {
      imgEl.addEventListener("error", () => {
        heroBox.remove();
      });
      imgEl.addEventListener("click", () => {
        openPhotoLightbox(loc.foto, `${loc.nama} — ${loc.dusun}`);
      });
    }

    document.getElementById("shareLocationBtn")?.addEventListener("click", () => shareLocation(loc));
    document.getElementById("copyCoordBtn")?.addEventListener("click", () => copyCoordinates(coordStr));
    document.getElementById("reportCorrectionBtn")?.addEventListener("click", () => openSuggestModal(loc));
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
    if (state.thematicMode === "titik") {
      refreshDusunStyles();
      renderThematicLegend();
    }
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
    clearNearestLine();
    const prevDusun = options.fromDusun || state.selectedDusunName || null;
    state.selectedDusunName = null;
    state.returnToDusunName = prevDusun;
    state.selectedId = id;
    setOpenPanel(null);
    refreshDusunStyles();
    refreshMarkerStyles();
    renderDetailCard(loc);
    updateDetailSheetBar();
    setSheetExpanded(false);
    dom.detailContent.scrollTop = 0;
    syncUrlLocationParam(id);

    dom.detailSheet.hidden = false;
    dom.atlasStamp.hidden = true;
    dom.thematicLegend.hidden = true;

    if (options.panToMarker) {
      flyToLocationWithSheetOffset(loc);
    }
  }

  function closeDetail(options = {}) {
    if (state.inspectMode) stopInspectMode();
    const hadDusunContext = Boolean(state.selectedDusunName || state.returnToDusunName);
    state.selectedId = null;
    state.selectedDusunName = null;
    state.returnToDusunName = null;
    clearNearestLine();
    setSheetExpanded(false);
    dom.detailSheet.hidden = true;
    dom.detailSheet.classList.remove("is-dusun-view");
    dom.atlasStamp.hidden = false;
    syncUrlLocationParam(null);
    refreshDusunStyles();
    refreshMarkerStyles();
    renderThematicLegend();
    renderDirectory(getFilteredLocations());
    if (options.resetView && hadDusunContext) {
      fitToBoundary(true);
    }
  }

  function resetAllFilters() {
    state.selectedCategory = "all";
    state.searchQuery = "";
    state.showPins = true;
    state.showDusun = true;
    state.showRivers = true;
    state.showRoads = false;
    state.cutoutMode = false;
    state.thematicMode = "none";

    dom.searchInput.value = "";
    dom.clearSearchBtn.hidden = true;
    dom.toggleDusunCheckbox.checked = true;
    dom.toggleRiversCheckbox.checked = true;
    dom.toggleRoadsCheckbox.checked = false;

    if (state.dusunGroup && !state.map.hasLayer(state.dusunGroup)) {
      state.dusunGroup.addTo(state.map);
    }
    if (state.riversLayer && !state.map.hasLayer(state.riversLayer)) {
      state.riversLayer.addTo(state.map);
    }
    if (state.roadsLayer && state.map.hasLayer(state.roadsLayer)) {
      state.map.removeLayer(state.roadsLayer);
    }

    renderThematicModeGrid();
    updateCutoutVisuals();
    refreshDusunStyles();
    renderThematicLegend();
    syncAll();
    fitToBoundary(true);
  }

  /* ========================================================================
     Geolocation
     ======================================================================== */

  function locateUser(callbackOnSuccess = null) {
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

        if (typeof callbackOnSuccess === "function") {
          callbackOnSuccess(latitude, longitude);
        } else {
          const gpsDusun = isPointInVillageBoundary(latitude, longitude)
            ? detectDusunAtLatLng(latitude, longitude)
            : null;
          const gpsProps = gpsDusun ? state.dusunFeaturesByName.get(gpsDusun)?.properties : null;
          if (gpsDusun && gpsProps && gpsProps.kawil) {
            showToast(`Posisi Anda: ${gpsDusun} (Kawil: ${gpsProps.kawil}).`);
          } else if (gpsDusun) {
            showToast(`Posisi Anda di ${gpsDusun}, Desa Muncang.`);
          } else {
            showToast("Lokasi Anda aktif — daftar diurutkan dari terdekat.");
          }
        }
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
      const [boundaryGeoJson, locationsGeoJson, dusunGeoJson, riversGeoJson, roadsGeoJson, profileJson] = await Promise.all([
        fetchJson(CFG.dataPaths.boundary),
        fetchJson(CFG.dataPaths.locations),
        fetchJson(CFG.dataPaths.dusunBoundary).catch(() => null),
        fetchJson(CFG.dataPaths.rivers).catch(() => null),
        fetchJson(CFG.dataPaths.roads).catch(() => null),
        fetchJson(CFG.dataPaths.profile).catch(() => null)
      ]);

      renderBoundaryAndCutout(boundaryGeoJson);
      if (dusunGeoJson) renderDusunBoundaries(dusunGeoJson);
      if (riversGeoJson) renderRivers(riversGeoJson);
      if (roadsGeoJson) renderRoads(roadsGeoJson);
      if (profileJson) {
        state.villageProfile = profileJson;
        renderVillageProfileDossier(profileJson);
      }
      state.locations = normalizeLocations(locationsGeoJson);
      syncAll();
      dom.loadingVeil.classList.add("is-hidden");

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
    populateSuggestCategories();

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

    dom.thematicModeGrid.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-thematic-id]");
      if (!btn) return;
      const id = btn.getAttribute("data-thematic-id");
      setThematicMode(state.thematicMode === id ? "none" : id);
    });

    dom.closeThematicBtn.addEventListener("click", () => setThematicMode("none"));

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
      renderThematicLegend();
      renderCategoryGrid();
    });

    dom.toggleRiversCheckbox.addEventListener("change", (e) => {
      state.showRivers = e.target.checked;
      if (state.riversLayer) {
        if (state.showRivers) state.riversLayer.addTo(state.map);
        else state.map.removeLayer(state.riversLayer);
      }
      renderCategoryGrid();
    });

    dom.toggleRoadsCheckbox.addEventListener("change", (e) => {
      state.showRoads = e.target.checked;
      if (state.roadsLayer) {
        if (state.showRoads) state.roadsLayer.addTo(state.map);
        else state.map.removeLayer(state.roadsLayer);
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

    // Suggest location / correction events
    dom.startSuggestBtn.addEventListener("click", () => startSuggestMode());
    dom.infoSuggestBtn.addEventListener("click", () => startSuggestMode());
    dom.suggestUseGpsBtn.addEventListener("click", () => {
      locateUser((lat, lng) => {
        setSuggestPoint(lat, lng);
        showToast("Titik GPS dikunci — klik Lanjut untuk mengisi data.");
      });
    });
    dom.suggestContinueBtn.addEventListener("click", () => openSuggestModal());
    dom.suggestCancelBtn.addEventListener("click", cancelSuggestMode);
    dom.closeSuggestModalBtn.addEventListener("click", cancelSuggestMode);
    dom.suggestModalBackdrop.addEventListener("click", (e) => {
      if (e.target === dom.suggestModalBackdrop) cancelSuggestMode();
    });
    dom.suggestRepickBtn.addEventListener("click", () => {
      const target = state.suggestCorrectionTarget;
      const curLatLng = state.suggestLatLng;
      dom.suggestModalBackdrop.hidden = true;
      startSuggestMode({ correctionLoc: target, initialLatLng: curLatLng });
    });

    dom.suggestForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const payload = buildSuggestionPayload();
      if (!payload) return;
      const adminWa = normalizeWhatsappNumber(CFG.adminWhatsapp);
      const waUrl = adminWa
        ? `https://wa.me/${adminWa}?text=${encodeURIComponent(payload.reportText)}`
        : `https://wa.me/?text=${encodeURIComponent(payload.reportText)}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
      showToast("Membuka WhatsApp dengan format usulan lokasi.");
    });

    dom.suggestCopyBtn.addEventListener("click", () => {
      const payload = buildSuggestionPayload();
      if (!payload) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(payload.reportText)
          .then(() => showToast("Format laporan lokasi disalin ke clipboard."))
          .catch(() => showToast("Gagal menyalin laporan."));
      } else {
        showToast("Salin manual tidak didukung browser ini.");
      }
    });

    dom.suggestDownloadBtn.addEventListener("click", () => {
      const payload = buildSuggestionPayload();
      if (!payload) return;
      const blob = new Blob([JSON.stringify(payload.geojson, null, 2)], { type: "application/geo+json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `usulan-${payload.slug}.geojson`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("File GeoJSON usulan berhasil diunduh.");
    });

    // Cek Wilayah & Kawil events
    dom.startInspectBtn?.addEventListener("click", () => {
      if (state.inspectMode) stopInspectMode({ closeCard: true });
      else startInspectMode();
    });
    dom.inspectUseGpsBtn?.addEventListener("click", () => {
      locateUser((lat, lng) => {
        inspectPointAt(lat, lng);
      });
    });
    dom.inspectDoneBtn?.addEventListener("click", () => {
      stopInspectMode({ closeCard: true });
    });

    // Cartographic Print Mode events
    dom.openPrintModeBtn.addEventListener("click", enterPrintMode);
    dom.infoPrintBtn.addEventListener("click", enterPrintMode);
    dom.exitPrintModeBtn.addEventListener("click", exitPrintMode);
    dom.printResetFrameBtn.addEventListener("click", () => {
      fitToBoundary(false);
      updatePrintScaleBar();
    });
    dom.printTitleInput.addEventListener("input", () => {
      dom.printSheetTitle.textContent = dom.printTitleInput.value.trim() || "PETA WILAYAH DESA MUNCANG";
    });
    dom.triggerWindowPrintBtn.addEventListener("click", () => {
      renderPrintFooterMeta();
      updatePrintScaleBar();
      window.print();
    });
    window.addEventListener("beforeprint", () => {
      renderPrintFooterMeta();
      updatePrintScaleBar();
    });

    // Nearest quick strip
    dom.nearestStrip.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-nearest-cat]");
      if (!btn) return;
      findNearestByCategory(btn.getAttribute("data-nearest-cat"));
    });

    // Directory list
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
    dom.basemapTopoBtn.addEventListener("click", () => setBasemap("topo"));
    dom.basemapSatBtn.addEventListener("click", () => setBasemap("satellite"));
    dom.zoomInBtn.addEventListener("click", () => state.map.zoomIn());
    dom.zoomOutBtn.addEventListener("click", () => state.map.zoomOut());
    dom.fitBoundaryBtn.addEventListener("click", () => fitToBoundary(true));
    dom.locateUserBtn.addEventListener("click", () => locateUser());

    // Info / Village Profile Dossier Modal
    dom.dossierTabs?.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-dossier-tab]");
      if (!btn) return;
      setDossierTab(btn.getAttribute("data-dossier-tab"));
    });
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

    // Photo Lightbox
    dom.closePhotoLightboxBtn.addEventListener("click", () => {
      dom.photoLightboxBackdrop.hidden = true;
    });
    dom.photoLightboxBackdrop.addEventListener("click", (e) => {
      if (e.target === dom.photoLightboxBackdrop) dom.photoLightboxBackdrop.hidden = true;
    });

    // Fixed Detail Sheet Top Navigation Bar (Back & Close)
    dom.detailBackBtn?.addEventListener("click", () => {
      if (state.selectedId && state.returnToDusunName) {
        const targetDusun = state.returnToDusunName;
        state.returnToDusunName = null;
        selectDusun(targetDusun);
      } else {
        closeDetail({ resetView: true });
      }
    });
    dom.detailBarCloseBtn?.addEventListener("click", () => {
      closeDetail({ resetView: true });
    });

    // Mobile Bottom Sheet Tap & Touch-Swipe Expand/Collapse (46dvh <-> 82dvh)
    dom.sheetExpandBtn?.addEventListener("click", () => {
      setSheetExpanded(!dom.detailSheet.classList.contains("is-expanded"));
    });

    let sheetTouchStartY = null;
    const handleSheetTouchStart = (e) => {
      if (!isMobile() || !e.touches || e.touches.length !== 1) return;
      sheetTouchStartY = e.touches[0].clientY;
    };
    const handleSheetTouchEnd = (e) => {
      if (!isMobile() || sheetTouchStartY == null || !e.changedTouches || !e.changedTouches.length) return;
      const dy = e.changedTouches[0].clientY - sheetTouchStartY;
      sheetTouchStartY = null;
      if (dy < -28) setSheetExpanded(true);
      else if (dy > 28) {
        if (dom.detailSheet.classList.contains("is-expanded")) setSheetExpanded(false);
        else closeDetail({ resetView: true });
      }
    };
    [dom.sheetExpandBtn, dom.detailSheetBar].forEach((el) => {
      el?.addEventListener("touchstart", handleSheetTouchStart, { passive: true });
      el?.addEventListener("touchend", handleSheetTouchEnd, { passive: true });
    });

    // Keyboard shortcuts (Escape closes active overlays; H toggles Clean Mode)
    document.addEventListener("keydown", (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : "";
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (e.key === "Escape") {
        if (!dom.photoLightboxBackdrop.hidden) dom.photoLightboxBackdrop.hidden = true;
        else if (!dom.suggestModalBackdrop.hidden) cancelSuggestMode();
        else if (!dom.infoModalBackdrop.hidden) dom.infoModalBackdrop.hidden = true;
        else if (state.printMode) exitPrintMode();
        else if (state.suggestMode) cancelSuggestMode();
        else if (state.inspectMode) stopInspectMode({ closeCard: true });
        else if (state.measureMode) stopMeasurement();
        else if (!dom.detailSheet.hidden) closeDetail({ resetView: Boolean(state.selectedDusunName) });
        else if (state.openPanel) setOpenPanel(null);
        else if (state.zenMode) setZenMode(false);
      } else if (!inInput && !state.printMode && (e.key === "h" || e.key === "H")) {
        setZenMode(!state.zenMode);
      }
    });

    window.addEventListener("resize", () => {
      if (state.map) {
        state.map.invalidateSize();
        if (state.printMode) updatePrintScaleBar();
      }
    });

    initPwaLifecycle();
  }

  function isStandalonePwa() {
    return (
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true
    );
  }

  function syncInstallButton() {
    if (!dom.installPwaBtn) return;
    if (isStandalonePwa()) {
      dom.installPwaBtn.hidden = true;
      return;
    }
    dom.installPwaBtn.hidden = false;
    if (dom.installPwaLabel) {
      dom.installPwaLabel.textContent = state.deferredInstallPrompt
        ? "Pasang Aplikasi (Siap Instal)"
        : "Pasang Aplikasi di HP";
    }
  }

  function initPwaLifecycle() {
    syncInstallButton();

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      syncInstallButton();
    });

    window.addEventListener("appinstalled", () => {
      state.deferredInstallPrompt = null;
      if (dom.installPwaBtn) dom.installPwaBtn.hidden = true;
      showToast("Aplikasi Peta Desa Muncang berhasil dipasang.");
    });

    dom.installPwaBtn?.addEventListener("click", async () => {
      if (state.deferredInstallPrompt) {
        const promptEvt = state.deferredInstallPrompt;
        state.deferredInstallPrompt = null;
        promptEvt.prompt();
        try {
          const choice = await promptEvt.userChoice;
          if (choice && choice.outcome === "accepted") {
            dom.infoModalBackdrop.hidden = true;
          }
        } catch (_err) {
          // Ignore prompt dismissal errors
        }
        syncInstallButton();
        return;
      }

      const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent || "");
      showToast(
        isIos
          ? "Di Safari iOS: ketuk Bagikan (kotak panah atas) lalu pilih Tambah ke Layar Utama."
          : "Di browser HP: buka menu titik tiga lalu pilih Tambah ke Layar Utama / Instal aplikasi."
      );
    });

    window.addEventListener("offline", () => {
      showToast("Sedang offline — batas 9 dusun & 41 lokasi tetap tersimpan di aplikasi.");
    });

    window.addEventListener("online", () => {
      showToast("Koneksi internet tersambung kembali.");
    });

    if ("serviceWorker" in navigator && (window.location.protocol === "https:" || window.location.protocol === "http:")) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js")
          .then((reg) => {
            reg.addEventListener("updatefound", () => {
              const worker = reg.installing;
              if (!worker) return;
              worker.addEventListener("statechange", () => {
                if (worker.state === "installed" && navigator.serviceWorker.controller) {
                  showToast("Versi peta terbaru siap — muat ulang halaman untuk memperbarui.");
                }
              });
            });
          })
          .catch(() => {
            // Keep app functional even if SW fails in restricted browsers
          });
      });
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    revealFontsCleanly();
    initMap();
    bindEvents();
    loadMapData();
  });
})();
