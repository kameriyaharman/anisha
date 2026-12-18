<?php require __DIR__ . '/partials/header.php'; ?>
<?php $isLoans = count($cats) === 1 && $cats[0]['slug'] === 'loans'; ?>
<div class="pagehead"><div class="wrap">
  <div class="crumb"><a href="/">Home</a> › Services › <?= e($crumb) ?></div>
  <h1><?= e($heading) ?></h1><p><?= e($sub) ?></p>
</div></div>
<section class="blk"><div class="wrap <?= $isLoans ? 'layout' : '' ?>">
  <div>
  <?php if ($isLoans) { ?>
    <div class="filters" id="filters">
      <button class="on" data-f="">All loans</button><button data-f="salaried">For salaried</button><button data-f="business">For business</button><button data-f="secured">Secured</button><button data-f="unsecured">Unsecured</button>
    </div>
    <div class="grid3" id="prods">
      <?php foreach ($cats[0]['services'] as $s) { ?>
      <div class="card prod" data-tags="<?= e(truthy($s['tags']) ? $s['tags'] : '') ?>">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><h3><?= e($s['name_en']) ?></h3><span class="rate"><?= e($s['rate_text']) ?></span></div>
        <div class="kv"><b>Amount:</b> <?= e($s['amount_text']) ?></div>
        <div class="kv"><b>Who can apply:</b> <?= e($s['who_can_apply']) ?></div>
        <div class="act"><a class="btn btn-red btn-sm" href="/apply/<?= e($s['slug']) ?>">Apply now</a><a class="btn btn-light btn-sm" href="/<?= e($s['slug']) ?>">Check eligibility</a></div>
      </div>
      <?php } ?>
    </div>
    <div class="card cb" style="margin-top:20px">
      <h3>General documents for loans</h3>
      <ul class="ticks grid2" style="margin-top:8px"><li>PAN &amp; Aadhaar</li><li>3–6 months bank statement</li><li>Salary slips / ITR (2 yrs)</li><li>Address proof</li><li>Photo</li><li>Business proof (GST / Udyam) for business loans</li></ul>
    </div>
    <div class="band" style="margin-top:20px"><div><h3>Low CIBIL score?</h3><p>Get a free CIBIL check and improvement plan before you apply — avoid rejections that lower your score further.</p></div><a class="btn btn-yellow" href="/apply/cibil-check">Check CIBIL free</a></div>
    <p class="small muted" style="margin-top:14px">Approval, interest rate &amp; sanction are decided by the lender. No guaranteed approval. Rates shown are indicative starting rates.</p>
  <?php } else { ?>
    <?php foreach ($cats as $c) { ?>
      <?php if (count($cats) > 1) { ?><h2 style="margin-top:10px;display:flex;align-items:center;gap:10px"><img src="/static/img/<?= e($c['icon']) ?>.png" alt="" style="width:36px"><?= e($c['name_en']) ?></h2><?php } ?>
      <div class="grid3" style="margin-bottom:28px">
      <?php foreach ($c['services'] as $s) { $fee = (float) $s['fee']; $mrp = (float) $s['fee_mrp']; ?>
        <div class="card prod">
          <h3><?= e($s['name_en']) ?></h3>
          <div class="kv"><?= e(truthy($s['tagline']) ? $s['tagline'] : ('Expert-handled · ' . (truthy($s['processing_time']) ? $s['processing_time'] : ''))) ?></div>
          <?php if ($fee > 0) { ?><div><b style="font-size:20px;color:var(--navy)">₹<?= inr_num($fee) ?></b><?php if ($mrp > $fee) { ?> <s class="muted">₹<?= inr_num($mrp) ?></s><?php } ?> <span class="small muted">+ GST</span></div><?php } elseif (truthy($s['rate_text'])) { ?><div class="rate"><?= e($s['rate_text']) ?></div><?php } else { ?><div class="rate">Free assistance</div><?php } ?>
          <div class="act"><a class="btn btn-red btn-sm" href="/apply/<?= e($s['slug']) ?>">Apply now</a><a class="btn btn-light btn-sm" href="/<?= e($s['slug']) ?>">Details</a></div>
        </div>
      <?php } ?>
      </div>
    <?php } ?>
  <?php } ?>
  </div>
  <?php if ($isLoans) { ?>
  <aside class="sticky">
    <div class="card cb">
      <h3>Quick eligibility check</h3>
      <label>Monthly income (₹)</label><input id="elInc" type="number" value="45000">
      <label>Existing EMI (₹)</label><input id="elEmi" type="number" value="5000">
      <div class="okbox" style="margin-top:14px">You may get up to <b id="elOut">₹18.5 Lakh</b></div>
      <div class="small muted" style="margin-top:6px">Indicative only — final amount depends on lender, CIBIL &amp; tenure.</div>
      <a class="btn btn-red btn-block" style="margin-top:12px" href="/apply/personal-loan">Apply now →</a>
    </div>
  </aside>
  <?php } ?>
</div></section>
<?php require __DIR__ . '/partials/footer.php'; ?>
