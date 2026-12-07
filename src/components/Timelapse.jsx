// Growth timelapse: his weekly photos played in order with week, age and weight on each frame.
// The same canvas animation is what gets recorded when you save it as a video.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './ui.jsx';
import { list } from '../store.js';
import { pupName } from '../session.js';
import { profile } from '../model.js';
import { downloadPhoto } from '../lib/photos.js';
import { ageLabel, dayKey, fromKey, shortDate } from '../lib/dates.js';

const W = 1080;
const H = 1350;
const HOLD = 1.5; // seconds per photo
const FADE = 0.45;

/** Weight on a day: a weigh-in within 5 days, or a line between the weigh-ins either side. */
function weightOn(date, weights) {
  const t = fromKey(date).getTime();
  const ws = weights.map((w) => ({ t: fromKey(w.date).getTime(), lbs: w.lbs })).sort((a, b) => a.t - b.t);
  if (!ws.length) return null;
  const near = ws.reduce((b, w) => (Math.abs(w.t - t) < Math.abs(b.t - t) ? w : b));
  if (Math.abs(near.t - t) <= 5 * 86400000) return near.lbs;
  const before = [...ws].reverse().find((w) => w.t <= t);
  const after = ws.find((w) => w.t >= t);
  if (before && after && after.t > before.t) return before.lbs + ((t - before.t) / (after.t - before.t)) * (after.lbs - before.lbs);
  return null;
}

async function loadFrames(photos) {
  const weights = list('weight');
  const bday = profile().birthday;
  const frames = [];
  for (const p of photos) {
    const img = await createImageBitmap(await downloadPhoto(p.path));
    const day = dayKey(p.at);
    const lbs = weightOn(day, weights);
    frames.push({
      img,
      big: p.week != null ? `Week ${p.week}` : shortDate(day),
      small: [bday ? ageLabel(bday, day) : shortDate(day), lbs ? `${lbs.toFixed(1)} lb` : null].filter(Boolean).join(' · '),
    });
  }
  return frames;
}

function drawCover(ctx, img, zoom) {
  const s = Math.max(W / img.width, H / img.height) * zoom;
  const w = img.width * s;
  const h = img.height * s;
  ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
}

/** Draws the frame at time t (seconds). Returns false once the timelapse is over. */
function draw(ctx, frames, t, accent) {
  const total = frames.length * HOLD + 1.2; // hold the last frame a beat
  const i = Math.min(frames.length - 1, Math.floor(t / HOLD));
  const local = t - i * HOLD;
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, W, H);
  const zoom = (k, lt) => 1.04 + 0.05 * Math.min(1, lt / (HOLD + FADE)) + (k % 2) * 0.01;
  drawCover(ctx, frames[i].img, zoom(i, local));
  if (i > 0 && local < FADE) {
    ctx.globalAlpha = 1 - local / FADE;
    drawCover(ctx, frames[i - 1].img, zoom(i - 1, HOLD + local));
    ctx.globalAlpha = 1;
  }
  // Caption
  const g = ctx.createLinearGradient(0, H * 0.62, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.6, W, H * 0.4);
  ctx.fillStyle = '#fff';
  ctx.font = "800 112px 'Bricolage Grotesque', system-ui, sans-serif";
  ctx.fillText(frames[i].big, 72, H - 170);
  ctx.font = "700 46px 'Figtree', system-ui, sans-serif";
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText(frames[i].small, 76, H - 100);
  // Name tag
  ctx.font = "800 40px 'Bricolage Grotesque', system-ui, sans-serif";
  const tag = `${pupName()}  pup+`;
  const tw = ctx.measureText(tag).width;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.roundRect(56, 56, tw + 48, 72, 36);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText(`${pupName()}  pup`, 80, 106);
  ctx.fillStyle = accent;
  ctx.fillText('+', 80 + ctx.measureText(`${pupName()}  pup`).width, 106);
  // Progress
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(72, H - 60, W - 144, 6);
  ctx.fillStyle = accent;
  ctx.fillRect(72, H - 60, (W - 144) * Math.min(1, t / (frames.length * HOLD)), 6);
  return t < total;
}

function pickMime() {
  const opts = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  return opts.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
}

export default function Timelapse({ photos, onClose }) {
  const canvas = useRef(null);
  const [frames, setFrames] = useState(null);
  const [err, setErr] = useState('');
  const [state, setState] = useState('loading'); // loading | playing | done | recording
  const [run, setRun] = useState(0);
  const [video, setVideo] = useState(null);
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--paw').trim() || '#ffb45c';

  useEffect(() => {
    loadFrames(photos)
      .then((f) => {
        if (!f.length) throw new Error('No photos loaded');
        setFrames(f);
        setState('playing');
      })
      .catch(() => setErr('Couldn’t load the photos. Check your connection and try again.'));
  }, [photos]);

  // Play (and, when recording, capture) the animation.
  useEffect(() => {
    if (!frames || (state !== 'playing' && state !== 'recording')) return;
    const ctx = canvas.current.getContext('2d');
    let raf;
    let rec;
    let chunks = [];
    const mime = pickMime();
    if (state === 'recording') {
      const stream = canvas.current.captureStream(30);
      rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 6_000_000 } : undefined);
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: rec.mimeType || mime || 'video/webm' });
        const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
        setVideo(new File([blob], `${pupName()}-growing-up.${ext}`, { type: blob.type }));
      };
      rec.start();
    }
    const start = performance.now();
    const tick = (now) => {
      const more = draw(ctx, frames, Math.max(0, (now - start) / 1000), accent);
      if (more) raf = requestAnimationFrame(tick);
      else {
        if (rec && rec.state !== 'inactive') rec.stop();
        setState('done');
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (rec && rec.state !== 'inactive') {
        rec.onstop = null;
        rec.stop();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frames, state, run]);

  // Sharing needs a fresh tap, so it happens from the button that appears once the video is ready.
  const saveVideo = async (file) => {
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `${pupName()} growing up` });
        return;
      }
    } catch {
      /* share cancelled: fall back to download */
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  return createPortal(
    <div className="timelapse" role="dialog" aria-label="Growth timelapse">
      <div className="tl-top">
        <button className="icon-btn" onClick={onClose} aria-label="Close">
          <Icon name="x" />
        </button>
      </div>
      <div className="tl-stage">
        <canvas ref={canvas} width={W} height={H} />
        {state === 'loading' && !err && <div className="tl-msg">Loading {photos.length} photos…</div>}
        {err && <div className="tl-msg">{err}</div>}
        {state === 'recording' && <div className="tl-rec">● Recording</div>}
      </div>
      <div className="tl-actions">
        <button className="btn ghost" disabled={!frames || state === 'recording'} onClick={() => { setState('playing'); setRun((r) => r + 1); }}>
          <Icon name="play" size={16} /> Replay
        </button>
        {video ? (
          <button className="btn primary" onClick={() => saveVideo(video)}>
            Share / save video
          </button>
        ) : (
          <button className="btn primary" disabled={!frames || state === 'recording' || !window.MediaRecorder} onClick={() => setState('recording')}>
            {state === 'recording' ? 'Making video…' : 'Make video'}
          </button>
        )}
      </div>
      {video && <p className="muted small center">Tap Share, then Save Video to put it in Photos.</p>}
      {!window.MediaRecorder && <p className="muted small center">This browser can’t save videos.</p>}
    </div>,
    document.body
  );
}
