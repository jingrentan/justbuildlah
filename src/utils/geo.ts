import {
  CompiledRoute,
  CompiledRoutePoint,
  KmlPlace,
  LatLngElev,
  RouteMatchCandidate,
  RouteSegment,
  TripMedia,
} from '../types';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const EARTH_RADIUS_KM = 6371;

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLng = (lng2 - lng1) * DEG_TO_RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * DEG_TO_RAD) *
      Math.cos(lat2 * DEG_TO_RAD) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function bearingBetween(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const phi1 = lat1 * DEG_TO_RAD;
  const phi2 = lat2 * DEG_TO_RAD;
  const dLambda = (lng2 - lng1) * DEG_TO_RAD;
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const theta = Math.atan2(y, x);
  return (theta * RAD_TO_DEG + 360) % 360;
}

export function lerpAngle(a: number, b: number, t: number): number {
  const diff = ((((b - a) % 360) + 540) % 360) - 180;
  return (a + diff * t + 360) % 360;
}

export function segmentDistanceKm(points: LatLngElev[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineKm(
      points[i - 1].lat,
      points[i - 1].lng,
      points[i].lat,
      points[i].lng
    );
  }
  return total;
}

/**
 * Compiles all visible RouteSegments into a single continuous journey timeline
 * with dense interpolation points for buttery-smooth 60fps animation & camera bearing.
 */
export function compileRoute(segments: RouteSegment[]): CompiledRoute {
  const visibleSegments = segments.filter((s) => s.visible && s.points.length >= 2);
  if (visibleSegments.length === 0) {
    return {
      points: [],
      totalDistanceKm: 0,
      minElev: 0,
      maxElev: 100,
      bounds: [
        [100.7, 4.75],
        [100.8, 4.88],
      ],
    };
  }

  const raw: CompiledRoutePoint[] = [];
  let cumDistKm = 0;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minElev = Infinity;
  let maxElev = -Infinity;

  for (const seg of visibleSegments) {
    for (let i = 0; i < seg.points.length; i++) {
      const pt = seg.points[i];
      if (raw.length > 0) {
        const prev = raw[raw.length - 1];
        const stepKm = haversineKm(prev.lat, prev.lng, pt.lat, pt.lng);
        // Subdivide long straight segments so progress interpolation & 3D flyover remain ultra-smooth
        const maxStepKm = 0.08; // 80 meters
        if (stepKm > maxStepKm && i > 0) {
          const subdivisions = Math.min(40, Math.ceil(stepKm / maxStepKm));
          for (let s = 1; s < subdivisions; s++) {
            const frac = s / subdivisions;
            const subLat = prev.lat + (pt.lat - prev.lat) * frac;
            const subLng = prev.lng + (pt.lng - prev.lng) * frac;
            const subElev =
              prev.elev !== undefined && pt.elev !== undefined
                ? prev.elev + (pt.elev - prev.elev) * frac
                : pt.elev ?? prev.elev ?? 25;
            const d = haversineKm(
              raw[raw.length - 1].lat,
              raw[raw.length - 1].lng,
              subLat,
              subLng
            );
            cumDistKm += d;
            raw.push({
              lat: subLat,
              lng: subLng,
              elev: subElev,
              cumDistKm,
              progress: 0,
              bearing: bearingBetween(
                raw[raw.length - 1].lat,
                raw[raw.length - 1].lng,
                subLat,
                subLng
              ),
              segmentId: seg.id,
              segmentName: seg.name,
              segmentColor: seg.color,
            });
          }
        }
        const d = haversineKm(
          raw[raw.length - 1].lat,
          raw[raw.length - 1].lng,
          pt.lat,
          pt.lng
        );
        if (d < 0.0005 && i > 0) continue; // skip duplicate consecutive vertex
        cumDistKm += d;
      }

      const elev = pt.elev ?? 26;
      minLat = Math.min(minLat, pt.lat);
      maxLat = Math.max(maxLat, pt.lat);
      minLng = Math.min(minLng, pt.lng);
      maxLng = Math.max(maxLng, pt.lng);
      minElev = Math.min(minElev, elev);
      maxElev = Math.max(maxElev, elev);

      const prevPt = raw[raw.length - 1];
      const bearing = prevPt
        ? bearingBetween(prevPt.lat, prevPt.lng, pt.lat, pt.lng)
        : seg.points.length > 1
        ? bearingBetween(pt.lat, pt.lng, seg.points[1].lat, seg.points[1].lng)
        : 0;

      raw.push({
        lat: pt.lat,
        lng: pt.lng,
        elev,
        timestamp: pt.timestamp,
        cumDistKm,
        progress: 0,
        bearing,
        segmentId: seg.id,
        segmentName: seg.name,
        segmentColor: seg.color,
      });
    }
  }

  const totalDistanceKm = Math.max(cumDistKm, 0.001);
  for (let i = 0; i < raw.length; i++) {
    raw[i].progress = raw[i].cumDistKm / totalDistanceKm;
  }

  // Compute look-ahead smoothed bearings so camera doesn't jitter on tiny road kinks
  const lookAheadWindow = Math.max(2, Math.min(12, Math.floor(raw.length / 25)));
  for (let i = 0; i < raw.length; i++) {
    const targetIdx = Math.min(raw.length - 1, i + lookAheadWindow);
    if (targetIdx > i) {
      raw[i].bearing = bearingBetween(
        raw[i].lat,
        raw[i].lng,
        raw[targetIdx].lat,
        raw[targetIdx].lng
      );
    } else if (i > 0) {
      raw[i].bearing = raw[i - 1].bearing;
    }
  }

  return {
    points: raw,
    totalDistanceKm,
    minElev: Number.isFinite(minElev) ? minElev : 0,
    maxElev: Number.isFinite(maxElev) ? Math.max(minElev + 10, maxElev) : 100,
    bounds: [
      [minLng, minLat],
      [maxLng, maxLat],
    ],
  };
}

/**
 * Samples the exact interpolated position, elevation, and smooth bearing at progress [0..1].
 */
export function sampleRouteAtProgress(
  route: CompiledRoute,
  progress: number
): CompiledRoutePoint | null {
  const pts = route.points;
  if (pts.length === 0) return null;
  const clamped = Math.max(0, Math.min(1, progress));
  if (clamped <= 0) return pts[0];
  if (clamped >= 1) return pts[pts.length - 1];

  // Binary search on progress
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].progress <= clamped) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const a = pts[lo];
  const b = pts[hi];
  const span = b.progress - a.progress;
  const t = span > 1e-9 ? (clamped - a.progress) / span : 0;

  return {
    lat: a.lat + (b.lat - a.lat) * t,
    lng: a.lng + (b.lng - a.lng) * t,
    elev:
      a.elev !== undefined && b.elev !== undefined
        ? a.elev + (b.elev - a.elev) * t
        : a.elev ?? b.elev,
    cumDistKm: a.cumDistKm + (b.cumDistKm - a.cumDistKm) * t,
    progress: clamped,
    bearing: lerpAngle(a.bearing, b.bearing, t),
    segmentId: t < 0.5 ? a.segmentId : b.segmentId,
    segmentName: t < 0.5 ? a.segmentName : b.segmentName,
    segmentColor: t < 0.5 ? a.segmentColor : b.segmentColor,
  };
}

/**
 * Projects a coordinate onto the route (optionally constrained to a single RouteSegment).
 */
export function projectPointOntoRoute(
  route: CompiledRoute,
  lat: number,
  lng: number,
  onlySegmentId?: string
): {
  progress: number;
  distanceKm: number;
  offsetMeters: number;
  snappedLat: number;
  snappedLng: number;
  segmentId: string;
  segmentName: string;
} | null {
  const pts = route.points;
  if (pts.length === 0) return null;

  let bestDistKm = Infinity;
  let bestProgress = 0;
  let bestCumKm = 0;
  let bestLat = pts[0].lat;
  let bestLng = pts[0].lng;
  let bestSegId = pts[0].segmentId;
  let bestSegName = pts[0].segmentName;
  let found = false;

  const cosLat = Math.cos(lat * DEG_TO_RAD);

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (onlySegmentId && a.segmentId !== onlySegmentId && b.segmentId !== onlySegmentId) {
      continue;
    }

    const ax = (a.lng - lng) * cosLat;
    const ay = a.lat - lat;
    const bx = (b.lng - lng) * cosLat;
    const by = b.lat - lat;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 1e-14) {
      t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
    }

    const projLat = a.lat + (b.lat - a.lat) * t;
    const projLng = a.lng + (b.lng - a.lng) * t;
    const dKm = haversineKm(lat, lng, projLat, projLng);

    if (dKm < bestDistKm) {
      found = true;
      bestDistKm = dKm;
      bestLat = projLat;
      bestLng = projLng;
      bestCumKm = a.cumDistKm + (b.cumDistKm - a.cumDistKm) * t;
      bestProgress = a.progress + (b.progress - a.progress) * t;
      bestSegId = t < 0.5 ? a.segmentId : b.segmentId;
      bestSegName = t < 0.5 ? a.segmentName : b.segmentName;
    }
  }

  if (!found) return null;

  return {
    progress: bestProgress,
    distanceKm: bestCumKm,
    offsetMeters: Math.round(bestDistKm * 1000),
    snappedLat: bestLat,
    snappedLng: bestLng,
    segmentId: bestSegId,
    segmentName: bestSegName,
  };
}

/**
 * Detects ALL distinct route passes near (lat, lng) — e.g. when the user drives past
 * a town at the start of their trip AND returns to the same location at the end of their trip.
 */
export function findRoutePassCandidates(
  route: CompiledRoute,
  lat: number,
  lng: number
): RouteMatchCandidate[] {
  const pts = route.points;
  if (pts.length < 2) return [];

  const cosLat = Math.cos(lat * DEG_TO_RAD);
  interface StepSample {
    distKm: number;
    progress: number;
    cumKm: number;
    projLat: number;
    projLng: number;
    segmentId: string;
    segmentName: string;
  }

  const samples: StepSample[] = [];
  let globalMinKm = Infinity;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];

    const ax = (a.lng - lng) * cosLat;
    const ay = a.lat - lat;
    const bx = (b.lng - lng) * cosLat;
    const by = b.lat - lat;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 1e-14) {
      t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
    }

    const projLat = a.lat + (b.lat - a.lat) * t;
    const projLng = a.lng + (b.lng - a.lng) * t;
    const distKm = haversineKm(lat, lng, projLat, projLng);
    if (distKm < globalMinKm) globalMinKm = distKm;

    samples.push({
      distKm,
      progress: a.progress + (b.progress - a.progress) * t,
      cumKm: a.cumDistKm + (b.cumDistKm - a.cumDistKm) * t,
      projLat,
      projLng,
      segmentId: t < 0.5 ? a.segmentId : b.segmentId,
      segmentName: t < 0.5 ? a.segmentName : b.segmentName,
    });
  }

  // Proximity window for revisiting a location (at least 450m, or proportional to closest pass)
  const visitRadiusKm = Math.max(0.45, globalMinKm * 2.4 + 0.25);
  const minSeparationAlongRouteKm = 0.65; // Must drive >= 650m away to count as a distinct return visit

  const rawWindows: StepSample[] = [];
  let currentBest: StepSample | null = null;
  let lastAcceptedCumKm = -Infinity;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s.distKm <= visitRadiusKm) {
      if (!currentBest) {
        currentBest = s;
      } else if (s.cumKm - currentBest.cumKm > minSeparationAlongRouteKm) {
        // Discontinuous jump in cumKm while inside radius
        rawWindows.push(currentBest);
        lastAcceptedCumKm = currentBest.cumKm;
        currentBest = s;
      } else if (s.distKm < currentBest.distKm) {
        currentBest = s;
      }
    } else if (currentBest) {
      if (currentBest.cumKm - lastAcceptedCumKm >= minSeparationAlongRouteKm) {
        rawWindows.push(currentBest);
        lastAcceptedCumKm = currentBest.cumKm;
      } else if (
        rawWindows.length > 0 &&
        currentBest.distKm < rawWindows[rawWindows.length - 1].distKm
      ) {
        rawWindows[rawWindows.length - 1] = currentBest;
        lastAcceptedCumKm = currentBest.cumKm;
      }
      currentBest = null;
    }
  }

  if (currentBest) {
    if (currentBest.cumKm - lastAcceptedCumKm >= minSeparationAlongRouteKm) {
      rawWindows.push(currentBest);
    } else if (
      rawWindows.length > 0 &&
      currentBest.distKm < rawWindows[rawWindows.length - 1].distKm
    ) {
      rawWindows[rawWindows.length - 1] = currentBest;
    }
  }

  if (rawWindows.length === 0 && samples.length > 0) {
    const best = samples.reduce((acc, s) => (s.distKm < acc.distKm ? s : acc), samples[0]);
    rawWindows.push(best);
  }

  return rawWindows.map((w, idx) => ({
    passIndex: idx,
    progress: w.progress,
    distanceKm: w.cumKm,
    offsetMeters: Math.round(w.distKm * 1000),
    segmentId: w.segmentId,
    segmentName: w.segmentName,
    snappedLat: w.projLat,
    snappedLng: w.projLng,
  }));
}

/**
 * Matches all geotagged media & places onto the compiled KML route.
 * Uses chronological sequence-aware dynamic programming when a location is visited
 * multiple times (e.g., passing a spot early in the trip vs returning at the end of the trip),
 * while honoring any explicit user Visit / Route Part override.
 */
export function matchMediaAndPlaces(
  route: CompiledRoute,
  mediaList: TripMedia[],
  places: KmlPlace[]
): { matchedMedia: TripMedia[]; matchedPlaces: KmlPlace[] } {
  if (route.points.length === 0) {
    return {
      matchedMedia: mediaList.map((m) => ({
        ...m,
        routeCandidates: undefined,
        matchedProgress: undefined,
        matchedDistanceKm: undefined,
        offsetMeters: undefined,
        matchedSegmentId: undefined,
        matchedSegmentName: undefined,
      })),
      matchedPlaces: places,
    };
  }

  // Step 1: Compute multi-visit candidates for each media item
  const withCandidates = mediaList.map((m, origIdx) => {
    if (m.lat === undefined || m.lng === undefined) {
      return {
        media: {
          ...m,
          routeCandidates: undefined,
          matchedProgress: undefined,
          matchedDistanceKm: undefined,
          offsetMeters: undefined,
          matchedSegmentId: undefined,
          matchedSegmentName: undefined,
        },
        origIdx,
        candidates: [] as RouteMatchCandidate[],
      };
    }

    // If user manually assigned this photo to a specific Route Part (e.g. "part 4" at end of trip)
    if (m.preferredSegmentId) {
      const segProj = projectPointOntoRoute(route, m.lat, m.lng, m.preferredSegmentId);
      const allCands = findRoutePassCandidates(route, m.lat, m.lng);
      if (segProj) {
        const forcedCand: RouteMatchCandidate = {
          passIndex: 0,
          progress: segProj.progress,
          distanceKm: segProj.distanceKm,
          offsetMeters: segProj.offsetMeters,
          segmentId: segProj.segmentId,
          segmentName: segProj.segmentName,
          snappedLat: segProj.snappedLat,
          snappedLng: segProj.snappedLng,
        };
        return {
          media: { ...m, routeCandidates: allCands },
          origIdx,
          candidates: [forcedCand],
        };
      }
    }

    const allCands = findRoutePassCandidates(route, m.lat, m.lng);

    // If user explicitly picked a specific Visit pass (e.g. Visit 2 instead of Visit 1)
    if (
      m.selectedPassIndex !== undefined &&
      allCands[m.selectedPassIndex] !== undefined
    ) {
      return {
        media: { ...m, routeCandidates: allCands },
        origIdx,
        candidates: [allCands[m.selectedPassIndex]],
      };
    }

    return {
      media: { ...m, routeCandidates: allCands },
      origIdx,
      candidates: allCands,
    };
  });

  // Step 2: Sort geotagged items chronologically (by EXIF timestamp, then sequenceOrder/filename)
  // so photos taken late in the journey automatically prefer later route visits!
  const geoItems = withCandidates
    .filter((item) => item.candidates.length > 0)
    .sort((a, b) => {
      const ta = a.media.timestamp;
      const tb = b.media.timestamp;
      if (ta !== undefined && tb !== undefined && ta !== tb) {
        return ta - tb;
      }
      const sa = a.media.sequenceOrder ?? a.origIdx;
      const sb = b.media.sequenceOrder ?? b.origIdx;
      if (sa !== sb) return sa - sb;
      return a.media.name.localeCompare(b.media.name, undefined, { numeric: true });
    });

  // Dynamic Programming (Viterbi) across chronologically ordered media
  const chosenByMediaId = new Map<string, RouteMatchCandidate>();
  if (geoItems.length > 0) {
    const dp: number[][] = [];
    const backptr: number[][] = [];

    for (let i = 0; i < geoItems.length; i++) {
      const cands = geoItems[i].candidates;
      dp[i] = new Array(cands.length).fill(Infinity);
      backptr[i] = new Array(cands.length).fill(0);

      for (let c = 0; c < cands.length; c++) {
        const cand = cands[c];
        // Mild spatial penalty (km offset) so much closer passes win when chronology agrees
        const spatialCost = (cand.offsetMeters / 1000) * 0.4;

        if (i === 0) {
          dp[i][c] = spatialCost + cand.progress * 0.15;
        } else {
          const prevCands = geoItems[i - 1].candidates;
          for (let pc = 0; pc < prevCands.length; pc++) {
            const prevProg = prevCands[pc].progress;
            const delta = cand.progress - prevProg;
            // Forward or same-stop progression is natural; backward jump incurs strong penalty
            const transitionCost =
              delta >= -0.015
                ? Math.max(0, delta) * 0.05
                : Math.abs(delta) * 8.5 + 1.5;

            const total = dp[i - 1][pc] + transitionCost + spatialCost;
            if (total < dp[i][c]) {
              dp[i][c] = total;
              backptr[i][c] = pc;
            }
          }
        }
      }
    }

    // Backtrack optimal chronological pass assignment
    let lastIdx = geoItems.length - 1;
    let bestC = 0;
    for (let c = 1; c < dp[lastIdx].length; c++) {
      if (dp[lastIdx][c] < dp[lastIdx][bestC]) bestC = c;
    }

    for (let i = lastIdx; i >= 0; i--) {
      chosenByMediaId.set(geoItems[i].media.id, geoItems[i].candidates[bestC]);
      bestC = backptr[i][bestC];
    }
  }

  const matchedMedia: TripMedia[] = withCandidates.map((item) => {
    const chosen = chosenByMediaId.get(item.media.id);
    if (!chosen) return item.media;
    return {
      ...item.media,
      matchedProgress: chosen.progress,
      matchedDistanceKm: chosen.distanceKm,
      offsetMeters: chosen.offsetMeters,
      matchedSegmentId: chosen.segmentId,
      matchedSegmentName: chosen.segmentName,
    };
  });

  // Sort matched media along the journey (0% -> 100%), keeping unplaced at the end
  matchedMedia.sort((a, b) => {
    if (a.matchedProgress === undefined && b.matchedProgress === undefined) return 0;
    if (a.matchedProgress === undefined) return 1;
    if (b.matchedProgress === undefined) return -1;
    if (Math.abs(a.matchedProgress - b.matchedProgress) > 1e-6) {
      return a.matchedProgress - b.matchedProgress;
    }
    return (a.timestamp ?? 0) - (b.timestamp ?? 0);
  });

  const matchedPlaces = places.map((p) => {
    const proj = projectPointOntoRoute(route, p.lat, p.lng);
    if (!proj) return p;
    return {
      ...p,
      matchedProgress: proj.progress,
      matchedDistanceKm: proj.distanceKm,
      offsetMeters: proj.offsetMeters,
    };
  });

  return { matchedMedia, matchedPlaces };
}

/**
 * Formats coordinates in classic Google Earth DMS style: 4°47'31.06"N 100°43'58.18"E
 */
export function formatGoogleEarthDMS(lat: number, lng: number): string {
  const toDMS = (val: number, pos: string, neg: string) => {
    const dir = val >= 0 ? pos : neg;
    const abs = Math.abs(val);
    const deg = Math.floor(abs);
    const minFull = (abs - deg) * 60;
    const min = Math.floor(minFull);
    const sec = ((minFull - min) * 60).toFixed(2).padStart(5, '0');
    return `${deg}°${String(min).padStart(2, '0')}'${sec}" ${dir}`;
  };
  return `${toDMS(lat, 'N', 'S')}   ${toDMS(lng, 'E', 'W')}`;
}
