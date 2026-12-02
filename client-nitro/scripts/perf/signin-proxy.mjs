// One-time sign-in helper for side A (the Expo app has no token-injection hook).
// Listens on --port (the URL baked into the Expo build) and forwards everything to the
// fixture backend on --upstream, except POST /api/auth/review, which it answers with the
// seeded "normal" user's token. Sign in once through the App Review form, then stop this
// and start the real backend on --port. Tokens stay valid across backend restarts
// (fixed JWT secret and user ids), so the stored session is the normal user's.
//   node scripts/perf/signin-proxy.mjs --port 3110 --upstream 3111
import http from "node:http";
import net from "node:net";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
};
const port = Number(arg("port", 3110));
const upstream = Number(arg("upstream", 3111));

const users = await (await fetch(`http://localhost:${upstream}/__fixture/users`)).json();
const normal = users.normal;
const me = await (await fetch(`http://localhost:${upstream}/api/users/me`, { headers: { authorization: `Bearer ${normal.token}` } })).json();

const server = http.createServer((req, res) => {
  if (req.method === "POST" && req.url === "/api/auth/review") {
    console.log("[signin-proxy] answered /api/auth/review with the normal user's token");
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ token: normal.token, user: me.user }));
    return;
  }
  const out = http.request({ host: "localhost", port: upstream, method: req.method, path: req.url, headers: req.headers }, (up) => {
    res.writeHead(up.statusCode, up.headers);
    up.pipe(res);
  });
  out.on("error", () => res.destroy());
  req.pipe(out);
});
server.on("upgrade", (req, socket, head) => {
  const up = net.connect(upstream, "localhost", () => {
    up.write(`${req.method} ${req.url} HTTP/1.1\r\n${Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n")}\r\n\r\n`);
    up.write(head);
    socket.pipe(up).pipe(socket);
  });
  up.on("error", () => socket.destroy());
});
server.listen(port, () => console.log(`[signin-proxy] :${port} -> :${upstream}`));
