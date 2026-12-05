# RoamReel — Road Trip Map Video Studio

**RoamReel** turns your `.kml` / `.kmz` route files, geo-tagged photos, and videos into shareable **Google Earth–style road trip videos** so friends and family can clearly see where you went, what roads you took, and the moments along the way.

**Live Demo (Google Cloud Run):** [https://roamreel-studio-1003847157269.asia-southeast1.run.app](https://roamreel-studio-1003847157269.asia-southeast1.run.app)

---

## Quick Start (Running Locally)

```bash
cd /Users/jingrentan/.gemini/antigravity/scratch/roadtrip-reel
npm install
npm run dev
```

Then open **http://localhost:5173/** in your browser (Chrome, Safari, or Edge recommended).

> **Note:** When you first open the app, a **sample road trip** (*Taiping & Air Kuning Heritage Loop*) is pre-loaded so you can click **Play Tour** immediately to see how a finished project looks. As soon as you upload your own KML file (or click **Start Blank**), the demo is automatically replaced with your trip.

---

## Screen Layout at a Glance

| Area | Location | What It Does |
| :--- | :--- | :--- |
| **Upload & Studio Sidebar** | Left panel | Upload KML/photos/videos and organize your trip across 3 tabs: **Places & Path**, **Moments**, and **Director**. |
| **Satellite Cinema Stage** | Center | Live preview of your video frame. Shows satellite imagery, road shields & names, your glowing path, place pins, and photo/video popups. When **Paused**, you can freely drag, zoom, and tilt the map. |
| **Storyboard Timeline Bar** | Bottom | **Play Tour** / **Pause** (`Spacebar`), scrub through time, click circular photo markers on the timeline to jump to a stop, adjust preview speed (`0.5x`–`2x`), or click **Fit Full Route**. |
| **Create & Share Video** | Top-right button | Renders your finished 1080p `.mp4` / `.webm` road trip video, or exports a standalone interactive `.html` map page. |

---

## Step-by-Step User Guide

### Step 0: Export Your KML File & Gather Photos/Videos

#### From Google Earth Pro (Desktop)
1. In Google Earth Pro's **Places** panel on the left, put your route segments (`part 1`, `part 2`, `part 3`, ...) and place pins inside a single **Folder** (or export them individually).
2. Right-click the folder (or route) and choose **Save Place As...**.
3. Save as **`.kml`** or **`.kmz`**.

#### From Google Earth Web or Google My Maps
- Click the menu (`⋮`) on your project/map and select **Export as KML / KMZ** (in My Maps, either `.kmz` or `.kml` works).

#### Choosing Photos & Videos
- **Best Tip:** Use the **original photo and video files** from your phone/camera (via AirDrop, USB, iCloud Photos, or Google Photos download) rather than copies sent over WhatsApp or Telegram. Messaging apps strip out EXIF GPS coordinates (`latitude` & `longitude`), whereas original files snap onto your road automatically!
- *(Don't worry if some files don't have GPS—Step 3 shows how to pin them in one click.)*

---

### Step 1: Upload Your KML, Photos, and Videos

You can load files in **two ways**:
1. **Drag & Drop All at Once:** Select your `.kml` (or `.kmz` / `.gpx`) file(s), photos (`.jpg`, `.png`, `.heic`, `.webp`), and videos (`.mp4`, `.mov`, `.webm`) together and **drop them anywhere onto the browser window**.
2. **Sidebar Buttons (Top-Left):**
   - Click **Upload KML / KMZ** to load your journey paths and places.
   - Click **Photos & Videos** to select your trip media.

> **Multi-File / Multi-Day Trips:** After your first upload clears the demo trip, uploading *additional* `.kml` files appends those new segments (`part 4`, `part 5`, Day 2, etc.) onto your existing trip. To wipe everything and start fresh at any time, click **Start Blank** right beneath the upload buttons.

---

### Step 2: Organize Your Route & Places (`Places & Path` Tab)

Open the **Places & Path** tab in the left sidebar:

1. **Trip Title & Route Summary:** Type your **Trip Title** (e.g., *East Coast Family Drive*), **Roads / Towns** subtitle, and **Date**. These appear on the opening title card and top-left journey badge.
2. **Route Parts (`part 1`, `part 2`, ...):**
   - **Check Driving Order:** KML files sometimes save road segments out of order. Use the **↑** and **↓** arrows on any part to arrange them in chronological order from start to finish.
   - **Rename Parts:** Click directly on any part's name (e.g., rename `part 2` to `Day 1 — Route A109`). The top-left badge in your video updates automatically as the car drives onto each part!
   - **Hide Detours:** Click the **Eye** icon next to any part to exclude it from the route.
   - **Inspect on Map:** Click **Zoom to start** under any part to fly the map camera there.
3. **KML Places:**
   - Every `<Point>` pin from your KML retains its **original KML `<name>` and `<IconStyle>` icon/color** (including Google Earth pushpins, paddles, dining/lodging/park icons, and embedded `.kmz` custom icons).
   - **Unnamed KML Pins:** Any KML pin without a `<name>` is automatically named **`Pin 1`**, **`Pin 2`**, **`Pin 3`**, etc. in the exact order they were placed in your KML file, and you can click any place name in the sidebar to rename it inline.
   - Click the **Eye** icon to hide clutter pins, or click any place row to fly the map camera to it.

---

### Step 3: Match & Caption Photos and Videos (`Moments` Tab)

Open the **Moments** tab in the left sidebar:

#### Automatically Matched Media, Uncropped Framing & `< 2 km` Slideshows
- Photos with EXIF GPS and phone videos with GPS metadata automatically project onto your KML path and sort themselves in journey order (`#1`, `#2`, `#3`... from `km 0.0` to the end).
- **Full Uncropped Portrait & Landscape Framing:** Portrait photos display in a tailored portrait frame without cropping, and landscape photos display in a tailored landscape frame without cropping.
- **Automatic `< 2 km` Photo Slideshows:** Whenever adjacent photos along your route are **less than `2.0 km` apart**, RoamReel automatically groups them into a **Slideshow** (`SLIDESHOW 1 / N`, segmented progress bar) and **stays zoomed in** across those nearby moments—zooming back out to cruising road zoom (`10.6x`) **only when the next photo is more than `2 km` away**.
- **Return Visits / Same Location Later in the Trip:** If your route passes the same town or junction more than once (for example, passing a spot on `part 1` in the morning and returning to visit it at the end of your trip on `part 4`), RoamReel uses your photos' capture timestamps/order to automatically match late-trip photos to the **later visit**.
  - You can also override any photo's timing directly on its card in the **Moments** tab: click **`Visit 1` / `Visit 2`** when multiple passes are detected, or use the **Journey timing** dropdown (`Force onto part 4`, etc.) to assign a photo to a later leg of your trip!
- **Edit Captions:** Click the title text on any moment card to write a story caption (e.g., *"Best bamboo lemang along Route A109"*).
- **Adjust Pin Location:** Click the small **Map Pin** icon on the right side of any card if you want to move its pin to a different spot on the map.

#### Placing Media That Is "Missing GPS"
If any photo or video didn't contain GPS coordinates, it appears in the yellow **Missing GPS** box at the top of the **Moments** tab. You have three easy ways to place it:
1. **📍 Click on Map:** Click this button, then click the exact spot along your road on the map where the photo/video was taken.
2. **Snap to Place...:** Choose one of your KML Places from the dropdown menu to snap the photo directly to that landmark.
3. **Auto-Space Along Route:** Click this button at the top of the yellow box to evenly distribute all unplaced items along your route in one click.

---

### Step 4: Style Your Map, Roads & Camera (`Director` Tab)

Open the **Director** tab in the left sidebar to control how your video looks and feels:

1. **Map Imagery & Roads:**
   - **Google Earth Hybrid *(Recommended)*:** Real satellite terrain + yellow/orange highways, highway shields (`A109`, `1`, `E1`), street names, and town labels so viewers know the exact roads you took.
   - **Street Road Atlas:** Clean Google Maps–style road map for maximum road-name clarity.
   - **Pure Satellite:** Unlabeled aerial imagery.
   - **Dark Expedition:** Dark-mode map that makes the glowing route trail pop.
2. **2D Plan View & North-Lock Compass (On-Map & Director Controls):**
   - **2D Plan / 3D View Toggle (Bottom-Right of Map):** Defaults to flat overhead **2D Plan View** (`0°` pitch) so satellite & road tiles load quickly and you can drag anywhere on the map to pan and explore freely (even during playback!). Click **Follow Path** whenever you want the camera to snap back to tracking your moving vehicle, or click **3D View** for a tilted aerial angle.
   - **Compass & North Fixed (`North Fixed` / `Fix North`, Top-Right of Map):** Click the compass rose or the **North Fixed** pill in the top-right corner of the map to lock (or unlock) the map orientation so your preview and exported video **always face North**. A crisp `N` compass rose is also rendered directly onto the exported video.
3. **Camera Motion:**
   - **Steady Helicopter / Follow:** Smoothly tracks your vehicle along the path.
   - **3D Earth Flyover:** Turns along the road direction when **North Fixed** is unlocked and **3D View** is active.
   - **North-Up 2D Map:** Top-down map view where North is always up.
   - **Full Trip Frame:** Keeps your entire journey zoomed out in one frame while the path animates.
4. **Video Format (Share Target):**
   - **16:9 Widescreen:** Best for YouTube, laptops, TVs, and landscape WhatsApp videos.
   - **9:16 Vertical:** Best for Instagram Reels, TikTok, YouTube Shorts, and WhatsApp Status.
   - **1:1 Square:** Best for social media feed posts.
5. **Photo Display & Slideshow Clustering:**
   - **Pause at Stops vs. Show While Moving:** Choose **Pause at Stops** to have the vehicle stop and zoom in closely on each photo/slideshow, or choose **Show While Moving** to keep your vehicle cruising continuously along the road while photos and slideshows display alongside.
   - **Photo Clustering (Group into Slideshows):** Toggle clustering ON/OFF and set the **Slideshow Distance Threshold** (`0.2 km` up to `15.0 km`, default `2.0 km`) to decide how close photos must be to play together as a slideshow.
6. **Driving Speed, Stop Zoom-In & Visual Layers:**
   - **Driving Speed:** Controls how fast (`0.10 km/s` Slow Scenic up to `10.00 km/s` Fast Highway, default `0.45 km/s`) your vehicle cruises along the map, keeping map tile loading smooth while showing the estimated drive time `(≈ Xs drive)`. You can also choose `0.25x`–`1.5x` on the bottom timeline bar.
   - **Photo / Video Spotlight Hold:** How long (`1.0s`–`6.0s`) each slide/moment stays on screen.
   - **Photo Stop Zoom-In:** Smoothly zooms closely (`+5.2x` closer by default, from `10.6x` cruising zoom into `15.8x` street/building detail) onto the photo's exact spot when **Pause at Stops** is active, staying zoomed in across clustered slideshows and zooming back out only when the next photo is further than your slideshow distance threshold.
   - **Cruising Road Zoom:** Defaults to **`10.6x`** (adjustable from `7.0x` regional highway overview up to `17.0x` street detail).
   - **Traveler Marker & Path Color:** Switch between **Car**, **SUV**, **Arrow**, or **Beacon**, and pick your route highlight color.
   - **Map & Video Layers:** Toggle road labels, KML place pins, the bottom Google Earth GPS/elevation/distance bar, elevation sparkline, or opening title card.

---

### Step 5: Preview & Fine-Tune on the Timeline

Use the **Bottom Timeline Bar** to rehearse your video before exporting:
- Click **Play Tour** (or hit `Spacebar`) to watch the journey from start to finish.
- Click any **circular photo thumbnail** sitting above the timeline bar (or use **|◀** and **▶|**) to jump straight to that photo/video stop.
- Drag the progress bar to scrub forward or backward smoothly.
- When paused, drag on the map to pan, scroll to zoom, or right-click + drag to tilt/rotate in 3D.

---

### Step 6: Export & Share Your Road Trip

When you're happy with the preview, click the gold **Create & Share Video** button in the top-right corner:

1. **True HD / 2K Tile-Synced Road Trip Video (`.MP4`):**
   - Choose **`1080p HD`** (`1920×1080` · `22 Mbps` High-Profile H.264) or **`1440p 2K`** (`2560×1440` · `34 Mbps`), then click **Render Video**.
   - RoamReel renders frame-by-frame on a dedicated Retina WebGL stage using WebCodecs + `mp4-muxer`, **pausing automatically whenever new satellite or road tiles are still downloading** so every captured frame is sharp and free of missing patches without adding stutters to the final 30fps video.
   - Once complete, preview the recorded video right in the dialog and click **Download Video** (or **Share** to send via AirDrop / system share sheet).
2. **Mobile & Web Map Page (`.HTML`):**
   - Click **Mobile & Web Map Page (.html)** to download a single self-contained, mobile-friendly webpage file (optimized for iOS Safari & Android Chrome safe areas, touch pinch-zoom, swipeable photo carousel, uncropped portrait/landscape viewer, `2D Plan / 3D` toggle, North-lock compass, and built-in **Play Tour** scrubber) that friends can open on any phone or laptop.
3. **Enriched Google Earth (`.KML`):**
   - Click **Enriched Google Earth (.kml)** to export your cleaned, ordered route parts and matched photo pins back into a `.kml` file.

---

## Troubleshooting & Tips

- **Road names look too zoomed out during the video:** Go to **Director → Camera Road Zoom** and increase zoom to `14.6x`–`15.6x`, or switch **Camera Motion** to **Steady Helicopter** so highway labels stay upright.
- **My route jumps backward between two parts:** Open **Places & Path → Route Parts** and use the **↑ / ↓** arrows to put your KML segments in the order you drove them.
- **Exported video stutters:** Keep the RoamReel browser tab in the foreground while **Render HD Video Now** runs (browsers throttle background tabs to 1 frame per second), and let map tiles finish loading once during a quick preview before recording.
