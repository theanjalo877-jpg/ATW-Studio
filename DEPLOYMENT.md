# ATW Studio deployment

Run `streamlit run app.py` with the dependencies in `requirements.txt`. The application uses local MP4s by default.

## Supabase

The app reads top-level Streamlit Secrets first, then falls back to environment variables. Never put the service key in a browser, a public URL, Git or the theme configuration.

1. Create the `studio-media` Storage bucket. Direct unsigned URLs require public read access. Keep writes restricted. The bucket must accept video/mp4 and files at least as large as the biggest film.
2. Set `SUPABASE_MEDIA_BASE` to `https://PROJECT.supabase.co/storage/v1/object/public/studio-media`, replacing PROJECT with your project reference. Place active videos at the bucket root using their original filenames, including videos from `dist/assets/videos/`. Keep filenames unique.
3. For manual sync only, set `SUPABASE_URL` to the project URL and `SUPABASE_SERVICE_KEY` to its server-side service key.

Normal page loads use the configured base immediately without server-side verification or uploads. The browser retries each failed video once through Streamlit using its original local path. Leaving the base unset keeps playback local.

Visit `/?sync_media=1` to bypass the cache and force an upsert of every MP4 immediately. The sync preserves repository subdirectories, so it does not replace manually uploaded root copies of nested files. The page shows public verification and upload counts. Streamlit server logs show individual POST and GET results, including storage error responses. Anyone who can visit this URL can trigger a full upload. Concurrent forced runs share one batch. A successful POST followed by a failed public GET means the file may exist but is unavailable for direct playback.

## Frontend releases

Edit the readable assets in `dist/`. With Node installed, run `npm install --no-save --no-package-lock terser@5` and `node scripts/build.mjs` from the repository root after changing JavaScript, including inline Meridian scripts. Commit the updated `release/` files with the sources. Streamlit embeds the minified scripts. Serving the development directory directly bypasses this step.

## HTTP headers

On a self-hosted deployment, run Streamlit with `--server.address=127.0.0.1` on port 8501. Set `ATW_HOST` to the public hostname and run Caddy with the included Caddyfile. Streamlit Community Cloud controls its own HTTP headers and does not load this file. Keep the Streamlit wildcard in the frame policy for embedded views.

The browser can still inspect public assets. Minification and media context-menu restrictions do not make a public repository or media bucket private.
