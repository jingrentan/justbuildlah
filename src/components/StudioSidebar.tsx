import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Film,
  FolderUp,
  ImagePlus,
  Layers,
  MapPin,
  Navigation,
  Repeat,
  Route,
  Sliders,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  AspectRatio,
  CameraMode,
  KmlPlace,
  MapStylePreset,
  RouteSegment,
  StudioSettings,
  TripMedia,
  VehicleType,
} from '../types';

interface StudioSidebarProps {
  segments: RouteSegment[];
  places: KmlPlace[];
  mediaList: TripMedia[];
  totalDistanceKm: number;
  settings: StudioSettings;
  placingMediaId: string | null;
  onUploadJourneyFiles: (files: File[]) => void;
  onUploadMediaFiles: (files: File[]) => void;
  onToggleSegment: (id: string) => void;
  onMoveSegment: (id: string, dir: -1 | 1) => void;
  onRenameSegment: (id: string, name: string) => void;
  onTogglePlace: (id: string) => void;
  onRenamePlace: (id: string, name: string) => void;
  onFocusLocation: (lat: number, lng: number) => void;
  onJumpToMedia: (media: TripMedia) => void;
  onUpdateMediaCaption: (id: string, caption: string) => void;
  onSelectMediaVisit: (
    id: string,
    passIndex?: number,
    preferredSegmentId?: string
  ) => void;
  onDeleteMedia: (id: string) => void;
  onStartMapPinning: (mediaId: string | null) => void;
  onSnapMediaToPlace: (mediaId: string, placeId: string) => void;
  onAutoDistributeUnplaced: () => void;
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
  onResetToDemo: () => void;
  onClearAll: () => void;
}

export const StudioSidebar: React.FC<StudioSidebarProps> = ({
  segments,
  places,
  mediaList,
  totalDistanceKm,
  settings,
  placingMediaId,
  onUploadJourneyFiles,
  onUploadMediaFiles,
  onToggleSegment,
  onMoveSegment,
  onRenameSegment,
  onTogglePlace,
  onRenamePlace,
  onFocusLocation,
  onJumpToMedia,
  onUpdateMediaCaption,
  onSelectMediaVisit,
  onDeleteMedia,
  onStartMapPinning,
  onSnapMediaToPlace,
  onAutoDistributeUnplaced,
  onUpdateSettings,
  onResetToDemo,
  onClearAll,
}) => {
  const [activeTab, setActiveTab] = useState<'route' | 'media' | 'style'>('route');
  const kmlInputRef = useRef<HTMLInputElement>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);

  const matchedMedia = mediaList.filter((m) => m.matchedProgress !== undefined);
  const unplacedMedia = mediaList.filter((m) => m.matchedProgress === undefined);

  return (
    <aside className="w-full lg:w-[370px] xl:w-[395px] shrink-0 bg-slate-900/95 border-r border-white/10 flex flex-col h-full overflow-hidden">
      {/* Quick Upload Action Cards */}
      <div className="p-3.5 border-b border-white/10 bg-slate-950/50 space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => kmlInputRef.current?.click()}
            className="group flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 border border-amber-400/30 text-left transition cursor-pointer"
          >
            <div className="p-2 rounded-lg bg-amber-400/20 text-amber-300 group-hover:scale-105 transition">
              <FolderUp className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-amber-200 truncate">
                Upload KML / KMZ
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                Paths & Places (.kml, .gpx)
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => mediaInputRef.current?.click()}
            className="group flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 border border-sky-400/30 text-left transition cursor-pointer"
          >
            <div className="p-2 rounded-lg bg-sky-400/20 text-sky-300 group-hover:scale-105 transition">
              <ImagePlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-sky-200 truncate">
                Photos & Videos
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                Auto-matches GPS to KML
              </div>
            </div>
          </button>
        </div>

        <input
          ref={kmlInputRef}
          type="file"
          accept=".kml,.kmz,.gpx,.xml"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            if (files.length) onUploadJourneyFiles(files);
            e.target.value = '';
          }}
        />
        <input
          ref={mediaInputRef}
          type="file"
          accept="image/*,video/*,.heic,.heif,.mov,.mp4,.webm"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            if (files.length) onUploadMediaFiles(files);
            e.target.value = '';
          }}
        />

        <div className="flex items-center justify-between text-[11px] text-slate-400 px-0.5">
          <span>Tip: Drag & drop files anywhere</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResetToDemo}
              className="text-amber-300/90 hover:text-amber-200 underline underline-offset-2 cursor-pointer"
            >
              Demo Trip
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={onClearAll}
              className="text-slate-400 hover:text-rose-300 underline underline-offset-2 cursor-pointer"
            >
              Start Blank
            </button>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="grid grid-cols-3 p-1.5 mx-3.5 mt-3 rounded-xl bg-slate-950/80 border border-white/8 text-xs font-medium">
        <button
          type="button"
          onClick={() => setActiveTab('route')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-lg transition cursor-pointer ${
            activeTab === 'route'
              ? 'bg-slate-800 text-amber-300 shadow-sm'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Route className="w-3.5 h-3.5" />
          <span>Places & Path</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('media')}
          className={`relative flex items-center justify-center gap-1.5 py-2 rounded-lg transition cursor-pointer ${
            activeTab === 'media'
              ? 'bg-slate-800 text-sky-300 shadow-sm'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Camera className="w-3.5 h-3.5" />
          <span>Moments ({mediaList.length})</span>
          {unplacedMedia.length > 0 && (
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('style')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-lg transition cursor-pointer ${
            activeTab === 'style'
              ? 'bg-slate-800 text-emerald-300 shadow-sm'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Director</span>
        </button>
      </div>

      {/* Scrollable Tab Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
        {activeTab === 'route' && (
          <>
            {/* Trip Header Quick Edit */}
            <div className="space-y-2 p-3 rounded-xl bg-slate-950/60 border border-white/8">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Trip Title & Route Summary
              </label>
              <input
                type="text"
                value={settings.tripTitle}
                onChange={(e) => onUpdateSettings({ tripTitle: e.target.value })}
                placeholder="e.g. Perak Road Trip 2026"
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-sm font-semibold text-white focus:outline-none focus:border-amber-400"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={settings.tripSubtitle}
                  onChange={(e) => onUpdateSettings({ tripSubtitle: e.target.value })}
                  placeholder="Roads / Towns"
                  className="col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs text-slate-300 focus:outline-none focus:border-amber-400"
                />
                <input
                  type="text"
                  value={settings.tripDate}
                  onChange={(e) => onUpdateSettings({ tripDate: e.target.value })}
                  placeholder="Date"
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs text-slate-300 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* KML Route Parts (inspired by Google Earth 'part 1, part 2, part 3...') */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-amber-400" />
                  <span>Route Parts ({segments.length})</span>
                </h3>
                <span className="text-[11px] font-mono text-amber-300">
                  {segments
                    .filter((s) => s.visible)
                    .reduce((acc, s) => acc + s.distanceKm, 0)
                    .toFixed(1)}{' '}
                  km total
                </span>
              </div>

              {segments.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-white/15 text-center text-xs text-slate-400">
                  No KML path uploaded yet. Drop a <code className="text-amber-300">.kml</code> or{' '}
                  <code className="text-amber-300">.kmz</code> file with your road trip path!
                </div>
              ) : (
                <div className="space-y-1.5">
                  {segments.map((seg, idx) => (
                    <div
                      key={seg.id}
                      className={`group flex items-center gap-2 p-2 rounded-xl border transition ${
                        seg.visible
                          ? 'bg-slate-950/65 border-white/10 hover:border-white/20'
                          : 'bg-slate-950/30 border-white/5 opacity-55'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleSegment(seg.id)}
                        title={seg.visible ? 'Hide segment' : 'Show segment'}
                        className="p-1 text-slate-400 hover:text-white cursor-pointer"
                      >
                        {seg.visible ? (
                          <Eye className="w-3.5 h-3.5 text-amber-400" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />

                      <div className="flex-1 min-w-0">
                        <input
                          type="text"
                          value={seg.name}
                          onChange={(e) => onRenameSegment(seg.id, e.target.value)}
                          className="w-full bg-transparent text-xs font-medium text-slate-100 focus:outline-none focus:text-amber-300 truncate"
                        />
                        <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono">
                          <span>{seg.distanceKm.toFixed(2)} km</span>
                          <span>·</span>
                          <button
                            type="button"
                            onClick={() => {
                              if (seg.points[0]) {
                                onFocusLocation(seg.points[0].lat, seg.points[0].lng);
                              }
                            }}
                            className="hover:text-amber-300 cursor-pointer"
                          >
                            Zoom to start
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 opacity-70 group-hover:opacity-100">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMoveSegment(seg.id, -1)}
                          title="Move earlier in journey"
                          className="p-1 rounded hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === segments.length - 1}
                          onClick={() => onMoveSegment(seg.id, 1)}
                          title="Move later in journey"
                          className="p-1 rounded hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* KML Places / Waypoints */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                  <span>KML Places ({places.length})</span>
                </h3>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ showPlaces: !settings.showPlaces })}
                  className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                >
                  {settings.showPlaces ? 'Hide All on Map' : 'Show All on Map'}
                </button>
              </div>

              {places.length === 0 ? (
                <div className="p-3 rounded-xl bg-slate-950/40 border border-white/5 text-xs text-slate-500">
                  Placemark pins inside your KML file will appear here.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {places.map((pl) => {
                    const glyph =
                      pl.iconShape === 'dining'
                        ? '🍴'
                        : pl.iconShape === 'coffee'
                        ? '☕'
                        : pl.iconShape === 'lodging'
                        ? '🛏'
                        : pl.iconShape === 'park'
                        ? '🌲'
                        : pl.iconShape === 'shopping'
                        ? '🛍'
                        : pl.iconShape === 'parking'
                        ? 'P'
                        : pl.iconShape === 'pushpin'
                        ? '📌'
                        : pl.iconShape === 'star'
                        ? '★'
                        : '•';
                    return (
                      <div
                        key={pl.id}
                        onClick={() => onFocusLocation(pl.lat, pl.lng)}
                        className="flex items-start gap-2.5 p-2 rounded-xl bg-slate-950/55 hover:bg-slate-800/70 border border-white/8 transition cursor-pointer"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePlace(pl.id);
                          }}
                          className="mt-1 text-slate-400 hover:text-white cursor-pointer"
                        >
                          {pl.visible ? (
                            <Eye className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {/* Retained KML Place Icon Badge */}
                        <div
                          className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0 mt-0.5 ring-1 ring-white/30 shadow-sm overflow-hidden"
                          style={{ backgroundColor: pl.iconColor || '#38bdf8' }}
                          title={pl.iconHref || 'KML Place Icon'}
                        >
                          {pl.iconHref &&
                          !/maps\.google\.com|earth\.google\.com/i.test(pl.iconHref) ? (
                            <img
                              src={pl.iconHref}
                              alt=""
                              className="w-4 h-4 object-contain"
                            />
                          ) : (
                            <span>{glyph}</span>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <input
                            type="text"
                            value={pl.name}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => onRenamePlace(pl.id, e.target.value)}
                            className="w-full bg-transparent text-xs font-medium text-slate-100 focus:outline-none focus:text-amber-300 truncate"
                          />
                          {pl.description && (
                            <div className="text-[11px] text-slate-400 line-clamp-1">
                              {pl.description}
                            </div>
                          )}
                          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                            {pl.matchedDistanceKm !== undefined
                              ? `Route km ${pl.matchedDistanceKm.toFixed(1)}`
                              : `${pl.lat.toFixed(4)}, ${pl.lng.toFixed(4)}`}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'media' && (
          <div className="space-y-4">
            {/* Unplaced Media Helper Card */}
            {unplacedMedia.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/35 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-200">
                    {unplacedMedia.length} item{unplacedMedia.length > 1 ? 's' : ''} missing GPS
                  </span>
                  <button
                    type="button"
                    onClick={onAutoDistributeUnplaced}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 text-[11px] font-medium text-amber-200 cursor-pointer"
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>Auto-Space Along Route</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Some photos/videos had GPS stripped (e.g. shared via chat). Click{' '}
                  <strong className="text-amber-300">Pin on Map</strong> or snap to a KML Place:
                </p>

                <div className="space-y-2">
                  {unplacedMedia.map((m) => {
                    const isPinning = placingMediaId === m.id;
                    return (
                      <div
                        key={m.id}
                        className="p-2 rounded-lg bg-slate-950/80 border border-white/10 space-y-2"
                      >
                        <div className="flex items-center gap-2.5">
                          {m.thumbnailUrl ? (
                            <img
                              src={m.thumbnailUrl}
                              alt={m.name}
                              className="w-11 h-11 rounded-lg object-cover shrink-0 bg-slate-800"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-lg bg-slate-800 flex items-center justify-center">
                              <Film className="w-4 h-4 text-slate-400" />
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-medium text-white truncate">
                              {m.caption || m.name}
                            </div>
                            <div className="text-[10px] text-amber-300">No EXIF Lat/Lng</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteMedia(m.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onStartMapPinning(isPinning ? null : m.id)}
                            className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                              isPinning
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-slate-800 hover:bg-slate-700 text-amber-200'
                            }`}
                          >
                            {isPinning ? 'Cancel Map Click' : '📍 Click on Map'}
                          </button>

                          {places.length > 0 && (
                            <select
                              defaultValue=""
                              onChange={(e) => {
                                if (e.target.value) {
                                  onSnapMediaToPlace(m.id, e.target.value);
                                }
                              }}
                              className="flex-1 py-1.5 px-2 rounded-lg bg-slate-800 text-[11px] text-slate-200 border border-white/10 focus:outline-none"
                            >
                              <option value="" disabled>
                                Snap to Place...
                              </option>
                              {places.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Matched Journey Media List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>Matched Along Route ({matchedMedia.length})</span>
                </h3>
                <button
                  type="button"
                  onClick={() => mediaInputRef.current?.click()}
                  className="text-[11px] text-sky-300 hover:text-sky-200 cursor-pointer"
                >
                  + Add More
                </button>
              </div>

              {matchedMedia.length === 0 ? (
                <div className="p-5 rounded-xl border border-dashed border-white/15 text-center space-y-2">
                  <Camera className="w-6 h-6 text-slate-500 mx-auto" />
                  <div className="text-xs font-medium text-slate-300">
                    Upload Road Trip Photos & Videos
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Photos with GPS (EXIF) and phone videos automatically snap to the exact road you
                    drove on your KML path.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {matchedMedia.map((m, idx) => (
                    <div
                      key={m.id}
                      onClick={() => onJumpToMedia(m)}
                      className="group p-2.5 rounded-xl bg-slate-950/65 hover:bg-slate-800/75 border border-white/10 hover:border-sky-400/40 transition cursor-pointer space-y-2"
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="relative w-16 h-12 rounded-lg overflow-hidden shrink-0 bg-slate-800 ring-1 ring-white/10">
                          {m.thumbnailUrl ? (
                            <img
                              src={m.thumbnailUrl}
                              alt={m.caption}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Film className="w-4 h-4 text-slate-400" />
                            </div>
                          )}
                          <span className="absolute top-1 left-1 px-1.5 py-0.2 rounded bg-slate-950/85 text-[9px] font-mono font-bold text-amber-300">
                            #{idx + 1}
                          </span>
                        </div>

                        <div className="flex-1 min-w-0">
                          <input
                            type="text"
                            value={m.caption}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => onUpdateMediaCaption(m.id, e.target.value)}
                            placeholder="Add a caption for this stop..."
                            className="w-full bg-transparent text-xs font-semibold text-white focus:outline-none focus:text-amber-300 truncate"
                          />
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono text-slate-400 mt-0.5">
                            <span className="text-sky-300">
                              km {(m.matchedDistanceKm ?? 0).toFixed(1)}
                            </span>
                            {m.matchedSegmentName && (
                              <span className="truncate max-w-[140px]">
                                · {m.matchedSegmentName}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between mt-1">
                            <span className="text-[10px] text-emerald-400/90">
                              {m.gpsSource === 'exif'
                                ? `✓ EXIF GPS (${m.offsetMeters ?? 0}m from road)`
                                : m.gpsSource === 'video-meta'
                                ? `✓ Video GPS (${m.offsetMeters ?? 0}m from road)`
                                : m.gpsSource === 'manual'
                                ? '✓ Pinned on map'
                                : m.gpsSource === 'place-snap'
                                ? '✓ Snapped to KML Place'
                                : '✓ Matched to KML path'}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col items-center gap-1">
                          <button
                            type="button"
                            title="Re-pin location on map"
                            onClick={(e) => {
                              e.stopPropagation();
                              onStartMapPinning(placingMediaId === m.id ? null : m.id);
                            }}
                            className={`p-1 rounded hover:bg-white/10 cursor-pointer ${
                              placingMediaId === m.id ? 'text-amber-400' : 'text-slate-400'
                            }`}
                          >
                            <MapPin className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Remove media"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteMedia(m.id);
                            }}
                            className="p-1 rounded hover:bg-white/10 text-slate-500 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Multi-Visit & Later-in-Journey Assignment Controls */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="pt-1.5 border-t border-white/8 flex flex-col gap-1.5"
                      >
                        {m.routeCandidates && m.routeCandidates.length > 1 && (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1 text-[10px] font-semibold text-amber-300">
                              <Repeat className="w-3 h-3" />
                              <span>
                                Visited {m.routeCandidates.length}x on route — pick which visit:
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {m.routeCandidates.map((cand, cIdx) => {
                                const isSelected =
                                  !m.preferredSegmentId &&
                                  (m.selectedPassIndex === cIdx ||
                                    (m.selectedPassIndex === undefined &&
                                      Math.abs((m.matchedProgress ?? 0) - cand.progress) <
                                        0.005));
                                return (
                                  <button
                                    key={cand.passIndex}
                                    type="button"
                                    onClick={() =>
                                      onSelectMediaVisit(m.id, cIdx, undefined)
                                    }
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono transition cursor-pointer ${
                                      isSelected
                                        ? 'bg-amber-400 text-slate-950 font-bold'
                                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                                    }`}
                                  >
                                    Visit {cIdx + 1} · km {cand.distanceKm.toFixed(1)}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {segments.filter((s) => s.visible).length > 1 && (
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="text-slate-400 shrink-0">
                              Journey timing:
                            </span>
                            <select
                              value={m.preferredSegmentId || 'auto'}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === 'auto') {
                                  onSelectMediaVisit(m.id, undefined, undefined);
                                } else {
                                  onSelectMediaVisit(m.id, undefined, val);
                                }
                              }}
                              className="flex-1 min-w-0 py-0.5 px-1.5 rounded bg-slate-900 text-slate-200 border border-white/10 focus:outline-none focus:border-amber-400 truncate cursor-pointer"
                            >
                              <option value="auto">
                                Auto (Photo Time / Closest Road)
                              </option>
                              {segments
                                .filter((s) => s.visible)
                                .map((seg) => (
                                  <option key={seg.id} value={seg.id}>
                                    Force onto {seg.name}
                                  </option>
                                ))}
                            </select>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'style' && (
          <div className="space-y-4">
            {/* Map Base Style */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-amber-400" />
                <span>Map Imagery & Roads</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      id: 'earth-hybrid',
                      title: 'Google Earth Hybrid',
                      desc: 'Satellite + Roads & Shields',
                    },
                    {
                      id: 'maps-road',
                      title: 'Street Road Atlas',
                      desc: 'Crisp highways & towns',
                    },
                    {
                      id: 'satellite-pure',
                      title: 'Pure Satellite',
                      desc: 'Clean aerial terrain',
                    },
                    {
                      id: 'dark-cinema',
                      title: 'Dark Expedition',
                      desc: 'High-contrast neon trail',
                    },
                  ] as Array<{ id: MapStylePreset; title: string; desc: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ mapStyle: opt.id })}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      settings.mapStyle === opt.id
                        ? 'bg-amber-500/15 border-amber-400 text-white'
                        : 'bg-slate-950/60 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.title}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* 2D Plan View & North Compass Orientation Controls */}
            <div className="p-3 rounded-xl bg-slate-950/60 border border-amber-400/25 space-y-2.5">
              <div className="text-xs font-semibold text-amber-200 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-amber-400" />
                <span>View Mode & Compass Orientation</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ is2DPlanView: true })}
                  className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                    settings.is2DPlanView
                      ? 'bg-amber-500/15 border-amber-400 text-white'
                      : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-semibold">2D Plan View</div>
                  <div className="text-[10px] text-slate-400">Flat overhead, fast tiles</div>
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
                  className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                    !settings.is2DPlanView
                      ? 'bg-sky-500/15 border-sky-400 text-white'
                      : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-semibold">3D Angled View</div>
                  <div className="text-[10px] text-slate-400">Tilted aerial perspective</div>
                </button>
              </div>

              <label className="flex items-center justify-between pt-1 text-xs text-slate-200 cursor-pointer">
                <span>Always Face North in Video (Compass Lock)</span>
                <input
                  type="checkbox"
                  checked={settings.lockNorth}
                  onChange={(e) => onUpdateSettings({ lockNorth: e.target.checked })}
                  className="rounded accent-amber-400 w-4 h-4 cursor-pointer"
                />
              </label>
            </div>

            {/* Camera Director Mode */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-sky-400" />
                <span>Camera Motion</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      id: 'earth-flyover',
                      title: '3D Earth Flyover',
                      desc: 'Banks along road direction',
                    },
                    {
                      id: 'chase-angled',
                      title: 'Steady Helicopter',
                      desc: 'Keeps road labels readable',
                    },
                    {
                      id: 'top-down',
                      title: 'North-Up 2D Map',
                      desc: 'Classic navigation orientation',
                    },
                    {
                      id: 'overview-static',
                      title: 'Full Trip Frame',
                      desc: 'Shows entire route at once',
                    },
                  ] as Array<{ id: CameraMode; title: string; desc: string }>
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => onUpdateSettings({ cameraMode: cam.id })}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      settings.cameraMode === cam.id
                        ? 'bg-sky-500/15 border-sky-400 text-white'
                        : 'bg-slate-950/60 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-semibold">{cam.title}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{cam.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Video Aspect Ratio */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Video Format (Share Target)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: '16:9', label: '16:9 Widescreen', sub: 'YouTube / Chat' },
                    { id: '9:16', label: '9:16 Vertical', sub: 'Reels / Stories' },
                    { id: '1:1', label: '1:1 Square', sub: 'Feed Post' },
                  ] as Array<{ id: AspectRatio; label: string; sub: string }>
                ).map((ar) => (
                  <button
                    key={ar.id}
                    type="button"
                    onClick={() => onUpdateSettings({ aspectRatio: ar.id })}
                    className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                      settings.aspectRatio === ar.id
                        ? 'bg-emerald-500/15 border-emerald-400 text-white'
                        : 'bg-slate-950/60 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-semibold">{ar.label}</div>
                    <div className="text-[10px] text-slate-400">{ar.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Photo Display Behavior & Slideshow Clustering Card */}
            <div className="p-3 rounded-xl bg-slate-950/60 border border-sky-400/25 space-y-3">
              <div className="text-xs font-semibold text-sky-200 flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-sky-400" />
                <span>Photo Display & Slideshow Clustering</span>
              </div>

              {/* Pause at Stops vs Show While Moving */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ pauseAtMedia: true })}
                  className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                    settings.pauseAtMedia
                      ? 'bg-sky-500/15 border-sky-400 text-white'
                      : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-semibold">Pause at Stops</div>
                  <div className="text-[10px] text-slate-400">
                    Stop & zoom in on photos
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ pauseAtMedia: false })}
                  className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                    !settings.pauseAtMedia
                      ? 'bg-amber-500/15 border-amber-400 text-white'
                      : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-semibold">Show While Moving</div>
                  <div className="text-[10px] text-slate-400">
                    Display photos while driving
                  </div>
                </button>
              </div>

              {/* Photo Clustering Toggle */}
              <label className="flex items-center justify-between pt-0.5 text-xs text-slate-200 cursor-pointer">
                <span>Photo Clustering (Group into Slideshows)</span>
                <input
                  type="checkbox"
                  checked={settings.enablePhotoClustering ?? true}
                  onChange={(e) =>
                    onUpdateSettings({ enablePhotoClustering: e.target.checked })
                  }
                  className="rounded accent-sky-400 w-4 h-4 cursor-pointer"
                />
              </label>

              {/* Cluster Distance Slider */}
              {(settings.enablePhotoClustering ?? true) && (
                <div className="pt-0.5">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-300">
                      Slideshow Distance Threshold
                    </span>
                    <span className="font-mono text-sky-300">
                      ≤ {(settings.clusterDistanceKm ?? 2.0).toFixed(1)} km
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={15.0}
                    step={0.2}
                    value={settings.clusterDistanceKm ?? 2.0}
                    onChange={(e) =>
                      onUpdateSettings({
                        clusterDistanceKm: Number(e.target.value),
                      })
                    }
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                  <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">
                    Photos within{' '}
                    <span className="text-sky-300 font-mono">
                      {(settings.clusterDistanceKm ?? 2.0).toFixed(1)} km
                    </span>{' '}
                    play as a slideshow
                    {settings.pauseAtMedia
                      ? ' and stay zoomed in until the next photo is further away.'
                      : ' while your vehicle continues cruising.'}
                  </p>
                </div>
              )}
            </div>

            {/* Driving Speed & Camera Zoom Sliders */}
            <div className="p-3 rounded-xl bg-slate-950/60 border border-white/10 space-y-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">Driving Speed</span>
                  <span className="font-mono text-amber-300">
                    {settings.drivingSpeedKmPerSec.toFixed(2)} km/s{' '}
                    <span className="text-slate-400">
                      (≈{' '}
                      {Math.max(
                        2,
                        Math.round(
                          totalDistanceKm /
                            Math.max(0.08, settings.drivingSpeedKmPerSec)
                        )
                      )}
                      s drive)
                    </span>
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={10.0}
                  step={0.05}
                  value={settings.drivingSpeedKmPerSec}
                  onChange={(e) =>
                    onUpdateSettings({
                      drivingSpeedKmPerSec: Number(e.target.value),
                    })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
                  <span>Slow (0.10 km/s)</span>
                  <span>5.0 km/s</span>
                  <span>Fast (10.0 km/s)</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">Photo / Video Spotlight Hold</span>
                  <span className="font-mono text-amber-300">{settings.stopHoldSec.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={1.0}
                  max={6.0}
                  step={0.5}
                  value={settings.stopHoldSec}
                  onChange={(e) =>
                    onUpdateSettings({ stopHoldSec: Number(e.target.value) })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">Photo Stop Zoom-In</span>
                  <span className="font-mono text-emerald-300">
                    +{(settings.stopZoomBoost ?? 5.2).toFixed(1)}x closer
                  </span>
                </div>
                <input
                  type="range"
                  min={1.5}
                  max={7.5}
                  step={0.2}
                  value={settings.stopZoomBoost ?? 5.2}
                  onChange={(e) =>
                    onUpdateSettings({ stopZoomBoost: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">Cruising Road Zoom</span>
                  <span className="font-mono text-sky-300">{settings.zoomLevel.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={7.0}
                  max={17.0}
                  step={0.2}
                  value={settings.zoomLevel}
                  onChange={(e) =>
                    onUpdateSettings({ zoomLevel: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>
            </div>

            {/* Traveler Marker & Route Color */}
            <div className="p-3 rounded-xl bg-slate-950/60 border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-300">Traveler Marker</span>
                <div className="flex gap-1">
                  {(
                    [
                      { id: 'car', label: 'Car' },
                      { id: 'suv', label: 'SUV' },
                      { id: 'motorbike', label: 'Arrow' },
                      { id: 'pulse', label: 'Beacon' },
                    ] as Array<{ id: VehicleType; label: string }>
                  ).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onUpdateSettings({ vehicleType: v.id })}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                        settings.vehicleType === v.id
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-300">Path Highlight Color</span>
                <div className="flex items-center gap-1.5">
                  {['#fbbf24', '#38bdf8', '#34d399', '#fb7185', '#f97316', '#a78bfa'].map(
                    (hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onUpdateSettings({ routeColor: hex })}
                        className={`w-5 h-5 rounded-full transition cursor-pointer ${
                          settings.routeColor === hex
                            ? 'ring-2 ring-white scale-110'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    )
                  )}
                </div>
              </div>
            </div>

            {/* HUD Layer Toggles (like Google Earth Layers!) */}
            <div className="p-3 rounded-xl bg-slate-950/60 border border-white/10 space-y-2">
              <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 mb-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Map & Video Layers</span>
              </div>
              {(
                [
                  { key: 'showRoadLabels', label: 'Highway Shields & Road Names' },
                  { key: 'showPlaces', label: 'KML Place Pins & Labels' },
                  { key: 'showTelemetryHud', label: 'Google Earth GPS & Distance Bar' },
                  { key: 'showMiniProfile', label: 'Elevation & Route Sparkline' },
                  { key: 'showIntroCard', label: 'Opening Trip Title Card' },
                ] as Array<{ key: keyof StudioSettings; label: string }>
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between py-1 text-xs text-slate-300 cursor-pointer"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(settings[item.key])}
                    onChange={(e) =>
                      onUpdateSettings({ [item.key]: e.target.checked } as Partial<StudioSettings>)
                    }
                    className="rounded accent-amber-400 w-4 h-4 cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
