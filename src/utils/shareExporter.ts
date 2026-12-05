import {
  AspectRatio,
  CompiledRoute,
  KmlPlace,
  RouteSegment,
  StudioSettings,
  TripMedia,
} from '../types';

export function pickSupportedVideoMime(): { mimeType: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.640033', ext: 'mp4' }, // High Profile Level 5.1 (up to 4K)
    { mimeType: 'video/mp4;codecs=avc1.64002a', ext: 'mp4' }, // High Profile Level 4.2 (1080p60)
    { mimeType: 'video/mp4;codecs=avc1.4d002a', ext: 'mp4' }, // Main Profile Level 4.2
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];

  if (typeof MediaRecorder !== 'undefined') {
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported(c.mimeType)) {
        return c;
      }
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

export function getExportDimensions(aspectRatio: AspectRatio): {
  width: number;
  height: number;
} {
  if (aspectRatio === '9:16') return { width: 1080, height: 1920 };
  if (aspectRatio === '1:1') return { width: 1080, height: 1080 };
  return { width: 1920, height: 1080 };
}

function shapeToGlyph(shape?: KmlPlace['iconShape']): string {
  switch (shape) {
    case 'dining':
      return '🍴';
    case 'coffee':
      return '☕';
    case 'lodging':
      return '🛏';
    case 'park':
      return '🌲';
    case 'shopping':
      return '🛍';
    case 'parking':
      return 'P';
    case 'gas':
      return '⛽';
    case 'pushpin':
      return '📌';
    case 'star':
      return '★';
    case 'flag':
      return '⚑';
    default:
      return '•';
  }
}

/**
 * Generates a self-contained, mobile-first & desktop-ready interactive HTML story file
 * with Satellite + Roads Hybrid map, Play/Pause animated route player, North-lock compass,
 * 2D/3D toggle, KML places with retained icons/names, swipeable touch carousel, and
 * uncropped portrait/landscape photo viewer.
 */
export function generateShareableStoryHtml(
  settings: StudioSettings,
  route: CompiledRoute,
  segments: RouteSegment[],
  places: KmlPlace[],
  mediaList: TripMedia[]
): string {
  // Downsample dense compiled route slightly (~250–600 pts max) to keep standalone HTML lightweight on mobile chats
  const maxRouteSamples = 450;
  const step = Math.max(1, Math.floor(route.points.length / maxRouteSamples));
  const sampledPath: Array<[number, number, number]> = [];
  for (let i = 0; i < route.points.length; i += step) {
    const pt = route.points[i];
    sampledPath.push([
      Number(pt.lng.toFixed(6)),
      Number(pt.lat.toFixed(6)),
      Number(pt.progress.toFixed(4)),
    ]);
  }
  if (route.points.length > 0) {
    const last = route.points[route.points.length - 1];
    sampledPath.push([
      Number(last.lng.toFixed(6)),
      Number(last.lat.toFixed(6)),
      1,
    ]);
  }

  const payload = {
    title: settings.tripTitle,
    subtitle: settings.tripSubtitle,
    date: settings.tripDate,
    totalKm: Number(route.totalDistanceKm.toFixed(2)),
    bounds: route.bounds,
    routeColor: settings.routeColor || '#fbbf24',
    default2D: settings.is2DPlanView ?? true,
    defaultLockNorth: settings.lockNorth ?? true,
    defaultZoom: settings.zoomLevel ?? 10.6,
    speedKmPerSec: settings.drivingSpeedKmPerSec ?? 0.45,
    path: sampledPath,
    segments: segments
      .filter((s) => s.visible && s.points.length >= 2)
      .map((s) => ({
        name: s.name,
        color: s.color,
        km: Number(s.distanceKm.toFixed(2)),
        coords: s.points.map((p) => [Number(p.lng.toFixed(6)), Number(p.lat.toFixed(6))]),
      })),
    places: places
      .filter((p) => p.visible)
      .map((p) => ({
        name: p.name,
        desc: p.description || '',
        lat: Number(p.lat.toFixed(6)),
        lng: Number(p.lng.toFixed(6)),
        color: p.iconColor || '#38bdf8',
        glyph: shapeToGlyph(p.iconShape),
      })),
    moments: mediaList
      .filter((m) => m.lat !== undefined && m.lng !== undefined && m.thumbnailUrl)
      .map((m) => ({
        caption: m.caption || m.name,
        km: Number((m.matchedDistanceKm ?? 0).toFixed(1)),
        prog: Number((m.matchedProgress ?? 0).toFixed(4)),
        seg: m.matchedSegmentName || '',
        lat: Number((m.lat ?? 0).toFixed(6)),
        lng: Number((m.lng ?? 0).toFixed(6)),
        thumb: m.thumbnailUrl,
      })),
  };

  const safeJson = JSON.stringify(payload).replace(/<\//g, '<\\/');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5, viewport-fit=cover" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="theme-color" content="#020617" />
  <title>${settings.tripTitle.replace(/</g, '&lt;')} — Road Trip Map</title>
  <link href="https://unpkg.com/maplibre-gl@5.1.0/dist/maplibre-gl.css" rel="stylesheet" />
  <script src="https://unpkg.com/maplibre-gl@5.1.0/dist/maplibre-gl.js"></script>
  <style>
    :root {
      --bg: #020617;
      --panel: rgba(15, 23, 42, 0.94);
      --border: rgba(255, 255, 255, 0.12);
      --accent: #fbbf24;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    html, body {
      background: var(--bg);
      color: #f8fafc;
      width: 100%;
      height: 100vh;
      height: 100dvh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      overscroll-behavior: none;
    }

    /* Compact Mobile-Friendly Header */
    header {
      padding: max(10px, env(safe-area-inset-top)) 14px 10px 14px;
      background: var(--panel);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      z-index: 20;
      flex-shrink: 0;
    }
    .title-wrap { min-width: 0; flex: 1; }
    .badge { font-size: 10px; color: var(--accent); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    h1 { font-size: 16px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.25; }
    .sub { font-size: 11px; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .header-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .btn {
      min-height: 38px;
      padding: 0 12px;
      border-radius: 10px;
      border: 1px solid transparent;
      font-weight: 700;
      font-size: 12px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      white-space: nowrap;
      transition: transform 0.12s ease, background 0.15s ease;
    }
    .btn:active { transform: scale(0.96); }
    .btn-primary { background: var(--accent); color: #0f172a; }
    .btn-ghost { background: #1e293b; color: #e2e8f0; border-color: var(--border); }

    /* Main Map Stage */
    .stage { position: relative; flex: 1; min-height: 0; width: 100%; }
    #map { width: 100%; height: 100%; }

    /* Floating Touch Controls on Map */
    .map-fab-col {
      position: absolute;
      top: 12px;
      right: 12px;
      z-index: 15;
      display: flex;
      flex-direction: column;
      gap: 8px;
      align-items: flex-end;
    }
    .fab {
      min-height: 40px;
      min-width: 40px;
      padding: 0 11px;
      border-radius: 12px;
      background: rgba(15, 23, 42, 0.88);
      backdrop-filter: blur(10px);
      border: 1px solid var(--border);
      color: #f8fafc;
      font-size: 12px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      box-shadow: 0 6px 20px rgba(0,0,0,0.45);
      cursor: pointer;
    }
    .fab.active { background: rgba(251, 191, 36, 0.95); color: #0f172a; border-color: #fde68a; }

    /* Uncropped Photo Viewer Card (Mobile Sheet / Desktop Floating Card) */
    .viewer-card {
      position: absolute;
      right: 14px;
      top: 64px;
      width: min(380px, calc(100vw - 28px));
      max-height: calc(100% - 78px);
      background: rgba(12, 18, 34, 0.95);
      backdrop-filter: blur(14px);
      border: 1px solid rgba(251, 191, 36, 0.45);
      border-radius: 16px;
      box-shadow: 0 20px 50px rgba(0,0,0,0.7);
      padding: 10px;
      z-index: 25;
      display: none;
      flex-direction: column;
      gap: 8px;
    }
    .viewer-card.open { display: flex; }
    .viewer-img-box {
      position: relative;
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #020617;
      border-radius: 11px;
      overflow: hidden;
      min-height: 140px;
      max-height: 48dvh;
    }
    .viewer-img-box img {
      max-width: 100%;
      max-height: 48dvh;
      width: auto;
      height: auto;
      object-fit: contain; /* Never crops portrait or landscape photos! */
      display: block;
      border-radius: 8px;
    }
    .viewer-close {
      position: absolute;
      top: 8px;
      right: 8px;
      width: 32px;
      height: 32px;
      border-radius: 999px;
      border: none;
      background: rgba(15, 23, 42, 0.85);
      color: #fff;
      font-size: 16px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .viewer-footer { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 2px 4px; }
    .viewer-caption { font-size: 13px; font-weight: 600; color: #f8fafc; line-height: 1.35; }
    .viewer-meta { font-size: 11px; color: #fbbf24; font-family: ui-monospace, monospace; margin-top: 2px; }
    .nav-pair { display: flex; gap: 6px; flex-shrink: 0; }
    .nav-btn {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: #1e293b;
      color: #f8fafc;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
    }

    /* Bottom Player & Swipeable Moments Drawer */
    .bottom-dock {
      background: var(--panel);
      backdrop-filter: blur(12px);
      border-top: 1px solid var(--border);
      padding: 8px 12px max(10px, env(safe-area-inset-bottom)) 12px;
      z-index: 20;
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .scrubber-row { display: flex; align-items: center; gap: 10px; }
    .scrubber {
      flex: 1;
      height: 6px;
      accent-color: var(--accent);
      cursor: pointer;
    }
    .km-readout { font-size: 11px; font-family: ui-monospace, monospace; color: #cbd5e1; min-width: 82px; text-align: right; }

    .stops-strip {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      scroll-snap-type: x proximity;
      -webkit-overflow-scrolling: touch;
      padding-bottom: 2px;
    }
    .stops-strip::-webkit-scrollbar { height: 4px; }
    .stops-strip::-webkit-scrollbar-thumb { background: rgba(148,163,184,0.3); border-radius: 99px; }
    .stops-strip.collapsed { display: none; }

    .stop-card {
      scroll-snap-align: start;
      display: flex;
      align-items: center;
      gap: 8px;
      background: #1e293b;
      border: 1px solid var(--border);
      padding: 5px 10px 5px 5px;
      border-radius: 11px;
      cursor: pointer;
      flex-shrink: 0;
      color: #f8fafc;
      text-align: left;
      max-width: 215px;
    }
    .stop-card.active { border-color: var(--accent); background: rgba(251, 191, 36, 0.14); }
    .stop-card img { width: 44px; height: 44px; object-fit: cover; border-radius: 7px; flex-shrink: 0; background: #0f172a; }
    .stop-title { font-size: 12px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 140px; }
    .stop-km { font-size: 10px; color: var(--accent); font-family: ui-monospace, monospace; margin-top: 2px; }

    /* Custom KML Place & Photo Markers */
    .kml-pin {
      width: 24px;
      height: 24px;
      border-radius: 999px;
      border: 2px solid #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 700;
      color: #fff;
      box-shadow: 0 3px 8px rgba(0,0,0,0.55);
      cursor: pointer;
    }
    .photo-pin {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      border: 2px solid var(--accent);
      overflow: hidden;
      background: #0f172a;
      box-shadow: 0 4px 12px rgba(0,0,0,0.6);
      cursor: pointer;
    }
    .photo-pin img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .traveler-dot {
      width: 18px;
      height: 18px;
      border-radius: 999px;
      background: var(--accent);
      border: 3px solid #0f172a;
      box-shadow: 0 0 0 5px rgba(251, 191, 36, 0.35), 0 3px 10px rgba(0,0,0,0.6);
      pointer-events: none;
    }

    @media (max-width: 640px) {
      header { padding-left: 12px; padding-right: 12px; }
      h1 { font-size: 14px; }
      .sub { display: none; }
      .btn { padding: 0 10px; font-size: 11.5px; min-height: 36px; }
      .viewer-card {
        left: 10px;
        right: 10px;
        top: auto;
        bottom: 10px;
        width: auto;
        max-height: 62dvh;
      }
      .viewer-img-box, .viewer-img-box img { max-height: 40dvh; }
    }
  </style>
</head>
<body>
  <header>
    <div class="title-wrap">
      <div class="badge" id="meta"></div>
      <h1 id="title"></h1>
      <div class="sub" id="subtitle"></div>
    </div>
    <div class="header-actions">
      <button class="btn btn-primary" id="playBtn">▶ Play Tour</button>
      <button class="btn btn-ghost" id="fitBtn">Fit</button>
    </div>
  </header>

  <div class="stage">
    <div id="map"></div>

    <div class="map-fab-col">
      <button class="fab" id="northBtn" title="Toggle North Orientation Lock">
        <span id="compassIcon" style="display:inline-block">🧭</span>
        <span id="northLabel">North</span>
      </button>
      <button class="fab" id="dimBtn" title="Switch between 2D Plan and 3D View">2D Plan</button>
      <button class="fab" id="toggleStripBtn" title="Show or hide photo strip">Photos</button>
    </div>

    <!-- Uncropped Responsive Photo Viewer -->
    <div class="viewer-card" id="viewerCard">
      <div class="viewer-img-box">
        <img id="viewerImg" src="" alt="" />
        <button class="viewer-close" id="viewerClose" aria-label="Close photo">✕</button>
      </div>
      <div class="viewer-footer">
        <div style="min-width:0;flex:1">
          <div class="viewer-caption" id="viewerCaption"></div>
          <div class="viewer-meta" id="viewerMeta"></div>
        </div>
        <div class="nav-pair">
          <button class="nav-btn" id="prevMomentBtn" aria-label="Previous photo">‹</button>
          <button class="nav-btn" id="nextMomentBtn" aria-label="Next photo">›</button>
        </div>
      </div>
    </div>
  </div>

  <div class="bottom-dock">
    <div class="scrubber-row">
      <input type="range" min="0" max="1" step="0.002" value="0" class="scrubber" id="scrubber" aria-label="Journey progress" />
      <div class="km-readout" id="kmReadout">0.0 / 0.0 km</div>
    </div>
    <div class="stops-strip" id="strip"></div>
  </div>

  <script>
    const TRIP = ${safeJson};
    document.getElementById('title').textContent = TRIP.title;
    document.getElementById('subtitle').textContent = TRIP.subtitle;
    document.getElementById('meta').textContent = TRIP.date + ' · ' + TRIP.totalKm + ' KM';

    let is2D = TRIP.default2D;
    let lockNorth = TRIP.defaultLockNorth;
    let isPlaying = false;
    let progress = 1;
    let activeMomentIdx = -1;

    const playBtn = document.getElementById('playBtn');
    const northBtn = document.getElementById('northBtn');
    const northLabel = document.getElementById('northLabel');
    const compassIcon = document.getElementById('compassIcon');
    const dimBtn = document.getElementById('dimBtn');
    const toggleStripBtn = document.getElementById('toggleStripBtn');
    const strip = document.getElementById('strip');
    const scrubber = document.getElementById('scrubber');
    const kmReadout = document.getElementById('kmReadout');
    const viewerCard = document.getElementById('viewerCard');
    const viewerImg = document.getElementById('viewerImg');
    const viewerCaption = document.getElementById('viewerCaption');
    const viewerMeta = document.getElementById('viewerMeta');

    if (TRIP.moments.length === 0) {
      strip.classList.add('collapsed');
      toggleStripBtn.style.display = 'none';
    }

    function syncControlUi() {
      northBtn.classList.toggle('active', lockNorth);
      northLabel.textContent = lockNorth ? 'North Locked' : 'Free Rotate';
      dimBtn.classList.toggle('active', is2D);
      dimBtn.textContent = is2D ? '2D Plan' : '3D View';
    }
    syncControlUi();

    const map = new maplibregl.Map({
      container: 'map',
      style: {
        version: 8,
        sources: {
          sat: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19 },
          roads: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19 },
          places: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19 }
        },
        layers: [
          { id: 'sat', type: 'raster', source: 'sat' },
          { id: 'roads', type: 'raster', source: 'roads' },
          { id: 'places', type: 'raster', source: 'places' }
        ]
      },
      center: TRIP.bounds[0],
      zoom: TRIP.defaultZoom || 11,
      pitch: is2D ? 0 : 42,
      maxPitch: is2D ? 0 : 60,
      bearing: 0,
      attributionControl: false
    });

    if (lockNorth) {
      map.dragRotate.disable();
      map.touchZoomRotate.disableRotation();
    }

    map.on('rotate', () => {
      compassIcon.style.transform = 'rotate(' + (-map.getBearing()) + 'deg)';
    });

    const travelerEl = document.createElement('div');
    travelerEl.className = 'traveler-dot';
    const travelerMarker = new maplibregl.Marker({ element: travelerEl });

    function samplePathAt(prog) {
      const pts = TRIP.path;
      if (!pts.length) return null;
      if (prog <= 0) return pts[0];
      if (prog >= 1) return pts[pts.length - 1];
      for (let i = 0; i < pts.length - 1; i++) {
        if (pts[i + 1][2] >= prog) {
          const span = pts[i + 1][2] - pts[i][2];
          const t = span > 1e-6 ? (prog - pts[i][2]) / span : 0;
          return [
            pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t,
            pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t,
            prog
          ];
        }
      }
      return pts[pts.length - 1];
    }

    function updateTraveledRoute(prog) {
      scrubber.value = String(prog);
      kmReadout.textContent = (prog * TRIP.totalKm).toFixed(1) + ' / ' + TRIP.totalKm.toFixed(1) + ' km';

      const pt = samplePathAt(prog);
      if (pt) {
        travelerMarker.setLngLat([pt[0], pt[1]]).addTo(map);
      }

      const src = map.getSource('traveled');
      if (!src) return;
      const coords = [];
      for (let i = 0; i < TRIP.path.length; i++) {
        if (TRIP.path[i][2] <= prog) {
          coords.push([TRIP.path[i][0], TRIP.path[i][1]]);
        } else {
          break;
        }
      }
      if (pt) coords.push([pt[0], pt[1]]);
      src.setData({
        type: 'FeatureCollection',
        features: coords.length >= 2 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }] : []
      });
    }

    const cardButtons = [];

    function openMoment(idx, fly = true) {
      if (idx < 0 || idx >= TRIP.moments.length) return;
      activeMomentIdx = idx;
      const m = TRIP.moments[idx];
      viewerImg.src = m.thumb;
      viewerCaption.textContent = '#' + (idx + 1) + '  ' + m.caption;
      viewerMeta.textContent = 'KM ' + m.km + (m.seg ? ' · ' + m.seg : '');
      viewerCard.classList.add('open');

      cardButtons.forEach((b, bi) => b.classList.toggle('active', bi === idx));
      if (cardButtons[idx]) {
        cardButtons[idx].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }

      if (fly) {
        const isSmallScreen = window.innerWidth <= 640;
        map.flyTo({
          center: [m.lng, m.lat],
          zoom: Math.max(map.getZoom(), 15.2),
          pitch: is2D ? 0 : 42,
          bearing: lockNorth ? 0 : map.getBearing(),
          offset: isSmallScreen ? [0, -Math.round(window.innerHeight * 0.16)] : [-110, 0],
          duration: 650
        });
      }
    }

    document.getElementById('viewerClose').onclick = () => {
      viewerCard.classList.remove('open');
      activeMomentIdx = -1;
      cardButtons.forEach(b => b.classList.remove('active'));
    };
    document.getElementById('prevMomentBtn').onclick = () => {
      if (!TRIP.moments.length) return;
      const next = (activeMomentIdx - 1 + TRIP.moments.length) % TRIP.moments.length;
      openMoment(next, true);
    };
    document.getElementById('nextMomentBtn').onclick = () => {
      if (!TRIP.moments.length) return;
      const next = (activeMomentIdx + 1) % TRIP.moments.length;
      openMoment(next, true);
    };

    // Touch swipe left/right on the mobile photo viewer card
    let touchStartX = 0;
    viewerCard.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0].clientX;
    }, { passive: true });
    viewerCard.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - touchStartX;
      if (Math.abs(dx) > 42 && TRIP.moments.length > 1) {
        const next = dx < 0
          ? (activeMomentIdx + 1) % TRIP.moments.length
          : (activeMomentIdx - 1 + TRIP.moments.length) % TRIP.moments.length;
        openMoment(next, true);
      }
    }, { passive: true });

    function fitAll() {
      const pad = window.innerWidth <= 640 ? 40 : 70;
      map.fitBounds(TRIP.bounds, {
        padding: pad,
        pitch: is2D ? 0 : 36,
        bearing: 0,
        duration: 700
      });
    }

    map.on('load', () => {
      map.addSource('ghost', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: TRIP.segments.map(s => ({
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: s.coords }
          }))
        }
      });
      map.addLayer({ id: 'ghost-casing', type: 'line', source: 'ghost', paint: { 'line-color': 'rgba(15,23,42,0.65)', 'line-width': 6 } });
      map.addLayer({ id: 'ghost-dash', type: 'line', source: 'ghost', paint: { 'line-color': 'rgba(255,255,255,0.45)', 'line-width': 2.5, 'line-dasharray': [2, 2] } });

      map.addSource('traveled', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });
      map.addLayer({ id: 'traveled-casing', type: 'line', source: 'traveled', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0f172a', 'line-width': 7.5 } });
      map.addLayer({ id: 'traveled-line', type: 'line', source: 'traveled', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': TRIP.routeColor, 'line-width': 4.6 } });

      updateTraveledRoute(1);
      fitAll();

      // Retained KML Places & Icons
      TRIP.places.forEach(p => {
        const el = document.createElement('div');
        el.className = 'kml-pin';
        el.style.background = p.color;
        el.textContent = p.glyph;
        const labelHtml = '<div style="color:#0f172a;font-size:12px;max-width:210px"><strong>' + (p.name || 'Pinned Place') + '</strong>' + (p.desc ? '<div style="margin-top:3px;color:#475569">' + p.desc + '</div>' : '') + '</div>';
        new maplibregl.Marker({ element: el })
          .setLngLat([p.lng, p.lat])
          .setPopup(new maplibregl.Popup({ offset: 14 }).setHTML(labelHtml))
          .addTo(map);
      });

      // Photo Moment Pins & Swipeable Strip
      TRIP.moments.forEach((m, i) => {
        const pin = document.createElement('div');
        pin.className = 'photo-pin';
        pin.innerHTML = '<img src="' + m.thumb + '" alt=""/>';
        pin.onclick = (e) => {
          e.stopPropagation();
          isPlaying = false;
          playBtn.textContent = '▶ Play Tour';
          updateTraveledRoute(m.prog || 1);
          openMoment(i, true);
        };
        new maplibregl.Marker({ element: pin, anchor: 'bottom' }).setLngLat([m.lng, m.lat]).addTo(map);

        const btn = document.createElement('button');
        btn.className = 'stop-card';
        btn.innerHTML = '<img src="' + m.thumb + '" alt=""/><div><div class="stop-title">#' + (i + 1) + ' ' + m.caption + '</div><div class="stop-km">km ' + m.km + '</div></div>';
        btn.onclick = () => {
          isPlaying = false;
          playBtn.textContent = '▶ Play Tour';
          updateTraveledRoute(m.prog || 1);
          openMoment(i, true);
        };
        strip.appendChild(btn);
        cardButtons.push(btn);
      });
    });

    // Interactive Tour Animation Loop
    let lastTs = 0;
    const totalDurSec = Math.max(8, TRIP.totalKm / Math.max(0.1, TRIP.speedKmPerSec || 0.45));

    function tick(now) {
      if (!isPlaying) return;
      const dt = Math.min(0.08, (now - lastTs) / 1000);
      lastTs = now;
      progress = Math.min(1, progress + dt / totalDurSec);
      updateTraveledRoute(progress);

      const pt = samplePathAt(progress);
      if (pt) {
        map.jumpTo({
          center: [pt[0], pt[1]],
          zoom: TRIP.defaultZoom || 11.5,
          pitch: is2D ? 0 : 42,
          bearing: lockNorth ? 0 : map.getBearing()
        });
      }

      // Surface matching photo card as tour passes it
      for (let i = 0; i < TRIP.moments.length; i++) {
        if (Math.abs(progress - TRIP.moments[i].prog) < 0.025 && activeMomentIdx !== i) {
          openMoment(i, false);
          break;
        }
      }

      if (progress >= 1) {
        isPlaying = false;
        playBtn.textContent = '▶ Replay';
        return;
      }
      requestAnimationFrame(tick);
    }

    playBtn.onclick = () => {
      if (isPlaying) {
        isPlaying = false;
        playBtn.textContent = '▶ Play Tour';
      } else {
        if (progress >= 0.995) {
          progress = 0;
          viewerCard.classList.remove('open');
        }
        isPlaying = true;
        playBtn.textContent = '⏸ Pause';
        lastTs = performance.now();
        requestAnimationFrame(tick);
      }
    };

    scrubber.oninput = (e) => {
      isPlaying = false;
      playBtn.textContent = '▶ Play Tour';
      progress = parseFloat(e.target.value);
      updateTraveledRoute(progress);
      const pt = samplePathAt(progress);
      if (pt) map.jumpTo({ center: [pt[0], pt[1]] });
    };

    document.getElementById('fitBtn').onclick = () => {
      isPlaying = false;
      playBtn.textContent = '▶ Play Tour';
      fitAll();
    };

    northBtn.onclick = () => {
      lockNorth = !lockNorth;
      if (lockNorth) {
        map.dragRotate.disable();
        map.touchZoomRotate.disableRotation();
        map.easeTo({ bearing: 0, duration: 300 });
      } else {
        map.dragRotate.enable();
        map.touchZoomRotate.enableRotation();
      }
      syncControlUi();
    };

    dimBtn.onclick = () => {
      is2D = !is2D;
      map.setMaxPitch(is2D ? 0 : 60);
      map.easeTo({ pitch: is2D ? 0 : 42, duration: 350 });
      syncControlUi();
    };

    toggleStripBtn.onclick = () => {
      strip.classList.toggle('collapsed');
      setTimeout(() => map.resize(), 60);
    };
  </script>
</body>
</html>`;
}
