package com.finanzasve.app;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "RatesNotify")
public class RatesNotifyPlugin extends Plugin {

    @PluginMethod
    public void configureSync(PluginCall call) {
        try {
            boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
            Context ctx = getContext().getApplicationContext();
            RatesSyncHelper.setNotificationsEnabled(ctx, enabled);
            RatesSyncHelper.schedulePeriodic(ctx);
            JSObject ret = new JSObject();
            ret.put("configured", true);
            ret.put("enabled", enabled);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Error al configurar sincronización: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        try {
            Context ctx = getContext();
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
                JSObject ret = new JSObject();
                ret.put("granted", true);
                ret.put("requested", false);
                call.resolve(ret);
                return;
            }
            boolean granted = ContextCompat.checkSelfPermission(
                ctx,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED;

            if (!granted && getActivity() != null) {
                ActivityCompat.requestPermissions(
                    getActivity(),
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    1002
                );
                JSObject ret = new JSObject();
                ret.put("granted", false);
                ret.put("requested", true);
                call.resolve(ret);
                return;
            }
            JSObject ret = new JSObject();
            ret.put("granted", granted);
            ret.put("requested", false);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Error al solicitar permiso de notificaciones: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getLastSyncedRates(PluginCall call) {
        try {
            RatesSyncHelper.RateSnapshot snap = RatesSyncHelper.getSavedSnapshot(getContext());
            boolean hasData = snap.bcvUsd > 0 && snap.updatedAt != null && !snap.updatedAt.isEmpty();
            JSObject ret = new JSObject();
            ret.put("hasData", hasData);
            ret.put("bcvUsd", snap.bcvUsd);
            ret.put("bcvEur", snap.bcvEur);
            ret.put("usdtBinance", snap.usdtBinance);
            ret.put("usdtBybit", snap.usdtBybit);
            ret.put("paralelo", snap.paralelo);
            ret.put("brechaPct", snap.brechaPct);
            ret.put("updatedAt", snap.updatedAt);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Error al leer tasas guardadas: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void syncNowAndNotify(PluginCall call) {
        final Context ctx = getContext().getApplicationContext();
        new Thread(() -> {
            try {
                RatesSyncHelper.RateSnapshot snap = RatesSyncHelper.fetchAndSaveRates(ctx);
                boolean notified = RatesSyncHelper.postRateNotification(ctx, snap);
                JSObject ret = new JSObject();
                ret.put("notified", notified);
                ret.put("fetchedLive", snap.fetchedLive);
                ret.put("bcvUsd", snap.bcvUsd);
                ret.put("bcvEur", snap.bcvEur);
                ret.put("usdtBinance", snap.usdtBinance);
                ret.put("usdtBybit", snap.usdtBybit);
                ret.put("paralelo", snap.paralelo);
                ret.put("brechaPct", snap.brechaPct);
                ret.put("updatedAt", snap.updatedAt);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Error al actualizar tasas: " + e.getMessage(), e);
            }
        }).start();
    }

    @PluginMethod
    public void openBatteryOptimizationSettings(PluginCall call) {
        try {
            Context ctx = getContext();
            android.content.Intent intent;
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
                intent = new android.content.Intent(
                    android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS
                );
            } else {
                intent = new android.content.Intent(
                    android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    android.net.Uri.parse("package:" + ctx.getPackageName())
                );
            }
            intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            if (intent.resolveActivity(ctx.getPackageManager()) != null) {
                ctx.startActivity(intent);
            } else {
                android.content.Intent fallback = new android.content.Intent(
                    android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    android.net.Uri.parse("package:" + ctx.getPackageName())
                );
                fallback.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
            }
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudieron abrir los ajustes de batería: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void notifyAdminMessage(PluginCall call) {
        try {
            String id = call.getString("id", "");
            String title = call.getString("title", "");
            String body = call.getString("body", "");
            boolean force = Boolean.TRUE.equals(call.getBoolean("force", false));
            boolean notified = RatesSyncHelper.postAdminNotificationIfNew(
                getContext().getApplicationContext(),
                id,
                title,
                body,
                force
            );
            JSObject ret = new JSObject();
            ret.put("notified", notified);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Error al mostrar notificación: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void checkAdminMessagesNow(PluginCall call) {
        final Context ctx = getContext().getApplicationContext();
        new Thread(() -> {
            try {
                boolean p1 = RatesSyncHelper.checkAndNotifyAdminPush(ctx);
                boolean p2 = RatesSyncHelper.checkAndNotifyAdminAnnouncement(ctx);
                JSObject ret = new JSObject();
                ret.put("notified", p1 || p2);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Error al consultar notificaciones: " + e.getMessage(), e);
            }
        }).start();
    }

    @PluginMethod
    public void setUserFcmTopic(PluginCall call) {
        final String userId = call.getString("userId", "");
        final Context ctx = getContext().getApplicationContext();
        new Thread(() -> {
            try {
                RatesSyncHelper.syncUserFcmTopic(ctx, userId);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Error al actualizar canal personal: " + e.getMessage(), e);
            }
        }).start();
    }

    @PluginMethod
    public void notifyBankScanReminder(PluginCall call) {
        try {
            boolean notified = RatesSyncHelper.postBankScanReminder(getContext().getApplicationContext());
            JSObject ret = new JSObject();
            ret.put("notified", notified);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Error al mostrar recordatorio: " + e.getMessage(), e);
        }
    }
}
