FROM node:22-trixie-slim AS ui-build
WORKDIR /app
COPY package.json ./
RUN npm install --include=dev --ignore-scripts --no-audit --no-fund
COPY public ./public
COPY ui ./ui
COPY scripts/build-css.mjs ./scripts/build-css.mjs
RUN npm run build:css

FROM node:22-trixie-slim
WORKDIR /app
# Use Debian's maintained Transmission 4.x backport, which supports legacy RPC.
# Prevent package installation from attempting to launch a daemon during build.
RUN printf '#!/bin/sh\nexit 101\n' > /usr/sbin/policy-rc.d \
    && chmod 755 /usr/sbin/policy-rc.d \
    && printf 'deb http://deb.debian.org/debian trixie-backports main\n' > /etc/apt/sources.list.d/glc-backports.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg ca-certificates util-linux \
    && apt-get install -y --no-install-recommends -t trixie-backports transmission-daemon \
    && rm -f /usr/sbin/policy-rc.d \
    && rm -rf /var/lib/apt/lists/*
COPY package.json ./
RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund
COPY src ./src
RUN test -s node_modules/shaka-player/dist/shaka-player.compiled.js && node --input-type=module -e "import {WebSocketServer} from 'ws'; if(typeof WebSocketServer!=='function')process.exit(1)"
# Fail the build if the runtime settings module is missing or cannot load.
COPY src/runtime-settings.js ./src/runtime-settings.js
COPY src/network.js ./src/network.js
COPY src/data-saver.js ./src/data-saver.js
COPY src/dash.js ./src/dash.js
COPY src/live-remux.js ./src/live-remux.js
RUN test -s node_modules/dashjs/dist/dash.all.min.js && node --input-type=module -e "import {rewriteDash} from './src/dash.js'; import {LiveRemux} from './src/live-remux.js'; if(typeof rewriteDash!=='function'||typeof LiveRemux!=='function')process.exit(1)"
RUN command -v nice && ffmpeg -hide_banner -encoders 2>/dev/null | grep -q libx264
RUN node --input-type=module -e "import {DataSaver} from './src/data-saver.js'; if(typeof DataSaver!=='function')process.exit(1)"
RUN node --input-type=module -e "import {playbackPolicy, textPayload, leaseExpired, chooseVersion} from './src/network.js'; if (![playbackPolicy,textPayload,leaseExpired,chooseVersion].every(x => typeof x === 'function')) process.exit(1)"
RUN node --input-type=module -e "import { RuntimeSettings, testTMDB, TorrentLimits } from './src/runtime-settings.js'; if (![RuntimeSettings, testTMDB, TorrentLimits].every(x => typeof x === 'function')) process.exit(1)"
COPY --from=ui-build /app/public ./public
COPY scripts/container-start.mjs ./scripts/container-start.mjs
RUN mkdir -p /app/data /app/cache /media/movies /media/tv /media/anime /app/anime-import /app/movie-import /app/tv-import /config /downloads \
    && chmod 700 /app/data /app/cache /config /downloads
USER root
ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0 DATA_DIR=/app/data CACHE_DIR=/app/cache MEDIA_MOVIES_PATH=/media/movies MEDIA_TV_PATH=/media/tv MEDIA_ANIME_PATH=/media/anime
EXPOSE 3000
CMD ["node","scripts/container-start.mjs"]
