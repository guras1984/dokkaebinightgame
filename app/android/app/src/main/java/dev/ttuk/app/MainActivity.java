package dev.ttuk.app;

import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.webkit.WebView;
import com.getcapacitor.WebViewListener;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/** 뚝: the whole screen is the game — no status bar, no navigation bar (swipe from the edge to show them for a moment). */
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        hideBars();
        // the game draws edge to edge: don't leave room for bars or the camera hole
        View root = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> { v.setPadding(0, 0, 0, 0); return WindowInsetsCompat.CONSUMED; });
        // the game picker stands upright; a game turns the phone sideways
        if (getBridge() != null) getBridge().addWebViewListener(new WebViewListener() {
            @Override public void onPageStarted(WebView view) { orientFor(view.getUrl()); }
            @Override public void onPageCommitVisible(WebView view, String url) { orientFor(url); }
        });
        if (getBridge() != null) {
            View web = getBridge().getWebView();
            ViewCompat.setOnApplyWindowInsetsListener(web, (v, insets) -> { v.setPadding(0, 0, 0, 0); return WindowInsetsCompat.CONSUMED; });
            if (web.getParent() instanceof View) ((View) web.getParent()).setPadding(0, 0, 0, 0);
        }
        handleLogin(getIntent());
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleLogin(intent);
    }

    private void hideBars() {
        // draw under the camera hole too (otherwise a blank strip shows on that side in landscape)
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30 ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.hide(WindowInsetsCompat.Type.systemBars());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }

    private void orientFor(String url) {
        if (url == null) return;
        Uri u = Uri.parse(url);
        String path = u.getPath() == null ? "/" : u.getPath();
        boolean home = path.equals("/") || path.startsWith("/app");
        int want = home ? ActivityInfo.SCREEN_ORIENTATION_USER_PORTRAIT : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
        if (getRequestedOrientation() != want) runOnUiThread(() -> setRequestedOrientation(want));
    }

    /** ttuk://login#login=<token> → open the game page with the session (Google sign-in happens in the real browser) */
    private void handleLogin(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        Uri u = intent.getData();
        if (!"ttuk".equals(u.getScheme())) return;
        String frag = u.getEncodedFragment();
        if (frag == null || getBridge() == null) return;
        getBridge().getWebView().loadUrl("https://ttuk.pages.dev/dokkaebi/#" + frag);
    }
}
