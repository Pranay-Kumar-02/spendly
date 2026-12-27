package io.github.pranaykumar02.spendly;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Payment notifications that wait on this phone until the app opens and reads them. Nothing here is sent anywhere. */
final class NoticeBox {

    private static final int MOST = 200;
    private static final int LONGEST = 1000;
    private static final Object LOCK = new Object();

    /** Notifications of every other app are dropped unread, chats included: anybody can write "Rs 500 credited" there. */
    private static final Set<String> APPS = new HashSet<>(
        Arrays.asList(
            "com.google.android.apps.nbu.paisa.user", // Google Pay
            "com.phonepe.app",
            "net.one97.paytm",
            "in.org.npci.upiapp", // BHIM
            "com.dreamplug.androidapp", // CRED
            "com.naviapp",
            "money.super.payments",
            "com.sbi.upi",
            "com.sbi.lotusintouch",
            "com.snapwork.hdfc",
            "com.csam.icici.bank.imobile",
            "com.axis.mobile",
            "com.msf.kbank.mobile", // Kotak
            "com.bankofbaroda.mconnect",
            "com.canarabank.mobility",
            "com.infrasoft.uboi", // Union Bank
            "com.idfcfirstbank.optimus",
            "com.fss.indus" // IndusInd
        )
    );
    private static final Pattern MONEY = Pattern.compile("(?:₹|\\brs\\.?|\\binr\\.?|रु|రూ)\\s*:?\\s*[\\d,]+|\\b(?:debited|credited)\\s+(?:by|for|with)\\s+[\\d,]+", Pattern.CASE_INSENSITIVE);
    private static final Pattern CODE = Pattern.compile("\\botp\\b|one.?time.?(?:password|pin)|verification code|\\bis your .{0,20}(?:code|password)", Pattern.CASE_INSENSITIVE);

    static Runnable listener; // the open app

    private NoticeBox() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("notices", Context.MODE_PRIVATE);
    }

    static boolean isOn(Context context) {
        return prefs(context).getBoolean("on", false);
    }

    /** When it was switched on. Older notifications are left alone. */
    static long since(Context context) {
        return prefs(context).getLong("since", Long.MAX_VALUE);
    }

    static void turn(Context context, boolean on) {
        synchronized (LOCK) {
            SharedPreferences.Editor change = prefs(context).edit().putBoolean("on", on);
            if (on) change.putLong("since", System.currentTimeMillis());
            else change.remove("since").remove("list");
            change.commit();
        }
    }

    static boolean isPaymentApp(String app) {
        return APPS.contains(app);
    }

    static boolean isPayment(String text) {
        return MONEY.matcher(text).find() && !CODE.matcher(text).find();
    }

    static JSONArray list(Context context) {
        synchronized (LOCK) {
            try {
                return new JSONArray(prefs(context).getString("list", "[]"));
            } catch (JSONException error) {
                return new JSONArray();
            }
        }
    }

    static void put(Context context, String app, boolean sms, String title, String text, long at) {
        String all = (title + "\n" + text).trim();
        if (all.length() > LONGEST || !isPayment(all)) return;
        // An app may show the same notification again to update it. It keeps its time and words, and so its id.
        String id = app + "|" + at + "|" + Integer.toHexString(all.hashCode());
        synchronized (LOCK) {
            if (!isOn(context)) return;
            JSONArray old = list(context);
            JSONArray next = new JSONArray();
            try {
                for (int i = Math.max(0, old.length() - MOST + 1); i < old.length(); i++) {
                    JSONObject one = old.getJSONObject(i);
                    if (id.equals(one.getString("id"))) return;
                    next.put(one);
                }
                next.put(new JSONObject().put("id", id).put("app", app).put("sms", sms).put("title", title).put("text", text).put("at", at));
            } catch (JSONException error) {
                return;
            }
            prefs(context).edit().putString("list", next.toString()).commit();
        }
        Runnable tell = listener;
        if (tell != null) tell.run();
    }

    static void remove(Context context, Set<String> ids) {
        synchronized (LOCK) {
            JSONArray old = list(context);
            JSONArray next = new JSONArray();
            for (int i = 0; i < old.length(); i++) {
                JSONObject one = old.optJSONObject(i);
                if (one != null && !ids.contains(one.optString("id"))) next.put(one);
            }
            prefs(context).edit().putString("list", next.toString()).commit();
        }
    }
}
