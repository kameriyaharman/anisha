<footer><div class="wrap">
  <div class="cols">
    <div>
      <a class="logo" href="/"><span class="lbox"><img src="/static/img/logo-af.png" alt="Anisha Financial Services"></span><span><b style="font-size:16px;white-space:normal">ANISHA FINANCIAL SERVICES</b><small>Your Trusted Financial Partner</small></span></a>
      <p style="margin-top:12px">One stop solution for Loans, Insurance, Taxation &amp; Business Services. <span style="color:var(--yellow);font-weight:700">Your Trust, Our Commitment.</span></p>
    </div>
    <div><h5>Popular</h5><a href="/itr-filing">ITR Filing</a><a href="/gst-registration">GST Registration</a><a href="/personal-loan">Personal Loan</a><a href="/home-loan">Home Loan</a><a href="/health-insurance">Health Insurance</a></div>
    <div><h5>Business</h5><a href="/udyam-registration">Udyam (MSME)</a><a href="/llp-registration">LLP / Pvt Ltd</a><a href="/project-report">Project Report</a><a href="/cma-report">CMA Report</a><a href="/bookkeeping">Bookkeeping</a></div>
    <div><h5>Help</h5><a href="/track">Track application</a><a href="/tools">EMI calculator</a><a href="/documents-required">Documents required</a><a href="/faqs">FAQs</a><a href="/privacy-policy">Privacy policy</a><a href="/join-our-staff">Join Our Staff</a><a href="/app-download">📱 Download App</a><a href="/pay">💳 Pay online (UPI)</a></div>
    <div><h5>Contact</h5><a href="tel:<?= e($S['phone'] ?? '') ?>">📞 <?= e($S['phone'] ?? '') ?></a><a href="mailto:<?= e($S['email'] ?? '') ?>">✉ <?= e($S['email'] ?? '') ?></a><?php $mapu = preg_match('#^https?://#', $S['office_map_url'] ?? '') ? $S['office_map_url'] : ''; ?><?php if ($mapu) { ?><a href="<?= e($mapu) ?>" target="_blank" rel="noopener" style="white-space:pre-line">📍 <?= e($S['office_address'] ?? '') ?></a><?php } else { ?><a style="white-space:pre-line">📍 <?= e($S['office_address'] ?? '') ?></a><?php } ?>
      <a class="btn btn-wa btn-sm" style="display:inline-flex;margin-top:6px" href="https://wa.me/<?= e($S['whatsapp'] ?? '') ?>" target="_blank" rel="noopener">💬 WhatsApp us</a></div>
  </div>
  <div class="bottom"><span>© <?= date('Y') ?> Anisha Financial Services</span><span class="tag">We Manage Today · You Enjoy Tomorrow</span><span>Developed by <a href="https://customesolution.com" target="_blank" rel="noopener" style="display:inline;margin:0;color:#fff;font-weight:700">CustomE Solution</a></span></div>
</div></footer>
<a class="wa-float" href="https://wa.me/<?= e($S['whatsapp'] ?? '') ?>" target="_blank" rel="noopener" aria-label="WhatsApp">💬</a>
<div class="toast" id="toast"></div>
</body></html>
