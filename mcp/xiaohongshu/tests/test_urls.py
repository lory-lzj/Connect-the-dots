import importlib
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
NOTE_ID = '69717b9f0000000021031a4f'
URL = f'https://www.xiaohongshu.com/discovery/item/{NOTE_ID}?xsec_token=token%2Bvalue&source=webshare'


class UrlTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        try:
            self.api = importlib.import_module('urls')
        except ModuleNotFoundError:
            self.fail('小红书链接解析模块尚未实现')

    def test_share_keeps_security_parameters_and_trims_punctuation(self):
        self.assertEqual(self.api.parse_input(f'48 【营销笔记】 😆 {URL}。'), URL)

    def test_three_note_routes_and_short_link(self):
        for route in ['explore', 'discovery/item', 'search_result']:
            value = f'https://www.xiaohongshu.com/{route}/{NOTE_ID}?x=1'
            self.assertEqual(self.api.get_note_id(self.api.parse_input(value)), NOTE_ID)
        self.assertEqual(self.api.parse_input('分享 https://xhslink.com/a/abc'), 'https://xhslink.com/a/abc')

    def test_repeated_identical_link_is_one_target(self):
        self.assertEqual(self.api.parse_input(f'{URL} {URL}'), URL)

    def test_multiple_targets_are_not_silently_chosen(self):
        with self.assertRaises(self.api.ExtractionError) as error:
            self.api.parse_input(f'{URL} https://xhslink.com/a/other')
        self.assertEqual(error.exception.code, 'MULTIPLE_URLS')

    def test_rejects_unsafe_and_non_note_targets(self):
        for value in ['', 'file:///etc/passwd', 'http://www.xiaohongshu.com/explore/' + NOTE_ID,
                      'https://www.xiaohongshu.com.evil.test/explore/' + NOTE_ID,
                      'https://user:password@www.xiaohongshu.com/explore/' + NOTE_ID,
                      'https://www.xiaohongshu.com:444/explore/' + NOTE_ID,
                      'https://127.0.0.1/explore/' + NOTE_ID,
                      'https://www.xiaohongshu.com/search_result?keyword=marketing']:
            with self.subTest(value=value), self.assertRaises(self.api.ExtractionError):
                self.api.parse_input(value)

    def test_unrelated_second_link_is_rejected(self):
        with self.assertRaises(self.api.ExtractionError):
            self.api.parse_input(f'{URL} https://evil.test')

    def test_utf16_matches_javascript(self):
        self.assertEqual(self.api.utf16_length('中😀a'), 4)
        self.assertEqual(self.api.clip_utf16('中😀a', 2), '中')
        self.assertEqual(self.api.clip_utf16('中😀a', 3), '中😀')

    def test_input_and_url_limits(self):
        for value in ['😀' * 5001, URL + '&long=' + 'a' * 2000]:
            with self.assertRaises(self.api.ExtractionError):
                self.api.parse_input(value)

    async def test_dns_blocks_any_private_or_metadata_address(self):
        for addresses in [['127.0.0.1'], ['169.254.169.254'], ['::1'], ['93.184.216.34', '10.0.0.1']]:
            async def resolver(host, values=addresses):
                return values
            with self.subTest(addresses=addresses), self.assertRaises(self.api.ExtractionError):
                await self.api.ensure_public_target(URL, resolver=resolver)

    async def test_dns_accepts_public_and_resources_require_domain_boundary(self):
        async def resolver(host):
            return ['93.184.216.34']
        await self.api.ensure_public_target(URL, resolver=resolver)
        await self.api.ensure_public_target('https://fe-static.xhscdn.com/app.js', resolver=resolver, resource=True)
        with self.assertRaises(self.api.ExtractionError):
            await self.api.ensure_public_target('https://xhscdn.com.evil.test/app.js', resolver=resolver, resource=True)


if __name__ == '__main__':
    unittest.main()
