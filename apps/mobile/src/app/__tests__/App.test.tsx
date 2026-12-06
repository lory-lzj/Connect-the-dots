import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../App';

describe('app shell', () => {
  it('renders the Connect Your Dots root landmark', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Connect Your Dots' })).toBeInTheDocument();
  });
});
