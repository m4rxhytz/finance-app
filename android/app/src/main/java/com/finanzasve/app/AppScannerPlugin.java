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

    @PluginMethod
    public void scanInstalledApps(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            String selfPkg = getContext().getPackageName();
            Set<String> seen = new HashSet<>();
            JSArray apps = new JSArray();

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
