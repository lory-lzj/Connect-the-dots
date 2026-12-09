({ noteId }) => {
  const clean = value => typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '';
  const map = window.__INITIAL_STATE__?.note?.noteDetailMap;
  let note = null;
  if (map && typeof map === 'object') {
    let entry = map[noteId];
    if (!entry) entry = Object.values(map).find(item => (item?.note?.noteId || item?.noteId) === noteId);
    note = entry?.note || entry;
    if (note?.noteId && note.noteId.toLowerCase() !== noteId) return { error: 'NOTE_UNAVAILABLE' };
    if (!entry && Object.values(map).some(item => item?.note?.noteId || item?.noteId)) {
      return { error: 'NOTE_UNAVAILABLE' };
    }
  }
  if (clean(note?.desc)) return { title: clean(note.title), body: clean(note.desc), method: 'initial-state' };
  const body = document.querySelector('#detail-desc');
  if (body && !body.closest('.comments-container,.comment-list,.comment-item')) {
    const text = clean(body.innerText);
    if (text) return { title: clean(document.querySelector('#detail-title')?.innerText), body: text, method: 'dom' };
  }
  const text = document.body?.innerText || '';
  if (document.querySelector('.captcha-container,.geetest_panel') || /请完成安全验证|请先完成验证|访问过于频繁/.test(text)) {
    return { error: 'VERIFICATION_REQUIRED' };
  }
  if (/当前笔记暂时无法浏览|内容已被删除|笔记不存在|该内容无法展示/.test(text)) return { error: 'NOTE_UNAVAILABLE' };
  if (document.querySelector('.login-container,.login-modal') || /扫码登录|登录后查看|登录后即可/.test(text)) {
    return { error: 'LOGIN_REQUIRED' };
  }
  return {};
}
