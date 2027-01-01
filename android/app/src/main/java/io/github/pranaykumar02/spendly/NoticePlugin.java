package io.github.pranaykumar02.spendly;

import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONException;

/** Hands the payment notifications of this phone to the page. Only the edition "notices" has the service behind it. */
@CapacitorPlugin(name = "Notices")
public class NoticePlugin extends Plugin {

    private ComponentName service() {
        return new ComponentName(getContext(), NoticeService.class);
    }

    @Override
    public void load() {
        NoticeBox.listener = () -> notifyListeners("caught", new JSObject());
    }

    @Override
    protected void handleOnDestroy() {
        NoticeBox.listener = null;
        super.handleOnDestroy();
    }

    @PluginMethod
    public void state(PluginCall call) {
        Context context = getContext();
        boolean available;
        try {
            context.getPackageManager().getServiceInfo(service(), 0);
            available = true;
        } catch (PackageManager.NameNotFoundException error) {
            available = false;
        }
        JSObject answer = new JSObject();
        answer.put("available", available);
        answer.put("allowed", available && NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.getPackageName()));
        answer.put("on", available && NoticeBox.isOn(context));
        call.resolve(answer);
    }

    @PluginMethod
    public void turn(PluginCall call) {
        NoticeBox.turn(getContext(), Boolean.TRUE.equals(call.getBoolean("on", false)));
        call.resolve();
    }

    /** Opens the page of the phone where the person allows it, or takes it back. */
    @PluginMethod
    public void open(PluginCall call) {
        Intent all = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) getActivity().startActivity(all);
            else {
                Intent own = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS);
                own.putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, service().flattenToString());
                try {
                    getActivity().startActivity(own);
                } catch (ActivityNotFoundException error) {
                    getActivity().startActivity(all);
                }
            }
            call.resolve();
        } catch (ActivityNotFoundException error) {
            call.reject("This phone has no such page", "MISSING");
        }
    }

    @PluginMethod
    public void list(PluginCall call) {
        JSObject answer = new JSObject();
        answer.put("items", NoticeBox.list(getContext()));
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
        NoticeBox.remove(getContext(), ids);
        call.resolve();
    }
}
