import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CLASSIFICATIONS, VERDICTS } from '../../shared/classifications.js';
import { createLinkChecker } from '../src/services/linkChecker.js';

describe('link checker service', () => {
  it('classifies a mocked malicious response as Known Malicious', async () => {
    const checker = createLinkChecker({
      provider: {
        name: 'Google Web Risk',
        async lookup() {
          return {
            ok: true,
            status: 'completed',
            matched: true,
            categories: ['SOCIAL_ENGINEERING'],
            provider: 'Google Web Risk',
          };
        },
      },
    });
    const { result } = await checker.check('https://example.com/login');
    assert.equal(result.classification, CLASSIFICATIONS.KNOWN_MALICIOUS);
    assert.deepEqual(result.threatIntel.categories, ['Social engineering']);
    assert.equal(result.detectionSource, 'Google Web Risk');
    assert.match(result.explanation, /confirmed threat-intelligence/i);
  });

  it('classifies a clean provider response as No Known Threat Found', async () => {
    const checker = createLinkChecker({
      provider: {
        name: 'Google Web Risk',
        async lookup() {
          return {
            ok: true,
            status: 'completed',
            matched: false,
            categories: [],
            provider: 'Google Web Risk',
          };
        },
      },
    });
    const { result } = await checker.check('https://example.com');
    assert.equal(result.classification, CLASSIFICATIONS.NO_KNOWN_THREAT);
    assert.match(result.explanation, /does not guarantee safety/i);
  });

  it('classifies heuristic-only findings as Suspicious', async () => {
    const checker = createLinkChecker({
      provider: {
        name: 'Google Web Risk',
        async lookup() {
          return {
            ok: true,
            status: 'completed',
            matched: false,
            categories: [],
            provider: 'Google Web Risk',
          };
        },
      },
    });
    const { result } = await checker.check('https://secure-login.example.tk');
    assert.equal(result.classification, CLASSIFICATIONS.SUSPICIOUS);
    assert.equal(result.detectionSource, 'NEXALUMI heuristics');
    assert.ok(result.heuristicWarnings.length > 0);
    assert.match(result.explanation, /not confirmed detections/i);
  });

  it('does not treat a missing API key as a safe result', async () => {
    const checker = createLinkChecker({
      provider: {
        name: 'Google Web Risk',
        async lookup() {
          return {
            ok: false,
            status: 'missing_api_key',
            matched: false,
            categories: [],
            provider: 'Google Web Risk',
          };
        },
      },
    });
    const { result } = await checker.check('https://example.com');
    assert.equal(result.classification, CLASSIFICATIONS.UNKNOWN);
    assert.equal(result.threatIntel.status, 'missing_api_key');
  });

  it('does not treat provider timeouts as safe', async () => {
    const checker = createLinkChecker({
      provider: {
        name: 'Google Web Risk',
        async lookup() {
          return {
            ok: false,
            status: 'timeout',
            matched: false,
            categories: [],
            provider: 'Google Web Risk',
          };
        },
      },
    });
    const { result } = await checker.check('https://example.com');
    assert.equal(result.classification, CLASSIFICATIONS.UNKNOWN);
    assert.equal(result.retryable, true);
  });

  const fixedProvider = (value) => ({ name: 'Test provider', async lookup() { return { provider: 'Test provider', categories: [], matched: false, ...value }; } });

  it('returns a PASS verdict for a valid, clean link', async () => {
    const checker = createLinkChecker({ provider: fixedProvider({ ok: true, status: 'completed' }) });
    const { result } = await checker.check('https://www.paypal.com/signin');
    assert.equal(result.classification, CLASSIFICATIONS.NO_KNOWN_THREAT);
    assert.equal(result.verdict, VERDICTS.PASS);
    assert.deepEqual(result.flags, []);
  });

  it('returns a FLAGGED verdict with reasons for a suspicious link', async () => {
    const checker = createLinkChecker({ provider: fixedProvider({ ok: true, status: 'completed' }) });
    const { result } = await checker.check('http://paypa1.com/login');
    assert.equal(result.classification, CLASSIFICATIONS.SUSPICIOUS);
    assert.equal(result.verdict, VERDICTS.FLAGGED);
    assert.ok(result.flags.some((item) => item.code === 'LOOKALIKE_DOMAIN'));
  });

  it('returns a FLAGGED verdict for a known malicious link', async () => {
    const checker = createLinkChecker({ provider: fixedProvider({ ok: true, status: 'completed', matched: true, categories: ['MALWARE'] }) });
    const { result } = await checker.check('https://example.com/payload');
    assert.equal(result.verdict, VERDICTS.FLAGGED);
    assert.ok(result.flags.some((item) => item.code === 'THREAT_INTEL_MATCH'));
  });

  it('returns an INVALID verdict for malformed input', async () => {
    const checker = createLinkChecker({ provider: fixedProvider({ ok: true, status: 'completed' }) });
    const { result } = await checker.check('javascript:alert(1)');
    assert.equal(result.verdict, VERDICTS.INVALID);
  });

  it('returns an UNVERIFIED verdict when reputation could not be established', async () => {
    const checker = createLinkChecker({ provider: fixedProvider({ ok: false, status: 'unavailable' }) });
    const { result } = await checker.check('https://example.com');
    assert.equal(result.verdict, VERDICTS.UNVERIFIED);
    assert.equal(result.retryable, true);
  });

  it('does not pass a link when no provider is configured (PhishTank disabled)', async () => {
    const calls = [];
    const fetchImpl = async (url) => { calls.push(String(url)); return new Response('{}', { status: 200 }); };
    const checker = createLinkChecker({ config: {}, fetchImpl, timeoutMs: 1000 });
    const { result } = await checker.check('https://example.com');
    assert.equal(calls.length, 0);
    assert.equal(result.classification, CLASSIFICATIONS.UNKNOWN);
    assert.equal(result.verdict, VERDICTS.UNVERIFIED);
  });

  it('uses the injected fetch for all configured providers', async () => {
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(String(url));
      if (String(url).includes('phishtank')) return new Response(JSON.stringify({ results: { in_database: false } }), { status: 200 });
      if (String(url).includes('urlhaus')) return new Response(JSON.stringify({ query_status: 'no_results' }), { status: 200 });
      return new Response(JSON.stringify({ pulse_info: { count: 0 } }), { status: 200 });
    };
    const checker = createLinkChecker({ config: { urlhausAuthKey: 'k', otxApiKey: 'k' }, fetchImpl, timeoutMs: 1000 });
    const { result } = await checker.check('https://example.org');
    assert.equal(calls.length, 2);
    assert.ok(!calls.some((url) => url.includes('phishtank')), 'PhishTank validation is disabled');
    assert.equal(result.verdict, VERDICTS.PASS);
  });
});
