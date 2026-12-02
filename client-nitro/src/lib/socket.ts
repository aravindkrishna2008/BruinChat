import "./shims/installWebSocket";
// The package's ESM entry pulls engine.io's Node transports, which don't
// bundle; the self-contained UMD browser build does. Polling needs XHR, which
// the runtime lacks, so only the websocket transport is used.
// @ts-expect-error no types at this subpath
import ioUMD from "socket.io-client/dist/socket.io.js";
import type { io as ioType, Socket } from "socket.io-client";
import { API_URL, getAuthToken, onSessionChanged } from "./api";

const io = ioUMD as typeof ioType;

export async function createSocket(): Promise<Socket> {
  const socket = io(API_URL, {
    transports: ["websocket"],
    // Called on every connection/reconnection so a refreshed token is used.
    auth: (callback) => {
      getAuthToken().then((token) => callback({ token })).catch(() => callback({ token: null }));
    },
  });
  const unsubscribe = onSessionChanged(() => socket.disconnect());
  socket.on("disconnect", (reason) => {
    if (reason === "io client disconnect" || reason === "io server disconnect") unsubscribe();
  });
  return socket;
}
