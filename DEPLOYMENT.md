# ATW Studio deployment

Run `streamlit run app.py` with the dependencies in `requirements.txt`. The application uses local MP4s by default.

## Supabase

The app reads top-level Streamlit Secrets first, then falls back to environment variables. Never put the service key in a browser, a public URL, Git or the theme configuration.

1. Create the `studio-media` Storage bucket. Direct unsigned URLs require public read access. Keep writes restricted. The bucket must accept video/mp4 and files at least as large as the biggest film.
2. For automatic upload, set `SUPABASE_URL` to the project URL and `SUPABASE_SERVICE_KEY` to its server-side service key. The first page load starts three background workers. They check every MP4 under `dist/`, preserve subdirectories and stream missing files to Storage. Existing HTTP 200 objects are skipped. Streamlit shares a fully verified batch for 15 minutes. Failed batches are discarded and retried on the next page load. Check the deployment logs for failed filenames and HTTP status codes.
3. Set `SUPABASE_MEDIA_BASE` to `https://PROJECT.supabase.co/storage/v1/object/public/studio-media`, replacing PROJECT with your project reference. With just this setting, the app verifies public URLs without uploading. Leaving it unset keeps playback local even when uploads are enabled.

Each render uses local Streamlit media for pending or failed checks. Anonymous HEAD probes follow redirects. Any final status other than 200 triggers an upsert when credentials are available. An anonymous GET with Range bytes=0-1 must return 200 or 206 and two bytes before direct playback is enabled. If a hosted film later fails, the player retries its own local copy once. Existing sessions keep playing without a forced page refresh.

Visit `/?sync_media=1` to bypass the cache and force an upsert of every MP4 immediately. The page shows public verification and upload counts. Streamlit server logs show individual HEAD, POST and GET results, including storage error responses. HEAD errors usually have no response body. Anyone who can visit this URL can trigger a full upload. Concurrent forced runs share one batch. A successful POST followed by a failed public GET means the file may exist but is unavailable for direct playback.

## Frontend releases

Edit the readable assets in `dist/`. With Node installed, run `npm install --no-save --no-package-lock terser@5` and `node scripts/build.mjs` from the repository root after changing JavaScript, including inline Meridian scripts. Commit the updated `release/` files with the sources. Streamlit embeds the minified scripts. Serving the development directory directly bypasses this step.

## HTTP headers

On a self-hosted deployment, run Streamlit with `--server.address=127.0.0.1` on port 8501. Set `ATW_HOST` to the public hostname and run Caddy with the included Caddyfile. Streamlit Community Cloud controls its own HTTP headers and does not load this file. Keep the Streamlit wildcard in the frame policy for embedded views.

The browser can still inspect public assets. Minification and media context-menu restrictions do not make a public repository or media bucket private.
