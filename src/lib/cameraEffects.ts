// Camera effects drawn on a <canvas> over the live camera. The canvas is what gets recorded,
// so an effect is part of the published video or photo.

export type EffectId = 'none' | 'neon' | 'glitch' | 'vhs' | 'film' | 'glasses' | 'lasers' | 'quiz';
export type EffectTabId = 'trend' | 'neon' | 'face' | 'tests';

export const EFFECT_TABS: { id: EffectTabId; label: string }[] = [
  { id: 'trend', label: 'В тренде' },
  { id: 'neon', label: 'Неон' },
  { id: 'face', label: 'Лицо / AR' },
  { id: 'tests', label: 'Тесты' },
];

export type CameraEffect = { id: Exclude<EffectId, 'none'>; label: string; icon: string; swatch: string; tabs: EffectTabId[]; needsFace: boolean };

export const CAMERA_EFFECTS: CameraEffect[] = [
  { id: 'neon', label: 'Неон Flash', icon: '⚡', swatch: 'linear-gradient(135deg,#22d3ee,#a855f7,#ec4899)', tabs: ['trend', 'neon'], needsFace: false },
  { id: 'glitch', label: 'Глитч RGB', icon: '📺', swatch: 'linear-gradient(135deg,#ef4444,#111827,#06b6d4)', tabs: ['trend', 'neon'], needsFace: false },
  { id: 'vhs', label: 'VHS 90-е', icon: '📼', swatch: 'linear-gradient(135deg,#312e81,#7c3aed,#f472b6)', tabs: ['trend'], needsFace: false },
  { id: 'film', label: 'Киноплёнка', icon: '🎞️', swatch: 'linear-gradient(135deg,#292524,#a8a29e,#44403c)', tabs: ['trend'], needsFace: false },
  { id: 'glasses', label: 'Неоновые очки', icon: '🕶️', swatch: 'linear-gradient(135deg,#0f172a,#22d3ee,#f0abfc)', tabs: ['neon', 'face'], needsFace: true },
  { id: 'lasers', label: 'Лазеры из глаз', icon: '🔴', swatch: 'linear-gradient(135deg,#450a0a,#ef4444,#fecaca)', tabs: ['trend', 'face'], needsFace: true },
  { id: 'quiz', label: 'Кто ты в 2027?', icon: '🎰', swatch: 'linear-gradient(135deg,#7c3aed,#ec4899,#fde047)', tabs: ['trend', 'tests'], needsFace: true },
];

export function effectsForTab(tab: EffectTabId): CameraEffect[] {
  return CAMERA_EFFECTS.filter((effect) => effect.tabs.includes(tab));
}

export const QUIZ_TITLE = 'Кто ты в 2027?';
export const QUIZ_ANSWERS = [
  'Миллионер 💸',
  'Звезда Flash ⚡',
  'Путешественник ✈️',
  'Гений ИИ 🤖',
  'Чемпион 🏆',
  'Душа вечеринок 🪩',
  'Космонавт 🚀',
  'Хозяин котокафе 🐱',
  'Главный герой 🎬',
  'Крипто-магнат 🪙',
];
/** The roulette spins this long and then stops on one answer. */
export const QUIZ_SPIN_SECONDS = 3;

/** Answer shown `elapsed` seconds after the spin started: it runs through the list, slows down and lands on `pick`. */
export function quizAnswerAt(elapsed: number, pick: number): { text: string; settled: boolean } {
  const total = QUIZ_ANSWERS.length;
  if (elapsed >= QUIZ_SPIN_SECONDS) return { text: QUIZ_ANSWERS[pick % total] ?? '', settled: true };
  const step = Math.floor(18 * elapsed - 2.5 * elapsed * elapsed);
  return { text: QUIZ_ANSWERS[step % total] ?? '', settled: false };
}

/* ---------- face tracking ---------- */

type NormFace = { x: number; y: number; w: number; h: number; ax: number; ay: number; bx: number; by: number };
type FaceTracker = { detect: (video: HTMLVideoElement, now: number) => NormFace | null };

const VISION_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

let trackerPromise: Promise<FaceTracker | null> | null = null;

/** Loads the on-device face finder once. Resolves to null when it cannot load; effects then assume a centred face. */
export function loadFaceTracker(): Promise<FaceTracker | null> {
  trackerPromise ??= (async (): Promise<FaceTracker | null> => {
    try {
      const vision = await import('@mediapipe/tasks-vision');
      const files = await vision.FilesetResolver.forVisionTasks(VISION_WASM);
      const detector = await vision.FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: FACE_MODEL }, runningMode: 'VIDEO' });
      return {
        detect(video, now) {
          const found = detector.detectForVideo(video, now).detections[0];
          const box = found?.boundingBox;
          const a = found?.keypoints[0];
          const b = found?.keypoints[1];
          if (!box || !a || !b) return null;
          const vw = video.videoWidth || 1;
          const vh = video.videoHeight || 1;
          return { x: box.originX / vw, y: box.originY / vh, w: box.width / vw, h: box.height / vh, ax: a.x, ay: a.y, bx: b.x, by: b.y };
        },
      };
    } catch (error) {
      console.warn('face tracking is unavailable', error);
      return null;
    }
  })();
  return trackerPromise;
}

/* ---------- drawing ---------- */

/** Face in canvas pixels; eye A is the left one on screen. */
type Face = { cx: number; cy: number; w: number; h: number; ax: number; ay: number; bx: number; by: number };
type Cover = { ox: number; oy: number; dw: number; dh: number };
type Draw = {
  ctx: CanvasRenderingContext2D;
  sctx: CanvasRenderingContext2D;
  scratch: HTMLCanvasElement;
  canvas: HTMLCanvasElement;
  video: HTMLVideoElement;
  w: number;
  h: number;
  t: number;
  cover: Cover;
  mirror: boolean;
  face: Face;
  quizElapsed: number;
  quizPick: number;
};

function rnd(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function coverOf(sw: number, sh: number, w: number, h: number): Cover {
  const scale = Math.max(w / sw, h / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  return { ox: (w - dw) / 2, oy: (h - dh) / 2, dw, dh };
}

function drawCamera(ctx: CanvasRenderingContext2D, d: Draw, shiftX = 0) {
  ctx.save();
  if (d.mirror) {
    ctx.translate(d.w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(d.video, d.cover.ox + shiftX, d.cover.oy, d.cover.dw, d.cover.dh);
  ctx.restore();
}

function defaultFace(w: number, h: number): Face {
  const fw = w * 0.5;
  const fh = fw * 1.25;
  const cx = w / 2;
  const cy = h * 0.42;
  return { cx, cy, w: fw, h: fh, ax: cx - fw * 0.2, ay: cy - fh * 0.1, bx: cx + fw * 0.2, by: cy - fh * 0.1 };
}

function toCanvasFace(n: NormFace, c: Cover, mirror: boolean, w: number): Face {
  const px = (x: number) => (mirror ? w - (c.ox + x * c.dw) : c.ox + x * c.dw);
  const py = (y: number) => c.oy + y * c.dh;
  const x1 = px(n.x);
  const x2 = px(n.x + n.w);
  let ax = px(n.ax);
  let ay = py(n.ay);
  let bx = px(n.bx);
  let by = py(n.by);
  if (ax > bx) [ax, ay, bx, by] = [bx, by, ax, ay];
  return { cx: (x1 + x2) / 2, cy: py(n.y + n.h / 2), w: Math.abs(x2 - x1), h: n.h * c.dh, ax, ay, bx, by };
}

function mixFace(from: Face, to: Face, k: number): Face {
  const m = (a: number, b: number) => a + (b - a) * k;
  return { cx: m(from.cx, to.cx), cy: m(from.cy, to.cy), w: m(from.w, to.w), h: m(from.h, to.h), ax: m(from.ax, to.ax), ay: m(from.ay, to.ay), bx: m(from.bx, to.bx), by: m(from.by, to.by) };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Red and cyan copies of the camera, pulled apart by `shift` pixels. */
function splitChannels(d: Draw, shift: number) {
  const { ctx, sctx, scratch, w, h } = d;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  for (const [color, dx] of [['#ff0000', -shift], ['#00ffff', shift]] as const) {
    sctx.globalCompositeOperation = 'source-over';
    drawCamera(sctx, d);
    sctx.globalCompositeOperation = 'multiply';
    sctx.fillStyle = color;
    sctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(scratch, dx, 0);
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawNeon(d: Draw) {
  const { ctx, w, h, t } = d;
  drawCamera(ctx, d);
  const tint = ctx.createLinearGradient(0, 0, w, h);
  tint.addColorStop(0, 'rgba(34,211,238,0.45)');
  tint.addColorStop(0.5, 'rgba(168,85,247,0.3)');
  tint.addColorStop(1, 'rgba(236,72,153,0.45)');
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, w, h);
  const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 4);
  ctx.globalCompositeOperation = 'screen';
  const glow = ctx.createRadialGradient(w / 2, h * 0.45, w * 0.2, w / 2, h * 0.45, h * 0.75);
  glow.addColorStop(0, 'rgba(0,0,0,0)');
  glow.addColorStop(1, `rgba(236,72,153,${0.18 + pulse * 0.25})`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.lineWidth = w * 0.014;
  ctx.strokeStyle = pulse > 0.5 ? '#22d3ee' : '#f472b6';
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = w * (0.03 + pulse * 0.06);
  const inset = w * 0.03;
  roundRect(ctx, inset, inset, w - inset * 2, h - inset * 2, w * 0.05);
  ctx.stroke();
  // A lightning bolt strikes about once a second and stays for a quarter of it.
  const beat = Math.floor(t / 1.1);
  if (t / 1.1 - beat < 0.25) {
    ctx.lineWidth = w * 0.008;
    ctx.strokeStyle = '#fff';
    ctx.shadowColor = '#a5f3fc';
    ctx.shadowBlur = w * 0.05;
    ctx.lineJoin = 'round';
    let x = (0.15 + rnd(beat) * 0.7) * w;
    let y = 0;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let i = 1; i <= 7; i++) {
      x += (rnd(beat + i * 3.1) - 0.5) * w * 0.24;
      y += (h * 0.55 * (0.6 + rnd(beat + i) * 0.8)) / 7;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawGlitch(d: Draw) {
  const { ctx, canvas, w, h, t } = d;
  const tick = Math.floor(t * 9);
  const burst = rnd(tick) > 0.72;
  splitChannels(d, w * (burst ? 0.03 : 0.008));
  if (burst) {
    for (let i = 0; i < 4; i++) {
      const y = rnd(tick + i * 7.3) * h;
      const height = h * (0.02 + rnd(tick + i * 1.7) * 0.06);
      ctx.drawImage(canvas, 0, y, w, height, (rnd(tick + i * 5.1) - 0.5) * w * 0.14, y, w, height);
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
}

function drawVhs(d: Draw) {
  const { ctx, canvas, w, h, t } = d;
  splitChannels(d, w * 0.005);
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = 'rgba(46,24,70,0.4)';
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
  // Tracking band that rolls down the picture.
  const bandY = ((t * h * 0.22) % (h * 1.15)) - h * 0.08;
  const bandH = h * 0.05;
  if (bandY > 0 && bandY + bandH < h) {
    ctx.drawImage(canvas, 0, bandY, w, bandH, w * 0.02, bandY, w, bandH);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(0, bandY, w, bandH);
  }
  for (let i = 0; i < 26; i++) {
    const seed = Math.floor(t * 30) + i * 11.3;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + rnd(seed) * 0.5})`;
    ctx.fillRect(rnd(seed + 1) * w, h * 0.965 + rnd(seed + 2) * h * 0.03, w * (0.02 + rnd(seed + 3) * 0.1), 2);
  }
  const size = Math.round(w * 0.055);
  ctx.font = `bold ${size}px "Courier New", monospace`;
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 4;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  if (Math.floor(t * 1.5) % 2 === 0) ctx.fillText('PLAY ►', w * 0.06, h * 0.12);
  const seconds = Math.floor(t) % 3600;
  const clock = `0:${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  ctx.fillText(`SP ${clock}`, w * 0.06, h * 0.76);
  ctx.fillText('12.03.1996', w * 0.06, h * 0.76 + size * 1.25);
  ctx.shadowBlur = 0;
}

let grain: HTMLCanvasElement | null = null;
function grainTile(): HTMLCanvasElement {
  if (grain) return grain;
  const tile = document.createElement('canvas');
  tile.width = 128;
  tile.height = 128;
  const context = tile.getContext('2d');
  if (context) {
    const image = context.createImageData(128, 128);
    for (let i = 0; i < image.data.length; i += 4) {
      const value = Math.random() * 255;
      image.data[i] = value;
      image.data[i + 1] = value;
      image.data[i + 2] = value;
      image.data[i + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  }
  grain = tile;
  return tile;
}

function drawFilm(d: Draw) {
  const { ctx, w, h, t } = d;
  const frame = Math.floor(t * 18);
  drawCamera(ctx, d);
  ctx.globalCompositeOperation = 'saturation';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgba(232,206,160,0.6)';
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.28;
  const tile = grainTile();
  const ox = Math.floor(rnd(frame) * 128);
  const oy = Math.floor(rnd(frame + 9) * 128);
  for (let x = -ox; x < w; x += 128) for (let y = -oy; y < h; y += 128) ctx.drawImage(tile, x, y);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = `rgba(0,0,0,${rnd(frame + 3) * 0.1})`;
  ctx.fillRect(0, 0, w, h);
  const vignette = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.75)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 2; i++) {
    if (rnd(frame + i * 17) > 0.55) continue;
    const x = rnd(Math.floor(t * 2) + i * 31) * w + (rnd(frame + i) - 0.5) * 4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rnd(frame + i * 5) - 0.5) * 8, h);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(20,14,8,0.7)';
  for (let i = 0; i < 3; i++) {
    if (rnd(frame + i * 41) > 0.3) continue;
    ctx.beginPath();
    ctx.arc(rnd(frame + i * 13) * w, rnd(frame + i * 29) * h, 1 + rnd(frame + i) * w * 0.006, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGlasses(d: Draw) {
  const { ctx, t, face } = d;
  drawCamera(ctx, d);
  const dx = face.bx - face.ax;
  const dy = face.by - face.ay;
  const gap = Math.max(Math.hypot(dx, dy), 8);
  ctx.save();
  ctx.translate((face.ax + face.bx) / 2, (face.ay + face.by) / 2);
  ctx.rotate(Math.atan2(dy, dx));
  const lensW = gap * 0.82;
  const lensH = gap * 0.52;
  const hue = (t * 80) % 360;
  const stroke = ctx.createLinearGradient(-gap, 0, gap, 0);
  stroke.addColorStop(0, `hsl(${hue},100%,60%)`);
  stroke.addColorStop(0.5, `hsl(${(hue + 80) % 360},100%,65%)`);
  stroke.addColorStop(1, `hsl(${(hue + 160) % 360},100%,60%)`);
  ctx.lineWidth = gap * 0.07;
  ctx.strokeStyle = stroke;
  ctx.shadowColor = `hsl(${(hue + 80) % 360},100%,60%)`;
  ctx.shadowBlur = gap * (0.3 + 0.12 * Math.sin(t * 8));
  for (const side of [-1, 1]) {
    roundRect(ctx, (side * gap) / 2 - lensW / 2, -lensH / 2, lensW, lensH, lensH * 0.38);
    ctx.fillStyle = 'rgba(8,8,24,0.62)';
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-gap / 2 + lensW / 2, -lensH * 0.12);
  ctx.lineTo(gap / 2 - lensW / 2, -lensH * 0.12);
  ctx.moveTo(-gap / 2 - lensW / 2, -lensH * 0.15);
  ctx.lineTo(-gap * 1.25, -lensH * 0.3);
  ctx.moveTo(gap / 2 + lensW / 2, -lensH * 0.15);
  ctx.lineTo(gap * 1.25, -lensH * 0.3);
  ctx.stroke();
  // A light streak that runs across both lenses.
  ctx.shadowBlur = 0;
  ctx.lineWidth = gap * 0.05;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  const sweep = ((t * 0.6) % 1) * lensW * 0.7 - lensW * 0.35;
  for (const side of [-1, 1]) {
    const x = (side * gap) / 2 + sweep;
    ctx.beginPath();
    ctx.moveTo(x - lensH * 0.2, lensH * 0.28);
    ctx.lineTo(x + lensH * 0.2, -lensH * 0.28);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLasers(d: Draw) {
  const { ctx, w, h, t, face } = d;
  drawCamera(ctx, d);
  ctx.fillStyle = 'rgba(10,0,20,0.28)';
  ctx.fillRect(0, 0, w, h);
  const gap = Math.max(Math.hypot(face.bx - face.ax, face.by - face.ay), 8);
  const targetX = w / 2 + Math.sin(t * 1.1) * w * 0.7;
  const targetY = h * 1.15;
  const flicker = 1 + 0.18 * Math.sin(t * 42);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const [ex, ey] of [[face.ax, face.ay], [face.bx, face.by]] as const) {
    const length = Math.hypot(targetX - ex, targetY - ey) || 1;
    const endX = ex + ((targetX - ex) / length) * (w + h);
    const endY = ey + ((targetY - ey) / length) * (w + h);
    for (const [width, color, blur] of [[gap * 0.42 * flicker, 'rgba(255,0,60,0.3)', gap * 0.6], [gap * 0.18 * flicker, '#ff2d55', gap * 0.3], [gap * 0.06, '#ffffff', 0]] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.shadowColor = '#ff0033';
      ctx.shadowBlur = blur;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(endX, endY);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    const flare = ctx.createRadialGradient(ex, ey, 0, ex, ey, gap * 0.55 * flicker);
    flare.addColorStop(0, 'rgba(255,255,255,1)');
    flare.addColorStop(0.3, 'rgba(255,60,90,0.85)');
    flare.addColorStop(1, 'rgba(255,0,40,0)');
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(ex, ey, gap * 0.55 * flicker, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, size: number, maxWidth: number): number {
  let px = size;
  ctx.font = `800 ${px}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  while (px > 10 && ctx.measureText(text).width > maxWidth) {
    px -= 2;
    ctx.font = `800 ${px}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  }
  return px;
}

function drawQuiz(d: Draw) {
  const { ctx, w, h, t, face } = d;
  drawCamera(ctx, d);
  const { text, settled } = quizAnswerAt(d.quizElapsed, d.quizPick);
  const boxW = Math.min(w * 0.9, Math.max(face.w * 1.5, w * 0.66));
  const boxH = boxW * 0.36;
  const pop = settled ? 1 + 0.06 * Math.max(0, 1 - (d.quizElapsed - QUIZ_SPIN_SECONDS) * 3) : 1;
  const cx = Math.min(w - boxW / 2 - w * 0.03, Math.max(boxW / 2 + w * 0.03, face.cx));
  const top = Math.min(h - boxH - h * 0.05, Math.max(h * 0.09, face.cy - face.h * 0.72 - boxH));
  ctx.save();
  ctx.translate(cx, top + boxH / 2);
  ctx.scale(pop, pop);
  const fill = ctx.createLinearGradient(-boxW / 2, 0, boxW / 2, 0);
  fill.addColorStop(0, '#7c3aed');
  fill.addColorStop(1, '#ec4899');
  ctx.shadowColor = settled ? '#fde047' : '#a855f7';
  ctx.shadowBlur = w * (settled ? 0.06 + 0.03 * Math.sin(t * 10) : 0.04);
  ctx.fillStyle = fill;
  roundRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, boxH * 0.28);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = w * 0.008;
  ctx.strokeStyle = settled ? '#fde047' : '#fff';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-boxH * 0.16, boxH / 2 - 1);
  ctx.lineTo(0, boxH / 2 + boxH * 0.2);
  ctx.lineTo(boxH * 0.16, boxH / 2 - 1);
  ctx.closePath();
  ctx.fillStyle = '#c026d3';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  fitText(ctx, QUIZ_TITLE, boxH * 0.2, boxW * 0.86);
  ctx.fillText(QUIZ_TITLE, 0, -boxH * 0.24);
  ctx.fillStyle = '#fff';
  fitText(ctx, text, boxH * 0.34, boxW * 0.88);
  ctx.fillText(text, 0, boxH * 0.14);
  if (settled) {
    ctx.fillStyle = '#fde047';
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + t * 1.5;
      const radius = boxW * 0.56 + Math.sin(t * 6 + i) * boxH * 0.12;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.42, w * 0.008, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

const DRAWERS: Record<Exclude<EffectId, 'none'>, (d: Draw) => void> = {
  neon: drawNeon,
  glitch: drawGlitch,
  vhs: drawVhs,
  film: drawFilm,
  glasses: drawGlasses,
  lasers: drawLasers,
  quiz: drawQuiz,
};

const MAX_WIDTH = 720;

/** Draws the chosen effect over the live camera on every frame until stopped. */
export function createEffectRenderer(canvas: HTMLCanvasElement, video: HTMLVideoElement, getState: () => { effect: EffectId; mirror: boolean }) {
  const scratch = document.createElement('canvas');
  let raf = 0;
  let locked = false;
  let tracker: FaceTracker | null = null;
  let trackerAsked = false;
  let face: Face | null = null;
  let target: Face | null = null;
  let seenAt = 0;
  let tick = 0;
  let quizStart = performance.now();
  let quizPick = Math.floor(Math.random() * QUIZ_ANSWERS.length);

  function fit() {
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (!cw || !ch) return;
    let width = Math.round(Math.min(MAX_WIDTH, cw * Math.min(window.devicePixelRatio || 1, 2)));
    let height = Math.round((width * ch) / cw);
    width -= width % 2;
    height -= height % 2;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    const { effect, mirror } = getState();
    if (effect === 'none' || video.readyState < 2 || !video.videoWidth) return;
    if (!locked) fit();
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    if (!w || !h || !ctx) return;
    if (scratch.width !== w || scratch.height !== h) {
      scratch.width = w;
      scratch.height = h;
    }
    const sctx = scratch.getContext('2d');
    if (!sctx) return;
    const now = performance.now();
    const cover = coverOf(video.videoWidth, video.videoHeight, w, h);
    if (CAMERA_EFFECTS.find((item) => item.id === effect)?.needsFace) {
      if (!trackerAsked) {
        trackerAsked = true;
        void loadFaceTracker().then((loaded) => {
          tracker = loaded;
        });
      }
      tick += 1;
      if (tracker && tick % 2 === 0) {
        try {
          const found = tracker.detect(video, now);
          if (found) {
            target = toCanvasFace(found, cover, mirror, w);
            seenAt = now;
          }
        } catch {
          // a missed frame is fine
        }
      }
      if (!target || now - seenAt > 1500) target = defaultFace(w, h);
      face = face ? mixFace(face, target, 0.45) : target;
    }
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    DRAWERS[effect]({ ctx, sctx, scratch, canvas, video, w, h, t: now / 1000, cover, mirror, face: face ?? defaultFace(w, h), quizElapsed: (now - quizStart) / 1000, quizPick });
    ctx.restore();
  }

  return {
    start() {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    },
    stop() {
      cancelAnimationFrame(raf);
    },
    /** While recording the canvas keeps its size. */
    lock(value: boolean) {
      locked = value;
    },
    /** Starts the «Кто ты в 2027?» roulette again. */
    spinQuiz() {
      quizStart = performance.now();
      quizPick = Math.floor(Math.random() * QUIZ_ANSWERS.length);
    },
  };
}

export type EffectRenderer = ReturnType<typeof createEffectRenderer>;
