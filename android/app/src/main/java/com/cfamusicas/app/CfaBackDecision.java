package com.cfamusicas.app;

/** Shared contract with the hosted UI. A missing bridge reply never authorizes exiting. */
final class CfaBackDecision {
    enum Action { KEEP_OPEN, GO_BACK_IN_WEBVIEW, RETURN_TO_LAUNCHER }

    static String script(boolean canGoBack) {
        return "(function(){try{return typeof window.__cfaAndroidBack==='function'"
            + "?window.__cfaAndroidBack(" + canGoBack + "):'unready';}"
            + "catch(error){return 'unready';}})()";
    }

    static Action fromWebResult(String result, boolean hasWebHistory) {
        if ("\"handled\"".equals(result)) return Action.KEEP_OPEN;
        if ("\"home\"".equals(result)) return Action.RETURN_TO_LAUNCHER;
        return hasWebHistory ? Action.GO_BACK_IN_WEBVIEW : Action.KEEP_OPEN;
    }

    private CfaBackDecision() {}
}
