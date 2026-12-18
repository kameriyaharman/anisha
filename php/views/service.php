<?php require __DIR__ . '/partials/header.php'; ?>
<?php
  $steps = $svc['process_steps'] ? $svc['process_steps'] : [['📝','Apply','Fill form'],['📲','Upload docs','From phone'],['🔍','Expert check','Same day'],['🏛','We process','Department / partner'],['✅','Done','Delivered to you']];
  $deliver = $svc['deliverables'] ? $svc['deliverables'] : ['Expert handling from start to finish','Exact document checklist for your case','Live status on website, app & WhatsApp','Dedicated relationship manager'];
  $faqs = $svc['faqs'] ?: [];
  $fee = (float) $svc['fee'];
?>
<div class="pagehead"><div class="wrap">
  <div class="crumb"><a href="/">Home</a> › <a href="/<?= e($svc['category_slug']) ?>"><?= e($svc['category_name']) ?></a> › <?= e($svc['name_en']) ?></div>
  <h1><?= e($svc['name_en']) ?></h1>
  <p><?= e(truthy($svc['tagline']) ? $svc['tagline'] : (truthy($svc['processing_time']) ? ('Processing time: ' . $svc['processing_time'] . ' · 100% online · expert-handled') : '')) ?></p>
  <?php if ($svc['slug'] === 'gst-registration') { ?><p class="small">★ 4.9 · 1,200+ registrations &nbsp;·&nbsp; Proprietor · Partnership · LLP · Pvt Ltd</p><?php } ?>
</div></div>
<section class="blk"><div class="wrap layout">
  <div>
    <div class="card cb">
      <h3>Process</h3>
      <div class="process" style="margin-top:14px"><?php foreach (array_values($steps) as $i => $s) { ?><?php if ($i) { ?><div class="ar">➜</div><?php } ?><div class="st"><div class="ic"><?= e($s[0] ?? '') ?></div><b style="display:block"><?= e($s[1] ?? '') ?></b><span class="muted"><?= e($s[2] ?? '') ?></span></div><?php } ?></div>
    </div>
    <div class="card cb" style="margin-top:18px">
      <h3>Documents required</h3>
      <?php if ($svc['slug'] === 'gst-registration') { ?>
      <table class="t" style="margin-top:10px"><tr><th>Document</th><th>Proprietor</th><th>Partnership / LLP</th><th>Pvt Ltd</th></tr>
        <tr><td>PAN of business / owner</td><td>✓</td><td>✓</td><td>✓</td></tr><tr><td>Aadhaar of owner / partners</td><td>✓</td><td>✓</td><td>✓ directors</td></tr>
        <tr><td>Photo</td><td>✓</td><td>✓</td><td>✓</td></tr><tr><td>Address proof (electricity bill / rent deed)</td><td>✓</td><td>✓</td><td>✓</td></tr>
        <tr><td>Bank statement / cancelled cheque</td><td>✓</td><td>✓</td><td>✓</td></tr><tr><td>Partnership deed / LLP agreement</td><td>—</td><td>✓</td><td>—</td></tr><tr><td>COI, MOA, AOA, board resolution</td><td>—</td><td>—</td><td>✓</td></tr></table>
      <?php } else { ?>
      <ul class="ticks grid2" style="margin-top:8px"><?php foreach ($svc['documents'] as $d) { ?><li><?= e($d) ?></li><?php } ?></ul>
      <?php } ?>
      <?php if (truthy($svc['eligibility'])) { ?><p style="margin:12px 0 0"><b>Eligibility:</b> <?= e($svc['eligibility']) ?></p><?php } ?>
    </div>
    <div class="grid2" style="margin-top:18px">
      <div class="card cb"><h3>What you get</h3><ul class="ticks" style="margin-top:8px"><?php foreach ($deliver as $d) { ?><li><?= e($d) ?></li><?php } ?></ul></div>
      <div class="card cb"><h3>About this service</h3><p style="margin:8px 0 0"><?= e($svc['about']) ?></p><?php if (truthy($svc['compliance_note'])) { ?><div class="note" style="margin-top:10px">⚖ <?= e($svc['compliance_note']) ?></div><?php } ?></div>
    </div>
    <?php if (count($faqs)) { ?><h2 style="margin-top:26px;font-size:22px">FAQs</h2><div style="display:grid;gap:10px"><?php foreach ($faqs as $f) { ?><details class="faq"><summary><?= e($f[0] ?? '') ?></summary><p><?= e($f[1] ?? '') ?></p></details><?php } ?></div><?php } ?>
    <?php if (count($related)) { ?><h2 style="margin-top:26px;font-size:22px">Related services</h2><div class="grid2"><?php foreach ($related as $r) { ?><a class="card cb" href="/<?= e($r['slug']) ?>" style="padding:14px 18px;font-weight:700"><?= e($r['name_en']) ?> →</a><?php } ?></div><?php } ?>
  </div>
  <aside class="sticky">
    <div class="card cb">
      <?php if ($fee > 0) { ?>
        <div class="small muted">Professional fee</div>
        <div class="price">₹<?= inr_num($fee) ?><?php if ((float) $svc['fee_mrp'] > $fee) { ?><s>₹<?= inr_num($svc['fee_mrp']) ?></s><?php } ?></div>
        <div class="small muted">+ GST <?= e(truthy($svc['govt_fee_text']) ? '· ' . $svc['govt_fee_text'] : '') ?></div>
      <?php } else { ?>
        <div class="small muted">Service fee</div><div class="price" style="font-size:24px"><?= e(truthy($svc['rate_text']) ? $svc['rate_text'] : 'Free assistance') ?></div>
        <div class="small muted"><?= e(truthy($svc['amount_text']) ? $svc['amount_text'] : 'Any charges are shown before you pay') ?></div>
      <?php } ?>
      <form id="quickApply" data-slug="<?= e($svc['slug']) ?>">
        <label>Name</label><input name="name" placeholder="Your name" required value="<?= e($user ? $user['name'] : '') ?>">
        <label>Mobile</label><input name="mobile" placeholder="98XXX XXXXX" inputmode="numeric" required value="<?= e($user ? $user['mobile'] : '') ?>">
        <button class="btn btn-red btn-block" style="margin-top:14px"><?= e($fee > 0 ? ('Apply & Pay ₹' . inr_num($fee)) : 'Apply now') ?></button>
      </form>
      <a class="btn btn-wa btn-block" style="margin-top:8px" target="_blank" rel="noopener" href="https://wa.me/<?= e($S['whatsapp'] ?? '') ?>?text=<?= e(rawurlencode('Hi, I need help with ' . $svc['name_en'])) ?>">💬 Ask on WhatsApp</a>
      <div class="small muted" style="margin-top:10px">⏱ <?= e($svc['processing_time']) ?> · 🔒 Documents stored securely<?php if ($fee > 0) { ?> · 💯 Refund if application not filed<?php } ?></div>
    </div>
  </aside>
</div></section>
<?php require __DIR__ . '/partials/footer.php'; ?>
