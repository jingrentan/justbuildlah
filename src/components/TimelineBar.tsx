import React from 'react';
import {
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { TimelineBeat, TripMedia } from '../types';

interface TimelineBarProps {
  currentTime: number;
  totalDuration: number;
  isPlaying: boolean;
  isRecording: boolean;
  playbackRate: number;
  beats: TimelineBeat[];
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onChangeRate: (rate: number) => void;
  onFitRoute: () => void;
  onJumpStop: (dir: -1 | 1) => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const TimelineBar: React.FC<TimelineBarProps> = ({
  currentTime,
  totalDuration,
  isPlaying,
  isRecording,
  playbackRate,
  beats,
  onTogglePlay,
  onSeek,
  onChangeRate,
  onFitRoute,
  onJumpStop,
}) => {
  const stopBeats = beats.filter((b) => b.kind === 'stop' && b.media);
  const pct = totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0;

  return (
    <div className="bg-slate-900/95 border-t border-white/10 px-4 py-3 select-none">
      <div className="max-w-6xl mx-auto flex flex-col gap-2.5">
        {/* Interactive Storyboard Scrubber with Photo/Video Markers */}
        <div className="relative pt-3 pb-1">
          {/* Stop thumbnail pins above timeline */}
          {stopBeats.map((b) => {
            const m = b.media as TripMedia;
            const midTime = (b.startTime + b.endTime) / 2;
            const leftPct = totalDuration > 0 ? (midTime / totalDuration) * 100 : 0;
            const isActive = currentTime >= b.startTime && currentTime <= b.endTime;

            return (
              <button
                key={b.id}
                type="button"
                disabled={isRecording}
                onClick={() => onSeek(b.startTime + 0.15)}
                title={`${m.caption || m.name} (${formatClock(b.startTime)})`}
                style={{ left: `${leftPct}%` }}
                className={`absolute -top-1 -translate-x-1/2 z-10 w-5 h-5 rounded-full overflow-hidden ring-2 transition cursor-pointer ${
                  isActive
                    ? 'ring-amber-400 scale-125 shadow-lg shadow-amber-400/30'
                    : 'ring-white/60 hover:scale-115'
                }`}
              >
                {m.thumbnailUrl ? (
                  <img
                    src={m.thumbnailUrl}
                    alt={m.caption}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="block w-full h-full bg-sky-400" />
                )}
              </button>
            );
          })}

          {/* Track Background + Stop Highlight Spans */}
          <div className="relative h-2 rounded-full bg-slate-800 overflow-hidden">
            {stopBeats.map((b) => {
              const startPct = (b.startTime / totalDuration) * 100;
              const widthPct = ((b.endTime - b.startTime) / totalDuration) * 100;
              return (
                <div
                  key={`span-${b.id}`}
                  style={{ left: `${startPct}%`, width: `${widthPct}%` }}
                  className="absolute inset-y-0 bg-sky-400/35"
                />
              );
            })}
            <div
              style={{ width: `${pct}%` }}
              className="h-full bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-300 rounded-full"
            />
          </div>

          <input
            type="range"
            min={0}
            max={Math.max(0.1, totalDuration)}
            step={0.02}
            disabled={isRecording}
            value={currentTime}
            onChange={(e) => onSeek(parseFloat(e.target.value))}
            aria-label="Scrub journey timeline"
            className="absolute inset-x-0 top-2.5 h-4 w-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
          />
        </div>

        {/* Transport Controls Row (Google Earth Tour Player + Modern Studio Controls) */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isRecording}
              onClick={() => onSeek(0)}
              title="Restart from beginning"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={isRecording || stopBeats.length === 0}
              onClick={() => onJumpStop(-1)}
              title="Previous photo/video stop"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={isRecording}
              onClick={onTogglePlay}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/20 transition disabled:opacity-40 cursor-pointer"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  <span>Pause Tour</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play Tour</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isRecording || stopBeats.length === 0}
              onClick={() => onJumpStop(1)}
              title="Next photo/video stop"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            <span className="ml-2 font-mono text-xs text-slate-300">
              <span className="text-white font-semibold">{formatClock(currentTime)}</span>
              <span className="text-slate-500"> / {formatClock(totalDuration)}</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Speed Selector */}
            <div className="hidden sm:flex items-center gap-1 bg-slate-950/80 border border-white/10 rounded-lg p-0.5">
              {[0.25, 0.5, 0.75, 1, 1.5].map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={isRecording}
                  onClick={() => onChangeRate(r)}
                  className={`px-2 py-1 rounded-md text-[11px] font-mono transition cursor-pointer ${
                    playbackRate === r
                      ? 'bg-slate-800 text-amber-300 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {r}x
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={isRecording}
              onClick={onFitRoute}
              title="Zoom out to view full road trip route"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-xs text-slate-200 border border-white/10 transition cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden md:inline">Fit Full Route</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
