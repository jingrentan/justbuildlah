import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const CHROME_PATH =
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const APP_URL = 'http://localhost:5174/';
const OUT_MP4 =
  '/Users/jingrentan/.gemini/antigravity/scratch/roadtrip-reel/RoamReel-Hackathon-Demo.mp4';
const CDP_PORT = 9244;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp(port) {
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) {
        return page.webSocketDebuggerUrl;
      }
    } catch {
      // wait
    }
    await sleep(250);
  }
  throw new Error('Could not connect to Chrome DevTools Protocol');
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
  }
  async ready() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    this.ws.close();
  }
}

async function main() {
  const userDataDir = '/tmp/roamreel-chrome-demo-' + Date.now();
  console.log('Launching headless Chrome at 1920x1080...');

  const chrome = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${userDataDir}`,
      '--window-size=1920,1080',
      '--hide-scrollbars',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--no-first-run',
      '--no-default-browser-check',
      APP_URL,
    ],
    { stdio: 'ignore' }
  );

  try {
    const wsUrl = await connectCdp(CDP_PORT);
    const cdp = new CdpClient(wsUrl);
    await cdp.ready();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false,
    });

    console.log('Waiting for live Studio & Satellite Hybrid map tiles to load...');
    await sleep(4500);

    const snapPngDataUrl = async () => {
      const { data } = await cdp.send('Page.captureScreenshot', {
        format: 'png',
      });
      return `data:image/png;base64,${data}`;
    };

    const clickButtonByText = async (labelSubstring) => {
      await cdp.send('Runtime.evaluate', {
        expression: `(() => {
          const btns = Array.from(document.querySelectorAll('button'));
          const found = btns.find(b => b.textContent && b.textContent.includes(${JSON.stringify(labelSubstring)}));
          if (found) found.click();
        })()`,
      });
      await sleep(750);
    };

    // Slide 1: Places & Path Tab + Satellite Hybrid Stage
    console.log('Capturing Slide 1: Places & Path KML Studio...');
    const s1 = await snapPngDataUrl();

    // Slide 2: Moments Tab (Auto EXIF GPS + Multi-Visit Handling)
    console.log('Capturing Slide 2: Moments & Multi-Visit GPS Matching...');
    await clickButtonByText('Moments (');
    const s2 = await snapPngDataUrl();

    // Slide 3: Director Tab (2D Plan, North Lock, Driving Speed up to 10km/s, Photo Clustering)
    console.log('Capturing Slide 3: Director Controls & Photo Clustering...');
    await clickButtonByText('Director');
    const s3 = await snapPngDataUrl();

    // Slide 4: Export & Share Modal (1080p / 1440p 2K MP4 + Mobile HTML Map)
    console.log('Capturing Slide 4: 1080p/2K Video & Mobile HTML Export Modal...');
    await clickButtonByText('Create & Share Video');
    const s4 = await snapPngDataUrl();

    // Close modal before running offscreen generator
    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const closeBtn = btns.find(b => b.querySelector('svg.lucide-x'));
        if (closeBtn) closeBtn.click();
      })()`,
    });
    await sleep(300);

    const uiSlides = [
      {
        dataUrl: s1,
        badge: 'Step 1 · Multi-Part KML & Places',
        title: 'Drop KML / KMZ Routes with Retained Google Earth Icons & Pins',
        subtitle:
          'Supports multi-part paths (part 1..N), unnamed Pin 1..N ordering, and Satellite + Highway Shields',
        focusX: 0.14,
        focusY: 0.46,
        durationSec: 4.5,
      },
      {
        dataUrl: s2,
        badge: 'Step 2 · Smart EXIF & Video GPS Matching',
        title: 'Snaps Photos & Videos to Your Road — Including Return Visits',
        subtitle:
          'Chronological multi-pass matching distinguishes morning pass vs. end-of-trip return visits at the same town',
        focusX: 0.14,
        focusY: 0.52,
        durationSec: 4.5,
      },
      {
        dataUrl: s3,
        badge: 'Step 3 · Director & Camera Controls',
        title: '2D Plan / 3D View, North-Lock Compass & Custom Photo Clustering',
        subtitle:
          'Set Driving Speed up to 10 km/s, cluster nearby photos into slideshows, or display photos while moving',
        focusX: 0.16,
        focusY: 0.55,
        durationSec: 4.5,
      },
      {
        dataUrl: s4,
        badge: 'Step 4 · Share Anywhere',
        title: 'Export Tile-Synced 1080p / 2K MP4 & Mobile-Friendly HTML Map',
        subtitle:
          'Zero-patch WebCodecs H.264 rendering plus a standalone interactive webpage friends can open on any phone',
        focusX: 0.5,
        focusY: 0.48,
        durationSec: 4.2,
      },
    ];

    console.log('Encoding full 1080p 30fps Hackathon Demo MP4 via WebCodecs...');
    const evalRes = await cdp.send('Runtime.evaluate', {
      expression: `(async () => {
        const mod = await window.__loadDemoGenerator();
        const bytes = await mod.generateHackathonSubmissionMp4(${JSON.stringify(uiSlides)}, (m) => console.log(m));
        // Convert Uint8Array to base64 in chunks
        let binary = '';
        const chunk = 32768;
        for (let i = 0; i < bytes.length; i += chunk) {
          binary += String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, i + chunk)));
        }
        return btoa(binary);
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });

    if (evalRes.exceptionDetails) {
      throw new Error(
        'Browser render failed: ' + JSON.stringify(evalRes.exceptionDetails)
      );
    }

    const b64 = evalRes.result.value;
    const mp4Buf = Buffer.from(b64, 'base64');
    await fs.writeFile(OUT_MP4, mp4Buf);
    console.log(
      `SUCCESS! Wrote ${(mp4Buf.length / (1024 * 1024)).toFixed(2)} MB to ${OUT_MP4}`
    );

    cdp.close();
  } finally {
    chrome.kill('SIGKILL');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
