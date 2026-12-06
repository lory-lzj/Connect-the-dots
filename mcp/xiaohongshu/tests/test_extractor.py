import asyncio
import importlib
import io
import json
import os
from pathlib import Path
import sys
import unittest
from contextlib import redirect_stderr
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH', str(ROOT.parents[1] / '.tools' / 'xhs-browsers'))
from playwright.async_api import async_playwright

ID = '69717b9f0000000021031a4f'
URL = f'https://www.xiaohongshu.com/explore/{ID}?xsec_token=fixture'


class ExtractorTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        try:
            self.api = importlib.import_module('extractor')
        except ModuleNotFoundError:
            self.fail('浏览器正文提取尚未实现')
        self.pw = await async_playwright().start()
        self.browser = await self.pw.chromium.launch()
        self.context = await self.browser.new_context(service_workers='block')
        self.page = await self.context.new_page()

    async def asyncTearDown(self):
        if hasattr(self, 'browser'):
            await self.browser.close()
            await self.pw.stop()

    async def read(self, html):
        await self.page.set_content(html)
        return await self.api.extract_from_page(self.page, URL, wait_ms=300)

    async def test_dom_keeps_paragraphs_emoji_short_body_and_excludes_comments(self):
        result = await self.read('<h1 id="detail-title">营销笔记</h1><div id="detail-desc">短句😀<br>下一段</div><div class="comments-container">不要提取评论</div>')
        self.assertEqual(result['bodyText'], '短句😀\n下一段')
        self.assertNotIn('评论', result['content'])
        self.assertEqual(result['status'], 'complete')
        self.assertEqual(result['noteId'], ID)

    async def test_state_selects_matching_note_not_recommendation(self):
        state = {'note': {'noteDetailMap': {
            'other': {'note': {'noteId': 'aaaaaaaaaaaaaaaaaaaaaaaa', 'title': '推荐', 'desc': '错误内容'}},
            ID: {'note': {'noteId': ID, 'title': '目标', 'desc': '第一段\n\n第二段 #产品营销'}}}}}
        result = await self.read('<script>window.__INITIAL_STATE__=' + json.dumps(state, ensure_ascii=False) + '</script>')
        self.assertEqual(result['title'], '目标')
        self.assertEqual(result['bodyText'], '第一段\n\n第二段 #产品营销')
        self.assertEqual(result['method'], 'initial-state')

    async def test_wrong_note_identity_is_rejected(self):
        state = {'note': {'noteDetailMap': {ID: {'note': {'noteId': 'aaaaaaaaaaaaaaaaaaaaaaaa', 'desc': '不是目标'}}}}}
        with self.assertRaises(self.api.ExtractionError):
            await self.read('<script>window.__INITIAL_STATE__=' + json.dumps(state) + '</script><div id="detail-desc">同样不应取</div>')

    async def test_login_verification_and_deleted_are_not_body(self):
        for html, expected in [('<div class="login-container">扫码登录</div>', 'LOGIN_REQUIRED'),
                               ('<div>请完成安全验证</div>', 'VERIFICATION_REQUIRED'),
                               ('<div>当前笔记暂时无法浏览</div>', 'NOTE_UNAVAILABLE')]:
            with self.subTest(html=html), self.assertRaises(self.api.ExtractionError) as caught:
                await self.read(html)
            self.assertEqual(caught.exception.code, expected)

    async def test_title_only_and_image_only_are_not_success(self):
        for html in ['<h1 id="detail-title">只有标题</h1>', '<img alt="图片内文案不应充当正文">']:
            with self.assertRaises(self.api.ExtractionError) as caught:
                await self.read(html)
            self.assertEqual(caught.exception.code, 'NO_BODY_TEXT')

    async def test_oversize_body_reports_partial_without_splitting_emoji(self):
        result = await self.read('<div id="detail-desc">' + '😀' * 10001 + '</div>')
        self.assertEqual(result['status'], 'partial')
        self.assertEqual(len(result['bodyText']), 10000)
        self.assertEqual(result['warnings'][0]['code'], 'TEXT_TRUNCATED')

    async def test_waits_for_delayed_body(self):
        result = await self.read('<script>setTimeout(()=>{let p=document.createElement("div");p.id="detail-desc";p.textContent="稍后加载的正文";document.body.append(p)},60)</script>')
        self.assertEqual(result['bodyText'], '稍后加载的正文')

    async def test_full_navigation_blocks_images_and_closes_context(self):
        requested_images = []
        async def public(*args, **kwargs):
            return None
        async def resolved(request, url):
            return url
        async def fixture(route):
            if route.request.resource_type == 'image':
                requested_images.append(route.request.url)
            return 200, {'content-type': 'text/html; charset=utf-8'}, '<div id="detail-desc">路由中的正文</div><img src="https://www.xiaohongshu.com/image.png">'.encode('utf-8')
        reader = self.api.NoteExtractor()
        with patch.object(self.api, 'ensure_public_target', public), patch.object(self.api, 'resolve_note_url', resolved), patch.object(self.api, 'fetch_route_response', fixture):
            result = await reader.read_in_context(self.context, URL, wait_ms=300)
        self.assertEqual(result['bodyText'], '路由中的正文')
        self.assertEqual(requested_images, [])
        self.assertEqual(len(self.context.pages), 1)  # only the test's own page remains

    async def test_browser_shutdown_even_when_reading_fails(self):
        reader = self.api.NoteExtractor(timeout_seconds=0.1)
        closed = []
        class FakeBrowser:
            async def new_context(self, **kwargs):
                await asyncio.sleep(1)
            async def close(self):
                closed.append(True)
        async def launch(**kwargs):
            return FakeBrowser()
        with patch.object(self.api, 'launch_browser', launch), self.assertRaises(self.api.ExtractionError) as caught:
            await reader.extract(URL)
        self.assertEqual(caught.exception.code, 'TIMEOUT')
        self.assertEqual(closed, [True])

    async def test_resource_failure_does_not_leak_request_headers_to_stderr(self):
        from playwright.async_api import Error
        async def public(*args, **kwargs):
            return None
        async def resolved(request, url):
            return url
        async def fixture(route):
            if route.request.resource_type == 'script':
                raise Error('sensitive-cookie=must-not-be-logged')
            return 200, {'content-type': 'text/html; charset=utf-8'}, b'<script src="https://www.xiaohongshu.com/resource.js"></script><div id="detail-desc">safe body</div>'
        captured = io.StringIO()
        with redirect_stderr(captured), patch.object(self.api, 'ensure_public_target', public), patch.object(self.api, 'resolve_note_url', resolved), patch.object(self.api, 'fetch_route_response', fixture):
            result = await self.api.NoteExtractor().read_in_context(self.context, URL, wait_ms=300)
        self.assertEqual(result['bodyText'], 'safe body')
        self.assertNotIn('sensitive-cookie', captured.getvalue())


if __name__ == '__main__':
    unittest.main()
