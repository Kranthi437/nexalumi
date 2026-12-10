import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateHeuristics } from '../src/services/heuristics.js';

describe('evaluateHeuristics', () => {
  it('returns no warnings for a typical example.com address', () => {
    const warnings = evaluateHeuristics(new URL('https://example.com/about'));
    assert.deepEqual(warnings, []);
  });

  it('flags concerning URL characteristics as heuristic warnings', () => {
    const warnings = evaluateHeuristics(new URL('https://secure-login.paypal.tk:8088/update'));
    const codes = warnings.map((item) => item.code);
    assert.ok(codes.includes('BRAND_IMPERSONATION'));
    assert.ok(codes.includes('SUSPICIOUS_TLD'));
    assert.ok(codes.includes('NONSTANDARD_PORT'));
    assert.ok(warnings.every((item) => item.source === 'NEXALUMI heuristics'));
  });

  const codesFor = (url) => evaluateHeuristics(new URL(url)).map((item) => item.code);

  for (const url of [
    'https://accounts.google.com/signin',
    'https://www.paypal.com/signin',
    'https://login.microsoftonline.com/',
    'https://secure.chase.com/web/auth',
    'https://update.microsoft.com/',
    'https://appleid.apple.com/',
    'https://www.amazon.co.uk/ap/signin',
    'https://github.com/login',
    'https://en.wikipedia.org/wiki/Phishing',
  ]) {
    it(`does not flag legitimate address ${url}`, () => {
      assert.deepEqual(codesFor(url), []);
    });
  }

  for (const [url, code] of [
    ['http://paypa1.com/login', 'LOOKALIKE_DOMAIN'],
    ['https://g00gle.com', 'LOOKALIKE_DOMAIN'],
    ['https://rnicrosoft.com', 'LOOKALIKE_DOMAIN'],
    ['https://amazom.com', 'LOOKALIKE_DOMAIN'],
    ['https://amazon.com.security-check.net', 'BRAND_IMPERSONATION'],
    ['https://paypal-account-verify.com', 'BRAND_IMPERSONATION'],
    ['https://login.paypal.com.evil.example', 'BRAND_IMPERSONATION'],
    ['https://account-verify-login.com', 'BRAND_KEYWORD'],
    ['https://bit.ly/3abcDEF', 'URL_SHORTENER'],
    ['http://192.168.1.1/admin', 'IP_HOSTNAME'],
    ['https://xn--pypal-4ve.com', 'PUNYCODE'],
    ['https://free-gift.xyz', 'SUSPICIOUS_TLD'],
    ['https://user:pass@example.com', 'USERINFO'],
    ['https://a.b.c.d.e.example.com', 'MANY_SUBDOMAINS'],
    ['https://secure-paypal-login-update-verify.example.com', 'EXCESSIVE_HYPHENS'],
  ]) {
    it(`flags ${url} with ${code}`, () => {
      assert.ok(codesFor(url).includes(code), `expected ${code}, got ${codesFor(url).join(',')}`);
    });
  }
});
