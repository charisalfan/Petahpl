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
map = L.map('map', { 
  zoomControl: false
}).setView([-2.5, 118], 5);

// Put zoom on the top left
L.control.zoom({ position: 'topleft' }).addTo(map);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);
// ============================================================
//  Load data
// ============================================================
fetch('data/index.json')
  .then(res => {
    if (!res.ok) throw new Error('Could not find data/index.json. (HTTP ' + res.status + ')');
    return res.json();
  })
  .then(manifest => {
    manifestFilesCache = manifest.files || [];
    return Promise.allSettled(
      manifestFilesCache.map((url, idx) =>
        fetch(url)
          .then(res => {
            if (!res.ok) throw new Error('File missing: ' + url);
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
      if (r.status === 'fulfilled' && !r.value.error) collections.push(r.value.data);
    });

    if (collections.length === 0) throw new Error('None of the GeoJSON files could be loaded.');

    allFeatures = collections.flatMap((data, fileIdx) =>
      (data.features || []).map((f, i) => {
        f.properties = f.properties || {};
        f.properties._uid = f.properties.id_hpl || f.properties.id || `f${fileIdx}-${i}`;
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

    renderSidebarList();
  })
  .catch(err => {
    console.error(err);
    document.getElementById('details').innerHTML = `<div style="color:red; padding:10px;">${escapeHtml(err.message)}</div>`;
  });

// ============================================================
//  Render Left Sidebar List
// ============================================================
function renderSidebarList() {
  const listContainer = document.getElementById('hpl-list');
  if (!listContainer) return;

  listContainer.innerHTML = allFeatures.map(f => {
    const p = f.properties;
    return `<div class="list-item" data-uid="${escapeHtml(p._uid)}">${escapeHtml(p.id_hpl || 'Tanpa Judul')}</div>`;
  }).join('');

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

      const b = targetLayer.getBounds ? targetLayer.getBounds() : null;
      if (b && b.isValid()) map.fitBounds(b, { padding: [20, 20] });
      
      selectFeature(feature, targetLayer);
      if (window.innerWidth <= 768) document.getElementById('list-sidebar').classList.remove('open');
    });
  });
}

// ============================================================
//  Panel bawah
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
//  Interaksi
// ============================================================
function selectFeature(feature, layer) {
  if (selectedLayer && selectedLayer.setStyle) selectedLayer.setStyle({ weight: 2 });
  selectedLayer = layer;
  if (layer.setStyle) layer.setStyle({ weight: 4 });

  const p = feature.properties || {};
  const details = document.getElementById('details');
  if (!details) return;

  let sertipikatHtml = '';
  if (p.sertipikat && Array.isArray(p.sertipikat) && p.sertipikat.length > 0) {
    sertipikatHtml = p.sertipikat.map((sert, index) => {
      return `
        <div style="background: #fff; border: 1px solid #e5e5e5; padding: 12px; border-radius: 6px; margin-bottom: 10px;">
          <div style="font-weight: bold; margin-bottom: 8px; color: #0284c7;">Sertipikat #${index + 1}</div>
          ${createMetaRow('Nomor', sert.nomor_sertipikat)}
          ${createMetaRow('Link Dokumen', sert.link_sertipikat, true)}
          ${createMetaRow('Luas (ha)', sert.luas_sertipikat)}
          ${createMetaRow('Tahun', sert.tahun_sertipikat)}
        </div>
      `;
    }).join('');
  } else {
    sertipikatHtml = `<div style="color: #888; font-style: italic; margin-bottom: 12px;">Tidak ada data sertipikat.</div>`;
  }

  details.innerHTML = `
    <div class="panel-header-sticky">
      <h3 style="margin: 0; font-size: 18px; color: #333;">${escapeHtml(p.id_hpl || 'Detail Wilayah')}</h3>
      <button id="close-panel" style="cursor: pointer; border: none; background: transparent; font-size: 20px; font-weight: bold;">✕</button>
    </div>
    
    <div class="panel-content">
      ${createMetaRow('Provinsi', p.provinsi)}
      ${createMetaRow('Kabupaten/Kota', p.kabupaten)}
      ${createMetaRow('Keterangan Bawah', p.keterangan_bawah)}
      
      ${createMetaRow('Nomor SK', p.nomor_sk)}
      ${createMetaRow('Link SK HPL', p.link_sk, true)}
      ${createMetaRow('Luas SK (ha)', p.luas_sk)}
      ${createMetaRow('Tahun SK', p.tahun_sk)}
      
      <div class="meta-label" style="font-weight: bold; color: #333; margin-top: 16px; margin-bottom: 8px; font-size: 15px;">Sertipikat</div>
      ${sertipikatHtml}
      
      ${createMetaRow('Tipologi', p.tipologi)}
      ${createMetaRow('Penanda K', p.penanda_k)}
      ${createMetaRow('Jenis Indikasi K', p.jenis_indikasi_k)}
      ${createMetaRow('Kondisi Eksisting', p.kondisi_eksisting)}
      
      ${createMetaRow('Link BA SDT', p.link_ba_sdt, true)}
      ${createMetaRow('Link PETA HPL', p.link_peta_hpl, true)}
    </div>
  `;

  document.getElementById('info-panel').classList.add('open');

  document.getElementById('close-panel').addEventListener('click', () => {
    document.getElementById('info-panel').classList.remove('open');
    if (selectedLayer) selectedLayer.setStyle({ weight: 2 });
    selectedLayer = null;
  });
}

// ============================================================
//  UI
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  const listSidebar = document.getElementById('list-sidebar');
  const bottomDock = document.getElementById('bottom-dock');
  const showDockBtn = document.getElementById('btn-show-dock');
  const aboutModal = document.getElementById('about-modal');
  const devModal = document.getElementById('dev-modal');

  document.getElementById('btn-daftar').addEventListener('click', () => listSidebar.classList.add('open'));
  document.getElementById('close-list').addEventListener('click', () => listSidebar.classList.remove('open'));

  document.getElementById('btn-hide').addEventListener('click', () => {
    bottomDock.classList.add('hidden');
    showDockBtn.style.display = 'block';
  });

  showDockBtn.addEventListener('click', () => {
    bottomDock.classList.remove('hidden');
    showDockBtn.style.display = 'none';
  });

  document.getElementById('btn-about').addEventListener('click', () => aboutModal.classList.add('open'));
  document.getElementById('close-about').addEventListener('click', () => aboutModal.classList.remove('open'));
  aboutModal.addEventListener('click', (e) => {
    if (e.target === aboutModal) aboutModal.classList.remove('open');
  });

  document.getElementById('btn-dev').addEventListener('click', () => devModal.classList.add('open'));
  document.getElementById('close-dev').addEventListener('click', () => devModal.classList.remove('open'));
  devModal.addEventListener('click', (e) => {
    if (e.target === devModal) devModal.classList.remove('open');
  });
});

  // Disclaimer Modal Logic
  const disclaimerModal = document.getElementById('disclaimer-modal');
  document.getElementById('btn-accept-disclaimer').addEventListener('click', () => {
    disclaimerModal.classList.remove('open');
  });
  
  disclaimerModal.addEventListener('click', (e) => {
    if (e.target === disclaimerModal) disclaimerModal.classList.remove('open');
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
