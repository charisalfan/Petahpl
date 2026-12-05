// ============================================================
//  Init map
// ============================================================
// 1. Disable default top-left zoom control
map = L.map('map', { zoomControl: false }).setView([-2.5, 118], 5);

// 2. Add zoom control to bottom-right
L.control.zoom({ position: 'bottomright' }).addTo(map);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);
