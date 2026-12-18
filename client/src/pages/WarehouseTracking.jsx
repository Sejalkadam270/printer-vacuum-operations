import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { formatDateTime } from '../utils/format.js';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import DateFilter, { presetRange } from '../components/DateFilter.jsx';
import { AgreementCell, AgreementStat } from '../components/Agreement.jsx';

// Warehouse tracking: the products at the warehouse counted two ways, by product and by the
// issue the agent found while testing.
//   Received             = every product sent to the warehouse
//   Pending verification = not checked yet
//   Verified             = the warehouse check is saved
//   Forwarded            = verified and the agent's issue is valid (goes on for processing;
//                          "issue not valid" products go to the admin instead)

const TABS = [['product', 'Product-wise'], ['issue', 'Issue-wise'], ['agreement', 'Agreement'], ['wrong', 'Wrong issues']];
const TYPE_SHORT = { printer: 'Printer', vacuum: 'Vacuum' };
const isListTab = (tab) => tab === 'agreement' || tab === 'wrong'; // tabs with their own data

// Date filter state, starting from ?from=&to= in the link (custom range) or "This month".
function useRange(initial) {
  const start = initial?.from || initial?.to ? 'custom' : 'month';
  const [preset, setPreset] = useState(start);
  const [custom, setCustom] = useState(() => (start === 'custom' ? { from: initial.from || '', to: initial.to || '' } : presetRange('month')));
  const range = useMemo(() => (preset === 'custom' ? custom : presetRange(preset)), [preset, custom]);
  return { preset, setPreset, custom, setCustom, range };
}

const agentSaidText = (s) => (s.issueFound === 'Yes' ? s.category || 'Issue (no category)' : s.issueFound === 'No' ? 'No issue' : 'Not recorded');
const foundText = (f) => [f.actualCategory, f.customIssue].filter(Boolean).join(' · ') || '—';

function Watch({ url }) {
  return url ? <a href={url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Watch</a> : <span className="muted">—</span>;
}

// Wrong issues: products where the warehouse said the agent's issue report was wrong.
function WrongIssuesTab({ initial }) {
  const navigate = useNavigate();
  const { preset, setPreset, custom, setCustom, range } = useRange(initial);
  const [agent, setAgent] = useState(initial?.agent || '');
  const [type, setType] = useState('');
  const [changed, setChanged] = useState(false);
  const [q, setQ] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    setError('');
    const params = {};
    if (range.from) params.from = range.from;
    if (range.to) params.to = range.to;
    if (changed) params.changed = '1';
    api.warehouseWrong(params).then(setData).catch((e) => setError(e.message));
  }, [range.from, range.to, changed]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data?.items || []).filter((i) => (!agent || i.agentId === agent)
      && (!type || i.productType === type)
      && (!needle || i.awb.toLowerCase().includes(needle) || String(i.customer).toLowerCase().includes(needle)));
  }, [data, agent, type, q]);

  const open = (i) => navigate(`/warehouse/${encodeURIComponent(i.id)}`);
  const Kind = ({ i }) => (i.kind === 'wrong'
    ? <span className="badge error">Issue not valid</span>
    : <span className="badge warn">Category changed</span>);
  const Edited = ({ i }) => (i.edited ? <span className="badge info" title="The warehouse corrected this check">Edited</span> : null);

  return (
    <>
      <DateFilter preset={preset} onPreset={setPreset} custom={custom} onCustom={setCustom} />
      <div className="filters">
        <select value={agent} onChange={(e) => setAgent(e.target.value)} aria-label="Agent">
          <option value="">All agents</option>
          {(data?.agents || []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          {agent && data && !data.agents.some((a) => a.id === agent) && <option value={agent}>Selected agent</option>}
        </select>
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Product type">
          <option value="">All products</option>
          {Object.entries(TYPE_SHORT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input className="search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search AWB or customer" />
        <label className="check small">
          <input type="checkbox" checked={changed} onChange={(e) => setChanged(e.target.checked)} /> Also show “Category changed”
        </label>
      </div>
      <p className="muted small">
        Products where the warehouse said the agent's issue report was <strong>not correct</strong>, by the day they were checked.
        “Category changed” = the warehouse agreed there is an issue but found a different one.
      </p>

      {error && <div className="alert error">{error}</div>}
      {!data && !error && <p className="muted">Loading…</p>}
      {data && (shown.length === 0 ? (
        <p className="muted">No wrong issues in this period.</p>
      ) : (
        <>
          <p className="small"><strong>{shown.length}</strong> product{shown.length === 1 ? '' : 's'}</p>
          <div className="table-wrap wh-table">
            <table>
              <thead>
                <tr>
                  <th>Checked</th><th>AWB</th><th>Product</th><th>Agent</th>
                  <th>Agent said</th><th>Warehouse found</th><th>Remarks</th><th>Agent video</th><th>Warehouse video</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((i) => (
                  <tr key={i.id} className="clickable" onClick={() => open(i)} title="Open the warehouse check">
                    <td>{formatDateTime(i.checkedAt)}<div className="muted small">{i.checkedBy}</div></td>
                    <td><Link to={`/warehouse/${encodeURIComponent(i.id)}`} onClick={(e) => e.stopPropagation()}>{i.awb}</Link></td>
                    <td>{i.productName} <span className="muted small">({TYPE_SHORT[i.productType] || i.productType})</span><div className="muted small">{i.customer}</div></td>
                    <td>{i.agent}</td>
                    <td className="tc-issue-yes">{agentSaidText(i.agentSaid)}</td>
                    <td><strong>{foundText(i.found)}</strong><div className="wrong-tags"><Kind i={i} /> <Edited i={i} /></div></td>
                    <td className="pre-wrap small">{i.found.remarks || '—'}</td>
                    <td><Watch url={i.agentSaid.videoURL} /></td>
                    <td><Watch url={i.found.videoURL} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="wh-cards">
            {shown.map((i) => (
              <article key={i.id} className="wh-card">
                <div className="wh-card-top">
                  <Link className="wh-card-awb" to={`/warehouse/${encodeURIComponent(i.id)}`}>{i.awb}</Link>
                  <span><Kind i={i} /> <Edited i={i} /></span>
                </div>
                <div className="wh-card-customer">{i.customer}</div>
                <div className="muted small">{i.productName} · {i.agent} · checked {formatDateTime(i.checkedAt)} by {i.checkedBy}</div>
                <dl className="details wrong-pair">
                  <dt>Agent said</dt><dd className="tc-issue-yes">{agentSaidText(i.agentSaid)}</dd>
                  <dt>Warehouse found</dt><dd><strong>{foundText(i.found)}</strong></dd>
                  {i.found.remarks && <><dt>Remarks</dt><dd className="pre-wrap">{i.found.remarks}</dd></>}
                </dl>
                <div className="wh-card-videos">
                  <span>Agent video: <Watch url={i.agentSaid.videoURL} /></span>
                  <span>Warehouse video: <Watch url={i.found.videoURL} /></span>
                </div>
              </article>
            ))}
          </div>
        </>
      ))}
    </>
  );
}

// Agreement tab: how often the warehouse agreed with each agent's issue report, for a period.
function AgreementTab({ onShowWrong }) {
  const { preset, setPreset, custom, setCustom, range } = useRange();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    setError('');
    const params = {};
    if (range.from) params.from = range.from;
    if (range.to) params.to = range.to;
    api.warehouseAgreement(params).then(setData).catch((e) => setError(e.message));
  }, [range.from, range.to]);

  return (
    <>
      <DateFilter preset={preset} onPreset={setPreset} custom={custom} onCustom={setCustom} />
      <p className="muted small">
        How often the warehouse said the agent's issue report was correct. Counted by the day the warehouse checked
        the product; products still waiting for a check are shown but not counted.
      </p>
      {error && <div className="alert error">{error}</div>}
      {!data && !error && <p className="muted">Loading…</p>}
      {data && (
        <>
          <section className="stats stats-4">
            <AgreementStat g={data.overall} label="Overall agreement" />
            <Card label="Agreed" value={data.overall.agreed} tone="ok" />
            <button type="button" className="stat warn clickable stat-btn" onClick={() => onShowWrong({ ...range })} title="Show these wrong issues">
              <div className="stat-value">{data.overall.checked - data.overall.agreed}</div>
              <div className="stat-label">Not agreed · show list</div>
            </button>
            <Card label="Waiting for check" value={data.overall.waiting} />
          </section>
          {data.agents.length === 0 ? (
            <p className="muted">No warehouse checks in this period.</p>
          ) : (
            <section className="card">
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Agent</th><th>Agreement</th><th>Agreed</th><th>Not agreed</th><th>Waiting for check</th></tr>
                  </thead>
                  <tbody>
                    {data.agents.map((a) => (
                      <tr key={a.id}>
                        <td><strong>{a.name}</strong></td>
                        <td><AgreementCell g={{ ...a, waiting: 0 }} /></td>
                        <td>{a.agreed}</td>
                        <td>
                          {a.checked - a.agreed > 0
                            ? <button type="button" className="link-btn" onClick={() => onShowWrong({ ...range, agent: a.id })} title={`Show ${a.name}'s wrong issues`}>{a.checked - a.agreed}</button>
                            : 0}
                        </td>
                        <td>{a.waiting}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}

const isForwarded = (i) => i.checked && i.issueValid === 'Yes';

function group(items, keyOf) {
  const map = new Map();
  for (const i of items) {
    const key = keyOf(i);
    const g = map.get(key) || { name: key, total: 0, pending: 0, verified: 0, forwarded: 0 };
    g.total += 1;
    if (i.checked) g.verified += 1; else g.pending += 1;
    if (isForwarded(i)) g.forwarded += 1;
    map.set(key, g);
  }
  return [...map.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

const issueName = (i) => (i.issueFound === 'Yes' ? i.category || 'Other' : i.issueFound === 'No' ? 'No issue found' : 'Not recorded');

function Card({ label, value, tone }) {
  return (
    <div className={`stat ${tone || ''}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

// One bar per row: verified (green) + pending (amber) fill the total; width is relative to the biggest row.
function Chart({ rows, title }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <section className="card">
      <h2>{title}</h2>
      <div className="trk-legend small muted">
        <span><i className="dot ok" /> Verified</span>
        <span><i className="dot warn" /> Pending verification</span>
      </div>
      <ul className="trk-chart">
        {rows.map((r) => (
          <li key={r.name}>
            <span className="trk-name" title={r.name}>{r.name}</span>
            <span className="trk-track" style={{ width: `${(r.total / max) * 100}%` }}>
              <span className="trk-seg ok" style={{ flexGrow: r.verified }} />
              <span className="trk-seg warn" style={{ flexGrow: r.pending }} />
            </span>
            <span className="trk-total">{r.total}</span>
            {r.forwarded > 0 && <span className="badge info">{r.forwarded} fwd</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Table({ rows, nameLabel, totalLabel, totals }) {
  return (
    <section className="card">
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>{nameLabel}</th><th>{totalLabel}</th><th>Pending verification</th><th>Verified</th><th>Forwarded</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td><td>{r.total}</td><td>{r.pending}</td><td>{r.verified}</td><td>{r.forwarded}</td>
              </tr>
            ))}
            <tr className="trk-total-row">
              <td>Total</td><td>{totals.total}</td><td>{totals.pending}</td><td>{totals.verified}</td><td>{totals.forwarded}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function WarehouseTracking() {
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  // The tab (and the wrong-issues filters) live in the link, e.g. ?tab=wrong&agent=U-1&from=…&to=…
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'product';
  const setTab = (key) => setParams(key === 'product' ? {} : { tab: key });
  const showWrong = ({ from, to, agent } = {}) => setParams({
    tab: 'wrong', ...(from && { from }), ...(to && { to }), ...(agent && { agent }),
  });
  const wrongInitial = { from: params.get('from') || '', to: params.get('to') || '', agent: params.get('agent') || '' };

  useEffect(() => {
    api.warehouseQueue().then(setItems).catch((e) => setError(e.message));
  }, []);

  const byProduct = useMemo(() => group(items || [], (i) => i.productName || 'Unknown'), [items]);
  const byIssue = useMemo(() => group(items || [], issueName), [items]);

  if (!['warehouse', 'admin'].includes(user.role)) return <Navigate to="/" replace />;

  const all = items || [];
  const totals = {
    total: all.length,
    pending: all.filter((i) => !i.checked).length,
    verified: all.filter((i) => i.checked).length,
    forwarded: all.filter(isForwarded).length,
  };
  const rows = tab === 'product' ? byProduct : byIssue;

  return (
    <>
      <div className="page-head">
        <h1>Warehouse tracking</h1>
        <Link className="btn ghost" to="/warehouse">← Warehouse</Link>
      </div>

      <div className="tabs">
        {TABS.map(([key, label]) => (
          <button key={key} className={`tab ${tab === key ? 'active' : ''}`} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>

      {isListTab(tab) && user.role === 'warehouse' && (
        <p className="muted small">Showing only the checks <strong>you</strong> did. Admins see every warehouse user's checks.</p>
      )}
      {tab === 'agreement' && <AgreementTab onShowWrong={showWrong} />}
      {/* key: a new link (e.g. another agent) starts the list with its filters. */}
      {tab === 'wrong' && <WrongIssuesTab key={params.toString()} initial={wrongInitial} />}
      {!isListTab(tab) && error && <div className="alert error">{error}</div>}
      {!isListTab(tab) && !items && !error && <p className="muted">Loading…</p>}
      {!isListTab(tab) && items && (
        <>
          <section className="stats stats-4">
            <Card label={tab === 'product' ? 'Total received' : 'Total products'} value={totals.total} />
            <Card label="Pending verification" value={totals.pending} tone="warn" />
            <Card label="Verified" value={totals.verified} tone="ok" />
            <Card label="Forwarded" value={totals.forwarded} tone="info" />
          </section>

          {rows.length === 0 ? (
            <p className="muted">No products at the warehouse yet.</p>
          ) : (
            <>
              <Chart rows={rows} title={tab === 'product' ? 'Products at a glance' : 'Issues at a glance'} />
              <Table
                rows={rows}
                totals={totals}
                nameLabel={tab === 'product' ? 'Product' : 'Issue'}
                totalLabel={tab === 'product' ? 'Total received' : 'Total products'}
              />
            </>
          )}
        </>
      )}
    </>
  );
}
