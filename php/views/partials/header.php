<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= e($title ? $title . ' · ' : '') ?>Anisha Financial Services — Loans, Insurance, Tax & Business Services</title>
<meta name="description" content="One stop solution for Loans, Insurance, Taxation & Business Services. ITR, GST, company registration, all types of loans, insurance, accounting and property documentation. Apply online, track every step.">
<link rel="icon" href="/static/img/logo-af.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/static/css/site.css?v=5">
<script src="/static/js/site.js?v=4" defer></script>
</head>
<body>
<div class="topbar"><div class="wrap">
  <div class="left"><span>📞 <?= e($S['phone'] ?? '') ?></span><span>✉ <?= e($S['email'] ?? '') ?></span><span>🕘 <?= e(($S['office_hours'] ?? '') ?: 'Mon–Sat 9:30 AM – 7 PM') ?></span></div>
  <div class="right"><a class="track" href="/track">📲 Track Application</a><a href="/app-download">📱 Download App</a><a href="/pay">💳 Pay Online</a><a href="/join-our-staff">🤝 Join Our Staff</a><a href="<?= $user ? '/my-account' : '/login' ?>">👤 <?= e($user ? explode(' ', $user['name'])[0] : 'Customer Login') ?></a></div>
</div></div>
<header class="hdr"><div class="wrap">
  <a class="logo" href="/"><span class="lbox"><img src="/static/img/logo-af.png" alt="Anisha Financial Services"></span><span><b>ANISHA FINANCIAL SERVICES</b><small>Your Trusted Financial Partner</small></span></a>
  <button class="burger" onclick="document.querySelector('.nav').classList.toggle('open')" aria-label="Menu"><i></i><i></i></button>
  <nav class="nav"><?php foreach ($nav as $n) { ?><a href="<?= e($n[0]) ?>" class="<?= ($path === $n[0] || ($n[0] !== '/' && strpos($path, $n[0]) === 0)) ? 'on' : '' ?>"><?= e($n[1]) ?></a><?php } ?>
    <div class="navbtns"><a class="btn pill-blue" href="<?= $user ? '/my-account' : '/login?mode=reg' ?>"><?= $user ? 'My Account' : 'Customer Register' ?></a><a class="btn pill-green" href="/join-our-staff">Join Our Staff</a><a class="btn btn-light" href="/app-download">📱 Download App</a></div>
  </nav>
  <div class="hbtns"><a class="btn pill-blue btn-sm" href="<?= $user ? '/my-account' : '/login?mode=reg' ?>"><?= $user ? 'My Account' : 'Customer Register' ?></a></div>
</div></header>
