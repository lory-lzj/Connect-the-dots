const maxReferenceBytes = 512 * 1024;
const privateAddressDomains = ['.nip.io', '.sslip.io', '.xip.io', '.localtest.me', '.lvh.me', '.vcap.me'];

export function isSafeReferenceUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return false;
    if (url.port && !(url.protocol === 'http:' && url.port === '80') && !(url.protocol === 'https:' && url.port === '443')) return false;
    if (!hostname || hostname.includes(':') || /^\d+(?:\.\d+){3}$/.test(hostname)) return false;
    if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal') || hostname.endsWith('.lan') || hostname.endsWith('.home') || hostname.endsWith('.test') || hostname.endsWith('.invalid') || hostname.endsWith('.example')) return false;
    if (privateAddressDomains.some((suffix) => hostname.endsWith(suffix))) return false;
    return true;
  } catch { return false; }
}

async function readBounded(response: Response): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxReferenceBytes) { await reader.cancel(); throw new Error('REFERENCE_TOO_LARGE'); }
    chunks.push(value);
  }
  const merged = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(merged);
}

export async function extractPublicText(value: string): Promise<string> {
  if (!isSafeReferenceUrl(value)) throw new Error('UNSAFE_REFERENCE_URL');
  let response: Response;
  try { response = await fetch(value, { redirect: 'manual', signal: AbortSignal.timeout(8_000), headers: { Accept: 'text/html,text/plain;q=0.9' } }); }
  catch { throw new Error('REFERENCE_UNAVAILABLE'); }
  if (response.status >= 300 && response.status < 400) throw new Error('REFERENCE_UNAVAILABLE');
  if (!response.ok) throw new Error('REFERENCE_UNAVAILABLE');
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('text/html') && !contentType.includes('text/plain')) throw new Error('REFERENCE_UNAVAILABLE');
  let body: string;
  try { body = await readBounded(response); } catch { throw new Error('REFERENCE_UNAVAILABLE'); }
  const text = contentType.includes('text/html')
    ? body.replace(/<(script|style|svg|noscript)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    : body;
  const cleaned = text.replace(/\s+/g, ' ').trim().slice(0, 20_000);
  if (cleaned.length < 40) throw new Error('REFERENCE_UNAVAILABLE');
  return cleaned;
}
