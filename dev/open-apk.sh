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
# The widget: placed by the phone's own home screen, with an amount, and an expense that is typed there.
app=io.github.pranaykumar02.spendly
inside() {
  "$adb" forward tcp:9222 "localabstract:webview_devtools_remote_$("$adb" shell pidof $app | tr -d '\r')" >/dev/null
  RUN=$1 timeout 30 node -e '
    fetch("http://127.0.0.1:9222/json").then((r) => r.json()).then(([page]) => {
      const line = new WebSocket(page.webSocketDebuggerUrl);
      line.onopen = () => line.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: process.env.RUN, awaitPromise: true, returnByValue: true } }));
      line.onmessage = ({ data }) => { console.log(JSON.stringify(JSON.parse(data).result)); process.exit(0); };
      line.onerror = () => { console.log("no answer"); process.exit(1); };
    });'
}
# Waits for a text on the screen and touches it when the second word is "touch".
find_text() {
  local spot=""
  for _ in $(seq 1 15); do
    "$adb" shell uiautomator dump /sdcard/page.xml >/dev/null 2>&1 || true
    spot=$("$adb" shell cat /sdcard/page.xml 2>/dev/null | sed 's/<node/\n<node/g' | grep -E "(text|content-desc)=\"($1)\"" | grep -oE 'bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | head -1 | grep -oE '[0-9]+' | tr '\n' ' ' || true)
    [ -n "$spot" ] && break
    sleep 2
  done
  [ -n "$spot" ] || { "$adb" exec-out screencap -p >phone-$api-widget.png || true; "$adb" shell cat /sdcard/page.xml | grep -oE '(text|content-desc)="[^"]+"' | sort -u | head -40; "$adb" logcat -d | grep -E "FATAL EXCEPTION|AppWidget|RemoteViews" | tail -20; echo "Not on the screen: $1"; return 1; }
  [ "${2:-}" = touch ] || return 0
  read -r a b c d <<<"$spot"
  "$adb" shell input tap $(((a + c) / 2)) $(((b + d) / 2))
}
day=$("$adb" shell date +%F | tr -d '\r')
inside "Capacitor.nativePromise('Widget', 'show', { data: { user: 'made-up', hidden: false, rtl: false,
  days: [{ day: '$day', budget: true, label: 'Safe to spend today', over: 'Over', value: 1722, left: 31000, daysLeft: 18, note: '{left} left' }],
  kinds: [{ name: 'Food', label: 'Food', icon: '' }, { name: 'Transport', label: 'Transport', icon: '' }],
  texts: { add: 'Add expense', amount: 'Amount', note: 'Note', save: 'Save', cancel: 'Cancel', wrong: 'Wrong', saved: 'Saved', full: 'Full' } } }).then(() => 'shown')"
inside "Capacitor.nativePromise('Widget', 'pin', {}).then((x) => JSON.stringify(x))"
find_text "Add to home screen|Add automatically|ADD AUTOMATICALLY|Add" touch
sleep 2
"$adb" shell input keyevent KEYCODE_HOME
find_text "₹1,722"
find_text "Add expense" touch
find_text "Transport|.*Transport" touch
find_text "Amount" touch
"$adb" shell input text 45.5
"$adb" exec-out screencap -p >phone-$api-quick-add.png || true
find_text "Save|SAVE" touch
find_text "₹1,676.50"
"$adb" exec-out screencap -p >phone-$api-widget.png || true
typed=$("$adb" shell run-as $app cat shared_prefs/widget.xml)
grep -q "45.50" <<<"$typed" && grep -q "Transport" <<<"$typed" || { echo "$typed"; echo "The expense from the widget was not kept"; exit 1; }
echo "The widget shows the amount and keeps an expense that is typed there"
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
# Since Android 15 the phone hides a whole notification from other apps when there is a code in it. Messages puts all
# texts of one sender into one notification, so the code and the payment come from two senders here.
"$adb" emu sms send 56767 "482913 is your OTP for a payment of Rs 77 at SWIGGY"
"$adb" emu sms send 56161 "Rs.340.00 debited from A/c XX1234 to SWIGGY"
caught=""
caught_soon() {
  for _ in $(seq 1 "$2"); do
    sleep 2
    caught=$("$adb" shell run-as $app cat shared_prefs/notices.xml || true)
    grep -qF "$1" <<<"$caught" && return 0
  done
  return 1
}
# Every part may fail or be cut short by head: the message at the end still has to come.
why() {
  echo "$caught"
  "$adb" shell dumpsys notification --noredact >notices.txt || true
  grep -iE "NoticeService|android.text|sensitive" notices.txt | cut -c1-240 | head -30 || true
  grep -A 12 -i "notification listeners" notices.txt | head -30 || true
  "$adb" logcat -d | grep -E "NoticeService|FATAL EXCEPTION|ManagedServices.*spendly" | tail -20 || true
}
caught_soon "Rs.340.00" 15 || { why; echo "The SMS was not caught"; exit 1; }
! grep -q "482913" <<<"$caught" || { echo "A code was kept"; exit 1; }
echo "An SMS from a bank is caught, a code is not"
# Only told, because it is up to Android: the same with both from one sender.
"$adb" emu sms send 56262 "771204 is your OTP for a payment of Rs 88 at ZOMATO"
"$adb" emu sms send 56262 "Rs.560.00 debited from A/c XX1234 to ZOMATO"
if caught_soon "Rs.560.00" 8; then echo "A payment after a code from the same sender is caught"; else echo "Android hides a payment after a code from the same sender"; fi
! grep -q "771204" <<<"$caught" || { echo "A code was kept"; exit 1; }
