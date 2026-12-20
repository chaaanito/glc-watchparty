#!/bin/sh
set -eu
cd /project/android
gradle --no-daemon assembleMobileDebug assembleTvDebug
mkdir -p /releases
cp app/build/outputs/apk/mobile/debug/app-mobile-debug.apk /releases/GLC-WatchParty-Mobile-debug.apk
cp app/build/outputs/apk/tv/debug/app-tv-debug.apk /releases/GLC-WatchParty-TV-debug.apk
