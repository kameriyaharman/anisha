<?php require __DIR__ . '/partials/header.php'; ?>
<section class="blk alt"><div class="wrap acct">
  <aside class="card side">
    <div class="who"><span class="av" id="av">..</span><div><b id="nm"><?= e($user['name']) ?></b><div class="small muted" id="since"></div></div></div>
    <a data-t="apps" class="on">📋 My applications</a>
    <a data-t="docs">📁 My documents</a>
    <a data-t="rem">🔔 Reminders &amp; due dates</a>
    <a data-t="pay">🧾 Invoices &amp; payments</a>
    <a href="/services">➕ Apply for new service</a>
    <a data-t="sup">💬 Support</a>
    <a data-t="prof">👤 Profile</a>
    <a href="/logout">🚪 Logout</a>
  </aside>
  <div id="main"><div class="card cb">Loading…</div></div>
</div></section>
<div class="modal" id="mdl"><div class="card cb" id="mdlBody"></div></div>
<script src="/static/js/account.js?v=3" defer></script>
<?php require __DIR__ . '/partials/footer.php'; ?>
