import type maplibregl from 'maplibre-gl';
import {
  CompiledRoute,
  KmlPlace,
  PlaybackFrameState,
  StudioSettings,
  TripMedia,
} from '../types';
import { formatGoogleEarthDMS } from './geo';
import { drawKmlPlaceIcon } from './kmlIcons';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawFullUncroppedSource(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number,
  radius: number
) {
  if (srcW <= 0 || srcH <= 0) return;
  ctx.save();
  roundRectPath(ctx, dstX, dstY, dstW, dstH, radius);
  ctx.clip();
  ctx.drawImage(source, 0, 0, srcW, srcH, dstX, dstY, dstW, dstH);
  ctx.restore();
}

function drawCoverSource(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number,
  radius: number
) {
  if (srcW <= 0 || srcH <= 0) return;
  ctx.save();
  roundRectPath(ctx, dstX, dstY, dstW, dstH, radius);
  ctx.clip();

  const srcRatio = srcW / srcH;
  const dstRatio = dstW / dstH;
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (srcRatio > dstRatio) {
    sw = srcH * dstRatio;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / dstRatio;
    sy = (srcH - sh) / 2;
  }

  ctx.drawImage(source, sx, sy, sw, sh, dstX, dstY, dstW, dstH);
  ctx.restore();
}

function categoryBadgeColor(cat?: KmlPlace['category']): string {
  switch (cat) {
    case 'food':
      return '#f97316';
    case 'viewpoint':
      return '#10b981';
    case 'stay':
      return '#ec4899';
    case 'toll':
      return '#3b82f6';
    case 'town':
      return '#eab308';
    default:
      return '#38bdf8';
  }
}

export interface MediaDrawableCache {
  images: Map<string, HTMLImageElement>;
  videos: Map<string, HTMLVideoElement>;
  placeIcons: Map<string, HTMLImageElement>;
}

/**
 * Renders the crisp 2D cinema HUD (Place labels, Photo/Video map thumbnails,
 * animated Traveler vehicle, active Photo/Video spotlight card, Chapter pill,
 * Google Earth Telemetry bar, Elevation sparkline, and Intro/Outro title cards)
 * directly onto a canvas so Live Preview and Exported Video match 100%.
 */
export function renderCinemaHud(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  map: maplibregl.Map,
  route: CompiledRoute,
  places: KmlPlace[],
  mediaList: TripMedia[],
  settings: StudioSettings,
  frame: PlaybackFrameState,
  cache: MediaDrawableCache,
  clearBeforeDraw = true
) {
  if (clearBeforeDraw) {
    ctx.clearRect(0, 0, width, height);
  }

  const scale = Math.max(0.72, Math.min(1.35, Math.min(width, height) / 720));

  // 1. Subtle cinematic edge vignette so text & labels pop cleanly
  const edgeGrad = ctx.createLinearGradient(0, 0, 0, height);
  edgeGrad.addColorStop(0, 'rgba(2, 6, 23, 0.42)');
  edgeGrad.addColorStop(0.14, 'rgba(2, 6, 23, 0)');
  edgeGrad.addColorStop(0.84, 'rgba(2, 6, 23, 0)');
  edgeGrad.addColorStop(1, 'rgba(2, 6, 23, 0.65)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Render KML Place Pins & Exact Names (retaining KML icons & names)
  if (settings.showPlaces) {
    const placedBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    for (const pl of places) {
      if (!pl.visible) continue;
      const pt = map.project([pl.lng, pl.lat]);
      if (pt.x < -60 || pt.x > width + 60 || pt.y < -40 || pt.y > height + 40) {
        continue;
      }

      const isNearby = frame.nearbyPlace?.id === pl.id;
      const baseIconScale = Math.max(0.75, Math.min(1.4, pl.iconScale ?? 1));
      const iconSize = (isNearby ? 26 : 21) * scale * baseIconScale;
      const customIconImg = cache.placeIcons.get(pl.id) ?? null;

      drawKmlPlaceIcon(ctx, pt.x, pt.y, iconSize, pl, customIconImg, isNearby);

      // Retain exact KML <name>; skip label box only if KML <name> was intentionally blank
      if (pl.name && pl.name.trim().length > 0) {
        ctx.save();
        ctx.font = `${isNearby ? 600 : 500} ${Math.round(11.5 * scale)}px Inter, system-ui, sans-serif`;
        const textW = ctx.measureText(pl.name).width;
        const boxW = textW + 14 * scale;
        const boxH = 20 * scale;
        const bx = pt.x + iconSize * 0.52 + 4 * scale;
        const by = pt.y - iconSize * 0.55 - boxH / 2;

        const overlaps =
          !isNearby &&
          map.getZoom() < 14.8 &&
          placedBoxes.some(
            (b) => !(bx + boxW < b.x1 || bx > b.x2 || by + boxH < b.y1 || by > b.y2)
          );

        if (!overlaps) {
          placedBoxes.push({ x1: bx, y1: by, x2: bx + boxW, y2: by + boxH });
          roundRectPath(ctx, bx, by, boxW, boxH, 6 * scale);
          ctx.fillStyle = isNearby
            ? 'rgba(15, 23, 42, 0.92)'
            : 'rgba(15, 23, 42, 0.76)';
          ctx.fill();
          ctx.lineWidth = 1 * scale;
          ctx.strokeStyle = isNearby
            ? 'rgba(251, 191, 36, 0.85)'
            : 'rgba(255, 255, 255, 0.22)';
          ctx.stroke();

          ctx.fillStyle = isNearby ? '#fde68a' : '#f8fafc';
          ctx.textBaseline = 'middle';
          ctx.fillText(pl.name, bx + 7 * scale, by + boxH / 2 + 0.5);
        }
        ctx.restore();
      }
    }
  }

  // 3. Render Matched Photo/Video Map Thumbnail Pins along the route
  for (const m of mediaList) {
    if (m.lat === undefined || m.lng === undefined) continue;
    const pt = map.project([m.lng, m.lat]);
    if (pt.x < -50 || pt.x > width + 50 || pt.y < -50 || pt.y > height + 50) continue;

    const reached =
      m.matchedProgress !== undefined && frame.routeProgress >= m.matchedProgress - 0.008;
    const isActive = frame.activeMedia?.id === m.id;
    const thumbSize = (isActive ? 40 : reached ? 32 : 26) * scale;

    ctx.save();
    // Drop shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 10 * scale;
    ctx.shadowOffsetY = 3 * scale;

    // Pointer triangle underneath pin
    ctx.fillStyle = isActive ? '#fbbf24' : reached ? '#ffffff' : 'rgba(226,232,240,0.85)';
    ctx.beginPath();
    ctx.moveTo(pt.x - 5 * scale, pt.y - 4 * scale);
    ctx.lineTo(pt.x + 5 * scale, pt.y - 4 * scale);
    ctx.lineTo(pt.x, pt.y + 4 * scale);
    ctx.closePath();
    ctx.fill();

    const rx = pt.x - thumbSize / 2;
    const ry = pt.y - thumbSize - 3 * scale;
    roundRectPath(ctx, rx - 2 * scale, ry - 2 * scale, thumbSize + 4 * scale, thumbSize + 4 * scale, 8 * scale);
    ctx.fillStyle = isActive ? '#fbbf24' : reached ? '#ffffff' : 'rgba(15, 23, 42, 0.85)';
    ctx.fill();
    ctx.shadowColor = 'transparent';

    const img = cache.images.get(m.id);
    if (img && img.complete && img.naturalWidth > 0) {
      drawCoverSource(
        ctx,
        img,
        img.naturalWidth,
        img.naturalHeight,
        rx,
        ry,
        thumbSize,
        thumbSize,
        6 * scale
      );
    } else {
      roundRectPath(ctx, rx, ry, thumbSize, thumbSize, 6 * scale);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
    }

    if (m.type === 'video') {
      // Mini play triangle badge
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.arc(pt.x, ry + thumbSize / 2, 7 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(pt.x - 2 * scale, ry + thumbSize / 2 - 3.5 * scale);
      ctx.lineTo(pt.x - 2 * scale, ry + thumbSize / 2 + 3.5 * scale);
      ctx.lineTo(pt.x + 3.5 * scale, ry + thumbSize / 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. Render Traveler Vehicle Marker at current route point
  if (frame.currentPoint) {
    const vPt = map.project([frame.currentPoint.lng, frame.currentPoint.lat]);
    const mapBearing = map.getBearing();
    const screenHeadingDeg = frame.currentPoint.bearing - mapBearing;

    ctx.save();
    ctx.translate(vPt.x, vPt.y);

    // Glowing radar pulse
    const pulsePhase = (performance.now() % 1600) / 1600;
    ctx.beginPath();
    ctx.arc(0, 0, (14 + pulsePhase * 18) * scale, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(251, 191, 36, ${(1 - pulsePhase) * 0.35})`;
    ctx.fill();

    // Base puck
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 12 * scale;
    ctx.beginPath();
    ctx.arc(0, 0, 13 * scale, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.lineWidth = 2.5 * scale;
    ctx.strokeStyle = settings.routeColor || '#fbbf24';
    ctx.stroke();
    ctx.shadowColor = 'transparent';

    if (settings.vehicleType === 'pulse') {
      ctx.beginPath();
      ctx.arc(0, 0, 6 * scale, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
    } else {
      // Directional navigation chevron / sleek car top-view rotated to road bearing
      ctx.rotate((screenHeadingDeg * Math.PI) / 180);
      if (settings.vehicleType === 'car' || settings.vehicleType === 'suv') {
        // Sleek top-down roadster/SUV silhouette
        const cw = (settings.vehicleType === 'suv' ? 11 : 9.5) * scale;
        const ch = 17 * scale;
        roundRectPath(ctx, -cw / 2, -ch / 2, cw, ch, 4 * scale);
        ctx.fillStyle = '#fbbf24';
        ctx.fill();
        // Windshield
        roundRectPath(ctx, -cw * 0.36, -ch * 0.22, cw * 0.72, ch * 0.28, 1.5 * scale);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
      } else {
        // Navigation arrow chevron
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(0, -8 * scale);
        ctx.lineTo(6.5 * scale, 6.5 * scale);
        ctx.lineTo(0, 3 * scale);
        ctx.lineTo(-6.5 * scale, 6.5 * scale);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 5. Top-Left Trip & Active Road Part Pill
  if (frame.introProgress === 0 && frame.outroProgress === 0) {
    const padX = 20 * scale;
    const padY = 18 * scale;
    const partLabel = frame.currentPoint?.segmentName || settings.tripSubtitle;

    ctx.save();
    ctx.font = `700 ${Math.round(14 * scale)}px "Space Grotesk", Inter, sans-serif`;
    const titleW = ctx.measureText(settings.tripTitle).width;
    ctx.font = `500 ${Math.round(11.5 * scale)}px Inter, sans-serif`;
    const subW = ctx.measureText(partLabel).width;

    const pillW = Math.min(width - padX * 2, Math.max(titleW, subW) + 46 * scale);
    const pillH = 48 * scale;

    roundRectPath(ctx, padX, padY, pillW, pillH, 12 * scale);
    ctx.fillStyle = 'rgba(9, 14, 28, 0.78)';
    ctx.fill();
    ctx.lineWidth = 1 * scale;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();

    // Colored road indicator bar
    const accent = frame.currentPoint?.segmentColor || settings.routeColor || '#f59e0b';
    roundRectPath(ctx, padX + 12 * scale, padY + 11 * scale, 4 * scale, pillH - 22 * scale, 2 * scale);
    ctx.fillStyle = accent;
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${Math.round(14 * scale)}px "Space Grotesk", Inter, sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillText(settings.tripTitle, padX + 24 * scale, padY + 9 * scale, pillW - 34 * scale);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = `500 ${Math.round(11.5 * scale)}px Inter, sans-serif`;
    ctx.fillText(partLabel, padX + 24 * scale, padY + 27 * scale, pillW - 34 * scale);
    ctx.restore();

    // 5b. Video Compass Rose (Top-Right — rotates with map bearing or points straight North when locked)
    const compR = 21 * scale;
    const compX = width - 20 * scale - compR;
    const compY = 18 * scale + compR;
    const mapBearingRad = (-map.getBearing() * Math.PI) / 180;

    ctx.save();
    ctx.translate(compX, compY);

    // Dial glass circle
    ctx.beginPath();
    ctx.arc(0, 0, compR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(9, 14, 28, 0.82)';
    ctx.fill();
    ctx.lineWidth = 1.2 * scale;
    ctx.strokeStyle = settings.lockNorth
      ? 'rgba(251, 191, 36, 0.65)'
      : 'rgba(255, 255, 255, 0.18)';
    ctx.stroke();

    // Rotate compass needle to true North
    ctx.rotate(mapBearingRad);

    // Subtle cardinal ticks
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1 * scale;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(0, -compR + 2.5 * scale);
      ctx.lineTo(0, -compR + 5.5 * scale);
      ctx.stroke();
      ctx.rotate(Math.PI / 2);
    }

    // South half needle (slate)
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(0, 11 * scale);
    ctx.lineTo(-3.6 * scale, 0);
    ctx.lineTo(3.6 * scale, 0);
    ctx.closePath();
    ctx.fill();

    // North half needle (crimson-amber)
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(0, -11 * scale);
    ctx.lineTo(-3.6 * scale, 0);
    ctx.lineTo(3.6 * scale, 0);
    ctx.closePath();
    ctx.fill();

    // 'N' label at North tip
    ctx.fillStyle = '#fde68a';
    ctx.font = `700 ${Math.round(8.5 * scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', 0, -compR + 8.5 * scale);

    ctx.restore();
  }

  // 6. Active Photo / Video Spotlight & Slideshow Card (Uncropped Portrait & Landscape!)
  if (frame.activeMedia && frame.introProgress === 0 && frame.outroProgress === 0) {
    const m = frame.activeMedia;
    const p = frame.mediaCardProgress;
    // Only full fade-in on first slide of a <2km slideshow, gentle cross-transition on middle slides
    const enterAlpha = frame.isFirstInCluster
      ? Math.min(1, p / 0.14)
      : Math.min(1, 0.35 + (p / 0.12) * 0.65);
    const exitAlpha = frame.isLastInCluster
      ? Math.min(1, (1 - p) / 0.14)
      : Math.min(1, 0.35 + ((1 - p) / 0.12) * 0.65);
    const alpha = Math.min(enterAlpha, exitAlpha);

    if (alpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

      const vidEl = m.type === 'video' ? cache.videos.get(m.id) : undefined;
      const imgEl = cache.images.get(m.id);

      let srcW = 960;
      let srcH = 640;
      if (vidEl && vidEl.readyState >= 2 && vidEl.videoWidth > 0) {
        srcW = vidEl.videoWidth;
        srcH = vidEl.videoHeight;
      } else if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
        srcW = imgEl.naturalWidth;
        srcH = imgEl.naturalHeight;
      }

      const isPortraitStage = height > width * 1.08;
      const isSquareStage = !isPortraitStage && width / height < 1.2;
      const isPortraitMedia = srcH > srcW;

      const footerH = 74 * scale;
      const padOuter = 8 * scale;

      // Compute generous uncropped bounds tailored to portrait vs landscape orientation
      let maxImgW: number;
      let maxImgH: number;

      if (isPortraitStage || isSquareStage) {
        maxImgW = Math.min(width * 0.84, 430 * scale);
        maxImgH = Math.max(140 * scale, height * 0.56 - footerH - padOuter * 2);
      } else {
        const availStageH = Math.max(
          150 * scale,
          height - 116 * scale - footerH - padOuter * 2
        );
        if (isPortraitMedia) {
          // Portrait photo on widescreen stage: tall portrait frame, zero cropping
          maxImgW = Math.min(width * 0.38, 360 * scale);
          maxImgH = Math.min(availStageH, 470 * scale);
        } else {
          // Landscape photo on widescreen stage: wide landscape frame, zero cropping
          maxImgW = Math.min(width * 0.45, 480 * scale);
          maxImgH = Math.min(availStageH, 360 * scale);
        }
      }

      const fitScale = Math.min(maxImgW / srcW, maxImgH / srcH);
      const drawW = Math.max(90 * scale, srcW * fitScale);
      const drawH = Math.max(90 * scale, srcH * fitScale);

      const innerW = Math.max(drawW, 220 * scale);
      const cardW = innerW + padOuter * 2;
      const cardH = drawH + footerH + padOuter * 2;

      const slideOffset = frame.isFirstInCluster ? (1 - enterAlpha) * 14 * scale : 0;
      const cardX = isPortraitStage
        ? (width - cardW) / 2
        : width - cardW - 22 * scale;
      const cardY = isPortraitStage
        ? 78 * scale + slideOffset
        : Math.max(
            68 * scale,
            Math.min(
              height - cardH - 36 * scale,
              (height - cardH) / 2 - 4 * scale + slideOffset
            )
          );

      // Leader tether line from card to GPS point on the road (when pin is visible on screen)
      if (m.lat !== undefined && m.lng !== undefined) {
        const targetScreen = map.project([m.lng, m.lat]);
        const isPinOnScreen =
          targetScreen.x >= -24 &&
          targetScreen.x <= width + 24 &&
          targetScreen.y >= -24 &&
          targetScreen.y <= height + 24;

        if (isPinOnScreen) {
          const anchorX = isPortraitStage ? cardX + cardW / 2 : cardX;
          const anchorY = isPortraitStage ? cardY + cardH : cardY + cardH * 0.5;

          ctx.beginPath();
          ctx.moveTo(anchorX, anchorY);
          const cpX = (anchorX + targetScreen.x) / 2;
          ctx.quadraticCurveTo(cpX, anchorY, targetScreen.x, targetScreen.y);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.88)';
          ctx.lineWidth = 2.2 * scale;
          ctx.setLineDash([6 * scale, 5 * scale]);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.beginPath();
          ctx.arc(targetScreen.x, targetScreen.y, 5 * scale, 0, Math.PI * 2);
          ctx.fillStyle = '#fbbf24';
          ctx.fill();
        }
      }

      // Card glass frame sized dynamically to portrait or landscape photo
      ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
      ctx.shadowBlur = 28 * scale;
      ctx.shadowOffsetY = 10 * scale;
      roundRectPath(ctx, cardX, cardY, cardW, cardH, 16 * scale);
      ctx.fillStyle = 'rgba(12, 18, 34, 0.93)';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 1.4 * scale;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
      ctx.stroke();

      const innerX = cardX + padOuter;
      const innerY = cardY + padOuter;
      const mediaDrawX = innerX + (innerW - drawW) / 2;

      // Subtle dark matte behind ultra-narrow aspect ratios if innerW > drawW
      if (innerW > drawW + 2) {
        roundRectPath(ctx, innerX, innerY, innerW, drawH, 11 * scale);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
        ctx.fill();
      }

      if (vidEl && vidEl.readyState >= 2 && vidEl.videoWidth > 0) {
        drawFullUncroppedSource(
          ctx,
          vidEl,
          vidEl.videoWidth,
          vidEl.videoHeight,
          mediaDrawX,
          innerY,
          drawW,
          drawH,
          11 * scale
        );
      } else if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
        drawFullUncroppedSource(
          ctx,
          imgEl,
          imgEl.naturalWidth,
          imgEl.naturalHeight,
          mediaDrawX,
          innerY,
          drawW,
          drawH,
          11 * scale
        );
      } else {
        roundRectPath(ctx, mediaDrawX, innerY, drawW, drawH, 11 * scale);
        ctx.fillStyle = '#1e293b';
        ctx.fill();
      }

      // Slideshow pill on top-left when multiple photos are < 2km apart
      if (frame.slideCount > 1) {
        const ssText = `SLIDESHOW  ${frame.slideIndex + 1} / ${frame.slideCount}`;
        ctx.font = `700 ${Math.round(9.5 * scale)}px "JetBrains Mono", monospace`;
        const ssw = ctx.measureText(ssText).width + 14 * scale;
        const ssh = 20 * scale;
        roundRectPath(ctx, innerX + 8 * scale, innerY + 8 * scale, ssw, ssh, 6 * scale);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.92)';
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.textBaseline = 'middle';
        ctx.fillText(ssText, innerX + 15 * scale, innerY + 8 * scale + ssh / 2);
      }

      // Top-right badge on image (PHOTO / VIDEO + km marker)
      const badgeLabel =
        m.matchedDistanceKm !== undefined
          ? `${m.type === 'video' ? '▶ VIDEO' : '📷'} · KM ${m.matchedDistanceKm.toFixed(1)}`
          : m.type.toUpperCase();
      ctx.font = `600 ${Math.round(10 * scale)}px "JetBrains Mono", monospace`;
      const bw = ctx.measureText(badgeLabel).width + 14 * scale;
      const bh = 20 * scale;
      roundRectPath(ctx, innerX + innerW - bw - 8 * scale, innerY + 8 * scale, bw, bh, 6 * scale);
      ctx.fillStyle = 'rgba(9, 14, 28, 0.82)';
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeLabel, innerX + innerW - bw - 1 * scale, innerY + 8 * scale + bh / 2);

      // Caption & Location metadata
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f8fafc';
      ctx.font = `600 ${Math.round(13.5 * scale)}px Inter, system-ui, sans-serif`;
      const caption = m.caption || m.name;
      ctx.fillText(caption, innerX + 6 * scale, innerY + drawH + 12 * scale, innerW - 12 * scale);

      const metaParts: string[] = [];
      if (m.locationLabel) metaParts.push(m.locationLabel);
      else if (m.matchedSegmentName) metaParts.push(m.matchedSegmentName);
      if (m.lat !== undefined && m.lng !== undefined) {
        metaParts.push(`${m.lat.toFixed(4)}°N, ${m.lng.toFixed(4)}°E`);
      }
      const subMeta = metaParts.join('  ·  ');
      ctx.fillStyle = '#94a3b8';
      ctx.font = `500 ${Math.round(11 * scale)}px "JetBrains Mono", monospace`;
      ctx.fillText(subMeta, innerX + 6 * scale, innerY + drawH + 34 * scale, innerW - 12 * scale);

      // Segmented slideshow / hold progress bar along bottom of spotlight card
      {
        const totalBarW = innerW - 12 * scale;
        const barY = cardY + cardH - 10 * scale;
        const count = Math.max(1, frame.slideCount);
        const gap = count > 1 ? 4 * scale : 0;
        const segW = (totalBarW - gap * (count - 1)) / count;

        for (let s = 0; s < count; s++) {
          const sx = innerX + 6 * scale + s * (segW + gap);
          roundRectPath(ctx, sx, barY, segW, 3 * scale, 1.5 * scale);
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.fill();

          let fillFrac = 0;
          if (s < frame.slideIndex) fillFrac = 1;
          else if (s === frame.slideIndex) fillFrac = frame.mediaCardProgress;

          if (fillFrac > 0.01) {
            roundRectPath(
              ctx,
              sx,
              barY,
              Math.max(2, segW * fillFrac),
              3 * scale,
              1.5 * scale
            );
            ctx.fillStyle = '#fbbf24';
            ctx.fill();
          }
        }
      }

      ctx.restore();
    }
  }

  // 7. Mini Elevation & Journey Progress Sparkline (bottom-left)
  if (settings.showMiniProfile && route.points.length > 2 && frame.introProgress === 0) {
    const profW = Math.min(210 * scale, width * 0.34);
    const profH = 44 * scale;
    const px = 20 * scale;
    const py = height - (settings.showTelemetryHud ? 78 * scale : 58 * scale);

    ctx.save();
    roundRectPath(ctx, px, py, profW, profH, 10 * scale);
    ctx.fillStyle = 'rgba(9, 14, 28, 0.74)';
    ctx.fill();
    ctx.lineWidth = 1 * scale;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.stroke();

    const innerX = px + 10 * scale;
    const innerY = py + 10 * scale;
    const innerW = profW - 20 * scale;
    const innerH = profH - 20 * scale;
    const elevSpan = Math.max(10, route.maxElev - route.minElev);

    // Sample 40 points along route
    const samples = 40;
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const idx = Math.min(
        route.points.length - 1,
        Math.floor((i / samples) * (route.points.length - 1))
      );
      const pt = route.points[idx];
      const sx = innerX + (i / samples) * innerW;
      const normY = ((pt.elev ?? route.minElev) - route.minElev) / elevSpan;
      const sy = innerY + innerH - normY * innerH;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1.6 * scale;
    ctx.stroke();

    // Highlight traveled portion
    const maxSample = Math.floor(frame.routeProgress * samples);
    if (maxSample >= 1) {
      ctx.beginPath();
      for (let i = 0; i <= maxSample; i++) {
        const idx = Math.min(
          route.points.length - 1,
          Math.floor((i / samples) * (route.points.length - 1))
        );
        const pt = route.points[idx];
        const sx = innerX + (i / samples) * innerW;
        const normY = ((pt.elev ?? route.minElev) - route.minElev) / elevSpan;
        const sy = innerY + innerH - normY * innerH;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = settings.routeColor || '#fbbf24';
      ctx.lineWidth = 2.2 * scale;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 8. Google Earth Pro-inspired Telemetry Status Bar along bottom
  if (settings.showTelemetryHud && frame.currentPoint) {
    const barH = 26 * scale;
    ctx.save();
    ctx.fillStyle = 'rgba(6, 10, 20, 0.82)';
    ctx.fillRect(0, height - barH, width, barH);

    const pt = frame.currentPoint;
    const dms = formatGoogleEarthDMS(pt.lat, pt.lng);
    const elevStr = `elev ${Math.round(pt.elev ?? 25)} m`;
    const distStr = `${pt.cumDistKm.toFixed(1)} / ${route.totalDistanceKm.toFixed(1)} km`;

    ctx.fillStyle = '#e2e8f0';
    ctx.font = `500 ${Math.round(11 * scale)}px "JetBrains Mono", monospace`;
    ctx.textBaseline = 'middle';

    // Left: RoamReel / Earth Tour badge
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('● EARTH ROUTE TOUR', 16 * scale, height - barH / 2);

    // Right: Coordinates + Elev + Distance (just like Google Earth bottom-right!)
    const rightText = `${dms}    ${elevStr}    ${distStr}`;
    ctx.fillStyle = '#cbd5e1';
    const rw = ctx.measureText(rightText).width;
    ctx.fillText(rightText, Math.max(165 * scale, width - rw - 16 * scale), height - barH / 2);
    ctx.restore();
  }

  // 9. Cinematic Intro Card Overlay
  if (frame.introProgress > 0) {
    const fadeOut = frame.introProgress > 0.72 ? (1 - frame.introProgress) / 0.28 : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, fadeOut));
    ctx.fillStyle = 'rgba(4, 9, 20, 0.58)';
    ctx.fillRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height / 2;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#fbbf24';
    ctx.font = `600 ${Math.round(12 * scale)}px "JetBrains Mono", monospace`;
    ctx.fillText(
      `${settings.tripDate.toUpperCase()}  ·  ${route.totalDistanceKm.toFixed(1)} KM ROAD TRIP`,
      cx,
      cy - 36 * scale
    );

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(32 * scale)}px "Space Grotesk", Inter, sans-serif`;
    ctx.fillText(settings.tripTitle, cx, cy + 2 * scale, width * 0.85);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = `500 ${Math.round(15 * scale)}px Inter, sans-serif`;
    ctx.fillText(settings.tripSubtitle, cx, cy + 38 * scale, width * 0.82);

    ctx.restore();
  }

  // 10. Cinematic Outro Summary Badge
  if (frame.outroProgress > 0.15) {
    const alpha = Math.min(1, (frame.outroProgress - 0.15) / 0.35);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(4, 9, 20, 0.54)';
    ctx.fillRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#fbbf24';
    ctx.font = `600 ${Math.round(12 * scale)}px "JetBrains Mono", monospace`;
    ctx.fillText('JOURNEY COMPLETE', cx, cy - 30 * scale);

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(28 * scale)}px "Space Grotesk", Inter, sans-serif`;
    ctx.fillText(settings.tripTitle, cx, cy + 4 * scale, width * 0.85);

    const placedCount = mediaList.filter((m) => m.matchedProgress !== undefined).length;
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `500 ${Math.round(14 * scale)}px Inter, sans-serif`;
    ctx.fillText(
      `${route.totalDistanceKm.toFixed(1)} km  ·  ${places.filter((p) => p.visible).length} places  ·  ${placedCount} moments`,
      cx,
      cy + 38 * scale
    );
    ctx.restore();
  }
}
