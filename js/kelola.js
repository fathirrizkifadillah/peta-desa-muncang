/* ==========================================================================
   Pengelola Data Lokasi — Editor GeoJSON Statis (kelola.html)
   100% client-side, tanpa server/database, siap dipakai tim KKN & perangkat desa.
   ========================================================================== */

(function () {
  "use strict";

  const CFG = window.MUNCANG_CONFIG;
  const CATEGORY_MAP = new Map(CFG.categories.map((c) => [c.id, c]));
  const AUTH_HASH = "1541683d792995f279781e530eaf0c831ea0db947f24eaa3b33dee5bfb895284";
  const AUTH_SESSION_KEY = "muncang_kelola_auth_v1";

  const state = {
    initialized: false,
    map: null,
    basemaps: {},
    activeBasemap: "osm",
    boundaryRing: null,
    boundaryBounds: null,
    boundaryLayer: null,
    dusunFeatures: [],
    dusunLayer: null,
    features: [],
    markersLayer: null,
    draftMarker: null,
    editingIndex: -1, // -1 = adding new
    isDirty: false,
    toastTimer: null
  };

  const dom = {
    authGate: document.getElementById("authGate"),
    authForm: document.getElementById("authForm"),
    authPasswordInput: document.getElementById("authPasswordInput"),
    togglePwdBtn: document.getElementById("togglePwdBtn"),
    authErrorMsg: document.getElementById("authErrorMsg"),
    editorShell: document.getElementById("editorShell"),
    lockEditorBtn: document.getElementById("lockEditorBtn"),

    dirtyBadge: document.getElementById("dirtyBadge"),
    downloadGeojsonBtn: document.getElementById("downloadGeojsonBtn"),
    copyGeojsonBtn: document.getElementById("copyGeojsonBtn"),
    importFileInput: document.getElementById("importFileInput"),

    tabList: document.getElementById("tabList"),
    tabForm: document.getElementById("tabForm"),
    listCountBadge: document.getElementById("listCountBadge"),
    formTabLabel: document.getElementById("formTabLabel"),
    panelList: document.getElementById("panelList"),
    panelForm: document.getElementById("panelForm"),

    listSearchInput: document.getElementById("listSearchInput"),
    newPointBtn: document.getElementById("newPointBtn"),
    pointList: document.getElementById("pointList"),
    listEmptyMsg: document.getElementById("listEmptyMsg"),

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
    fieldAlamat: document.getElementById("fieldAlamat"),
    fieldDeskripsi: document.getElementById("fieldDeskripsi"),
    fieldKontak: document.getElementById("fieldKontak"),
    fieldJam: document.getElementById("fieldJam"),
    fieldFoto: document.getElementById("fieldFoto"),
    photoPreviewWrap: document.getElementById("photoPreviewWrap"),
    photoPreviewImg: document.getElementById("photoPreviewImg"),
    photoPreviewStatus: document.getElementById("photoPreviewStatus"),
    detectedDusunHint: document.getElementById("detectedDusunHint"),
    fieldSumber: document.getElementById("fieldSumber"),
    fieldTanggal: document.getElementById("fieldTanggal"),
    useMyGpsBtn: document.getElementById("useMyGpsBtn"),
    formErrorMsg: document.getElementById("formErrorMsg"),
    savePointBtn: document.getElementById("savePointBtn"),
    cancelFormBtn: document.getElementById("cancelFormBtn"),
    deletePointBtn: document.getElementById("deletePointBtn"),

    edOsmBtn: document.getElementById("edOsmBtn"),
    edTopoBtn: document.getElementById("edTopoBtn"),
    edSatBtn: document.getElementById("edSatBtn"),
    edFitBtn: document.getElementById("edFitBtn"),
    editorToast: document.getElementById("editorToast")
  };

  function escapeHtml(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    dom.editorToast.textContent = msg;
    dom.editorToast.hidden = false;
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => {
      dom.editorToast.hidden = true;
    }, 2600);
  }

  function setDirty(flag) {
    state.isDirty = flag;
    dom.dirtyBadge.hidden = !flag;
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

  function detectDusunName(lng, lat) {
    for (const ft of state.dusunFeatures) {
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

  function updatePhotoPreview() {
    const val = dom.fieldFoto.value.trim();
    if (!val) {
      dom.photoPreviewWrap.hidden = true;
      dom.photoPreviewImg.hidden = true;
      return;
    }
    dom.photoPreviewWrap.hidden = false;
    dom.photoPreviewImg.hidden = false;
    dom.photoPreviewStatus.textContent = "Memuat pratinjau foto...";
    dom.photoPreviewImg.onload = () => {
      dom.photoPreviewImg.hidden = false;
      dom.photoPreviewStatus.textContent = "Foto ditemukan dan siap tampil di peta.";
    };
    dom.photoPreviewImg.onerror = () => {
      dom.photoPreviewImg.hidden = true;
      dom.photoPreviewStatus.textContent = "File foto belum ditemukan pada path tersebut (pastikan file sudah disimpan ke assets/foto/).";
    };
    dom.photoPreviewImg.src = val;
  }

  function checkBoundaryWarning() {
    const lat = Number(dom.fieldLat.value);
    const lng = Number(dom.fieldLng.value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !dom.fieldLat.value || !dom.fieldLng.value) {
      dom.outsideWarning.hidden = true;
      dom.detectedDusunHint.hidden = true;
      return;
    }
    const inside = isPointInBoundary(lng, lat);
    dom.outsideWarning.hidden = inside;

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

  function slugifyId(catId, name) {
    const prefix = catId.slice(0, 3);
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24) || "lokasi";
    let candidate = `${prefix}-${slug}`;
    let counter = 2;
    const existing = new Set(state.features.map((f) => f.properties && f.properties.id));
    while (existing.has(candidate)) {
      candidate = `${prefix}-${slug}-${counter++}`;
    }
    return candidate;
  }

  function populateCategoryOptions() {
    dom.fieldKategori.innerHTML = CFG.categories
      .map((cat) => `<option value="${cat.id}">${escapeHtml(cat.label)}</option>`)
      .join("");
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
      setActiveTab("form");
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
    if (state.boundaryLayer) {
      state.boundaryLayer.setStyle({ color: strokeCol });
    }
    if (state.dusunLayer) {
      state.dusunLayer.setStyle({ color: strokeCol });
    }
  }

  function setActiveTab(tab) {
    const isList = tab === "list";
    dom.tabList.classList.toggle("is-active", isList);
    dom.tabList.setAttribute("aria-selected", String(isList));
    dom.tabForm.classList.toggle("is-active", !isList);
    dom.tabForm.setAttribute("aria-selected", String(!isList));
    dom.panelList.hidden = !isList;
    dom.panelForm.hidden = isList;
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
        openEditForm(idx);
      });
      marker.addTo(state.markersLayer);
    });
  }

  function renderList() {
    const q = dom.listSearchInput.value.trim().toLowerCase();
    dom.listCountBadge.textContent = String(state.features.length);

    const indexed = state.features
      .map((f, idx) => ({ f, idx }))
      .filter(({ f }) => {
        if (!q) return true;
        const p = f.properties || {};
        return [p.nama, p.dusun, p.kategori, p.alamat].join(" ").toLowerCase().includes(q);
      });

    if (indexed.length === 0) {
      dom.pointList.innerHTML = "";
      dom.listEmptyMsg.hidden = false;
      return;
    }

    dom.listEmptyMsg.hidden = true;
    dom.pointList.innerHTML = indexed.map(({ f, idx }) => {
      const p = f.properties || {};
      const cat = CATEGORY_MAP.get(p.kategori) || CFG.categories[0];
      const active = state.editingIndex === idx;
      const meta = [p.dusun || "Desa Muncang", cat.shortLabel].join(" — ");
      return `
        <li class="point-row">
          <button type="button" class="point-btn${active ? " is-active" : ""}" data-edit-idx="${idx}">
            <span class="point-dot" style="background:${cat.color};" aria-hidden="true"></span>
            <span class="point-info">
              <span class="point-name">${escapeHtml(p.nama || "Tanpa Nama")}</span>
              <span class="point-meta">${escapeHtml(meta)}</span>
            </span>
          </button>
        </li>
      `;
    }).join("");
  }

  function openNewForm() {
    state.editingIndex = -1;
    dom.locationForm.reset();
    dom.fieldId.value = "";
    dom.fieldStatus.value = "terverifikasi_lapangan";
    dom.fieldSumber.value = "Survei Lapangan KKN UNSIL";
    dom.fieldTanggal.value = new Date().toISOString().slice(0, 10);
    dom.formTabLabel.textContent = "Titik Baru";
    dom.savePointBtn.textContent = "Simpan Titik";
    dom.deletePointBtn.hidden = true;
    dom.formErrorMsg.hidden = true;
    dom.outsideWarning.hidden = true;
    dom.detectedDusunHint.hidden = true;
    updatePhotoPreview();
    clearDraftMarker();
    setActiveTab("form");
    renderList();
    renderMapPoints();
    dom.fieldNama.focus();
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
    dom.fieldStatus.value = p.status_data || "estimasi_pra_kkn";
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

    dom.formTabLabel.textContent = "Edit Titik";
    dom.savePointBtn.textContent = "Simpan Perubahan";
    dom.deletePointBtn.hidden = false;

    setDraftCoordinates(lat, lng, true);
    setActiveTab("form");
    renderList();
    renderMapPoints();
  }

  function handleFormSubmit(e) {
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
      dom.formErrorMsg.textContent = "Pilih titik pada peta atau isi koordinat lintang dan bujur yang valid.";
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
        dusun: dom.fieldDusun.value.trim() || "Desa Muncang",
        alamat: dom.fieldAlamat.value.trim() || "Desa Muncang, Kec. Sodonghilir, Kab. Tasikmalaya",
        deskripsi: dom.fieldDeskripsi.value.trim(),
        foto: dom.fieldFoto.value.trim(),
        kontak: dom.fieldKontak.value.trim(),
        jam_operasional: dom.fieldJam.value.trim(),
        sumber: dom.fieldSumber.value.trim() || "Survei Lapangan KKN UNSIL",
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
      showToast(`Perubahan "${nama}" disimpan.`);
    } else {
      state.features.push(feature);
      showToast(`Titik baru "${nama}" ditambahkan.`);
    }

    setDirty(true);
    state.editingIndex = -1;
    clearDraftMarker();
    renderList();
    renderMapPoints();
    setActiveTab("list");
  }

  function buildGeojsonString() {
    const fc = {
      type: "FeatureCollection",
      name: "lokasi_desa_muncang",
      metadata: {
        updated_at: new Date().toISOString().slice(0, 10),
        total_features: state.features.length
      },
      features: state.features
    };
    return JSON.stringify(fc, null, 2) + "\n";
  }

  function downloadGeojson() {
    const blob = new Blob([buildGeojsonString()], { type: "application/geo+json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "lokasi-desa.geojson";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setDirty(false);
    showToast("File lokasi-desa.geojson berhasil diunduh.");
  }

  function copyGeojson() {
    const text = buildGeojsonString();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => showToast("JSON GeoJSON disalin — siap ditempel di GitHub."))
        .catch(() => showToast("Gagal menyalin JSON."));
    } else {
      showToast("Browser tidak mendukung salin otomatis. Gunakan Unduh GeoJSON.");
    }
  }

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
          setDirty(true);
          renderList();
          renderMapPoints();
          if (mergedCount === 1 && lastIdx >= 0) {
            openEditForm(lastIdx);
            showToast(`Usulan dari ${file.name} ditambahkan — periksa lalu klik Simpan/Unduh.`);
          } else {
            setActiveTab("list");
            showToast(`${mergedCount} titik dari ${file.name} digabungkan ke daftar.`);
          }
        } else {
          state.features = incoming;
          state.editingIndex = -1;
          clearDraftMarker();
          setDirty(true);
          renderList();
          renderMapPoints();
          setActiveTab("list");
          showToast(`Berhasil memuat ${state.features.length} titik dari ${file.name}.`);
        }
      } catch (err) {
        showToast(`Gagal membaca file: ${err.message}`);
      } finally {
        dom.importFileInput.value = "";
      }
    };
    reader.readAsText(file);
  }

  async function loadInitialData() {
    try {
      const [boundaryRes, locRes, dusunRes] = await Promise.all([
        fetch(CFG.dataPaths.boundary, { cache: "no-cache" }),
        fetch(CFG.dataPaths.locations, { cache: "no-cache" }),
        fetch(CFG.dataPaths.dusunBoundary, { cache: "no-cache" }).catch(() => null)
      ]);
      const boundaryGj = await boundaryRes.json();
      const locGj = await locRes.json();
      const dusunGj = dusunRes && dusunRes.ok ? await dusunRes.json() : null;

      if (boundaryGj.features && boundaryGj.features[0]?.geometry?.type === "Polygon") {
        state.boundaryRing = boundaryGj.features[0].geometry.coordinates[0];
      }

      if (dusunGj && Array.isArray(dusunGj.features)) {
        state.dusunFeatures = dusunGj.features;
        state.dusunLayer = L.geoJSON(dusunGj, {
          interactive: false,
          style: {
            color: "#142B44",
            weight: 1.2,
            dashArray: "4 4",
            opacity: 0.45,
            fill: false
          }
        }).addTo(state.map);
      }

      state.boundaryLayer = L.geoJSON(boundaryGj, {
        interactive: false,
        style: {
          color: "#142B44",
          weight: 2.5,
          fillColor: "#142B44",
          fillOpacity: 0.05
        }
      }).addTo(state.map);

      state.boundaryBounds = state.boundaryLayer.getBounds();
      state.map.fitBounds(state.boundaryBounds, { padding: [32, 32] });

      state.features = Array.isArray(locGj.features) ? locGj.features : [];
      renderList();
      renderMapPoints();
    } catch (err) {
      showToast(`Gagal memuat data awal (${err.message}).`);
    }
  }

  function bindEvents() {
    dom.tabList.addEventListener("click", () => setActiveTab("list"));
    dom.tabForm.addEventListener("click", () => {
      if (state.editingIndex === -1 && !dom.fieldNama.value) openNewForm();
      else setActiveTab("form");
    });

    dom.newPointBtn.addEventListener("click", openNewForm);
    dom.listSearchInput.addEventListener("input", renderList);

    dom.pointList.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-edit-idx]");
      if (!btn) return;
      openEditForm(Number(btn.getAttribute("data-edit-idx")));
    });

    dom.locationForm.addEventListener("submit", handleFormSubmit);
    dom.cancelFormBtn.addEventListener("click", () => {
      state.editingIndex = -1;
      clearDraftMarker();
      renderList();
      renderMapPoints();
      setActiveTab("list");
    });

    dom.deletePointBtn.addEventListener("click", () => {
      if (state.editingIndex < 0) return;
      const target = state.features[state.editingIndex];
      const name = target?.properties?.nama || "titik ini";
      if (!window.confirm(`Hapus "${name}" dari daftar lokasi?`)) return;
      state.features.splice(state.editingIndex, 1);
      state.editingIndex = -1;
      clearDraftMarker();
      setDirty(true);
      renderList();
      renderMapPoints();
      setActiveTab("list");
      showToast(`"${name}" dihapus.`);
    });

    dom.fieldLat.addEventListener("input", () => {
      const lat = Number(dom.fieldLat.value);
      const lng = Number(dom.fieldLng.value);
      if (Number.isFinite(lat) && Number.isFinite(lng) && dom.fieldLat.value && dom.fieldLng.value) {
        setDraftCoordinates(lat, lng, false);
      } else {
        checkBoundaryWarning();
      }
    });

    dom.fieldLng.addEventListener("input", () => {
      const lat = Number(dom.fieldLat.value);
      const lng = Number(dom.fieldLng.value);
      if (Number.isFinite(lat) && Number.isFinite(lng) && dom.fieldLat.value && dom.fieldLng.value) {
        setDraftCoordinates(lat, lng, false);
      } else {
        checkBoundaryWarning();
      }
    });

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

    dom.fieldFoto.addEventListener("input", updatePhotoPreview);
    dom.downloadGeojsonBtn.addEventListener("click", downloadGeojson);
    dom.copyGeojsonBtn.addEventListener("click", copyGeojson);
    dom.importFileInput.addEventListener("change", handleImportFile);

    dom.edOsmBtn.addEventListener("click", () => setBasemap("osm"));
    dom.edTopoBtn.addEventListener("click", () => setBasemap("topo"));
    dom.edSatBtn.addEventListener("click", () => setBasemap("satellite"));
    dom.edFitBtn.addEventListener("click", () => {
      if (state.boundaryBounds) state.map.fitBounds(state.boundaryBounds, { padding: [32, 32] });
    });

    window.addEventListener("beforeunload", (e) => {
      if (state.isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    });
  }

  async function sha256Hex(text) {
    if (window.crypto && window.crypto.subtle) {
      const bytes = new TextEncoder().encode(text);
      const buf = await window.crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
    // Lightweight pure-JS SHA-256 fallback for plain HTTP LAN testing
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

  function unlockEditor() {
    dom.authGate.hidden = true;
    dom.editorShell.hidden = false;
    dom.authErrorMsg.hidden = true;

    if (!state.initialized) {
      state.initialized = true;
      populateCategoryOptions();
      initMap();
      bindEvents();
      loadInitialData();
    } else if (state.map) {
      window.requestAnimationFrame(() => {
        state.map.invalidateSize();
        if (state.boundaryBounds) state.map.fitBounds(state.boundaryBounds, { padding: [32, 32] });
      });
    }
  }

  function lockEditor() {
    try {
      window.sessionStorage.removeItem(AUTH_SESSION_KEY);
    } catch (_err) {}
    dom.editorShell.hidden = true;
    dom.authGate.hidden = false;
    dom.authPasswordInput.value = "";
    dom.authErrorMsg.hidden = true;
    dom.authPasswordInput.focus();
  }

  function setupAuthGate() {
    let unlocked = false;
    try {
      unlocked = window.sessionStorage.getItem(AUTH_SESSION_KEY) === AUTH_HASH;
    } catch (_err) {}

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

      const hashed = await sha256Hex(val);
      if (hashed === AUTH_HASH) {
        try {
          window.sessionStorage.setItem(AUTH_SESSION_KEY, AUTH_HASH);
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
