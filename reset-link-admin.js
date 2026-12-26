// تاب الحسابات في الأدمن: «🔑 لينك تغيير كلمة السر» — بيستخدم function adminResetLink
(function(){
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  var PROV={'password':'إيميل وباسورد','google.com':'جوجل','emailLink':'لينك على الإيميل'};
  function d(s){ if(!s) return '—'; try{ return new Date(s).toLocaleString('ar-EG',{dateStyle:'medium',timeStyle:'short'}); }catch(e){ return s; } }
  window.tmResetBox=function(){
    var el=document.getElementById('adm-reset-box');
    if(!el){ el=document.createElement('div'); el.id='adm-reset-box'; el.style.cssText='margin:0 12px 12px;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:12px';
      el.innerHTML='<details><summary style="font-weight:800;color:#1c355f;cursor:pointer">🔑 لينك تغيير كلمة السر لمستخدم</summary>'+
        '<div style="font-size:12px;color:#6b7a8d;margin:8px 0;line-height:1.7">لما حد يقول إن رسالة «نسيت كلمة السر» ما وصلتلوش: اكتب إيميله، وانسخ اللينك وابعته له من support@. اللينك بيشتغل مرة واحدة، وبيقف بعد ساعة تقريبا.</div>'+
        '<div style="display:flex;gap:6px"><input id="rl-email" type="email" dir="ltr" placeholder="user@example.com" style="flex:1;padding:9px 10px;border:1px solid #cfd8e3;border-radius:10px;font-family:inherit">'+
        '<button id="rl-go" style="padding:9px 14px;border:0;border-radius:10px;background:#0a6fa6;color:#fff;font-weight:800;font-family:inherit">طلّع اللينك</button></div><div id="rl-out" style="margin-top:10px"></div></details>';
      var anchor=document.getElementById('adm-form-accounts')||document.getElementById('adm-list'); anchor.parentNode.insertBefore(el,anchor);
      document.getElementById('rl-go').onclick=go;
      document.getElementById('rl-email').addEventListener('keydown',function(e){ if(e.key==='Enter') go(); });
    }
    el.style.display='block';
  };
  async function go(){
    var b=document.getElementById('rl-go'), out=document.getElementById('rl-out'), email=document.getElementById('rl-email').value.trim();
    if(!/^\S+@\S+\.\S+$/.test(email)){ out.innerHTML='<div style="color:#991b1b">اكتب إيميل صحيح.</div>'; return; }
    b.disabled=true; out.innerHTML='⏳ بدوّر على الحساب…';
    try{
      var r=(await firebase.app().functions('europe-west1').httpsCallable('adminResetLink')({email:email})).data||{};
      if(!r.found){ out.innerHTML='<div style="background:#fff3cd;color:#856404;border-radius:10px;padding:10px;line-height:1.8">⚠️ مافيش حساب بالإيميل ده <b dir="ltr">'+esc(r.email)+'</b>.<br>غالبا سجّل بإيميل تاني، أو لسه ما عملش حساب. اسأله عن الإيميل اللي سجّل بيه بالظبط.</div>'; return; }
      var prov=(r.providers||[]).map(function(p){return PROV[p]||p;}).join(' + ')||'—';
      var onlyGoogle=(r.providers||[]).length&&(r.providers||[]).every(function(p){return p==='google.com';});
      var h='<div style="font-size:12.5px;line-height:1.9;background:#f3f8fc;border-radius:10px;padding:10px">'+
        '<b>'+esc(r.name||'(من غير اسم)')+'</b> • <span dir="ltr">'+esc(r.email)+'</span><br>طريقة الدخول: <b>'+esc(prov)+'</b>'+(r.verified?' • الإيميل متأكد ✓':'')+
        '<br>اتعمل: '+d(r.created)+' • آخر دخول: '+d(r.last)+(r.disabled?'<br><b style="color:#991b1b">⛔ الحساب ده موقوف</b>':'')+'</div>';
      if(onlyGoogle) h+='<div style="margin-top:8px;background:#e7faf3;color:#00703a;border-radius:10px;padding:10px;line-height:1.8">💡 الحساب ده بيدخل بجوجل، فمالوش باسورد أصلا. قوله يدوس <b>«الدخول بجوجل»</b>. ولو عايز يعمل باسورد كمان، يستخدم اللينك ده.</div>';
      if(r.link){
        var msg='أهلا بحضرتك 🌷\nده لينك تغيير كلمة السر لحسابك على تطبيق تنمويين مصر ('+r.email+'):\n'+r.link+'\n\nاللينك بيشتغل مرة واحدة بس، فافتحه في أقرب وقت. وبعد ما تغيّر كلمة السر ادخل بيها من التطبيق.\n\nفريق تنمويين مصر';
        h+='<textarea id="rl-msg" readonly style="width:100%;box-sizing:border-box;margin-top:8px;height:150px;font-size:12px;border:1px solid #cfd8e3;border-radius:10px;padding:8px;font-family:inherit">'+esc(msg)+'</textarea>'+
          '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button id="rl-copy" style="padding:8px 12px;border:0;border-radius:9px;background:#1c355f;color:#fff;font-family:inherit;font-weight:800">📋 انسخ الرسالة</button>'+
          '<a href="mailto:'+encodeURIComponent(r.email)+'?subject='+encodeURIComponent('لينك تغيير كلمة السر – تنمويين مصر')+'&body='+encodeURIComponent(msg)+'" style="padding:8px 12px;border-radius:9px;background:#0a6fa6;color:#fff;text-decoration:none;font-weight:800">✉️ افتح في الإيميل</a></div>'+
          '<div style="font-size:11px;color:#6b7a8d;margin-top:6px">⚠️ اللينك ده بيفتح الحساب، فابعته لصاحب الإيميل ده بس، وعلى نفس الإيميل.</div>';
      } else if(r.linkError){ h+='<div style="color:#991b1b;margin-top:8px">تعذر عمل اللينك: '+esc(r.linkError)+'</div>'; }
      out.innerHTML=h;
      var c=document.getElementById('rl-copy'); if(c) c.onclick=function(){ var t=document.getElementById('rl-msg'); t.select(); try{ navigator.clipboard.writeText(t.value); }catch(e){ document.execCommand('copy'); } c.textContent='✓ اتنسخت'; };
    }catch(e){ out.innerHTML='<div style="color:#991b1b">تعذر: '+esc((e&&e.message)||e)+'<br>لو الرسالة فيها not-found أو internal، غالبا function adminResetLink لسه ما اترفعتش (deploy).</div>'; }
    finally{ b.disabled=false; }
  }
})();
