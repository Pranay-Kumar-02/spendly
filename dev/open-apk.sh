#!/usr/bin/env bash
# Starts the APKs from the folder out, first the test version, then the release version, on a virtual phone and fails if it crashes or the right page does not appear:
# the sign-in page, or on a phone with an old browser part the page that asks to update it.
# Made for GitHub's Linux machines, which have the Android tools. Usage: open-apk.sh <android version>
set -euo pipefail
api=$1
sdk=$ANDROID_HOME
# One folder for the virtual phone: the tool that makes it and the one that starts it look in different places here.
export ANDROID_AVD_HOME=$HOME/.android/avd
mkdir -p "$ANDROID_AVD_HOME"
image="system-images;android-$api;google_apis;x86_64"
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm.rules >/dev/null
sudo udevadm control --reload-rules && sudo udevadm trigger --name-match=kvm
"$sdk/cmdline-tools/latest/bin/sdkmanager" --install emulator platform-tools "$image" >/dev/null
echo no | "$sdk/cmdline-tools/latest/bin/avdmanager" create avd -n phone -k "$image" -d pixel_5 --force >/dev/null
"$sdk/emulator/emulator" -avd phone -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect >emulator.log 2>&1 &
phone=$!
trap 'kill $phone 2>/dev/null || true' EXIT
adb=$sdk/platform-tools/adb
started=""
for _ in $(seq 1 120); do
  kill -0 $phone 2>/dev/null || break
  started=$(timeout 10 "$adb" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)
  [ "$started" = 1 ] && break
  sleep 2
done
[ "$started" = 1 ] || { tail -40 emulator.log; echo "The virtual phone did not start"; exit 1; }
echo "Android $("$adb" shell getprop ro.build.version.release) is running"
"$adb" install -r out/test.apk
"$adb" logcat -c || true
"$adb" shell am start -W -n io.github.pranaykumar02.spendly/.MainActivity
version=$("$adb" shell dumpsys package com.google.android.webview com.android.chrome | grep -m1 versionName | tr -dc "0-9." || true)
echo "Browser part: $version"
wanted="Forgot your password"
[ "${version%%.*}" -ge 111 ] || wanted="Update your phone"
page=""
look() {
  page=""
  for _ in $(seq 1 20); do
    sleep 3
    "$adb" shell uiautomator dump /sdcard/page.xml >/dev/null 2>&1 || true
    page=$("$adb" shell cat /sdcard/page.xml 2>/dev/null | grep -oE '(text|content-desc)="[^"]+"' | sort -u || true)
    grep -q "$wanted" <<<"$page" && return 0
  done
  return 0
}
look
echo "On the screen:"; echo "$page"
"$adb" exec-out screencap -p >phone-$api.png || true
"$adb" logcat -d | grep -E "FATAL EXCEPTION|Capacitor/Console.*E|Uncaught" | head -20 || true
"$adb" shell pidof io.github.pranaykumar02.spendly >/dev/null || { "$adb" logcat -d | grep -A 25 "FATAL EXCEPTION"; echo "The app has closed"; exit 1; }
grep -q "$wanted" <<<"$page" || { "$adb" logcat -d | tail -60; echo "Not found on the screen: $wanted"; exit 1; }
echo "The app opens"
# The release version is what people get. It has another signature, so the test version has to go first.
release() {
  "$adb" uninstall io.github.pranaykumar02.spendly
  "$adb" install out/spendly.apk
  "$adb" logcat -c || true
  "$adb" shell am start -W -n io.github.pranaykumar02.spendly/.MainActivity
  look
  "$adb" exec-out screencap -p >phone-$api-release.png || true
  grep -q "$wanted" <<<"$page" || { "$adb" logcat -d | tail -60; echo "The release version does not show: $wanted"; exit 1; }
  ! "$adb" shell dumpsys package io.github.pranaykumar02.spendly | grep -q NoticeService || { echo "The version for everybody must not ask for notifications, Google Play Protect would block it"; exit 1; }
  echo "The release version opens, $("$adb" shell dumpsys package io.github.pranaykumar02.spendly | grep -m1 -o 'versionName=[0-9.]*')"
}
# The way a message app hands over a text: once while Spendly is closed, once while it is open. The app must stay open.
[ "$wanted" = "Forgot your password" ] || { release; exit 0; }
share() { "$adb" shell "am start -W -n io.github.pranaykumar02.spendly/.MainActivity -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'Rs.340.00 debited from A/c XX1234 to SWIGGY'" >/dev/null; sleep 8; }
"$adb" shell cmd package query-activities -a android.intent.action.SEND -t text/plain | grep -q spendly || { echo "Spendly is not in the share menu"; exit 1; }
"$adb" shell am force-stop io.github.pranaykumar02.spendly
share
share
"$adb" shell pidof io.github.pranaykumar02.spendly >/dev/null || { "$adb" logcat -d | grep -A 25 "FATAL EXCEPTION"; echo "The app closed after a share"; exit 1; }
echo "A shared text does not close the app"
# The background "Automatic" follows the phone, so the page inside the app has to see its light or dark setting.
sees() {
  "$adb" shell cmd uimode night "$1" >/dev/null
  "$adb" shell am force-stop io.github.pranaykumar02.spendly
  "$adb" shell am start -W -n io.github.pranaykumar02.spendly/.MainActivity >/dev/null
  sleep 8
  "$adb" forward tcp:9222 "localabstract:webview_devtools_remote_$("$adb" shell pidof io.github.pranaykumar02.spendly | tr -d '\r')" >/dev/null
  timeout 30 node -e '
    fetch("http://127.0.0.1:9222/json").then((r) => r.json()).then(([page]) => {
      const line = new WebSocket(page.webSocketDebuggerUrl);
      line.onopen = () => line.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: "matchMedia(\"(prefers-color-scheme: light)\").matches ? \"light\" : \"dark\"" } }));
      line.onmessage = ({ data }) => { console.log(JSON.parse(data).result.result.value); process.exit(0); };
      line.onerror = () => { console.log("no answer"); process.exit(1); };
    });'
}
[ "$(sees no)" = light ] || { echo "The page does not see that the phone is light"; exit 1; }
[ "$(sees yes)" = dark ] || { echo "The page does not see that the phone is dark"; exit 1; }
echo "The page sees whether the phone is light or dark"
release
# The edition that reads payment notifications: an SMS from a bank has to be caught, and a code left alone.
app=io.github.pranaykumar02.spendly
"$adb" uninstall $app
"$adb" install out/test-notices.apk
"$adb" shell am start -W -n $app/.MainActivity >/dev/null
sleep 5
"$adb" shell am force-stop $app
echo '<map><boolean name="on" value="true" /><long name="since" value="0" /></map>' | "$adb" shell "run-as $app sh -c 'mkdir -p shared_prefs && cat > shared_prefs/notices.xml'"
"$adb" shell cmd notification allow_listener $app/$app.NoticeService
sleep 3
"$adb" emu sms send 56161 "482913 is your OTP for a payment of Rs 77 at SWIGGY"
"$adb" emu sms send 56161 "Rs.340.00 debited from A/c XX1234 to SWIGGY"
caught=""
for _ in $(seq 1 15); do
  sleep 2
  caught=$("$adb" shell run-as $app cat shared_prefs/notices.xml || true)
  grep -q "Rs.340.00" <<<"$caught" && break
done
grep -q "Rs.340.00" <<<"$caught" || { echo "$caught"; "$adb" shell dumpsys notification --noredact | grep -iE "NoticeService|messaging|android.text" | head -20; "$adb" shell dumpsys notification | grep -A 12 -i "notification listeners" | head -30; "$adb" logcat -d | grep -E "NoticeService|FATAL EXCEPTION|ManagedServices.*spendly" | tail -20; echo "The SMS was not caught"; exit 1; }
! grep -q "482913" <<<"$caught" || { echo "A code was kept"; exit 1; }
echo "An SMS from a bank is caught, a code is not"
