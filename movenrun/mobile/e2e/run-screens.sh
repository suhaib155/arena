#!/usr/bin/env bash
# Runs inside the emulator job: install the review APK, run both Maestro
# tours, keep going if one fails so every screenshot that exists is kept.
set -u
apk="$1"; out="$2"
mkdir -p "$out"
adb install -r -g "$apk"
adb shell settings put system screen_off_timeout 1800000
# A slow CI emulator can raise "isn't responding" for the launcher, which then
# covers the app. Hide system error dialogs so the tour sees the app itself.
adb shell settings put global hide_error_dialogs 1 || true
adb shell settings put secure anr_show_background 0 || true
cd "$(dirname "$0")"
status=0
"$HOME/.maestro/bin/maestro" test routes-screens.yaml --format junit --output "$out/routes.xml" || status=1
"$HOME/.maestro/bin/maestro" test tour-screens.yaml --format junit --output "$out/tour.xml" || status=1
mv shots/*.png "$out/" 2>/dev/null || true
# Maestro keeps a screenshot of the screen at any failed step.
# The tour's timed pauses are optional waits that end by timing out; their
# captures are not failures and are left out.
find "$HOME/.maestro/tests" -name "*.png" ! -name "*assertCondition-pause_between_fixes*" ! -name "*assertCondition-ten_seconds*" -exec cp {} "$out/" \; 2>/dev/null || true
adb logcat -d -t 400 > "$out/logcat-tail.txt" 2>/dev/null || true
exit $status
