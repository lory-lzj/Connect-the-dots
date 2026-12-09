"""A real MCP client for setup checks and user-controlled smoke tests."""
import argparse
import asyncio
import json
import os
from pathlib import Path
import sys

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = Path(__file__).resolve().parent


async def run(command, *, input_text=None, samples=None):
    params = StdioServerParameters(command=sys.executable, args=[str(ROOT / 'server.py')],
                                   env={**os.environ, 'PYTHONUTF8': '1'})
    async with stdio_client(params) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            if command == 'list':
                tools = await session.list_tools()
                return {'tools': [{'name': tool.name, 'description': tool.description} for tool in tools.tools]}
            name, args = ('extract_xiaohongshu_note', {'input': input_text}) if command == 'extract' else ('analyze_writing_style', {'samples': samples})
            result = await session.call_tool(name, args)
            value = json.loads(result.content[0].text)
            return value


def main():
    parser = argparse.ArgumentParser(description='通过真正 MCP 协议列工具、读取正文、分析风格。')
    parser.add_argument('command', choices=['list', 'extract', 'style'])
    parser.add_argument('--input-file', type=Path, help='extract: UTF-8 分享文案；style: UTF-8 JSON 字符串数组。未指定时交互输入。')
    parser.add_argument('--summary', action='store_true', help='只显示状态/标题/正文长度，避免输出链接参数和正文。')
    args = parser.parse_args()
    try:
        text = args.input_file.read_text(encoding='utf-8-sig') if args.input_file else None
        if args.command == 'extract':
            text = text or input('请粘贴笔记链接或分享文案：\n')
            result = asyncio.run(run('extract', input_text=text))
        elif args.command == 'style':
            samples = json.loads(text) if text else [input('请粘贴已确认可发送给 AI 的文案：\n')]
            result = asyncio.run(run('style', samples=samples))
        else:
            result = asyncio.run(run('list'))
        if args.summary and args.command == 'extract' and result.get('status') != 'failed':
            result = {'status': result['status'], 'title': result['title'], 'bodyCharacters': len(result['bodyText']),
                      'method': result['method'], 'warnings': result['warnings']}
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 1 if result.get('status') == 'failed' else 0
    except (OSError, ValueError):
        print('输入文件无法读取或不是有效的 JSON，请检查后重试。', file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
