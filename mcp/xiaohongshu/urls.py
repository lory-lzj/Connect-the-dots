"""Small, explicit URL boundary for the local read-only MCP."""
import asyncio
import ipaddress
import re
import socket
from urllib.parse import urlsplit

NOTE_HOSTS = {'xiaohongshu.com', 'www.xiaohongshu.com'}
SHORT_HOSTS = {'xhslink.com'}
RESOURCE_ROOTS = ('xiaohongshu.com', 'xhscdn.com')
NOTE_PATH = re.compile(r'^/(?:explore|discovery/item|search_result)/([a-fA-F0-9]{24})/?$')


class ExtractionError(Exception):
    def __init__(self, code, message, retryable=False):
        super().__init__(message)
        self.code, self.message, self.retryable = code, message, retryable

    def payload(self):
        return {'status': 'failed', 'error': {
            'code': self.code, 'message': self.message, 'retryable': self.retryable}}


def utf16_length(value):
    return len(value.encode('utf-16-le', errors='surrogatepass')) // 2


def clip_utf16(value, limit):
    return value.encode('utf-16-le', errors='surrogatepass')[:limit * 2].decode('utf-16-le', errors='ignore')


def get_note_id(url):
    parts = urlsplit(url)
    match = NOTE_PATH.fullmatch(parts.path)
    return match.group(1).lower() if parts.hostname in NOTE_HOSTS and match else None


def validate_url(value, *, resource=False):
    try:
        parts = urlsplit(value)
        host = (parts.hostname or '').lower()
        if (parts.scheme != 'https' or parts.username or parts.password or
                parts.port not in (None, 443) or not host or '\\' in value or
                any(ord(c) < 33 for c in value) or utf16_length(value) > 2000):
            raise ValueError()
        if resource:
            allowed = host in SHORT_HOSTS or any(host == root or host.endswith('.' + root) for root in RESOURCE_ROOTS)
        else:
            allowed = (host in NOTE_HOSTS and NOTE_PATH.fullmatch(parts.path)) or (host in SHORT_HOSTS and parts.path not in ('', '/'))
        if not allowed:
            raise ValueError()
    except (ValueError, UnicodeError):
        raise ExtractionError('UNSUPPORTED_URL', '请提供受支持的小红书笔记或分享短链接。') from None
    return value


def parse_input(value):
    if not isinstance(value, str) or not value.strip() or utf16_length(value) > 10000:
        raise ExtractionError('INVALID_INPUT', '请粘贴一条小红书链接或完整分享文案，长度不要超过 10000 字符。')
    candidates = [url.rstrip('。，；！？」』】）》、.,;!') for url in re.findall(r'https?://[^\s<>"\u201c\u201d]+', value)]
    unique = list(dict.fromkeys(candidates))
    if len(unique) > 1:
        raise ExtractionError('MULTIPLE_URLS', '一次只读取一篇笔记，请只保留一个链接。')
    if not unique:
        raise ExtractionError('INVALID_INPUT', '没有找到有效的小红书 HTTPS 链接。')
    return validate_url(unique[0])


async def resolve_addresses(host):
    rows = await asyncio.get_running_loop().getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    return list({row[4][0] for row in rows})


async def ensure_public_target(url, *, resolver=None, resource=False):
    validate_url(url, resource=resource)
    try:
        addresses = await asyncio.wait_for((resolver or resolve_addresses)(urlsplit(url).hostname), 5)
        if not addresses or any(not ipaddress.ip_address(address).is_global for address in addresses):
            raise ExtractionError('UNSAFE_TARGET', '链接目标不允许访问。')
    except ExtractionError:
        raise
    except (OSError, ValueError, TimeoutError):
        raise ExtractionError('SERVICE_UNAVAILABLE', '暂时无法连接笔记网站，请检查网络后重试。', True) from None
