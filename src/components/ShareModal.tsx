import React from 'react';
import {
  Check,
  Download,
  FileCode2,
  Film,
  Globe,
  Loader2,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { StudioSettings } from '../types';
import {
  ExportQualityPreset,
  getExportQualityDimensions,
} from '../utils/videoRenderer';

interface ShareModalProps {
  isOpen: boolean;
  settings: StudioSettings;
  exportQuality: ExportQualityPreset;
  isRecording: boolean;
  recordProgress: number; // 0..1
  currentFrame: number;
  totalFrames: number;
  waitingForTiles: boolean;
  recordedVideoUrl: string | null;
  recordedVideoExt: 'mp4' | 'webm';
  recordedVideoBlob: Blob | null;
  totalDurationSec: number;
  totalDistanceKm: number;
  matchedMediaCount: number;
  onChangeQuality: (q: ExportQualityPreset) => void;
  onClose: () => void;
  onStartRecording: () => void;
  onCancelRecording: () => void;
  onExportHtmlStory: () => void;
  onExportKml: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  settings,
  exportQuality,
  isRecording,
  recordProgress,
  currentFrame,
  totalFrames,
  waitingForTiles,
  recordedVideoUrl,
  recordedVideoExt,
  recordedVideoBlob,
  totalDurationSec,
  totalDistanceKm,
  matchedMediaCount,
  onChangeQuality,
  onClose,
  onStartRecording,
  onCancelRecording,
  onExportHtmlStory,
  onExportKml,
}) => {
  if (!isOpen) return null;

  const dims = getExportQualityDimensions(settings.aspectRatio, exportQuality);
  const safeFilename =
    settings.tripTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'road-trip-reel';

  const canWebShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    recordedVideoBlob !== null;

  const handleNativeShare = async () => {
    if (!recordedVideoBlob || !navigator.share) return;
    try {
      const file = new File(
        [recordedVideoBlob],
        `${safeFilename}-${exportQuality}.${recordedVideoExt}`,
        { type: recordedVideoBlob.type }
      );
      await navigator.share({
        title: settings.tripTitle,
        text: `${settings.tripTitle} — ${totalDistanceKm.toFixed(1)} km road trip map video`,
        files: [file],
      });
    } catch {
      // User cancelled share sheet
    }
  };

  const fileSizeMb = recordedVideoBlob
    ? (recordedVideoBlob.size / (1024 * 1024)).toFixed(1)
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <div className="w-full max-w-xl rounded-2xl bg-slate-900 border border-white/15 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-slate-950/60">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Share2 className="w-4 h-4 text-amber-400" />
              <span>Export & Share Your Road Trip</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Tile-synced, zero-patch High-Profile MP4 video & mobile-friendly interactive map
            </p>
          </div>
          {!isRecording && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Primary Video Render Section */}
          <div className="p-4 rounded-xl bg-slate-950/80 border border-amber-400/30 space-y-3.5">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 uppercase tracking-wider">
                  <Film className="w-3.5 h-3.5" />
                  <span>1. True HD Road Trip Video (Tile-Synced)</span>
                </div>
                <div className="text-xs text-slate-300 mt-1">
                  {dims.width}×{dims.height} ({settings.aspectRatio}) ·{' '}
                  {Math.round(dims.bitrate / 1_000_000)} Mbps · ~
                  {Math.round(totalDurationSec)}s · {matchedMediaCount} stops
                </div>
              </div>

              {/* Quality Preset Selector (1080p Full HD vs 1440p 2K) */}
              {!isRecording && (
                <div className="flex items-center p-0.5 rounded-lg bg-slate-900 border border-white/12">
                  {(
                    [
                      { id: '1080p', label: '1080p HD' },
                      { id: '1440p', label: '1440p 2K' },
                    ] as Array<{ id: ExportQualityPreset; label: string }>
                  ).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => onChangeQuality(q.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                        exportQuality === q.id
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {isRecording ? (
              <div className="space-y-3 py-2">
                {/* Visible Live WebGL Render Stage Slot (opacity: 1 so Safari Metal/WebGL always paints!) */}
                <div className="relative w-full h-48 rounded-xl bg-slate-950 border border-white/12 overflow-hidden flex items-center justify-center">
                  <div
                    id="roamreel-export-stage-slot"
                    className="relative flex items-center justify-center w-full h-full overflow-hidden"
                  />
                  <div className="pointer-events-none absolute top-2 left-2.5 px-2 py-0.5 rounded bg-slate-950/80 border border-amber-400/30 text-[10px] font-mono text-amber-300">
                    LIVE {exportQuality.toUpperCase()} TILE-SYNCED STAGE
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-amber-200 font-medium">
                    <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" />
                    <span>
                      {waitingForTiles
                        ? 'Waiting for crisp HD map tiles before capturing frame...'
                        : `Encoding crisp ${exportQuality} frames (${currentFrame} / ${totalFrames})...`}
                    </span>
                  </span>
                  <span className="font-mono font-bold text-amber-300 ml-2">
                    {Math.round(recordProgress * 100)}%
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    style={{ width: `${Math.round(recordProgress * 100)}%` }}
                    className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all duration-150"
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-amber-400" />
                    Frame-by-frame tile sync guarantees zero missing map patches
                  </span>
                  <button
                    type="button"
                    onClick={onCancelRecording}
                    className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-xs text-rose-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : recordedVideoUrl ? (
              <div className="space-y-3">
                <div className="rounded-xl overflow-hidden bg-black border border-white/10 max-h-60 flex justify-center">
                  <video
                    src={recordedVideoUrl}
                    controls
                    playsInline
                    className="max-h-60 w-auto object-contain"
                  />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <a
                    href={recordedVideoUrl}
                    download={`${safeFilename}-${exportQuality}.${recordedVideoExt}`}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shadow-lg transition"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      Download {exportQuality.toUpperCase()} Video (.
                      {recordedVideoExt.toUpperCase()}
                      {fileSizeMb ? ` · ${fileSizeMb} MB` : ''})
                    </span>
                  </a>

                  {canWebShare && (
                    <button
                      type="button"
                      onClick={handleNativeShare}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>Share</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onStartRecording}
                    className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                  >
                    Re-render
                  </button>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] text-emerald-400">
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    True {dims.width}×{dims.height} High-Profile video ready to share!
                  </span>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onStartRecording}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 transition cursor-pointer"
              >
                <Film className="w-4 h-4" />
                <span>
                  Render {exportQuality.toUpperCase()} Video ({dims.width}×{dims.height})
                </span>
              </button>
            )}
          </div>

          {/* Secondary Sharing Formats */}
          <div className="grid sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isRecording}
              onClick={onExportHtmlStory}
              className="p-3.5 rounded-xl bg-slate-950/60 hover:bg-slate-800/80 border border-white/10 hover:border-sky-400/40 text-left transition space-y-1.5 disabled:opacity-40 cursor-pointer"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
                <Globe className="w-4 h-4" />
                <span>Mobile & Web Map Page (.html)</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Mobile-friendly standalone webpage with Play Tour, swipeable photo strip, and
                uncropped photo viewer for phones & laptops.
              </p>
            </button>

            <button
              type="button"
              disabled={isRecording}
              onClick={onExportKml}
              className="p-3.5 rounded-xl bg-slate-950/60 hover:bg-slate-800/80 border border-white/10 hover:border-emerald-400/40 text-left transition space-y-1.5 disabled:opacity-40 cursor-pointer"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <FileCode2 className="w-4 h-4" />
                <span>Enriched Google Earth (.kml)</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Exports your ordered road segments, landmarks, and matched photo pins back to KML.
              </p>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
