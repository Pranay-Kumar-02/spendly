package io.github.pranaykumar02.spendly;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONObject;

/** The widget on the home screen: what can be spent today, and a button to write down an expense. */
public class SpendlyWidget extends AppWidgetProvider {

    private static final String NEW_DAY = "io.github.pranaykumar02.spendly.NEW_DAY";
    private static final int ROOM_FOR_NOTE = 84; // dp

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (NEW_DAY.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action)) refresh(context);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        refresh(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        manager.updateAppWidget(id, draw(context, options));
    }

    @Override
    public void onDisabled(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms != null) alarms.cancel(newDay(context));
    }

    static int[] placed(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        return manager == null ? new int[0] : manager.getAppWidgetIds(new ComponentName(context, SpendlyWidget.class));
    }

    static void refresh(Context context) {
        int[] ids = placed(context);
        if (ids.length == 0) return;
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (int id : ids) manager.updateAppWidget(id, draw(context, manager.getAppWidgetOptions(id)));
        // Every day has its own amount. This does not wake the phone: it waits until somebody uses it.
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        long midnight = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        if (alarms != null) alarms.set(AlarmManager.RTC, midnight + 1000, newDay(context));
    }

    private static PendingIntent newDay(Context context) {
        Intent intent = new Intent(context, SpendlyWidget.class).setAction(NEW_DAY);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent open(Context context, Class<?> what, int code) {
        Intent intent = new Intent(context, what).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (what == MainActivity.class) intent.setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        else intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TASK);
        return PendingIntent.getActivity(context, code, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static JSONObject dayOf(JSONObject data, String today) {
        JSONArray days = data.optJSONArray("days");
        for (int i = 0; days != null && i < days.length(); i++) {
            JSONObject one = days.optJSONObject(i);
            if (one != null && today.equals(one.optString("day"))) return one;
        }
        return null; // the app was not opened for a long time
    }

    private static RemoteViews draw(Context context, Bundle options) {
        RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.widget);
        JSONObject data = WidgetBox.data(context);
        String today = LocalDate.now().toString();
        JSONObject day = data == null ? null : dayOf(data, today);
        String label = context.getString(R.string.app_name);
        String amount = context.getString(R.string.widget_start);
        String note = "";
        if (data != null && day != null) {
            double typed = WidgetBox.waiting(context, data.optString("user"), today, false);
            double before = WidgetBox.waiting(context, data.optString("user"), today, true);
            boolean budget = day.optBoolean("budget");
            // Earlier spending makes the share of every day that is left a little smaller.
            double value = day.optDouble("value", 0) + (budget ? -typed - before / Math.max(day.optInt("daysLeft", 1), 1) : typed);
            boolean over = budget && value < 0;
            label = day.optString(over ? "over" : "label");
            amount = data.optBoolean("hidden") ? "\u2022\u2022\u2022\u2022" : WidgetBox.rupees(Math.abs(value));
            if (!data.optBoolean("hidden")) note = day.optString("note").replace("{left}", WidgetBox.rupees(day.optDouble("left", 0) - typed - before));
        }
        boolean high = options != null && options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0) >= ROOM_FOR_NOTE;
        view.setTextViewText(R.id.widget_label, label);
        view.setTextViewText(R.id.widget_amount, amount);
        view.setTextViewText(R.id.widget_note, note);
        view.setViewVisibility(R.id.widget_note, high && !note.isEmpty() ? View.VISIBLE : View.GONE);
        view.setContentDescription(R.id.widget_add, data == null ? context.getString(R.string.widget_start) : context.getString(R.string.widget_add));
        view.setOnClickPendingIntent(android.R.id.background, open(context, MainActivity.class, 1));
        view.setOnClickPendingIntent(R.id.widget_add, data == null ? open(context, MainActivity.class, 1) : open(context, QuickAddActivity.class, 2));
        return view;
    }
}
