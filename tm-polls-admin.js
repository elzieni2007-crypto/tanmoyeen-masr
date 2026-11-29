// ===== الاستفتاءات في لوحة الأدمن: أفضل متطوع + أفضل شخصية تنموية =====
// بيعتمد على firebase و toast و setAdmTab من index.html
// - المتطوعين المشتركين في المسابقة: الاسم والمحافظة والجمعية والأصوات والموبايل (من contacts_priv)
//   + زرار واتساب يبعت للمتطوع لينكه الخاص ولينك شهادته في رسالة جاهزة
// - أفضل شخصية: الترشيحات متجمعة بالاسم + القايمة النهائية بأصواتها + لينكات صفحة الإدارة
(function(){
  var VOL='volunteer2026', PER='person2026';
  var GH='https://elzieni2007-crypto.github.io/tanmoyeen-masr/';
  var FB='https://tanmoyeen-masr26.firebaseapp.com/';
  var MSG_KEY='tm_poll_wa_msg', SENT_KEY='tm_poll_wa_sent';
  var DEF_MSG='أهلا {الاسم} 👋\nمبروك اشتراكك في مسابقة أفضل متطوع 2026 من تنمويين مصر 🏆\n\n🔗 ده لينكك الخاص، ابعته لأهلك وأصحابك وزمايلك يصوتولك:\n{اللينك}\n\n🎓 وشهادة المشاركة بتاعتك:\n{الشهادة}\n\nبالتوفيق 💙\nفريق تنمويين مصر';
  var g=function(id){return document.getElementById(id)};
  var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
  var T=function(m){try{toast(m)}catch(e){alert(m)}};
  var D=function(){return firebase.firestore()};
  var S={vols:[],noms:[],cands:[],view:'vol',sort:'votes',q:'',loaded:false};
  function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}}
  function sent(){try{return JSON.parse(ls(SENT_KEY)||'{}')}catch(e){return {}}}
  function markSent(id){var s=sent();s[id]=Date.now();ls(SENT_KEY,JSON.stringify(s))}
  function waNum(p){var s=String(p||'').replace(/[٠-٩]/g,function(c){return String(c.charCodeAt(0)-0x0660)}).replace(/\D/g,'');
    if(s.indexOf('0020')===0)s=s.slice(4);if(s.indexOf('20')===0&&s.length===12)return s;if(s.length===11&&s[0]==='0')return '2'+s;if(s.length===10&&s[0]==='1')return '20'+s;return s}
  function norm(s){return String(s||'').replace(/^(د|أ|ا|م|ا\.د|أ\.د)\s*[./]\s*/,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[ً-ْـ]/g,'').replace(/\s+/g,'').toLowerCase()}
  function link(id){return GH+'volunteer.html?c='+encodeURIComponent(id)}
  function cert(id){return FB+'vcert.html?p='+VOL+'&id='+encodeURIComponent(id)}
  function msgFor(c){var m=ls(MSG_KEY)||DEF_MSG;return m.split('{الاسم}').join(String(c.name||'').split(' ')[0]).split('{اللينك}').join(link(c.id)).split('{الشهادة}').join(cert(c.id))}
  function shareRow(u,t){
    return '<div style="display:flex;gap:6px;margin-bottom:10px"><a href="https://wa.me/?text='+encodeURIComponent(t+'\n'+u)+'" target="_blank" style="flex:1;text-align:center;padding:9px;border-radius:10px;background:#00a35a;color:#fff;font-weight:800;text-decoration:none;font-size:12.5px">💬 شير واتساب</a>'+
      '<a href="https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(u)+'" target="_blank" style="flex:1;text-align:center;padding:9px;border-radius:10px;background:#1877f2;color:#fff;font-weight:800;text-decoration:none;font-size:12.5px">📘 فيسبوك</a>'+
      '<button data-copy="'+esc(t+'\n'+u)+'" style="flex:1;padding:9px;border-radius:10px;border:1px solid #1a3a6e;background:#fff;color:#1a3a6e;font-weight:800;font-family:Cairo,sans-serif;font-size:12.5px">📋 نسخ</button></div>';
  }
  var PER_TXT='🌟 مين أكتر شخصية تنموية أثرت فيك السنة دي؟\nرشّحها في استفتاء أفضل شخصية تنموية 2026 من تنمويين مصر 👇';
  var VOL_TXT='🏆 مسابقة أفضل متطوع 2026 من تنمويين مصر\nسجّل في دقيقة، وخد شهادة مشاركة باسمك ولينك يصوتولك بيه 👇';
  function cairo(y,mo,d,h,mi){return firebase.firestore.Timestamp.fromMillis(Date.UTC(y,mo-1,d,h-2,mi))}
  async function startPerson(){
    if(!confirm('هتبدأ استفتاء أفضل شخصية تنموية دلوقتي:\n📝 الترشيح من دلوقتي لحد 12 ديسمبر 11:59 مساء\n🗳️ التصويت من 15 ديسمبر لحد 31 ديسمبر 11:59 مساء\nموافق؟'))return;
    try{await D().collection('poll_config').doc(PER).set({title:'أفضل شخصية تنموية 2026',kind:'nominate',showCounts:true,
      nomOpen:firebase.firestore.Timestamp.now(),nomClose:cairo(2026,12,12,23,59),voteOpen:cairo(2026,12,15,0,0),voteClose:cairo(2026,12,31,23,59)});
      T('✅ الاستفتاء بدأ، والترشيح مفتوح');load()}catch(e){T('❌ '+e.message)}
  }
  function avatar(c){if(c.photo&&/^data:image\/jpeg;base64,/.test(c.photo))return '<img src="'+c.photo+'" style="width:44px;height:44px;border-radius:50%;object-fit:cover;flex:none">';
    return '<span style="width:44px;height:44px;border-radius:50%;background:#e6f2fb;color:#1a3a6e;display:flex;align-items:center;justify-content:center;font-weight:900;flex:none">'+esc(String(c.name||'؟').trim().charAt(0))+'</span>'}
  function fmt(t){try{return t.toDate().toLocaleString('ar-EG',{timeZone:'Africa/Cairo',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}catch(e){return ''}}

  async function load(){
    var box=g('tpa-body');box.innerHTML='<div style="text-align:center;padding:24px;color:#5e7282">⏳ بنحمل…</div>';
    try{
      var db=D();
      var cs=await db.collection('poll_candidates').where('poll','==',VOL).get();
      var vols=cs.docs.map(function(d){var x=d.data();x.id=d.id;return x});
      await Promise.all(vols.map(async function(c){
        try{var n=await db.collection('poll_counts').doc(c.id).get();c.n=n.exists?(n.data().n||0):0}catch(e){c.n=0}
        if(c.vid){try{var p=await db.collection('contacts_priv').doc('volunteers').collection('docs').doc(c.vid).get();if(p.exists){c.phone=p.data().phone||'';c.email=p.data().email||''}}catch(e){}}
      }));
      S.vols=vols;
      try{var pc=await db.collection('poll_config').doc(PER).get();S.pcfg=pc.exists?pc.data():null}catch(e){S.pcfg=null}
      var ns=await db.collection('poll_nominations').where('poll','==',PER).get();S.noms=ns.docs.map(function(d){return d.data()});
      var ps=await db.collection('poll_candidates').where('poll','==',PER).get();
      S.cands=ps.docs.map(function(d){var x=d.data();x.id=d.id;return x});
      await Promise.all(S.cands.map(async function(c){try{var n=await db.collection('poll_counts').doc(c.id).get();c.n=n.exists?(n.data().n||0):0}catch(e){c.n=0}}));
      S.loaded=true;render();
    }catch(e){box.innerHTML='<div style="color:#b42318;padding:16px">❌ '+esc(e.message)+'</div>'}
  }

  function head(){
    var vt=S.vols.reduce(function(a,c){return a+(c.n||0)},0), pt=S.cands.reduce(function(a,c){return a+(c.n||0)},0);
    var tab=function(k,t){return '<button data-v="'+k+'" style="flex:1;padding:10px;border-radius:10px;border:1px solid #1a3a6e;font-family:Cairo,sans-serif;font-weight:800;'+(S.view===k?'background:#1a3a6e;color:#fff':'background:#fff;color:#1a3a6e')+'">'+t+'</button>'};
    return '<div style="display:flex;gap:8px;margin:10px 0">'+tab('vol','🏆 أفضل متطوع ('+S.vols.length+')')+tab('per','🌟 أفضل شخصية')+'</div>'+
      '<div style="display:flex;gap:8px;font-size:12px;color:#1a3a6e;margin-bottom:8px;flex-wrap:wrap">'+
      (S.view==='vol'?'<span>👥 '+S.vols.length+' مشترك</span><span>🗳️ '+vt+' صوت</span>':'<span>📝 '+S.noms.length+' ترشيح</span><span>✅ '+S.cands.filter(function(c){return c.active!==false}).length+' في القايمة</span><span>🗳️ '+pt+' صوت</span>')+
      '<button id="tpa-re" style="margin-inline-start:auto;border:0;background:none;color:#0094cc;font-weight:800;font-family:Cairo,sans-serif">🔄 تحديث</button></div>';
  }
  function render(){
    var box=g('tpa-body');if(!box)return;
    var h=head();
    if(S.view==='vol'){
      var sentMap=sent();
      var L=S.vols.filter(function(c){var q=S.q.trim();return !q||(c.name+' '+(c.gov||'')+' '+(c.org||'')+' '+(c.phone||'')).indexOf(q)>=0});
      L.sort(S.sort==='votes'?function(a,b){return (b.n||0)-(a.n||0)}:function(a,b){return ((b.createdAt&&b.createdAt.toMillis&&b.createdAt.toMillis())||0)-((a.createdAt&&a.createdAt.toMillis&&a.createdAt.toMillis())||0)});
      h+='<div style="display:flex;gap:6px;margin-bottom:8px"><a href="'+FB+'vote.html?p='+VOL+'&admin" target="_blank" style="flex:1;text-align:center;padding:9px;border-radius:10px;background:#f6a609;color:#3b2600;font-weight:800;text-decoration:none;font-size:12.5px">⚙️ إعدادات المسابقة</a>'+
        '<button data-copy="'+esc(GH+'volunteer.html')+'" style="flex:1;padding:9px;border-radius:10px;border:1px solid #1a3a6e;background:#fff;color:#1a3a6e;font-weight:800;font-family:Cairo,sans-serif;font-size:12.5px">🔗 لينك المسابقة</button></div>'+
        shareRow(GH+'volunteer.html',VOL_TXT)+
        '<details style="background:#f4f8fc;border:1px solid #dbe6f1;border-radius:10px;padding:8px 10px;margin-bottom:8px"><summary style="font-weight:800;color:#1a3a6e;font-size:12.5px;cursor:pointer">✏️ نص رسالة الواتساب</summary>'+
        '<p style="font-size:11px;color:#5e7282;margin:6px 0">استخدم {الاسم} و{اللينك} و{الشهادة} وهيتبدلوا لكل متطوع.</p><textarea id="tpa-msg" style="width:100%;min-height:150px;font-family:Cairo,sans-serif;font-size:12.5px;border:1px solid #cdd8e4;border-radius:8px;padding:8px;box-sizing:border-box">'+esc(ls(MSG_KEY)||DEF_MSG)+'</textarea>'+
        '<div style="display:flex;gap:6px"><button id="tpa-msave" style="flex:1;padding:8px;border:0;border-radius:8px;background:#1a3a6e;color:#fff;font-family:Cairo,sans-serif;font-weight:800">حفظ النص</button><button id="tpa-mdef" style="padding:8px;border:1px solid #1a3a6e;border-radius:8px;background:#fff;color:#1a3a6e;font-family:Cairo,sans-serif">الأصلي</button></div></details>'+
        '<div style="display:flex;gap:6px;margin-bottom:8px"><input id="tpa-q" placeholder="🔎 اسم أو محافظة أو جمعية أو موبايل" value="'+esc(S.q)+'" style="flex:1;min-width:0;padding:9px;border:1px solid #cdd8e4;border-radius:10px;font-family:Cairo,sans-serif">'+
        '<select id="tpa-sort" style="padding:9px;border:1px solid #cdd8e4;border-radius:10px;font-family:Cairo,sans-serif"><option value="votes"'+(S.sort==='votes'?' selected':'')+'>الأعلى أصوات</option><option value="new"'+(S.sort==='new'?' selected':'')+'>الأحدث</option></select></div>';
      if(!L.length)h+='<div style="text-align:center;color:#5e7282;padding:18px">مفيش مشتركين.</div>';
      h+=L.map(function(c,i){var wa=waNum(c.phone), was=sentMap[c.id];
        return '<div style="background:#fff;border:1px solid #e3eaf2;border-radius:12px;padding:10px;margin-bottom:8px'+(c.active===false?';opacity:.55':'')+'">'+
          '<div style="display:flex;gap:10px;align-items:center">'+(S.sort==='votes'?'<b style="color:#f6a609;width:18px;text-align:center">'+(i+1)+'</b>':'')+avatar(c)+
          '<div style="flex:1;min-width:0"><div style="font-weight:800;color:#1a3a6e">'+esc(c.name)+(c.active===false?' <span style="color:#b42318;font-size:11px">(مخفي)</span>':'')+'</div>'+
          '<div style="font-size:11.5px;color:#5e7282">📍 '+esc(c.gov||'')+(c.org?' • '+esc(c.org):'')+'</div>'+
          '<div style="font-size:11.5px;color:#5e7282" dir="ltr">'+esc(c.phone||'—')+(c.createdAt?' • '+esc(fmt(c.createdAt)):'')+'</div></div>'+
          '<div style="text-align:center"><div style="font-weight:900;font-size:17px;color:#1a3a6e">'+(c.n||0)+'</div><div style="font-size:10px;color:#5e7282">صوت</div></div></div>'+
          '<div style="display:flex;gap:6px;margin-top:8px">'+
          (wa?'<button data-wa="'+esc(c.id)+'" style="flex:1.4;padding:8px;border:0;border-radius:9px;background:'+(was?'#7fc8a0':'#00a35a')+';color:#fff;font-family:Cairo,sans-serif;font-weight:800;font-size:12.5px">'+(was?'✓ اتبعت، ابعت تاني':'💬 ابعتله لينكه واتساب')+'</button>':'<span style="flex:1.4;font-size:11.5px;color:#b42318;align-self:center">مفيش موبايل</span>')+
          '<button data-cp="'+esc(c.id)+'" style="flex:1;padding:8px;border:1px solid #1a3a6e;border-radius:9px;background:#fff;color:#1a3a6e;font-family:Cairo,sans-serif;font-weight:800;font-size:12px">📋 نسخ الرسالة</button>'+
          '<a href="'+esc(cert(c.id))+'" target="_blank" style="padding:8px 10px;border:1px solid #e3eaf2;border-radius:9px;text-decoration:none">🎓</a></div></div>'}).join('');
    } else {
      var G={};S.noms.forEach(function(x){var k=norm(x.name);(G[k]=G[k]||{name:x.name,fields:{},items:[]}).items.push(x);G[k].fields[x.field]=1});
      var arr=Object.keys(G).map(function(k){return G[k]}).sort(function(a,b){return b.items.length-a.items.length});
      var inList={};S.cands.forEach(function(c){inList[norm(c.name)]=1});
      var C=S.cands.slice().sort(function(a,b){return (b.n||0)-(a.n||0)});
      var pc=S.pcfg, now=Date.now(), st;
      if(!pc) st='<div style="background:#fdecea;color:#b42318;border-radius:10px;padding:10px;font-weight:800;font-size:12.5px;margin-bottom:8px">⏸ الاستفتاء لسه ما بدأش، والترشيح مقفول.</div><button id="tpa-start" style="width:100%;padding:11px;border:0;border-radius:10px;background:#00a35a;color:#fff;font-family:Cairo,sans-serif;font-weight:900;font-size:14px;margin-bottom:10px">▶️ ابدأ الاستفتاء دلوقتي</button>';
      else{var ph=now<pc.nomOpen.toMillis()?'⏳ لسه ما بدأش':now<=pc.nomClose.toMillis()?'📝 الترشيح مفتوح':now<pc.voteOpen.toMillis()?'⏸ الترشيح قفل، والتصويت لسه ما بدأش':now<=pc.voteClose.toMillis()?'🗳️ التصويت مفتوح':'🏁 الاستفتاء خلص';
        st='<div style="background:#e6f6ed;color:#00703a;border-radius:10px;padding:10px;font-size:12.5px;margin-bottom:8px"><b>'+ph+'</b><br>📝 الترشيح: لحد '+esc(fmt(pc.nomClose))+'<br>🗳️ التصويت: من '+esc(fmt(pc.voteOpen))+' لحد '+esc(fmt(pc.voteClose))+'</div>'}
      h+=st+shareRow(GH+'vote.html',PER_TXT);
      h+='<div style="display:flex;gap:6px;margin-bottom:10px"><a href="'+FB+'vote.html?admin\" target="_blank" style="flex:1;text-align:center;padding:9px;border-radius:10px;background:#f6a609;color:#3b2600;font-weight:800;text-decoration:none;font-size:12.5px">⚙️ الإعدادات والقايمة النهائية</a>'+
        '<button data-copy="'+esc(GH+'vote.html')+'" style="flex:1;padding:9px;border-radius:10px;border:1px solid #1a3a6e;background:#fff;color:#1a3a6e;font-weight:800;font-family:Cairo,sans-serif;font-size:12.5px">🔗 لينك الترشيح والتصويت</button></div>';
      h+='<div style="font-weight:800;color:#1a3a6e;margin:6px 0">✅ القايمة النهائية</div>'+(C.length?C.map(function(c,i){return '<div style="display:flex;gap:8px;align-items:center;background:#fff;border:1px solid #e3eaf2;border-radius:10px;padding:8px 10px;margin-bottom:6px'+(c.active===false?';opacity:.5':'')+'"><b style="color:#f6a609;width:18px">'+(i+1)+'</b><div style="flex:1"><div style="font-weight:800;color:#1a3a6e">'+esc(c.name)+'</div><div style="font-size:11.5px;color:#5e7282">'+esc(c.field||'')+'</div></div><b style="color:#1a3a6e">'+(c.n||0)+'</b></div>'}).join(''):'<div style="font-size:12px;color:#5e7282;margin-bottom:8px">لسه مفيش أسماء في القايمة. بتضيفهم من «الإعدادات والقايمة النهائية» بعد ما الترشيح يقفل.</div>');
      h+='<div style="font-weight:800;color:#1a3a6e;margin:12px 0 6px">📝 الترشيحات ('+S.noms.length+' ترشيح لـ '+arr.length+' شخصية)</div>'+(arr.length?arr.map(function(gp){return '<div style="background:#fff;border:1px solid #e3eaf2;border-radius:10px;padding:8px 10px;margin-bottom:6px"><div style="display:flex;gap:8px;align-items:center"><div style="flex:1"><div style="font-weight:800;color:#1a3a6e">'+esc(gp.name)+(inList[norm(gp.name)]?' <span style="color:#00703a;font-size:11px">✅ في القايمة</span>':'')+'</div><div style="font-size:11.5px;color:#5e7282">'+esc(Object.keys(gp.fields).join(' / '))+'</div></div><b style="color:#1a3a6e">'+gp.items.length+'</b></div>'+
        '<details style="font-size:12px;margin-top:4px"><summary style="color:#0094cc;cursor:pointer">ليه رشحوه؟</summary>'+gp.items.map(function(x){return '<div style="border-top:1px dashed #e3eaf2;padding:4px 0;color:#16263f">'+esc(x.impact)+'</div>'}).join('')+'</details></div>'}).join(''):'<div style="font-size:12px;color:#5e7282">لسه مفيش ترشيحات.</div>');
    }
    box.innerHTML=h;bind();
  }
  function bind(){
    var box=g('tpa-body');
    box.querySelectorAll('[data-v]').forEach(function(b){b.onclick=function(){S.view=b.dataset.v;render()}});
    var re=g('tpa-re');if(re)re.onclick=load;
    var sp=g('tpa-start');if(sp)sp.onclick=startPerson;
    var q=g('tpa-q');if(q)q.oninput=function(){S.q=q.value;var p=q.selectionStart;render();var n=g('tpa-q');if(n){n.focus();try{n.setSelectionRange(p,p)}catch(e){}}};
    var so=g('tpa-sort');if(so)so.onchange=function(){S.sort=so.value;render()};
    var ms=g('tpa-msave');if(ms)ms.onclick=function(){ls(MSG_KEY,g('tpa-msg').value);T('✅ اتحفظ نص الرسالة')};
    var md=g('tpa-mdef');if(md)md.onclick=function(){ls(MSG_KEY,DEF_MSG);g('tpa-msg').value=DEF_MSG;T('رجع النص الأصلي')};
    box.querySelectorAll('[data-wa]').forEach(function(b){b.onclick=function(){var c=S.vols.find(function(x){return x.id===b.dataset.wa});if(!c)return;
      window.open('https://wa.me/'+waNum(c.phone)+'?text='+encodeURIComponent(msgFor(c)),'_blank');markSent(c.id);setTimeout(render,400)}});
    box.querySelectorAll('[data-cp]').forEach(function(b){b.onclick=async function(){var c=S.vols.find(function(x){return x.id===b.dataset.cp});if(!c)return;
      try{await navigator.clipboard.writeText(msgFor(c));T('📋 اتنسخت رسالة '+c.name)}catch(e){prompt('انسخ:',msgFor(c))}}});
    box.querySelectorAll('[data-copy]').forEach(function(b){b.onclick=async function(){try{await navigator.clipboard.writeText(b.dataset.copy);T('🔗 اتنسخ اللينك')}catch(e){prompt('انسخ:',b.dataset.copy)}}});
  }

  // ---------- ربط التبويب في لوحة الأدمن (نفس طريقة تبويب حسابات المنصة) ----------
  function mount(){var bar=document.querySelector('.adm-tab[onclick*="\'settings\'"]');var list=g('adm-list');
    if(!bar||!list)return false;if(document.querySelector('.adm-tab[data-tpa]'))return true;
    var t=document.createElement('div');t.className='adm-tab';t.setAttribute('data-tpa','1');t.style.cssText='background:#fff7e6;color:#7a4b00;border-color:#f6a609';t.textContent='🏆 الاستفتاءات';
    t.onclick=function(){try{setAdmTab(t,'polls')}catch(e){console.warn(e)}};bar.parentNode.insertBefore(t,bar);
    var box=document.createElement('div');box.id='adm-form-polls';box.style.cssText='display:none;padding:0 16px 100px;font-family:Cairo,sans-serif';
    box.innerHTML='<div style="font-size:13px;font-weight:800;color:#1a3a6e;margin:12px 0 0">🏆 الاستفتاءات والمسابقات</div><div id="tpa-body"></div>';
    list.parentNode.insertBefore(box,list.nextSibling);
    var orig=window.setAdmTab;
    window.setAdmTab=function(el,tab){var b=g('adm-form-polls');
      if(tab==='polls'){try{admTab='polls'}catch(e){}
        document.querySelectorAll('.adm-tab').forEach(function(x){x.classList.remove('on')});el.classList.add('on');
        document.querySelectorAll('[id^="adm-form-"]').forEach(function(x){if(x.id!=='adm-form-polls')x.style.display='none'});
        ['adm-list','tm-list-export'].forEach(function(id){var x=g(id);if(x)x.style.display='none'});
        b.style.display='block';
        if(typeof firebase==='undefined'||!firebase.auth().currentUser){g('tpa-body').innerHTML='<div style="text-align:center;padding:20px;color:#e05050">❌ يجب تسجيل دخول الأدمن أولاً</div>';return}
        if(S.loaded)render();else load();return}
      if(b)b.style.display='none';return orig.apply(this,arguments)};
    for(var k in orig)window.setAdmTab[k]=orig[k];
    return true}
  var tries=0;var iv=setInterval(function(){if(mount()||++tries>40)clearInterval(iv)},500);
})();
