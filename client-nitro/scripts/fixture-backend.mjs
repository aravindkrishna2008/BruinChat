// Runs ../server (Express + socket.io) against an in-memory MongoDB with
// seeded data, for driving the NitroUI app on a simulator. See docs/RUNNING.md.
//
//   node scripts/fixture-backend.mjs [--port 3000] [--as normal|second|third|admin|terms|decline|onboarding|many|empty|muted|banned|u6banned|review|signed-out|keep]
//
// Run `npm ci` in ../server first. Cloudinary is not reachable: media
// references are seeded and signed with fixture credentials, so image tiles
// render as broken unless real CLOUDINARY_* values are set in the environment.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");
const serverDir = path.join(repoRoot, "server");
const serverModules = path.join(serverDir, "node_modules");

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : process.argv[index + 1];
}

const JWT_SECRET = "bchat-fixture-secret-0123456789abcdef0123456789";
const REVIEW_EMAIL = "reviewer@bchat.test";
const REVIEW_PASSWORD = "fixture-review-password";

// Fixed ids so routes like /chat/<id> are the same on every run.
const id = (prefix, n) => `${prefix}${String(n).padStart(24 - prefix.length, "0")}`;
const USERS = {
  normal: id("6500", 1),
  second: id("6500", 2),
  third: id("6500", 3),
  admin: id("6500", 4),
  terms: id("6500", 5),
  onboarding: id("6500", 6),
  many: id("6500", 7),
  empty: id("6500", 8),
  muted: id("6500", 9),
  banned: id("6500", 10),
  decline: id("6500", 11),
  u6banned: id("6500", 20),
  media: id("6500", 30),
};
const COURSES = { cs35l: id("6510", 1), math32b: id("6510", 2), physics1a: id("6510", 3), ling20: id("6510", 4) };
const CHATS = { cs35l: id("6520", 1), math32b: id("6520", 2), physics1a: id("6520", 3), dm: id("6520", 16), ling20: id("6520", 4) };
const REPORT = id("6540", 1);
// A DM full of photos and videos whose files the fixture serves itself
// (scripts/fixture-media), so the media viewer can be checked without Cloudinary.
const MEDIA_CHAT = id("6524", 1);
const MEDIA_DIR = path.join(here, "fixture-media");

async function main() {
  const requestedPort = Number(arg("port", process.env.PORT || 3000));
  Object.assign(process.env, {
    NODE_ENV: "development",
    JWT_SECRET,
    REVIEW_LOGIN_ENABLED: "true",
    REVIEW_LOGIN_EMAIL: REVIEW_EMAIL,
    REVIEW_LOGIN_PASSWORD: REVIEW_PASSWORD,
    RATE_LIMIT_SHADOW: "true",
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || "bchat-fixture",
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || "fixture-key",
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || "fixture-secret",
  });

  const require = createRequire(path.join(serverDir, "package.json"));
  const mongoose = require("mongoose");
  const jwt = require("jsonwebtoken");
  const { Server } = require("socket.io");
  const { MongoMemoryReplSet } = require("mongodb-memory-server");
  const load = (file) => import(pathToFileURL(path.join(repoRoot, file)).href);
  const { createApp } = await load("server/app.js");
  const { createOriginPolicy, socketCorsOptions } = await load("server/utils/cors.js");
  const { configureSockets } = await load("server/utils/sockets.js");
  const { CURRENT_TERMS_VERSION } = await load("server/utils/terms.js");
  const { getReviewUser } = await load("server/utils/reviewLogin.js");
  const models = {
    User: require(path.join(repoRoot, "models/User.js")),
    Chat: require(path.join(repoRoot, "models/Chat.js")),
    Message: require(path.join(repoRoot, "models/Message.js")),
    Course: require(path.join(repoRoot, "models/Course.js")),
    Report: require(path.join(repoRoot, "models/Report.js")),
    Feedback: require(path.join(repoRoot, "models/Feedback.js")),
  };

  console.log("Starting in-memory MongoDB (the first run downloads mongod)...");
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  mongoose.set("strictQuery", true);
  await mongoose.connect(mongo.getUri(), { dbName: "bchat-fixture" });
  await mongoose.connection.syncIndexes();

  // Seeded media whose file is in scripts/fixture-media is delivered from this
  // server instead of a signed Cloudinary link the simulator can't reach.
  const cloudinary = require("cloudinary").v2;
  const privateDownloadUrl = cloudinary.utils.private_download_url;
  let mediaBase = "";
  cloudinary.utils.private_download_url = (publicId, format, options) => {
    const file = `${String(publicId).split("/").pop()}.${format}`;
    if (mediaBase && String(publicId).startsWith("messages/") && existsSync(path.join(MEDIA_DIR, file))) return `${mediaBase}/__fixture/media/${file}`;
    return privateDownloadUrl(publicId, format, options);
  };

  const accounts = await seed(models, CURRENT_TERMS_VERSION);
  const reviewer = await getReviewUser();
  accounts.review = { user: reviewer, note: `review login ${REVIEW_EMAIL} / ${REVIEW_PASSWORD}; demo chat created by the server` };

  const sign = (user) => jwt.sign({ sub: String(user._id), role: user.role }, JWT_SECRET, { expiresIn: "30d" });
  const tokens = Object.fromEntries(Object.entries(accounts).map(([key, { user }]) => [key, sign(user)]));

  let launch = launchConfig(arg("as", "keep"), tokens);
  const isOriginAllowed = createOriginPolicy();
  const app = createApp({ isOriginAllowed });
  app.get("/__fixture/launch", (_req, res) => res.json(launch));
  app.post("/__fixture/launch", (req, res) => {
    try {
      launch = launchConfig(req.body?.as ?? req.body?.mode, tokens);
      res.json(launch);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  // The stored profile of a seeded user (by key) or any user id, to check what the app saved.
  app.get("/__fixture/db/user/:who", async (req, res) => {
    const userId = accounts[req.params.who]?.user._id ?? req.params.who;
    const user = await models.User.findById(userId).populate("courses", "subjectArea number title").lean();
    if (!user) return res.status(404).json({ error: "no such user" });
    res.json({
      id: String(user._id), username: user.username, termsVersion: user.termsVersion ?? null, year: user.year ?? null,
      major: user.major ?? null, goal: user.goal ?? null, pushToken: user.pushToken ?? null,
      courses: (user.courses ?? []).map((c) => `${c.subjectArea} ${c.number}`),
    });
  });
  // Range requests work (res.sendFile), which AVPlayer needs for video.
  app.get("/__fixture/media/:file", (req, res) => {
    if (!/^[\w-]+\.(jpg|png|mp4)$/.test(req.params.file)) return res.status(404).end();
    res.sendFile(req.params.file, { root: MEDIA_DIR }, (error) => error && !res.headersSent && res.status(404).end());
  });
  app.get("/__fixture/feedback", async (_req, res) => res.json(await models.Feedback.find().lean()));
  // Puts a seeded user into a posting state, to exercise the client's send-error routing.
  //   {"as": "normal", "banned": true}  {"as": "normal", "mutedMinutes": 30}  {"as": "normal", "termsAccepted": false}
  //   {"as": "normal", "reset": true} clears all three.
  app.post("/__fixture/user-state", async (req, res) => {
    const account = accounts[req.body?.as];
    if (!account) return res.status(400).json({ error: `Unknown user "${req.body?.as}"` });
    const { banned, mutedMinutes, termsAccepted, reset } = req.body;
    const update = {};
    if (reset || banned !== undefined) update.bannedAt = banned && !reset ? new Date() : null;
    if (reset || mutedMinutes !== undefined) update.mutedUntil = mutedMinutes && !reset ? new Date(Date.now() + mutedMinutes * 60_000) : null;
    if (reset || termsAccepted !== undefined) update.termsVersion = termsAccepted === false && !reset ? null : CURRENT_TERMS_VERSION;
    const user = await models.User.findByIdAndUpdate(account.user._id, update, { new: true }).lean();
    console.log(`[fixture] user-state ${req.body.as}: bannedAt=${user.bannedAt} mutedUntil=${user.mutedUntil} termsVersion=${user.termsVersion}`);
    res.json({ bannedAt: user.bannedAt, mutedUntil: user.mutedUntil, termsVersion: user.termsVersion });
  });
  app.get("/__fixture/users", (_req, res) =>
    res.json(Object.fromEntries(Object.entries(accounts).map(([key, { user }]) => [key, {
      id: String(user._id), username: user.username, displayName: user.displayName, role: user.role, token: tokens[key],
    }])))
  );

  // A banned account is refused everywhere (401), so the app could never
  // reach /banned. Answer /api/users/me for the banned fixture user only.
  const httpServer = createServer((req, res) => {
    if (req.method === "GET" && req.url === "/api/users/me") {
      try {
        const claims = jwt.verify((req.headers.authorization || "").slice(7), JWT_SECRET);
        if (claims.sub === USERS.u6banned) {
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({
            user: { _id: USERS.u6banned, username: "bo", displayName: "Bo Banned", year: "Junior", courses: [], termsVersion: CURRENT_TERMS_VERSION, bannedAt: new Date().toISOString() },
            currentTermsVersion: CURRENT_TERMS_VERSION,
          }));
          return;
        }
      } catch {}
    }
    app(req, res);
  });
  httpServer.on("request", (req, res) => {
    res.on("finish", () => console.log(`[req] ${req.method} ${req.originalUrl} ${res.statusCode}`));
  });
  const io = new Server(httpServer, socketCorsOptions(isOriginAllowed));
  app.locals.io = io;
  configureSockets(io);
  const port = await listen(httpServer, requestedPort);
  const url = `http://localhost:${port}`;
  mediaBase = url;

  console.log(`\nBChat fixture backend: ${url}`);
  if (port !== 3000) console.log(`Port 3000 was busy. Point the app here: bun scripts/use-fixture.ts ${url}`);
  console.log(`Launch session: ${launch.mode}${launch.as ? ` (${launch.as})` : ""}  [POST ${url}/__fixture/launch {"as": "<user>"}]\n`);
  for (const [key, { user, note }] of Object.entries(accounts)) {
    console.log(`${key.padEnd(10)} ${String(user._id)}  @${user.username} (${user.displayName}, ${user.role})${note ? ` - ${note}` : ""}`);
    console.log(`           ${tokens[key]}`);
  }
  console.log(`\nChats: CS 35L ${CHATS.cs35l}, MATH 32B ${CHATS.math32b}, PHYSICS 1A ${CHATS.physics1a} (normal is not a member), DM normal<->second ${CHATS.dm}`);
  console.log(`       LING 20 ${CHATS.ling20} (${LING20_MESSAGES} messages, more than one page)`);
  console.log(`       Media DM normal<->media ${MEDIA_CHAT} (photos and videos served from ${url}/__fixture/media)`);
  console.log(`Pending report ${REPORT} (normal reported a message in CS 35L)`);

  const shutdown = async () => {
    io.close();
    httpServer.close();
    await mongoose.disconnect();
    await mongo.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

function launchConfig(as, tokens) {
  if (as === "keep" || as === undefined || as === null) return { mode: "keep" };
  if (as === "signed-out") return { mode: "signed-out" };
  if (!tokens[as]) throw new Error(`Unknown user "${as}". Use one of: ${Object.keys(tokens).join(", ")}, signed-out, keep`);
  return { mode: "token", as, token: tokens[as] };
}

function listen(server, port, attempts = 10) {
  return new Promise((resolve, reject) => {
    server.once("error", (error) => {
      if (error.code === "EADDRINUSE" && attempts > 1) resolve(listen(server, port + 1, attempts - 1));
      else reject(error);
    });
    server.listen(port, "0.0.0.0", () => resolve(server.address().port));
  });
}

const CS35L_SCRIPT = [
  ["second", "is anyone else getting merge conflicts on assignment 3?"],
  ["third", "rebase onto the starter branch first, that fixed it for me"],
  ["normal", "same here, `git rebase origin/main` and then fix the Makefile"],
  ["admin", "Reminder: be kind in here, and report anything that breaks the rules."],
  ["second", "TA said office hours are 4-6 in Boelter today"],
  ["third", "is the midterm open note?"],
  ["normal", "one page of notes, double sided"],
  ["second", "thank god"],
  ["third", "does anyone have the lecture 7 slides? the link on bruinlearn is broken"],
  ["normal", "they're in the week 4 folder now"],
  ["second", "", { image: true }],
  ["second", "^ whiteboard from discussion, the shell pipeline example"],
  ["third", "Anyone want to pair on assignment 4?", { threadRoot: "pairing" }],
  ["normal", "I'm in, after 3pm works best", { thread: "pairing" }],
  ["second", "count me in too", { thread: "pairing" }],
  ["normal", "@Cam Nguyen what part are you stuck on?", { mention: "third" }],
  ["third", "the regex for the log parser"],
  ["admin", "Office hours moved to Boelter 3760 this week."],
  ["second", "is the autograder down for anyone else?"],
  ["normal", "works for me now, try again"],
  ["third", "ok it's back"],
  ["second", "how long did 4 take everyone?", { replyTo: 12 }],
  ["normal", "about 6 hours with testing"],
  ["third", "closer to 10 for me lol"],
  ["second", "study group at Powell after? I can grab a table"],
  ["normal", "yes! second floor?"],
  ["second", "yep, by the windows"],
  ["third", "bringing snacks"],
  ["normal", "see you all there"],
  ["third", "BUY CHEAP FOLLOWERS at totally-legit.example", { reported: true }],
  ["second", "uh, reported that"],
  ["admin", "Thanks, looking into it."],
  ["normal", "anyone know if the final is cumulative?"],
  ["second", "syllabus says yes but weighted toward the second half"],
];

const MATH32B_SCRIPT = [
  ["second", "problem set 5 is brutal"],
  ["normal", "the triple integrals in spherical coordinates?"],
  ["second", "yeah, number 7 especially"],
  ["normal", "draw the region first, the bounds fall out of it"],
  ["second", "ohh that helps"],
  ["normal", "discussion section covered a similar one"],
  ["second", "is the quiz on Friday?"],
  ["normal", "Thursday, in discussion"],
];

const DM_SCRIPT = [
  ["second", "hey, are you going to the study group?"],
  ["normal", "yeah! leaving in 10"],
  ["second", "can you save me a seat"],
  ["normal", "of course"],
  ["second", "thanks!!"],
];

const PHYSICS_SCRIPT = [
  ["third", "lab report due tonight right?"],
  ["second", "11:59, yeah"],
];

// A long class chat, so scrolling up has older pages to load (the server sends 50 at a time).
const LING20_MESSAGES = 75;
const LING20_SCRIPT = Array.from({ length: LING20_MESSAGES }, (_, i) => [
  ["second", "third", "normal"][i % 3],
  `ling 20 history #${i + 1}: ${["phonology drills", "syntax trees again", "morphology quiz?", "who has the IPA chart", "section notes posted"][i % 5]}`,
]);

async function seed({ User, Chat, Message, Course, Report }, termsVersion) {
  const now0 = Date.now();
  const onboarded = { termsVersion, termsAcceptedAt: new Date(), emailVerified: true };
  const courses = await Course.insertMany([
    { _id: COURSES.cs35l, subjectArea: "COM SCI", number: "35L", title: "Software Construction", term: "26F" },
    { _id: COURSES.math32b, subjectArea: "MATH", number: "32B", title: "Calculus of Several Variables", term: "26F" },
    { _id: COURSES.physics1a, subjectArea: "PHYSICS", number: "1A", title: "Physics for Scientists and Engineers: Mechanics", term: "26F" },
  ]);
  const users = {
    normal: await User.create({
      _id: USERS.normal, username: "ana", email: "ana@g.ucla.edu", displayName: "Ana Lopez", ...onboarded,
      year: "Junior", major: "Computer Science", goal: "Find study partners", courses: [COURSES.cs35l, COURSES.math32b],
    }),
    second: await User.create({
      _id: USERS.second, username: "ben", email: "ben@g.ucla.edu", displayName: "Ben Park", ...onboarded,
      year: "Sophomore", major: "Mathematics", courses: [COURSES.cs35l, COURSES.math32b, COURSES.physics1a],
    }),
    third: await User.create({
      _id: USERS.third, username: "cam", email: "cam@g.ucla.edu", displayName: "Cam Nguyen", ...onboarded,
      year: "Junior", major: "Computer Engineering", courses: [COURSES.cs35l, COURSES.physics1a],
    }),
    admin: await User.create({
      _id: USERS.admin, username: "ada", email: "ada@g.ucla.edu", displayName: "Ada Admin", role: "admin", ...onboarded,
      year: "Senior", major: "Computer Science", courses: [COURSES.cs35l],
    }),
    muted: await User.create({
      _id: USERS.muted, username: "dana", email: "dana@g.ucla.edu", displayName: "Dana Muted", ...onboarded,
      year: "Junior", major: "Economics", courses: [COURSES.cs35l], mutedUntil: new Date(now0 + 5 * 24 * 3600_000),
    }),
    banned: await User.create({
      _id: USERS.banned, username: "evan", email: "evan@g.ucla.edu", displayName: "Evan Banned", ...onboarded,
      year: "Sophomore", major: "Physics", courses: [COURSES.cs35l], bannedAt: new Date(now0 - 2 * 24 * 3600_000),
    }),
    terms: await User.create({
      _id: USERS.terms, username: "tess", email: "tess@g.ucla.edu", displayName: "Tess Terms", emailVerified: true,
    }),
    u6banned: await User.create({
      _id: USERS.u6banned, username: "bo", email: "bo@g.ucla.edu", displayName: "Bo Banned", ...onboarded, bannedAt: new Date(),
    }),
    onboarding: await User.create({
      _id: USERS.onboarding, username: "quinn", email: "quinn@g.ucla.edu", displayName: "Quinn New", ...onboarded,
    }),
    decline: await User.create({
      _id: USERS.decline, username: "dara", email: "dara@g.ucla.edu", displayName: "Dara Decline", emailVerified: true,
    }),
  };

  const chatName = (course) => `${course.subjectArea} ${course.number} — ${course.title}`;
  const members = (...keys) => keys.map((key) => users[key]._id);
  await Chat.create([
    { _id: CHATS.cs35l, name: chatName(courses[0]), kind: "class", isGroup: true, course: COURSES.cs35l,
      members: members("normal", "second", "third", "admin"), createdBy: USERS.normal },
    { _id: CHATS.math32b, name: chatName(courses[1]), kind: "class", isGroup: true, course: COURSES.math32b,
      members: members("normal", "second"), createdBy: USERS.normal },
    { _id: CHATS.physics1a, name: chatName(courses[2]), kind: "class", isGroup: true, course: COURSES.physics1a,
      members: members("second", "third"), createdBy: USERS.second },
    { _id: CHATS.dm, name: "Direct message", kind: "direct", isGroup: false,
      directKey: [USERS.normal, USERS.second].sort().join(":"), members: [USERS.normal, USERS.second].sort(), createdBy: USERS.second },
  ]);

  let sequence = 0;
  let reportedMessage;
  const now = Date.now();
  async function post(chatId, script, startMinutesAgo) {
    const created = [];
    const threadRoots = {};
    for (const [i, [who, text, opts = {}]] of script.entries()) {
      sequence += 1;
      const at = new Date(now - (startMinutesAgo - i * 7) * 60_000);
      const message = {
        _id: id("6530", sequence), chatId, senderId: users[who]._id, text, createdAt: at, updatedAt: at,
      };
      if (opts.image) {
        message.mediaUrls = [`https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/authenticated/v1/messages/${users[who]._id}/fixture-whiteboard.jpg`];
        message.mediaTypes = ["image"];
        message.mediaUrl = message.mediaUrls[0];
      }
      if (opts.thread) message.threadRootId = threadRoots[opts.thread];
      if (opts.mention) message.mentions = [users[opts.mention]._id];
      if (opts.replyTo !== undefined) message.replyTo = created[opts.replyTo]._id;
      const doc = await Message.create(message);
      if (opts.threadRoot) threadRoots[opts.threadRoot] = doc._id;
      if (opts.reported) reportedMessage = doc;
      created.push(doc);
    }
    const last = created.filter((m) => !m.threadRootId).at(-1);
    await Chat.updateOne({ _id: chatId }, { lastMessageAt: last.createdAt });
    return created;
  }

  const cs = await post(CHATS.cs35l, CS35L_SCRIPT, CS35L_SCRIPT.length * 7 + 30);
  await post(CHATS.math32b, MATH32B_SCRIPT, 60 * 24 + MATH32B_SCRIPT.length * 7);
  await post(CHATS.physics1a, PHYSICS_SCRIPT, 60 * 30);
  await post(CHATS.dm, DM_SCRIPT, 45);

  const react = (message, emoji, ...keys) =>
    Message.updateOne({ _id: message._id }, { $push: { reactions: { $each: keys.map((k) => ({ emoji, userId: users[k]._id })) } } });
  await react(cs[1], "👍", "normal", "second");
  await react(cs[4], "❤️", "normal");
  await react(cs[10], "😂", "third", "normal");
  await react(cs[24], "🎉", "normal", "third", "admin");

  await User.updateOne({ _id: USERS.normal }, { $push: { blockedUsers: USERS.third } });
  await Report.create({
    reporterId: USERS.normal, targetType: "user", targetId: USERS.third, reason: "harassment",
    details: "Rude in DMs", status: "actioned", actions: ["warned"], resolvedBy: USERS.admin, resolvedAt: new Date(),
  });
  const ling20 = await Course.create({ _id: COURSES.ling20, subjectArea: "LING", number: "20", title: "Introduction to Linguistic Analysis", term: "26F" });
  await User.updateMany({ _id: { $in: [USERS.normal, USERS.second, USERS.third] } }, { $push: { courses: COURSES.ling20 } });
  await Chat.create({ _id: CHATS.ling20, name: chatName(ling20), kind: "class", isGroup: true, course: COURSES.ling20,
    members: members("normal", "second", "third"), createdBy: USERS.second });
  await post(CHATS.ling20, LING20_SCRIPT, 60 * 72 + LING20_MESSAGES * 7);

  await Report.create({
    _id: REPORT, reporterId: USERS.normal, targetType: "message", targetId: reportedMessage._id,
    reason: "spam", details: "Advertising in the class chat",
  });
  await Report.create([
    { reporterId: USERS.second, targetType: "message", targetId: reportedMessage._id, reason: "inappropriate_content", details: "" },
    { reporterId: USERS.normal, targetType: "message", targetId: cs[5]._id, reason: "harassment", details: "Rude to me earlier" },
    { reporterId: USERS.normal, targetType: "user", targetId: USERS.muted, reason: "harassment", details: "Keeps DMing me" },
    { reporterId: USERS.second, targetType: "user", targetId: USERS.banned, reason: "hate_speech", details: "Offensive profile" },
    { reporterId: USERS.second, targetType: "message", targetId: cs[2]._id, reason: "other", details: "Seeded resolved report",
      status: "actioned", actions: ["removed_message", "warned"], resolvedBy: USERS.admin, resolvedAt: new Date(now0 - 3600_000), resolutionNote: "Warned" },
  ]);

  // Additive seeds for inbox pagination (many: 26 class chats, newest first) and the empty inbox (empty: no courses).
  const manyUser = await User.create({
    _id: USERS.many, username: "maya", email: "maya@g.ucla.edu", displayName: "Maya Many", ...onboarded,
    year: "Senior", major: "Mathematics",
  });
  const emptyUser = await User.create({
    _id: USERS.empty, username: "eli", email: "eli@g.ucla.edu", displayName: "Eli Empty", ...onboarded,
    year: "Freshman", major: "Undeclared",
  });
  const MANY_SUBJECTS = ["ENGL", "HIST", "CHEM", "BIOL", "ECON", "PSYCH", "STATS", "ART", "MUSC", "PHIL", "ASTR", "SOCIO", "GEOG"];
  const manyCourses = await Course.insertMany(Array.from({ length: 26 }, (_, i) => ({
    _id: id("6511", i + 1), subjectArea: MANY_SUBJECTS[i % MANY_SUBJECTS.length], number: `${10 + i}`, title: `Seminar ${i + 1}`, term: "26F",
  })));
  await Chat.create(manyCourses.map((course, i) => ({
    _id: id("6521", i + 1), name: chatName(course), kind: "class", isGroup: true, course: course._id,
    members: [manyUser._id, users.second._id], createdBy: manyUser._id,
  })));
  for (const [i, course] of manyCourses.entries()) {
    await post(id("6521", i + 1), [["second", `Welcome to ${course.subjectArea} ${course.number}!`]], 60 * (i + 1));
  }

  const mediaUser = await User.create({
    _id: USERS.media, username: "mo", email: "mo@g.ucla.edu", displayName: "Mo Media", ...onboarded,
    year: "Sophomore", major: "Design Media Arts",
  });
  await Chat.create({ _id: MEDIA_CHAT, name: "Direct message", kind: "direct", isGroup: false,
    directKey: [USERS.normal, USERS.media].sort().join(":"), members: [USERS.normal, USERS.media].sort(), createdBy: USERS.media });
  const mediaRef = (owner, file) => {
    const [name, ext] = file.split(".");
    const type = ext === "mp4" ? "video" : "image";
    return { url: `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/${type}/authenticated/v1/messages/${owner}/${name}.${ext}`, type };
  };
  const MEDIA_SCRIPT = [
    [USERS.media, "", ["landscape.jpg"]],
    [USERS.media, "this one is really tall", ["tall.jpg"]],
    [USERS.normal, "", ["portrait.jpg"]],
    [USERS.media, "", ["clip.mp4"]],
    [USERS.media, "", ["set1.jpg", "set2.jpg"]],
    [USERS.media, "", ["set3.jpg", "portrait-clip.mp4", "set4.jpg"]],
    [USERS.media, "the whole album", ["set1.jpg", "set2.jpg", "set3.jpg", "set4.jpg", "set5.jpg", "set6.jpg"]],
    [USERS.normal, "these are great"],
  ];
  for (const [i, [sender, text, files = []]] of MEDIA_SCRIPT.entries()) {
    const at = new Date(now - (30 - i * 3) * 60_000);
    const media = files.map((file) => mediaRef(sender, file));
    await Message.create({
      _id: id("6534", i + 1), chatId: MEDIA_CHAT, senderId: sender, text, createdAt: at, updatedAt: at,
      ...(media.length && { mediaUrls: media.map((m) => m.url), mediaTypes: media.map((m) => m.type), mediaUrl: media[0].url }),
    });
    if (i === MEDIA_SCRIPT.length - 1) await Chat.updateOne({ _id: MEDIA_CHAT }, { lastMessageAt: at });
  }

  return {
    normal: { user: users.normal, note: "onboarded; CS 35L, MATH 32B, DM with second" },
    media: { user: mediaUser, note: "DM with normal full of photos and videos (served by the fixture)" },
    many: { user: manyUser, note: "onboarded; 26 class chats (inbox pagination)" },
    empty: { user: emptyUser, note: "onboarded; no courses or chats (empty inbox)" },
    second: { user: users.second, note: "onboarded; posts the image and the DM" },
    third: { user: users.third },
    admin: { user: users.admin, note: "role admin; 1 pending report" },
    terms: { user: users.terms, note: "has not accepted the Terms (session goes to /auth/terms)" },
    u6banned: { user: users.u6banned, note: "banned; the fixture answers /api/users/me for it so the app reaches /banned" },
    onboarding: { user: users.onboarding, note: "Terms accepted, no year (session goes to the questionnaire)" },
    muted: { user: users.muted, note: "muted for 5 days; pending user report from normal" },
    banned: { user: users.banned, note: "banned; pending user report from second" },
    decline: { user: users.decline, note: "has not accepted the Terms; for the decline path, so terms stays reusable" },
  };
}

// The shared models in ../models `require("mongoose")`, which resolves only
// through NODE_PATH, and NODE_PATH is read at process start.
if (process.env.BCHAT_FIXTURE_CHILD !== "1") {
  const child = spawn("node", [fileURLToPath(import.meta.url), ...process.argv.slice(2)], {
    stdio: "inherit",
    env: {
      ...process.env,
      BCHAT_FIXTURE_CHILD: "1",
      NODE_PATH: [serverModules, process.env.NODE_PATH].filter(Boolean).join(path.delimiter),
    },
  });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
  child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
} else {
  await main();
}
