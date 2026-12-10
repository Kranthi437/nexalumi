// Local, offline URL heuristics. These never contact the submitted host and
// produce warnings only: they are not confirmed threat detections.

// Second-level suffixes under which the registrable domain has three labels
// (e.g. amazon.co.uk). Not a full public-suffix list, but covers common cases.
const MULTI_PART_SUFFIXES = new Set([
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'me.uk', 'ltd.uk', 'plc.uk',
  'com.au', 'net.au', 'org.au', 'edu.au', 'gov.au',
  'co.in', 'net.in', 'org.in', 'gov.in', 'ac.in',
  'co.jp', 'ne.jp', 'or.jp', 'ac.jp',
  'co.nz', 'org.nz', 'co.za', 'org.za', 'co.kr', 'or.kr',
  'com.br', 'com.mx', 'com.ar', 'com.sg', 'com.my', 'com.hk', 'com.tw',
  'com.cn', 'com.tr', 'com.sa', 'com.pk', 'com.ng', 'com.eg', 'com.ph',
  'co.id', 'co.il', 'co.th',
]);

// Brands commonly impersonated in phishing, with the registrable domains they
// legitimately operate beyond <brand>.<mainstream suffix>.
const DEFAULT_BRANDS = {
  paypal: ['paypal.me', 'paypalobjects.com'],
  google: ['googleapis.com', 'googlevideo.com', 'googlesyndication.com', 'googleadservices.com', 'googletagmanager.com'],
  gmail: [],
  youtube: ['youtu.be'],
  microsoft: ['microsoftonline.com', 'microsoftstore.com'],
  office365: [],
  outlook: [],
  apple: ['icloud.com'],
  appleid: [],
  icloud: [],
  amazon: ['amazon-adsystem.com'],
  netflix: [],
  facebook: ['fb.com', 'fbcdn.net'],
  instagram: [],
  whatsapp: [],
  linkedin: [],
  chase: [],
  wellsfargo: ['wf.com'],
  bankofamerica: ['bofa.com'],
  dropbox: ['dropboxusercontent.com'],
  docusign: ['docusign.net'],
  adobe: [],
  github: [],
  coinbase: [],
  binance: [],
  steam: ['steampowered.com', 'steamcommunity.com'],
};

// Additional legitimate domains that host login/account pages but don't carry
// a brand name (avoid flagging e.g. login.live.com).
const DEFAULT_TRUSTED_DOMAINS = ['live.com', 'office.com', 'microsoft365.com', 'wikipedia.org'];

// Platforms where anyone can publish under a subdomain. The subdomain is chosen
// by the publisher, so it is evaluated as if it were the registered name.
const DEFAULT_SHARED_HOSTING = [
  'github.io', 'githubusercontent.com', 'googleusercontent.com', 'amazonaws.com',
  'windows.net', 'azurewebsites.net', 'blogspot.com', 'firebaseapp.com', 'web.app',
  'netlify.app', 'vercel.app', 'pages.dev', 'workers.dev', 'herokuapp.com',
  'onrender.com', 'glitch.me', '000webhostapp.com', 'weebly.com', 'wixsite.com',
  'webflow.io', 'repl.co', 'ngrok.io', 'ngrok-free.app', 'r2.dev',
];

const DEFAULT_URL_SHORTENERS = [
  'bit.ly', 'bitly.com', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'buff.ly',
  'rebrand.ly', 'cutt.ly', 'shorturl.at', 'tiny.cc', 'rb.gy', 's.id', 't.ly', 'v.gd',
  'lnkd.in', 'shorte.st', 'adf.ly', 'qrco.de', 'tiny.one',
];

const DEFAULT_HEURISTICS = {
  ipHostname: true,
  userinfo: true,
  atInUrl: true,
  punycode: true,
  manySubdomains: { enabled: true, maxLabels: 5 },
  suspiciousTlds: [
    '.xyz', '.top', '.tk', '.ml', '.ga', '.cf', '.gq', '.click', '.zip', '.mov',
    '.country', '.rest', '.cam', '.lol', '.icu', '.monster', '.cyou',
  ],
  // Generic words used to make a fake domain look like a login/account page.
  brandKeywordsInHostname: [
    'login', 'signin', 'logon', 'verify', 'verification', 'secure', 'account',
    'update', 'banking', 'unlock', 'password', 'wallet', 'recovery', 'suspended',
    'confirm', 'billing',
  ],
  brands: DEFAULT_BRANDS,
  trustedDomains: DEFAULT_TRUSTED_DOMAINS,
  sharedHosting: DEFAULT_SHARED_HOSTING,
  lookalikeDomains: true,
  urlShorteners: DEFAULT_URL_SHORTENERS,
  excessiveHyphens: { enabled: true, maxPerLabel: 3 },
  nonStandardPort: true,
  veryLongUrl: 180,
};

const IPV4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const IPV6 = /^\[?[0-9a-fA-F:]+\]?$/;

// Characters and sequences commonly swapped in to imitate a brand name.
const CONFUSABLES = [
  [/rn/g, 'm'], [/vv/g, 'w'],
  [/0/g, 'o'], [/1/g, 'l'], [/3/g, 'e'], [/4/g, 'a'], [/5/g, 's'],
  [/7/g, 't'], [/8/g, 'b'], [/\$/g, 's'], [/@/g, 'a'],
];

function warning(code, message) {
  return { code, source: 'NEXALUMI heuristics', message };
}

export function splitHostname(hostname) {
  const labels = String(hostname || '').replace(/^\[|\]$/g, '').toLowerCase().split('.').filter(Boolean);
  if (labels.length < 2) return { labels, suffix: labels.join('.'), registrableDomain: labels.join('.'), registrableLabel: labels[0] || '', subdomainLabels: [] };
  const lastTwo = labels.slice(-2).join('.');
  const suffixSize = MULTI_PART_SUFFIXES.has(lastTwo) && labels.length >= 3 ? 2 : 1;
  const suffix = labels.slice(-suffixSize).join('.');
  const registrableLabel = labels[labels.length - suffixSize - 1] || '';
  return {
    labels,
    suffix,
    registrableLabel,
    registrableDomain: `${registrableLabel}.${suffix}`,
    subdomainLabels: labels.slice(0, labels.length - suffixSize - 1),
  };
}

function normalizeConfusables(value) {
  return CONFUSABLES.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), value);
}

// Optimal string alignment distance (Levenshtein + adjacent transposition).
function editDistance(a, b) {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

// Short brand names (apple, chase) collide with ordinary words (applebees,
// purchase), so they must appear as a whole hostname token.
function hostContainsBrand(tokens, labels, brand) {
  if (brand.length < 6) return tokens.includes(brand);
  return labels.some((label) => label.includes(brand));
}

function isOfficialBrandDomain(parts, brand, extras, suspiciousTlds) {
  if (extras.includes(parts.registrableDomain)) return true;
  return parts.registrableLabel === brand && !suspiciousTlds.includes(`.${parts.suffix.split('.').pop()}`);
}

export function evaluateHeuristics(parsedUrl, options = {}) {
  const rules = { ...DEFAULT_HEURISTICS, ...options.rules };
  const warnings = [];
  const href = parsedUrl.toString();
  const hostname = parsedUrl.hostname || '';
  const isIpAddress = IPV4.test(hostname) || (hostname.includes(':') && IPV6.test(hostname));
  const parts = splitHostname(hostname);
  const { labels } = parts;
  const suspiciousTlds = Array.isArray(rules.suspiciousTlds) ? rules.suspiciousTlds : [];
  const brands = rules.brands && typeof rules.brands === 'object' ? rules.brands : {};

  if (rules.userinfo && (parsedUrl.username || parsedUrl.password)) {
    warnings.push(warning('USERINFO', 'The address includes a username or password, which is unusual for a normal website link.'));
  }

  if (rules.atInUrl && href.includes('@')) {
    warnings.push(warning('AT_SYMBOL', 'The address contains an @ symbol, which can hide the real destination.'));
  }

  if (rules.ipHostname && isIpAddress) {
    warnings.push(warning('IP_HOSTNAME', 'The address uses an IP address instead of a website name.'));
  }

  if (rules.punycode && hostname.toLowerCase().includes('xn--')) {
    warnings.push(warning('PUNYCODE', 'The domain uses encoded international characters, which can imitate a familiar brand.'));
  }

  if (rules.manySubdomains?.enabled && labels.length > rules.manySubdomains.maxLabels) {
    warnings.push(warning('MANY_SUBDOMAINS', 'The website name has an unusually long chain of subdomains.'));
  }

  const tld = !isIpAddress && labels.length ? `.${labels[labels.length - 1]}` : '';
  if (tld && suspiciousTlds.includes(tld)) {
    warnings.push(warning('SUSPICIOUS_TLD', `The domain uses a top-level suffix (${tld}) that often appears in unsolicited or low-trust links.`));
  }

  const sharedHost = (rules.sharedHosting || []).includes(parts.registrableDomain) && parts.subdomainLabels.length > 0;
  // On shared hosting the publisher-chosen subdomain acts as the "registered" name.
  const ownerLabel = sharedHost ? parts.subdomainLabels[parts.subdomainLabels.length - 1] : parts.registrableLabel;
  const ownerDomain = sharedHost ? `${ownerLabel}.${parts.registrableDomain}` : parts.registrableDomain;
  const brandLabels = sharedHost ? parts.subdomainLabels : labels;

  if (!isIpAddress && ownerLabel) {
    const brandEntries = Object.entries(brands);
    const officialBrand = !sharedHost && brandEntries.find(([brand, extras]) => isOfficialBrandDomain(parts, brand, extras || [], suspiciousTlds));
    const trusted = Boolean(officialBrand) || (!sharedHost && (rules.trustedDomains || []).includes(parts.registrableDomain));

    if (!trusted) {
      const tokens = brandLabels.flatMap((label) => label.split('-')).filter(Boolean);

      // A brand name anywhere in the hostname of a domain that brand does not own.
      const impersonated = brandEntries.find(([brand]) => hostContainsBrand(tokens, brandLabels, brand));
      if (impersonated) {
        warnings.push(warning('BRAND_IMPERSONATION', `The website name mentions "${impersonated[0]}" but the address does not belong to that organization's official domain (${ownerDomain}).`));
      }

      // Look-alike spellings of a brand in the registrable domain (paypa1, g00gle, rnicrosoft, amazom).
      if (rules.lookalikeDomains && !impersonated) {
        const candidates = [ownerLabel, ...ownerLabel.split('-')].filter((item) => item.length >= 4);
        const lookalike = brandEntries.find(([brand]) => candidates.some((candidate) => {
          if (candidate === brand) return false;
          if (normalizeConfusables(candidate) === brand) return true;
          return brand.length >= 6 && Math.abs(candidate.length - brand.length) <= 1 && editDistance(candidate, brand) === 1;
        }));
        if (lookalike) {
          warnings.push(warning('LOOKALIKE_DOMAIN', `The domain ${ownerDomain} looks like a misspelling of "${lookalike[0]}", a common phishing technique.`));
        }
      }

      // Generic login/account words in the domain the owner actually registered.
      if (Array.isArray(rules.brandKeywordsInHostname)) {
        const registrable = ownerLabel;
        const registrableTokens = registrable.split('-');
        const exactToken = rules.brandKeywordsInHostname.some((word) => registrableTokens.includes(word));
        const substringHits = rules.brandKeywordsInHostname.filter((word) => registrable.includes(word));
        if (exactToken || substringHits.length >= 2) {
          warnings.push(warning('BRAND_KEYWORD', 'The website name includes words often used to impersonate a login or account page.'));
        }
      }
    }
  }

  if (rules.excessiveHyphens?.enabled && labels.some((label) => (label.replace(/^xn--/, '').match(/-/g) || []).length >= rules.excessiveHyphens.maxPerLabel)) {
    warnings.push(warning('EXCESSIVE_HYPHENS', 'The website name strings many words together with hyphens, which is common in fake login pages.'));
  }

  if (Array.isArray(rules.urlShorteners) && rules.urlShorteners.includes(parts.registrableDomain)) {
    warnings.push(warning('URL_SHORTENER', 'This is a link-shortening service, which hides the real destination. NEXALUMI does not follow redirects, so the final website was not checked.'));
  }

  const port = parsedUrl.port;
  if (rules.nonStandardPort && port && port !== '80' && port !== '443') {
    warnings.push(warning('NONSTANDARD_PORT', `The address uses an uncommon port (${port}).`));
  }

  if (typeof rules.veryLongUrl === 'number' && href.length >= rules.veryLongUrl) {
    warnings.push(warning('VERY_LONG_URL', 'The address is unusually long, which can hide the real destination.'));
  }

  return warnings;
}

export { DEFAULT_HEURISTICS };
