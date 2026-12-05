import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Download,
  Film,
  HelpCircle,
  Loader2,
  MapPin,
  Share2,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  KmlPlace,
  RouteSegment,
  StudioSettings,
  TripMedia,
} from './types';
import { createDemoTrip } from './utils/demoTrip';
import {
  compileRoute,
  matchMediaAndPlaces,
  sampleRouteAtProgress,
} from './utils/geo';
import { exportJourneyToKml, parseJourneyFile } from './utils/kmlParser';
import { parseUploadedMediaFiles } from './utils/mediaParser';
import { buildTimelineBeats, evaluateTimeline } from './utils/timeline';
import { generateShareableStoryHtml } from './utils/shareExporter';
import {
  ExportQualityPreset,
  renderHighQualityRoadTripVideo,
} from './utils/videoRenderer';
import { renderHackathonDemoVideoInBrowser } from './utils/hackathonDemoGenerator';
import { CinemaStage, CinemaStageHandle } from './components/CinemaStage';
import { StudioSidebar } from './components/StudioSidebar';
import { TimelineBar } from './components/TimelineBar';
import { ShareModal } from './components/ShareModal';
import { GuideModal } from './components/GuideModal';

const DEFAULT_SETTINGS: StudioSettings = {
  tripTitle: 'Taiping & Air Kuning Heritage Loop',
  tripSubtitle: 'Changkat Jering · Route A109 · Changkat Larut · Route 1',
  tripDate: 'Dec 2026',
  drivingSpeedKmPerSec: 0.45,
  stopHoldSec: 3.5,
  stopZoomBoost: 5.2,
  mapStyle: 'earth-hybrid',
  cameraMode: 'chase-angled',
  aspectRatio: '16:9',
  showRoadLabels: true,
  showPlaces: true,
  showTelemetryHud: true,
  showMiniProfile: true,
  showIntroCard: true,
  pauseAtMedia: true,
  enablePhotoClustering: true,
  clusterDistanceKm: 2.0,
  routeColor: '#fbbf24',
  routeGlow: true,
  vehicleType: 'car',
  zoomLevel: 10.6,
  is2DPlanView: true,
  lockNorth: true,
};

export function App() {
  const initialDemo = useMemo(() => createDemoTrip(), []);

  const [isDemoMode, setIsDemoMode] = useState<boolean>(true);
  const [segments, setSegments] = useState<RouteSegment[]>(initialDemo.segments);
  const [rawPlaces, setRawPlaces] = useState<KmlPlace[]>(initialDemo.places);
  const [rawMedia, setRawMedia] = useState<TripMedia[]>(initialDemo.media);
  const [settings, setSettings] = useState<StudioSettings>(DEFAULT_SETTINGS);

  // Playback & Scrubbing State
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [scrubTick, setScrubTick] = useState<number>(0);

  // Map Placement & Drag-Drop State
  const [placingMediaId, setPlacingMediaId] = useState<string | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState<boolean>(false);

  // Video Recording & Share Modal State
  const [isShareOpen, setIsShareOpen] = useState<boolean>(false);
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);
  const [exportQuality, setExportQuality] = useState<ExportQualityPreset>('1080p');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordProgress, setRecordProgress] = useState<number>(0);
  const [renderFrameInfo, setRenderFrameInfo] = useState<{
    current: number;
    total: number;
    waitingForTiles: boolean;
  }>({ current: 0, total: 0, waitingForTiles: false });
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [recordedVideoBlob, setRecordedVideoBlob] = useState<Blob | null>(null);
  const [recordedVideoExt, setRecordedVideoExt] = useState<'mp4' | 'webm'>('mp4');

  const stageRef = useRef<CinemaStageHandle>(null);
  const renderAbortRef = useRef<AbortController | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  // 1. Compile visible route segments + match geo-tagged photos/videos & places
  const compiledRoute = useMemo(() => compileRoute(segments), [segments]);

  const { matchedMedia, matchedPlaces } = useMemo(
    () => matchMediaAndPlaces(compiledRoute, rawMedia, rawPlaces),
    [compiledRoute, rawMedia, rawPlaces]
  );

  // 2. Build Timeline Storyboard Beats & Media Windows
  const { beats, mediaWindows, totalDuration } = useMemo(
    () => buildTimelineBeats(compiledRoute, matchedMedia, settings),
    [compiledRoute, matchedMedia, settings]
  );

  // 3. Evaluate exact frame state at currentTime
  const frameState = useMemo(
    () =>
      evaluateTimeline(
        beats,
        mediaWindows,
        totalDuration,
        compiledRoute,
        matchedPlaces,
        settings,
        currentTime
      ),
    [
      beats,
      mediaWindows,
      totalDuration,
      compiledRoute,
      matchedPlaces,
      settings,
      currentTime,
    ]
  );

  // 4. Smooth 60fps Live Preview Loop (when playing interactively)
  useEffect(() => {
    if (!isPlaying || isRecording) return;

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.08, (now - lastTs) / 1000);
      lastTs = now;

      setCurrentTime((prev) => {
        const next = prev + dt * playbackRate;
        if (next >= totalDuration) {
          setIsPlaying(false);
          return totalDuration;
        }
        return next;
      });

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isRecording, playbackRate, totalDuration]);

  // Spacebar shortcut for Play / Pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' && !isRecording) {
        e.preventDefault();
        setIsPlaying((prev) => {
          if (!prev && currentTime >= totalDuration - 0.05) {
            setCurrentTime(0);
          }
          return !prev;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTime, totalDuration, isRecording]);

  // File Upload Handlers (KML/KMZ/GPX + Photos/Videos)
  const handleUploadJourneyFiles = useCallback(
    async (files: File[]) => {
      setIsImporting(true);
      try {
        let addedSegs: RouteSegment[] = [];
        let addedPlaces: KmlPlace[] = [];
        let addedMedia: TripMedia[] = [];
        let detectedTitle: string | undefined;

        let nextUnnamedPinIdx = isDemoMode
          ? 1
          : rawPlaces.filter((p) => /^Pin \d+$/.test(p.name)).length + 1;

        for (const f of files) {
          const parsed = await parseJourneyFile(f, nextUnnamedPinIdx);
          nextUnnamedPinIdx += parsed.places.filter((p) =>
            /^Pin \d+$/.test(p.name)
          ).length;
          if (!detectedTitle && parsed.title) detectedTitle = parsed.title;
          addedSegs = [...addedSegs, ...parsed.segments];
          addedPlaces = [...addedPlaces, ...parsed.places];
          addedMedia = [...addedMedia, ...parsed.embeddedMedia];
        }

        if (addedSegs.length === 0 && addedPlaces.length === 0) {
          showToast('No KML paths or places found in file — check the format.');
          return;
        }

        if (isDemoMode) {
          // Cleanly replace demo trip with the user's real KML journey!
          setIsDemoMode(false);
          setSegments(addedSegs);
          setRawPlaces(addedPlaces);
          setRawMedia(addedMedia);
          setSettings((prev) => ({
            ...prev,
            tripTitle: detectedTitle || 'My Road Trip',
            tripSubtitle:
              addedSegs.length > 0
                ? `${addedSegs.length} route part${addedSegs.length > 1 ? 's' : ''} · ${addedPlaces.length} places`
                : prev.tripSubtitle,
            tripDate: new Date().toLocaleDateString('en-US', {
              month: 'short',
              year: 'numeric',
            }),
          }));
        } else {
          setSegments((prev) => [...prev, ...addedSegs]);
          setRawPlaces((prev) => [...prev, ...addedPlaces]);
          if (addedMedia.length > 0) {
            setRawMedia((prev) => [...prev, ...addedMedia]);
          }
          if (detectedTitle && settings.tripTitle === 'My Road Trip') {
            setSettings((prev) => ({ ...prev, tripTitle: detectedTitle! }));
          }
        }

        setCurrentTime(0);
        setIsPlaying(false);
        setScrubTick((t) => t + 1);
        window.setTimeout(() => stageRef.current?.fitFullRoute(), 180);

        showToast(
          `Loaded ${addedSegs.length} path part${addedSegs.length === 1 ? '' : 's'} & ${addedPlaces.length} place${addedPlaces.length === 1 ? '' : 's'}!`
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not parse the uploaded KML/KMZ file.'
        );
      } finally {
        setIsImporting(false);
      }
    },
    [isDemoMode, rawPlaces, settings.tripTitle, showToast]
  );

  const handleUploadMediaFiles = useCallback(
    async (files: File[]) => {
      setIsImporting(true);
      try {
        const parsed = await parseUploadedMediaFiles(files);
        if (parsed.length === 0) {
          showToast('No supported photo or video files detected.');
          return;
        }

        setRawMedia((prev) => {
          const base = isDemoMode ? [] : prev;
          return [...base, ...parsed];
        });
        if (isDemoMode) {
          setIsDemoMode(false);
        }

        const withGps = parsed.filter(
          (m) => m.lat !== undefined && m.lng !== undefined
        ).length;
        const missing = parsed.length - withGps;

        if (missing > 0) {
          showToast(
            `Added ${parsed.length} moment${parsed.length > 1 ? 's' : ''}: ${withGps} auto-matched via GPS, ${missing} ready to pin.`
          );
        } else {
          showToast(
            `Auto-matched all ${withGps} geo-tagged moment${withGps > 1 ? 's' : ''} onto your journey!`
          );
        }
      } finally {
        setIsImporting(false);
      }
    },
    [isDemoMode, showToast]
  );

  // Unified Window Drag & Drop (handles KML + Photos + Videos dropped all at once!)
  const handleMixedFileDrop = useCallback(
    async (fileList: FileList | File[]) => {
      const all = Array.from(fileList);
      const journeyFiles = all.filter((f) =>
        /\.(kml|kmz|gpx|xml)$/i.test(f.name)
      );
      const mediaFiles = all.filter(
        (f) =>
          !/\.(kml|kmz|gpx|xml)$/i.test(f.name) &&
          (f.type.startsWith('image/') ||
            f.type.startsWith('video/') ||
            /\.(jpe?g|png|webp|heic|heif|avif|mp4|mov|webm|m4v)$/i.test(f.name))
      );

      if (journeyFiles.length > 0) {
        await handleUploadJourneyFiles(journeyFiles);
      }
      if (mediaFiles.length > 0) {
        await handleUploadMediaFiles(mediaFiles);
      }
    },
    [handleUploadJourneyFiles, handleUploadMediaFiles]
  );

  // Start Frame-Accurate Tile-Synced 1080p / 1440p Video Rendering
  const handleStartRecording = useCallback(async () => {
    if (compiledRoute.points.length < 2) {
      showToast('Add a KML path first before rendering your road trip video.');
      return;
    }

    setIsPlaying(false);
    setIsShareOpen(true);
    setIsRecording(true);
    setRecordProgress(0);
    setRenderFrameInfo({ current: 0, total: 0, waitingForTiles: true });

    const abortCtrl = new AbortController();
    renderAbortRef.current = abortCtrl;

    try {
      const { blob, ext } = await renderHighQualityRoadTripVideo({
        route: compiledRoute,
        segments,
        places: matchedPlaces,
        mediaList: matchedMedia,
        settings,
        beats,
        mediaWindows,
        totalDuration,
        playbackRate,
        quality: exportQuality,
        signal: abortCtrl.signal,
        onProgress: (info) => {
          setRecordProgress(info.progress);
          setRenderFrameInfo({
            current: info.currentFrame,
            total: info.totalFrames,
            waitingForTiles: info.waitingForTiles,
          });
          setCurrentTime(info.previewTime);
          setScrubTick((t) => t + 1);
        },
      });

      setRecordedVideoExt(ext);
      setRecordedVideoBlob(blob);
      setRecordedVideoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(blob);
      });
      setIsRecording(false);
      setIsShareOpen(true);
      showToast(`Crisp ${exportQuality.toUpperCase()} video rendered & ready to share!`);
    } catch (err) {
      setIsRecording(false);
      if ((err as Error)?.name !== 'AbortError') {
        showToast(
          err instanceof Error ? err.message : 'Video rendering encountered an error.'
        );
      }
    } finally {
      renderAbortRef.current = null;
    }
  }, [
    compiledRoute,
    segments,
    matchedPlaces,
    matchedMedia,
    settings,
    beats,
    mediaWindows,
    totalDuration,
    playbackRate,
    exportQuality,
    showToast,
  ]);

  const handleCancelRecording = useCallback(() => {
    if (renderAbortRef.current) {
      renderAbortRef.current.abort();
      renderAbortRef.current = null;
    }
    setIsRecording(false);
    setRecordProgress(0);
    showToast('Video rendering cancelled.');
  }, [showToast]);

  const handleGenerateHackathonDemo = useCallback(async () => {
    setIsPlaying(false);
    setIsRecording(true);
    setRecordProgress(0);
    setRenderFrameInfo({ current: 0, total: 100, waitingForTiles: true });

    const abortCtrl = new AbortController();
    renderAbortRef.current = abortCtrl;

    try {
      const blob = await renderHackathonDemoVideoInBrowser((pct, status) => {
        setRecordProgress(pct);
        setRenderFrameInfo({
          current: Math.round(pct * 100),
          total: 100,
          waitingForTiles: status.includes('Tiles') || status.includes('Stage'),
        });
      }, abortCtrl.signal);

      const url = URL.createObjectURL(blob);
      setRecordedVideoExt('mp4');
      setRecordedVideoBlob(blob);
      setRecordedVideoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setIsRecording(false);
      setIsShareOpen(true);

      // Trigger automatic download of RoamReel-Hackathon-Demo.mp4
      const a = document.createElement('a');
      a.href = url;
      a.download = 'RoamReel-Hackathon-Demo.mp4';
      a.click();

      showToast('Downloaded RoamReel-Hackathon-Demo.mp4 (<1 min 1080p showcase)!');
    } catch (err) {
      setIsRecording(false);
      if ((err as Error)?.name !== 'AbortError') {
        showToast(
          err instanceof Error ? err.message : 'Demo video generation failed.'
        );
      }
    } finally {
      renderAbortRef.current = null;
    }
  }, [showToast]);

  const handleExportHtmlStory = useCallback(() => {
    const html = generateShareableStoryHtml(
      settings,
      compiledRoute,
      segments,
      matchedPlaces,
      matchedMedia
    );
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${
      settings.tripTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'road-trip'
    }-interactive-map.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded standalone interactive road trip HTML map!');
  }, [settings, compiledRoute, segments, matchedPlaces, matchedMedia, showToast]);

  const handleExportKml = useCallback(() => {
    const kml = exportJourneyToKml(
      settings.tripTitle,
      segments,
      matchedPlaces,
      matchedMedia
    );
    const blob = new Blob([kml], {
      type: 'application/vnd.google-earth.kml+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${
      settings.tripTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'road-trip'
    }.kml`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded enriched .KML file!');
  }, [settings.tripTitle, segments, matchedPlaces, matchedMedia, showToast]);

  // Interactive Media Pinning & Editing Callbacks
  const handleMapPlaceMedia = useCallback(
    (mediaId: string, lat: number, lng: number) => {
      setRawMedia((prev) =>
        prev.map((m) =>
          m.id === mediaId ? { ...m, lat, lng, gpsSource: 'manual' } : m
        )
      );
      setPlacingMediaId(null);
      showToast('Pinned moment onto your road trip map!');
    },
    [showToast]
  );

  const handleSnapMediaToPlace = useCallback(
    (mediaId: string, placeId: string) => {
      const place = matchedPlaces.find((p) => p.id === placeId);
      if (!place) return;
      setRawMedia((prev) =>
        prev.map((m) =>
          m.id === mediaId
            ? {
                ...m,
                lat: place.lat,
                lng: place.lng,
                locationLabel: place.name,
                gpsSource: 'place-snap',
              }
            : m
        )
      );
      showToast(`Snapped moment to ${place.name}!`);
    },
    [matchedPlaces, showToast]
  );

  const handleAutoDistributeUnplaced = useCallback(() => {
    if (compiledRoute.points.length < 2) {
      showToast('Upload a KML path first so moments can be spaced along your route.');
      return;
    }
    const unplaced = rawMedia.filter(
      (m) => m.lat === undefined || m.lng === undefined
    );
    if (unplaced.length === 0) return;

    setRawMedia((prev) => {
      let uIdx = 0;
      return prev.map((m) => {
        if (m.lat !== undefined && m.lng !== undefined) return m;
        uIdx++;
        const prog = uIdx / (unplaced.length + 1);
        const sampled = sampleRouteAtProgress(compiledRoute, prog);
        if (!sampled) return m;
        return {
          ...m,
          lat: sampled.lat,
          lng: sampled.lng,
          gpsSource: 'manual',
        };
      });
    });
    showToast(`Evenly placed ${unplaced.length} moment(s) along your KML journey!`);
  }, [compiledRoute, rawMedia, showToast]);

  const handleJumpToMedia = useCallback(
    (media: TripMedia) => {
      const stopWin = mediaWindows.find((b) => b.media?.id === media.id);
      if (stopWin) {
        setIsPlaying(false);
        const holdMid =
          stopWin.startTime + (stopWin.endTime - stopWin.startTime) * 0.35;
        setCurrentTime(holdMid);
        setScrubTick((t) => t + 1);
      } else if (media.lat !== undefined && media.lng !== undefined) {
        stageRef.current?.flyToLocation(media.lat, media.lng, 16.4);
      }
    },
    [mediaWindows]
  );

  const handleJumpStop = useCallback(
    (dir: -1 | 1) => {
      if (mediaWindows.length === 0) return;
      if (dir === 1) {
        const next =
          mediaWindows.find((b) => b.startTime > currentTime + 0.3) ||
          mediaWindows[0];
        setCurrentTime(next.startTime + 0.2);
      } else {
        const prev =
          [...mediaWindows]
            .reverse()
            .find((b) => b.startTime < currentTime - 0.5) ||
          mediaWindows[mediaWindows.length - 1];
        setCurrentTime(prev.startTime + 0.2);
      }
      setScrubTick((t) => t + 1);
    },
    [mediaWindows, currentTime]
  );

  const matchedCount = matchedMedia.filter(
    (m) => m.matchedProgress !== undefined
  ).length;

  return (
    <div
      className="h-screen w-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDraggingFiles) setIsDraggingFiles(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDraggingFiles(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFiles(false);
        if (e.dataTransfer.files?.length) {
          handleMixedFileDrop(e.dataTransfer.files);
        }
      }}
    >
      {/* Full-Window Drag-and-Drop Overlay */}
      {isDraggingFiles && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md border-4 border-dashed border-amber-400 m-3 rounded-3xl flex flex-col items-center justify-center gap-3 pointer-events-none">
          <div className="p-4 rounded-2xl bg-amber-400/20 text-amber-300">
            <UploadCloud className="w-12 h-12" />
          </div>
          <h2 className="text-2xl font-bold text-white">
            Drop KML Files, Photos & Videos Together
          </h2>
          <p className="text-sm text-slate-300 max-w-md text-center">
            RoamReel maps your KML road paths & places onto satellite imagery and snaps every
            geo-tagged photo & video to the exact road you drove.
          </p>
        </div>
      )}

      {/* Top Studio Header */}
      <header className="h-14 shrink-0 px-4 bg-slate-950 border-b border-white/10 flex items-center justify-between gap-4 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-slate-950 shadow-lg shadow-amber-500/20 shrink-0">
            <Compass className="w-5 h-5 stroke-[2.4]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-base tracking-tight text-white">
                RoamReel
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-400/15 text-amber-300 border border-amber-400/25">
                <Sparkles className="w-2.5 h-2.5" />
                Earth Route Video Studio
              </span>
              {isDemoMode && (
                <span className="hidden md:inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium bg-sky-500/15 text-sky-300 border border-sky-400/25">
                  Sample Perak KML Loaded — Upload yours anytime
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 truncate hidden sm:block">
              {compiledRoute.totalDistanceKm.toFixed(1)} km mapped ·{' '}
              {segments.filter((s) => s.visible).length} road parts ·{' '}
              {matchedPlaces.filter((p) => p.visible).length} places · {matchedCount} geo-matched
              moments
            </p>
          </div>
        </div>

        {/* Right Header Actions */}
        <div className="flex items-center gap-2.5">
          {isImporting && (
            <div className="flex items-center gap-1.5 text-xs text-amber-300 mr-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Matching GPS...</span>
            </div>
          )}

          {isRecording ? (
            <div className="flex items-center gap-3 px-3.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/40">
              <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" />
              <span className="text-xs font-semibold text-rose-200 font-mono">
                Recording {Math.round(recordProgress * 100)}%
              </span>
              <button
                type="button"
                onClick={handleCancelRecording}
                className="px-2 py-0.5 rounded bg-rose-500/30 hover:bg-rose-500/50 text-[11px] text-white cursor-pointer"
              >
                Stop
              </button>
            </div>
          ) : (
            <>
              {recordedVideoUrl && (
                <button
                  type="button"
                  onClick={() => setIsShareOpen(true)}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-400/30 text-xs font-semibold transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Ready Video</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleGenerateHackathonDemo}
                title="Generate & download a <1 minute 1080p Hackathon Pitch + Product Demo MP4"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-400/35 text-xs font-semibold transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-300" />
                <span className="hidden sm:inline">Hackathon Demo MP4</span>
              </button>

              <button
                type="button"
                onClick={() => setIsGuideOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-white/10 text-xs font-medium transition cursor-pointer"
              >
                <HelpCircle className="w-4 h-4 text-amber-400" />
                <span className="hidden sm:inline">How to Use</span>
              </button>

              <button
                type="button"
                onClick={() => setIsShareOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/20 transition cursor-pointer"
              >
                <Film className="w-4 h-4" />
                <span>Create & Share Video</span>
                <Share2 className="w-3.5 h-3.5 opacity-75" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Studio Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        <StudioSidebar
          segments={segments}
          places={matchedPlaces}
          mediaList={matchedMedia}
          totalDistanceKm={compiledRoute.totalDistanceKm}
          settings={settings}
          placingMediaId={placingMediaId}
          onUploadJourneyFiles={handleUploadJourneyFiles}
          onUploadMediaFiles={handleUploadMediaFiles}
          onToggleSegment={(id) =>
            setSegments((prev) =>
              prev.map((s) => (s.id === id ? { ...s, visible: !s.visible } : s))
            )
          }
          onMoveSegment={(id, dir) =>
            setSegments((prev) => {
              const idx = prev.findIndex((s) => s.id === id);
              const nextIdx = idx + dir;
              if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
              const copy = [...prev];
              const [item] = copy.splice(idx, 1);
              copy.splice(nextIdx, 0, item);
              return copy;
            })
          }
          onRenameSegment={(id, name) =>
            setSegments((prev) =>
              prev.map((s) => (s.id === id ? { ...s, name } : s))
            )
          }
          onTogglePlace={(id) =>
            setRawPlaces((prev) =>
              prev.map((p) => (p.id === id ? { ...p, visible: !p.visible } : p))
            )
          }
          onRenamePlace={(id, name) =>
            setRawPlaces((prev) =>
              prev.map((p) => (p.id === id ? { ...p, name } : p))
            )
          }
          onFocusLocation={(lat, lng) => {
            setIsPlaying(false);
            stageRef.current?.flyToLocation(lat, lng, 15.2);
          }}
          onJumpToMedia={handleJumpToMedia}
          onUpdateMediaCaption={(id, caption) =>
            setRawMedia((prev) =>
              prev.map((m) => (m.id === id ? { ...m, caption } : m))
            )
          }
          onSelectMediaVisit={(id, passIndex, preferredSegmentId) => {
            setRawMedia((prev) =>
              prev.map((m) =>
                m.id === id
                  ? {
                      ...m,
                      selectedPassIndex: passIndex,
                      preferredSegmentId,
                    }
                  : m
              )
            );
            showToast('Updated when this moment appears along your journey!');
          }}
          onDeleteMedia={(id) =>
            setRawMedia((prev) => prev.filter((m) => m.id !== id))
          }
          onStartMapPinning={(id) => setPlacingMediaId(id)}
          onSnapMediaToPlace={handleSnapMediaToPlace}
          onAutoDistributeUnplaced={handleAutoDistributeUnplaced}
          onUpdateSettings={(patch) =>
            setSettings((prev) => ({ ...prev, ...patch }))
          }
          onResetToDemo={() => {
            const demo = createDemoTrip();
            setIsDemoMode(true);
            setSegments(demo.segments);
            setRawPlaces(demo.places);
            setRawMedia(demo.media);
            setSettings(DEFAULT_SETTINGS);
            setCurrentTime(0);
            setIsPlaying(false);
            window.setTimeout(() => stageRef.current?.fitFullRoute(), 150);
            showToast('Restored Taiping & Air Kuning Demo Trip.');
          }}
          onClearAll={() => {
            setIsDemoMode(false);
            setSegments([]);
            setRawPlaces([]);
            setRawMedia([]);
            setCurrentTime(0);
            setIsPlaying(false);
            setSettings((prev) => ({
              ...prev,
              tripTitle: 'My Road Trip',
              tripSubtitle: 'Upload a KML file & geo-tagged photos to begin',
            }));
            showToast('Cleared workspace — drop your KML, photos & videos!');
          }}
        />

        {/* Right Column: Satellite Cinema Stage + Bottom Tour Scrubber */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 relative">
          <CinemaStage
            ref={stageRef}
            route={compiledRoute}
            segments={segments}
            places={matchedPlaces}
            mediaList={matchedMedia}
            settings={settings}
            frame={frameState}
            isPlaying={isPlaying}
            isRecording={isRecording}
            scrubTick={scrubTick}
            placingMediaId={placingMediaId}
            onMapPlaceMedia={handleMapPlaceMedia}
            onSelectMedia={handleJumpToMedia}
            onUpdateSettings={(patch) =>
              setSettings((prev) => ({ ...prev, ...patch }))
            }
          />

          <TimelineBar
            currentTime={currentTime}
            totalDuration={totalDuration}
            isPlaying={isPlaying}
            isRecording={isRecording}
            playbackRate={playbackRate}
            beats={mediaWindows}
            onTogglePlay={() => {
              if (!isPlaying && currentTime >= totalDuration - 0.08) {
                setCurrentTime(0);
              }
              setIsPlaying((p) => !p);
            }}
            onSeek={(t) => {
              setIsPlaying(false);
              setCurrentTime(t);
              setScrubTick((v) => v + 1);
            }}
            onChangeRate={setPlaybackRate}
            onFitRoute={() => {
              setIsPlaying(false);
              stageRef.current?.fitFullRoute();
            }}
            onJumpStop={handleJumpStop}
          />

          {/* Floating Toast Notification */}
          {toastMessage && (
            <div className="fixed bottom-20 right-6 z-40 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-slate-900/95 border border-amber-400/40 text-xs font-medium text-slate-100 shadow-2xl">
              <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{toastMessage}</span>
              <button
                type="button"
                onClick={() => setToastMessage(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </main>
      </div>

      {/* Share & HD Video Export Modal */}
      <ShareModal
        isOpen={isShareOpen}
        settings={settings}
        exportQuality={exportQuality}
        isRecording={isRecording}
        recordProgress={recordProgress}
        currentFrame={renderFrameInfo.current}
        totalFrames={renderFrameInfo.total}
        waitingForTiles={renderFrameInfo.waitingForTiles}
        recordedVideoUrl={recordedVideoUrl}
        recordedVideoExt={recordedVideoExt}
        recordedVideoBlob={recordedVideoBlob}
        totalDurationSec={totalDuration / playbackRate}
        totalDistanceKm={compiledRoute.totalDistanceKm}
        matchedMediaCount={matchedCount}
        onChangeQuality={setExportQuality}
        onClose={() => setIsShareOpen(false)}
        onStartRecording={handleStartRecording}
        onCancelRecording={handleCancelRecording}
        onExportHtmlStory={handleExportHtmlStory}
        onExportKml={handleExportKml}
      />

      {/* Quick User Guide Modal */}
      <GuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
      />
    </div>
  );
}

export default App;
