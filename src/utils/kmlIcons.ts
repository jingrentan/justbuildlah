import { KmlIconShape, KmlPlace } from '../types';

/**
 * Parses Google Earth / Google My Maps / standard KML <Icon><href> URLs and <IconStyle><color>
 * so place icons & colors from KML files are preserved faithfully and rendered CORS-cleanly.
 */
export function resolveKmlIconDescriptor(
  href?: string,
  kmlHexColor?: string | null,
  nameHint = '',
  descHint = ''
): {
  iconHref?: string;
  iconColor: string;
  iconShape: KmlIconShape;
} {
  const lower = (href || '').toLowerCase();
  const text = `${nameHint} ${descHint}`.toLowerCase();

  // 1. Determine color from KML <IconStyle><color>, Google Earth URL param, or KML filename prefix
  let color = kmlHexColor || '';

  if (!color && lower) {
    const colorParam = lower.match(/[?&]color=([0-9a-f]{6})/i);
    if (colorParam) {
      color = `#${colorParam[1]}`;
    } else if (/ylw|yellow|amber/.test(lower)) {
      color = '#facc15';
    } else if (/blu|ltblu|blue/.test(lower)) {
      color = '#3b82f6';
    } else if (/red/.test(lower)) {
      color = '#ef4444';
    } else if (/grn|green/.test(lower)) {
      color = '#22c55e';
    } else if (/pink|purple|magenta/.test(lower)) {
      color = '#ec4899';
    } else if (/orange|org/.test(lower)) {
      color = '#f97316';
    } else if (/teal|cyan|wht|white/.test(lower)) {
      color = lower.includes('wht') || lower.includes('white') ? '#f8fafc' : '#14b8a6';
    }
  }

  // 2. Determine icon shape from KML <Icon><href> semantics (with smart fallback)
  let shape: KmlIconShape = 'paddle';

  if (lower) {
    if (/pushpin/.test(lower)) shape = 'pushpin';
    else if (/dining|restaurant|food|eat|icon=1577|id=2095/.test(lower)) {
      shape = 'dining';
      if (!color) color = '#f97316';
    } else if (/coffee|cafe|bar|icon=1534/.test(lower)) {
      shape = 'coffee';
      if (!color) color = '#f97316';
    } else if (/lodging|hotel|bed|home|chalet|icon=1602/.test(lower)) {
      shape = 'lodging';
      if (!color) color = '#ec4899';
    } else if (/parks|tree|mountain|camp|hike|trail|picnic|icon=1720|icon=1596/.test(lower)) {
      shape = 'park';
      if (!color) color = '#14b8a6';
    } else if (/shopping|grocery|convenience|store|mall/.test(lower)) {
      shape = 'shopping';
      if (!color) color = '#6366f1';
    } else if (/gas|fuel|charging/.test(lower)) {
      shape = 'gas';
      if (!color) color = '#3b82f6';
    } else if (/parking|toll/.test(lower)) {
      shape = 'parking';
      if (!color) color = '#3b82f6';
    } else if (/camera|photo|viewpoint/.test(lower)) {
      shape = 'camera';
      if (!color) color = '#10b981';
    } else if (/flag/.test(lower)) {
      shape = 'flag';
      if (!color) color = '#ef4444';
    } else if (/star/.test(lower)) {
      shape = 'star';
    } else if (/diamond/.test(lower)) {
      shape = 'diamond';
    } else if (/paddle/.test(lower)) {
      shape = 'paddle';
      if (!color) color = '#38bdf8';
    } else if (/circle|placemark_circle|shaded_dot|dot/.test(lower)) {
      shape = 'circle';
    }
  } else {
    // When KML Placemark has no explicit <Icon><href>, match Google Earth's classic default or semantic hint
    if (/warung|kafe|cafe|lemang|sarapan|seafood|sup|restoran|restaurant/.test(text)) {
      shape = 'dining';
      if (!color) color = '#f97316';
    } else if (/homestay|chalet|hotel|resort|kabin|cabin/.test(text)) {
      shape = 'lodging';
      if (!color) color = '#ec4899';
    } else if (/bukit|park|lake|taman|rimba|organik/.test(text)) {
      shape = 'park';
      if (!color) color = '#14b8a6';
    } else if (/pasar|mini|mart|shop/.test(text)) {
      shape = 'shopping';
      if (!color) color = '#6366f1';
    } else if (/toll|plaza/.test(text)) {
      shape = 'parking';
      if (!color) color = '#3b82f6';
    } else {
      shape = 'paddle';
      if (!color) color = '#38bdf8';
    }
  }

  if (!color) {
    color = '#38bdf8';
  }

  // Upgrade legacy http://maps.google.com icon URLs to https:// where possible
  const normalizedHref = href
    ? href.replace(/^http:\/\/(maps\.google\.com|earth\.google\.com)/i, 'https://$1')
    : undefined;

  return {
    iconHref: normalizedHref,
    iconColor: color,
    iconShape: shape,
  };
}

/**
 * Draws a crisp, authentic KML Place Icon onto a 2D Canvas at (cx, cy).
 * Uses custom embedded KMZ/CORS bitmap if loaded cleanly, otherwise renders
 * high-DPI Google Earth–style paddles, pushpins, and category glyphs.
 */
export function drawKmlPlaceIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  place: KmlPlace,
  customImg?: HTMLImageElement | null,
  isHighlighted = false
) {
  const color = place.iconColor || '#38bdf8';
  const shape = place.iconShape || 'paddle';
  const r = size * 0.5;

  ctx.save();

  if (isHighlighted) {
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.6, r * 1.45, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.32)';
    ctx.fill();
  }

  // If a custom KMZ / CORS-clean icon image loaded, render it directly!
  if (customImg && customImg.complete && customImg.naturalWidth > 0) {
    const iw = size * 1.25;
    const ih = size * 1.25;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 6;
    ctx.drawImage(customImg, cx - iw / 2, cy - ih * 0.85, iw, ih);
    ctx.restore();
    return;
  }

  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;

  if (shape === 'pushpin') {
    // Classic Google Earth angled yellow/colored pushpin
    const pinY = cy - r * 1.15;
    // Metallic needle tip
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1.5, size * 0.1);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + r * 0.25, pinY + r * 0.45);
    ctx.stroke();

    // Pushpin head
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx + r * 0.3, pinY, r * 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, size * 0.08);
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(cx + r * 0.15, pinY - r * 0.2, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Teardrop / Google Earth Paddle Pin anchored at (cx, cy)
  const headY = cy - r * 1.15;
  const headR = r * 0.82;

  ctx.beginPath();
  ctx.arc(cx, headY, headR, Math.PI * 0.82, Math.PI * 0.18, false);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = Math.max(1.3, size * 0.09);
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.shadowColor = 'transparent';

  // Inner glyph inside pin head
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.2, size * 0.08);

  if (shape === 'paddle' || shape === 'circle') {
    ctx.beginPath();
    ctx.arc(cx, headY, headR * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
  } else if (shape === 'star') {
    ctx.font = `700 ${Math.round(headR * 1.15)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', cx, headY + 0.5);
  } else if (shape === 'diamond') {
    const d = headR * 0.42;
    ctx.beginPath();
    ctx.moveTo(cx, headY - d);
    ctx.lineTo(cx + d, headY);
    ctx.lineTo(cx, headY + d);
    ctx.lineTo(cx - d, headY);
    ctx.closePath();
    ctx.fill();
  } else {
    // Crisp mini glyph letter/symbol matching Google Earth / Maps POI badges
    const glyph =
      shape === 'dining'
        ? '🍴'
        : shape === 'coffee'
        ? '☕'
        : shape === 'lodging'
        ? '🛏'
        : shape === 'park'
        ? '🌲'
        : shape === 'shopping'
        ? '🛍'
        : shape === 'parking'
        ? 'P'
        : shape === 'gas'
        ? '⛽'
        : shape === 'flag'
        ? '⚑'
        : '•';
    ctx.font = `700 ${Math.round(headR * 0.95)}px system-ui, "Apple Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph, cx, headY + 0.5);
  }

  ctx.restore();
}
