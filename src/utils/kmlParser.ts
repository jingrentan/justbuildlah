import JSZip from 'jszip';
import { KmlPlace, LatLngElev, RouteSegment, TripMedia } from '../types';
import { segmentDistanceKm } from './geo';
import { resolveKmlIconDescriptor } from './kmlIcons';

const SEGMENT_PALETTE = [
  '#f59e0b', // Amber Highway (Google Earth classic gold/yellow)
  '#38bdf8', // Sky Cyan
  '#34d399', // Emerald
  '#fb7185', // Coral Rose
  '#a78bfa', // Violet
  '#facc15', // Warm Gold
];

function kmlColorToHex(kmlColor: string | null | undefined): string | null {
  if (!kmlColor) return null;
  const clean = kmlColor.trim().replace('#', '');
  // KML uses aabbggrr (8 hex chars)
  if (/^[0-9a-fA-F]{8}$/.test(clean)) {
    const bb = clean.slice(2, 4);
    const gg = clean.slice(4, 6);
    const rr = clean.slice(6, 8);
    // Skip pure white or transparent-black default styles in favor of readable route colors
    if (rr.toLowerCase() === 'ff' && gg.toLowerCase() === 'ff' && bb.toLowerCase() === 'ff') {
      return '#f59e0b';
    }
    return `#${rr}${gg}${bb}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean}`;
  }
  return null;
}

function inferPlaceCategory(name: string, desc?: string): KmlPlace['category'] {
  const text = `${name} ${desc ?? ''}`.toLowerCase();
  if (
    /warung|kafe|cafe|coffee|kopi|lemang|sarapan|seafood|sup|restoran|restaurant|food|makan|bakery|roastery/.test(
      text
    )
  ) {
    return 'food';
  }
  if (/homestay|chalet|hotel|resort|kabin|cabin|villa|inn|stay/.test(text)) {
    return 'stay';
  }
  if (/toll|plaza|exit|interchange/.test(text)) {
    return 'toll';
  }
  if (/bukit|hill|peak|lake|taman|park|adventure|rock|waterfall|view/.test(text)) {
    return 'viewpoint';
  }
  if (/kampung|changkat|bandar|pekan|taiping|town/.test(text)) {
    return 'town';
  }
  return 'pin';
}

function parseCoordinateTuple(token: string): LatLngElev | null {
  const parts = token.split(',').map((s) => s.trim());
  if (parts.length < 2) return null;
  const lng = parseFloat(parts[0]);
  const lat = parseFloat(parts[1]);
  const elev = parts.length >= 3 ? parseFloat(parts[2]) : undefined;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return {
    lat,
    lng,
    elev: Number.isFinite(elev) ? elev : undefined,
  };
}

function parseCoordinatesBlock(text: string): LatLngElev[] {
  const tokens = text
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 0);
  const pts: LatLngElev[] = [];
  for (const tok of tokens) {
    const parsed = parseCoordinateTuple(tok);
    if (parsed) pts.push(parsed);
  }
  return pts;
}

function parseGxTrack(trackEl: Element): LatLngElev[] {
  const coords = Array.from(trackEl.getElementsByTagNameNS('*', 'coord'));
  const whens = Array.from(trackEl.getElementsByTagNameNS('*', 'when'));
  const pts: LatLngElev[] = [];

  for (let i = 0; i < coords.length; i++) {
    const raw = (coords[i].textContent ?? '').trim().split(/\s+/);
    if (raw.length >= 2) {
      const lng = parseFloat(raw[0]);
      const lat = parseFloat(raw[1]);
      const elev = raw.length >= 3 ? parseFloat(raw[2]) : undefined;
      const whenText = whens[i]?.textContent?.trim();
      const ts = whenText ? Date.parse(whenText) : undefined;
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        pts.push({
          lat,
          lng,
          elev: Number.isFinite(elev) ? elev : undefined,
          timestamp: Number.isFinite(ts) ? ts : undefined,
        });
      }
    }
  }
  return pts;
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim();
}

export interface ParsedKmlResult {
  title?: string;
  segments: RouteSegment[];
  places: KmlPlace[];
  embeddedMedia: TripMedia[];
}

export async function parseJourneyFile(
  file: File,
  startingUnnamedPinIndex = 1
): Promise<ParsedKmlResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.kmz')) {
    return parseKmzFile(file, startingUnnamedPinIndex);
  }
  if (lower.endsWith('.gpx')) {
    const text = await file.text();
    return parseGpxText(text, file.name, startingUnnamedPinIndex);
  }
  const text = await file.text();
  return parseKmlText(text, new Map(), file.name, startingUnnamedPinIndex);
}

async function parseKmzFile(
  file: File,
  startingUnnamedPinIndex = 1
): Promise<ParsedKmlResult> {
  const zip = await JSZip.loadAsync(file);
  let kmlText = '';
  const imageBlobs = new Map<string, string>();

  for (const [entryPath, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    const lower = entryPath.toLowerCase();
    if (lower.endsWith('.kml') && !kmlText) {
      kmlText = await entry.async('string');
    } else if (/\.(jpe?g|png|webp|gif)$/i.test(lower)) {
      const blob = await entry.async('blob');
      const url = URL.createObjectURL(blob);
      imageBlobs.set(entryPath, url);
      const base = entryPath.split('/').pop();
      if (base) imageBlobs.set(base, url);
    }
  }

  if (!kmlText) {
    throw new Error('No .kml document found inside the uploaded .kmz archive.');
  }
  return parseKmlText(kmlText, imageBlobs, file.name, startingUnnamedPinIndex);
}

export function parseKmlText(
  xmlText: string,
  kmzImages: Map<string, string> = new Map(),
  fallbackTitle = 'Uploaded Journey',
  startingUnnamedPinIndex = 1
): ParsedKmlResult {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'text/xml');

  const docEl = doc.getElementsByTagName('Document')[0];
  let docTitle: string | undefined;
  if (docEl) {
    for (const child of Array.from(docEl.children)) {
      if (child.localName === 'name' && child.textContent?.trim()) {
        docTitle = child.textContent.trim();
        break;
      }
    }
  }

  // Collect <Style> line colors & place icon styles
  const styleColors = new Map<string, string>();
  const styleIcons = new Map<
    string,
    { href?: string; color?: string | null; scale?: number }
  >();

  const extractIconStyle = (container: Element) => {
    const iconStyle = container.getElementsByTagName('IconStyle')[0];
    if (!iconStyle) return null;
    const href = iconStyle
      .getElementsByTagName('Icon')[0]
      ?.getElementsByTagName('href')[0]
      ?.textContent?.trim();
    const colorRaw = iconStyle.getElementsByTagName('color')[0]?.textContent;
    const scaleRaw = iconStyle.getElementsByTagName('scale')[0]?.textContent;
    const color = colorRaw ? kmlColorToHex(colorRaw) : null;
    const scale = scaleRaw ? parseFloat(scaleRaw) : undefined;
    return {
      href: href || undefined,
      color,
      scale: Number.isFinite(scale) ? scale : undefined,
    };
  };

  for (const styleEl of Array.from(doc.getElementsByTagName('Style'))) {
    const id = styleEl.getAttribute('id');
    if (!id) continue;
    const lineStyle = styleEl.getElementsByTagName('LineStyle')[0];
    const colorText = lineStyle?.getElementsByTagName('color')[0]?.textContent;
    const hex = kmlColorToHex(colorText);
    if (hex) styleColors.set(`#${id}`, hex);

    const ic = extractIconStyle(styleEl);
    if (ic) styleIcons.set(`#${id}`, ic);
  }

  for (const smEl of Array.from(doc.getElementsByTagName('StyleMap'))) {
    const id = smEl.getAttribute('id');
    if (!id) continue;
    for (const pair of Array.from(smEl.getElementsByTagName('Pair'))) {
      const key = pair.getElementsByTagName('key')[0]?.textContent?.trim();
      const url = pair.getElementsByTagName('styleUrl')[0]?.textContent?.trim();
      if (key === 'normal' && url) {
        if (styleColors.has(url)) {
          styleColors.set(`#${id}`, styleColors.get(url)!);
        }
        if (styleIcons.has(url)) {
          styleIcons.set(`#${id}`, styleIcons.get(url)!);
        }
      }
    }
  }

  const segments: RouteSegment[] = [];
  const places: KmlPlace[] = [];
  const embeddedMedia: TripMedia[] = [];

  const placemarks = Array.from(doc.getElementsByTagName('Placemark'));
  let segIndex = 0;
  let placeIndex = 0;
  let unnamedPinNumber = startingUnnamedPinIndex;

  for (const pm of placemarks) {
    const rawName =
      Array.from(pm.children).find((c) => c.localName === 'name')?.textContent?.trim() || '';
    const rawDesc =
      Array.from(pm.children).find((c) => c.localName === 'description')?.textContent?.trim() ||
      '';
    const styleUrl =
      Array.from(pm.children).find((c) => c.localName === 'styleUrl')?.textContent?.trim() || '';

    const cleanDesc = rawDesc ? stripHtml(rawDesc) : undefined;
    const resolvedColor =
      styleColors.get(styleUrl) ||
      kmlColorToHex(
        pm.getElementsByTagName('LineStyle')[0]?.getElementsByTagName('color')[0]?.textContent
      ) ||
      SEGMENT_PALETTE[segIndex % SEGMENT_PALETTE.length];

    // Check LineStrings
    const lineStrings = Array.from(pm.getElementsByTagName('LineString'));
    for (let li = 0; li < lineStrings.length; li++) {
      const coordText = lineStrings[li].getElementsByTagName('coordinates')[0]?.textContent;
      if (!coordText) continue;
      const pts = parseCoordinatesBlock(coordText);
      if (pts.length >= 2) {
        segIndex++;
        const suffix = lineStrings.length > 1 ? ` (${li + 1})` : '';
        segments.push({
          id: `seg-${Date.now()}-${segIndex}`,
          name: (rawName || `Part ${segIndex}`) + suffix,
          description: cleanDesc,
          color:
            styleColors.get(styleUrl) ||
            kmlColorToHex(
              pm.getElementsByTagName('LineStyle')[0]?.getElementsByTagName('color')[0]
                ?.textContent
            ) ||
            SEGMENT_PALETTE[(segIndex - 1) % SEGMENT_PALETTE.length],
          visible: true,
          points: pts,
          distanceKm: segmentDistanceKm(pts),
        });
      }
    }

    // Check gx:Track elements (Google Earth Timeline / My Tracks exports)
    const gxTracks = Array.from(pm.getElementsByTagNameNS('*', 'Track'));
    for (let ti = 0; ti < gxTracks.length; ti++) {
      const pts = parseGxTrack(gxTracks[ti]);
      if (pts.length >= 2) {
        segIndex++;
        const suffix = gxTracks.length > 1 ? ` (${ti + 1})` : '';
        segments.push({
          id: `seg-gx-${Date.now()}-${segIndex}`,
          name: (rawName || `Part ${segIndex}`) + suffix,
          description: cleanDesc,
          color: SEGMENT_PALETTE[(segIndex - 1) % SEGMENT_PALETTE.length] || resolvedColor,
          visible: true,
          points: pts,
          distanceKm: segmentDistanceKm(pts),
        });
      }
    }

    // Resolve Place Icon from inline <IconStyle> or referenced <Style>/<StyleMap>
    const inlineIcon = extractIconStyle(pm);
    const refIcon = styleUrl ? styleIcons.get(styleUrl) : undefined;
    const rawIconHref = inlineIcon?.href || refIcon?.href;
    const rawIconColor = inlineIcon?.color ?? refIcon?.color ?? null;
    const rawIconScale = inlineIcon?.scale ?? refIcon?.scale;

    // Check Point elements (Places / Pins)
    const pointEls = Array.from(pm.getElementsByTagName('Point'));
    for (const ptEl of pointEls) {
      const coordText = ptEl.getElementsByTagName('coordinates')[0]?.textContent;
      if (!coordText) continue;
      const parsed = parseCoordinatesBlock(coordText)[0];
      if (!parsed) continue;
      placeIndex++;

      // Retain exact <name> from KML file; if unnamed, name sequentially in placement order!
      const placeName = rawName || `Pin ${unnamedPinNumber++}`;
      const kmzIconBlob = rawIconHref
        ? kmzImages.get(rawIconHref) ||
          kmzImages.get(rawIconHref.split('/').pop() || '')
        : undefined;

      const iconDesc = resolveKmlIconDescriptor(
        rawIconHref,
        rawIconColor,
        placeName,
        cleanDesc
      );

      places.push({
        id: `place-${Date.now()}-${placeIndex}`,
        name: placeName,
        description: cleanDesc,
        lat: parsed.lat,
        lng: parsed.lng,
        elev: parsed.elev,
        visible: true,
        iconHref: kmzIconBlob || iconDesc.iconHref,
        iconColor: iconDesc.iconColor,
        iconShape: iconDesc.iconShape,
        iconScale: rawIconScale,
        category: inferPlaceCategory(placeName, cleanDesc),
      });

      // Check if KMZ description references an embedded image
      if (rawDesc && kmzImages.size > 0) {
        const imgMatch = rawDesc.match(/src=["']([^"']+)["']/i);
        if (imgMatch) {
          const srcKey = imgMatch[1];
          const blobUrl = kmzImages.get(srcKey) || kmzImages.get(srcKey.split('/').pop() || '');
          if (blobUrl) {
            embeddedMedia.push({
              id: `kmz-media-${Date.now()}-${placeIndex}`,
              type: 'photo',
              name: placeName || `KMZ Photo ${placeIndex}`,
              caption: cleanDesc || placeName || `Photo ${placeIndex}`,
              locationLabel: placeName || undefined,
              url: blobUrl,
              thumbnailUrl: blobUrl,
              lat: parsed.lat,
              lng: parsed.lng,
              gpsSource: 'kmz',
            });
          }
        }
      }
    }
  }

  return {
    title: docTitle || fallbackTitle.replace(/\.(kml|kmz|gpx)$/i, ''),
    segments,
    places,
    embeddedMedia,
  };
}

function parseGpxText(
  xmlText: string,
  fallbackTitle: string,
  startingUnnamedPinIndex = 1
): ParsedKmlResult {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'text/xml');
  const title =
    doc.getElementsByTagName('name')[0]?.textContent?.trim() ||
    fallbackTitle.replace(/\.gpx$/i, '');

  const segments: RouteSegment[] = [];
  const places: KmlPlace[] = [];

  const trkSegs = Array.from(doc.getElementsByTagName('trkseg'));
  trkSegs.forEach((seg, idx) => {
    const pts: LatLngElev[] = [];
    for (const pt of Array.from(seg.getElementsByTagName('trkpt'))) {
      const lat = parseFloat(pt.getAttribute('lat') || '');
      const lng = parseFloat(pt.getAttribute('lon') || '');
      const eleText = pt.getElementsByTagName('ele')[0]?.textContent;
      const timeText = pt.getElementsByTagName('time')[0]?.textContent;
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        pts.push({
          lat,
          lng,
          elev: eleText ? parseFloat(eleText) : undefined,
          timestamp: timeText ? Date.parse(timeText) : undefined,
        });
      }
    }
    if (pts.length >= 2) {
      segments.push({
        id: `gpx-seg-${Date.now()}-${idx}`,
        name: `Part ${idx + 1}`,
        color: SEGMENT_PALETTE[idx % SEGMENT_PALETTE.length],
        visible: true,
        points: pts,
        distanceKm: segmentDistanceKm(pts),
      });
    }
  });

  const wpts = Array.from(doc.getElementsByTagName('wpt'));
  let unnamedPinNumber = startingUnnamedPinIndex;
  wpts.forEach((wpt, idx) => {
    const lat = parseFloat(wpt.getAttribute('lat') || '');
    const lng = parseFloat(wpt.getAttribute('lon') || '');
    const rawWptName = wpt.getElementsByTagName('name')[0]?.textContent?.trim();
    const name = rawWptName || `Pin ${unnamedPinNumber++}`;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      places.push({
        id: `gpx-wpt-${Date.now()}-${idx}`,
        name,
        lat,
        lng,
        visible: true,
        category: inferPlaceCategory(name),
      });
    }
  });

  return { title, segments, places, embeddedMedia: [] };
}

export function exportJourneyToKml(
  title: string,
  segments: RouteSegment[],
  places: KmlPlace[],
  media: TripMedia[]
): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const placeXml = places
    .filter((p) => p.visible)
    .map(
      (p) => `
    <Placemark>
      <name>${esc(p.name)}</name>
      ${p.description ? `<description>${esc(p.description)}</description>` : ''}
      <Point>
        <coordinates>${p.lng},${p.lat},${p.elev ?? 0}</coordinates>
      </Point>
    </Placemark>`
    )
    .join('\n');

  const mediaPinXml = media
    .filter((m) => m.lat !== undefined && m.lng !== undefined)
    .map(
      (m) => `
    <Placemark>
      <name>[${m.type.toUpperCase()}] ${esc(m.caption || m.name)}</name>
      <Point>
        <coordinates>${m.lng},${m.lat},0</coordinates>
      </Point>
    </Placemark>`
    )
    .join('\n');

  const segXml = segments
    .filter((s) => s.visible && s.points.length >= 2)
    .map((s) => {
      const coords = s.points
        .map((pt) => `${pt.lng},${pt.lat},${pt.elev ?? 25}`)
        .join(' ');
      return `
    <Placemark>
      <name>${esc(s.name)}</name>
      <LineString>
        <tessellate>1</tessellate>
        <coordinates>${coords}</coordinates>
      </LineString>
    </Placemark>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${esc(title)}</name>
    <Folder>
      <name>Places</name>${placeXml}${mediaPinXml}
    </Folder>
    <Folder>
      <name>Route Parts</name>${segXml}
    </Folder>
  </Document>
</kml>`;
}
