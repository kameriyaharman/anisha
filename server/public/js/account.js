(function () {
  const FLOW = ['Request Received', 'Under Review', 'Documents Required', 'Partner Assigned', 'Processing', 'Completed'];
  const SHORT = { 'Request Received': 'Application received', 'Under Review': 'Under review', 'Documents Required': 'Documents', 'Partner Assigned': 'Partner assigned', Processing: 'Processing', Completed: 'Completed' };
  const badge = (s) => `<span class="badge ${s === 'Completed' ? 'b-green' : ['Rejected', 'Cancelled'].includes(s) ? 'b-red' : s === 'Documents Required' ? 'b-yellow' : s === 'Request Received' ? 'b-purple' : 'b-blue'}">${esc(s)}</span>`;
  let me = null;
  const main = $('#main');

  function timeline(a) {
    const bad = ['Rejected', 'Cancelled'].includes(a.status);
    const idx = FLOW.indexOf(a.status);
    return '<div class="tl">' + FLOW.map((s, i) => {
      const h = a.history ? a.history.filter((x) => x.status === s).pop() : null;
      const c = bad ? (h ? 'ok' : '') : (i < idx || a.status === 'Completed') ? 'ok' : i === idx ? 'cur' : '';
      return `<div class="s ${c}"><span class="d">${c === 'ok' ? '✓' : i + 1}</span><div>${SHORT[s]}</div>${h ? `<div class="muted" style="font-size:11px">${fmtDate(h.created_at, 'short')}</div>` : ''}</div>`;
    }).join('') + '</div>';
  }

  async function apps() {
    const list = await api('/me/applications');
    const rem = await api('/me/reminders');
    const active = list.filter((a) => !['Completed', 'Rejected', 'Cancelled'].includes(a.status));
    const details = await Promise.all(active.slice(0, 5).map((a) => api('/me/applications/' + a.id)));
    main.innerHTML = `
      <div class="kpis">
        <div class="card kpi"><span>Active applications</span><b>${me.stats.active}</b></div>
        <div class="card kpi"><span>Completed</span><b>${me.stats.completed}</b></div>
        <div class="card kpi"><span>Next due date</span><b style="font-size:17px">${rem[0] ? fmtDate(rem[0].date, 'short') + ' · ' + esc(rem[0].title) : '—'}</b></div>
        <div class="card kpi"><span>Documents saved</span><b>${me.stats.documents}</b></div>
      </div>
      ${details.map((a) => `<div class="card appcard">
        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><b style="font-size:16px">${esc(a.service_name)} · ${esc(a.app_no)}</b>
          <div class="small muted">Applied ${fmtDate(a.submitted_at)}${a.staff_name ? ` · RM: ${esc(a.staff_name)}` : ''}${a.partner_name ? ` · Partner: ${esc(a.partner_name)}` : ''}${a.amount ? ` · Amount ${inr(a.amount)}` : ''}</div></div>${badge(a.status)}</div>
        ${timeline(a)}
        ${a.pending_docs.length ? `<div class="note"><b>Pending from you:</b> ${a.pending_docs.map(esc).join(', ')}</div>` : ''}
        ${a.customer_remark ? `<p class="small"><b>Remark:</b> ${esc(a.customer_remark)}</p>` : ''}
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn btn-navy btn-sm" data-open="${a.id}">View details &amp; upload</button></div>
      </div>`).join('') || '<div class="card cb">No active applications. <a href="/services" style="color:var(--red);font-weight:700">Apply for a service →</a></div>'}
      <div class="card cb"><h3>All applications</h3><table class="t" style="margin-top:8px"><tr><th>ID</th><th>Service</th><th>Date</th><th>Status</th><th></th></tr>
      ${list.map((a) => `<tr><td>${esc(a.app_no)}</td><td>${esc(a.service_name)}</td><td>${fmtDate(a.submitted_at)}</td><td>${badge(a.status)}</td><td><a href="#" data-open="${a.id}" style="color:var(--navy);font-weight:700">View ›</a></td></tr>`).join('')}</table></div>`;
  }

  async function openApp(id) {
    const a = await api('/me/applications/' + id);
    const required = Array.from(new Set([...(a.service_documents || []), ...(a.pending_docs || [])]));
    const fd = Object.entries(a.form_data || {}).filter(([, v]) => v !== '' && v !== null).map(([k, v]) => `<div class="sumrow"><span>${esc(a.form_labels[k] || k)}</span><b>${esc(v === true ? 'Yes' : v)}</b></div>`).join('');
    $('#mdlBody').innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><h3>${esc(a.app_no)}</h3><button class="btn btn-light btn-sm" id="x">✕</button></div>
      <div class="small muted">${esc(a.service_name)} · ${badge(a.status)}</div>${timeline(a)}
      ${a.customer_remark ? `<div class="note">${esc(a.customer_remark)}</div>` : ''}
      <h3 style="font-size:15px;margin-top:14px">Documents</h3>
      ${required.map((d) => { const u = a.documents.find((x) => x.doc_type === d); return `<div class="docrow"><div class="nm"><b>${esc(d)}</b><small>${u ? esc(u.original_name) : 'Pending'}</small></div>${u ? `<span class="badge ${u.status === 'Verified' || u.status === 'Final' ? 'b-green' : u.status === 'Rejected' ? 'b-red' : 'b-blue'}">${esc(u.status)}</span>` : '<span class="badge b-yellow">Pending</span>'}
        ${u && u.status !== 'Verified' && u.status !== 'Final' || !u ? `<label class="btn btn-light btn-sm" style="margin:0">${u ? 'Replace' : 'Upload'}<input type="file" accept="image/*,application/pdf" data-doc="${esc(d)}" style="display:none"></label>` : ''}
        ${u && u.has_file ? `<a class="btn btn-light btn-sm" target="_blank" href="/api/documents/${u.id}/file">View</a>` : ''}</div>`; }).join('')}
      ${a.documents.filter((x) => !required.includes(x.doc_type)).map((u) => `<div class="docrow"><div class="nm"><b>${esc(u.doc_type)}</b><small>${esc(u.original_name)}</small></div><span class="badge b-green">${esc(u.status)}</span>${u.has_file ? `<a class="btn btn-light btn-sm" target="_blank" href="/api/documents/${u.id}/file">View</a>` : ''}</div>`).join('')}
      ${fd ? `<h3 style="font-size:15px;margin-top:14px">Your details</h3>${fd}` : ''}
      ${a.payments.length ? `<h3 style="font-size:15px;margin-top:14px">Payments</h3>${a.payments.map((p) => `<div class="sumrow"><span>${esc(p.receipt_no)} · ${esc(p.mode || '')}</span><b>${inr(p.total)} · ${esc(p.status)}</b></div>`).join('')}` : ''}
      <h3 style="font-size:15px;margin-top:14px">History</h3><div class="vlist">${a.history.map((h) => `<div class="it"><span class="badge b-grey">${esc(h.status)}</span><div class="small">${esc(h.remark || '')}<div class="muted">${fmtDate(h.created_at, true)}</div></div></div>`).join('')}</div>`;
    $('#mdl').classList.add('on');
    $('#x').onclick = () => $('#mdl').classList.remove('on');
    $$('#mdlBody input[type=file]').forEach((inp) => inp.addEventListener('change', async () => {
      const f = inp.files[0]; if (!f) return;
      const body = new FormData(); body.append('doc_type', inp.dataset.doc); body.append('file', f);
      inp.parentElement.textContent = 'Uploading…';
      try { await api(`/me/applications/${a.id}/documents`, { method: 'POST', body }); toast('Uploaded ✓'); } catch (e) { toast(e.message); }
      openApp(a.id);
    }));
  }

  async function docs() {
    const list = await api('/me/documents');
    main.innerHTML = `<div class="card cb"><h3>My documents</h3><div class="small muted">Stored privately · encrypted · only your assigned staff can view</div>
      <table class="t" style="margin-top:10px"><tr><th>Document</th><th>Application</th><th>Status</th><th>Uploaded</th><th></th></tr>
      ${list.map((d) => `<tr><td><b>${esc(d.doc_type)}</b><div class="small muted">${esc(d.original_name)}</div></td><td>${esc(d.app_no || '')}</td><td>${esc(d.status)}</td><td>${fmtDate(d.created_at)}</td><td>${d.has_file ? `<a target="_blank" href="/api/documents/${d.id}/file" style="color:var(--navy);font-weight:700">View</a>` : ''}</td></tr>`).join('') || '<tr><td colspan="5">No documents yet</td></tr>'}</table></div>`;
  }
  async function rem() {
    const list = await api('/me/reminders');
    main.innerHTML = `<div class="card cb"><h3>Upcoming reminders</h3><div class="vlist" style="margin-top:8px">${list.map((r) => `<div class="it" style="justify-content:space-between"><span>${r.kind === 'insurance' ? '🛡' : '🧾'} ${esc(r.title)}</span><b>${fmtDate(r.date)}</b></div>`).join('') || '<p class="muted">No upcoming due dates.</p>'}</div></div>`;
  }
  async function pay() {
    const list = await api('/me/payments');
    main.innerHTML = `<div class="card cb"><h3>Invoices &amp; payments</h3><div class="note" style="margin:8px 0">Only Anisha service fees are collected. Loan EMIs / repayments are paid directly to your lender.</div>
      <table class="t"><tr><th>Receipt</th><th>Service</th><th>Total</th><th>Paid</th><th>Status</th></tr>
      ${list.map((p) => `<tr><td>${esc(p.receipt_no)}<div class="small muted">${esc(p.app_no || '')}</div></td><td>${esc(p.service_name || '')}</td><td>${inr(p.total)}</td><td>${inr(p.paid_amount)}</td><td>${esc(p.status)}</td></tr>`).join('') || '<tr><td colspan="5">No payments yet</td></tr>'}</table></div>`;
  }
  async function sup() {
    const [list, apps] = await Promise.all([api('/me/complaints'), api('/me/applications')]);
    main.innerHTML = `<div class="grid2"><div class="card cb"><h3>Contact &amp; support</h3>
      <p>📞 <a href="tel:8908090002"><b>8908090002</b></a></p><p><a class="btn btn-wa btn-sm" href="https://wa.me/918908090002" target="_blank">💬 WhatsApp</a></p><p>✉ servicesanishafinancial@gmail.com</p></div>
      <div class="card cb"><h3>Submit complaint</h3><label>Related to</label><select id="cApp"><option value="">General</option>${apps.map((a) => `<option value="${a.id}">${esc(a.app_no)} · ${esc(a.service_name)}</option>`).join('')}</select>
      <label>Details</label><textarea id="cDet" rows="3"></textarea><button class="btn btn-red" id="cGo" style="margin-top:10px">Submit</button></div></div>
      <div class="card cb" style="margin-top:16px"><h3>My complaints</h3><table class="t">${list.map((c) => `<tr><td>${esc(c.cmp_no)}</td><td>${esc(c.issue)}</td><td>${esc(c.app_no || '')}</td><td>${esc(c.status)}</td></tr>`).join('') || '<tr><td>None</td></tr>'}</table></div>`;
    $('#cGo').onclick = async () => { try { const r = await api('/me/complaints', { method: 'POST', body: { application_id: $('#cApp').value || null, details: $('#cDet').value } }); toast('Complaint ' + r.cmp_no + ' submitted'); sup(); } catch (e) { toast(e.message); } };
  }
  async function prof() {
    me = await api('/me');
    main.innerHTML = `<div class="card cb" style="max-width:560px"><h3>Profile</h3><div class="small muted">Customer ID: ${esc(me.code)}</div>
      <label>Full name</label><input id="pN" value="${esc(me.name)}"><label>Email</label><input id="pE" value="${esc(me.email || '')}">
      <div class="grid2" style="gap:0 12px"><div><label>City</label><input id="pC" value="${esc(me.city || '')}"></div><div><label>District</label><input id="pD" value="${esc(me.district || '')}"></div></div>
      <label>Address</label><textarea id="pA" rows="2">${esc(me.address || '')}</textarea>
      <label>Language</label><select id="pL"><option value="en">English</option><option value="hi">हिंदी</option><option value="or">ଓଡ଼ିଆ</option></select>
      <button class="btn btn-navy" id="pS" style="margin-top:12px">Save</button>
      <hr style="margin:20px 0;border:0;border-top:1px solid var(--line)"><h3>Change password</h3><label>Current password</label><input id="pwC" type="password"><label>New password</label><input id="pwN" type="password" placeholder="Min 4 characters"><button class="btn btn-light" id="pwGo" style="margin-top:10px">Change password</button>
      <hr style="margin:20px 0;border:0;border-top:1px solid var(--line)"><button class="btn btn-light btn-sm" id="pDel">🗑 Delete account request</button>${me.delete_requested_at ? ' <span class="small muted">Requested on ' + fmtDate(me.delete_requested_at) + '</span>' : ''}</div>`;
    $('#pL').value = me.language;
    $('#pS').onclick = async () => { try { await api('/me', { method: 'PUT', body: { name: $('#pN').value, email: $('#pE').value, city: $('#pC').value, district: $('#pD').value, address: $('#pA').value, language: $('#pL').value } }); toast('Saved ✓'); } catch (e) { toast(e.message); } };
    $('#pwGo').onclick = async () => { try { await api('/me/password', { method: 'POST', body: { current: $('#pwC').value, next: $('#pwN').value } }); toast('Password changed ✓'); $('#pwC').value = $('#pwN').value = ''; } catch (e) { toast(e.message); } };
    $('#pDel').onclick = async () => { if (!confirm('Request deletion of your account?')) return; const r = await api('/me/delete-request', { method: 'POST' }); toast(r.message); prof(); };
  }

  const tabs = { apps, docs, rem, pay, sup, prof };
  async function show(t) {
    $$('.side a[data-t]').forEach((a) => a.classList.toggle('on', a.dataset.t === t));
    try { me = me || await api('/me'); await tabs[t](); } catch (e) { if (/login/i.test(e.message)) location.href = '/login?next=/my-account'; else main.innerHTML = `<div class="err" style="display:block">${esc(e.message)}</div>`; }
  }
  $$('.side a[data-t]').forEach((a) => a.addEventListener('click', () => show(a.dataset.t)));
  main.addEventListener('click', (e) => { const o = e.target.closest('[data-open]'); if (o) { e.preventDefault(); openApp(o.dataset.open); } });
  $('#mdl').addEventListener('click', (e) => { if (e.target.id === 'mdl') $('#mdl').classList.remove('on'); });
  (async () => {
    me = await api('/me');
    $('#av').textContent = me.name.split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase();
    $('#since').textContent = 'Customer since ' + new Date(me.created_at.replace(' ', 'T')).getFullYear();
    show('apps');
  })();
})();
