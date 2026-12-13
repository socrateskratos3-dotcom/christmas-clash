# Christmas Clash Online: game server (phase 1)

Authoritative Node WebSocket server for the walk-around world. Clients send only `join`, `move` (a target point), `stop` and `chat`.
The server does the pathfinding, movement and chat rate limits, and sends the world state 10 times a second.

## Run it on your computer
```
cd mmo-server
npm install
npm start          # listens on :8080
```
Then open `site/world.html` in a browser (on localhost it connects to `ws://localhost:8080` by itself),
or add `?server=ws://YOUR-PC-IP:8080` to test from a phone on the same Wi-Fi.

## Host it for everyone
Any host that runs a Node or Docker app with WebSocket support works (Fly.io, Railway, Render paid plan). A free plan that sleeps is not good enough for a live world.
1. Deploy the `mmo-server` folder (a `Dockerfile` is included).
2. Set `ALLOWED_ORIGINS` to your site address, e.g. `https://your-site.netlify.app`, so other sites cannot use your server.
3. Put the server address in `site/config.js` as `mmoServer: 'wss://your-server-host'` and push. Netlify republishes the site.

## Settings (environment variables)
| Name | Default | Meaning |
| --- | --- | --- |
| `PORT` | 8080 | Port to listen on |
| `ALLOWED_ORIGINS` | any | Comma-separated site addresses allowed to connect |
| `MAX_PLAYERS` | 60 | Players allowed in the world at once |

`GET /health` returns `{"ok":true,"players":N}` for host health checks.

## Not in phase 1 yet
Accounts and saved characters (guests only for now), monsters, skills, items, parties. See the plan document.
