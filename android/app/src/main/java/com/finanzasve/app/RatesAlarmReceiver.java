package com.finanzasve.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class RatesAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(final Context context, Intent intent) {
        final Context appCtx = context.getApplicationContext();
        final String mode = intent != null ? intent.getStringExtra("mode") : null;
        final PendingResult pending = goAsync();
        Thread t = new Thread(() -> {
            try {
                if ("admin".equals(mode)) {
                    RatesSyncHelper.runAdminCheckSync(appCtx);
                } else {
                    RatesSyncHelper.runBackgroundSync(appCtx, true);
                }
            } catch (Exception ignored) {
            } finally {
                try {
                    pending.finish();
                } catch (Exception ignored) {}
            }
        }, "FinanceRatesAlarm");
        t.setDaemon(true);
        t.start();
    }
}
