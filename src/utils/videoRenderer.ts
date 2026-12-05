import maplibregl from 'maplibre-gl';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  AspectRatio,
  CompiledRoute,
  KmlPlace,
  RouteSegment,
  StudioSettings,
  TimelineBeat,
  TripMedia,
} from '../types';
import { buildMapStyle } from './mapStyleBuilder';
import { MediaDrawableCache, renderCinemaHud } from './hudRenderer';
import { evaluateTimeline } from './timeline';
import { lerpAngle } from './geo';
import { pickSupportedVideoMime } from './shareExporter';

export type ExportQualityPreset = '1080p' | '1440p';

export function getExportQualityDimensions(
  aspectRatio: AspectRatio,
  quality: ExportQualityPreset
): { width: number; height: number; bitrate: number } {
  if (quality === '1440p') {
    if (aspectRatio === '9:16') {
      return { width: 1440, height: 2560, bitrate: 34_000_000 };
    }
    if (aspectRatio === '1:1') {
      return { width: 1440, height: 1440, bitrate: 28_000_000 };
    }
    return { width: 2560, height: 1440, bitrate: 34_000_000 };
  }

  // 1080p Full HD
  if (aspectRatio === '9:16') {
    return { width: 1080, height: 1920, bitrate: 22_000_000 };
  }
  if (aspectRatio === '1:1') {
    return { width: 1080, height: 1080, bitrate: 18_000_000 };
  }
  return { width: 1920, height: 1080, bitrate: 22_000_000 };
}

function buildFullGeoJson(segments: RouteSegment[]) {
  return {
    type: 'FeatureCollection' as const,
    features: segments
      .filter((s) => s.visible && s.points.length >= 2)
      .map((s) => ({
        type: 'Feature' as const,
        properties: { color: s.color, name: s.name },
        geometry: {
          type: 'LineString' as const,
          coordinates: s.points.map((p) => [p.lng, p.lat]),
        },
      })),
  };
}

function buildTraveledGeoJson(route: CompiledRoute, progress: number) {
  if (route.points.length < 2 || progress <= 0.0005) {
    return {
      type: 'FeatureCollection' as const,
      features: [],
    };
  }

  const coords: [number, number][] = [];
  for (let i = 0; i < route.points.length; i++) {
    const pt = route.points[i];
    if (pt.progress <= progress) {
      coords.push([pt.lng, pt.lat]);
    } else {
      if (i > 0) {
        const prev = route.points[i - 1];
        const span = pt.progress - prev.progress;
        const t = span > 1e-9 ? (progress - prev.progress) / span : 0;
        coords.push([
          prev.lng + (pt.lng - prev.lng) * t,
          prev.lat + (pt.lat - prev.lat) * t,
        ]);
      }
      break;
    }
  }

  if (coords.length < 2) {
    return {
      type: 'FeatureCollection' as const,
      features: [],
    };
  }

  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: {},
        geometry: {
          type: 'LineString' as const,
          coordinates: coords,
        },
      },
    ],
  };
}

function syncExportRouteLayers(
  map: maplibregl.Map,
  segments: RouteSegment[],
  route: CompiledRoute,
  progress: number,
  settings: StudioSettings
) {
  const fullData = buildFullGeoJson(segments);
  const traveledData = buildTraveledGeoJson(route, progress);

  if (!map.getSource('route-full')) {
    map.addSource('route-full', { type: 'geojson', data: fullData });
  } else {
    (map.getSource('route-full') as maplibregl.GeoJSONSource).setData(fullData);
  }

  if (!map.getSource('route-traveled')) {
    map.addSource('route-traveled', { type: 'geojson', data: traveledData });
  } else {
    (map.getSource('route-traveled') as maplibregl.GeoJSONSource).setData(traveledData);
  }

  if (!map.getLayer('route-full-casing')) {
    map.addLayer({
      id: 'route-full-casing',
      type: 'line',
      source: 'route-full',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': 'rgba(15, 23, 42, 0.65)', 'line-width': 6 },
    });
  }
  if (!map.getLayer('route-full-dashed')) {
    map.addLayer({
      id: 'route-full-dashed',
      type: 'line',
      source: 'route-full',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': 'rgba(255, 255, 255, 0.42)',
        'line-width': 2.5,
        'line-dasharray': [2, 2.5],
      },
    });
  }
  if (!map.getLayer('route-traveled-glow')) {
    map.addLayer({
      id: 'route-traveled-glow',
      type: 'line',
      source: 'route-traveled',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': settings.routeColor || '#f59e0b',
        'line-width': settings.routeGlow ? 13 : 0,
        'line-opacity': settings.routeGlow ? 0.36 : 0,
        'line-blur': 5,
      },
    });
  }
  if (!map.getLayer('route-traveled-casing')) {
    map.addLayer({
      id: 'route-traveled-casing',
      type: 'line',
      source: 'route-traveled',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#0f172a', 'line-width': 7.5, 'line-opacity': 0.85 },
    });
  }
  if (!map.getLayer('route-traveled-core')) {
    map.addLayer({
      id: 'route-traveled-core',
      type: 'line',
      source: 'route-traveled',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': settings.routeColor || '#fbbf24', 'line-width': 4.8 },
    });
  }
}

function nextAnimationFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

async function preloadMediaDrawables(
  mediaList: TripMedia[],
  places: KmlPlace[]
): Promise<MediaDrawableCache> {
  const cache: MediaDrawableCache = {
    images: new Map(),
    videos: new Map(),
    placeIcons: new Map(),
  };

  const tasks: Promise<void>[] = [];

  for (const m of mediaList) {
    const src = m.type === 'photo' ? m.url || m.thumbnailUrl : m.thumbnailUrl || m.url;
    if (src) {
      tasks.push(
        new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = src;
          cache.images.set(m.id, img);
        })
      );
    }

    if (m.type === 'video' && m.url) {
      tasks.push(
        new Promise<void>((resolve) => {
          const vid = document.createElement('video');
          vid.crossOrigin = 'anonymous';
          vid.muted = true;
          vid.playsInline = true;
          vid.preload = 'auto';
          const finish = () => resolve();
          vid.onloadeddata = finish;
          vid.onerror = finish;
          window.setTimeout(finish, 3000);
          vid.src = m.url;
          cache.videos.set(m.id, vid);
        })
      );
    }
  }

  for (const pl of places) {
    if (!pl.iconHref || /maps\.google\.com|earth\.google\.com/i.test(pl.iconHref)) {
      continue;
    }
    tasks.push(
      new Promise<void>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          cache.placeIcons.set(pl.id, img);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = pl.iconHref!;
      })
    );
  }

  await Promise.all(tasks);
  return cache;
}

async function seekVideoDeterministically(
  vid: HTMLVideoElement,
  targetSec: number
): Promise<void> {
  if (!vid.duration || !Number.isFinite(vid.duration)) return;
  const clamped = Math.max(0, Math.min(vid.duration - 0.04, targetSec));
  if (Math.abs(vid.currentTime - clamped) < 0.03) return;

  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      vid.removeEventListener('seeked', finish);
      resolve();
    };
    vid.addEventListener('seeked', finish);
    vid.currentTime = clamped;
    window.setTimeout(finish, 250);
  });
}

async function pickWebCodecsH264Config(
  width: number,
  height: number,
  bitrate: number,
  fps: number
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined') return null;

  const codecCandidates = [
    'avc1.640033', // High Profile Level 5.1 (supports up to 4K, CABAC + 8x8 DCT)
    'avc1.64002a', // High Profile Level 4.2 (1080p60)
    'avc1.4d0033', // Main Profile Level 5.1
    'avc1.4d002a', // Main Profile Level 4.2
    'avc1.42002a', // Baseline Profile Level 4.2
  ];

  for (const codec of codecCandidates) {
    // Use latencyMode: 'realtime' so macOS Safari VideoToolbox never deadlocks on B-frame lookahead!
    const cfg: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate,
      bitrateMode: 'variable',
      hardwareAcceleration: 'prefer-hardware',
      framerate: fps,
      latencyMode: 'realtime',
      avc: { format: 'avc' },
    };
    try {
      const sup = await VideoEncoder.isConfigSupported(cfg);
      if (sup.supported) {
        return sup.config || cfg;
      }
    } catch {
      // Try next codec level
    }
  }
  return null;
}

export interface RenderProgressUpdate {
  progress: number; // 0..1
  currentFrame: number;
  totalFrames: number;
  waitingForTiles: boolean;
  previewTime: number;
}

export async function renderHighQualityRoadTripVideo(params: {
  route: CompiledRoute;
  segments: RouteSegment[];
  places: KmlPlace[];
  mediaList: TripMedia[];
  settings: StudioSettings;
  beats: TimelineBeat[];
  mediaWindows: TimelineBeat[];
  totalDuration: number;
  playbackRate: number;
  quality: ExportQualityPreset;
  signal: AbortSignal;
  onProgress: (info: RenderProgressUpdate) => void;
}): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  const {
    route,
    segments,
    places,
    mediaList,
    settings,
    beats,
    mediaWindows,
    totalDuration,
    playbackRate,
    quality,
    signal,
    onProgress,
  } = params;

  const FPS = 30;
  const { width, height, bitrate } = getExportQualityDimensions(
    settings.aspectRatio,
    quality
  );

  // Wait 2 animation frames so React has mounted #roamreel-export-stage-slot in ShareModal!
  await nextAnimationFrame();
  await nextAnimationFrame();

  const dpr = 2;
  const logicalW = Math.round(width / dpr);
  const logicalH = Math.round(height / dpr);

  // Mount at full opacity: 1, unscaled & unclipped, right behind the z-50 ShareModal backdrop (zIndex: 45).
  // No near-zero opacity (Safari quantizes <1/255 to 0) and no CSS transform: scale() (can clip WebGL in WebKit).
  const hostEl = document.createElement('div');
  hostEl.style.position = 'fixed';
  hostEl.style.top = '0';
  hostEl.style.left = '0';
  hostEl.style.width = `${logicalW}px`;
  hostEl.style.height = `${logicalH}px`;
  hostEl.style.zIndex = '45';
  hostEl.style.opacity = '1';
  hostEl.style.pointerEvents = 'none';
  hostEl.style.overflow = 'hidden';
  document.body.appendChild(hostEl);

  // Dedicated 2D snapshot canvas that captures WebGL pixels SYNCHRONOUSLY inside
  // MapLibre's 'render' callback (before Safari Metal/IOSurface can ever swap or clear!)
  const mapSnapshotCanvas = document.createElement('canvas');
  mapSnapshotCanvas.width = width;
  mapSnapshotCanvas.height = height;
  const mapSnapCtx = mapSnapshotCanvas.getContext('2d', { alpha: false })!;

  const compositeCanvas = document.createElement('canvas');
  compositeCanvas.width = width;
  compositeCanvas.height = height;
  const ctx = compositeCanvas.getContext('2d', { alpha: false })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const isFlat2D = settings.is2DPlanView || settings.cameraMode === 'top-down';
  const startCenter: [number, number] =
    route.points.length > 0
      ? [route.points[0].lng, route.points[0].lat]
      : [100.735, 4.805];

  const renderMap = new maplibregl.Map({
    container: hostEl,
    style: buildMapStyle(settings.mapStyle, settings.showRoadLabels),
    center: startCenter,
    zoom: settings.zoomLevel,
    pitch: isFlat2D ? 0 : 42,
    maxPitch: isFlat2D ? 0 : 60,
    bearing: 0,
    pixelRatio: dpr,
    fadeDuration: 0,
    maxTileCacheSize: 1024,
    attributionControl: false,
    canvasContextAttributes: {
      preserveDrawingBuffer: true,
      antialias: false, // Avoids Safari WebGL2 MSAA renderbuffer blit returning black on drawImage
    },
  });

  // Helper: copy glCanvas into mapSnapshotCanvas, with gl.readPixels fallback if drawImage produces all black
  const captureGlToSnapshot = () => {
    const glCanvas = renderMap.getCanvas();
    if (glCanvas.width <= 0 || glCanvas.height <= 0) return false;

    mapSnapCtx.drawImage(glCanvas, 0, 0, width, height);

    // Quick center-cross pixel check to detect Safari WebGL drawImage black-buffer bug
    const sample = mapSnapCtx.getImageData(
      Math.floor(width / 2),
      Math.floor(height / 2),
      1,
      1
    ).data;
    const corner = mapSnapCtx.getImageData(
      Math.floor(width * 0.25),
      Math.floor(height * 0.25),
      1,
      1
    ).data;

    if (
      sample[0] === 0 &&
      sample[1] === 0 &&
      sample[2] === 0 &&
      corner[0] === 0 &&
      corner[1] === 0 &&
      corner[2] === 0
    ) {
      // Direct WebGL framebuffer readback (bypasses Safari IOSurface 2D-canvas blit bug)
      const gl = (glCanvas.getContext('webgl2') ||
        glCanvas.getContext('webgl')) as WebGLRenderingContext | null;
      if (gl) {
        const gw = glCanvas.width;
        const gh = glCanvas.height;
        const pixels = new Uint8Array(gw * gh * 4);
        gl.readPixels(0, 0, gw, gh, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        // Flip Y from WebGL bottom-up to 2D top-down
        const flipped = new Uint8ClampedArray(gw * gh * 4);
        const rowBytes = gw * 4;
        for (let y = 0; y < gh; y++) {
          const srcOff = (gh - 1 - y) * rowBytes;
          flipped.set(pixels.subarray(srcOff, srcOff + rowBytes), y * rowBytes);
        }
        const imgData = new ImageData(flipped, gw, gh);
        if (gw === width && gh === height) {
          mapSnapCtx.putImageData(imgData, 0, 0);
        } else {
          const tmp = document.createElement('canvas');
          tmp.width = gw;
          tmp.height = gh;
          tmp.getContext('2d')!.putImageData(imgData, 0, 0);
          mapSnapCtx.drawImage(tmp, 0, 0, width, height);
        }
      }
    }
    return true;
  };

  let snapshotDirty = true;
  let hasCapturedAnyFrame = false;

  // Synchronous WebGL framebuffer capture right at the end of MapLibre's gl.drawElements pass!
  renderMap.on('render', () => {
    if (snapshotDirty || !hasCapturedAnyFrame) {
      if (captureGlToSnapshot()) {
        hasCapturedAnyFrame = true;
        snapshotDirty = false;
      }
    }
  });

  /**
   * Synchronizes tiles & guarantees a fresh synchronous WebGL 'render' snapshot
   * whenever the map camera or route has moved.
   */
  const syncMapAndCaptureSnapshot = async (
    mapMoved: boolean,
    maxWaitMs = 3200
  ): Promise<boolean> => {
    if (!mapMoved && hasCapturedAnyFrame && renderMap.isStyleLoaded() && renderMap.areTilesLoaded()) {
      return false;
    }

    let waitedForNetwork = false;

    // 1. If tiles are downloading over network, wait until all visible tiles are loaded
    if (!renderMap.isStyleLoaded() || !renderMap.areTilesLoaded()) {
      waitedForNetwork = true;
      const start = performance.now();
      while (performance.now() - start < maxWaitMs) {
        if (renderMap.isStyleLoaded() && renderMap.areTilesLoaded()) {
          break;
        }
        renderMap.triggerRepaint();
        await new Promise<void>((resolve) => {
          let settled = false;
          const done = () => {
            if (settled) return;
            settled = true;
            renderMap.off('idle', done);
            resolve();
          };
          renderMap.once('idle', done);
          window.setTimeout(done, 90);
        });
      }
    }

    // 2. Request a fresh synchronous snapshot on the next MapLibre 'render' event
    snapshotDirty = true;
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        renderMap.off('render', onRender);
        resolve();
      };
      const onRender = () => {
        // Snapshot listener above already copied glCanvas into mapSnapshotCanvas!
        finish();
      };
      renderMap.on('render', onRender);
      renderMap.triggerRepaint();
      // Generous 250ms fallback (never < 16.7ms!) so 60Hz/120Hz rAF always runs first
      window.setTimeout(() => {
        if (snapshotDirty) {
          if (captureGlToSnapshot()) {
            hasCapturedAnyFrame = true;
            snapshotDirty = false;
          }
        }
        finish();
      }, 250);
    });

    return waitedForNetwork;
  };

  const cleanup = () => {
    try {
      renderMap.remove();
    } catch {
      // ignore
    }
    if (hostEl.parentNode) {
      hostEl.parentNode.removeChild(hostEl);
    }
  };

  try {
    // 1. Preload all photos, videos, KML icons & wait for initial map load in parallel
    const [drawableCache] = await Promise.all([
      preloadMediaDrawables(mediaList, places),
      new Promise<void>((resolve) => {
        if (renderMap.loaded()) resolve();
        else renderMap.once('load', () => resolve());
      }),
    ]);

    if (signal.aborted) {
      throw new DOMException('Rendering cancelled', 'AbortError');
    }

    syncExportRouteLayers(renderMap, segments, route, 0, settings);
    if (settings.cameraMode === 'overview-static' && route.points.length >= 2) {
      renderMap.fitBounds(route.bounds, {
        padding: 70,
        duration: 0,
        pitch: isFlat2D ? 0 : 22,
        bearing: 0,
      });
    }

    // Ensure initial tiles are 100% loaded & painted onto mapSnapshotCanvas before Frame 0!
    await syncMapAndCaptureSnapshot(true, 4500);

    const effectiveVideoSec = Math.max(1, totalDuration / Math.max(0.1, playbackRate));
    const totalFrames = Math.max(FPS, Math.ceil(effectiveVideoSec * FPS));

    // Scale bitrate safely on very long multi-minute videos (e.g. 5+ min, 8000+ frames)
    const maxTargetBytes = 420 * 1024 * 1024;
    const minBitrate = quality === '1440p' ? 14_000_000 : 10_000_000;
    const safeBitrate = Math.max(
      minBitrate,
      Math.min(bitrate, Math.floor((maxTargetBytes * 8) / effectiveVideoSec))
    );

    const cam = {
      lat: startCenter[1],
      lng: startCenter[0],
      bearing: 0,
      zoom: settings.zoomLevel,
      pitch: isFlat2D ? 0 : 42,
      lastRenderedLat: NaN,
      lastRenderedLng: NaN,
      lastRenderedZoom: NaN,
      lastRenderedPitch: NaN,
      lastRenderedBearing: NaN,
      lastRenderedProg: NaN,
      initialized: false,
    };

    const renderSingleFrame = async (frameIdx: number): Promise<boolean> => {
      const outTimeSec = frameIdx / FPS;
      const timelineTime = Math.min(totalDuration, outTimeSec * playbackRate);

      const frameState = evaluateTimeline(
        beats,
        mediaWindows,
        totalDuration,
        route,
        places,
        settings,
        timelineTime
      );

      const progChanged =
        Math.abs(frameState.routeProgress - cam.lastRenderedProg) > 1e-6;
      if (progChanged || !cam.initialized) {
        syncExportRouteLayers(
          renderMap,
          segments,
          route,
          frameState.routeProgress,
          settings
        );
      }

      let camMoved = false;

      if (frameState.currentPoint && settings.cameraMode !== 'overview-static') {
        let targetLat = frameState.currentPoint.lat;
        let targetLng = frameState.currentPoint.lng;
        let targetPitch = isFlat2D ? 0 : 42;
        let targetBearing = settings.lockNorth ? 0 : frameState.smoothedBearing;
        let targetZoom = settings.zoomLevel;

        if (!settings.lockNorth && settings.cameraMode === 'chase-angled') {
          targetBearing = lerpAngle(0, frameState.smoothedBearing, 0.35);
        }
        if (isFlat2D) targetPitch = 0;
        if (settings.lockNorth) targetBearing = 0;

        const zoomEnv = settings.pauseAtMedia ? frameState.cameraZoomFactor : 0;
        if (zoomEnv > 0.001) {
          const boost = settings.stopZoomBoost ?? 5.2;
          const closeUpZoom = Math.min(18.0, settings.zoomLevel + boost);
          targetZoom =
            settings.zoomLevel + (closeUpZoom - settings.zoomLevel) * zoomEnv;

          if (
            frameState.activeMedia &&
            frameState.activeMedia.lat !== undefined &&
            frameState.activeMedia.lng !== undefined
          ) {
            targetLat =
              targetLat + (frameState.activeMedia.lat - targetLat) * zoomEnv;
            targetLng =
              targetLng + (frameState.activeMedia.lng - targetLng) * zoomEnv;
          }
        }

        const smoothing = zoomEnv > 0.05 ? 0.16 : 0.09;
        if (!cam.initialized) {
          cam.lat = targetLat;
          cam.lng = targetLng;
          cam.bearing = targetBearing;
          cam.zoom = targetZoom;
          cam.pitch = targetPitch;
          cam.initialized = true;
          camMoved = true;
        } else {
          cam.lat += (targetLat - cam.lat) * smoothing;
          cam.lng += (targetLng - cam.lng) * smoothing;
          cam.bearing = settings.lockNorth
            ? 0
            : lerpAngle(cam.bearing, targetBearing, smoothing * 0.75);
          cam.zoom += (targetZoom - cam.zoom) * (smoothing * 0.75);
          cam.pitch += (targetPitch - cam.pitch) * (smoothing * 0.8);

          camMoved =
            Math.abs(cam.lat - cam.lastRenderedLat) > 1e-7 ||
            Math.abs(cam.lng - cam.lastRenderedLng) > 1e-7 ||
            Math.abs(cam.zoom - cam.lastRenderedZoom) > 5e-4 ||
            Math.abs(cam.pitch - cam.lastRenderedPitch) > 1e-2 ||
            Math.abs(cam.bearing - cam.lastRenderedBearing) > 1e-2;
        }

        if (camMoved) {
          renderMap.jumpTo({
            center: [cam.lng, cam.lat],
            zoom: cam.zoom,
            pitch: cam.pitch,
            bearing: cam.bearing,
          });
          cam.lastRenderedLat = cam.lat;
          cam.lastRenderedLng = cam.lng;
          cam.lastRenderedZoom = cam.zoom;
          cam.lastRenderedPitch = cam.pitch;
          cam.lastRenderedBearing = cam.bearing;
        }
      }

      cam.lastRenderedProg = frameState.routeProgress;

      if (frameState.activeMedia?.type === 'video') {
        const vid = drawableCache.videos.get(frameState.activeMedia.id);
        if (vid) {
          const clipSpan = Math.min(vid.duration || 4, settings.stopHoldSec);
          await seekVideoDeterministically(
            vid,
            frameState.mediaCardProgress * clipSpan
          );
        }
      }

      // Synchronize tiles & capture synchronous WebGL snapshot
      const waitedForNetwork = await syncMapAndCaptureSnapshot(
        camMoved || progChanged,
        3200
      );

      // Composite captured Retina WebGL Map + native Retina 2D Vector/Photo HUD
      ctx.drawImage(mapSnapshotCanvas, 0, 0, width, height);

      ctx.save();
      ctx.scale(dpr, dpr);
      renderCinemaHud(
        ctx,
        logicalW,
        logicalH,
        renderMap,
        route,
        places,
        mediaList,
        settings,
        frameState,
        drawableCache,
        false
      );
      ctx.restore();

      // Mirror the exact final composited frame into ShareModal's live preview canvas!
      const previewEl = document.getElementById(
        'roamreel-export-preview-canvas'
      ) as HTMLCanvasElement | null;
      if (previewEl) {
        if (previewEl.width !== Math.round(480) || previewEl.height !== Math.round((480 * height) / width)) {
          previewEl.width = 480;
          previewEl.height = Math.round((480 * height) / width);
        }
        const pCtx = previewEl.getContext('2d');
        pCtx?.drawImage(compositeCanvas, 0, 0, previewEl.width, previewEl.height);
      }

      return waitedForNetwork;
    };

    // =========================================================================
    // PRIMARY PATH: WebCodecs VideoEncoder + mp4-muxer (True Offline 1080p/1440p MP4)
    // =========================================================================
    const h264Config = await pickWebCodecsH264Config(
      width,
      height,
      safeBitrate,
      FPS
    );

    if (h264Config) {
      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: {
          codec: 'avc',
          width,
          height,
          frameRate: FPS,
        },
        fastStart: 'in-memory',
      });

      let encoderError: Error | null = null;
      const encoder = new VideoEncoder({
        output: (chunk, meta) => {
          muxer.addVideoChunk(chunk, meta);
        },
        error: (err) => {
          encoderError = err instanceof Error ? err : new Error(String(err));
        },
      });

      encoder.configure(h264Config);

      const frameDurationUs = Math.round(1_000_000 / FPS);
      let lastUiNotifyMs = 0;

      for (let i = 0; i < totalFrames; i++) {
        if (signal.aborted) {
          if (encoder.state !== 'closed') encoder.close();
          throw new DOMException('Rendering cancelled', 'AbortError');
        }
        if (encoderError) {
          throw encoderError;
        }

        const waited = await renderSingleFrame(i);

        const timestampUs = Math.round((i * 1_000_000) / FPS);
        const videoFrame = new VideoFrame(compositeCanvas, {
          timestamp: timestampUs,
          duration: frameDurationUs,
        });

        encoder.encode(videoFrame, { keyFrame: i % 60 === 0 });
        videoFrame.close();

        // Deadlock-free backpressure handling
        if (encoder.encodeQueueSize > 28 && !signal.aborted && !encoderError) {
          const waitStart = performance.now();
          while (
            encoder.encodeQueueSize > 16 &&
            !signal.aborted &&
            !encoderError
          ) {
            if (performance.now() - waitStart > 220) {
              await encoder.flush();
              break;
            }
            await new Promise((r) => window.setTimeout(r, 8));
          }
        } else if (i % 24 === 0) {
          await new Promise((r) => window.setTimeout(r, 0));
        }

        const nowMs = performance.now();
        if (
          nowMs - lastUiNotifyMs >= 140 ||
          i === totalFrames - 1 ||
          waited
        ) {
          lastUiNotifyMs = nowMs;
          onProgress({
            progress: (i + 1) / totalFrames,
            currentFrame: i + 1,
            totalFrames,
            waitingForTiles: waited,
            previewTime: Math.min(totalDuration, (i / FPS) * playbackRate),
          });
        }
      }

      if (encoderError) throw encoderError;
      await encoder.flush();
      encoder.close();
      muxer.finalize();

      const mp4Blob = new Blob([target.buffer], { type: 'video/mp4' });
      return { blob: mp4Blob, ext: 'mp4' };
    }

    // =========================================================================
    // FALLBACK PATH: High-Bitrate MediaRecorder on Native 1080p/1440p Canvas
    // =========================================================================
    const { mimeType, ext } = pickSupportedVideoMime();
    const stream = compositeCanvas.captureStream(FPS);
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: safeBitrate,
    });

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const stopPromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: recorder.mimeType || mimeType }));
      };
    });

    recorder.start(200);

    for (let i = 0; i < totalFrames; i++) {
      if (signal.aborted) {
        recorder.stop();
        throw new DOMException('Rendering cancelled', 'AbortError');
      }
      const frameStart = performance.now();
      const waited = await renderSingleFrame(i);
      onProgress({
        progress: (i + 1) / totalFrames,
        currentFrame: i + 1,
        totalFrames,
        waitingForTiles: waited,
        previewTime: Math.min(totalDuration, (i / FPS) * playbackRate),
      });
      const elapsed = performance.now() - frameStart;
      const targetFrameMs = 1000 / FPS;
      if (elapsed < targetFrameMs) {
        await new Promise((r) => window.setTimeout(r, targetFrameMs - elapsed));
      }
    }

    recorder.stop();
    const fallbackBlob = await stopPromise;
    return { blob: fallbackBlob, ext };
  } finally {
    cleanup();
  }
}
