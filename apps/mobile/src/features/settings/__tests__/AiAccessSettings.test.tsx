import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AiAccessSettings from '../AiAccessSettings';

describe('AI service settings without user credentials', () => {
  afterEach(cleanup);

  it('checks the built-in relay without requesting an access code or a provider key', async () => {
    const fetchRelay = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ status: 'ok' }), { status: 200 }));
    render(<AiAccessSettings relayBaseUrl="https://relay.example" fetchRelay={fetchRelay} />);
    expect(screen.queryByLabelText('测试访问码')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '检查连接' }));
    expect(await screen.findByRole('status')).toHaveTextContent('连接正常');
    expect(fetchRelay).toHaveBeenCalledWith('https://relay.example/v1/health', expect.objectContaining({ method: 'GET' }));
  });

  it('shows an unavailable relay as an error', async () => {
    const fetchRelay = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ error: { code: 'CONFIG_MISSING' } }), { status: 503 }));
    render(<AiAccessSettings relayBaseUrl="https://relay.example" fetchRelay={fetchRelay} />);
    fireEvent.click(screen.getByRole('button', { name: '检查连接' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('暂时无法连接');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('does not treat an unrelated successful web page as a working AI service', async () => {
    const fetchRelay = vi.fn(async () => new Response('<html>login</html>', { status: 200 }));
    render(<AiAccessSettings relayBaseUrl="https://relay.example" fetchRelay={fetchRelay} />);
    fireEvent.click(screen.getByRole('button', { name: '检查连接' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('explains a missing bundled endpoint without making a request', async () => {
    const fetchRelay = vi.fn();
    render(<AiAccessSettings relayBaseUrl="" fetchRelay={fetchRelay} />);
    fireEvent.click(screen.getByRole('button', { name: '检查连接' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('AI 服务地址还未配置');
    expect(fetchRelay).not.toHaveBeenCalled();
  });
});
