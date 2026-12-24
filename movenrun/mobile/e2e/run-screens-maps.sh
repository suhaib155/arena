#!/usr/bin/env bash
# Keyed variant of run-screens.sh for the review-apk-maps workflow. Same two
# tours, but it keeps only the tours' own screenshot PNGs: no device log, no
# test XML and no failure captures, because this build carries a Maps key.
set -u
apk="$1"; out="$2"
mkdir -p "$out"
adb install -r -g "$apk"
adb shell settings put system screen_off_timeout 1800000
adb shell settings put global hide_error_dialogs 1 || true
adb shell settings put secure anr_show_background 0 || true
cd "$(dirname "$0")"
status=0
"$HOME/.maestro/bin/maestro" test routes-screens.yaml || status=1
"$HOME/.maestro/bin/maestro" test tour-screens.yaml || status=1
mv shots/*.png "$out/" 2>/dev/null || true
# The APK holds the key: remove it from the device and the runner.
adb uninstall io.movenrun.app >/dev/null 2>&1 || true
rm -f "$apk"
exit $status
