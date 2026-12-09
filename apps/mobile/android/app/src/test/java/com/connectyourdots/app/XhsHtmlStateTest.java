package com.connectyourdots.app;
import org.junit.Test;
import static org.junit.Assert.*;

public class XhsHtmlStateTest {
    @Test public void extractsJsonObjectAndNormalizesOnlyUndefinedTokens() {
        String html = "<script>window.__INITIAL_STATE__={\"note\":{\"desc\":\"text:undefined { } \\\"q\\\"\",\"unused\":undefined}};</script><script>location.href='/login'</script>";
        assertEquals("{\"note\":{\"desc\":\"text:undefined { } \\\"q\\\"\",\"unused\":null}}", XhsHtmlState.extract(html));
    }
    @Test public void rejectsMissingUnbalancedAndExecutableData() {
        assertNull(XhsHtmlState.extract("<div>login</div>"));
        assertNull(XhsHtmlState.extract("window.__INITIAL_STATE__={\"note\":"));
        assertNull(XhsHtmlState.extract("window.__INITIAL_STATE__={\"note\":evil()}"));
    }
    @Test public void keepsUnicodeAndEscapedLineBreaks() {
        assertEquals("{\"desc\":\"第一段\\n第二段😀\"}", XhsHtmlState.extract("window.__INITIAL_STATE__={\"desc\":\"第一段\\n第二段😀\"};"));
    }
}
