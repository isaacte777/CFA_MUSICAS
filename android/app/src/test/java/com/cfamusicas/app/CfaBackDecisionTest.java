package com.cfamusicas.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class CfaBackDecisionTest {
    @Test public void aHandledSheetNeverReachesTheLauncher() {
        assertEquals(CfaBackDecision.Action.KEEP_OPEN, CfaBackDecision.fromWebResult("\"handled\"", true));
        assertEquals(CfaBackDecision.Action.KEEP_OPEN, CfaBackDecision.fromWebResult("\"handled\"", false));
    }

    @Test public void onlyExplicitHomeMayLeaveTheApp() {
        assertEquals(CfaBackDecision.Action.RETURN_TO_LAUNCHER, CfaBackDecision.fromWebResult("\"home\"", false));
        assertEquals(CfaBackDecision.Action.KEEP_OPEN, CfaBackDecision.fromWebResult(null, false));
        assertEquals(CfaBackDecision.Action.KEEP_OPEN, CfaBackDecision.fromWebResult("\"unready\"", false));
    }

    @Test public void olderOrUnreadyWebPageCanUseItsExistingHistory() {
        assertEquals(CfaBackDecision.Action.GO_BACK_IN_WEBVIEW, CfaBackDecision.fromWebResult("\"unready\"", true));
        assertTrue(CfaBackDecision.script(true).contains("window.__cfaAndroidBack(true)"));
        assertTrue(CfaBackDecision.script(false).contains("window.__cfaAndroidBack(false)"));
    }
}
