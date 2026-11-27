/* Audit tab — every change made through this console (append-only on the server). */
(() => {
  'use strict';
  const App = window.AdminApp;
  const { api, attempt, icon, esc, when } = App;

  const S = { entries: [], entity: '', more: true };
  const ENTITIES = [['', 'Everything'], ['plan_limit', 'Plan limits'], ['feature_flag', 'Feature switches'], ['setting', 'Settings'], ['route', 'AI models'], ['feature', 'AI features'], ['provider', 'AI providers'], ['prompt', 'Prompts'], ['user', 'Users and grants'], ['push', 'Push messages'], ['admin', 'Administrators'], ['market', 'Market data'], ['logs', 'Log purges']];

  async function load(append) {
    const last = append && S.entries.length ? S.entries[S.entries.length - 1].id : undefined;
    const r = await api('audit', { limit: 100, entity: S.entity || undefined, before_id: last });
    S.entries = append ? S.entries.concat(r.entries) : r.entries;
    S.more = r.entries.length === 100;
  }

  const short = (v) => {
    if (v === null || v === undefined) return '<span class="muted">—</span>';
    const s = JSON.stringify(v);
    return '<code class="small">' + esc(s.length > 220 ? s.slice(0, 220) + '…' : s) + '</code>';
  };

  function render() {
    const rows = S.entries.map((e) => '<tr><td class="small">' + esc(when(e.at)) + '</td><td class="small">' + esc(e.admin_email || '') + '</td><td><span class="badge">' + esc(e.action) + '</span></td>' +
      '<td class="small">' + esc(e.entity) + (e.entity_id ? ' · <span class="mono">' + esc(e.entity_id) + '</span>' : '') + '</td><td>' + short(e.before) + '</td><td>' + short(e.after) + '</td></tr>').join('');
    return '<div class="page-head"><div><h2>Audit log</h2><p>Who changed what, and when. Entries cannot be edited or deleted, even by the server.</p></div></div>' +
      '<section class="panel"><header><h3>' + icon('history', 'lg') + 'Changes</h3><div class="toolbar"><select id="audit-entity" aria-label="Filter">' + ENTITIES.map(([k, l]) => '<option value="' + k + '"' + (S.entity === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div></header>' +
      (S.entries.length ? '<div class="table-wrap"><table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>What</th><th>Before</th><th>After</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<div class="empty">Nothing recorded yet.</div>') +
      (S.more ? '<div class="body"><button class="btn" data-action="audit-more">Load older</button></div>' : '') + '</section>';
  }

  async function click(a) {
    if (a === 'audit-more') { await attempt(() => load(true)); App.render(); }
  }
  async function change(ev) {
    if (ev.target.id !== 'audit-entity') return;
    S.entity = ev.target.value;
    await attempt(() => load(false)); App.render();
  }

  App.register('audit', { title: 'Audit', load: () => load(false), render, click, change, reset() { S.entries = []; S.entity = ''; } });
})();
