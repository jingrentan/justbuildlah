import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Compass, LocateFixed, Layers2, Minus, Plus, Lock, Unlock } from 'lucide-react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  CompiledRoute,
  KmlPlace,
  PlaybackFrameState,
  RouteSegment,
  StudioSettings,
  TripMedia,
} from '../types';
import { buildMapStyle } from '../utils/mapStyleBuilder';
import { MediaDrawableCache, renderCinemaHud } from '../utils/hudRenderer';
import { lerpAngle } from '../utils/geo';

export interface CinemaStageHandle {
  compositeToCanvas: (target: HTMLCanvasElement) => void;
  fitFullRoute: () => void;
  flyToLocation: (lat: number, lng: number, zoom?: number) => void;
}

interface CinemaStageProps {
  route: CompiledRoute;
  segments: RouteSegment[];
  places: KmlPlace[];
  mediaList: TripMedia[];
  settings: StudioSettings;
  frame: PlaybackFrameState;
  isPlaying: boolean;
  isRecording: boolean;
  scrubTick: number;
  placingMediaId: string | null;
  onMapPlaceMedia: (mediaId: string, lat: number, lng: number) => void;
  onSelectMedia: (media: TripMedia) => void;
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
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

function ensureRouteLayers(
  map: maplibregl.Map,
  segments: RouteSegment[],
  route: CompiledRoute,
  progress: number,
  settings: StudioSettings
) {
  const fullData = buildFullGeoJson(segments);
  const traveledData = buildTraveledGeoJson(route, progress);

  if (!map.getSource('route-full')) {
    map.addSource('route-full', {
      type: 'geojson',
      data: fullData,
    });
  } else {
    (map.getSource('route-full') as maplibregl.GeoJSONSource).setData(fullData);
  }

  if (!map.getSource('route-traveled')) {
    map.addSource('route-traveled', {
      type: 'geojson',
      data: traveledData,
    });
  } else {
    (map.getSource('route-traveled') as maplibregl.GeoJSONSource).setData(traveledData);
  }

  if (!map.getLayer('route-full-casing')) {
    map.addLayer({
      id: 'route-full-casing',
      type: 'line',
      source: 'route-full',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': 'rgba(15, 23, 42, 0.65)',
        'line-width': 6,
      },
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
  } else {
    map.setPaintProperty('route-traveled-glow', 'line-color', settings.routeColor || '#f59e0b');
    map.setPaintProperty('route-traveled-glow', 'line-width', settings.routeGlow ? 13 : 0);
    map.setPaintProperty('route-traveled-glow', 'line-opacity', settings.routeGlow ? 0.36 : 0);
  }

  if (!map.getLayer('route-traveled-casing')) {
    map.addLayer({
      id: 'route-traveled-casing',
      type: 'line',
      source: 'route-traveled',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': '#0f172a',
        'line-width': 7.5,
        'line-opacity': 0.85,
      },
    });
  }

  if (!map.getLayer('route-traveled-core')) {
    map.addLayer({
      id: 'route-traveled-core',
      type: 'line',
      source: 'route-traveled',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': settings.routeColor || '#fbbf24',
        'line-width': 4.8,
      },
    });
  } else {
    map.setPaintProperty('route-traveled-core', 'line-color', settings.routeColor || '#fbbf24');
  }
}

export const CinemaStage = forwardRef<CinemaStageHandle, CinemaStageProps>(
  function CinemaStage(
    {
      route,
      segments,
      places,
      mediaList,
      settings,
      frame,
      isPlaying,
      isRecording,
      scrubTick,
      placingMediaId,
      onMapPlaceMedia,
      onSelectMedia,
      onUpdateSettings,
    },
    ref
  ) {
    const stageWrapperRef = useRef<HTMLDivElement>(null);
    const mapContainerRef = useRef<HTMLDivElement>(null);
    const hudCanvasRef = useRef<HTMLCanvasElement>(null);
    const mapRef = useRef<maplibregl.Map | null>(null);

    const [isFreeMove, setIsFreeMove] = useState<boolean>(false);
    const [liveBearing, setLiveBearing] = useState<number>(0);
    const isFreeMoveRef = useRef<boolean>(false);
    isFreeMoveRef.current = isFreeMove;

    const smoothCamRef = useRef<{
      lat: number;
      lng: number;
      bearing: number;
      zoom: number;
      pitch: number;
      initialized: boolean;
    }>({
      lat: 4.805,
      lng: 100.735,
      bearing: 0,
      zoom: 13,
      pitch: 50,
      initialized: false,
    });

    const drawableCacheRef = useRef<MediaDrawableCache>({
      images: new Map(),
      videos: new Map(),
      placeIcons: new Map(),
    });

    // Keep latest props in a ref so map render callbacks always draw current HUD
    const latestStateRef = useRef({
      route,
      segments,
      places,
      mediaList,
      settings,
      frame,
      placingMediaId,
    });
    latestStateRef.current = {
      route,
      segments,
      places,
      mediaList,
      settings,
      frame,
      placingMediaId,
    };

    // Preload custom KML / KMZ place icons when CORS-accessible (e.g. embedded KMZ icons)
    useEffect(() => {
      const cache = drawableCacheRef.current;
      for (const pl of places) {
        if (!pl.iconHref) continue;
        // Skip known non-CORS legacy mapfiles URLs so we render crisp vector KML icons without console warnings
        if (/maps\.google\.com|earth\.google\.com/i.test(pl.iconHref)) continue;
        if (!cache.placeIcons.has(pl.id)) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onerror = () => {
            cache.placeIcons.delete(pl.id);
          };
          img.src = pl.iconHref;
          cache.placeIcons.set(pl.id, img);
        }
      }
    }, [places]);

    // Preload images & video elements into cache for 60fps canvas HUD drawing
    useEffect(() => {
      const cache = drawableCacheRef.current;
      for (const m of mediaList) {
        const preferredSrc = m.type === 'photo' ? m.url || m.thumbnailUrl : m.thumbnailUrl || m.url;
        if (!cache.images.has(m.id)) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = preferredSrc;
          cache.images.set(m.id, img);
        } else {
          const existing = cache.images.get(m.id)!;
          if (existing.src !== preferredSrc && preferredSrc) {
            existing.src = preferredSrc;
          }
        }

        if (m.type === 'video' && !cache.videos.has(m.id)) {
          const vid = document.createElement('video');
          vid.src = m.url;
          vid.muted = true;
          vid.loop = true;
          vid.playsInline = true;
          vid.crossOrigin = 'anonymous';
          vid.preload = 'auto';
          cache.videos.set(m.id, vid);
        }
      }
    }, [mediaList]);

    // Sync video playback when a video stop is active
    useEffect(() => {
      const cache = drawableCacheRef.current;
      const activeVidId =
        frame.activeMedia?.type === 'video' ? frame.activeMedia.id : null;

      for (const [id, vid] of cache.videos.entries()) {
        if (id === activeVidId && (isPlaying || isRecording)) {
          if (vid.paused) {
            vid.play().catch(() => {});
          }
        } else {
          if (!vid.paused) {
            vid.pause();
          }
          if (id === activeVidId && !isPlaying && vid.duration) {
            vid.currentTime = Math.min(
              vid.duration - 0.05,
              frame.mediaCardProgress * Math.min(vid.duration, 5)
            );
          }
        }
      }
    }, [frame.activeMedia, frame.mediaCardProgress, isPlaying, isRecording]);

    const redrawHud = () => {
      const map = mapRef.current;
      const hud = hudCanvasRef.current;
      if (!map || !hud) return;

      const dpr = window.devicePixelRatio || 1;
      const cssW = hud.clientWidth || 800;
      const cssH = hud.clientHeight || 450;
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);

      if (hud.width !== targetW || hud.height !== targetH) {
        hud.width = targetW;
        hud.height = targetH;
      }

      const ctx = hud.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      const st = latestStateRef.current;
      renderCinemaHud(
        ctx,
        cssW,
        cssH,
        map,
        st.route,
        st.places,
        st.mediaList,
        st.settings,
        st.frame,
        drawableCacheRef.current
      );
      ctx.restore();
    };

    // Initialize MapLibre GL instance
    useEffect(() => {
      if (!mapContainerRef.current) return;

      const initialCenter: [number, number] =
        route.points.length > 0
          ? [route.points[0].lng, route.points[0].lat]
          : [100.735, 4.805];

      const isFlat2D = settings.is2DPlanView || settings.cameraMode === 'top-down';

      const map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: buildMapStyle(settings.mapStyle, settings.showRoadLabels),
        center: initialCenter,
        zoom: settings.zoomLevel,
        pitch: isFlat2D ? 0 : 42,
        maxPitch: isFlat2D ? 0 : 60,
        bearing: 0,
        maxTileCacheSize: 512,
        attributionControl: false,
        canvasContextAttributes: {
          preserveDrawingBuffer: true,
          antialias: true,
        },
      });

      if (settings.lockNorth) {
        map.dragRotate.disable();
        map.touchZoomRotate.disableRotation();
      }

      mapRef.current = map;

      map.on('load', () => {
        const st = latestStateRef.current;
        const flat = st.settings.is2DPlanView || st.settings.cameraMode === 'top-down';
        ensureRouteLayers(
          map,
          st.segments,
          st.route,
          st.frame.routeProgress,
          st.settings
        );
        if (st.route.points.length >= 2) {
          map.fitBounds(st.route.bounds, {
            padding: 75,
            duration: 0,
            pitch: flat ? 0 : 38,
            bearing: 0,
          });
        }
        redrawHud();
      });

      map.on('render', () => {
        redrawHud();
      });

      map.on('rotate', () => {
        setLiveBearing(map.getBearing());
      });

      // Allow user to freely pan/move the map with mouse or touch at any time!
      map.on('dragstart', (e) => {
        if (e.originalEvent) {
          setIsFreeMove(true);
        }
      });

      // Preserve user's scroll/pinch zoom level instead of fighting it
      map.on('zoomend', (e) => {
        if (e.originalEvent) {
          const z = Number(map.getZoom().toFixed(1));
          smoothCamRef.current.zoom = z;
          onUpdateSettings({ zoomLevel: z });
        }
      });

      map.on('click', (e) => {
        const st = latestStateRef.current;
        if (st.placingMediaId) {
          onMapPlaceMedia(st.placingMediaId, e.lngLat.lat, e.lngLat.lng);
          return;
        }
        // Check if user clicked near a media pin on the map
        const clickPt = e.point;
        for (const m of st.mediaList) {
          if (m.lat === undefined || m.lng === undefined) continue;
          const proj = map.project([m.lng, m.lat]);
          if (
            Math.abs(clickPt.x - proj.x) <= 22 &&
            clickPt.y >= proj.y - 44 &&
            clickPt.y <= proj.y + 8
          ) {
            onSelectMedia(m);
            break;
          }
        }
      });

      const resizeObs = new ResizeObserver(() => {
        map.resize();
        redrawHud();
      });
      resizeObs.observe(mapContainerRef.current);

      return () => {
        resizeObs.disconnect();
        map.remove();
        mapRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Update map style when mapStyle or showRoadLabels changes
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      const newStyle = buildMapStyle(settings.mapStyle, settings.showRoadLabels);
      map.setStyle(newStyle);
      map.once('styledata', () => {
        const st = latestStateRef.current;
        if (map.isStyleLoaded()) {
          ensureRouteLayers(
            map,
            st.segments,
            st.route,
            st.frame.routeProgress,
            st.settings
          );
          redrawHud();
        } else {
          map.once('idle', () => {
            const st2 = latestStateRef.current;
            ensureRouteLayers(
              map,
              st2.segments,
              st2.route,
              st2.frame.routeProgress,
              st2.settings
            );
            redrawHud();
          });
        }
      });
    }, [settings.mapStyle, settings.showRoadLabels]);

    // Sync 2D Plan View & North Lock constraints directly on MapLibre instance
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      const isFlat2D = settings.is2DPlanView || settings.cameraMode === 'top-down';
      map.setMaxPitch(isFlat2D ? 0 : 60);

      if (settings.lockNorth) {
        map.dragRotate.disable();
        map.touchZoomRotate.disableRotation();
      } else {
        map.dragRotate.enable();
        map.touchZoomRotate.enableRotation();
      }

      map.easeTo({
        pitch: isFlat2D ? 0 : settings.cameraMode === 'overview-static' ? 22 : 42,
        bearing: settings.lockNorth ? 0 : map.getBearing(),
        duration: 350,
      });
      smoothCamRef.current.pitch = isFlat2D ? 0 : 42;
      if (settings.lockNorth) {
        smoothCamRef.current.bearing = 0;
      }
    }, [settings.is2DPlanView, settings.lockNorth, settings.cameraMode]);

    // Ensure recording always follows the path cleanly
    useEffect(() => {
      if (isRecording) {
        setIsFreeMove(false);
      }
    }, [isRecording]);

    const lastScrubRef = useRef<number>(scrubTick);

    // Update GeoJSON lines & camera on frame/route/settings updates
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      if (map.isStyleLoaded()) {
        ensureRouteLayers(
          map,
          segments,
          route,
          frame.routeProgress,
          settings
        );
      }

      const wasScrubbed = scrubTick !== lastScrubRef.current;
      lastScrubRef.current = scrubTick;

      const shouldFollowCamera =
        frame.currentPoint &&
        (isRecording || wasScrubbed || (isPlaying && !isFreeMoveRef.current));

      // Drive camera smoothly when playing (unless user is manually panning in Free Move), recording, or scrubbing
      if (shouldFollowCamera && frame.currentPoint) {
        const isFlat2D = settings.is2DPlanView || settings.cameraMode === 'top-down';

        if (settings.cameraMode === 'overview-static') {
          if (!smoothCamRef.current.initialized && route.points.length >= 2) {
            map.fitBounds(route.bounds, {
              padding: 70,
              duration: 0,
              pitch: isFlat2D ? 0 : 22,
              bearing: 0,
            });
            smoothCamRef.current.initialized = true;
          }
        } else {
          let targetLat = frame.currentPoint.lat;
          let targetLng = frame.currentPoint.lng;

          let targetPitch = isFlat2D ? 0 : 42;
          let targetBearing = settings.lockNorth ? 0 : frame.smoothedBearing;
          let targetZoom = settings.zoomLevel;

          if (!settings.lockNorth && settings.cameraMode === 'chase-angled') {
            targetBearing = lerpAngle(0, frame.smoothedBearing, 0.35);
          }
          if (isFlat2D) {
            targetPitch = 0;
          }
          if (settings.lockNorth) {
            targetBearing = 0;
          }

          // Zoom in closely for photo stops & stay zoomed in across <2km photo slideshows!
          const zoomEnv = settings.pauseAtMedia ? frame.cameraZoomFactor : 0;
          if (zoomEnv > 0.001) {
            const boost = settings.stopZoomBoost ?? 5.2;
            const closeUpZoom = Math.min(18.0, settings.zoomLevel + boost);
            targetZoom =
              settings.zoomLevel + (closeUpZoom - settings.zoomLevel) * zoomEnv;

            // Center closely on the active photo's exact location pin while paused
            if (
              frame.activeMedia &&
              frame.activeMedia.lat !== undefined &&
              frame.activeMedia.lng !== undefined
            ) {
              targetLat =
                targetLat + (frame.activeMedia.lat - targetLat) * zoomEnv;
              targetLng =
                targetLng + (frame.activeMedia.lng - targetLng) * zoomEnv;
            }
          }

          const cam = smoothCamRef.current;
          const smoothing =
            isPlaying || isRecording ? (zoomEnv > 0.05 ? 0.16 : 0.09) : 0.45;

          if (!cam.initialized) {
            cam.lat = targetLat;
            cam.lng = targetLng;
            cam.bearing = targetBearing;
            cam.zoom = targetZoom;
            cam.pitch = targetPitch;
            cam.initialized = true;
          } else {
            cam.lat += (targetLat - cam.lat) * smoothing;
            cam.lng += (targetLng - cam.lng) * smoothing;
            cam.bearing = settings.lockNorth
              ? 0
              : lerpAngle(cam.bearing, targetBearing, smoothing * 0.75);
            cam.zoom += (targetZoom - cam.zoom) * (smoothing * 0.75);
            cam.pitch += (targetPitch - cam.pitch) * (smoothing * 0.8);
          }

          map.jumpTo({
            center: [cam.lng, cam.lat],
            zoom: cam.zoom,
            pitch: cam.pitch,
            bearing: cam.bearing,
          });
        }
      }

      redrawHud();
    }, [frame, route, segments, places, mediaList, settings, isPlaying, isRecording, scrubTick]);

    // Reset smooth camera init when cameraMode changes or route changes drastically
    useEffect(() => {
      smoothCamRef.current.initialized = false;
      const map = mapRef.current;
      if (!map || route.points.length < 2) return;
      if (settings.cameraMode === 'overview-static') {
        map.fitBounds(route.bounds, { padding: 70, duration: 650, pitch: 22, bearing: 0 });
      }
    }, [settings.cameraMode, route.totalDistanceKm]);

    useImperativeHandle(ref, () => ({
      compositeToCanvas: (target: HTMLCanvasElement) => {
        const map = mapRef.current;
        const hud = hudCanvasRef.current;
        if (!map || !hud) return;

        // Force fresh HUD render
        redrawHud();

        const ctx = target.getContext('2d');
        if (!ctx) return;

        const mapCanvas = map.getCanvas();
        ctx.clearRect(0, 0, target.width, target.height);
        ctx.drawImage(mapCanvas, 0, 0, target.width, target.height);
        ctx.drawImage(hud, 0, 0, target.width, target.height);
      },
      fitFullRoute: () => {
        const map = mapRef.current;
        if (!map || route.points.length < 2) return;
        const isFlat2D = settings.is2DPlanView || settings.cameraMode === 'top-down';
        setIsFreeMove(true);
        map.fitBounds(route.bounds, {
          padding: 75,
          duration: 850,
          pitch: isFlat2D ? 0 : 35,
          bearing: 0,
        });
      },
      flyToLocation: (lat: number, lng: number, zoom = 15.0) => {
        const map = mapRef.current;
        if (!map) return;
        setIsFreeMove(true);
        smoothCamRef.current.lat = lat;
        smoothCamRef.current.lng = lng;
        map.flyTo({
          center: [lng, lat],
          zoom,
          bearing: settings.lockNorth ? 0 : map.getBearing(),
          duration: 750,
        });
      },
    }));

    // Compute aspect ratio container classes
    const aspectStyle: React.CSSProperties =
      settings.aspectRatio === '16:9'
        ? { aspectRatio: '16 / 9', width: '100%', maxHeight: '100%' }
        : settings.aspectRatio === '9:16'
        ? { aspectRatio: '9 / 16', height: '100%', maxWidth: '100%' }
        : { aspectRatio: '1 / 1', height: '100%', maxWidth: '100%' };

    return (
      <div className="relative flex-1 flex items-center justify-center p-3 sm:p-5 bg-slate-950/90 overflow-hidden select-none">
        {/* Ambient radial backdrop glow */}
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(245, 158, 11, 0.16), transparent 68%)',
          }}
        />

        {/* Aspect-ratio Cinema Frame */}
        <div
          ref={stageWrapperRef}
          style={aspectStyle}
          className={`relative rounded-2xl overflow-hidden shadow-[0_24px_70px_-15px_rgba(0,0,0,0.85)] ring-1 ${
            isRecording
              ? 'ring-2 ring-rose-500 shadow-rose-500/20'
              : placingMediaId
              ? 'ring-2 ring-amber-400 cursor-crosshair'
              : 'ring-white/12'
          } bg-slate-900 transition-all duration-300 mx-auto flex items-center justify-center`}
        >
          <div
            ref={mapContainerRef}
            className={`absolute inset-0 w-full h-full ${
              placingMediaId ? 'cursor-crosshair' : ''
            }`}
          />
          <canvas
            ref={hudCanvasRef}
            className="pointer-events-none absolute inset-0 w-full h-full z-10"
          />

          {/* Interactive On-Stage Map Controls (2D Plan View, North-Lock Compass, Zoom & Pan Follow) */}
          {!isRecording && (
            <>
              {/* Clickable Hitbox Directly Over the Canvas Compass Rose */}
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ lockNorth: !settings.lockNorth })
                }
                title={
                  settings.lockNorth
                    ? 'Compass locked to North — click to unlock'
                    : 'Click compass to fix map orientation to always face North'
                }
                className="absolute top-3.5 right-4 z-20 w-11 h-11 rounded-full hover:ring-2 hover:ring-amber-400/70 transition cursor-pointer"
                aria-label="Toggle North orientation lock"
              />

              {/* Clickable North-Lock Compass Pill (Top-Right, aligned beside/over Compass Rose) */}
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ lockNorth: !settings.lockNorth })
                }
                title={
                  settings.lockNorth
                    ? 'Map orientation is fixed to always face North in the video. Click to allow auto-rotation.'
                    : 'Click to fix map orientation within the video to always face North.'
                }
                className={`absolute top-4 right-16 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold backdrop-blur-md border shadow-lg transition cursor-pointer ${
                  settings.lockNorth
                    ? 'bg-amber-400/95 text-slate-950 border-amber-300 shadow-amber-500/20'
                    : 'bg-slate-900/85 hover:bg-slate-800 text-slate-200 border-white/15'
                }`}
              >
                <Compass
                  className="w-3.5 h-3.5 transition-transform duration-200"
                  style={{
                    transform: `rotate(${-liveBearing}deg)`,
                  }}
                />
                <span>{settings.lockNorth ? 'North Fixed' : 'Fix North'}</span>
                {settings.lockNorth ? (
                  <Lock className="w-3 h-3 opacity-80" />
                ) : (
                  <Unlock className="w-3 h-3 opacity-65" />
                )}
              </button>

              {/* Bottom-Right 2D Plan View, Free Pan & Zoom Controls */}
              <div className="absolute bottom-9 right-3.5 z-20 flex items-center gap-2">
                {isFreeMove && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsFreeMove(false);
                      smoothCamRef.current.initialized = false;
                      if (frame.currentPoint && mapRef.current) {
                        mapRef.current.easeTo({
                          center: [frame.currentPoint.lng, frame.currentPoint.lat],
                          zoom: settings.zoomLevel,
                          pitch: settings.is2DPlanView ? 0 : 42,
                          bearing: settings.lockNorth ? 0 : frame.smoothedBearing,
                          duration: 450,
                        });
                      }
                    }}
                    title="Snap camera back to following the moving path"
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shadow-lg cursor-pointer"
                  >
                    <LocateFixed className="w-3.5 h-3.5" />
                    <span>Follow Path</span>
                  </button>
                )}

                {/* 2D Plan View / 3D Tilt Segmented Toggle */}
                <div className="flex items-center p-0.5 rounded-xl bg-slate-900/90 backdrop-blur-md border border-white/15 shadow-lg">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ is2DPlanView: true })}
                    title="Flat overhead 2D Plan View — drag anywhere to move the map"
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      settings.is2DPlanView || settings.cameraMode === 'top-down'
                        ? 'bg-amber-400 text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Layers2 className="w-3.5 h-3.5" />
                    <span>2D Plan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const patch: Partial<StudioSettings> = { is2DPlanView: false };
                      if (settings.cameraMode === 'top-down') {
                        patch.cameraMode = 'chase-angled';
                      }
                      onUpdateSettings(patch);
                    }}
                    title="Angled 3D Flyover View"
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      !settings.is2DPlanView && settings.cameraMode !== 'top-down'
                        ? 'bg-sky-400 text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    3D View
                  </button>
                </div>

                {/* Quick Zoom +/- Buttons */}
                <div className="flex items-center rounded-xl bg-slate-900/90 backdrop-blur-md border border-white/15 shadow-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      const nextZ = Math.max(7, Number((settings.zoomLevel - 0.6).toFixed(1)));
                      smoothCamRef.current.zoom = nextZ;
                      onUpdateSettings({ zoomLevel: nextZ });
                      mapRef.current?.easeTo({ zoom: nextZ, duration: 250 });
                    }}
                    title="Zoom out"
                    className="p-1.5 text-slate-200 hover:bg-white/10 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextZ = Math.min(18, Number((settings.zoomLevel + 0.6).toFixed(1)));
                      smoothCamRef.current.zoom = nextZ;
                      onUpdateSettings({ zoomLevel: nextZ });
                      mapRef.current?.easeTo({ zoom: nextZ, duration: 250 });
                    }}
                    title="Zoom in"
                    className="p-1.5 text-slate-200 hover:bg-white/10 border-l border-white/10 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Interactive Map-Placement Banner when user is pinning an unplaced photo/video */}
          {placingMediaId && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-4 py-2 rounded-full bg-amber-400 text-slate-950 font-semibold text-xs shadow-xl animate-bounce">
              <span>📍 Click anywhere along your route on the map to place this moment</span>
            </div>
          )}

          {/* Recording Live Badge */}
          {isRecording && (
            <div className="pointer-events-none absolute top-3 right-3 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-600/95 text-white text-xs font-semibold shadow-lg">
              <span className="h-2 w-2 rounded-full bg-white animate-ping" />
              <span>RENDERING HD VIDEO</span>
            </div>
          )}
        </div>
      </div>
    );
  }
);
