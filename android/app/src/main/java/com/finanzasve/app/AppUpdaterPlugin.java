package com.finanzasve.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private String sanitizeName(String raw) {
        String base = (raw == null || raw.trim().isEmpty()) ? "Finance-update.apk" : raw.trim();
        base = base.replaceAll("[\\\\/:*?\"<>|]", "_");
        if (!base.toLowerCase().endsWith(".apk")) {
            base = base + ".apk";
        }
        return base;
    }

    private boolean canInstallPackages(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return ctx.getPackageManager().canRequestPackageInstalls();
        }
        return true;
    }

    private void launchInstaller(Context ctx, File apkFile) {
        Uri uri = FileProvider.getUriForFile(
            ctx,
            ctx.getPackageName() + ".fileprovider",
            apkFile
        );
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                try {
                    getActivity().startActivity(intent);
                } catch (Exception ignored) {
                    ctx.startActivity(intent);
                }
            });
        } else {
            ctx.startActivity(intent);
        }
    }

    @PluginMethod
    public void getInstalledVersion(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageManager pm = ctx.getPackageManager();
            PackageInfo info = pm.getPackageInfo(ctx.getPackageName(), 0);
            String versionName = info.versionName != null ? info.versionName : "1.0";
            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;

            JSObject ret = new JSObject();
            ret.put("versionName", versionName);
            ret.put("versionCode", versionCode);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudo obtener la versión instalada: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void canRequestPackageInstalls(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("allowed", canInstallPackages(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        try {
            Context ctx = getContext();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent intent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + ctx.getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            }
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudieron abrir los ajustes de instalación: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        String initialUrl = call.getString("url", "");
        String safeName = sanitizeName(call.getString("filename", "Finance-update.apk"));

        if (initialUrl == null || !initialUrl.startsWith("https://")) {
            call.reject("URL de actualización inválida.");
            return;
        }

        final Context ctx = getContext().getApplicationContext();
        new Thread(() -> {
            HttpURLConnection conn = null;
            File outFile = new File(ctx.getCacheDir(), safeName);
            try {
                String currentUrl = initialUrl;
                int redirects = 0;

                while (true) {
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("User-Agent", "FinanceApp-Updater/4.5");
                    conn.setRequestProperty("Accept", "application/octet-stream, */*");
                    conn.connect();

                    int code = conn.getResponseCode();
                    if (code == HttpURLConnection.HTTP_MOVED_PERM
                        || code == HttpURLConnection.HTTP_MOVED_TEMP
                        || code == HttpURLConnection.HTTP_SEE_OTHER
                        || code == 307
                        || code == 308) {
                        if (++redirects > 6) {
                            throw new Exception("Demasiadas redirecciones al descargar el APK.");
                        }
                        String loc = conn.getHeaderField("Location");
                        if (loc == null || loc.isEmpty()) {
                            throw new Exception("Redirección sin destino.");
                        }
                        URL nextUrl = new URL(url, loc);
                        currentUrl = nextUrl.toString();
                        conn.disconnect();
                        conn = null;
                        continue;
                    }

                    if (code < 200 || code >= 300) {
                        throw new Exception("Error HTTP " + code + " al descargar la actualización.");
                    }
                    break;
                }

                long totalBytes = conn.getContentLengthLong();
                long downloaded = 0;
                int lastReportedPct = -1;

                File cacheDir = ctx.getCacheDir();
                File[] oldFiles = cacheDir != null ? cacheDir.listFiles() : null;
                if (oldFiles != null) {
                    for (File f : oldFiles) {
                        if (f.isFile() && f.getName().startsWith("Finance-") && f.getName().endsWith(".apk")) {
                            //noinspection ResultOfMethodCallIgnored
                            f.delete();
                        }
                    }
                }

                if (outFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    outFile.delete();
                }

                try (
                    InputStream in = new BufferedInputStream(conn.getInputStream());
                    FileOutputStream fos = new FileOutputStream(outFile)
                ) {
                    byte[] buffer = new byte[16384];
                    int count;
                    while ((count = in.read(buffer)) != -1) {
                        fos.write(buffer, 0, count);
                        downloaded += count;
                        if (totalBytes > 0) {
                            int pct = (int) Math.min(100, Math.round((downloaded * 100.0) / totalBytes));
                            if (pct == 100 || pct >= lastReportedPct + 2) {
                                lastReportedPct = pct;
                                JSObject progress = new JSObject();
                                progress.put("percent", pct);
                                progress.put("downloadedBytes", downloaded);
                                progress.put("totalBytes", totalBytes);
                                notifyListeners("downloadProgress", progress);
                            }
                        }
                    }
                    fos.flush();
                    fos.getFD().sync();
                }

                if (!outFile.exists() || outFile.length() < 100_000L) {
                    throw new Exception("El archivo descargado está incompleto.");
                }

                JSObject doneProgress = new JSObject();
                doneProgress.put("percent", 100);
                doneProgress.put("downloadedBytes", outFile.length());
                doneProgress.put("totalBytes", outFile.length());
                notifyListeners("downloadProgress", doneProgress);

                if (!canInstallPackages(ctx)) {
                    JSObject ret = new JSObject();
                    ret.put("status", "needs_permission");
                    ret.put("filename", safeName);
                    ret.put("sizeBytes", outFile.length());
                    call.resolve(ret);
                    return;
                }

                launchInstaller(ctx, outFile);
                JSObject ret = new JSObject();
                ret.put("status", "installing");
                ret.put("filename", safeName);
                ret.put("sizeBytes", outFile.length());
                call.resolve(ret);
            } catch (Exception e) {
                File cacheDir = ctx.getCacheDir();
                File[] oldFiles = cacheDir != null ? cacheDir.listFiles() : null;
                if (oldFiles != null) {
                    for (File f : oldFiles) {
                        if (f.isFile() && f.getName().startsWith("Finance-") && f.getName().endsWith(".apk")) {
                            //noinspection ResultOfMethodCallIgnored
                            f.delete();
                        }
                    }
                }

                if (outFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    outFile.delete();
                }
                call.reject("Error al descargar actualización: " + e.getMessage(), e);
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }).start();
    }

    @PluginMethod
    public void installCachedApk(PluginCall call) {
        try {
            Context ctx = getContext();
            String safeName = sanitizeName(call.getString("filename", "Finance-update.apk"));
            File apkFile = new File(ctx.getCacheDir(), safeName);
            if (!apkFile.exists() || apkFile.length() < 100_000L) {
                call.reject("No hay ninguna actualización descargada para instalar.");
                return;
            }
            if (!canInstallPackages(ctx)) {
                JSObject ret = new JSObject();
                ret.put("status", "needs_permission");
                ret.put("filename", safeName);
                call.resolve(ret);
                return;
            }
            launchInstaller(ctx, apkFile);
            JSObject ret = new JSObject();
            ret.put("status", "installing");
            ret.put("filename", safeName);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudo abrir el instalador: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void notifyUpdateAvailable(PluginCall call) {
        try {
            String latestVersion = call.getString("latestVersion", "");
            String releaseTitle = call.getString("releaseTitle", "");
            boolean notified = RatesSyncHelper.postUpdateNotificationIfNew(
                getContext().getApplicationContext(),
                latestVersion,
                releaseTitle
            );
            JSObject ret = new JSObject();
            ret.put("notified", notified);
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("notified", false);
            call.resolve(ret);
        }
    }
}
