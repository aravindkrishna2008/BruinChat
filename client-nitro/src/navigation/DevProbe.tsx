// Fixture-build-only screen (/__dev/probe) that exercises the ported core
// against the fixture backend: apiFetch, socket.io, and the router shim.
import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import { ScrollView, Text, View } from "../ui";
import { useTheme } from "../context/ThemeContext";
import { API_URL, apiFetch, clearAuthToken } from "../lib/api";
import { createSocket } from "../lib/socket";
import { WELCOME_ROUTE } from "../lib/session";
import { PlaceholderButton } from "./Placeholder";
import { router } from "./router";

type ChatSummary = { _id: string; name: string; kind?: string };

function log(line: string) {
  console.log(`[DevProbe] ${line}`);
  return line;
}

export default function DevProbe() {
  const { colors } = useTheme();
  const [me, setMe] = useState("GET /api/users/me ...");
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [socketState, setSocketState] = useState("socket: waiting for chats");
  const [joined, setJoined] = useState("");
  const [lastMessage, setLastMessage] = useState("newMessage: none yet");

  useEffect(() => {
    apiFetch("/api/users/me")
      .then(async (res) => {
        const data = await res.json();
        const user = data.user;
        setMe(log(`GET /api/users/me ${res.status}: ${user?.username} (${user?.displayName}) role=${user?.role} year=${user?.year}`));
      })
      .catch((err) => setMe(log(`GET /api/users/me failed: ${String(err)}`)));
    apiFetch("/api/chats?limit=50")
      .then((res) => res.json())
      .then((data) => setChats(data.chats ?? []))
      .catch((err) => log(`GET /api/chats failed: ${String(err)}`));
  }, []);

  const probeChat = chats.find((c) => c.kind === "class") ?? chats[0];

  useEffect(() => {
    if (!probeChat) return;
    let socket: Socket | undefined;
    let closed = false;
    createSocket().then((s) => {
      if (closed) return s.disconnect();
      socket = s;
      setSocketState(log("socket: connecting"));
      s.on("connect", () => {
        setSocketState(log(`socket: connected id=${s.id}`));
        s.emit("joinChat", probeChat._id, (ack: unknown) => setJoined(log(`joinChat ${probeChat._id}: ${JSON.stringify(ack)}`)));
      });
      s.on("connect_error", (err: Error) => setSocketState(log(`socket: connect_error ${err.message}`)));
      s.on("disconnect", (reason: string) => setSocketState(log(`socket: disconnected (${reason})`)));
      s.on("newMessage", (m: { chatId: string; text: string; senderId?: { displayName?: string } }) =>
        setLastMessage(log(`newMessage in ${m.chatId} from ${m.senderId?.displayName}: ${m.text}`))
      );
    });
    return () => {
      closed = true;
      socket?.disconnect();
    };
  }, [probeChat?._id]);

  const line = (text: string) => (
    <Text style={{ color: colors.text, fontSize: 14, marginTop: 8 }}>{text}</Text>
  );

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 72, paddingBottom: 48 }}>
      <Text style={{ color: colors.text, fontSize: 24, fontWeight: "700" }}>Dev probe</Text>
      {line(`API_URL ${API_URL}`)}
      {line(me)}
      {line(`chats: ${chats.map((c) => `${c.name} [${c._id}]`).join(", ") || "none"}`)}
      <View style={{ marginTop: 8, padding: 12, borderRadius: 12, backgroundColor: colors.card }}>
        {line(socketState)}
        {line(joined || "joinChat: pending")}
        {line(lastMessage)}
      </View>
      {probeChat ? <PlaceholderButton label={`Push /chat/${probeChat._id}`} onPress={() => router.push(`/chat/${probeChat._id}`)} /> : null}
      <PlaceholderButton
        label="Push step2 {pathname, params}"
        onPress={() => router.push({ pathname: "/auth/questionnaire/step2", params: { year: "Junior", major: "Computer Science" } })}
      />
      <PlaceholderButton label="Back" onPress={() => router.back()} />
      <PlaceholderButton
        label="Sign out"
        onPress={() => {
          clearAuthToken().then(() => router.replace(WELCOME_ROUTE));
        }}
      />
    </ScrollView>
  );
}
