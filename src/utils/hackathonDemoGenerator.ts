import maplibregl from 'maplibre-gl';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { StudioSettings } from '../types';
import { createDemoTrip } from './demoTrip';
import { compileRoute, lerpAngle, matchMediaAndPlaces } from './geo';
import { buildMapStyle } from './mapStyleBuilder';
import { MediaDrawableCache, renderCinemaHud } from './hudRenderer';
import { buildTimelineBeats, evaluateTimeline } from './timeline';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawLowerThirdBanner(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  badge: string,
  title: string,
  subtitle: string,
  alpha: number
) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  const bw = 1080;
  const bh = 114;
  const bx = (w - bw) / 2;
  const by = h - bh - 44;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 10;
  roundRect(ctx, bx, by, bw, bh, 20);
  ctx.fillStyle = 'rgba(8, 13, 26, 0.93)';
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.stroke();

  roundRect(ctx, bx + 18, by + 18, 6, bh - 36, 3);
  ctx.fillStyle = '#fbbf24';
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(badge.toUpperCase(), bx + 38, by + 18);

  ctx.font = '700 24px "Space Grotesk", Inter, system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(title, bx + 38, by + 40, bw - 64);

  ctx.font = '500 15px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(subtitle, bx + 38, by + 74, bw - 64);

  ctx.restore();
}

function drawTitleOrFinaleCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  localT: number,
  isOutro: boolean
) {
  const grad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.42,
    40,
    w * 0.5,
    h * 0.5,
    w * 0.75
  );
  grad.addColorStop(0, '#172554');
  grad.addColorStop(0.5, '#0f172a');
  grad.addColorStop(1, '#020617');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Decorative animated dashed route arc
  ctx.save();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.2)';
  ctx.lineWidth = 6;
  ctx.setLineDash([20, 14]);
  ctx.lineDashOffset = -localT * 120;
  ctx.beginPath();
  ctx.moveTo(120, h - 140);
  ctx.bezierCurveTo(w * 0.3, h * 0.25, w * 0.68, h * 0.8, w - 120, 160);
  ctx.stroke();
  ctx.restore();

  const fadeIn = Math.min(1, localT / 0.14);
  ctx.save();
  ctx.globalAlpha = fadeIn;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const pillText = isOutro
    ? 'ROAMREEL  ·  READY TO SHARE ANYWHERE'
    : 'ROAMREEL  ·  EARTH ROUTE VIDEO STUDIO';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  const pw = ctx.measureText(pillText).width + 44;
  roundRect(ctx, (w - pw) / 2, h / 2 - 150, pw, 38, 19);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#fde68a';
  ctx.fillText(pillText, w / 2, h / 2 - 131);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 60px "Space Grotesk", Inter, system-ui, sans-serif';
  ctx.fillText(
    isOutro
      ? 'Where You Went & Every Road You Took'
      : 'Turn KML Routes & Photos into Road Trip Films',
    w / 2,
    h / 2 - 38,
    w - 180
  );

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 24px Inter, system-ui, sans-serif';
  ctx.fillText(
    isOutro
      ? 'Tile-Synced 1080p / 2K MP4  ·  Mobile Interactive HTML Map  ·  Enriched KML'
      : 'Google Earth Pro desktop sunsets in 2027 — RoamReel brings effortless KML route films to the web',
    w / 2,
    h / 2 + 30,
    w - 220
  );

  const chips = isOutro
    ? [
        '✓ 16:9, 9:16 Reels & 1:1 Formats',
        '✓ Mobile Touch HTML Map Export',
        '✓ 100% Client-Side & Private',
      ]
    : [
        '🛰️ Satellite + Highway Shields',
        '📍 Retained KML Icons & Auto-Pin Numbers',
        '📸 Return-Visit & <2km Slideshows',
        '🧭 2D Plan & North-Lock Compass',
      ];

  ctx.font = '600 16px Inter, system-ui, sans-serif';
  const chipGap = 18;
  const chipWidths = chips.map((c) => ctx.measureText(c).width + 34);
  const totalRowW =
    chipWidths.reduce((a, b) => a + b, 0) + chipGap * (chips.length - 1);
  let cx = (w - totalRowW) / 2;
  const cy = h / 2 + 112;

  chips.forEach((chip, idx) => {
    const cw = chipWidths[idx];
    roundRect(ctx, cx, cy, cw, 44, 12);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(chip, cx + cw / 2, cy + 22);
    cx += cw + chipGap;
  });

  ctx.restore();
}

function drawWorkflowOverviewSlide(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  localT: number,
  activeCardIdx: number
) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#020617');
  grad.addColorStop(0.5, '#0f172a');
  grad.addColorStop(1, '#020617');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillText('HOW ROAMREEL WORKS  ·  UX-FIRST STUDIO WORKFLOW', w / 2, 86);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 44px "Space Grotesk", Inter, sans-serif';
  ctx.fillText(
    'From Raw KML + Camera Roll to Shareable HD Road Trip Video',
    w / 2,
    138
  );

  const steps = [
    {
      step: 'STEP 01',
      title: 'Upload KML / KMZ + Media',
      points: [
        '• Drag & drop .kml, .kmz, .gpx, photos & videos together',
        '• Multi-part paths (part 1, part 2...) with 1-click reorder',
        '• Retains KML <IconStyle> icons & numbers unnamed pins',
      ],
      accent: '#f59e0b',
    },
    {
      step: 'STEP 02',
      title: 'Smart GPS & Return-Visit Match',
      points: [
        '• Extracts photo EXIF GPS & MP4/MOV ISO-6709 coordinates',
        '• Chronological DP handles visiting same spot at end of trip',
        '• 1-click Map Pinning or Place Snap for WhatsApp photos',
      ],
      accent: '#38bdf8',
    },
    {
      step: 'STEP 03',
      title: 'Director, Slideshows & Compass',
      points: [
        '• Configurable Photo Clustering slideshow distance (e.g. ≤2km)',
        '• Uncropped Portrait & Landscape photo frames',
        '• 2D Plan / 3D View, 0.1–10 km/s speed & North-Fixed Compass',
      ],
      accent: '#34d399',
    },
    {
      step: 'STEP 04',
      title: 'Tile-Synced 1080p/2K & Mobile HTML',
      points: [
        '• Frame-by-frame WebCodecs H.264 High Profile (zero patches!)',
        '• 16:9 Widescreen, 9:16 Vertical Reels, or 1:1 Square',
        '• Standalone mobile-friendly .html interactive map export',
      ],
      accent: '#fb7185',
    },
  ];

  const cardW = 820;
  const cardH = 340;
  const gapX = 44;
  const gapY = 38;
  const startX = (w - (cardW * 2 + gapX)) / 2;
  const startY = 215;

  steps.forEach((s, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = startX + col * (cardW + gapX);
    const cy = startY + row * (cardH + gapY);
    const isFocused = idx === activeCardIdx;

    ctx.save();
    if (isFocused) {
      ctx.shadowColor = 'rgba(251, 191, 36, 0.28)';
      ctx.shadowBlur = 36;
    }
    roundRect(ctx, cx, cy, cardW, cardH, 22);
    ctx.fillStyle = isFocused
      ? 'rgba(30, 41, 59, 0.95)'
      : 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = isFocused ? 2.5 : 1.2;
    ctx.strokeStyle = isFocused ? s.accent : 'rgba(255,255,255,0.1)';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillStyle = s.accent;
    ctx.fillText(s.step, cx + 34, cy + 32);

    ctx.font = '700 28px "Space Grotesk", Inter, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(s.title, cx + 34, cy + 62);

    ctx.font = '500 19px Inter, sans-serif';
    ctx.fillStyle = isFocused ? '#e2e8f0' : '#94a3b8';
    s.points.forEach((pt, pIdx) => {
      ctx.fillText(pt, cx + 34, cy + 124 + pIdx * 54, cardW - 68);
    });
    ctx.restore();
  });

  // Progress bar across bottom of workflow overview
  const barW = 500;
  const bx = (w - barW) / 2;
  roundRect(ctx, bx, h - 54, barW, 5, 2.5);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  roundRect(ctx, bx, h - 54, Math.max(8, barW * localT), 5, 2.5);
  ctx.fillStyle = '#fbbf24';
  ctx.fill();

  ctx.restore();
}

async function waitForMapTiles(map: maplibregl.Map, maxMs = 600): Promise<void> {
  map.triggerRepaint();
  await new Promise((r) => window.setTimeout(r, 10));
  const start = performance.now();
  while (performance.now() - start < maxMs) {
    if (map.isStyleLoaded() && map.areTilesLoaded()) break;
    map.triggerRepaint();
    await new Promise((r) => window.setTimeout(r, 40));
  }
  map.triggerRepaint();
  await new Promise((r) => window.setTimeout(r, 8));
}

/**
 * Generates a self-contained ~55-second (< 3 minutes!) 1080p 30fps MP4 Hackathon Demo Video
 * directly in the browser using the user's current trip (or sample Perak road trip) + workflow showcase!
 */
export async function renderHackathonDemoVideoInBrowser(
  onProgress: (pct: number, status: string) => void,
  signal?: AbortSignal
): Promise<Blob> {
  const W = 1920;
  const H = 1080;
  const FPS = 30;

  onProgress(0.02, 'Preparing 1080p Satellite-Hybrid Demo Stage...');

  const demo = createDemoTrip();
  const demoSettings: StudioSettings = {
    tripTitle: demo.title,
    tripSubtitle: demo.subtitle,
    tripDate: demo.date,
    drivingSpeedKmPerSec: 1.5,
    stopHoldSec: 2.3,
    stopZoomBoost: 5.2,
    mapStyle: 'earth-hybrid',
    cameraMode: 'chase-angled',
    aspectRatio: '16:9',
    showRoadLabels: true,
    showPlaces: true,
    showTelemetryHud: true,
    showMiniProfile: true,
    showIntroCard: false,
    pauseAtMedia: true,
    enablePhotoClustering: true,
    clusterDistanceKm: 2.0,
    routeColor: '#fbbf24',
    routeGlow: true,
    vehicleType: 'car',
    zoomLevel: 10.8,
    is2DPlanView: true,
    lockNorth: true,
  };

  const compiledRoute = compileRoute(demo.segments);
  const { matchedMedia, matchedPlaces } = matchMediaAndPlaces(
    compiledRoute,
    demo.media,
    demo.places
  );
  const { beats, mediaWindows, totalDuration: tourDurationSec } =
    buildTimelineBeats(compiledRoute, matchedMedia, demoSettings);

  const dpr = 2;
  const logicalW = W / dpr;
  const logicalH = H / dpr;

  const hostEl = document.createElement('div');
  hostEl.style.position = 'fixed';
  hostEl.style.top = '0';
  hostEl.style.left = '0';
  hostEl.style.width = `${logicalW}px`;
  hostEl.style.height = `${logicalH}px`;
  hostEl.style.zIndex = '-50';
  hostEl.style.opacity = '0.001';
  hostEl.style.pointerEvents = 'none';
  document.body.appendChild(hostEl);

  const renderMap = new maplibregl.Map({
    container: hostEl,
    style: buildMapStyle('earth-hybrid', true),
    center: [compiledRoute.points[0].lng, compiledRoute.points[0].lat],
    zoom: demoSettings.zoomLevel,
    pitch: 0,
    bearing: 0,
    pixelRatio: dpr,
    fadeDuration: 0,
    maxTileCacheSize: 1024,
    attributionControl: false,
    canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true },
  });

  const cleanup = () => {
    try {
      renderMap.remove();
    } catch {
      // ignore
    }
    hostEl.remove();
  };

  try {
    await new Promise<void>((resolve) => {
      if (renderMap.loaded()) resolve();
      else renderMap.once('load', () => resolve());
    });

    const drawableCache: MediaDrawableCache = {
      images: new Map(),
      videos: new Map(),
      placeIcons: new Map(),
    };
    await Promise.all(
      matchedMedia.map(
        (m) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => resolve();
            img.onerror = () => resolve();
            img.src = m.url;
            drawableCache.images.set(m.id, img);
          })
      )
    );

    // Capture a live screenshot of the current Studio UI layout via DOM canvas / showcase
    renderMap.addSource('route-full', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: demo.segments.map((s) => ({
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: s.points.map((p) => [p.lng, p.lat]),
          },
        })),
      },
    });
    renderMap.addSource('route-traveled', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });
    renderMap.addLayer({
      id: 'route-full-casing',
      type: 'line',
      source: 'route-full',
      paint: { 'line-color': 'rgba(15,23,42,0.65)', 'line-width': 6 },
    });
    renderMap.addLayer({
      id: 'route-full-dashed',
      type: 'line',
      source: 'route-full',
      paint: {
        'line-color': 'rgba(255,255,255,0.42)',
        'line-width': 2.5,
        'line-dasharray': [2, 2.5],
      },
    });
    renderMap.addLayer({
      id: 'route-traveled-glow',
      type: 'line',
      source: 'route-traveled',
      paint: {
        'line-color': '#f59e0b',
        'line-width': 13,
        'line-opacity': 0.36,
        'line-blur': 5,
      },
    });
    renderMap.addLayer({
      id: 'route-traveled-casing',
      type: 'line',
      source: 'route-traveled',
      paint: { 'line-color': '#0f172a', 'line-width': 7.5, 'line-opacity': 0.85 },
    });
    renderMap.addLayer({
      id: 'route-traveled-core',
      type: 'line',
      source: 'route-traveled',
      paint: { 'line-color': '#fbbf24', 'line-width': 4.8 },
    });

    await waitForMapTiles(renderMap, 4000);

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: { codec: 'avc', width: W, height: H, frameRate: FPS },
      fastStart: 'in-memory',
    });

    const encoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => console.error('Encoder error:', e),
    });

    const codecs = ['avc1.640033', 'avc1.64002a', 'avc1.4d002a', 'avc1.42002a'];
    let chosenCfg: VideoEncoderConfig | null = null;
    for (const c of codecs) {
      const cfg: VideoEncoderConfig = {
        codec: c,
        width: W,
        height: H,
        bitrate: 20_000_000,
        bitrateMode: 'variable',
        hardwareAcceleration: 'prefer-hardware',
        framerate: FPS,
        latencyMode: 'realtime',
        avc: { format: 'avc' },
      };
      const sup = await VideoEncoder.isConfigSupported(cfg);
      if (sup.supported) {
        chosenCfg = sup.config || cfg;
        break;
      }
    }
    if (!chosenCfg) throw new Error('WebCodecs H.264 not supported in this browser');
    encoder.configure(chosenCfg);

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d', { alpha: false })!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const introFrames = Math.round(4.5 * FPS);
    const workflowFrames = Math.round(12.0 * FPS);
    const tourFrames = Math.ceil(tourDurationSec * FPS);
    const outroFrames = Math.round(4.0 * FPS);
    const grandTotalFrames =
      introFrames + workflowFrames + tourFrames + outroFrames;

    let globalFrame = 0;
    const frameDurationUs = Math.round(1_000_000 / FPS);

    const pushFrame = async (statusLabel: string) => {
      if (signal?.aborted) {
        encoder.close();
        throw new DOMException('Cancelled', 'AbortError');
      }
      const vf = new VideoFrame(canvas, {
        timestamp: Math.round((globalFrame * 1_000_000) / FPS),
        duration: frameDurationUs,
      });
      encoder.encode(vf, { keyFrame: globalFrame % 60 === 0 });
      vf.close();
      globalFrame++;

      if (encoder.encodeQueueSize > 28) {
        await encoder.flush();
      }
      if (globalFrame % 8 === 0 || globalFrame === grandTotalFrames) {
        onProgress(globalFrame / grandTotalFrames, statusLabel);
      }
    };

    // 1. Intro Hook (4.5s)
    for (let f = 0; f < introFrames; f++) {
      drawTitleOrFinaleCard(ctx, W, H, f / introFrames, false);
      await pushFrame('Encoding Opening Hook...');
    }

    // 2. 4-Step Studio Workflow Walkthrough (12.0s — 3s per pillar)
    for (let f = 0; f < workflowFrames; f++) {
      const localT = f / workflowFrames;
      const activeIdx = Math.min(3, Math.floor(localT * 4));
      drawWorkflowOverviewSlide(ctx, W, H, localT, activeIdx);
      await pushFrame(`Encoding Studio Feature ${activeIdx + 1} of 4...`);
    }

    // 3. Full Tile-Synced 1080p Road Trip Tour Showcase (~34s)
    const cam = {
      lat: compiledRoute.points[0].lat,
      lng: compiledRoute.points[0].lng,
      zoom: demoSettings.zoomLevel,
      pitch: 0,
      init: false,
    };

    for (let f = 0; f < tourFrames; f++) {
      const tSec = (f / tourFrames) * tourDurationSec;
      // Showcase both 2D Plan View and 3D Tilted View seamlessly!
      const is3DWindow = tSec > tourDurationSec * 0.58 && tSec < tourDurationSec * 0.84;
      const dynamicSettings: StudioSettings = is3DWindow
        ? { ...demoSettings, is2DPlanView: false }
        : demoSettings;

      const frameState = evaluateTimeline(
        beats,
        mediaWindows,
        tourDurationSec,
        compiledRoute,
        matchedPlaces,
        dynamicSettings,
        tSec
      );

      const coords: [number, number][] = [];
      for (const pt of compiledRoute.points) {
        if (pt.progress <= frameState.routeProgress) {
          coords.push([pt.lng, pt.lat]);
        } else {
          break;
        }
      }
      if (frameState.currentPoint) {
        coords.push([frameState.currentPoint.lng, frameState.currentPoint.lat]);
      }
      (renderMap.getSource('route-traveled') as maplibregl.GeoJSONSource).setData({
        type: 'FeatureCollection',
        features:
          coords.length >= 2
            ? [
                {
                  type: 'Feature',
                  properties: {},
                  geometry: { type: 'LineString', coordinates: coords },
                },
              ]
            : [],
      });

      if (frameState.currentPoint) {
        let targetLat = frameState.currentPoint.lat;
        let targetLng = frameState.currentPoint.lng;
        const targetPitch = dynamicSettings.is2DPlanView ? 0 : 42;
        let targetZoom = dynamicSettings.zoomLevel;

        const zoomEnv = frameState.cameraZoomFactor;
        if (zoomEnv > 0.001) {
          const closeUp = Math.min(
            18,
            dynamicSettings.zoomLevel + dynamicSettings.stopZoomBoost
          );
          targetZoom =
            dynamicSettings.zoomLevel +
            (closeUp - dynamicSettings.zoomLevel) * zoomEnv;
          if (
            frameState.activeMedia?.lat !== undefined &&
            frameState.activeMedia?.lng !== undefined
          ) {
            targetLat += (frameState.activeMedia.lat - targetLat) * zoomEnv;
            targetLng += (frameState.activeMedia.lng - targetLng) * zoomEnv;
          }
        }

        const sm = zoomEnv > 0.05 ? 0.16 : 0.1;
        if (!cam.init) {
          cam.lat = targetLat;
          cam.lng = targetLng;
          cam.zoom = targetZoom;
          cam.pitch = targetPitch;
          cam.init = true;
        } else {
          cam.lat += (targetLat - cam.lat) * sm;
          cam.lng += (targetLng - cam.lng) * sm;
          cam.zoom += (targetZoom - cam.zoom) * sm;
          cam.pitch += (targetPitch - cam.pitch) * 0.12;
        }

        renderMap.jumpTo({
          center: [cam.lng, cam.lat],
          zoom: cam.zoom,
          pitch: cam.pitch,
          bearing: 0,
        });
      }

      await waitForMapTiles(renderMap, f < 5 ? 2500 : 400);

      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(renderMap.getCanvas(), 0, 0, W, H);

      ctx.save();
      ctx.scale(dpr, dpr);
      renderCinemaHud(
        ctx,
        logicalW,
        logicalH,
        renderMap,
        compiledRoute,
        matchedPlaces,
        matchedMedia,
        dynamicSettings,
        frameState,
        drawableCache,
        false
      );
      ctx.restore();

      // Contextual judge callout overlays at key moments during the tour!
      if (f < FPS * 4.5) {
        const a = f < 15 ? f / 15 : f > FPS * 4.5 - 15 ? (FPS * 4.5 - f) / 15 : 1;
        drawLowerThirdBanner(
          ctx,
          W,
          H,
          'Live 1080p Output Showcase',
          'Google Earth Hybrid Roads + Retained KML Place Icons + North-Fixed Compass',
          'Cruising at 10.8x in 2D Plan View — zooming into 16.0x street detail at each photo stop',
          a
        );
      } else if (frameState.slideCount > 1) {
        drawLowerThirdBanner(
          ctx,
          W,
          H,
          'Smart <2km Slideshow & Uncropped Framing',
          'Nearby Photos Play as a Slideshow Without Zooming Out',
          'Both Landscape and Portrait photos render 100% uncropped in aspect-true frames',
          0.95
        );
      } else if (is3DWindow && !frameState.activeMedia) {
        drawLowerThirdBanner(
          ctx,
          W,
          H,
          '2D Plan ↔ 3D Aerial View',
          'Switch Seamlessly Between 2D Plan View & 3D Aerial Perspective',
          'Plus chronological multi-pass matching for end-of-trip return visits to the same town',
          0.92
        );
      }

      await pushFrame('Encoding Tile-Synced 1080p Road Trip Showcase...');
    }

    // 4. Finale Summary Card (4.0s)
    for (let f = 0; f < outroFrames; f++) {
      drawTitleOrFinaleCard(ctx, W, H, f / outroFrames, true);
      await pushFrame('Finalizing Hackathon MP4...');
    }

    await encoder.flush();
    encoder.close();
    muxer.finalize();

    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    cleanup();
  }
}
