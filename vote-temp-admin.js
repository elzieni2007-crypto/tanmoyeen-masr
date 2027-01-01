// أدمن مسابقة المتطوعين: «🧹 الإيميلات المؤقتة» — فحص المسابقة كلها، نسخة احتياطية، استبعاد، استرجاع، ومراجعة الأصوات المحجوزة
(function(){
  // المتغيرات دي بتيجي من vote.html (السكريبت هناك جوه closure)
  var P,db,esc,msg,dl,CANDS,COUNTS,CTX;
  function sync(){ CANDS=CTX.cands()||[]; COUNTS=CTX.counts()||{}; }
  function PA(d){ d.poll=P; return firebase.app().functions('europe-west1').httpsCallable('pollAdmin')(d).then(function(r){return r.data;}); }
  function nm(cid){ var c=(CANDS||[]).find(function(x){return x.id===cid;}); return c?c.name:cid; }
  function fmt(n){ return (+n||0).toLocaleString('en-US'); }
  var S={scan:null, backedUp:false};
  window.tmTempAdmin=function(ab,ctx){
    if(!ctx) return; CTX=ctx; P=ctx.P; db=ctx.db; esc=ctx.esc; msg=ctx.msg; dl=ctx.dl; sync();
    if(!/^volunteer\d{4}$/.test(P)) return;
    if(document.getElementById('tmp-box')||!ab||!document.body.contains(ab)) return;
    ab.insertAdjacentHTML('afterbegin','<div id="tmp-box" style="margin:0 0 16px;padding:12px;border:2px solid #f59e0b;border-radius:12px;background:#fffbeb">'+
      '<b>🧹 الإيميلات المؤقتة (المسابقة كلها)</b>'+
      '<p class="muted small" style="margin:4px 0;line-height:1.8">أي صوت من حساب بباسورد بإيميل مش من شركة إيميل معروفة (Gmail، Yahoo، Hotmail/Outlook، iCloud…) أو دومين رسمي، بيتحسب مشبوه. الأصوات الجديدة من النوع ده بتتحجز لوحدها ومابتتحسبش. الدخول بجوجل مقبول دايما.</p>'+
      '<button class="btn alt" id="tmp-scan">🔎 افحص المسابقة كلها</button><div id="tmp-out" style="font-size:13px;margin-top:8px"></div>'+
      '<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:800">⏸️ الأصوات المحجوزة تلقائيا (للمراجعة)</summary><button class="btn alt" id="tmp-held" style="margin-top:8px">اعرض المحجوز</button><div id="tmp-hout" style="font-size:12.5px;margin-top:8px"></div></details>'+
      '<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:800">🧾 استبعاد بأكواد الإيصال (بعد الفحص)</summary><p class="muted small" style="margin:6px 0">الصق أكواد الإيصال (كل كود في سطر، أو مفصولة بمسافة أو فاصلة). هتشوف معاينة الأول، والسيرفر بيحفظ نسخة قبل الاستبعاد تقدر ترجّعها.</p><textarea id="tmp-rc" rows="5" dir="ltr" style="width:100%;font-family:monospace;font-size:12px"></textarea><input id="tmp-rw" placeholder="السبب (مثال: حسابات متكررة لنفس الشخص)" style="width:100%;margin-top:6px"><div style="display:flex;gap:6px;margin-top:6px"><button class="btn alt" id="tmp-rp">🔎 معاينة</button><button class="btn" id="tmp-rv" disabled style="background:#b42318">استبعد</button></div><div id="tmp-rm" style="font-size:12.5px;margin-top:6px"></div></details>'+
      '<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:800">📈 إحصائيات الشهادات</summary><button class="btn alt" id="tmp-cs" style="margin-top:8px">اعرض الإحصائيات</button><div id="tmp-csout" style="font-size:12.5px;margin-top:8px"></div></details>'+
      '<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:800">♻️ النسخ الاحتياطية والاسترجاع</summary><button class="btn alt" id="tmp-bk" style="margin-top:8px">اعرض النسخ</button><div id="tmp-bout" style="font-size:12.5px;margin-top:8px"></div></details>'+
      '</div>');
    document.getElementById('tmp-scan').onclick=scan;
    document.getElementById('tmp-held').onclick=held;
    document.getElementById('tmp-bk').onclick=backups;
    document.getElementById('tmp-cs').onclick=async function(){ var o=document.getElementById('tmp-csout'); o.textContent='⏳';
      try{ var r=await PA({action:'certStats'}), T=r.total||{}, g=function(x){return fmt(T[x]||0);};
        var row=function(t,k){ return '<tr><td><b>'+t+'</b></td><td>'+g(k+'o')+'</td><td>'+g(k+'p')+'</td><td>'+g(k+'d')+'</td><td>'+g(k+'f')+'</td><td>'+g(k+'w')+'</td></tr>'; };
        o.innerHTML='<table style="width:100%;border-collapse:collapse;text-align:center"><tr style="background:#f4f6f9"><th></th><th>فتح</th><th>صورة</th><th>PDF</th><th>فيسبوك</th><th>واتساب</th></tr>'+row('🏛️ جمعيات','a')+row('🙋 متطوعين','v')+'</table>'+
          '<p style="margin:8px 0 4px">فتح شهادته: <b>'+fmt(r.opened.a)+'</b> جمعية • <b>'+fmt(r.opened.v)+'</b> متطوع</p>'+
          '<b>أكتر اللي حمّلوا وشاركوا:</b>'+(r.top||[]).map(function(x){ return '<div style="border-bottom:1px solid #eef2f6;padding:4px 0">'+(x.k==='a'?'🏛️ ':'🙋 ')+esc(x.name)+' <span class="muted">('+esc(x.gov)+')</span> — فتح '+x.o+' • تحميل '+(x.p+x.d)+' • مشاركة '+(x.f+x.w)+'</div>'; }).join('');
      }catch(e){ o.textContent='❌ '+(e.message||''); } };
    var rcs=function(){ return (document.getElementById('tmp-rc').value.toUpperCase().match(/[A-Z0-9]{6,20}/g)||[]); };
    document.getElementById('tmp-rc').oninput=function(){ document.getElementById('tmp-rv').disabled=true; };
    document.getElementById('tmp-rp').onclick=async function(){ var m=document.getElementById('tmp-rm'), L=rcs(); if(!L.length){ msg(m,'مافيش أكواد.','bad'); return; } m.textContent='⏳';
      try{ var r=await PA({action:'receiptPreview',receipts:L});
        m.innerHTML='<b>'+fmt(r.found)+'</b> صوت هيتستبعد'+(r.already?' • '+r.already+' مستبعد قبل كده':'')+(r.missing&&r.missing.length?' • <span style="color:#b42318">'+r.missing.length+' كود مش موجود: <span dir="ltr">'+esc(r.missing.slice(0,20).join(' '))+'</span></span>':'')+
          '<div style="margin-top:4px">'+Object.keys(r.per||{}).map(function(c){ return esc(nm(c))+': <b>'+r.per[c]+'</b>'; }).join(' • ')+'</div>';
        document.getElementById('tmp-rv').disabled=!r.found; S.rcN=r.found;
      }catch(e){ msg(m,'❌ '+esc(e.message),'bad'); } };
    document.getElementById('tmp-rv').onclick=async function(){ var m=document.getElementById('tmp-rm'), b=this, L=rcs(), why=document.getElementById('tmp-rw').value.trim();
      if(!why){ msg(m,'اكتب السبب الأول.','bad'); return; }
      if(!confirm('هيتستبعد '+S.rcN+' صوت والعدادات هتتعدل. السيرفر هيحفظ نسخة وتقدر ترجّعها. نكمل؟')) return;
      b.disabled=true; m.textContent='⏳ بستبعد…';
      try{ var r=await PA({action:'receiptVoid',receipts:L,why:why}); msg(m,'✅ اتستبعد '+fmt(r.voided)+' صوت. النسخة: <code dir="ltr">'+esc(r.backup||'')+'</code>. اعمل تحديث للصفحة.','ok'); }
      catch(e){ msg(m,'❌ '+esc(e.message),'bad'); b.disabled=false; } };
  };
  async function scan(){
    var out=document.getElementById('tmp-out'), b=this; b.disabled=true; out.textContent='⏳ بفحص كل أصوات المسابقة…';
    try{
      sync(); var r=await PA({action:'tempScan'}); S.scan=r; S.backedUp=false;
      var rows=Object.keys(r.per).map(function(cid){ var c=r.per[cid]; return {cid:cid,c:c}; }).filter(function(x){return x.c.sus>0;}).sort(function(a,b){return b.c.sus-a.c.sus;});
      var doms=Object.keys(r.domains).map(function(k){return [k,r.domains[k]];}).sort(function(a,b){return b[1]-a[1];});
      var mm=r.mismatch||[];
      var h=(mm.length?'<div style="background:#fee2e2;border:1px solid #fca5a5;border-radius:10px;padding:10px;margin-bottom:10px"><b>⚠️ العداد مش مطابق لعدد الأصوات عند '+mm.length+' متسابق</b><div class="muted small" style="margin:4px 0">ده معناه إن العداد اتعدّل من غير أصوات حقيقية (أو خطأ). الأرقام: العداد ← الأصوات المحسوبة فعلا.</div>'+
        mm.map(function(x){ return '<label style="display:block;padding:2px 0"><input type="checkbox" class="tmp-mm" value="'+esc(x.cid)+'" checked> '+esc(nm(x.cid))+': <b>'+fmt(x.counter)+'</b> ← <b>'+fmt(x.votes)+'</b> ('+(x.counter>x.votes?'+':'')+(x.counter-x.votes)+')</label>'; }).join('')+
        '<button class="btn" id="tmp-fix" style="margin-top:6px;background:#b42318">صحّح العداد ليساوي الأصوات</button><div id="tmp-fm"></div></div>'
        :'<p style="color:#067647">✅ العدادات مطابقة لعدد الأصوات عند كل المتسابقين.</p>')+
        '<p><b>'+fmt(r.susTotal)+'</b> صوت مشبوه من أصل '+fmt(r.votes)+'، عند <b>'+rows.length+'</b> متسابق.</p>';
      if(rows.length) h+='<table style="width:100%;border-collapse:collapse;font-size:12.5px"><tr><th style="text-align:right">المتسابق</th><th>العداد دلوقتي</th><th>مشبوه</th><th>بعد الاستبعاد</th></tr>'+
        rows.map(function(x){ var now=COUNTS[x.cid]||0, susCounted=Math.max(0,x.c.sus-(x.c.susHeld!=null?x.c.susHeld:x.c.held)); return '<tr><td>'+esc(nm(x.cid))+'</td><td style="text-align:center">'+fmt(now)+'</td><td style="text-align:center;color:#b42318"><b>'+fmt(x.c.sus)+'</b>'+(x.c.held?' <span class="muted small">('+x.c.held+' محجوز)</span>':'')+'</td><td style="text-align:center"><b>'+fmt(now-susCounted)+'</b></td></tr>'; }).join('')+'</table>';
      if(doms.length) h+='<p style="margin:10px 0 4px"><b>الدومينات</b> (شيل العلامة من أي دومين حقيقي تعرفه، زي إيميل شركة):</p><div style="max-height:220px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:6px;background:#fff">'+
        doms.map(function(d){ return '<label style="display:flex;justify-content:space-between;gap:8px;padding:2px 4px;direction:ltr"><span><input type="checkbox" class="tmp-d" value="'+esc(d[0])+'" checked> '+esc(d[0])+'</span><b>'+d[1]+'</b></label>'; }).join('')+'</div>'+
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><button class="btn alt" id="tmp-dl">⬇️ ١. نزّل نسخة احتياطية كاملة (CSV)</button><button class="btn" id="tmp-void" disabled style="background:#b42318">٢. استبعد أصوات الدومينات المختارة</button></div>'+
        '<p class="muted small">لازم تنزّل النسخة الاحتياطية الأول. والسيرفر كمان بيحفظ نسخة قبل الاستبعاد، وتقدر ترجّعها من «النسخ الاحتياطية».</p><div id="tmp-vm"></div>';
      out.innerHTML=h;
      if(document.getElementById('tmp-dl')) document.getElementById('tmp-dl').onclick=backupCsv;
      if(document.getElementById('tmp-fix')) document.getElementById('tmp-fix').onclick=async function(){ var ids=[].map.call(document.querySelectorAll('.tmp-mm:checked'),function(x){return x.value;}); if(!ids.length) return;
        if(!confirm('العداد هيتظبط ليساوي عدد الأصوات المحسوبة عند '+ids.length+' متسابق. السيرفر هيحفظ العدادات القديمة وتقدر ترجعها. نكمل؟')) return; this.disabled=true;
        try{ var a=await PA({action:'fixCounts',cids:ids}); msg(document.getElementById('tmp-fm'),'✅ اتصحح '+a.fixed+' عداد. اعمل تحديث للصفحة.','ok'); }catch(e){ msg(document.getElementById('tmp-fm'),'❌ '+esc(e.message),'bad'); this.disabled=false; } };
      if(document.getElementById('tmp-void')) document.getElementById('tmp-void').onclick=voidIt;
    }catch(e){ out.innerHTML='<span style="color:#b42318">❌ '+esc(e.message)+'</span><br><span class="muted small">لو الرسالة فيها «أمر غير معروف»، يبقى لازم deploy لـ pollAdmin.</span>'; }
    finally{ b.disabled=false; }
  }
  async function backupCsv(){
    var b=this, vm=document.getElementById('tmp-vm'); b.disabled=true; msg(vm,'⏳ بجهّز النسخة الاحتياطية…','info');
    try{
      var s=await db.collection('poll_votes').where('poll','==',P).get();
      var all=s.docs.map(function(d){var x=d.data();return {id:d.id,cid:x.cid,uid:x.uid||d.id.replace(P+'_',''),t:x.createdAt&&x.createdAt.toDate?x.createdAt.toDate().toISOString():'',receipt:x.receipt||'',st:x.void?'مستبعد':(x.held?'محجوز':'محسوب')};});
      var info={}, uids=all.map(function(v){return v.uid;});
      for(var i=0;i<uids.length;i+=2000){ var r=await firebase.app().functions('europe-west1').httpsCallable('pollAdmin')({action:'voterInfo',uids:uids.slice(i,i+2000)}); Object.assign(info,r.data.map||{}); }
      var rows=all.map(function(v){ var u=info[v.uid]||{}; return [v.id,nm(v.cid),v.cid,v.t,v.receipt,u.email||'',(u.email||'').split('@')[1]||'',u.prov||'',u.name||'',v.st]; });
      var d=new Date().toISOString().slice(0,16).replace(/[:T]/g,'-');
      dl('backup-'+P+'-'+d+'.csv',[['vote_id','المتسابق','cid','وقت التصويت (UTC)','كود الإيصال','الإيميل','الدومين','طريقة الدخول','اسم الحساب','الحالة']].concat(rows));
      S.backedUp=true; document.getElementById('tmp-void').disabled=false;
      msg(vm,'✅ اتنزلت نسخة فيها '+fmt(rows.length)+' صوت. احتفظ بالملف ده.','ok');
    }catch(e){ msg(vm,'❌ '+esc(e.message),'bad'); b.disabled=false; }
  }
  async function voidIt(){
    var vm=document.getElementById('tmp-vm');
    if(!S.backedUp){ msg(vm,'نزّل النسخة الاحتياطية الأول.','bad'); return; }
    var doms=[].map.call(document.querySelectorAll('.tmp-d:checked'),function(x){return x.value;});
    if(!doms.length){ msg(vm,'مافيش دومينات مختارة.','bad'); return; }
    var n=doms.reduce(function(a,d){return a+(S.scan.domains[d]||0);},0);
    if(!confirm('هيتستبعد '+n+' صوت من '+doms.length+' دومين، والعدادات هتتعدل. السيرفر هيحفظ نسخة قبل التعديل وتقدر ترجّعها. نكمل؟')) return;
    var b=this; b.disabled=true; msg(vm,'⏳ بستبعد…','info');
    try{
      var r=await PA({action:'tempVoid',domains:doms});
      msg(vm,'✅ اتستبعد '+fmt(r.voided)+' صوت. النسخة الاحتياطية على السيرفر: <code dir="ltr">'+esc(r.backup||'')+'</code><br>اعمل تحديث للصفحة علشان تشوف الأرقام الجديدة.','ok');
    }catch(e){ msg(vm,'❌ '+esc(e.message),'bad'); b.disabled=false; }
  }
  async function held(){
    var out=document.getElementById('tmp-hout'); out.textContent='⏳';
    try{
      var r=await PA({action:'heldList'}); var it=r.items||[];
      if(!it.length){ out.innerHTML='<span class="muted">مافيش أصوات محجوزة.</span>'; return; }
      var per={}; it.forEach(function(x){ per[x.cid]=(per[x.cid]||0)+1; });
      var sum='<p style="margin:0 0 6px"><b>المحجوز عند كل متسابق:</b> '+Object.keys(per).sort(function(a,b){return per[b]-per[a];}).map(function(c){ return esc(nm(c))+': <b>'+per[c]+'</b>'; }).join(' • ')+'</p><button class="btn alt" id="tmp-hcsv" style="margin:0 0 8px">⬇️ نزّل قايمة المحجوز (CSV)</button>';
      out.innerHTML=sum+'<p>'+it.length+' صوت محجوز. علّم بس على اللي متأكد إنه إيميل حقيقي (زي إيميل شركة) ودوس قبول.</p><div style="max-height:260px;overflow:auto;background:#fff;border:1px solid var(--line);border-radius:8px">'+
        it.map(function(x){ return '<label style="display:flex;gap:6px;padding:4px 6px;border-bottom:1px solid #eee"><input type="checkbox" class="tmp-h" value="'+esc(x.id)+'"><span><b dir="ltr">'+esc(x.email)+'</b> → '+esc(nm(x.cid))+(x.name?' • '+esc(x.name):'')+'<br><span class="muted small">'+esc((x.at||'').slice(0,16).replace('T',' '))+'</span></span></label>'; }).join('')+'</div><button class="btn" id="tmp-hok" style="margin-top:8px">✅ قبول المختار</button><div id="tmp-hm"></div>';
      document.getElementById('tmp-hcsv').onclick=function(){ var q=function(v){ return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'; };
        var rows=[['المتسابق','الإيميل','اسم الحساب','سبب الحجز','وقت التصويت','id']].concat(it.map(function(x){ return [nm(x.cid),x.email,x.name,x.dom,x.at,x.id]; }));
        var blob=new Blob(['\ufeff'+rows.map(function(r){return r.map(q).join(',');}).join('\n')],{type:'text/csv;charset=utf-8'});
        var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='held-'+P+'.csv'; document.body.appendChild(a); a.click(); setTimeout(function(){ a.remove(); },3000); };
      document.getElementById('tmp-hok').onclick=async function(){ var ids=[].map.call(document.querySelectorAll('.tmp-h:checked'),function(x){return x.value;}); if(!ids.length) return;
        if(!confirm('هتتقبل '+ids.length+' صوت وتتحسب. متأكد؟')) return;
        try{ var a=await PA({action:'heldApprove',ids:ids}); msg(document.getElementById('tmp-hm'),'✅ اتقبل '+a.approved+' صوت.','ok'); }catch(e){ msg(document.getElementById('tmp-hm'),'❌ '+esc(e.message),'bad'); } };
    }catch(e){ out.innerHTML='<span style="color:#b42318">❌ '+esc(e.message)+'</span>'; }
  }
  async function backups(){
    var out=document.getElementById('tmp-bout'); out.textContent='⏳';
    try{
      var r=await PA({action:'tempBackups'}); var it=r.items||[];
      if(!it.length){ out.innerHTML='<span class="muted">مافيش نسخ لسه.</span>'; return; }
      out.innerHTML=it.map(function(x){ return '<div style="display:flex;justify-content:space-between;gap:6px;align-items:center;padding:6px;border-bottom:1px solid #eee"><span>'+esc((x.at||'').slice(0,16).replace('T',' '))+' • '+(x.kind==='fixCounts'?'تصحيح '+fmt(x.n)+' عداد':fmt(x.n)+' صوت')+(x.restored?' • <b>اترجعت</b>':'')+'</span>'+(x.restored?'':'<button class="btn alt" data-rs="'+esc(x.id)+'" style="padding:4px 10px">↩️ رجّعها</button>')+'</div>'; }).join('');
      out.querySelectorAll('[data-rs]').forEach(function(b){ b.onclick=async function(){ if(!confirm('هترجع كل الأصوات اللي اتستبعدت في النسخة دي وتتحسب تاني. متأكد؟')) return; b.disabled=true;
        try{ var a=await PA({action:'tempRestore',backup:b.getAttribute('data-rs')}); b.outerHTML='<b>✅ اترجع '+a.restored+'</b>'; }catch(e){ alert(e.message); b.disabled=false; } }; });
    }catch(e){ out.innerHTML='<span style="color:#b42318">❌ '+esc(e.message)+'</span>'; }
  }
})();
