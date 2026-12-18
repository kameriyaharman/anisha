<?php require __DIR__ . '/partials/header.php'; ?>
<div class="pagehead"><div class="wrap"><div class="crumb"><a href="/">Home</a> › <?= e($title) ?></div><h1><?= e($title) ?></h1></div></div>
<section class="blk"><div class="wrap prose" style="max-width:900px">
<?php if ($page === 'about') { ?>
  <h2 style="margin-top:0;text-transform:uppercase">About Anisha Financial Services</h2>
  <p style="font-size:22px;font-weight:700;color:var(--yellow);margin-top:0">Your Trust, Our Commitment</p>
  <p>Welcome to <b>Anisha Financial Services</b>.</p>
  <p>Anisha Financial Services is a customer-focused financial services provider committed to making financial and business-related services simple, accessible, and convenient for individuals, salaried professionals, small business owners, and entrepreneurs.</p>
  <p>Our goal is to provide multiple financial solutions under one roof with transparent information, professional guidance, easy documentation, and customer-focused support.</p>
  <h2>Why customers choose us</h2>
  <ul class="ticks"><li>Clear process, documents list and fixed fee for every service</li><li>30+ bank &amp; NBFC partners — compare offers, no hidden charges</li><li>Upload documents from your phone, track live on website, app &amp; WhatsApp</li><li>Work done through eligible, authorized and qualified professionals</li><li>Your data stays private — encrypted storage and access logs</li></ul>
  <div class="joinbox" style="margin-top:26px"><div><h3>🤝 Join Our Staff</h3><p>Want to grow your career with us? Apply online.</p></div><a class="btn btn-green" href="/join-our-staff">Join Our Staff →</a></div>
  <p class="small muted" style="margin-top:20px">Loan approval and interest rates are decided by lenders. Insurance is offered only through authorized insurance partners. Mutual fund distribution through AMFI-registered distributors.</p>
<?php } elseif ($page === 'contact') { ?>
  <div class="grid2">
    <div class="card cb"><h3>Talk to us</h3><p>📞 <a href="tel:<?= e($S['phone'] ?? '') ?>"><b><?= e($S['phone'] ?? '') ?></b></a></p><p>✉ <a href="mailto:<?= e($S['email'] ?? '') ?>"><?= e($S['email'] ?? '') ?></a></p><p style="white-space:pre-line">📍 <?= e($S['office_address'] ?? '') ?></p><?php if (preg_match('#^https?://#', $S['office_map_url'] ?? '')) { ?><p><a class="lnk" href="<?= e($S['office_map_url'] ?? '') ?>" target="_blank" rel="noopener">🗺 Open in Google Maps</a></p><?php } ?><p>🕘 <?= e(($S['office_hours'] ?? '') ?: 'Mon–Sat 9:30 AM – 7 PM') ?></p><a class="btn btn-wa" href="https://wa.me/<?= e($S['whatsapp'] ?? '') ?>" target="_blank" rel="noopener">💬 WhatsApp us</a></div>
    <div class="card cb" id="callback"><h3>Request a call back</h3>
      <form id="cbForm"><label>Full name</label><input name="name" required><label>Mobile number</label><input name="mobile" inputmode="numeric" required><label>Service needed</label><input name="service" placeholder="e.g. Home Loan"><label>City</label><input name="city"><div class="err" id="cbErr"></div><button class="btn btn-red btn-block" style="margin-top:14px">Request Call Back</button></form>
      <div class="okbox" id="cbOk" style="display:none;margin-top:12px"></div></div>
  </div>
<?php } elseif ($page === 'faqs') { ?>
  <div style="display:grid;gap:10px"><?php foreach (($site['content']['faqs'] ?? []) as $f) { ?><details class="faq"><summary><?= e($f['q'] ?? '') ?></summary><p><?= e($f['a'] ?? '') ?></p></details><?php } ?></div>
<?php } elseif ($page === 'documents') { ?>
  <?php $last = ''; foreach ($rows as $r) { if ($r['name_en'] !== $last) { $last = $r['name_en']; ?><h2><?= e($r['name_en']) ?></h2><?php } ?>
  <p><a href="/<?= e($r['sslug']) ?>"><b><?= e($r['service']) ?></b></a> — <span class="muted"><?= e(implode(' · ', array_map('str', $r['documents']))) ?></span></p><?php } ?>
<?php } elseif ($page === 'privacy') { ?>
  <p>Consent version <?= e($S['consent_version'] ?? '') ?>. This policy explains how Anisha Financial Services collects and uses your information.</p>
  <h2>What we collect</h2><p>Your name, mobile number, optional email, city/district and the details and documents you submit for a service. We do not access your contacts or call logs.</p>
  <h2>How we use it</h2><p>Only to process the services you request, keep you updated, and — with your consent — share necessary details with authorized partners (banks, NBFCs, insurers, professionals) for your application.</p>
  <h2>Security</h2><p>Documents are stored privately and encrypted; they are never publicly linked. Only staff assigned to your application and administrators can open them, and every access is logged. Data is encrypted in transit (SSL) and backed up daily.</p>
  <h2>Your choices</h2><p>You can update your profile, change language, or request account deletion from My Account / the app (Profile → Delete Account Request). Records required by law are retained as per retention rules.</p>
  <h2>Contact</h2><p><?= e($S['email'] ?? '') ?> · <?= e($S['phone'] ?? '') ?></p>
<?php } elseif ($page === 'terms') { ?>
  <p>By using this website or the ANISHA ONE app you agree to the following:</p>
  <ul><li>Service fees shown are professional fees of Anisha Financial Services; government fees, if any, are shown separately.</li><li>Loan approval, rate and sanction are decided by the lender — there is no guaranteed approval.</li><li>Insurance quotes and policies are issued only through authorized insurance partners.</li><li>Investment services are provided through AMFI-registered distributors; advice only within the SEBI framework.</li><li>Legal documentation is handled by qualified legal professionals.</li><li>Refund of professional fee if the application is not filed by us.</li><li>You confirm the information and documents you submit are true.</li></ul>
<?php } else { ?>
  <p>Sorry, we couldn't find that page.</p><a class="btn btn-red" href="/">Go to Home</a>
<?php } ?>
</div></section>
<?php require __DIR__ . '/partials/footer.php'; ?>
