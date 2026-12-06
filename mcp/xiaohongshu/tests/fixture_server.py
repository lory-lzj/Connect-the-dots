"""Only used by protocol tests: no fixture switch exists in the real server."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import build_server


class Reader:
    async def extract(self, value):
        return {'status': 'complete', 'title': '固定测试', 'bodyText': '协议测试的正文',
                'content': '固定测试\n\n协议测试的正文', 'sourceUrl': value,
                'noteId': '69717b9f0000000021031a4f', 'method': 'fixture', 'warnings': []}


async def style(samples):
    return {'status': 'complete', 'description': '短句、亲切。', 'sampleCount': len(samples),
            'promptVersion': 'test', 'limitations': ['固定协议测试，不是真实 AI。']}


if __name__ == '__main__':
    build_server(extractor=Reader(), style_fn=style).run(transport='stdio')
