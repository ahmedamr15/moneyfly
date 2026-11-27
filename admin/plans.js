/* Plans tab — the Free and Pro numbers and the feature switches the iPhone app reads.
 * Stored in the plan_limits / feature_flags tables, served to the app by app-config.
 * Every save is one server transaction that also writes the audit log. */
(() => {
  'use strict';
  const App = window.AdminApp;
  const { api, attempt, toast, icon, esc, when, askConfirm } = App;

  const S = { limits: [], flags: [], busy: '' };
  const UNIT = { count: '', per_month: 'per month', days: 'days', months: 'months', rows: 'rows' };

  async function load() {
    const r = await api('plans_get');
    S.limits = r.limits; S.flags = r.flags;
  }

  function limitRow(l) {
    const ro = !App.can('editor');
    return '<tr data-key="' + esc(l.key) + '"><td><div>' + esc(l.label) + '</div><div class="muted small mono">' + esc(l.key) + (UNIT[l.unit] ? ' · ' + esc(UNIT[l.unit]) : '') + '</div>' +
      (l.description ? '<div class="muted small">' + esc(l.description) + '</div>' : '') + '</td>' +
      '<td><input name="free" type="number" min="0" max="' + esc(l.max_value) + '" step="1" value="' + esc(l.free_value) + '" aria-label="' + esc(l.label) + ' Free"' + (ro ? ' disabled' : '') + '></td>' +
      '<td><input name="pro" type="number" min="0" max="' + esc(l.max_value) + '" step="1" value="' + (l.pro_value ?? '') + '" placeholder="unlimited" aria-label="' + esc(l.label) + ' Pro"' + (ro ? ' disabled' : '') + '></td>' +
      '<td class="muted small">' + (l.updated_by ? esc(when(l.updated_at)) + '<br>' + esc(l.updated_by) : '') + '</td>' +
      '<td class="num">' + (ro ? '' : '<button class="btn sm" data-action="save-limit"' + (S.busy === l.key ? ' disabled' : '') + '>' + (S.busy === l.key ? icon('loader', 'spin') : 'Save') + '</button>') + '</td></tr>';
  }

  function flagRow(f) {
    const ro = !App.can('editor');
    return '<tr data-key="' + esc(f.key) + '"><td><div>' + esc(f.label) + (f.built_in ? '' : ' <span class="badge warn">only builds that know it</span>') + '</div><div class="muted small mono">' + esc(f.key) + '</div>' +
      (f.description ? '<div class="muted small">' + esc(f.description) + '</div>' : '') + '</td>' +
      '<td><label class="switch-label"><span class="switch"><input type="checkbox" data-flag="' + esc(f.key) + '"' + (f.enabled ? ' checked' : '') + (ro ? ' disabled' : '') + '><span class="track"></span></span><span>' + (f.enabled ? 'On' : 'Off') + '</span></label></td>' +
      '<td class="muted small">' + (f.updated_by ? esc(when(f.updated_at)) + '<br>' + esc(f.updated_by) : '') + '</td>' +
      '<td class="num">' + (!ro && !f.built_in ? '<button class="btn sm danger" data-action="delete-flag">Delete</button>' : '') + '</td></tr>';
  }

  function render() {
    return '<div class="page-head"><div><h2>Plans</h2><p>What Free and Pro users get, and switches to turn app features off. The app picks changes up within about 10 minutes (on launch, sign-in, or returning to the app); offline phones keep the last values they saw, and builds without remote settings use the numbers built into them.</p></div></div>' +
      '<section class="panel"><header><h3>' + icon('shield', 'lg') + 'Plan limits</h3><span class="muted small">Leave Pro empty for unlimited. Pro can never be lower than Free.</span></header>' +
      '<div class="table-wrap"><table><thead><tr><th>Limit</th><th>Free</th><th>Pro</th><th>Last change</th><th></th></tr></thead><tbody>' + S.limits.map(limitRow).join('') + '</tbody></table></div>' +
      '<div class="body"><p class="muted small">People already above a lowered Free limit keep what they have (read-only past the cap); nothing is deleted. Server-side AI caps are separate: Settings → Server-side AI caps.</p></div></section>' +
      '<section class="panel"><header><h3>' + icon('alert', 'lg') + 'Feature switches</h3><span class="muted small">Takes effect on the next refresh in the app</span></header>' +
      '<div class="table-wrap"><table><thead><tr><th>Switch</th><th>State</th><th>Last change</th><th></th></tr></thead><tbody>' + S.flags.map(flagRow).join('') + '</tbody></table></div>' +
      (App.can('editor') ? '<form class="body search-row" id="flag-add"><label class="field"><span>New switch name</span><input name="key" type="text" placeholder="myFeature" pattern="[a-z][A-Za-z0-9]{1,39}" required spellcheck="false" autocomplete="off"></label>' +
        '<label class="field grow"><span>Label</span><input name="label" type="text" maxlength="80" required></label><button class="btn" type="submit">' + icon('plus') + 'Add</button></form>' +
        '<div class="body"><p class="muted small">A new switch only does something in an app build whose code reads that exact name. The three built-in ones are read by the current app.</p></div>' : '') +
      '</section>';
  }

  async function click(a, t) {
    const tr = t.closest('tr[data-key]');
    if (a === 'save-limit') {
      const free = tr.querySelector('[name=free]').value.trim(), pro = tr.querySelector('[name=pro]').value.trim();
      if (free === '' || !/^\d+$/.test(free) || (pro !== '' && !/^\d+$/.test(pro))) { toast('Use whole numbers, 0 or more.', 'err'); return; }
      S.busy = tr.dataset.key; App.render();
      const r = await attempt(() => api('plan_limit_set', { key: tr.dataset.key, free_value: Number(free), pro_value: pro === '' ? null : Number(pro) }), 'Limit saved');
      S.busy = '';
      if (r) await attempt(load);
      App.render();
    }
    if (a === 'delete-flag') {
      if (!(await askConfirm({ title: 'Delete this switch?', message: tr.dataset.key + ' will be removed. Apps that read it treat a missing switch as ON.', confirmLabel: 'Delete', danger: true }))) return;
      if (await attempt(() => api('feature_flag_delete', { key: tr.dataset.key }), 'Switch deleted')) { await attempt(load); App.render(); }
    }
  }

  async function change(ev) {
    const box = ev.target.closest && ev.target.closest('input[data-flag]');
    if (!box) return;
    const key = box.dataset.flag, on = box.checked;
    if (!on && !(await askConfirm({ title: 'Turn this off for everyone?', message: 'The app hides this feature for every user once it refreshes its settings.', confirmLabel: 'Turn off', danger: true }))) { box.checked = true; return; }
    await attempt(() => api('feature_flag_set', { key, enabled: on }), on ? 'Switched on' : 'Switched off');
    await attempt(load); App.render();
  }

  async function submit(ev) {
    if (ev.target.id !== 'flag-add') return;
    ev.preventDefault();
    const f = ev.target;
    if (await attempt(() => api('feature_flag_set', { key: f.key.value.trim(), label: f.label.value.trim(), enabled: true }), 'Switch added')) { await attempt(load); App.render(); }
  }

  App.register('plans', { title: 'Plans', load, render, click, change, submit, reset() { S.limits = []; S.flags = []; } });
})();
