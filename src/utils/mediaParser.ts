import exifr from 'exifr';
import { GpsSource, TripMedia } from '../types';

/**
 * Scans MP4 / MOV / M4V binary headers & footers for QuickTime / Android ISO-6709 GPS strings
 * e.g., "+04.7919+100.7328/" or "+04.7919+100.7328+026.00/" inside ©xyz or location boxes.
 */
async function extractVideoIso6709Gps(
  file: File
): Promise<{ lat: number; lng: number } | null> {
  const CHUNK_SIZE = 1.5 * 1024 * 1024; // 1.5 MB start + 1.5 MB tail
  const slices: Blob[] = [file.slice(0, Math.min(file.size, CHUNK_SIZE))];
  if (file.size > CHUNK_SIZE) {
    slices.push(file.slice(Math.max(0, file.size - CHUNK_SIZE), file.size));
  }

  const isoRegex = /([+-]\d{2,3}\.\d{3,8})([+-]\d{2,3}\.\d{3,8})/g;

  for (const blob of slices) {
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    // Decode as latin1 so binary bytes don't break ASCII substrings
    let ascii = '';
    const step = 32768;
    for (let i = 0; i < bytes.length; i += step) {
      const sub = bytes.subarray(i, Math.min(bytes.length, i + step));
      ascii += String.fromCharCode(...sub);
    }

    let match: RegExpExecArray | null;
    while ((match = isoRegex.exec(ascii)) !== null) {
      const lat = parseFloat(match[1]);
      const lng = parseFloat(match[2]);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lng) <= 180 &&
        !(lat === 0 && lng === 0)
      ) {
        return { lat, lng };
      }
    }
  }
  return null;
}

/**
 * Fallback coordinate extraction from filename if user named files with lat/lng
 */
function parseFilenameGps(filename: string): { lat: number; lng: number } | null {
  const m = filename.match(/(-?\d{1,2}\.\d{3,8})[_,\s]+(-?\d{1,3}\.\d{3,8})/);
  if (!m) return null;
  const lat = parseFloat(m[1]);
  const lng = parseFloat(m[2]);
  if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    return { lat, lng };
  }
  return null;
}

async function generateImageThumbnail(url: string, maxDim = 1440): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      } else {
        resolve(url);
      }
    };
    img.onerror = () => resolve(url);
    img.src = url;
  });
}

async function inspectVideoFile(
  url: string
): Promise<{ thumbnailUrl: string; durationSec: number }> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';

    let settled = false;
    const finish = (thumb: string, dur: number) => {
      if (settled) return;
      settled = true;
      resolve({ thumbnailUrl: thumb, durationSec: dur });
    };

    const timeout = window.setTimeout(() => {
      finish('', 4);
    }, 4500);

    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 4;
      video.currentTime = Math.min(0.5, dur * 0.2);
    };

    video.onseeked = () => {
      window.clearTimeout(timeout);
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 4;
      const w = video.videoWidth || 640;
      const h = video.videoHeight || 360;
      const scale = Math.min(1, 720 / Math.max(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL('image/jpeg', 0.85), dur);
      } else {
        finish('', dur);
      }
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      finish('', 4);
    };

    video.src = url;
  });
}

export async function parseUploadedMediaFiles(files: File[]): Promise<TripMedia[]> {
  const results: TripMedia[] = [];
  const baseSeq = Date.now();

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const isVideo =
      file.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(file.name);
    const isPhoto =
      file.type.startsWith('image/') ||
      /\.(jpe?g|png|webp|heic|heif|avif|tiff?)$/i.test(file.name);

    if (!isVideo && !isPhoto) continue;

    const objectUrl = URL.createObjectURL(file);
    const cleanTitle = file.name
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim();

    let lat: number | undefined;
    let lng: number | undefined;
    let timestamp: number | undefined = file.lastModified || undefined;
    let gpsSource: GpsSource = 'unplaced';

    if (isPhoto) {
      try {
        const gps = await exifr.gps(file);
        if (
          gps &&
          Number.isFinite(gps.latitude) &&
          Number.isFinite(gps.longitude) &&
          !(gps.latitude === 0 && gps.longitude === 0)
        ) {
          lat = gps.latitude;
          lng = gps.longitude;
          gpsSource = 'exif';
        }
        const meta = await exifr.parse(file, ['DateTimeOriginal', 'CreateDate']);
        const dt = meta?.DateTimeOriginal || meta?.CreateDate;
        if (dt instanceof Date && !isNaN(dt.getTime())) {
          timestamp = dt.getTime();
        }
      } catch {
        // Ignore EXIF read failures on stripped images
      }

      if (lat === undefined || lng === undefined) {
        const fnGps = parseFilenameGps(file.name);
        if (fnGps) {
          lat = fnGps.lat;
          lng = fnGps.lng;
          gpsSource = 'exif';
        }
      }

      const thumbnailUrl = await generateImageThumbnail(objectUrl);
      results.push({
        id: `media-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'photo',
        name: file.name,
        caption: cleanTitle,
        url: objectUrl,
        thumbnailUrl,
        lat,
        lng,
        timestamp,
        sequenceOrder: baseSeq + i,
        gpsSource,
      });
    } else if (isVideo) {
      try {
        const vidGps = await extractVideoIso6709Gps(file);
        if (vidGps) {
          lat = vidGps.lat;
          lng = vidGps.lng;
          gpsSource = 'video-meta';
        }
      } catch {
        // Ignore binary scan error
      }

      if (lat === undefined || lng === undefined) {
        const fnGps = parseFilenameGps(file.name);
        if (fnGps) {
          lat = fnGps.lat;
          lng = fnGps.lng;
          gpsSource = 'video-meta';
        }
      }

      const { thumbnailUrl, durationSec } = await inspectVideoFile(objectUrl);
      results.push({
        id: `media-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'video',
        name: file.name,
        caption: cleanTitle,
        url: objectUrl,
        thumbnailUrl,
        lat,
        lng,
        timestamp,
        sequenceOrder: baseSeq + i,
        clipDurationSec: Math.min(8, Math.max(2.5, durationSec)),
        gpsSource,
      });
    }
  }

  return results;
}
