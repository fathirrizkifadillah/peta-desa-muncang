/* ==========================================================================
   Dasbor Pengelola Data — Peta Digital Desa Muncang (v2)
   Arsitektur Static-First + Publikasi 1-Klik via Cloudflare Worker ke GitHub:
   - Tab 1 (Lokasi): tambah/edit/hapus titik + kompresi foto WebP otomatis
   - Tab 2 (9 Dusun): edit Kawil, RW/RT, sensus penduduk pasti, pendidikan & kesehatan
   - Tab 3 (Profil): edit pimpinan, demografi, lahan, perangkat desa & BPD
   - Tab 4 (Publikasi): publikasi atomik 1-klik, uji koneksi Worker, riwayat GitHub & backup manual
   ========================================================================== */

(function () {
  "use strict";

  const CFG = window.MUNCANG_CONFIG;
  const CATEGORY_MAP = new Map(CFG.categories.map((c) => [c.id, c]));
  const LOCAL_AUTH_HASH = "1541683d792995f279781e530eaf0c831ea0db947f24eaa3b33dee5bfb895284";
  const LOCAL_SESSION_KEY = "muncang_kelola_auth_v1";
  const WORKER_SESSION_KEY = "muncang_kelola_worker_session_v2";
  const WORKER_URL_STORAGE_KEY = "muncang_worker_url_override_v1";

  const state = {
    initialized: false,
    activeTab: "lokasi",
    map: null,
    basemaps: {},
    activeBasemap: "osm",
    boundaryRing: null,
    boundaryBounds: null,
    boundaryLayer: null,
    dusunCollection: null,
    dusunLayer: null,
    dusunLayerMap: new Map(),
    locationsCollection: null,
    features: [],
    profileData: null,
    markersLayer: null,
    draftMarker: null,
    editingIndex: -1,
    editingDusunIndex: -1,
    dirty: {
      locations: false,
      dusun: false,
      profile: false
    },
    pendingPhotos: new Map(), // path -> { path, base64, sizeBytes, dataUrl, format }
    workerSession: null, // { token, expiresAt, apiUrl, repo, branch }
    publishing: false,
    toastTimer: null
  };

  const dom = {
    authGate: document.getElementById("authGate"),
    authSubtitle: document.getElementById("authSubtitle"),
    authModeNote: document.getElementById("authModeNote"),
    authForm: document.getElementById("authForm"),
    authPasswordInput: document.getElementById("authPasswordInput"),
    togglePwdBtn: document.getElementById("togglePwdBtn"),
    authErrorMsg: document.getElementById("authErrorMsg"),
    authSubmitBtn: document.getElementById("authSubmitBtn"),

    editorShell: document.getElementById("editorShell"),
    connStatusPill: document.getElementById("connStatusPill"),
    connStatusLabel: document.getElementById("connStatusLabel"),
    lockEditorBtn: document.getElementById("lockEditorBtn"),
    pendingSummary: document.getElementById("pendingSummary"),
    headerPublishBtn: document.getElementById("headerPublishBtn"),
    headerPublishLabel: document.getElementById("headerPublishLabel"),

    tabLokasi: document.getElementById("tabLokasi"),
    tabDusun: document.getElementById("tabDusun"),
    tabProfil: document.getElementById("tabProfil"),
    tabPublikasi: document.getElementById("tabPublikasi"),
    listCountBadge: document.getElementById("listCountBadge"),
    publikasiDirtyDot: document.getElementById("publikasiDirtyDot"),
    editorBody: document.getElementById("editorBody"),
    panelLokasi: document.getElementById("panelLokasi"),
    panelDusun: document.getElementById("panelDusun"),
    panelProfil: document.getElementById("panelProfil"),
    panelPublikasi: document.getElementById("panelPublikasi"),

    // Tab 1: Lokasi
    lokasiListView: document.getElementById("lokasiListView"),
    lokasiFormView: document.getElementById("lokasiFormView"),
    listSearchInput: document.getElementById("listSearchInput"),
    listCategoryFilter: document.getElementById("listCategoryFilter"),
    quickImportInput: document.getElementById("quickImportInput"),
    newPointBtn: document.getElementById("newPointBtn"),
    pointList: document.getElementById("pointList"),
    listEmptyMsg: document.getElementById("listEmptyMsg"),

    backToListBtn: document.getElementById("backToListBtn"),
    formViewTitle: document.getElementById("formViewTitle"),
    outsideWarning: document.getElementById("outsideWarning"),
    locationForm: document.getElementById("locationForm"),
    fieldId: document.getElementById("fieldId"),
    fieldNama: document.getElementById("fieldNama"),
    fieldKategori: document.getElementById("fieldKategori"),
    fieldStatus: document.getElementById("fieldStatus"),
    fieldSubkategori: document.getElementById("fieldSubkategori"),
    fieldDusun: document.getElementById("fieldDusun"),
    fieldLat: document.getElementById("fieldLat"),
    fieldLng: document.getElementById("fieldLng"),
    useMyGpsBtn: document.getElementById("useMyGpsBtn"),
    detectedDusunHint: document.getElementById("detectedDusunHint"),
    fieldAlamat: document.getElementById("fieldAlamat"),
    fieldDeskripsi: document.getElementById("fieldDeskripsi"),
    fieldKontak: document.getElementById("fieldKontak"),
    fieldJam: document.getElementById("fieldJam"),
    fieldFoto: document.getElementById("fieldFoto"),
    photoFileInput: document.getElementById("photoFileInput"),
    clearPhotoBtn: document.getElementById("clearPhotoBtn"),
    photoPreviewWrap: document.getElementById("photoPreviewWrap"),
    photoPreviewImg: document.getElementById("photoPreviewImg"),
    photoPreviewStatus: document.getElementById("photoPreviewStatus"),
    fieldSumber: document.getElementById("fieldSumber"),
    fieldTanggal: document.getElementById("fieldTanggal"),
    formErrorMsg: document.getElementById("formErrorMsg"),
    savePointBtn: document.getElementById("savePointBtn"),
    cancelFormBtn: document.getElementById("cancelFormBtn"),
    deletePointBtn: document.getElementById("deletePointBtn"),

    // Tab 2: 9 Dusun
    dusunListView: document.getElementById("dusunListView"),
    dusunFormView: document.getElementById("dusunFormView"),
    dusunList: document.getElementById("dusunList"),
    backToDusunListBtn: document.getElementById("backToDusunListBtn"),
    dusunFormTitle: document.getElementById("dusunFormTitle"),
    dusunSpatialMeta: document.getElementById("dusunSpatialMeta"),
    dusunForm: document.getElementById("dusunForm"),
    dusunFieldKawil: document.getElementById("dusunFieldKawil"),
    dusunFieldRw: document.getElementById("dusunFieldRw"),
    dusunFieldRt: document.getElementById("dusunFieldRt"),
    dusunFieldPenduduk: document.getElementById("dusunFieldPenduduk"),
    dusunFieldKk: document.getElementById("dusunFieldKk"),
    dusunPopHelper: document.getElementById("dusunPopHelper"),
    dusunEduPaud: document.getElementById("dusunEduPaud"),
    dusunEduMda: document.getElementById("dusunEduMda"),
    dusunEduSd: document.getElementById("dusunEduSd"),
    dusunEduSltp: document.getElementById("dusunEduSltp"),
    dusunEduSmk: document.getElementById("dusunEduSmk"),
    dusunHltPosyandu: document.getElementById("dusunHltPosyandu"),
    dusunHltPustu: document.getElementById("dusunHltPustu"),
    dusunHltBidan: document.getElementById("dusunHltBidan"),
    dusunHltParaji: document.getElementById("dusunHltParaji"),
    dusunFormError: document.getElementById("dusunFormError"),
    cancelDusunBtn: document.getElementById("cancelDusunBtn"),

    // Tab 3: Profil Desa
    profilForm: document.getElementById("profilForm"),
    profKades: document.getElementById("profKades"),
    profSekdes: document.getElementById("profSekdes"),
    profTahun: document.getElementById("profTahun"),
    profPeriodeDemo: document.getElementById("profPeriodeDemo"),
    profLaki: document.getElementById("profLaki"),
    profPerempuan: document.getElementById("profPerempuan"),
    profKk: document.getElementById("profKk"),
    profDemoComputed: document.getElementById("profDemoComputed"),
    profDaratHa: document.getElementById("profDaratHa"),
    profSawahHa: document.getElementById("profSawahHa"),
    profPerumahanHa: document.getElementById("profPerumahanHa"),
    profLainHa: document.getElementById("profLainHa"),
    profLuasComputed: document.getElementById("profLuasComputed"),
    perangkatRows: document.getElementById("perangkatRows"),
    addPerangkatBtn: document.getElementById("addPerangkatBtn"),
    bpdRows: document.getElementById("bpdRows"),
    addBpdBtn: document.getElementById("addBpdBtn"),
    profilFormError: document.getElementById("profilFormError"),

    // Tab 4: Publikasi
    publishReceipt: document.getElementById("publishReceipt"),
    pendingEmptyNote: document.getElementById("pendingEmptyNote"),
    pendingFileList: document.getElementById("pendingFileList"),
    pubCommitBox: document.getElementById("pubCommitBox"),
    publishNoteInput: document.getElementById("publishNoteInput"),
    publishNowBtn: document.getElementById("publishNowBtn"),
    discardDraftBtn: document.getElementById("discardDraftBtn"),
    workerUrlInput: document.getElementById("workerUrlInput"),
    saveWorkerUrlBtn: document.getElementById("saveWorkerUrlBtn"),
    clearWorkerUrlBtn: document.getElementById("clearWorkerUrlBtn"),
    workerTestStatus: document.getElementById("workerTestStatus"),
    refreshHistoryBtn: document.getElementById("refreshHistoryBtn"),
    commitHistoryNote: document.getElementById("commitHistoryNote"),
    commitHistoryList: document.getElementById("commitHistoryList"),
    dlLokasiBtn: document.getElementById("dlLokasiBtn"),
    dlDusunBtn: document.getElementById("dlDusunBtn"),
    dlProfilBtn: document.getElementById("dlProfilBtn"),
    copyGeojsonBtn: document.getElementById("copyGeojsonBtn"),
    importFileInput: document.getElementById("importFileInput"),

    // Map & Toast
    edOsmBtn: document.getElementById("edOsmBtn"),
    edTopoBtn: document.getElementById("edTopoBtn"),
    edSatBtn: document.getElementById("edSatBtn"),
    edFitBtn: document.getElementById("edFitBtn"),
    editorToast: document.getElementById("editorToast"),

    // Publish Confirmation Modal
    publishModalBackdrop: document.getElementById("publishModalBackdrop"),
    closePublishModalBtn: document.getElementById("closePublishModalBtn"),
    cancelPublishModalBtn: document.getElementById("cancelPublishModalBtn"),
    modalPendingList: document.getElementById("modalPendingList"),
    modalCommitNote: document.getElementById("modalCommitNote"),
    modalPublishError: document.getElementById("modalPublishError"),
    confirmPublishBtn: document.getElementById("confirmPublishBtn")
  };

  /* ========================================================================
     Utilities
     ======================================================================== */

  function escapeHtml(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatInt(n) {
    return new Intl.NumberFormat("id-ID").format(Math.round(Number(n) || 0));
  }

  function formatDec(n, digits = 1) {
    return new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    }).format(Number(n) || 0);
  }

  function formatKb(bytes) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  function showToast(msg) {
    dom.editorToast.textContent = msg;
    dom.editorToast.hidden = false;
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => {
      dom.editorToast.hidden = true;
    }, 3000);
  }

  function normalizeUrl(raw) {
    return String(raw || "").trim().replace(/\/+$/, "");
  }

  function getConfiguredApiUrl() {
    try {
      const override = window.localStorage.getItem(WORKER_URL_STORAGE_KEY);
      if (override && override.trim()) return normalizeUrl(override);
    } catch (_err) {}
    return normalizeUrl(CFG.adminApiUrl || "");
  }

  function hasLiveWorkerSession() {
    if (!state.workerSession || !state.workerSession.token) return false;
    const expMs = Date.parse(state.workerSession.expiresAt || "");
    if (!Number.isFinite(expMs) || expMs <= Date.now() + 15000) return false;
    return state.workerSession.apiUrl === getConfiguredApiUrl();
  }

  function pointInRing(lng, lat, ring) {
    if (!ring) return false;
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

  function isPointInBoundary(lng, lat) {
    if (!state.boundaryRing) return true;
    return pointInRing(lng, lat, state.boundaryRing);
  }

  function getDusunFeatures() {
    return Array.isArray(state.dusunCollection?.features) ? state.dusunCollection.features : [];
  }

  function detectDusunName(lng, lat) {
    for (const ft of getDusunFeatures()) {
      const g = ft.geometry;
      if (!g) continue;
      if (g.type === "Polygon" && Array.isArray(g.coordinates[0]) && pointInRing(lng, lat, g.coordinates[0])) {
        return ft.properties?.nama_dusun || null;
      }
      if (g.type === "MultiPolygon" && g.coordinates.some((p) => Array.isArray(p[0]) && pointInRing(lng, lat, p[0]))) {
        return ft.properties?.nama_dusun || null;
      }
    }
    return null;
  }

  function slugifyId(catId, name) {
    const prefix = String(catId || "loc").slice(0, 3);
    const slug = String(name || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 28) || "lokasi";
    let candidate = `${prefix}-${slug}`;
    let counter = 2;
    const existing = new Set(state.features.map((f) => f.properties && f.properties.id));
    while (existing.has(candidate)) {
      candidate = `${prefix}-${slug}-${counter++}`;
    }
    return candidate;
  }

  function slugifyPhotoName(rawName, ext) {
    const base = String(rawName || "lokasi")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 56) || `foto-${Date.now()}`;
    return `assets/foto/${base}.${ext}`;
  }

  /* ========================================================================
     Dirty State, Pending Summary & JSON Builders
     ======================================================================== */

  function getReferencedPendingPhotos() {
    const referenced = new Set(
      state.features.map((f) => String(f.properties?.foto || "").trim()).filter(Boolean)
    );
    const active = [];
    state.pendingPhotos.forEach((item, path) => {
      if (referenced.has(path)) {
        active.push(item);
      }
    });
    return active;
  }

  function getPendingChangesList() {
    const list = [];
    if (state.dirty.locations) {
      list.push({
        path: "data/lokasi-desa.geojson",
        label: "Data Lokasi Desa",
        meta: `${state.features.length} titik`
      });
    }
    if (state.dirty.dusun) {
      list.push({
        path: "data/batas-dusun-muncang.geojson",
        label: "Data 9 Dusun (Kawil, RW/RT, Sensus)",
        meta: "9 dusun"
      });
    }
    if (state.dirty.profile) {
      list.push({
        path: "data/profil-desa-muncang.json",
        label: "Profil Resmi Desa Muncang",
        meta: "JSON profil"
      });
    }
    getReferencedPendingPhotos().forEach((photo) => {
      list.push({
        path: photo.path,
        label: photo.path.replace(/^assets\/foto\//, "Foto: "),
        meta: `${formatKb(photo.sizeBytes)} · ${photo.format}`
      });
    });
    return list;
  }

  function buildSuggestedCommitNote(changes) {
    const parts = [];
    if (state.dirty.locations) parts.push(`data lokasi (${state.features.length} titik)`);
    if (state.dirty.dusun) parts.push("data 9 dusun");
    if (state.dirty.profile) parts.push("profil desa");
    const photoCount = getReferencedPendingPhotos().length;
    if (photoCount > 0) parts.push(`${photoCount} foto lapangan`);
    if (parts.length === 0) return "";
    return `Perbarui ${parts.join(", ")}`;
  }

  function hasAnyPendingChanges() {
    return getPendingChangesList().length > 0;
  }

  function updateConnectionAndPendingUI() {
    const isLive = hasLiveWorkerSession();
    const apiUrl = getConfiguredApiUrl();

    dom.connStatusPill.classList.toggle("is-live", isLive);
    if (isLive) {
      dom.connStatusLabel.textContent = "Publikasi langsung";
    } else if (apiUrl) {
      dom.connStatusLabel.textContent = "Perlu masuk ulang";
    } else {
      dom.connStatusLabel.textContent = "Mode lokal";
    }

    const changes = getPendingChangesList();
    const count = changes.length;
    dom.publikasiDirtyDot.hidden = count === 0;

    if (count === 0) {
      dom.pendingSummary.textContent = "Semua data sinkron dengan file saat ini.";
      dom.pendingSummary.classList.remove("is-dirty");
      dom.headerPublishBtn.disabled = true;
      dom.headerPublishBtn.classList.remove("is-ready");
      dom.headerPublishLabel.textContent = isLive ? "Publikasikan" : "Unduh Manual";
    } else {
      dom.pendingSummary.textContent = `${count} file perubahan siap ${isLive ? "dipublikasikan" : "disimpan"}.`;
      dom.pendingSummary.classList.add("is-dirty");
      dom.headerPublishBtn.disabled = false;
      dom.headerPublishBtn.classList.add("is-ready");
      dom.headerPublishLabel.textContent = isLive ? `Publikasikan (${count})` : `Simpan (${count})`;
    }

    // Update Tab 4 pending list
    dom.pendingEmptyNote.hidden = count > 0;
    dom.pubCommitBox.hidden = count === 0;
    dom.pendingFileList.innerHTML = changes
      .map(
        (item) => `
          <li class="pending-item">
            <strong title="${escapeHtml(item.path)}">${escapeHtml(item.label)}</strong>
            <span>${escapeHtml(item.meta)}</span>
          </li>
        `
      )
      .join("");

    if (count > 0 && !dom.publishNoteInput.value.trim()) {
      dom.publishNoteInput.value = buildSuggestedCommitNote(changes);
    }

    if (dom.publishNowBtn) {
      dom.publishNowBtn.textContent = isLive
        ? "Publikasikan ke Website"
        : "Hubungkan Worker / Unduh Manual";
    }
  }

  function buildLocationsJsonString() {
    const totalVerified = state.features.filter((f) => f.properties?.status_data === "terverifikasi_lapangan").length;
    const totalPublik = state.features.filter((f) => f.properties?.status_data === "publik_tercatat").length;
    const totalEst = state.features.filter((f) => f.properties?.status_data === "estimasi_pra_kkn").length;

    const fc = {
      type: "FeatureCollection",
      name: "lokasi_desa_muncang",
      metadata: {
        status: totalVerified > 0 ? "terverifikasi-lapangan-dan-referensi-resmi" : "terverifikasi-referensi-publik-dan-profil-2026",
        updated_at: new Date().toISOString().slice(0, 10),
        total_features: state.features.length,
        catatan: `${state.features.length} titik lokasi Desa Muncang (${totalVerified} terverifikasi lapangan, ${totalPublik} referensi publik tercatat, ${totalEst} estimasi pra-KKN).`
      },
      features: state.features
    };
    return JSON.stringify(fc, null, 2) + "\n";
  }

  function buildDusunJsonString() {
    const fc = {
      ...(state.dusunCollection || { type: "FeatureCollection", name: "batas_dusun_muncang" }),
      metadata: {
        ...(state.dusunCollection?.metadata || {}),
        updated_at: new Date().toISOString().slice(0, 10)
      },
      features: getDusunFeatures()
    };
    return JSON.stringify(fc, null, 2) + "\n";
  }

  function buildProfileJsonString() {
    return JSON.stringify(state.profileData || {}, null, 2) + "\n";
  }

  function triggerDownload(filename, content, mime = "application/json;charset=utf-8") {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /* ========================================================================
     Proportional RT Demographic Allocation (Keep Dusun & Profil 100% Synced)
     ======================================================================== */

  function allocateProportional(totalVal, weights) {
    const sumW = weights.reduce((acc, w) => acc + w, 0);
    if (sumW <= 0 || totalVal <= 0) return weights.map(() => 0);
    const raw = weights.map((w) => (totalVal * w) / sumW);
    const floored = raw.map((v) => Math.floor(v));
    let remainder = Math.round(totalVal) - floored.reduce((acc, v) => acc + v, 0);
    const order = raw
      .map((v, i) => ({ i, frac: v - floored[i] }))
      .sort((a, b) => b.frac - a.frac);
    for (let k = 0; k < order.length && remainder > 0; k++) {
      floored[order[k].i] += 1;
      remainder -= 1;
    }
    return floored;
  }

  function recomputeDusunEstimatesFromTotals() {
    const dusuns = getDusunFeatures();
    if (!dusuns.length || !state.profileData?.demografi) return;

    const totalJiwa = Number(state.profileData.demografi.jumlah_jiwa) || 0;
    const totalKk = Number(state.profileData.demografi.kepala_keluarga) || 0;
    const rtWeights = dusuns.map((f) => Math.max(0, Number(f.properties?.jumlah_rt) || 0));

    const popAlloc = allocateProportional(totalJiwa, rtWeights);
    const kkAlloc = allocateProportional(totalKk, rtWeights);

    dusuns.forEach((f, idx) => {
      const p = f.properties;
      p.estimasi_penduduk_rt = popAlloc[idx];
      p.estimasi_kk_rt = kkAlloc[idx];
      const luas = Number(p.luas_km2) || 0;
      p.kepadatan_estimasi_jiwa_km2 = luas > 0 ? Math.round(popAlloc[idx] / luas) : 0;
    });
  }

  /* ========================================================================
     Tabs & Map Setup
     ======================================================================== */

  function setActiveTab(tab) {
    state.activeTab = tab;
    const mapTabs = [
      { id: "lokasi", btn: dom.tabLokasi, panel: dom.panelLokasi },
      { id: "dusun", btn: dom.tabDusun, panel: dom.panelDusun },
      { id: "profil", btn: dom.tabProfil, panel: dom.panelProfil },
      { id: "publikasi", btn: dom.tabPublikasi, panel: dom.panelPublikasi }
    ];
    mapTabs.forEach(({ id, btn, panel }) => {
      const active = id === tab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
      panel.hidden = !active;
    });

    if (tab !== "dusun") {
      highlightSelectedDusunOnMap(-1);
    } else if (state.editingDusunIndex >= 0) {
      highlightSelectedDusunOnMap(state.editingDusunIndex);
    }

    if (dom.editorBody) dom.editorBody.scrollTop = 0;
  }

  function initMap() {
    const map = L.map("editorMap", {
      center: CFG.map.defaultCenter,
      zoom: 14,
      minZoom: 12,
      maxZoom: 19
    });

    state.basemaps.osm = L.tileLayer(CFG.basemaps.osm.url, CFG.basemaps.osm.options);
    state.basemaps.topo = L.tileLayer(CFG.basemaps.topo.url, CFG.basemaps.topo.options);
    state.basemaps.satellite = L.tileLayer(CFG.basemaps.satellite.url, CFG.basemaps.satellite.options);
    state.basemaps.osm.addTo(map);

    state.markersLayer = L.layerGroup().addTo(map);
    state.map = map;

    map.on("click", (evt) => {
      const { lat, lng } = evt.latlng;
      if (state.activeTab === "dusun") {
        const hitName = detectDusunName(lng, lat);
        if (hitName) {
          const idx = getDusunFeatures().findIndex((f) => f.properties?.nama_dusun === hitName);
          if (idx >= 0) openDusunForm(idx);
        }
        return;
      }

      // In Lokasi / other tabs: pick coordinates cleanly
      if (state.activeTab !== "lokasi") {
        setActiveTab("lokasi");
      }
      if (dom.lokasiFormView.hidden) {
        openNewForm(false);
      }
      setDraftCoordinates(lat, lng, false);
    });
  }

  function setBasemap(key) {
    if (!state.basemaps[key] || state.activeBasemap === key) return;
    state.map.removeLayer(state.basemaps[state.activeBasemap]);
    state.basemaps[key].addTo(state.map);
    state.activeBasemap = key;

    const btnMap = { osm: dom.edOsmBtn, topo: dom.edTopoBtn, satellite: dom.edSatBtn };
    Object.entries(btnMap).forEach(([k, btn]) => {
      if (!btn) return;
      const active = k === key;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    const strokeCol = key === "satellite" ? "#F2AF4A" : "#142B44";
    if (state.boundaryLayer) state.boundaryLayer.setStyle({ color: strokeCol });
    highlightSelectedDusunOnMap(state.activeTab === "dusun" ? state.editingDusunIndex : -1);
  }

  function highlightSelectedDusunOnMap(selectedIdx) {
    const strokeCol = state.activeBasemap === "satellite" ? "#F2AF4A" : "#142B44";
    state.dusunLayerMap.forEach((layer, idx) => {
      const isSelected = idx === selectedIdx;
      layer.setStyle({
        color: isSelected ? "#C86D14" : strokeCol,
        weight: isSelected ? 2.6 : 1.2,
        dashArray: isSelected ? null : "4 4",
        opacity: isSelected ? 0.95 : 0.45,
        fill: isSelected,
        fillColor: "#C86D14",
        fillOpacity: isSelected ? 0.24 : 0
      });
      if (isSelected && layer.bringToFront) layer.bringToFront();
    });
  }

  /* ========================================================================
     Tab 1: Lokasi Editor + Client-Side WebP Photo Compression
     ======================================================================== */

  function populateCategoryOptions() {
    dom.fieldKategori.innerHTML = CFG.categories
      .map((cat) => `<option value="${cat.id}">${escapeHtml(cat.label)}</option>`)
      .join("");

    dom.listCategoryFilter.innerHTML =
      `<option value="all">Semua kategori (${state.features.length})</option>` +
      CFG.categories
        .map((cat) => `<option value="${cat.id}">${escapeHtml(cat.label)}</option>`)
        .join("");
  }

  function refreshCategoryFilterCounts() {
    const prev = dom.listCategoryFilter.value || "all";
    const counts = new Map();
    state.features.forEach((f) => {
      const k = f.properties?.kategori || "";
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    dom.listCategoryFilter.innerHTML =
      `<option value="all">Semua kategori (${state.features.length})</option>` +
      CFG.categories
        .map((cat) => `<option value="${cat.id}">${escapeHtml(cat.label)} (${counts.get(cat.id) || 0})</option>`)
        .join("");
    dom.listCategoryFilter.value = prev;
  }

  function setDraftCoordinates(lat, lng, pan) {
    dom.fieldLat.value = Number(lat).toFixed(6);
    dom.fieldLng.value = Number(lng).toFixed(6);
    checkBoundaryWarning();

    if (state.draftMarker) {
      state.draftMarker.setLatLng([lat, lng]);
    } else {
      const draftIcon = L.divIcon({
        className: "draft-pin-wrap",
        iconSize: [34, 42],
        iconAnchor: [17, 40],
        html: `<svg width="34" height="42" viewBox="0 0 34 42" fill="none" aria-hidden="true"><ellipse cx="17" cy="40" rx="6.5" ry="2" fill="rgba(20,43,68,0.28)"/><path d="M17 2C8.72 2 2 8.72 2 17C2 27.3 14.8 37.2 16.3 38.4C16.72 38.72 17.28 38.72 17.7 38.4C19.2 37.2 32 27.3 32 17C32 8.72 25.28 2 17 2Z" fill="#C86D14" stroke="#FFFFFF" stroke-width="2.5"/><circle cx="17" cy="17" r="5" fill="#FFFFFF"/></svg>`
      });
      state.draftMarker = L.marker([lat, lng], { draggable: true, icon: draftIcon }).addTo(state.map);
      state.draftMarker.on("dragend", () => {
        const pos = state.draftMarker.getLatLng();
        dom.fieldLat.value = pos.lat.toFixed(6);
        dom.fieldLng.value = pos.lng.toFixed(6);
        checkBoundaryWarning();
      });
    }

    if (pan) {
      state.map.flyTo([lat, lng], Math.max(state.map.getZoom(), 16), { duration: 0.4 });
    }
  }

  function clearDraftMarker() {
    if (state.draftMarker) {
      state.map.removeLayer(state.draftMarker);
      state.draftMarker = null;
    }
  }

  function checkBoundaryWarning() {
    const lat = Number(dom.fieldLat.value);
    const lng = Number(dom.fieldLng.value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !dom.fieldLat.value || !dom.fieldLng.value) {
      dom.outsideWarning.hidden = true;
      dom.detectedDusunHint.hidden = true;
      return;
    }
    dom.outsideWarning.hidden = isPointInBoundary(lng, lat);

    const detected = detectDusunName(lng, lat);
    if (detected) {
      dom.detectedDusunHint.textContent = `Terdeteksi di: ${detected}`;
      dom.detectedDusunHint.hidden = false;
      if (!dom.fieldDusun.value.trim()) {
        dom.fieldDusun.value = detected;
      }
    } else {
      dom.detectedDusunHint.hidden = true;
    }
  }

  function updatePhotoPreview() {
    const val = dom.fieldFoto.value.trim();
    dom.clearPhotoBtn.hidden = !val;
    if (!val) {
      dom.photoPreviewWrap.hidden = true;
      dom.photoPreviewImg.hidden = true;
      return;
    }

    dom.photoPreviewWrap.hidden = false;
    const queued = state.pendingPhotos.get(val);
    if (queued) {
      dom.photoPreviewImg.hidden = false;
      dom.photoPreviewImg.src = queued.dataUrl;
      dom.photoPreviewStatus.textContent = `Foto baru terkompresi (${formatKb(queued.sizeBytes)} · ${queued.format}) — ikut terunggah saat publikasi.`;
      return;
    }

    dom.photoPreviewImg.hidden = false;
    dom.photoPreviewStatus.textContent = "Memuat pratinjau foto...";
    dom.photoPreviewImg.onload = () => {
      dom.photoPreviewImg.hidden = false;
      dom.photoPreviewStatus.textContent = "Foto sudah tersedia di repository.";
    };
    dom.photoPreviewImg.onerror = () => {
      dom.photoPreviewImg.hidden = true;
      dom.photoPreviewStatus.textContent = "File foto belum ditemukan di path tersebut. Pilih foto dari perangkat untuk mengunggah.";
    };
    dom.photoPreviewImg.src = val;
  }

  async function compressImageFile(file) {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("File gambar tidak dapat dibaca browser."));
        el.src = objectUrl;
      });

      const maxDim = 1200;
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);

      // Coba WebP dulu (ukuran paling ringan), fallback JPEG bila browser tidak mendukung encode WebP
      let mime = "image/webp";
      let ext = "webp";
      let formatLabel = "WebP";
      let dataUrl = canvas.toDataURL(mime, 0.8);
      if (!dataUrl.startsWith("data:image/webp")) {
        mime = "image/jpeg";
        ext = "jpg";
        formatLabel = "JPEG";
        dataUrl = canvas.toDataURL(mime, 0.8);
      }

      // Turunkan kualitas bertahap bila hasil masih di atas 180 KB agar ringan di HP warga desa
      for (const q of [0.7, 0.6, 0.5]) {
        const b64Check = dataUrl.split(",")[1] || "";
        const bytesCheck = Math.floor((b64Check.length * 3) / 4);
        if (bytesCheck <= 180 * 1024) break;
        dataUrl = canvas.toDataURL(mime, q);
      }

      const base64 = dataUrl.split(",")[1] || "";
      const sizeBytes = Math.floor((base64.length * 3) / 4);
      if (sizeBytes > 430 * 1024) {
        throw new Error("Ukuran foto setelah kompresi masih terlalu besar (> 430 KB).");
      }
      return { base64, dataUrl, sizeBytes, ext, format: formatLabel };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function handlePhotoUpload(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    dom.photoPreviewWrap.hidden = false;
    dom.photoPreviewImg.hidden = true;
    dom.photoPreviewStatus.textContent = "Mengompresi foto agar ringan untuk peta desa...";

    try {
      const compressed = await compressImageFile(file);
      const idHint =
        dom.fieldId.value.trim() ||
        dom.fieldNama.value.trim() ||
        file.name.replace(/\.[^.]+$/, "");
      const targetPath = slugifyPhotoName(idHint, compressed.ext);

      state.pendingPhotos.set(targetPath, {
        path: targetPath,
        base64: compressed.base64,
        dataUrl: compressed.dataUrl,
        sizeBytes: compressed.sizeBytes,
        format: compressed.format
      });

      dom.fieldFoto.value = targetPath;
      updatePhotoPreview();
      showToast(`Foto terkompresi (${formatKb(compressed.sizeBytes)}). Klik Simpan Draf Titik.`);
    } catch (err) {
      dom.photoPreviewStatus.textContent = err.message || "Gagal memproses foto.";
      showToast(err.message || "Gagal memproses foto.");
    } finally {
      dom.photoFileInput.value = "";
    }
  }

  function renderMapPoints() {
    state.markersLayer.clearLayers();
    state.features.forEach((f, idx) => {
      if (!f.geometry || f.geometry.type !== "Point") return;
      const [lng, lat] = f.geometry.coordinates;
      const p = f.properties || {};
      const cat = CATEGORY_MAP.get(p.kategori) || CFG.categories[0];

      const marker = L.circleMarker([lat, lng], {
        radius: state.editingIndex === idx ? 9 : 7,
        color: "#FFFFFF",
        weight: 2.5,
        fillColor: cat.color,
        fillOpacity: 1
      });
      marker.bindTooltip(escapeHtml(p.nama || "Lokasi"), { direction: "top" });
      marker.on("click", (evt) => {
        L.DomEvent.stopPropagation(evt);
        setActiveTab("lokasi");
        openEditForm(idx);
      });
      marker.addTo(state.markersLayer);
    });
  }

  function renderPointList() {
    const q = dom.listSearchInput.value.trim().toLowerCase();
    const catFilter = dom.listCategoryFilter.value || "all";
    dom.listCountBadge.textContent = String(state.features.length);

    const indexed = state.features
      .map((f, idx) => ({ f, idx }))
      .filter(({ f }) => {
        const p = f.properties || {};
        if (catFilter !== "all" && p.kategori !== catFilter) return false;
        if (!q) return true;
        return [p.nama, p.dusun, p.kategori, p.alamat, p.subkategori].join(" ").toLowerCase().includes(q);
      });

    if (indexed.length === 0) {
      dom.pointList.innerHTML = "";
      dom.listEmptyMsg.hidden = false;
      return;
    }

    dom.listEmptyMsg.hidden = true;
    dom.pointList.innerHTML = indexed
      .map(({ f, idx }) => {
        const p = f.properties || {};
        const cat = CATEGORY_MAP.get(p.kategori) || CFG.categories[0];
        const active = state.editingIndex === idx && !dom.lokasiFormView.hidden;
        const meta = [p.dusun || "Desa Muncang", cat.shortLabel].join(" · ");
        let tagHtml = "";
        if (p.foto) {
          tagHtml = `<span class="row-tag is-photo">Foto</span>`;
        } else if (p.status_data === "estimasi_pra_kkn") {
          tagHtml = `<span class="row-tag is-est">Est.</span>`;
        }
        return `
          <li class="point-row">
            <button type="button" class="point-btn${active ? " is-active" : ""}" data-edit-idx="${idx}">
              <span class="point-dot" style="background:${cat.color};" aria-hidden="true"></span>
              <span class="point-info">
                <span class="point-name">${escapeHtml(p.nama || "Tanpa Nama")}</span>
                <span class="point-meta">${escapeHtml(meta)}</span>
              </span>
              ${tagHtml}
            </button>
          </li>
        `;
      })
      .join("");
  }

  function showLokasiListView() {
    state.editingIndex = -1;
    clearDraftMarker();
    dom.lokasiFormView.hidden = true;
    dom.lokasiListView.hidden = false;
    renderPointList();
    renderMapPoints();
  }

  function openNewForm(focusName = true) {
    state.editingIndex = -1;
    dom.locationForm.reset();
    dom.fieldId.value = "";
    dom.fieldStatus.value = "terverifikasi_lapangan";
    dom.fieldSumber.value = "Survei Lapangan / Operator Desa";
    dom.fieldTanggal.value = new Date().toISOString().slice(0, 10);
    dom.formViewTitle.textContent = "Titik Lokasi Baru";
    dom.savePointBtn.textContent = "Simpan Draf Titik";
    dom.deletePointBtn.hidden = true;
    dom.formErrorMsg.hidden = true;
    dom.outsideWarning.hidden = true;
    dom.detectedDusunHint.hidden = true;
    updatePhotoPreview();
    clearDraftMarker();

    dom.lokasiListView.hidden = true;
    dom.lokasiFormView.hidden = false;
    if (dom.editorBody) dom.editorBody.scrollTop = 0;
    renderMapPoints();
    if (focusName) dom.fieldNama.focus();
  }

  function openEditForm(idx) {
    const f = state.features[idx];
    if (!f) return;
    state.editingIndex = idx;
    const p = f.properties || {};
    const [lng, lat] = f.geometry.coordinates;

    dom.fieldId.value = p.id || "";
    dom.fieldNama.value = p.nama || "";
    dom.fieldKategori.value = CATEGORY_MAP.has(p.kategori) ? p.kategori : CFG.categories[0].id;
    dom.fieldStatus.value = p.status_data || "publik_tercatat";
    dom.fieldSubkategori.value = p.subkategori || "";
    dom.fieldDusun.value = p.dusun || "";
    dom.fieldAlamat.value = p.alamat || "";
    dom.fieldDeskripsi.value = p.deskripsi || "";
    dom.fieldKontak.value = p.kontak || "";
    dom.fieldJam.value = p.jam_operasional || "";
    dom.fieldFoto.value = p.foto || "";
    dom.fieldSumber.value = p.sumber || "";
    dom.fieldTanggal.value = p.tanggal_survei || "";
    dom.formErrorMsg.hidden = true;
    updatePhotoPreview();

    dom.formViewTitle.textContent = "Edit Titik Lokasi";
    dom.savePointBtn.textContent = "Simpan Perubahan";
    dom.deletePointBtn.hidden = false;

    dom.lokasiListView.hidden = true;
    dom.lokasiFormView.hidden = false;
    if (dom.editorBody) dom.editorBody.scrollTop = 0;

    setDraftCoordinates(lat, lng, true);
    renderPointList();
    renderMapPoints();
  }

  function handleLocationFormSubmit(e) {
    e.preventDefault();
    dom.formErrorMsg.hidden = true;

    const nama = dom.fieldNama.value.trim();
    const kategori = dom.fieldKategori.value;
    const lat = Number(dom.fieldLat.value);
    const lng = Number(dom.fieldLng.value);

    if (!nama) {
      dom.formErrorMsg.textContent = "Nama lokasi wajib diisi.";
      dom.formErrorMsg.hidden = false;
      dom.fieldNama.focus();
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !dom.fieldLat.value || !dom.fieldLng.value) {
      dom.formErrorMsg.textContent = "Klik peta atau isi lintang dan bujur yang valid terlebih dahulu.";
      dom.formErrorMsg.hidden = false;
      return;
    }

    const id = dom.fieldId.value.trim() || slugifyId(kategori, nama);
    const feature = {
      type: "Feature",
      properties: {
        id,
        nama,
        kategori,
        subkategori: dom.fieldSubkategori.value.trim(),
        dusun: dom.fieldDusun.value.trim() || detectDusunName(lng, lat) || "Desa Muncang",
        alamat: dom.fieldAlamat.value.trim() || "Desa Muncang, Kec. Sodonghilir, Kab. Tasikmalaya",
        deskripsi: dom.fieldDeskripsi.value.trim(),
        foto: dom.fieldFoto.value.trim(),
        kontak: dom.fieldKontak.value.trim(),
        jam_operasional: dom.fieldJam.value.trim(),
        sumber: dom.fieldSumber.value.trim() || "Survei Lapangan / Operator Desa",
        status_data: dom.fieldStatus.value,
        tanggal_survei: dom.fieldTanggal.value.trim()
      },
      geometry: {
        type: "Point",
        coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))]
      }
    };

    if (state.editingIndex >= 0) {
      state.features[state.editingIndex] = feature;
      showToast(`Draf "${nama}" diperbarui.`);
    } else {
      state.features.push(feature);
      showToast(`Titik baru "${nama}" masuk ke draf.`);
    }

    state.dirty.locations = true;
    refreshCategoryFilterCounts();
    updateConnectionAndPendingUI();
    showLokasiListView();
  }

  /* ========================================================================
     Tab 2: 9 Dusun Editor (Kawil, RW/RT, Sensus Pasti, Pendidikan/Kesehatan)
     ======================================================================== */

  function renderDusunList() {
    const dusuns = getDusunFeatures();
    dom.dusunList.innerHTML = dusuns
      .map((f, idx) => {
        const p = f.properties || {};
        const hasExact = Number.isFinite(p.penduduk) && p.penduduk > 0;
        const popLabel = hasExact ? `${formatInt(p.penduduk)} jiwa` : `± ${formatInt(p.estimasi_penduduk_rt)} jiwa`;
        const meta = `Kawil: ${p.kawil || "-"} · ${p.jumlah_rw || 0} RW / ${p.jumlah_rt || 0} RT`;
        return `
          <li class="dusun-row">
            <button type="button" class="dusun-btn" data-dusun-idx="${idx}">
              <span class="dusun-info">
                <span class="dusun-name">${escapeHtml(p.nama_dusun || `Dusun ${idx + 1}`)}</span>
                <span class="dusun-meta">${escapeHtml(meta)}</span>
              </span>
              <span class="row-tag${hasExact ? " is-photo" : ""}">${escapeHtml(popLabel)}</span>
            </button>
          </li>
        `;
      })
      .join("");
  }

  function showDusunListView() {
    state.editingDusunIndex = -1;
    dom.dusunFormView.hidden = true;
    dom.dusunListView.hidden = false;
    highlightSelectedDusunOnMap(-1);
    renderDusunList();
  }

  function openDusunForm(idx) {
    const f = getDusunFeatures()[idx];
    if (!f) return;
    state.editingDusunIndex = idx;
    const p = f.properties || {};

    dom.dusunFormTitle.textContent = p.nama_dusun || "Edit Dusun";
    dom.dusunSpatialMeta.innerHTML = `
      <div class="spatial-stat">
        <span>Luas BIG 2023</span>
        <strong>${formatDec(p.luas_km2, 2)} km²</strong>
      </div>
      <div class="spatial-stat">
        <span>Elevasi DEM</span>
        <strong>${p.elevasi_min_mdpl || 0}–${p.elevasi_max_mdpl || 0} m</strong>
      </div>
      <div class="spatial-stat">
        <span>Jalan OSM</span>
        <strong>${formatDec(p.jalan_km, 2)} km</strong>
      </div>
    `;

    dom.dusunFieldKawil.value = p.kawil || "";
    dom.dusunFieldRw.value = p.jumlah_rw ?? 0;
    dom.dusunFieldRt.value = p.jumlah_rt ?? 0;
    dom.dusunFieldPenduduk.value = Number.isFinite(p.penduduk) ? p.penduduk : "";
    dom.dusunFieldKk.value = Number.isFinite(p.kk) ? p.kk : "";
    dom.dusunPopHelper.textContent =
      `Estimasi saat ini dari porsi RT: ± ${formatInt(p.estimasi_penduduk_rt)} jiwa (± ${formatInt(p.estimasi_kk_rt)} KK). Isi angka pasti di atas jika sudah memiliki data sensus resmi per dusun.`;

    const edu = p.sarana_pendidikan || {};
    dom.dusunEduPaud.value = edu.paud_ra ?? 0;
    dom.dusunEduMda.value = edu.mda_tka ?? 0;
    dom.dusunEduSd.value = edu.sd_mi ?? 0;
    dom.dusunEduSltp.value = edu.sltp_mts ?? 0;
    dom.dusunEduSmk.value = edu.smk ?? 0;

    const hlt = p.sarana_kesehatan || {};
    dom.dusunHltPosyandu.value = hlt.posyandu ?? 0;
    dom.dusunHltPustu.value = hlt.pustu ?? 0;
    dom.dusunHltBidan.value = hlt.bidan ?? 0;
    dom.dusunHltParaji.value = hlt.paraji ?? 0;

    dom.dusunFormError.hidden = true;
    dom.dusunListView.hidden = true;
    dom.dusunFormView.hidden = false;
    if (dom.editorBody) dom.editorBody.scrollTop = 0;

    highlightSelectedDusunOnMap(idx);
    const layer = state.dusunLayerMap.get(idx);
    if (layer && layer.getBounds) {
      state.map.fitBounds(layer.getBounds(), { padding: [46, 46], maxZoom: 15.5 });
    }
  }

  function handleDusunFormSubmit(e) {
    e.preventDefault();
    dom.dusunFormError.hidden = true;
    const f = getDusunFeatures()[state.editingDusunIndex];
    if (!f) return;

    const kawil = dom.dusunFieldKawil.value.trim();
    const rw = Math.max(0, Math.round(Number(dom.dusunFieldRw.value) || 0));
    const rt = Math.max(0, Math.round(Number(dom.dusunFieldRt.value) || 0));
    if (!kawil) {
      dom.dusunFormError.textContent = "Nama Kepala Wilayah wajib diisi.";
      dom.dusunFormError.hidden = false;
      dom.dusunFieldKawil.focus();
      return;
    }

    const rawPop = dom.dusunFieldPenduduk.value.trim();
    const rawKk = dom.dusunFieldKk.value.trim();
    const penduduk = rawPop === "" ? null : Math.max(0, Math.round(Number(rawPop)));
    const kk = rawKk === "" ? null : Math.max(0, Math.round(Number(rawKk)));

    const edu = {
      paud_ra: Math.max(0, Math.round(Number(dom.dusunEduPaud.value) || 0)),
      mda_tka: Math.max(0, Math.round(Number(dom.dusunEduMda.value) || 0)),
      sd_mi: Math.max(0, Math.round(Number(dom.dusunEduSd.value) || 0)),
      sltp_mts: Math.max(0, Math.round(Number(dom.dusunEduSltp.value) || 0)),
      smk: Math.max(0, Math.round(Number(dom.dusunEduSmk.value) || 0))
    };
    const hlt = {
      posyandu: Math.max(0, Math.round(Number(dom.dusunHltPosyandu.value) || 0)),
      pustu: Math.max(0, Math.round(Number(dom.dusunHltPustu.value) || 0)),
      bidan: Math.max(0, Math.round(Number(dom.dusunHltBidan.value) || 0)),
      paraji: Math.max(0, Math.round(Number(dom.dusunHltParaji.value) || 0))
    };

    const p = f.properties;
    const rtChanged = p.jumlah_rt !== rt || p.jumlah_rw !== rw || p.kawil !== kawil;
    p.kawil = kawil;
    p.jumlah_rw = rw;
    p.jumlah_rt = rt;
    p.penduduk = Number.isFinite(penduduk) ? penduduk : null;
    p.kk = Number.isFinite(kk) ? kk : null;
    p.sarana_pendidikan = edu;
    p.total_pendidikan = edu.paud_ra + edu.mda_tka + edu.sd_mi + edu.sltp_mts + edu.smk;
    p.sarana_kesehatan = hlt;
    p.total_kesehatan = hlt.posyandu + hlt.pustu + hlt.bidan + hlt.paraji;

    // Sinkronkan otomatis ke profil-desa-muncang.json agar tidak pernah beda antarfile
    if (rtChanged && state.profileData?.pemerintahan?.kepala_wilayah) {
      const targetRow = state.profileData.pemerintahan.kepala_wilayah.find(
        (row) => row.dusun === p.nama_dusun
      );
      if (targetRow) {
        targetRow.nama = kawil;
        targetRow.rw = rw;
        targetRow.rt = rt;
      }
      const allDusuns = getDusunFeatures();
      state.profileData.wilayah.jumlah_rw = allDusuns.reduce((s, d) => s + (Number(d.properties?.jumlah_rw) || 0), 0);
      state.profileData.wilayah.jumlah_rt = allDusuns.reduce((s, d) => s + (Number(d.properties?.jumlah_rt) || 0), 0);
      state.dirty.profile = true;
    }

    recomputeDusunEstimatesFromTotals();
    state.dirty.dusun = true;
    updateConnectionAndPendingUI();
    showToast(`Data ${p.nama_dusun} tersimpan ke draf.`);
    showDusunListView();
  }

  /* ========================================================================
     Tab 3: Profil Desa Editor (Demografi, Lahan, Perangkat & BPD)
     ======================================================================== */

  function createStaffRowEl(item) {
    const row = document.createElement("div");
    row.className = "staff-row";
    row.innerHTML = `
      <input type="text" class="field-input staff-nama" placeholder="Nama lengkap" value="${escapeHtml(item.nama || "")}">
      <input type="text" class="field-input staff-jabatan" placeholder="Jabatan" value="${escapeHtml(item.jabatan || "")}">
      <select class="field-input staff-jk" aria-label="Jenis kelamin">
        <option value="L"${item.jk === "L" ? " selected" : ""}>L</option>
        <option value="P"${item.jk === "P" ? " selected" : ""}>P</option>
      </select>
      <button type="button" class="row-remove-btn" aria-label="Hapus baris" title="Hapus">×</button>
    `;
    row.querySelector(".row-remove-btn").addEventListener("click", () => row.remove());
    return row;
  }

  function updateProfilComputedStrips() {
    const laki = Math.max(0, Math.round(Number(dom.profLaki.value) || 0));
    const perempuan = Math.max(0, Math.round(Number(dom.profPerempuan.value) || 0));
    const total = laki + perempuan;
    const kk = Math.max(0, Math.round(Number(dom.profKk.value) || 0));
    const anggota = Math.max(0, total - kk);
    dom.profDemoComputed.textContent = `Total: ${formatInt(total)} jiwa · Anggota keluarga: ${formatInt(anggota)} jiwa`;

    const darat = Math.max(0, Number(dom.profDaratHa.value) || 0);
    const sawah = Math.max(0, Number(dom.profSawahHa.value) || 0);
    const totalHa = darat + sawah;
    dom.profLuasComputed.textContent = `Luas total profil: ${formatDec(totalHa, 1)} ha (darat + sawah)`;
  }

  function renderProfilForm() {
    const d = state.profileData;
    if (!d) return;

    dom.profKades.value = d.identitas?.kepala_desa || "";
    dom.profSekdes.value = d.identitas?.sekretaris_desa || "";
    dom.profTahun.value = d.identitas?.tahun_profil ?? 2026;
    dom.profPeriodeDemo.value = d.demografi?.periode || "";

    dom.profLaki.value = d.demografi?.laki_laki ?? 0;
    dom.profPerempuan.value = d.demografi?.perempuan ?? 0;
    dom.profKk.value = d.demografi?.kepala_keluarga ?? 0;

    dom.profDaratHa.value = d.wilayah?.tanah_darat_ha ?? 0;
    dom.profSawahHa.value = d.wilayah?.tanah_sawah_ha ?? 0;
    dom.profPerumahanHa.value = d.wilayah?.perumahan_ha ?? 0;
    dom.profLainHa.value = d.wilayah?.lain_lain_ha ?? 0;

    dom.perangkatRows.innerHTML = "";
    (d.pemerintahan?.pimpinan_perangkat || []).forEach((item) => {
      dom.perangkatRows.appendChild(createStaffRowEl(item));
    });

    dom.bpdRows.innerHTML = "";
    (d.pemerintahan?.bpd || []).forEach((item) => {
      dom.bpdRows.appendChild(createStaffRowEl(item));
    });

    updateProfilComputedStrips();
  }

  function collectStaffRows(container) {
    const rows = [];
    container.querySelectorAll(".staff-row").forEach((el) => {
      const nama = el.querySelector(".staff-nama")?.value.trim() || "";
      const jabatan = el.querySelector(".staff-jabatan")?.value.trim() || "";
      const jk = el.querySelector(".staff-jk")?.value === "P" ? "P" : "L";
      if (nama || jabatan) {
        rows.push({ nama, jabatan, jk });
      }
    });
    return rows;
  }

  function handleProfilFormSubmit(e) {
    e.preventDefault();
    dom.profilFormError.hidden = true;
    if (!state.profileData) return;

    const kades = dom.profKades.value.trim();
    const sekdes = dom.profSekdes.value.trim();
    if (!kades || !sekdes) {
      dom.profilFormError.textContent = "Nama Kepala Desa dan Sekretaris Desa wajib diisi.";
      dom.profilFormError.hidden = false;
      return;
    }

    const laki = Math.max(0, Math.round(Number(dom.profLaki.value) || 0));
    const perempuan = Math.max(0, Math.round(Number(dom.profPerempuan.value) || 0));
    const totalJiwa = laki + perempuan;
    const kk = Math.max(0, Math.round(Number(dom.profKk.value) || 0));
    if (kk > totalJiwa) {
      dom.profilFormError.textContent = "Jumlah Kepala Keluarga tidak boleh melebihi jumlah penduduk.";
      dom.profilFormError.hidden = false;
      return;
    }

    const darat = Math.round((Math.max(0, Number(dom.profDaratHa.value) || 0)) * 10) / 10;
    const sawah = Math.round((Math.max(0, Number(dom.profSawahHa.value) || 0)) * 10) / 10;
    const perumahan = Math.round((Math.max(0, Number(dom.profPerumahanHa.value) || 0)) * 10) / 10;
    const lain = Math.round((Math.max(0, Number(dom.profLainHa.value) || 0)) * 10) / 10;

    const demoChanged =
      state.profileData.demografi.jumlah_jiwa !== totalJiwa ||
      state.profileData.demografi.kepala_keluarga !== kk;

    state.profileData.identitas.kepala_desa = kades;
    state.profileData.identitas.sekretaris_desa = sekdes;
    state.profileData.identitas.tahun_profil = Math.round(Number(dom.profTahun.value) || 2026);
    state.profileData.demografi.periode = dom.profPeriodeDemo.value.trim() || "Terbaru";
    state.profileData.demografi.laki_laki = laki;
    state.profileData.demografi.perempuan = perempuan;
    state.profileData.demografi.jumlah_jiwa = totalJiwa;
    state.profileData.demografi.kepala_keluarga = kk;
    state.profileData.demografi.anggota_keluarga = totalJiwa - kk;

    state.profileData.wilayah.tanah_darat_ha = darat;
    state.profileData.wilayah.tanah_sawah_ha = sawah;
    state.profileData.wilayah.luas_profil_ha = Math.round((darat + sawah) * 10) / 10;
    state.profileData.wilayah.perumahan_ha = perumahan;
    state.profileData.wilayah.lain_lain_ha = lain;

    const perangkatList = collectStaffRows(dom.perangkatRows);
    const bpdList = collectStaffRows(dom.bpdRows);
    if (perangkatList.length > 0) state.profileData.pemerintahan.pimpinan_perangkat = perangkatList;
    if (bpdList.length > 0) state.profileData.pemerintahan.bpd = bpdList;

    state.dirty.profile = true;
    if (demoChanged) {
      recomputeDusunEstimatesFromTotals();
      state.dirty.dusun = true;
      renderDusunList();
    }

    updateConnectionAndPendingUI();
    showToast("Draf Profil Desa tersimpan.");
  }

  /* ========================================================================
     Tab 4: Cloudflare Worker Connection, Atomic Publish & Commit History
     ======================================================================== */

  function setWorkerStatusMessage(text, tone) {
    dom.workerTestStatus.textContent = text;
    dom.workerTestStatus.classList.remove("is-ok", "is-err");
    if (tone === "ok") dom.workerTestStatus.classList.add("is-ok");
    if (tone === "err") dom.workerTestStatus.classList.add("is-err");
    dom.workerTestStatus.hidden = !text;
  }

  async function testWorkerHealth(apiUrl) {
    const clean = normalizeUrl(apiUrl);
    if (!clean) {
      setWorkerStatusMessage("Belum ada URL Worker. Sistem berjalan dalam Mode Lokal (unduh manual).", "");
      return false;
    }
    setWorkerStatusMessage("Menguji koneksi ke Cloudflare Worker...", "");
    try {
      const res = await fetch(`${clean}/api/health`, { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setWorkerStatusMessage(
          `Terhubung ke ${data.repo || "GitHub"} (branch ${data.branch || "main"}).`,
          "ok"
        );
        return true;
      }
      setWorkerStatusMessage(
        data?.error || `Worker merespons HTTP ${res.status}. Pastikan Secret Cloudflare sudah terpasang.`,
        "err"
      );
      return false;
    } catch (_err) {
      setWorkerStatusMessage("Gagal menghubungi Worker. Periksa URL dan pengaturan ALLOWED_ORIGINS.", "err");
      return false;
    }
  }

  async function fetchCommitHistory() {
    if (!hasLiveWorkerSession()) {
      dom.commitHistoryList.innerHTML = "";
      dom.commitHistoryNote.hidden = false;
      dom.commitHistoryNote.textContent = getConfiguredApiUrl()
        ? "Masuk ulang melalui Cloudflare Worker untuk melihat riwayat publikasi GitHub."
        : "Hubungkan Cloudflare Worker untuk melihat riwayat publikasi secara langsung.";
      return;
    }

    dom.commitHistoryNote.hidden = false;
    dom.commitHistoryNote.textContent = "Memuat riwayat commit GitHub...";

    try {
      const res = await fetch(`${state.workerSession.apiUrl}/api/status`, {
        headers: { Authorization: `Bearer ${state.workerSession.token}` },
        cache: "no-store"
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        clearWorkerSession();
        updateConnectionAndPendingUI();
        dom.commitHistoryNote.textContent = "Sesi publikasi berakhir. Silakan keluar lalu masuk kembali.";
        return;
      }
      if (!res.ok || !data?.ok) {
        dom.commitHistoryNote.textContent = data?.error || "Gagal memuat riwayat GitHub.";
        return;
      }

      const commits = Array.isArray(data.commits) ? data.commits : [];
      if (commits.length === 0) {
        dom.commitHistoryNote.textContent = "Belum ada riwayat commit pada branch ini.";
        dom.commitHistoryList.innerHTML = "";
        return;
      }

      dom.commitHistoryNote.hidden = true;
      const fmt = new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
      dom.commitHistoryList.innerHTML = commits
        .map((c) => {
          const when = c.date ? fmt.format(new Date(c.date)) : "";
          return `
            <li class="commit-item">
              <span class="commit-msg">${escapeHtml(c.message)}</span>
              <span class="commit-meta">
                <span>${escapeHtml(when)}</span>
                <a href="${escapeHtml(c.url)}" target="_blank" rel="noopener noreferrer">#${escapeHtml(c.sha)}</a>
              </span>
            </li>
          `;
        })
        .join("");
    } catch (_err) {
      dom.commitHistoryNote.textContent = "Tidak dapat menjangkau server publikasi untuk memuat riwayat.";
    }
  }

  function openPublishModal() {
    if (!hasAnyPendingChanges()) {
      showToast("Belum ada perubahan draf untuk dipublikasikan.");
      return;
    }
    if (!hasLiveWorkerSession()) {
      setActiveTab("publikasi");
      showToast(
        getConfiguredApiUrl()
          ? "Sesi publikasi belum aktif — silakan keluar & masuk ulang."
          : "Mode lokal aktif — unduh file di bawah atau hubungkan Cloudflare Worker."
      );
      return;
    }

    const changes = getPendingChangesList();
    dom.modalPendingList.innerHTML = changes
      .map(
        (item) => `
          <li class="pending-item">
            <strong>${escapeHtml(item.label)}</strong>
            <span>${escapeHtml(item.meta)}</span>
          </li>
        `
      )
      .join("");
    dom.modalCommitNote.value =
      dom.publishNoteInput.value.trim() || buildSuggestedCommitNote(changes);
    dom.modalPublishError.hidden = true;
    dom.confirmPublishBtn.disabled = false;
    dom.confirmPublishBtn.textContent = "Publikasikan Sekarang";
    dom.publishModalBackdrop.hidden = false;
    dom.modalCommitNote.focus();
  }

  function closePublishModal() {
    if (state.publishing) return;
    dom.publishModalBackdrop.hidden = true;
  }

  async function executeAtomicPublish(noteText) {
    if (state.publishing) return;
    if (!hasLiveWorkerSession()) {
      closePublishModal();
      setActiveTab("publikasi");
      showToast("Hubungkan Cloudflare Worker terlebih dahulu untuk publikasi otomatis.");
      return;
    }

    const files = [];
    if (state.dirty.locations) {
      files.push({
        path: "data/lokasi-desa.geojson",
        content: buildLocationsJsonString(),
        encoding: "utf-8"
      });
    }
    if (state.dirty.dusun) {
      files.push({
        path: "data/batas-dusun-muncang.geojson",
        content: buildDusunJsonString(),
        encoding: "utf-8"
      });
    }
    if (state.dirty.profile) {
      files.push({
        path: "data/profil-desa-muncang.json",
        content: buildProfileJsonString(),
        encoding: "utf-8"
      });
    }
    getReferencedPendingPhotos().forEach((photo) => {
      files.push({
        path: photo.path,
        content: photo.base64,
        encoding: "base64"
      });
    });

    if (files.length === 0) return;

    state.publishing = true;
    dom.modalPublishError.hidden = true;
    dom.confirmPublishBtn.disabled = true;
    dom.confirmPublishBtn.textContent = "Mempublikasikan...";
    dom.publishNowBtn.disabled = true;
    dom.publishNowBtn.textContent = "Mempublikasikan...";

    try {
      const res = await fetch(`${state.workerSession.apiUrl}/api/publish`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${state.workerSession.token}`
        },
        body: JSON.stringify({
          message: (noteText || buildSuggestedCommitNote(getPendingChangesList())).trim(),
          files
        })
      });
      const data = await res.json().catch(() => null);

      if (res.status === 401) {
        clearWorkerSession();
        updateConnectionAndPendingUI();
        closePublishModal();
        // Buka kembali gerbang login tanpa menghapus draf di memori!
        openAuthGateForReauth("Sesi publikasi Anda telah berakhir. Masukkan sandi kembali — draf perubahan Anda tetap aman.");
        return;
      }

      if (!res.ok || !data?.ok) {
        const errText = data?.error || `Publikasi gagal (HTTP ${res.status}).`;
        dom.modalPublishError.textContent = errText;
        dom.modalPublishError.hidden = false;
        showToast(errText);
        return;
      }

      // Sukses: bersihkan status draf
      state.dirty.locations = false;
      state.dirty.dusun = false;
      state.dirty.profile = false;
      state.pendingPhotos.clear();
      dom.publishNoteInput.value = "";
      dom.publishModalBackdrop.hidden = true;

      dom.publishReceipt.innerHTML = `
        <strong>Berhasil dipublikasikan!</strong>
        ${files.length} file tersimpan ke GitHub
        (<a href="${escapeHtml(data.commitUrl)}" target="_blank" rel="noopener noreferrer">commit #${escapeHtml(data.commitSha)}</a>).
        Perubahan akan tampil di peta publik dalam ±1 menit.
      `;
      dom.publishReceipt.hidden = false;

      updateConnectionAndPendingUI();
      setActiveTab("publikasi");
      fetchCommitHistory();
      showToast("Berhasil dipublikasikan — tampil di peta dalam ±1 menit.");
    } catch (_err) {
      const errText = "Koneksi ke server publikasi terputus. Periksa jaringan lalu coba lagi.";
      dom.modalPublishError.textContent = errText;
      dom.modalPublishError.hidden = false;
      showToast(errText);
    } finally {
      state.publishing = false;
      dom.confirmPublishBtn.disabled = false;
      dom.confirmPublishBtn.textContent = "Publikasikan Sekarang";
      dom.publishNowBtn.disabled = false;
      updateConnectionAndPendingUI();
    }
  }

  /* ========================================================================
     Import & Manual Export Fallback
     ======================================================================== */

  function handleImportFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || parsed.type !== "FeatureCollection" || !Array.isArray(parsed.features)) {
          throw new Error("Format bukan GeoJSON FeatureCollection.");
        }
        const incoming = parsed.features.filter((f) => f && f.geometry && f.geometry.type === "Point");
        const isSuggestionFile =
          parsed.metadata &&
          (parsed.metadata.tipe === "usulan_warga" || parsed.metadata.tipe === "koreksi_warga");

        if (isSuggestionFile || (incoming.length <= 3 && state.features.length > 5)) {
          let mergedCount = 0;
          let lastIdx = state.features.length - 1;
          incoming.forEach((ft) => {
            const incomingId = ft.properties && ft.properties.id;
            const existingIdx = incomingId
              ? state.features.findIndex((item) => item.properties && item.properties.id === incomingId)
              : -1;
            if (existingIdx >= 0) {
              state.features[existingIdx] = ft;
              lastIdx = existingIdx;
            } else {
              state.features.push(ft);
              lastIdx = state.features.length - 1;
            }
            mergedCount++;
          });
          state.dirty.locations = true;
          refreshCategoryFilterCounts();
          updateConnectionAndPendingUI();
          renderPointList();
          renderMapPoints();
          setActiveTab("lokasi");
          if (mergedCount === 1 && lastIdx >= 0) {
            openEditForm(lastIdx);
            showToast(`Usulan dari ${file.name} ditambahkan — periksa lalu simpan.`);
          } else {
            showToast(`${mergedCount} titik dari ${file.name} digabungkan ke draf.`);
          }
        } else {
          state.features = incoming;
          state.dirty.locations = true;
          refreshCategoryFilterCounts();
          updateConnectionAndPendingUI();
          showLokasiListView();
          setActiveTab("lokasi");
          showToast(`Memuat ${state.features.length} titik dari ${file.name}.`);
        }
      } catch (err) {
        showToast(`Gagal membaca file: ${err.message}`);
      } finally {
        e.target.value = "";
      }
    };
    reader.readAsText(file);
  }

  /* ========================================================================
     Initial Data Load
     ======================================================================== */

  async function loadInitialData() {
    try {
      const [boundaryRes, locRes, dusunRes, profilRes] = await Promise.all([
        fetch(CFG.dataPaths.boundary, { cache: "no-cache" }),
        fetch(CFG.dataPaths.locations, { cache: "no-cache" }),
        fetch(CFG.dataPaths.dusunBoundary, { cache: "no-cache" }),
        fetch(CFG.dataPaths.profile, { cache: "no-cache" })
      ]);

      const boundaryGj = await boundaryRes.json();
      const locGj = await locRes.json();
      const dusunGj = dusunRes.ok ? await dusunRes.json() : null;
      const profilJson = profilRes.ok ? await profilRes.json() : null;

      if (boundaryGj.features && boundaryGj.features[0]?.geometry?.type === "Polygon") {
        state.boundaryRing = boundaryGj.features[0].geometry.coordinates[0];
      }

      if (state.dusunLayer) state.map.removeLayer(state.dusunLayer);
      if (state.boundaryLayer) state.map.removeLayer(state.boundaryLayer);
      state.dusunLayerMap.clear();

      if (dusunGj && Array.isArray(dusunGj.features)) {
        state.dusunCollection = dusunGj;
        state.dusunLayer = L.geoJSON(dusunGj, {
          style: {
            color: "#142B44",
            weight: 1.2,
            dashArray: "4 4",
            opacity: 0.45,
            fill: false
          },
          onEachFeature: (feature, layer) => {
            const idx = dusunGj.features.indexOf(feature);
            state.dusunLayerMap.set(idx, layer);
            layer.on("click", (evt) => {
              if (state.activeTab === "dusun") {
                L.DomEvent.stopPropagation(evt);
                openDusunForm(idx);
              }
            });
          }
        }).addTo(state.map);
      }

      state.boundaryLayer = L.geoJSON(boundaryGj, {
        interactive: false,
        style: {
          color: "#142B44",
          weight: 2.5,
          fillColor: "#142B44",
          fillOpacity: 0.04
        }
      }).addTo(state.map);

      state.boundaryBounds = state.boundaryLayer.getBounds();
      state.map.fitBounds(state.boundaryBounds, { padding: [32, 32] });

      state.locationsCollection = locGj;
      state.features = Array.isArray(locGj.features) ? locGj.features : [];
      state.profileData = profilJson;

      state.dirty = { locations: false, dusun: false, profile: false };
      state.pendingPhotos.clear();

      populateCategoryOptions();
      refreshCategoryFilterCounts();
      renderPointList();
      renderMapPoints();
      renderDusunList();
      renderProfilForm();
      updateConnectionAndPendingUI();
      dom.workerUrlInput.value = getConfiguredApiUrl();
      fetchCommitHistory();
    } catch (err) {
      showToast(`Gagal memuat data awal (${err.message}).`);
    }
  }

  /* ========================================================================
     Event Binding
     ======================================================================== */

  function bindEvents() {
    // 4-tab navigation
    dom.tabLokasi.addEventListener("click", () => setActiveTab("lokasi"));
    dom.tabDusun.addEventListener("click", () => setActiveTab("dusun"));
    dom.tabProfil.addEventListener("click", () => setActiveTab("profil"));
    dom.tabPublikasi.addEventListener("click", () => {
      setActiveTab("publikasi");
      fetchCommitHistory();
    });
    dom.connStatusPill.addEventListener("click", () => setActiveTab("publikasi"));
    dom.headerPublishBtn.addEventListener("click", openPublishModal);

    // Tab 1: Lokasi
    dom.newPointBtn.addEventListener("click", () => openNewForm(true));
    dom.backToListBtn.addEventListener("click", showLokasiListView);
    dom.cancelFormBtn.addEventListener("click", showLokasiListView);
    dom.listSearchInput.addEventListener("input", renderPointList);
    dom.listCategoryFilter.addEventListener("change", renderPointList);
    dom.quickImportInput.addEventListener("change", handleImportFile);

    dom.pointList.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-edit-idx]");
      if (!btn) return;
      openEditForm(Number(btn.getAttribute("data-edit-idx")));
    });

    dom.locationForm.addEventListener("submit", handleLocationFormSubmit);

    dom.deletePointBtn.addEventListener("click", () => {
      if (state.editingIndex < 0) return;
      const target = state.features[state.editingIndex];
      const name = target?.properties?.nama || "titik ini";
      if (!window.confirm(`Hapus "${name}" dari daftar lokasi?`)) return;
      state.features.splice(state.editingIndex, 1);
      state.dirty.locations = true;
      refreshCategoryFilterCounts();
      updateConnectionAndPendingUI();
      showLokasiListView();
      showToast(`"${name}" dihapus dari draf.`);
    });

    const onCoordInput = () => {
      const lat = Number(dom.fieldLat.value);
      const lng = Number(dom.fieldLng.value);
      if (Number.isFinite(lat) && Number.isFinite(lng) && dom.fieldLat.value && dom.fieldLng.value) {
        setDraftCoordinates(lat, lng, false);
      } else {
        checkBoundaryWarning();
      }
    };
    dom.fieldLat.addEventListener("input", onCoordInput);
    dom.fieldLng.addEventListener("input", onCoordInput);

    dom.useMyGpsBtn.addEventListener("click", () => {
      if (!navigator.geolocation) {
        showToast("Browser tidak mendukung GPS.");
        return;
      }
      showToast("Mengambil koordinat GPS...");
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setDraftCoordinates(pos.coords.latitude, pos.coords.longitude, true);
          showToast("Koordinat GPS terisi otomatis.");
        },
        () => showToast("Gagal mengambil lokasi GPS."),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });

    dom.photoFileInput.addEventListener("change", handlePhotoUpload);
    dom.fieldFoto.addEventListener("input", updatePhotoPreview);
    dom.clearPhotoBtn.addEventListener("click", () => {
      const cur = dom.fieldFoto.value.trim();
      if (cur && state.pendingPhotos.has(cur)) state.pendingPhotos.delete(cur);
      dom.fieldFoto.value = "";
      updatePhotoPreview();
    });

    // Tab 2: 9 Dusun
    dom.dusunList.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-dusun-idx]");
      if (!btn) return;
      openDusunForm(Number(btn.getAttribute("data-dusun-idx")));
    });
    dom.backToDusunListBtn.addEventListener("click", showDusunListView);
    dom.cancelDusunBtn.addEventListener("click", showDusunListView);
    dom.dusunForm.addEventListener("submit", handleDusunFormSubmit);

    // Tab 3: Profil Desa
    [dom.profLaki, dom.profPerempuan, dom.profKk, dom.profDaratHa, dom.profSawahHa].forEach((input) => {
      input.addEventListener("input", updateProfilComputedStrips);
    });
    dom.addPerangkatBtn.addEventListener("click", () => {
      dom.perangkatRows.appendChild(createStaffRowEl({ nama: "", jabatan: "", jk: "L" }));
    });
    dom.addBpdBtn.addEventListener("click", () => {
      dom.bpdRows.appendChild(createStaffRowEl({ nama: "", jabatan: "Anggota", jk: "L" }));
    });
    dom.profilForm.addEventListener("submit", handleProfilFormSubmit);

    // Tab 4: Publikasi & Backup
    dom.publishNowBtn.addEventListener("click", () => {
      if (hasLiveWorkerSession()) {
        openPublishModal();
      } else {
        dom.workerUrlInput.focus();
        showToast("Pasang URL Cloudflare Worker di bawah, atau gunakan tombol Unduh Manual.");
      }
    });

    dom.discardDraftBtn.addEventListener("click", () => {
      if (!window.confirm("Batalkan semua perubahan draf yang belum dipublikasikan?")) return;
      dom.publishReceipt.hidden = true;
      loadInitialData();
      showToast("Semua draf dibatalkan & data dimuat ulang.");
    });

    dom.saveWorkerUrlBtn.addEventListener("click", async () => {
      const url = normalizeUrl(dom.workerUrlInput.value);
      try {
        if (url) window.localStorage.setItem(WORKER_URL_STORAGE_KEY, url);
        else window.localStorage.removeItem(WORKER_URL_STORAGE_KEY);
      } catch (_err) {}

      const ok = await testWorkerHealth(url);
      if (ok && !hasLiveWorkerSession()) {
        openAuthGateForReauth("Koneksi Cloudflare Worker berhasil! Masukkan kata sandi sekali lagi untuk mengaktifkan sesi publikasi langsung.");
      }
      updateConnectionAndPendingUI();
    });

    dom.clearWorkerUrlBtn.addEventListener("click", () => {
      try {
        window.localStorage.removeItem(WORKER_URL_STORAGE_KEY);
      } catch (_err) {}
      dom.workerUrlInput.value = getConfiguredApiUrl();
      testWorkerHealth(dom.workerUrlInput.value);
      updateConnectionAndPendingUI();
    });

    dom.refreshHistoryBtn.addEventListener("click", fetchCommitHistory);

    dom.dlLokasiBtn.addEventListener("click", () => {
      triggerDownload("lokasi-desa.geojson", buildLocationsJsonString(), "application/geo+json;charset=utf-8");
      showToast("lokasi-desa.geojson berhasil diunduh.");
    });
    dom.dlDusunBtn.addEventListener("click", () => {
      triggerDownload("batas-dusun-muncang.geojson", buildDusunJsonString(), "application/geo+json;charset=utf-8");
      showToast("batas-dusun-muncang.geojson berhasil diunduh.");
    });
    dom.dlProfilBtn.addEventListener("click", () => {
      triggerDownload("profil-desa-muncang.json", buildProfileJsonString(), "application/json;charset=utf-8");
      showToast("profil-desa-muncang.json berhasil diunduh.");
    });
    dom.copyGeojsonBtn.addEventListener("click", () => {
      const text = buildLocationsJsonString();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(text)
          .then(() => showToast("JSON lokasi disalin ke clipboard."))
          .catch(() => showToast("Gagal menyalin JSON."));
      } else {
        showToast("Browser tidak mendukung salin otomatis.");
      }
    });
    dom.importFileInput.addEventListener("change", handleImportFile);

    // Publish Confirmation Modal
    dom.closePublishModalBtn.addEventListener("click", closePublishModal);
    dom.cancelPublishModalBtn.addEventListener("click", closePublishModal);
    dom.publishModalBackdrop.addEventListener("click", (e) => {
      if (e.target === dom.publishModalBackdrop) closePublishModal();
    });
    dom.confirmPublishBtn.addEventListener("click", () => {
      executeAtomicPublish(dom.modalCommitNote.value);
    });

    // Map Controls
    dom.edOsmBtn.addEventListener("click", () => setBasemap("osm"));
    dom.edTopoBtn.addEventListener("click", () => setBasemap("topo"));
    dom.edSatBtn.addEventListener("click", () => setBasemap("satellite"));
    dom.edFitBtn.addEventListener("click", () => {
      if (state.boundaryBounds) state.map.fitBounds(state.boundaryBounds, { padding: [32, 32] });
    });

    window.addEventListener("beforeunload", (e) => {
      if (hasAnyPendingChanges()) {
        e.preventDefault();
        e.returnValue = "";
      }
    });
  }

  /* ========================================================================
     Authentication (Server-Side Cloudflare Worker + Local Fallback)
     ======================================================================== */

  async function sha256Hex(text) {
    if (window.crypto && window.crypto.subtle) {
      const bytes = new TextEncoder().encode(text);
      const buf = await window.crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const data = new TextEncoder().encode(text);
    const bitLen = data.length * 8;
    const padLen = ((data.length + 9 + 63) >> 6) << 6;
    const msg = new Uint8Array(padLen);
    msg.set(data);
    msg[data.length] = 0x80;
    const view = new DataView(msg.buffer);
    view.setUint32(padLen - 4, bitLen >>> 0, false);
    view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    const w = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let i = 0; i < padLen; i += 64) {
      for (let j = 0; j < 16; j++) w[j] = view.getUint32(i + j * 4, false);
      for (let j = 16; j < 64; j++) {
        const s0 = rotr(w[j - 15], 7) ^ rotr(w[j - 15], 18) ^ (w[j - 15] >>> 3);
        const s1 = rotr(w[j - 2], 17) ^ rotr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let j = 0; j < 64; j++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[j] + w[j]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map((v) => v.toString(16).padStart(8, "0")).join("");
  }

  function loadStoredWorkerSession() {
    try {
      const raw = window.sessionStorage.getItem(WORKER_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.token && Date.parse(parsed.expiresAt || "") > Date.now() + 15000) {
        return parsed;
      }
    } catch (_err) {}
    return null;
  }

  function saveWorkerSession(sess) {
    state.workerSession = sess;
    try {
      window.sessionStorage.setItem(WORKER_SESSION_KEY, JSON.stringify(sess));
    } catch (_err) {}
  }

  function clearWorkerSession() {
    state.workerSession = null;
    try {
      window.sessionStorage.removeItem(WORKER_SESSION_KEY);
    } catch (_err) {}
  }

  function updateAuthGateModeBanner() {
    const apiUrl = getConfiguredApiUrl();
    if (apiUrl) {
      dom.authModeNote.textContent = "Publikasi langsung aktif (terhubung ke Cloudflare Worker).";
      dom.authModeNote.hidden = false;
    } else {
      dom.authModeNote.hidden = true;
    }
  }

  function openAuthGateForReauth(notice) {
    updateAuthGateModeBanner();
    dom.editorShell.hidden = true;
    dom.authGate.hidden = false;
    dom.authPasswordInput.value = "";
    dom.authErrorMsg.textContent = notice || "";
    dom.authErrorMsg.hidden = !notice;
    dom.authPasswordInput.focus();
  }

  function unlockEditor() {
    dom.authGate.hidden = true;
    dom.editorShell.hidden = false;
    dom.authErrorMsg.hidden = true;

    if (!state.initialized) {
      state.initialized = true;
      initMap();
      bindEvents();
      loadInitialData();
    } else {
      updateConnectionAndPendingUI();
      fetchCommitHistory();
      if (state.map) {
        window.requestAnimationFrame(() => {
          state.map.invalidateSize();
        });
      }
    }
  }

  function lockEditor() {
    try {
      window.sessionStorage.removeItem(LOCAL_SESSION_KEY);
    } catch (_err) {}
    clearWorkerSession();
    openAuthGateForReauth("");
  }

  function setupAuthGate() {
    updateAuthGateModeBanner();

    const storedWorker = loadStoredWorkerSession();
    const apiUrl = getConfiguredApiUrl();
    let unlocked = false;

    if (apiUrl && storedWorker && storedWorker.apiUrl === apiUrl) {
      state.workerSession = storedWorker;
      unlocked = true;
    } else if (!apiUrl) {
      try {
        unlocked = window.sessionStorage.getItem(LOCAL_SESSION_KEY) === LOCAL_AUTH_HASH;
      } catch (_err) {}
    }

    if (unlocked) {
      unlockEditor();
    } else {
      dom.authGate.hidden = false;
      dom.editorShell.hidden = true;
      dom.authPasswordInput.focus();
    }

    dom.togglePwdBtn.addEventListener("click", () => {
      const show = dom.authPasswordInput.type === "password";
      dom.authPasswordInput.type = show ? "text" : "password";
      dom.togglePwdBtn.setAttribute("aria-pressed", String(show));
      dom.togglePwdBtn.setAttribute("aria-label", show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi");
    });

    dom.authForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      dom.authErrorMsg.hidden = true;
      const val = dom.authPasswordInput.value;
      if (!val) {
        dom.authErrorMsg.textContent = "Masukkan kata sandi terlebih dahulu.";
        dom.authErrorMsg.hidden = false;
        dom.authPasswordInput.focus();
        return;
      }

      const activeApiUrl = getConfiguredApiUrl();
      if (activeApiUrl) {
        dom.authSubmitBtn.disabled = true;
        dom.authSubmitBtn.textContent = "Memverifikasi...";
        try {
          const res = await fetch(`${activeApiUrl}/api/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password: val })
          });
          const data = await res.json().catch(() => null);
          if (res.ok && data?.ok && data.token) {
            saveWorkerSession({
              token: data.token,
              expiresAt: data.expiresAt,
              apiUrl: activeApiUrl,
              repo: data.repo,
              branch: data.branch
            });
            unlockEditor();
            return;
          }
          // 401 / 429: tolak tegas tanpa fallback lokal
          dom.authErrorMsg.textContent = data?.error || "Kata sandi pengelola tidak sesuai.";
          dom.authErrorMsg.hidden = false;
          dom.authPasswordInput.select();
          return;
        } catch (_networkErr) {
          // Server tidak terjangkau (offline): izinkan fallback ke mode lokal bila hash cocok
          const hashed = await sha256Hex(val);
          if (hashed === LOCAL_AUTH_HASH) {
            try {
              window.sessionStorage.setItem(LOCAL_SESSION_KEY, LOCAL_AUTH_HASH);
            } catch (_err) {}
            unlockEditor();
            showToast("Server publikasi tidak terjangkau — masuk dalam Mode Lokal.");
            return;
          }
          dom.authErrorMsg.textContent = "Server publikasi tidak terjangkau dan sandi lokal tidak sesuai.";
          dom.authErrorMsg.hidden = false;
          return;
        } finally {
          dom.authSubmitBtn.disabled = false;
          dom.authSubmitBtn.textContent = "Masuk Pengelola";
        }
      }

      // Mode Lokal (sebelum Cloudflare Worker dipasang)
      const hashed = await sha256Hex(val);
      if (hashed === LOCAL_AUTH_HASH) {
        try {
          window.sessionStorage.setItem(LOCAL_SESSION_KEY, LOCAL_AUTH_HASH);
        } catch (_err) {}
        unlockEditor();
      } else {
        dom.authErrorMsg.textContent = "Kata sandi tidak sesuai. Periksa kembali lalu coba lagi.";
        dom.authErrorMsg.hidden = false;
        dom.authPasswordInput.select();
      }
    });

    dom.lockEditorBtn.addEventListener("click", lockEditor);
  }

  document.addEventListener("DOMContentLoaded", () => {
    setupAuthGate();
  });
})();
