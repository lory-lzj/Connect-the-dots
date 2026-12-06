package com.connectyourdots.app;

import java.net.URI;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class XhsUrlPolicy {
    private static final Pattern NOTE = Pattern.compile("^/(?:explore|discovery/item|search_result)/([a-fA-F0-9]{24})/?$");
    private static URI parse(String url) {
        try {
            if (url == null || url.length() > 2000 || url.indexOf('\\') >= 0) return null;
            URI uri = new URI(url);
            if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null || (uri.getPort() != -1 && uri.getPort() != 443)) return null;
            return uri;
        } catch (Exception error) { return null; }
    }
    public static String noteId(String url) {
        URI uri = parse(url);
        if (uri == null || !("www.xiaohongshu.com".equalsIgnoreCase(uri.getHost()) || "xiaohongshu.com".equalsIgnoreCase(uri.getHost()))) return null;
        Matcher match = NOTE.matcher(uri.getPath());
        return match.matches() ? match.group(1).toLowerCase(Locale.ROOT) : null;
    }
    public static boolean isNoteUrl(String url) {
        URI uri = parse(url);
        return uri != null && (noteId(url) != null || ("xhslink.com".equalsIgnoreCase(uri.getHost()) && uri.getPath() != null && uri.getPath().length() > 1));
    }
    public static boolean isAllowedNavigation(String url, String expectedId) {
        return isNoteUrl(url) && (expectedId == null || expectedId.equals(noteId(url)));
    }
    public static boolean isLoginPage(String url) {
        URI uri = parse(url);
        return uri != null && ("www.xiaohongshu.com".equalsIgnoreCase(uri.getHost()) || "xiaohongshu.com".equalsIgnoreCase(uri.getHost())) && "/login".equals(uri.getPath());
    }
    public static boolean isAllowedResource(String url) {
        URI uri = parse(url);
        if (uri == null) return false;
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        return host.equals("xhslink.com") || host.equals("xiaohongshu.com") || host.endsWith(".xiaohongshu.com") || host.equals("xhscdn.com") || host.endsWith(".xhscdn.com");
    }
}
