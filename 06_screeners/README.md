# Private screenings · Alec Wisdom

The portfolio remains on Cloudflare Pages. A dedicated Worker takes only the two reserved route prefixes on the proxied apex domain. Static assets are served through the Worker. No public navigation, indexing or sitemap changes are needed. The public site's existing screener request remains separate.

## Try it locally

Use Node 22.22 or newer with npm and FFmpeg including libx264. Run these from 06_screeners.

```sh
npm ci
npm run dev
```

Open [Sam's invitation](http://127.0.0.1:8787/demo), [blank form](http://127.0.0.1:8787/an-unsaying/screener) or [admin](http://127.0.0.1:8787/admin/screeners). Use sam@example.test or director@example.test for admin. Request the code, then type or paste it from the simulated inbox below the form. Entering digit six submits automatically. Local D1, R2 and the mailbox reset on restart. The 510-second FFmpeg test pattern includes a short periodic tone. Local HTTP uses separate development cookies. Never proxy this server onto the internet.

```sh
npm test
npx playwright install chromium webkit firefox
npm run browser
npm run check
```

Tests run on isolated ports 8794–8796. Browser captures are under .local. The last command is a deployment dry run. Use ENGINE=webkit npm run browser for the phone-sized pass. Test physical iOS, Edge, backgrounding, long pauses, low bandwidth and email delivery again before launch.

## Admin

1. Visit /admin/screeners. Only the configured address can verify. Admin sessions last eight hours. Protect the mailbox with MFA.
2. Pick the film. In Settings leave invitation only enabled for individual screenings. Verified link access additionally enables group links. Switching back invalidates group sessions. Revoke old links permanently if they should never reactivate.
3. Choose New invitation, enter names, email, category, Chicago expiration and optional play limit per viewer per invitation. Copy and share the resulting link privately. No invitation email is sent. Anyone holding an individual link can see its prefilled contact details. Only the invited mailbox can verify. Names can be edited and are self-reported. A directly approved email can also verify on the bare route. Group viewers need their link.
4. A viewer can return on the same browser with the same grant for 30 days or until expiration, revocation or sign-out. New devices and different grants require verification. Codes last ten minutes with five tries, a one-minute resend delay and separate IP and address limits. A new code supersedes the old one.
5. Play starts by click. Use space or K, arrows, M, C and F for play, seeking or volume, mute, captions and fullscreen. Native controls vary by browser. Each new play session including a resumed visit counts toward a limit. The player reserves a seat for 60 seconds while loading. Pausing in place does not consume another play.
6. Refresh the dashboard, click headers to sort, search, and export filtered viewers as CSV. Keep the CSV private. Open a row for event history, private notes, invitation details, coverage and revocation. Revoke a link for everyone using it or block one viewer across the film. Delete removes that viewer's history and personal invitations. An active group link could allow them to register again. 
7. Alerts are off by default. Settings controls global alerts. Clear inheritance on an invitation for an override. Verification is deduplicated per viewer and invite. First play, return and completion use screening IDs. Delivery is best effort. Inspect provider failures and quotas. Codes and alerts share the mail cap.

**Reading the report.** Verification or opening the room does not start a screening. Ten-second active updates plus state changes bound watched intervals by server elapsed time. Coverage unions those ranges across visits. Repeat plays add active time. Completion rate uses unique viewers with at least 95% coverage divided by starters. Completed screenings counts individual sessions reaching that mark. Watch averages use starters. Bars show average unique coverage within each of 60 segments. Dots show the last reported position in the latest screening, including sessions still in progress. Details show up to 1,000 recent non-heartbeat events. Analytics estimate playback, not attention. Scrubbing, nonstandard playback rates, network interruptions or closing a browser can lose intervals. Client telemetry is not tamper-proof.

## Prepare the private delivery file

For the 24 fps, 4096 × 1716 video-range Rec. 709 ProRes v7 master with one stereo mix, use the [complete FFmpeg command](scripts/encode.sh). It preserves cadence and color tags, maps each stream once, uses a two-second maximum GOP, H.264 High CRF 16 capped at 16 Mbps, 1920 × 804 square pixels, 48 kHz stereo AAC at 320 kbps and moves the index to the front. Check levels independently for other masters.

```sh
sh scripts/encode.sh "$MASTER" "$WEB_MP4"
ffprobe -v error -show_streams -show_format "$WEB_MP4"
ffmpeg -v error -xerror -i "$WEB_MP4" -f null -
# Repackage an already compatible MP4 without re-encoding
ffmpeg -n -i "$WEB_MP4" -map 0:v:0 -map 0:a:0 -c copy -movflags +faststart ready.mp4
```

Use a single MP4 initially. Consider adaptive HLS only if playback data shows persistent stalls. It needs multiple renditions and authenticated playlists and segment requests, plus a player fallback outside native HLS browsers. A rolling 12-minute same-origin HMAC URL binds the play to its current session. Range requests stream through the Worker with private R2 bindings. The player refreshes at ten minutes, which may briefly interrupt longer screenings. Removing download controls and expiring URLs cannot prevent copying or recording. Revocation denies new requests immediately. A running player checks at the next heartbeat or renewal. Already delivered data cannot be recalled.

## Production checklist · separate approval required

Use **wrangler.jsonc** and **src/worker.js** for production. Keep the test Worker, simulated mail, test storage and test database isolated. The temporary wisdom-screening-preview Worker uses scripts/preview.js, a separate launch cookie and fictional .test identities. Its gate expires December 16, 2026 at 2:21 PM Chicago time. Remove its two routes and retire its Worker and test resources after review, before attaching production routes. Its gate expires automatically, its resources remain until removed. Never put a private film in the preview bucket or public directory.

1. Confirm the proxied apex domain, route ownership and free-plan capacity. Keep R2 public access, custom domains and r2.dev off. Create a dedicated Standard bucket and D1, then paste the returned database ID into wrangler.jsonc. 
```sh
npx wrangler d1 create wisdom-screeners
npx wrangler r2 bucket create wisdom-private-film
npx wrangler d1 migrations apply wisdom-screeners --remote
```
2. Verify a Resend sender domain, set FROM and the single lowercase ADMIN_EMAIL in the Worker config. Review .env.example. Use a fresh random SECRET of at least 32 bytes and a sending-only RESEND_API_KEY. Save only those two keys in a mode 600 JSON file outside source control. Secret rotation invalidates existing invites and cookies. Use HTTPS only.
3. Upload with an AWS CLI profile restricted to this bucket. Keep credentials out of browser assets. Check the object length. Upload English WebVTT if available, and set films.captions to its object key.
```sh
endpoint="https://${ACCOUNT_ID}.r2.cloudflarestorage.com"
aws --profile screening-upload --endpoint-url "$endpoint" s3 cp "$WEB_MP4" s3://wisdom-private-film/an-unsaying/screener.mp4 --content-type video/mp4
aws --profile screening-upload --endpoint-url "$endpoint" s3api head-object --bucket wisdom-private-film --key an-unsaying/screener.mp4
# Optional after uploading captions to the corresponding key
npx wrangler d1 execute wisdom-screeners --remote --command "UPDATE films SET captions='an-unsaying/en.vtt' WHERE slug='an-unsaying'"
npm run check
# Only after production sign-off
npx wrangler deploy --secrets-file "$SECURE_JSON"
```
4. Verify no cache rules override private responses. Avoid logging cookies, invitation data or signed paths. Confirm direct media access fails and authorized range playback works. Smoke-test admin and recipient access with approved addresses. Roll back with the previous Worker version or remove the new route bindings to return requests to Pages.
5. Daily cleanup at 08:23 UTC removes expired codes, limits and sessions. RETENTION_DAYS defaults to 180 for inactive viewers, old screenings and alerts. Expired or revoked invitations age out once references clear. Active invitation records can outlive this window. Account for database backups and separately stored CSVs.
6. Add future films by migration with a unique lowercase slug, title, exact seconds, private media key and optional captions key. Add its scoped Worker route and custom artwork. The same dashboard lists all films. Each title has separate access and analytics.

## Cost model

Official limits checked December 14, 2026. Assumes one 258 MB file, accounts with spare free capacity, even traffic, one verification per screening, no alerts or retries, roughly 80 Worker requests, 200–400 indexed writes and under 2,000 rows read per screening excluding dashboard use. Estimates exclude existing domain costs. Check actual usage and response timing before inviting a large group.

| Monthly complete plays | Media delivered | Worker requests | Emails | Estimated incremental USD |
|---:|---:|---:|---:|---:|
|100|25.8 GB|8,000|100|$0|
|500|129 GB|40,000|500|$0|
|1,000|258 GB|80,000|1,000|$0|

[Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) allows 100,000 free requests daily with a 10 ms CPU budget per invocation. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) includes 5 million rows read and 100,000 written daily, 5 GB total, with [500 MB per free database](https://developers.cloudflare.com/d1/platform/limits/). Bursts of a few hundred screenings in a day can hit writes. [Standard R2](https://developers.cloudflare.com/r2/pricing/) includes 10 GB-month, one million Class A and ten million Class B operations monthly with free egress. [Resend](https://resend.com/docs/knowledge-base/resend-sending-limits) allows 100 daily and 3,000 monthly on Free. The portal caps attempts at 95 per UTC day. With verification, start and completion alerts plus a code, 1,000 screenings could require 4,000 messages. Stagger invitations and disable alerts before considering a paid plan. Free limits are shared with other projects. No automatic upgrade is configured.

Implementation references checked December 14, 2026 include [Worker routes](https://developers.cloudflare.com/workers/configuration/routing/routes/), [R2 range reads](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/), [R2 uploads](https://developers.cloudflare.com/r2/objects/upload-objects/) and [email delivery](https://resend.com/docs/api-reference/emails/send-email).
