# Watch Party · v0.3.0 — Streaming engine preview & 480p Data Saver

A Docker-first, self-hosted media server starter with blue cinematic branding, account-based access, shared FFmpeg HLS VOD packaging, a web/PWA client, live HLS and supported DASH channels and synchronized watch-party rooms. This is a working **backend MVP**, not a production-certified release or an already compiled Android application.

## v0.3.0: Streaming engine preview and 480p

**Compatibility defaults remain legacy HLS.js/DASH.js, HTTP(S), and MPEG-TS Data Saver.** The new Shaka and WebSocket paths are opt-in previews; the required npm packages could not be installed in the release-test environment. Install the dependencies in a normal network-enabled build before trying the new mode. Existing player controls and APKs are retained.

- Server Settings → Streaming engine: `PLAYER_ENGINE` (`legacy` / `shaka`), `MEDIA_TRANSPORT` (`https` / `websocket`), `SAVER_FORMAT` (`ts` / `fmp4`). Choose Shaka and WebSocket together, save, then reload/reconnect. No new `.env` settings. If reconnect fails, explicitly choose **Use HTTPS compatibility** on the connection-error screen to recover the current tab and restore the settings. HTTP routes are retained for compatibility; this is a client transport preference, not a global network firewall. No silent HTTP media fallback in WebSocket mode.
- Pinned Shaka 4.16.59 and ws 8.18.3 are installed by Docker. Shaka uses the existing custom Watch Party UI and a lease-restricted custom URI/networking adapter; native direct HLS and casting are not supported in strict socket mode. A device must support MSE/ManagedMediaSource and the codecs used. The old player remains usable via HTTPS. Server info, static shell/scripts/fonts, native wrapper bootstrap and WebSocket upgrades use HTTP(S). External provider APIs and Transmission RPC use their original server-side protocols. External artwork is omitted in socket mode rather than fetched directly. Local artwork, API requests, binary upload chunks, subtitles, media and room event payloads use separate persistent socket scopes. Room event data retains its existing SSE message format internally, and existing receiver/queue polling runs over sockets (not converted to server push).
- `/ws/control`, `/ws/media`, `/ws/events`, `/ws/files`, `/ws/assets`: JSON metadata, raw binary (no MessagePack or Base64 media payloads), 256 KiB maximum response blocks with request/sequence headers, per-request ACK backpressure, eight pending requests per socket, 25-second server ping, bounded connections (200 global, 60 per observed IP), origin/HTTPS checks, normal API authorization and same-session media lease checks. Under a reverse proxy, clients can share the observed IP. Upload chunks are still 1 MiB; interrupted mutations are not automatically replayed. On next request the client reconnects; Shaka handles media request retry, not indefinite authenticated-session renewal. The relay dispatches to the existing handlers through a private loopback HTTP listener with single-use random tickets, not exposed outside the container.
- **360p / 480p:** the existing on-demand and IPTV transcoding toggles now allow both profiles. Use player Playback options → 360p or 480p Data Saver. 480p is 854×480, H.264 baseline ultrafast, 25fps, video target 700 kbps/max 900 kbps, stereo AAC 96 kbps, approximate total 0.95 Mbps; 360p settings unchanged. All VOD profiles share one low-priority, one-thread encoding pool. Live profiles share one separate encoder; if another channel/quality is active, it reports busy until the prior job is released and cleaned up. A live quality change may need to return to original and wait for cleanup. Automatic fallback remains 360p. Both movie and live toggles default off on new installs; existing settings remain valid. No whole-file background encoding. Live target segments are two seconds; actual provider/device latency varies.
- Original VOD uses existing fMP4 stream-copy packaging. Optional `fmp4` Data Saver creates HLS initialization and media objects on demand (separate per-chunk initialization for independent encodes), plus rolling fMP4 for encoded live TV. The TS format stays available; original live upstream/remux may remain TS. Distinct cache keys isolate resolutions and formats. This improves fMP4 coverage, but does not claim full CMAF conformance, perfectly aligned adaptive renditions, a new DASH VOD manifest, or shared HLS/DASH manifests. Existing source-keyframe boundaries remain unchanged.
- Playback options → Streaming diagnostics reports measured/available engine, transport, resolution, bitrate, throughput estimate, forward buffer, dropped frames and processing mode. Missing metrics are shown as unavailable. Native platform and actual memory use vary; forward buffer is a target, not a hard browser memory limit.

Upgrade: preserve `.env`, media and persistent Docker volumes. Replace the source, then `docker compose up -d --build --force-recreate`. A build needs access to npm. Hard refresh/reopen Android. Try the proven legacy mode first, then opt into Shaka + HTTPS before trying Shaka + WebSocket. Existing APKs need no rebuild. Cloudflare public tunnel video-delivery terms and bandwidth limitations still apply regardless of transport; use an authorized delivery route.

Validation: 66/67 backend cases passed, 1 real WebSocket-upgrade test skipped (ws package absent). Real FFmpeg 480p TS/fMP4 VOD and live fixtures and HTTP endpoints passed; transport framing and Shaka adapter/lifecycle tested with simulated sockets/player. Seven Chromium UI suites passed. Actual Shaka decoding, WebSocket upgrade, Cloudflare transport, Docker build and physical TV/mobile playback remain unverified. See TEST-RESULTS.txt. Before deployment, install dependencies and run `npm test`; the real upgrade test should no longer be skipped.

## v0.2.38: One-time setup, remembered login and compact settings

- Server selection is remembered in device-local browser storage. Existing saved servers are automatically selected on startup; the connection is checked silently. Use Account & settings → Edit / switch server to change the label/address or select another saved server. Native Android retains its existing native server-change screen.
- Sign in with **Keep me signed in on this device** checked (default) to retain the account bearer token after closing the browser. Only the token is stored, not the password. Uncheck on shared devices for a tab-scoped login. Existing tab-only sessions are not silently promoted; sign out and sign in once to opt in. Anonymous guest sessions remain tab-scoped.
- New account sessions expire 24 hours after sign-in by default. Server Settings → Accounts → Account session lifetime (hours) overrides that default. Existing database/.env overrides and already issued expiry times remain unchanged. Expiry is absolute, not sliding. Tokens are checked by the server, and explicit logout/revocation still invalidates them. Temporary validation/network failures retain saved state and offer Retry; an expired/rejected session returns to sign-in without requiring server setup again. Clearing browser site data or private browsing can remove local state.
- Compact Server Settings grid with smaller cards, circular accessible question-mark disclosures for details, setting keys, source and applicable ranges; click again or Escape to close. Save/reset/undo, sticky save bar, maintenance and IPTV tests remain available. TV mode retains larger remote-friendly controls.
- Upgrade: preserve `.env`, Compose, media and Docker volumes; `docker compose up -d --build --force-recreate`. Hard refresh/reopen the app. No APK rebuild or new database migration. Existing HTTP/HLS/DASH transport is unchanged.

## v0.2.37: Auto-hide unlock icon

While locked, the floating transparent unlock icon disappears after 3.2 seconds, even while paused or focused. Tap or click the locked video to reveal only the icon; tap the visible icon to unlock. The first tap in the hidden icon's location also only reveals it. TV/keyboard navigation reveals and focuses the icon; when hidden, OK/Enter first reveals it, and a separate OK/Enter press unlocks. The existing explicit Escape/Back shortcut remains available in the web client. Mouse movement and playback/room events do not reveal the icon. The transparent shield stays active throughout. No new configuration or APK rebuild is required.

## v0.2.36: Floating unlock icon

The locked player now shows only a translucent padlock icon floating at the upper-left safe-area corner. It has no label, colored panel or visible background. Its 44px touch target (54px in TV mode) remains accessible without reserving layout space. The icon has a small shadow for contrast and a visible keyboard/TV focus indicator. The transparent touch shield continues to prevent accidental playback gestures; subtitles and chat overlays remain unaffected. Tap the icon or press OK on the focused TV control to unlock.

## v0.2.35: Player controls lock

Tap the padlock beside Fullscreen to lock the player. The header, timeline and playback buttons become hidden and inert, and a transparent touch shield prevents accidental taps, swipes and double-clicks from showing them. A small Unlock button remains in the upper-left corner. Select Unlock (or use OK/Enter on its focused TV control; Escape/BrowserBack also unlock in the web client) to restore controls. If chat was open, it closes while locked and reopens when unlocked with the draft intact. Chat overlays, subtitles, buffering status, playback and remote/room synchronization continue independently. The lock is local, not a room permission or PIN. It persists through automatic solo episode transitions and synchronized room episode changes, but resets on a fresh playback session or page reload. Native system controls, native video fullscreen, hardware media keys and Android system navigation are not intercepted by this web UI. No APK rebuild or new server settings are required.

## v0.2.34: In-player subtitle selection

Select the **Subtitles (CC)** button next to Playback options during any on-demand movie, TV episode or anime. The dialog lists available embedded and external text subtitles, with Off and Refresh tracks. Apply switches the local browser's WebVTT track without replacing the video, restarting the stream, or issuing room control commands. Anonymous invited viewers may change their own subtitles for the current room media. The selected track stays active across quality changes and seeks; cues are adjusted to the active HLS source offset. A failed replacement retains the previously loaded track. Anime language preferences are remembered as before; for solo playback the selected track is also reflected in the player route. The existing anime Audio & subtitles panel remains available for changing audio. Audio changes can still restart local playback.

Subtitle support is unchanged: embedded and external supported text tracks are converted to WebVTT. Use a matching sidecar such as `Movie.en.srt` beside `Movie.mkv`; the existing `subtitles/` directory is also supported. Full ASS/SSA styling, image-based subtitles, live IPTV captions and casting of local blob-backed subtitles are not added. Refresh tracks re-requests the track catalog, which can be cached by the server until the indexed file fingerprint changes or the server restarts. No dependencies, schema, APK, Docker Compose or environment changes. Rebuild the server and refresh the client.

## v0.2.33: Anime metadata matching

**File Manager:** Non-empty folders may now be deleted from their parent listing. Select Delete, review the server-generated counts, total file size and first 40 entries, then type DELETE. All contents of the confirmed subtree are targeted, including subtitles and artwork. The preview must still match the filesystem snapshot at execution. The existing administrator, writable mount, active playback/room, media worker and torrent ownership protections remain in force; active uploads targeting the folder also block deletion. Library roots, hidden/reserved files, symlinks, special files and cross-device descendants are protected. Operations are limited to 5,000 entries and are not atomic: failures after partial removal report a warning, and a scan is scheduled. Do not modify managed files concurrently outside Watch Party. No automatic removal of associated torrent tasks is performed.

As an administrator, open an Anime title and click **Match metadata**. Select TMDB, AniList, or Manual metadata. Search by the original title or an alternate spelling. TMDB (requires the existing API key in Server Settings) previews titles, poster art and synopsis, and applies a selected title to all episodes in the same local anime series or to a single anime movie. The existing TMDB artwork proxy serves saved posters and backdrops; local NFO artwork still takes precedence. TMDB matches apply a full show/movie metadata record, not a separate provider record for each episode. The scanner's episode numbers and room identity are never changed by metadata matching. Existing per-episode metadata may remain if the provider ID matches; mismatched episode descriptions are not trusted. No bulk episode-metadata download is introduced.

AniList provides live, bounded, user-requested search results (alternate names, cover, description, genres, status, published episode count when available). Linking saves only the selected AniList ID as a reference link, not the response contents. See https://docs.anilist.co/guide/terms-of-use. For persistent metadata use TMDB or manual fields. Manual metadata allows editing title, original title, romaji, native title, synopsis, genres, release date and status. The reset action removes both the manual override and provider references, falling back to existing local/TMDB metadata. Alternate titles are searchable in the library. TMDB uses its existing server-side key; the search preview images are fetched directly from the providers by the browser.

The new `anime_matches` table is created automatically on startup, leaving existing records unchanged. Overrides are keyed by the scanner's local series name (or by file ID for a standalone movie), and apply to newly scanned episodes in the same group. Renaming the series itself can change that key. This release also recognizes `S1EP12`, `S01EP12`, and `Season 1 Episode 12` anime filenames; rescan the library to classify existing files. File identity is still path-based, so a scan without renaming preserves existing IDs.

No new deployment variables, dependencies, services, ports, APK builds or Compose changes. Preserve .env and volumes when upgrading. Browser and mocked-provider tests do not establish live provider availability or correct matching for a particular title.

## v0.2.32: TV series and anime watch-party episode navigation

- The host of a numbered TV Series or Anime watch party can use Previous, Episodes and Next in the player. Season/absolute-numbering/special groups and available files use the existing episode catalog. Guests and other participants follow the room; only the host can switch its media. Solo playback keeps its existing episode navigation.
- In the Episodes dialog, the host may enable Automatically play next episode for everyone (off by default, remembered on that device). With this off, or at the final available episode, the host pauses the room at the end. Automatic advancement skips gaps and duplicate releases within the current sequence. Manual selection can select another available episode or release of the same series.
- Each switch is authorized by the server against the current room revision, media kind and series. The same room, invitations, members and chat history are preserved. Connected players load the new episode and pause until the host is ready; the configured room resume countdown then runs. The transition hold works even when normal host buffering synchronization is disabled. A slow guest may still need to buffer and catch up. If the host never becomes ready, the hold expires and leaves the room paused for manual recovery. Stale room playback leases are revoked; guests cannot access the previous episode through an old lease.
- Players retain 360p when enabled, screen stretching, chat draft/sidebar, volume and saved anime language preferences. Audio/subtitle tracks are resolved per anime file; exact track indexes are not blindly reused. Native fullscreen may exit as the player is recreated. No new services, dependencies, schema migrations, Compose or environment changes. Rebuild the server and hard-refresh or reopen the Android app; APK rebuild is unnecessary.

## v0.2.31: File manager tree controls

- **Downloads → File manager:** use the arrow beside Movies, TV Series, Anime or any subfolder to expand/collapse it. Click its name to open the folder in the file pane. Expanding/collapsing does not change the selected upload destination. Branches load on demand; collapsing a parent hides its descendants, and reopening it restores previously expanded branches. Keyboard and TV remote activation use native buttons. Expanded/collapsed state is preserved when refreshing the current folder, uploading files or changing other items, for the current File manager visit. Renamed/moved/deleted branches are invalidated.
- Frontend-only tree behavior change plus version reporting and service-worker cache version. No Compose, `.env`, database or APK changes. Rebuild and hard-refresh or reopen the app.

## v0.2.30: Anime library, playback and watch parties

- Deploy the updated **compose.yaml** as well as the source. Anime has a separate read-only playback mount and a writable management alias, using `ANIME_PATH=./media/anime` by default. Create the directory on the host before starting; point it at your existing anime collection if needed. Do not use the same directory as Movies or TV Series. Existing `.env` files need only the optional new host path; preserve every existing credential, mount and volume. Standalone Node deployments enable Anime by setting `MEDIA_ANIME_PATH` to the absolute library directory.
- Open **Anime** in the sidebar to browse grouped series and standalone anime films/unnumbered files. The type filter separates the two. Only indexed files are playable; provider episode counts never add missing episodes. Existing Movies and TV Series are not moved or reclassified. Use Downloads → File manager to move media to Anime if desired (moves change path-derived IDs). Search includes local/metadata alternate titles. Put anime movies under `Anime Movies/` to avoid interpreting a numeric title as an episode.
- Supported examples: `[SubsPlease] One Piece - 1122 (1080p).mkv`, `[Erai-raws] Naruto - 001v2.mkv`, `Show S02E03.mkv`, `Show/Season 02/03.mkv`, `Show/OVA 01.mkv`, `Show/ONA 02.mkv`, `Show/Specials/01.mkv`. Absolute numbering is shown separately from explicit seasons; OVA, ONA and specials are separate categories. Previous/Next and auto-next skip missing and duplicate numbered episodes and stay in the current numbering scheme (numbered seasons can cross season boundaries). Multi-episode ranges, fractional episodes, ambiguous unnumbered files and title aliases not recognized by the parser may require manual renaming. Duplicate files remain individually selectable. Use distinct names for remakes.
- Audio and subtitle language preferences are remembered per device, resolved against each file's actual tracks; use the track selectors on details or **Player → Playback options → Audio & subtitles**. Audio remains codec-dependent in original stream-copy mode. Optional existing 360p encoding is unchanged. ASS/SSA text is converted to WebVTT as before: advanced karaoke, custom fonts, positioning and styling are not preserved. Full client-side libass rendering is not included because its dependency could not be retrieved and tested. Existing local NFO `introstart`, `introend`, `creditsstart` markers expose skip controls when present; no automatic anime opening/ending detection is provided. Example per-file `.nfo`: `<episodedetails><introstart>90</introstart><introend>180</introend><creditsstart>1320</creditsstart></episodedetails>` (seconds; use actual timestamps for each file).
- Create a watch party from any anime title or from the Watch Parties page. The existing invite codes, synchronized playback, host buffering, chat sidebar, overlay, and guest-only display names apply. Anonymous guests may inspect tracks and fetch subtitles only for the anime in their invited room; no catalog/detail or unrelated media access. Applying audio/subtitle tracks restarts the local player and rejoins the same room state without changing its media. The room stays attached to its original episode; whole-room episode switching is not included. Solo episode navigation and Android TV receiver playback continue to work.
- TMDB and local NFO metadata and artwork work as before. Absolute/OVA/ONA numbers are not sent to TMDB as season/episode numbers; show-level metadata is used. Local `originaltitle`, `sorttitle` and `status` fields and TMDB original title/status are recognized. The optional **Look up on AniList** button makes a single, rate-limited lookup with up to five results (Romaji, English, Japanese titles, format, status and published episode count), links to AniList, and does not persist its catalog. Clicking it sends the title to AniList; no lookup occurs during scan. See https://docs.anilist.co/guide/terms-of-use for provider terms. Live upstream response was not tested; mocked responses were validated.
- Downloads → Torrent queue offers Anime as direct destination when enabled/writable, as well as manual imports. The supervisor checks the Anime mount as the torrent UID/GID, separately from TV. Incomplete files remain hidden and publish via the existing relocation pipeline. File manager upload, edit, move, rename and delete and Administration permanent deletion support Anime using `TORRENT_IMPORT_MODE=rw`. Actual NAS permissions apply. No new runtime dependencies, database migration, Android APK rebuild or additional containers.
- Upgrade: `mkdir -p ./media/anime` (or configure your own distinct path), then `docker compose up -d --build --force-recreate`. Hard-refresh or reopen Android. The default Compose mount enables Anime automatically. See TEST-RESULTS.txt for verification limits.

## v0.2.29: Series library and in-player episode navigation

- **Series** groups available numbered episodes by their scanner-derived series name, with distinct episode and season counts. Select a show to open an available episode's detail screen, then use **Available episodes** to choose a season and episode. Only currently indexed, available episodes appear. No TMDB subscription or metadata lookup is required; episode names use local metadata when present. Multiple physical versions of the same episode appear as separately labeled files; counts and Previous/Next treat them as one episode. Unnumbered files remain individual entries. Shows with identical scanner-derived series names are grouped together, so use distinct series names for remakes if necessary. The Series view requests all available episodes rather than the general library's 1,000-row limit.
- During standalone numbered episode playback, the bottom controls offer **Previous episode**, **Episodes**, and **Next episode**. The episode dialog includes a season selector and highlights the current episode. Previous/Next traverse available numbered episodes in numerical season/episode order, skip gaps, and cross season boundaries. At either endpoint the corresponding button is disabled. Selected episodes start at zero; playback progress is saved for the episode being left and its old lease is released. 360p is retained across episode switches when enabled. Audio/subtitle choices reset to defaults for a different file. The existing automatic next-episode behavior is retained; a deleted/hidden target is rejected when fetched. Refresh/reopen the title or player to reflect a library rescan. Standard browser fullscreen may exit when a new episode opens (the app's immersive video layout remains).
- The episode controls are for standalone playback (including media started through the existing TV receiver). Watch-party rooms remain tied to their selected media; no unilateral switching or guest library access is introduced. No new `.env` variables, schema migration, dependencies, APK rebuild or Compose changes. Upgrade by preserving `.env` and media volumes, running `docker compose up -d --build --force-recreate`, and refreshing the app.

## v0.2.28: Compact downloads, file manager and live playback quality

- **Downloads → Torrent queue** uses compact status rows, smaller action buttons and progress bars, and a streamlined add form. Destination choices, pause/resume, remove-with-files confirmation, and manual imports remain supported. The new **File manager** tab is available to administrators even when Transmission is disabled.
- **File manager** browses the Movies and TV Series roots using a lazy folder tree and breadcrumbs. Use New folder, Rename, Move, Edit, Delete, and Upload files. Edit is restricted to UTF-8 subtitle, metadata and other supported text formats up to 256 KiB. Delete requires typing `DELETE`; folders must be empty. For whole indexed seasons/series use Administration → Library → Manage media entries. Hidden files, special files, symlinks, torrent staging, server data, and arbitrary filesystem paths are not exposed. This is a media-library browser, not a general-purpose server file explorer or a torrent-volume browser.
- Writable access uses the existing `TORRENT_IMPORT_MODE=rw` aliases, even with torrents disabled. Read-only mounts may be browsed but not changed. Active streams/rooms, conflicting scans, media workers, and files owned by torrent tasks block destructive operations. Remove associated torrent tasks while keeping files first. If RPC cannot verify ownership, changes fail closed. Same-library moves are local filesystem operations; cross-library moves use a session-owned asynchronous copy/publish job with hidden destination staging. The source is retained until the full copy is ready; if source cleanup fails, a warning asks you to review both folders. Copy-based moves need destination free space and may take time. Keep the server running while moving files; an interrupted move can leave hidden staging or duplicate files. Do not concurrently modify managed storage from an external process. Move and rename change path-derived media IDs, so existing history/favorites may not follow. Old streaming caches remain subject to normal eviction. Library scans are scheduled after changes.
- Upload individual or multiple files using the chooser or drag-and-drop, in sequential 1 MiB binary requests with actual browser upload progress. Incomplete files remain in `.incomplete` and are not visible to the scanner. No overwrite is allowed; completed files publish only after the full size is received. Limit: 1 TiB per file, 4 active uploads per admin session and 16 server-wide, at most four concurrently received chunks. Uploads are session-bound, not resumable after reload/restart; cancel or failure attempts to remove the incomplete data. Abandoned upload staging is swept after approximately one hour, including stale upload files from prior restarts. A slow proxy or connection may still time out. Folder drag/drop is not supported; create/select the destination folder and upload files. Real NAS capabilities and permissions govern publication and moves. GNU coreutils `mv --no-copy --no-clobber` is a fallback for same-mount file publication when hard links are unavailable.
- **Player → Playback options → Stretch to fill screen** toggles client-side object-fit fill; Restore original aspect ratio reverses it. Preference is stored locally. Works for VOD and live sources without re-encoding, including 360p. Stretch can distort aspect ratio and cannot remove black bars already encoded into video.
- Enable **Server Settings → IPTV → Enable live TV 360p transcoding** to expose **Use 360p Data Saver / Return to original quality** in the live player. Per-channel default playback methods are preserved, but the player can request 360p or original explicitly. The existing single shared live encoder uses H.264/AAC and two-second HLS segments. It is separate from the movie encoder. Remuxing alone cannot lower bitrate. Original HLS/DASH or DASH stream-copy fallback remain available; live quality switches return to the generated live edge, not the previous live timestamp. Target player latency is approximately six seconds behind generated edge; actual broadcast delay and CPU usage vary. Live quality may automatically fall back on sustained low bandwidth or playback errors when enabled, with a manual switch overriding automatic fallback for that playback. Native DASH/HLS and physical devices require deployment verification.
- No new `.env` variables, Compose mounts, services, migrations or APK rebuild. Keep your `.env` and volumes; rebuild with `docker compose up -d --build --force-recreate`, then hard-refresh/reopen the app. See TEST-RESULTS.txt for test scope and limitations.

## v0.2.27: Permanent media deletion from Administration

- Open **Administration → Library → Manage media entries**. **Remove entry** still hides a title without touching its file; **Restore** reverses that exclusion. **Delete file** permanently removes a single indexed video (including a movie version or episode). Use **Select page**, individual selection boxes, and **Delete selected files** for bulk deletion across pages. Identified episodes also have **Delete season** and **Delete series** actions. Scope is based on the scanner's series and season names; always review the exact file list. Unrecognized episode names can still be selected individually. Each operation is limited to 1,000 indexed files.
- Physical deletion is available only with writable library aliases. Set `TORRENT_IMPORT_MODE=rw` in the existing `.env` and recreate the container if it was `ro`. This works even when `TORRENTS_ENABLED=false`; the supervisor exposes the internal aliases independently of Transmission. No additional environment variables, Compose mounts, services or database migration are needed. Original playback mounts remain read-only. Do not point the mounts at unrelated locations. Host/NAS permissions still apply.
- Review the exact original filenames and logical sizes, then type `DELETE`. The preview expires after five minutes and is tied to the authenticated admin session. Active leases and watch-party rooms require explicit approval. If associated torrent tasks are detected, approve removing the entire tasks (including stopping seeding); the native RPC is called with `delete-local-data=false`, so only explicitly selected videos are then unlinked. Unselected videos, subtitles, artwork, directories, separate imported copies and unrelated torrents remain. If Transmission is enabled but unreachable or its locations cannot be verified, deletion is refused. If Transmission is disabled, dormant tasks cannot be inspected: remove any stale tasks before enabling it again. Media workers or scans may require retrying when idle. Review each operation's success/failure results; multi-file deletion is not atomic.
- Every file is checked against its indexed fingerprint and against matching read-only and writable mount root/file inode identity. Symlinks and changed paths are refused. A Linux directory descriptor anchors unlink to the verified parent. A trusted host should not concurrently change library paths or files; do not use media deletion on storage writable by untrusted users. Hard links, snapshots and existing open readers can prevent immediate disk-space recovery; reported original bytes are logical sizes, not measured free disk space. A rescan can reconcile database state if interrupted. Existing backups of the database do not restore physically deleted media.
- Identified HLS, seek and 360p cache packages are removed when unpinned; new packages carry a media ID. Older packages are matched using the current indexed fingerprint, common audio indices 0–63 (plus the default) and historical segment durations. Unmatched older packages, changed-source packages or busy packages can remain until normal eviction or **Server Settings → Clear unused cache**. No unrelated cache is deliberately purged. The existing database row and history remain, but the deleted video becomes unavailable; a later replacement at the same path can be indexed again.
- Preserve `.env` and Docker volumes, then `docker compose up -d --build --force-recreate`. Hard-refresh the web app or reopen Android. No APK rebuild is required. Tests use real temporary files and actual local HTTP server requests with simulated Transmission RPC; real Docker, NAS, and Transmission remain unverified.

## v0.2.26: Remove download tasks with optional file deletion

In Downloads, select **Remove task**. Choose **Remove task, keep files** (non-destructive), **Remove task and delete files** (permanent), or **Cancel**. Cancel has initial keyboard focus. The delete option asks Transmission to delete tracked complete and incomplete files, including `.part` files, rather than recursively deleting a directory. It validates managed storage paths and refuses unsafe paths, symlinks, and overlaps with other torrents. Separately imported copies are retained. Published direct movie/TV downloads trigger a library rescan; cached media may remain until eviction. If file deletion cannot be verified, the application reports a warning. Untracked leftovers are not automatically deleted. Removal during a conflicting import, add, or finalization operation may require retrying.

No Compose, environment, database or APK changes are required. Preserve existing volumes. Transmission deletion behavior requires real deployment verification; automated tests use a simulated RPC with real filesystem fixtures.

## v0.2.25: Choose the torrent download destination

- In **Downloads → Add a torrent → Download destination**, choose Movies library, TV Series library, or Download storage (manual import). Both magnets and `.torrent` files accept the same destination. The default remains Movies when direct downloads are enabled; choose TV Series explicitly for episode/season packs. No automatic classification or relocation of existing downloads is performed.
- With `TORRENTS_ENABLED=true`, `TORRENT_IMPORT_MODE=rw`, and `TORRENT_DOWNLOAD_DIRECT=true`, Movies stage under `MOVIES_PATH/.incomplete` and TV Series under `TV_PATH/.incomplete`. Completed packs are relocated within the selected mount using Transmission, preserving their internal structure and seeding; automatic library scanning follows if enabled. The TV scanner recognizes episode filenames such as `Show.S01E02.mkv`. Unrecognized episode filenames may require renaming on disk for correct series grouping. Original playback mounts stay read-only. A writable `/app/tv-import` alias is added to Compose, so deploy the updated Compose file as well as the source.
- The startup supervisor probes each direct library using the actual torrent UID/GID. If the TV directory is not writable, the TV direct option is disabled and an explanatory warning appears; movie downloading continues. Correct the host `TV_PATH` permissions for `TORRENT_PUID` / `TORRENT_PGID` and recreate the container to enable it. Existing files are never chowned by the probe. The movie mount retains its existing fail-closed startup behavior.
- Download storage (`/downloads`) remains available even in direct mode. Completed staged videos can be manually imported into Movies or TV Series when the corresponding import mount is writable. Manual import is one file into a new folder at a time, retains the source, and never overwrites existing folders. For whole seasons choose TV Series direct downloading instead. Existing torrents retain their original paths; duplicate adds do not change their destinations.
- No new required environment variables or database migration. Preserve `.env`, media and volumes; run `docker compose up -d --build --force-recreate`. Existing Android APKs load the new UI from the server. Hard-refresh or reopen the application.
- Tests use mocked Transmission RPC and real local filesystem/SQLite scanning. Actual daemon relocation, Docker build, and NAS filesystem permissions remain unverified here.

## v0.2.24: TV receiver and phone remote

- Update the Docker server; the existing Android Mobile and TV APKs from v0.2.23 load the updated web UI from the server, so an APK rebuild is not required for receiver mode. Both native launcher variants and the direct-login flow are retained.
- On Android TV, sign in, open **Remote devices** in the sidebar, enter a device name, and choose **Enable receiver mode**. Keep Watch Party open and the TV awake. The opt-in is remembered locally for this server and account. Select **Disable receiver mode** to revoke the receiver. Foreground visibility changes stop and restore its advertisement when supported by the WebView.
- On the phone, sign into the same account on the same Watch Party server. Open a movie, episode or live channel, choose **Play on TV**, then **Play here** on the named receiver. Use **Remote devices** for pause, resume, ±10-second VOD seeking and stop. The TV requests its own authorized stream; no media or credentials pass through the phone. The phone can close after starting playback. The existing playback policies (including optional 360p fallback and IPTV processing) still apply on the TV.
- Discovery is server-mediated, not Chromecast/DLNA, mDNS, a local listening service or background Android service. Registered devices poll every 2.5 seconds; devices not seen for 30 seconds disappear. Commands are acknowledged by the receiver and expire after 30 seconds, with one outstanding command per receiver. Same-account separate signed-in sessions only; guests and other accounts cannot discover/control receivers. Revoking the TV session removes it on discovery/cleanup. Anyone with another valid session of the same account can control an opted-in receiver, so enable only on trusted accounts. Remote commands cannot replace or control a watch-party room. No TV wake-on-LAN, native volume/power controls, background receiver, automatic transfer of phone playback, remote subtitle/audio selection or arbitrary external casting is implemented.
- No new .env entries, dependencies, database migration, external ports or Docker services. The ephemeral receiver registry is rebuilt when opted-in clients reconnect. Rebuild with `docker compose up -d --build --force-recreate`. Hard-refresh/reopen the app. Physical Android and live playback remain unverified; see TEST-RESULTS.txt.

## v0.2.23: Android direct sign-in

- Retains the original Java WebView shell, mobile and TV flavors, and application IDs. No Capacitor migration.
- First launch: enter your server address and choose **Continue to sign in**. HTTPS is assumed if no scheme is entered. The native client verifies the API in the background, then opens the selected server directly at sign-in (or restores a valid existing web session); there is no second server-selection screen. Previously saved addresses are automatically used on launch. The web client independently validates the API before authentication.
- A failed connection leaves the address editable for retry. Login **Change server**, account settings **Switch server**, and the Android Back menu open native server entry. The Android-specific web flow uses the current WebView origin rather than an unrelated browser-saved server. Changing servers from the web UI stops the player first. The native Back menu remains available for older servers.
- Existing security checks remain: server API identity validation, TLS certificate validation, same-origin navigation, no mixed content, and confirmation before connecting to a new HTTP private-LAN address. A previously confirmed saved LAN address reconnects automatically.
- Rebuild both APKs using `Dockerfile.android`; update the Docker server to v0.2.23 for the new native-aware web controls. The `/index.html` startup route is already available in v0.2.22, so the direct sign-in route can also work with that older server; the dedicated native Change server action requires the updated web code. APKs are source-only here: Gradle, Android SDK and physical device testing are unavailable. Updating an installed debug APK requires the same signing key; otherwise Android requires uninstalling the previous app, which removes its local app data.

## v0.2.22: IPTV upstream reliability and diagnostics

- In **Server Settings → IPTV**, save all authorized upstream hostnames (comma separated, no ports or schemes). Configure **Upstream timeout per attempt** (15 seconds by default, range 3–60), **Temporary failure retries** (1 by default, range 0–2), and **Maximum validated redirects** (5 by default, range 0–5). These are SQLite-backed settings; no environment edits are needed. Each attempt has a shared DNS/redirect/response deadline. Temporary HTTP failures (408, 429, 500, 502, 503, 504) and selected temporary network failures are retried, but authorization errors and policy violations are not.
- Relative and absolute HTTP redirects are supported for manifests, media segments and remote imports. Every redirect target must pass the existing allowlist and IPv4 DNS/private-address checks. HTTPS-to-HTTP downgrades are blocked. HLS and DASH relative references resolve against the final manifest location. A redirected host must also be added to the allowlist; do not authorize arbitrary private addresses.
- **Administration → Live TV → Upstream request headers (optional)** accepts a provider-required User-Agent, Referer and up to 16 custom `Name: value` lines (e.g. Authorization or Cookie if legitimately issued). Custom headers are only sent to the exact original URL origin (scheme, host and port); they are not forwarded to a different origin, even if allowed. If a provider needs credentials on another origin, this release will not forward them there. Hop-by-hop, proxy, Host, Range and unsafe or duplicate headers are rejected. Values are write-only in the editor and are stored in SQLite (not encrypted at rest); protect the database and its backups. Existing channel URLs and headers are kept when editing unless explicitly changed. Select **Replace or clear saved headers** to replace them or clear all with empty fields. Changing an origin with existing headers requires explicitly replacing/clearing them. Saving channel edits revokes old live leases.
- **Test stream** in the channel editor uses the current fields or saved headers for an existing channel. The general IPTV test in Server Settings uses the supplied URL without channel-specific headers. Tests return HTTP status, redirect errors, policy failures or sanitized DNS/TLS/timeout/connection diagnostics. Success reports redirect and attempt counts; it does not establish segment decoding or continuous availability. The protected HLS/DASH/remux/360p proxy uses the same fetch policy. A slow or incompatible upstream may still exceed player/processor startup deadlines.
- Upgrade with `docker compose up -d --build --force-recreate`, preserving .env, media and persistent volumes. The migration adds an empty `upstream_headers` field to existing channel rows. Hard-refresh the browser. No new environment variables, dependencies, ports or services are required. See TEST-RESULTS.txt for local verification and limitations.

## v0.2.21: Optional live TV 360p transcoding

- **Server Settings → IPTV → Allowed public IPTV hosts:** enter comma-separated IPv4 addresses or hostnames, without ports, schemes or paths. Include the manifest and all segment hosts. The private-network policy remains deployment-only. Changing the public allowlist revokes existing live leases and stops live processors so that cached streams cannot bypass the new policy.
- **Server Settings → IPTV → Enable live TV 360p transcoding:** disabled by default and persisted in SQLite. After enabling, choose **Administration → Live TV → Playback method → 360p Data Saver (live transcoding)** for each desired channel. Since v0.2.22, an empty source URL keeps the existing saved URL. Both supported HLS and clear DASH inputs are accepted. Original/direct and DASH stream-copy remux modes remain unchanged. No new .env setting or database schema change is needed.
- The live processor uses FFmpeg H.264 Baseline (640×360 with aspect-preserving scale/padding, 25 fps, ultrafast, zerolatency, 350 kbps target / 450 kbps video maxrate) and stereo AAC (64 kbps). It produces a rolling six-segment MPEG-TS HLS playlist with two-second target segments. HLS.js targets three segments behind the generated live edge (about six seconds); upstream buffering, startup, browser/device behavior and CPU can increase total latency. Native HLS manages its own live edge. This is not a guarantee of 5–10 seconds glass-to-glass latency.
- One live encoding channel globally, shared by all its viewers; maximum two live processing jobs including stream-copy remux. The live encoder runs at `nice +15` with single-thread decoder/encoder/filter settings. It is separate from the existing one-worker VOD Data Saver: both may run at the same time if enabled. These are resource controls, not a hard CPU percentage cap. High-resolution source decoding can still be expensive. A different encoded channel may report capacity busy until the previous inactive worker is cleaned up (periodic cleanup, normally within 15–45 seconds after its last request if leases have been released). Disabling the global live switch immediately revokes encoded leases and stops encoders, but leaves direct streams available. Encoded channels must be changed back to a direct/auto method to play while encoding is disabled.
- FFmpeg consumes only the existing host-validated proxy via a private loopback endpoint; no upstream session URL is given to FFmpeg or viewers. HLS processing strips optional unsupported tags before passing the rewritten playlist to FFmpeg. Unsupported/encrypted upstream formats remain rejected. Channel edits/deletion, lease cleanup and disk limits apply as before. The admin overview reports the live encoder separately from the VOD encoder.
- Rebuild with `docker compose up -d --build --force-recreate`, retaining .env, media and volumes. Tests use real finite HLS MPEG-TS, HLS fMP4 and DASH fixtures, not a continuously live external provider. Actual end-to-end latency, sustained CPU load, browser decoding on physical devices, Docker build and the previously supplied authenticated provider remain unverified. See TEST-RESULTS.txt.

## v0.2.20: MPEG-DASH IPTV

- Open **Server Settings → IPTV** and save the permitted upstream hostnames (IP addresses without port or URL are accepted). Test the complete source URL there or in **Administration → Live TV → Add / edit live TV channel → Test stream**. Save the channel with **Automatic detection** and **Automatic — direct, then DASH-to-HLS fallback**. You can explicitly select HLS or DASH and direct or stream-copy remux playback. Existing channels migrate to automatic detection and playback; explicit HLS skips preflight detection and loads the HLS source directly.
- Automatic mode inspects the upstream manifest, supports clear DASH using SegmentTemplate (Number, Time, RepresentationID, Bandwidth, numeric formatting) or SegmentList with separately addressed segments, and rewrites the manifest to scoped, opaque, lease-protected proxy URLs. The server uses the existing host allowlist, IPv4 DNS pinning, private-network protections, bounded fetch pool and shared object cache. The original source URL and its query parameters are not sent to viewers. Relative URLs resolve according to standard URL rules (the source manifest query is not automatically copied to each relative segment). Use only authorized IPTV sources; session credentials can expire. Since v0.2.22, validated redirects are supported.
- DASH.js 4.7.4 is installed during the Docker build and loaded locally only when needed. Auto playback tries DASH first on MSE-capable devices and requests a one-time HLS remux fallback if the engine is unavailable or reports a playback error. Direct mode does not request fallback. The explicit remux mode uses FFmpeg `-c copy` with the first video/audio streams only, not adaptive HLS variants. No encoding, no GPU, no change to VOD 360p fallback. Source codecs must already be playable on the target device.
- Remux uses a private ephemeral loopback HTTP endpoint, not an unrestricted FFmpeg input URL; it shares the validated proxy and uses a two-channel global limit, rolling six-segment HLS playlists, periodic output-size checks, and cleanup after leases are gone. Channels edited, disabled or deleted revoke existing playback leases and stop their remux worker. No new external port, service, .env entry or volume. A migration adds protocol and playback method columns to existing channel rows.
- This is a restricted MPD implementation, not general DASH conformance. Encrypted/DRM manifests, external links/XLink, byte-range/SegmentBase, multiple alternative BaseURLs and unsupported XML/segment structures are rejected. External UTC timing and ancillary metadata are omitted; streams requiring an external clock or DRM remain unsupported; provider headers and validated redirects were added in v0.2.22. Manifest testing validates reachability and supported structure, not actual segment decoding. Live remux has additional startup latency; it does not preserve an exact live edge between DASH and HLS clients. Live IPTV does not get VOD 360p transcoding.
- Upgrade with `docker compose up -d --build --force-recreate`, preserve the existing .env and volumes, and reload the browser. The Docker build installs the new dependency and checks the expected bundle exists. In this environment, npm registry access and Docker were unavailable, so actual dash.js bundle installation, real browser DASH playback, long-running dynamic streams, production devices, casting and the user's authenticated source were not verified. The tested FFmpeg source was a local finite DASH fixture, not a live provider. See TEST-RESULTS.txt.

## v0.2.19: Room dialog cleanup

The Room dialog now contains only room status, invitation controls, participants, moderation and Leave room. Chat history and the composer live exclusively in the collapsible chat sidebar; the optional overlay and anonymous guest display names remain unchanged. Incoming chat no longer causes the room member list to rebuild. No environment or database migration is required. The service worker cache version is bumped to v20.

## v0.2.18: collapsible chat and guest display names

- In a watch-party room, click the chat icon immediately beside Fullscreen to open or close the chat sidebar. On desktop and TV the player shrinks horizontally; on narrow portrait phones the chat appears below the resized video. Closing chat restores the full viewport. The original video element, stream lease, playback clock and HLS instance are retained. The Room button still offers the original room controls and chat.
- Expand Chat settings in the sidebar to toggle **Show messages over video**. The preference is saved locally on the device and is off by default. New messages appear near the upper right of the video for seven seconds, with at most four shown at once. Old history is not replayed as an overlay. The sidebar includes unread counts when closed, and preserves draft text and scroll position on room updates.
- Only anonymous guests who joined via a valid room invitation may set a display name. Use Chat settings → Your display name after joining. Names are room-specific, 1–32 characters, trimmed and checked for control characters and duplicates among current room members. Names do not change login identity, guest privileges or room roles. Existing messages keep their send-time guest name; members and administrators always use their account usernames. The server rejects registered-account rename attempts, even via direct API. Room name changes are rate-limited and require authenticated room membership. The database migration adds the guest-name table and message snapshot column without deleting previous messages.
- Upgrade using `docker compose up -d --build --force-recreate` after replacing the source. Preserve the existing `.env`, Compose project name and volumes. No new configuration variables, ports, mounts or containers. Refresh the browser/PWA. The service-worker shell cache has been bumped.
- Validation: all 37 backend tests passed, plus isolated Chromium chat, player, seek and network UI tests. Actual physical device playback, hardware casting, fullscreen behavior on native-only mobile browsers and Docker image compilation remain unverified.

## v0.2.17: optional 360p video/audio fallback

- Install this release once, preserving `.env`, the Compose project name and named volumes. Open **Server Settings → Network efficiency → Enable 360p video/audio fallback**, select Enabled, and save. The default is Disabled. Only the admin runtime setting `TRANSCODING_ENABLED` can enable it; adding that variable to `.env` does not enable it. Reset returns to disabled. No restart is needed for the switch.
- Original playback still uses stream copy. Existing compatible lower-bitrate files are preferred where the existing solo-playback version selector applies. With the fallback enabled, an initial bandwidth estimate may select 360p for high-bitrate content; sustained low throughput detected by HLS.js or a fatal playback error can trigger a one-time fallback. The player options dialog also offers 360p / original quality selection. It retains the original movie timestamp and intended play/pause state. Original and fallback streams have separate cache identities.
- Fallback VOD uses a full-duration HLS VOD playlist pointing to independently decodable six-second MPEG-TS chunks. The requested chunk is accurately input-seeked and encoded on demand, not generated by a background whole-file transcode. The final chunk may be shorter. A discontinuity marks independent segment boundaries. It uses a 640×360 canvas, H.264 Baseline, 25 fps, ultrafast/zerolatency, 350 kbit/s target video, 450 kbit/s video maxrate, 64 kbit/s stereo AAC when audio exists. MPEG-TS overhead and bitrate variation mean total bandwidth is not a guaranteed 500 kbit/s. The audio-track selection is retained; original media is unchanged.
- A single global encoding worker, eight queued jobs, one decoder/encoder/filter thread setting, nice +15, bounded segment timeout and cache reservation limit resource use. This is not a hard CPU percentage limit: decoding 4K/HEVC may still be expensive. Simultaneous requests share encoded segments. HLS.js forward buffer is capped to a small target (18 seconds, 24-second maximum setting); native HLS uses its own buffering. Cached segments can be served without waiting for an encoder. Abandoned queued requests are skipped. The admin Overview displays the encoder state. The cache persists across restart and is subject to the existing HLS cache quota, free-space checks and clear-unused-cache operation.
- Disabling fallback blocks new 360p playback and chunk delivery immediately; an already-running encode can finish. Existing 360p viewers need to choose/reopen original playback. The cached fallback chunks are retained until normal eviction or clearing unused cache. No hardware acceleration, additional service, additional storage mount, full-file transcoding, live IPTV transcoding, or 480p/720p transcode option is introduced. With sufficient viewing of all segments, the cache may eventually contain a whole movie; only requested segments are encoded.
- Real FFmpeg fixture and HTTP tests validate demand encoding, sharing, seek requests, H.264/AAC output, playlist decoding, runtime authorization and disable behavior. Chromium tests simulate media engines; real Safari/TV playback, TS continuity on long titles, real-world CPU/network measurements, casting, and Docker image builds remain unverified. On slow hardware, generating a segment may take longer than its playback duration; fallback cannot guarantee uninterrupted viewing.

## v0.2.16: network efficiency (included in this release)

Runtime settings now cover adaptive HLS.js buffering, bandwidth estimation, bounded forward buffering, existing lower-bitrate movie version selection, gzip text compression, lazy/network-aware artwork, idle lease timeout and heartbeats, and host buffering pause/resume. The simplified `.env.example` contains deployment-only settings. Existing .env runtime values remain supported as defaults; preserve your actual .env until you save desired overrides in the UI. Host buffering synchronization is configurable in Server Settings → Watch parties. HLS video payloads remain standard binary data, not MessagePack. The 360p fallback in v0.2.17 is the only optional video/audio encoding path.

## v0.2.15: adaptive PC / TV interface and settings controls

- **Server Settings** stays at `/server-settings`, a dedicated admin-only page. It uses the available content width rather than the generic narrow form, with responsive field cards, section jump controls and a sticky Save / Discard toolbar. The toolbar reports the number of unsaved changes, pending resets, progress and failures. Reset and clear-key operations remain pending until Save, and Undo restores the field without saving. Controls are temporarily locked during requests and their prior disabled states are restored. A malformed or unfinished optional IPTV test URL no longer blocks saving unrelated settings; it is validated separately when Test IPTV upstream is clicked. Existing database overrides and .env fallback semantics are unchanged.
- Switch between **TV mode** and **PC mode** directly from the navigation rail (or header on compact screens). Account settings → Interface offers Automatic, PC/mobile and TV/remote. Automatic detects known TV user agents, not screen resolution alone. The selection is stored on the current browser/device, with explicit PC selection overriding TV detection. Earlier manual TV preferences are migrated on first use.
- TV mode uses a large-screen navigation rail (scrollable at smaller heights), generous spacing, large artwork and readable controls. Compact screens use horizontal navigation. Remote arrows move focus spatially between visible enabled elements; Enter activates focused buttons. On the custom playback slider, Left/Right seek by 10 seconds while Up/Down move to other controls; room guest restrictions remain in force. Select lists use Up/Down for native option selection and Left/Right to move focus. Text entry uses browser/device-native input behavior; a real device may differ. The native Android wrapper is not changed or compiled in this release.
- The full-width player remains free of sidebars, with the existing 48px mobile timeline and on-demand HLS seeking. No changes to playback backend, authentication, storage paths, volume names, runtime configuration schema or Compose topology.
- Upgrade: preserve `.env`, the Compose project name and existing volumes. Extract the full ZIP into the project directory, then run `docker compose up -d --build --force-recreate`. Refresh your browser/PWA; the service worker cache version has been bumped. Do not run `docker compose down -v`.
- Verification: 28 backend tests and eight in-memory Chromium suites passed. Tested layout sizes include 1280×720, 1920×1080, 3840×2160, 1440×900 and 390×844. Remote arrow navigation is simulated with keyboard events; actual TV hardware, native Android APK, deployed browser/media playback, Docker compilation and third-party services remain unverified.

## v0.2.14: standalone settings, media removal and mobile playback review

Upgrade from the full v0.2.13 deployment-hotfix archive. **Server Settings** is now a dedicated admin-only sidebar destination at `/server-settings`. Old `/admin?tab=Settings` links redirect to the new route. Personal account settings remain a dialog. Settings remain database-backed, persistent and editable without restarting.

- **Server Settings → IPTV**: edit `LIVE_ALLOWED_HOSTS` (comma-separated hostnames or IPv4 addresses, no URLs or ports), cache size, maximum object size and concurrency. Save first, then test the IPTV URL. The test fetches and validates the playlist and checks referenced hosts, but does not fetch every segment or guarantee playback. Redirects, encrypted HLS and the previously unsupported HLS extensions remain unsupported. `LIVE_ALLOW_PRIVATE_HOSTS` is intentionally read-only in the UI; private network exceptions remain deployment configuration. Removing a permitted host blocks subsequent proxy requests to that host, even cached requests. Existing in-flight responses may finish. The public host list alone does not bypass private-IP/DNS checks.
- **Administration → Library → Manage media entries**: search title or file path, paginate and remove an individual movie file/version, episode or extra. Removal permanently excludes that entry from normal scans until an administrator restores it; the original file, torrent task, metadata and watch history remain intact. Restore queues a library scan; the file must still be present. Removing an entry revokes its playback leases and closes rooms referencing it. Already buffered client media may continue briefly. To reclaim HLS cache space use Clear unused HLS cache. To reclaim original-file storage manage it separately on the host, accounting for torrent seeding. This release does not delete source files.
- **Administration → Live TV**: Disable keeps the channel record; Delete permanently removes it from the database. Both revoke current playback leases and close rooms using that channel. A later explicit M3U import or manual creation may add it again. Shared EPG data remains intact.
- **Mobile timeline**: 48px touch target, full available timeline width with the clock below it on narrow screens, live geometry for rotation/resizing, pointer capture with touch-event fallback, single gesture commitment, and bounded native-HLS source refresh if the server has newer data than the media element's playlist. Existing full-movie time, package offsets and paused intent are retained. Seek precision and latency still depend on the media engine, keyframes, disk and network.

No new environment variables, mounts, services or required Docker configuration changes. The deployment-hotfix module import check is retained. Upgrade with the usual `docker compose up -d --build --force-recreate` from the existing project directory, retaining `.env` and named volumes. The service worker shell revision is bumped. See TEST-RESULTS.txt for verified coverage and limitations.

## v0.2.13: edit application settings without restarting

Upgrade once with `docker compose up -d --build --force-recreate`, keeping the existing `.env`, project name and Docker volumes. Open **Server Settings** (`/server-settings`; previously `/admin?tab=Settings`). Save only the fields you change. The server validates all submitted changes as one transaction and stores overrides in the existing SQLite `settings` table. Overrides take precedence over `.env`; choosing **Use .env default** and saving removes that field's override. **Clear key** saves an empty key intentionally. No extra mounts or services are required.

- Metadata: TMDB API key and language. The password-style field is never populated with the stored key; an empty input retains it. **Test TMDB connection** tests the unsaved key if entered, or the current saved key. Save before refreshing metadata. The key is not returned by the admin settings API or recorded in the audit payload; it is stored in the persistent SQLite database and its backups (not encrypted at rest). Keep that volume and backups private. The existing provider is TMDB, not IMDb.
- **Refresh movies**, **Refresh TV series** and **Find missing artwork** update automatic matches, preserving manual matches and existing metadata if no match is found. Use **Check progress** to see counts. Artwork is downloaded lazily by the existing artwork endpoint when displayed; this action refreshes artwork references, not every image file. Wait for a running library scan before starting a metadata refresh.
- General: server display name (not the fixed Watch Party brand). Streaming: HLS target duration, cache limit, free-space floor, worker/queue limits, new token lifetime, job/probe timeouts and timeline thumbnails. Changing segment duration changes cache identity for new packages; queued jobs retain their requested duration. Existing stream leases are not revoked. Lowering the cache budget may prevent new or in-progress packages from completing; pinned packages remain protected. Existing queued/running jobs are not killed when lowering concurrency.
- Library: scan interval, prepackaging, automatic scanning on direct torrent completion. Accounts: registration policy and new account session lifetime. Watch parties: participant and room limits for new joins/rooms. Maintenance: backup interval, retention and audit retention. Scan/backup schedules are rearmed when their intervals change; retention takes effect at the next maintenance pass.
- Downloads: download/upload speed limits, applied to Transmission using session-set RPC. The UI reports pending/applying/applied/retrying/disabled; use **Check daemon status**. The server retries failed updates every 10 seconds and reapplies overrides after startup. 0 means unlimited.
- **Clear unused HLS cache** removes completed, unpinned packages not in use by a packaging job. It does not delete media files, torrent data, accounts or active packages. Subsequent playback of cleared items may need packaging again.
- Docker ports, bind addresses, physical media mounts, proxy trust, public origin, daemon identity/credentials, storage mode and similar deployment/security settings remain in `.env`/Compose. Recreate the container for `.env` changes (no image rebuild for environment-only changes). The read-only section displays effective selected deployment values, not passwords. The fixed brand and legacy API identity are unchanged.

This release does not implement the proposed room buffering pause/resume modes or stream idle heartbeat cleanup; existing room and lease behavior is unchanged. See TEST-RESULTS.txt for actual test coverage and limitations.

## v0.2.9: download directly into your movie mount

Direct mode is opt-in and uses the existing movie mount, not another volume. **Finish existing incomplete torrents before switching modes** (including switching back); the global Transmission incomplete-directory setting changes. Existing completed volume downloads remain in `/downloads`, can seed from their saved location, and can still be imported; nothing is automatically migrated or deleted. Back up existing torrent configuration before changing modes.

For a **local disk** example, set these in your existing `.env` (retain your existing unique RPC password and actual TV path):

```dotenv
MOVIES_PATH=./media/movie
TV_PATH=./media/tv
MEDIA_MOVIES_PATH=/media/movies
MEDIA_TV_PATH=/media/tv
TORRENTS_ENABLED=true
TORRENT_IMPORT_MODE=rw
TORRENT_DOWNLOAD_DIRECT=true
TORRENT_AUTO_SCAN=true
TORRENT_PUID=1000
TORRENT_PGID=1000
```

Only `MOVIES_PATH` and `TV_PATH` are host paths. `./media/movie` is relative to the Compose project. For a new local folder, create it before starting Docker and give the configured torrent UID/GID permission to write to it. Example for a **new or deliberately chosen local directory only**:

```sh
mkdir -p ./media/movie ./media/tv
sudo chown 1000:1000 ./media/movie
```

Do not recursively chown existing libraries, and do not use the example ownership command on a NAS mount. If the directory belongs to another service, grant the configured UID write access through its normal permission/ACL mechanism instead. The supervisor checks access as the actual non-root torrent user and fails startup with a specific error if it cannot create a test directory or `.incomplete`; it never changes the media root's ownership or permissions. Direct mode grants Transmission write access to the movie mount; use trusted, authorized torrent sources. WebDAV is not recommended for torrent random writes and moves. For WebDAV, retain `TORRENT_DOWNLOAD_DIRECT=false` and use the existing volume/import workflow unless you have tested your mount's write behavior and permissions. Local, SMB or NFS storage is preferable.

New downloads go into `MOVIES_PATH/.incomplete/<unique-id>/` and are invisible to the library scanner. Once Transmission reports completion, the background monitor checks file sizes and paths, then requests Transmission to move the files into `MOVIES_PATH/<torrent-name> [wp-<unique-id>]/`. The suffix isolates torrents with similar names and is excluded from automatically derived movie titles. Multi-file torrents may contain an additional original directory. For local storage, the move stays on the same filesystem, normally avoiding a full second copy. Transmission retains its torrent task and new location for seeding. Automatic scans run independently of the download page; completion polling is every five seconds when not already busy. The actual scan/metadata update may take longer. If `TORRENT_AUTO_SCAN=false`, finalization still runs, but use manual or scheduled library scanning. The Downloads page retains its two-second live progress refresh, indicates storage mode/finalization and hides manual import for direct tasks.

The old `/downloads` volume, `/config`, SQLite and HLS cache volumes remain mounted with their previous names. Removing a torrent task retains files, including hidden staging data for incomplete direct tasks; inspect and remove orphaned staging files manually only after confirming they are no longer needed. No torrent quota or automatic deletion is added. If your movie mount and HLS cache share one disk, they still compete for free space.

Upgrade with the same Compose project name and existing `.env`. Finish any active downloads, stop the old container, replace application source including `compose.yaml`, add the two new settings above, then run `docker compose up -d --build --force-recreate`. Never use `down -v`. Hard-refresh the browser. Use `docker compose logs -f glc-watchparty` and `docker compose exec glc-watchparty ls -lah /app/movie-import` to check startup and storage. To see the actual host mount paths, use the `docker inspect` command in the v0.2.8 notes below. Older release notes below describe their historical behavior.

Verification: see TEST-RESULTS.txt. The tests use real local filesystem operations and mock Transmission RPC; actual daemon relocation, real torrent downloads, Docker image build, and NAS compatibility have not been verified in this environment. Test a small authorized torrent before large downloads.

## Quick start (Docker)

Requirements: Docker Engine + Docker Compose v2, a local media directory, sufficient free disk space, and outbound access to Docker Hub, apt and npm for the build. The single runtime container includes Node.js, FFmpeg, HLS.js, compiled Tailwind CSS and optional Transmission. GLC runs as root with only DAC_OVERRIDE retained for existing root-only WebDAV mounts; the supervisor temporarily holds the additional capabilities needed to start a non-root Transmission process and stop it. This is less isolated than separate containers. The first build downloads OS packages and npm dependencies. No host Node.js, FFmpeg, database daemon, or GPU is required.

```sh
cp .env.example .env
mkdir -p media/movies media/tv
```

Edit `.env` before starting. Set `BOOTSTRAP_ADMIN_PASSWORD` to a unique strong password (6 characters minimum; 12 or more recommended) and set `MOVIES_PATH` and `TV_PATH` to your **host** media directories. Put a compatible movie in the movies directory. For a trusted LAN trial, set:

```dotenv
BIND_IP=0.0.0.0
HOST_PORT=3000
ALLOW_INSECURE_LAN=true
```

**Do not expose that HTTP port to the internet.** The HTTP override permits non-loopback HTTP API traffic and does not itself enforce a private subnet; restrict the port with your firewall. Passwords and tokens are exposed to network interception over HTTP. HTTPS is strongly recommended even on LAN.

```sh
docker compose up -d --build
docker compose logs -f glc-watchparty
```

Open `http://YOUR_SERVER_IP:3000` on your trusted LAN. On first launch choose HTTP, enter your server IP/hostname and port, or select the server hosting the page. Sign in with `BOOTSTRAP_ADMIN_USER` and `BOOTSTRAP_ADMIN_PASSWORD`. Once the first administrator is created, remove the bootstrap password from `.env` and recreate the container. Do not commit `.env`.

`Admin → Scan library` triggers a rescan. Default registration is approval-based: newly registered users cannot sign in until approved in the admin dashboard. `REGISTRATION_MODE=closed` disables new registration.

### HTTPS / internet access (existing reverse proxy only)

GLC WatchParty serves HTTP on container port 3000. It does not deploy a TLS proxy, acquire certificates, or bind ports 80/443. Use your existing Nginx Proxy Manager (NPM) or an authorized Cloudflare Tunnel deployment. Keep the backend isolated from untrusted clients, especially when trusting forwarded headers.

Set these values in `.env` for a canonical HTTPS deployment:

```dotenv
PUBLIC_SERVER_URL=https://watchparty.example.com
ALLOW_INSECURE_LAN=false
TRUST_PROXY=true
BIND_IP=127.0.0.1
HOST_PORT=3000
```

Use your real HTTPS origin, with no path or query. The proxy must preserve the public Host and overwrite `X-Forwarded-Proto` with the actual external scheme (`https` on HTTPS requests). The application trusts that header from any connection when `TRUST_PROXY=true`; it does not validate proxy CIDRs. Its IP-based rate limits use the socket peer address, so proxied clients may share a rate-limit bucket. Do not publish the backend to untrusted networks.

#### Nginx Proxy Manager or cloudflared in Docker on the same host

The single Compose file publishes only the application port. A proxy in another container cannot use its own localhost to reach GLC. Set `BIND_IP` to the host's private interface address and point the existing proxy at that address and `HOST_PORT`, with Docker-aware firewall rules restricting access to the proxy. No proxy container or Compose overlay is included. If you previously used a shared-network override, reconfigure the proxy upstream before switching. Do not publish Transmission RPC.

#### Proxy or cloudflared running directly on the same host

Use the standard `docker compose up -d --build` command and keep `BIND_IP=127.0.0.1`. Set the upstream to `http://127.0.0.1:3000`. Loopback here means the host running the proxy, not a separate container.

#### Proxy or cloudflared on a separate machine

Set `BIND_IP` to the GLC host's private LAN address (for example `192.168.1.100`), keep `HOST_PORT=3000`, and use standard Compose. Point the proxy to that private address and port. Restrict the Docker-published port to the proxy machine's IP with Docker-aware firewall rules; do not forward it through the router. Internal HTTP is unencrypted, so only use a trusted private network or encrypted private link.

#### Nginx Proxy Manager settings

Create a Proxy Host for your domain with scheme `http`, upstream hostname/IP from the applicable scenario, and port `3000` (or your configured host port for a host-bound upstream). Request/select an SSL certificate, enable Force SSL, and leave Cache Assets off. For SSE watch-party updates, use the Advanced tab (verify the effective Nginx location configuration):

```nginx
proxy_buffering off;
proxy_cache off;
proxy_read_timeout 3600s;
proxy_send_timeout 3600s;
```

Do not cache authenticated API or token-bearing stream responses in any shared proxy cache. Enable HSTS only after HTTPS works. WebSocket support is not required by this release's SSE room synchronization.

#### Cloudflare Tunnel settings

In your existing tunnel, map the hostname to an HTTP service using the applicable upstream address above. Enable HTTPS for clients at the edge and verify the origin receives `X-Forwarded-Proto: https`. Bypass shared caching for authenticated API and stream paths. Test login, HLS and SSE through your actual tunnel. Cloudflare Access authentication may not work with all casting devices or APK clients.

**Streaming policy:** Cloudflare's public-hostname Tunnel traffic is subject to its video and large-file delivery terms. Free, Pro and Business public-hostname routes are not a blanket authorization for self-hosted video streaming; use an eligible paid service or another permitted transport. See https://developers.cloudflare.com/cloudflare-one/faq/cloudflare-tunnels-faq/ and https://developers.cloudflare.com/fundamentals/reference/policies-compliances/delivering-videos-with-cloudflare/. NPM with direct HTTPS is recommended for authorized movie/live TV delivery when your network permits it. Private-network tunnel routing has separate requirements and is not covered by this public-hostname example.

#### Verify before enabling access

```sh
curl -fsS https://watchparty.example.com/api/v1/server/info
```

The discovery endpoint is public even when the HTTPS enforcement setting is enabled; a successful health check alone does not verify protected API access. Also test sign-in, playback/seek, watch-party SSE updates and ensure the backend port cannot be reached directly from an untrusted client. The public URL is used for generated playback links and same-origin checks; it does not create DNS or TLS certificates. There is no bundled HTTPS service. Preserve the existing Compose project name and all data volumes during upgrades. Do not use `down -v`.

## Media layout and metadata

```text
media/
  movies/
    Interstellar (2014)/
      Interstellar (2014) - 1080p.mp4
      Interstellar (2014) - 4K.mkv
    Inception (2010)/
      Inception (2010).mp4
  tv/Example Show/Season 01/Example Show S01E01.mkv
```

Each immediate subfolder of `movies/` is one movie entry in the Home, Movies and My List grids. The folder name supplies the automatic movie title/year; choose a particular file in its details screen if there is more than one. Nested folders inside a movie are included as versions, except extras/bonus/featurettes/trailers, which are separately playable extras. Sample folders and filenames marked sample are ignored. Do not put genre/collection folders directly under `movies/` (they would be interpreted as a movie). Root-level video files remain standalone for older libraries. The server does not move or rename files. Progress, favorites, watch-party media IDs and HLS packages remain file-specific. Continue Watching retains individual file entries. Existing installations must rescan after upgrading; moving files changes their path-based IDs and may reset their visible progress. Local posters, metadata and text subtitles are supported; named extras are listed separately in the movie detail screen.

The scanner indexes common video extensions without modifying original files. Symlink roots and symlinked media are intentionally not supported. Filenames with a movie year and TV SxxExx work best. Set `TMDB_API_KEY` to a TMDB v3 API key for automatic matching, not an API read-access bearer token. The scanner only auto-selects an exact normalized title with a unique matching result; ambiguous items remain unmatched. Admin can set a numeric TMDB ID manually. Movie/episode descriptions, TMDB/IMDb identifiers, cast, ratings, genres and artwork paths are stored in SQLite. TMDB posters/backdrops are downloaded on demand and cached under the persistent data volume. Channel logos use the supplied HTTPS URL directly. TMDB metadata requires internet and a valid key, and was not verified against the live service in this environment.

TMDB attribution: This product uses the TMDB API but is not endorsed or certified by TMDB. See https://developer.themoviedb.org/ for terms, attribution and keys. Review applicable metadata and artwork licensing before distributing the application. Media and channel streams must be authorized for your use and redistribution.

## Streaming and resource management

* `-c copy` is hardcoded for VOD packaging. There is no audio or video encoder fallback. Source media stays untouched.
* fMP4 HLS VOD uses a **4-second target**, not guaranteed exact duration. Segments cut on existing keyframes. H.264/AAC is the safest combination. HEVC, AV1, AC3 and EAC3 support varies by browser/TV; unsupported tracks fail with a clear error. No adaptive bitrate ladder is generated.
* A bounded shared worker pool coalesces simultaneous packaging requests for the same fingerprint + selected audio track. AAC is preferred in automatic mode. Different audio selections may create separate packages. User and room IDs are not part of the key.
* The first playback waits only for an initial playable EVENT manifest; FFmpeg atomically publishes each completed segment and playlist update. The same URL gains segments until ENDLIST. Seeking is limited to published content until completion; a cold resume waits until its saved position is available. `HLS_PREPACKAGE=true` queues media sequentially in the background after scanning; otherwise first playback packages on demand.
* LRU quota eviction skips pinned packages. Leases are tied to an authenticated account session and expire after `STREAM_TOKEN_TTL_SEC` (default 4h). A new playback request creates a fresh lease. Leases are in memory, so a server restart requires clients to reopen playback. Account sessions and HLS packages persist. Closing a tab without releasing a lease can pin a package until expiry; do not set excessively long TTLs.
* The quota is enforced for completed packages; staging reserves estimated source size plus 10% and 1 MiB, and checks filesystem free space and HLS_MIN_FREE_MB before launching FFmpeg. This is a conservative estimate, not a hard filesystem quota; external writes and unusual mux overhead can still exhaust the disk. Keep additional free disk space (at least the size of all simultaneously packaged source files). The cache is approximately as large as original selected media, not compressed further. HLS source keyframe spacing, client buffer and network quality determine actual seek latency.
* For 20 users at 8 Mbps, plan for roughly 160 Mbps outbound plus overhead and peaks. Cache pooling reduces repeated disk/CPU work and upstream requests, not per-viewer outgoing traffic.

## Live TV / IPTV

Configure upstream host allowlists **before** adding a channel. All stream, playlist, rendition and segment hostnames must be listed exactly. Example:

```dotenv
LIVE_ALLOWED_HOSTS=provider.example,cdn.provider.example,epg.provider.example
# Only explicitly trusted LAN origin hostnames or IPv4 literals:
LIVE_ALLOW_PRIVATE_HOSTS=
LIVE_CACHE_MAX_MB=128
LIVE_MAX_OBJECT_MB=32
LIVE_MAX_CONCURRENT=12
```

These example domains are placeholders. Use only authorized providers. DNS is resolved and pinned to IPv4 per request; private/loopback/link-local/reserved addresses are blocked unless explicitly enabled by the administrator in `LIVE_ALLOW_PRIVATE_HOSTS`. Redirects are bounded and revalidated (v0.2.22). The proxy never accepts an arbitrary upstream URL directly from playback clients. Do not allow untrusted hostnames, internal control planes or cloud metadata addresses. Upstream requests have a timeout and size limits.

In Admin:

1. Add a channel with a name, HLS URL, logo HTTPS URL, category, description and XMLTV channel ID.
2. Or paste/upload an M3U/M3U8 **channel list**, or import from an allowed remote URL. An actual HLS media/master manifest is a single channel, not an IPTV list. `tvg-name`, `tvg-logo`, `group-title` and `tvg-id` are extracted. Reimport does not overwrite existing channels; edits are manual. Disabled channels can be re-enabled by saving their edit.
3. Import XMLTV from a file, pasted XML or allowed URL. The EPG parser supports common XMLTV programme elements with explicit numeric timezone offsets. Current/upcoming programs are shown in channel details and the guide. Import is manual in this release.
4. Use Inspect to read master variant resolution, codec, bandwidth and target duration where declared. It checks the manifest, not actual end-to-end video availability.

The shared live pool caches standard unencrypted HLS playlists briefly (1.5 seconds) and individual segments for 60 seconds, with bounded RAM and concurrent request coalescing. Multiple viewers requesting the same upstream resource share one in-flight fetch. A master with different variants can still use multiple upstream resources. Byte-range HLS, low-latency partial segments, variable manifests and encrypted/DRM streams remain unsupported. Current releases support restricted MPEG-DASH, validated redirects, same-origin provider headers, optional FFmpeg remux and 360p live encoding. Dedicated long timeshift/DVR is not supported. Direct playback preserves source segment durations.

## Watch-party rooms

* Create a private room from the Watch Parties screen or a movie, episode or live channel. Only members see their rooms; new members must enter the host’s invite code. Invited guests may join without an account; their access is limited to the room. Existing public rooms are treated as invite-only.
* Host/co-host controls play/pause/seek for VOD. The server tracks position, clock anchor and revision. Stale updates and unauthorized controls are rejected. Browser clients receive server-sent events (SSE), with two-second polling for clock correction/reconnection. Soft correction uses 0.95–1.05 playback speed, with hard seek when drift exceeds 1.5 seconds.
* Live rooms use a best-effort shared live-edge offset and play/pause; group seeking is disabled. Exact synchronization across variants, buffers and devices is not guaranteed. VOD and live rooms share existing media packages across room boundaries. Chat, memberships and playback state persist in SQLite. Host can promote, kick, ban or transfer the room. Host leaving explicitly transfers to the earliest remaining member; disconnect timeout/automatic failover are not implemented.
* Six-character private invite codes remain valid until room deletion or rotation (guest removal rotates the code). Signed-in users retain membership when leaving the player page. Guests use temporary room-scoped sessions; leaving ends guest access. When the host leaves, ownership passes only to an account holder, or the room closes if no account holder remains.

## Web, PWA, and TV navigation

The browser frontend is dependency-light ES modules + CSS with a local HLS.js distribution; it is not the originally proposed React/Vite app. It supports saved server configurations and per-server session storage. A manually selected server must respond to `/api/v1/server/info`. To use a separately hosted frontend origin, add its exact HTTPS origin to the destination backend's `CORS_ALLOWED_ORIGINS` (comma-separated). HTTPS pages cannot fetch arbitrary HTTP APIs. `sessionStorage` holds the browser bearer session token, which is accessible to scripts on the frontend origin; host the frontend only on a trusted origin. Do not embed third-party scripts beyond trusted HLS.js and the optional Google Cast SDK. PWA installs require HTTPS or a browser's localhost secure-context exception. Only static app shell files are cached offline; account data, HLS and live media are not offline downloads.

TV mode is automatically selected for recognized TV user agents or manually enabled in Settings. Directional spatial navigation, focus highlights and Enter/OK support are implemented; text inputs use native editing keys. Android/TV shell has a native server URL entry screen. Browser focus behavior and physical remote controls still require testing. Samsung Tizen, LG webOS and Apple TV packages are not included.

AirPlay uses the browser's native remote playback picker where available. Google Cast uses the Web Sender SDK and default media receiver (configurable ID), for standalone playback only. Receiver must reach the stream URL and support the codecs. Cast/AirPlay device compatibility, playback progress while casting, and synchronized casting are not validated. Cast synchronization is explicitly disabled in rooms in this release.

## Android / Android TV APK build (source included; binaries not included)

The Android source is a Java WebView client shell, not Capacitor/Media3. It verifies the selected backend's API identity, uses a native URL-entry screen and loads the selected server's web application. This avoids hardcoding a backend and allows server-delivered UI updates, but depends on Android System WebView's HLS/MSE support. It does not implement native ExoPlayer, native Cast, native PiP, or secure Android Keystore token storage. TLS errors are rejected. Local HTTP is restricted to literal RFC1918 addresses in native setup and requires user confirmation; the Android manifest permits cleartext networking for this option, so only connect to trusted servers. The WebView prevents cross-origin top-level navigation and mixed content. On v0.2.23, the native-aware login and account settings Change server actions return to the native address screen. Android Back also offers Change server.

```sh
mkdir -p releases
docker build -f Dockerfile.android -t glc-watchparty-apk-builder .
docker run --rm -v "$(pwd)/releases:/releases" glc-watchparty-apk-builder
```

The builder uses Gradle 8.9, AGP 8.7.3, Java 17 and Android API 35. It downloads SDK components and Maven/Gradle dependencies; internet required. Expected output (after successful build):

```text
releases/GLC-WatchParty-Mobile-debug.apk
releases/GLC-WatchParty-TV-debug.apk
```

These are **debug-signed sideloading builds**, not signed production releases. The Android SDK, Docker and Gradle were unavailable in the authoring environment, so these build targets have not been compiled or installed. For a production app add a release signing configuration with a private keystore, native Media3 playback, a native Cast sender, security review and Play/TV certification as needed. Do not distribute debug builds as production.

## Data and maintenance

`compose.yaml` uses named volumes `glc-data`, `glc-cache`, `torrent-config` and `torrent-downloads`. SQLite WAL and artwork are in `/app/data`; HLS packages in `/app/cache/hls`. Original media playback mounts are read-only; optional imports grant a separate writable movie mount only with `TORRENT_IMPORT_MODE=rw`. `docker compose down` preserves the volumes. Never use `down -v` unless you intend to delete all accounts/cache/data. Back up the SQLite database consistently (stop the server first or use SQLite online backup); copy the entire data volume including WAL files if stopped. Cache can be regenerated. Run only one application replica with these volumes; no distributed job coordination is implemented.

```sh
docker compose logs -f glc-watchparty
docker compose up -d --build
docker compose down
```

Without Docker, install Node 22.16+ and FFmpeg/FFprobe, run `npm install`, copy `.env.example`, set the admin password and media folders, then `npm start`. The backend tests do not require npm dependencies; the browser HLS.js bundle does.

## Testing and known limitations

```sh
npm test
npm run check
# Optional UI smoke test: Python Playwright and Chromium required
python scripts/browser-smoke.py
```

Backend tests execute real FFmpeg stream-copy packaging, validate target chunking with known four-second source keyframes, perform a random seek decode, validate package reuse and restart persistence, verify account/room permissions and token revocation, and test shared live fetches with a synthetic upstream. The live proxy test uses a segment fixture, not a decodable live TV stream. The Chromium smoke test is included but was blocked by the authoring environment's navigation policy. Docker builds, HLS.js browser playback, TMDB calls, physical TV/phone remotes, Android builds and AirPlay/Cast hardware were not tested. A 20-request concurrent cached playback API test passes; this is not a sustained 20-viewer throughput benchmark or external security audit.

Implementation gaps compared with the full roadmap: native Android playback/Cast and signed APK/AAB, friends, scheduled/password rooms, QR login, image-based subtitle rendering, parental restrictions and profile PINs, automated intro detection, playlist/EPG scheduled refresh, live remuxing, DVR/timeshift, TV vendor packages, full-text SQLite search, multiple adaptive qualities, and production hardening. Library list currently capped at 1,000 items; use a larger paging API before scaling to large libraries. SQLite migration v1 → v2 preserves existing accounts and playback state; newly created profiles keep independent history and favorites. Source is JavaScript using Node built-in HTTP/SQLite and scrypt rather than the originally discussed Express/TypeScript/Socket.IO/Argon2id stack. No Redis, GPU or separate DB service. Dependencies and base images are not fully lockfile/digest reproducible; build once on a connected host, retain the generated npm lockfile and pin validated image digests before production.


## v0.2.0 upgrade and enhanced library

Before updating an existing installation, stop the old application and copy its persistent data directory (including any WAL/SHM files) to a secure backup location. Keep your existing Compose project name, .env, media mount paths and named volumes. Do not run `docker compose down -v`. Replace the source files, merge any new environment variables from `.env.example`, then run `docker compose up -d --build`. SQLite migrates automatically; rescan the library using Admin. If rolling back to v0.1.1, restore the pre-upgrade data snapshot rather than opening a newer database with an older binary.

Example movie folder:

```text
movies/Example Film (2024)/
  Example Film.1080p.mp4
  Example Film.2160p.mkv
  poster.jpg
  backdrop.jpg
  movie.nfo
  subtitles/English.srt
  extras/Trailer.mp4
```

- Local artwork filenames: `poster.jpg`, `backdrop.jpg` (also jpeg/png/webp). Artwork URLs are publicly accessible by ID like TMDB artwork in the earlier version; do not place private imagery there. Symlinks are not accepted. NFO fields: title, plot, genre, actor/name, set/name, premiered and mpaa. Manual TMDB match wins over descriptive local fields; local artwork still takes precedence. Local metadata is refreshed during a rescan. Local NFO parsing is intentionally a small supported subset, not a general XML parser.
- Text subtitle files: `.srt`, `.vtt`, `.ass`, `.ssa`. Use the exact video stem plus language next to each file (e.g. `Example Film.1080p.en.srt`), or put shared files in its `subtitles/` directory. Embedded text subtitles are extracted as WebVTT. Image-based PGS/VobSub and advanced ASS styling are unsupported. Select a track before starting standalone playback. Only subtitle text is converted, never video or audio. Subtitle conversion is bounded and coalesces concurrent identical requests. Casting/TV rendering needs device testing.
- Genre and collection filters, title/cast/description search, history, random title and related titles based on shared genres/collection. TMDB trailers are links to YouTube when supplied by TMDB; existing metadata needs a refresh/manual match to populate newly added TMDB fields. Local extras are independent playable files, not additional movie versions. Extras are not listed in the main library grid/history.
- Continue Watching is saved periodically, at end and on normal player exit. It is file-specific; separate profiles have their own history and My List. Profile selection is per browser session; profiles do **not** enforce parental boundaries. Automatic next episode works in standalone playback, not in rooms. Optional per-file NFO markers `<introstart>0</introstart>`, `<introend>90</introend>`, `<creditsstart>2400</creditsstart>` (seconds) display skip controls. No automatic intro recognition.
- `TIMELINE_THUMBNAILS=true` enables optional scrub previews. A separate single preview job decodes one frame and encodes a JPEG; it will not start while HLS packaging workers are busy, and retains up to 64 frames in RAM. This is not video transcoding and is disabled by default. Requests use ten-second buckets.

## Security and administration v0.2.0

- Admin shows Node process CPU/RSS (not whole-host or FFmpeg CPU), filesystem capacity, HLS cache/worker counts and cache-ready vs pending request counters, playback leases and estimated delivered stream bytes. Throughput is based on completed responses since the last dashboard sample; it excludes overhead, aborted responses and non-stream traffic. Counters are in-memory since process start; refresh dashboard to update. Pending cache polls count as requests, not unique misses. Active leases do not necessarily mean continuous playback. Admin can stop an individual lease, but an authorized user may start a new one. There is a bounded recent failure list and persisted audit entries for authenticated admin mutations and selected account actions. Audit coverage is not exhaustive.
- In Settings, create separate viewing profiles, view and revoke other device sessions, enable/disable time-based one-time-password (TOTP) authentication. Enter the setup secret in an authenticator app (SHA1, six digits, 30-second period), then verify a fresh code. Save the eight displayed one-use recovery codes securely. The enrollment code cannot be reused to log in. Enabling TOTP revokes other sessions. Secrets are stored in SQLite, recovery codes are hashed. Protect data and backup volumes as sensitive credentials. There is no QR enrollment, password-reset flow or administrator MFA recovery flow; an offline database restore may be necessary if all factors are lost.
- SQLite online backups are scheduled every `BACKUP_INTERVAL_HOURS` (24 by default; 0 disables), retained according to `BACKUP_RETAIN` (7 by default), and can also be created in Admin. Files are under `/app/data/backups` in the named volume. Copy them to secure off-host storage; backups in the same volume do not protect against disk loss. These are database snapshots, not media/artwork backups. Restore with server stopped, preserve the old database, remove stale WAL/SHM only after making the safety copy, replace `glc.sqlite` with the chosen backup, ensure the database is readable/writable by the runtime user, then restart. Recovery codes, sessions and passwords reflect the snapshot date; invalidate old sessions after restoring a compromised account.
- HTTP security headers include CSP, no framing, no sniffing, no referrer, and HSTS on HTTPS. CORS allowlist and existing stream authorization remain. HTTP LAN override still requires firewall isolation. Authenticated stream tokens are short-lived according to configured TTL; existing cast/browser support requires retesting after header changes. The server stops accepting new requests on shutdown, drains existing work for up to 25 seconds, cancels queued packaging, and terminates FFmpeg processes at the forced deadline.
- Rate limit tables, preview and subtitle workers, log retention and cache staging checks are bounded. No claim of a comprehensive penetration test or fully hardened internet deployment. Dependency lockfile generation failed because the npm registry was unavailable here; HLS.js is version-pinned but Docker/npm builds still require connected-host verification.

## v0.2.2 — slow NAS / WebDAV movie-detail fix

The movie-detail endpoint now returns indexed metadata without waiting for FFprobe. The authenticated `/api/v1/media/:id/tracks` endpoint returns 202 while a bounded background inspection is pending and 200 with streams/subtitles when ready. The details screen and Play button are available immediately, with automatic audio selection if track inspection is not finished. Concurrent detail/packaging probes for the same source revision share a result. The default `MEDIA_PROBE_TIMEOUT_SEC=300` can be adjusted in `.env`; the normal API timeout remains 20 seconds. Since v0.2.6 the first uncached HLS playback can start during packaging, though WebDAV may still need to download the source locally.

This behavior is retained in v0.2.4. Follow the upgrade steps below for the single-container deployment.

The integration test wraps FFprobe with a two-second delay, verifies the details endpoint does not open the media, checks authorization and pending inspection responses, and asserts that two viewers and HLS packaging share one actual FFprobe invocation. All 10 backend tests pass; physical WebDAV, browser playback, and Docker build are not verified in this environment.

## Cinema UI and torrent manager

The Tailwind 4.1.10 cinema UI from v0.2.3 is retained. The stylesheet is precompiled in the source archive and rebuilt during the Docker image build. The download manager accepts authorized BitTorrent v1 magnets (including hybrids with btih) and `.torrent` files up to 1 MB, supports viewing progress, rates and ETA, pause/resume and task removal without deleting the data. No torrent index or automated search is included. BitTorrent may share downloaded pieces with peers: use content you have permission to download and distribute.

## v0.2.4 — one service, one Compose file

There is only one runtime service: `glc-watchparty`. Transmission runs as a supervised child process inside the same container when enabled. No Android builder, Transmission service, reverse proxy or Compose override is required. The APK builder remains a separate, on-demand `docker build`/`docker run` workflow, not part of the runtime deployment.

### Upgrade from v0.2.3 (including an existing separate Transmission container)

1. In your existing project directory, stop both old services **using the Compose file flags that you previously used**, or stop the old Transmission container explicitly if necessary. Do not run two Transmission processes against the same config volume. Back up `glc-data`, `torrent-config` and `torrent-downloads` while stopped. Keep the Compose project name, `.env` and original media paths. Never delete volumes.
2. Replace the application source, `Dockerfile`, `package.json`, `scripts/` and **compose.yaml** with the new release. Remove the obsolete overlay files from the old directory; they are no longer used. Preserve your existing `.env`.
3. Merge the torrent settings below. The internal RPC URL and staging paths are now forced to localhost and `/downloads` by the container launcher. Remove stale `TORRENT_RPC_URL`, `TORRENT_REMOTE_DIR`, `TORRENT_LOCAL_DIR`, `TORRENT_IMPORT_DIR`, `TRANSMISSION_IMAGE` and `PROXY_NETWORK` settings from `.env` when migrating (the launcher overrides the old internal paths). The existing root/DAC_OVERRIDE WebDAV fix is already included in the new Compose file; no mount changes are necessary.
4. Start with:

```sh
docker compose up -d --build --remove-orphans
docker compose ps
docker compose logs --tail=100 glc-watchparty
```

The `--remove-orphans` flag removes obsolete services from the same Compose project (including the former Transmission container); only use it when the old project is dedicated to GLC. Named volumes are not removed. If an old Transmission container is in a different project, stop it separately. Existing downloads/config should be reused when the project name and volume names are unchanged. Transmission is now a Debian 4.x backport rather than the previous LinuxServer image; existing config/resume compatibility has not been tested. Keep a backup, and retain the old torrent UID/GID. Existing torrent files with different ownership may need a deliberate ownership repair **on the local torrent volumes only**, not your NAS. Check any interrupted downloads and their saved locations after the upgrade.

### Configure torrenting in .env

```dotenv
TORRENTS_ENABLED=true
TORRENT_RPC_USER=glc
TORRENT_RPC_PASSWORD=REPLACE_WITH_LONG_RANDOM_PASSWORD
TORRENT_PUID=1000
TORRENT_PGID=1000
TORRENT_IMPORT_MODE=rw
TORRENT_DOWNLOAD_LIMIT_KBPS=0
TORRENT_UPLOAD_LIMIT_KBPS=0
```

Generate a unique password with `openssl rand -hex 24`. `TORRENTS_ENABLED=false` (the template default) starts only GLC; no Transmission process is launched. `TORRENT_IMPORT_MODE=ro` keeps all movie mounts read-only and disables import; `rw` enables explicit imports into the same movie library. `TORRENT_*_LIMIT_KBPS` are decimal kB/s; zero means unlimited. For example, 2000 is about 16 Mbps, useful when streaming and downloading concurrently. Existing active downloads resume according to Transmission's saved state. There is no automatic torrent disk quota or automatic deletion. Monitor storage.

The supervisor enforces a loopback-only authenticated RPC endpoint and waits for authenticated RPC readiness, then checks an unauthenticated RPC request is rejected before starting GLC. A child process failure causes the container to exit and Docker to restart it. Shutdown is forwarded to both processes. The daemon runs as a non-root user with no capabilities and does not inherit GLC's account/TMDB secrets. The supervisor protects the local database/cache volume roots with mode 0700 and root ownership; it does not chown your media mounts. The application child retains only DAC_OVERRIDE among the Compose-granted capabilities. The two processes still share a container and network namespace, so this is not the same security boundary as two separate containers. Limit untrusted outbound access as appropriate and do not mount the Docker socket or run privileged.

Only port 3000 is published; RPC 9091 and peer port 51413 are not published. Outbound peer connections can still work, but inbound unsolicited peer connectivity may be limited. No reverse proxy or public RPC route is needed. Log in as administrator, open Administration, then Download manager. Use the Refresh control to update progress. Import copies one selected completed video into a new movie folder, refuses overwrite/path traversal, then rescans. The staging copy remains for seeding; imported media and HLS cache consume additional disk. WebDAV must allow writes if import is enabled. Copy progress is in-memory and interrupted imports may leave partial folders. If NAS imports are unreliable, keep import mode `ro` and transfer manually.

### Verify

```sh
docker compose ps
docker compose exec glc-watchparty id
docker compose exec glc-watchparty ls -lah /media/movies /media/tv
docker compose exec glc-watchparty transmission-daemon --version
```

When torrents are enabled, logs should include `Transmission ready on private localhost RPC` followed by `GLC WatchParty listening on 0.0.0.0:3000`. Test an authorized small torrent and explicit movie import before a large download. The new supervisor/configuration tests and existing backend suite ran locally, but Docker image compilation, a real Transmission daemon, peer transfers, and WebDAV import were not available for verification. See TEST-RESULTS.txt for the exact checks. The existing Android, browser and casting limitations remain unchanged.

## v0.2.6 — progressive playback, cinematic player and account management

- Movie and episode packaging now serves an append-only HLS EVENT playlist as soon as the initial playable segment exists. All viewers of a source/audio selection share the same FFmpeg process and cached output. Completed files include ENDLIST, and the final cache persists across restarts. Incomplete caches are removed at startup. Resume waits until the requested time is available; seek into unprocessed media is not immediate. Cold startup still depends on FFprobe, WebDAV reads and source keyframes, and buffering can happen if packaging cannot keep up. No audio/video transcoding or additional services.
- HLS AES-128 encryption is removed. `HLS_ENCRYPTION_ENABLED` is ignored; delete it from your existing `.env`. Old encrypted cache packages are automatically removed on startup; previously completed unencrypted packages are reused. Original movie files, accounts and progress are untouched. Standard fMP4 media segments are delivered under the existing authenticated playback lease, and authorized clients can copy them. HTTPS remains recommended.
- Full-window cinematic player, overlay controls, progress timeline, volume, skip controls, fullscreen, casting controls, optional subtitle loading off the critical path, and watch-party panel. Administration, downloads and account settings open in modal dialogs. Members can change their password (current password required; other sessions revoked), manage viewing profiles, device sessions and existing 2FA settings. Existing active login stays valid when changing password.
- Watch parties: create a room directly from Watch Parties or a title; share the host’s invite code; join using the code. Existing room members can reopen their rooms. Public room discovery and ID-only joins are disabled. Existing host control, chat and synchronization remain.

Upgrade in place: stop the existing deployment, replace application files (including `public`, `src`, `scripts`, `package.json` and Dockerfile), remove obsolete `src/hls-encryption.js`, preserve `.env`, Compose project name, all named volumes and the existing media mounts. Delete `HLS_ENCRYPTION_ENABLED` from `.env`. Run `docker compose up -d --build --force-recreate`. Hard refresh the browser; never use `down -v`.

Test scope: throttled real FFmpeg test demonstrates initial manifest before full completion and final seekability; HTTP regression tests cover unencrypted segments, invite-only access and password change. No live WebDAV benchmark, Docker build, browser video playback or casting hardware validation is claimed. See TEST-RESULTS.txt.


## v0.2.7 — Watch Party rebrand and immersive player

The browser title, login/connect screen, navigation branding, footer, PWA name, default server name and Android app label now read **Watch Party**. The API v1 `application` identifier remains `GLC WatchParty` for compatibility with existing Android clients; the server additionally advertises `appName: Watch Party`. Internal package, service, volume, server-ID and storage names are deliberately unchanged so upgrading does not discard existing data. A custom `SERVER_NAME` or saved connection label remains unchanged; you can update it if desired.

The playback screen has no navigation rail, inline room sidebar or page gutters. Video occupies the full viewport (letterboxed when aspect ratios differ). Back, title, room access and the bottom controls are overlaid on the video and hide while playback is active and keyboard focus is not visible. Play/pause, seek, ten-second skip, mute, volume, skip markers and fullscreen remain available; casting and mobile volume are in Playback options. Room invitations, members, chat, moderation and Leave room open in a dedicated dialog without resizing or replacing the video. Host/cohost control permissions remain enforced on the server; guest seek and play/pause controls are disabled. Closing the room dialog is not leaving the room. Dialogs support Escape/TV Back and return focus to the opening control. No encryption or transcoding is introduced.

Upgrade using the existing Compose project name and persistent volumes. Replace the source and run `docker compose up -d --build --force-recreate`. Optionally set `APP_NAME="Watch Party"` and `SERVER_NAME="Watch Party Media Server"` in `.env`; the visible browser brand is fixed by the frontend. Do not use `docker compose down -v`. Hard refresh the browser; service-worker shell cache version is now 8.

Verification: the 15 backend regression tests and syntax/CSS checks pass. The optional `tests/player-ui-smoke.py` exercises the actual player code and CSS in an isolated Chromium DOM with mocked API calls (no live media playback). Run with Python Playwright and Chromium installed: `python tests/player-ui-smoke.py` (set `CHROMIUM_PATH` if needed). Navigating to a live test server was blocked by the execution environment; Docker, native mobile/TV, actual HLS browser playback and casting are not verified in this release.

## v0.2.8 — dedicated administration and live downloads

Administration and Downloads are separate full pages, visible only to administrators (Downloads additionally requires torrenting enabled). Administration has Overview, Accounts, Library and Live TV sections; server metrics, backups, audit and streams are in Overview. Account settings and playback dialogs remain as before. The download page polls every two seconds after the prior request finishes, updates progress/speeds/ETA/status and imports in place, retains form values and selection, and stops polling when leaving the page. Failed refreshes retain the last known progress and retry. Manual refresh remains optional. The UI uses the existing admin-only API; no changes to torrent storage or the database schema.

For Docker with the existing TrueNAS WebDAV mount:

```dotenv
MOVIES_PATH=/mnt/truenas_audio/data/movie
TV_PATH=/mnt/truenas_audio/data/tv
MEDIA_MOVIES_PATH=/media/movies
MEDIA_TV_PATH=/media/tv
TORRENT_IMPORT_MODE=rw
```

Only MOVIES_PATH and TV_PATH are host paths. Compose forces the internal MEDIA_* paths. The example keeps relative MEDIA_* defaults for standalone (non-Docker) operation. The four persistent Docker volumes remain `glc-data` (/app/data), `glc-cache` (/app/cache), `torrent-config` (/config), and `torrent-downloads` (/downloads). Downloads stay in the local volume until explicitly imported (copy, not move); removing a torrent task retains its data. Inspect the actual host location of each mount with:

```sh
docker inspect "$(docker compose ps -q glc-watchparty)" --format '{{range .Mounts}}{{println .Destination "->" .Source}}{{end}}'
docker compose exec glc-watchparty df -h /downloads /app/cache /app/data /media/movies
```

A cache maximum is not reserved space; if downloads and cache share a disk, monitor free storage. Keep the existing project name and named volumes; upgrade with `docker compose up -d --build --force-recreate`, and hard refresh. Do not use `down -v`. No extra env settings required for polling. Service worker shell cache version 9.

## v0.2.10 — accurate full-movie scrubber and Inter

The player uses the FFprobe source duration (in seconds) for the VOD timeline,
not the changing duration reported by an incomplete HLS EVENT playlist. Older
complete cache packages keep their previously stored segment-duration totals.
Pointer clicks map directly to the fraction of the entire track; dragging
previews a timestamp and commits on release. The slider also supports native
keyboard/accessibility controls. The time label has a fixed width to avoid
changing the target when the displayed time gains an hour digit. The played
portion is blue and the published/seekable portion is gray.

If a selected timestamp is already seekable, the player seeks immediately.
If the sequential progressive package has not reached that timestamp, the
player retains the requested time, displays `Preparing <time>…`, and pauses
until the requested portion becomes seekable. The latest selection replaces
any previous pending seek. Playback resumes only if it was intended to play.
Watch-party host/cohost permissions and synchronized room time are retained.
This does not implement arbitrary on-demand segment generation: a cold seek
far into an uncached movie can still take time, especially on WebDAV. Existing
completed packages remain fully seekable. No new settings or volumes are needed.

Inter Variable is loaded from the pinned `@fontsource-variable/inter@5.2.8`
package, served by Watch Party itself, without external browser font requests.
The font package is installed by the existing Docker npm install steps; it is
not bundled in this source archive. System fonts remain as fallbacks. The
source environment could not access the npm registry, so package installation
and actual downloaded-font rendering were not verified here.

Upgrade: retain your existing `.env` and volumes; run
`docker compose up -d --build --force-recreate` and hard-refresh the browser.
The PWA shell cache version was bumped. See TEST-RESULTS.txt for this release.


## v0.2.11 — persistent routes and anonymous guests

- Main routes: `/`, `/movies`, `/series`, `/live-tv`, `/watch-parties`, `/my-list`, `/history`, `/admin`, `/downloads`. Details and playback use `/title/{type}/{id}` and `/play/{type}/{id}`; room creation uses `/create-room/{type}/{id}`; room playback uses `/room/{id}`. Account settings remain a modal. Admin tabs are stored in the URL query. The server serves the app shell on these allowlisted paths, not on arbitrary unknown routes.
- Same-tab refresh reuses the saved server and valid session. Sign in again if the session expired. Solo playback resumes from saved viewing progress (up to the last periodic save); room playback restores host synchronization. Browser Back/Forward routes through the app.
- Hosts copy a shareable `/join/ABC234` link in Watch Parties or the player's Room dialog. Joiners can paste the link or type the six-character, case-insensitive code at `/join`. No account or registration approval is required for guests. Codes are generated using cryptographic randomness from 32 unambiguous characters; active codes are unique. Old 43-character codes are replaced on startup; share fresh links.
- Anonymous guests receive a random temporary identity and a 24-hour session. They may view only the room's selected media, chat, and leave. They cannot browse the library, access account/admin APIs, create rooms or become hosts/cohosts. Guest sessions survive same-tab refresh, but leaving, being removed, expiration, or room closure revokes access. Removing a guest rotates the invite for future joins; a guest can return if given the new code. Join attempts are rate limited (10 per peer IP and 120 globally per minute); a reverse proxy may share the IP quota across viewers. This is invitation-based access, not strong identity verification. Anyone with a valid invitation can join if capacity permits; share links privately.
- Account password minimum is now six characters for first-boot admin, member registration and password changes (maximum 128). Existing credentials are unchanged; usernames retain the existing rules. Six characters is less secure than a longer password. Transmission RPC password remains 12+ characters.
- No new environment variables, containers, mounts or volume changes. Keep existing `.env` and Compose project name. Rebuild using `docker compose up -d --build --force-recreate`. If using a reverse proxy, forward the whole application path (including `/join`, `/room`, and `/play`); invite links use the connected server origin, so friends must be able to reach that address. Do not expose insecure HTTP publicly.
- Test coverage: real HTTP API checks for direct route responses, six-character passwords, guest scope, real HLS leases and revocation. Chromium in-memory route/storage simulation and UI regression tests; full browser navigation blocked by environment policy, actual Docker and native playback remain unverified.

## v0.2.12 — Mobile timeline and timestamp seeking

- The VOD scrubber is an accessible custom slider with a 48px hit area, explicit touch/mouse/pen/keyboard gestures, timestamp preview, no page panning while dragging, and controls kept visible during scrubbing. The time axis remains the full original movie duration.
- Native HLS uses the media element seekable ranges. HLS.js additionally checks its published playlist edge and uses a relative startPosition for newly attached packages.
- If the full package cannot yet serve a requested timestamp, the API checks compatible existing seek packages, then groups new requests into 15-second buckets starting before the chosen point. FFprobe identifies the source keyframe and FFmpeg uses input-side `-ss` with `-c copy` to package from that region onward. Each package reports its absolute source offset; client seeking, progress/history, skip markers and room synchronization use the original movie clock. The client releases the old lease after switching, preserves pause/play intent, and invalidates stale seek responses.
- One extra bounded high-priority seek slot can run alongside `STREAM_POOL_MAX_WORKERS` normal slots. All jobs use the existing queue and disk/cache reservation checks. A seek package can consume extra cache space, especially while the original package is active. Completed compatible packages are reused. An unsupported or unreliable source seek can fail explicitly.
- Source keyframes, container timestamps, browser behavior, disk capacity, and network throughput still affect seek precision and latency. HLS remains stream copy, not transcoding. No new service, mounting directory, or environment setting is required. Keep the existing Compose project/volumes and remove stale browser/PWA caches if necessary.
- Tests include actual MP4/MKV FFmpeg frame comparisons, seek cache metadata and priority worker behavior, plus Chromium UI simulations for touch and engine switching. Real Safari/iOS, hardware devices, casting, remote WebDAV, and Docker build are not verified here.

### v0.2.13 deployment hotfix

The original archive contains `src/runtime-settings.js`. This hotfix adds an explicit Docker COPY and module-import check so a missing or invalid runtime settings module fails the build instead of causing a restart loop. Extract the full archive into the existing Compose project directory (do not nest another project directory), preserve `.env` and volumes, and run `docker compose build --no-cache glc-watchparty && docker compose up -d --force-recreate glc-watchparty`. Never run `down -v` for this repair. Verify the module inside the image using `docker compose run --rm --no-deps --entrypoint node glc-watchparty --input-type=module -e "import('./src/runtime-settings.js').then(()=>console.log('Runtime settings OK'))"`.
