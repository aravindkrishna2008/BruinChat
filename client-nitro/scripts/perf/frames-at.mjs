// Tiles the frames on screen at the given times (seconds) of a simctl recording, for eyeballing.
//   node scripts/perf/frames-at.mjs <video> <out.png> t1 t2 ...
import { execFileSync } from "node:child_process";
const [video, out, ...ts] = process.argv.slice(2);
const pts = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "frame=pts_time", "-of", "csv=p=0", video], { encoding: "utf8" })
  .trim().split("\n").map(Number);
const idx = ts.map(Number).map((t) => Math.max(0, pts.findLastIndex((p) => p <= t)));
const sel = idx.map((n) => `eq(n\\,${n})`).join("+");
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", video, "-fps_mode", "passthrough",
  "-vf", `select='${sel}',scale=200:-1,tile=${idx.length}x1`, "-frames:v", "1", out]);
console.log(idx.map((n, i) => `${ts[i]}s -> frame ${n} @ ${pts[n].toFixed(3)}`).join("\n"));
