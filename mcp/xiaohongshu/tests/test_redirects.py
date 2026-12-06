import asyncio
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import extractor as api

ID = '69717b9f0000000021031a4f'
NOTE = 'https://www.xiaohongshu.com/explore/' + ID
OTHER = 'https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa'


class Response:
    def __init__(self, status, location=None):
        self.status = status
        self.headers = {'location': location} if location else {}
    async def dispose(self):
        pass


class RedirectTests(unittest.IsolatedAsyncioTestCase):
    async def resolve(self, start, responses):
        function = getattr(api, 'resolve_note_url', None)
        self.assertTrue(callable(function), '需要在访问每一跳之前校验重定向')
        self.visited = []
        async def public(url, **kwargs):
            api.parse_input(url)
        test = self
        class Request:
            async def get(self, url, **kwargs):
                test.assertEqual(kwargs['max_redirects'], 0)
                test.visited.append(url)
                return responses[url]
        with patch.object(api, 'ensure_public_target', public):
            return await function(Request(), start)

    async def test_short_link_resolves_only_after_validated_hops(self):
        start = 'https://xhslink.com/a/test'
        self.assertEqual(await self.resolve(start, {start: Response(302, NOTE), NOTE: Response(200)}), NOTE)
        self.assertEqual(self.visited, [start, NOTE])

    async def test_short_link_cannot_visit_private_redirect(self):
        start = 'https://xhslink.com/a/test'
        with self.assertRaises(api.ExtractionError):
            await self.resolve(start, {start: Response(302, 'https://127.0.0.1/private')})
        self.assertEqual(self.visited, [start])

    async def test_direct_note_cannot_redirect_to_different_note(self):
        with self.assertRaises(api.ExtractionError) as caught:
            await self.resolve(NOTE, {NOTE: Response(302, OTHER)})
        self.assertEqual(caught.exception.code, 'NOTE_UNAVAILABLE')
        self.assertEqual(self.visited, [NOTE])

    async def test_redirect_loop_is_bounded(self):
        start = 'https://xhslink.com/a/test'
        with self.assertRaises(api.ExtractionError):
            await self.resolve(start, {start: Response(302, start)})
        self.assertEqual(len(self.visited), 1)

    async def test_browser_resource_fetch_never_automatically_follows_redirects(self):
        function = getattr(api, 'fetch_route_response', None)
        self.assertTrue(callable(function), '浏览器资源需要关闭自动跟随重定向')
        test = self
        class Route:
            async def fetch(self, **kwargs):
                test.assertEqual(kwargs['max_redirects'], 0)
                return Response(302, 'https://127.0.0.1/private')
        status, headers, body = await function(Route())
        self.assertEqual(status, 302)
        self.assertEqual(body, b'')

    async def test_driver_stops_even_when_browser_close_raises(self):
        function = getattr(api, 'close_browser', None)
        self.assertTrue(callable(function), '浏览器清理失败也必须停止驱动')
        stopped = []
        class Browser:
            async def close(self):
                raise RuntimeError('close failed')
        class Owner:
            async def stop(self):
                stopped.append(True)
        await function(Browser(), Owner())
        self.assertEqual(stopped, [True])


if __name__ == '__main__':
    unittest.main()
