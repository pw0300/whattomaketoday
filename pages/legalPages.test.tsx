import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PrivacyPolicy from './PrivacyPolicy';
import TermsOfUse from './TermsOfUse';
import DeleteAccount from './DeleteAccount';

const waitForText = async (
  container: HTMLElement,
  text: string,
  timeoutMs = 2000,
): Promise<void> => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (container.textContent?.includes(text)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out waiting for text: ${text}`);
};

describe('legal pages', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders privacy policy route content', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('# Privacy Policy\n## Data Use'),
    );
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    root.render(
      <MemoryRouter initialEntries={['/privacy']}>
        <Routes>
          <Route path="/privacy" element={<PrivacyPolicy />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitForText(container, 'Privacy Policy');
    await waitForText(container, 'Data Use');

    root.unmount();
    container.remove();
  });

  it('renders terms of use route content', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('# Terms of Use\n## Governing Law'),
    );
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    root.render(
      <MemoryRouter initialEntries={['/terms']}>
        <Routes>
          <Route path="/terms" element={<TermsOfUse />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitForText(container, 'Terms of Use');
    await waitForText(container, 'Governing Law');

    root.unmount();
    container.remove();
  });

  it('renders delete-account route content', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    root.render(
      <MemoryRouter initialEntries={['/delete-account']}>
        <Routes>
          <Route path="/delete-account" element={<DeleteAccount />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitForText(container, 'Delete Account & Data');
    await waitForText(container, 'Option 1: Self-service (fastest)');

    root.unmount();
    container.remove();
  });
});
