package com.finanzasve.app;

import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private static final long MAX_APK_BYTES = 50L * 1024L * 1024L;
    private static WeakReference<AppUpdaterPlugin> activeInstance = new WeakReference<>(null);

    private static boolean isAllowedUpdateUrl(URL url) {
        if (url == null) return false;
        String proto = url.getProtocol();
        if (proto == null || !"https".equalsIgnoreCase(proto)) return false;
        String host = url.getHost();
        if (host == null) return false;
        String h = host.toLowerCase(java.util.Locale.US);
        String path = url.getPath() != null ? url.getPath() : "";
        if ("github.com".equals(h)) {
            return path.startsWith("/m4rxhytz/finance-app/releases/");
        }
        return "objects.githubusercontent.com".equals(h)
            || "release-assets.githubusercontent.com".equals(h)
            || h.endsWith(".githubusercontent.com");
    }

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    public static void notifyInstallResult(int status, String message) {
        AppUpdaterPlugin plugin = activeInstance.get();
        if (plugin == null) return;
        String mapped = "failed";
        String userMsg = message != null ? message : "";
        if (status == PackageInstaller.STATUS_SUCCESS) {
            mapped = "success";
            userMsg = "Actualización instalada.";
        } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            mapped = "cancelled";
            if (userMsg.isEmpty()) userMsg = "Instalación cancelada por el usuario.";
        } else if (userMsg.isEmpty()) {
            userMsg = "Android no pudo completar la instalación. Puedes guardarla en Descargas e instalarla desde Archivos.";
        }
        JSObject payload = new JSObject();
        payload.put("status", mapped);
        payload.put("code", status);
        payload.put("message", userMsg);
        plugin.notifyListeners("installStatus", payload);
    }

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

    private void launchInstallerActionView(Context ctx, File apkFile) {
        Uri uri = FileProvider.getUriForFile(
            ctx,
            ctx.getPackageName() + ".fileprovider",
            apkFile
        );
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        if (intent.resolveActivity(ctx.getPackageManager()) == null) {
            throw new IllegalStateException("No hay instalador de paquetes disponible.");
        }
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

    private void installWithPackageInstallerSession(Context ctx, File apkFile) throws Exception {
        PackageInstaller installer = ctx.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params =
            new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setSize(apkFile.length());
        params.setAppPackageName(ctx.getPackageName());

        int sessionId = installer.createSession(params);
        PackageInstaller.Session session = null;
        try {
            session = installer.openSession(sessionId);
            try (
                InputStream in = new BufferedInputStream(new FileInputStream(apkFile));
                OutputStream out = session.openWrite("finance-update.apk", 0, apkFile.length())
            ) {
                byte[] buffer = new byte[32768];
                int len;
                while ((len = in.read(buffer)) != -1) {
                    out.write(buffer, 0, len);
                }
                session.fsync(out);
            }

            Intent callbackIntent = new Intent(ctx, UpdateInstallReceiver.class);
            callbackIntent.setAction(UpdateInstallReceiver.ACTION_INSTALL_RESULT);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                // FLAG_MUTABLE is required so Android can populate EXTRA_STATUS / EXTRA_INTENT
                piFlags |= PendingIntent.FLAG_MUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getBroadcast(
                ctx,
                sessionId,
                callbackIntent,
                piFlags
            );
            session.commit(pendingIntent.getIntentSender());
        } finally {
            if (session != null) {
                session.close();
            }
        }
    }

    private void launchInstaller(Context ctx, File apkFile) {
        try {
            installWithPackageInstallerSession(ctx, apkFile);
        } catch (Exception primaryError) {
            launchInstallerActionView(ctx, apkFile);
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
            ret.put("isPlayStore", BuildConfig.IS_PLAY_STORE);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudo obtener la versión instalada: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void canRequestPackageInstalls(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("allowed", !BuildConfig.IS_PLAY_STORE && canInstallPackages(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        if (BuildConfig.IS_PLAY_STORE) {
            call.reject("Las actualizaciones se gestionan a través de Google Play.");
            return;
        }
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
        if (BuildConfig.IS_PLAY_STORE) {
            call.reject("Las actualizaciones se gestionan a través de Google Play.");
            return;
        }
        String initialUrl = call.getString("url", "");
        String safeName = sanitizeName(call.getString("filename", "Finance-update.apk"));

        if (initialUrl == null || !initialUrl.startsWith("https://")) {
            call.reject("URL de actualización inválida.");
            return;
        }
        try {
            if (!isAllowedUpdateUrl(new URL(initialUrl))) {
                call.reject("Dominio de actualización no autorizado.");
                return;
            }
        } catch (Exception e) {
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
                    if (!isAllowedUpdateUrl(url)) {
                        throw new SecurityException("Dominio de descarga no autorizado.");
                    }
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("User-Agent", "FinanceApp-Updater/7.0");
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
                        if (!isAllowedUpdateUrl(nextUrl)) {
                            throw new SecurityException("Redirección a dominio no autorizado.");
                        }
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
                long lastChunkReported = 0;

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
                        downloaded += count;
                        if (downloaded > MAX_APK_BYTES) {
                            throw new SecurityException("El archivo de actualización excede el límite permitido.");
                        }
                        fos.write(buffer, 0, count);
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
                        } else if (downloaded - lastChunkReported >= 65536L) {
                            lastChunkReported = downloaded;
                            JSObject progress = new JSObject();
                            progress.put("percent", -1);
                            progress.put("downloadedBytes", downloaded);
                            progress.put("totalBytes", -1);
                            notifyListeners("downloadProgress", progress);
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
        if (BuildConfig.IS_PLAY_STORE) {
            call.reject("Las actualizaciones se gestionan a través de Google Play.");
            return;
        }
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
    public void saveCachedApkToDownloads(PluginCall call) {
        if (BuildConfig.IS_PLAY_STORE) {
            call.reject("Las actualizaciones se gestionan a través de Google Play.");
            return;
        }
        try {
            Context ctx = getContext().getApplicationContext();
            String safeName = sanitizeName(call.getString("filename", "Finance-update.apk"));
            File apkFile = new File(ctx.getCacheDir(), safeName);
            if (!apkFile.exists() || apkFile.length() < 100_000L) {
                call.reject("Primero descarga la actualización.");
                return;
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = ctx.getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                values.put(MediaStore.Downloads.MIME_TYPE, "application/vnd.android.package-archive");
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Finance");
                values.put(MediaStore.Downloads.IS_PENDING, 1);

                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    throw new Exception("No se pudo crear el archivo en Descargas.");
                }
                try (
                    InputStream in = new BufferedInputStream(new FileInputStream(apkFile));
                    OutputStream out = resolver.openOutputStream(uri)
                ) {
                    if (out == null) throw new Exception("No se pudo escribir en Descargas.");
                    byte[] buf = new byte[16384];
                    int len;
                    while ((len = in.read(buf)) != -1) {
                        out.write(buf, 0, len);
                    }
                    out.flush();
                }
                values.clear();
                values.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(uri, values, null, null);
            } else {
                File dir = new File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                    "Finance"
                );
                if (!dir.exists()) dir.mkdirs();
                File dest = new File(dir, safeName);
                try (
                    InputStream in = new BufferedInputStream(new FileInputStream(apkFile));
                    OutputStream out = new FileOutputStream(dest)
                ) {
                    byte[] buf = new byte[16384];
                    int len;
                    while ((len = in.read(buf)) != -1) {
                        out.write(buf, 0, len);
                    }
                    out.flush();
                }
            }

            JSObject ret = new JSObject();
            ret.put("saved", true);
            ret.put("path", "Descargas/Finance/" + safeName);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudo guardar en Descargas: " + e.getMessage(), e);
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
