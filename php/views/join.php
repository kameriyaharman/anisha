<?php require __DIR__ . '/partials/header.php'; ?>
<div class="pagehead"><div class="wrap"><div class="crumb"><a href="/">Home</a> › Join Our Staff</div><h1>Join Our Staff</h1><p>Build your career in loans, insurance, taxation and business services with Anisha Financial Services.</p></div></div>
<section class="blk"><div class="wrap layout">
  <div class="card cb">
    <h3>Apply to join the Anisha team</h3>
    <div class="small muted">Fill your details — our team will contact you for the next steps.</div>
    <form id="jf">
      <div class="grid2" style="gap:0 16px">
        <div><label>Full name *</label><input name="name" required maxlength="120"></div>
        <div><label>Mobile number *</label><input name="mobile" inputmode="numeric" required maxlength="14" placeholder="98XXX XXXXX"></div>
        <div><label>Email</label><input name="email" type="email"></div>
        <div><label>City / District</label><input name="city" placeholder="e.g. Bhubaneswar, Khordha"></div>
        <div><label>Position interested in</label><select name="position"><option>Loan Executive</option><option>Insurance Advisor</option><option>Tax / GST Executive</option><option>Accounts Assistant</option><option>Property Executive</option><option>Telecaller / Customer Support</option><option>Field Executive</option><option>Office Assistant</option><option>Other</option></select></div>
        <div><label>Experience</label><select name="experience"><option>Fresher</option><option>Less than 1 year</option><option>1–3 years</option><option>3–5 years</option><option>5+ years</option></select></div>
        <div style="grid-column:1/-1"><label>Qualification</label><input name="qualification" placeholder="e.g. B.Com, MBA, 12th"></div>
        <div style="grid-column:1/-1"><label>About you</label><textarea name="message" rows="4" placeholder="Your work experience, languages you speak, why you want to join…"></textarea></div>
      </div>
      <div class="err" id="jErr"></div>
      <button class="btn btn-green" style="margin-top:16px">Submit application</button>
    </form>
    <div class="okbox" id="jOk" style="display:none;margin-top:12px"></div>
  </div>
  <aside class="sticky">
    <div class="card cb">
      <h3>Why work with us</h3>
      <ul class="ticks" style="margin-top:10px"><li>Training on loans, insurance, tax &amp; GST</li><li>Work with 30+ bank &amp; NBFC partners</li><li>Growth with performance incentives</li><li>Supportive, customer-focused team</li></ul>
      <p class="small muted" style="margin-top:14px">Questions? Call <a class="lnk" href="tel:<?= e($S['phone'] ?? '') ?>"><?= e($S['phone'] ?? '') ?></a> or email <a class="lnk" href="mailto:<?= e($S['email'] ?? '') ?>"><?= e($S['email'] ?? '') ?></a></p>
    </div>
  </aside>
</div></section>
<script>
document.addEventListener('DOMContentLoaded', function(){
  $('#jf').onsubmit = async function(e){ e.preventDefault(); $('#jErr').style.display='none';
    try { var r = await api('/join', { method:'POST', body: Object.fromEntries(new FormData(e.target)) }); e.target.style.display='none'; $('#jOk').textContent='✓ '+r.message; $('#jOk').style.display='block'; }
    catch(ex){ $('#jErr').textContent=ex.message; $('#jErr').style.display='block'; } };
});
</script>
<?php require __DIR__ . '/partials/footer.php'; ?>
