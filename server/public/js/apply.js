(function () {
  const A = window.__APPLY;
  const STEPS = ['Service', 'Your details', 'Documents', 'Payment', 'Done'];
  let cur = 2, appId = null, appNo = null, regToken = null;

  function renderSteps() {
    const list = A.fee > 0 ? STEPS : STEPS.filter((s) => s !== 'Payment');
    $('#wsteps').innerHTML = list.map((s, i) => {
      const n = i + 1; const idx = STEPS.indexOf(s) + 1;
      const cls = idx < cur ? 'done' : idx === cur ? 'cur' : '';
      return (i ? '<span class="ln"></span>' : '') + `<span class="${cls}"><i>${idx < cur ? '✓' : n}</i>${s}</span>`;
    }).join('');
  }
  window.go = function (n) {
    cur = n; [2, 3, 4, 5].forEach((k) => { $('#s' + k).style.display = k === n ? '' : 'none'; });
    renderSteps(); window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  renderSteps();

  // prefill
  try {
    const p = JSON.parse(sessionStorage.getItem('afs_prefill') || 'null');
    if (p) { if (p.mobile) $('#lgMobile').value = p.mobile; if (p.name) $('#rgName').value = p.name; sessionStorage.removeItem('afs_prefill'); }
  } catch (e) { /* ignore */ }

  // ---- OTP login
  const err = (m) => { const e = $('#appErr'); e.textContent = m; e.style.display = m ? 'block' : 'none'; };
  $('#lgSend') && $('#lgSend').addEventListener('click', async () => {
    try {
      const r = await api('/auth/otp/request', { method: 'POST', body: { mobile: $('#lgMobile').value } });
      $('#otpWrap').style.display = '';
      $('#regFields').style.display = r.registered ? 'none' : '';
      if (r.dev_otp) { $('#devOtp').style.display = ''; $('#devOtp').textContent = `Test mode OTP: ${r.dev_otp} (SMS gateway not connected yet)`; }
      $('#lgSend').textContent = 'Resend';
      $('#lgOtp').focus();
    } catch (e) { toast(e.message); }
  });
  $('#lgVerify') && $('#lgVerify').addEventListener('click', async () => {
    try {
      const city = $('#rgCity').value.split(',');
      const body = { mobile: $('#lgMobile').value, otp: $('#lgOtp').value };
      if ($('#regFields').style.display !== 'none') Object.assign(body, { name: $('#rgName').value, email: $('#rgEmail').value, city: city[0].trim(), district: (city[1] || city[0]).trim(), consent: $('#rgConsent').checked });
      const r = await api('/auth/otp/verify', { method: 'POST', body });
      if (r.needs_registration) { $('#regFields').style.display = ''; regToken = r.reg_token; toast('Please fill your name & city'); return; }
      done(r.user);
    } catch (e) { toast(e.message); }
  });
  function done(u) {
    $('#loginBox').style.display = 'none'; $('#appForm').style.display = '';
    $('#sumName').textContent = u.name; $('#sumMobile').textContent = u.mobile + ' ✓';
    A.loggedIn = true;
  }

  // ---- submit application
  $('#appForm').addEventListener('submit', async (e) => {
    e.preventDefault(); err('');
    const fd = new FormData(e.target);
    const form = {};
    for (const [k, v] of fd.entries()) if (!k.startsWith('__')) form[k] = v === 'on' ? true : v;
    try {
      const r = await api('/me/applications', { method: 'POST', body: { service_id: A.id, form_data: form, declaration: fd.get('__declaration') === 'on', consent_partner: fd.get('__consent_partner') === 'on', source: 'web' } });
      appId = r.id; appNo = r.app_no;
      $('#sumId').textContent = appNo;
      renderDocs([]);
      go(3);
    } catch (ex) { err(ex.message); }
  });

  // ---- documents
  async function renderDocs() {
    let uploaded = [];
    if (appId) { try { const a = await api('/me/applications/' + appId); uploaded = a.documents; } catch (e) { /* ignore */ } }
    $('#docList').innerHTML = A.docs.map((d, i) => {
      const u = uploaded.find((x) => x.doc_type === d);
      return `<div class="docrow"><span style="font-size:22px">${u ? '📄' : '⬆'}</span><div class="nm"><b>${esc(d)}</b><small>${u ? esc(u.original_name) : '—'}</small></div>
        ${u ? '<span class="badge b-green">Uploaded</span>' : '<span class="badge b-yellow">Pending</span>'}
        <label class="btn btn-light btn-sm" style="margin:0">${u ? 'Replace' : 'Upload / Camera'}<input type="file" accept="image/*,application/pdf" capture="environment" data-doc="${i}" style="display:none"></label></div>`;
    }).join('');
    $$('#docList input[type=file]').forEach((inp) => inp.addEventListener('change', async () => {
      const f = inp.files[0]; if (!f) return;
      if (f.size > 10 * 1024 * 1024) return toast('File too large (max 10 MB)');
      const fd = new FormData(); fd.append('doc_type', A.docs[+inp.dataset.doc]); fd.append('file', f);
      inp.parentElement.textContent = 'Uploading…';
      try { await api(`/me/applications/${appId}/documents`, { method: 'POST', body: fd }); toast('Uploaded ✓'); } catch (e) { toast(e.message); }
      renderDocs();
    }));
  }
  $('#toPay').addEventListener('click', () => { if (A.fee > 0) go(4); else finish(); });

  // ---- payment
  $('#payBtn') && $('#payBtn').addEventListener('click', async () => {
    const mode = (document.querySelector('input[name=pm]:checked') || {}).value;
    try { const r = await api(`/me/applications/${appId}/pay`, { method: 'POST', body: { mode } }); finish(r.message); } catch (e) { toast(e.message); }
  });
  function finish(msg) {
    $('#doneId').textContent = appNo;
    if (msg) $('#doneMsg').textContent = msg + ' Our team will call you within 1 working day.';
    go(5);
  }
})();
