import React from 'react';
import {
  Camera,
  Film,
  FolderUp,
  HelpCircle,
  MapPin,
  Sliders,
  X,
} from 'lucide-react';

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GuideModal: React.FC<GuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  const steps = [
    {
      icon: FolderUp,
      color: 'text-amber-300 bg-amber-400/15 border-amber-400/30',
      title: '1. Upload Your KML Route & Places',
      body: 'Export your trip folder or paths from Google Earth / My Maps as a .kml or .kmz file, then click "Upload KML / KMZ" (top-left) or drag & drop it anywhere on the window. Uploading your own KML automatically replaces the demo trip.',
    },
    {
      icon: MapPin,
      color: 'text-emerald-300 bg-emerald-400/15 border-emerald-400/30',
      title: '2. Order Route Parts (Places & Path Tab)',
      body: 'In the "Places & Path" tab, rename your trip title, toggle KML places, and use the ↑ / ↓ arrows on Route Parts (part 1, part 2...) so your road segments play in exact driving order.',
    },
    {
      icon: Camera,
      color: 'text-sky-300 bg-sky-400/15 border-sky-400/30',
      title: '3. Add & Match Photos & Videos (Moments Tab)',
      body: 'Click "Photos & Videos" to upload original camera-roll files. Any photo/video with GPS coordinates snaps automatically onto the nearest point on your KML road! If a file is missing GPS (e.g. from WhatsApp), click "📍 Click on Map" or "Snap to Place..." in the Moments tab.',
    },
    {
      icon: Sliders,
      color: 'text-purple-300 bg-purple-400/15 border-purple-400/30',
      title: '4. Style Roads & Camera (Director Tab)',
      body: 'Keep "Google Earth Hybrid" so viewers see satellite terrain plus highway numbers & road names. Pick 16:9 Widescreen or 9:16 Vertical (Reels/WhatsApp), adjust camera zoom & stop duration, and press "Play Tour" at the bottom to preview.',
    },
    {
      icon: Film,
      color: 'text-rose-300 bg-rose-400/15 border-rose-400/30',
      title: '5. Create & Share Your Video',
      body: 'Click "Create & Share Video" (top-right) → "Render HD Video Now". Keep this tab open while the tour records to 1080p MP4/WebM, or export a standalone Interactive Map (.html) file for friends to explore.',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <div className="w-full max-w-xl rounded-2xl bg-slate-900 border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-slate-950/60">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-bold text-white">
              How to Create Your Road Trip Video
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 max-h-[75vh] overflow-y-auto">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.title}
                className="flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-950/70 border border-white/8"
              >
                <div className={`p-2.5 rounded-xl border shrink-0 ${s.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-xs font-bold text-white">{s.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{s.body}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3.5 border-t border-white/10 bg-slate-950/60 flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            Full step-by-step documentation is also saved in <code className="text-amber-300">README.md</code>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
