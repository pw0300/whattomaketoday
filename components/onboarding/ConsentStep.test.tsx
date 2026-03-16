import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import ConsentStep from './ConsentStep';

describe('ConsentStep', () => {
  it('blocks completion until legal acceptance is checked', async () => {
    const onFinish = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    root.render(
      <MemoryRouter>
        <ConsentStep
          consent={{ aiProcessing: true, cloudSync: true, source: 'web' }}
          legalAccepted={false}
          onConsentChange={vi.fn()}
          onLegalAcceptedChange={vi.fn()}
          onBack={vi.fn()}
          onFinish={onFinish}
        />
      </MemoryRouter>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));

    const submit = [...container.querySelectorAll('button')].find((btn) =>
      btn.textContent?.toLowerCase().includes('generate my menu'),
    );
    expect(submit).toBeTruthy();
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    (submit as HTMLButtonElement).click();

    expect(onFinish).not.toHaveBeenCalled();

    root.unmount();
    container.remove();
  });
});

