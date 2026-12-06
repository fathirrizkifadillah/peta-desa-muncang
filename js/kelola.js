/* ==========================================================================
   Pengelola Data Lokasi — Editor GeoJSON Statis (kelola.html)
   100% client-side, tanpa server/database, siap dipakai tim KKN & perangkat desa.
   ========================================================================== */

(function () {
  "use strict";

  const CFG = window.MUNCANG_CONFIG;
  const CATEGORY_MAP = new Map(CFG.categories.map((c) => [c.id, c]));

  const state = {
    map: null,
    basemaps: {},
    activeBasemap: "osm",
    boundaryRing: null,
    boundaryBounds: null,
    boundaryLayer: null,
    features: [],
    markersLayer: null,
    draftMarker: null,
    editingIndex: -1, // -1 = adding new
    isDirty: false,
    toastTimer: null
  };

  const dom = {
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
    fieldSumber: document.getElementById("fieldSumber"),
    fieldTanggal: document.getElementById("fieldTanggal"),
    useMyGpsBtn: document.getElementById("useMyGpsBtn"),
    formErrorMsg: document.getElementById("formErrorMsg"),
    savePointBtn: document.getElementById("savePointBtn"),
    cancelFormBtn: document.getElementById("cancelFormBtn"),
    deletePointBtn: document.getElementById("deletePointBtn"),

    edOsmBtn: document.getElementById("edOsmBtn"),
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

  function isPointInBoundary(lng, lat) {
    const ring = state.boundaryRing;
    if (!ring) return true;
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

  function checkBoundaryWarning() {
    const lat = Number(dom.fieldLat.value);
    const lng = Number(dom.fieldLng.value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !dom.fieldLat.value || !dom.fieldLng.value) {
      dom.outsideWarning.hidden = true;
      return;
    }
    dom.outsideWarning.hidden = isPointInBoundary(lng, lat);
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

    const isOsm = key === "osm";
    dom.edOsmBtn.classList.toggle("is-active", isOsm);
    dom.edOsmBtn.setAttribute("aria-pressed", String(isOsm));
    dom.edSatBtn.classList.toggle("is-active", !isOsm);
    dom.edSatBtn.setAttribute("aria-pressed", String(!isOsm));

    if (state.boundaryLayer) {
      state.boundaryLayer.setStyle({
        color: isOsm ? "#142B44" : "#F2AF4A"
      });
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
        state.features = parsed.features.filter((f) => f && f.geometry && f.geometry.type === "Point");
        state.editingIndex = -1;
        clearDraftMarker();
        setDirty(true);
        renderList();
        renderMapPoints();
        setActiveTab("list");
        showToast(`Berhasil memuat ${state.features.length} titik dari ${file.name}.`);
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
      const [boundaryRes, locRes] = await Promise.all([
        fetch(CFG.dataPaths.boundary, { cache: "no-cache" }),
        fetch(CFG.dataPaths.locations, { cache: "no-cache" })
      ]);
      const boundaryGj = await boundaryRes.json();
      const locGj = await locRes.json();

      if (boundaryGj.features && boundaryGj.features[0]?.geometry?.type === "Polygon") {
        state.boundaryRing = boundaryGj.features[0].geometry.coordinates[0];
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

    dom.downloadGeojsonBtn.addEventListener("click", downloadGeojson);
    dom.copyGeojsonBtn.addEventListener("click", copyGeojson);
    dom.importFileInput.addEventListener("change", handleImportFile);

    dom.edOsmBtn.addEventListener("click", () => setBasemap("osm"));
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

  document.addEventListener("DOMContentLoaded", () => {
    populateCategoryOptions();
    initMap();
    bindEvents();
    loadInitialData();
  });
})();
