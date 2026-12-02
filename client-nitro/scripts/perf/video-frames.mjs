// Decodes a simctl recording into small grayscale frames with their presentation
// times and returns, per frame, the fraction of pixels that changed (by more than
// DELTA grey levels) against the previous, first and last frame. The status bar
// (top 7%) and home indicator (bottom 3%) are ignored so the clock cannot count as a change.
import { execFileSync } from "node:child_process";

const W = 96;
const DELTA = 24;

export function loadFrames(file) {
  const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0",
    "-show_entries", "stream=width,height:frame=pts_time", "-of", "json", file], { maxBuffer: 1 << 28 }));
  const { width, height } = probe.streams[0];
  const times = probe.frames.map((f) => Number(f.pts_time));
  const H = Math.round((W * height) / width / 2) * 2;
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-fps_mode", "passthrough",
    "-vf", `scale=${W}:${H}:flags=area,format=gray`, "-f", "rawvideo", "-"], { maxBuffer: 1 << 30 });
  const size = W * H;
  const n = Math.min(times.length, Math.floor(raw.length / size));
  const frames = [];
  for (let i = 0; i < n; i++) frames.push({ t: times[i], px: raw.subarray(i * size, (i + 1) * size) });
  return { frames, W, H };
}

// A still image (PNG screenshot) decoded the same way as video frames.
export function loadImage(file, W, H) {
  return execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", `scale=${W}:${H}:flags=area,format=gray`,
    "-frames:v", "1", "-f", "rawvideo", "-"], { maxBuffer: 1 << 26 });
}

export function changed(a, b, W, H) {
  const y0 = Math.floor(H * 0.07), y1 = Math.floor(H * 0.97);
  let c = 0, total = 0;
  for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (Math.abs(a[i] - b[i]) > DELTA) c++;
    total++;
  }
  return c / total;
}

// True when `frame` shows `target` shifted right by some dx (0..maxShift of the width),
// i.e. the target screen is on screen, possibly mid-way through a horizontal push.
// Compared over the overlapping columns only, which must be at least 25% of the width.
export function showsShifted(frame, target, W, H, eps = 0.02, maxShift = 0.75) {
  const y0 = Math.floor(H * 0.07), y1 = Math.floor(H * 0.97);
  for (let dx = 0; dx <= Math.floor(W * maxShift); dx++) {
    let c = 0, total = 0;
    for (let y = y0; y < y1; y++) for (let x = dx; x < W; x++) {
      if (Math.abs(frame[y * W + x] - target[y * W + x - dx]) > DELTA) c++;
      total++;
    }
    if (c / total < eps) return dx;
  }
  return -1;
}

export function series(file) {
  const { frames, W, H } = loadFrames(file);
  const first = frames[0].px, last = frames[frames.length - 1].px;
  return frames.map((f, i) => ({
    t: f.t,
    prev: i ? changed(f.px, frames[i - 1].px, W, H) : 0,
    first: changed(f.px, first, W, H),
    last: changed(f.px, last, W, H),
  }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const r of series(process.argv[2]))
    console.log(`${r.t.toFixed(3)}\tprev=${r.prev.toFixed(3)}\tfirst=${r.first.toFixed(3)}\tlast=${r.last.toFixed(3)}`);
}
