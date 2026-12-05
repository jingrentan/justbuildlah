# Hackathon Submission Copy (Gavel — Gemini · Just BuildLah)

## Demo Video File (< 1 Minute, 1080p MP4)
- Local file ready to upload to YouTube (Unlisted) or Google Drive ("Anyone with the link can view"):
  `/Users/jingrentan/.gemini/antigravity/scratch/roadtrip-reel/RoamReel-Hackathon-Demo.mp4`

## Live Demo & Project Links
- **Live App (Google Cloud Run — `asia-southeast1`):** https://roamreel-studio-1003847157269.asia-southeast1.run.app
- **GitHub Repository:** https://github.com/jingrentan/justbuildlah

---

## Project Description (Ready to Copy & Paste into Gavel)

**What we built:**
RoamReel is a UX-first web studio that transforms raw Google Earth / My Maps `.kml` & `.kmz` route files, geo-tagged photos, and videos into shareable, cinema-grade 1080p/2K road trip videos and mobile-friendly interactive map stories—entirely in the browser with zero API keys required.

**Who it is for:**
Road-trippers, families, motorcyclists, and travel storytellers who want an effortless way to show friends and family *where they went and the exact roads they took*—especially as Google Earth Pro on desktop sunsets. Instead of wrestling with complex GIS software or video editors, travelers simply drag and drop their KML route and camera-roll photos together.

**What judges should pay attention to:**
1. **Google Earth Hybrid Clarity:** Layers high-resolution aerial satellite imagery with highway shields (e.g., `A109`, `Route 1`, `E1`), street names, retained KML `<IconStyle>` pins (with automatic sequential numbering for unnamed pins), and a live GPS/elevation/distance telemetry bar—plus one-click `2D Plan / 3D View` and a `North Fixed` compass lock.
2. **Chronological Multi-Visit Route Matching:** Extracts EXIF GPS from photos and ISO-6709 GPS atoms from `.mp4`/`.mov` phone videos. Using dynamic programming over photo timestamps, RoamReel accurately distinguishes *passing a town early in the journey* vs. *returning to visit the same spot at the end of the trip*—paired with 1-click Map Pinning and Place-Snapping for stripped WhatsApp media.
3. **Smart Slideshow Clustering & Uncropped Framing:** Nearby photos within a customizable distance threshold (e.g., `≤ 2.0 km`) automatically group into smooth slideshows that stay zoomed in at street detail (`16x+`) until the next stop is further away, displaying both portrait and landscape photos 100% uncropped—either paused at stops or while continuously cruising at up to `10 km/s`.
4. **Tile-Synced WebCodecs 1080p/2K Renderer & Mobile HTML Export:** Frame-by-frame WebCodecs H.264 High-Profile encoding (`mp4-muxer`) waits for every satellite and road tile to finish loading before capturing each frame—eliminating missing map patches—alongside a single-file, touch-friendly `.html` interactive map story for phones and desktops.
