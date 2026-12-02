// Captures one measured run of one side on its own simulator and writes the raw
// artifacts (videos, memory reports, CPU samples, backend log slice) to --out.
// Analysis is separate (analyze.mjs), so runs can be re-analysed without re-running.
//
//   node scripts/perf/capture.mjs --side A --udid <udid> --config scripts/perf/bench.config.json \
//     --out <dir> --backend-log <file> [--no-boot]
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, statSync, openSync, readSync, closeSync } from "node:fs";
import path from "node:path";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
};
const flag = (name) => process.argv.includes(`--${name}`);
const side = arg("side");
const udid = arg("udid");
const out = arg("out");
const backendLog = arg("backend-log");
const cfg = JSON.parse(readFileSync(arg("config"), "utf8"));
const S = cfg.sides[side];
const BUNDLE = cfg.bundleId;
mkdirSync(out, { recursive: true });

const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 26, ...opts });
const tryRun = (cmd, args) => { try { return sh(cmd, args, { stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { return String(e.stdout || "") + String(e.stderr || ""); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Number(process.hrtime.bigint() / 1000n) / 1000; // ms, monotonic
const epochOffset = Date.now() - now(); // monotonic ms + offset = epoch ms
const epoch = (mono) => mono + epochOffset;
const meta = { side, udid, startedAt: new Date().toISOString(), config: S, events: {} };
const ev = (name, value) => { meta.events[name] = value; };

function builds() {
  const n = (args) => { try { return sh("pgrep", args).trim().split("\n").filter(Boolean).length; } catch { return 0; } };
  return n(["-x", "xcodebuild|swift-frontend|clang|clang\\+\\+|ld|ibtool|actool|hermesc|swift-driver|pod"]) +
    n(["-f", "expo export|export:embed|nitro-ui (ios|bundle|prepare)|metro|react-native bundle"]);
}
function cpuIdle() {
  const m = sh("top", ["-l", "2", "-n", "0", "-s", "1"]).match(/CPU usage:[^\n]*?([\d.]+)% idle[^\n]*$/m);
  return m ? Number(m[1]) : null;
}
// [load1, load5, load15, build processes, CPU idle %]
function loadavg() {
  return [...sh("sysctl", ["-n", "vm.loadavg"]).replace(/[{}]/g, "").trim().split(/\s+/).map(Number), builds(), cpuIdle()];
}

async function record(name, body, tailMs) {
  const file = path.join(out, `${name}.mov`);
  const p = spawn("xcrun", ["simctl", "io", udid, "recordVideo", "--codec=h264", "--force", file], { stdio: ["ignore", "ignore", "pipe"] });
  let started;
  await new Promise((resolve, reject) => {
    p.stderr.on("data", (d) => { if (!started && String(d).includes("Recording started")) { started = now(); resolve(); } });
    p.on("exit", () => reject(new Error("recordVideo exited early")));
    setTimeout(() => reject(new Error("recordVideo did not start")), 15000);
  });
  await sleep(700);
  const marks = await body();
  await sleep(tailMs);
  const stopped = new Promise((r) => p.on("exit", r));
  p.kill("SIGINT");
  await stopped;
  const rel = Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, (v - started) / 1000]));
  ev(name, { file, recordStartEpochMs: epoch(started), marksSec: rel });
  return rel;
}

function appPid() {
  const ps = sh("ps", ["-A", "-o", "pid=,command="]);
  const line = ps.split("\n").find((l) => l.includes(`/Devices/${udid}/`) && l.includes(`.app/${S.executable}`));
  return line ? Number(line.trim().split(/\s+/)[0]) : null;
}
function simPid(name) {
  const rows = sh("ps", ["-A", "-o", "pid=,ppid=,command="]).split("\n")
    .map((l) => l.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean);
  const launchd = rows.find((m) => m[3].startsWith("launchd_sim ") && m[3].includes(`/Devices/${udid}/`));
  if (!launchd) return null;
  const child = rows.find((m) => m[2] === launchd[1] && m[3].endsWith(`/${name}`));
  return child ? Number(child[1]) : null;
}
function cpuSec(pid) {
  const t = sh("ps", ["-o", "time=", "-p", String(pid)]).trim(); // [[dd-]hh:]mm:ss.ss
  return t.split(":").reduce((acc, part) => acc * 60 + Number(part), 0);
}
function memory(pid, label) {
  const fp = tryRun("footprint", ["-p", String(pid)]);
  const vm = tryRun("vmmap", ["--summary", String(pid)]);
  const rss = Number(sh("ps", ["-o", "rss=", "-p", String(pid)]).trim()) * 1024;
  writeFileSync(path.join(out, `${label}.footprint.txt`), fp);
  writeFileSync(path.join(out, `${label}.vmmap.txt`), vm);
  const m = vm.match(/Physical footprint:\s+([\d.]+)([KMG])/);
  const mp = vm.match(/Physical footprint \(peak\):\s+([\d.]+)([KMG])/);
  const unit = { K: 1 / 1024, M: 1, G: 1024 };
  const res = { rssMB: rss / 1048576, footprintMB: m ? Number(m[1]) * unit[m[2]] : null, peakMB: mp ? Number(mp[1]) * unit[mp[2]] : null };
  ev(label, res);
  return res;
}
function backendOffset() { try { return statSync(backendLog).size; } catch { return 0; } }
function backendSlice(from) {
  const size = backendOffset();
  const fd = openSync(backendLog, "r");
  const buf = Buffer.alloc(size - from);
  readSync(fd, buf, 0, buf.length, from);
  closeSync(fd);
  return buf.toString("utf8");
}
const axe = (args) => sh(cfg.axe, [...args, "--udid", udid]);

async function main() {
  ev("loadBefore", loadavg());
  ev("nice", Number(sh("ps", ["-o", "nice=", "-p", String(process.pid)]).trim()));
  if (!flag("no-boot")) {
    // stdio ignored: a booted simulator's services must not inherit (and hold open) our pipes.
    try { execFileSync("xcrun", ["simctl", "boot", udid], { stdio: "ignore" }); } catch {}
    sh("xcrun", ["simctl", "bootstatus", udid, "-b"]);
    await sleep(cfg.settleAfterBootMs);
  }
  const quiet = () => sh("sh", [path.join(path.dirname(new URL(import.meta.url).pathname), "quiet.sh")], { stdio: ["ignore", "pipe", "inherit"] });
  quiet();
  tryRun("xcrun", ["simctl", "terminate", udid, BUNDLE]);
  await sleep(2000);
  ev("loadAtLaunch", loadavg());
  const logFrom = backendOffset();

  // 1. Cold launch (process not running; binary pages may be in the host's file cache).
  let pid;
  await record("launch", async () => {
    const t = now();
    const res = sh("xcrun", ["simctl", "launch", udid, BUNDLE]);
    pid = Number(res.trim().split(/\s+/).pop());
    return { launchCmd: t, launchCmdEnd: now() };
  }, cfg.launchRecordMs);
  ev("pid", pid);
  ev("launchEpochMs", meta.events.launch.recordStartEpochMs + meta.events.launch.marksSec.launchCmd * 1000);
  await sleep(cfg.settleMs);
  tryRun("xcrun", ["simctl", "io", udid, "screenshot", path.join(out, "inbox.png")]);
  if (appPid() !== pid) ev("pidMismatch", appPid());
  memory(pid, "memInbox");

  // 2. Open CS 35L from the inbox.
  quiet();
  ev("loadAtTap", loadavg());
  await record("openChat", async () => {
    const t = now();
    axe(["tap", "-x", String(S.chatRow.x), "-y", String(S.chatRow.y)]);
    return { tapCmd: t, tapCmdEnd: now() };
  }, cfg.chatRecordMs);
  await sleep(cfg.settleMs);
  tryRun("xcrun", ["simctl", "io", udid, "screenshot", path.join(out, "chat.png")]);

  // 3. Scroll to the top of the chat; CPU time of the app and this simulator's backboardd.
  quiet();
  const bb = simPid("backboardd");
  const idle0 = { app: cpuSec(pid), bb: bb && cpuSec(bb), t: now() };
  await sleep(cfg.scrollIdleWindowMs);
  const idle1 = { app: cpuSec(pid), bb: bb && cpuSec(bb), t: now() };
  ev("loadAtScroll", loadavg());
  const s0 = { app: cpuSec(pid), bb: bb && cpuSec(bb), t: now() };
  const g = cfg.scroll;
  const swipeMs = [];
  for (const dir of g.sequence) {
    const ts = now();
    // "up" moves the finger down the screen, which scrolls towards older messages.
    const [from, to] = dir === "up" ? [g.top, g.bottom] : [g.bottom, g.top];
    // A swipe normally takes ~1.4 s. axe has stalled for minutes on this busy Mac; such a run's
    // scroll window is not comparable, so give up after 10 s and flag it (analyze.mjs drops it).
    try {
      execFileSync(cfg.axe, ["swipe", "--start-x", String(g.x), "--start-y", String(from), "--end-x", String(g.x), "--end-y", String(to),
        "--duration", String(g.duration), "--post-delay", String(g.postDelay), "--udid", udid], { stdio: "ignore", timeout: 10000 });
    } catch { ev("swipeStalled", true); }
    swipeMs.push(Math.round(now() - ts));
  }
  ev("swipeMs", swipeMs);
  await sleep(cfg.scroll.tailMs);
  const s1 = { app: cpuSec(pid), bb: bb && cpuSec(bb), t: now() };
  ev("scroll", {
    appCpuSec: s1.app - s0.app, backboarddCpuSec: bb ? s1.bb - s0.bb : null, wallSec: (s1.t - s0.t) / 1000,
    idleAppCpuSec: idle1.app - idle0.app, idleBackboarddCpuSec: bb ? idle1.bb - idle0.bb : null, idleWallSec: (idle1.t - idle0.t) / 1000,
  });
  tryRun("xcrun", ["simctl", "io", udid, "screenshot", path.join(out, "chatTop.png")]);
  memory(pid, "memChatTop");
  ev("appCpuTotalSec", cpuSec(pid));
  ev("stillRunning", appPid() === pid);
  ev("loadAfter", loadavg());

  writeFileSync(path.join(out, "backend.log"), backendSlice(logFrom));
  tryRun("xcrun", ["simctl", "terminate", udid, BUNDLE]);
  if (!flag("no-boot")) tryRun("xcrun", ["simctl", "shutdown", udid]);
  writeFileSync(path.join(out, "meta.json"), JSON.stringify(meta, null, 2));
  console.log(JSON.stringify(meta.events, null, 1));
}
main().catch((e) => { meta.error = String(e.stack || e); writeFileSync(path.join(out, "meta.json"), JSON.stringify(meta, null, 2)); console.error(e); process.exit(1); });
