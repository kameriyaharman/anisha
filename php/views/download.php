<?php require __DIR__ . '/partials/header.php'; ?>
<div class="pagehead"><div class="wrap"><div class="crumb"><a href="/">Home</a> › Download app</div><h1>Download the ANISHA ONE app</h1><p>Apply for services, upload documents and track your applications from your phone. Staff can log in with "Staff login".</p></div></div>
<section class="blk"><div class="wrap layout">
  <div class="card cb">
    <?php if ($apk['exists']): ?>
      <h3>📱 ANISHA ONE for Android</h3>
      <div class="small muted" style="margin-top:4px">Version built <?= e($apk['built'] ? date('d M Y, h:i A', strtotime($apk['built'])) : '') ?> · <?= e(number_format($apk['size'] / 1048576, 1)) ?> MB</div>
      <a class="btn btn-green" style="margin-top:18px;font-size:17px;padding:14px 26px" href="/apk">⬇ Download APK</a>
      <h3 style="margin-top:28px;font-size:16px">How to install</h3>
      <ol style="color:#dbe3f3;line-height:1.9;padding-left:20px">
        <li>Tap <b>Download APK</b> and open the downloaded file.</li>
        <li>If your phone asks, allow <b>“Install unknown apps”</b> for your browser / Files app.</li>
        <li>Tap <b>Install</b>, then open <b>ANISHA ONE</b>.</li>
        <li>Customers: <b>Login</b> or <b>Create account</b> with your mobile number. Staff: tap <b>Staff login</b>.</li>
      </ol>
      <p class="small muted">This link always gives the latest version. Updating? Just download and install again — your login stays.</p>
    <?php else: ?>
      <h3>App coming soon</h3><p class="muted">The Android app will be available here shortly.</p>
    <?php endif; ?>
  </div>
  <aside class="sticky">
    <div class="card cb">
      <h3>Share this link</h3>
      <p class="small muted" style="margin-top:6px">Send this to customers and staff:</p>
      <p style="font-weight:700;word-break:break-all"><?= e('https://anishafinancialservices.com/app-download') ?></p>
      <p class="small muted">Direct file: <?= e('https://anishafinancialservices.com/apk') ?></p>
      <a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="https://wa.me/?text=<?= rawurlencode('Download the ANISHA ONE app: https://' . ($_SERVER['HTTP_HOST'] ?? 'anishafinancialservices.com') . '/app-download') ?>">💬 Share on WhatsApp</a>
    </div>
  </aside>
</div></section>
<?php require __DIR__ . '/partials/footer.php'; ?>
