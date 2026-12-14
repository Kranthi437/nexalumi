import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { EmailChecker, QRChecker } from './PrototypePages.jsx';

function respondWith(body) {
  fetch.mockResolvedValue(new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }));
}

describe('QR and email checker results', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    localStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows link-check flags for a suspicious QR destination', async () => {
    respondWith({
      classification: 'Suspicious', verdict: 'FLAGGED', hostname: 'paypal-account-verify.com',
      explanation: 'Heuristics found concerning characteristics.', checkedAt: new Date().toISOString(),
      flags: [{ code: 'BRAND_IMPERSONATION', severity: 'medium', message: 'The address imitates a well-known brand.' }],
      heuristicWarnings: [],
    });
    const user = userEvent.setup();
    render(<MemoryRouter><QRChecker /></MemoryRouter>);
    await user.type(screen.getByRole('textbox'), 'https://paypal-account-verify.com');
    await user.click(screen.getByRole('button', { name: /check destination/i }));
    expect(await screen.findByText('The address imitates a well-known brand.')).toBeInTheDocument();
    expect(screen.queryByText(/no matching heuristic indicators/i)).not.toBeInTheDocument();
  });

  it('shows SPF, DMARC and DKIM inspection results for an email', async () => {
    respondWith({
      classification: 'Needs Review', checkedAt: new Date().toISOString(), disclaimer: 'Content heuristics only.',
      findings: [{ code: 'REPLY_TO_MISMATCH', severity: 'medium', message: 'Reply-To differs from From.' }],
      headerAnalysis: {
        headersProvided: true, from: 'help@example.com', replyTo: 'x@other.example', note: 'Header note.',
        authentication: {
          checked: true, senderDomain: 'example.com',
          spf: { status: 'record_found', records: ['v=spf1 -all'] },
          dmarc: { status: 'not_found', records: [] },
          dkim: { status: 'not_verified', note: 'No selector.' },
          note: 'DNS record presence is not proof.',
        },
      },
    });
    const user = userEvent.setup();
    render(<MemoryRouter><EmailChecker /></MemoryRouter>);
    await user.type(screen.getByRole('textbox'), 'From: help@example.com');
    await user.click(screen.getByRole('button', { name: /analyze email/i }));
    const records = await screen.findByRole('list', { name: /sender domain dns records/i });
    expect(records).toHaveTextContent('SPF: Record found · v=spf1 -all');
    expect(records).toHaveTextContent('DMARC: Not found');
    expect(records).toHaveTextContent('DKIM: Not verified');
  });
});
