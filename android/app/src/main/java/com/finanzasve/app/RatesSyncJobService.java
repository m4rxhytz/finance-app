package com.finanzasve.app;

import android.app.job.JobParameters;
import android.app.job.JobService;

public class RatesSyncJobService extends JobService {
    private volatile boolean cancelled = false;

    @Override
    public boolean onStartJob(final JobParameters params) {
        cancelled = false;
        Thread t = new Thread(() -> {
            try {
                RatesSyncHelper.RateSnapshot snap =
                    RatesSyncHelper.fetchAndSaveRates(getApplicationContext());
                if (!cancelled
                    && snap.fetchedLive
                    && RatesSyncHelper.areNotificationsEnabled(getApplicationContext())) {
                    RatesSyncHelper.postRateNotification(getApplicationContext(), snap);
                }
                try {
                    if (!cancelled) {
                        RatesSyncHelper.checkAndNotifyAppUpdate(getApplicationContext());
                    }
                } catch (Exception ignored) {}
            } catch (Exception ignored) {
            } finally {
                jobFinished(params, false);
            }
        }, "FinanceRatesSync");
        t.setDaemon(true);
        t.start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        cancelled = true;
        return true;
    }
}
