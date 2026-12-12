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
  var OLD_MSG='أهلا {الاسم} 👋\nمبروك اشتراكك في مسابقة أفضل متطوع 2026 من تنمويين مصر 🏆\n\n🔗 ده لينكك الخاص، ابعته لأهلك وأصحابك وزمايلك يصوتولك:\n{اللينك}\n\n🎓 وشهادة المشاركة بتاعتك:\n{الشهادة}\n\nبالتوفيق 💙\nفريق تنمويين مصر';
  var DEF_MSG='أهلا {الاسم} 👋\nمبروك اشتراكك في مسابقة أفضل متطوع 2026 من تنمويين مصر 🏆\n\n🔗 ده لينكك الخاص، ابعته لأهلك وأصحابك وزمايلك يصوتولك:\n{اللينك}\n\n🎓 وشهادة المشاركة بتاعتك:\n{الشهادة}\n\n💙 تنمويين مصر مجتمع لكل اللي بيشتغل أو بيتطوع في التنمية في مصر، وتقدر تستفيد منه بـ:\n• ملفك كمتطوع بيفضل على التطبيق، والجهات اللي بتدور على متطوعين تقدر توصلك\n• فرص تطوع في محافظتك\n• وظائف ومناقصات القطاع أول بأول\n• تدريبات مجانية بشهادة\n\n📲 حمّل التطبيق:\nhttps://play.google.com/store/apps/details?id=co.median.android.xlpkzqd&referrer=utm_source%3Dvote2026%26utm_medium%3Dwa_admin\n\n👥 جروب الفيسبوك:\nhttps://www.facebook.com/share/g/19yhbqLJUU/\n\n💬 جروب الواتساب:\nhttps://chat.whatsapp.com/JfQsPFpTH66F587WHPkcXh\n\nبالتوفيق 💙\nفريق تنمويين مصر';
  function curMsg(){var m=ls(MSG_KEY);return (!m||m===OLD_MSG)?DEF_MSG:m}
  var g=function(id){return document.getElementById(id)};
  var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
  var T=function(m){try{toast(m)}catch(e){alert(m)}};
  var D=function(){return firebase.firestore()};
  var S={vols:[],noms:[],cands:[],emails:{},view:'vol',sort:'votes',q:'',loaded:false};
  function PA(data){return firebase.app().functions('europe-west1').httpsCallable('pollAdmin')(data).then(function(r){return r.data})}
  // نص بكل الترشيحات متجمعة بالشخصية (عدد الترشيحات، المجال، الوظيفة والجهة والمحافظة، وأسباب الترشيح) — من غير إيميلات المرشِّحين
  function nomsText(arr){return arr.map(function(gp,i){var it=gp.items,f=function(k){var o={};it.forEach(function(x){if(x[k])o[x[k]]=1});return Object.keys(o).join(' / ')};
    var mt=[f('job'),f('org'),f('gov')].filter(Boolean).join(' • ');
    return (i+1)+'. '+gp.name+' — '+it.length+' ترشيح'+(f('field')?'\nالمجال: '+f('field'):'')+(mt?'\n'+mt:'')+'\nأسباب الترشيح:\n'+it.map(function(x){return '- '+String(x.impact||'').replace(/\s+/g,' ').trim()}).join('\n')}).join('\n\n')}
  function fnErr(e){var c=String(e&&e.code||''),m=String(e&&e.message||e);return /not-found|internal|unavailable/i.test(c)&&!/مش موجود/.test(m)?'محتاجة deploy للـ function pollAdmin الأول':m}
  function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}}
  function sent(){try{return JSON.parse(ls(SENT_KEY)||'{}')}catch(e){return {}}}
  function markSent(id){var s=sent();s[id]=Date.now();ls(SENT_KEY,JSON.stringify(s))}
  function waNum(p){var s=String(p||'').replace(/[٠-٩]/g,function(c){return String(c.charCodeAt(0)-0x0660)}).replace(/\D/g,'');
    if(s.indexOf('0020')===0)s=s.slice(4);if(s.indexOf('20')===0&&s.length===12)return s;if(s.length===11&&s[0]==='0')return '2'+s;if(s.length===10&&s[0]==='1')return '20'+s;return s}
  function norm(s){return String(s||'').replace(/^(د|أ|ا|م|ا\.د|أ\.د)\s*[./]\s*/,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[ً-ْـ]/g,'').replace(/\s+/g,'').toLowerCase()}
  function link(id){return GH+'volunteer.html?c='+encodeURIComponent(id)}
  function cert(id){return FB+'vcert.html?p='+VOL+'&id='+encodeURIComponent(id)}
  function msgFor(c){var m=curMsg();return m.split('{الاسم}').join(String(c.name||'').split(' ')[0]).split('{اللينك}').join(link(c.id)).split('{الشهادة}').join(cert(c.id))}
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
  var GOVS=['القاهرة','الإسكندرية','الجيزة','القليوبية','الشرقية','الدقهلية','البحيرة','الغربية','المنوفية','كفر الشيخ','دمياط','بورسعيد','الإسماعيلية','السويس','شمال سيناء','جنوب سيناء','الفيوم','بني سويف','المنيا','أسيوط','سوهاج','قنا','الأقصر','أسوان','البحر الأحمر','الوادي الجديد','مطروح'];
  function egMobile(v){var s=String(v||'').replace(/[٠-٩]/g,function(c){return String(c.charCodeAt(0)-0x0660)}).replace(/\D/g,'');
    if(s.indexOf('0020')===0)s=s.slice(4);else if(s.indexOf('20')===0&&s.length===12)s=s.slice(2);if(s.length===10&&s[0]==='1')s='0'+s;return /^01[0125]\d{8}$/.test(s)?s:''}
  function pnorm(s){return String(s||'').replace(/^(د|أ|ا|م|ا\.د|أ\.د)\s*[./]\s*/,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[ً-ْـ]/g,'').replace(/\s+/g,' ').trim().toLowerCase()}
  // تعديل بيانات متطوع: بيتطبق على صفحة المسابقة ودليل المتطوعين مع بعض
  function editVol(id){
    var c=S.vols.find(function(x){return x.id===id});if(!c)return;
    var inp='width:100%;box-sizing:border-box;padding:9px;border:1px solid #cdd8e4;border-radius:9px;font-family:Cairo,sans-serif;font-size:14px';
    var d=document.createElement('div');d.style.cssText='position:fixed;inset:0;background:rgba(10,25,50,.55);z-index:2147483000;display:flex;align-items:flex-end;justify-content:center;font-family:Cairo,sans-serif';
    d.innerHTML='<div style="background:#fff;width:100%;max-width:520px;border-radius:18px 18px 0 0;padding:16px 16px 22px;max-height:90vh;overflow:auto">'+
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><b style="flex:1;color:#1a3a6e;font-size:15px">✏️ تعديل بيانات المتطوع</b><button data-x="1" style="border:0;background:none;font-size:18px">✕</button></div>'+
      '<label style="font-size:12.5px;font-weight:700">الاسم</label><input id="ev-n" maxlength="80" style="'+inp+'" value="'+esc(c.name||'')+'">'+
      '<label style="font-size:12.5px;font-weight:700;display:block;margin-top:8px">المحافظة</label><select id="ev-g" style="'+inp+'">'+GOVS.map(function(gv){return '<option'+(gv===c.gov?' selected':'')+'>'+gv+'</option>'}).join('')+(c.gov&&GOVS.indexOf(c.gov)<0?'<option selected>'+esc(c.gov)+'</option>':'')+'</select>'+
      '<label style="font-size:12.5px;font-weight:700;display:block;margin-top:8px">الجمعية (اختياري)</label><input id="ev-o" maxlength="120" style="'+inp+'" value="'+esc(c.org||'')+'">'+
      '<label style="font-size:12.5px;font-weight:700;display:block;margin-top:8px">الموبايل</label><input id="ev-p" type="tel" dir="ltr" maxlength="16" style="'+inp+'" value="'+esc(c.phone||'')+'">'+
      '<div id="ev-m" style="font-size:12.5px;margin-top:8px"></div>'+
      '<button id="ev-s" style="width:100%;margin-top:10px;padding:11px;border:0;border-radius:10px;background:#1a3a6e;color:#fff;font-family:Cairo,sans-serif;font-weight:800;font-size:14px">💾 حفظ التعديل</button>'+
      '<p style="font-size:11px;color:#5e7282;margin:8px 0 0">الأصوات مش بتتأثر بالتعديل.</p></div>';
    document.body.appendChild(d);
    d.onclick=function(e){if(e.target===d||e.target.closest('[data-x]'))d.remove()};
    d.querySelector('#ev-s').onclick=async function(){
      var m=d.querySelector('#ev-m'),name=d.querySelector('#ev-n').value.trim().replace(/\s+/g,' '),gov=d.querySelector('#ev-g').value,org=d.querySelector('#ev-o').value.trim(),praw=d.querySelector('#ev-p').value.trim();
      if(name.length<2){m.innerHTML='<span style="color:#b42318">اكتب الاسم.</span>';return}
      var phone=praw?egMobile(praw):'';
      if(praw&&!phone){m.innerHTML='<span style="color:#b42318">الموبايل لازم 11 رقم ويبدأ بـ 010 أو 011 أو 012 أو 015.</span>';return}
      this.disabled=true;m.textContent='⏳ بنحفظ…';
      try{
        var db=D(),b=db.batch();
        b.update(db.collection('poll_candidates').doc(c.id),{name:name,gov:gov,field:gov,org:org,pn:VOL+'|'+pnorm(name)});
        if(c.vid){
          b.update(db.collection('volunteers').doc(c.vid),{name:name,gov:gov,org:org});
          if(phone&&phone!==c.phone)b.set(db.collection('contacts_priv').doc('volunteers').collection('docs').doc(c.vid),{phone:phone,phoneNorm:phone},{merge:true});
        }
        await b.commit();
        c.name=name;c.gov=gov;c.field=gov;c.org=org;if(phone)c.phone=phone;
        d.remove();T('✅ اتعدلت بيانات '+name);render();
      }catch(e){this.disabled=false;m.innerHTML='<span style="color:#b42318">❌ '+esc(e.message)+'</span>'}
    };
  }
  function avatar(c){if(c.photo&&/^data:image\/jpeg;base64,/.test(c.photo))return '<img src="'+c.photo+'" style="width:44px;height:44px;border-radius:50%;object-fit:cover;flex:none">';
    return '<span style="width:44px;height:44px;border-radius:50%;background:#e6f2fb;color:#1a3a6e;display:flex;align-items:center;justify-content:center;font-weight:900;flex:none">'+esc(String(c.name||'؟').trim().charAt(0))+'</span>'}
  function fmt(t){try{return t.toDate().toLocaleString('ar-EG',{timeZone:'Africa/Cairo',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}catch(e){return ''}}

  async function loadEmails(){
    var need=S.noms.map(function(x){return x.uid}).filter(function(u){return u&&!S.emails[u]});
    if(!need.length)return;
    try{var r=await PA({action:'emails',uids:need});S.emailErr='';Object.assign(S.emails,r.map||{});if(S.view==='per')render()}catch(e){S.emailErr=fnErr(e);if(S.view==='per')render()}
  }
  function sheet(title,body){
    var d=document.createElement('div');d.style.cssText='position:fixed;inset:0;background:rgba(10,25,50,.55);z-index:2147483000;display:flex;align-items:flex-end;justify-content:center;font-family:Cairo,sans-serif';
    d.innerHTML='<div style="background:#fff;width:100%;max-width:520px;border-radius:18px 18px 0 0;padding:16px 16px 22px;max-height:90vh;overflow:auto"><div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><b style="flex:1;color:#1a3a6e;font-size:15px">'+title+'</b><button data-x="1" style="border:0;background:none;font-size:18px">✕</button></div>'+body+'</div>';
    document.body.appendChild(d);d.onclick=function(e){if(e.target===d||e.target.closest('[data-x]'))d.remove()};return d}
  var INP='width:100%;box-sizing:border-box;padding:9px;border:1px solid #cdd8e4;border-radius:9px;font-family:Cairo,sans-serif;font-size:14px';
  var LBL='font-size:12.5px;font-weight:700;display:block;margin-top:8px';
  var BTN='width:100%;margin-top:12px;padding:11px;border:0;border-radius:10px;color:#fff;font-family:Cairo,sans-serif;font-weight:800;font-size:14px';
  function delCand(poll,id){
    var isVol=poll===VOL,c=(isVol?S.vols:S.cands).find(function(x){return x.id===id});if(!c)return;
    var d=sheet('🗑️ حذف '+esc(c.name),
      '<p style="font-size:13px;margin:4px 0">هيتشال من '+(isVol?'المسابقة':'القايمة النهائية')+'، ومعاه أصواته (<b>'+(c.n||0)+'</b> صوت). واللي صوتوله هيقدروا يصوتوا لحد تاني.</p>'+
      (isVol&&c.vid?'<label style="display:flex;gap:8px;align-items:flex-start;font-size:13px;margin-top:8px"><input id="dc-v" type="checkbox" style="flex:none!important;width:20px!important;height:20px!important;margin-top:2px"> احذفه كمان من دليل المتطوعين في التطبيق (ملفه وبياناته)</label>':'')+
      '<p style="font-size:12px;color:#b42318;margin:8px 0 0">⚠️ الحذف نهائي ومفيش رجوع فيه.</p><div id="dc-m" style="font-size:12.5px;margin-top:6px"></div>'+
      '<button id="dc-s" style="'+BTN+';background:#b42318">🗑️ احذف نهائي</button>');
    d.querySelector('#dc-s').onclick=async function(){
      var m=d.querySelector('#dc-m'),av=!!(d.querySelector('#dc-v')&&d.querySelector('#dc-v').checked);
      this.disabled=true;m.textContent='⏳ بنحذف…';
      try{var r=await PA({action:'delCand',poll:poll,cid:id,alsoVolunteer:av});
        if(isVol)S.vols=S.vols.filter(function(x){return x.id!==id});else S.cands=S.cands.filter(function(x){return x.id!==id});
        d.remove();T('✅ اتحذف '+c.name+(r.votes?' و'+r.votes+' صوت':'')+(r.volDeleted?' ومن دليل المتطوعين':''));render();
      }catch(e){this.disabled=false;m.innerHTML='<span style="color:#b42318">❌ '+esc(fnErr(e))+'</span>'}
    };
  }
  function editNom(id){
    var x=S.noms.find(function(n){return n.id===id});if(!x)return;
    var em=S.emails[x.uid];
    var d=sheet('✏️ تعديل الترشيح',
      (em&&em.email?'<div style="font-size:12px;color:#0b6e99" dir="ltr">✉️ '+esc(em.email)+'</div>':'')+
      '<label style="'+LBL+'">اسم الشخصية</label><input id="en-n" maxlength="80" style="'+INP+'" value="'+esc(x.name||'')+'">'+
      '<label style="'+LBL+'">المجال</label><input id="en-f" maxlength="60" style="'+INP+'" value="'+esc(x.field||'')+'">'+
      '<label style="'+LBL+'">الوظيفة (اختياري)</label><input id="en-j" maxlength="100" style="'+INP+'" value="'+esc(x.job||'')+'">'+
      '<label style="'+LBL+'">الجهة (اختياري)</label><input id="en-o" maxlength="150" style="'+INP+'" value="'+esc(x.org||'')+'">'+
      '<label style="'+LBL+'">المحافظة (اختياري)</label><select id="en-g" style="'+INP+'"><option value="">—</option>'+GOVS.map(function(gv){return '<option'+(gv===x.gov?' selected':'')+'>'+gv+'</option>'}).join('')+(x.gov&&GOVS.indexOf(x.gov)<0?'<option selected>'+esc(x.gov)+'</option>':'')+'</select>'+
      '<label style="'+LBL+'">الأثر</label><textarea id="en-i" maxlength="600" style="'+INP+';min-height:90px">'+esc(x.impact||'')+'</textarea>'+
      '<div id="en-m" style="font-size:12.5px;margin-top:6px"></div>'+
      '<button id="en-s" style="'+BTN+';background:#1a3a6e">💾 حفظ التعديل</button>'+
      '<button id="en-d" style="'+BTN+';background:#fff;color:#b42318;border:1px solid #b42318">🗑️ حذف الترشيح</button>');
    var v=function(k){return d.querySelector('#en-'+k).value.trim()};
    d.querySelector('#en-s').onclick=async function(){
      var m=d.querySelector('#en-m'),up={action:'editNom',id:id,name:v('n').replace(/\s+/g,' '),field:v('f'),job:v('j'),org:v('o'),gov:v('g'),impact:v('i')};
      if(up.name.length<2||up.impact.length<2){m.innerHTML='<span style="color:#b42318">الاسم والأثر مطلوبين.</span>';return}
      this.disabled=true;m.textContent='⏳ بنحفظ…';
      try{await PA(up);['name','field','job','org','gov','impact'].forEach(function(k){if(up[k])x[k]=up[k];else delete x[k]});d.remove();T('✅ اتعدل الترشيح');render()}
      catch(e){this.disabled=false;m.innerHTML='<span style="color:#b42318">❌ '+esc(fnErr(e))+'</span>'}
    };
    d.querySelector('#en-d').onclick=async function(){
      if(!confirm('تحذف ترشيح «'+x.name+'» نهائي؟'))return;
      var m=d.querySelector('#en-m');this.disabled=true;m.textContent='⏳ بنحذف…';
      try{await PA({action:'delNom',id:id});S.noms=S.noms.filter(function(n){return n.id!==id});d.remove();T('✅ اتحذف الترشيح');render()}
      catch(e){this.disabled=false;m.innerHTML='<span style="color:#b42318">❌ '+esc(fnErr(e))+'</span>'}
    };
  }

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
      var ns=await db.collection('poll_nominations').where('poll','==',PER).get();S.noms=ns.docs.map(function(d){var x=d.data();x.id=d.id;return x});
      loadEmails();
      var ps=await db.collection('poll_candidates').where('poll','==',PER).get();
      S.cands=ps.docs.map(function(d){var x=d.data();x.id=d.id;return x});
      await Promise.all(S.cands.map(async function(c){try{var n=await db.collection('poll_counts').doc(c.id).get();c.n=n.exists?(n.data().n||0):0}catch(e){c.n=0}}));
      S.loaded=true;render();
    }catch(e){box.innerHTML='<div style="color:#b42318;padding:16px">❌ '+esc(e.message)+'</div>'}
  }

  function head(){
    var vt=S.vols.reduce(function(a,c){return a+(c.n||0)},0), pt=S.cands.reduce(function(a,c){return a+(c.n||0)},0);
    var tab=function(k,t){return '<button data-v="'+k+'" style="flex:1;padding:10px;border-radius:10px;border:1px solid #1a3a6e;font-family:Cairo,sans-serif;font-weight:800;'+(S.view===k?'background:#1a3a6e;color:#fff':'background:#fff;color:#1a3a6e')+'">'+t+'</button>'};
    return '<div style="display:flex;gap:8px;margin:10px 0">'+tab('vol','🏆 أفضل متطوع ('+S.vols.length+')')+tab('per','🌟 أفضل شخصية')+tab('assoc','🏢 أفضل جمعية')+'</div>'+
      '<div style="display:flex;gap:8px;font-size:12px;color:#1a3a6e;margin-bottom:8px;flex-wrap:wrap">'+
      (S.view==='assoc'?'':S.view==='vol'?'<span>👥 '+S.vols.length+' مشترك</span><span>🗳️ '+vt+' صوت</span>':'<span>📝 '+S.noms.length+' ترشيح</span><span>✅ '+S.cands.filter(function(c){return c.active!==false}).length+' في القايمة</span><span>🗳️ '+pt+' صوت</span>')+
      '<button id="tpa-re" style="margin-inline-start:auto;border:0;background:none;color:#0094cc;font-weight:800;font-family:Cairo,sans-serif">🔄 تحديث</button></div>';
  }
  function volList(){
      var h='';
      var sentMap=sent();
      var L=S.vols.filter(function(c){var q=S.q.trim();return !q||(c.name+' '+(c.gov||'')+' '+(c.org||'')+' '+(c.phone||'')+' '+(c.email||'')).indexOf(q)>=0});
      L.sort(S.sort==='votes'?function(a,b){return (b.n||0)-(a.n||0)}:function(a,b){return ((b.createdAt&&b.createdAt.toMillis&&b.createdAt.toMillis())||0)-((a.createdAt&&a.createdAt.toMillis&&a.createdAt.toMillis())||0)});
      if(!L.length)h+='<div style="text-align:center;color:#5e7282;padding:18px">مفيش مشتركين.</div>';
      h+=L.map(function(c,i){var wa=waNum(c.phone), was=sentMap[c.id];
        return '<div style="background:#fff;border:1px solid #e3eaf2;border-radius:12px;padding:10px;margin-bottom:8px'+(c.active===false?';opacity:.55':'')+'">'+
          '<div style="display:flex;gap:10px;align-items:center">'+(S.sort==='votes'?'<b style="color:#f6a609;width:18px;text-align:center">'+(i+1)+'</b>':'')+avatar(c)+
          '<div style="flex:1;min-width:0"><div style="font-weight:800;color:#1a3a6e">'+esc(c.name)+(c.active===false?' <span style="color:#b42318;font-size:11px">(مخفي)</span>':'')+'</div>'+
          '<div style="font-size:11.5px;color:#5e7282">📍 '+esc(c.gov||'')+(c.org?' • '+esc(c.org):'')+'</div>'+
          '<div style="font-size:11.5px;color:#5e7282" dir="ltr">'+esc(c.phone||'—')+(c.createdAt?' • '+esc(fmt(c.createdAt)):'')+'</div>'+(c.email?'<div style="font-size:11.5px;color:#5e7282;word-break:break-all" dir="ltr">✉️ '+esc(c.email)+'</div>':'')+'</div>'+
          '<div style="text-align:center"><div style="font-weight:900;font-size:17px;color:#1a3a6e">'+(c.n||0)+'</div><div style="font-size:10px;color:#5e7282">صوت</div></div></div>'+
          '<div style="display:flex;gap:6px;margin-top:8px">'+
          (wa?'<button data-wa="'+esc(c.id)+'" style="flex:1.4;padding:8px;border:0;border-radius:9px;background:'+(was?'#7fc8a0':'#00a35a')+';color:#fff;font-family:Cairo,sans-serif;font-weight:800;font-size:12.5px">'+(was?'✓ اتبعت، ابعت تاني':'💬 ابعتله لينكه واتساب')+'</button>':'<span style="flex:1.4;font-size:11.5px;color:#b42318;align-self:center">مفيش موبايل</span>')+
          '<button data-cp="'+esc(c.id)+'" style="flex:1;padding:8px;border:1px solid #1a3a6e;border-radius:9px;background:#fff;color:#1a3a6e;font-family:Cairo,sans-serif;font-weight:800;font-size:12px">📋 نسخ الرسالة</button>'+
          '<button data-ed="'+esc(c.id)+'" style="padding:8px 10px;border:1px solid #e3eaf2;border-radius:9px;background:#fff">✏️</button>'+
          '<a href="'+esc(cert(c.id))+'" target="_blank" style="padding:8px 10px;border:1px solid #e3eaf2;border-radius:9px;text-decoration:none">🎓</a>'+
          '<button data-dv="'+esc(c.id)+'" style="padding:8px 10px;border:1px solid #f3c7c3;border-radius:9px;background:#fff">🗑️</button></div></div>'}).join('');
      return h;
  }
  function render(){
    var box=g('tpa-body');if(!box)return;
    var h=head();
    if(S.view==='assoc'){h+=aView();box.innerHTML=h;bind();aBind();return}
    if(S.view==='vol'){
      h+='<div style="display:flex;gap:6px;margin-bottom:8px"><a href="'+FB+'vote.html?p='+VOL+'&admin" target="_blank" style="flex:1;text-align:center;padding:9px;border-radius:10px;background:#f6a609;color:#3b2600;font-weight:800;text-decoration:none;font-size:12.5px">⚙️ إعدادات المسابقة</a>'+
        '<button data-copy="'+esc(GH+'volunteer.html')+'" style="flex:1;padding:9px;border-radius:10px;border:1px solid #1a3a6e;background:#fff;color:#1a3a6e;font-weight:800;font-family:Cairo,sans-serif;font-size:12.5px">🔗 لينك المسابقة</button></div>'+
        shareRow(GH+'volunteer.html',VOL_TXT)+
        '<details style="background:#f4f8fc;border:1px solid #dbe6f1;border-radius:10px;padding:8px 10px;margin-bottom:8px"><summary style="font-weight:800;color:#1a3a6e;font-size:12.5px;cursor:pointer">✏️ نص رسالة الواتساب</summary>'+
        '<p style="font-size:11px;color:#5e7282;margin:6px 0">استخدم {الاسم} و{اللينك} و{الشهادة} وهيتبدلوا لكل متطوع.</p><textarea id="tpa-msg" style="width:100%;min-height:150px;font-family:Cairo,sans-serif;font-size:12.5px;border:1px solid #cdd8e4;border-radius:8px;padding:8px;box-sizing:border-box">'+esc(curMsg())+'</textarea>'+
        '<div style="display:flex;gap:6px"><button id="tpa-msave" style="flex:1;padding:8px;border:0;border-radius:8px;background:#1a3a6e;color:#fff;font-family:Cairo,sans-serif;font-weight:800">حفظ النص</button><button id="tpa-mdef" style="padding:8px;border:1px solid #1a3a6e;border-radius:8px;background:#fff;color:#1a3a6e;font-family:Cairo,sans-serif">الأصلي</button></div></details>'+
        '<div style="display:flex;gap:6px;margin-bottom:8px"><input id="tpa-q" placeholder="🔎 اسم أو محافظة أو جمعية أو موبايل أو إيميل" value="'+esc(S.q)+'" style="flex:1;min-width:0;padding:9px;border:1px solid #cdd8e4;border-radius:10px;font-family:Cairo,sans-serif">'+
        '<select id="tpa-sort" style="padding:9px;border:1px solid #cdd8e4;border-radius:10px;font-family:Cairo,sans-serif"><option value="votes"'+(S.sort==='votes'?' selected':'')+'>الأعلى أصوات</option><option value="new"'+(S.sort==='new'?' selected':'')+'>الأحدث</option></select></div>';
      h+='<div id="tpa-vlist">'+volList()+'</div>';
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
      h+='<div style="font-weight:800;color:#1a3a6e;margin:6px 0">✅ القايمة النهائية</div>'+(C.length?C.map(function(c,i){return '<div style="display:flex;gap:8px;align-items:center;background:#fff;border:1px solid #e3eaf2;border-radius:10px;padding:8px 10px;margin-bottom:6px'+(c.active===false?';opacity:.5':'')+'"><b style="color:#f6a609;width:18px">'+(i+1)+'</b><div style="flex:1"><div style="font-weight:800;color:#1a3a6e">'+esc(c.name)+'</div><div style="font-size:11.5px;color:#5e7282">'+esc(c.field||'')+'</div></div><b style="color:#1a3a6e">'+(c.n||0)+'</b><button data-dp="'+esc(c.id)+'" style="padding:6px 8px;border:1px solid #f3c7c3;border-radius:8px;background:#fff">🗑️</button></div>'}).join(''):'<div style="font-size:12px;color:#5e7282;margin-bottom:8px">لسه مفيش أسماء في القايمة. بتضيفهم من «الإعدادات والقايمة النهائية» بعد ما الترشيح يقفل.</div>');
      h+=(S.emailErr?'<div style="background:#fff7e6;color:#7a4b00;border-radius:10px;padding:8px 10px;font-size:12px;margin-top:10px">⚠️ الإيميلات مش ظاهرة: '+esc(S.emailErr)+'</div>':'')+'<div style="font-weight:800;color:#1a3a6e;margin:12px 0 6px">📝 الترشيحات ('+S.noms.length+' ترشيح لـ '+arr.length+' شخصية)</div>'+(arr.length?'<button data-copy="'+esc(nomsText(arr))+'" style="width:100%;padding:9px;border-radius:10px;border:1px solid #1a3a6e;background:#fff;color:#1a3a6e;font-weight:800;font-family:Cairo,sans-serif;font-size:12.5px;margin-bottom:8px">📋 نسخ كل الترشيحات كنص (للبوست أو للمراجعة)</button>':'')+(arr.length?arr.map(function(gp){return '<div style="background:#fff;border:1px solid #e3eaf2;border-radius:10px;padding:8px 10px;margin-bottom:6px"><div style="display:flex;gap:8px;align-items:center"><div style="flex:1"><div style="font-weight:800;color:#1a3a6e">'+esc(gp.name)+(inList[norm(gp.name)]?' <span style="color:#00703a;font-size:11px">✅ في القايمة</span>':'')+'</div><div style="font-size:11.5px;color:#5e7282">'+esc(Object.keys(gp.fields).join(' / '))+'</div></div><b style="color:#1a3a6e">'+gp.items.length+'</b></div>'+
        '<details style="font-size:12px;margin-top:4px"><summary style="color:#0094cc;cursor:pointer">مين رشحه وليه؟ ✏️</summary>'+gp.items.map(function(x){var mt=[x.job,x.org,x.gov].filter(Boolean).join(' • '),em=S.emails[x.uid];return '<div style="border-top:1px dashed #e3eaf2;padding:6px 0;color:#16263f;display:flex;gap:6px;align-items:flex-start"><div style="flex:1;min-width:0">'+
          '<div style="font-size:11.5px;color:#0b6e99;word-break:break-all" dir="ltr">✉️ '+esc(em?(em.email||'(من غير إيميل)'):(S.emailErr?'—':'…'))+'</div>'+(x.field?'<div style="font-size:11.5px;color:#5e7282">🏷️ '+esc(x.field)+'</div>':'')+(mt?'<b>'+esc(mt)+'</b><br>':'')+esc(x.impact)+'</div>'+
          '<button data-en="'+esc(x.id)+'" style="padding:6px 8px;border:1px solid #e3eaf2;border-radius:8px;background:#fff;flex:none">✏️</button></div>'}).join('')+'</details></div>'}).join(''):'<div style="font-size:12px;color:#5e7282">لسه مفيش ترشيحات.</div>');
    }
    box.innerHTML=h;bind();
  }
  function bind(){
    var box=g('tpa-body');
    var re=g('tpa-re');if(re)re.onclick=function(){if(S.view==='assoc'){A.items=null;render()}else load()};
    var sp=g('tpa-start');if(sp)sp.onclick=startPerson;
    var q=g('tpa-q');if(q)q.oninput=function(){S.q=q.value;var l=g('tpa-vlist');if(l)l.innerHTML=volList()};
    var so=g('tpa-sort');if(so)so.onchange=function(){S.sort=so.value;var l=g('tpa-vlist');if(l)l.innerHTML=volList()};
    var ms=g('tpa-msave');if(ms)ms.onclick=function(){ls(MSG_KEY,g('tpa-msg').value);T('✅ اتحفظ نص الرسالة')};
    var md=g('tpa-mdef');if(md)md.onclick=function(){ls(MSG_KEY,DEF_MSG);g('tpa-msg').value=DEF_MSG;T('رجع النص الأصلي')};
    if(box.__tpa) return; box.__tpa=1;
    // ضغطات القايمة متجمعة هنا، عشان تفضل شغالة بعد أي تحديث للقايمة
    box.addEventListener('click',async function(e){
      var t=e.target.closest('[data-v],[data-wa],[data-cp],[data-ed],[data-copy],[data-dv],[data-dp],[data-en],[data-aed],[data-acp],[data-acard],[data-azip]');if(!t||!box.contains(t))return;
      if(t.dataset.v){S.view=t.dataset.v;render();return}
      if(t.dataset.ed){editVol(t.dataset.ed);return}
      if(t.dataset.dv){delCand(VOL,t.dataset.dv);return}
      if(t.dataset.dp){delCand(PER,t.dataset.dp);return}
      if(t.dataset.en){editNom(t.dataset.en);return}
      if(t.dataset.aed){aEdit(t.dataset.aed);return}
      if(t.dataset.acard){cardOne(t.dataset.acard);return}
      if(t.dataset.azip){cardsZip(t.dataset.azip==='*'?'':t.dataset.azip);return}
      if(t.dataset.acp){var aa=(A.items||[]).find(function(z){return z.id===t.dataset.acp})||{name:''};var u=GH+'assoc.html?a='+encodeURIComponent(t.dataset.acp);var msg='أهلا 👋\nمبروك، «'+aa.name+'» مرشحة لأفضل جمعية 2026 من تنمويين مصر 🏆\n\nده لينك جمعيتكم، شيروه لأعضائكم ومتابعينكم عشان يدعموكم بريأكت على صورتكم في ألبوم المحافظة:\n'+u+'\n\n🏢 ولو جمعيتكم مش مسجلة في دليل تنمويين مصر، سجلوها ببلاش عشان المانحين والمتطوعين والاستشاريين يوصلولكم:\n'+GH+'?form=org\n\nبالتوفيق 💙\nفريق تنمويين مصر';try{await navigator.clipboard.writeText(msg);T('📋 اتنسخت رسالة الجمعية باللينك')}catch(err){prompt('انسخ:',msg)}return}
      if(t.dataset.wa){var c=S.vols.find(function(x){return x.id===t.dataset.wa});if(!c)return;
        window.open('https://wa.me/'+waNum(c.phone)+'?text='+encodeURIComponent(msgFor(c)),'_blank');markSent(c.id);setTimeout(function(){var l=g('tpa-vlist');if(l)l.innerHTML=volList()},400);return}
      if(t.dataset.cp){var c2=S.vols.find(function(x){return x.id===t.dataset.cp});if(!c2)return;
        try{await navigator.clipboard.writeText(msgFor(c2));T('📋 اتنسخت رسالة '+c2.name)}catch(err){prompt('انسخ:',msgFor(c2))}return}
      if(t.dataset.copy){try{await navigator.clipboard.writeText(t.dataset.copy);T('🔗 اتنسخ اللينك')}catch(err){prompt('انسخ:',t.dataset.copy)}}
    });
  }

  // ---------- أفضل جمعية 2026: قايمة الجمعيات المرشحة + ألبومات المحافظات (التصويت على فيسبوك) ----------
  var A={items:null,albums:{},live:false,q:'',err:''};
  var UNK='غير محددة';
  function AP(data){return firebase.app().functions('europe-west1').httpsCallable('assocPortal')(data).then(function(r){return r.data})}
  function aErr(e){var c=String(e&&e.code||''),m=String(e&&e.message||e);return /not-found|internal|unavailable/i.test(c)&&!/مش موجود/.test(m)?'محتاجة deploy للـ function assocPortal الأول':m}
  function aKey(s){return pnorm(String(s||'').replace(/^(جمعية|جمعيه|مؤسسة|مؤسسه)\s+/,''))}
  async function aLoad(){A.err='';try{var r=await AP({action:'list'});A.items=r.items||[];A.albums=r.albums||{};A.live=r.live===true}catch(e){A.err=aErr(e);A.items=A.items||[]}if(S.view==='assoc')render()}
  function aGroups(q){var by={};(A.items||[]).forEach(function(a){if(q&&pnorm(a.name).indexOf(pnorm(q))<0)return;(by[a.gov||UNK]=by[a.gov||UNK]||[]).push(a)});
    var gs=Object.keys(by).sort(function(x,y){if(x===UNK)return 1;if(y===UNK)return -1;return x.localeCompare(y,'ar')});
    gs.forEach(function(g){by[g].sort(function(x,y){return aKey(x.name).localeCompare(aKey(y.name),'ar')})});return {by:by,gs:gs}}
  function aText(){var G=aGroups('');var n=0;return G.gs.map(function(g){return '📍 '+(g===UNK?'محافظة غير محددة':g)+' ('+G.by[g].filter(function(a){return !a.hidden}).length+')\n'+G.by[g].filter(function(a){return !a.hidden}).map(function(a){return (++n)+'. '+a.name}).join('\n')}).join('\n\n')}
  function aList(){
    var G=aGroups(A.q);
    if(!G.gs.length)return '<div style="text-align:center;color:#5e7282;padding:18px">'+(A.items.length?'مفيش نتيجة.':'لسه مفيش جمعيات. الزق القايمة من «📥 لصق قايمة».')+'</div>';
    return G.gs.map(function(g){var al=A.albums[g===UNK?'_':g];
      return '<div style="display:flex;align-items:center;gap:6px;margin:12px 0 6px"><b style="flex:1;color:#1a3a6e">📍 '+esc(g)+' ('+G.by[g].length+')</b>'+(al?'<a href="'+esc(al)+'" target="_blank" style="font-size:11.5px;color:#1877f2;font-weight:800">📷 الألبوم</a>':'<span style="font-size:11.5px;color:#b42318">مفيش لينك ألبوم</span>')+'<button data-azip="'+esc(g)+'" style="font-size:11.5px;padding:4px 8px;border:1px solid #1a3a6e;border-radius:8px;background:#fff;color:#1a3a6e;font-family:Cairo,sans-serif;font-weight:800">⬇️ كروتها</button></div>'+
        G.by[g].map(function(a){return '<div style="display:flex;gap:8px;align-items:center;background:#fff;border:1px solid #e3eaf2;border-radius:10px;padding:8px 10px;margin-bottom:5px'+(a.hidden?';opacity:.5':'')+'">'+
          '<div style="flex:1;min-width:0;font-weight:700;font-size:13px">'+esc(a.name)+(a.hidden?' <span style="color:#b42318;font-size:11px">(مخفية)</span>':'')+(a.photo?' <span title="لينك صورتها متسجل" style="font-size:11px">🖼️</span>':'')+'</div>'+
          '<button data-acard="'+esc(a.id)+'" title="الكارت" style="padding:6px 8px;border:1px solid #e3eaf2;border-radius:8px;background:#fff">🖼️</button>'+
          '<button data-acp="'+esc(a.id)+'" title="نسخ رسالة الجمعية ولينكها" style="padding:6px 8px;border:1px solid #e3eaf2;border-radius:8px;background:#fff">🔗</button>'+
          '<button data-aed="'+esc(a.id)+'" style="padding:6px 8px;border:1px solid #e3eaf2;border-radius:8px;background:#fff">✏️</button></div>'}).join('')}).join('');
  }
  function aView(){
    if(A.items===null){aLoad();return '<div style="text-align:center;padding:24px;color:#5e7282">⏳ بنحمل…</div>'}
    var pub=GH+'assoc.html';
    var govs=Object.keys((A.items||[]).reduce(function(o,a){o[a.gov||UNK]=1;return o},{})).sort(function(x,y){if(x===UNK)return 1;if(y===UNK)return -1;return x.localeCompare(y,'ar')});
    var h=(A.err?'<div style="background:#fdecea;color:#b42318;border-radius:10px;padding:10px;font-size:12.5px;margin-bottom:8px">❌ '+esc(A.err)+'</div>':'')+
      '<div style="background:'+(A.live?'#e6f6ed;color:#00703a':'#fff7e6;color:#7a4b00')+';border-radius:10px;padding:10px;font-size:12.5px;margin-bottom:8px;display:flex;align-items:center;gap:8px"><b style="flex:1">'+(A.live?'✅ القايمة ظاهرة للناس في الصفحة':'⏸ القايمة مخفية عن الناس لحد ما تفتحها')+'</b>'+
      '<button id="ta-live" style="padding:7px 10px;border:0;border-radius:8px;background:'+(A.live?'#b42318':'#00a35a')+';color:#fff;font-family:Cairo,sans-serif;font-weight:800;font-size:12px">'+(A.live?'إخفاء':'إظهار للناس')+'</button></div>'+
      '<div style="font-size:12px;color:#1a3a6e;margin-bottom:8px">🏢 '+A.items.length+' جمعية • 📍 '+govs.filter(function(g){return g!==UNK}).length+' محافظة'+(govs.indexOf(UNK)>=0?' • ❔ '+A.items.filter(function(a){return !a.gov}).length+' غير محددة':'')+'</div>'+
      '<div style="display:flex;gap:6px;margin-bottom:8px"><a href="'+pub+'" target="_blank" style="flex:1;text-align:center;padding:9px;border-radius:10px;background:#f6a609;color:#3b2600;font-weight:800;text-decoration:none;font-size:12.5px">👁️ فتح الصفحة</a>'+
      '<button data-copy="'+esc(pub)+'" style="flex:1;padding:9px;border-radius:10px;border:1px solid #1a3a6e;background:#fff;color:#1a3a6e;font-weight:800;font-family:Cairo,sans-serif;font-size:12.5px">🔗 لينك الصفحة</button></div>'+
      '<div style="display:flex;gap:6px;margin-bottom:8px"><button id="ta-add" style="flex:1;padding:9px;border:0;border-radius:10px;background:#1a3a6e;color:#fff;font-family:Cairo,sans-serif;font-weight:800;font-size:12.5px">➕ إضافة جمعية</button>'+
      '<button data-copy="'+esc(aText())+'" style="flex:1;padding:9px;border-radius:10px;border:1px solid #1a3a6e;background:#fff;color:#1a3a6e;font-weight:800;font-family:Cairo,sans-serif;font-size:12.5px">📋 نسخ القايمة بالمحافظات</button></div>'+
      '<button data-azip="*" style="width:100%;padding:9px;border-radius:10px;border:0;background:#f6a609;color:#3b2600;font-weight:800;font-family:Cairo,sans-serif;font-size:12.5px;margin-bottom:8px">🖼️ تحميل كروت كل الجمعيات (zip بفولدرات المحافظات)</button>'+
      '<details style="background:#f4f8fc;border:1px solid #dbe6f1;border-radius:10px;padding:8px 10px;margin-bottom:8px"><summary style="font-weight:800;color:#1a3a6e;font-size:12.5px;cursor:pointer">📥 لصق قايمة</summary>'+
      '<p style="font-size:11.5px;color:#5e7282;margin:6px 0;line-height:1.8">كل سطر: <b>اسم الجمعية | المحافظة</b>، ولو عايز لينك صورتها: <b>| لينك الصورة</b> في الآخر. الترقيم في أول السطر بيتشال لوحده، و«غير محددة» يعني من غير محافظة. الجمعيات الموجودة بنفس الاسم مش بتتكرر.</p>'+
      '<textarea id="ta-bulk" style="'+INP+';min-height:140px;font-size:12.5px" placeholder="١ | جمعية ... | القاهرة"></textarea>'+
      '<label style="display:flex;gap:8px;align-items:center;font-size:12px;margin-top:6px"><input id="ta-ug" type="checkbox" style="flex:none!important;width:18px!important;height:18px!important"> حدّث المحافظة للجمعيات الموجودة لو اتغيرت</label>'+
      '<div id="ta-bm" style="font-size:12.5px;margin-top:6px"></div><button id="ta-bgo" style="'+BTN+';background:#00a35a;margin-top:8px">📥 إضافة للقايمة</button></details>'+
      '<details style="background:#f4f8fc;border:1px solid #dbe6f1;border-radius:10px;padding:8px 10px;margin-bottom:8px"><summary style="font-weight:800;color:#1a3a6e;font-size:12.5px;cursor:pointer">📷 لينكات ألبومات المحافظات ('+Object.keys(A.albums).length+')</summary>'+
      '<p style="font-size:11.5px;color:#5e7282;margin:6px 0">زرار «صوّت» بيفتح ألبوم محافظة الجمعية، إلا لو لينك صورتها نفسها متسجل.</p>'+
      (govs.length?govs.map(function(g){var k=g===UNK?'_':g;return '<label style="'+LBL+'">'+esc(g===UNK?'محافظات غير محددة':g)+'</label><input data-alb="'+esc(k)+'" dir="ltr" style="'+INP+';font-size:12.5px" placeholder="https://www.facebook.com/..." value="'+esc(A.albums[k]||'')+'">'}).join(''):'<div style="font-size:12px;color:#5e7282">ضيف الجمعيات الأول.</div>')+
      '<label style="'+LBL+'">أو الصق كل اللينكات مرة واحدة (اسم المحافظة وتحته أو جنبه اللينك)</label><textarea id="ta-abulk" dir="auto" style="'+INP+';min-height:90px;font-size:12px" placeholder="الجيزة\nhttps://www.facebook.com/..."></textarea><button id="ta-afill" style="'+BTN+';background:#fff;color:#1a3a6e;border:1px solid #1a3a6e;margin-top:6px">⬆️ وزّع اللينكات على الخانات</button>'+
      '<div id="ta-am" style="font-size:12.5px;margin-top:6px"></div><button id="ta-asave" style="'+BTN+';background:#1a3a6e;margin-top:8px">💾 حفظ لينكات الألبومات</button></details>'+
      '<input id="ta-q" placeholder="🔎 اسم الجمعية" value="'+esc(A.q)+'" style="'+INP+';margin-bottom:4px">'+
      '<div id="ta-list">'+aList()+'</div>';
    return h;
  }
  function aEdit(id){
    var a=id?(A.items||[]).find(function(x){return x.id===id}):{name:'',gov:'',photo:'',hidden:false};if(!a)return;
    var d=sheet(id?'✏️ تعديل الجمعية':'➕ إضافة جمعية',
      '<label style="'+LBL+'">اسم الجمعية</label><input id="ae-n" maxlength="150" style="'+INP+'" value="'+esc(a.name)+'">'+
      '<label style="'+LBL+'">المحافظة</label><select id="ae-g" style="'+INP+'"><option value="">'+UNK+'</option>'+GOVS.map(function(gv){return '<option'+(gv===a.gov?' selected':'')+'>'+gv+'</option>'}).join('')+'</select>'+
      '<label style="'+LBL+'">لينك صورتها في الألبوم (اختياري)</label><input id="ae-p" dir="ltr" style="'+INP+';font-size:12.5px" placeholder="https://www.facebook.com/photo/..." value="'+esc(a.photo||'')+'">'+
      '<label style="display:flex;gap:8px;align-items:center;font-size:12.5px;margin-top:10px"><input id="ae-h" type="checkbox"'+(a.hidden?' checked':'')+' style="flex:none!important;width:18px!important;height:18px!important"> مخفية من الصفحة (من غير ما تتمسح)</label>'+
      '<div id="ae-m" style="font-size:12.5px;margin-top:6px"></div>'+
      '<button id="ae-s" style="'+BTN+';background:#1a3a6e">💾 حفظ</button>'+
      (id?'<button id="ae-d" style="'+BTN+';background:#fff;color:#b42318;border:1px solid #b42318">🗑️ حذف من القايمة</button>':''));
    d.querySelector('#ae-s').onclick=async function(){
      var m=d.querySelector('#ae-m'),up={action:'save',id:id||'',name:d.querySelector('#ae-n').value.trim().replace(/\s+/g,' '),gov:d.querySelector('#ae-g').value,photo:d.querySelector('#ae-p').value.trim(),hidden:d.querySelector('#ae-h').checked};
      if(up.name.length<2){m.innerHTML='<span style="color:#b42318">اكتب اسم الجمعية.</span>';return}
      this.disabled=true;m.textContent='⏳ بنحفظ…';
      try{var r=await AP(up);if(id){a.name=up.name;a.gov=up.gov;a.photo=up.photo;a.hidden=up.hidden}else A.items.push({id:r.id,name:up.name,gov:up.gov,photo:up.photo,hidden:up.hidden});
        d.remove();T('✅ اتحفظت '+up.name);render()}
      catch(e){this.disabled=false;m.innerHTML='<span style="color:#b42318">❌ '+esc(aErr(e))+'</span>'}
    };
    var del=d.querySelector('#ae-d');if(del)del.onclick=async function(){
      if(!confirm('تحذف «'+a.name+'» من القايمة نهائي؟'))return;
      var m=d.querySelector('#ae-m');this.disabled=true;m.textContent='⏳ بنحذف…';
      try{await AP({action:'del',id:id});A.items=A.items.filter(function(x){return x.id!==id});d.remove();T('✅ اتحذفت');render()}
      catch(e){this.disabled=false;m.innerHTML='<span style="color:#b42318">❌ '+esc(aErr(e))+'</span>'}
    };
  }
  // ---------- كروت الجمعيات (صورة 1080×1080 لكل جمعية، بتترسم في المتصفح) ----------
  var MARK=null;
  function markImg(){if(MARK)return MARK;MARK=new Promise(function(ok){var i=new Image();i.onload=function(){ok(i)};i.onerror=function(){ok(null)};i.src='tm-mark.png'});return MARK}
  function cardLetter(n){var k=String(n||'').replace(/^(الجمعية|المؤسسة|جمعية|جمعيه|مؤسسة|مؤسسه)\s+/,'').replace(/^[\d\s]+/,'').replace(/^ال(?=\S{2})/,'');
    var m=k.match(/[ء-يA-Za-z]/);var c=m?m[0]:'؟';return /[a-z]/i.test(c)?c.toUpperCase():c.replace(/[أإآ]/,'ا')}
  function rr(x,X,Y,W,H,R){x.beginPath();x.moveTo(X+R,Y);x.arcTo(X+W,Y,X+W,Y+H,R);x.arcTo(X+W,Y+H,X,Y+H,R);x.arcTo(X,Y+H,X,Y,R);x.arcTo(X,Y,X+W,Y,R);x.closePath()}
  function wrap(x,t,maxW){var w=t.split(' '),L=[],cur='';w.forEach(function(s){var tr=cur?cur+' '+s:s;if(x.measureText(tr).width<=maxW||!cur)cur=tr;else{L.push(cur);cur=s}});if(cur)L.push(cur);return L}
  async function cardCanvas(a){
    try{await Promise.all(['900 90px Cairo','700 40px Cairo'].map(function(f){return document.fonts.load(f,'أبج')}))}catch(e){}
    var mk=await markImg();
    var c=document.createElement('canvas');c.width=c.height=1080;var x=c.getContext('2d');x.direction='rtl';x.textAlign='center';x.textBaseline='middle';
    var gr=x.createLinearGradient(0,0,700,1080);gr.addColorStop(0,'#1a3a6e');gr.addColorStop(1,'#0c2347');x.fillStyle=gr;x.fillRect(0,0,1080,1080);
    x.fillStyle='#f6a609';x.font='700 34px Cairo';x.fillText('مرشحة لأفضل جمعية 2026',540,90);
    // الاسم: بيصغر لحد ما يدخل في سطرين
    var fs=92,L;do{x.font='900 '+fs+'px Cairo';L=wrap(x,a.name,930);if(L.length<=2&&L.every(function(l){return x.measureText(l).width<=940}))break;fs-=2}while(fs>44);
    if(L.length>3)L=L.slice(0,3);
    var lh=fs*1.3,hasG=!!a.gov,circ=280,gap=40,pillH=hasG?70:0;
    var total=circ+gap+L.length*lh+(hasG?18+pillH:0),top=150+(800-total)/2;
    var cx=540,cy=top+circ/2;
    x.save();x.shadowColor='rgba(0,0,0,.35)';x.shadowBlur=40;x.shadowOffsetY=10;x.beginPath();x.arc(cx,cy,circ/2,0,7);x.fillStyle='#fff';x.fill();x.restore();
    var g2=x.createLinearGradient(cx-140,cy-140,cx+140,cy+140);g2.addColorStop(0,'#ffc94d');g2.addColorStop(1,'#f6a609');x.beginPath();x.arc(cx,cy,circ/2-8,0,7);x.fillStyle=g2;x.fill();
    x.fillStyle='#0c2347';x.font='900 150px Cairo';x.fillText(cardLetter(a.name),cx,cy+8);
    x.fillStyle='#fff';x.font='900 '+fs+'px Cairo';var ny=top+circ+gap+lh/2;L.forEach(function(l,i){x.fillText(l,540,ny+i*lh)});
    if(hasG){x.font='700 40px Cairo';var t='📍 '+a.gov,tw=x.measureText(t).width+80,py=top+circ+gap+L.length*lh+18;
      rr(x,540-tw/2,py,tw,pillH,35);x.fillStyle='#f6a609';x.fill();x.fillStyle='#14243d';x.fillText(t,540,py+pillH/2+2)}
    x.fillStyle='#081a36';x.fillRect(0,950,1080,130);x.fillStyle='#f6a609';x.fillRect(0,950,1080,6);
    if(mk){rr(x,944,977,76,76,16);x.fillStyle='#fff';x.fill();x.drawImage(mk,952,983,60,64)}
    x.textAlign='right';x.fillStyle='#fff';x.font='700 34px Cairo';x.fillText('تنمويين مصر',922,1016);
    x.textAlign='left';x.fillStyle='#f6c15a';x.fillText('❤️ ريأكت على الصورة = صوت',60,1016);
    return c;
  }
  function blobOf(c){return new Promise(function(ok){c.toBlob(ok,'image/png')})}
  function safeName(s){return String(s).replace(/[\/\\:*?"<>|]/g,'').trim()}
  function saveBlob(b,name){var u=URL.createObjectURL(b),l=document.createElement('a');l.href=u;l.download=name;document.body.appendChild(l);l.click();setTimeout(function(){URL.revokeObjectURL(u);l.remove()},4000)}
  async function cardOne(id){
    var a=(A.items||[]).find(function(z){return z.id===id});if(!a)return;
    var d=sheet('🖼️ كارت '+esc(a.name),'<div id="cv-w" style="text-align:center;color:#5e7282;padding:20px">⏳ بنرسم الكارت…</div>');
    var c=await cardCanvas(a),b=await blobOf(c),f=safeName(a.name)+'.png',w=d.querySelector('#cv-w');
    var canShare=false;try{canShare=!!(navigator.canShare&&navigator.canShare({files:[new File([b],f,{type:'image/png'})]}))}catch(e){}
    w.innerHTML='<img src="'+c.toDataURL('image/png')+'" style="width:100%;border-radius:12px">'+
      '<div style="display:flex;gap:6px;margin-top:8px"><button id="cv-dl" style="flex:1;padding:10px;border:0;border-radius:10px;background:#1a3a6e;color:#fff;font-family:Cairo,sans-serif;font-weight:800">⬇️ تحميل</button>'+
      (canShare?'<button id="cv-sh" style="flex:1;padding:10px;border:0;border-radius:10px;background:#00a35a;color:#fff;font-family:Cairo,sans-serif;font-weight:800">📤 مشاركة / حفظ</button>':'')+'</div>'+
      '<p style="font-size:11px;color:#5e7282;margin:6px 0 0">لو التحميل ما اشتغلش جوه التطبيق: اضغط ضغطة طويلة على الصورة واحفظها، أو افتح الأدمن من Chrome.</p>';
    w.querySelector('#cv-dl').onclick=function(){saveBlob(b,f)};
    var sh=w.querySelector('#cv-sh');if(sh)sh.onclick=function(){navigator.share({files:[new File([b],f,{type:'image/png'})]}).catch(function(){})};
  }
  function loadZip(){if(window.JSZip)return Promise.resolve(window.JSZip);return new Promise(function(ok,no){var s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';s.onload=function(){ok(window.JSZip)};s.onerror=function(){no(new Error('مكتبة الضغط ما اتحملتش، جرب تاني'))};document.head.appendChild(s)})}
  async function cardsZip(gov){
    var G=aGroups(''),gs=gov?[gov]:G.gs,n=0,tot=0;gs.forEach(function(g){tot+=(G.by[g]||[]).filter(function(a){return !a.hidden}).length});
    if(!tot){T('مفيش جمعيات');return}
    T('⏳ بنجهز '+tot+' كارت…');
    try{var Z=await loadZip(),z=new Z();
      for(var gi=0;gi<gs.length;gi++){var g=gs[gi],L=(G.by[g]||[]).filter(function(a){return !a.hidden});
        for(var i=0;i<L.length;i++){var c=await cardCanvas(L[i]);var b=await blobOf(c);
          z.file((gov?'':g+'/')+String(i+1).padStart(2,'0')+' - '+safeName(L[i].name)+'.png',b);n++;if(n%10===0)T('⏳ '+n+' من '+tot)}}
      var out=await z.generateAsync({type:'blob'});saveBlob(out,'كروت أفضل جمعية 2026'+(gov?' - '+gov:'')+'.zip');T('✅ اتجهز '+n+' كارت')}
    catch(e){T('❌ '+e.message)}
  }

  function aBind(){
    var lv=g('ta-live');if(lv)lv.onclick=async function(){var to=!A.live;if(to&&!confirm('القايمة هتظهر لأي حد يفتح الصفحة. موافق؟'))return;this.disabled=true;
      try{await AP({action:'cfg',live:to});A.live=to;T(to?'✅ القايمة ظاهرة للناس (ممكن تاخد دقيقة)':'⏸ القايمة اتخفت');render()}catch(e){this.disabled=false;T('❌ '+aErr(e))}};
    var ad=g('ta-add');if(ad)ad.onclick=function(){aEdit('')};
    var q=g('ta-q');if(q)q.oninput=function(){A.q=q.value;g('ta-list').innerHTML=aList()};
    var bg=g('ta-bgo');if(bg)bg.onclick=async function(){var t=g('ta-bulk').value,m=g('ta-bm');if(!t.trim()){m.innerHTML='<span style="color:#b42318">الزق القايمة الأول.</span>';return}
      this.disabled=true;m.textContent='⏳ بنضيف…';
      try{var r=await AP({action:'bulk',text:t,updateGov:g('ta-ug').checked});await aLoad();
        T('✅ اتضاف '+r.added+(r.updated?' واتعدل '+r.updated:''));
        var m2=g('ta-bm');if(m2)m2.innerHTML='✅ اتضاف <b>'+r.added+'</b>'+(r.updated?' • اتعدل <b>'+r.updated+'</b>':'')+(r.same?' • موجودة قبل كده <b>'+r.same+'</b>':'')+
          (r.bad&&r.bad.length?'<div style="color:#b42318;margin-top:6px">⚠️ سطور ما اتضافتش (اتأكد من اسم المحافظة):<br>'+r.bad.map(esc).join('<br>')+'</div>':'');
        var dd=m2&&m2.closest('details');if(dd)dd.open=true;
      }catch(e){this.disabled=false;m.innerHTML='<span style="color:#b42318">❌ '+esc(aErr(e))+'</span>'}};
    var af=g('ta-afill');if(af)af.onclick=function(){var cur='',n=0,miss=[],np=function(x){return pnorm(String(x).replace(/^محافظ[هة]\s+/,'')).replace(/^ال/,'').replace(/\s+/g,'')};
      g('ta-abulk').value.split(/\r?\n/).forEach(function(ln){ln=ln.trim();if(!ln)return;var u=(ln.match(/https?:\/\/\S+/)||[''])[0],t=ln.replace(u,'').replace(/[|:\-–]+\s*$/,'').trim();
        if(t){var gv=GOVS.concat([UNK]).find(function(x){return np(x)===np(t)});cur=gv?(gv===UNK?'_':gv):'';if(!gv)miss.push(t)}
        if(u&&cur){var i=document.querySelector('[data-alb="'+cur+'"]');if(i){i.value=u;n++}else miss.push(cur+' (مفيش جمعيات فيها)')}});
      g('ta-am').innerHTML='✅ اتحط '+n+' لينك في الخانات. راجعهم ودوس «حفظ».'+(miss.length?'<div style="color:#b42318">⚠️ ما اتعرفش على: '+miss.map(esc).join('، ')+'</div>':'')};
    var as=g('ta-asave');if(as)as.onclick=async function(){var al={};document.querySelectorAll('[data-alb]').forEach(function(i){var v=i.value.trim();if(v)al[i.dataset.alb]=v});
      var m=g('ta-am');this.disabled=true;m.textContent='⏳ بنحفظ…';
      try{await AP({action:'cfg',albums:al});A.albums=al;T('✅ اتحفظت لينكات الألبومات');render()}catch(e){this.disabled=false;m.innerHTML='<span style="color:#b42318">❌ '+esc(aErr(e))+'</span>'}};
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
