(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  window.$ = $; window.$$ = $$;

  window.api = async function (url, opts = {}) {
    const o = { credentials: 'same-origin', headers: {}, ...opts };
    if (o.body && !(o.body instanceof FormData)) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(o.body); }
    const r = await fetch('/api' + url, o);
    let data = {};
    try { data = await r.json(); } catch (e) { /* empty */ }
    if (!r.ok) throw new Error(data.error || 'Something went wrong');
    return data;
  };
  window.toast = function (msg) {
    const t = $('#toast'); if (!t) return alert(msg);
    t.textContent = msg; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(() => { t.style.display = 'none'; }, 3200);
  };
  window.inr = (n) => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');
  window.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  window.fmtDate = (d, time) => { if (!d) return ''; const x = new Date(String(d).replace(' ', 'T')); if (isNaN(x)) return d; return x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: time === 'short' ? undefined : 'numeric' }) + (time === true ? ', ' + x.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''); };

  // callback form
  const cb = $('#cbForm');
  if (cb) cb.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#cbErr'); err.style.display = 'none';
    const fd = Object.fromEntries(new FormData(cb));
    try {
      const r = await api('/leads/callback', { method: 'POST', body: fd });
      cb.style.display = 'none'; const ok = $('#cbOk'); ok.textContent = '✓ ' + r.message; ok.style.display = 'block';
    } catch (ex) { err.textContent = ex.message; err.style.display = 'block'; }
  });

  // service search
  const si = $('#svcSearch'), sr = $('#svcResults');
  if (si && window.__SVCS) {
    si.addEventListener('input', () => {
      const v = si.value.trim().toLowerCase();
      if (!v) { sr.style.display = 'none'; return; }
      const hits = window.__SVCS.filter((s) => (s.n + ' ' + s.t).toLowerCase().includes(v)).slice(0, 10);
      sr.innerHTML = hits.length ? hits.map((h) => `<a href="/${h.s}">${esc(h.n)}</a>`).join('') : '<a>No match — <small>call us, we can still help</small></a>';
      sr.style.display = 'block';
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.search')) sr.style.display = 'none'; });
  }

  // EMI calculator
  const P = $('#emiP');
  if (P) {
    const calc = () => {
      const p = +P.value || 0, r = (+$('#emiR').value || 0) / 1200, n = (+$('#emiN').value || 0) * 12;
      const emi = r ? (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1) : p / (n || 1);
      const total = emi * n, interest = Math.max(total - p, 0);
      $('#emiOut').textContent = inr(emi);
      $('#emiPr').textContent = 'Principal ' + inr(p); $('#emiIn').textContent = 'Interest ' + inr(interest);
      const pct = total ? (p / total) * 100 : 100;
      $('#emiDonut').style.background = `conic-gradient(var(--blue) 0 ${pct}%, var(--yellow) ${pct}% 100%)`;
    };
    ['#emiP', '#emiR', '#emiN'].forEach((s) => $(s).addEventListener('input', calc)); calc();
  }

  // loan eligibility + filters
  const inc = $('#elInc');
  if (inc) {
    const calc = () => {
      const i = +inc.value || 0, e = +$('#elEmi').value || 0;
      const room = Math.max(i * 0.5 - e, 0); // FOIR 50%
      const r = 10.5 / 1200, n = 60;
      const amt = room * (Math.pow(1 + r, n) - 1) / (r * Math.pow(1 + r, n));
      $('#elOut').textContent = amt >= 1e5 ? '₹' + (amt / 1e5).toFixed(1) + ' Lakh' : inr(amt);
    };
    inc.addEventListener('input', calc); $('#elEmi').addEventListener('input', calc); calc();
  }
  const filters = $('#filters');
  if (filters) filters.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#filters button').forEach((x) => x.classList.toggle('on', x === b));
    const f = b.dataset.f;
    $$('#prods .prod').forEach((p) => { const tags = ' ' + p.dataset.tags + ' '; p.style.display = !f || tags.includes(' ' + f + ' ') ? '' : 'none'; });
  });

  // quick apply on service page → go to wizard (details kept in sessionStorage, not URL)
  const qa = $('#quickApply');
  if (qa) qa.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(qa));
    try { sessionStorage.setItem('afs_prefill', JSON.stringify(fd)); } catch (x) { /* ignore */ }
    location.href = '/apply/' + qa.dataset.slug;
  });
})();
