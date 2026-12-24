#!/usr/bin/env bash
# Installs the debug app on a foldable emulator and photographs it open, half folded and closed.
set -euo pipefail
mkdir -p shots
sudo chmod 666 /dev/kvm
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
image="system-images;android-36;google_apis;x86_64"
# avdmanager and the emulator look for devices in different folders unless told.
export ANDROID_AVD_HOME="$HOME/.android/avd"; mkdir -p "$ANDROID_AVD_HOME"
(yes || true) | sdkmanager --install emulator "$image" > /dev/null
echo no | avdmanager create avd -n fold -k "$image" -d pixel_fold --force
emulator -avd fold -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect > shots/emulator.log 2>&1 &
trap 'tail -30 shots/emulator.log' ERR
timeout 420 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done'
adb install android/app/build/outputs/apk/debug/app-debug.apk
adb shell cmd device_state print-states
adb logcat -c
adb shell am start -W -n com.p0wder.kittenpile/.MainActivity
sleep 15
shot() { adb exec-out screencap -p > "shots/$1.png" || true; }
shot start
states=$(adb shell cmd device_state print-states | tr -d '\r')
for name in OPENED HALF_OPENED CLOSED OPENED; do
  id=$(echo "$states" | grep -E "name='$name'" | grep -oE "identifier=[0-9]+" | head -1 | cut -d= -f2 || true)
  [ -n "$id" ] || { echo "no state $name"; continue; }
  adb shell cmd device_state state "$id"; sleep 6
  adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; sleep 2
  shot "$name"
done
adb logcat -d | grep -iE "Capacitor|FATAL|chromium" | tail -40 || true
# The same process must survive every fold.
adb shell pidof com.p0wder.kittenpile
if adb logcat -d | grep -q "FATAL EXCEPTION"; then echo "The app crashed"; exit 1; fi
