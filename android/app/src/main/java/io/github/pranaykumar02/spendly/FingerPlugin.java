package io.github.pranaykumar02.spendly;

import android.annotation.TargetApi;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Asks the phone to check the fingerprint or face of its owner. The app only gets a yes or a no. */
@CapacitorPlugin(name = "Finger")
public class FingerPlugin extends Plugin {

    @PluginMethod
    public void state(PluginCall call) {
        JSObject answer = new JSObject();
        answer.put("ready", ready());
        call.resolve(answer);
    }

    @PluginMethod
    public void ask(PluginCall call) {
        if (!ready()) {
            answer(call, false);
            return;
        }
        getActivity().runOnUiThread(() -> show(call));
    }

    /** Phones before Android 10 cannot say whether a finger is set up, so they keep to the PIN. */
    private boolean ready() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false;
        BiometricManager manager = getContext().getSystemService(BiometricManager.class);
        if (manager == null) return false;
        int state = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
            ? manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)
            : manager.canAuthenticate();
        return state == BiometricManager.BIOMETRIC_SUCCESS;
    }

    @TargetApi(Build.VERSION_CODES.Q)
    private void show(PluginCall call) {
        try {
            BiometricPrompt.Builder prompt = new BiometricPrompt.Builder(getContext())
                .setTitle(call.getString("title", "Spendly"))
                .setConfirmationRequired(false)
                .setNegativeButton(call.getString("cancel", "PIN"), getContext().getMainExecutor(), (dialog, which) -> answer(call, false));
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) prompt.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK);
            prompt.build().authenticate(new CancellationSignal(), getContext().getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    answer(call, true);
                }

                // A finger that does not fit can be tried again in the same window. This is the end of it.
                @Override
                public void onAuthenticationError(int code, CharSequence text) {
                    answer(call, false);
                }
            });
        } catch (RuntimeException error) {
            answer(call, false);
        }
    }

    private void answer(PluginCall call, boolean ok) {
        JSObject answer = new JSObject();
        answer.put("ok", ok);
        call.resolve(answer);
    }
}
