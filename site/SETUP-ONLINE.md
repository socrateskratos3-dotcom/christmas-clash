# Turn on accounts and leaderboards (free, about 15 minutes)

This uses Supabase, a free online database. Until you do this, the game works fully offline and the
ACCOUNT and RANKS buttons just say "not set up yet".

## Step 1: Make a Supabase project
1. Go to https://supabase.com and sign up (free).
2. Click **New project**. Name it `christmas-clash`. Pick the region closest to your players (for the Philippines, choose Singapore).
3. Choose a database password and save it somewhere safe. Click **Create new project** and wait about 2 minutes.

## Step 2: Create the tables and rules
1. In the left menu click **SQL Editor**, then **New query**.
2. Open the file `supabase/schema.sql` from this folder in any text editor. Copy ALL of it.
3. Paste it into the SQL Editor and click **Run**. You should see "Success. No rows returned".
   (It is safe to run again if you are not sure.)

### Updating an existing setup (Quick Match, Who's online, Online W/L, online history)
If you already ran `schema.sql` before, run it **again**: open SQL Editor, paste the whole new file, press Run.
It is safe to run more than once. It keeps all existing accounts and scores and only adds the new parts.
Until you do this, Quick Match and the new tabs show "The online database needs the new update".

## Step 3: Let players sign up with just a username
Players sign in with a username and password. The game quietly turns the username into a hidden email, so players never need a real email address. For that to work:
1. Left menu: **Authentication**, then **Sign In / Providers** (older dashboards: **Providers**).
2. Open **Email**. Turn **OFF** "Confirm email". Make sure sign-ups are allowed. Click **Save**.

## Step 4: Copy your two keys
1. Left menu: **Project Settings**, then **API** (or **API Keys**).
2. Copy the **Project URL** (looks like `https://abcdxyz.supabase.co`).
3. Copy the **anon public** key (a long text starting with `eyJ`).
   Do NOT use the `service_role` key anywhere. It is secret.

## Step 5: Paste them into config.js
Open `config.js` in this folder and fill in the two lines:

    window.CCLASH_CONFIG = {
      url: 'https://abcdxyz.supabase.co',
      key: 'eyJhbGciOi...your anon key...'
    };

- **Website:** upload the changed `config.js` to your host.
- **Android app:** put the same `config.js` in the Android project's `www` folder, then run
  `npx cap sync android` and build the APK again.

## Step 6: Try it
Open the game, tap **SIGN IN** (top left of the select screen), create an account, win a fight, then tap **RANKS**.
The website page `ranks.html` shows the same boards.

## What gets saved and shown
- **Top wins:** wins against the CPU (including gauntlet) and in online matches.
- **Mastery:** XP for every fighter. You can look at the top players for each fighter.
- **Gauntlet:** the highest stage each player has cleared, and which fighter they used.
- **Weekly boards:** Top wins and Gauntlet also have a "This week" view that starts fresh every Monday at 00:00 UTC (08:00 in the Philippines). Mastery is always all-time.
- Only the username and these numbers are public. No emails, no passwords.
- The first time a player signs in, the mastery they already earned on that device is uploaded once.

## Good to know
- **Forgot password:** there is no email, so there is no "forgot password" button. The simplest fix is a new account. You can also set a new password yourself in Supabase: **Authentication > Users**, find `username@clash.player`, and edit it.
- **Removing a cheater:** Supabase **Table Editor > profiles**, delete their row. Their scores disappear from the boards.
- **Free plan:** Supabase pauses a free project after a week with no use. Open the dashboard and click Restore.
- **Cheating:** the database refuses silly results (XP is worked out by the server, results come at most every 15 seconds, and the gauntlet can only climb a few stages at a time, no faster than 12 seconds per stage). Someone who writes their own code could still fake a believable result. That is fine for friends and a community. A big competitive leaderboard would need the server to check each fight, which is a larger project.

## Online features (v2)
- **Quick Match** (QUICK MATCH button, or the M key): finds another signed-in player automatically. Players must be signed in.
- **Who's online** (WHO'S ONLINE button, or the N key): signed-in players seen in the last minute and what they are doing.
- **Online W/L** leaderboard tab: wins and losses from online matches between two signed-in players. A match counts only when both players' games report the same result.
- **Online history** tab: the latest online matches, for everyone or just your own.

