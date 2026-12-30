<?php require __DIR__ . '/partials/header.php'; ?>
<div class="pagehead"><div class="wrap"><div class="crumb"><a href="/">Home</a> › Pay online</div><h1>Pay online by UPI</h1><p>Pay Anisha Financial Services service fees with any UPI app — Google Pay, PhonePe, Paytm, BHIM or your bank app.</p></div></div>
<section class="blk"><div class="wrap layout">
  <div class="card cb" style="text-align:center">
    <?php if ($pay['upi_id'] || $pay['qr_url']): ?>
      <h3>Scan &amp; pay</h3>
      <?php if ($pay['qr_url']): ?><img src="<?= e($pay['qr_url']) ?>" alt="UPI QR code" style="width:260px;max-width:100%;background:#fff;padding:12px;border-radius:14px;margin-top:14px"><?php endif; ?>
      <div class="small muted" style="margin-top:12px">Paying to</div>
      <div style="font-weight:800;font-size:18px"><?= e($pay['upi_name']) ?></div>
      <?php if ($pay['upi_id']): ?>
        <div style="margin-top:10px;font-size:20px;font-weight:800;letter-spacing:.3px" id="upiId"><?= e($pay['upi_id']) ?></div>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:14px">
          <button class="btn btn-light btn-sm" onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById('upiId').textContent.trim());this.textContent='Copied ✓'">📋 Copy UPI ID</button>
          <a class="btn btn-green btn-sm" href="upi://pay?pa=<?= rawurlencode($pay['upi_id']) ?>&pn=<?= rawurlencode($pay['upi_name']) ?>&cu=INR">📱 Open UPI app</a>
        </div>
      <?php endif; ?>
      <?php if ($pay['note']): ?><p class="small muted" style="margin-top:14px"><?= e($pay['note']) ?></p><?php endif; ?>
    <?php else: ?>
      <h3>Online payment coming soon</h3><p class="muted">Please pay at our office or contact us for payment details.</p>
    <?php endif; ?>
  </div>
  <aside class="sticky"><div class="card cb">
    <h3>After paying</h3>
    <ol style="color:#dbe3f3;line-height:1.9;padding-left:20px;margin-top:8px">
      <li>Take a screenshot of the payment.</li>
      <li>Note the <b>UTR / reference number</b>.</li>
      <li>Send it on WhatsApp with your Application ID, or enter it in the app under <b>Payment</b>.</li>
    </ol>
    <p class="small muted">Only Anisha service fees are paid here. Loan EMIs are paid directly to your lender.</p>
  </div></aside>
</div></section>
<?php require __DIR__ . '/partials/footer.php'; ?>
