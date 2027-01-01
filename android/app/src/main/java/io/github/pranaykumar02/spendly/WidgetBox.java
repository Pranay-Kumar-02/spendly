package io.github.pranaykumar02.spendly;

import android.content.Context;
import android.content.SharedPreferences;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * What the widget on the home screen shows, worked out by the app for the next days, and the expenses that were typed
 * there. Both wait on this phone: the app stores the expenses in the account when it opens.
 */
final class WidgetBox {

    private static final int MOST = 200;
    private static final Object LOCK = new Object();

    static Runnable listener; // the open app

    private WidgetBox() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    /** Null while nobody is signed in. */
    static JSONObject data(Context context) {
        try {
            String text = prefs(context).getString("data", null);
            return text == null ? null : new JSONObject(text);
        } catch (JSONException error) {
            return null;
        }
    }

    static void save(Context context, JSONObject data) {
        SharedPreferences.Editor change = prefs(context).edit();
        if (data == null) change.remove("data");
        else change.putString("data", data.toString());
        change.commit();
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

    /** Says whether there was room. The id makes sure that the app stores an expense only once. */
    static boolean add(Context context, String user, BigDecimal amount, String category, String note) {
        synchronized (LOCK) {
            JSONArray list = list(context);
            if (list.length() >= MOST) return false;
            try {
                list.put(
                    new JSONObject()
                        .put("id", UUID.randomUUID().toString())
                        .put("user", user)
                        .put("amount", amount.toPlainString())
                        .put("category", category)
                        .put("description", note)
                        .put("date", LocalDate.now().toString())
                        .put("at", System.currentTimeMillis())
                );
            } catch (JSONException error) {
                return false;
            }
            if (!prefs(context).edit().putString("list", list.toString()).commit()) return false;
        }
        Runnable tell = listener;
        if (tell != null) tell.run();
        return true;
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

    /** What was typed on the widget and is not in the app's own figures yet: on this day, or on the days of its month before. */
    static double waiting(Context context, String user, String day, boolean before) {
        JSONArray list = list(context);
        double sum = 0;
        for (int i = 0; i < list.length(); i++) {
            JSONObject one = list.optJSONObject(i);
            if (one == null || !user.equals(one.optString("user"))) continue;
            String date = one.optString("date");
            if (before ? date.startsWith(day.substring(0, 7)) && date.compareTo(day) < 0 : date.equals(day)) sum += one.optDouble("amount", 0);
        }
        return sum;
    }

    /** ₹1,23,456 or ₹1,23,456.50, as in the app. */
    static String rupees(double value) {
        long paise = Math.round(value * 100);
        NumberFormat format = NumberFormat.getNumberInstance(new Locale("en", "IN"));
        format.setMinimumFractionDigits(paise % 100 == 0 ? 0 : 2);
        format.setMaximumFractionDigits(paise % 100 == 0 ? 0 : 2);
        return (paise < 0 ? "\u2212" : "") + "\u20B9" + format.format(Math.abs(paise) / 100.0);
    }
}
