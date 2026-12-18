package com.finanzasve.app;

import android.Manifest;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_NO);
        registerPlugin(FileExportPlugin.class);
        registerPlugin(AppScannerPlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(RatesNotifyPlugin.class);
        super.onCreate(savedInstanceState);

        try {
            RatesSyncWorker.schedulePeriodic(getApplicationContext());
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                SharedPreferences prefs = getSharedPreferences(RatesSyncWorker.PREFS_NAME, MODE_PRIVATE);
                boolean asked = prefs.getBoolean(RatesSyncWorker.KEY_NOTIF_ASKED, false);
                boolean granted = ContextCompat.checkSelfPermission(
                    this,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED;
                if (!granted && !asked) {
                    prefs.edit().putBoolean(RatesSyncWorker.KEY_NOTIF_ASKED, true).apply();
                    ActivityCompat.requestPermissions(
                        this,
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        1001
                    );
                }
            }
        } catch (Exception ignored) {}

        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                WebView webView = getBridge().getWebView();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    webView.setForceDarkAllowed(false);
                }
                if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
                    WebSettingsCompat.setAlgorithmicDarkeningAllowed(webView.getSettings(), false);
                } else if (WebViewFeature.isFeatureSupported(WebViewFeature.FORCE_DARK)) {
                    WebSettingsCompat.setForceDark(webView.getSettings(), WebSettingsCompat.FORCE_DARK_OFF);
                }
            }
        } catch (Exception ignored) {
            // Keep app running safely on older WebView implementations
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = (getBridge() != null) ? getBridge().getWebView() : null;
                if (webView == null) {
                    moveTaskToBack(true);
                    return;
                }

                String js = "(function(){"
                    + "try{"
                    + "if(window.__financeHandleBack && window.__financeHandleBack()) return 'handled';"
                    + "var p = window.location.pathname || '/';"
                    + "if(p !== '/' && p !== '/index.html'){"
                    + "if(window.history.length > 1){ window.history.back(); } else { window.location.href = '/'; }"
                    + "return 'nav';"
                    + "}"
                    + "}catch(e){}"
                    + "return 'exit';"
                    + "})()";

                webView.evaluateJavascript(js, value -> {
                    if ("\"exit\"".equals(value) || "exit".equals(value)) {
                        moveTaskToBack(true);
                    }
                });
            }
        });
    }
}
