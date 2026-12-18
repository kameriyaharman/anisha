<?php require __DIR__ . '/partials/header.php'; ?>
<?php
  $by = []; foreach ($site['cats'] as $c) $by[$c['slug']] = $c;
  $cards = [];
  foreach (['tax','gst','business','loans','insurance','banking','accounting','property'] as $s) {
    if (!isset($by[$s])) continue;
    $c = $by[$s];
    if ($s === 'tax') $cards[] = ['c' => $c, 'name' => 'Income Tax & Taxation', 'list' => $c['services'], 'href' => '/tax'];
    elseif ($s === 'property' && isset($by['documentation'])) $cards[] = ['c' => $c, 'name' => 'Property & Documentation', 'list' => array_merge(array_slice($by['documentation']['services'], 0, 4), $c['services']), 'href' => '/documentation', 'count' => count($c['services']) + count($by['documentation']['services'])];
    else $cards[] = ['c' => $c, 'name' => $c['name_en'], 'list' => $c['services'], 'href' => '/' . $c['slug']];
  }
  $bestServices = ['Home Loan','Personal Loan','Business Loan','GST Registration','ITR Return Filing','Health Insurance','Udyam Registration (MSME)','Project Report'];
  $t = $site['content']['testimonials'] ?? [];
  $faqs = array_slice($site['content']['faqs'] ?? [], 0, 6);
?>
<section class="hero"><div class="wrap">
  <div>
    <h1>Your Dreams, Our Financial Support</h1>
    <p class="lead">Complete Financial Solutions Under One Roof.</p>
    <div class="cta"><a class="btn pill-green" href="/services">Apply Now</a><a class="btn pill-blue" href="<?= $user ? '/my-account' : '/login?mode=reg' ?>"><?= $user ? 'My Account' : 'Customer Register' ?></a></div>
    <div class="stats"><div><b>5,000+</b><span>happy customers</span></div><div><b><?= e($site['count']) ?></b><span>services</span></div><div><b>30+</b><span>bank &amp; NBFC partners</span></div><div><b>48 hrs</b><span>avg. GST registration</span></div></div>
  </div>
  <div class="hero-img"><img src="/static/img/hero.jpg" alt="Your dream home with Anisha Financial Services" fetchpriority="high"></div>
</div></section>
<div class="trust"><div class="wrap"><span>🛡 Reliable Services</span><span>👥 Expert Support</span><span>⏱ Time Saving</span><span>🤝 Easy &amp; Transparent</span><span>📲 Online document upload</span><span>🔔 WhatsApp updates</span></div></div>

<section class="blk"><div class="wrap">
  <div class="sec-head">
    <div><h2>Our Financial Services</h2><div class="muted">Choose a category — every service has a clear process, documents list and fixed fee</div></div>
    <div class="search"><input id="svcSearch" placeholder='Search any service — e.g. "GST registration"' autocomplete="off"><div class="search-results" id="svcResults"></div></div>
  </div>
  <div class="grid4">
    <?php foreach ($cards as $k) { ?>
    <div class="card cat" style="--c:<?= e($k['c']['color']) ?>">
      <div class="h"><img src="/static/img/<?= e($k['c']['icon']) ?>.png" alt=""><div><h3><?= e($k['name']) ?></h3><div class="n"><?= e($k['count'] ?? count($k['list'])) ?> services</div></div></div>
      <ul><?php foreach (array_slice($k['list'], 0, 4) as $s) { ?><li><a href="/<?= e($s['slug']) ?>"><?= e($s['name_en']) ?></a></li><?php } ?></ul>
      <a class="va" href="<?= e($k['href']) ?>">View all →</a>
    </div>
    <?php } ?>
  </div>
  <?php if (isset($by['investment'])) { ?>
  <div class="card inv"><img src="/static/img/cat-investment.png" alt=""><div class="grow"><h3>Investment &amp; Consultancy Services</h3><div class="small muted">Investment advisory · Mutual fund assistance · Retirement planning · Financial planning · Business &amp; startup consultancy</div></div><a class="btn btn-ghost btn-sm" href="/investment">View all →</a></div>
  <?php } ?>
</div></section>

<section class="blk alt"><div class="wrap">
  <h2 class="center">How it works</h2>
  <div class="grid4 steps" style="margin-top:20px">
    <div class="card"><div class="num" style="background:#3b6fd8">1</div><h4>Choose service</h4><p>Apply online, on WhatsApp or call us</p></div>
    <div class="card"><div class="num" style="background:#e05ba0">2</div><h4>Upload documents</h4><p>Photo from phone is enough — we tell you exactly what is needed</p></div>
    <div class="card"><div class="num" style="background:#e0a800">3</div><h4>We process</h4><p>Our expert prepares, files &amp; follows up with department / bank</p></div>
    <div class="card"><div class="num" style="background:var(--green)">4</div><h4>Track &amp; done</h4><p>Live status on website, app &amp; WhatsApp till completion</p></div>
  </div>
</div></section>

<section class="blk"><div class="wrap about-block">
  <div>
    <h2>About Anisha Financial Services</h2>
    <p class="tag2">Your Trust, Our Commitment</p>
    <p>Welcome to <b>Anisha Financial Services</b>.</p>
    <p>Anisha Financial Services is a customer-focused financial services provider committed to making financial and business-related services simple, accessible, and convenient for individuals, salaried professionals, small business owners, and entrepreneurs.</p>
    <p>Our goal is to provide multiple financial solutions under one roof with transparent information, professional guidance, easy documentation, and customer-focused support.</p>
    <a class="btn pill-blue" href="/about">Read more →</a>
  </div>
  <div class="card cb" id="callback">
    <h3>Get a free call back</h3><div class="small muted">Our expert will call you within 30 minutes</div>
    <form id="cbForm">
      <label>Full name</label><input name="name" placeholder="Rahul Sharma" required maxlength="120">
      <label>Mobile number</label><input name="mobile" placeholder="+91 98XXX XXXXX" inputmode="numeric" required>
      <label>Service needed</label><select name="service"><?php foreach ($bestServices as $s) { ?><option><?= e($s) ?></option><?php } ?><option>Other</option></select>
      <label>City</label><input name="city" placeholder="Your city">
      <div class="err" id="cbErr"></div>
      <button class="btn btn-green btn-block" style="margin-top:14px">Request Call Back</button>
      <div class="small muted center" style="margin-top:8px">🔒 Your details are safe. No spam.</div>
    </form>
    <div class="okbox" id="cbOk" style="display:none;margin-top:12px"></div>
  </div>
</div></section>

<section class="blk"><div class="wrap grid2">
  <div class="card cb emi" id="emi">
    <h3>🧮 EMI Calculator</h3>
    <div class="row" style="margin-top:12px">
      <div><label>Loan amount (₹)</label><input id="emiP" type="number" value="1000000" min="10000" step="10000"></div>
      <div><label>Interest rate (% p.a.)</label><input id="emiR" type="number" value="9.5" step="0.05"></div>
      <div><label>Tenure (years)</label><input id="emiN" type="number" value="10" min="1" max="30"></div>
    </div>
    <div class="res"><div class="donut" id="emiDonut"></div><div>
      <div class="muted small">Monthly EMI</div><div class="big" id="emiOut">₹12,940</div>
      <div><span class="chip navy" id="emiPr">Principal</span><span class="chip yel" id="emiIn">Interest</span></div>
      <a class="btn btn-red btn-sm" style="margin-top:8px" href="/loans">Check loan eligibility →</a>
    </div></div>
  </div>
  <div class="card cb">
    <h3>⭐ What our customers say</h3>
    <?php foreach ($t as $x) { ?><div class="quote"><div class="stars">★★★★★</div><p>"<?= e($x['text'] ?? '') ?>"</p><small>— <?= e($x['by'] ?? '') ?></small></div><?php } ?>
  </div>
</div></section>

<section class="blk" style="padding-top:0"><div class="wrap">
  <h2>Frequently asked questions</h2>
  <div class="faqgrid"><?php foreach ($faqs as $f) { ?><details class="faq"><summary><?= e($f['q'] ?? '') ?></summary><p><?= e($f['a'] ?? '') ?></p></details><?php } ?></div>
  <div class="joinbox" style="margin-top:30px"><div><h3>🤝 Join Our Staff</h3><p>Looking for a career in loans, insurance, tax or business services? Apply to join the Anisha team.</p></div><a class="btn btn-green" href="/join-our-staff">Join Our Staff →</a></div>
  <div class="band" style="margin-top:16px"><div><h3>Need help with loan, tax or business paperwork?</h3><p>Talk to an expert today — first consultation is free.</p></div>
  <div style="display:flex;gap:10px"><a class="btn btn-yellow" href="tel:<?= e($S['phone'] ?? '') ?>">📞 <?= e($S['phone'] ?? '') ?></a><a class="btn btn-wa" href="https://wa.me/<?= e($S['whatsapp'] ?? '') ?>" target="_blank" rel="noopener">💬 WhatsApp</a></div></div>
</div></section>
<script>window.__SVCS = <?= jsj(array_map(fn($s) => ['n' => $s['name_en'], 's' => $s['slug'], 't' => truthy($s['tags']) ? $s['tags'] : ''], $site['svcs'])) ?>;</script>
<?php require __DIR__ . '/partials/footer.php'; ?>
