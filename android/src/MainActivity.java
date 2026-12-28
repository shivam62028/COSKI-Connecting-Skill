package in.coski.learn;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import java.util.ArrayList;

/** Shows the COSKI site full screen and adds what a web page cannot do on Android. */
public class MainActivity extends Activity {
    static final String SITE="https://coski-azure.vercel.app";
    private static final int PICK_VIDEO = 10;
    private static final int CALL_MEDIA = 11;
    private static final int OLDEST_WEBVIEW = 88;
    private static final int NAVY = 0xff14263e, CORAL = 0xffff8058, SLATE = 0xff4d6178;

    private final Handler main = new Handler(Looper.getMainLooper());
    private Uri site;
    private FrameLayout root, holder;
    private View topBar, bottomBar, cover, problem, fullscreen;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private PermissionRequest pendingCallMedia;
    private Uri recording;
    private String startUrl;
    private int insetLeft, insetTop, insetRight, insetBottom, keyboard;
    private int topColor = NAVY, bottomColor = NAVY;
    private boolean fullBleed;
    private long lastRendererCrash;
    // Set by the page before it opens the camera.
    private volatile int limitSeconds = 90, limitMegabytes = 30;

    private final ConnectivityManager.NetworkCallback online = new ConnectivityManager.NetworkCallback() {
        @Override public void onAvailable(Network network) {
            main.post(new Runnable() { public void run() { if (problem != null && startUrl != null) reload(); } });
        }
    };

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        site = Uri.parse(SITE);
        buildLayout();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, new OnBackInvokedCallback() {
                public void onBackInvoked() { back(); }
            });
        }
        if (webViewTooOld()) {
            showProblem("Update Android System WebView", "COSKI needs a newer version to show videos. Update it in the Play Store, then open COSKI again.",
                "Open Play Store", new Runnable() { public void run() { open(Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.webview")); } });
            return;
        }
        String restored = saved == null ? null : saved.getString("url");
        startUrl = restored != null && trusted(Uri.parse(restored)) ? restored : linkFrom(getIntent());
        createWeb();
        web.loadUrl(startUrl);
    }

    /* Layout: bar-coloured strips behind the system bars, the page between them, then the launch cover. */
    private void buildLayout() {
        root = new FrameLayout(this);
        holder = new FrameLayout(this);
        topBar = new View(this);
        bottomBar = new View(this);
        root.addView(holder, match());
        root.addView(topBar, new FrameLayout.LayoutParams(-1, 0, Gravity.TOP));
        root.addView(bottomBar, new FrameLayout.LayoutParams(-1, 0, Gravity.BOTTOM));
        FrameLayout launch = new FrameLayout(this);
        launch.setBackgroundColor(NAVY);
        launch.setClickable(true);
        ImageView mark = new ImageView(this);
        mark.setImageResource(R.drawable.mark);
        mark.setContentDescription(getString(R.string.app_name));
        launch.addView(mark, new FrameLayout.LayoutParams(dp(288), dp(288), Gravity.CENTER));
        final ProgressBar spinner = new ProgressBar(this);
        spinner.setIndeterminateTintList(ColorStateList.valueOf(CORAL));
        spinner.setVisibility(View.INVISIBLE);
        FrameLayout.LayoutParams low = new FrameLayout.LayoutParams(dp(36), dp(36), Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        low.bottomMargin = dp(120);
        launch.addView(spinner, low);
        cover = launch;
        root.addView(launch, match());
        setContentView(root);
        // Quick starts show only the logo. Slow ones get a spinner, then a way out.
        main.postDelayed(new Runnable() { public void run() { spinner.setVisibility(View.VISIBLE); } }, 1500);
        main.postDelayed(new Runnable() { public void run() {
            if (cover != null) showProblem("COSKI is taking a while", "Your connection may be slow. You can wait a little longer or try again.", "Try again", retry());
        } }, 15000);

        // Draw behind the system bars on every version. Android 15 and later always do this.
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams window = getWindow().getAttributes();
            window.layoutInDisplayCutoutMode = 1; // Use the area beside the camera cutout.
            getWindow().setAttributes(window);
        }
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                if (Build.VERSION.SDK_INT >= 30) {
                    android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    insetLeft = bars.left; insetTop = bars.top; insetRight = bars.right; insetBottom = bars.bottom;
                    keyboard = insets.getInsets(WindowInsets.Type.ime()).bottom;
                } else {
                    insetLeft = insets.getSystemWindowInsetLeft(); insetTop = insets.getSystemWindowInsetTop();
                    insetRight = insets.getSystemWindowInsetRight();
                    insetBottom = Math.min(insets.getSystemWindowInsetBottom(), insets.getStableInsetBottom());
                    keyboard = insets.getSystemWindowInsetBottom() > insetBottom ? insets.getSystemWindowInsetBottom() : 0;
                }
                applyChrome();
                return insets.consumeSystemWindowInsets();
            }
        });
        applyChrome();
    }

    private void applyChrome() {
        boolean covered = cover != null, edge = fullBleed && !covered && problem == null;
        int top = covered ? NAVY : problem != null ? Color.WHITE : topColor;
        int bottom = covered ? NAVY : problem != null ? Color.WHITE : bottomColor;
        root.setBackgroundColor(bottom);
        topBar.setBackgroundColor(edge ? Color.TRANSPARENT : top);
        bottomBar.setBackgroundColor(edge ? Color.TRANSPARENT : bottom);
        height(topBar, insetTop);
        height(bottomBar, insetBottom);
        int padBottom = keyboard > 0 ? keyboard : edge ? 0 : insetBottom;
        holder.setPadding(insetLeft, edge ? 0 : insetTop, insetRight, padBottom);
        setBarIcons(!dark(top), !dark(bottom));
        sendInsets(edge);
    }

    /** In full-bleed screens the page draws under the bars, so it needs to know how tall they are. */
    private void sendInsets(boolean edge) {
        if (web == null) return;
        float density = getResources().getDisplayMetrics().density;
        int top = edge ? Math.round(insetTop / density) : 0, bottom = edge && keyboard == 0 ? Math.round(insetBottom / density) : 0;
        web.evaluateJavascript("(function(s){s.setProperty('--app-top','" + top + "px');s.setProperty('--app-bottom','" + bottom + "px')})(document.documentElement.style)", null);
    }

    private void setBarIcons(boolean darkTop, boolean darkBottom) {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller == null) return;
            int status = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS, navigation = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            controller.setSystemBarsAppearance((darkTop ? status : 0) | (darkBottom ? navigation : 0), status | navigation);
            if (fullscreen != null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            } else controller.show(WindowInsets.Type.systemBars());
            return;
        }
        int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
        if (darkTop) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (darkBottom) flags |= 0x10; // SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        if (fullscreen != null) flags |= View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
        getWindow().getDecorView().setSystemUiVisibility(flags);
    }

    /* Page */
    private void createWeb() {
        web = new WebView(this);
        web.setBackgroundColor(Color.WHITE);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false); // Lets sound stay on while swiping videos.
        settings.setUserAgentString(settings.getUserAgentString() + " CoskiAndroid/2");
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.addJavascriptInterface(new Bridge(), "CoskiApp");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Browser());
        holder.addView(web, match());
    }

    private final class Pages extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (trusted(url)) return false;
            if (request.isForMainFrame() && request.hasGesture() && ("https".equals(url.getScheme()) || "mailto".equals(url.getScheme()))) open(url);
            return true;
        }
        @Override public void onPageCommitVisible(WebView view, String url) { view.setVisibility(View.VISIBLE); applyChrome(); }
        @Override public void onPageFinished(WebView view, String url) {
            CookieManager.getInstance().flush();
            // Pages report when they are ready. This covers pages that do not.
            main.postDelayed(new Runnable() { public void run() { hideCover(); } }, 2500);
        }
        @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) showOffline();
        }
        @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            if (request.isForMainFrame() && response.getStatusCode() >= 500)
                showProblem("COSKI isn’t responding", "The problem is on our side. Try again in a minute.", "Try again", retry());
        }
        // Without this, Android closes the whole app when it reclaims the page’s memory.
        @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (view != web) return true;
            exitFullscreen();
            if (view.getUrl() != null) startUrl = view.getUrl();
            holder.removeView(view);
            view.destroy();
            web = null;
            long now = System.currentTimeMillis();
            boolean repeated = now - lastRendererCrash < 60000;
            lastRendererCrash = now;
            if (repeated) showProblem("This page stopped working", "Close other apps to free some memory, then try again.", "Try again", retry());
            else reload();
            return true;
        }
    }

    private boolean trustedCallPage(PermissionRequest request) {
        if (web == null || web.getUrl() == null || !trusted(request.getOrigin())) return false;
        Uri page = Uri.parse(web.getUrl());
        return trusted(page) && "/portal.html".equals(page.getPath());
    }

    private String mediaPermission(String resource) {
        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) return Manifest.permission.RECORD_AUDIO;
        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) return Manifest.permission.CAMERA;
        return null;
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != CALL_MEDIA || pendingCallMedia == null) return;
        PermissionRequest request = pendingCallMedia;
        pendingCallMedia = null;
        if (!trustedCallPage(request)) {
            request.deny();
            return;
        }
        for (String resource : request.getResources()) {
            String permission = mediaPermission(resource);
            if (permission == null || checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) {
                request.deny();
                return;
            }
        }
        request.grant(request.getResources());
    }

    private final class Browser extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest request) {
            if (!trustedCallPage(request) || pendingCallMedia != null) {
                request.deny();
                return;
            }
            ArrayList<String> missing = new ArrayList<>();
            for (String resource : request.getResources()) {
                String permission = mediaPermission(resource);
                if (permission == null) {
                    request.deny();
                    return;
                }
                if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) missing.add(permission);
            }
            if (missing.isEmpty()) request.grant(request.getResources());
            else {
                pendingCallMedia = request;
                requestPermissions(missing.toArray(new String[0]), CALL_MEDIA);
            }
        }

        @Override public void onPermissionRequestCanceled(PermissionRequest request) {
            if (pendingCallMedia == request) pendingCallMedia = null;
        }

        // Android shows a grey play picture on every loading video unless this is replaced.
        @Override public Bitmap getDefaultVideoPoster() { return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888); }

        @Override public void onShowCustomView(View view, CustomViewCallback callback) {
            if (fullscreen != null) { callback.onCustomViewHidden(); return; }
            fullscreen = view;
            fullscreenCallback = callback;
            view.setBackgroundColor(Color.BLACK);
            root.addView(view, match());
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR);
            applyChrome();
        }
        @Override public void onHideCustomView() { exitFullscreen(); }

        @Override public boolean onJsAlert(WebView view, String url, String message, final JsResult result) { return ask(message, result, false); }
        @Override public boolean onJsConfirm(WebView view, String url, String message, final JsResult result) { return ask(message, result, true); }
        private boolean ask(String message, final JsResult result, boolean cancellable) {
            if (isFinishing()) { result.cancel(); return true; }
            AlertDialog.Builder dialog = new AlertDialog.Builder(MainActivity.this).setMessage(message)
                .setPositiveButton("OK", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int which) { result.confirm(); } })
                .setOnCancelListener(new DialogInterface.OnCancelListener() { public void onCancel(DialogInterface d) { result.cancel(); } });
            if (cancellable) dialog.setNegativeButton("Cancel", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int which) { result.cancel(); } });
            dialog.show();
            return true;
        }

        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams options) {
            if (view.getUrl() == null || !trusted(Uri.parse(view.getUrl()))) return false;
            if (chooser != null) chooser.onReceiveValue(null);
            chooser = callback;
            recording = null;
            try {
                if (options.isCaptureEnabled()) startActivityForResult(recordIntent(), PICK_VIDEO);
                else pickVideo();
            } catch (Exception error) {
                finishPicking(null);
                toast(options.isCaptureEnabled() ? "No camera app is available." : "No gallery app is available.");
            }
            return true;
        }
    }

    /* Recording and choosing videos */
    private Intent recordIntent() {
        Intent record = new Intent(MediaStore.ACTION_VIDEO_CAPTURE);
        // Ask the camera to stop at the upload limits instead of failing after recording.
        record.putExtra(MediaStore.EXTRA_DURATION_LIMIT, limitSeconds);
        record.putExtra(MediaStore.EXTRA_SIZE_LIMIT, limitMegabytes * 1024L * 1024L);
        record.putExtra(MediaStore.EXTRA_VIDEO_QUALITY, 1);
        // Before Android 10 this needs a storage permission, so the camera saves the file itself.
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Video.Media.DISPLAY_NAME, "COSKI-" + System.currentTimeMillis() + ".mp4");
            values.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
            recording = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values);
            if (recording != null) {
                record.putExtra(MediaStore.EXTRA_OUTPUT, recording);
                record.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            }
        }
        return record;
    }

    private void pickVideo() {
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                startActivityForResult(new Intent("android.provider.action.PICK_IMAGES").setType("video/mp4"), PICK_VIDEO);
                return;
            } catch (ActivityNotFoundException missing) { /* Use the file picker below. */ }
        }
        startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("video/mp4"), PICK_VIDEO);
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_VIDEO || chooser == null) return;
        Uri picked = null;
        if (result == RESULT_OK) picked = recording != null ? recording : data != null ? data.getData() : null;
        finishPicking(picked != null && "content".equals(picked.getScheme()) ? picked : null);
    }

    private void finishPicking(Uri picked) {
        if (picked == null && recording != null) {
            try { getContentResolver().delete(recording, null, null); } catch (Exception ignored) { /* Already removed. */ }
        }
        recording = null;
        ValueCallback<Uri[]> callback = chooser;
        chooser = null;
        if (callback != null) callback.onReceiveValue(picked == null ? null : new Uri[]{picked});
    }

    /** Functions the COSKI pages can call as window.CoskiApp. */
    private final class Bridge {
        @JavascriptInterface public boolean callMediaEnabled() { return true; }

        private void run(final Runnable action) {
            main.post(new Runnable() { public void run() {
                if (web != null && web.getUrl() != null && trusted(Uri.parse(web.getUrl()))) action.run();
            } });
        }
        @JavascriptInterface public void chrome(final String top, final String bottom, final boolean full) {
            run(new Runnable() { public void run() {
                try { topColor = Color.parseColor(top); bottomColor = Color.parseColor(bottom); } catch (IllegalArgumentException bad) { return; }
                fullBleed = full;
                web.setBackgroundColor(full ? topColor : Color.WHITE);
                applyChrome();
            } });
        }
        @JavascriptInterface public void setReelMode(boolean reels) { chrome(reels ? "#080f1c" : "#ffffff", reels ? "#080f1c" : "#ffffff", false); }
        @JavascriptInterface public void ready() {
            run(new Runnable() { public void run() {
                if (problem != null) { holder.removeView(problem); problem = null; applyChrome(); }
                hideCover();
            } });
        }
        @JavascriptInterface public void limit(int seconds, int megabytes) { limitSeconds = seconds; limitMegabytes = megabytes; }
        @JavascriptInterface public void busy(final boolean uploading) {
            run(new Runnable() { public void run() {
                if (uploading) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } });
        }
        @JavascriptInterface public void share(final String title, final String url) {
            run(new Runnable() { public void run() {
                if (!trusted(Uri.parse(url))) return;
                Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, title).putExtra(Intent.EXTRA_TEXT, title + "\n" + url);
                startActivity(Intent.createChooser(send, null));
            } });
        }
    }

    /* Problems */
    private Runnable retry() { return new Runnable() { public void run() { reload(); } }; }
    private void showOffline() { showProblem("You’re offline", "Check your connection. COSKI opens again as soon as you’re back online.", "Try again", retry()); }

    private void showProblem(String title, String text, String action, final Runnable onAction) {
        if (problem != null) holder.removeView(problem);
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER);
        panel.setPadding(dp(32), dp(24), dp(32), dp(24));
        panel.setBackgroundColor(Color.WHITE);
        panel.setClickable(true);
        ImageView mark = new ImageView(this);
        mark.setImageResource(R.drawable.mark);
        GradientDrawable circle = new GradientDrawable();
        circle.setShape(GradientDrawable.OVAL);
        circle.setColor(NAVY);
        mark.setBackground(circle);
        panel.addView(mark, new LinearLayout.LayoutParams(dp(108), dp(108)));
        panel.addView(text(title, 24, NAVY, true), wide(24));
        panel.addView(text(text, 16, SLATE, false), wide(8));
        Button button = new Button(this);
        button.setText(action);
        button.setAllCaps(false);
        button.setTextSize(16);
        button.setTextColor(NAVY);
        button.setTypeface(Typeface.DEFAULT_BOLD);
        button.setStateListAnimator(null);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(CORAL);
        shape.setCornerRadius(dp(12));
        button.setBackground(shape);
        button.setOnClickListener(new View.OnClickListener() { public void onClick(View view) { onAction.run(); } });
        LinearLayout.LayoutParams size = new LinearLayout.LayoutParams(dp(220), dp(50));
        size.topMargin = dp(24);
        panel.addView(button, size);
        problem = panel;
        holder.addView(panel, match());
        hideCover();
        applyChrome();
    }

    private void reload() {
        // Keep Android's own error page out of sight until COSKI loads.
        if (web != null) web.setVisibility(View.INVISIBLE);
        if (problem != null) { holder.removeView(problem); problem = null; }
        if (web == null) { createWeb(); web.loadUrl(startUrl); }
        else if (web.getUrl() != null && trusted(Uri.parse(web.getUrl()))) web.reload();
        else web.loadUrl(startUrl);
        applyChrome();
    }

    private void hideCover() {
        if (cover == null) return;
        final View old = cover;
        cover = null;
        applyChrome();
        old.setClickable(false);
        old.animate().alpha(0).setDuration(180).withEndAction(new Runnable() { public void run() { root.removeView(old); } });
    }

    /* Navigation */
    private void back() {
        if (fullscreen != null) { exitFullscreen(); return; }
        if (web == null || problem != null || cover != null) { moveTaskToBack(true); return; }
        web.evaluateJavascript("Boolean(window.coskiBack&&window.coskiBack())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) {
                if ("true".equals(handled) || web == null) return;
                if (web.canGoBack()) web.goBack(); else moveTaskToBack(true);
            }
        });
    }
    @Override public void onBackPressed() { back(); }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent.getData() == null) return;
        startUrl = linkFrom(intent);
        if (problem != null || web == null) reload(); else web.loadUrl(startUrl);
    }

    private String linkFrom(Intent intent) {
        Uri link = intent == null ? null : intent.getData();
        return link != null && trusted(link) ? link.toString() : site + "/portal.html";
    }

    private void exitFullscreen() {
        if (fullscreen == null) return;
        root.removeView(fullscreen);
        fullscreen = null;
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        applyChrome();
        if (fullscreenCallback != null) { fullscreenCallback.onCustomViewHidden(); fullscreenCallback = null; }
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (web != null && web.getUrl() != null) state.putString("url", web.getUrl());
    }
    @Override protected void onStart() {
        super.onStart();
        ((ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE)).registerDefaultNetworkCallback(online);
    }
    @Override protected void onStop() {
        ((ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE)).unregisterNetworkCallback(online);
        super.onStop();
    }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onPause() {
        if (web != null) web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }
    @Override protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        if (web != null) { holder.removeView(web); web.destroy(); web = null; }
        super.onDestroy();
    }

    /* Helpers */
    private boolean trusted(Uri url) {
        return url != null && site.getScheme().equals(url.getScheme()) && site.getHost().equals(url.getHost()) && (url.getPort() == -1 || url.getPort() == site.getPort() || url.getPort() == 443);
    }
    private boolean webViewTooOld() {
        PackageInfo info = WebView.getCurrentWebViewPackage();
        if (info == null || info.versionName == null) return false;
        try { return Integer.parseInt(info.versionName.split("\\.")[0]) < OLDEST_WEBVIEW; } catch (NumberFormatException unknown) { return false; }
    }
    private void open(Uri url) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, url)); } catch (ActivityNotFoundException missing) { toast("No app can open this link."); }
    }
    private static boolean dark(int color) { return Color.red(color) * 299 + Color.green(color) * 587 + Color.blue(color) * 114 < 140000; }
    private static void height(View view, int height) {
        ViewGroup.LayoutParams size = view.getLayoutParams();
        if (size.height != height) { size.height = height; view.setLayoutParams(size); }
    }
    private static FrameLayout.LayoutParams match() { return new FrameLayout.LayoutParams(-1, -1); }
    private LinearLayout.LayoutParams wide(int top) {
        LinearLayout.LayoutParams size = new LinearLayout.LayoutParams(-1, -2);
        size.topMargin = dp(top);
        return size;
    }
    private TextView text(String value, int size, int color, boolean bold) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setGravity(Gravity.CENTER);
        if (bold) view.setTypeface(Typeface.DEFAULT_BOLD);
        return view;
    }
    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private void toast(String message) { Toast.makeText(this, message, Toast.LENGTH_LONG).show(); }
}
