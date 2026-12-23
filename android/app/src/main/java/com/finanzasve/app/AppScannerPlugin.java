package com.finanzasve.app;

import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@CapacitorPlugin(name = "AppScanner")
public class AppScannerPlugin extends Plugin {
    private static final String[] PLAY_KNOWN_PACKAGES = new String[] {
        "com.banesco.banescomovil",
        "com.banesco.banescove",
        "com.banesco.banescopagos",
        "com.banesco.panama",
        "com.banesco.pa",
        "com.banescousa",
        "com.banesco.usa",
        "com.mercantilbanco.panama",
        "pa.com.mercantil",
        "com.banvenez.bdvapp",
        "com.mercantilbanco.mercantilmovil",
        "com.bbva.provincial",
        "com.bbva.ve",
        "com.bnc.bncapp",
        "com.bancamiga.bancamiga_suite",
        "com.bancoexterior.exteriormovil",
        "com.venezolanodecredito",
        "com.bvc.vol",
        "com.bancaribe.conexionalternapersonas",
        "com.bancoplaza.plazaapp",
        "com.bfcmovil.app",
        "com.tesoro.tmovil",
        "com.bancodeltesoro",
        "com.ionicframework.bc938299",
        "com.bancocaroni",
        "com.ban100",
        "com.cienbanco",
        "com.r4.app",
        "com.bicentenario",
        "com.n58bancodigital.app",
        "com.zellepay.zelle",
        "com.binance.dev",
        "com.binance.us",
        "com.zinli.app",
        "tech.wally.app",
        "com.paypal.android.p2pmobile",
        "pr.com.facebank",
        "com.mercantil.mony",
        "io.eldorado.app",
        "com.bybit.app",
        "com.kontigo.app",
        "com.transferwise.android",
        "com.payoneer.android",
        "com.infonow.bofa",
        "com.wf.wellsfargomobile",
        "com.chase.sig.android",
        "com.uphold.wallet",
        "com.getmeru.app",
        "com.revolut.revolut",
        "com.okinc.okex",
        "com.wallet.crypto.trustapp",
    };

    @PluginMethod
    public void scanInstalledApps(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            String selfPkg = getContext().getPackageName();
            Set<String> seen = new HashSet<>();
            JSArray apps = new JSArray();

            if (BuildConfig.IS_PLAY_STORE) {
                for (String pkg : PLAY_KNOWN_PACKAGES) {
                    if (pkg.equals(selfPkg) || seen.contains(pkg)) continue;
                    try {
                        ApplicationInfo info = pm.getApplicationInfo(pkg, 0);
                        seen.add(pkg);
                        CharSequence labelCs = pm.getApplicationLabel(info);
                        String label = labelCs != null ? labelCs.toString() : pkg;
                        JSObject item = new JSObject();
                        item.put("packageName", pkg);
                        item.put("label", label);
                        apps.put(item);
                    } catch (PackageManager.NameNotFoundException ignored) {
                        // App not installed
                    }
                }
                JSObject ret = new JSObject();
                ret.put("apps", apps);
                ret.put("totalScanned", PLAY_KNOWN_PACKAGES.length);
                call.resolve(ret);
                return;
            }

            // Prefer queryIntentActivities (works cleanly with <queries> on Android 11-15 without QUERY_ALL_PACKAGES)
            Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
            mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
            List<ResolveInfo> resolved = pm.queryIntentActivities(mainIntent, 0);
            for (ResolveInfo ri : resolved) {
                if (ri.activityInfo == null) continue;
                String pkg = ri.activityInfo.packageName;
                if (pkg == null || pkg.equals(selfPkg) || seen.contains(pkg)) continue;
                seen.add(pkg);
                CharSequence labelCs = ri.loadLabel(pm);
                String label = labelCs != null ? labelCs.toString() : pkg;
                JSObject item = new JSObject();
                item.put("packageName", pkg);
                item.put("label", label);
                apps.put(item);
            }

            if (apps.length() == 0) {
                List<ApplicationInfo> installed = pm.getInstalledApplications(PackageManager.GET_META_DATA);
                for (ApplicationInfo info : installed) {
                    String pkg = info.packageName;
                    if (pkg == null || pkg.equals(selfPkg) || seen.contains(pkg)) continue;
                    if (pm.getLaunchIntentForPackage(pkg) == null) continue;

                    seen.add(pkg);
                    CharSequence labelCs = pm.getApplicationLabel(info);
                    String label = labelCs != null ? labelCs.toString() : pkg;
                    JSObject item = new JSObject();
                    item.put("packageName", pkg);
                    item.put("label", label);
                    apps.put(item);
                }
            }

            JSObject ret = new JSObject();
            ret.put("apps", apps);
            ret.put("totalScanned", seen.size());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Error al analizar aplicaciones instaladas: " + e.getMessage(), e);
        }
    }
}
