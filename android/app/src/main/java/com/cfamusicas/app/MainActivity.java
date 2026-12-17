package com.cfamusicas.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean handlingBack;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // The Capacitor App plugin's default Back callback is disabled for this APK.
        // Do not let Android exit the Activity before the WebView resolves the action.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                handleCfaBack();
            }
        });
    }

    private void handleCfaBack() {
        if (handlingBack || getBridge() == null) return;
        WebView webView = getBridge().getWebView();
        if (webView == null) return;

        handlingBack = true;
        webView.evaluateJavascript(CfaBackDecision.script(webView.canGoBack()), result -> {
            handlingBack = false;
            if (isFinishing() || isDestroyed()) return;

            switch (CfaBackDecision.fromWebResult(result, webView.canGoBack())) {
                case GO_BACK_IN_WEBVIEW:
                    webView.goBack();
                    break;
                case RETURN_TO_LAUNCHER:
                    moveTaskToBack(true);
                    break;
                case KEEP_OPEN:
                    break;
            }
        });
    }
}
