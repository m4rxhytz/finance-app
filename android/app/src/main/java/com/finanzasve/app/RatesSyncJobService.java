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
                if (!cancelled) {
                    if (params != null && params.getJobId() == RatesSyncHelper.ADMIN_JOB_ID) {
                        RatesSyncHelper.runAdminCheckSync(getApplicationContext());
                    } else {
                        RatesSyncHelper.runBackgroundSync(getApplicationContext(), true);
                    }
                }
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
