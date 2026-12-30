/* ANISHA ONE — Admin Panel (vanilla JS SPA) */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = (n, d) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: d ? 2 : 0, minimumFractionDigits: d ? 2 : 0 });
  const inrShort = (n) => { n = Number(n || 0); return n >= 1e7 ? '₹' + (n / 1e7).toFixed(1) + ' Cr' : n >= 1e5 ? '₹' + (n / 1e5).toFixed(1) + ' L' : inr(n); };
  const dt = (d, t) => { if (!d) return '—'; const x = new Date(String(d).replace(' ', 'T')); if (isNaN(x)) return esc(d); return x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: t === 'y' ? 'numeric' : undefined }) + (t === true ? ' ' + x.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }) : ''); };
  const S = { token: null, me: null, lk: null };
  try { S.token = sessionStorage.getItem('adm_token'); } catch (e) { /* ignore */ }
  const view = $('#view');

  // ------------------------------------------------------------------ api
  async function api(url, opts = {}) {
    const o = { headers: {}, ...opts };
    if (S.token) o.headers.Authorization = 'Bearer ' + S.token;
    if (o.body && !(o.body instanceof FormData)) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(o.body); }
    const r = await fetch('/api' + url, o);
    const nt = r.headers.get('X-Refresh-Token');
    if (nt) setToken(nt);
    if (r.status === 401 && !url.startsWith('/auth')) { logout('Session expired — please login again'); throw new Error('Session expired'); }
    const ct = r.headers.get('content-type') || '';
    const data = ct.includes('json') ? await r.json() : await r.blob();
    if (!r.ok) { const e = new Error(data.error || 'Error'); e.data = data; throw e; }
    return data;
  }
  function setToken(t) { S.token = t; try { sessionStorage.setItem('adm_token', t); } catch (e) { /* ignore */ } }
  function toast(m) { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(() => { t.style.display = 'none'; }, 3000); }
  function modal(html, wide) { $('#mbody').className = 'mcard' + (wide ? ' wide' : ''); $('#mbody').innerHTML = html; $('#modal').classList.add('on'); $$('#mbody [data-close]').forEach((b) => { b.onclick = closeModal; }); }
  function closeModal() { $('#modal').classList.remove('on'); }
  $('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });
  const mh = (title, sub) => `<div class="mh"><div><h2>${title}</h2>${sub ? `<div class="small muted">${sub}</div>` : ''}</div><button class="btn sm x" data-close>✕</button></div>`;
  const statusBadge = (s) => {
    const m = { Completed: 'b-green', Paid: 'b-green', Verified: 'b-green', Final: 'b-blue', Received: 'b-green', Resolved: 'b-green', Filed: 'b-green', Active: 'b-green', active: 'b-green', Confirmed: 'b-green', 'Request Received': 'b-purple', 'Under Review': 'b-blue', 'Documents Required': 'b-yellow', 'Partner Assigned': 'b-blue', Processing: 'b-orange', Rejected: 'b-red', Cancelled: 'b-red', Unpaid: 'b-red', 'Part paid': 'b-yellow', Receivable: 'b-yellow', Open: 'b-red', Due: 'b-red', Requested: 'b-yellow', Uploaded: 'b-grey', Missing: 'b-red', New: 'b-purple', disabled: 'b-red', Scheduled: 'b-grey', 'Reminder sent': 'b-yellow', 'Docs pending': 'b-yellow', Pending: 'b-yellow' };
    return `<span class="badge ${m[s] || 'b-grey'}">${esc(s)}</span>`;
  };
  const opts = (list, sel, blank) => (blank !== undefined ? `<option value="">${esc(blank)}</option>` : '') + list.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(l)}</option>`; }).join('');

  // generic table
  function table(cols, rows, { onRow, empty = 'No records' } = {}) {
    if (!rows.length) return `<div class="empty">${empty}</div>`;
    const id = 't' + Math.random().toString(36).slice(2, 8);
    setTimeout(() => { const t = document.getElementById(id); if (t && onRow) t.addEventListener('click', (e) => { if (e.target.closest('button,a,input,select')) return; const tr = e.target.closest('tr[data-i]'); if (tr) onRow(rows[+tr.dataset.i]); }); });
    return `<div class="tw"><table id="${id}"><tr>${cols.map((c) => `<th>${c[0]}</th>`).join('')}</tr>${rows.map((r, i) => `<tr data-i="${i}" class="${onRow ? 'click' : ''}">${cols.map((c) => `<td>${typeof c[1] === 'function' ? c[1](r) : esc(r[c[1]])}</td>`).join('')}</tr>`).join('')}</table></div>`;
  }

  // generic form modal: fields [{k,l,t,o,full,req}]
  function formModal(title, fields, values, onSave, { wide, extra = '', del } = {}) {
    values = values || {};
    const f = (x) => {
      const v = values[x.k] == null ? (x.def == null ? '' : x.def) : values[x.k];
      let inp;
      if (x.t === 'select') inp = `<select name="${x.k}">${opts(x.o, v, x.blank)}</select>`;
      else if (x.t === 'textarea') inp = `<textarea name="${x.k}" rows="${x.rows || 3}">${esc(typeof v === 'object' ? JSON.stringify(v, null, 2) : v)}</textarea>`;
      else if (x.t === 'check') return `<div class="${x.full ? 'full' : ''}"><label style="display:flex;gap:8px;align-items:center;margin-top:16px"><input type="checkbox" name="${x.k}" style="width:auto" ${v && v !== '0' ? 'checked' : ''}> ${x.l}</label></div>`;
      else { let vv = v; if (x.t === 'datetime-local' && v) vv = String(v).replace(' ', 'T').slice(0, 16); if (x.t === 'date' && v) vv = String(v).slice(0, 10); inp = `<input name="${x.k}" type="${x.t || 'text'}" value="${esc(vv)}" ${x.req ? 'required' : ''} ${x.t === 'number' ? 'step="any"' : ''}>`; }
      return `<div class="${x.full ? 'full' : ''}"><label>${x.l}${x.req ? ' *' : ''}</label>${inp}</div>`;
    };
    modal(`${mh(title)}<form id="fm"><div class="fgrid">${fields.map(f).join('')}</div>${extra}<div class="err" id="fmErr"></div>
      <div style="display:flex;gap:8px;margin-top:16px">${del ? '<button type="button" class="btn red" id="fmDel">Delete</button>' : ''}<span style="flex:1"></span><button type="button" class="btn" data-close>Cancel</button><button class="btn gold">Save</button></div></form>`, wide);
    $('#fm').onsubmit = async (e) => {
      e.preventDefault();
      const out = {};
      fields.forEach((x) => {
        const el = $(`#fm [name="${x.k}"]`); if (!el) return;
        if (x.t === 'check') out[x.k] = el.checked ? 1 : 0;
        else if (x.json) { try { out[x.k] = el.value.trim() ? JSON.parse(el.value) : null; } catch (er) { out[x.k] = el.value.split('\n').map((s) => s.trim()).filter(Boolean); } }
        else out[x.k] = el.value;
      });
      try { await onSave(out); closeModal(); toast('Saved ✓'); } catch (er) { const m = $('#fmErr'); m.textContent = er.message; m.style.display = 'block'; }
    };
    if (del) $('#fmDel').onclick = async () => { if (!confirm('Delete this record permanently?')) return; try { await del(); closeModal(); toast('Deleted'); } catch (er) { toast(er.message); } };
  }

  // ------------------------------------------------------------------ menu / routing
  const MENU = [
    ['dashboard', '📊', 'Dashboard'], ['customers', '👥', 'Customers'], ['staff', '🧑‍💼', 'Staff'], ['join', '🤝', 'Join Our Staff'], ['roles', '🔐', 'Roles & Permissions'],
    ['categories', '🗂', 'Service Categories'], ['services', '🧩', 'Services & Forms'], ['applications', '📂', 'Applications / Leads'], ['leads', '📥', 'Staff Leads'], ['leadmonthly', '🗓', 'Staff Monthly Report'], ['documents', '📁', 'Documents'],
    ['partners', '🤝', 'Partners'], ['lenders', '🏦', 'Lenders & DSA Codes'], ['insurance', '🛡', 'Insurance Policies'], ['filings', '🧾', 'ITR / GST Tracking'],
    ['property', '🏠', 'Property Listings'], ['appointments', '📅', 'Appointments'], ['payments', '💳', 'Payments & Invoices'], ['upi', '📲', 'Payment UPI / QR'], ['commission', '💰', 'Commission'],
    ['notifications', '🔔', 'Notifications'], ['reports', '📈', 'Reports & Analytics'], ['complaints', '⚠', 'Complaints'], ['content', '📝', 'App Content'],
    ['languages', '🌐', 'Languages'], ['office', '🏢', 'Office Address'], ['security', '🛡', 'Privacy & Security'], ['audit', '⏱', 'Audit Logs'], ['backup', '💾', 'Backup & Restore'],
  ];
  const LEAD_OK = ['dashboard', 'customers', 'join', 'leads', 'leadmonthly', 'applications', 'documents', 'insurance', 'filings', 'property', 'appointments', 'payments', 'complaints', 'reports'];
  function renderMenu(cur) {
    const items = S.me.role === 'admin' ? MENU : MENU.filter((m) => LEAD_OK.includes(m[0]));
    $('#menu').innerHTML = items.map((m) => `<a data-k="${m[0]}" class="${m[0] === cur ? 'on' : ''}"><span>${m[1]}</span>${m[2]}</a>`).join('');
    $$('#menu a').forEach((a) => { a.onclick = () => { go(a.dataset.k); $('#sb').classList.remove('open'); }; });
  }
  window.go = (k, arg) => { location.hash = k + (arg ? '/' + arg : ''); };
  async function route() {
    const [k, arg] = (location.hash.slice(1) || 'dashboard').split('/');
    const m = MENU.find((x) => x[0] === k) || MENU[0];
    renderMenu(m[0]);
    $('#pgTitle').textContent = m[0] === 'dashboard' ? 'Admin Dashboard' : m[2];
    $('#pgSub').textContent = m[0] === 'dashboard' ? new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    view.innerHTML = '<div class="empty">Loading…</div>';
    try { await V[m[0]](arg); } catch (e) { view.innerHTML = `<div class="card"><div class="err" style="display:block">${esc(e.message)}</div></div>`; }
  }
  window.addEventListener('hashchange', route);

  // ------------------------------------------------------------------ views
  const V = {};

  V.dashboard = async () => {
    const d = await api('/admin/dashboard');
    const k = d.kpi;
    const max = Math.max(1, ...d.revenue.map((r) => Number(r.amount)));
    const short = { loans: 'Loans', insurance: 'Ins.', tax: 'ITR', gst: 'GST', business: 'Biz reg', banking: 'Bank', accounting: 'Acct', property: 'Prop.', documentation: 'Docs', investment: 'Inv.', consultancy: 'Consult' };
    view.innerHTML = `
      <div class="kpis">
        <div class="kpi"><span>Total customers</span><b style="color:var(--navy)">${k.customers.toLocaleString('en-IN')}</b><small>+${k.customers_month} this month</small></div>
        <div class="kpi"><span>Total leads</span><b style="color:var(--blue)">${Number(k.leads_month).toLocaleString('en-IN')}</b><small>this month</small></div>
        <div class="kpi"><span>New applications</span><b style="color:var(--gold)">${k.new_apps}</b><small>today ${k.new_today}</small></div>
        <div class="kpi"><span>Pending</span><b style="color:var(--red)">${k.pending}</b><small>${k.docs_required} docs required</small></div>
        <div class="kpi"><span>Completed</span><b style="color:var(--green)">${k.completed_month}</b><small>this month</small></div>
        <div class="kpi"><span>Revenue</span><b style="color:var(--purple)">${inrShort(Number(k.fees_month) + Number(k.commission_month))}</b><small>fees + commission</small></div>
      </div>
      <div class="g2">
        <div class="card"><h3>Service-wise revenue (this month, ₹)</h3><div class="bars">${d.revenue.map((r) => `<div class="b"><em>${Number(r.amount) ? inrShort(r.amount) : ''}</em><i style="height:${(Number(r.amount) / max) * 140}px"></i>${short[r.slug] || r.category}</div>`).join('')}</div></div>
        <div class="card"><h3>Staff performance</h3>${table([['Staff', (r) => `<b>${esc(r.name)}</b> <span class="muted">(${esc(r.department || '')})</span>`], ['Assigned', 'assigned'], ['Completed', 'completed'], ['Pending', 'pending']], d.staff)}</div>
        <div class="card"><h3>Partner performance</h3>${table([['Partner', 'name'], ['Cases', 'cases'], ['Done', 'done'], ['Commission', (r) => Number(r.commission) ? inr(r.commission) : '—']], d.partners)}</div>
        <div class="card"><h3>Pending by status <span class="r"><button class="btn sm" onclick="go('applications')">Open queue →</button></span></h3>${table([['Status', (r) => statusBadge(r.status)], ['Count', 'count'], ['Oldest', (r) => `${r.oldest_days} day${r.oldest_days == 1 ? '' : 's'}`]], d.pending)}</div>
      </div>`;
  };

  // ---------------------------------------------------------------- applications
  V.applications = async (arg) => {
    const st = V.applications.st || (V.applications.st = { tab: 'all', q: '', sel: new Set(), mode: 'apps' });
    if (arg) { setTimeout(() => openApp(arg), 50); }
    if (st.mode === 'leads') return leadsView(st);
    const d = await api(`/admin/applications?tab=${st.tab}&q=${encodeURIComponent(st.q)}${st.status ? '&status=' + encodeURIComponent(st.status) : ''}`);
    const c = d.counts;
    const tabs = [['all', 'All', d.open], ['unassigned', 'Unassigned', d.unassigned], ['loans', 'Loans', c.loans], ['insurance', 'Insurance', c.insurance], ['tax', 'ITR', c.tax], ['gst', 'GST', c.gst], ['business', 'Biz reg', c.business], ['property', 'Property', c.property], ['others', 'Others', Object.entries(c).filter(([k]) => !['loans', 'insurance', 'tax', 'gst', 'business', 'property'].includes(k)).reduce((a, [, v]) => a + v, 0)]];
    $('#pgSub').textContent = 'Review → assign staff → assign authorized partner → track';
    view.innerHTML = `
      <div class="toolbar"><button class="btn navy" id="newApp">+ New application</button><button class="btn ghost" id="toLeads">📞 Call-back leads</button>
        <input id="aq" placeholder="Search App ID / customer / mobile" value="${esc(st.q)}"><select id="ast">${opts(S.lk.statuses, st.status, 'All statuses')}</select>
        <span style="flex:1"></span><select id="bulkStaff" style="min-width:160px">${opts(S.lk.staff.map((s) => [s.id, s.name + ' (' + (s.department || '') + ')']), '', 'Assign selected to…')}</select><button class="btn gold" id="bulkGo">Assign selected</button></div>
      <div class="tabs">${tabs.map((t) => `<button data-t="${t[0]}" class="${st.tab === t[0] ? 'on' : ''}">${t[1]}<i>${t[2] || 0}</i></button>`).join('')}</div>
      <div class="card" style="padding:0">${table([
        ['<input type="checkbox" id="selAll" style="width:auto">', (r) => `<input type="checkbox" class="sel" value="${r.id}" style="width:auto" ${st.sel.has(String(r.id)) ? 'checked' : ''}>`],
        ['App ID', (r) => `<b>${esc(r.app_no)}</b>`], ['Customer', (r) => `${esc(r.customer_name)}<div class="small muted">${esc(r.customer_mobile)}</div>`], ['Service', 'service_name'],
        ['Submitted', (r) => dt(r.submitted_at)], ['Status', (r) => statusBadge(r.status)], ['Assigned staff', (r) => r.staff_name ? esc(r.staff_name) : '<span class="badge b-red">Unassigned</span>'], ['Partner', (r) => esc(r.partner_name || '—')]],
        d.rows, { onRow: (r) => openApp(r.id), empty: 'No applications in this view' })}</div>`;
    $$('.tabs button').forEach((b) => { b.onclick = () => { st.tab = b.dataset.t; route(); }; });
    $('#aq').onkeydown = (e) => { if (e.key === 'Enter') { st.q = e.target.value; route(); } };
    $('#ast').onchange = (e) => { st.status = e.target.value; route(); };
    $$('.sel').forEach((c) => { c.onchange = () => { c.checked ? st.sel.add(c.value) : st.sel.delete(c.value); }; });
    $('#selAll') && ($('#selAll').onchange = (e) => { $$('.sel').forEach((c) => { c.checked = e.target.checked; c.onchange(); }); });
    $('#bulkGo').onclick = async () => { const sid = $('#bulkStaff').value; if (!sid || !st.sel.size) return toast('Select applications and a staff member'); await api('/admin/applications/bulk-assign', { method: 'POST', body: { ids: [...st.sel], staff_id: sid } }); st.sel.clear(); toast('Assigned ✓'); route(); };
    $('#newApp').onclick = newApp;
    $('#toLeads').onclick = () => { st.mode = 'leads'; route(); };
  };

  async function leadsView(st) {
    const rows = await api('/admin/callback-leads');
    $('#pgSub').textContent = 'Call-back requests from the website';
    view.innerHTML = `<div class="toolbar"><button class="btn ghost" id="back">← Applications</button></div><div class="card" style="padding:0">${table([
      ['Date', (r) => dt(r.created_at, true)], ['Name', 'name'], ['Mobile', (r) => `<a href="tel:${esc(r.mobile)}">${esc(r.mobile)}</a>`], ['Service', 'service'], ['City', 'city'], ['Status', (r) => statusBadge(r.status)], ['Assigned', (r) => esc(r.assigned_name || '—')], ['Notes', 'notes']],
    rows, { onRow: (r) => formModal('Call-back lead', [
      { k: 'name', l: 'Name' }, { k: 'mobile', l: 'Mobile' }, { k: 'service', l: 'Service' }, { k: 'city', l: 'City' },
      { k: 'status', l: 'Status', t: 'select', o: ['New', 'Contacted', 'Converted', 'Not interested'] }, { k: 'assigned_to', l: 'Assigned to', t: 'select', o: S.lk.staff.map((s) => [s.id, s.name]), blank: '—' }, { k: 'notes', l: 'Notes', t: 'textarea', full: true }],
    r, async (b) => { await api('/admin/callback-leads/' + r.id, { method: 'PUT', body: b }); route(); }) })}</div>`;
    $('#back').onclick = () => { st.mode = 'apps'; route(); };
  }

  async function openApp(id) {
    const a = await api('/admin/applications/' + id);
    const lenders = S.lk.lenders;
    const fd = Object.entries(a.form_data || {}).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `<span>${esc(a.form_labels[k] || k)}</span><b>${esc(v === true ? 'Yes' : v)}</b>`).join('');
    const docsReq = Array.from(new Set([...(a.service_documents || []), ...(a.pending_docs || [])]));
    modal(`${mh(`${esc(a.app_no)} · ${esc(a.service_name)} · ${esc(a.customer_name)}`, `${statusBadge(a.status)} · Submitted ${dt(a.submitted_at, true)} via ${esc(a.source)}`)}
      <div class="card" style="background:#fafbfe">
        <div class="drawer">
          <div><label>Assign staff</label><select id="aStaff">${opts(S.lk.staff.map((s) => [s.id, `${s.name} (${s.department || ''})`]), a.assigned_staff_id, 'Unassigned')}</select></div>
          <div><label>Assign partner</label><select id="aPartner">${opts(S.lk.partners.map((p) => [p.id, p.name]), a.partner_id, '—')}</select></div>
          <div><label>Lender</label><select id="aLender">${opts(lenders.map((l) => [l.id, l.name]), a.lender_id, '—')}</select></div>
          <div><label>DSA code</label><select id="aDsa">${opts(S.lk.dsa.map((d) => [d.id, d.code]), a.dsa_code_id, '(auto)')}</select></div>
          <div><label>Priority</label><select id="aPri">${opts(['Normal', 'High', 'Urgent', 'Low'], a.priority)}</select></div>
          <div><label>Amount (₹)</label><input id="aAmt" type="number" value="${a.amount || ''}"></div>
          <div><button class="btn gold" id="aSave">Assign &amp; notify</button></div>
        </div>
      </div>
      <div class="g2">
        <div>
          <div class="card"><h3>Customer</h3><div class="kv"><span>Customer ID</span><b>${esc(a.customer_code)}</b><span>Mobile</span><b><a href="tel:${esc(a.customer_mobile)}">${esc(a.customer_mobile)}</a> · <a target="_blank" href="https://wa.me/91${esc(a.customer_mobile)}">WhatsApp</a></b><span>District</span><b>${esc(a.customer_district || '—')}</b><span>Language</span><b>${esc((a.customer_language || '').toUpperCase())}</b><span>Service fee</span><b>${Number(a.fee) ? inr(a.fee) + ' + GST' : '—'}</b></div></div>
          <div class="card"><h3>Application details</h3><div class="kv">${fd || '<span>—</span>'}</div></div>
          <div class="card"><h3>Update status</h3>
            <select id="uSt">${opts(S.lk.statuses, a.status)}</select>
            <label>Remark (visible to customer)</label><textarea id="uRem" rows="2">${esc(a.customer_remark || '')}</textarea>
            <label>Pending documents (comma separated, shown to customer)</label><input id="uPend" value="${esc((a.pending_docs || []).join(', '))}">
            <label>Internal note</label><textarea id="uInt" rows="2">${esc(a.internal_note || '')}</textarea>
            <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="uNot" checked style="width:auto"> Notify customer (push + SMS)</label>
            <div style="display:flex;gap:8px;margin-top:10px"><button class="btn navy" id="uSave">Save update</button><button class="btn" id="uDocs">Request documents</button><button class="btn red" id="uRej">Reject</button></div>
          </div>
        </div>
        <div>
          <div class="card"><h3>Documents <span class="muted small">${a.documents.length} / ${docsReq.length} uploaded</span><span class="r"><label class="btn sm" style="margin:0">⬆ Upload<input type="file" id="aUp" style="display:none" accept="image/*,application/pdf"></label></span></h3>
            ${docsReq.filter((d) => !a.documents.find((x) => x.doc_type === d)).map((d) => `<div class="switch"><span>📄 ${esc(d)}</span>${statusBadge('Missing')}</div>`).join('')}
            ${a.documents.map((d) => `<div class="switch"><span>📄 ${esc(d.doc_type)} <span class="small muted">${esc(d.original_name)}</span></span><span style="display:flex;gap:4px;align-items:center">${statusBadge(d.status)}${d.has_file ? `<button class="btn sm" data-view="${d.id}">View</button>` : ''}<button class="btn sm" data-ver="${d.id}">✓</button><button class="btn sm" data-rej="${d.id}">✗</button></span></div>`).join('')}
          </div>
          <div class="card"><h3>Status history</h3><div class="hist">${a.history.map((h) => `<div><b>${dt(h.created_at, true)}</b> · ${esc(h.status)} — ${esc(h.remark || '')} <span class="muted">(${esc(h.actor || '')})</span>${h.internal_note ? `<div class="small muted">🔒 ${esc(h.internal_note)}</div>` : ''}</div>`).join('')}</div></div>
          ${a.payments.length ? `<div class="card"><h3>Payments</h3>${a.payments.map((p) => `<div class="switch"><span>${esc(p.receipt_no)} · ${esc(p.mode || '')}</span><span>${inr(p.total, 1)} ${statusBadge(p.status)}</span></div>`).join('')}</div>` : ''}
          <div style="display:flex;gap:8px"><button class="btn" id="aPay">💳 Record payment</button><button class="btn" id="aCom">💰 Add commission</button></div>
        </div>
      </div>`, true);
    const reload = () => openApp(id);
    $('#aSave').onclick = async () => { await api(`/admin/applications/${id}/assign`, { method: 'POST', body: { assigned_staff_id: $('#aStaff').value || null, partner_id: $('#aPartner').value || null, lender_id: $('#aLender').value || null, dsa_code_id: $('#aDsa').value || null, priority: $('#aPri').value, amount: $('#aAmt').value || null } }); toast('Assigned & notified ✓'); reload(); refreshIfApps(); };
    const upd = async (status, extra = {}) => { await api(`/admin/applications/${id}/status`, { method: 'POST', body: { status, remark: $('#uRem').value, internal_note: $('#uInt').value, pending_docs: $('#uPend').value.split(',').map((s) => s.trim()).filter(Boolean), notify: $('#uNot').checked, ...extra } }); toast('Updated ✓'); reload(); refreshIfApps(); };
    $('#uSave').onclick = () => upd($('#uSt').value);
    $('#uDocs').onclick = () => { if (!$('#uPend').value) { $('#uPend').focus(); return toast('Type the pending documents first'); } upd('Documents Required'); };
    $('#uRej').onclick = () => { if (!$('#uRem').value) { $('#uRem').focus(); return toast('Add a remark with the reason'); } if (confirm('Reject this application?')) upd('Rejected'); };
    $$('[data-ver]').forEach((b) => { b.onclick = async () => { await api(`/admin/documents/${b.dataset.ver}/verify`, { method: 'POST', body: { status: 'Verified' } }); reload(); }; });
    $$('[data-rej]').forEach((b) => { b.onclick = async () => { const r = prompt('Reason (shown to customer)', 'unclear — please upload a clear copy'); if (r === null) return; await api(`/admin/documents/${b.dataset.rej}/verify`, { method: 'POST', body: { status: 'Rejected', remark: r } }); reload(); }; });
    $$('[data-view]').forEach((b) => { b.onclick = () => viewDoc(b.dataset.view); });
    $('#aUp').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; const t = prompt('Document type (e.g. GST certificate, Policy copy)', 'Final document'); if (!t) return; const fd = new FormData(); fd.append('file', f); fd.append('doc_type', t); fd.append('final', confirm('Mark as final deliverable for the customer?') ? '1' : ''); await api(`/admin/applications/${id}/documents`, { method: 'POST', body: fd }); toast('Uploaded ✓'); reload(); };
    $('#aPay').onclick = () => formModal('Record payment — ' + a.app_no, [{ k: 'amount', l: 'Service fee (₹, before GST)', t: 'number', def: a.fee }, { k: 'gst', l: 'GST (₹, blank = 18%)', t: 'number' }, { k: 'paid_amount', l: 'Amount received now (₹)', t: 'number' }, { k: 'mode', l: 'Mode', t: 'select', o: ['UPI', 'Cash', 'Bank', 'Card'] }, { k: 'reference', l: 'Reference / UTR', full: true }], {}, async (b) => { await api('/admin/payments', { method: 'POST', body: { ...b, application_id: id } }); reload(); });
    $('#aCom').onclick = () => formModal('Commission — ' + a.app_no, [{ k: 'partner_id', l: 'Partner', t: 'select', o: S.lk.partners.map((p) => [p.id, p.name]) }, { k: 'base_amount', l: 'Sanction / premium (₹)', t: 'number', def: a.amount }, { k: 'commission', l: 'Commission (₹)', t: 'number' }, { k: 'status', l: 'Status', t: 'select', o: ['Receivable', 'Received'] }, { k: 'received_on', l: 'Received on', t: 'date' }], { partner_id: a.partner_id }, async (b) => { await api('/admin/commissions', { method: 'POST', body: { ...b, application_id: id } }); toast('Commission saved'); });
  }
  function refreshIfApps() { if (location.hash.startsWith('#applications') || location.hash === '' || location.hash === '#dashboard') setTimeout(() => { const keep = $('#modal').classList.contains('on'); if (!keep) route(); }, 10); }

  async function viewDoc(id) {
    const blob = await api(`/documents/${id}/file`);
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  }

  async function newApp() {
    formModal('New application (walk-in / phone)', [
      { k: 'name', l: 'Customer name', req: 1 }, { k: 'mobile', l: 'Mobile', req: 1 }, { k: 'city', l: 'City' }, { k: 'district', l: 'District' },
      { k: 'service_id', l: 'Service', t: 'select', o: S.lk.services.map((s) => [s.id, `${s.category} · ${s.name_en}`]), full: true },
      { k: 'amount', l: 'Amount (loans, ₹)', t: 'number' }, { k: 'source', l: 'Source', t: 'select', o: ['office', 'phone', 'whatsapp', 'referral'] },
      { k: 'language', l: 'Language', t: 'select', o: [['en', 'English'], ['hi', 'Hindi'], ['or', 'Odia']] }, { k: 'priority', l: 'Priority', t: 'select', o: ['Normal', 'High', 'Urgent'] }],
    {}, async (b) => { const r = await api('/admin/applications', { method: 'POST', body: b }); toast('Created ' + r.app_no); route(); });
  }

  // ---------------------------------------------------------------- staff shared leads
  V.leads = async () => {
    const st = V.leads.st || (V.leads.st = { q: '', status: 'Pending' });
    const d = await api(`/admin/staff-leads?q=${encodeURIComponent(st.q)}${st.status ? '&status=' + st.status : ''}${st.staff ? '&staff_id=' + st.staff : ''}`);
    const sm = d.summary;
    $('#pgSub').textContent = 'Leads shared by staff → approve → incentive → convert to application';
    view.innerHTML = `<div class="kpis" style="grid-template-columns:repeat(5,1fr)">
        <div class="kpi"><span>Pending approval</span><b style="color:var(--gold)">${sm.pending || 0}</b></div>
        <div class="kpi"><span>Approved</span><b style="color:var(--green)">${sm.approved || 0}</b></div>
        <div class="kpi"><span>Rejected</span><b style="color:var(--red)">${sm.rejected || 0}</b></div>
        <div class="kpi"><span>Total incentive</span><b style="color:var(--navy)">${inr(sm.incentive_total)}</b></div>
        <div class="kpi"><span>Incentive to pay</span><b style="color:var(--purple)">${inr(sm.incentive_due)}</b></div></div>
      <div class="toolbar"><div class="tabs" style="margin:0">${[['Pending', 'Pending'], ['Approved', 'Approved'], ['Converted', 'Converted'], ['Rejected', 'Rejected'], ['', 'All']].map(([k, l]) => `<button data-ls="${k}" class="${st.status === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <select id="lStaff">${opts(S.lk.staff.map((x) => [x.id, x.name]), st.staff, 'All staff')}</select><input id="lq" placeholder="Lead no / customer / mobile" value="${esc(st.q)}"></div>
      <div class="card" style="padding:0">${table([['Lead', (r) => `<b>${esc(r.lead_no)}</b><div class="small muted">${dt(r.created_at, true)}</div>`], ['Shared by', (r) => `${esc(r.staff_name)} <span class="small muted">${esc(r.staff_code)}</span>`], ['Customer', (r) => `${esc(r.customer_name)}<div class="small muted">${esc(r.mobile)} · ${esc(r.city || '')}</div>`], ['Service', (r) => esc(r.service_name || '—')], ['Amount', (r) => r.amount ? inr(r.amount) : '—'], ['Docs', (r) => Number(r.doc_count) ? `📎 ${r.doc_count}` : '—'],
        ['Status', (r) => statusBadge(r.status === 'Converted' ? 'Completed' : r.status === 'Pending' ? 'Requested' : r.status === 'Approved' ? 'Verified' : r.status).replace(/>[^<]*</, `>${esc(r.status)}<`)], ['Incentive', (r) => Number(r.incentive) ? `${inr(r.incentive)} ${statusBadge(r.incentive_status === 'Paid' ? 'Paid' : 'Pending')}` : '—'], ['Application', (r) => esc(r.app_no || '—')]], d.rows, { onRow: openLead, empty: 'No leads in this view' })}</div>`;
    $$('[data-ls]').forEach((b) => { b.onclick = () => { st.status = b.dataset.ls; route(); }; });
    $('#lStaff').onchange = (e) => { st.staff = e.target.value; route(); };
    $('#lq').onkeydown = (e) => { if (e.key === 'Enter') { st.q = e.target.value; route(); } };
  };
  function openLead(l) {
    modal(`${mh(`${esc(l.lead_no)} · ${esc(l.customer_name)}`, `Shared by ${esc(l.staff_name)} on ${dt(l.created_at, true)} · ${esc(l.status)}`)}
      <div class="kv"><span>Mobile</span><b><a href="tel:${esc(l.mobile)}">${esc(l.mobile)}</a></b><span>City</span><b>${esc(l.city || '—')}</b><span>Service</span><b>${esc(l.service_name || '—')}</b><span>Amount</span><b>${l.amount ? inr(l.amount) : '—'}</b><span>Notes</span><b>${esc(l.notes || '—')}</b>${l.app_no ? `<span>Application</span><b>${esc(l.app_no)}</b>` : ''}</div>
      <div class="card" style="margin-top:14px"><h3>Documents from staff</h3><div id="ldDocs" class="small muted">Loading…</div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;align-items:center"><input id="ldDt" placeholder="Document type e.g. Aadhaar" style="max-width:220px"><input type="file" id="ldF" accept="application/pdf,image/*"><button class="btn sm" id="ldUp">⬆ Upload</button></div></div>
      <div class="card" style="margin-top:14px;background:#fafbfe"><h3>Approval &amp; incentive</h3>
        <div class="fgrid"><div><label>Incentive for staff (₹)</label><input id="ldInc" type="number" value="${Number(l.incentive) || ''}" placeholder="e.g. 500"></div>
        <div><label>Incentive status</label><select id="ldIst">${opts(['Pending', 'Paid'], l.incentive_status === 'Paid' ? 'Paid' : 'Pending')}</select></div>
        <div class="full"><label>Remark (shown to staff)</label><input id="ldRem" value="${esc(l.admin_remark || '')}"></div></div>
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn green" id="ldApp">✓ Approve</button><button class="btn red" id="ldRej">✗ Reject</button>${['Approved', 'Converted'].includes(l.status) ? '<button class="btn" id="ldPay">💰 Save incentive status</button>' : ''}</div></div>
      ${!l.application_id && l.status !== 'Rejected' ? `<div class="card"><h3>Convert to application</h3><div class="small muted">Creates the customer (if new) and an application assigned to ${esc(l.staff_name)}.</div><select id="ldSvc" style="margin-top:8px">${opts(S.lk.services.map((x) => [x.id, x.category + ' · ' + x.name_en]), l.service_id, 'Choose service')}</select><button class="btn navy" id="ldConv" style="margin-top:8px">Convert → application</button></div>` : ''}`);
    const done = () => { closeModal(); route(); };
    const loadDocs = async () => {
      try {
        const docs = await api(`/staff/leads/${l.id}/documents`);
        $('#ldDocs').innerHTML = docs.length ? docs.map((d) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--line)"><span><b>${esc(d.doc_type)}</b> <span class="muted">${esc(d.original_name || '')} · ${dt(d.created_at, true)}</span></span><button class="btn sm" data-ldv="${d.id}">👁 View</button></div>`).join('') : 'No documents uploaded with this lead.';
        $$('[data-ldv]').forEach((b) => { b.onclick = async () => { try { const blob = await api(`/documents/lead/${b.dataset.ldv}/file`); window.open(URL.createObjectURL(blob), '_blank'); } catch (e) { toast(e.message); } }; });
      } catch (e) { $('#ldDocs').textContent = e.message; }
    };
    loadDocs();
    $('#ldUp').onclick = async () => {
      const f = $('#ldF').files[0]; if (!f) return toast('Choose a file');
      const fd = new FormData(); fd.append('doc_type', $('#ldDt').value || 'Document'); fd.append('file', f);
      try { await api(`/staff/leads/${l.id}/documents`, { method: 'POST', body: fd }); toast('Uploaded'); $('#ldF').value = ''; $('#ldDt').value = ''; loadDocs(); } catch (e) { toast(e.message); }
    };
    $('#ldApp').onclick = async () => { await api(`/admin/staff-leads/${l.id}/decision`, { method: 'POST', body: { status: 'Approved', incentive: $('#ldInc').value, incentive_status: $('#ldIst').value, admin_remark: $('#ldRem').value } }); toast('Approved — staff notified'); done(); };
    $('#ldRej').onclick = async () => { if (!$('#ldRem').value) { $('#ldRem').focus(); return toast('Add a remark with the reason'); } await api(`/admin/staff-leads/${l.id}/decision`, { method: 'POST', body: { status: 'Rejected', admin_remark: $('#ldRem').value } }); toast('Rejected'); done(); };
    if ($('#ldPay')) $('#ldPay').onclick = async () => { await api(`/admin/staff-leads/${l.id}/incentive`, { method: 'POST', body: { incentive: $('#ldInc').value, incentive_status: $('#ldIst').value } }); toast('Incentive updated'); done(); };
    if ($('#ldConv')) $('#ldConv').onclick = async () => { try { const r = await api(`/admin/staff-leads/${l.id}/convert`, { method: 'POST', body: { service_id: $('#ldSvc').value } }); toast('Created ' + r.app_no); done(); } catch (e) { toast(e.message); } };
  }

  // ---------------------------------------------------------------- office address
  V.office = async () => {
    const s0 = await api('/admin/settings');
    $('#pgSub').textContent = 'Shown on the website (top bar, footer, contact page) and in the app';
    view.innerHTML = `<div class="card" style="max-width:720px"><h3>🏢 Office address &amp; contact</h3>
      <label>Office address</label><textarea id="oA" rows="4" placeholder="Shop / building, street, area, city, district, PIN">${esc(s0.office_address && s0.office_address !== 'Office address (to add)' ? s0.office_address : '')}</textarea>
      <label>Google Maps link (optional)</label><input id="oM" value="${esc(s0.office_map_url || '')}" placeholder="https://maps.google.com/...">
      <label>Office timing</label><input id="oT" value="${esc(s0.office_hours || 'Mon–Sat 9:30 AM – 7 PM')}">
      <div class="fgrid"><div><label>Phone</label><input id="oP" value="${esc(s0.phone || '')}"></div><div><label>WhatsApp (with 91)</label><input id="oW" value="${esc(s0.whatsapp || '')}"></div><div class="full"><label>Email</label><input id="oE" value="${esc(s0.email || '')}"></div></div>
      <button class="btn gold" id="oS" style="margin-top:14px">Save</button></div>`;
    $('#oS').onclick = async () => { await api('/admin/settings', { method: 'PUT', body: { office_address: $('#oA').value.trim() || 'Office address (to add)', office_map_url: $('#oM').value.trim(), office_hours: $('#oT').value.trim(), phone: $('#oP').value.trim(), whatsapp: $('#oW').value.trim(), email: $('#oE').value.trim() } }); toast('Saved ✓ — live on website'); };
  };

  // ---------------------------------------------------------------- payment UPI / QR
  V.upi = async () => {
    const [s0, pi] = await Promise.all([api('/admin/settings'), api('/payment-info')]);
    $('#pgSub').textContent = 'Shown on the website (/pay), in the customer app Payment screen and in the staff app';
    view.innerHTML = `<div class="card" style="max-width:720px"><h3>📲 UPI payment details</h3>
      <div class="fgrid"><div><label>UPI ID</label><input id="uI" value="${esc(s0.upi_id || '')}" placeholder="name@okhdfcbank"></div><div><label>Payee name (shown to customer)</label><input id="uN" value="${esc(s0.upi_name || 'Anisha Financial Services')}"></div>
      <div class="full"><label>Note for customers (optional)</label><input id="uT" value="${esc(s0.upi_note || '')}" placeholder="e.g. Send payment screenshot on WhatsApp 89080 90002"></div></div>
      <button class="btn gold" id="uS" style="margin-top:14px">Save UPI details</button>
      <h3 style="margin-top:26px">QR code (scanner)</h3>
      <div id="uQ">${pi.qr_url ? `<img src="${pi.qr_url}" style="width:200px;border:1px solid var(--line);border-radius:10px;padding:8px;background:#fff">` : '<p class="small muted">No QR uploaded yet.</p>'}</div>
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;align-items:center"><input type="file" id="uF" accept="image/*"><button class="btn sm" id="uU">⬆ Upload QR</button>${pi.qr_url ? '<button class="btn sm light" id="uD">Remove QR</button>' : ''}</div>
      <p class="small muted" style="margin-top:14px">Website page: <a href="/pay" target="_blank" style="color:var(--blue)">/pay</a></p></div>`;
    $('#uS').onclick = async () => { await api('/admin/settings', { method: 'PUT', body: { upi_id: $('#uI').value.trim(), upi_name: $('#uN').value.trim(), upi_note: $('#uT').value.trim() } }); toast('Saved ✓'); };
    $('#uU').onclick = async () => { const f = $('#uF').files[0]; if (!f) return toast('Choose the QR image'); const fd = new FormData(); fd.append('file', f); try { await api('/admin/payment-qr', { method: 'POST', body: fd }); toast('QR uploaded ✓'); route(); } catch (e) { toast(e.message); } };
    if ($('#uD')) $('#uD').onclick = async () => { if (!confirm('Remove the QR code?')) return; await api('/admin/payment-qr/delete', { method: 'POST' }); route(); };
  };

  // ---------------------------------------------------------------- staff monthly lead & incentive report
  V.leadmonthly = async (m) => {
    const d = await api('/admin/staff-leads/monthly' + (m ? '?month=' + m : ''));
    const mname = (x) => { const [y, mo] = x.split('-'); return new Date(+y, +mo - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' }); };
    const tot = d.rows.reduce((a, r) => { ['shared', 'approved', 'converted', 'rejected', 'pending'].forEach((k) => { a[k] = (a[k] || 0) + r[k]; }); ['incentive_earned', 'incentive_paid', 'incentive_due'].forEach((k) => { a[k] = (a[k] || 0) + Number(r[k]); }); return a; }, {});
    $('#pgSub').textContent = 'Leads shared by staff and their incentive, month by month (by the month the lead was shared)';
    view.innerHTML = `<div class="card"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><label style="margin:0">Month</label>
        <select id="mSel" style="max-width:220px">${(d.months.length ? d.months : [{ month: d.month }]).map((x) => `<option value="${x.month}" ${x.month === d.month ? 'selected' : ''}>${mname(x.month)}</option>`).join('')}</select>
        <button class="btn sm" id="mCsv">⬇ Download CSV</button></div>
      <div class="kpis" style="margin-top:14px">${[['Leads shared', tot.shared || 0], ['Approved', tot.approved || 0], ['Converted', tot.converted || 0], ['Rejected', tot.rejected || 0], ['Incentive earned', inr(tot.incentive_earned || 0)], ['Incentive paid', inr(tot.incentive_paid || 0)], ['Incentive due', inr(tot.incentive_due || 0)]].map(([l, v]) => `<div class="kpi"><div class="small muted">${l}</div><b style="font-size:20px">${v}</b></div>`).join('')}</div></div>
      <div class="card" style="padding:0;margin-top:14px">${table([['Staff', (r) => `<b>${esc(r.staff_name)}</b><div class="small muted">${esc(r.staff_code || '')}</div>`], ['Shared', 'shared'], ['Pending', 'pending'], ['Approved', 'approved'], ['Converted', 'converted'], ['Rejected', 'rejected'], ['Incentive earned', (r) => inr(r.incentive_earned)], ['Paid', (r) => inr(r.incentive_paid)], ['Due', (r) => `<b>${inr(r.incentive_due)}</b>`]], d.rows)}</div>
      <div class="card" style="margin-top:14px"><h3>All months</h3>${table([['Month', (r) => `<a style="color:var(--blue);cursor:pointer" data-mo="${r.month}">${mname(r.month)}</a>`], ['Shared', 'shared'], ['Approved', 'approved'], ['Converted', 'converted'], ['Rejected', 'rejected'], ['Incentive earned', (r) => inr(r.incentive_earned)], ['Paid', (r) => inr(r.incentive_paid)], ['Due', (r) => inr(r.incentive_due)]], d.months)}</div>`;
    $('#mSel').onchange = () => go('leadmonthly', $('#mSel').value);
    $$('[data-mo]').forEach((a) => { a.onclick = () => go('leadmonthly', a.dataset.mo); });
    $('#mCsv').onclick = () => {
      const head = ['Month', 'Staff code', 'Staff name', 'Shared', 'Pending', 'Approved', 'Converted', 'Rejected', 'Incentive earned', 'Incentive paid', 'Incentive due'];
      const lines = [head, ...d.rows.map((r) => [d.month, r.staff_code, r.staff_name, r.shared, r.pending, r.approved, r.converted, r.rejected, r.incentive_earned, r.incentive_paid, r.incentive_due])].map((r) => r.map((v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(','));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })); a.download = `staff-leads-${d.month}.csv`; a.click();
    };
  };

  // ---------------------------------------------------------------- customers & documents
  V.customers = async (arg) => {
    const st = V.customers.st || (V.customers.st = { q: '', mode: 'all' });
    $('#pgSub').textContent = 'Unique Customer ID · service-wise & staff-wise lists · consent records';
    const tabs = `<div class="tabs">${[['all', 'All customers'], ['service', 'Service-wise'], ['staff', 'Staff-wise'], ['del', 'Deletion requests']].map(([k, l]) => `<button data-cm="${k}" class="${st.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    let summary = '';
    let qs = `q=${encodeURIComponent(st.q)}`;
    if (st.mode === 'del') qs += '&deletion=1';
    if (st.mode === 'service') {
      const rows = await api('/admin/customers-by-service');
      summary = `<div class="card"><h3>Customers by service <span class="small muted">click a service to see its customers</span></h3>${table([['Service', (r) => `<b>${esc(r.service)}</b>`], ['Category', 'category'], ['Customers', 'customers'], ['Applications', 'applications']], rows, { onRow: (r) => { st.sel = r.id; st.selName = r.service; route(); }, empty: 'No applications yet' })}</div>`;
      if (st.sel) qs += '&service_id=' + st.sel;
    }
    if (st.mode === 'staff') {
      const rows = await api('/admin/customers-by-staff');
      summary = `<div class="card"><h3>Customers by staff <span class="small muted">click a staff member to see their customers</span></h3>${table([['Staff', (r) => `<b>${esc(r.name)}</b> <span class="muted small">${esc(r.code)}</span>`], ['Department', 'department'], ['Customers', 'customers'], ['Applications', 'applications'], ['Leads shared', 'leads']], rows, { onRow: (r) => { st.selStaff = r.id; st.selStaffName = r.name; route(); } })}</div>`;
      if (st.selStaff) qs += '&staff_id=' + st.selStaff;
    }
    const show = st.mode === 'all' || st.mode === 'del' || (st.mode === 'service' && st.sel) || (st.mode === 'staff' && st.selStaff);
    const rows = show ? await api('/admin/customers?' + qs) : [];
    const title = st.mode === 'service' && st.sel ? `Customers of: ${esc(st.selName)}` : st.mode === 'staff' && st.selStaff ? `Customers of staff: ${esc(st.selStaffName)}` : '';
    view.innerHTML = `${tabs}${summary}${show ? `<div class="toolbar">${title ? `<b style="color:var(--navy)">${title}</b><button class="btn sm" id="cClr">✕ Clear</button>` : ''}<input id="cq" placeholder="Search name / mobile / ID / district" value="${esc(st.q)}"><span class="small muted">${rows.length} customers</span></div>
      <div class="card" style="padding:0">${table([['Customer ID', (r) => `<b>${esc(r.code)}</b>`], ['Name', 'name'], ['Mobile', 'mobile'], ['District', (r) => esc(r.district || '—')], ['Services', (r) => `<span class="small">${esc(r.services || '—')}</span>`], ['Staff', (r) => `<span class="small">${esc(r.staff_names || '—')}</span>`], ['Apps', 'apps'], ['Joined', (r) => dt(r.created_at, 'y')], ['', (r) => r.delete_requested_at ? '<span class="badge b-red">Deletion requested</span>' : '']], rows, { onRow: (r) => openCustomer(r.id) })}</div>` : ''}`;
    $$('[data-cm]').forEach((b) => { b.onclick = () => { st.mode = b.dataset.cm; st.sel = st.selStaff = null; route(); }; });
    if ($('#cq')) $('#cq').onkeydown = (e) => { if (e.key === 'Enter') { st.q = e.target.value; route(); } };
    if ($('#cClr')) $('#cClr').onclick = () => { st.sel = st.selStaff = null; route(); };
    if (arg) openCustomer(arg);
  };
  async function openCustomer(id) {
    const u = await api('/admin/customers/' + id);
    modal(`${mh(`${esc(u.name)} · ${esc(u.code)}`, `Joined ${dt(u.created_at, 'y')} · ${esc(u.mobile || '')}`)}
      <div class="g2"><div class="card"><h3>Profile <span class="r">${S.me.role === 'admin' ? '<button class="btn sm" id="cPw">🔑 Password</button>' : ''}<button class="btn sm" id="cEdit">Edit</button></span></h3><div class="kv"><span>Mobile</span><b>${esc(u.mobile)}</b><span>Email</span><b>${esc(u.email || '—')}</b><span>City / District</span><b>${esc(u.city || '—')} / ${esc(u.district || '—')}</b><span>Language</span><b>${esc(u.language)}</b><span>Status</span><b>${esc(u.status)}</b></div>
        ${u.delete_requested_at ? `<div class="note" style="margin-top:10px">Deletion requested on ${dt(u.delete_requested_at, 'y')} <button class="btn sm red" id="cApprove">Approve deletion</button></div>` : ''}</div>
      <div class="card"><h3>Consent history</h3>${table([['Date', (r) => dt(r.created_at, 'y')], ['Version', 'version'], ['Purpose', 'purpose']], u.consents)}</div></div>
      <div class="card"><h3>Applications</h3>${table([['App ID', 'app_no'], ['Service', 'service_name'], ['Date', (r) => dt(r.submitted_at, 'y')], ['Status', (r) => statusBadge(r.status)], ['Staff', (r) => esc(r.staff_name || '—')]], u.applications, { onRow: (r) => openApp(r.id) })}</div>
      <div class="g2"><div class="card"><h3>Documents</h3>${table([['Document', 'doc_type'], ['App', 'app_no'], ['Status', (r) => statusBadge(r.status)]], u.documents)}</div>
      <div class="card"><h3>Payments</h3>${table([['Receipt', 'receipt_no'], ['Total', (r) => inr(r.total, 1)], ['Status', (r) => statusBadge(r.status)]], u.payments)}</div></div>`, true);
    $('#cEdit').onclick = () => formModal('Edit customer', [{ k: 'name', l: 'Name' }, { k: 'mobile', l: 'Mobile' }, { k: 'email', l: 'Email' }, { k: 'language', l: 'Language', t: 'select', o: [['en', 'English'], ['hi', 'Hindi'], ['or', 'Odia']] }, { k: 'city', l: 'City' }, { k: 'district', l: 'District' }, { k: 'address', l: 'Address', t: 'textarea', full: true }, { k: 'status', l: 'Status', t: 'select', o: ['active', 'disabled'] }], u, async (b) => { await api('/admin/customers/' + id, { method: 'PUT', body: b }); route(); });
    if ($('#cPw')) $('#cPw').onclick = () => setPassword(u);
    if ($('#cApprove')) $('#cApprove').onclick = async () => { if (!confirm('Approve deletion? Personal data will be anonymised; financial records are retained.')) return; await api(`/admin/customers/${id}/approve-deletion`, { method: 'POST' }); closeModal(); route(); };
  }

  V.documents = async () => {
    const st = V.documents.st || (V.documents.st = { q: '' });
    const [rows, logs] = await Promise.all([api(`/admin/documents?q=${encodeURIComponent(st.q)}${st.status ? '&status=' + st.status : ''}`), api('/admin/document-access-logs')]);
    $('#pgSub').textContent = 'Private file references — no public links. Every access is logged.';
    view.innerHTML = `<div class="toolbar"><input id="dq" placeholder="Search document / App ID / customer" value="${esc(st.q)}"><select id="dst">${opts(['Uploaded', 'Verified', 'Rejected', 'Final'], st.status, 'All statuses')}</select></div>
      <div class="card" style="padding:0">${table([['Document', (r) => `${esc(r.original_name)}<div class="small muted">${esc(r.doc_type)}</div>`], ['Application', (r) => esc(r.app_no || '—')], ['Customer', 'customer_name'], ['Status', (r) => statusBadge(r.status)], ['Access', (r) => r.status === 'Final' ? '🔒 time-limited link' : '🔒 private'], ['Uploaded', (r) => dt(r.created_at, true)], ['', (r) => r.has_file ? `<button class="btn sm" data-view="${r.id}">View</button>` : '<span class="small muted">sample</span>']], rows)}</div>
      <div class="card"><h3>Document access log</h3>${table([['When', (r) => dt(r.created_at, true)], ['User', (r) => `${esc(r.user_name || '—')} <span class="muted small">${esc(r.user_role || '')}</span>`], ['Action', 'action'], ['File', (r) => `${esc(r.original_name)} <span class="muted">(${esc(r.app_no || '')})</span>`]], logs)}</div>`;
    $('#dq').onkeydown = (e) => { if (e.key === 'Enter') { st.q = e.target.value; route(); } };
    $('#dst').onchange = (e) => { st.status = e.target.value; route(); };
    $$('[data-view]').forEach((b) => { b.onclick = () => viewDoc(b.dataset.view); });
  };

  function setPassword(u) {
    formModal(`Change password — ${esc(u.name)} ${u.code ? '(' + esc(u.code) + ')' : ''}`, [{ k: 'password', l: 'New password (min 4)', req: 1, full: true }], {}, async (b) => {
      await api(`/admin/users/${u.id}/password`, { method: 'POST', body: { password: b.password } });
    });
  }

  // ---------------------------------------------------------------- staff & roles
  V.staff = async () => {
    const rows = await api('/admin/staff');
    $('#pgSub').textContent = 'Staff logins are created only by Admin';
    const admins = S.me.role === 'admin' ? await api('/admin/admins') : [];
    view.innerHTML = `<div class="toolbar"><button class="btn gold" id="sNew">+ Create staff login</button></div>
      ${admins.length ? `<div class="card"><h3>Admin users</h3>${table([['Name', 'name'], ['Mobile', 'mobile'], ['Email', 'email'], ['Last login', (r) => dt(r.last_login_at, true)], ['', (r) => `<button class="btn sm" data-apw="${r.id}">🔑 Change password</button>`]], admins)}</div>` : ''}
      <div class="card" style="padding:0">${table([['Staff ID', (r) => `<b>${esc(r.code)}</b>`], ['Name', 'name'], ['Mobile', 'mobile'], ['Role', (r) => r.role === 'teamlead' ? 'Team lead' : 'Staff'], ['Services', 'services_handled'], ['Open cases', 'open_cases'], ['Last login', (r) => dt(r.last_login_at, true)], ['Status', (r) => statusBadge(r.status === 'active' ? 'Active' : r.status)]], rows, { onRow: editStaff })}</div>`;
    $('#sNew').onclick = () => editStaff(null);
    $$('[data-apw]').forEach((b) => { b.onclick = () => setPassword(admins.find((a) => String(a.id) === b.dataset.apw)); });
  };
  const STAFF_F = [{ k: 'name', l: 'Name', req: 1 }, { k: 'mobile', l: 'Mobile', req: 1 }, { k: 'email', l: 'Email (team lead uses it to login to admin)' }, { k: 'role', l: 'Role', t: 'select', o: [['staff', 'Staff'], ['teamlead', 'Team lead']] }, { k: 'department', l: 'Department' }, { k: 'services_handled', l: 'Services handled' }, { k: 'designation', l: 'Designation' }];
  function editStaff(r) {
    if (!r) return formModal('Create staff login', STAFF_F, { role: 'staff' }, async (b) => { const x = await api('/admin/staff', { method: 'POST', body: b }); alert(`Staff login created\n\nStaff ID: ${x.code}\nPassword: ${x.password}\n\nShare this securely. Staff can login in the ANISHA ONE app (Staff login) with Staff ID or mobile.`); route(); });
    formModal(`${r.code} · ${r.name}`, [...STAFF_F, { k: 'status', l: 'Status', t: 'select', o: ['active', 'disabled'] }], r, async (b) => { await api('/admin/staff/' + r.id, { method: 'PUT', body: b }); route(); },
      { extra: '<button type="button" class="btn" id="sReset" style="margin-top:12px">🔑 Change password</button>' });
    $('#sReset').onclick = () => setPassword(r);
  }

  V.roles = async () => {
    const d = await api('/admin/roles');
    const PK = [['view_customers', 'View customers'], ['assign_applications', 'Assign applications'], ['update_applications', 'Change status / remarks'], ['verify_documents', 'Verify documents'], ['payments', 'Payments & invoices'], ['commission', 'Commission, DSA, lenders'], ['export_data', 'Export data'], ['settings', 'Settings, translations']];
    const roles = ['admin', 'teamlead', 'staff', 'customer'];
    const get = (r, k) => (d.perms.find((p) => p.role === r && p.perm_key === k) || {}).scope || '';
    const lab = { all: '✓', assigned: 'Assigned', own: 'Own', view: 'View', '': '—' };
    view.innerHTML = `<div class="card"><h3>Role &amp; permission management <span class="small muted">(enforced in app &amp; API)</span></h3><div class="tw"><table class="perm"><tr><th>Permission</th>${roles.map((r) => `<th style="text-align:center">${r === 'teamlead' ? 'Team lead' : r[0].toUpperCase() + r.slice(1)}</th>`).join('')}</tr>
      ${PK.map(([k, l]) => `<tr><td>${l}</td>${roles.map((r) => r === 'admin' ? `<td><b>${lab[get(r, k)] || '✓'}</b></td>` : `<td><select data-r="${r}" data-k="${k}" style="width:auto">${opts([['', '—'], ['all', '✓ All'], ['assigned', 'Assigned'], ['own', 'Own'], ['view', 'View']], get(r, k))}</select></td>`).join('')}</tr>`).join('')}</table></div>
      <p class="small muted">Staff always see only customers assigned to them. Financial settings, commission, DSA codes, export and reassignment are admin-only.</p></div>
      <div class="card"><h3>Admin assignment workflow</h3><div class="small">Customer submits → Admin reviews → Admin assigns staff → Staff contacts customer → Documents checked → Authorized partner gets case → Staff updates progress → Customer notified → Case completed.<br>Every status change is saved in <b>application_status_history</b> with user, date &amp; remark.</div></div>`;
    $$('select[data-r]').forEach((s) => { s.onchange = async () => { await api('/admin/roles', { method: 'PUT', body: { role: s.dataset.r, perm_key: s.dataset.k, scope: s.value } }); toast('Permission updated'); }; });
  };

  // ---------------------------------------------------------------- services
  V.categories = async () => {
    const rows = await api('/admin/categories');
    view.innerHTML = `<div class="toolbar"><button class="btn gold" id="cNew">+ Category</button></div><div class="g3">${rows.map((c, i) => `<div class="catcard" data-i="${i}" style="border-top:4px solid ${esc(c.color)}"><b>${esc(c.name_en)}</b><div class="small muted">${esc(c.name_hi || '')} · ${esc(c.name_or || '')}</div><div class="small" style="margin-top:6px">${c.services} services · ${c.show_web ? 'Web' : ''} ${c.show_app ? '· App' : ''} ${c.active ? '' : '· <b style="color:var(--red)">Hidden</b>'}</div></div>`).join('')}</div>`;
    const F = [{ k: 'name_en', l: 'Name (English)', req: 1 }, { k: 'slug', l: 'URL slug', req: 1 }, { k: 'name_hi', l: 'Name (हिंदी)' }, { k: 'name_or', l: 'Name (ଓଡ଼ିଆ)' }, { k: 'icon', l: 'Icon', t: 'select', o: ['cat-loans', 'cat-insurance', 'cat-tax', 'cat-gst', 'cat-business', 'cat-banking', 'cat-accounting', 'cat-property', 'cat-investment'] }, { k: 'color', l: 'Colour', t: 'color' }, { k: 'sort', l: 'Order', t: 'number' }, { k: 'description', l: 'Description', t: 'textarea', full: true }, { k: 'show_web', l: 'Show on website', t: 'check' }, { k: 'show_app', l: 'Show in app', t: 'check' }, { k: 'active', l: 'Active', t: 'check' }];
    $$('.catcard').forEach((el) => { el.onclick = () => { const c = rows[+el.dataset.i]; formModal('Edit category', F, c, async (b) => { await api('/admin/categories/' + c.id, { method: 'PUT', body: b }); route(); }); }; });
    $('#cNew').onclick = () => formModal('New category', F, { color: '#1b2472', show_web: 1, show_app: 1, active: 1 }, async (b) => { await api('/admin/categories', { method: 'POST', body: b }); route(); });
  };

  V.services = async (arg) => {
    const st = V.services.st || (V.services.st = {});
    const rows = await api('/admin/services' + (st.cat ? '?category=' + st.cat : ''));
    $('#pgSub').textContent = 'Add / edit services, fields, documents and charges without app update';
    view.innerHTML = `<div class="toolbar"><select id="scat">${opts(S.lk.categories.map((c) => [c.id, c.name_en]), st.cat, 'All categories')}</select><button class="btn gold" id="sNew">+ Service</button></div>
      <div class="card" style="padding:0">${table([['Service', (r) => `<b>${esc(r.name_en)}</b><div class="small muted">/${esc(r.slug)}</div>`], ['Category', 'category_name'], ['Fee', (r) => Number(r.fee) ? inr(r.fee) : esc(r.rate_text || 'Free')], ['Form fields', 'field_count'], ['Documents', (r) => r.documents.length], ['Processing', 'processing_time'], ['Status', (r) => r.active ? statusBadge('Active') : '<span class="badge b-red">Hidden</span>']], rows, { onRow: (r) => editService(r.id) })}</div>`;
    $('#scat').onchange = (e) => { st.cat = e.target.value; route(); };
    $('#sNew').onclick = () => editService(null);
    if (arg) editService(arg);
  };
  async function editService(id) {
    const s = id ? await api('/admin/services/' + id) : { fields: [], documents: [], active: 1, gst_pct: 18, category_id: S.lk.categories[0].id };
    const TYPES = ['text', 'number', 'amount', 'dropdown', 'date', 'textarea', 'checkbox'];
    const frow = (f = {}) => `<div class="fieldrow"><input placeholder="Field label" data-f="label" value="${esc(f.label || '')}"><select data-f="type">${opts(TYPES, f.type || 'text')}</select><input placeholder="Options (comma) for dropdown" data-f="options" value="${esc((f.options || []).join(', '))}"><label style="margin:0;display:flex;gap:4px;align-items:center"><input type="checkbox" data-f="required" style="width:auto" ${f.required ? 'checked' : ''}>Req</label><input placeholder="Condition e.g. if business" data-f="condition_text" value="${esc(f.condition_text || '')}"><button type="button" class="btn sm" data-delrow>✕</button><input type="hidden" data-f="field_key" value="${esc(f.field_key || '')}"></div>`;
    modal(`${mh(id ? `Service: ${esc(s.name_en)} — dynamic form builder` : 'New service')}
      <form id="sf"><div class="fgrid">
        <div><label>Category</label><select name="category_id">${opts(S.lk.categories.map((c) => [c.id, c.name_en]), s.category_id)}</select></div>
        <div><label>Name (English) *</label><input name="name_en" value="${esc(s.name_en || '')}" required></div>
        <div><label>Name (हिंदी)</label><input name="name_hi" value="${esc(s.name_hi || '')}"></div><div><label>Name (ଓଡ଼ିଆ)</label><input name="name_or" value="${esc(s.name_or || '')}"></div>
        <div><label>URL slug</label><input name="slug" value="${esc(s.slug || '')}" placeholder="auto"></div><div><label>Processing time text</label><input name="processing_time" value="${esc(s.processing_time || '')}"></div>
        <div><label>Professional fee (₹) — indicative charge shown in app</label><input name="fee" type="number" value="${s.fee || 0}"></div><div><label>Strike-through MRP (₹)</label><input name="fee_mrp" type="number" value="${s.fee_mrp || 0}"></div>
        <div><label>Rate text (loans)</label><input name="rate_text" value="${esc(s.rate_text || '')}" placeholder="From 10.5%"></div><div><label>Amount text (loans)</label><input name="amount_text" value="${esc(s.amount_text || '')}"></div>
        <div><label>Who can apply</label><input name="who_can_apply" value="${esc(s.who_can_apply || '')}"></div><div><label>Filter tags (salaried business secured unsecured)</label><input name="tags" value="${esc(s.tags || '')}"></div>
        <div class="full"><label>Tagline</label><input name="tagline" value="${esc(s.tagline || '')}"></div>
        <div class="full"><label>About</label><textarea name="about" rows="2">${esc(s.about || '')}</textarea></div>
        <div class="full"><label>Eligibility</label><input name="eligibility" value="${esc(s.eligibility || '')}"></div>
        <div class="full"><label>Compliance note</label><input name="compliance_note" value="${esc(s.compliance_note || '')}"></div>
        <div><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="popular" style="width:auto" ${s.popular ? 'checked' : ''}> Popular</label></div><div><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="active" style="width:auto" ${s.active ? 'checked' : ''}> Active (visible on web &amp; app)</label></div>
      </div>
      <h3 style="margin:16px 0 6px;color:var(--navy);font-size:15px">Form fields (service_fields)</h3><div class="small muted" style="margin-bottom:6px">Field · Type · Options · Required · Condition — order = top to bottom</div>
      <div id="frows">${(s.fields || []).map(frow).join('')}</div><button type="button" class="btn sm" id="addF">+ Add field</button>
      <h3 style="margin:16px 0 6px;color:var(--navy);font-size:15px">Document checklist</h3><textarea name="documents" rows="3" placeholder="One per line">${esc((s.documents || []).join('\n'))}</textarea>
      <h3 style="margin:16px 0 6px;color:var(--navy);font-size:15px">What you get (one per line)</h3><textarea name="deliverables" rows="3">${esc((s.deliverables || []).join('\n'))}</textarea>
      <h3 style="margin:16px 0 6px;color:var(--navy);font-size:15px">FAQs (one per line: Question | Answer)</h3><textarea name="faqs" rows="3">${esc((s.faqs || []).map((f) => f.join(' | ')).join('\n'))}</textarea>
      <div class="err" id="sfErr"></div><div style="display:flex;gap:8px;margin-top:14px"><span style="flex:1"></span><button type="button" class="btn" data-close>Cancel</button><button class="btn gold">Save</button></div></form>`, true);
    const bindDel = () => $$('[data-delrow]').forEach((b) => { b.onclick = () => b.closest('.fieldrow').remove(); });
    bindDel();
    $('#addF').onclick = () => { $('#frows').insertAdjacentHTML('beforeend', frow()); bindDel(); };
    $('#sf').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target; const v = (n) => f.elements[n].value;
      const lines = (n) => v(n).split('\n').map((x) => x.trim()).filter(Boolean);
      const body = { category_id: v('category_id'), name_en: v('name_en'), name_hi: v('name_hi'), name_or: v('name_or'), slug: v('slug') || undefined, processing_time: v('processing_time'), fee: v('fee') || 0, fee_mrp: v('fee_mrp') || 0, rate_text: v('rate_text'), amount_text: v('amount_text'), who_can_apply: v('who_can_apply'), tags: v('tags'), tagline: v('tagline'), about: v('about'), eligibility: v('eligibility'), compliance_note: v('compliance_note'), popular: f.elements.popular.checked ? 1 : 0, active: f.elements.active.checked ? 1 : 0,
        documents: lines('documents'), deliverables: lines('deliverables'), faqs: lines('faqs').map((l) => l.split('|').map((x) => x.trim())).filter((x) => x.length === 2),
        fields: $$('#frows .fieldrow').map((r) => { const g = (k) => r.querySelector(`[data-f="${k}"]`); return { label: g('label').value.trim(), type: g('type').value, options: g('options').value, required: g('required').checked, condition_text: g('condition_text').value, field_key: g('field_key').value }; }) };
      try { if (id) await api('/admin/services/' + id, { method: 'PUT', body }); else await api('/admin/services', { method: 'POST', body }); closeModal(); toast('Saved ✓ — live on web & app'); route(); } catch (er) { $('#sfErr').textContent = er.message; $('#sfErr').style.display = 'block'; }
    };
  }

  // ---------------------------------------------------------------- simple CRUD modules
  function crudView({ path, title, sub, cols, fields, defaults = {}, canAdd = true, extraTop = '' }) {
    return async () => {
      const st = crudView[path] || (crudView[path] = { q: '' });
      const rows = await api(`/admin/${path}?q=${encodeURIComponent(st.q)}`);
      if (sub) $('#pgSub').textContent = sub;
      view.innerHTML = `${extraTop}<div class="toolbar"><input id="crq" placeholder="Search…" value="${esc(st.q)}">${canAdd ? `<button class="btn gold" id="crNew">+ ${title}</button>` : ''}</div><div class="card" style="padding:0">${table(cols, rows, { onRow: (r) => formModal(title, fields(), r, async (b) => { await api(`/admin/${path}/${r.id}`, { method: 'PUT', body: b }); route(); }, { del: S.me.role === 'admin' ? async () => { await api(`/admin/${path}/${r.id}`, { method: 'DELETE' }); route(); } : null }) })}</div>`;
      $('#crq').onkeydown = (e) => { if (e.key === 'Enter') { st.q = e.target.value; route(); } };
      if (canAdd) $('#crNew').onclick = () => formModal('New ' + title, fields(), defaults, async (b) => { await api(`/admin/${path}`, { method: 'POST', body: b }); route(); });
    };
  }
  const custField = (k = 'customer_id') => ({ k, l: 'Customer ID (number) — find via search', t: 'number', req: 1 });

  V.partners = crudView({ path: 'partners', title: 'Partner', sub: 'Authorized partners — banks, NBFCs, insurers, professionals',
    cols: [['Partner', (r) => `<b>${esc(r.name)}</b>`], ['Type', 'type'], ['Services', 'services'], ['Registration', 'registration'], ['Contact', (r) => esc([r.contact_person, r.phone].filter(Boolean).join(' · ') || '—')], ['Cases', 'cases'], ['Active', (r) => r.active ? '✓' : '—']],
    fields: () => [{ k: 'name', l: 'Name', req: 1 }, { k: 'type', l: 'Type', t: 'select', o: ['Bank', 'NBFC', 'Insurer', 'Tax professional', 'Legal', 'AMFI ARN', 'Consultant', 'Other'] }, { k: 'services', l: 'Services' }, { k: 'registration', l: 'Registration (DSA / POSP / ICAI / ARN no.)' }, { k: 'contact_person', l: 'Contact person' }, { k: 'phone', l: 'Phone' }, { k: 'email', l: 'Email' }, { k: 'active', l: 'Active', t: 'check' }], defaults: { active: 1 } });

  V.lenders = async () => {
    const [lenders, dsa] = await Promise.all([api('/admin/lenders'), api('/admin/dsa-codes')]);
    $('#pgSub').textContent = 'Lender-wise DSA codes & eligibility rules — admin only';
    view.innerHTML = `<div class="g2"><div class="card"><h3>Lenders <span class="r"><button class="btn sm gold" id="lNew">+ Lender</button></span></h3>${table([['Lender', (r) => `<b>${esc(r.name)}</b>`], ['Type', 'type'], ['Products', 'products'], ['Eligibility rules', 'eligibility_rules']], lenders, { onRow: (r) => formModal('Lender', LF(), r, async (b) => { await api('/admin/lenders/' + r.id, { method: 'PUT', body: b }); route(); }) })}</div>
      <div class="card"><h3>DSA codes <span class="r"><button class="btn sm gold" id="dNew">+ DSA code</button></span></h3>${table([['Lender', 'lender_name'], ['DSA code', (r) => `<b>${esc(r.code)}</b>`], ['Products', 'products'], ['Eligibility', 'eligibility_rules'], ['Active', (r) => r.active ? '✓' : '—']], dsa, { onRow: (r) => formModal('DSA code', DF(), r, async (b) => { await api('/admin/dsa-codes/' + r.id, { method: 'PUT', body: b }); route(); }) })}</div></div>`;
    const LF = () => [{ k: 'name', l: 'Lender name', req: 1 }, { k: 'type', l: 'Type', t: 'select', o: ['Bank', 'NBFC', 'HFC'] }, { k: 'partner_id', l: 'Linked partner', t: 'select', o: S.lk.partners.map((p) => [p.id, p.name]), blank: '—' }, { k: 'products', l: 'Products' }, { k: 'eligibility_rules', l: 'Eligibility rules', full: true }, { k: 'active', l: 'Active', t: 'check' }];
    const DF = () => [{ k: 'lender_id', l: 'Lender', t: 'select', o: lenders.map((l) => [l.id, l.name]) }, { k: 'code', l: 'DSA code', req: 1 }, { k: 'products', l: 'Products' }, { k: 'valid_till', l: 'Valid till', t: 'date' }, { k: 'active', l: 'Active', t: 'check' }];
    $('#lNew').onclick = () => formModal('New lender', LF(), { active: 1 }, async (b) => { await api('/admin/lenders', { method: 'POST', body: b }); await loadLookups(); route(); });
    $('#dNew').onclick = () => formModal('New DSA code', DF(), { active: 1 }, async (b) => { await api('/admin/dsa-codes', { method: 'POST', body: b }); await loadLookups(); route(); });
  };

  V.commission = crudView({ path: 'commissions', title: 'Commission', sub: 'Record sanction / disbursement and commission received — kept separate from customer data',
    cols: [['Case', (r) => esc(r.app_no || '—')], ['Customer', (r) => esc(r.customer_name || '')], ['Partner', 'partner_name'], ['Sanction / premium', (r) => inr(r.base_amount)], ['Commission', (r) => `<b>${inr(r.commission)}</b>`], ['Status', (r) => statusBadge(r.status)], ['Received on', (r) => dt(r.received_on, 'y')]],
    fields: () => [{ k: 'application_id', l: 'Application (internal id)', t: 'number' }, { k: 'partner_id', l: 'Partner', t: 'select', o: S.lk.partners.map((p) => [p.id, p.name]) }, { k: 'base_amount', l: 'Sanction / premium (₹)', t: 'number' }, { k: 'commission', l: 'Commission (₹)', t: 'number' }, { k: 'status', l: 'Status', t: 'select', o: ['Receivable', 'Received', 'Cancelled'] }, { k: 'received_on', l: 'Received on', t: 'date' }, { k: 'notes', l: 'Notes', full: true }], defaults: { status: 'Receivable' } });

  V.insurance = crudView({ path: 'insurance-policies', title: 'Insurance policy', sub: 'Policies, expiry and renewal reminders',
    cols: [['Customer', 'customer_name'], ['Policy', 'policy_type'], ['Insurer · Policy no.', (r) => `${esc(r.insurer)} · ****${esc(String(r.policy_no || '').slice(-4))}`], ['Premium', (r) => r.premium ? inr(r.premium) : '—'], ['Expiry', (r) => dt(r.expiry_date, 'y')], ['Renewal', (r) => statusBadge(r.renewal_status)]],
    fields: () => [custField(), { k: 'policy_type', l: 'Policy type', t: 'select', o: ['Two-wheeler', 'Three-wheeler', 'Four-wheeler', 'Commercial vehicle', 'Health', 'Life'] }, { k: 'insurer', l: 'Insurer' }, { k: 'policy_no', l: 'Policy no.' }, { k: 'premium', l: 'Premium (₹)', t: 'number' }, { k: 'start_date', l: 'Start date', t: 'date' }, { k: 'expiry_date', l: 'Expiry date', t: 'date' }, { k: 'renewal_status', l: 'Renewal status', t: 'select', o: ['Scheduled', 'Reminder sent', 'Due', 'Renewed', 'Lapsed'] }] });

  V.filings = crudView({ path: 'tax-filings', title: 'Filing', sub: 'ITR / GST return tracking with due-date reminders',
    cols: [['Customer', 'customer_name'], ['Return', (r) => `<b>${esc(r.return_type)}</b>`], ['Period', 'period'], ['Due', (r) => dt(r.due_date, 'y')], ['Status', (r) => statusBadge(r.status)], ['Ack. no.', (r) => esc(r.ack_no || '—')]],
    fields: () => [custField(), { k: 'return_type', l: 'Return', t: 'select', o: ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4', 'GSTR-1', 'GSTR-3B', 'GSTR-9', 'TDS'] }, { k: 'period', l: 'Period (e.g. AY 2026-27 / Nov 26)' }, { k: 'due_date', l: 'Due date', t: 'date' }, { k: 'status', l: 'Status', t: 'select', o: ['Due', 'Docs pending', 'In progress', 'Filed'] }, { k: 'ack_no', l: 'Acknowledgement no.' }], defaults: { status: 'Due' } });

  V.property = crudView({ path: 'property-listings', title: 'Listing', sub: 'Photos · map · owner / broker contact · RERA no. where applicable',
    cols: [['Listing', (r) => `<b>${esc(r.code)}</b>`], ['Type', (r) => esc(r.title)], ['Location', 'location'], ['Price', 'price_text'], ['RERA', (r) => esc(r.rera_no || '—')], ['Leads', 'leads'], ['Status', (r) => statusBadge(r.status)]],
    fields: () => [{ k: 'code', l: 'Code (P-105)', req: 1 }, { k: 'title', l: 'Title', req: 1 }, { k: 'type', l: 'Type', t: 'select', o: ['Plot', 'House', 'Flat', 'Commercial'] }, { k: 'location', l: 'Location' }, { k: 'area_text', l: 'Area' }, { k: 'price_text', l: 'Price' }, { k: 'rera_no', l: 'RERA no.' }, { k: 'owner_name', l: 'Owner / broker' }, { k: 'owner_phone', l: 'Owner phone' }, { k: 'map_url', l: 'Google Maps link' }, { k: 'photos', l: 'Photo URLs (one per line)', t: 'textarea', json: true, full: true }, { k: 'description', l: 'Description', t: 'textarea', full: true }, { k: 'leads', l: 'Leads', t: 'number' }, { k: 'status', l: 'Status', t: 'select', o: ['Active', 'Sold', 'Hidden'] }], defaults: { status: 'Active', price_text: 'On request' } });

  V.appointments = crudView({ path: 'appointments', title: 'Appointment', sub: 'Consultations & site visits',
    cols: [['Date', (r) => dt(r.scheduled_at, true)], ['Customer', 'customer_name'], ['Type', 'type'], ['Staff / consultant', (r) => esc(r.staff_name || 'Consultant')], ['Status', (r) => statusBadge(r.status)]],
    fields: () => [{ k: 'customer_name', l: 'Customer name', req: 1 }, { k: 'type', l: 'Type', t: 'select', o: ['MSME consultancy', 'Loan consultancy', 'Business setup', 'Site visit', 'Tax planning', 'Other'] }, { k: 'scheduled_at', l: 'Date & time', t: 'datetime-local', req: 1 }, { k: 'staff_id', l: 'Staff / consultant', t: 'select', o: S.lk.staff.map((s) => [s.id, s.name]), blank: 'Consultant' }, { k: 'status', l: 'Status', t: 'select', o: ['Requested', 'Confirmed', 'Done', 'Cancelled'] }, { k: 'notes', l: 'Meeting notes / follow-up', t: 'textarea', full: true }], defaults: { status: 'Confirmed' } });

  V.complaints = crudView({ path: 'complaints', title: 'Complaint', canAdd: false,
    cols: [['No.', (r) => `<b>${esc(r.cmp_no)}</b>`], ['Customer', 'customer_name'], ['Issue', 'issue'], ['Application', (r) => esc(r.app_no || '—')], ['Assigned', (r) => esc(r.assigned_name || 'Support')], ['Status', (r) => statusBadge(r.status)], ['Date', (r) => dt(r.created_at)]],
    fields: () => [{ k: 'issue', l: 'Issue' }, { k: 'assigned_to', l: 'Assigned to', t: 'select', o: S.lk.staff.map((s) => [s.id, s.name]), blank: 'Support' }, { k: 'details', l: 'Details', t: 'textarea', full: true }, { k: 'status', l: 'Status', t: 'select', o: ['Open', 'In progress', 'Resolved', 'Closed'] }, { k: 'resolution', l: 'Resolution', t: 'textarea', full: true }] });

  V.join = crudView({ path: 'join-requests', title: 'Join request', canAdd: false, sub: 'Applications from the website "Join Our Staff" form',
    cols: [['Date', (r) => dt(r.created_at, true)], ['Name', (r) => `<b>${esc(r.name)}</b>`], ['Mobile', (r) => `<a href="tel:${esc(r.mobile)}">${esc(r.mobile)}</a>`], ['City', 'city'], ['Position', 'position'], ['Experience', 'experience'], ['Status', (r) => statusBadge(r.status)]],
    fields: () => [{ k: 'name', l: 'Name' }, { k: 'mobile', l: 'Mobile' }, { k: 'email', l: 'Email' }, { k: 'city', l: 'City' }, { k: 'position', l: 'Position' }, { k: 'qualification', l: 'Qualification' }, { k: 'experience', l: 'Experience' },
      { k: 'status', l: 'Status', t: 'select', o: ['New', 'Contacted', 'Interview', 'Selected', 'Rejected'] }, { k: 'message', l: 'About / message', t: 'textarea', full: true }, { k: 'notes', l: 'Internal notes', t: 'textarea', full: true }] });

  V.languages = crudView({ path: 'translations', title: 'Translation', sub: 'Hindi, English & Odia text used in the app',
    cols: [['Key', (r) => `<code>${esc(r.tkey)}</code>`], ['English', 'en'], ['हिंदी', 'hi'], ['ଓଡ଼ିଆ', 'od']],
    fields: () => [{ k: 'tkey', l: 'Key', req: 1, full: true }, { k: 'en', l: 'English', full: true }, { k: 'hi', l: 'हिंदी', full: true }, { k: 'od', l: 'ଓଡ଼ିଆ', full: true }],
    extraTop: '<div class="note" style="margin-bottom:12px">Odia font rendering uses Noto Sans Oriya — test on multiple Android devices after changes.</div>' });

  // ---------------------------------------------------------------- payments
  V.payments = async () => {
    const st = V.payments.st || (V.payments.st = { q: '' });
    const rows = await api('/admin/payments?q=' + encodeURIComponent(st.q));
    $('#pgSub').textContent = 'Only service fees — no loan EMI / repayment collection';
    view.innerHTML = `<div class="toolbar"><input id="pq" placeholder="Receipt / customer / App ID" value="${esc(st.q)}"><button class="btn gold" id="pNew">+ Record payment</button></div>
      <div class="card" style="padding:0">${table([['Receipt', (r) => `<b>${esc(r.receipt_no)}</b>${r.invoice_no ? `<div class="small muted">${esc(r.invoice_no)}</div>` : ''}`], ['Customer', 'customer_name'], ['Service', (r) => `${esc(r.service_name || '')}<div class="small muted">${esc(r.app_no || '')}</div>`], ['Fee + GST', (r) => inr(r.total, 1)], ['Received', (r) => inr(r.paid_amount, 1)], ['Mode', (r) => `${esc(r.mode || '—')}${r.reference ? `<div class="small muted">UTR ${esc(r.reference)}</div>` : ''}`], ['Status', (r) => statusBadge(r.status)], ['', (r) => r.invoice_no ? `<button class="btn sm" data-inv="${r.id}">Invoice</button>` : '']], rows, { onRow: (r) => formModal('Update payment ' + r.receipt_no, [{ k: 'paid_amount', l: `Total received (of ${inr(r.total, 1)})`, t: 'number' }, { k: 'mode', l: 'Mode', t: 'select', o: ['UPI', 'Cash', 'Bank', 'Card'] }, { k: 'reference', l: 'Reference / UTR', full: true }], r, async (b) => { await api('/admin/payments/' + r.id, { method: 'PUT', body: b }); route(); }) })}</div>`;
    $('#pq').onkeydown = (e) => { if (e.key === 'Enter') { st.q = e.target.value; route(); } };
    $('#pNew').onclick = () => formModal('Record payment', [{ k: 'app_no', l: 'Application ID (AN1-…)', req: 1, full: true }, { k: 'amount', l: 'Service fee (₹, before GST)', t: 'number' }, { k: 'gst', l: 'GST (₹, blank = 18%)', t: 'number' }, { k: 'paid_amount', l: 'Amount received (₹)', t: 'number' }, { k: 'mode', l: 'Mode', t: 'select', o: ['UPI', 'Cash', 'Bank', 'Card'] }, { k: 'reference', l: 'Reference', full: true }], {}, async (b) => { await api('/admin/payments', { method: 'POST', body: b }); route(); });
    $$('[data-inv]').forEach((b) => { b.onclick = () => printInvoice(rows.find((x) => String(x.id) === b.dataset.inv)); });
  };
  function printInvoice(p) {
    const w = window.open('', '_blank');
    const gst = Number(p.gst);
    w.document.write(`<html><head><title>${esc(p.invoice_no)}</title><style>body{font-family:Arial,sans-serif;padding:40px;color:#1c2340}h1{color:#1b2472;margin:0}table{width:100%;border-collapse:collapse;margin-top:20px}td,th{border-bottom:1px solid #ddd;padding:10px;text-align:left}.r{text-align:right}</style></head><body>
      <h1>ANISHA FINANCIAL SERVICES</h1><div>📞 8908090002 · info.anishafinancial@gmail.com</div><hr>
      <h2>Tax Invoice / Receipt</h2><p><b>Invoice:</b> ${esc(p.invoice_no)} &nbsp; <b>Receipt:</b> ${esc(p.receipt_no)} &nbsp; <b>Date:</b> ${dt(p.paid_at || p.created_at, 'y')}</p>
      <p><b>Customer:</b> ${esc(p.customer_name)} (${esc(p.customer_code)})<br><b>Application:</b> ${esc(p.app_no || '')}</p>
      <table><tr><th>Description</th><th class="r">Amount</th></tr><tr><td>${esc(p.service_name || 'Service')} — professional fee</td><td class="r">${inr(p.amount, 1)}</td></tr><tr><td>CGST 9%</td><td class="r">${inr(gst / 2, 1)}</td></tr><tr><td>SGST 9%</td><td class="r">${inr(gst / 2, 1)}</td></tr><tr><th>Total</th><th class="r">${inr(p.total, 1)}</th></tr><tr><td>Received (${esc(p.mode || '')})</td><td class="r">${inr(p.paid_amount, 1)}</td></tr></table>
      <p style="margin-top:30px;font-size:12px;color:#666">Only Anisha service fees are collected. Loan EMIs / repayments are paid directly to the lender. This is a computer-generated receipt.</p><script>window.print()<\/script></body></html>`);
    w.document.close();
  }

  // ---------------------------------------------------------------- notifications
  V.notifications = async () => {
    const [sent, settings] = await Promise.all([api('/admin/notifications'), api('/admin/settings')]);
    const auto = [['auto_status_change', 'Status change', 'Push + SMS'], ['auto_document_reminder', 'Document reminder', 'Push'], ['auto_insurance_renewal', 'Insurance renewal', 'Push + SMS'], ['auto_due_date', 'ITR/GST due date', 'Push']];
    view.innerHTML = `<div class="g2"><div class="card"><h3>Send notification</h3>
      <div class="fgrid"><div><label>Audience</label><select id="nA">${opts([['all', 'All customers'], ['active', 'Customers with active applications'], ['gst', 'GST customers']])}</select></div>
      <div><label>Language</label><select id="nL">${opts([['all', 'All languages'], ['en', 'English'], ['hi', 'Hindi'], ['or', 'Odia']])}</select></div>
      <div><label>Channel</label><select id="nC">${opts([['push', 'Push'], ['push+sms', 'Push + SMS'], ['sms', 'SMS'], ['whatsapp', 'WhatsApp']])}</select></div>
      <div><label>Schedule (optional)</label><input id="nS" type="datetime-local"></div>
      <div class="full"><label>Title</label><input id="nT" placeholder="GSTR-3B due 20 Dec"></div><div class="full"><label>Message</label><textarea id="nB" rows="3" placeholder="Send sales & purchase bills to your RM"></textarea></div></div>
      <button class="btn gold" id="nGo" style="margin-top:12px">Send</button><div class="small muted" style="margin-top:6px">In-app now. SMS / WhatsApp / FCM push deliver once gateway keys are added in Railway variables.</div></div>
      <div class="card"><h3>Auto triggers</h3>${auto.map(([k, l, c]) => `<div class="switch"><span>${l} <span class="muted small">· ${c}</span></span><select data-k="${k}" style="width:auto">${opts(['On', 'Off'], settings[k] || 'On')}</select></div>`).join('')}</div></div>
      <div class="card"><h3>Sent</h3>${table([['Date', (r) => dt(r.created_at, true)], ['Title', (r) => `<b>${esc(r.title)}</b><div class="small muted">${esc(r.body)}</div>`], ['Audience', (r) => `${esc(r.audience)} · ${esc(r.language)}`], ['Channel', 'channel'], ['Recipients', 'recipients']], sent)}</div>`;
    $('#nGo').onclick = async () => { if (!$('#nT').value) return toast('Title required'); const r = await api('/admin/notifications', { method: 'POST', body: { audience: $('#nA').value, language: $('#nL').value, channel: $('#nC').value, title: $('#nT').value, body: $('#nB').value, scheduled_at: $('#nS').value || null } }); toast(`Sent to ${r.recipients} customers`); route(); };
    $$('select[data-k]').forEach((s) => { s.onchange = async () => { await api('/admin/settings', { method: 'PUT', body: { [s.dataset.k]: s.value } }); toast('Saved'); }; });
  };

  // ---------------------------------------------------------------- reports
  V.reports = async () => {
    const st = V.reports.st || (V.reports.st = { type: 'leads_service', from: '', to: '' });
    const R = [['leads_service', 'Leads by service'], ['leads_month', 'Leads by month'], ['leads_district', 'Leads by district'], ['conversion', 'Conversion (lead → completed)'], ['revenue', 'Revenue (service-wise)'], ['staff', 'Staff performance'], ['partners', 'Partner performance'], ['ageing', 'Pending ageing (by status)'], ['applications', 'All applications'], ['customers', 'All customers']];
    const rows = await api(`/admin/reports/${st.type}?from=${st.from}&to=${st.to}`);
    const cols = rows.length ? Object.keys(rows[0]) : [];
    view.innerHTML = `<div class="g4" style="margin-bottom:12px">${R.slice(0, 8).map(([k, l]) => `<div class="catcard" data-r="${k}" style="${st.type === k ? 'border-color:var(--gold);background:#fffbea' : ''}"><b>${l}</b></div>`).join('')}</div>
      <div class="toolbar"><select id="rT">${opts(R, st.type)}</select><label style="margin:0">From</label><input type="date" id="rF" value="${st.from}" style="min-width:0"><label style="margin:0">To</label><input type="date" id="rTo" value="${st.to}" style="min-width:0"><button class="btn navy" id="rGo">Run</button><span style="flex:1"></span>${S.me.role === 'admin' ? '<button class="btn gold" id="rX">⬇ Excel (CSV)</button><button class="btn" id="rP">⬇ PDF</button>' : ''}</div>
      <div class="card" style="padding:0">${table(cols.map((c) => [c.replace(/_/g, ' '), (r) => /amount|fees|commission|revenue/.test(c) ? inr(r[c]) : /_at$/.test(c) ? dt(r[c], 'y') : esc(r[c])]), rows)}</div>`;
    $$('[data-r]').forEach((c) => { c.onclick = () => { st.type = c.dataset.r; route(); }; });
    $('#rGo').onclick = () => { st.type = $('#rT').value; st.from = $('#rF').value; st.to = $('#rTo').value; route(); };
    if ($('#rX')) $('#rX').onclick = async () => { try { const blob = await api(`/admin/export/${st.type}?from=${st.from}&to=${st.to}`); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `anisha-${st.type}.csv`; a.click(); toast('Exported ✓'); } catch (e) { toast(e.message); } };
    if ($('#rP')) $('#rP').onclick = () => { const w = window.open('', '_blank'); w.document.write(`<html><head><title>Report</title><style>body{font-family:Arial;padding:24px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px;font-size:12px;text-align:left}</style></head><body><h2>ANISHA ONE — ${esc(R.find((x) => x[0] === st.type)[1])}</h2><p>${esc(st.from || 'start')} → ${esc(st.to || 'today')}</p>${$('.view table') ? $('.view table').outerHTML : ''}<script>window.print()<\/script></body></html>`); w.document.close(); };
  };

  // ---------------------------------------------------------------- content
  V.content = async () => {
    const rows = await api('/admin/content');
    view.innerHTML = `<div class="card"><h3>App content management</h3>${table([['Item', (r) => `<b>${esc(r.title)}</b>`], ['Screen', 'screen'], ['Updated', (r) => dt(r.updated_at, 'y')]], rows, { onRow: (r) => {
      formModal('Edit: ' + r.title, [{ k: 'content', l: 'Content (JSON)', t: 'textarea', rows: 16, json: true, full: true }], r, async (b) => { if (typeof b.content === 'object' && !Array.isArray(b.content) && b.content === null) throw new Error('Invalid JSON'); await api('/admin/content/' + r.ckey, { method: 'PUT', body: { content: b.content } }); route(); }, { wide: true });
    } })}<p class="small muted">Onboarding slides, special offer banner, FAQs, Terms &amp; Privacy and website testimonials. Changes go live on the website and app immediately.</p></div>`;
  };

  // ---------------------------------------------------------------- security / audit / backup
  V.security = async () => {
    const s = await api('/admin/settings');
    const rows = [['session_expiry_min', 'Session expiry (minutes, staff & admin)', null], ['rate_limiting', 'API rate limiting', ['ON']], ['encryption', 'Encryption in transit & at rest', ['ON']], ['contacts_access', 'No access to contacts / call logs', ['Enforced (no access)']], ['consent_version', 'Consent version', null]];
    view.innerHTML = `<div class="g2"><div class="card"><h3>Privacy &amp; security settings</h3>${rows.map(([k, l, o]) => `<div class="switch"><span>${l}</span>${o ? `<select data-k="${k}" style="width:auto">${opts(o, s[k])}</select>` : `<input data-k="${k}" value="${esc(s[k] || '')}" style="width:110px">`}</div>`).join('')}</div>
      <div class="card"><h3>Office &amp; contact</h3><p class="small muted">Office address, phone, WhatsApp and email are edited in <a href="#office" style="color:var(--blue);font-weight:700">🏢 Office Address</a>.</p>
      <h3 style="margin-top:20px">My password</h3><input id="pC" type="password" placeholder="Current password"><input id="pN" type="password" placeholder="New password (min 4)" style="margin-top:8px"><button class="btn navy" id="pGo" style="margin-top:8px">Change password</button></div></div>`;
    $$('[data-k]').forEach((el) => { el.onchange = async () => { await api('/admin/settings', { method: 'PUT', body: { [el.dataset.k]: el.value } }); toast('Saved ✓'); }; });
    $('#pGo').onclick = async () => { try { await api('/admin/me/password', { method: 'POST', body: { current: $('#pC').value, next: $('#pN').value } }); toast('Password changed ✓'); $('#pC').value = $('#pN').value = ''; } catch (e) { toast(e.message); } };
  };
  V.audit = async () => {
    const st = V.audit.st || (V.audit.st = { q: '' });
    const rows = await api('/admin/audit-logs?q=' + encodeURIComponent(st.q));
    view.innerHTML = `<div class="toolbar"><input id="auq" placeholder="Search user / action" value="${esc(st.q)}"></div><div class="card" style="padding:0">${table([['Time', (r) => dt(r.created_at, true)], ['User', 'actor'], ['Action', 'action'], ['IP', (r) => `<span class="small muted">${esc(r.ip || '')}</span>`]], rows)}</div>`;
    $('#auq').onkeydown = (e) => { if (e.key === 'Enter') { st.q = e.target.value; route(); } };
  };
  V.backup = async () => {
    const s = await api('/admin/settings');
    view.innerHTML = `<div class="g2"><div class="card"><h3>💾 Backup</h3><p>Database: <b>Railway MySQL</b> — enable daily volume backups in Railway → MySQL service → Backups.</p><p>Last manual export: <b>${s.last_backup ? dt(s.last_backup, true) : 'never'}</b></p>
      <button class="btn gold" id="bGo">⬇ Download full backup (JSON)</button><p class="small muted">Passwords are excluded. Uploaded documents are stored encrypted on the Railway volume.</p></div>
      <div class="card"><h3>Restore</h3><p class="small">Restore is done by a developer from a backup file / Railway snapshot to avoid accidental data loss. Run a restore test on a copy of the database every month.</p></div></div>`;
    $('#bGo').onclick = async () => { try { const blob = await api('/admin/backup'); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `anisha-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); toast('Backup downloaded ✓'); route(); } catch (e) { toast(e.message); } };
  };

  // ------------------------------------------------------------------ global search
  let gt;
  $('#gq').addEventListener('input', (e) => {
    clearTimeout(gt); const v = e.target.value.trim();
    if (v.length < 2) { $('#gres').style.display = 'none'; return; }
    gt = setTimeout(async () => {
      const [apps, custs] = await Promise.all([api('/admin/applications?q=' + encodeURIComponent(v)), api('/admin/customers-search?q=' + encodeURIComponent(v))]);
      $('#gres').innerHTML = [...apps.rows.slice(0, 6).map((a) => `<a data-app="${a.id}">📂 <b>${esc(a.app_no)}</b> · ${esc(a.customer_name)} <span class="muted small">${esc(a.service_name)}</span></a>`), ...custs.slice(0, 6).map((c) => `<a data-cust="${c.id}">👤 <b>${esc(c.code)}</b> · ${esc(c.name)} <span class="muted small">${esc(c.mobile)}</span></a>`)].join('') || '<a>No results</a>';
      $('#gres').style.display = 'block';
      $$('#gres [data-app]').forEach((x) => { x.onclick = () => { $('#gres').style.display = 'none'; openApp(x.dataset.app); }; });
      $$('#gres [data-cust]').forEach((x) => { x.onclick = () => { $('#gres').style.display = 'none'; openCustomer(x.dataset.cust); }; });
    }, 250);
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.gsearch')) $('#gres').style.display = 'none'; });

  // ------------------------------------------------------------------ auth
  function showLogin(msg) {
    $('#app').style.display = 'none'; $('#login').style.display = 'flex';
    if (msg) { $('#lErr').textContent = msg; $('#lErr').style.display = 'block'; }
  }
  function logout(msg) { S.token = null; try { sessionStorage.removeItem('adm_token'); } catch (e) { /* ignore */ } showLogin(msg); }
  $('#lf').onsubmit = async (e) => {
    e.preventDefault(); $('#lErr').style.display = 'none';
    try { const r = await api('/auth/admin/login', { method: 'POST', body: { login: $('#lE').value, password: $('#lP').value } }); setToken(r.token); $('#lP').value = ''; start(); }
    catch (er) { $('#lErr').textContent = er.message; $('#lErr').style.display = 'block'; }
  };
  $('#meBtn').onclick = () => { if (confirm(`Logged in as ${S.me.name} (${S.me.role}). Logout?`)) logout(); };

  async function loadLookups() { S.lk = await api('/admin/lookups'); S.me = S.lk.me; }
  async function start() {
    if (!S.token) return showLogin();
    try { await loadLookups(); } catch (e) { return; }
    $('#login').style.display = 'none'; $('#app').style.display = 'flex';
    $('#meBtn').textContent = (S.me.name || 'A')[0].toUpperCase();
    route();
  }
  start();
})();
