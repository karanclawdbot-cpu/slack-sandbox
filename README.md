# Slack Sandbox

A local mock Slack Web API server for testing Slack integrations without hitting the real Slack API. All state is in-memory and resets on restart.

## Quick start

```bash
npm install
npm start        # starts on port 3100
# or
npm run dev      # starts with file watching (auto-restart on changes)
```

Set a custom port with `PORT=8080 npm start`.

## Pointing Slack SDKs at the sandbox

Most official Slack SDKs let you override the base URL:

**Node.js (@slack/web-api):**

```js
const { WebClient } = require("@slack/web-api");
const client = new WebClient("xoxb-fake-token", {
  slackApiUrl: "http://localhost:3100/api/",
});
```

**Python (slack_sdk):**

```python
from slack_sdk import WebClient
client = WebClient(token="xoxb-fake-token", base_url="http://localhost:3100/api/")
```

**curl:**

```bash
curl -X POST http://localhost:3100/api/chat.postMessage \
  -H "Authorization: Bearer xoxb-fake-token" \
  -H "Content-Type: application/json" \
  -d '{"channel": "C001GENERAL", "text": "Hello from curl!"}'
```

## Authentication

The server checks that a token is present (via `Authorization: Bearer <token>` header or `token` body/query param) but does not validate it. Any `xoxb-*`, `xoxp-*`, or arbitrary string works.

## Seed data

On startup (and after `POST /admin/reset`), the server is populated with:

| Type     | Data                                                |
| -------- | --------------------------------------------------- |
| Channels | `#general` (C001GENERAL), `#random` (C002RANDOM), `#dev` (C003DEV) |
| Users    | alice (U001ALICE), bob (U002BOB), charlie (U003CHARLIE)              |
| Messages | 3 sample messages in #general                       |

## Slack API endpoints

All endpoints accept both GET and POST. Request bodies can be JSON or `application/x-www-form-urlencoded`.

| Endpoint                        | Description                      |
| ------------------------------- | -------------------------------- |
| `POST /api/chat.postMessage`    | Send a message to a channel      |
| `GET  /api/conversations.list`  | List all channels                |
| `GET  /api/conversations.history` | Get messages in a channel (param: `channel`) |
| `POST /api/conversations.create` | Create a new channel (param: `name`) |
| `POST /api/conversations.join`  | Join a channel (param: `channel`) |
| `GET  /api/users.list`          | List all users                   |
| `POST /api/users.info`          | Get a single user (param: `user`) |
| `POST /api/reactions.add`       | Add a reaction (params: `channel`, `timestamp`, `name`) |
| `GET  /api/auth.test`           | Test authentication              |
| `POST /api/files.upload`        | Mock file upload (always succeeds) |

All responses follow Slack format: `{"ok": true, ...}` or `{"ok": false, "error": "..."}`.

## Admin / debug endpoints

These are not part of the real Slack API — they're for inspecting and controlling the sandbox.

| Endpoint             | Description                                   |
| -------------------- | --------------------------------------------- |
| `GET /admin/state`   | Dump full in-memory state as JSON             |
| `POST /admin/reset`  | Reset all state back to seed data             |
| `GET /admin/events`  | List all API calls received (method, timestamp, params). Optional `?limit=N` |
