package in.coski.learn;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.widget.ImageView;
import android.widget.LinearLayout;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;
import java.util.Arrays;

/** Use the same origin, browser sign-in and UI as the mobile website. */
public final class LauncherActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable timeout = this::useWebView;
    private boolean bound, launched;
    private final CustomTabsServiceConnection connection = new CustomTabsServiceConnection() {
        @Override public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
            if (launched || isFinishing() || isDestroyed()) return;
            try {
                client.warmup(0);
                CustomTabsSession session = client.newSession(null);
                if (session == null) {
                    useWebView();
                    return;
                }
                // The browser validates the site association before hiding its address bar.
                new TrustedWebActivityIntentBuilder(launchUrl())
                    .setToolbarColor(0xffffffff)
                    .setNavigationBarColor(0xffffffff)
                    .build(session).launchTrustedWebActivity(LauncherActivity.this);
                launched = true;
                handler.removeCallbacks(timeout);
            } catch (RuntimeException unavailable) {
                useWebView();
            }
        }
        @Override public void onServiceDisconnected(ComponentName name) {
            if (!launched) useWebView();
        }
    };

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (saved != null && saved.getBoolean("launched")) {
            finish();
            return;
        }
        LinearLayout panel = new LinearLayout(this);
        panel.setGravity(Gravity.CENTER);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.mark);
        logo.setContentDescription("COSKI");
        float density = getResources().getDisplayMetrics().density;
        panel.addView(logo, Math.round(128*density), Math.round(42*density));
        setContentView(panel);
        try {
            String provider = CustomTabsClient.getPackageName(this, Arrays.asList("com.android.chrome"));
            bound = provider != null && CustomTabsClient.bindCustomTabsService(this, provider, connection);
        } catch (RuntimeException unavailable) {
            bound = false;
        }
        if (bound) handler.postDelayed(timeout, 5000);
        else useWebView();
    }

    private Uri launchUrl() {
        Uri link = getIntent().getData();
        if (link != null && "https".equals(link.getScheme())
                && "coski-azure.vercel.app".equals(link.getHost())
                && (link.getPort() == -1 || link.getPort() == 443)
                && "/portal.html".equals(link.getPath())) return link;
        return Uri.parse(MainActivity.SITE + "/");
    }

    private void useWebView() {
        if (launched || isFinishing() || isDestroyed()) return;
        handler.removeCallbacks(timeout);
        launched = true;
        startActivity(new Intent(this, MainActivity.class).setData(launchUrl()));
        finish();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        state.putBoolean("launched", launched);
        super.onSaveInstanceState(state);
    }

    @Override protected void onRestart() {
        super.onRestart();
        if (launched) finish();
    }

    @Override protected void onDestroy() {
        handler.removeCallbacks(timeout);
        if (bound) unbindService(connection);
        super.onDestroy();
    }
}
