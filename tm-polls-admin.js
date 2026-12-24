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
          '<a href="'+esc(FB+'vote.html?p='+VOL+'&audit='+encodeURIComponent(c.id))+'" target="_blank" title="فحص الأصوات" style="padding:8px 10px;border:1px solid #e3eaf2;border-radius:9px;text-decoration:none">🔍</a>'+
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
        shareRow(GH+'volunteer.html',VOL_TXT)+vBox()+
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
      h+='<details style="background:#f4f8fc;border:1px solid #dbe6f1;border-radius:10px;padding:8px 10px;margin-bottom:8px"><summary style="font-weight:800;color:#1a3a6e;font-size:12.5px;cursor:pointer">📥 إضافة القايمة النهائية مرة واحدة</summary>'+
        '<p style="font-size:11.5px;color:#5e7282;margin:6px 0;line-height:1.8">كل سطر: <b>الاسم | الوصف</b> (الوظيفة والجهة والمحافظة). الترقيم في أول السطر بيتشال لوحده، والأسامي الموجودة في القايمة مش بتتكرر. اتأكد إن أصحاب الأسامي موافقين.</p>'+
        '<textarea id="tpa-bulk" style="'+INP+';min-height:140px;font-size:12.5px" placeholder="أحمد إسماعيل | المدير التنفيذي، جمعية ... (القاهرة)"></textarea><div id="tpa-bm" style="font-size:12.5px;margin-top:6px"></div>'+
        '<button id="tpa-bgo" style="'+BTN+';background:#00a35a;margin-top:8px">📥 إضافة للقايمة النهائية</button></details>';
      h+='<div style="font-weight:800;color:#1a3a6e;margin:6px 0">✅ القايمة النهائية</div>'+(C.length?C.map(function(c,i){return '<div style="display:flex;gap:8px;align-items:center;background:#fff;border:1px solid #e3eaf2;border-radius:10px;padding:8px 10px;margin-bottom:6px'+(c.active===false?';opacity:.5':'')+'"><b style="color:#f6a609;width:18px">'+(i+1)+'</b><div style="flex:1"><div style="font-weight:800;color:#1a3a6e">'+esc(c.name)+(c.active===false?' <span style="color:#b42318;font-size:11px">(مستبعد)</span>':'')+'</div><div style="font-size:11.5px;color:#5e7282">'+esc(c.field||'')+'</div></div><b style="color:#1a3a6e">'+(c.n||0)+'</b><button data-ctg="'+esc(c.id)+'" style="padding:6px 8px;border:1px solid '+(c.active===false?'#00a35a':'#f3c7c3')+';border-radius:8px;background:#fff;color:'+(c.active===false?'#00703a':'#b42318')+';font-family:Cairo,sans-serif;font-weight:800;font-size:11.5px">'+(c.active===false?'▶️ إرجاع':'⏸ استبعاد')+'</button><button data-dp="'+esc(c.id)+'" style="padding:6px 8px;border:1px solid #f3c7c3;border-radius:8px;background:#fff">🗑️</button></div>'}).join(''):'<div style="font-size:12px;color:#5e7282;margin-bottom:8px">لسه مفيش أسماء في القايمة. بتضيفهم من «الإعدادات والقايمة النهائية» بعد ما الترشيح يقفل.</div>');
      h+=(S.emailErr?'<div style="background:#fff7e6;color:#7a4b00;border-radius:10px;padding:8px 10px;font-size:12px;margin-top:10px">⚠️ الإيميلات مش ظاهرة: '+esc(S.emailErr)+'</div>':'')+'<div style="font-weight:800;color:#1a3a6e;margin:12px 0 6px">📝 الترشيحات ('+S.noms.length+' ترشيح لـ '+arr.length+' شخصية)</div>'+(arr.length?'<button data-copy="'+esc(nomsText(arr))+'" style="width:100%;padding:9px;border-radius:10px;border:1px solid #1a3a6e;background:#fff;color:#1a3a6e;font-weight:800;font-family:Cairo,sans-serif;font-size:12.5px;margin-bottom:8px">📋 نسخ كل الترشيحات كنص (للبوست أو للمراجعة)</button>':'')+(arr.length?arr.map(function(gp){return '<div style="background:#fff;border:1px solid #e3eaf2;border-radius:10px;padding:8px 10px;margin-bottom:6px"><div style="display:flex;gap:8px;align-items:center"><div style="flex:1"><div style="font-weight:800;color:#1a3a6e">'+esc(gp.name)+(inList[norm(gp.name)]?' <span style="color:#00703a;font-size:11px">✅ في القايمة</span>':'')+'</div><div style="font-size:11.5px;color:#5e7282">'+esc(Object.keys(gp.fields).join(' / '))+'</div></div><b style="color:#1a3a6e">'+gp.items.length+'</b></div>'+
        (function(){var cc=S.cands.find(function(c){return norm(c.name)===norm(gp.name)}),k=esc(norm(gp.name));
          return '<div style="margin-top:6px">'+(!cc?'<button data-nadd="'+k+'" style="padding:6px 10px;border:0;border-radius:8px;background:#00a35a;color:#fff;font-family:Cairo,sans-serif;font-weight:800;font-size:12px">➕ إضافة لقايمة التصويت</button>':
            '<button data-ctg="'+esc(cc.id)+'" style="padding:6px 10px;border:1px solid '+(cc.active===false?'#00a35a':'#f3c7c3')+';border-radius:8px;background:#fff;color:'+(cc.active===false?'#00703a':'#b42318')+';font-family:Cairo,sans-serif;font-weight:800;font-size:12px">'+(cc.active===false?'▶️ إرجاع لقايمة التصويت':'⏸ استبعاد من قايمة التصويت')+'</button>')+'</div>'})()+
        '<details style="font-size:12px;margin-top:4px"><summary style="color:#0094cc;cursor:pointer">مين رشحه وليه؟ ✏️</summary>'+gp.items.map(function(x){var mt=[x.job,x.org,x.gov].filter(Boolean).join(' • '),em=S.emails[x.uid];return '<div style="border-top:1px dashed #e3eaf2;padding:6px 0;color:#16263f;display:flex;gap:6px;align-items:flex-start"><div style="flex:1;min-width:0">'+
          '<div style="font-size:11.5px;color:#0b6e99;word-break:break-all" dir="ltr">✉️ '+esc(em?(em.email||'(من غير إيميل)'):(S.emailErr?'—':'…'))+'</div>'+(x.field?'<div style="font-size:11.5px;color:#5e7282">🏷️ '+esc(x.field)+'</div>':'')+(mt?'<b>'+esc(mt)+'</b><br>':'')+esc(x.impact)+'</div>'+
          '<button data-en="'+esc(x.id)+'" style="padding:6px 8px;border:1px solid #e3eaf2;border-radius:8px;background:#fff;flex:none">✏️</button></div>'}).join('')+'</details></div>'}).join(''):'<div style="font-size:12px;color:#5e7282">لسه مفيش ترشيحات.</div>');
    }
    box.innerHTML=h;bind();
  }
  function bind(){try{vBind()}catch(e){}

    var box=g('tpa-body');
    var re=g('tpa-re');if(re)re.onclick=function(){if(S.view==='assoc'){A.items=null;render()}else load()};
    var sp=g('tpa-start');if(sp)sp.onclick=startPerson;
    var bg=g('tpa-bgo');if(bg)bg.onclick=async function(){var m=g('tpa-bm'),items=g('tpa-bulk').value.split(/\r?\n/).map(function(l){l=l.replace(/^[\s\d٠-٩.)\-–—:]+/,'').trim();if(!l)return null;var p=l.split(/\s*[|｜]\s*|\s+—\s+/);return {name:p[0],field:(p.slice(1).join(' — ')||'').trim()}}).filter(function(x){return x&&x.name&&x.name.length>1});
      if(!items.length){m.innerHTML='<span style="color:#b42318">الزق الأسامي الأول.</span>';return}
      if(!confirm('هيتضاف '+items.length+' اسم للقايمة النهائية وهيظهروا للناس في صفحة التصويت. موافق؟'))return;
      this.disabled=true;m.textContent='⏳ بنضيف…';
      try{var r=await PA({action:'addCands',poll:PER,items:items});T('✅ اتضاف '+r.added);await load();var m2=g('tpa-bm');if(m2)m2.innerHTML='✅ اتضاف <b>'+r.added+'</b>'+(r.skipped&&r.skipped.length?' • موجودين قبل كده: '+r.skipped.map(esc).join('، '):'')}
      catch(e){this.disabled=false;m.innerHTML='<span style="color:#b42318">❌ '+esc(fnErr(e))+'</span>'}};
    var q=g('tpa-q');if(q)q.oninput=function(){S.q=q.value;var l=g('tpa-vlist');if(l)l.innerHTML=volList()};
    var so=g('tpa-sort');if(so)so.onchange=function(){S.sort=so.value;var l=g('tpa-vlist');if(l)l.innerHTML=volList()};
    var ms=g('tpa-msave');if(ms)ms.onclick=function(){ls(MSG_KEY,g('tpa-msg').value);T('✅ اتحفظ نص الرسالة')};
    var md=g('tpa-mdef');if(md)md.onclick=function(){ls(MSG_KEY,DEF_MSG);g('tpa-msg').value=DEF_MSG;T('رجع النص الأصلي')};
    if(box.__tpa) return; box.__tpa=1;
    // ضغطات القايمة متجمعة هنا، عشان تفضل شغالة بعد أي تحديث للقايمة
    box.addEventListener('click',async function(e){
      var t=e.target.closest('[data-v],[data-wa],[data-cp],[data-ed],[data-copy],[data-dv],[data-dp],[data-en],[data-aed],[data-acp],[data-acard],[data-azip],[data-edok],[data-edno],[data-awa],[data-af],[data-ctg],[data-nadd],[data-awd]');if(!t||!box.contains(t))return;
      if(t.dataset.v){S.view=t.dataset.v;render();return}
      if(t.dataset.ed){editVol(t.dataset.ed);return}
      if(t.dataset.dv){delCand(VOL,t.dataset.dv);return}
      if(t.dataset.dp){delCand(PER,t.dataset.dp);return}
      if(t.dataset.en){editNom(t.dataset.en);return}
      if(t.dataset.af!==undefined){A.f=t.dataset.af;g('ta-chips').innerHTML=aChips();g('ta-list').innerHTML=aList();return}
      if(t.dataset.ctg){var cc=S.cands.find(function(x){return x.id===t.dataset.ctg});if(!cc)return;var to=cc.active===false;
        if(!to&&(cc.n||0)>0&&!confirm('«'+cc.name+'» عليه '+cc.n+' صوت. الاستبعاد هيشيله من صفحة التصويت (الأصوات مش هتتمسح). متأكد؟'))return;
        t.disabled=true;try{await PA({action:'setCand',poll:PER,cid:cc.id,active:to});cc.active=to;T(to?'▶️ رجع لقايمة التصويت':'⏸ اتستبعد من قايمة التصويت');render()}catch(err){t.disabled=false;T('❌ '+fnErr(err))}return}
      if(t.dataset.nadd){var G2={};S.noms.forEach(function(x){var k=norm(x.name);(G2[k]=G2[k]||[]).push(x)});var it=G2[t.dataset.nadd];if(!it)return;
        var f=it.find(function(x){return x.job||x.org})||it[0],fld=[f.job,f.org].filter(Boolean).join('، ')+(f.gov?' ('+f.gov+')':'');
        if(!confirm('إضافة «'+it[0].name+'» لقايمة التصويت؟ هيظهر للناس في صفحة التصويت.'))return;
        t.disabled=true;try{var r=await PA({action:'addCands',poll:PER,items:[{name:it[0].name,field:fld||(f.field||'')}]});T(r.added?'✅ اتضاف لقايمة التصويت':'موجود قبل كده');await load()}catch(err){t.disabled=false;T('❌ '+fnErr(err))}return}
      if(t.dataset.aed){aEdit(t.dataset.aed);return}
      if(t.dataset.awd){var wd=A.items.find(function(z){return z.id===t.dataset.awd});if(!wd)return;var on=!wd.withdrawn;
        if(!confirm(on?'«'+wd.name+'» اعتذرت عن الاستكمال؟\nالكارت هيفضل ظاهر في الصفحة من غير زرار تصويت، ونتيجتها هتتشال من الترتيب والنشرة.':'ترجّع «'+wd.name+'» للمنافسة؟'))return;
        t.disabled=true;AP({action:'withdraw',id:wd.id,on:on}).then(function(){wd.withdrawn=on;T(on?'💙 اتسجل اعتذارها، ونتيجتها اتحجبت':'↩️ رجعت للمنافسة');render()},function(e){t.disabled=false;T('❌ '+aErr(e))});return}
      if(t.dataset.awa){var w=A.items.find(function(z){return z.id===t.dataset.awa});if(!w)return;
        var ph=String(w.phone||'').replace(/\D/g,'').replace(/^0/,'20');if(!/^201\d{9}$/.test(ph)){T('❌ رقم الموبايل مش صحيح');return}
        if(!w.photo&&!confirm('كارت الجمعية لسه مالوش لينك، فزرار التصويت في صفحتها هيكون «الكارت قريب». تبعت برضه؟'))return;
        var pg=GH+'assoc.html?a='+encodeURIComponent(w.id);
        var msg='أهلا بيكم 👋\n«'+w.name+'» اتسجلت في مسابقة «أفضل جمعية 2026» من تنمويين مصر 🏆\n\n'+(w.photo?'📷 كارتكم نزل في ألبوم محافظة '+(w.gov||'')+'، ودي لينك التصويت ليكم:\n'+pg+'\n\nأو افتحوا الكارت مباشرة:\n'+w.photo:'دي صفحة جمعيتكم في المسابقة، والكارت هينزل عليها قريب:\n'+pg)+
          '\n\n🗳️ التصويت بالريأكت على صورة الكارت لحد 31 ديسمبر الساعة 11:59 بالليل، فشيروا اللينك لأعضائكم ومتطوعيكم والمستفيدين منكم.\n📌 الريأكتات من حسابات وهمية أو مشتراة مش بتتحسب.\n\n🏢 ولو جمعيتكم مش مسجلة في دليل تنمويين مصر، سجلوها ببلاش:\n'+GH+'?form=org\n\nبالتوفيق 💙\nفريق تنمويين مصر';
        window.open('https://wa.me/'+ph+'?text='+encodeURIComponent(msg),'_blank');
        w.waAt=Date.now();AP({action:'waMark',id:w.id}).then(function(){render()}).catch(function(){render()});return}
      if(t.dataset.edok||t.dataset.edno){var ok=!!t.dataset.edok;if(ok&&!confirm('تطبيق التعديل على بيانات الجمعية؟'))return;t.disabled=true;try{await AP({action:'editDo',id:t.dataset.edok||t.dataset.edno,accept:ok});T(ok?'✅ التعديل اتطبق':'❌ الطلب اترفض');await aLoad()}catch(err){t.disabled=false;T('❌ '+aErr(err))}return}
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
  async function aLoad(){A.err='';try{var r=await AP({action:'list'});A.items=r.items||[];A.albums=r.albums||{};A.live=r.live===true}catch(e){A.err=aErr(e);A.items=A.items||[]}try{var er=await AP({action:'edits'});A.edits=er.edits||[]}catch(e){A.edits=[]}if(S.view==='assoc')render()}
  var AF={late:['🆕 الإضافية',function(a){return a.late}],nocard:['🖼️ محتاجة كارت',function(a){return !a.photo&&!a.cardAt}],nolink:['🔗 كارتها جاهز ناقص لينك',function(a){return !a.photo&&a.cardAt}],nowa:['💬 ما اتبعتلهاش واتساب',function(a){return a.late&&a.phone&&!a.waAt}]};
  function aChips(){var L=A.items||[];return '<div style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0">'+Object.keys(AF).map(function(k){var n=L.filter(AF[k][1]).length,on=A.f===k;
    return '<button data-af="'+k+'" style="padding:5px 10px;border-radius:16px;border:1px solid '+(on?'#1a3a6e':'#d6dee8')+';background:'+(on?'#1a3a6e':'#fff')+';color:'+(on?'#fff':'#1a3a6e')+';font-family:Cairo,sans-serif;font-weight:800;font-size:11.5px">'+AF[k][0]+' ('+n+')</button>'}).join('')+
    (A.f?'<button data-af="" style="padding:5px 10px;border-radius:16px;border:0;background:#fdecea;color:#b42318;font-family:Cairo,sans-serif;font-weight:800;font-size:11.5px">✕ الكل</button>':'')+'</div>'}
  function aGroups(q){var by={},lateQ=q&&/^\s*(🆕|اضافي|إضافي)\s*$/.test(q),ff=A.f&&AF[A.f]&&AF[A.f][1];(A.items||[]).forEach(function(a){if(ff&&!ff(a))return;if(lateQ){if(!a.late)return}else if(q&&pnorm(a.name).indexOf(pnorm(q))<0)return;(by[a.gov||UNK]=by[a.gov||UNK]||[]).push(a)});
    var gs=Object.keys(by).sort(function(x,y){if(x===UNK)return 1;if(y===UNK)return -1;return x.localeCompare(y,'ar')});
    gs.forEach(function(g){by[g].sort(function(x,y){return aKey(x.name).localeCompare(aKey(y.name),'ar')})});return {by:by,gs:gs}}
  function aText(){var G=aGroups('');var n=0;return G.gs.map(function(g){return '📍 '+(g===UNK?'محافظة غير محددة':g)+' ('+G.by[g].filter(function(a){return !a.hidden}).length+')\n'+G.by[g].filter(function(a){return !a.hidden}).map(function(a){return (++n)+'. '+a.name}).join('\n')}).join('\n\n')}
  function aVotes(){
    var S2=(R.snaps||[]).slice().sort(function(a,b){return SK(a)<SK(b)?1:-1}),cur=S2[0],prv=S2[1];if(!cur)return null;
    var m={},pm={};(cur.rows||[]).forEach(function(r){if(r.id&&r.inc!==false)m[r.id]=r.v});if(prv)(prv.rows||[]).forEach(function(r){if(r.id&&r.inc!==false)pm[r.id]=r.v});
    var st=new Date(cur.stamp||cur.day),h=st.getHours();var when=st.getDate()+'/'+(st.getMonth()+1)+' '+(h%12||12)+':'+String(st.getMinutes()).padStart(2,'0')+(h<12?' ص':' م');
    return {m:m,pm:pm,when:when,hasPrev:!!prv};
  }
  function aList(){
    var VV=aVotes();
    var G=aGroups(A.q);
    if(!G.gs.length)return '<div style="text-align:center;color:#5e7282;padding:18px">'+(A.items.length?'مفيش نتيجة.':'لسه مفيش جمعيات. الزق القايمة من «📥 لصق قايمة».')+'</div>';
    return G.gs.map(function(g){var al=A.albums[g===UNK?'_':g];
      return '<div style="display:flex;align-items:center;gap:6px;margin:12px 0 6px"><b style="flex:1;color:#1a3a6e">📍 '+esc(g)+' ('+G.by[g].length+')</b>'+(al?'<a href="'+esc(al)+'" target="_blank" style="font-size:11.5px;color:#1877f2;font-weight:800">📷 الألبوم</a>':'<span style="font-size:11.5px;color:#b42318">مفيش لينك ألبوم</span>')+'<button data-azip="'+esc(g)+'" style="font-size:11.5px;padding:4px 8px;border:1px solid #1a3a6e;border-radius:8px;background:#fff;color:#1a3a6e;font-family:Cairo,sans-serif;font-weight:800">⬇️ كروتها</button></div>'+
        G.by[g].map(function(a){return '<div style="display:flex;gap:8px;align-items:center;background:#fff;border:1px solid #e3eaf2;border-radius:10px;padding:8px 10px;margin-bottom:5px'+(a.hidden?';opacity:.5':'')+'">'+
          '<div style="flex:1;min-width:0;font-weight:700;font-size:13px">'+esc(a.name)+(a.withdrawn?' <span style="background:#e8f0fb;color:#1a3a6e;font-size:10.5px;border-radius:6px;padding:0 5px">💙 اعتذرت عن الاستكمال</span>':'')+(a.hidden?' <span style="color:#b42318;font-size:11px">(مخفية)</span>':'')+(a.photo?' <span title="لينك صورتها متسجل" style="font-size:11px">🖼️</span>':'')+(a.late?' <span style="background:#e6f6ed;color:#00703a;font-size:10.5px;border-radius:6px;padding:0 5px">🆕 إضافي</span>'+(a.photo?'':a.cardAt?' <span style="color:#7a4b00;font-size:10.5px">🖼️ الكارت جاهز • ناقص لينكه</span>':' <span style="color:#b42318;font-size:10.5px">محتاجة كارت</span>')+'<div style="font-size:11px;color:#5e7282;font-weight:400">📞 <a href="tel:'+esc(a.phone||'')+'">'+esc(a.phone||'')+'</a>'+(a.phone?' <button data-awa="'+esc(a.id)+'" style="margin-right:4px;padding:2px 8px;border:0;border-radius:7px;background:'+(a.waAt?'#d1fadf;color:#00703a':'#25d366;color:#fff')+';font-family:Cairo,sans-serif;font-weight:800;font-size:11px">'+(a.waAt?'✅ اتبعت • تاني':'💬 ابعت لينك التصويت')+'</button>':'')+(a.page?' • <a href="'+esc(a.page)+'" target="_blank">صفحتهم</a>':'')+(a.regNo?' • إشهار '+esc(a.regNo):'')+'</div>'+((a.possibleDup||[]).length?'<div style="font-size:11px;color:#b42318;font-weight:400">⚠️ ممكن تكون مكررة مع: '+a.possibleDup.map(function(i){var z=A.items.find(function(y){return y.id===i});return z?esc(z.name):''}).filter(Boolean).join('، ')+'</div>':''):(a.regNo?'<div style="font-size:11px;color:#5e7282;font-weight:400">إشهار '+esc(a.regNo)+'</div>':''))+'</div>'+
          (VV&&!a.withdrawn&&VV.m[a.id]!==undefined?'<div title="آخر قراءة '+VV.when+'" style="text-align:center;min-width:46px;line-height:1.2"><b style="font-size:14px;color:#1a3a6e">'+VV.m[a.id]+'</b>'+(VV.hasPrev&&VV.pm[a.id]!==undefined&&VV.m[a.id]>VV.pm[a.id]?'<div style="font-size:10px;color:#00a35a;font-weight:800">+'+(VV.m[a.id]-VV.pm[a.id])+'</div>':'')+'<div style="font-size:9.5px;color:#5e7282">ريأكت</div></div>':'')+
          '<button data-acard="'+esc(a.id)+'" title="الكارت" style="padding:6px 8px;border:1px solid #e3eaf2;border-radius:8px;background:#fff">🖼️</button>'+
          '<button data-acp="'+esc(a.id)+'" title="نسخ رسالة الجمعية ولينكها" style="padding:6px 8px;border:1px solid #e3eaf2;border-radius:8px;background:#fff">🔗</button>'+
          '<button data-awd="'+esc(a.id)+'" title="'+(a.withdrawn?'رجّعها للمنافسة':'اعتذرت عن الاستكمال (حجب النتيجة)')+'" style="padding:6px 8px;border:1px solid #e3eaf2;border-radius:8px;background:'+(a.withdrawn?'#e8f0fb':'#fff')+'">'+(a.withdrawn?'↩️':'💙')+'</button>'+
          '<button data-aed="'+esc(a.id)+'" style="padding:6px 8px;border:1px solid #e3eaf2;border-radius:8px;background:#fff">✏️</button></div>'}).join('')}).join('');
  }
  function aView(){
    if(A.items===null){aLoad();return '<div style="text-align:center;padding:24px;color:#5e7282">⏳ بنحمل…</div>'}
    var pub=GH+'assoc.html';
    var govs=Object.keys((A.items||[]).reduce(function(o,a){o[a.gov||UNK]=1;return o},{})).sort(function(x,y){if(x===UNK)return 1;if(y===UNK)return -1;return x.localeCompare(y,'ar')});
    var h=(A.err?'<div style="background:#fdecea;color:#b42318;border-radius:10px;padding:10px;font-size:12.5px;margin-bottom:8px">❌ '+esc(A.err)+'</div>':'')+
      '<div style="background:'+(A.live?'#e6f6ed;color:#00703a':'#fff7e6;color:#7a4b00')+';border-radius:10px;padding:10px;font-size:12.5px;margin-bottom:8px;display:flex;align-items:center;gap:8px"><b style="flex:1">'+(A.live?'✅ القايمة ظاهرة للناس في الصفحة':'⏸ القايمة مخفية عن الناس لحد ما تفتحها')+'</b>'+
      '<button id="ta-live" style="padding:7px 10px;border:0;border-radius:8px;background:'+(A.live?'#b42318':'#00a35a')+';color:#fff;font-family:Cairo,sans-serif;font-weight:800;font-size:12px">'+(A.live?'إخفاء':'إظهار للناس')+'</button></div>'+
      (function(){var L=A.items.filter(function(a){return a.late}),np=L.filter(function(a){return !a.photo&&!a.cardAt}).length,nl=L.filter(function(a){return !a.photo&&a.cardAt}).length;return L.length?'<div style="background:#e6f6ed;color:#00703a;border-radius:10px;padding:8px 10px;font-size:12.5px;margin-bottom:8px">🆕 <b>'+L.length+'</b> ترشيح إضافي من الفورم'+(np?' • <b>'+np+'</b> محتاجين كارت':'')+(nl?' • <b>'+nl+'</b> كارتهم جاهز وناقص لينكه':'')+(function(){var ws=L.filter(function(a){return a.waAt}).length;return ' • 💬 اتبعت لـ <b>'+ws+'</b> من '+L.filter(function(a){return a.phone}).length})()+'. اكتب «إضافي» في البحث تشوفهم.</div>':''})()+
      '<div style="font-size:12px;color:#1a3a6e;margin-bottom:8px">🏢 '+A.items.length+' جمعية • 📍 '+govs.filter(function(g){return g!==UNK}).length+' محافظة'+(govs.indexOf(UNK)>=0?' • ❔ '+A.items.filter(function(a){return !a.gov}).length+' غير محددة':'')+'</div>'+
      '<div style="display:flex;gap:6px;margin-bottom:8px"><a href="'+pub+'" target="_blank" style="flex:1;text-align:center;padding:9px;border-radius:10px;background:#f6a609;color:#3b2600;font-weight:800;text-decoration:none;font-size:12.5px">👁️ فتح الصفحة</a>'+
      '<button data-copy="'+esc(pub)+'" style="flex:1;padding:9px;border-radius:10px;border:1px solid #1a3a6e;background:#fff;color:#1a3a6e;font-weight:800;font-family:Cairo,sans-serif;font-size:12.5px">🔗 لينك الصفحة</button></div>'+
      '<div style="display:flex;gap:6px;margin-bottom:8px"><button id="ta-add" style="flex:1;padding:9px;border:0;border-radius:10px;background:#1a3a6e;color:#fff;font-family:Cairo,sans-serif;font-weight:800;font-size:12.5px">➕ إضافة جمعية</button>'+
      '<button data-copy="'+esc(aText())+'" style="flex:1;padding:9px;border-radius:10px;border:1px solid #1a3a6e;background:#fff;color:#1a3a6e;font-weight:800;font-family:Cairo,sans-serif;font-size:12.5px">📋 نسخ القايمة بالمحافظات</button></div>'+
      '<button data-azip="*" style="width:100%;padding:9px;border-radius:10px;border:0;background:#f6a609;color:#3b2600;font-weight:800;font-family:Cairo,sans-serif;font-size:12.5px;margin-bottom:8px">🖼️ تحميل كروت كل الجمعيات (zip بفولدرات المحافظات)</button>'+
      ((A.edits||[]).length?'<div style="background:#fff7e6;border:1px solid #f0dfb5;border-radius:10px;padding:8px 10px;margin-bottom:8px"><b style="font-size:12.5px;color:#7a4b00">✏️ طلبات تعديل من الجمعيات ('+A.edits.length+')</b>'+A.edits.map(function(e){var c=e.ch||{},ln=[];
        if(c.name)ln.push('الاسم: <s>'+esc(e.oldName)+'</s> ← <b>'+esc(c.name)+'</b>');if(c.gov!==undefined)ln.push('المحافظة: <s>'+esc(e.oldGov||UNK)+'</s> ← <b>'+esc(c.gov||UNK)+'</b>');if(c.regNo)ln.push('رقم الإشهار: <b>'+esc(c.regNo)+'</b>');
        return '<div style="background:#fff;border-radius:8px;padding:8px;margin-top:6px;font-size:12px;line-height:1.8">'+(c.name?'':'<b>'+esc(e.oldName)+'</b><br>')+ln.join('<br>')+(e.note?'<div style="color:#5e7282">📝 '+esc(e.note)+'</div>':'')+
          '<div style="color:#5e7282">📞 <a href="tel:'+esc(e.phone)+'">'+esc(e.phone)+'</a></div><div style="display:flex;gap:6px;margin-top:6px"><button data-edok="'+esc(e.id)+'" style="flex:1;padding:7px;border:0;border-radius:8px;background:#00a35a;color:#fff;font-family:Cairo,sans-serif;font-weight:800">✅ تطبيق</button><button data-edno="'+esc(e.id)+'" style="flex:1;padding:7px;border:1px solid #b42318;border-radius:8px;background:#fff;color:#b42318;font-family:Cairo,sans-serif;font-weight:800">❌ رفض</button></div></div>'}).join('')+
        '<div style="font-size:11px;color:#7a4b00;margin-top:6px">بعد تطبيق تعديل الاسم أو المحافظة، طلّع كارت جديد من 🖼️ وبدّله في الألبوم.</div></div>':'')+
      rBox()+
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
      (function(){var VV=aVotes();return VV?'<div style="font-size:11.5px;color:#5e7282;margin:4px 0">🗳️ أرقام الريأكت جنب كل جمعية من آخر نشرة محفوظة: <b>'+VV.when+'</b>'+(VV.hasPrev?' • الأخضر = الزيادة عن النشرة اللي قبلها':'')+'</div>':'<div style="font-size:11.5px;color:#5e7282;margin:4px 0">🗳️ ارفع ملف القراءة واحفظه في «📊 نشرة التصويت» عشان عدد الريأكت يظهر جنب كل جمعية.</div>'})()+'<div id="ta-chips">'+aChips()+'</div><div id="ta-list">'+aList()+'</div>';
    return h;
  }
  function aEdit(id){
    var a=id?(A.items||[]).find(function(x){return x.id===id}):{name:'',gov:'',photo:'',hidden:false};if(!a)return;
    var d=sheet(id?'✏️ تعديل الجمعية':'➕ إضافة جمعية',
      '<label style="'+LBL+'">اسم الجمعية</label><input id="ae-n" maxlength="150" style="'+INP+'" value="'+esc(a.name)+'">'+
      '<label style="'+LBL+'">المحافظة</label><select id="ae-g" style="'+INP+'"><option value="">'+UNK+'</option>'+GOVS.map(function(gv){return '<option'+(gv===a.gov?' selected':'')+'>'+gv+'</option>'}).join('')+'</select>'+
      '<label style="'+LBL+'">رقم الإشهار (اختياري)</label><input id="ae-r" dir="ltr" inputmode="numeric" style="'+INP+'" value="'+esc(a.regNo||'')+'">'+
      '<label style="'+LBL+'">لينك صورتها في الألبوم (اختياري)</label><input id="ae-p" dir="ltr" style="'+INP+';font-size:12.5px" placeholder="https://www.facebook.com/photo/..." value="'+esc(a.photo||'')+'">'+
      '<label style="display:flex;gap:8px;align-items:center;font-size:12.5px;margin-top:10px"><input id="ae-h" type="checkbox"'+(a.hidden?' checked':'')+' style="flex:none!important;width:18px!important;height:18px!important"> مخفية من الصفحة (من غير ما تتمسح)</label>'+
      '<div id="ae-m" style="font-size:12.5px;margin-top:6px"></div>'+
      '<button id="ae-s" style="'+BTN+';background:#1a3a6e">💾 حفظ</button>'+
      (id?'<button id="ae-d" style="'+BTN+';background:#fff;color:#b42318;border:1px solid #b42318">🗑️ حذف من القايمة</button>':''));
    d.querySelector('#ae-s').onclick=async function(){
      var m=d.querySelector('#ae-m'),up={action:'save',id:id||'',name:d.querySelector('#ae-n').value.trim().replace(/\s+/g,' '),gov:d.querySelector('#ae-g').value,photo:d.querySelector('#ae-p').value.trim(),hidden:d.querySelector('#ae-h').checked,regNo:d.querySelector('#ae-r').value.trim()};
      if(up.name.length<2){m.innerHTML='<span style="color:#b42318">اكتب اسم الجمعية.</span>';return}
      this.disabled=true;m.textContent='⏳ بنحفظ…';
      try{var r=await AP(up);if(id){a.name=up.name;a.gov=up.gov;a.photo=up.photo;a.hidden=up.hidden;a.regNo=up.regNo}else A.items.push({id:r.id,name:up.name,gov:up.gov,photo:up.photo,hidden:up.hidden});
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
    var mk=function(){if(a.cardAt)return;a.cardAt=Date.now();AP({action:'cardMark',ids:[a.id]}).then(function(){render()}).catch(function(){})};
    w.querySelector('#cv-dl').onclick=function(){saveBlob(b,f);mk()};
    var sh=w.querySelector('#cv-sh');if(sh)sh.onclick=function(){navigator.share({files:[new File([b],f,{type:'image/png'})]}).then(mk).catch(function(){})};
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
      var out=await z.generateAsync({type:'blob'});saveBlob(out,'كروت أفضل جمعية 2026'+(gov?' - '+gov:'')+'.zip');var mids=[];gs.forEach(function(g){(G.by[g]||[]).forEach(function(a){if(!a.hidden&&!a.cardAt){a.cardAt=Date.now();mids.push(a.id)}})});if(mids.length)AP({action:'cardMark',ids:mids}).then(function(){render()}).catch(function(){});T('✅ اتجهز '+n+' كارت')}
    catch(e){T('❌ '+e.message)}
  }

  // ---------- نشرة التصويت اليومية (من ملف الريأكتات CSV) ----------
  var R={snaps:null,cur:null,prev:null,saved:false};
  var AR=function(x){return String(x).replace(/\d/g,function(c){return '٠١٢٣٤٥٦٧٨٩'[c]})};
  var MON=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'],DAYS=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  function csvRows(t){var out=[],row=[],f='',q=false;t=String(t).replace(/^﻿/,'');
    for(var i=0;i<t.length;i++){var c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
      else if(c==='"')q=true;else if(c===','){row.push(f);f=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(f);f='';if(row.some(function(x){return x.trim()}))out.push(row);row=[]}else f+=c}
    row.push(f);if(row.some(function(x){return x.trim()}))out.push(row);return out}
  function bigr(s){var a=aKey(s),m={};for(var i=0;i<a.length-1;i++){var k=a.substr(i,2);m[k]=(m[k]||0)+1}return {m:m,n:Math.max(a.length-1,1)}}
  function sim(x,y){var A=bigr(x),B=bigr(y),c=0;for(var k in A.m)if(B.m[k])c+=Math.min(A.m[k],B.m[k]);return 2*c/(A.n+B.n)}
  function govOf(s){var t=pnorm(String(s||'')).replace(/^ال/,'').replace(/\s+/g,'');return GOVS.find(function(g){return pnorm(g).replace(/^ال/,'').replace(/\s+/g,'')===t})||String(s||'').trim()}
  function parseVotes(text){
    var L=csvRows(text);if(L.length<2)throw new Error('الملف فاضي');
    var H=L[0].map(function(h){return h.trim().toLowerCase()}),col=function(re){return H.findIndex(function(h){return re.test(h)})};
    var cg=col(/محافظ|gov/),cn=col(/جمعي|اسم|name/),cv=col(/ريأكت|رياكت|صوت|react|vote|عدد/),cl=col(/لينك|link|url/),cp=col(/post_id|pid/),cs=col(/حالة|status/);
    if(cg<0||cn<0||cv<0)throw new Error('الملف لازم يكون فيه أعمدة: المحافظة، الجمعية، عدد الريأكت');
    var items=A.items||[],used={};
    return L.slice(1).filter(function(r){return String(r[cv]||'').trim()!==''&&!(cs>=0&&/ميت|مش متاح|dead/i.test(r[cs]||''))}).map(function(r){
      var gov=govOf(r[cg]),name=String(r[cn]||'').trim(),v=parseInt(String(r[cv]||'').replace(/[٠-٩]/g,function(c){return '٠١٢٣٤٥٦٧٨٩'.indexOf(c)}).replace(/\D/g,''),10)||0;
      var pid=String(cp>=0?r[cp]:'').trim()||((String(cl>=0?r[cl]:'').match(/posts\/(\d+)/)||[])[1]||'');
      var it=pid&&items.find(function(x){return x.photo&&x.photo.indexOf(pid)>=0});
      if(!it){var best=null,bs=0;items.forEach(function(x){if((x.gov||'')!==gov||used[x.id])return;var s=sim(x.name,name);if(s>bs){bs=s;best=x}});if(bs>=0.72)it=best}
      if(it)used[it.id]=1;
      return {id:it?it.id:'',name:it?it.name:name.replace(/\s*\([^)]*[?؟]\)/,''),gov:gov,v:v,pid:pid,inc:!!it&&!it.withdrawn,wd:!!(it&&it.withdrawn),csvName:name}
    });
  }
  function revList(){try{return (localStorage.getItem('tm_assoc_review')||'').split(/[\n,،]+/).map(function(x){return x.trim()}).filter(Boolean)}catch(e){return []}}
  function rCalc(cur,prev){
    var rows=cur.rows.filter(function(r){return r.inc}),key=function(r){return r.id||r.gov+'|'+r.name},RV=revList();
    rows.forEach(function(r){r.rev=RV.some(function(t){return r.name.indexOf(t)>=0})});
    var pv={};if(prev)prev.rows.filter(function(r){return r.inc}).forEach(function(r){pv[key(r)]=r.v});
    var tot=0,govs={},gact={};rows.forEach(function(r){tot+=r.v;govs[r.gov]=1;if(r.v)gact[r.gov]=1});
    var ptot=null;if(prev){ptot=0;for(var k in pv)ptot+=pv[k]}
    rows.forEach(function(r){r.dv=prev?r.v-(pv[key(r)]||0):0});
    var top=rows.slice().sort(function(a,b){return b.v-a.v}).slice(0,10);
    var G=Object.keys(govs).sort(function(a,b){return a.localeCompare(b,'ar')});
    var lead=G.filter(function(g){return gact[g]}).map(function(g){var L=rows.filter(function(r){return r.gov===g}).sort(function(a,b){return b.v-a.v});return {gov:g,v:L[0].v,tie:L.filter(function(r){return r.v===L[0].v})}}).sort(function(a,b){return b.v-a.v});
    var jump=prev?rows.slice().sort(function(a,b){return b.dv-a.dv}).filter(function(r){return r.dv>0}).slice(0,3):[];
    var st=new Date(cur.stamp),left=Math.max(0,Math.round((new Date(2026,11,31)-new Date(st.getFullYear(),st.getMonth(),st.getDate()))/864e5));
    var h=st.getHours(),when=DAYS[st.getDay()]+' '+AR(st.getDate())+' '+MON[st.getMonth()]+' • '+AR(h%12||12)+':'+AR(String(st.getMinutes()).padStart(2,'0'))+' '+(h<12?'ص':'م');
    return {rows:rows,tot:tot,ptot:ptot,active:rows.filter(function(r){return r.v}).length,n:rows.length,G:G,gact:Object.keys(gact),zero:G.filter(function(g){return !gact[g]}),top:top,lead:lead,jump:jump,left:left,when:when,prev:!!prev}
  }
  function rPost(c){var md=['🥇','🥈','🥉','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣','🔟'],L=['📊 نشرة التصويت | أفضل جمعية 2026','📅 '+c.when,'','🗳️ '+c.tot+' ريأكت لحد دلوقتي'+(c.prev&&c.tot>c.ptot?' (+'+(c.tot-c.ptot)+' من آخر نشرة)':'')+' • '+c.active+' جمعية عليها أصوات • فاضل '+c.left+' يوم','','🔥 أعلى 10 جمعيات:'];
    c.top.forEach(function(r,i){L.push(md[i]+' '+r.name+' ('+r.gov+'): '+r.v+(r.rev?' ⏸️ تحت المراجعة':(r.dv>0?' ⬆️'+r.dv:'')))});
    if(c.jump.length)L.push('','🚀 أكبر قفزة من آخر نشرة: '+c.jump[0].name+' ('+c.jump[0].gov+') +'+c.jump[0].dv);
    if(c.zero.length)L.push('','👀 محافظات لسه على صفر: '+c.zero.join(' • '),'جمعيات المحافظات دي.. لقب «بطل المحافظة» لسه مفتوح لأي حد!');
    L.push('','🔎 دوّر على جمعيتك وادعمها بريأكت على كارتها:',GH+'assoc.html','','⚠️ الأرقام قراءة لحظية، والنتيجة الرسمية بعد قفل التصويت 31 ديسمبر الساعة 11:59 بالليل');return L.join('\n')}
  // اسم الجمعية في كارت أبطال المحافظات: بنصغّر الخط شوية، ولو لسه طويل بنقسمه على سطرين بدل ما يتقطع بـ «…»
  function fitName(x,t,w,fs,H){var f,i;
    for(f=fs;f>=Math.max(20,fs-6);f-=2){x.font='700 '+f+'px Cairo';if(x.measureText(t).width<=w)return {fs:f,lines:[t]}}
    var words=t.split(/\s+/);
    for(f=Math.min(fs-2,Math.floor((H-6)/2.3));f>=16;f-=1){x.font='700 '+f+'px Cairo';
      for(i=Math.ceil(words.length/2);i<words.length;i++){var a=words.slice(0,i).join(' '),b=words.slice(i).join(' ');if(x.measureText(a).width<=w&&x.measureText(b).width<=w)return {fs:f,lines:[a,b]}}
      for(i=Math.ceil(words.length/2)-1;i>0;i--){var a2=words.slice(0,i).join(' '),b2=words.slice(i).join(' ');if(x.measureText(a2).width<=w&&x.measureText(b2).width<=w)return {fs:f,lines:[a2,b2]}}}
    f=Math.max(16,Math.min(fs-2,Math.floor((H-6)/2.3)));x.font='700 '+f+'px Cairo';
    var half=Math.ceil(words.length/2);return {fs:f,lines:[ell(x,words.slice(0,half).join(' '),w),ell(x,words.slice(half).join(' '),w)].filter(Boolean)};
  }
  function ell(x,t,w){if(x.measureText(t).width<=w)return t;while(t.length>1&&x.measureText(t+'…').width>w)t=t.slice(0,-1);return t+'…'}
  // ---------- 📊 نشرة المتطوعين اليومية (أعلى 10 + الجهات + المحافظات) ----------
  var VB={snaps:null,cmp:'',err:'',open:false};
  function vOrg(o){var t=String(o||'').replace(/[ًٌٍَُِّْـ]/g,'').replace(/ة/g,'ه').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/[٠-٩]/g,function(c){return '٠١٢٣٤٥٦٧٨٩'.indexOf(c)});
    var F=[[/صناع الحيا/,'صناع الحياة'],[/2030/,'شباب 2030 للتنمية'],[/فرسان الخير/,'فرسان الخير'],[/حياه كريمه/,'حياة كريمة'],[/كاريتاس|كريتاس/,'كاريتاس مصر'],[/مكافحه.*الادمان|علاج الادمان/,'صندوق مكافحة وعلاج الإدمان'],[/مستقبلنا حلمنا/,'مستقبلنا حلمنا'],[/الهلال الاحمر/,'الهلال الأحمر المصري'],[/^(جمعيه |مؤسسه )?رساله/,'رسالة'],[/بنك الطعام/,'بنك الطعام المصري'],[/مصر الخير/,'مصر الخير'],[/غيث/,'مؤسسة غيث'],[/انا مصري/,'أنا مصري للتنمية'],[/المجلس الوطن/,'المجلس الوطني للتنمية والتدريب']];
    for(var i=0;i<F.length;i++)if(F[i][0].test(t))return F[i][1];var r=String(o||'').trim();return r.length<3?'':r}
  function vNow(){var d=new Date(),p=function(n){return String(n).padStart(2,'0')};return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes())}
  function vWhen(st){var d=new Date(st),h=d.getHours();return d.getDate()+' '+MON[d.getMonth()]+' '+(h%12||12)+':'+String(d.getMinutes()).padStart(2,'0')+(h<12?' ص':' م')}
  async function vLoadSnaps(){try{var r=await PA({action:'volSnapList',poll:VOL});VB.snaps=r.snaps||[];VB.err=''}catch(e){VB.snaps=[];VB.err=fnErr(e)}
    if(!VB.cmp){var lim=Date.now()-12*3600e3,o=VB.snaps.find(function(s){return new Date(s.stamp).getTime()<=lim})||VB.snaps[0];VB.cmp=o?o.stamp:''}if(S.view==='vol')render()}
  function vCalc(){var L=(S.vols||[]).filter(function(c){return c.active!==false}),snap=(VB.snaps||[]).find(function(s){return s.stamp===VB.cmp}),pm={};
    if(snap)snap.rows.forEach(function(r){pm[r.id]=r.n});
    var rows=L.map(function(c){var n=c.n||0;return {id:c.id,name:String(c.name||'').trim(),org:vOrg(c.org),gov:c.gov||c.field||'',n:n,d:snap&&pm[c.id]!==undefined?n-pm[c.id]:(snap?n:null)}});
    rows.sort(function(a,b){return b.n-a.n});var top=rows.slice(0,10);
    var rk=snap?rows.filter(function(r){return r.d>0}).sort(function(a,b){return b.d-a.d}).slice(0,3):[];
    var rkTop=top.filter(function(r){return r.d>=15}).sort(function(a,b){return b.d-a.d}).slice(0,2);
    var O={},G={};rows.forEach(function(r){if(r.org){var o=O[r.org]=O[r.org]||{name:r.org,c:0,n:0};o.c++;o.n+=r.n}if(r.gov){var g2=G[r.gov]=G[r.gov]||{name:r.gov,c:0,n:0};g2.c++;g2.n+=r.n}});
    var orgs=Object.keys(O).map(function(k){return O[k]}).sort(function(a,b){return b.c-a.c||b.n-a.n}),govs=Object.keys(G).map(function(k){return G[k]}).sort(function(a,b){return b.c-a.c||b.n-a.n});
    var tot=rows.reduce(function(a,r){return a+r.n},0),ptot=snap?snap.rows.reduce(function(a,r){return a+r.n},0):null;
    var end=new Date('2026-12-31T23:59:00'),left=Math.max(0,Math.ceil((end-new Date())/864e5));
    return {rows:rows,top:top,rk:rk,rkTop:rkTop,orgs:orgs,govs:govs,tot:tot,dt:ptot==null?null:tot-ptot,cnt:rows.length,act:rows.filter(function(r){return r.n>0}).length,zero:rows.filter(function(r){return !r.n}).length,left:left,snap:snap,when:vWhen(vNow())}}
  function vPost(c){var md=['🥇','🥈','🥉','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣','🔟'],L=[];
    L.push('🙋 حصاد مسابقة أفضل متطوع 2026');L.push('🕘 قراءة '+c.when);L.push('');
    L.push('🗳️ '+c.tot+' صوت لحد دلوقتي'+(c.dt>0?'.. +'+c.dt+' من آخر قراءة! 🚀':''));
    L.push('👥 '+c.cnt+' متطوع ومتطوعة • '+c.act+' عليهم أصوات • فاضل '+c.left+' يوم ⏳');L.push('');
    if(c.rk.length){L.push('🚀 طالعين زي الصاروخ:');c.rk.forEach(function(r){L.push('• '+r.name+' ('+(r.org?r.org+' • ':'')+r.gov+'): +'+r.d)});L.push('')}
    if(c.rkTop.length)L.push('🔥 في المنافسة: '+c.rkTop.map(function(r){return r.name+' (+'+r.d+')'}).join(' و')+' طالعين زي الصاروخ 🚀');
    L.push('🏆 أعلى 10 متطوعين:');c.top.forEach(function(r,i){L.push(md[i]+' '+r.name+' | '+(r.org||'—')+' | '+r.gov+': '+r.n+(r.d>0?' (+'+r.d+')':''))});L.push('');
    L.push('🏢 الجهات اللي سابقة في المسابقة:');c.orgs.slice(0,5).forEach(function(o,i){L.push(md[i]+' '+o.name+': '+o.c+' '+(o.c>=3&&o.c<=10?'متطوعين':'متطوع')+' • '+o.n+' صوت')});
    L.push('👀 وفين باقي الجهات؟ المسابقة مفتوحة لكل متطوع من أي جمعية أو مؤسسة، والترتيب بيتغير كل يوم 🔥');L.push('');
    L.push('📍 المحافظات: '+c.govs.slice(0,4).map(function(g2){return g2.name+' ('+g2.c+' متطوع)'}).join(' • '));L.push('');
    if(c.zero)L.push('💡 ولسه '+c.zero+' متطوع ما جالهمش ولا صوت.. يعني أي متطوع ممكن يقلب الترتيب!');
    L.push('⏰ التسجيل والتصويت لحد 31 ديسمبر الساعة 11:59 بالليل');L.push('');L.push('📌 إزاي تشارك أو تصوّت؟ الشرح في أول تعليق 👇');L.push('');L.push('🔗 سجّل أو صوّت من هنا:');L.push(GH+'volunteer.html');
    return L.join('\n')}
  async function vImg(c){
    try{await Promise.all(['900 60px Cairo','700 30px Cairo'].map(function(f){return document.fonts.load(f,'أبج')}))}catch(e){}
    var cv=document.createElement('canvas');cv.width=1080;cv.height=1350;var x=cv.getContext('2d');x.direction='rtl';x.textBaseline='middle';
    var gr=x.createLinearGradient(0,0,700,1350);gr.addColorStop(0,'#1a3a6e');gr.addColorStop(1,'#0c2347');x.fillStyle=gr;x.fillRect(0,0,1080,1350);
    var T=function(t,X,Y,font,col,al){x.font=font;x.fillStyle=col;x.textAlign=al||'right';x.fillText(t,X,Y)};
    T('🙋 أفضل متطوع 2026 • نشرة التصويت',1020,72,'700 30px Cairo','#f6a609');T('مين في المقدمة النهارده؟',1020,138,'900 56px Cairo','#fff');T('🕘 آخر قراءة '+c.when,1020,198,'700 27px Cairo','rgba(255,255,255,.85)');
    var tl=[[AR(c.tot),'إجمالي الأصوات'],[AR(c.cnt),'متطوع مشارك'],[AR(c.orgs.length),'جهة تطوع'],[AR(c.left),'يوم على القفل']];
    tl.forEach(function(t,i){var X=1020-i*244-226;rr(x,X,236,226,108,22);x.fillStyle='rgba(255,255,255,.08)';x.fill();T(t[0],X+113,278,'900 46px Cairo','#f6c15a','center');T(t[1],X+113,322,'700 22px Cairo','rgba(255,255,255,.9)','center')});
    if(c.dt>0)T('▲ '+AR(c.dt)+' عن آخر قراءة',1020-113,362,'900 20px Cairo','#7ee2a8','center');
    T('🔥 أعلى 10 متطوعين',1020,402,'900 34px Cairo','#fff');
    var mx=(c.top[0]&&c.top[0].n)||1,RH=84,rkIds=c.rkTop.map(function(r){return r.id});
    c.top.forEach(function(r,i){var Y=432+i*RH,H=RH-8;rr(x,60,Y,960,H,18);x.fillStyle='#fff';x.fill();x.save();rr(x,60,Y,960,H,18);x.clip();var w=960*r.n/mx;x.fillStyle='#fff3d6';x.fillRect(1020-w,Y,w,H);x.restore();
      x.beginPath();x.arc(972,Y+H/2,25,0,7);x.fillStyle='#f6a609';x.fill();T(AR(i+1),972,Y+H/2+3,'900 28px Cairo','#0c2347','center');
      x.font='900 29px Cairo';T(ell(x,r.name+(rkIds.indexOf(r.id)>-1?' 🚀':''),660),928,Y+26,'900 29px Cairo','#14243d');
      x.font='700 21px Cairo';T(ell(x,(r.org?'🏢 '+r.org+'   ':'')+'📍 '+r.gov+(r.d>0?'   ▲ '+AR(r.d):''),700),928,Y+59,'700 21px Cairo','#5b6675');
      T(AR(r.n),140,Y+28,'900 40px Cairo','#1a3a6e','center');T('صوت',140,Y+60,'700 19px Cairo','#5b6675','center')});
    T('متطوعك محتاج صوتك! ادخل وصوّت له ❤️',540,1290,'900 28px Cairo','#f6c15a','center');
    T('قراءة لحظية • التصويت لحد 31 ديسمبر 11:59 م • تنمويين مصر',540,1328,'700 20px Cairo','rgba(255,255,255,.75)','center');
    return cv}
  function vBox(){if(VB.snaps===null){vLoadSnaps();}var c=vCalc(),B='padding:9px;border:0;border-radius:10px;font-family:Cairo,sans-serif;font-weight:800;font-size:12.5px;';
    return '<details id="vb-d"'+(VB.open?' open':'')+' style="background:#fff7e6;border:1px solid #f3d9a4;border-radius:10px;padding:8px 10px;margin-bottom:8px"><summary style="font-weight:800;color:#7a4b00;font-size:13px;cursor:pointer">📊 نشرة المتطوعين اليومية (أعلى 10 + الجهات)</summary>'+
      (VB.err?'<div style="color:#b42318;font-size:12px;margin:6px 0">❌ '+esc(VB.err)+'</div>':'')+
      '<div style="font-size:12px;color:#5e7282;margin:6px 0">الأرقام لحظية من التطبيق. الزيادة بتتحسب من القراءة المحفوظة اللي تختارها. بعد ما تنشر، دوس «💾 احفظ قراءة دلوقتي» علشان تبقى أساس نشرة بكره.</div>'+
      '<label style="font-size:12px;font-weight:800;color:#1a3a6e">قارن بقراءة:</label> <select id="vb-cmp" style="padding:6px;border:1px solid #cdd8e4;border-radius:8px;font-family:Cairo,sans-serif;font-size:12px">'+
        ((VB.snaps||[]).length?VB.snaps.map(function(s){return '<option value="'+esc(s.stamp)+'"'+(s.stamp===VB.cmp?' selected':'')+'>'+esc(vWhen(s.stamp))+'</option>'}).join(''):'<option value="">لسه مفيش قراءات محفوظة</option>')+'</select>'+
      '<div style="font-size:12.5px;margin:8px 0;line-height:1.8">🗳️ <b>'+c.tot+'</b> صوت'+(c.dt!=null?' (<b style="color:#00a35a">+'+c.dt+'</b>)':'')+' • 👥 '+c.cnt+' متطوع • 🏢 '+c.orgs.length+' جهة'+
        (c.rk.length?'<br>🚀 '+c.rk.map(function(r){return esc(r.name)+' <b style="color:#00a35a">+'+r.d+'</b>'}).join(' • '):'')+'</div>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap"><button id="vb-img" style="'+B+'flex:1 1 45%;background:#1a3a6e;color:#fff">🖼️ صورة أعلى 10</button><button id="vb-post" style="'+B+'flex:1 1 45%;background:#f6a609;color:#3b2600">📋 نسخ البوست</button>'+
      '<button id="vb-save" style="'+B+'flex:1 1 100%;background:#00a35a;color:#fff">💾 احفظ قراءة دلوقتي</button></div><div id="vb-out" style="margin-top:8px"></div></details>'}
  function vBind(){var d=g('vb-d');if(!d)return;d.ontoggle=function(){VB.open=d.open};
    var cm=g('vb-cmp');if(cm)cm.onchange=function(){VB.cmp=cm.value;render()};
    g('vb-post').onclick=function(){var t=vPost(vCalc());try{navigator.clipboard.writeText(t).then(function(){T('📋 اتنسخ البوست')},function(){prompt('انسخ البوست',t)})}catch(e){prompt('انسخ البوست',t)}
      g('vb-out').innerHTML='<textarea style="width:100%;min-height:220px;font-family:Cairo,sans-serif;font-size:12px;border:1px solid #cdd8e4;border-radius:8px;padding:8px;box-sizing:border-box">'+esc(t)+'</textarea>'};
    g('vb-img').onclick=async function(){var b=this;b.disabled=true;try{var cv=await vImg(vCalc()),u=cv.toDataURL('image/png');var a=document.createElement('a');a.href=u;a.download='نشرة المتطوعين - '+vNow().replace('T',' ').replace(':','-')+'.png';document.body.appendChild(a);a.click();a.remove();
      g('vb-out').innerHTML='<img src="'+u+'" style="width:100%;border-radius:10px">'}catch(e){T('❌ '+e.message)}b.disabled=false};
    g('vb-save').onclick=async function(){var b=this,st=vNow();if(!confirm('نحفظ أرقام دلوقتي ('+vWhen(st)+') كقراءة؟ هتبقى أساس الزيادة في نشرة بكره.'))return;b.disabled=true;
      try{await PA({action:'volSnapSave',poll:VOL,stamp:st,rows:(S.vols||[]).map(function(c){return {id:c.id,n:c.n||0}})});T('💾 اتحفظت القراءة');VB.snaps=null;VB.cmp='';vLoadSnaps()}catch(e){T('❌ '+fnErr(e));b.disabled=false}}}
  async function rImg(c,which){
    try{await Promise.all(['900 60px Cairo','700 30px Cairo'].map(function(f){return document.fonts.load(f,'أبج')}))}catch(e){}
    var cv=document.createElement('canvas');cv.width=1080;cv.height=1350;var x=cv.getContext('2d');x.direction='rtl';x.textBaseline='middle';
    var gr=x.createLinearGradient(0,0,700,1350);gr.addColorStop(0,'#1a3a6e');gr.addColorStop(1,'#0c2347');x.fillStyle=gr;x.fillRect(0,0,1080,1350);
    var T=function(t,X,Y,font,col,al){x.font=font;x.fillStyle=col;x.textAlign=al||'right';x.fillText(t,X,Y)};
    if(which===1){
      T('🏆 أفضل جمعية 2026 • نشرة التصويت',1020,72,'700 30px Cairo','#f6a609');T('مين في المقدمة النهارده؟',1020,138,'900 56px Cairo','#fff');T('🕘 آخر قراءة '+c.when,1020,198,'700 27px Cairo','rgba(255,255,255,.85)');
      var tl=[[AR(c.tot),'إجمالي الريأكتات'],[AR(c.active)+'/'+AR(c.n),'جمعية عليها صوت'],[AR(c.gact.length)+'/'+AR(c.G.length),'محافظة بدأت'],[AR(c.left),'يوم على القفل']];
      tl.forEach(function(t,i){var X=1020-i*244-226;rr(x,X,236,226,108,22);x.fillStyle='rgba(255,255,255,.08)';x.fill();T(t[0],X+113,278,'900 46px Cairo','#f6c15a','center');T(t[1],X+113,322,'700 22px Cairo','rgba(255,255,255,.9)','center')});
      if(c.prev&&c.tot>c.ptot){T('▲ '+AR(c.tot-c.ptot)+' عن آخر نشرة',1020-113,362,'900 20px Cairo','#7ee2a8','center')}
      T('🔥 أعلى 10 جمعيات على مستوى مصر',1020,402,'900 34px Cairo','#fff');
      var mx=(c.top[0]&&c.top[0].v)||1,RH=84;
      c.top.forEach(function(r,i){var Y=432+i*RH,H=RH-8;rr(x,60,Y,960,H,18);x.fillStyle='#fff';x.fill();x.save();rr(x,60,Y,960,H,18);x.clip();var w=960*r.v/mx;x.fillStyle=r.rev?'#eef0f4':'#fff3d6';x.fillRect(1020-w,Y,w,H);x.restore();
        x.beginPath();x.arc(972,Y+H/2,25,0,7);x.fillStyle='#f6a609';x.fill();T(AR(i+1),972,Y+H/2+3,'900 28px Cairo','#0c2347','center');
        x.font='900 30px Cairo';T(ell(x,r.name,r.rev?640:700),928,Y+27,'900 30px Cairo','#14243d');
        T('📍 '+r.gov+(!r.rev&&r.dv>0?'   ▲ '+AR(r.dv):''),928,Y+60,'700 22px Cairo','#5b6675');
        if(r.rev){T(AR(r.v),140,Y+25,'900 36px Cairo','#1a3a6e','center');rr(x,76,Y+44,128,26,13);x.fillStyle='#f6a609';x.fill();T('تحت المراجعة',140,Y+58,'900 17px Cairo','#14243d','center')}
        else{T(AR(r.v),140,Y+28,'900 40px Cairo','#1a3a6e','center');T('ريأكت',140,Y+60,'700 19px Cairo','#5b6675','center')}});
      T('جمعيتك محتاجة صوتك! افتح كارتها واعمل ريأكت ❤️',540,1290,'900 28px Cairo','#f6c15a','center');
      T('قراءة لحظية • النتيجة الرسمية بعد قفل التصويت 31 ديسمبر 11:59 م',540,1328,'700 20px Cairo','rgba(255,255,255,.75)','center');
    }else{
      var half=Math.ceil(c.lead.length/2),two=c.lead.length>12,part=which===3?2:1,LD=two?(part===1?c.lead.slice(0,half):c.lead.slice(half)):c.lead,showZ=!two||part===2;
      T('🥇 أفضل جمعية 2026 • أبطال المحافظات'+(two?' ('+AR(part)+'/٢)':''),1020,80,'700 30px Cairo','#f6a609');T('مين متصدر محافظتك؟',1020,150,'900 54px Cairo','#fff');T('🕘 آخر قراءة '+c.when,1020,215,'700 28px Cairo','rgba(255,255,255,.85)');
      var n=LD.length,zl=showZ&&c.zero.length?Math.ceil(c.zero.length/4):0,avail=1010-(zl?110+zl*52:0),rh=Math.min(96,Math.floor(avail/Math.max(n,1))),Y=262,fs=Math.max(22,Math.min(34,rh-34));
      x.font='900 '+fs+'px Cairo';var gw=0;LD.forEach(function(l){gw=Math.max(gw,x.measureText(l.gov).width)});var nx=1000-gw-28;
      LD.forEach(function(l){var H=rh-10,cy=Y+H/2+2,rv=l.tie.some(function(r){return r.rev}),big=H>70;rr(x,60,Y,960,H,18);x.fillStyle='rgba(255,255,255,.08)';x.fill();
        T(l.gov,1000,cy,'900 '+fs+'px Cairo','#f6c15a');
        var nm=l.tie.map(function(r){return r.name}).join(' / '),nw=nx-(rv&&!big?320:(l.tie.length>1?300:200)),ft=fitName(x,nm,nw,fs,H);
        if(ft.lines.length===1)T(ft.lines[0],nx,cy,'700 '+ft.fs+'px Cairo','#fff');
        else{var lh=ft.fs*1.18;T(ft.lines[0],nx,cy-lh/2,'700 '+ft.fs+'px Cairo','#fff');T(ft.lines[1],nx,cy+lh/2,'700 '+ft.fs+'px Cairo','#fff')}
        if(rv){if(big){T(AR(l.v),134,cy-15,'900 '+fs+'px Cairo','#fff','center');rr(x,74,cy+6,120,28,14);x.fillStyle='#f6a609';x.fill();T('تحت المراجعة',134,cy+21,'900 17px Cairo','#14243d','center')}
          else{T(AR(l.v),120,cy,'900 '+fs+'px Cairo','#fff','center');rr(x,180,cy-14,124,28,14);x.fillStyle='#f6a609';x.fill();T('تحت المراجعة',242,cy+1,'900 17px Cairo','#14243d','center')}}
        else{if(l.tie.length>1)T('(تعادل)',282,cy,'900 '+(fs-4)+'px Cairo','#f6c15a');T(AR(l.v),120,cy,'900 '+fs+'px Cairo','#fff','center')}
        Y+=rh});
      if(showZ&&c.zero.length){Y+=14;var chips=[],cx=1000-4,cy2=Y+96,lines=1;x.font='700 26px Cairo';
        c.zero.forEach(function(z){var w=x.measureText(z).width+36;if(cx-w<80){cx=1000-4;cy2+=52;lines++}chips.push([z,cx,cy2,w]);cx-=w+10});
        var bh=100+lines*52;x.save();x.setLineDash([10,8]);x.lineWidth=2;x.strokeStyle='#f6a609';rr(x,60,Y,960,bh,22);x.fillStyle='rgba(246,166,9,.12)';x.fill();x.stroke();x.restore();
        T('⏳ محافظات مستنية أول صوت.. اللقب لسه مفتوح!',1000,Y+42,'900 28px Cairo','#f6c15a');
        chips.forEach(function(ch){rr(x,ch[1]-ch[3],ch[2]-20,ch[3],42,21);x.fillStyle='rgba(255,255,255,.12)';x.fill();T(ch[0],ch[1]-18,ch[2]+2,'700 26px Cairo','#fff')})}
      T('الترتيب الحالي بس، وبيتغير لحد قفل التصويت 31 ديسمبر 11:59 م',540,1310,'700 20px Cairo','rgba(255,255,255,.75)','center');
    }
    return cv;
  }
  function SK(s){return String((s&&(s.stamp||(s.day+'T12:00')))||'').slice(0,16)}
  function SL(s){var k=SK(s);return k.slice(0,10)+' '+k.slice(11,16)}
  async function rLoadSnaps(){try{var r=await AP({action:'snapList'});R.snaps=r.snaps||[]}catch(e){R.snaps=[];R.err=aErr(e)}if(S.view==='assoc')render()}
  // كل قراءة نشرة لوحدها حسب تاريخها وساعتها (مش يوم واحد لكل تاريخ)، علشان قرايتين في نفس اليوم ما يمسحوش بعض
  function prevOf(st){st=String(st||'');if(st.length<=10)st+='T23:59';return (R.snaps||[]).filter(function(s){return SK(s)<st}).sort(function(a,b){return SK(a)<SK(b)?1:-1})[0]||null}
  function rBox(){
    if(R.snaps===null)rLoadSnaps();
    var now=new Date(),loc=new Date(now-now.getTimezoneOffset()*6e4).toISOString().slice(0,16);
    var h='<details id="ta-rep"'+(R.cur?' open':'')+' style="background:#f4f8fc;border:1px solid #dbe6f1;border-radius:10px;padding:8px 10px;margin-bottom:8px"><summary style="font-weight:800;color:#1a3a6e;font-size:12.5px;cursor:pointer">📊 نشرة التصويت اليومية'+(R.snaps&&R.snaps.length?' ('+R.snaps.length+' نشرة محفوظة)':'')+'</summary>'+
      '<p style="font-size:11.5px;color:#5e7282;margin:6px 0;line-height:1.8">ارفع ملف الريأكتات (CSV) بتاع النهارده، وهيطلعلك الداشبورد والصورتين ونص البوست. الأرقام دي للأدمن بس، ومش بتظهر في صفحة الجمعيات.</p>'+
      '<label style="'+LBL+'">وقت القراءة</label><input id="tr-t" type="datetime-local" style="'+INP+'" value="'+(R.cur?R.cur.stamp.slice(0,16):loc)+'">'+
      '<label style="'+LBL+'">ملف الريأكتات</label><input id="tr-f" type="file" accept=".csv,text/csv" style="'+INP+';font-size:12px">'+
      (R.snaps&&R.snaps.length?'<label style="'+LBL+'">أو افتح نشرة قديمة</label><select id="tr-old" style="'+INP+'"><option value="">—</option>'+R.snaps.slice().sort(function(a,b){return SK(a)<SK(b)?1:-1}).map(function(s){return '<option value="'+SK(s)+'"'+(R.cur&&SK(R.cur)===SK(s)&&R.saved?' selected':'')+'>'+SL(s)+'</option>'}).join('')+'</select>':'')+
      '<div id="tr-out">'+(R.cur?rDash():'')+'</div></details>';
    return h;
  }
  function rDash(){
    var c=rCalc(R.cur,R.prev),un=R.cur.rows.filter(function(r){return !r.id});
    var tile=function(v,l){return '<div style="flex:1;background:#fff;border:1px solid #e3eaf2;border-radius:10px;padding:8px;text-align:center"><b style="display:block;font-size:20px;color:#1a3a6e">'+v+'</b><small style="font-size:11px;color:#5e7282">'+l+'</small></div>'};
    var h='<div style="font-size:12px;color:#1a3a6e;margin:10px 0 6px;font-weight:800">🕘 '+esc(c.when)+(R.prev?' • مقارنة بنشرة '+esc(R.prev.day):' • أول نشرة (مفيش مقارنة)')+(R.saved?' • ✅ محفوظة':' • ⚠️ لسه ما اتحفظتش')+'</div>'+
      '<div style="display:flex;gap:6px;margin-bottom:8px">'+tile(c.tot+(c.prev&&c.tot>c.ptot?' <span style="color:#00a35a;font-size:12px">+'+(c.tot-c.ptot)+'</span>':''),'ريأكت')+tile(c.active+'/'+c.n,'جمعية عليها صوت')+tile(c.gact.length+'/'+c.G.length,'محافظة بدأت')+tile(c.left,'يوم فاضل')+'</div>'+
      '<label style="display:block;font-size:12px;color:#1a3a6e;font-weight:800;margin:6px 0 3px">⏸️ جمعيات تحت المراجعة (اسم أو جزء منه، كل واحدة في سطر)</label><textarea id="tr-rev" style="width:100%;box-sizing:border-box;min-height:46px;border:1px solid #d6e0ea;border-radius:8px;padding:6px;font-family:Cairo,sans-serif;font-size:12.5px;margin-bottom:6px">'+esc(revList().join('\n'))+'</textarea>'+'<b style="font-size:12.5px;color:#1a3a6e">🔥 أعلى 10</b>'+c.top.map(function(r,i){return '<div style="display:flex;gap:8px;align-items:center;background:#fff;border:1px solid #e3eaf2;border-radius:8px;padding:6px 8px;margin-top:4px;font-size:12.5px"><b>'+(i+1)+'</b><span style="flex:1">'+esc(r.name)+' <small style="color:#5e7282">'+esc(r.gov)+'</small></span><b>'+r.v+'</b>'+(r.rev?'<small style="color:#b26b00;font-weight:800">تحت المراجعة</small>':'')+(r.dv>0?'<small style="color:#00a35a">+'+r.dv+'</small>':'')+'</div>'}).join('')+
      (c.jump.length?'<div style="margin-top:8px;font-size:12.5px">🚀 <b>أكبر قفزة:</b> '+c.jump.map(function(r){return esc(r.name)+' (+'+r.dv+')'}).join('، ')+'</div>':'')+
      '<div style="margin-top:8px;font-size:12.5px"><b style="color:#1a3a6e">🥇 أبطال المحافظات:</b> '+c.lead.map(function(l){return esc(l.gov)+': '+l.tie.map(function(r){return esc(r.name)}).join(' / ')+' ('+l.v+')'}).join(' • ')+'</div>'+
      (c.zero.length?'<div style="margin-top:6px;font-size:12.5px;color:#b42318">👀 على صفر: '+c.zero.map(esc).join('، ')+'</div>':'')+
      (un.length?'<div style="margin-top:8px;background:#fff7e6;border-radius:8px;padding:8px;font-size:12px"><b>⚠️ '+un.length+' كارت في الملف مش موجودين في قايمة التطبيق</b> (مش محسوبين إلا لو علّمت عليهم):'+un.map(function(r){var k=R.cur.rows.indexOf(r);return '<label style="display:flex;gap:6px;align-items:center;margin-top:4px"><input type="checkbox" data-trinc="'+k+'"'+(r.inc?' checked':'')+' style="flex:none!important;width:16px!important;height:16px!important"> '+esc(r.csvName)+' <small>('+esc(r.gov)+' • '+r.v+')</small></label>'}).join('')+'</div>':'')+
      '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">'+
      '<button id="tr-save" style="flex:1 1 45%;padding:9px;border:0;border-radius:10px;background:#00a35a;color:#fff;font-family:Cairo,sans-serif;font-weight:800;font-size:12.5px">💾 حفظ النشرة</button>'+
      '<button id="tr-post" style="flex:1 1 45%;padding:9px;border:1px solid #1a3a6e;border-radius:10px;background:#fff;color:#1a3a6e;font-family:Cairo,sans-serif;font-weight:800;font-size:12.5px">📋 نسخ نص البوست</button>'+
      '<button data-trimg="1" style="flex:1 1 45%;padding:9px;border:0;border-radius:10px;background:#1a3a6e;color:#fff;font-family:Cairo,sans-serif;font-weight:800;font-size:12.5px">🖼️ صورة أعلى 10</button>'+
      (c.lead.length>12?'<button data-trimg="2" style="flex:1 1 45%;padding:9px;border:0;border-radius:10px;background:#1a3a6e;color:#fff;font-family:Cairo,sans-serif;font-weight:800;font-size:12.5px">🖼️ أبطال المحافظات ١/٢</button><button data-trimg="3" style="flex:1 1 45%;padding:9px;border:0;border-radius:10px;background:#1a3a6e;color:#fff;font-family:Cairo,sans-serif;font-weight:800;font-size:12.5px">🖼️ أبطال المحافظات ٢/٢</button>':'<button data-trimg="2" style="flex:1 1 45%;padding:9px;border:0;border-radius:10px;background:#1a3a6e;color:#fff;font-family:Cairo,sans-serif;font-weight:800;font-size:12.5px">🖼️ صورة أبطال المحافظات</button>')+
      '<button id="tr-links" style="flex:1 1 100%;padding:9px;border:1px solid #e3eaf2;border-radius:10px;background:#fff;color:#1a3a6e;font-family:Cairo,sans-serif;font-weight:800;font-size:12px">🔗 حدّث لينكات كروت الجمعيات من الملف</button></div>';
    return h;
  }
  function rBind(){
    var f=g('tr-f');if(f)f.onchange=function(){var file=f.files[0];if(!file)return;var rd=new FileReader();rd.onload=function(){
      try{var t=g('tr-t').value||new Date().toISOString().slice(0,16);var rows=parseVotes(rd.result);R.cur={day:t.slice(0,10),stamp:t,rows:rows};R.prev=prevOf(SK(R.cur));R.saved=false;render();T('✅ اتقرا '+rows.length+' كارت')}catch(e){T('❌ '+e.message)}};rd.readAsText(file,'utf-8')};
    var o=g('tr-old');if(o)o.onchange=function(){var s=(R.snaps||[]).find(function(x){return SK(x)===o.value});if(!s)return;R.cur={day:s.day,stamp:s.stamp||s.day+'T12:00',rows:s.rows};R.prev=prevOf(SK(s));R.saved=true;render()};
    var rv=g('tr-rev');if(rv)rv.onchange=function(){try{localStorage.setItem('tm_assoc_review',rv.value)}catch(e){}render()};
    document.querySelectorAll('[data-trinc]').forEach(function(c){c.onchange=function(){R.cur.rows[+c.dataset.trinc].inc=c.checked;R.saved=false;render()}});
    var sv=g('tr-save');if(sv)sv.onclick=async function(){this.disabled=true;try{await AP({action:'snapSave',day:R.cur.day,stamp:R.cur.stamp,rows:R.cur.rows});R.saved=true;
      R.snaps=(R.snaps||[]).filter(function(s){return SK(s)!==SK(R.cur)}).concat([{day:R.cur.day,stamp:R.cur.stamp,rows:R.cur.rows}]).sort(function(a,b){return SK(a)<SK(b)?1:-1});T('✅ النشرة اتحفظت');render()}catch(e){this.disabled=false;T('❌ '+aErr(e))}};
    var ps=g('tr-post');if(ps)ps.onclick=async function(){var t=rPost(rCalc(R.cur,R.prev));try{await navigator.clipboard.writeText(t);T('📋 اتنسخ نص البوست')}catch(e){prompt('انسخ:',t)}};
    document.querySelectorAll('[data-trimg]').forEach(function(b){b.onclick=async function(){var w=+b.dataset.trimg,d=sheet(w===1?'🖼️ أعلى 10':'🖼️ أبطال المحافظات'+(w===3?' ٢/٢':''),'<div id="tri" style="text-align:center;color:#5e7282;padding:20px">⏳ بنرسم…</div>');
      var cv=await rImg(rCalc(R.cur,R.prev),w),bl=await blobOf(cv),fn='نشرة التصويت '+R.cur.day+(w===1?' - أعلى 10':' - أبطال المحافظات'+(w===3?' 2':''))+'.png',el=d.querySelector('#tri');
      el.innerHTML='<img src="'+cv.toDataURL('image/png')+'" style="width:100%;border-radius:12px"><div style="display:flex;gap:6px;margin-top:8px"><button id="tri-d" style="flex:1;padding:10px;border:0;border-radius:10px;background:#1a3a6e;color:#fff;font-family:Cairo,sans-serif;font-weight:800">⬇️ تحميل</button>'+(navigator.share?'<button id="tri-s" style="flex:1;padding:10px;border:0;border-radius:10px;background:#00a35a;color:#fff;font-family:Cairo,sans-serif;font-weight:800">📤 مشاركة / حفظ</button>':'')+'</div><p style="font-size:11px;color:#5e7282;margin:6px 0 0">لو التحميل ما اشتغلش جوه التطبيق: اضغط ضغطة طويلة على الصورة واحفظها.</p>';
      el.querySelector('#tri-d').onclick=function(){saveBlob(bl,fn)};var s2=el.querySelector('#tri-s');if(s2)s2.onclick=function(){navigator.share({files:[new File([bl],fn,{type:'image/png'})]}).catch(function(){})}}});
    var lk=g('tr-links');if(lk)lk.onclick=async function(){var L=R.cur.rows.filter(function(r){if(!r.id||!r.pid)return false;var it=A.items.find(function(x){return x.id===r.id});return it&&(it.photo||'').indexOf(r.pid)<0}).map(function(r){var it=A.items.find(function(x){return x.id===r.id});return it.name+' | '+(it.gov||UNK)+' | https://www.facebook.com/groups/346107035759429/posts/'+r.pid});
      if(!L.length){T('✅ كل لينكات الكروت متحدثة');return}if(!confirm('هيتحدث لينك كارت '+L.length+' جمعية. موافق؟'))return;this.disabled=true;
      try{var r=await AP({action:'bulk',text:L.join('\n')});await aLoad();T('✅ اتحدث '+r.updated+' لينك')}catch(e){this.disabled=false;T('❌ '+aErr(e))}};
  }

  function aBind(){
    rBind();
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
