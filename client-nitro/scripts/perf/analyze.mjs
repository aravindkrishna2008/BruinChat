// Turns captured runs (capture.mjs output dirs r<round>-<side>) into per-run metrics
// (runs.csv) and a per-side summary (median, range, n, rank-sum p). Round 0 is warm-up.
//
//   node scripts/perf/analyze.mjs <runs dir> <runs.csv> [--golden-A dir] [--golden-B dir]
//
// Endpoints (same definition for both sides, from the simctl screen recording):
//   anim0        first frame that differs from the home screen by >2% of pixels (launch zoom starts)
//   launchScreen the frame on screen 0.5 s after anim0 (zoom finished; static launch screen)
//   firstFrame   first frame after that differing from launchScreen by >2% of pixels: the first
//                thing the app draws that is not the launch screen
//   visible      first frame showing the final screen, allowing it to be mid-way through a
//                horizontal push (final frame shifted right by dx matches within 2%)
//   content      first frame from which every later frame is within 1% of the final frame,
//                and the final frame matches the run's inbox screenshot and the golden inbox
//   tap          the axe tap process exit (the touch has been delivered by then)
//   chatChange   first frame after recording start differing from the inbox by >0.5% of pixels
//   chatSettled  first frame from which every later frame is within 1% of the final (chat) frame
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { loadFrames, loadImage, changed, showsShifted } from "./video-frames.mjs";

const [dir, csvOut] = process.argv.slice(2);
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i === -1 ? null : process.argv[i + 1]; };

function settledAt(frames, W, H, eps) {
  const last = frames[frames.length - 1].px;
  let k = frames.length - 1;
  while (k > 0 && changed(frames[k - 1].px, last, W, H) < eps) k--;
  return k;
}

function launchMetrics(file, marks) {
  const { frames, W, H } = loadFrames(file);
  const home = frames[0].px;
  const a = frames.findIndex((f) => changed(f.px, home, W, H) > 0.02);
  if (a < 0) return { error: "no launch animation" };
  const tA = frames[a].t;
  const li = frames.findLastIndex((f) => f.t <= tA + 0.5);
  const ls = frames[li].px;
  const fi = frames.findIndex((f, i) => i > li && changed(f.px, ls, W, H) > 0.02);
  const ci = settledAt(frames, W, H, 0.01);
  const last = frames[frames.length - 1].px;
  const vi = frames.findIndex((f, i) => i > li && i <= ci && showsShifted(f.px, last, W, H) >= 0);
  return {
    visibleMs: vi < 0 ? null : (frames[vi].t - tA) * 1000,
    W, H, last: frames[frames.length - 1].px,
    animFromCmdMs: (tA - marks.launchCmd) * 1000,
    firstFrameMs: fi < 0 ? null : (frames[fi].t - tA) * 1000,
    contentMs: (frames[ci].t - tA) * 1000,
    contentFromCmdMs: (frames[ci].t - marks.launchCmd) * 1000,
    contentAfterRecordEnd: frames[ci].t > frames[frames.length - 1].t - 0.3,
  };
}

function chatMetrics(file, marks) {
  const { frames, W, H } = loadFrames(file);
  const inbox = frames[0].px;
  const c = frames.findIndex((f) => changed(f.px, inbox, W, H) > 0.005);
  const s = settledAt(frames, W, H, 0.01);
  const last = frames[frames.length - 1].px;
  const v = frames.findIndex((f, i) => i > 0 && i <= s && showsShifted(f.px, last, W, H) >= 0);
  return {
    visibleMs: v < 0 ? null : (frames[v].t - marks.tapCmdEnd) * 1000,
    W, H, last: frames[frames.length - 1].px,
    tapCmdMs: (marks.tapCmdEnd - marks.tapCmd) * 1000,
    changeMs: c < 0 ? null : (frames[c].t - marks.tapCmdEnd) * 1000,
    settledMs: (frames[s].t - marks.tapCmdEnd) * 1000,
  };
}

const imgCache = new Map();
function img(file, W, H) {
  const k = `${file}:${W}x${H}`;
  if (!imgCache.has(k)) imgCache.set(k, loadImage(file, W, H));
  return imgCache.get(k);
}
const matches = (a, file, W, H) => existsSync(file) ? changed(a, img(file, W, H), W, H) : null;

function requests(log, fromEpoch) {
  return log.split("\n").map((l) => l.match(/^([\d.]+) \[req\] (\S+) (\S+) (\d+)/)).filter(Boolean)
    .map((m) => ({ ms: Number(m[1]) - fromEpoch, method: m[2], url: m[3], status: Number(m[4]) }));
}

const rows = [];
for (const name of readdirSync(dir).filter((n) => /^r\d+-[AB]$/.test(n)).sort()) {
  const run = path.join(dir, name);
  if (!existsSync(path.join(run, "meta.json"))) continue;
  const meta = JSON.parse(readFileSync(path.join(run, "meta.json"), "utf8"));
  const [, round, side] = name.match(/^r(\d+)-([AB])$/);
  const row = { round: Number(round), side, warmup: round === "0" };
  if (meta.error) { rows.push({ ...row, error: meta.error.split("\n")[0] }); continue; }
  const ev = meta.events;
  const golden = arg(`golden-${side}`);
  try {
    const L = launchMetrics(ev.launch.file, ev.launch.marksSec);
    Object.assign(row, { animFromCmdMs: L.animFromCmdMs, firstFrameMs: L.firstFrameMs, contentVisibleMs: L.visibleMs, contentMs: L.contentMs, contentFromCmdMs: L.contentFromCmdMs });
    row.launchEndVsInboxShot = matches(L.last, path.join(run, "inbox.png"), L.W, L.H);
    if (golden) row.inboxVsGolden = matches(img(path.join(run, "inbox.png"), L.W, L.H), path.join(golden, "inbox.png"), L.W, L.H);
    if (L.contentAfterRecordEnd) row.note = "content settled at end of recording";
  } catch (e) { row.error = `launch: ${e.message}`; }
  try {
    const C = chatMetrics(ev.openChat.file, ev.openChat.marksSec);
    Object.assign(row, { tapCmdMs: C.tapCmdMs, chatChangeMs: C.changeMs, chatVisibleMs: C.visibleMs, chatSettledMs: C.settledMs });
    row.chatEndVsChatShot = matches(C.last, path.join(run, "chat.png"), C.W, C.H);
    if (golden) {
      row.chatVsGolden = matches(img(path.join(run, "chat.png"), C.W, C.H), path.join(golden, "chat.png"), C.W, C.H);
      row.topVsGolden = matches(img(path.join(run, "chatTop.png"), C.W, C.H), path.join(golden, "chatTop.png"), C.W, C.H);
    }
  } catch (e) { row.error = `${row.error ?? ""} chat: ${e.message}`; }
  const log = existsSync(path.join(run, "backend.log")) ? readFileSync(path.join(run, "backend.log"), "utf8") : "";
  const reqs = requests(log, ev.launchEpochMs);
  const chats = reqs.find((r) => r.url.startsWith("/api/chats?"));
  row.chatsRequestMs = chats?.ms ?? null;
  // Launch breakdown from the backend's clock: first request the app sends (B: /__fixture/launch,
  // A: /api/users/me), first /api request, and /api/chats -> content on screen.
  row.firstRequestMs = reqs.find((r) => r.ms > 0)?.ms ?? null;
  row.firstApiRequestMs = reqs.find((r) => r.ms > 0 && r.url.startsWith("/api/"))?.ms ?? null;
  if (row.chatsRequestMs != null && row.contentFromCmdMs != null) row.chatsToContentMs = row.contentFromCmdMs - row.chatsRequestMs;
  const tapEpoch = ev.openChat.recordStartEpochMs + ev.openChat.marksSec.tapCmdEnd * 1000;
  const msgs = requests(log, tapEpoch).find((r) => r.ms > -1000 && /\/api\/chats\/652000000000000000000001\/messages/.test(r.url));
  row.messagesRequestMs = msgs?.ms ?? null;
  row.httpErrors = reqs.filter((r) => r.status >= 400).length;
  row.requests = reqs.length;
  Object.assign(row, {
    memInboxFootprintMB: ev.memInbox?.footprintMB, memInboxRssMB: ev.memInbox?.rssMB,
    memChatFootprintMB: ev.memChatTop?.footprintMB, memChatRssMB: ev.memChatTop?.rssMB, memPeakMB: ev.memChatTop?.peakMB,
    scrollAppCpuS: ev.scroll?.appCpuSec, scrollBackboarddCpuS: ev.scroll?.backboarddCpuSec,
    idleAppCpuS: ev.scroll?.idleAppCpuSec, scrollWallS: ev.scroll?.wallSec,
    load1AtLaunch: ev.loadAtLaunch?.[0], buildsAtLaunch: ev.loadAtLaunch?.[3], cpuIdleAtLaunch: ev.loadAtLaunch?.[4],
    cpuIdleAtTap: ev.loadAtTap?.[4], cpuIdleAtScroll: ev.loadAtScroll?.[4], swipeMaxMs: ev.swipeMs ? Math.max(...ev.swipeMs) : null,
    load1AtTap: ev.loadAtTap?.[0], buildsAtTap: ev.loadAtTap?.[3],
    load1AtScroll: ev.loadAtScroll?.[0], buildsAtScroll: ev.loadAtScroll?.[3], buildsAfter: ev.loadAfter?.[3],
    stillRunning: ev.stillRunning, nice: ev.nice ?? 5,
    // Scroll CPU only counts when every swipe ran at its normal pace (see capture.mjs).
    // The gesture is only comparable when axe ran at normal priority (nice 0): niced runs
    // (rounds 0-5, started from a zsh background job) produced measurably less scroll work on
    // both sides, and their timers could stretch the window by minutes.
    scrollValid: Boolean(ev.swipeMs) && !ev.swipeStalled && Math.max(...ev.swipeMs) < 3000 && !(ev.loadAtScroll?.[4] < 50) &&
      (ev.nice ?? 5) === 0 && ev.scroll?.wallSec < 25,
    launchValid: !(ev.loadAtLaunch?.[4] < 50), chatValid: !(ev.loadAtTap?.[4] < 50),
  });
  rows.push(row);
}

// Summary over non-warm-up runs without errors whose screens matched the goldens.
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
function rankSumP(a, b) { // two-sided Mann-Whitney U, normal approximation with tie correction
  const all = [...a.map((v) => [v, 0]), ...b.map((v) => [v, 1])].sort((x, y) => x[0] - y[0]);
  const ranks = new Array(all.length);
  for (let i = 0; i < all.length;) { let j = i; while (j < all.length && all[j][0] === all[i][0]) j++; for (let k = i; k < j; k++) ranks[k] = (i + j + 1) / 2; i = j; }
  const n1 = a.length, n2 = b.length, N = n1 + n2;
  const R1 = all.reduce((s, x, i) => s + (x[1] === 0 ? ranks[i] : 0), 0);
  const U = R1 - (n1 * (n1 + 1)) / 2;
  const ties = {}; all.forEach((x) => { ties[x[0]] = (ties[x[0]] || 0) + 1; });
  const tieTerm = Object.values(ties).reduce((s, t) => s + t ** 3 - t, 0);
  const sd = Math.sqrt((n1 * n2 / 12) * (N + 1 - tieTerm / (N * (N - 1))));
  if (!sd) return 1;
  const z = (Math.abs(U - (n1 * n2) / 2) - 0.5) / sd;
  const erfc = (x) => { const t = 1 / (1 + 0.5 * x); return t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); };
  return Math.min(1, erfc(z / Math.SQRT2));
}
const metrics = ["animFromCmdMs", "firstFrameMs", "contentVisibleMs", "contentMs", "contentFromCmdMs", "firstRequestMs", "firstApiRequestMs", "chatsRequestMs", "chatsToContentMs", "tapCmdMs", "chatChangeMs", "chatVisibleMs", "chatSettledMs", "messagesRequestMs",
  "memInboxFootprintMB", "memInboxRssMB", "memChatFootprintMB", "memChatRssMB", "memPeakMB", "scrollAppCpuS", "scrollBackboarddCpuS", "idleAppCpuS"];
const valid = (r) => !r.error && r.httpErrors === 0 && r.stillRunning !== false &&
  ["launchEndVsInboxShot", "inboxVsGolden", "chatEndVsChatShot", "chatVsGolden", "topVsGolden"].every((k) => r[k] == null || r[k] < 0.005);
rows.forEach((r) => { r.valid = valid(r); });
const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
const fmt = (v) => v == null ? "" : typeof v === "number" ? (Number.isInteger(v) ? String(v) : v.toFixed(3)) : `"${String(v).replace(/"/g, "'")}"`;
writeFileSync(csvOut, [cols.join(","), ...rows.map((r) => cols.map((c) => fmt(r[c])).join(","))].join("\n") + "\n");

const ok = rows.filter((r) => !r.warmup && r.valid);
console.log(`runs: ${rows.length} total, ${ok.length} measured without errors`);
console.log("metric | A median [min-max] (n) | B median [min-max] (n) | B/A | rank-sum p");
for (const m of metrics) {
  const v = (s) => ok.filter((r) => r.side === s && typeof r[m] === "number" && (!/^scroll|^idleApp/.test(m) || r.scrollValid) &&
    (!/^(anim|first|content|chats)/.test(m) || r.launchValid) && (!/^(tap|chat[A-Z]|messages)/.test(m) || r.chatValid)).map((r) => r[m]);
  const a = v("A"), b = v("B");
  if (!a.length || !b.length) continue;
  const d = (xs) => `${median(xs).toFixed(1)} [${Math.min(...xs).toFixed(1)}-${Math.max(...xs).toFixed(1)}] (${xs.length})`;
  console.log(`${m} | ${d(a)} | ${d(b)} | ${(median(b) / median(a)).toFixed(2)} | ${rankSumP(a, b).toFixed(3)}`);
}
