<?php require __DIR__ . '/partials/header.php'; ?>
<section class="blk alt"><div class="wrap" style="max-width:460px">
  <h2 class="center" style="margin-bottom:16px">Customer Login / Register</h2>
  <div class="card cb">
    <div class="filters" style="margin-bottom:6px"><button class="on" data-m="login" type="button">Login</button><button data-m="reg" type="button">Create account</button></div>
    <form id="lf">
      <label>Mobile number</label><input id="m" inputmode="numeric" placeholder="98XXX XXXXX" maxlength="14" required autocomplete="username">
      <div id="reg" style="display:none">
        <label>Full name *</label><input id="nm">
        <label>Email (optional)</label><input id="em" type="email">
        <label>City / District *</label><input id="ct" placeholder="e.g. Bhubaneswar, Khordha">
        <label>Language</label><select id="lg"><option value="en">English</option><option value="hi">हिंदी</option><option value="or">ଓଡ଼ିଆ</option></select>
      </div>
      <label>Password</label><input id="pw" type="password" required autocomplete="current-password" placeholder="Min 4 characters">
      <label id="csw" style="display:none;gap:8px;align-items:center;font-weight:600"><input type="checkbox" id="cs" style="width:auto"> I agree to the <a href="/terms" target="_blank" class="lnk">Terms</a> &amp; <a href="/privacy-policy" target="_blank" class="lnk">Privacy Policy</a></label>
      <div class="err" id="le"></div>
      <button class="btn btn-red btn-block" id="go" style="margin-top:14px">Login</button>
    </form>
    <p class="small muted center" style="margin-top:10px">Forgot password? Call <a href="tel:<?= e($S['phone'] ?? '') ?>" class="lnk"><?= e($S['phone'] ?? '') ?></a></p>
  </div>
  <p class="center small muted" style="margin-top:14px">Staff? Use the ANISHA ONE app → Staff login · <a href="/admin" class="lnk">Admin login</a></p>
</div></section>
<script>
document.addEventListener('DOMContentLoaded', function(){
  var next = <?= jsj($next) ?>, mode='login';
  $$('[data-m]').forEach(function(b){ b.onclick=function(){ mode=b.dataset.m; $$('[data-m]').forEach(function(x){x.classList.toggle('on',x===b);}); $('#reg').style.display=mode==='reg'?'':'none'; $('#csw').style.display=mode==='reg'?'flex':'none'; $('#go').textContent=mode==='reg'?'Create account':'Login'; $('#pw').autocomplete=mode==='reg'?'new-password':'current-password'; }; });
  if (<?= jsj($mode) ?> === 'reg') document.querySelector('[data-m=reg]').click();
  $('#lf').onsubmit = async function(e){ e.preventDefault(); $('#le').style.display='none';
    try{ var b={mobile:$('#m').value,password:$('#pw').value};
      if(mode==='reg'){ var c=$('#ct').value.split(','); Object.assign(b,{name:$('#nm').value,email:$('#em').value,city:c[0].trim(),district:(c[1]||c[0]).trim(),language:$('#lg').value,consent:$('#cs').checked}); }
      await api(mode==='reg'?'/auth/register':'/auth/login',{method:'POST',body:b});
      location.href = next.charAt(0)==='/' ? next : '/my-account';
    }catch(ex){ $('#le').textContent=ex.message; $('#le').style.display='block'; } };
});
</script>
<?php require __DIR__ . '/partials/footer.php'; ?>
