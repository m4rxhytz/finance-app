package com.finanzasve.app;

import android.Manifest;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.DecelerateInterpolator;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ImageView;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final String KEY_UI_THEME = "finance_ui_theme";
    private View splashOverlay;
    private ImageView splashLogoView;
    private boolean splashHidden = false;

    private boolean isSavedDarkTheme() {
        try {
            SharedPreferences prefs = getSharedPreferences(RatesSyncHelper.PREFS_NAME, MODE_PRIVATE);
            return "dark".equals(prefs.getString(KEY_UI_THEME, "light"));
        } catch (Exception ignored) {
            return false;
        }
    }

    private void applySystemBars(boolean isDark) {
        try {
            if (getWindow() == null) return;
            int bg = Color.parseColor(isDark ? "#0E0E10" : "#F5F5F7");
            getWindow().setStatusBarColor(bg);
            getWindow().setNavigationBarColor(bg);
            View decor = getWindow().getDecorView();
            WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), decor);
            if (controller != null) {
                controller.setAppearanceLightStatusBars(!isDark);
                controller.setAppearanceLightNavigationBars(!isDark);
            }
        } catch (Exception ignored) {}
    }

    private class SplashJsBridge {
        @JavascriptInterface
        public void hide() {
            runOnUiThread(MainActivity.this::hideSplashOverlay);
        }
    }

    private class ThemeJsBridge {
        @JavascriptInterface
        public void setTheme(String theme) {
            final boolean isDark = "dark".equals(theme);
            try {
                getSharedPreferences(RatesSyncHelper.PREFS_NAME, MODE_PRIVATE)
                    .edit()
                    .putString(KEY_UI_THEME, isDark ? "dark" : "light")
                    .apply();
            } catch (Exception ignored) {}
            runOnUiThread(() -> applySystemBars(isDark));
        }
    }

    private void hideSplashOverlay() {
        if (splashHidden) return;
        splashHidden = true;
        final View overlay = splashOverlay;
        final ImageView logo = splashLogoView;
        splashOverlay = null;
        splashLogoView = null;
        if (overlay == null) return;
        if (logo != null) {
            logo.animate()
                .withLayer()
                .scaleX(0.92f)
                .scaleY(0.92f)
                .alpha(0f)
                .setDuration(420L)
                .setInterpolator(new DecelerateInterpolator())
                .start();
        }
        overlay.animate()
            .withLayer()
            .alpha(0f)
            .setDuration(520L)
            .setInterpolator(new DecelerateInterpolator())
            .withEndAction(() -> {
                ViewGroup parent = (ViewGroup) overlay.getParent();
                if (parent != null) {
                    parent.removeView(overlay);
                }
            })
            .start();
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        try {
            SplashScreen.installSplashScreen(this);
        } catch (Exception ignored) {}
        AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_NO);
        registerPlugin(FileExportPlugin.class);
        registerPlugin(AppScannerPlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(RatesNotifyPlugin.class);
        super.onCreate(savedInstanceState);

        final boolean initialDark = isSavedDarkTheme();

        // Defensively hide any native ActionBar & match system bar colors/icons to saved theme (default: light)
        try {
            if (getSupportActionBar() != null) getSupportActionBar().hide();
            if (getActionBar() != null) getActionBar().hide();
            applySystemBars(initialDark);
        } catch (Exception ignored) {}

        try {
            ViewGroup content = findViewById(android.R.id.content);
            if (content != null) {
                FrameLayout overlay = new FrameLayout(this);
                overlay.setBackgroundColor(Color.parseColor(initialDark ? "#0E0E10" : "#F5F5F7"));
                overlay.setClickable(true);
                overlay.setFocusable(true);

                int iconPx = (int) TypedValue.applyDimension(
                    TypedValue.COMPLEX_UNIT_DIP,
                    104f,
                    getResources().getDisplayMetrics()
                );
                ImageView logo = new ImageView(this);
                logo.setImageResource(R.drawable.ic_splash_logo);
                logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
                FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                    iconPx,
                    iconPx,
                    Gravity.CENTER
                );
                overlay.addView(logo, lp);

                content.addView(
                    overlay,
                    new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                );
                splashOverlay = overlay;
                splashLogoView = logo;
                new Handler(Looper.getMainLooper()).postDelayed(this::hideSplashOverlay, 3500L);
            }
        } catch (Exception ignored) {}

        // Defer non-critical background scheduling & notification prompt so WebView
        // gets full CPU priority during cold start and the 520ms splash fade.
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            new Thread(() -> {
                try {
                    RatesSyncHelper.schedulePeriodic(getApplicationContext());
                } catch (Exception ignored) {}
            }, "finance-init-bg").start();
        }, 1400L);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                try {
                    if (isFinishing() || isDestroyed()) return;
                    SharedPreferences prefs = getSharedPreferences(RatesSyncHelper.PREFS_NAME, MODE_PRIVATE);
                    boolean asked = prefs.getBoolean(RatesSyncHelper.KEY_NOTIF_ASKED, false);
                    boolean granted = ContextCompat.checkSelfPermission(
                        MainActivity.this,
                        Manifest.permission.POST_NOTIFICATIONS
                    ) == PackageManager.PERMISSION_GRANTED;
                    if (!granted && !asked) {
                        prefs.edit().putBoolean(RatesSyncHelper.KEY_NOTIF_ASKED, true).apply();
                        ActivityCompat.requestPermissions(
                            MainActivity.this,
                            new String[]{Manifest.permission.POST_NOTIFICATIONS},
                            1001
                        );
                    }
                } catch (Exception ignored) {}
            }, 900L);
        }

        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                WebView webView = getBridge().getWebView();
                WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
                webView.getSettings().setAllowFileAccessFromFileURLs(false);
                webView.getSettings().setAllowUniversalAccessFromFileURLs(false);
                webView.getSettings().setSavePassword(false);
                webView.getSettings().setGeolocationEnabled(false);
                webView.addJavascriptInterface(new SplashJsBridge(), "FinanceSplash");
                webView.addJavascriptInterface(new ThemeJsBridge(), "FinanceTheme");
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
