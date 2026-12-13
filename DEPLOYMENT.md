# ATW Studio deployment

Run `streamlit run app.py` with the dependencies in `requirements.txt`. The application uses local MP4s by default.

## Supabase

The optional settings work as environment variables or as top-level entries in Streamlit Secrets. Never put the service key in a browser, a public URL, Git or the theme configuration.

1. Create the `studio-media` Storage bucket. Direct unsigned URLs require public read access. Keep writes restricted. The bucket must accept video/mp4 and files at least as large as the biggest film.
2. For automatic upload, set `SUPABASE_URL` to the project URL and `SUPABASE_SERVICE_KEY` to its server-side service key. The first page load checks the bucket and streams missing files to it. Existing objects are skipped. Results are cached for an hour per file list. Sync can run while the site still serves local media.
3. Set `SUPABASE_MEDIA_BASE` to `https://PROJECT.supabase.co/storage/v1/object/public/studio-media` once the objects are available. Replace PROJECT with your project reference. The browser requests relative paths such as `assets/videos/brand-hand.mp4` directly. The app can serve hosted media with just this setting. Remove it to restore local playback.

## Frontend releases

Edit the readable assets in `dist/`. With Node installed, run `npm install --no-save --no-package-lock terser@5` and `node scripts/build.mjs` from the repository root after changing JavaScript, including inline Meridian scripts. Commit the updated `release/` files with the sources. Streamlit embeds the minified scripts. Serving the development directory directly bypasses this step.

## HTTP headers

On a self-hosted deployment, run Streamlit with `--server.address=127.0.0.1` on port 8501. Set `ATW_HOST` to the public hostname and run Caddy with the included Caddyfile. Streamlit Community Cloud controls its own HTTP headers and does not load this file. Keep the Streamlit wildcard in the frame policy for embedded views.

The browser can still inspect public assets. Minification and media context-menu restrictions do not make a public repository or media bucket private.
