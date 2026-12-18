<?php require __DIR__ . '/partials/header.php'; ?>
<?php $fee = (float) $svc['fee']; $gstPct = (float) $svc['gst_pct']; $gst = round($fee * $gstPct) / 100; ?>
<div class="pagehead"><div class="wrap"><div class="crumb"><a href="/">Home</a> › <a href="/<?= e($svc['category_slug']) ?>"><?= e($svc['category_name']) ?></a> › <a href="/<?= e($svc['slug']) ?>"><?= e($svc['name_en']) ?></a> › Apply</div><h1>Apply — <?= e($svc['name_en']) ?></h1></div></div>
<section class="blk"><div class="wrap layout">
  <div>
    <div class="wsteps" id="wsteps"></div>
    <div class="card cb">
      <!-- STEP 2: details -->
      <div id="s2">
        <div id="loginBox" style="<?= $user ? 'display:none' : '' ?>">
          <h3>Step 2 — Login or create account</h3>
          <div class="filters" style="margin:8px 0 0"><button class="on" data-m="login" type="button">I have an account</button><button data-m="reg" type="button">New customer</button></div>
          <label>Mobile number *</label><input id="lgMobile" inputmode="numeric" placeholder="98XXX XXXXX" maxlength="14" autocomplete="username">
          <div id="regFields" style="display:none">
            <label>Full name *</label><input id="rgName">
            <label>Email (optional)</label><input id="rgEmail" type="email">
            <label>City / District *</label><input id="rgCity" placeholder="e.g. Bhubaneswar, Khordha">
          </div>
          <label>Password *</label><input id="lgPass" type="password" placeholder="Min 4 characters" autocomplete="current-password">
          <label id="rgConsentW" style="display:none;gap:8px;align-items:center;font-weight:600"><input type="checkbox" id="rgConsent" style="width:auto"> I agree to the <a href="/terms" target="_blank" class="lnk">Terms</a> &amp; <a href="/privacy-policy" target="_blank" class="lnk">Privacy Policy</a></label>
          <button class="btn btn-red" id="lgVerify" type="button" style="margin-top:12px">Login &amp; continue</button>
          <div class="small muted" style="margin-top:8px">Forgot password? Call <?= e($S['phone'] ?? '') ?></div>
        </div>
        <form id="appForm" style="<?= $user ? '' : 'display:none' ?>">
          <h3>Step 2 — Your details</h3>
          <div class="small muted"><?= e($svc['name_en']) ?> · fill the details below</div>
          <div class="grid2" style="gap:0 16px">
          <?php foreach ($fields as $f) { $req = truthy($f['required']) && !truthy($f['condition_text']); ?>
            <div style="<?= ($f['type'] === 'textarea' || $f['type'] === 'checkbox') ? 'grid-column:1/-1' : '' ?>">
            <?php if ($f['type'] === 'checkbox') { ?>
              <label style="display:flex;gap:8px;align-items:center;font-weight:600;margin-top:14px"><input type="checkbox" name="<?= e($f['field_key']) ?>" style="width:auto" <?= truthy($f['required']) ? 'required' : '' ?>> <?= e($f['label']) ?></label>
            <?php } else { ?>
              <label><?= e($f['label']) ?><?= $req ? ' *' : '' ?><?php if (truthy($f['condition_text'])) { ?> <span class="muted" style="font-weight:500">(<?= e($f['condition_text']) ?>)</span><?php } ?></label>
              <?php if ($f['type'] === 'dropdown') { ?><select name="<?= e($f['field_key']) ?>" <?= $req ? 'required' : '' ?>><option value="">Select</option><?php foreach ($f['options'] as $o) { ?><option><?= e($o) ?></option><?php } ?></select>
              <?php } elseif ($f['type'] === 'textarea') { ?><textarea name="<?= e($f['field_key']) ?>" rows="3" <?= $req ? 'required' : '' ?>></textarea>
              <?php } else { ?><input name="<?= e($f['field_key']) ?>" type="<?= ($f['type'] === 'amount' || $f['type'] === 'number') ? 'number' : ($f['type'] === 'date' ? 'date' : 'text') ?>" <?= $f['type'] === 'amount' ? 'placeholder=₹ min=0' : '' ?> <?= $req ? 'required' : '' ?>><?php } ?>
            <?php } ?>
            </div>
          <?php } ?>
          </div>
          <?php if (in_array($svc['category_slug'], ['loans', 'insurance', 'investment'], true)) { ?>
          <label style="display:flex;gap:8px;align-items:center;font-weight:600;margin-top:14px"><input type="checkbox" name="__consent_partner" style="width:auto" required> I consent to share my details with authorized partner <?= $svc['category_slug'] === 'loans' ? 'lenders' : 'companies' ?></label>
          <?php } ?>
          <label style="display:flex;gap:8px;align-items:center;font-weight:600;margin-top:10px"><input type="checkbox" name="__declaration" style="width:auto" required> I declare the information is true.<?= $svc['category_slug'] === 'loans' ? ' I understand approval depends on the lender.' : '' ?></label>
          <div class="err" id="appErr"></div>
          <div style="display:flex;justify-content:space-between;margin-top:18px"><a class="btn btn-light" href="/<?= e($svc['slug']) ?>">← Back</a><button class="btn btn-red">Continue to documents →</button></div>
        </form>
      </div>
      <!-- STEP 3: documents -->
      <div id="s3" style="display:none">
        <h3>Step 3 — Upload documents</h3>
        <div class="small muted" style="margin-bottom:14px"><?= e($svc['name_en']) ?> · Clear photo from phone is fine</div>
        <div id="docList"></div>
        <div class="drop">JPG, PNG, PDF up to 10 MB · Stored privately &amp; encrypted · only your assigned staff can view<br>You can also upload later from <b>My Account</b>.</div>
        <div style="display:flex;justify-content:space-between;margin-top:18px"><span></span><button class="btn btn-red" id="toPay" type="button"><?= $fee > 0 ? 'Continue to payment →' : 'Finish →' ?></button></div>
      </div>
      <!-- STEP 4: payment -->
      <div id="s4" style="display:none">
        <h3>Step 4 — Payment</h3>
        <div class="sumrow"><span><?= e($svc['name_en']) ?> — service fee</span><b>₹<?= inr_num($fee, 2) ?></b></div>
        <div class="sumrow"><span>GST @<?= js_num($gstPct) ?>%</span><b>₹<?= inr_num($gst, 2) ?></b></div>
        <div class="sumrow" style="font-size:16px"><span style="color:var(--ink);font-weight:800">Total payable</span><b>₹<?= inr_num($fee + $gst, 2) ?></b></div>
        <label>Pay with</label>
        <div style="display:grid;gap:8px">
          <label class="docrow" style="margin:0;font-weight:600"><input type="radio" name="pm" value="UPI" style="width:auto" checked> 📱 UPI</label>
          <label class="docrow" style="margin:0;font-weight:600"><input type="radio" name="pm" value="Card / Net banking" style="width:auto"> 💳 Card / Net banking</label>
          <label class="docrow" style="margin:0;font-weight:600"><input type="radio" name="pm" value="Pay at office" style="width:auto"> 🏢 Pay at office</label>
        </div>
        <div class="note" style="margin-top:12px">Only Anisha service fees are collected here. Loan EMIs / repayments are paid directly to your lender.</div>
        <div style="display:flex;justify-content:space-between;margin-top:18px"><button class="btn btn-light" type="button" onclick="go(3)">← Back</button><button class="btn btn-red" id="payBtn" type="button">Confirm</button></div>
      </div>
      <!-- STEP 5: done -->
      <div id="s5" style="display:none;text-align:center;padding:20px 0">
        <div style="width:70px;height:70px;border-radius:50%;background:var(--green);color:#fff;font-size:36px;display:inline-flex;align-items:center;justify-content:center">✓</div>
        <h2 style="margin-top:14px">Request submitted!</h2>
        <p>Application ID <b id="doneId"></b></p>
        <p class="muted" id="doneMsg">Our team will call you within 1 working day.</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><a class="btn btn-navy" href="/my-account">Track Application</a><a class="btn btn-light" href="/">Back to Home</a></div>
      </div>
    </div>
  </div>
  <aside class="sticky">
    <div class="card cb">
      <h3>Application summary</h3>
      <div style="margin-top:10px">
        <div class="sumrow"><span>Service</span><b><?= e($svc['name_en']) ?></b></div>
        <div class="sumrow"><span>Applicant</span><b id="sumName"><?= e($user ? $user['name'] : '—') ?></b></div>
        <div class="sumrow"><span>Mobile</span><b id="sumMobile"><?= e($user ? $user['mobile'] . ' ✓' : '—') ?></b></div>
        <div class="sumrow"><span>Fee</span><b><?= e($fee > 0 ? '₹' . inr_num($fee) . ' + GST' : (truthy($svc['rate_text']) ? $svc['rate_text'] : 'Free assistance')) ?></b></div>
        <div class="sumrow"><span>Application ID</span><b id="sumId">— after submit</b></div>
      </div>
    </div>
    <div class="card cb" style="margin-top:14px"><b>💬 You will get updates on WhatsApp</b><div class="small muted">Every step — documents received, filed, status, completion.</div></div>
    <div class="card cb" style="margin-top:14px"><b>Need help?</b><div class="small muted">Call <?= e($S['phone'] ?? '') ?> or chat — our team can upload for you.</div></div>
  </aside>
</div></section>
<script>
window.__APPLY = { slug: <?= jsj($svc['slug']) ?>, id: <?= (int) $svc['id'] ?>, fee: <?= js_num($fee) ?>, docs: <?= jsj(array_values($svc['documents'])) ?>, loggedIn: <?= $user ? 'true' : 'false' ?> };
</script>
<script src="/static/js/apply.js?v=3" defer></script>
<?php require __DIR__ . '/partials/footer.php'; ?>
