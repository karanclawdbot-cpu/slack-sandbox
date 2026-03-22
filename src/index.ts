import express, { Request, Response, NextFunction } from "express";

// ── Types ────────────────────────────────────────────────────────────────────

interface User {
  id: string;
  team_id: string;
  name: string;
  real_name: string;
  is_bot: boolean;
  is_admin: boolean;
  deleted: boolean;
  profile: {
    display_name: string;
    email: string;
    image_48: string;
    real_name: string;
  };
}

interface Reaction {
  name: string;
  users: string[];
  count: number;
}

interface Message {
  type: "message";
  user: string;
  text: string;
  ts: string;
  reactions: Reaction[];
}

interface Channel {
  id: string;
  name: string;
  is_channel: boolean;
  is_member: boolean;
  is_private: boolean;
  is_archived: boolean;
  topic: { value: string; creator: string; last_set: number };
  purpose: { value: string; creator: string; last_set: number };
  members: string[];
  created: number;
  num_members: number;
}

interface EventEntry {
  method: string;
  path: string;
  timestamp: string;
  params: Record<string, unknown>;
}

interface State {
  team: { id: string; name: string; domain: string };
  users: User[];
  channels: Channel[];
  messages: Record<string, Message[]>; // channel_id -> messages
  events: EventEntry[];
}

// ── Helpers ──────────────────────────────────────────────────────────────────

let tsCounter = Date.now() / 1000;
function nextTs(): string {
  tsCounter += 0.000001;
  return tsCounter.toFixed(6);
}

function genId(prefix: string): string {
  return prefix + Math.random().toString(36).slice(2, 11).toUpperCase();
}

// ── Seed data ────────────────────────────────────────────────────────────────

function buildSeedState(): State {
  const team = { id: "T000SANDBOX", name: "Sandbox Workspace", domain: "sandbox" };

  const users: User[] = [
    {
      id: "U001ALICE",
      team_id: team.id,
      name: "alice",
      real_name: "Alice Anderson",
      is_bot: false,
      is_admin: true,
      deleted: false,
      profile: { display_name: "alice", email: "alice@sandbox.test", image_48: "https://placeholders.dev/48", real_name: "Alice Anderson" },
    },
    {
      id: "U002BOB",
      team_id: team.id,
      name: "bob",
      real_name: "Bob Baker",
      is_bot: false,
      is_admin: false,
      deleted: false,
      profile: { display_name: "bob", email: "bob@sandbox.test", image_48: "https://placeholders.dev/48", real_name: "Bob Baker" },
    },
    {
      id: "U003CHARLIE",
      team_id: team.id,
      name: "charlie",
      real_name: "Charlie Chen",
      is_bot: false,
      is_admin: false,
      deleted: false,
      profile: { display_name: "charlie", email: "charlie@sandbox.test", image_48: "https://placeholders.dev/48", real_name: "Charlie Chen" },
    },
  ];

  const allUserIds = users.map((u) => u.id);

  const channels: Channel[] = [
    {
      id: "C001GENERAL",
      name: "general",
      is_channel: true,
      is_member: true,
      is_private: false,
      is_archived: false,
      topic: { value: "Company-wide announcements", creator: "U001ALICE", last_set: 0 },
      purpose: { value: "General discussion", creator: "U001ALICE", last_set: 0 },
      members: [...allUserIds],
      created: 1700000000,
      num_members: 3,
    },
    {
      id: "C002RANDOM",
      name: "random",
      is_channel: true,
      is_member: true,
      is_private: false,
      is_archived: false,
      topic: { value: "Non-work banter", creator: "U001ALICE", last_set: 0 },
      purpose: { value: "Random chatter", creator: "U001ALICE", last_set: 0 },
      members: [...allUserIds],
      created: 1700000001,
      num_members: 3,
    },
    {
      id: "C003DEV",
      name: "dev",
      is_channel: true,
      is_member: true,
      is_private: false,
      is_archived: false,
      topic: { value: "Development discussion", creator: "U002BOB", last_set: 0 },
      purpose: { value: "Engineering talk", creator: "U002BOB", last_set: 0 },
      members: [...allUserIds],
      created: 1700000002,
      num_members: 3,
    },
  ];

  const messages: Record<string, Message[]> = {
    C001GENERAL: [
      { type: "message", user: "U001ALICE", text: "Welcome to the sandbox workspace! 🎉", ts: "1700000010.000001", reactions: [] },
      { type: "message", user: "U002BOB", text: "Hey everyone, glad to be here.", ts: "1700000020.000002", reactions: [] },
      { type: "message", user: "U003CHARLIE", text: "Let's build something cool.", ts: "1700000030.000003", reactions: [{ name: "rocket", users: ["U001ALICE", "U002BOB"], count: 2 }] },
    ],
    C002RANDOM: [],
    C003DEV: [],
  };

  return { team, users, channels, messages, events: [] };
}

// ── State ────────────────────────────────────────────────────────────────────

let state: State = buildSeedState();

// ── Express app ──────────────────────────────────────────────────────────────

const app = express();

// Parse JSON and URL-encoded bodies (Slack clients send both)
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Logging middleware ───────────────────────────────────────────────────────

app.use("/api", (req: Request, _res: Response, next: NextFunction) => {
  state.events.push({
    method: req.method,
    path: req.path,
    timestamp: new Date().toISOString(),
    params: { ...req.query, ...req.body },
  });
  next();
});

// ── Auth middleware (for /api routes only) ────────────────────────────────────

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const tokenBody = req.body?.token || req.query?.token;

  const token = authHeader?.replace(/^Bearer\s+/i, "") || tokenBody;

  if (!token) {
    res.json({ ok: false, error: "not_authed" });
    return;
  }

  // Accept anything that looks like a token — no real validation
  next();
}

app.use("/api", requireAuth);

// ── Helper: extract params from GET query or POST body ───────────────────────

function params(req: Request): Record<string, string> {
  return { ...req.query, ...req.body } as Record<string, string>;
}

// ── Slack API endpoints ──────────────────────────────────────────────────────

// auth.test
app.all("/api/auth.test", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    url: `https://${state.team.domain}.slack.com/`,
    team: state.team.name,
    user: "sandbox-bot",
    team_id: state.team.id,
    user_id: "UBOT000001",
    bot_id: "BBOT000001",
  });
});

// conversations.list
app.all("/api/conversations.list", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    channels: state.channels.map((ch) => ({
      ...ch,
      num_members: ch.members.length,
    })),
    response_metadata: { next_cursor: "" },
  });
});

// conversations.history
app.all("/api/conversations.history", (req: Request, res: Response) => {
  const { channel, limit } = params(req);

  if (!channel) {
    res.json({ ok: false, error: "channel_not_found" });
    return;
  }

  const ch = state.channels.find((c) => c.id === channel);
  if (!ch) {
    res.json({ ok: false, error: "channel_not_found" });
    return;
  }

  const msgs = state.messages[channel] || [];
  const n = Math.min(parseInt(limit) || 100, 1000);
  // Return newest first, like real Slack
  const slice = msgs.slice(-n).reverse();

  res.json({
    ok: true,
    messages: slice,
    has_more: msgs.length > n,
    response_metadata: { next_cursor: "" },
  });
});

// conversations.create
app.all("/api/conversations.create", (req: Request, res: Response) => {
  const { name, is_private } = params(req);

  if (!name) {
    res.json({ ok: false, error: "invalid_name_required" });
    return;
  }

  const normalized = name.toLowerCase().replace(/[^a-z0-9_-]/g, "-");
  if (state.channels.find((c) => c.name === normalized)) {
    res.json({ ok: false, error: "name_taken" });
    return;
  }

  const ch: Channel = {
    id: genId("C"),
    name: normalized,
    is_channel: true,
    is_member: true,
    is_private: is_private === "true",
    is_archived: false,
    topic: { value: "", creator: "", last_set: 0 },
    purpose: { value: "", creator: "", last_set: 0 },
    members: [],
    created: Math.floor(Date.now() / 1000),
    num_members: 0,
  };

  state.channels.push(ch);
  state.messages[ch.id] = [];

  res.json({ ok: true, channel: ch });
});

// conversations.join
app.all("/api/conversations.join", (req: Request, res: Response) => {
  const { channel } = params(req);

  const ch = state.channels.find((c) => c.id === channel);
  if (!ch) {
    res.json({ ok: false, error: "channel_not_found" });
    return;
  }

  // Add a synthetic bot user to members if not already
  if (!ch.members.includes("UBOT000001")) {
    ch.members.push("UBOT000001");
    ch.num_members = ch.members.length;
  }

  res.json({ ok: true, channel: ch });
});

// chat.postMessage
app.all("/api/chat.postMessage", (req: Request, res: Response) => {
  const { channel, text, user } = params(req);

  if (!channel) {
    res.json({ ok: false, error: "channel_not_found" });
    return;
  }
  if (!text) {
    res.json({ ok: false, error: "no_text" });
    return;
  }

  const ch = state.channels.find((c) => c.id === channel || c.name === channel);
  if (!ch) {
    res.json({ ok: false, error: "channel_not_found" });
    return;
  }

  const ts = nextTs();
  const msg: Message = {
    type: "message",
    user: user || "UBOT000001",
    text,
    ts,
    reactions: [],
  };

  if (!state.messages[ch.id]) state.messages[ch.id] = [];
  state.messages[ch.id].push(msg);

  res.json({
    ok: true,
    channel: ch.id,
    ts,
    message: msg,
  });
});

// users.list
app.all("/api/users.list", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    members: state.users,
    cache_ts: Math.floor(Date.now() / 1000),
    response_metadata: { next_cursor: "" },
  });
});

// users.info
app.all("/api/users.info", (req: Request, res: Response) => {
  const { user } = params(req);

  if (!user) {
    res.json({ ok: false, error: "user_not_found" });
    return;
  }

  const u = state.users.find((u) => u.id === user);
  if (!u) {
    res.json({ ok: false, error: "user_not_found" });
    return;
  }

  res.json({ ok: true, user: u });
});

// reactions.add
app.all("/api/reactions.add", (req: Request, res: Response) => {
  const { channel, timestamp, name } = params(req);

  if (!channel || !timestamp || !name) {
    res.json({ ok: false, error: "invalid_arg" });
    return;
  }

  const msgs = state.messages[channel];
  if (!msgs) {
    res.json({ ok: false, error: "channel_not_found" });
    return;
  }

  const msg = msgs.find((m) => m.ts === timestamp);
  if (!msg) {
    res.json({ ok: false, error: "message_not_found" });
    return;
  }

  let reaction = msg.reactions.find((r) => r.name === name);
  if (reaction) {
    if (!reaction.users.includes("UBOT000001")) {
      reaction.users.push("UBOT000001");
      reaction.count++;
    } else {
      res.json({ ok: false, error: "already_reacted" });
      return;
    }
  } else {
    msg.reactions.push({ name, users: ["UBOT000001"], count: 1 });
  }

  res.json({ ok: true });
});

// files.upload (mock — just acknowledge)
app.all("/api/files.upload", (req: Request, res: Response) => {
  const { channels, filename, title } = params(req);

  res.json({
    ok: true,
    file: {
      id: genId("F"),
      name: filename || "uploaded_file",
      title: title || filename || "Uploaded file",
      mimetype: "application/octet-stream",
      size: 0,
      channels: channels ? channels.split(",") : [],
      created: Math.floor(Date.now() / 1000),
    },
  });
});

// ── Admin/debug endpoints ────────────────────────────────────────────────────

app.get("/admin/state", (_req: Request, res: Response) => {
  res.json(state);
});

app.post("/admin/reset", (_req: Request, res: Response) => {
  state = buildSeedState();
  tsCounter = Date.now() / 1000;
  res.json({ ok: true, message: "State reset to seed data" });
});

app.get("/admin/events", (req: Request, res: Response) => {
  const limit = parseInt(req.query.limit as string) || 50;
  res.json({ events: state.events.slice(-limit), total: state.events.length });
});

// ── Catch-all for unknown /api/* routes ──────────────────────────────────────

app.all("/api/{*rest}", (req: Request, res: Response) => {
  res.status(200).json({ ok: false, error: "unknown_method", method: req.path });
});

// ── Start server ─────────────────────────────────────────────────────────────

const PORT = parseInt(process.env.PORT || "3100");

app.listen(PORT, () => {
  console.log(`🔧 Slack Sandbox API running on http://localhost:${PORT}`);
  console.log(`   Slack API base URL: http://localhost:${PORT}/api/`);
  console.log(`   Admin state:        http://localhost:${PORT}/admin/state`);
  console.log(`   Admin reset:        POST http://localhost:${PORT}/admin/reset`);
  console.log(`   Admin events:       http://localhost:${PORT}/admin/events`);
  console.log(`\n   Seed data: 3 channels (#general, #random, #dev), 3 users (alice, bob, charlie)`);
  console.log(`   Set SLACK_API_URL=http://localhost:${PORT}/api to point SDKs here.\n`);
});
