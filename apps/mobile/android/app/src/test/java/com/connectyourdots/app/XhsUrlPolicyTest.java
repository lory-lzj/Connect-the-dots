package com.connectyourdots.app;

import org.junit.Test;
import static org.junit.Assert.*;

public class XhsUrlPolicyTest {
    private static final String ID = "69717b9f0000000021031a4f";
    @Test public void acceptsNotePathsAndShareLinks() {
        for (String path : new String[]{"explore", "discovery/item", "search_result"}) {
            assertTrue(XhsUrlPolicy.isNoteUrl("https://www.xiaohongshu.com/" + path + "/" + ID + "?xsec_token=a%2Bb"));
        }
        assertTrue(XhsUrlPolicy.isNoteUrl("https://xhslink.com/a/share"));
    }
    @Test public void rejectsCredentialsPrivateTargetsAndWrongPaths() {
        for (String url : new String[]{"file:///a", "http://www.xiaohongshu.com/explore/" + ID,
                "https://user:pass@www.xiaohongshu.com/explore/" + ID,
                "https://www.xiaohongshu.com:444/explore/" + ID,
                "https://www.xiaohongshu.com.evil.test/explore/" + ID,
                "https://127.0.0.1/explore/" + ID,
                "https://www.xiaohongshu.com/search_result?keyword=abc"}) {
            assertFalse(url, XhsUrlPolicy.isNoteUrl(url));
        }
    }
    @Test public void fixesOriginalNoteIdentityAndChecksDomainBoundaries() {
        assertEquals(ID, XhsUrlPolicy.noteId("https://www.xiaohongshu.com/explore/" + ID));
        assertTrue(XhsUrlPolicy.isAllowedNavigation("https://www.xiaohongshu.com/explore/" + ID, ID));
        assertFalse(XhsUrlPolicy.isAllowedNavigation("https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa", ID));
        assertTrue(XhsUrlPolicy.isAllowedResource("https://fe-static.xhscdn.com/script.js"));
        assertFalse(XhsUrlPolicy.isAllowedResource("https://xhscdn.com.evil.test/script.js"));
    }
    @Test public void recognizesLoginRedirectWithoutAllowingOtherSites() {
        assertTrue(XhsUrlPolicy.isLoginPage("https://www.xiaohongshu.com/login?redirectPath=test"));
        assertFalse(XhsUrlPolicy.isLoginPage("https://www.xiaohongshu.com.evil.test/login"));
        assertFalse(XhsUrlPolicy.isLoginPage("https://www.xiaohongshu.com/explore/" + ID));
    }
}
