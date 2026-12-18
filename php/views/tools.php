<?php require __DIR__ . '/partials/header.php'; ?>
<div class="pagehead"><div class="wrap"><div class="crumb"><a href="/">Home</a> › Tools</div><h1>Financial tools</h1><p>EMI calculator, loan eligibility and GST calculator</p></div></div>
<section class="blk"><div class="wrap grid2">
  <div class="card cb emi">
    <h3>🧮 EMI Calculator</h3>
    <div class="row" style="margin-top:12px">
      <div><label>Loan amount (₹)</label><input id="emiP" type="number" value="1000000" step="10000"></div>
      <div><label>Interest rate (% p.a.)</label><input id="emiR" type="number" value="9.5" step="0.05"></div>
      <div><label>Tenure (years)</label><input id="emiN" type="number" value="10"></div>
    </div>
    <div class="res"><div class="donut" id="emiDonut"></div><div><div class="muted small">Monthly EMI</div><div class="big" id="emiOut"></div><div><span class="chip navy" id="emiPr"></span><span class="chip yel" id="emiIn"></span></div></div></div>
  </div>
  <div class="card cb">
    <h3>✅ Loan eligibility</h3>
    <label>Monthly income (₹)</label><input id="elInc" type="number" value="45000">
    <label>Existing EMI (₹)</label><input id="elEmi" type="number" value="5000">
    <div class="okbox" style="margin-top:14px">You may get up to <b id="elOut"></b></div>
    <div class="small muted" style="margin-top:6px">Indicative (50% FOIR, 5 yrs @10.5%). Lender decides final amount.</div>
    <a class="btn btn-red" style="margin-top:12px" href="/loans">See loan options →</a>
  </div>
  <div class="card cb">
    <h3>🧾 GST Calculator</h3>
    <div class="grid2" style="gap:0 12px"><div><label>Amount (₹)</label><input id="gA" type="number" value="10000"></div><div><label>GST rate</label><select id="gR"><option>5</option><option>12</option><option selected>18</option><option>28</option></select></div></div>
    <label>Type</label><select id="gT"><option value="add">Add GST (exclusive)</option><option value="rem">Remove GST (inclusive)</option></select>
    <div class="okbox" style="margin-top:14px" id="gOut"></div>
  </div>
</div></section>
<script>
document.addEventListener('DOMContentLoaded', function(){
  function g(){ var a=+$('#gA').value||0,r=+$('#gR').value,t=$('#gT').value; var base=t==='add'?a:a*100/(100+r), gst=base*r/100; $('#gOut').innerHTML='Base: <b>'+inr(base)+'</b> · GST: <b>'+inr(gst)+'</b> (CGST '+inr(gst/2)+' + SGST '+inr(gst/2)+') · Total: <b>'+inr(base+gst)+'</b>'; }
  ['#gA','#gR','#gT'].forEach(function(s){ $(s).addEventListener('input',g); }); g();
});
</script>
<?php require __DIR__ . '/partials/footer.php'; ?>
