package com.finanzasve.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

public final class RatesSyncHelper {
    public static final String PREFS_NAME = "finance_rates_prefs";
    public static final String KEY_NOTIF_ENABLED = "notificationsEnabled";
    public static final String KEY_NOTIF_ASKED = "notif_perm_asked";
    public static final String CHANNEL_ID = "finanshin_rates_v2";
    public static final String UPDATE_CHANNEL_ID = "finanshin_updates_v2";
    public static final String ADMIN_CHANNEL_ID = "finanshin_admin_v2";
    public static final String KEY_LAST_NOTIFIED_UPDATE = "last_notified_update_version";
    public static final String KEY_LAST_NOTIFIED_ANNOUNCEMENT = "last_notified_announcement_id";
    public static final String KEY_NOTIFIED_ADMIN_IDS = "notified_admin_push_ids";
    public static final String KEY_USER_FCM_TOPIC = "user_fcm_topic";
    public static final String KEY_NEXT_RATES_ALARM_MS = "next_rates_alarm_ms";
    public static final String KEY_FCM_TOPICS_OK = "fcm_topics_ok";
    public static final String KEY_LAST_SCAN_REMINDER_MS = "last_scan_reminder_ms";
    public static final int NOTIFICATION_ID = 3001;
    public static final int UPDATE_NOTIFICATION_ID = 3002;
    public static final int ANNOUNCEMENT_NOTIFICATION_ID = 3003;
    public static final int BANK_SCAN_NOTIFICATION_ID = 3005;
    public static final int ADMIN_PUSH_NOTIFICATION_ID_BASE = 3100;
    public static final int JOB_ID = 3001;
    public static final int ADMIN_JOB_ID = 3004;
    public static final int ALARM_REQUEST_CODE = 3001;
    public static final int ADMIN_ALARM_REQUEST_CODE = 3004;
    public static final String KEY_LAST_BG_SYNC_MS = "last_bg_sync_ms";
    private static final long INTERVAL_MS = 6L * 60L * 60L * 1000L;
    private static final long ADMIN_INTERVAL_MS = 15L * 60L * 1000L;
    private static final long MIN_BG_GAP_MS = 30L * 60L * 1000L;
    private static final long MAX_ADMIN_NOTIF_AGE_MS = 7L * 24L * 60L * 60L * 1000L;
    private static final int FINANCE_ACCENT_COLOR = 0xFF52A675;
    private static final String GITHUB_LATEST_RELEASE_URL =
        "https://api.github.com/repos/m4rxhytz/finance-app/releases/latest";

    public static class RateSnapshot {
        public double bcvUsd;
        public double bcvEur;
        public double usdtBinance;
        public double usdtBybit;
        public double paralelo;
        public double brechaPct;
        public String updatedAt;
        public boolean fetchedLive;
    }

    private RatesSyncHelper() {}

    public static void scheduleNextAlarm(Context ctx) {
        try {
            Context appCtx = ctx.getApplicationContext();
            android.app.AlarmManager am =
                (android.app.AlarmManager) appCtx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(appCtx, RatesAlarmReceiver.class);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getBroadcast(appCtx, ALARM_REQUEST_CODE, intent, flags);
            long triggerAt = System.currentTimeMillis() + INTERVAL_MS;
            appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putLong(KEY_NEXT_RATES_ALARM_MS, triggerAt)
                .apply();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(android.app.AlarmManager.RTC_WAKEUP, triggerAt, pi);
            } else {
                am.set(android.app.AlarmManager.RTC_WAKEUP, triggerAt, pi);
            }
        } catch (Exception e) {
            android.util.Log.w("RatesSyncHelper", "Failed to schedule alarm", e);
        }
    }

    public static void runBackgroundSync(Context ctx, boolean respectDebounce) {
        Context appCtx = ctx.getApplicationContext();
        // Always re-arm the 6-hour AlarmManager chain so it never stops
        scheduleNextAlarm(appCtx);

        SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        if (respectDebounce) {
            long lastMs = prefs.getLong(KEY_LAST_BG_SYNC_MS, 0L);
            if (lastMs > 0L && (now - lastMs) < MIN_BG_GAP_MS) {
                return;
            }
        }
        prefs.edit().putLong(KEY_LAST_BG_SYNC_MS, now).apply();

        try {
            RateSnapshot snap = fetchAndSaveRates(appCtx);
            if (snap.fetchedLive && areNotificationsEnabled(appCtx)) {
                // Strictly EUR, USD, USDT only — never cryptocurrencies
                postRateNotification(appCtx, snap);
            }
        } catch (Exception ignored) {}

        try {
            checkAndNotifyAppUpdate(appCtx);
        } catch (Exception ignored) {}

        try {
            checkAndNotifyAdminAnnouncement(appCtx);
        } catch (Exception ignored) {}

        try {
            checkAndNotifyAdminPush(appCtx);
        } catch (Exception ignored) {}
    }

    public static void scheduleNextAdminAlarm(Context ctx) {
        try {
            Context appCtx = ctx.getApplicationContext();
            android.app.AlarmManager am =
                (android.app.AlarmManager) appCtx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(appCtx, RatesAlarmReceiver.class);
            intent.putExtra("mode", "admin");
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getBroadcast(appCtx, ADMIN_ALARM_REQUEST_CODE, intent, flags);
            long triggerAt = System.currentTimeMillis() + ADMIN_INTERVAL_MS;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(android.app.AlarmManager.RTC_WAKEUP, triggerAt, pi);
            } else {
                am.set(android.app.AlarmManager.RTC_WAKEUP, triggerAt, pi);
            }
        } catch (Exception e) {
            android.util.Log.w("RatesSyncHelper", "Failed to schedule admin alarm", e);
        }
    }

    public static void runAdminCheckSync(Context ctx) {
        Context appCtx = ctx.getApplicationContext();
        // Always re-arm the 15-min admin/updates alarm without touching 6h rates schedule
        scheduleNextAdminAlarm(appCtx);
        try {
            checkAndNotifyAdminPush(appCtx);
        } catch (Exception ignored) {}
        try {
            checkAndNotifyAdminAnnouncement(appCtx);
        } catch (Exception ignored) {}
        try {
            checkAndNotifyAppUpdate(appCtx);
        } catch (Exception ignored) {}
    }

    public static void schedulePeriodic(Context ctx) {
        Context appCtx = ctx.getApplicationContext();
        SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        long nextAlarm = prefs.getLong(KEY_NEXT_RATES_ALARM_MS, 0L);
        if (nextAlarm <= now || (nextAlarm - now) > (INTERVAL_MS + 60_000L)) {
            scheduleNextAlarm(appCtx);
        }
        scheduleNextAdminAlarm(appCtx);
        try {
            JobScheduler scheduler = (JobScheduler) appCtx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (scheduler == null) return;

            boolean hasRatesJob = false;
            boolean hasAdminJob = false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                hasRatesJob = scheduler.getPendingJob(JOB_ID) != null;
                hasAdminJob = scheduler.getPendingJob(ADMIN_JOB_ID) != null;
            }

            ComponentName serviceComponent = new ComponentName(appCtx, RatesSyncJobService.class);
            // Do NOT call setPersisted(true) or setRequiredNetworkType(...)
            // (ACCESS_NETWORK_STATE not needed). BootAndUpdateReceiver re-arms on reboot.
            if (!hasRatesJob) {
                JobInfo jobInfo = new JobInfo.Builder(JOB_ID, serviceComponent)
                    .setPeriodic(INTERVAL_MS)
                    .build();
                int result = scheduler.schedule(jobInfo);
                if (result != JobScheduler.RESULT_SUCCESS) {
                    android.util.Log.w("RatesSyncHelper", "JobScheduler.schedule(rates) returned " + result);
                }
            }
            if (!hasAdminJob) {
                JobInfo adminJobInfo = new JobInfo.Builder(ADMIN_JOB_ID, serviceComponent)
                    .setPeriodic(ADMIN_INTERVAL_MS)
                    .build();
                int adminResult = scheduler.schedule(adminJobInfo);
                if (adminResult != JobScheduler.RESULT_SUCCESS) {
                    android.util.Log.w("RatesSyncHelper", "JobScheduler.schedule(admin) returned " + adminResult);
                }
            }
        } catch (Exception e) {
            android.util.Log.w("RatesSyncHelper", "Failed to schedule periodic sync", e);
        }
        syncFcmTopics(appCtx);
    }

    public static void syncFcmTopics(Context ctx) {
        try {
            Context appCtx = ctx.getApplicationContext();
            boolean enabled = areNotificationsEnabled(appCtx);
            com.google.firebase.messaging.FirebaseMessaging fm =
                com.google.firebase.messaging.FirebaseMessaging.getInstance();
            SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String userTopic = prefs.getString(KEY_USER_FCM_TOPIC, "");
            if (enabled) {
                fm.subscribeToTopic("finance_all")
                    .addOnSuccessListener(v -> prefs.edit().putBoolean(KEY_FCM_TOPICS_OK, true).apply())
                    .addOnFailureListener(e -> prefs.edit().putBoolean(KEY_FCM_TOPICS_OK, false).apply());
                fm.subscribeToTopic("finance_rates");
                if (userTopic != null && !userTopic.isEmpty()) {
                    fm.subscribeToTopic(userTopic);
                }
            } else {
                prefs.edit().putBoolean(KEY_FCM_TOPICS_OK, false).apply();
                fm.unsubscribeFromTopic("finance_all");
                fm.unsubscribeFromTopic("finance_rates");
                if (userTopic != null && !userTopic.isEmpty()) {
                    fm.unsubscribeFromTopic(userTopic);
                }
            }
        } catch (Exception ignored) {
            // Safe fallback if Play Services unavailable
        }
    }

    public static void ensureFcmTopicsSubscribed(Context ctx) {
        try {
            Context appCtx = ctx.getApplicationContext();
            if (!areNotificationsEnabled(appCtx)) return;
            SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            if (!prefs.getBoolean(KEY_FCM_TOPICS_OK, false)) {
                syncFcmTopics(appCtx);
            }
        } catch (Exception ignored) {}
    }

    public static void syncUserFcmTopic(Context ctx, String userId) {
        try {
            Context appCtx = ctx.getApplicationContext();
            String cleanId = userId == null ? "" : userId.trim().toLowerCase(Locale.US);
            if (!cleanId.matches("^[a-f0-9-]{36}$")) {
                cleanId = "";
            }
            String nextTopic = cleanId.isEmpty() ? "" : ("finance_u_" + cleanId);
            SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String prevTopic = prefs.getString(KEY_USER_FCM_TOPIC, "");
            if (prevTopic == null) prevTopic = "";

            com.google.firebase.messaging.FirebaseMessaging fm =
                com.google.firebase.messaging.FirebaseMessaging.getInstance();
            if (!prevTopic.isEmpty() && !prevTopic.equals(nextTopic)) {
                fm.unsubscribeFromTopic(prevTopic);
            }
            if (!nextTopic.isEmpty() && areNotificationsEnabled(appCtx)) {
                fm.subscribeToTopic(nextTopic);
            }
            if (!prevTopic.equals(nextTopic)) {
                prefs.edit().putString(KEY_USER_FCM_TOPIC, nextTopic).apply();
            }
        } catch (Exception ignored) {
            // Safe fallback if Play Services unavailable
        }
    }

    public static boolean postPushedRatesNotification(
        Context ctx,
        double bcvUsd,
        double bcvEur,
        double usdtBinance,
        String updatedAt
    ) {
        try {
            Context appCtx = ctx.getApplicationContext();
            RateSnapshot prev = getSavedSnapshot(appCtx);
            RateSnapshot next = new RateSnapshot();
            next.bcvUsd = bcvUsd > 0 ? bcvUsd : prev.bcvUsd;
            next.bcvEur = bcvEur > 0 ? bcvEur : prev.bcvEur;
            next.usdtBinance = usdtBinance > 0 ? usdtBinance : prev.usdtBinance;
            next.usdtBybit = prev.usdtBybit > 0 ? prev.usdtBybit : next.usdtBinance;
            next.paralelo = prev.paralelo > 0 ? prev.paralelo : next.usdtBinance;
            next.brechaPct = (next.bcvUsd > 0 && next.usdtBinance > 0)
                ? ((next.usdtBinance - next.bcvUsd) / next.bcvUsd) * 100.0
                : prev.brechaPct;
            next.updatedAt = (updatedAt != null && !updatedAt.trim().isEmpty())
                ? updatedAt.trim()
                : nowIsoUtc();
            next.fetchedLive = true;

            SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit()
                .putString("bcvUsd", String.valueOf(next.bcvUsd))
                .putString("bcvEur", String.valueOf(next.bcvEur))
                .putString("usdtBinance", String.valueOf(next.usdtBinance))
                .putString("usdtBybit", String.valueOf(next.usdtBybit))
                .putString("paralelo", String.valueOf(next.paralelo))
                .putString("brechaPct", String.valueOf(next.brechaPct))
                .putString("updatedAt", next.updatedAt)
                .apply();

            return postRateNotification(appCtx, next);
        } catch (Exception ignored) {
            return false;
        }
    }

    public static void setNotificationsEnabled(Context ctx, boolean enabled) {
        ctx.getApplicationContext()
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_NOTIF_ENABLED, enabled)
            .apply();
        syncFcmTopics(ctx);
    }

    public static boolean areNotificationsEnabled(Context ctx) {
        return ctx.getApplicationContext()
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean(KEY_NOTIF_ENABLED, true);
    }

    private static String httpGet(String urlStr) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("User-Agent", "FinanceApp/7.0");
            if (conn.getResponseCode() < 200 || conn.getResponseCode() >= 300) {
                return null;
            }
            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(
                new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8)
            )) {
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(line);
                }
            }
            return sb.toString();
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String nowIsoUtc() {
        SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
        return sdf.format(new Date());
    }

    private static double readDouble(SharedPreferences prefs, String key, double def) {
        try {
            return Double.parseDouble(prefs.getString(key, String.valueOf(def)));
        } catch (Exception e) {
            return def;
        }
    }

    public static RateSnapshot getSavedSnapshot(Context ctx) {
        SharedPreferences prefs = ctx.getApplicationContext()
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        RateSnapshot snap = new RateSnapshot();
        snap.bcvUsd = readDouble(prefs, "bcvUsd", 0);
        snap.bcvEur = readDouble(prefs, "bcvEur", 0);
        snap.usdtBinance = readDouble(prefs, "usdtBinance", 0);
        snap.usdtBybit = readDouble(prefs, "usdtBybit", 0);
        snap.paralelo = readDouble(prefs, "paralelo", 0);
        snap.brechaPct = readDouble(prefs, "brechaPct", 0);
        snap.updatedAt = prefs.getString("updatedAt", "");
        snap.fetchedLive = false;
        return snap;
    }

    public static RateSnapshot fetchAndSaveRates(Context ctx) {
        RateSnapshot prev = getSavedSnapshot(ctx);
        double bcvUsd = 0;
        double bcvEur = 0;
        double usdtBinance = 0;
        double usdtBybit = 0;
        double paralelo = 0;
        double brechaPct = 0;
        boolean anyLive = false;

        // 1. DolarAPI dolares (USD BCV + Paralelo)
        String dolaresJson = httpGet("https://ve.dolarapi.com/v1/dolares");
        if (dolaresJson != null) {
            try {
                JSONArray arr = new JSONArray(dolaresJson);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject obj = arr.optJSONObject(i);
                    if (obj == null) continue;
                    String fuente = obj.optString("fuente", "");
                    double prom = obj.optDouble("promedio", 0);
                    if (prom > 0) {
                        if ("oficial".equalsIgnoreCase(fuente)) {
                            bcvUsd = prom;
                            anyLive = true;
                        } else if ("paralelo".equalsIgnoreCase(fuente)) {
                            paralelo = prom;
                            anyLive = true;
                        }
                    }
                }
            } catch (Exception ignored) {}
        }

        // 2. DolarAPI euros oficial (with /v1/euros fallback)
        String euroJson = httpGet("https://ve.dolarapi.com/v1/euros/oficial");
        if (euroJson != null) {
            try {
                JSONObject obj = new JSONObject(euroJson);
                double prom = obj.optDouble("promedio", 0);
                if (prom > 0) {
                    bcvEur = prom;
                    anyLive = true;
                }
            } catch (Exception ignored) {}
        }
        if (bcvEur <= 0) {
            String eurosListJson = httpGet("https://ve.dolarapi.com/v1/euros");
            if (eurosListJson != null) {
                try {
                    JSONArray arr = new JSONArray(eurosListJson);
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject obj = arr.optJSONObject(i);
                        if (obj == null) continue;
                        if ("oficial".equalsIgnoreCase(obj.optString("fuente", ""))) {
                            double prom = obj.optDouble("promedio", 0);
                            if (prom > 0) {
                                bcvEur = prom;
                                anyLive = true;
                            }
                            break;
                        }
                    }
                } catch (Exception ignored) {}
            }
        }

        // 3. USDT.com.ve (Binance, Bybit, BCV fallback, brecha)
        String usdtJson = httpGet("https://www.usdt.com.ve/api/v1/rates/current");
        if (usdtJson != null) {
            try {
                JSONObject root = new JSONObject(usdtJson);
                JSONObject data = root.optJSONObject("data");
                if (data != null) {
                    JSONObject binance = data.optJSONObject("binance");
                    if (binance != null && binance.optDouble("buy_rate", 0) > 0) {
                        usdtBinance = binance.optDouble("buy_rate", 0);
                        anyLive = true;
                    }
                    JSONObject bybit = data.optJSONObject("bybit");
                    if (bybit != null && bybit.optDouble("buy_rate", 0) > 0) {
                        usdtBybit = bybit.optDouble("buy_rate", 0);
                        anyLive = true;
                    }
                    JSONObject bcv = data.optJSONObject("bcv");
                    if (bcvUsd <= 0 && bcv != null && bcv.optDouble("rate", 0) > 0) {
                        bcvUsd = bcv.optDouble("rate", 0);
                        anyLive = true;
                    }
                    if (data.has("brecha_pct") && !data.isNull("brecha_pct")) {
                        brechaPct = data.optDouble("brecha_pct", 0);
                    }
                }
            } catch (Exception ignored) {}
        }

        // Preserve last known value for any rate that could not be refreshed
        RateSnapshot out = new RateSnapshot();
        out.bcvUsd = bcvUsd > 0 ? bcvUsd : prev.bcvUsd;
        out.bcvEur = bcvEur > 0 ? bcvEur : prev.bcvEur;
        out.usdtBinance = usdtBinance > 0 ? usdtBinance : (paralelo > 0 ? paralelo : prev.usdtBinance);
        out.usdtBybit = usdtBybit > 0 ? usdtBybit : (prev.usdtBybit > 0 ? prev.usdtBybit : out.usdtBinance);
        out.paralelo = paralelo > 0 ? paralelo : (prev.paralelo > 0 ? prev.paralelo : out.usdtBinance);
        if (brechaPct > 0) {
            out.brechaPct = brechaPct;
        } else if (out.bcvUsd > 0 && out.usdtBinance > 0) {
            out.brechaPct = ((out.usdtBinance - out.bcvUsd) / out.bcvUsd) * 100.0;
        } else {
            out.brechaPct = prev.brechaPct;
        }
        out.updatedAt = anyLive ? nowIsoUtc() : prev.updatedAt;
        out.fetchedLive = anyLive;

        if (anyLive) {
            ctx.getApplicationContext()
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString("bcvUsd", String.valueOf(out.bcvUsd))
                .putString("bcvEur", String.valueOf(out.bcvEur))
                .putString("usdtBinance", String.valueOf(out.usdtBinance))
                .putString("usdtBybit", String.valueOf(out.usdtBybit))
                .putString("paralelo", String.valueOf(out.paralelo))
                .putString("brechaPct", String.valueOf(out.brechaPct))
                .putString("updatedAt", out.updatedAt)
                .apply();
        }
        return out;
    }

    private static String formatVe(double val) {
        if (val <= 0 || Double.isNaN(val) || Double.isInfinite(val)) return "—";
        DecimalFormatSymbols sym = new DecimalFormatSymbols(Locale.US);
        sym.setGroupingSeparator('.');
        sym.setDecimalSeparator(',');
        DecimalFormat df = new DecimalFormat("#,##0.00", sym);
        return "Bs. " + df.format(val);
    }

    private static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = ctx.getSystemService(NotificationManager.class);
            if (nm == null) return;
            NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
            if (existing == null) {
                NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "Tasa Actualizada",
                    NotificationManager.IMPORTANCE_HIGH
                );
                ch.setDescription("Aviso cada 6 horas con USD (BCV), USDT y EUR actualizados.");
                ch.enableVibration(true);
                nm.createNotificationChannel(ch);
            }
        }
    }

    public static boolean postRateNotification(Context ctx, RateSnapshot snap) {
        if (!areNotificationsEnabled(ctx)) return false;
        if (snap == null || (snap.bcvUsd <= 0 && snap.bcvEur <= 0 && snap.usdtBinance <= 0)) {
            return false;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
        }

        ensureChannel(ctx);

        String usdLine = "USD (BCV): " + formatVe(snap.bcvUsd);
        String usdtLine = "USDT: " + formatVe(snap.usdtBinance);
        String eurLine = "EUR: " + formatVe(snap.bcvEur);
        String summaryBody = "USD: " + formatVe(snap.bcvUsd)
            + " · USDT: " + formatVe(snap.usdtBinance)
            + " · EUR: " + formatVe(snap.bcvEur);

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, openIntent, piFlags);

        android.widget.RemoteViews collapsedView = new android.widget.RemoteViews(
            ctx.getPackageName(),
            R.layout.notification_rates_collapsed
        );
        collapsedView.setTextViewText(R.id.notif_title, "Tasa Actualizada");
        collapsedView.setTextViewText(R.id.notif_summary, summaryBody);

        android.widget.RemoteViews expandedView = new android.widget.RemoteViews(
            ctx.getPackageName(),
            R.layout.notification_rates_expanded
        );
        expandedView.setTextViewText(R.id.notif_title, "Tasa Actualizada");
        expandedView.setTextViewText(R.id.notif_usd_text, usdLine);
        expandedView.setTextViewText(R.id.notif_usdt_text, usdtLine);
        expandedView.setTextViewText(R.id.notif_eur_text, eurLine);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_finance)
            .setColor(FINANCE_ACCENT_COLOR)
            .setContentTitle("Tasa Actualizada")
            .setContentText(summaryBody)
            .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(collapsedView)
            .setCustomBigContentView(expandedView)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pi);

        NotificationManagerCompat.from(ctx).notify(NOTIFICATION_ID, builder.build());
        return true;
    }

    public static boolean postBankScanReminder(Context ctx) {
        try {
            Context appCtx = ctx.getApplicationContext();
            if (!areNotificationsEnabled(appCtx)) return false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                if (ContextCompat.checkSelfPermission(appCtx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                    return false;
                }
            }
            SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            long now = System.currentTimeMillis();
            long last = prefs.getLong(KEY_LAST_SCAN_REMINDER_MS, 0L);
            if (last > 0L && (now - last) < 24L * 60L * 60L * 1000L) {
                return false;
            }
            ensureAdminChannel(appCtx);

            Intent openIntent = new Intent(appCtx, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            openIntent.putExtra("open_action", "bank_scan");
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getActivity(appCtx, BANK_SCAN_NOTIFICATION_ID, openIntent, piFlags);

            String title = "Agrega tus cuentas en segundos";
            String body = "Toca aquí para analizar tus apps financieras y crear tus cuentas en Finanshin automáticamente.";

            NotificationCompat.Builder builder = new NotificationCompat.Builder(appCtx, ADMIN_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_finance)
                .setColor(FINANCE_ACCENT_COLOR)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pi);

            NotificationManagerCompat.from(appCtx).notify(BANK_SCAN_NOTIFICATION_ID, builder.build());
            prefs.edit().putLong(KEY_LAST_SCAN_REMINDER_MS, now).apply();
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static int[] parseSemverParts(String raw) {
        String cleaned = (raw == null ? "" : raw.trim()).replaceFirst("^[vV]", "");
        int sep = cleaned.indexOf('-');
        if (sep >= 0) cleaned = cleaned.substring(0, sep);
        sep = cleaned.indexOf('+');
        if (sep >= 0) cleaned = cleaned.substring(0, sep);
        String[] parts = cleaned.split("\\.");
        int[] out = new int[]{0, 0, 0};
        for (int i = 0; i < 3 && i < parts.length; i++) {
            try {
                int n = Integer.parseInt(parts[i].trim());
                out[i] = Math.max(0, n);
            } catch (Exception ignored) {
                out[i] = 0;
            }
        }
        return out;
    }

    private static int compareSemver(String a, String b) {
        int[] pa = parseSemverParts(a);
        int[] pb = parseSemverParts(b);
        for (int i = 0; i < 3; i++) {
            if (pa[i] != pb[i]) return pa[i] - pb[i];
        }
        return 0;
    }

    private static void ensureUpdateChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = ctx.getSystemService(NotificationManager.class);
            if (nm == null) return;
            NotificationChannel existing = nm.getNotificationChannel(UPDATE_CHANNEL_ID);
            if (existing == null) {
                NotificationChannel ch = new NotificationChannel(
                    UPDATE_CHANNEL_ID,
                    "Actualizaciones de Finanshin",
                    NotificationManager.IMPORTANCE_HIGH
                );
                ch.setDescription("Avisos cuando hay una nueva versión de Finanshin disponible.");
                ch.enableVibration(true);
                nm.createNotificationChannel(ch);
            }
        }
    }

    public static boolean postUpdateNotificationIfNew(
        Context ctx,
        String latestVersion,
        String releaseTitle
    ) {
        if (BuildConfig.IS_PLAY_STORE) return false;
        try {
            Context appCtx = ctx.getApplicationContext();
            if (!areNotificationsEnabled(appCtx)) return false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                if (ContextCompat.checkSelfPermission(appCtx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                    return false;
                }
            }

            String cleanLatest = (latestVersion == null ? "" : latestVersion.trim())
                .replaceFirst("^[vV]", "");
            if (cleanLatest.isEmpty()) return false;

            String installedVersion = appCtx.getPackageManager()
                .getPackageInfo(appCtx.getPackageName(), 0).versionName;
            if (installedVersion == null) installedVersion = "0.0.0";
            if (compareSemver(cleanLatest, installedVersion) <= 0) {
                return false;
            }

            SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String lastNotified = prefs.getString(KEY_LAST_NOTIFIED_UPDATE, "");
            if (cleanLatest.equals(lastNotified)) {
                return false;
            }

            ensureUpdateChannel(appCtx);

            String displayTitle = (releaseTitle != null && !releaseTitle.trim().isEmpty())
                ? releaseTitle.trim()
                : ("Finanshin v" + cleanLatest);
            String body = "Ya está disponible " + displayTitle
                + ". Abre Menú > Actualizaciones para descargarla.";

            Intent openIntent = new Intent(appCtx, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getActivity(appCtx, 1, openIntent, piFlags);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(appCtx, UPDATE_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_finance)
                .setColor(FINANCE_ACCENT_COLOR)
                .setContentTitle("Finanshin: nueva actualización disponible")
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(pi);

            NotificationManagerCompat.from(appCtx).notify(UPDATE_NOTIFICATION_ID, builder.build());
            prefs.edit().putString(KEY_LAST_NOTIFIED_UPDATE, cleanLatest).apply();
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static String httpGetWithApiKey(String urlStr, String apiKey) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("apikey", apiKey);
            if (!apiKey.startsWith("sb_publishable_")) {
                conn.setRequestProperty("Authorization", "Bearer " + apiKey);
            }
            conn.setRequestProperty("User-Agent", "FinanceApp/7.0");
            if (conn.getResponseCode() < 200 || conn.getResponseCode() >= 300) {
                return null;
            }
            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(
                new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8)
            )) {
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(line);
                }
            }
            return sb.toString();
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    public static boolean checkAndNotifyAdminAnnouncement(Context ctx) {
        try {
            Context appCtx = ctx.getApplicationContext();
            if (!areNotificationsEnabled(appCtx)) return false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                if (ContextCompat.checkSelfPermission(appCtx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                    return false;
                }
            }
            String baseUrl = BuildConfig.SUPABASE_URL;
            String apiKey = BuildConfig.SUPABASE_PUBLISHABLE_KEY;
            if (baseUrl == null || baseUrl.isEmpty() || apiKey == null || apiKey.isEmpty()) {
                return false;
            }
            String url = baseUrl
                + "/rest/v1/admin_announcements?active=eq.true&order=created_at.desc&limit=1"
                + "&select=id,title,message,kind,expires_at";
            String json = httpGetWithApiKey(url, apiKey);
            if (json == null || json.isEmpty()) return false;
            JSONArray arr = new JSONArray(json);
            if (arr.length() == 0) return false;
            JSONObject obj = arr.optJSONObject(0);
            if (obj == null) return false;

            String id = obj.optString("id", "");
            String title = obj.optString("title", "").trim();
            String message = obj.optString("message", "").trim();
            if (id.isEmpty() || title.isEmpty() || message.isEmpty()) return false;

            SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String lastId = prefs.getString(KEY_LAST_NOTIFIED_ANNOUNCEMENT, "");
            if (id.equals(lastId)) return false;

            ensureUpdateChannel(appCtx);
            Intent openIntent = new Intent(appCtx, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getActivity(appCtx, 2, openIntent, piFlags);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(appCtx, UPDATE_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_finance)
                .setColor(FINANCE_ACCENT_COLOR)
                .setContentTitle("Finanshin: " + title)
                .setContentText(message)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(message))
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(pi);

            NotificationManagerCompat.from(appCtx).notify(ANNOUNCEMENT_NOTIFICATION_ID, builder.build());
            prefs.edit().putString(KEY_LAST_NOTIFIED_ANNOUNCEMENT, id).apply();
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static void ensureAdminChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = ctx.getSystemService(NotificationManager.class);
            if (nm == null) return;
            NotificationChannel existing = nm.getNotificationChannel(ADMIN_CHANNEL_ID);
            if (existing == null) {
                NotificationChannel ch = new NotificationChannel(
                    ADMIN_CHANNEL_ID,
                    "Notificaciones de Finanshin",
                    NotificationManager.IMPORTANCE_HIGH
                );
                ch.setDescription("Mensajes y avisos importantes enviados por Finanshin.");
                ch.enableVibration(true);
                nm.createNotificationChannel(ch);
            }
        }
    }

    private static long parseIsoUtcMillis(String iso) {
        if (iso == null || iso.trim().isEmpty()) return 0L;
        String clean = iso.trim();
        // Normalize fractional seconds / timezone for SimpleDateFormat
        clean = clean.replace(" ", "T");
        if (clean.endsWith("+00:00")) {
            clean = clean.substring(0, clean.length() - 6) + "Z";
        }
        String[] patterns = new String[]{
            "yyyy-MM-dd'T'HH:mm:ss.SSSSSS'Z'",
            "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
            "yyyy-MM-dd'T'HH:mm:ss'Z'",
        };
        for (String pat : patterns) {
            try {
                SimpleDateFormat sdf = new SimpleDateFormat(pat, Locale.US);
                sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
                Date d = sdf.parse(clean);
                if (d != null) return d.getTime();
            } catch (Exception ignored) {}
        }
        // Fallback: strip fractional seconds before parsing
        try {
            int dotIdx = clean.indexOf('.');
            if (dotIdx > 0 && clean.endsWith("Z")) {
                String trimmed = clean.substring(0, dotIdx) + "Z";
                SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
                sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
                Date d = sdf.parse(trimmed);
                if (d != null) return d.getTime();
            }
        } catch (Exception ignored) {}
        return 0L;
    }

    public static boolean postAdminNotificationIfNew(
        Context ctx,
        String id,
        String title,
        String body,
        boolean force
    ) {
        try {
            Context appCtx = ctx.getApplicationContext();
            if (!force && !areNotificationsEnabled(appCtx)) return false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                if (ContextCompat.checkSelfPermission(appCtx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                    return false;
                }
            }

            String cleanId = id == null ? "" : id.trim();
            String cleanTitle = title == null ? "" : title.trim();
            String cleanBody = body == null ? "" : body.trim();
            if (cleanId.isEmpty() || cleanTitle.isEmpty() || cleanBody.isEmpty()) return false;

            SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            List<String> seen = new ArrayList<>();
            String rawSeen = prefs.getString(KEY_NOTIFIED_ADMIN_IDS, "");
            if (rawSeen != null && !rawSeen.isEmpty()) {
                for (String s : Arrays.asList(rawSeen.split(","))) {
                    if (!s.isEmpty()) seen.add(s);
                }
            }
            if (!force && seen.contains(cleanId)) {
                return false;
            }

            ensureAdminChannel(appCtx);

            Intent openIntent = new Intent(appCtx, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            int notifId = ADMIN_PUSH_NOTIFICATION_ID_BASE + (Math.abs(cleanId.hashCode()) % 50);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getActivity(appCtx, notifId, openIntent, piFlags);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(appCtx, ADMIN_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_finance)
                .setColor(FINANCE_ACCENT_COLOR)
                .setContentTitle(cleanTitle)
                .setContentText(cleanBody)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(cleanBody))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pi);

            NotificationManagerCompat.from(appCtx).notify(notifId, builder.build());

            if (!force) {
                seen.add(cleanId);
                while (seen.size() > 25) {
                    seen.remove(0);
                }
                StringBuilder joined = new StringBuilder();
                for (int i = 0; i < seen.size(); i++) {
                    if (i > 0) joined.append(',');
                    joined.append(seen.get(i));
                }
                prefs.edit().putString(KEY_NOTIFIED_ADMIN_IDS, joined.toString()).apply();
            }
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    public static boolean checkAndNotifyAdminPush(Context ctx) {
        try {
            Context appCtx = ctx.getApplicationContext();
            if (!areNotificationsEnabled(appCtx)) return false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                if (ContextCompat.checkSelfPermission(appCtx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                    return false;
                }
            }
            String baseUrl = BuildConfig.SUPABASE_URL;
            String apiKey = BuildConfig.SUPABASE_PUBLISHABLE_KEY;
            if (baseUrl == null || baseUrl.isEmpty() || apiKey == null || apiKey.isEmpty()) {
                return false;
            }
            String url = baseUrl
                + "/rest/v1/admin_notifications?active=eq.true&order=created_at.desc&limit=5"
                + "&select=id,title,body,kind,created_at";
            String json = httpGetWithApiKey(url, apiKey);
            if (json == null || json.isEmpty()) return false;
            JSONArray arr = new JSONArray(json);
            long nowMs = System.currentTimeMillis();
            boolean anyPosted = false;
            // Deliver oldest-to-newest among top 5 active notifications
            for (int i = arr.length() - 1; i >= 0; i--) {
                JSONObject obj = arr.optJSONObject(i);
                if (obj == null) continue;
                String id = obj.optString("id", "");
                String title = obj.optString("title", "");
                String body = obj.optString("body", "");
                String createdAt = obj.optString("created_at", "");
                long createdMs = parseIsoUtcMillis(createdAt);
                if (createdMs > 0L && (nowMs - createdMs) > MAX_ADMIN_NOTIF_AGE_MS) {
                    continue;
                }
                if (postAdminNotificationIfNew(appCtx, id, title, body, false)) {
                    anyPosted = true;
                }
            }
            return anyPosted;
        } catch (Exception ignored) {
            return false;
        }
    }

    public static boolean checkAndNotifyAppUpdate(Context ctx) {
        if (BuildConfig.IS_PLAY_STORE) return false;
        try {
            String baseUrl = BuildConfig.SUPABASE_URL;
            String apiKey = BuildConfig.SUPABASE_PUBLISHABLE_KEY;
            if (baseUrl != null && !baseUrl.isEmpty() && apiKey != null && !apiKey.isEmpty()) {
                String supaUrl = baseUrl
                    + "/rest/v1/app_releases?is_active=eq.true&order=published_at.desc&limit=1"
                    + "&select=version,title,apk_url";
                String supaJson = httpGetWithApiKey(supaUrl, apiKey);
                if (supaJson != null && !supaJson.isEmpty()) {
                    JSONArray arr = new JSONArray(supaJson);
                    if (arr.length() > 0) {
                        JSONObject rel = arr.optJSONObject(0);
                        if (rel != null) {
                            String v = rel.optString("version", "");
                            String t = rel.optString("title", "");
                            String u = rel.optString("apk_url", "");
                            if (!v.isEmpty() && u.startsWith("https://")) {
                                if (postUpdateNotificationIfNew(ctx, v, t)) {
                                    return true;
                                }
                            }
                        }
                    }
                }
            }

            String json = httpGet(GITHUB_LATEST_RELEASE_URL);
            if (json == null || json.isEmpty()) return false;
            JSONObject obj = new JSONObject(json);
            if (obj.optBoolean("draft", false) || obj.optBoolean("prerelease", false)) {
                return false;
            }
            String tagName = obj.optString("tag_name", "");
            String releaseName = obj.optString("name", "");
            JSONArray assets = obj.optJSONArray("assets");
            boolean hasApk = false;
            if (assets != null) {
                for (int i = 0; i < assets.length(); i++) {
                    JSONObject asset = assets.optJSONObject(i);
                    if (asset == null) continue;
                    String name = asset.optString("name", "");
                    String url = asset.optString("browser_download_url", "");
                    if (name.toLowerCase(Locale.US).endsWith(".apk") && !url.isEmpty()) {
                        hasApk = true;
                        break;
                    }
                }
            }
            if (!hasApk) return false;
            return postUpdateNotificationIfNew(ctx, tagName, releaseName);
        } catch (Exception ignored) {
            return false;
        }
    }
}
