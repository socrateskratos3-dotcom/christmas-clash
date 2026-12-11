# Christmas Clash website: how to put it online

## What is in this folder
- `index.html`  The landing page (the front door of your site).
- `play.html`  The game itself. The "Play" buttons open this.
- The Download APK buttons link to the GitHub Release `android-latest`, which GitHub Actions updates on every build.
- `assets/`  Pictures and fonts. Do not rename anything inside.
- `manifest.webmanifest` and `sw.js`  These let people install the game as an app and play it offline.
- `ranks.html`  The public leaderboards page.
- `config.js`  Where you paste your database keys to turn on accounts and leaderboards.
- `supabase/schema.sql`  The database set-up. See `SETUP-ONLINE.md` for the steps.

## Step 1: Look at it on your computer
Double-click `index.html`. It opens in your browser. (The install and offline features only work once the site is online.)

## Step 2: Add your Android APK
1. Build the APK with the Android project (see its README).
2. Copy the file into the `downloads` folder.
3. Rename it exactly: `christmas-clash.apk`

## Step 3: Put the site online (free)
Pick ONE of these.

### Easiest: Netlify Drop
1. Go to https://app.netlify.com/drop
2. Drag this whole folder onto the page.
3. You get a web address right away. Open it on your phone and test Play.

### GitHub Pages
1. Make a free account at https://github.com and create a new repository (public).
2. Upload all the files and folders from this folder.
3. Open Settings, then Pages. Under "Build and deployment" choose "Deploy from a branch", pick `main` and `/ (root)`, then Save.
4. After a minute your site is at `https://YOUR-NAME.github.io/REPOSITORY-NAME/`.

### Cloudflare Pages
Make a free account, choose Pages, then "Upload assets", and upload this folder.

## Step 4: Use your own domain name
1. Buy a domain from any registrar (Namecheap, Porkbun, GoDaddy and so on).
2. In your host (Netlify, GitHub Pages or Cloudflare), open the domain settings and add your domain. It shows you the DNS records to copy.
3. Paste those records into your registrar's DNS page. Wait a few minutes to a few hours.
4. HTTPS (the padlock) is turned on automatically. Keep it on: online play, fullscreen and "install as app" need it.

## Updating the game later
1. Replace `play.html` with the new game file. If I give you a new game file, do this:
   open `sw.js`, find `const VERSION='cclash-v1'`, and change it to the next number (this version already uses `cclash-v14`, so use `cclash-v15`, then v16 and so on).
   This makes players' phones download the new version instead of the old saved one.
2. Upload the changed files to your host again.

## Good to know
- Without an account, mastery progress and skin choices are saved in each player's own browser. With an account (see `SETUP-ONLINE.md`) they follow the player to any device.
- Accounts, online mastery, top wins and the gauntlet leaderboard are included. They switch on once you follow `SETUP-ONLINE.md`. Until then the game works the same as before, offline.
- Online play uses a free public matchmaking service. If it is ever down, players see a message that it could not connect.
