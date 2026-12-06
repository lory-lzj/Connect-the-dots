"""Optional manual login. Uses a dedicated ephemeral browser, not personal cookies."""
import asyncio
import json

from extractor import launch_browser, close_browser, SESSION_PATH


async def main():
    browser, owner = await launch_browser(headless=False)
    try:
        context = await browser.new_context(service_workers='block', accept_downloads=False)
        page = await context.new_page()
        await page.goto('https://www.xiaohongshu.com', wait_until='domcontentloaded', timeout=30000)
        await asyncio.to_thread(input, '请在专用浏览器完成小红书登录/验证，然后回到这里按回车。请勿关闭浏览器。\n')
        cookies = [cookie for cookie in await context.cookies()
                   if cookie.get('domain', '').lstrip('.') in ('xiaohongshu.com', 'www.xiaohongshu.com')]
        if not cookies:
            print('没有可保存的小红书 Cookie，未写入登录状态。')
            return
        SESSION_PATH.parent.mkdir(parents=True, exist_ok=True)
        temporary = SESSION_PATH.with_suffix('.tmp')
        temporary.write_text(json.dumps({'cookies': cookies}, ensure_ascii=False), encoding='utf-8')
        temporary.replace(SESSION_PATH)
        print('已保存专用会话 Cookie；未保存网页正文和浏览器缓存。是否已登录以实际读取结果为准。')
    finally:
        await close_browser(browser, owner)


if __name__ == '__main__':
    asyncio.run(main())
