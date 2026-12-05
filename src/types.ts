export interface LatLngElev {
  lat: number;
  lng: number;
  elev?: number;
  timestamp?: number;
}

export interface RouteSegment {
  id: string;
  name: string;
  description?: string;
  color: string;
  visible: boolean;
  points: LatLngElev[];
  distanceKm: number;
}

export type KmlIconShape =
  | 'paddle'
  | 'pushpin'
  | 'circle'
  | 'diamond'
  | 'star'
  | 'dining'
  | 'coffee'
  | 'lodging'
  | 'park'
  | 'shopping'
  | 'gas'
  | 'parking'
  | 'flag'
  | 'camera';

export interface KmlPlace {
  id: string;
  name: string;
  description?: string;
  lat: number;
  lng: number;
  elev?: number;
  visible: boolean;
  iconHref?: string;
  iconColor?: string;
  iconShape?: KmlIconShape;
  iconScale?: number;
  category?: 'food' | 'viewpoint' | 'town' | 'stay' | 'toll' | 'pin';
  matchedDistanceKm?: number;
  matchedProgress?: number;
  offsetMeters?: number;
}

export type GpsSource =
  | 'exif'
  | 'video-meta'
  | 'kmz'
  | 'manual'
  | 'place-snap'
  | 'demo'
  | 'unplaced';

export interface RouteMatchCandidate {
  passIndex: number;
  progress: number;
  distanceKm: number;
  offsetMeters: number;
  segmentId: string;
  segmentName: string;
  snappedLat: number;
  snappedLng: number;
}

export interface TripMedia {
  id: string;
  type: 'photo' | 'video';
  name: string;
  caption: string;
  locationLabel?: string;
  url: string;
  thumbnailUrl: string;
  lat?: number;
  lng?: number;
  timestamp?: number;
  sequenceOrder?: number;
  clipDurationSec?: number;
  holdSec?: number;
  gpsSource: GpsSource;
  routeCandidates?: RouteMatchCandidate[];
  selectedPassIndex?: number;
  preferredSegmentId?: string;
  matchedProgress?: number;
  matchedDistanceKm?: number;
  offsetMeters?: number;
  matchedSegmentId?: string;
  matchedSegmentName?: string;
}

export type MapStylePreset =
  | 'earth-hybrid'
  | 'maps-road'
  | 'satellite-pure'
  | 'dark-cinema';

export type CameraMode =
  | 'earth-flyover'
  | 'chase-angled'
  | 'top-down'
  | 'overview-static';

export type AspectRatio = '16:9' | '9:16' | '1:1';

export type VehicleType = 'car' | 'suv' | 'motorbike' | 'camper' | 'pulse';

export interface StudioSettings {
  tripTitle: string;
  tripSubtitle: string;
  tripDate: string;
  drivingSpeedKmPerSec: number;
  stopHoldSec: number;
  stopZoomBoost: number;
  mapStyle: MapStylePreset;
  cameraMode: CameraMode;
  aspectRatio: AspectRatio;
  showRoadLabels: boolean;
  showPlaces: boolean;
  showTelemetryHud: boolean;
  showMiniProfile: boolean;
  showIntroCard: boolean;
  pauseAtMedia: boolean;
  enablePhotoClustering: boolean;
  clusterDistanceKm: number;
  routeColor: string;
  routeGlow: boolean;
  vehicleType: VehicleType;
  zoomLevel: number;
  is2DPlanView: boolean;
  lockNorth: boolean;
}

export interface CompiledRoutePoint extends LatLngElev {
  cumDistKm: number;
  progress: number;
  bearing: number;
  segmentId: string;
  segmentName: string;
  segmentColor: string;
}

export interface CompiledRoute {
  points: CompiledRoutePoint[];
  totalDistanceKm: number;
  minElev: number;
  maxElev: number;
  bounds: [[number, number], [number, number]]; // [[minLng, minLat], [maxLng, maxLat]]
}

export interface TimelineBeat {
  id: string;
  kind: 'intro' | 'drive' | 'cluster-glide' | 'stop' | 'outro';
  startTime: number;
  endTime: number;
  startProgress: number;
  endProgress: number;
  media?: TripMedia;
  slideIndex?: number;
  slideCount?: number;
  isFirstInCluster?: boolean;
  isLastInCluster?: boolean;
}

export interface PlaybackFrameState {
  currentTime: number;
  totalDuration: number;
  routeProgress: number; // 0..1
  currentPoint: CompiledRoutePoint | null;
  smoothedBearing: number;
  activeMedia: TripMedia | null;
  mediaCardProgress: number; // 0..1 within active stop
  cameraZoomFactor: number; // 0 = cruising zoom (10.6x), 1 = close-up stop zoom (stays 1 between <2km photos!)
  slideIndex: number;
  slideCount: number;
  isFirstInCluster: boolean;
  isLastInCluster: boolean;
  introProgress: number; // >0 during intro card
  outroProgress: number; // >0 during outro card
  nearbyPlace: KmlPlace | null;
}
