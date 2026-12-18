<?php require __DIR__ . '/partials/header.php'; ?>
<div class="pagehead"><div class="wrap"><div class="crumb"><a href="/">Home</a> › Track application</div><h1>Track your application</h1><p>Enter your Application ID and registered mobile number</p></div></div>
<section class="blk"><div class="wrap" style="max-width:760px">
  <div class="card cb">
    <form id="tf" class="grid2" style="gap:0 16px">
      <div><label>Application ID</label><input name="app_no" placeholder="AN1-2026-000482" value="<?= e($appNo) ?>" required></div>
      <div><label>Registered mobile</label><input name="mobile" inputmode="numeric" placeholder="98XXX XXXXX" required></div>
      <div style="grid-column:1/-1"><button class="btn btn-red" style="margin-top:14px">Track</button> <a class="btn btn-light" style="margin-top:14px" href="/my-account">Login to see all applications</a></div>
    </form>
  </div>
  <div id="res" style="margin-top:18px"></div>
</div></section>
<script>
document.addEventListener('DOMContentLoaded', function(){
  var FLOW=['Request Received','Under Review','Documents Required','Partner Assigned','Processing','Completed'];
  $('#tf').onsubmit = async function(e){ e.preventDefault(); var f=Object.fromEntries(new FormData(e.target));
    try{ var a = await api('/track?app_no='+encodeURIComponent(f.app_no)+'&mobile='+encodeURIComponent(f.mobile));
      var idx = FLOW.indexOf(a.status); var bad = ['Rejected','Cancelled'].indexOf(a.status)>=0;
      var tl = FLOW.map(function(s,i){ var c = bad ? (i===0?'ok':'') : (i<idx||a.status==='Completed'?'ok':i===idx?'cur':''); return '<div class="s '+c+'"><span class="d">'+(c==='ok'?'✓':i+1)+'</span><div>'+s+'</div></div>'; }).join('');
      $('#res').innerHTML = '<div class="card cb"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><div><b>'+esc(a.service)+'</b> · '+esc(a.app_no)+'<div class="small muted">Applied '+fmtDate(a.submitted_at)+'</div></div><span class="badge '+(bad?'b-red':a.status==='Completed'?'b-green':'b-blue')+'">'+esc(a.status)+'</span></div><div class="tl">'+tl+'</div>'
        +(a.pending_docs.length?'<div class="note"><b>Pending from you:</b> '+a.pending_docs.map(esc).join(', ')+'</div>':'')
        +(a.customer_remark?'<p><b>Remark:</b> '+esc(a.customer_remark)+'</p>':'')
        +'<h3 style="margin-top:16px;font-size:15px">History</h3><div class="vlist">'+a.history.map(function(h){return '<div class="it"><span class="badge b-grey">'+esc(h.status)+'</span><div class="small">'+esc(h.remark||'')+'<div class="muted">'+fmtDate(h.created_at,true)+'</div></div></div>';}).join('')+'</div></div>';
    }catch(ex){ $('#res').innerHTML='<div class="err" style="display:block">'+esc(ex.message)+'</div>'; } };
  if ($('[name=app_no]').value) $('[name=mobile]').focus();
});
</script>
<?php require __DIR__ . '/partials/footer.php'; ?>
