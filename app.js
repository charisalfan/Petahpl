// ============================================================
//  Globals
// ============================================================
let map;
let geojsonLayer;
let allFeatures = [];
let selectedLayer = null;
let manifestFilesCache = [];

// ============================================================
//  Init map
// ============================================================
L.map('map', { zoomControl: false }).setView([-2.5, 118], 5);

L.control.zoom({ position: 'bottomright' }).addTo(map);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

// ============================================================
//  Load data
// ============================================================
fetch('data/index.json')
  .then(res => {
    if (!res.ok) throw new Error('data/index.json -> HTTP ' + res.status);
    return res.json();
  })
  .then(manifest => {
    manifestFilesCache = manifest.files || [];
    return Promise.allSettled(
      manifestFilesCache.map((url, idx) =>
        fetch(url)
          .then(res => {
            if (!res.ok) throw new Error(url + ' -> HTTP ' + res.status);
            return res.json();
          })
          .then(data => ({ idx, url, data }))
          .catch(err => ({ idx, url, error: err }))
      )
    );
  })
  .then(results => {
    const collections = [];
    results.forEach(r => {
      if (r.status === 'fulfilled' && !r.value.error) {
        collections.push(r.value.data);
      } else {
        const err = r.status === 'fulfilled' ? r.value.error : r.reason;
        console.warn('Skipping file:', err && err.message ? err.message : err);
      }
    });

    if (collections.length === 0) {
      throw new Error('No GeoJSON files could be loaded. Check data/index.json and the files it references.');
    }

    allFeatures = collections.flatMap((data, fileIdx) =>
      (data.features || []).map((f, i) => {
        f.properties = f.properties || {};
        f.properties._uid = f.properties.id_hpl || f.properties.id || `f${fileIdx}-${i}`;
        f.properties._sourceFile = manifestFilesCache[fileIdx] || '';
        return f;
      })
    );

    geojsonLayer = L.geoJSON(
      { type: 'FeatureCollection', features: allFeatures },
      {
        style: { color: '#eab308', weight: 2, fillOpacity: 0.15 },
        onEachFeature: (feature, layer) => {
          layer.on('click', () => selectFeature(feature, layer));
        }
      }
    ).addTo(map);

    if (geojsonLayer.getBounds().isValid()) {
      map.fitBounds(geojsonLayer.getBounds(), { padding: [20, 20] });
    }

    // NEW: Populate the left list sidebar
    renderSidebarList();
  })
  .catch(err => {
    console.error('Failed to load map data:', err);
    const details = document.getElementById('details');
    if (details) {
      details.innerHTML = '<p class="placeholder">⚠️ Error loading data: ' + escapeHtml(err.message) + '</p>';
    }
  });

// ============================================================
//  Render Left Sidebar List
// ============================================================
function renderSidebarList() {
  const listContainer = document.getElementById('hpl-list');
  if (!listContainer) return;

  listContainer.innerHTML = allFeatures.map(f => {
    const p = f.properties;
    const title = p.id_hpl || p.title || 'Tanpa Judul';
    return `<div class="list-item" data-uid="${escapeHtml(p._uid)}">${escapeHtml(title)}</div>`;
  }).join('');

  // Add click event to each list item
  listContainer.querySelectorAll('.list-item').forEach(el => {
    el.addEventListener('click', () => {
      const uid = el.getAttribute('data-uid');
      const feature = allFeatures.find(f => f.properties._uid === uid);
      if (!feature) return;

      let targetLayer = null;
      geojsonLayer.eachLayer(l => {
        if (l.feature && l.feature.properties._uid === uid) targetLayer = l;
      });
      if (!targetLayer) return;

      // Zoom to the selected polygon
      const b = targetLayer.getBounds ? targetLayer.getBounds() : null;
      if (b && b.isValid()) map.fitBounds(b, { padding: [20, 20] });
      
      // Trigger the right info panel
      selectFeature(feature, targetLayer);
      
      // On mobile, auto-close the list so it doesn't block the map
      document.getElementById('list-sidebar').classList.remove('open');
    });
  });
}

// ============================================================
//  Helper: Generate Panel HTML
// ============================================================
function createMetaRow(label, value, isLink = false) {
  if (!value) return '';
  
  let displayValue = escapeHtml(value);
  if (isLink && value.startsWith('http')) {
    displayValue = `<a href="${escapeHtml(value)}" target="_blank" rel="noopener noreferrer">Lihat Dokumen 🔗</a>`;
  }

  return `
    <div class="meta-block">
      <div class="meta-label" style="font-weight: bold; color: #333; margin-bottom: 2px;">${escapeHtml(label)}</div>
      <div class="meta-value" style="margin-bottom: 12px;">${displayValue}</div>
    </div>
  `;
}

// ============================================================
//  Interaction: select a feature (Right Panel)
// ============================================================
function selectFeature(feature, layer) {
  if (selectedLayer && selectedLayer.setStyle) {
    selectedLayer.setStyle({ weight: 2 });
  }
  selectedLayer = layer;
  if (layer.setStyle) layer.setStyle({ weight: 4 });

  const p = feature.properties || {};
  const details = document.getElementById('details');
  const panel = document.getElementById('info-panel');
  if (!details) return;

  details.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
      <h3 style="margin: 0; font-size: 18px; color: #333;">${escapeHtml(p.id_hpl || 'Detail Wilayah')}</h3>
      <button id="close-panel" style="cursor: pointer; border: none; background: transparent; font-size: 20px; font-weight: bold;">✕</button>
    </div>

    ${createMetaRow('Provinsi', p.provinsi)}
    ${createMetaRow('Kabupaten/Kota', p.kabupaten)}
    ${createMetaRow('Keterangan Bawah', p.keterangan_bawah)}
    ${createMetaRow('Nomor SK', p.nomor_sk)}
    ${createMetaRow('Link SK HPL', p.link_sk, true)}
    ${createMetaRow('Luas SK (ha)', p.luas_sk)}
    ${createMetaRow('Tahun SK', p.tahun_sk)}
    ${createMetaRow('Nomor Sertipikat (rekap)', p.nomor_sertipikat)}
    ${createMetaRow('Link Sertipikat HPL', p.link_sertipikat, true)}
    ${createMetaRow('Luas Sertipikat (ha)', p.luas_sertipikat)}
    ${createMetaRow('Tahun Sertipikat', p.tahun_sertipikat)}
    ${createMetaRow('Tipologi', p.tipologi)}
    ${createMetaRow('Penanda K', p.penanda_k)}
    ${createMetaRow('Jenis Indikasi K', p.jenis_indikasi_k)}
    ${createMetaRow('Kondisi Eksisting', p.kondisi_eksisting)}
    ${createMetaRow('Link BA SDT', p.link_ba_sdt, true)}
    ${createMetaRow('Link PETA HPL', p.link_peta_hpl, true)}
  `;

  panel.classList.add('open');

  document.getElementById('close-panel').addEventListener('click', () => {
    panel.classList.remove('open');
    if (selectedLayer) selectedLayer.setStyle({ weight: 2 });
    selectedLayer = null;
  });
}

// ============================================================
//  UI Wiring (Button toggles)
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  const toggleBtn = document.getElementById('toggle-list');
  const closeListBtn = document.getElementById('close-list');
  const listSidebar = document.getElementById('list-sidebar');

  if (toggleBtn && listSidebar) {
    toggleBtn.addEventListener('click', () => {
      listSidebar.classList.add('open');
    });
  }

  if (closeListBtn && listSidebar) {
    closeListBtn.addEventListener('click', () => {
      listSidebar.classList.remove('open');
    });
  }
});

// ============================================================
//  Tiny XSS-safe helper
// ============================================================
function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
