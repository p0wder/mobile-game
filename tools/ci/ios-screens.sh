#!/usr/bin/env bash
# Runs the simulator build on a regular iPhone and, where Xcode has one, an iPhone Duo.
set -euo pipefail
mkdir -p shots
app=build/Build/Products/Debug-iphonesimulator/App.app
xcrun simctl list devices available | grep -E "iPhone|iOS"
for want in "iPhone Duo" "iPhone 1[0-9]"; do
  line=$(xcrun simctl list devices available | grep -E "$want" | head -1 || true)
  [ -n "$line" ] || { echo "::notice::No simulator for $want"; continue; }
  id=$(echo "$line" | grep -oE "[0-9A-F-]{36}")
  xcrun simctl boot "$id" || true
  xcrun simctl bootstatus "$id" -b > /dev/null
  xcrun simctl install "$id" "$app"
  xcrun simctl launch "$id" com.p0wder.kittenpile
  sleep 15
  xcrun simctl io "$id" screenshot "shots/$(echo "$want" | tr -dc 'A-Za-z').png"
  xcrun simctl spawn "$id" launchctl list | grep -q com.p0wder.kittenpile || { echo "The app is not running"; exit 1; }
  xcrun simctl shutdown "$id"
done
