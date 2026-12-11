# Christmas Clash

Caricature Christmas fighting game.

- `site/`: the website that Netlify publishes (`index.html` is the landing page, `play.html` is the game).
- `android-app/`: the Capacitor Android project. Build the APK from here.
- `christmas-clash.html`: standalone single-file copy of the game.

Netlify reads `netlify.toml` and publishes the `site` folder on every push to `main`.
When the game changes, bump `VERSION` in `site/sw.js` so players get the update.
