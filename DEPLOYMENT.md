# ATW Studio deployment

Run `streamlit run app.py` with the dependencies in `requirements.txt`. The application uses local MP4s by default.

## Supabase

The optional settings work as environment variables or as top-level entries in Streamlit Secrets. Never put the service key in a browser, a public URL, Git or the theme configuration.

1. Create the `studio-media` Storage bucket. Direct unsigned URLs require public read access. Keep writes restricted. The bucket must accept video/mp4 and files at least as large as the biggest film.
2. For automatic upload, set `SUPABASE_URL` to the project URL and `SUPABASE_SERVICE_KEY` to its server-side service key. The first page load starts three background workers. They check every MP4 under `dist/`, preserve subdirectories and stream missing files to Storage. Existing HTTP 200 objects are skipped. Streamlit shares the check results between sessions for 15 minutes. Check the deployment logs for failed filenames and HTTP status codes.
3. Set `SUPABASE_MEDIA_BASE` to `https://PROJECT.supabase.co/storage/v1/object/public/studio-media`, replacing PROJECT with your project reference. With just this setting, the app verifies public URLs without uploading. Leaving it unset keeps playback local even when uploads are enabled.

Each render uses local Streamlit media for pending or failed checks. Only an anonymous HTTP 200 HEAD on the exact public URL enables direct playback on subsequent renders. If a hosted film later fails, the player retries its own local copy once. Existing sessions keep playing without a forced page refresh.

## Frontend releases

Edit the readable assets in `dist/`. With Node installed, run `npm install --no-save --no-package-lock terser@5` and `node scripts/build.mjs` from the repository root after changing JavaScript, including inline Meridian scripts. Commit the updated `release/` files with the sources. Streamlit embeds the minified scripts. Serving the development directory directly bypasses this step.

## HTTP headers

On a self-hosted deployment, run Streamlit with `--server.address=127.0.0.1` on port 8501. Set `ATW_HOST` to the public hostname and run Caddy with the included Caddyfile. Streamlit Community Cloud controls its own HTTP headers and does not load this file. Keep the Streamlit wildcard in the frame policy for embedded views.

The browser can still inspect public assets. Minification and media context-menu restrictions do not make a public repository or media bucket private.
