import json
import os
from pathlib import Path
import sys
import unittest

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = Path(__file__).resolve().parents[1]


class ProtocolTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.assertTrue((ROOT / 'server.py').is_file(), 'MCP 服务入口尚未实现')

    async def call(self, script, tool=None, arguments=None):
        params = StdioServerParameters(command=sys.executable, args=[str(script)],
                                       env={**os.environ, 'PYTHONUTF8': '1'})
        async with stdio_client(params) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()
                listed = await session.list_tools()
                self.assertEqual({t.name for t in listed.tools}, {'extract_xiaohongshu_note', 'analyze_writing_style'})
                if tool:
                    result = await session.call_tool(tool, arguments)
                    data = json.loads(result.content[0].text)
                    self.assertEqual(data, result.structuredContent)
                    return result, data

    async def test_real_server_handshake_lists_tools_and_safely_rejects_target(self):
        result, data = await self.call(ROOT / 'server.py', 'extract_xiaohongshu_note', {'input': 'https://127.0.0.1/private'})
        self.assertTrue(result.isError)
        self.assertEqual(data['status'], 'failed')

    async def test_read_success_survives_real_stdio_protocol(self):
        result, data = await self.call(ROOT / 'tests' / 'fixture_server.py', 'extract_xiaohongshu_note', {'input': 'https://www.xiaohongshu.com/explore/69717b9f0000000021031a4f'})
        self.assertFalse(result.isError)
        self.assertEqual(data['bodyText'], '协议测试的正文')

    async def test_style_success_survives_real_stdio_protocol(self):
        result, data = await self.call(ROOT / 'tests' / 'fixture_server.py', 'analyze_writing_style', {'samples': ['我的样本']})
        self.assertFalse(result.isError)
        self.assertEqual(data['description'], '短句、亲切。')


if __name__ == '__main__':
    unittest.main()
