package io.github.pranaykumar02.spendly;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONException;

/** Tells the widget what to show, and gives the page the expenses that were typed there. */
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {

    @Override
    public void load() {
        WidgetBox.listener = () -> notifyListeners("added", new JSObject());
    }

    @Override
    protected void handleOnDestroy() {
        WidgetBox.listener = null;
        super.handleOnDestroy();
    }

    /** Whether one is on the home screen, and whether this phone can put one there when asked. */
    @PluginMethod
    public void state(PluginCall call) {
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        JSObject answer = new JSObject();
        answer.put("placed", SpendlyWidget.placed(getContext()).length > 0);
        answer.put("can", manager != null && manager.isRequestPinAppWidgetSupported());
        call.resolve(answer);
    }

    @PluginMethod
    public void pin(PluginCall call) {
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        JSObject answer = new JSObject();
        answer.put("asked", manager != null && manager.requestPinAppWidget(new ComponentName(getContext(), SpendlyWidget.class), null, null));
        call.resolve(answer);
    }

    /** Without data the widget is empty again: nobody is signed in. */
    @PluginMethod
    public void show(PluginCall call) {
        WidgetBox.save(getContext(), call.getObject("data"));
        SpendlyWidget.refresh(getContext());
        call.resolve();
    }

    @PluginMethod
    public void list(PluginCall call) {
        JSObject answer = new JSObject();
        answer.put("items", WidgetBox.list(getContext()));
        call.resolve(answer);
    }

    /** The page has stored these for good. */
    @PluginMethod
    public void done(PluginCall call) {
        Set<String> ids = new HashSet<>();
        try {
            JSArray given = call.getArray("ids", new JSArray());
            for (int i = 0; i < given.length(); i++) ids.add(given.getString(i));
        } catch (JSONException error) {
            call.reject("The ids could not be read");
            return;
        }
        WidgetBox.remove(getContext(), ids);
        SpendlyWidget.refresh(getContext());
        call.resolve();
    }
}
