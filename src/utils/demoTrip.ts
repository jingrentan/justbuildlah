import { KmlPlace, RouteSegment, TripMedia } from '../types';
import { segmentDistanceKm } from './geo';

function createPostcardDataUrl(
  title: string,
  subtitle: string,
  palette: [string, string, string],
  scene: 'highway' | 'food' | 'hills' | 'lake',
  orientation: 'landscape' | 'portrait' = 'landscape'
): string {
  const canvas = document.createElement('canvas');
  const w = orientation === 'portrait' ? 640 : 960;
  const h = orientation === 'portrait' ? 880 : 640;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, palette[0]);
  grad.addColorStop(0.58, palette[1]);
  grad.addColorStop(1, palette[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Sun / warm glow
  const sunX = w * 0.75;
  const sunY = h * 0.22;
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 240);
  sunGrad.addColorStop(0, 'rgba(255, 248, 214, 0.92)');
  sunGrad.addColorStop(0.35, 'rgba(251, 191, 36, 0.35)');
  sunGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, w, h);

  // Distant Larut / Bintang mountain ridges
  ctx.fillStyle = 'rgba(15, 39, 34, 0.42)';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.6);
  ctx.quadraticCurveTo(w * 0.2, h * 0.4, w * 0.42, h * 0.52);
  ctx.quadraticCurveTo(w * 0.68, h * 0.32, w * 0.86, h * 0.48);
  ctx.lineTo(w, h * 0.43);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(12, 53, 39, 0.72)';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.68);
  ctx.quadraticCurveTo(w * 0.28, h * 0.54, w * 0.55, h * 0.64);
  ctx.quadraticCurveTo(w * 0.8, h * 0.52, w, h * 0.62);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  if (scene === 'highway' || scene === 'hills') {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(w * 0.28, h);
    ctx.quadraticCurveTo(w * 0.46, h * 0.76, w * 0.51, h * 0.62);
    ctx.lineTo(w * 0.56, h * 0.62);
    ctx.quadraticCurveTo(w * 0.61, h * 0.76, w * 0.8, h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 5;
    ctx.setLineDash([20, 14]);
    ctx.beginPath();
    ctx.moveTo(w * 0.54, h);
    ctx.quadraticCurveTo(w * 0.535, h * 0.78, w * 0.535, h * 0.63);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (scene === 'lake') {
    const waterGrad = ctx.createLinearGradient(0, h * 0.65, 0, h);
    waterGrad.addColorStop(0, 'rgba(14, 116, 144, 0.78)');
    waterGrad.addColorStop(1, 'rgba(15, 23, 42, 0.95)');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, h * 0.66, w, h * 0.34);

    ctx.strokeStyle = 'rgba(253, 230, 138, 0.35)';
    ctx.lineWidth = 3;
    for (let y = h * 0.71; y < h - 30; y += 24) {
      ctx.beginPath();
      ctx.moveTo(w * 0.55 - (y - h * 0.68) * 0.3, y);
      ctx.lineTo(w * 0.82 + (y - h * 0.68) * 0.2, y);
      ctx.stroke();
    }
  } else if (scene === 'food') {
    const boxW = w * 0.52;
    const boxX = (w - boxW) / 2;
    const boxY = h * 0.56;
    ctx.fillStyle = '#292524';
    ctx.fillRect(boxX, boxY, boxW, h * 0.28);
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.moveTo(boxX - 24, boxY + 10);
    ctx.lineTo(w / 2, boxY - 62);
    ctx.lineTo(boxX + boxW + 24, boxY + 10);
    ctx.closePath();
    ctx.fill();
    for (let x = boxX + 20; x <= boxX + boxW - 20; x += 42) {
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(x, boxY + 16, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle film vignette & caption stamp
  const vig = ctx.createLinearGradient(0, h - 170, 0, h);
  vig.addColorStop(0, 'rgba(2, 6, 23, 0)');
  vig.addColorStop(1, 'rgba(2, 6, 23, 0.82)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, h - 170, w, 170);

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `600 ${orientation === 'portrait' ? 23 : 26}px Inter, system-ui, sans-serif`;
  ctx.fillText(title, 34, h - 64, w - 68);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.92)';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText(subtitle, 34, h - 34, w - 68);

  return canvas.toDataURL('image/jpeg', 0.9);
}

export function createDemoTrip(): {
  title: string;
  subtitle: string;
  date: string;
  segments: RouteSegment[];
  places: KmlPlace[];
  media: TripMedia[];
} {
  const part1Points = [
    { lat: 4.7568, lng: 100.7204, elev: 24 }, // Toll Plaza Changkat Jering (Exit 146)
    { lat: 4.7635, lng: 100.7212, elev: 25 },
    { lat: 4.7728, lng: 100.7215, elev: 26 },
    { lat: 4.7815, lng: 100.7214, elev: 27 },
    { lat: 4.7891, lng: 100.7218, elev: 28 }, // Changkat Jering Junction (Route 1 / A109)
  ];

  const part2Points = [
    { lat: 4.7891, lng: 100.7218, elev: 28 }, // Turn onto A109 Air Kuning Road
    { lat: 4.7932, lng: 100.7262, elev: 31 },
    { lat: 4.7988, lng: 100.7324, elev: 34 }, // Kampung Banggol Pasir
    { lat: 4.8045, lng: 100.7376, elev: 38 }, // A109 bend
    { lat: 4.8108, lng: 100.7408, elev: 42 },
    { lat: 4.8152, lng: 100.7458, elev: 45 }, // Pak Tam Lemang Air Kuning
    { lat: 4.8202, lng: 100.7512, elev: 49 }, // Warung Restu Ibu
  ];

  const part3Points = [
    { lat: 4.8202, lng: 100.7512, elev: 49 },
    { lat: 4.8256, lng: 100.7565, elev: 54 }, // Air Kuning
    { lat: 4.8315, lng: 100.7602, elev: 58 },
    { lat: 4.8372, lng: 100.7618, elev: 62 }, // Changkat Larut
    { lat: 4.8442, lng: 100.7582, elev: 66 },
    { lat: 4.8495, lng: 100.7518, elev: 59 }, // Taiping Heritage Approach
  ];

  const part4Points = [
    { lat: 4.8495, lng: 100.7518, elev: 59 },
    { lat: 4.8518, lng: 100.7492, elev: 55 }, // Taiping Lake Gardens loop
    { lat: 4.8482, lng: 100.7405, elev: 44 }, // Taiping Town
    { lat: 4.8385, lng: 100.7185, elev: 33 }, // Simpang / Federal Route 1 return
    { lat: 4.8222, lng: 100.7108, elev: 29 }, // Selera Che Sup Gearbox
    { lat: 4.8048, lng: 100.7158, elev: 27 }, // Taman Menteri
    { lat: 4.7891, lng: 100.7218, elev: 28 }, // Back at Changkat Jering
  ];

  const segments: RouteSegment[] = [
    {
      id: 'demo-part-1',
      name: 'part 1 — Exit 146 to Changkat Jering',
      color: '#f59e0b',
      visible: true,
      points: part1Points,
      distanceKm: segmentDistanceKm(part1Points),
    },
    {
      id: 'demo-part-2',
      name: 'part 2 — Jalan Air Kuning (A109)',
      color: '#fbbf24',
      visible: true,
      points: part2Points,
      distanceKm: segmentDistanceKm(part2Points),
    },
    {
      id: 'demo-part-3',
      name: 'part 3 — Air Kuning to Changkat Larut',
      color: '#38bdf8',
      visible: true,
      points: part3Points,
      distanceKm: segmentDistanceKm(part3Points),
    },
    {
      id: 'demo-part-4',
      name: 'part 4 — Taiping Lake & Route 1 Loop',
      color: '#34d399',
      visible: true,
      points: part4Points,
      distanceKm: segmentDistanceKm(part4Points),
    },
  ];

  const places: KmlPlace[] = [
    {
      id: 'pl-1',
      name: 'Toll Plaza Changkat Jering',
      description: 'Exited PLUS E1 Expressway (Exit 146) onto Federal Route 1',
      lat: 4.7568,
      lng: 100.7204,
      elev: 24,
      visible: true,
      iconShape: 'parking',
      iconColor: '#3b82f6',
      category: 'toll',
    },
    {
      id: 'pl-2',
      name: 'Dewan Bunga Raya Changkat',
      description: 'Turned right onto scenic State Route A109 toward Air Kuning',
      lat: 4.7891,
      lng: 100.7218,
      elev: 28,
      visible: true,
      iconShape: 'paddle',
      iconColor: '#38bdf8',
      category: 'town',
    },
    {
      id: 'pl-3',
      name: 'Pak Tam Lemang Air Kuning',
      description: 'Famous roadside bamboo lemang & rendang stop along A109',
      lat: 4.8152,
      lng: 100.7458,
      elev: 45,
      visible: true,
      iconShape: 'dining',
      iconColor: '#f97316',
      category: 'food',
    },
    {
      id: 'pl-4',
      name: 'Maryam Homestay Taiping',
      description: 'Scenic hillside stay near Changkat Larut',
      lat: 4.8372,
      lng: 100.7618,
      elev: 62,
      visible: true,
      iconShape: 'lodging',
      iconColor: '#ec4899',
      category: 'stay',
    },
    {
      id: 'pl-5',
      name: 'Taiping Lake Gardens',
      description: 'Century-old rain trees arching over the scenic lake drive',
      lat: 4.8518,
      lng: 100.7492,
      elev: 55,
      visible: true,
      iconShape: 'park',
      iconColor: '#14b8a6',
      category: 'viewpoint',
    },
    {
      id: 'pl-6',
      name: 'Selera Che Sup Gearbox Kaww',
      description: 'Dinner stop heading south along Federal Route 1',
      lat: 4.8222,
      lng: 100.7108,
      elev: 29,
      visible: true,
      iconShape: 'dining',
      iconColor: '#f97316',
      category: 'food',
    },
  ];

  const card1 = createPostcardDataUrl(
    'Exiting Changkat Jering Toll (E1 → Route 1)',
    "4°45'24.5\"N  100°43'13.4\"E · Morning Rollout",
    ['#0f172a', '#1e3a5f', '#f59e0b'],
    'highway'
  );
  const card2 = createPostcardDataUrl(
    'Pak Tam Lemang along Route A109',
    "4°48'54.7\"N  100°44'44.9\"E · Air Kuning Pitstop",
    ['#1c1917', '#78350f', '#f59e0b'],
    'food'
  );
  const card2b = createPostcardDataUrl(
    'Portrait Shot: Kopi Kampung at Warung Restu Ibu',
    '0.8 km from Lemang stall · Portrait Uncropped',
    ['#1e1b4b', '#9a3412', '#fde047'],
    'food',
    'portrait'
  );
  const card3 = createPostcardDataUrl(
    'Climbing toward Changkat Larut Foothills',
    "4°50'13.9\"N  100°45'42.5\"E · Bukit Larut View",
    ['#064e3b', '#0f766e', '#fde68a'],
    'hills',
    'portrait'
  );
  const card4 = createPostcardDataUrl(
    'Rain Tree Canopy at Taiping Lake Gardens',
    "4°51'06.5\"N  100°44'57.1\"E · Afternoon Loop",
    ['#1e1b4b', '#be185d', '#fbbf24'],
    'lake'
  );
  const card5 = createPostcardDataUrl(
    'Evening Coffee Stop Back at Changkat Jering',
    "4°47'21.1\"N  100°43'18.5\"E · End-of-Trip Return Visit",
    ['#1e1b4b', '#7c2d12', '#fbbf24'],
    'food'
  );

  const media: TripMedia[] = [
    {
      id: 'demo-photo-1',
      type: 'photo',
      name: 'IMG_0845_Changkat_Jering_Morning.jpg',
      caption: 'Passing through Changkat Jering in the morning onto Route A109',
      locationLabel: 'Changkat Jering (Morning Pass)',
      url: card1,
      thumbnailUrl: card1,
      lat: 4.7888,
      lng: 100.7216,
      timestamp: Date.parse('2026-12-05T08:45:00+08:00'),
      sequenceOrder: 1,
      gpsSource: 'demo',
    },
    {
      id: 'demo-photo-2',
      type: 'photo',
      name: 'IMG_0930_Lemang_A109.jpg',
      caption: 'Fresh bamboo lemang stop along Jalan Air Kuning (A109)',
      locationLabel: 'Air Kuning · A109',
      url: card2,
      thumbnailUrl: card2,
      lat: 4.8152,
      lng: 100.7458,
      timestamp: Date.parse('2026-12-05T09:30:00+08:00'),
      sequenceOrder: 2,
      gpsSource: 'demo',
    },
    {
      id: 'demo-photo-2b',
      type: 'photo',
      name: 'IMG_0945_Warung_Restu_Ibu_Portrait.jpg',
      caption: 'Kopi kampung 800m up Route A109 (<2km Slideshow + Portrait)',
      locationLabel: 'Warung Restu Ibu · A109',
      url: card2b,
      thumbnailUrl: card2b,
      lat: 4.8202,
      lng: 100.7512,
      timestamp: Date.parse('2026-12-05T09:45:00+08:00'),
      sequenceOrder: 3,
      gpsSource: 'demo',
    },
    {
      id: 'demo-photo-3',
      type: 'photo',
      name: 'IMG_1115_Changkat_Larut.jpg',
      caption: 'Misty Bukit Larut hills rising beside the road',
      locationLabel: 'Changkat Larut',
      url: card3,
      thumbnailUrl: card3,
      lat: 4.8372,
      lng: 100.7618,
      timestamp: Date.parse('2026-12-05T11:15:00+08:00'),
      sequenceOrder: 4,
      gpsSource: 'demo',
    },
    {
      id: 'demo-photo-4',
      type: 'photo',
      name: 'IMG_1420_Taiping_Lake_Loop.jpg',
      caption: 'Cruising beneath the century-old rain trees before heading south',
      locationLabel: 'Taiping Lake Gardens',
      url: card4,
      thumbnailUrl: card4,
      lat: 4.8518,
      lng: 100.7492,
      timestamp: Date.parse('2026-12-05T14:20:00+08:00'),
      sequenceOrder: 5,
      gpsSource: 'demo',
    },
    {
      id: 'demo-photo-5',
      type: 'photo',
      name: 'IMG_1745_Changkat_Jering_Evening.jpg',
      caption: 'Stopped back at Changkat Jering at the end of our trip for evening tea',
      locationLabel: 'Changkat Jering (Return Visit)',
      url: card5,
      thumbnailUrl: card5,
      lat: 4.7892,
      lng: 100.7219,
      timestamp: Date.parse('2026-12-05T17:45:00+08:00'),
      sequenceOrder: 6,
      gpsSource: 'demo',
    },
  ];

  return {
    title: 'Taiping & Air Kuning Heritage Loop',
    subtitle: 'Changkat Jering · Route A109 · Changkat Larut · Route 1',
    date: 'Dec 2026',
    segments,
    places,
    media,
  };
}
