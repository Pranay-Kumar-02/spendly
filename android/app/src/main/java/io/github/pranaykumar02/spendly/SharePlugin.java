package io.github.pranaykumar02.spendly;

import android.content.Intent;
import android.os.Environment;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

/** Gives the app a text that the person shared, or selected and sent, from another app. It reads nothing by itself. */
@CapacitorPlugin(name = "Shared")
public class SharePlugin extends Plugin {

    private static final int LONGEST = 4000;

    @Override
    public void load() {
        take(getActivity().getIntent());
        dropPhotos(); // left over when the app was closed in the middle
    }

    /** The camera puts the photo of a bill into a file of this app. It goes as soon as the bill was read. */
    @PluginMethod
    public void forgetPhotos(PluginCall call) {
        dropPhotos();
        call.resolve();
    }

    private void dropPhotos() {
        File folder = getContext().getExternalFilesDir(Environment.DIRECTORY_PICTURES);
        File[] photos = folder == null ? null : folder.listFiles((dir, name) -> name.startsWith("JPEG_") && name.endsWith(".jpg"));
        if (photos != null) for (File photo : photos) photo.delete();
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        take(intent);
    }

    private void take(Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        // Opened again from the list of recent apps: that text was already shown once.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        CharSequence text = null;
        if (Intent.ACTION_SEND.equals(intent.getAction())) text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        else if (Intent.ACTION_PROCESS_TEXT.equals(intent.getAction())) text = intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT);
        if (text == null || text.length() == 0) return;
        intent.setAction(Intent.ACTION_MAIN);
        intent.removeExtra(Intent.EXTRA_TEXT);
        intent.removeExtra(Intent.EXTRA_PROCESS_TEXT);
        JSObject data = new JSObject();
        data.put("text", text.subSequence(0, Math.min(text.length(), LONGEST)).toString());
        notifyListeners("shared", data, true); // kept until the page is ready to listen
    }
}
