import {
  CompiledRoute,
  KmlPlace,
  PlaybackFrameState,
  StudioSettings,
  TimelineBeat,
  TripMedia,
} from '../types';
import { haversineKm, lerpAngle, sampleRouteAtProgress } from './geo';

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function groupIntoClusters(
  placedMedia: TripMedia[],
  enableClustering: boolean,
  clusterDistanceKm: number
): TripMedia[][] {
  if (!enableClustering || clusterDistanceKm <= 0.001) {
    return placedMedia.map((m) => [m]);
  }

  const thresholdKm = Math.max(0.05, clusterDistanceKm);
  const clusters: TripMedia[][] = [];

  for (const m of placedMedia) {
    if (clusters.length === 0) {
      clusters.push([m]);
    } else {
      const currentCluster = clusters[clusters.length - 1];
      const prevMedia = currentCluster[currentCluster.length - 1];
      const distGapKm = Math.abs(
        (m.matchedDistanceKm ?? 0) - (prevMedia.matchedDistanceKm ?? 0)
      );
      if (distGapKm <= thresholdKm) {
        currentCluster.push(m);
      } else {
        clusters.push([m]);
      }
    }
  }

  return clusters;
}

/**
 * Builds the road-trip video storyboard & media windows:
 * - Supports both "Pause at Stops" (pauseAtMedia = true) AND "Show While Moving" (pauseAtMedia = false)
 * - Supports user-configurable Photo Clustering distance (enablePhotoClustering & clusterDistanceKm)
 * - In "Pause at Stops" mode, stays zoomed in across clustered slideshows and zooms out ONLY
 *   when the next photo is further than clusterDistanceKm away.
 */
export function buildTimelineBeats(
  route: CompiledRoute,
  mediaList: TripMedia[],
  settings: StudioSettings
): {
  beats: TimelineBeat[];
  mediaWindows: TimelineBeat[];
  totalDuration: number;
} {
  const beats: TimelineBeat[] = [];
  const mediaWindows: TimelineBeat[] = [];
  let cursor = 0;

  if (settings.showIntroCard) {
    const introDur = 1.8;
    beats.push({
      id: 'beat-intro',
      kind: 'intro',
      startTime: cursor,
      endTime: cursor + introDur,
      startProgress: 0,
      endProgress: 0,
    });
    cursor += introDur;
  }

  const placedMedia = mediaList
    .filter((m) => m.matchedProgress !== undefined)
    .sort((a, b) => (a.matchedProgress ?? 0) - (b.matchedProgress ?? 0));

  const speedKmPerSec = Math.max(0.08, settings.drivingSpeedKmPerSec || 0.45);
  const travelDur = Math.max(2, route.totalDistanceKm / speedKmPerSec);

  const clusters = groupIntoClusters(
    placedMedia,
    settings.enablePhotoClustering ?? true,
    settings.clusterDistanceKm ?? 2.0
  );

  if (placedMedia.length === 0 || route.points.length === 0) {
    beats.push({
      id: 'beat-drive-all',
      kind: 'drive',
      startTime: cursor,
      endTime: cursor + travelDur,
      startProgress: 0,
      endProgress: 1,
    });
    cursor += travelDur;
  } else if (!settings.pauseAtMedia) {
    // =========================================================================
    // MODE B: DISPLAY PHOTOS WHILE MOVING (Continuous vehicle motion 0% -> 100%)
    // =========================================================================
    const driveStart = cursor;
    let driveEnd = cursor + travelDur;

    // Calculate requested slide hold durations
    const rawSlideDurs = placedMedia.map((m) =>
      m.holdSec ??
      (m.type === 'video'
        ? Math.min(6, Math.max(settings.stopHoldSec, m.clipDurationSec ?? 3.5))
        : settings.stopHoldSec)
    );
    const totalRequestedHold = rawSlideDurs.reduce((a, b) => a + b, 0);

    // Scale per-slide hold gently only if high driving speed makes total drive shorter than total photo holds
    const holdScale =
      totalRequestedHold > travelDur * 0.92
        ? Math.max(0.35, (travelDur * 0.92) / totalRequestedHold)
        : 1;

    let windowCursor = driveStart;

    for (let cIdx = 0; cIdx < clusters.length; cIdx++) {
      const cluster = clusters[cIdx];
      const anchorProg = cluster[0].matchedProgress ?? 0;
      const idealStart = driveStart + anchorProg * travelDur - 0.25;
      let slideStart = Math.max(driveStart, Math.max(windowCursor, idealStart));

      for (let sIdx = 0; sIdx < cluster.length; sIdx++) {
        const m = cluster[sIdx];
        const baseDur =
          m.holdSec ??
          (m.type === 'video'
            ? Math.min(6, Math.max(settings.stopHoldSec, m.clipDurationSec ?? 3.5))
            : settings.stopHoldSec);
        const dur = Math.max(1.1, baseDur * holdScale);
        const slideEnd = slideStart + dur;

        mediaWindows.push({
          id: `moving-stop-${m.id}`,
          kind: 'stop',
          startTime: slideStart,
          endTime: slideEnd,
          startProgress: m.matchedProgress ?? anchorProg,
          endProgress: m.matchedProgress ?? anchorProg,
          media: m,
          slideIndex: sIdx,
          slideCount: cluster.length,
          isFirstInCluster: sIdx === 0,
          isLastInCluster: sIdx === cluster.length - 1,
        });

        slideStart = slideEnd;
      }
      windowCursor = slideStart + 0.15;
    }

    // Ensure drive finishes cleanly at or after the final moving slide
    if (windowCursor > driveEnd) {
      driveEnd = windowCursor;
    }

    beats.push({
      id: 'beat-drive-moving',
      kind: 'drive',
      startTime: driveStart,
      endTime: driveEnd,
      startProgress: 0,
      endProgress: 1,
    });
    cursor = driveEnd;
  } else {
    // =========================================================================
    // MODE A: PAUSE AT STOPS (Zooms in on stops; stays zoomed across clusters)
    // =========================================================================
    let lastProg = 0;

    for (let cIdx = 0; cIdx < clusters.length; cIdx++) {
      const cluster = clusters[cIdx];
      const firstMedia = cluster[0];
      const firstProg = Math.max(lastProg, Math.min(1, firstMedia.matchedProgress ?? 0));
      const driveDeltaProg = firstProg - lastProg;

      if (driveDeltaProg > 0.0005) {
        const segDriveDur = Math.max(0.6, driveDeltaProg * travelDur);
        beats.push({
          id: `beat-drive-cluster-${cIdx}`,
          kind: 'drive',
          startTime: cursor,
          endTime: cursor + segDriveDur,
          startProgress: lastProg,
          endProgress: firstProg,
        });
        cursor += segDriveDur;
        lastProg = firstProg;
      }

      for (let sIdx = 0; sIdx < cluster.length; sIdx++) {
        const m = cluster[sIdx];
        const slideProg = Math.max(lastProg, Math.min(1, m.matchedProgress ?? 0));
        const intraDeltaKm = (slideProg - lastProg) * route.totalDistanceKm;

        if (sIdx > 0 && intraDeltaKm > 0.03) {
          const glideDur = Math.min(
            1.6,
            Math.max(0.55, intraDeltaKm / Math.max(0.4, speedKmPerSec))
          );
          beats.push({
            id: `beat-glide-${cIdx}-${sIdx}`,
            kind: 'cluster-glide',
            startTime: cursor,
            endTime: cursor + glideDur,
            startProgress: lastProg,
            endProgress: slideProg,
            media: m,
            slideIndex: sIdx,
            slideCount: cluster.length,
          });
          cursor += glideDur;
        }

        const holdDur =
          m.holdSec ??
          (m.type === 'video'
            ? Math.min(6, Math.max(settings.stopHoldSec, m.clipDurationSec ?? 3.5))
            : settings.stopHoldSec);

        if (holdDur > 0.1) {
          const stopBeat: TimelineBeat = {
            id: `beat-stop-${m.id}`,
            kind: 'stop',
            startTime: cursor,
            endTime: cursor + holdDur,
            startProgress: slideProg,
            endProgress: slideProg,
            media: m,
            slideIndex: sIdx,
            slideCount: cluster.length,
            isFirstInCluster: sIdx === 0,
            isLastInCluster: sIdx === cluster.length - 1,
          };
          beats.push(stopBeat);
          mediaWindows.push(stopBeat);
          cursor += holdDur;
        }

        lastProg = slideProg;
      }
    }

    if (lastProg < 1) {
      const remDur = Math.max(0.6, (1 - lastProg) * travelDur);
      beats.push({
        id: 'beat-drive-final',
        kind: 'drive',
        startTime: cursor,
        endTime: cursor + remDur,
        startProgress: lastProg,
        endProgress: 1,
      });
      cursor += remDur;
    }
  }

  const outroDur = 1.6;
  beats.push({
    id: 'beat-outro',
    kind: 'outro',
    startTime: cursor,
    endTime: cursor + outroDur,
    startProgress: 1,
    endProgress: 1,
  });
  cursor += outroDur;

  return { beats, mediaWindows, totalDuration: cursor };
}

export function evaluateTimeline(
  beats: TimelineBeat[],
  mediaWindows: TimelineBeat[],
  totalDuration: number,
  route: CompiledRoute,
  places: KmlPlace[],
  settings: StudioSettings,
  rawTime: number
): PlaybackFrameState {
  const currentTime = Math.max(0, Math.min(totalDuration, rawTime));
  let routeProgress = 0;
  let activeMedia: TripMedia | null = null;
  let mediaCardProgress = 0;
  let cameraZoomFactor = 0;
  let slideIndex = 0;
  let slideCount = 1;
  let isFirstInCluster = true;
  let isLastInCluster = true;
  let introProgress = 0;
  let outroProgress = 0;

  const activeBeat =
    beats.find((b) => currentTime >= b.startTime && currentTime <= b.endTime) ||
    beats[beats.length - 1];

  if (activeBeat) {
    const span = Math.max(0.0001, activeBeat.endTime - activeBeat.startTime);
    const localT = Math.max(0, Math.min(1, (currentTime - activeBeat.startTime) / span));

    if (activeBeat.kind === 'intro') {
      introProgress = localT;
      routeProgress = 0;
      cameraZoomFactor = 0;
    } else if (activeBeat.kind === 'outro') {
      outroProgress = localT;
      routeProgress = 1;
      cameraZoomFactor = 0;
    } else if (activeBeat.kind === 'cluster-glide') {
      const eased = easeInOutCubic(localT);
      routeProgress =
        activeBeat.startProgress +
        (activeBeat.endProgress - activeBeat.startProgress) * eased;
      cameraZoomFactor = 1;
      activeMedia = null;
      slideIndex = activeBeat.slideIndex ?? 0;
      slideCount = activeBeat.slideCount ?? 1;
    } else if (activeBeat.kind === 'stop') {
      routeProgress = activeBeat.startProgress;
      activeMedia = activeBeat.media ?? null;
      mediaCardProgress = localT;
      slideIndex = activeBeat.slideIndex ?? 0;
      slideCount = activeBeat.slideCount ?? 1;
      isFirstInCluster = activeBeat.isFirstInCluster ?? true;
      isLastInCluster = activeBeat.isLastInCluster ?? true;

      if (localT < 0.22 && isFirstInCluster) {
        cameraZoomFactor = Math.sin((localT / 0.22) * (Math.PI / 2));
      } else if (localT > 0.8 && isLastInCluster) {
        cameraZoomFactor = Math.cos(((localT - 0.8) / 0.2) * (Math.PI / 2));
      } else {
        cameraZoomFactor = 1;
      }
    } else {
      // 'drive' beat (either highway leg between stops, OR continuous drive in Show While Moving mode)
      const eased = settings.pauseAtMedia
        ? localT * 0.35 + easeInOutCubic(localT) * 0.65
        : localT;
      routeProgress =
        activeBeat.startProgress +
        (activeBeat.endProgress - activeBeat.startProgress) * eased;
      cameraZoomFactor = 0;
    }
  }

  // In "Show While Moving" mode, evaluate active photo/slideshow window while vehicle keeps moving!
  if (!settings.pauseAtMedia && introProgress === 0 && outroProgress === 0) {
    const activeWin = mediaWindows.find(
      (w) => currentTime >= w.startTime && currentTime <= w.endTime
    );
    if (activeWin && activeWin.media) {
      const winSpan = Math.max(0.0001, activeWin.endTime - activeWin.startTime);
      activeMedia = activeWin.media;
      mediaCardProgress = Math.max(
        0,
        Math.min(1, (currentTime - activeWin.startTime) / winSpan)
      );
      slideIndex = activeWin.slideIndex ?? 0;
      slideCount = activeWin.slideCount ?? 1;
      isFirstInCluster = activeWin.isFirstInCluster ?? true;
      isLastInCluster = activeWin.isLastInCluster ?? true;
    }
  }

  const currentPoint = sampleRouteAtProgress(route, routeProgress);

  let smoothedBearing = currentPoint?.bearing ?? 0;
  if (route.points.length > 2) {
    const behind = sampleRouteAtProgress(route, Math.max(0, routeProgress - 0.015));
    const ahead = sampleRouteAtProgress(route, Math.min(1, routeProgress + 0.02));
    if (behind && ahead) {
      smoothedBearing = lerpAngle(behind.bearing, ahead.bearing, 0.55);
    }
  }

  let nearbyPlace: KmlPlace | null = null;
  if (currentPoint && settings.showPlaces) {
    let bestKm = 0.48;
    for (const pl of places) {
      if (!pl.visible) continue;
      const d = haversineKm(currentPoint.lat, currentPoint.lng, pl.lat, pl.lng);
      if (d < bestKm) {
        bestKm = d;
        nearbyPlace = pl;
      }
    }
  }

  return {
    currentTime,
    totalDuration,
    routeProgress,
    currentPoint,
    smoothedBearing,
    activeMedia,
    mediaCardProgress,
    cameraZoomFactor,
    slideIndex,
    slideCount,
    isFirstInCluster,
    isLastInCluster,
    introProgress,
    outroProgress,
    nearbyPlace,
  };
}
