"""Use the already deployed relay; the provider key never reaches this tool."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

import httpx
from urls import ExtractionError, utf16_length

PROMPT_PATH = Path(__file__).resolve().parent / 'prompts' / 'style-analysis.md'
PROMPT = PROMPT_PATH.read_text(encoding='utf-8').strip()
DEFAULT_RELAY = 'https://connect-your-dots-ai-relay.connect-ai-relay.workers.dev'


async def analyze_styles(samples, *, relay_url=None):
    if not isinstance(samples, list) or not 1 <= len(samples) <= 5 or any(not isinstance(s, str) or not s.strip() for s in samples):
        raise ExtractionError('INVALID_INPUT', '请提供 1 到 5 篇非空文案样本。')
    samples = [sample.strip() for sample in samples]
    if any(utf16_length(s) > 8000 for s in samples):
        raise ExtractionError('STYLE_INPUT_TOO_LARGE', '每篇文案最多 8000 字符，请缩短后重试。')
    payload = {'samples': samples, 'instruction': PROMPT}
    body = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    if len(body) > 48000 or utf16_length(PROMPT) > 1000:
        raise ExtractionError('STYLE_INPUT_TOO_LARGE', '样本总量过大，请减少或缩短文案。')
    base = (relay_url or os.environ.get('CYD_AI_RELAY_URL') or DEFAULT_RELAY).rstrip('/')
    try:
        parts = urlsplit(base)
        local = parts.hostname in ('127.0.0.1', 'localhost', '::1')
        if parts.username or parts.password or (parts.scheme != 'https' and not (local and parts.scheme == 'http')) or parts.query or parts.fragment:
            raise ValueError()
        async with httpx.AsyncClient(timeout=45, follow_redirects=False, trust_env=not local) as client:
            response = await client.post(base + '/v1/ai/style', content=body, headers={'Content-Type': 'application/json'})
    except (httpx.HTTPError, ValueError):
        raise ExtractionError('AI_UNAVAILABLE', '暂时无法连接 AI 后台，请检查网络和服务配置。', True) from None
    if response.status_code == 429:
        raise ExtractionError('RATE_LIMITED', 'AI 使用次数暂时达到上限，请稍后重试。', True)
    if response.status_code != 200:
        raise ExtractionError('AI_UNAVAILABLE', 'AI 后台暂时无法分析，样本文案未作修改。', True)
    try:
        data = response.json()
        description = data.get('text') if isinstance(data, dict) else None
        if not isinstance(description, str) or not description.strip() or utf16_length(description.strip()) > 2000:
            raise ValueError()
    except (ValueError, UnicodeError):
        raise ExtractionError('INVALID_STYLE_RESPONSE', '风格结果为空、过长或格式不正确，请重试或缩短样本。', True) from None
    return {'status': 'complete', 'description': description.strip(), 'sampleCount': len(samples),
            'promptVersion': 'xhs-text-style-v1', 'limitations': [
                '这是基于所选样本的可编辑表达建议，需要人工检查。',
                '现有 AI 接口不提供模型完成原因，不能据此证明分析完整或进行逐条证据核验。',
            ]}
