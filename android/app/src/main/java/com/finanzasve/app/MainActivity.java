package com.finanzasve.app;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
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
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final String KEY_UI_THEME = "finance_ui_theme";
    private View splashOverlay;
    private ImageView splashLogoView;
    private boolean splashHidden = false;
    private String pendingLaunchAction = "";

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
            decor.setBackgroundColor(bg);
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

    private class ExternalAppBridge {
        @JavascriptInterface
        public boolean openBinancePay() {
            try {
                PackageManager pm = getPackageManager();
                String[] pkgs = new String[] { "com.binance.dev", "com.binance.us" };
                for (String pkg : pkgs) {
                    Intent deep = new Intent(Intent.ACTION_VIEW, Uri.parse("bnc://app.binance.com/payment/send"));
                    deep.setPackage(pkg);
                    deep.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    if (deep.resolveActivity(pm) != null) {
                        startActivity(deep);
                        return true;
                    }
                    Intent launch = pm.getLaunchIntentForPackage(pkg);
                    if (launch != null) {
                        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(launch);
                        return true;
                    }
                }
                Intent web = new Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("https://www.binance.com/es/my/wallet/account/payment/send")
                );
                web.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(web);
                return false;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean openExternalUrl(String url) {
            if (url == null || (!url.startsWith("https://") && !url.startsWith("http://"))) {
                return false;
            }
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
    }

    private class BiometricJsBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            try {
                BiometricManager bm = BiometricManager.from(MainActivity.this);
                int status = bm.canAuthenticate(
                    BiometricManager.Authenticators.BIOMETRIC_STRONG
                        | BiometricManager.Authenticators.BIOMETRIC_WEAK
                );
                return status == BiometricManager.BIOMETRIC_SUCCESS;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public void authenticate(String title, String subtitle) {
            final String safeTitle = (title != null && !title.trim().isEmpty())
                ? title.trim()
                : "Desbloquear Finanshin";
            final String safeSub = (subtitle != null && !subtitle.trim().isEmpty())
                ? subtitle.trim()
                : "Confirma tu huella para continuar";
            runOnUiThread(() -> {
                try {
                    java.util.concurrent.Executor executor = ContextCompat.getMainExecutor(MainActivity.this);
                    BiometricPrompt prompt = new BiometricPrompt(
                        MainActivity.this,
                        executor,
                        new BiometricPrompt.AuthenticationCallback() {
                            @Override
                            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                                dispatchBiometricResult(true, "");
                            }

                            @Override
                            public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                                dispatchBiometricResult(false, errString.toString());
                            }

                            @Override
                            public void onAuthenticationFailed() {
                                // Prompt stays open so the user can retry
                            }
                        }
                    );
                    BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                        .setTitle(safeTitle)
                        .setSubtitle(safeSub)
                        .setNegativeButtonText("Cancelar")
                        .setAllowedAuthenticators(
                            BiometricManager.Authenticators.BIOMETRIC_STRONG
                                | BiometricManager.Authenticators.BIOMETRIC_WEAK
                        )
                        .build();
                    prompt.authenticate(info);
                } catch (Exception e) {
                    dispatchBiometricResult(false, "No se pudo iniciar el lector de huellas.");
                }
            });
        }
    }

    private void dispatchBiometricResult(boolean ok, String message) {
        try {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            String escaped = message == null ? "" : message
                .replace("\\", "\\\\")
                .replace("'", "\\'")
                .replace("\n", " ");
            String js = "window.__financeBiometricCallback && window.__financeBiometricCallback("
                + (ok ? "true" : "false") + ", '" + escaped + "');";
            getBridge().getWebView().post(() -> getBridge().getWebView().evaluateJavascript(js, null));
        } catch (Exception ignored) {}
    }

    private class LaunchActionBridge {
        @JavascriptInterface
        public String consumePendingAction() {
            String act = pendingLaunchAction == null ? "" : pendingLaunchAction;
            pendingLaunchAction = "";
            return act;
        }
    }

    private void captureIntentAction(Intent intent, boolean dispatchImmediately) {
        if (intent == null) return;
        String action = intent.getStringExtra("open_action");
        if (action == null || action.trim().isEmpty()) return;
        pendingLaunchAction = action.trim();
        intent.removeExtra("open_action");
        if (dispatchImmediately && getBridge() != null && getBridge().getWebView() != null) {
            final String safe = pendingLaunchAction.replace("'", "");
            String js = "window.__financeOnNativeAction && window.__financeOnNativeAction('" + safe + "');";
            getBridge().getWebView().post(() -> getBridge().getWebView().evaluateJavascript(js, null));
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureIntentAction(intent, true);
    }

    @Override
    public void onResume() {
        super.onResume();
        new Thread(() -> {
            try {
                RatesSyncHelper.ensureFcmTopicsSubscribed(getApplicationContext());
            } catch (Exception ignored) {}
        }, "finanshin-fcm-check").start();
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
        captureIntentAction(getIntent(), false);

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
                ViewCompat.setOnApplyWindowInsetsListener(content, (v, insets) -> {
                    Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
                    Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
                    v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
                    return insets;
                });
                ViewCompat.requestApplyInsets(content);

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
                webView.addJavascriptInterface(new ExternalAppBridge(), "FinanceExternal");
                webView.addJavascriptInterface(new BiometricJsBridge(), "FinanceBiometric");
                webView.addJavascriptInterface(new LaunchActionBridge(), "FinanceLaunch");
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
