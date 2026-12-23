package com.finanzasve.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;

public class RatesAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(final Context context, Intent intent) {
        final Context appCtx = context.getApplicationContext();
        final String mode = intent != null ? intent.getStringExtra("mode") : null;
        final PendingResult pending = goAsync();
        final PowerManager pm = (PowerManager) appCtx.getSystemService(Context.POWER_SERVICE);
        final PowerManager.WakeLock wl = pm != null
            ? pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "finanshin:alarm_sync")
            : null;
        if (wl != null) {
            try {
                wl.acquire(8000L);
            } catch (Exception ignored) {}
        }
        Thread t = new Thread(() -> {
            try {
                if ("admin".equals(mode)) {
                    RatesSyncHelper.runAdminCheckSync(appCtx);
                } else {
                    RatesSyncHelper.runBackgroundSync(appCtx, true);
                }
            } catch (Exception ignored) {
            } finally {
                if (wl != null) {
                    try {
                        if (wl.isHeld()) wl.release();
                    } catch (Exception ignored) {}
                }
                try {
                    pending.finish();
                } catch (Exception ignored) {}
            }
        }, "FinanshinRatesAlarm");
        t.setDaemon(true);
        t.start();
    }
}
