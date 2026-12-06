"""Read-only browser extraction. No screenshots, image downloads, or OCR."""
import asyncio
from contextlib import suppress
import json
import os
from pathlib import Path
from urllib.parse import urljoin

from playwright.async_api import async_playwright, Error as PlaywrightError
from urls import ExtractionError, clip_utf16, ensure_public_target, get_note_id, parse_input, utf16_length

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parents[1]
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH', str(PROJECT / '.tools' / 'xhs-browsers'))
SESSION_PATH = PROJECT / '.tools' / 'xhs-private' / 'session.json'
PAGE_SCRIPT = (ROOT / 'page-extract.js').read_text(encoding='utf-8')
MESSAGES = {
    'LOGIN_REQUIRED': '笔记需要登录，请由维护者运行专用登录工具后重试。',
    'VERIFICATION_REQUIRED': '小红书要求安全验证，请在专用浏览器人工处理后重试。',
    'NOTE_UNAVAILABLE': '目标笔记暂时无法读取，请检查链接是否有效。',
}


async def extract_from_page(page, source_url, wait_ms=12000):
    note_id = get_note_id(source_url)
    if not note_id:
        raise ExtractionError('UNSUPPORTED_URL', '跳转结果不是受支持的小红书笔记。')
    deadline = asyncio.get_running_loop().time() + wait_ms / 1000
    while True:
        value = await page.evaluate(PAGE_SCRIPT, {'noteId': note_id})
        if value.get('error'):
            code = value['error']
            raise ExtractionError(code, MESSAGES[code])
        if value.get('body'):
            break
        if asyncio.get_running_loop().time() >= deadline:
            raise ExtractionError('NO_BODY_TEXT', '没有读取到笔记正文。图片内的文字暂不支持，请手动粘贴文案。')
        await asyncio.sleep(0.05)
    text = value['body']
    truncated = utf16_length(text) > 20000
    body = clip_utf16(text, 20000)
    title = clip_utf16(value.get('title', ''), 200)
    return {'status': 'partial' if truncated else 'complete', 'title': title, 'bodyText': body,
            'content': '\n\n'.join(part for part in [title, body] if part), 'sourceUrl': source_url,
            'noteId': note_id, 'method': value['method'],
            'warnings': [{'code': 'TEXT_TRUNCATED', 'message': '正文超过 20000 字符，仅返回前面的部分。'}] if truncated else []}


async def launch_browser(**kwargs):
    # Owner is retained on browser so one close releases the Playwright driver too.
    owner = await async_playwright().start()
    try:
        proxy = os.environ.get('CYD_BROWSER_PROXY')
        if proxy:
            kwargs['proxy'] = {'server': proxy}
        browser = await owner.chromium.launch(**kwargs)
        return browser, owner
    except BaseException:
        await owner.stop()
        raise


async def close_browser(browser, owner=None):
    try:
        with suppress(Exception):
            await asyncio.wait_for(browser.close(), 5)
    finally:
        if owner:
            with suppress(Exception):
                await asyncio.wait_for(owner.stop(), 5)


async def resolve_note_url(request, url):
    """Resolve HTTP redirects before visiting them. Playwright routes alone do not."""
    expected_id = get_note_id(url)
    seen = set()
    for hop in range(6):
        if url in seen:
            raise ExtractionError('UNSAFE_TARGET', '分享链接存在循环跳转。')
        seen.add(url)
        await ensure_public_target(url)
        if expected_id and get_note_id(url) != expected_id:
            raise ExtractionError('NOTE_UNAVAILABLE', '链接跳转到了其他笔记，已停止读取。')
        response = await request.get(url, max_redirects=0, timeout=15000)
        try:
            if 300 <= response.status < 400:
                location = response.headers.get('location')
                if not location or hop == 5:
                    raise ExtractionError('UNSAFE_TARGET', '分享链接跳转无效或次数过多。')
                url = urljoin(url, location)
                continue
            if response.status != 200:
                raise ExtractionError('NOTE_UNAVAILABLE', '目标笔记暂时无法访问，请检查链接或登录状态。')
            if not get_note_id(url):
                raise ExtractionError('UNSUPPORTED_URL', '分享链接未跳转到受支持的笔记页面。')
            return url
        finally:
            await response.dispose()
    raise ExtractionError('UNSAFE_TARGET', '分享链接跳转次数过多。')


async def fetch_route_response(route):
    response = await route.fetch(max_redirects=0, timeout=15000)
    try:
        status = response.status
        if 300 <= status < 400:
            return status, response.headers, b''
        body = await response.body()
        headers = {k: v for k, v in response.headers.items()
                   if k.lower() not in ('content-encoding', 'content-length', 'transfer-encoding')}
        return status, headers, body
    finally:
        await response.dispose()


def load_cookies(path=SESSION_PATH):
    if not path.is_file():
        return []
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
        return [cookie for cookie in data.get('cookies', [])
                if cookie.get('domain', '').lstrip('.') in ('xiaohongshu.com', 'www.xiaohongshu.com')]
    except (OSError, ValueError, TypeError, AttributeError):
        raise ExtractionError('LOGIN_REQUIRED', '专用登录状态无法读取，请重新运行登录工具。') from None


class NoteExtractor:
    def __init__(self, timeout_seconds=60):
        self.timeout_seconds = timeout_seconds
        self.lock = asyncio.Lock()

    async def extract(self, value):
        url = parse_input(value)
        acquired = False
        try:
            async with asyncio.timeout(self.timeout_seconds):
                try:
                    await asyncio.wait_for(self.lock.acquire(), 5)
                    acquired = True
                except TimeoutError:
                    raise ExtractionError('SERVICE_BUSY', '读取服务正忙，请稍后重试。', True) from None
                launched = await launch_browser(headless=True)
                # The single-object form also supports a minimal injected test browser.
                browser, owner = launched if isinstance(launched, tuple) else (launched, None)
                try:
                    context = await browser.new_context(storage_state={'cookies': load_cookies(), 'origins': []},
                                                        service_workers='block', accept_downloads=False)
                    return await self.read_in_context(context, url)
                finally:
                    await close_browser(browser, owner)
        except ExtractionError:
            raise
        except TimeoutError:
            raise ExtractionError('TIMEOUT', '读取超时，已停止本次操作，可以稍后重试。', True) from None
        except PlaywrightError:
            raise ExtractionError('BROWSER_UNAVAILABLE', '浏览器无法完成读取，请检查浏览器安装、网络或登录状态。', True) from None
        finally:
            if acquired:
                self.lock.release()

    async def read_in_context(self, context, url, wait_ms=12000):
        expected_id = get_note_id(url)
        url = await resolve_note_url(context.request, url)
        expected_id = expected_id or get_note_id(url)
        page = await context.new_page()
        blocked_error = None
        async def guard(route):
            nonlocal blocked_error
            request = route.request
            if request.resource_type in ('image', 'media', 'font'):
                await route.abort()
                return
            try:
                if request.resource_type == 'document':
                    if request.frame != page.main_frame:
                        await route.abort()
                        return
                    previous, hops = request.redirected_from, 0
                    while previous:
                        hops += 1
                        previous = previous.redirected_from
                    if hops > 5:
                        raise ExtractionError('UNSAFE_TARGET', '分享链接跳转次数过多。')
                    await ensure_public_target(request.url)
                    if get_note_id(request.url) != expected_id:
                        raise ExtractionError('NOTE_UNAVAILABLE', '页面跳转到了其他笔记，已停止读取。')
                else:
                    await ensure_public_target(request.url, resource=True)
                status, headers, body = await fetch_route_response(route)
                if 300 <= status < 400:
                    if request.resource_type == 'document':
                        blocked_error = ExtractionError('NOTE_UNAVAILABLE', '页面在验证后再次跳转，已停止读取，请重试完整分享链接。', True)
                    await route.abort()
                    return
                await route.fulfill(status=status, headers=headers, body=body)
            except ExtractionError as error:
                if request.resource_type == 'document':
                    blocked_error = error
                with suppress(PlaywrightError):
                    await route.abort()
            except PlaywrightError:
                if request.resource_type == 'document':
                    blocked_error = ExtractionError('SERVICE_UNAVAILABLE', '页面请求未能完成，请检查网络后重试。', True)
                # Playwright exception text may contain headers/cookies: never rethrow
                # it from event listeners, which print unhandled errors to stderr.
                with suppress(PlaywrightError):
                    await route.abort()
        await page.route('**/*', guard)
        try:
            await page.goto(url, wait_until='domcontentloaded', timeout=30000)
            if blocked_error:
                raise blocked_error
            parse_input(page.url)
            if get_note_id(page.url) != expected_id:
                raise ExtractionError('NOTE_UNAVAILABLE', '目标笔记身份不匹配，已停止读取。')
            result = await extract_from_page(page, page.url, wait_ms=wait_ms)
            return result
        except PlaywrightError:
            if blocked_error:
                raise blocked_error
            raise
        finally:
            with suppress(Exception):
                await asyncio.wait_for(page.unroute_all(behavior='ignoreErrors'), 3)
            with suppress(Exception):
                await asyncio.wait_for(page.close(), 3)
