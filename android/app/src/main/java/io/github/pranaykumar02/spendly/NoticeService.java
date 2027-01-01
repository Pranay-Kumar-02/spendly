package io.github.pranaykumar02.spendly;

import android.app.Notification;
import android.os.Bundle;
import android.provider.Telephony;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import androidx.core.app.NotificationCompat;

/** Android calls this for each new notification, once the person has allowed it in the phone's own settings. */
public class NoticeService extends NotificationListenerService {

    @Override
    public void onListenerConnected() {
        // What arrived while Android had stopped this service and is still in the status bar
        try {
            for (StatusBarNotification one : getActiveNotifications()) onNotificationPosted(one);
        } catch (RuntimeException error) {
            // Android has already closed the connection again
        }
    }

    @Override
    public void onNotificationPosted(StatusBarNotification posted) {
        if (posted == null || !NoticeBox.isOn(this)) return;
        String app = posted.getPackageName();
        boolean sms = app.equals(Telephony.Sms.getDefaultSmsPackage(this));
        if (!sms && !NoticeBox.isPaymentApp(app)) return;
        Notification notice = posted.getNotification();
        if ((notice.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        Bundle extras = notice.extras;
        String title = text(extras.getCharSequence(Notification.EXTRA_TITLE));
        long since = NoticeBox.since(this);

        NotificationCompat.MessagingStyle talk = NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(notice);
        if (talk != null && !talk.getMessages().isEmpty()) {
            for (NotificationCompat.MessagingStyle.Message message : talk.getMessages()) {
                CharSequence from = message.getPerson() == null ? null : message.getPerson().getName();
                if (message.getTimestamp() >= since) NoticeBox.put(this, app, sms, from == null ? title : text(from), text(message.getText()), message.getTimestamp());
            }
            return;
        }
        long at = notice.when > 0 ? notice.when : posted.getPostTime();
        if (posted.getPostTime() < since) return;
        CharSequence big = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        NoticeBox.put(this, app, sms, title, text(big != null && big.length() > 0 ? big : extras.getCharSequence(Notification.EXTRA_TEXT)), at);
    }

    private static String text(CharSequence value) {
        return value == null ? "" : value.toString().trim();
    }
}
