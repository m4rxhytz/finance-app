package com.finanzasve.app;

import android.content.Context;
import android.os.PowerManager;
import androidx.annotation.NonNull;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

public class FinanceFirebaseMessagingService extends FirebaseMessagingService {

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        RatesSyncHelper.syncFcmTopics(getApplicationContext());
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);
        Context appCtx = getApplicationContext();
        PowerManager pm = (PowerManager) appCtx.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wl = pm != null
            ? pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "finanshin:fcm_push")
            : null;
        if (wl != null) {
            try {
                wl.acquire(8000L);
            } catch (Exception ignored) {}
        }
        try {
            handleMessage(appCtx, remoteMessage);
        } finally {
            if (wl != null) {
                try {
                    if (wl.isHeld()) wl.release();
                } catch (Exception ignored) {}
            }
        }
    }

    private void handleMessage(Context appCtx, RemoteMessage remoteMessage) {
        Map<String, String> data = remoteMessage.getData();

        String type = data != null ? data.get("type") : null;
        if ("rates".equalsIgnoreCase(type)) {
            double bcvUsd = parseDoubleSafe(data.get("bcvUsd"));
            double bcvEur = parseDoubleSafe(data.get("bcvEur"));
            double usdtBinance = parseDoubleSafe(data.get("usdtBinance"));
            String updatedAt = data.get("updatedAt");
            if (bcvUsd > 0 || bcvEur > 0 || usdtBinance > 0) {
                RatesSyncHelper.postPushedRatesNotification(appCtx, bcvUsd, bcvEur, usdtBinance, updatedAt);
            } else {
                RatesSyncHelper.RateSnapshot snap = RatesSyncHelper.fetchAndSaveRates(appCtx);
                RatesSyncHelper.postRateNotification(appCtx, snap);
            }
            return;
        }

        if ("update".equalsIgnoreCase(type)) {
            String version = data.get("version");
            String title = data.get("title");
            RatesSyncHelper.postUpdateNotificationIfNew(appCtx, version, title);
            return;
        }

        String id = data != null ? data.get("id") : null;
        if (id == null || id.trim().isEmpty()) {
            id = remoteMessage.getMessageId();
        }
        if (id == null || id.trim().isEmpty()) {
            id = "fcm-" + System.currentTimeMillis();
        }

        String title = data != null ? data.get("title") : null;
        String body = data != null ? data.get("body") : null;
        if ((title == null || title.trim().isEmpty()) && remoteMessage.getNotification() != null) {
            title = remoteMessage.getNotification().getTitle();
        }
        if ((body == null || body.trim().isEmpty()) && remoteMessage.getNotification() != null) {
            body = remoteMessage.getNotification().getBody();
        }

        if (title != null && !title.trim().isEmpty() && body != null && !body.trim().isEmpty()) {
            RatesSyncHelper.postAdminNotificationIfNew(appCtx, id, title, body, false);
        }
    }

    private static double parseDoubleSafe(String raw) {
        if (raw == null || raw.trim().isEmpty()) return 0;
        try {
            return Double.parseDouble(raw.trim());
        } catch (Exception ignored) {
            return 0;
        }
    }
}
