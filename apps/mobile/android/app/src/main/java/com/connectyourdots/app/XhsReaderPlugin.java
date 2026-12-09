package com.connectyourdots.app;

import android.annotation.SuppressLint;
import android.graphics.Bitmap;
import android.net.http.SslError;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayInputStream;
import java.util.HashMap;
import org.json.JSONObject;
import org.json.JSONTokener;

/** Dedicated reader: no Capacitor bridge, downloads, file access, images or OCR. */
@CapacitorPlugin(name = "XhsReader")
public class XhsReaderPlugin extends Plugin {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private WebView reader;
    private PluginCall pending;
    private String expectedId;
    private String script;
    private long pageReadyAt;
    private int navigations;
    private Runnable poll;
    private Runnable timeout;
    private String publicState;
    private String sourceUrl;

    @PluginMethod public void cancelRead(PluginCall call) {
        getActivity().runOnUiThread(() -> { fail("读取已取消。", "CANCELLED"); call.resolve(); });
    }

    @PluginMethod
    public void readNote(PluginCall call) {
        String url = call.getString("url");
        String code = call.getString("extractorScript");
        if (!XhsUrlPolicy.isNoteUrl(url) || code == null || code.length() > 12000 || !code.contains("__INITIAL_STATE__")) {
            call.reject("请提供有效的小红书笔记链接。", "INVALID_INPUT");
            return;
        }
        getActivity().runOnUiThread(() -> begin(call, url, code));
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void begin(PluginCall call, String url, String code) {
        if (pending != null) { call.reject("正在读取另一篇笔记，请稍后重试。", "SERVICE_BUSY"); return; }
        pending = call;
        expectedId = XhsUrlPolicy.noteId(url);
        script = code;
        publicState = null;
        sourceUrl = null;
        navigations = 0;
        reader = new WebView(getActivity());
        reader.setAlpha(0f);
        reader.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        WebSettings settings = reader.getSettings();
        // Load the server response without running website scripts or login redirects.
        settings.setJavaScriptEnabled(false);
        settings.setDomStorageEnabled(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setBlockNetworkImage(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setUserAgentString("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36");
        reader.setDownloadListener((u, a, d, m, n) -> fail("不支持下载文件，请使用笔记链接。", "UNSUPPORTED_URL"));
        reader.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return !XhsUrlPolicy.isAllowedResource(request.getUrl().toString());
                if (XhsUrlPolicy.isLoginPage(request.getUrl().toString())) {
                    fail("这篇笔记需要登录，可手动粘贴原文。", "LOGIN_REQUIRED");
                    return true;
                }
                if (!XhsUrlPolicy.isAllowedNavigation(request.getUrl().toString(), expectedId)) {
                    fail("页面跳转到了其他内容，已停止读取。", "NOTE_UNAVAILABLE");
                    return true;
                }
                return false;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String target = request.getUrl().toString();
                if (!XhsUrlPolicy.isAllowedResource(target) || (request.isForMainFrame() && !XhsUrlPolicy.isAllowedNavigation(target, expectedId))) {
                    return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
                }
                return null;
            }
            @Override public void onPageStarted(WebView view, String target, Bitmap icon) {
                if (pending == null) return;
                if (++navigations > 6 || !XhsUrlPolicy.isAllowedNavigation(target, expectedId)) {
                    fail("链接跳转无效或不是目标笔记。", "NOTE_UNAVAILABLE"); return;
                }
                String found = XhsUrlPolicy.noteId(target);
                if (expectedId == null && found != null) expectedId = found;
                if (found != null) sourceUrl = target;
                pageReadyAt = SystemClock.elapsedRealtime();
            }
            @Override public void onPageFinished(WebView view, String target) {
                if (pending == null || reader != view || expectedId == null || !XhsUrlPolicy.isAllowedNavigation(target, expectedId)) return;
                // Enabling JS does not execute script tags that were parsed while disabled.
                // Only our own query and JSON.parse are evaluated below.
                view.getSettings().setJavaScriptEnabled(true);
                final PluginCall owner = pending;
                view.evaluateJavascript("JSON.stringify((Array.from(document.scripts).map(s=>s.textContent).find(s=>s.includes('__INITIAL_STATE__'))||'').slice(0,2097153))", raw -> {
                    if (pending != owner || reader != view) return;
                    try {
                        Object text = new JSONTokener(raw).nextValue();
                        String state = text instanceof String ? XhsHtmlState.extract((String) text) : null;
                        if (text instanceof String && ((String) text).length() > 2097152) { fail("网页内容过大，可手动粘贴正文。", "LIMIT_EXCEEDED"); return; }
                        publicState = state == null ? "{}" : state;
                        new JSONObject(publicState);
                        view.evaluateJavascript("window.__INITIAL_STATE__=JSON.parse(" + JSONObject.quote(publicState) + ")", ignored -> schedulePoll());
                    } catch (Exception error) { fail("网页正文数据暂时无法解析，可手动粘贴原文。", "INVALID_RESPONSE"); }
                });
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) fail("网页连接失败，请检查网络后重试。", "NETWORK_UNAVAILABLE");
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse error) {
                if (request.isForMainFrame() && error.getStatusCode() >= 400) fail("笔记暂时无法访问，请检查链接。", "NOTE_UNAVAILABLE");
            }
            @Override public void onReceivedSslError(WebView view, SslErrorHandler ssl, SslError error) {
                ssl.cancel(); fail("网页安全连接失败，请检查网络后重试。", "NETWORK_UNAVAILABLE");
            }
        });
        ViewGroup root = getActivity().findViewById(android.R.id.content);
        root.addView(reader, 0, new FrameLayout.LayoutParams(1, 1));
        timeout = () -> fail("读取超时，可重试或手动粘贴文案。", "TIMEOUT");
        handler.postDelayed(timeout, 60000);
        reader.loadUrl(url);
    }

    private void schedulePoll() {
        if (pending == null || reader == null || expectedId == null) return;
        if (poll != null) handler.removeCallbacks(poll);
        poll = this::evaluate;
        handler.postDelayed(poll, 200);
    }

    private void evaluate() {
        if (pending == null || reader == null || expectedId == null) return;
        final WebView current = reader;
        final PluginCall currentCall = pending;
        final String targetId = expectedId;
        String expression = "JSON.stringify((" + script + ")({noteId:" + JSONObject.quote(targetId) + "}))";
        current.evaluateJavascript(expression, raw -> {
            if (pending != currentCall || reader != current) return;
            try {
                Object decoded = new JSONTokener(raw).nextValue();
                JSONObject value = new JSONObject(decoded instanceof String ? (String) decoded : "{}");
                String error = value.optString("error");
                if (!error.isEmpty()) {
                    String message = "LOGIN_REQUIRED".equals(error) ? "这篇笔记需要登录，可手动粘贴原文。" : "VERIFICATION_REQUIRED".equals(error) ? "小红书要求验证，可稍后重试或粘贴原文。" : "这篇笔记暂时无法读取。";
                    fail(message, error); return;
                }
                String body = value.optString("body").trim();
                if (body.isEmpty()) {
                    if (SystemClock.elapsedRealtime() - pageReadyAt > 18000) {
                        fail("没有读取到正文，第一版暂不识别图片内文字。", "NO_BODY_TEXT");
                    }
                    else schedulePoll();
                    return;
                }
                String finalUrl = sourceUrl;
                if (!XhsUrlPolicy.isAllowedNavigation(finalUrl, targetId)) { fail("目标笔记不匹配，已停止读取。", "NOTE_UNAVAILABLE"); return; }
                boolean truncated = body.length() > 20000;
                if (truncated) {
                    int end = Character.isHighSurrogate(body.charAt(19999)) ? 19999 : 20000;
                    body = body.substring(0, end);
                }
                JSObject result = new JSObject();
                result.put("title", value.optString("title"));
                result.put("bodyText", body);
                result.put("sourceUrl", finalUrl);
                result.put("noteId", targetId);
                result.put("status", truncated ? "partial" : "complete");
                currentCall.resolve(result);
                cleanup();
            } catch (Exception error) { fail("网页结果暂时无法解析，可重试或手动粘贴文案。", "INVALID_RESPONSE"); }
        });
    }

    private void fail(String message, String code) {
        if (Looper.myLooper() != Looper.getMainLooper()) { handler.post(() -> fail(message, code)); return; }
        if (pending != null) pending.reject(message, code);
        cleanup();
    }
    private void cleanup() {
        pending = null;
        if (poll != null) handler.removeCallbacks(poll);
        if (timeout != null) handler.removeCallbacks(timeout);
        if (reader != null) {
            WebView old = reader;
            reader = null;
            old.stopLoading();
            old.setWebViewClient(new WebViewClient());
            if (old.getParent() instanceof ViewGroup) ((ViewGroup) old.getParent()).removeView(old);
            old.clearCache(true);
            old.destroy();
        }
    }
    @Override protected void handleOnDestroy() { fail("读取已取消。", "CANCELLED"); }
}
