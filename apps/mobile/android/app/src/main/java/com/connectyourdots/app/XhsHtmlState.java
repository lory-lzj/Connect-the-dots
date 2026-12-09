package com.connectyourdots.app;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Extracts only a JSON-compatible literal, never executes a website's script. */
public final class XhsHtmlState {
    private static final Pattern START = Pattern.compile("(?:window\\.)?__INITIAL_STATE__\\s*=\\s*");
    public static String extract(String html) {
        Matcher match = START.matcher(html);
        if (!match.find()) return null;
        int start = match.end();
        if (start >= html.length() || html.charAt(start) != '{') return null;
        StringBuilder result = new StringBuilder();
        boolean quoted = false, escaped = false;
        int depth = 0;
        for (int i = start; i < html.length(); i++) {
            char c = html.charAt(i);
            if (quoted) {
                result.append(c);
                if (escaped) escaped = false;
                else if (c == '\\') escaped = true;
                else if (c == '"') quoted = false;
                continue;
            }
            if (c == '"') { quoted = true; result.append(c); continue; }
            if (Character.isLetter(c) || c == '_' || c == '$') {
                int end = i + 1;
                while (end < html.length() && (Character.isLetterOrDigit(html.charAt(end)) || html.charAt(end) == '_' || html.charAt(end) == '$')) end++;
                String token = html.substring(i, end);
                if (token.equals("undefined")) result.append("null");
                else if (token.equals("null") || token.equals("true") || token.equals("false")) result.append(token);
                else return null;
                i = end - 1; continue;
            }
            if (c == '-' || Character.isDigit(c)) {
                int end = i + 1;
                while (end < html.length() && "0123456789.eE+-".indexOf(html.charAt(end)) >= 0) end++;
                result.append(html, i, end); i = end - 1; continue;
            }
            if (!(Character.isWhitespace(c) || "{}[],:".indexOf(c) >= 0)) return null;
            result.append(c);
            if (c == '{') depth++;
            if (c == '}' && --depth == 0) return result.toString();
        }
        return null;
    }
}
