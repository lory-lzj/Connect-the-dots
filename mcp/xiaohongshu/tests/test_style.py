import importlib
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import threading
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


class StyleTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        try:
            self.api = importlib.import_module('style_client')
        except ModuleNotFoundError:
            self.fail('现有 AI 后台的风格适配尚未实现')
        self.requests = []
        self.code, self.response = 200, {'text': '语气亲切，短句表达，每段围绕一个观察展开；不复制作者经历。'}
        test = self
        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                body = self.rfile.read(int(self.headers['Content-Length']))
                test.requests.append((self.path, json.loads(body)))
                payload = json.dumps(test.response, ensure_ascii=False).encode('utf-8')
                self.send_response(test.code)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
            def log_message(self, *args):
                pass
        self.http = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.thread = threading.Thread(target=self.http.serve_forever, daemon=True)
        self.thread.start()
        self.url = f'http://127.0.0.1:{self.http.server_port}'

    def tearDown(self):
        if hasattr(self, 'http'):
            self.http.shutdown()
            self.http.server_close()
            self.thread.join()

    async def test_calls_existing_relay_without_provider_key(self):
        result = await self.api.analyze_styles(['我的工作观察：下班路上也可以记下灵感。'], relay_url=self.url)
        self.assertEqual(result['description'], self.response['text'])
        self.assertEqual(result['sampleCount'], 1)
        path, body = self.requests[0]
        self.assertEqual(path, '/v1/ai/style')
        self.assertIn('不推断身份', body['instruction'])
        self.assertIn('样本', body['instruction'])
        self.assertLessEqual(self.api.utf16_length(body['instruction']), 1000)
        self.assertNotIn('AI_PROVIDER_KEY', body)
        self.assertTrue(result['limitations'])

    async def test_rejects_empty_too_many_or_non_text_samples_before_http(self):
        for samples in [[], [''], ['a'] * 6, [123], 'not a list']:
            with self.subTest(samples=samples), self.assertRaises(self.api.ExtractionError):
                await self.api.analyze_styles(samples, relay_url=self.url)
        self.assertEqual(self.requests, [])

    async def test_utf16_and_request_byte_limits(self):
        for samples in [['😀' * 4001], ['中' * 6000] * 3]:
            with self.assertRaises(self.api.ExtractionError) as caught:
                await self.api.analyze_styles(samples, relay_url=self.url)
            self.assertEqual(caught.exception.code, 'STYLE_INPUT_TOO_LARGE')
        self.assertEqual(self.requests, [])

    async def test_oversize_empty_or_wrong_response_is_not_truncated_into_success(self):
        for response in [{'text': '😀' * 1001}, {'text': ''}, {'text': 123}, {'unexpected': 'value'}]:
            self.response = response
            with self.assertRaises(self.api.ExtractionError) as caught:
                await self.api.analyze_styles(['有效文案'], relay_url=self.url)
            self.assertEqual(caught.exception.code, 'INVALID_STYLE_RESPONSE')

    async def test_quota_and_service_failures_are_safe(self):
        for status, code in [(429, 'RATE_LIMITED'), (503, 'AI_UNAVAILABLE')]:
            self.code, self.response = status, {'error': {'message': 'secret should not appear'}}
            with self.assertRaises(self.api.ExtractionError) as caught:
                await self.api.analyze_styles(['文案'], relay_url=self.url)
            self.assertEqual(caught.exception.code, code)
            self.assertNotIn('secret', str(caught.exception))


if __name__ == '__main__':
    unittest.main()
