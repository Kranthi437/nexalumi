import { useState } from 'react';
import { requestLinkCheck, requestBulkLinkCheck } from '../api/linkCheck.js';
import { saveScan } from '../utils/scanHistory.js';
import { Button, Card, Notice, PageTitle } from '../components/ui.jsx';
import { normalizeAndValidateUrl } from '../../../shared/url.js';

const CLASS_STYLES = {
  'Known Malicious': { chip: 'red', icon: '!' },
  Suspicious: { chip: 'amber', icon: '!' },
  'No Known Threat Found': { chip: 'green', icon: '✓' },
  'Unknown / Unable to Check': { chip: 'blue', icon: 'ⓘ' },
};

const VERDICT_STYLES = {
  PASS: { chip: 'green', label: 'PASS' },
  FLAGGED: { chip: 'red', label: 'FLAGGED' },
  UNVERIFIED: { chip: 'blue', label: 'NOT VERIFIED' },
  INVALID: { chip: 'gray', label: 'INVALID' },
};

function VerdictChip({ verdict }) {
  const style = VERDICT_STYLES[verdict];
  if (!style) return null;
  return <span className={`result-chip ${style.chip}`} data-testid="link-verdict">{style.label}</span>;
}

function formatTimestamp(value) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function LinkChecker() {
  const [value, setValue] = useState('');
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkValue, setBulkValue] = useState('');
  const [bulkResults, setBulkResults] = useState(null);
  const [inputError, setInputError] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [requestError, setRequestError] = useState('');
  const [retryable, setRetryable] = useState(false);

  function resetResultState() {
    setResult(null);
    setRequestError('');
    setRetryable(false);
  }

  async function runCheck(rawUrl) {
    const validated = normalizeAndValidateUrl(rawUrl);
    if (!validated.ok) {
      setInputError(validated.error);
      resetResultState();
      return;
    }

    setInputError('');
    setBulkResults(null);
    setLoading(true);
    setRequestError('');
    setRetryable(false);

    try {
      const data = await requestLinkCheck(rawUrl);
      setResult(data);
      saveScan({ type: 'Link', label: data.hostname || rawUrl, classification: data.classification, details: data.explanation });
    } catch (error) {
      setResult(error.result && error.result.explanation ? error.result : null);
      setRequestError(error.message || 'The check could not be completed.');
      setRetryable(Boolean(error.retryable));
    } finally {
      setLoading(false);
    }
  }

  async function runBulkCheck() {
    const urls = bulkValue.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
    if (!urls.length || urls.length > 10) { setInputError('Enter between 1 and 10 URLs, one per line.'); return; }
    setInputError(''); setRequestError(''); setResult(null); setBulkResults(null); setRetryable(false); setLoading(true);
    try {
      const data = await requestBulkLinkCheck(urls);
      setBulkResults(data.results || []);
      (data.results || []).forEach((item) => saveScan({ type: 'Link', label: item.hostname || item.submittedUrl || 'URL', classification: item.classification, details: item.explanation }));
    } catch (error) { setRequestError(error.message || 'The bulk check could not be completed.'); setRetryable(true); }
    finally { setLoading(false); }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (bulkMode) runBulkCheck(); else runCheck(value);
  }

  function handleClear() {
    setValue('');
    setBulkValue('');
    setBulkResults(null);
    setInputError('');
    setLoading(false);
    resetResultState();
  }

  const style = CLASS_STYLES[result?.classification] || CLASS_STYLES['Unknown / Unable to Check'];

  return (
    <>
      <PageTitle
        eyebrow="LINK CHECKER"
        title="Check a website link"
        subtitle="Review an unfamiliar website address before you decide whether to open it."
      />
      <div className="checker-layout">
        <Card className="checker-card">
          <div className="checker-intro">
            <span className="large-tool-icon">↗</span>
            <div>
              <h2>What would you like to review?</h2>
              <p>Paste a website address. NEXALUMI will not open or visit the link for you.</p>
            </div>
          </div>
          <form onSubmit={handleSubmit}>
            <div className="form-actions">
              <button type="button" className={`button ${bulkMode ? 'button-primary' : 'button-ghost'}`} onClick={() => { setBulkMode(!bulkMode); setInputError(''); setBulkResults(null); resetResultState(); }} disabled={loading}>{bulkMode ? 'Single URL mode' : 'Bulk check (up to 10)'}</button>
            </div>
            <label className="field" htmlFor="link-checker-url">
              <span>{bulkMode ? 'Website addresses (one per line)' : 'Website address'}</span>
              {bulkMode ? <textarea id="link-checker-url" rows="6" value={bulkValue} onChange={(event) => { setBulkValue(event.target.value); if (inputError) setInputError(''); setBulkResults(null); }} placeholder={'https://example.com\nhttps://example.org'} disabled={loading} /> : <input id="link-checker-url" name="url" type="text" inputMode="url" autoComplete="url" value={value} onChange={(event) => { setValue(event.target.value); if (inputError) setInputError(''); resetResultState(); }} placeholder="https://example.com" aria-invalid={Boolean(inputError)} aria-describedby={inputError ? 'link-checker-url-error' : 'link-checker-url-hint'} disabled={loading} />}
              <small id="link-checker-url-hint">{bulkMode ? 'Enter 1–10 complete HTTP or HTTPS URLs, one per line.' : 'Paste the complete URL, including https://'}</small>
              {inputError ? <small id="link-checker-url-error" className="field-error" role="alert">{inputError}</small> : null}
            </label>
            <div className="form-actions">
              <Button type="submit" disabled={loading} aria-busy={loading}>
                {loading ? 'Checking…' : bulkMode ? 'Check URLs' : 'Check Link'} <span>→</span>
              </Button>
              <button type="button" className="button button-ghost" onClick={handleClear} disabled={loading}>
                Clear
              </button>
              {retryable ? (
                <button
                  type="button"
                  className="button button-outline"
                  onClick={() => bulkMode ? runBulkCheck() : runCheck(value)}
                  disabled={loading}
                >
                  Retry
                </button>
              ) : null}
            </div>
          </form>
          {requestError ? (
            <p className="field-error" role="alert">
              {requestError}
            </p>
          ) : null}
          <Notice title="How this check works">
            The address is sent to the NEXALUMI backend and configured threat-intelligence providers (PhishTank, URLhaus and OTX). The submitted website is never opened or crawled. Avoid submitting private URLs or links containing access tokens. A result is not a guarantee of safety.
          </Notice>
        </Card>
        <div className="side-stack">
          <Card>
            <h3>Before you continue</h3>
            <ul className="check-list">
              <li>Do not share passwords or one-time passcodes.</li>
              <li>Be cautious with links that arrive unexpectedly.</li>
              <li>Verify unusual payment requests independently.</li>
            </ul>
          </Card>
          <Card className="soft-panel">
            <span className="eyebrow">GOOD TO KNOW</span>
            <h3>A result is not a guarantee.</h3>
            <p>
              Even legitimate-looking websites and messages can be misleading. Always consider the
              context. No known threat found does not guarantee safety.
            </p>
          </Card>
        </div>
      </div>
      {loading ? (
        <Card className="preview-result" aria-live="polite">
          <div className="result-preview-body">
            <div className="result-icon">…</div>
            <div>
              <span className="result-chip blue">Checking</span>
              <h3>Reviewing the website address</h3>
              <p>Please wait while NEXALUMI checks reputation information. The link is not being opened.</p>
            </div>
          </div>
        </Card>
      ) : null}
      {bulkResults && !loading ? (
        <Card className="preview-result" aria-live="polite">
          <div className="panel-heading"><div><span className="eyebrow">BULK CHECK RESULTS</span><h2>{bulkResults.length} URL results</h2></div></div>
          <div className="table-wrap"><table><thead><tr><th>HOST</th><th>VERDICT</th><th>RESULT</th><th>PROVIDERS</th></tr></thead><tbody>{bulkResults.map((item, index) => <tr key={`${item.submittedUrl}-${index}`}><td>{item.hostname || item.submittedUrl || 'Invalid URL'}</td><td><VerdictChip verdict={item.verdict} /></td><td>{item.classification}{item.verdict === 'FLAGGED' && item.flags?.length ? ` · ${item.flags.map((flag) => flag.code).join(', ')}` : ''}</td><td>{item.threatIntel?.successfulProviders ?? 0}/{item.threatIntel?.configuredProviders ?? 0}</td></tr>)}</tbody></table></div>
          <Notice>Bulk checks use the same provider sources and daily allowance. Unknown means the reputation could not be established.</Notice>
        </Card>
      ) : null}
      {result && !loading ? (
        <Card className="preview-result" aria-live="polite">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">CHECK RESULT</span>
              <h2>{result.classification}</h2>
            </div>
          </div>
          <div className="result-preview-body">
            <div className={`result-icon ${style.chip}`}>{style.icon}</div>
            <div>
              <VerdictChip verdict={result.verdict} />{' '}
              <span className={`result-chip ${style.chip}`}>{result.classification}</span>
              <h3>What this means</h3>
              <p>{result.explanation}</p>
            </div>
          </div>
          <div className="result-details">
            <div className="sample-value">
              <strong>Submitted URL</strong>
              <p>{result.submittedUrl}</p>
            </div>
            <div className="sample-value">
              <strong>Normalized hostname</strong>
              <p>{result.hostname || '—'}</p>
            </div>
            <div className="sample-value">
              <strong>Threat intelligence check status</strong>
              <p>
                {result.threatIntel?.statusLabel || 'Unavailable'}
                {result.threatIntel?.provider ? ` · ${result.threatIntel.provider}` : ''}
              </p>
            </div>
            {result.threatIntel?.providers?.length ? (
              <div className="sample-value">
                <strong>Provider-by-provider results</strong>
                <ul className="check-list">
                  {result.threatIntel.providers.map((provider) => (
                    <li key={provider.provider}>{provider.provider}: {provider.status}{provider.matched ? ' · threat match' : ''}</li>
                  ))}
                </ul>
                <small>{result.threatIntel.successfulProviders} of {result.threatIntel.configuredProviders} providers returned usable results{result.threatIntel.cached ? ' · cached result' : ''}.</small>
              </div>
            ) : null}
            <div className="sample-value">
              <strong>Detection source</strong>
              <p>{result.detectionSource || 'Unavailable'}</p>
            </div>
            {result.threatIntel?.categories?.length ? (
              <div className="sample-value">
                <strong>Detection categories</strong>
                <p>{result.threatIntel.categories.join(', ')}</p>
              </div>
            ) : null}
            {result.verdict === 'FLAGGED' && result.flags?.length ? (
              <div className="sample-value">
                <strong>Why this link was flagged</strong>
                <ul className="check-list">
                  {result.flags.map((flag) => (
                    <li key={flag.code}>{flag.message}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {result.verdict !== 'FLAGGED' && result.heuristicWarnings?.length ? (
              <div className="sample-value">
                <strong>Heuristic warnings</strong>
                <p>
                  These are NEXALUMI pattern warnings, not confirmed threat-intelligence detections.
                </p>
                <ul className="check-list">
                  {result.heuristicWarnings.map((warning) => (
                    <li key={warning.code}>{warning.message}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="sample-value">
              <strong>Check timestamp</strong>
              <p>{formatTimestamp(result.checkedAt)}</p>
            </div>
            {result.recommendations?.length ? (
              <div className="sample-value">
                <strong>Safety recommendations</strong>
                <ul className="check-list">
                  {result.recommendations.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}
    </>
  );
}

export default LinkChecker;
