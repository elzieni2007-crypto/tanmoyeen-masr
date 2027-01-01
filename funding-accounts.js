// ===== حسابات الجمعيات على منصة الفرص (لوحة الأدمن) =====
// بيعتمد على db و auth و firebase و firebaseConfig و toast و setAdmTab من index.html
// - الأدمن بينشئ حساب الجمعية بإيميلها (من غير ما يعرف كلمة المرور)، والجمعية بيوصلها إيميل تحط منه كلمة المرور بنفسها.
// - الأدمن بيحدد تاريخ انتهاء الاشتراك، ويوقف الحساب أو يشغله في أي وقت.
// - الجمعية كيان واحد (orgs/{orgId}) وتحتها فريق (members): مدير الحساب بيضيف زمايله من لوحته.
// - قواعد Firestore بتمنع الجمعية من بياناتها جوه المنصة لو الحساب موقوف أو الاشتراك انتهى.
(function(){
  var PORTAL_URL='https://elzieni2007-crypto.github.io/tanmoyeen-platform/';
  var g=function(id){return document.getElementById(id)};
  var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
  var T=function(m){try{toast(m)}catch(e){alert(m)}};
  var FV=function(){return firebase.firestore.FieldValue};
  var TS=function(d){return firebase.firestore.Timestamp.fromDate(d)};
  var toD=function(t){return t&&t.toDate?t.toDate():(t?new Date(t):null)};
  var fmt=function(d){return d?d.toLocaleDateString('ar-EG-u-nu-latn',{year:'numeric',month:'short',day:'numeric'}):'—'};
  var ymd=function(d){return d?new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10):''};
  // + شهر: نفس اليوم في الشهر اللي بعده، ولو مش موجود (31 يناير) آخر يوم في الشهر (28/29 فبراير) بدل ما يعدّي لمارس
  var addMonths=function(base,n){var d=new Date(Math.max(Date.now(),base?base.getTime():0)),day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));d.setHours(23,59,0,0);return d};
  var S={orgs:[],wait:[],mem:{},q:'',f:'',trial:{},tab:'paid'};
  var isTr=function(o){return o.plan==='trial'};
  var ROLE={owner:'مدير الحساب',editor:'مُعِد',reviewer:'مراجع'};
  function state(o){var until=toD(o.paidUntil);if(o.status!=='active')return {k:'off',t:'موقوف',c:'#b33a3a',bg:'#fbe6e6'};
    if(!until||until<new Date())return {k:'exp',t:'الاشتراك انتهى',c:'#a86300',bg:'#fdf0d7'};
    var days=Math.ceil((until-new Date())/864e5);return days<=7?{k:'soon',t:'ينتهي خلال '+days+' يوم',c:'#a86300',bg:'#fdf0d7'}:{k:'on',t:'نشط',c:'#0f8a5f',bg:'#e0f4ec'}}
  // ---------- إنشاء الحساب: تطبيق Firebase تاني علشان الأدمن ما يخرجش من حسابه ----------
  function secAuth(){var app=firebase.apps.filter(function(a){return a.name==='tmAcct'})[0]||firebase.initializeApp(firebaseConfig,'tmAcct');var a=app.auth();a.languageCode='ar';if(window.TM_EMU&&!a._tmEmu){a.useEmulator(TM_EMU.auth);a._tmEmu=1}return a}
  function rndPass(){var a=new Uint8Array(24);crypto.getRandomValues(a);return Array.from(a,function(x){return ('0'+x.toString(16)).slice(-2)}).join('')+'Aa1!'}
  // بيعمل الجمعية، وبعدين دالة fpteam بتربط الإيميل كمدير حساب: لو الإيميل عليه حساب على تنمويين مصر (مورد، باحث عن عمل، عضو في جمعية تانية…)
  // بيتربط بنفس الحساب وكلمة المرور، ولو مش عليه حساب بيتعمل حساب جديد ويوصله رابط كلمة المرور.
  var TEAM_URL=(window.TM_EMU&&TM_EMU.team)||'https://us-central1-tanmoyeen-masr26.cloudfunctions.net/fpteam';
  // جلسة الأدمن ممكن تتقفل وإنت فاتح الصفحة (مثلا لو اتعمل «خروج» من المنصة على نفس المتصفح، لأنهم على نفس الدومين)
  function adminUser(){if(auth.currentUser)return Promise.resolve(auth.currentUser);return new Promise(function(res){var un=auth.onAuthStateChanged(function(u){un();res(u)})})}
  async function team(body){var u=await adminUser();if(!u)throw new Error('جلسة الأدمن اتقفلت. اعمل تحديث للصفحة وسجل دخول تاني');
    var tok=await u.getIdToken();var r=await fetch(TEAM_URL,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+tok},body:JSON.stringify(body)});
    var j={};try{j=await r.json()}catch(e){}if(!r.ok)throw new Error(j.error||('حصلت مشكلة ('+r.status+')'));return j}
  async function createAccount(d){
    var email=String(d.email||'').trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('الإيميل مش صحيح');
    if(!d.name)throw new Error('اكتب اسم الجمعية');if(!d.until)throw new Error('حدد تاريخ انتهاء الاشتراك');
    var orgId=db.collection('orgs').doc().id,by=(auth.currentUser&&auth.currentUser.email)||'',now=FV().serverTimestamp(),O=db.collection('orgs').doc(orgId);
    // إيصال اتصدر قبل ما الحساب يتعمل: مدته بتتطبق تلقائي (من غير ما تقصّر التاريخ اللي اخترته)
    var PW=d.waitlistId?(S.wait||[]).find(function(w){return w.id===d.waitlistId}):null,PA=PW&&PW.pendingActivation&&PW.pendingActivation.to?PW.pendingActivation:null;
    if(PA){var pe=new Date(PA.to+'T23:59:00');if(pe>d.until)d.until=pe}
    await O.set({name:d.name,email:email,phone:d.phone||'',gov:d.gov||'',regNumber:d.regNumber||'',contactName:d.contactName||'',ownerUid:'',seats:+d.seats||3,
      status:'active',paidUntil:TS(d.until),notes:d.notes||'',waitlistId:d.waitlistId||'',createdAt:now,updatedAt:now,createdBy:by});
    var r;try{r=await team({action:'add',orgId:orgId,email:email,name:d.contactName||'',role:'owner'})}
    catch(e){try{await O.delete()}catch(_){}throw e}
    // رابط كلمة المرور بيتبعت من إيميل المنصة. لو الإرسال من السيرفر فشل نبعت بإيميل Firebase
    if(!r.existed&&!r.mailed){auth.languageCode='ar';await auth.sendPasswordResetEmail(email,{url:PORTAL_URL})}
    if(d.waitlistId){try{var wu={status:'active',orgId:orgId,updatedAt:FV().serverTimestamp()};if(PA)wu.pendingActivation=FV().delete();await db.collection('funding_waitlist').doc(d.waitlistId).update(wu)}catch(e){}}
    if(PA){try{await db.collection('receipts').doc(PA.receiptNo).update({orgId:orgId,activation:{orgId:orgId,from:PA.from,to:PA.to,prevUntil:'',applied:true,at:ymd(new Date()),by:by,onCreate:true}})}catch(e){console.warn('pendingActivation',e)}}
    S.lastExisted=!!r.existed;
    return orgId}
  // ---------- منع تكرار الجمعية: نفس رقم الإشهار أو الاسم أو الموبايل ----------
  var normName=function(x){return String(x||'').replace(/[ً-ْـ]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').toLowerCase()
    .split(/[^؀-ۿa-z0-9]+/).filter(function(w){return w&&['جمعيه','الجمعيه','مؤسسه','المؤسسه','ال'].indexOf(w)<0}).join('')};
  var digits=function(x){return String(x||'').replace(/[٠-٩]/g,function(c){return '٠١٢٣٤٥٦٧٨٩'.indexOf(c)}).replace(/\D/g,'')};
  var phone=function(x){var d=digits(x);return d.length>=10?d.slice(-10):''};
  function findDup(d){var n=normName(d.name),r=digits(d.regNumber),p=phone(d.phone),out=[];
    S.orgs.forEach(function(o){var why=[];if(r&&digits(o.regNumber)===r)why.push('رقم الإشهار');if(n&&n.length>2&&normName(o.name)===n)why.push('الاسم');if(p&&phone(o.phone)===p)why.push('الموبايل');
      if(why.length)out.push({o:o,why:why})});return out}
  window.tmaFindDup=findDup;
  // ---------- UI ----------
  var css='.fpa-card{background:#fff;border:1px solid #e2e9f1;border-radius:14px;padding:14px;margin-bottom:10px}.fpa-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}'+
    '.fpa-in{padding:9px 10px;border:1px solid #d9e5e8;border-radius:10px;font:inherit;min-width:0;flex:1}.fpa-b{border:0;border-radius:9px;padding:8px 12px;font:inherit;font-weight:700;cursor:pointer;background:#e6f3fb;color:#0a6fa3}'+
    '.fpa-b.p{background:#1a3a6e;color:#fff}.fpa-b.r{background:#fbe6e6;color:#b33a3a}.fpa-b.g{background:#e0f4ec;color:#0f8a5f}.fpa-pill{border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700}'+
    '.fpa-k{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:8px 0 12px}.fpa-k div{background:#fff;border:1px solid #e2e9f1;border-radius:12px;padding:10px;text-align:center}.fpa-k b{display:block;font-size:20px}.fpa-k small{color:#64758a}'+
    '.fpa-m{font-size:12.5px;color:#64758a}@media(max-width:600px){.fpa-k{grid-template-columns:repeat(2,1fr)}}'+
    '.fpa-tabs{display:flex;gap:6px;margin:4px 0 12px;border-bottom:2px solid #e2e9f1}.fpa-tab{flex:1;border:0;background:none;padding:10px 8px;font:800 14px inherit;font-family:inherit;color:#64758a;cursor:pointer;border-bottom:3px solid transparent;margin-bottom:-2px}.fpa-tab.on{color:#1a3a6e;border-bottom-color:#1a3a6e}.fpa-tab .n{display:inline-block;min-width:22px;padding:0 6px;border-radius:999px;background:#eef3ff;font-size:12px;margin-inline-start:4px}.fpa-tab[data-tab="trial"].on{color:#6b4a00;border-bottom-color:#e0a100}.fpa-tab[data-tab="trial"] .n{background:#fff4d6}';
  function tabsHTML(){var nt=S.orgs.filter(isTr).length,np=S.orgs.length-nt;
    return '<div class="fpa-tabs" role="tablist"><button type="button" class="fpa-tab'+(S.tab==='paid'?' on':'')+'" data-tab="paid" role="tab" aria-selected="'+(S.tab==='paid')+'">✅ الحسابات المفعلة<span class="n">'+np+'</span></button><button type="button" class="fpa-tab'+(S.tab==='trial'?' on':'')+'" data-tab="trial" role="tab" aria-selected="'+(S.tab==='trial')+'">🧪 الحسابات التجريبية<span class="n">'+nt+'</span></button><button type="button" class="fpa-tab'+(S.tab==='follow'?' on':'')+'" data-tab="follow" role="tab" aria-selected="'+(S.tab==='follow')+'">📋 متابعة المفعلة'+(function(){var n=S.orgs.filter(function(o){return !isTr(o)&&fState(o).score>0}).length;return n?'<span class="n" style="background:#fbe6e6;color:#b33a3a">'+n+'</span>':''})()+'</button></div>'}
  function searchRow(){var opts=S.tab==='trial'?[['','كل التجريبي'],['on','التجربة شغالة'],['exp','التجربة خلصت'],['off','موقوف'],['hot','🔥 عملاء ساخنين']]:[['','الكل'],['on','نشط'],['soon','ينتهي قريب'],['exp','منتهي'],['off','موقوف']];
    return '<div class="fpa-row" style="margin:10px 0"><input class="fpa-in" id="fpa-q" placeholder="'+(S.tab==='trial'?'🔍 ابحث في الحسابات التجريبية: الاسم، الإيميل، الموبايل':'🔍 ابحث في الحجوزات والحسابات: الاسم، الإيميل، الموبايل، رقم العرض')+'" value="'+esc(S.q)+'"><select class="fpa-in" id="fpa-f" style="flex:none">'+opts.map(function(x){return '<option value="'+x[0]+'">'+x[1]+'</option>'}).join('')+'</select></div>'}
  function head(){if(S.tab==='follow')return '<style>'+css+'</style>'+tabsHTML()+followHead()+searchRow().replace(/<select[\s\S]*<\/select>/,'');var L=S.orgs.filter(function(o){return S.tab==='trial'?isTr(o):!isTr(o)});var c={on:0,soon:0,exp:0,off:0};L.forEach(function(o){c[state(o).k]++});
    if(S.tab==='trial')return '<style>'+css+'</style>'+tabsHTML()+'<div class="fpa-k"><div><b>'+L.length+'</b><small>حساب تجريبي</small></div><div><b>'+(c.on+c.soon)+'</b><small>التجربة شغالة</small></div><div><b>'+c.exp+'</b><small>التجربة خلصت</small></div><div><b>'+L.filter(function(o){return o.hot}).length+'</b><small>🔥 عملاء ساخنين</small></div></div>'+
      hotHTML()+trialCfgHTML()+searchRow();
    return '<style>'+css+'</style>'+tabsHTML()+'<div class="fpa-k"><div><b>'+(c.on+c.soon)+'</b><small>نشط</small></div><div><b>'+c.soon+'</b><small>ينتهي خلال أسبوع</small></div><div><b>'+c.exp+'</b><small>اشتراك منتهي</small></div><div><b>'+c.off+'</b><small>موقوف</small></div></div>'+
    mailHTML()+
    '<div class="fpa-card"><div style="font-weight:800;color:#1a3a6e;margin-bottom:8px">➕ حساب جديد لجمعية</div>'+
    '<div class="fpa-row" style="margin-bottom:8px"><input class="fpa-in" id="fpa-name" placeholder="اسم الجمعية"><input class="fpa-in" id="fpa-email" type="email" dir="ltr" placeholder="إيميل الجمعية (هيوصله رابط كلمة المرور)"></div>'+
    '<div class="fpa-row" style="margin-bottom:8px"><input class="fpa-in" id="fpa-reg" placeholder="رقم الإشهار"><input class="fpa-in" id="fpa-phone" placeholder="الموبايل (اختياري)"><input class="fpa-in" id="fpa-gov" placeholder="المحافظة (اختياري)"><label class="fpa-m" style="display:flex;gap:6px;align-items:center">الاشتراك ساري حتى <input class="fpa-in" id="fpa-until" type="date" value="'+ymd(addMonths(null,12))+'" style="flex:none"></label></div>'+
    '<input type="hidden" id="fpa-wid"><input type="hidden" id="fpa-cn"><div class="fpa-row"><button class="fpa-b p" id="fpa-create">إنشاء الحساب وإرسال رابط كلمة المرور</button><span class="fpa-m" id="fpa-st"></span></div>'+
    '<div class="fpa-m" style="margin-top:6px">الإيميل ده هيبقى «مدير الحساب» للجمعية: هيوصله إيميل يحط منه كلمة المرور بنفسه، ومن لوحته يضيف زمايله (لحد 3 مستخدمين)، وبعدها تدخل من <span dir="ltr">'+esc(PORTAL_URL)+'</span>. انت مش هتعرف كلمة المرور.</div></div>'+
    searchRow()+
    '<div id="fpa-wait">'+waitHTML()+'</div>'}
  // ---------- الحساب التجريبي ----------
  // رقم واتساب المسؤول الحالي (لو اتغير) وإلا رقم التسجيل
  var waPh=function(o){return (o&&(o.waPhone||o.phone))||''};
  var waLink=function(p,t){var d=phone(p);return d?'https://wa.me/20'+d+'?text='+encodeURIComponent(t||''):''};
  function hotHTML(){var tr=S.orgs.filter(function(o){return o.plan==='trial'}),hot=tr.filter(function(o){return o.hot}).sort(function(a,b){return (toD(b.hot.last)||0)-(toD(a.hot.last)||0)});
    if(!tr.length)return '';
    var used=tr.filter(function(o){return lastIn(o)}).length;
    return '<div class="fpa-card" style="border-color:#f1d98e;background:#fffdf5"><div style="font-weight:800;color:#6b4a00;margin-bottom:6px">🧪 الحسابات التجريبية: '+tr.length+' · دخلوا المنصة: '+used+' · 🔥 عملاء ساخنين: '+hot.length+'</div>'+
      (hot.length?'<div class="fpa-m" style="margin-bottom:6px">دول جمعيات تجريبية حاولت تكتب مقترح أو تستخدم أداة للمشتركين. كلمهم في نفس اليوم.</div>'+hot.slice(0,15).map(function(o){var h=o.hot||{};
        var t='السلام عليكم، معاك مصطفى من تنمويين مصر. شفت إنكم بتجهزوا مقترح'+(h.opp?' لـ «'+h.opp+'»':'')+' على منصة الفرص. تحبوا نكمل المقترح سوا؟';
        return '<div class="fpa-row" style="border-top:1px dashed #f1d98e;padding-top:6px;margin-top:6px"><div style="flex:1;min-width:180px"><b>'+esc(o.name)+'</b><div class="fpa-m">🔥 '+(h.count||1)+' مرة · آخر مرة '+fmt(toD(h.last))+(h.feature?' · '+esc(FEAT[h.feature]||h.feature):'')+(h.opp?'<br>الفرصة: '+esc(h.opp):'')+'</div></div>'+
          (waLink(waPh(o))?'<a class="fpa-b g" style="text-decoration:none" target="_blank" rel="noopener" href="'+waLink(waPh(o),t)+'">💬 واتساب</a>':'')+'</div>'}).join(''):'<div class="fpa-m">لسه مفيش عملاء ساخنين.</div>')+
      '<div class="fpa-m" style="margin-top:8px">لما جمعية تجريبية تدفع، دوس «+ شهر» أو «+ سنة» على حسابها وهيتحول لاشتراك عادي بـ 3 مستخدمين.</div></div>'}
  var FEAT={write:'كتابة المقترح','كتابة المقترح':'كتابة المقترح'};
  // ---------- إيميل عرض السعر للحجوزات ----------
  // مفيش خدمة إرسال جماعي، فالأدمن بيبعت من Gmail على دفعات (Bcc) والنص جاهز للنسخ
  var MAIL_SUBJ='عرض سعر خاص لجمعيتكم – منصة فرص التمويل من تنمويين مصر';
  var MAIL_BODY=['السلام عليكم ورحمة الله،','',
    'نشكركم على اهتمامكم بمنصة فرص التمويل من تنمويين مصر.','',
    'انتهت الفترة التجريبية المجانية، ويسعدنا أن نقدم لجمعيتكم عرض سعر خاص للاشتراك في المنصة، التي توفر على الجمعية الوقت والمجهود في:',
    '• متابعة فرص التمويل المفتوحة لمصر ونسبة توافق كل فرصة مع ملف جمعيتكم',
    '• تحليل أي دعوة: الشروط والمستندات المطلوبة والمخاطر وقرار التقديم من عدمه',
    '• دليل الجهات المانحة التي تمول في مصر وطريقة التقديم لكل جهة',
    '• كتابة مقترح خاص بجمعيتكم مبني على بياناتها وخبراتها، بالعربية والإنجليزية، ومعه إيميل التقديم',
    '• إعداد الموازنة حسب شروط المانح ومراجعة جاهزية الطلب قبل التقديم',
    '• حساب للجمعية يدخل عليه أكثر من عضو من فريقكم بصلاحيات مختلفة','',
    'للحصول على عرض السعر فورا، اكتبوا بيانات جمعيتكم في الرابط التالي، وسيظهر لكم العرض مباشرة ويصلكم على الإيميل، ويمكنكم الموافقة عليه من نفس الصفحة:',PORTAL_URL+'offer.html','',
    'لمشاهدة المنصة وهي تعمل فعليا:','https://youtu.be/CHYFHgbMaNo','',
    'ملاحظة: تنمويين مصر ليست جهة مانحة ولا تضمن الحصول على التمويل، ودورنا تسهيل وصولكم للفرص المناسبة وتقديم طلبات قوية.','',
    'مع خالص التحية،','فريق تنمويين مصر','',
    'إذا لم ترغبوا في تلقي رسائل منا، يرجى الرد على هذا الإيميل بكلمة «إلغاء».'].join('\n');
  var MAIL_TYPO=/@(gmail\.(co|con|cm|om|comm|cpm|coom)|gmal|gmai|gamil|gmial|gmaill|gimail|yaho|yahoo\.(co|con|cm)|yahooo|yhoo|hotmail\.(co|con)|hotmial|hotmal|hotmil|homail|outlook\.(co|con)|outlok)\b/i;
  function mailList(){var ok=[],bad=[],seen={},ids={},sk={sent:0,quoted:0};
    // الحجوزات اللي لسه ما اتبعتلهاش عرض سعر بس: من غير المستبعدة واللي اشتركت أو وافقت أو حوّلت، ومن غير اللي اتبعتلها عرض (بإيدك أو تلقائي).
    // الحسابات التجريبية بتدخل لو لسه ما اتبعتلهاش عرض.
    var OB={};(S.orgs||[]).forEach(function(o){OB[o.id]=o});
    (S.wait||[]).forEach(function(w){if(['rejected','active','accepted','paid'].indexOf(w.status)>-1)return;
      var oid=w.orgId||w.trialOrg;if(oid&&!(OB[oid]&&OB[oid].plan==='trial'))return;
      // اتبعتله إيميل العرض قبل كده (زرار «اتبعتت»)، أو عنده عرض سعر بالفعل (من الأدمن أو طلبه بنفسه من offer.html)
      if(w.offerMailAt){sk.sent++;return}
      if(w.status==='quoted'||w.quoteToken||w.quoteForm||(w.quote&&(w.quote.status==='sent'||w.quote.no))){sk.quoted++;return}
      [w.contactEmail,w.orgEmail,w.email].forEach(function(e){e=String(e||'').trim().toLowerCase();if(!e)return;(ids[e]=ids[e]||[]).push(w.id);if(seen[e])return;seen[e]=1;
        if(!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(e)||MAIL_TYPO.test(e))bad.push({e:e,n:w.orgName||'',ph:w.phone||''});else ok.push(e)})});
    return {ok:ok,bad:bad,ids:ids,sk:sk}}
  function mailHTML(){if(!S.wait||!S.wait.length)return '';var L=mailList(),B=[],n=40;for(var i=0;i<L.ok.length;i+=n)B.push(L.ok.slice(i,i+n));
    return '<details class="fpa-card" id="fpa-mail"><summary style="font-weight:800;color:#1a3a6e;cursor:pointer">📧 إيميل عرض السعر للحجوزات ('+L.ok.length+' إيميل لسه ما اتبعتلهمش)</summary>'+
      ((L.sk.sent||L.sk.quoted)?'<div class="fpa-m" style="margin:8px 0;background:#eef7f1;border-radius:10px;padding:8px 10px">✅ مستبعد من الدفعات: '+(L.sk.sent?L.sk.sent+' حجز اتبعتله الإيميل ده قبل كده':'')+(L.sk.sent&&L.sk.quoted?' · ':'')+(L.sk.quoted?L.sk.quoted+' حجز عنده عرض سعر بالفعل':'')+'</div>':'')+
      '<div class="fpa-m" style="margin:8px 0">إيميل الجمعية وإيميل الشخص المسئول لكل الحجوزات اللي <b>لسه ما اتبعتلهاش عرض سعر</b> بس (ومعاهم الحسابات التجريبية)، من غير تكرار. اللي اتبعتلهم عرض أو طلبوه بنفسهم مش موجودين هنا. الإيميل فيه لينك طلب عرض السعر. ابعت من Gmail دفعة دفعة في «Bcc» علشان محدش يشوف إيميلات التانيين، وسيب بين الدفعات كام دقيقة.</div>'+
      '<div class="fpa-row" style="margin-bottom:8px"><button class="fpa-b p" id="fpa-msubj">📋 انسخ العنوان</button><button class="fpa-b p" id="fpa-mbody">📋 انسخ نص الإيميل</button></div>'+
      B.map(function(b,k){return '<div class="fpa-row" style="border-top:1px dashed #d3dee8;padding-top:6px;margin-top:6px"><b style="min-width:90px">دفعة '+(k+1)+' ('+b.length+')</b>'+
        '<button class="fpa-b" data-mcopy="'+k+'">📋 انسخ الإيميلات</button><a class="fpa-b g" style="text-decoration:none" target="_blank" rel="noopener" href="https://mail.google.com/mail/?view=cm&fs=1&bcc='+encodeURIComponent(b.join(','))+'&su='+encodeURIComponent(MAIL_SUBJ)+'">✉️ افتح في Gmail</a><button class="fpa-b" data-msent="'+k+'" style="background:#e0f4ec;color:#0f6b4a">✅ اتبعتت</button><span class="fpa-m" data-mdone="'+k+'"></span></div>'}).join('')+
      '<details style="margin-top:10px"><summary class="fpa-m" style="cursor:pointer">بعت إيميلات قبل الزرار ده؟ علّمها هنا علشان ماتتبعتلهاش تاني</summary>'+
      '<textarea class="fpa-in" id="fpa-mprev" rows="3" dir="ltr" placeholder="الصق الإيميلات اللي بعتلها (من خانة Bcc في Gmail)" style="width:100%;margin-top:6px"></textarea><button class="fpa-b p" id="fpa-mprevb" style="margin-top:6px">✅ علّمهم إنهم اتبعتلهم</button></details>'+
      (L.bad.length?'<div class="fpa-m" style="margin-top:10px"><b style="color:#a86300">⚠️ '+L.bad.length+' إيميل شكله غلط ومش في الدفعات</b> (الجمعيات دي تتبلغ على واتساب):<br>'+L.bad.map(function(x){return esc(x.n)+' · <span dir="ltr">'+esc(x.e)+'</span>'+(x.ph?' · <span dir="ltr">'+esc(x.ph)+'</span>':'')}).join('<br>')+'</div>':'')+
      '<div class="fpa-m" style="margin-top:8px">بعد ما يفتح Gmail: الصق نص الإيميل في الرسالة، واتأكد إن الإيميلات في خانة Bcc، وابعت. Gmail بيسمح بحوالي 500 مستلم في اليوم.</div></details>'}
  function bindMail(){var L=null,get=function(){return L||(L=mailList())};
    var cp=async function(t,msg){try{await navigator.clipboard.writeText(t);T('📋 '+msg)}catch(e){window.prompt('انسخ:',t)}};
    var a=g('fpa-msubj');if(a)a.onclick=function(){cp(MAIL_SUBJ,'اتنسخ العنوان')};
    var b=g('fpa-mbody');if(b)b.onclick=function(){cp(MAIL_BODY,'اتنسخ نص الإيميل')};
    // تعليم الحجوزات إن إيميل العرض اتبعتلها (offerMailAt) علشان تختفي من الدفعات الجاية
    var mark=async function(emails,btn){var L0=get(),set={};emails.forEach(function(e){(L0.ids[e]||[]).forEach(function(id){set[id]=1})});var ids=Object.keys(set);
      if(!ids.length){T('مفيش حجوزات بالإيميلات دي في القايمة');return}if(btn)btn.disabled=true;
      try{for(var i=0;i<ids.length;i+=400){var bt=db.batch();ids.slice(i,i+400).forEach(function(id){var w=S.wait.find(function(x){return x.id===id})||{},up={offerMailAt:FV().serverTimestamp(),updatedAt:FV().serverTimestamp()};if(!w.status||w.status==='pending')up.status='contacted';bt.update(db.collection('funding_waitlist').doc(id),up)});await bt.commit()}
        var now=new Date();S.wait.forEach(function(w){if(set[w.id]){w.offerMailAt=now;if(!w.status||w.status==='pending')w.status='contacted'}});T('✅ اتعلّم '+ids.length+' حجز إنه اتبعتله، وحالته في «حجز منصة المنح» بقت «📞 تم التواصل»');
        var x=g('fpa-mail');if(x){x.outerHTML=mailHTML();var y=g('fpa-mail');if(y)y.open=true;bindMail()}}
      catch(e){T('❌ '+(e.code==='permission-denied'?'مش مسموح: اتأكد إنك داخل بحساب الأدمن':e.message));if(btn)btn.disabled=false}};
    document.querySelectorAll('[data-msent]').forEach(function(x){x.onclick=function(){var k=+x.dataset.msent,ok=get().ok.slice(k*40,k*40+40);
      if(confirm('بعت فعلا إيميل العرض لدفعة '+(k+1)+' ('+ok.length+' إيميل)؟ هيتعلموا ومش هيظهروا في الدفعات تاني.'))mark(ok,x)}});
    var pv=g('fpa-mprevb');if(pv)pv.onclick=function(){var t=(g('fpa-mprev').value||'').toLowerCase().match(/[^\s,;<>"']+@[^\s,;<>"']+\.[a-z]{2,}/g)||[];if(!t.length){T('الصق إيميلات الأول');return}mark(t,pv)};
    document.querySelectorAll('[data-mcopy]').forEach(function(x){x.onclick=function(){var k=+x.dataset.mcopy,ok=get().ok.slice(k*40,k*40+40);cp(ok.join(', '),'اتنسخت إيميلات الدفعة '+(k+1));var d=document.querySelector('[data-mdone="'+k+'"]');if(d)d.textContent='✓ اتنسخت'}})}
  function trialCfgHTML(){var t=S.trial||{};
    return '<details class="fpa-card" id="fpa-trialcfg"><summary style="font-weight:800;color:#1a3a6e;cursor:pointer">⚙️ إعدادات الحساب التجريبي '+(t.open===false?'(مقفول)':'(مفتوح لحد '+esc(t.until||'2026-11-30')+')')+'</summary>'+
      '<div class="fpa-row" style="margin-top:10px"><label class="fpa-m" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="fpa-topen"'+(t.open===false?'':' checked')+'> التفعيل الذاتي مفتوح</label>'+
      '<label class="fpa-m" style="display:flex;gap:6px;align-items:center">التجربة لحد <input class="fpa-in" type="date" id="fpa-tuntil" value="'+esc(t.until||'2026-11-30')+'" style="flex:none"></label>'+
      '<label class="fpa-m" style="display:flex;gap:6px;align-items:center;flex:1">واتساب المساعدة <input class="fpa-in" id="fpa-twa" dir="ltr" placeholder="201xxxxxxxxx" value="'+esc(t.wa||'')+'"></label>'+
      '</div><div class="fpa-row" style="margin-top:8px"><label class="fpa-m" style="display:flex;gap:6px;align-items:center;flex:1">عرض السعر اللي بيتبعت للحسابات التجريبية <select class="fpa-in" id="fpa-tq"><option value="">آخر عرض اتبعت (تلقائي)</option>'+
        (S.qpub||[]).map(function(x){return '<option value="'+esc(x.tok)+'"'+(t.quoteTpl===x.tok?' selected':'')+'>'+esc(x.no||'')+' · '+esc(x.assoc||'')+' · تأسيس '+(+x.setup||0)+' · شهري '+(+x.monthly||0)+'</option>'}).join('')+'</select></label>'+
      '<button class="fpa-b p" id="fpa-tsave">حفظ</button></div>'+
      '<div class="fpa-m" style="margin-top:6px">صفحة التفعيل: <a dir="ltr" href="'+PORTAL_URL+'trial.html" target="_blank" rel="noopener">'+esc(PORTAL_URL)+'trial.html</a>. الحساب التجريبي بمستخدم واحد وحد تكلفة دولار، والتاريخ ده بيتطبق على الحسابات الجديدة بس. رقم الواتساب بيظهر للجمعيات في صفحة التفعيل وجوه المنصة. لما جمعية تجريبية تدوس «عرض السعر»: لو حجزها عليه عرض بيتفتحلها هو، ولو مفيش بيتعمل عرض جديد برقم TM-FP-سنة-W### بنفس أسعار وبيانات تحويل العرض المختار هنا، وحالة الحجز بتبقى «العرض اتبعت».</div></details>'}
  function bindTrial(){var b=g('fpa-tsave');if(!b)return;b.onclick=async function(){var wa=digits(g('fpa-twa').value);if(wa&&wa.indexOf('20')!==0)wa='20'+wa.replace(/^0/,'');
      var d={open:g('fpa-topen').checked,until:g('fpa-tuntil').value||'2026-11-30',wa:wa,quoteTpl:(g('fpa-tq')||{}).value||'',updatedAt:FV().serverTimestamp()};
      try{await db.collection('fp_meta').doc('trial').set(d,{merge:true});S.trial=d;T('✅ اتحفظت إعدادات التجربة');var x=g('fpa-trialcfg');if(x)x.outerHTML=trialCfgHTML();bindTrial()}catch(e){T('❌ '+e.message)}}}
  function waitHTML(){var ord={paid:0,accepted:1,quoted:2,contacted:3,pending:4};
    var qq=nq(S.q);
    var ready=S.wait.filter(function(w){return !w.orgUid&&!w.orgId&&w.status!=='rejected'&&w.status!=='active'&&(w.contactEmail||w.orgEmail||w.email)
        &&(!qq||qq.split(' ').every(function(t){return nq([w.orgName,w.contactName,w.contactEmail,w.orgEmail,w.email,w.phone,w.regNumber,w.gov,w.quote&&w.quote.no,(w._rc||[]).map(function(r){return r.no}).join(' ')].join(' ')).indexOf(t)>-1}))})
      .sort(function(a,b){return (ord[a.status]??9)-(ord[b.status]??9)});
    if(!ready.length)return qq?'<div class="fpa-m" style="padding:4px 2px 8px">مفيش حجوزات من غير حساب بالبحث ده</div>':'';
    var hot=ready.filter(function(w){return w.status==='accepted'||w.status==='paid'}).length;
    return '<div class="fpa-card"><div style="font-weight:800;color:#1a3a6e;margin-bottom:6px">💰 حجوزات منصة المنح من غير حساب ('+ready.length+')'+(function(){var pd=ready.filter(function(x){return x.status==='paid'}).length,ac=hot-pd;return (pd?' · <span style="color:#0a8f6a">'+pd+' حوّلوا الجدية</span>':'')+(ac?' · <span style="color:#0a8f6a">'+ac+' وافقوا على العرض</span>':'')})()+'</div>'+ready.map(function(w,ix){
      var hotw=w.status==='accepted'||w.status==='paid',em=w.orgEmail||w.contactEmail||w.email||'';
      return '<div class="fpa-row" style="border-top:1px dashed #e2e9f1;padding-top:6px;margin-top:6px'+(hotw?';background:#effaf5;border-radius:10px;padding:8px':'')+'"><div style="flex:1;min-width:180px"><b>'+esc(w.orgName||'')+'</b><div class="fpa-m" dir="ltr" style="text-align:right">'+esc(em)+(w.phone?' · '+esc(w.phone):'')+'</div>'+
        '<div class="fpa-m">'+esc(WST[w.status]||w.status||'')+(w.quote&&w.quote.no?' · عرض '+esc(w.quote.no):'')+(w._rc?' · إيصال '+esc(w._rc[0].no||'')+' · '+Math.round(w._paid).toLocaleString('en-US')+' ج':'')+'</div></div>'+
        '<button class="fpa-b'+(hotw?' p':'')+'" data-fill="'+esc(w.id)+'">جهّز الحساب</button></div>'}).map(function(h,ix){var w=ready[ix],hotw=w.status==='accepted'||w.status==='paid';
        if(qq||hotw)return h;var first=!ready.slice(0,ix).some(function(x){return x.status!=='accepted'&&x.status!=='paid'});
        return (first?'<details style="margin-top:8px"><summary class="fpa-m" style="cursor:pointer;font-weight:700">باقي الحجوزات ('+ready.filter(function(x){return x.status!=='accepted'&&x.status!=='paid'}).length+')</summary>':'')+h+(ix===ready.length-1?'</details>':'')}).join('')+
      '<div class="fpa-m" style="margin-top:6px">«جهّز الحساب» بيملا بيانات الجمعية في فورم الحساب الجديد فوق، وبعد الإنشاء الحجز بيتحول لـ «مفعّل» ويتربط بالحساب.</div></div>'}
  function nq(x){return String(x||'').toLowerCase().replace(/[ً-ْـ]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[٠-٩]/g,function(c){return '٠١٢٣٤٥٦٧٨٩'.indexOf(c)}).replace(/\s+/g,' ').trim()}
  function hay(o){var w=bk(o)||{};return nq([o.name,o.email,o.phone,o.regNumber,o.gov,o.contactName,o.notes,w.orgName,w.contactName,w.contactEmail,w.orgEmail,w.phone,w.quote&&w.quote.no].concat(mems(o).map(function(m){return m.email+' '+(m.name||'')})).join(' '))}
  function listHTML(){if(S.tab==='follow')return followList();var q=nq(S.q),tr=S.tab==='trial';var qm=function(o){return !q||q.split(' ').every(function(t){return hay(o).indexOf(t)>-1})};
    var fm=function(o){var k=state(o).k;return !S.f||(S.f==='hot'?!!o.hot:tr&&S.f==='on'?(k==='on'||k==='soon'):k===S.f)};
    var rows=S.orgs.filter(function(o){return (tr?isTr(o):!isTr(o))&&qm(o)&&fm(o)});
    if(S.f==='hot')rows.sort(function(a,b){return (toD(b.hot&&b.hot.last)||0)-(toD(a.hot&&a.hot.last)||0)});
    var other=q?S.orgs.filter(function(o){return (tr?!isTr(o):isTr(o))&&qm(o)}).length:0;
    var hint=other?'<div class="fpa-m" style="text-align:center;padding:6px 0 10px">فيه '+other+' نتيجة كمان في تبويب «'+(tr?'الحسابات المفعلة':'الحسابات التجريبية')+'» <button type="button" class="fpa-b" data-tabgo="'+(tr?'paid':'trial')+'" style="padding:3px 10px">افتحه</button></div>':'';
    if(!rows.length)return '<div class="fpa-m" style="text-align:center;padding:20px">مفيش حسابات '+(tr?'تجريبية':'مفعلة')+(q||S.f?' بالفلتر ده':' لسه')+'</div>'+hint;
    return (tr?'':gracesHTML())+hint+listRows(rows)}
  function listRows(rows){
    return rows.map(function(o){var st=state(o),until=toD(o.paidUntil);if(isTr(o)&&st.k==='exp')st=Object.assign({},st,{t:'التجربة خلصت'});
      return '<div class="fpa-card" data-org="'+o.id+'"><div class="fpa-row" style="justify-content:space-between"><div><b style="font-size:15px">'+esc(o.name)+'</b> <span class="fpa-pill" style="color:'+st.c+';background:'+st.bg+'">'+st.t+'</span>'+(o.plan==='trial'?' <span class="fpa-pill" style="color:#6b4a00;background:#fff1c7">🧪 تجريبي</span>':'')+(o.plan==='trial'&&o.hot?' <span class="fpa-pill" style="color:#b33a3a;background:#fde8e1">🔥 ساخن</span>':'')+
        '<div class="fpa-m" dir="ltr" style="text-align:right">'+esc(o.email)+(o.phone?' · '+esc(o.phone):'')+'</div></div>'+
        (function(){var w=bk(o);return w?'<div class="fpa-m">🔗 الحجز: '+esc(WST[w.status]||w.status||'')+(w.quote&&w.quote.no?' · عرض '+esc(w.quote.no):'')+(w._rc?' · مدفوع '+Math.round(w._paid).toLocaleString('en-US')+' ج ('+w._rc.length+' إيصال)':'')+'</div>':''})()+'<div class="fpa-m">الاشتراك حتى: <b style="color:#11243a">'+fmt(until)+'</b><br>آخر دخول: '+fmt(lastIn(o))+'<br>'+useTxt(o)+(o.quoteReq?'<br><b style="color:#0a8f6a">📄 طلب عرض السعر '+(o.quoteReq.count||1)+' مرة · آخر مرة '+fmt(toD(o.quoteReq.last))+'</b>':'')+'</div></div>'+
        '<div class="fpa-row" style="margin-top:10px"><button class="fpa-b g" data-ext="1">+ شهر</button><button class="fpa-b g" data-ext="3">+ 3 شهور</button><button class="fpa-b g" data-ext="12">+ سنة</button>'+
        '<input class="fpa-in" type="date" data-date value="'+ymd(until)+'" style="flex:none"><button class="fpa-b" data-set>فعّل حتى التاريخ</button>'+
        (o.status==='active'?'<button class="fpa-b r" data-off>⏸ إيقاف الحساب</button>':'<button class="fpa-b g" data-on>▶ تشغيل الحساب</button>')+
        '<button class="fpa-b" data-reset>🔑 إرسال رابط كلمة المرور</button><button class="fpa-b" data-rlink>📋 انسخ رابط كلمة المرور</button>'+
        '<a class="fpa-b" style="text-decoration:none;background:#f3e8ff;color:#7c3aed" target="_blank" rel="noopener" href="'+PORTAL_URL+'app.html?org='+encodeURIComponent(o.id)+'">🛠 دعم فني: افتح حسابهم</a></div>'+
        originHTML(o)+rcHTML(wOf(o))+giftHTML(o)+ledgerHTML(o)+
        teamHTML(o)+
        '<div class="fpa-row" style="margin-top:8px"><input class="fpa-in" data-notes placeholder="ملاحظات الأدمن (رقم الإيصال، طريقة الدفع…)" value="'+esc(o.notes||'')+'"></div></div>'}).join('')}
  // إيصالات السداد (نفس الإيصالات اللي في «حجز منصة المنح» — مصدر واحد، فأي تعديل بيظهر في المكانين)
  function rcHTML(w){if(!w||!window.TMReceipt)return '';var L=w._rcAll||[],K=TMReceipt.KINDS||{};
    var paid=L.filter(function(x){return x.status!=='void'}).reduce(function(a,x){return a+(+x.amount||0)},0);
    return '<div style="background:#f4f8fb;border-radius:10px;padding:8px 10px;margin-top:10px;font-size:12px">'+
      '<div style="display:flex;align-items:center;gap:6px"><b style="flex:1;color:#0e2a44">🧾 إيصالات السداد'+(L.length?' · المسدد: '+paid.toLocaleString('en-US')+' ج.م':'')+'</b>'+
      '<button type="button" class="fpa-b" onclick="fpaRcpt(\''+esc(w.id)+'\')" style="padding:4px 10px;background:#0e2a44;color:#fff">+ إيصال جديد</button></div>'+
      (L.length?L.map(function(x){return '<div style="display:flex;gap:6px;align-items:center;margin-top:5px'+(x.status==='void'?';opacity:.55;text-decoration:line-through':'')+'"><span dir="ltr" style="font-weight:700">'+esc(x.no||'')+'</span>'+
        '<span style="flex:1">'+esc((K[x.kind]||{}).t||'')+' · '+(+x.amount||0).toLocaleString('en-US')+' ج.م'+(x.date?' · '+esc(x.date):'')+(x.status==='void'?' · ملغي'+(x.voidReason?' ('+esc(x.voidReason)+')':''):'')+'</span>'+
        '<button type="button" onclick="fpaRcpt(\''+esc(w.id)+'\',\''+esc(x.no||'')+'\')" style="padding:3px 9px;background:#fff;border:1px solid #d6e4ee;border-radius:7px;font-family:Cairo,sans-serif;font-size:11px;cursor:pointer">فتح</button></div>'}).join(''):'<div class="fpa-m" style="margin-top:4px">لسه مفيش إيصالات.</div>')+'</div>'}
  // ===== 🎁 هدايا وإعفاءات (للأدمن بس): حركات receipts بـ kind 'gift' ومبلغ صفر، مش إيراد =====
  var GT={setup_waiver:'إعفاء تأسيس',free_months:'شهور قسيمة',goodwill:'هدية من الأدمن'};
  var DEF_GIFT='هدية العام الجديد 2027';
  function giftsOf(o){var w=bk(o);return (S.gifts||[]).filter(function(x){return x.orgId===o.id||(w&&x.bookingId&&x.bookingId===w.id)}).sort(function(a,b){return String(a.date||'').localeCompare(String(b.date||''))})}
  function monthlyOf(o){var w=bk(o);return +(w&&w.quote&&w.quote.monthly)||+o.monthly||750}
  function giftHTML(o){var L=giftsOf(o),tot=L.reduce(function(a,x){return a+(+x.waivedValue||0)},0);
    return '<div style="background:#fff8e6;border:1px dashed #e0b84a;border-radius:10px;padding:8px 10px;margin-top:8px;font-size:12px">'+
      '<div style="display:flex;align-items:center;gap:6px"><b style="flex:1;color:#7a5200">🎁 هدايا وإعفاءات'+(L.length?' · قيمة متنازل عنها: '+tot.toLocaleString('en-US')+' ج.م (مش إيراد)':'')+'</b>'+
      '<button type="button" class="fpa-b" data-gift style="padding:4px 10px;background:#7a5200;color:#fff">🎁 سجّل هدية من غير مد</button></div>'+
      (L.length?L.map(function(x){return '<div style="margin-top:5px;padding-top:5px;border-top:1px solid #f1e2b8"><span style="background:#7a5200;color:#fff;border-radius:6px;padding:1px 6px;font-size:10.5px;font-weight:800">🎁 '+esc(GT[x.giftType]||'هدية')+'</span> '+
        '<b>'+esc(x.reason||'')+'</b>'+(x.voucherCode?' · <span dir="ltr">'+esc(x.voucherCode)+'</span>':'')+
        '<div class="fpa-m">'+(x.months?esc(x.months)+' شهر · ':'')+(x.from||x.to?'من '+esc(x.from||'—')+' لحد '+esc(x.to||'—')+' · ':'')+'قيمة متنازل عنها '+(+x.waivedValue||0).toLocaleString('en-US')+' ج.م'+(x.date?' · اتسجلت '+esc(x.date):'')+(x.note?'<br>'+esc(x.note):'')+'</div></div>'}).join(''):'<div class="fpa-m" style="margin-top:4px">مفيش هدايا مسجلة.</div>')+'</div>'}
  function giftDoc(o,id,p){var w=bk(o);return {no:id,kind:'gift',amount:0,status:'valid',token:'',giftType:'goodwill',waivedValue:Math.round((+p.months||0)*monthlyOf(o)),
    months:+p.months||0,creditMonths:+p.months||0,from:p.from||'',to:p.to||'',reason:String(p.reason||DEF_GIFT).slice(0,200),voucherCode:'',note:String(p.note||'').slice(0,300),
    bookingId:(w&&w.id)||'',orgId:o.id,assoc:o.name||'',date:ymd(new Date()),issuedBy:String((firebase.auth().currentUser||{}).email||''),issuedAt:FV().serverTimestamp(),source:'admin'}}
  // اختيار «مدفوع ولا هدية؟» قبل المد
  function payOrGift(title){return new Promise(function(res){var ov=document.createElement('div');ov.style.cssText='position:fixed;inset:0;background:rgba(10,20,35,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px';
    ov.innerHTML='<div style="background:#fff;border-radius:16px;padding:18px;max-width:340px;width:100%;font-family:Cairo,sans-serif;text-align:center"><b style="font-size:15px;color:#11243a">'+esc(title)+'</b><div class="fpa-m" style="margin:6px 0 14px">المد ده نوعه إيه؟</div>'+
      '<div style="display:flex;flex-direction:column;gap:8px"><button data-c="paid" style="padding:11px;border:none;border-radius:10px;background:#0a8f6a;color:#fff;font:inherit;font-weight:800;cursor:pointer">💰 مدفوع (بإيصال)</button><button data-c="gift" style="padding:11px;border:none;border-radius:10px;background:#7a5200;color:#fff;font:inherit;font-weight:800;cursor:pointer">🎁 هدية</button><button data-c="grace" style="padding:11px;border:none;border-radius:10px;background:#b4590a;color:#fff;font:inherit;font-weight:800;cursor:pointer">⏳ فترة سماح (لحد ما تحوّل)</button></div>'+
      '<button data-c="" style="margin-top:10px;padding:8px 14px;border:none;background:#eef2f7;border-radius:10px;font:inherit;cursor:pointer">إلغاء</button></div>';
    ov.onclick=function(e){var c=e.target.getAttribute&&e.target.getAttribute('data-c');if(c===null&&e.target!==ov)return;ov.remove();res(c||null)};document.body.appendChild(ov)})}
  // مد الاشتراك (مدفوع أو هدية). الهدية بتتسجل مع المد في نفس الـ batch
  async function extend(o,d,x,msg,n){var kind=await payOrGift('مد «'+(o.name||'')+'» لحد '+fmt(d));if(!kind)return;
    // مدفوع: الإيصال هو اللي بيفعّل المدة (ولو تجريبي، التحويل لـ paid بيتطبق مع الإيصال)
    if(kind==='paid'){var extra={plan:x.plan,seats:x.seats};Object.keys(extra).forEach(function(k){if(extra[k]===undefined)delete extra[k]});
      openRc(wOf(o),n?{kind:n===3?'quarterly':n===12?'annual':'monthly',orgExtra:extra}:{kind:'monthly',to:ymd(d),orgExtra:extra});return}
    if(kind==='grace'){var ex2={};if(x.plan)ex2.plan=x.plan;if(x.seats)ex2.seats=x.seats;grace(o,ex2);return}
    var reason=prompt('سبب الهدية',DEF_GIFT);if(reason===null)return;reason=reason.trim()||DEF_GIFT;
    var start=new Date(Math.max(Date.now(),(toD(o.paidUntil)||new Date(0)).getTime())),months=Math.max(1,Math.round((d-start)/(30.44*864e5)));
    var id='GIFT-ADM-'+o.id+'-'+Date.now(),G=giftDoc(o,id,{months:months,from:ymd(start),to:ymd(d),reason:reason});
    x.updatedAt=FV().serverTimestamp();var b=db.batch();b.update(db.collection('orgs').doc(o.id),x);b.set(db.collection('receipts').doc(id),G);
    try{await b.commit();Object.keys(x).forEach(function(k){if(k!=='updatedAt')o[k]=x[k]});G.issuedAt=new Date();(S.gifts=S.gifts||[]).push(G);T('🎁 '+msg+' · اتسجلت هدية '+months+' شهر');render()}
    catch(e){T('❌ '+(e.code==='permission-denied'?'مش مسموح: اتأكد إنك داخل بحساب الأدمن':e.message))}}
  // تسجيل هدية من غير ما يتمد الاشتراك (المدة اتمدت قبل كده). الـ id ثابت لكل جمعية وسبب، فالدوسة التانية مش بتكرر
  // ===== ⏳ فترة سماح: مد بالأيام لحد ما الجمعية تحوّل (مجاملة). حركة في receipts بـ kind 'grace' (للأدمن بس، من غير مبلغ ولا رقم ولا نسخة عامة) =====
  function addD(s,n){var d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return ymd(d)}
  function graceLate(x){return x.status==='open'&&x.to&&x.to<ymd(new Date())}
  function gracesOf(o){var w=bk(o);return (S.graces||[]).filter(function(x){return x.orgId===o.id||(w&&x.bookingId&&x.bookingId===w.id)})}
  function openGrace(o){return gracesOf(o).filter(function(x){return x.status==='open'}).sort(function(a,b){return String(b.to).localeCompare(String(a.to))})[0]||null}
  function yearGraceDays(o){var y=String(new Date().getFullYear());return gracesOf(o).filter(function(x){return String(x.from||x.date||'').slice(0,4)===y||String(x.to||'').slice(0,4)===y}).reduce(function(a,x){return a+(+x.days||0)},0)}
  function chooseDays(title){return new Promise(function(res){var ov=document.createElement('div');ov.style.cssText='position:fixed;inset:0;background:rgba(10,20,35,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px';
    var bt=function(n){return '<button data-d="'+n+'" style="flex:1;padding:11px;border:none;border-radius:10px;background:#b4590a;color:#fff;font:inherit;font-weight:800;cursor:pointer">'+n+' يوم</button>'};
    ov.innerHTML='<div style="background:#fff;border-radius:16px;padding:18px;max-width:340px;width:100%;font-family:Cairo,sans-serif;text-align:center"><b style="font-size:15px;color:#11243a">'+esc(title)+'</b><div class="fpa-m" style="margin:6px 0 14px">كام يوم سماح لحد ما الجمعية تحوّل؟</div>'+
      '<div style="display:flex;gap:8px">'+bt(7)+bt(10)+bt(14)+'</div><div style="display:flex;gap:8px;margin-top:8px"><input data-n type="number" min="1" max="90" inputmode="numeric" placeholder="عدد تاني" style="flex:1;padding:9px;border:1.5px solid #dde6f0;border-radius:10px;font:inherit"><button data-d="x" style="padding:9px 14px;border:none;border-radius:10px;background:#11243a;color:#fff;font:inherit;font-weight:800;cursor:pointer">تمام</button></div>'+
      '<button data-d="" style="margin-top:10px;padding:8px 14px;border:none;background:#eef2f7;border-radius:10px;font:inherit;cursor:pointer">إلغاء</button></div>';
    ov.onclick=function(e){var v=e.target.getAttribute&&e.target.getAttribute('data-d');if(v===null&&e.target!==ov)return;if(v==='x'){v=parseInt(ov.querySelector('[data-n]').value,10);if(!(v>0&&v<=90)){T('اكتب عدد أيام من 1 لـ 90');return}}ov.remove();res(+v||0)};document.body.appendChild(ov)})}
  // سماح جديد أو زيادة أيام على السماح المفتوح (نفس الحركة بتتحدث). على orgs بيتكتب paidUntil وstatus بس
  async function grace(o,extra){var days=await chooseDays('فترة سماح لـ «'+(o.name||'')+'»');if(!days)return;
    var cur=toD(o.paidUntil),today=ymd(new Date()),base=cur&&ymd(cur)>=today?ymd(cur):today,to=addD(base,days),nu=new Date(to+'T23:59:00');
    var x=Object.assign({paidUntil:TS(nu),status:'active',updatedAt:FV().serverTimestamp()},extra||{}),G=openGrace(o),w=bk(o),by=String((firebase.auth().currentUser||{}).email||''),b=db.batch(),id,D;
    b.update(db.collection('orgs').doc(o.id),x);
    if(G){id=G.id;D={to:to,days:(+G.days||0)+days,updatedAt:FV().serverTimestamp(),history:FV().arrayUnion({a:'add_days',days:days,to:to,by:by,at:today})};b.update(db.collection('receipts').doc(id),D)}
    else{id='GRACE-'+o.id+'-'+Date.now();D={no:id,kind:'grace',amount:0,token:'',days:days,from:cur?ymd(cur):today,to:to,status:'open',receiptNo:'',orgId:o.id,bookingId:(w&&w.id)||'',assoc:o.name||'',note:'',date:today,by:by,at:FV().serverTimestamp()};b.set(db.collection('receipts').doc(id),D)}
    try{await b.commit();Object.keys(x).forEach(function(k){if(k!=='updatedAt')o[k]=x[k]});
      if(G){G.to=to;G.days=D.days}else{D.id=id;D.at=new Date();(S.graces=S.graces||[]).push(D)}
      T('⏳ '+(G?'اتزود '+days+' يوم على فترة السماح':'فترة سماح '+days+' يوم')+' · الحساب شغال لحد '+to);render()}
    catch(e){T('❌ '+(e.code==='permission-denied'?'مش مسموح: اتأكد إنك داخل بحساب الأدمن':e.message))}}
  function gracesHTML(){var L=(S.graces||[]).filter(function(x){return x.status==='open'});if(!L.length)return '';
    L.sort(function(a,b){return String(a.to).localeCompare(String(b.to))});var late=L.filter(graceLate).length;
    return '<div class="fpa-card" style="border:1.5px solid #e8a35c;background:#fff8f0"><b style="color:#b4590a">⏳ فترات سماح مفتوحة · '+L.length+(late?' · <span style="color:#b33a3a">'+late+' خلص سماحها ولسه ما دفعتش</span>':'')+'</b>'+
      L.map(function(x){var o=S.orgs.find(function(y){return y.id===x.orgId});var lt=graceLate(x);
        return '<div style="margin-top:8px;padding-top:8px;border-top:1px solid #f3dcc2"><b>'+esc(x.assoc||(o&&o.name)||'')+'</b>'+(lt?' <span class="fpa-pill" style="color:#fff;background:#b33a3a">خلص السماح</span>':'')+
          '<div class="fpa-m">'+esc(x.days)+' يوم · من '+esc(x.from)+' لحد <b style="color:'+(lt?'#b33a3a':'#11243a')+'">'+esc(x.to)+'</b></div>'+
          (o?'<div class="fpa-row" style="margin-top:6px"><button type="button" class="fpa-b g" onclick="fpaGrace(\''+esc(x.id)+'\',\'pay\')">💰 اتدفع</button><button type="button" class="fpa-b" style="background:#b4590a;color:#fff" onclick="fpaGrace(\''+esc(x.id)+'\',\'more\')">⏳ زوّد أيام</button><button type="button" class="fpa-b" style="background:#7a5200;color:#fff" onclick="fpaGrace(\''+esc(x.id)+'\',\'gift\')">🎁 حوّله هدية</button></div>':'<div class="fpa-m">الحساب مش موجود</div>')+'</div>'}).join('')+'</div>'}
  window.fpaGrace=async function(id,act){var x=(S.graces||[]).find(function(d){return d.id===id});if(!x)return;var o=S.orgs.find(function(y){return y.id===x.orgId});if(!o)return;
    if(act==='pay'){openRc(wOf(o),{kind:'monthly'});return}
    if(act==='more'){grace(o);return}
    if(act==='gift'){var reason=prompt('سبب الهدية',DEF_GIFT);if(reason===null)return;reason=reason.trim()||DEF_GIFT;
      var days=+x.days||0,months=Math.round(days/30*10)/10,gid='GIFT-ADM-'+o.id+'-'+Date.now(),G=giftDoc(o,gid,{months:months,from:x.from,to:x.to,reason:reason,note:'اتحولت من فترة سماح '+days+' يوم ('+x.id+')'});
      G.days=days;G.waivedValue=Math.round(days*monthlyOf(o)/30);
      var today=ymd(new Date()),by=String((firebase.auth().currentUser||{}).email||''),b=db.batch();b.set(db.collection('receipts').doc(gid),G);
      b.update(db.collection('receipts').doc(x.id),{status:'gift',giftNo:gid,closedAt:FV().serverTimestamp(),updatedAt:FV().serverTimestamp(),history:FV().arrayUnion({a:'to_gift',giftNo:gid,by:by,at:today})});
      try{await b.commit();x.status='gift';x.giftNo=gid;G.issuedAt=new Date();(S.gifts=S.gifts||[]).push(G);T('🎁 فترة السماح اتحولت هدية واتقفلت');render()}catch(e){T('❌ '+e.message)}}};
  // ===== أصل المدة الحالية =====
  function originHTML(o){var until=toD(o.paidUntil);if(!until)return '';var u=ymd(until),w=wOf(o),ev=[];
    (w._rcAll||[]).forEach(function(r){var a=r.activation||{};if(r.status!=='void'&&(a.applied||a.covered)&&a.to)ev.push({to:a.to,p:1,t:'بإيصال رقم <span dir="ltr">'+esc(r.no)+'</span>'})});
    gracesOf(o).forEach(function(d){if(d.status==='open')ev.push({to:d.to,p:0,t:'فترة سماح ('+esc(d.days)+' يوم)'+(graceLate(d)?' <b style="color:#b33a3a">خلصت ولسه ما دفعتش</b>':'')})});
    giftsOf(o).forEach(function(gf){if(gf.to)ev.push({to:gf.to,p:3,t:'هدية ('+esc(gf.reason||GT[gf.giftType]||'')+')'})});
    var m=ev.filter(function(e){return e.to===u}).sort(function(a,b){return a.p-b.p})[0];
    var warn=(w._rcAll||[]).filter(function(r){var a=r.activation||{};return r.status==='void'&&a.applied&&!a.reverted&&a.to===u}).map(function(r){
      return '<div style="margin-top:6px;color:#b33a3a;font-weight:700">⚠️ المدة لحد '+esc(u)+' مربوطة بإيصال <span dir="ltr">'+esc(r.no)+'</span> اتلغى <button type="button" class="fpa-b r" style="padding:3px 10px" onclick="fpaRevert(\''+esc(w.id)+'\',\''+esc(r.no)+'\')">رجّع المدة لـ '+esc(r.activation.prevUntil||'—')+'</button></div>'}).join('');
    var yd=yearGraceDays(o);
    return '<div class="fpa-m" style="margin-top:8px;background:#f4f8fb;border-radius:8px;padding:6px 10px">📌 متفعل لحد <b style="color:#11243a">'+esc(u)+'</b> — '+(m?m.t:'<span style="color:#8a97a8">مصدر المدة مش متسجل</span>')+(yd?'<br>⏳ أيام السماح السنة دي: <b>'+yd+' يوم</b>':'')+warn+'</div>'}
  window.fpaRevert=async function(wid,no){var w=wById(wid);if(!w)return;var r=(w._rcAll||[]).find(function(x){return x.no===no});if(!r||!window.TMReceipt)return;
    try{if(await TMReceipt.revertActivation(r)){T('✅ المدة رجعت');load()}}catch(e){T('❌ '+e.message)}};
  // ===== 📒 كشف حساب الجمعية: كل الحركات بالترتيب =====
  function ledgerHTML(o){var w=wOf(o),K=(window.TMReceipt&&TMReceipt.KINDS)||{},L=[];
    (w._rcAll||[]).forEach(function(r){L.push({d:r.date||'',h:'🧾 <span dir="ltr">'+esc(r.no)+'</span> · '+esc((K[r.kind]||{}).t||r.kind||'')+' · '+(+r.amount||0).toLocaleString('en-US')+' ج.م'+(r.from&&r.to&&((K[r.kind]||{}).m||r.actMonths)?' · '+esc(r.from)+' ← '+esc(r.to):'')+(r.status==='void'?' · <b style="color:#b33a3a">ملغي</b>':''),c:r.status==='void'?'#8a97a8':'#11243a'})});
    giftsOf(o).forEach(function(gf){L.push({d:gf.date||'',h:'<span style="background:#7a5200;color:#fff;border-radius:6px;padding:0 5px">🎁 '+esc(GT[gf.giftType]||'هدية')+'</span> '+esc(gf.reason||'')+(gf.from||gf.to?' · '+esc(gf.from||'')+' ← '+esc(gf.to||''):'')+' · قيمة متنازل عنها '+(+gf.waivedValue||0).toLocaleString('en-US')+' ج.م',c:'#7a5200'})});
    gracesOf(o).forEach(function(d){var st={open:graceLate(d)?'<b style="color:#b33a3a">خلصت ولسه ما دفعتش</b>':'مفتوحة',closed:'اتقفلت'+(d.receiptNo?' بإيصال '+esc(d.receiptNo):''),gift:'اتحولت هدية'}[d.status]||esc(d.status);
      L.push({d:d.date||d.from||'',h:'<span style="background:#b4590a;color:#fff;border-radius:6px;padding:0 5px">⏳ فترة سماح</span> '+esc(d.days)+' يوم · '+esc(d.from)+' ← '+esc(d.to)+' · '+st,c:'#b4590a'})});
    if(!L.length)return '';L.sort(function(a,b){return String(a.d).localeCompare(String(b.d))});
    return '<details style="margin-top:8px;font-size:12px"><summary style="cursor:pointer;font-weight:800;color:#0e2a44">📒 كشف حساب الجمعية ('+L.length+' حركة)</summary>'+L.map(function(x){return '<div style="margin-top:5px;color:'+x.c+'"><span class="fpa-m">'+esc(x.d)+'</span> · '+x.h+'</div>'}).join('')+'</details>'}
  function hashR(s){var h=0;for(var i=0;i<s.length;i++){h=(h*31+s.charCodeAt(i))|0}return (h>>>0).toString(36).toUpperCase()}
  async function giftOnly(o,btn){var reason=prompt('سبب الهدية (المدة مش هتتمد، التسجيل بس)',DEF_GIFT);if(reason===null)return;reason=reason.trim()||DEF_GIFT;
    var m=prompt('عدد الشهور الهدية','1');if(m===null)return;var months=Math.max(1,Math.min(24,parseInt(m,10)||1));
    var to=toD(o.paidUntil);if(!to){T('❌ الجمعية مالهاش تاريخ انتهاء اشتراك');return}var from=new Date(to);from.setMonth(from.getMonth()-months);
    var id='GIFT-ADM-'+o.id+'-R'+hashR(reason),ref=db.collection('receipts').doc(id),G=giftDoc(o,id,{months:months,from:ymd(from),to:ymd(to),reason:reason,note:'اتسجلت من غير مد: المدة كانت اتمدت قبل كده'});
    if(btn)btn.disabled=true;
    try{var added=await db.runTransaction(async function(tx){var s=await tx.get(ref);if(s.exists)return false;tx.set(ref,G);return true});
      if(!added){T('ℹ️ الهدية دي («'+reason+'») متسجلة للجمعية دي قبل كده');if(btn)btn.disabled=false;return}
      G.issuedAt=new Date();(S.gifts=S.gifts||[]).push(G);T('🎁 اتسجلت هدية '+months+' شهر لـ «'+(o.name||'')+'» من غير مد');render()}
    catch(e){if(btn)btn.disabled=false;T('❌ '+(e.code==='permission-denied'?'مش مسموح: اتأكد إنك داخل بحساب الأدمن':e.message))}}
  function orgOfW(w){return w._pseudo?S.orgs.find(function(o){return o.id===w.orgId}):S.orgs.find(function(o){return bk(o)===w})}
  function wById(wid){var w=(S.wait||[]).find(function(x){return x.id===wid});if(w)return w;if(String(wid).indexOf('org:')===0){var o=S.orgs.find(function(x){return x.id===wid.slice(4)});return o?wOf(o):null}return null}
  // شاشة الإيصال من كارت الجمعية (بتاخد بيانات الحساب علشان from الافتراضي والتفعيل)
  function openRc(w,extra){if(!w||!window.TMReceipt){T('❌ الإيصالات مش متحمّلة');return}var L=w._rcAll=w._rcAll||[];
    TMReceipt.open(w,Object.assign({receipts:L,org:orgOfW(w)||null,onChange:function(){setTimeout(load,300)}},extra||{}))}
  window.fpaRcpt=function(wid,no){var w=wById(wid);if(!w||!window.TMReceipt){T('❌ الإيصالات مش متحمّلة');return}
    var L=w._rcAll=w._rcAll||[];var ex=no?L.filter(function(x){return x.no===no})[0]:null;
    TMReceipt.open(w,{receipts:L,receipt:ex,org:orgOfW(w)||null,onChange:function(rec){setTimeout(load,300);var i=L.findIndex(function(x){return x.no===rec.no});var c=Object.assign({},rec);if(i>=0)L[i]=c;else L.push(c);
      var v=L.filter(function(x){return x.status!=='void'});w._rc=v.length?v:null;w._paid=v.reduce(function(a,x){return a+(+x.amount||0)},0);render()}})};
  function mems(o){return S.mem[o.id]||[]}
  function bk(o){return (S.wait||[]).find(function(w){return (o.waitlistId&&w.id===o.waitlistId)||w.orgId===o.id})}
  // جمعية من غير حجز: «حجز» وهمي علشان إيصالاتها (مربوطة بـ orgId) تظهر وتتصدر من كارتها
  function wOf(o){var w=bk(o);if(w)return w;S.pseudo=S.pseudo||{};var p=S.pseudo[o.id];if(p)return p;
    var L=((S.RA||{})['org:'+o.id]||[]).slice().sort(function(a,b){return String(a.no).localeCompare(String(b.no))});
    return S.pseudo[o.id]={id:'org:'+o.id,_pseudo:true,orgId:o.id,orgName:o.name||'',regNumber:o.regNumber||'',contactName:o.contactName||'',phone:o.phone||'',orgEmail:o.email||'',quote:{monthly:+o.monthly||750},_rcAll:L}}
  var WST={pending:'⏳ جديد',contacted:'📞 تم التواصل',quoted:'📄 العرض اتبعت',accepted:'🤝 وافق على العرض',paid:'💰 حوّل الجدية',active:'✅ مفعّل',rejected:'❌ مستبعد'};
  // استهلاك الذكاء الاصطناعي للجمعية الشهر ده (fp_usage بتكتبه دالة fpai)
  function useTxt(o){var u=(S.use||{})[o.id];if(!u)return 'الذكاء الاصطناعي الشهر ده: 0 طلب';var k=function(n){return n>=1e6?(n/1e6).toFixed(1)+'M':n>=1e3?Math.round(n/1e3)+'K':String(n||0)};var f=(u.by&&u.by.full&&u.by.full.calls)||0,usd=+u.usd||0;
    // كل قسم في المقترح بيتكتب في طلب لوحده، فعدد الطلبات مش عدد المقترحات
    return 'الذكاء الاصطناعي الشهر ده: <b style="color:#11243a">'+(u.calls||0)+'</b> طلب'+(f?' (منهم '+f+' كتابة أقسام مقترح)':'')+(usd?' · تكلفة تقريبية <b style="color:#11243a">$'+usd.toFixed(2)+'</b>':'')+' · '+k(u.inTok)+' داخل / '+k(u.outTok)+' خارج'}
  function lastIn(o){var t=0;mems(o).forEach(function(m){var d=toD(m.lastLogin);if(d&&d>t)t=d});return t||null}
  // رابط تعيين كلمة المرور: بيتنسخ علشان يتبعت على واتساب لو الإيميل ما وصلش. الرابط بيشتغل مرة واحدة ولمدة ساعة تقريبا
  // إعادة إرسال رابط كلمة المرور من إيميل المنصة، ولو فشل من إيميل Firebase
  async function sendReset(email,orgId,btn){if(!email){T('❌ مفيش إيميل للحساب');return}var t0=btn.textContent;btn.disabled=true;btn.textContent='⏳ …';
    try{var r=null;try{r=await team({action:'invite',orgId:orgId,email:email})}catch(e){if(/جلسة الأدمن|مفيش حساب/.test(e.message))throw e}
      if(!r||!r.mailed){auth.languageCode='ar';await auth.sendPasswordResetEmail(email,{url:PORTAL_URL})}
      T('📧 اتبعت رابط كلمة المرور لـ '+email+(r&&r.mailed?' من إيميل المنصة':''))}
    catch(e){T('❌ '+e.message)}finally{btn.disabled=false;btn.textContent=t0}}
  async function copyReset(email,ph,name,btn){if(!email){T('❌ مفيش إيميل للحساب');return}var t0=btn.textContent;btn.disabled=true;btn.textContent='⏳ …';
    try{var r=await team({action:'resetlink',email:email});
      var msg='السلام عليكم، ده رابط تحديد كلمة المرور لحساب '+(name||'جمعيتكم')+' على منصة فرص التمويل (الإيميل: '+email+'):\n'+r.link+'\n\nالرابط بيشتغل مرة واحدة ولمدة ساعة. بعد ما تحطوا كلمة المرور ادخلوا من هنا:\n'+PORTAL_URL;
      var ok=false;try{await navigator.clipboard.writeText(msg);ok=true}catch(e){}
      if(!ok)window.prompt('انسخ الرسالة:',msg);
      T(ok?'📋 اتنسخت الرسالة والرابط، ابعتها للجمعية':'انسخ الرسالة من المربع');
      var w=waLink(ph,msg);if(w&&confirm('اتنسخت الرسالة. تفتح واتساب الجمعية وتبعتها على طول؟'))window.open(w,'_blank')}
    catch(e){T('❌ '+e.message)}finally{btn.disabled=false;btn.textContent=t0}}
  function teamHTML(o){var ms=mems(o).slice().sort(function(a,b){return (a.role==='owner'?0:1)-(b.role==='owner'?0:1)}),act=ms.filter(function(m){return m.status==='active'}).length;
    return '<details style="margin-top:8px"><summary class="fpa-m" style="cursor:pointer">👥 فريق الجمعية: '+act+' من '+(o.seats||3)+' مستخدمين</summary>'+
      ms.map(function(m){return '<div class="fpa-row" style="padding:5px 0;border-top:1px dashed #e2e9f1"><span style="flex:1;min-width:160px"><b>'+esc(m.name||'—')+'</b> · '+ROLE[m.role]+(m.status!=='active'?' · <span style="color:#b33a3a">موقوف</span>':'')+
        '<br><span class="fpa-m" dir="ltr">'+esc(m.email)+'</span></span><span class="fpa-m">آخر دخول: '+fmt(toD(m.lastLogin))+'</span><button class="fpa-b" data-mreset="'+esc(m.email)+'">🔑 ابعت رابط كلمة المرور</button><button class="fpa-b" data-mlink="'+esc(m.email)+'">📋 انسخ الرابط</button>'+
          (m.status!=='active'&&m.role!=='owner'&&m.uid!==o.ownerUid?'<button class="fpa-b" data-mdel="'+esc(m.uid)+'" style="color:#b33a3a">🗑 احذف من الفريق</button>':'')+'</div>'}).join('')+
      '<div class="fpa-row" style="padding-top:6px"><label class="fpa-m">الحد الأقصى للمستخدمين <input class="fpa-in" type="number" min="1" max="20" data-seats value="'+(o.seats||3)+'" style="width:70px;flex:none"></label></div></details>'}
  function render(){var h=g('fpa-head'),l=g('fpa-list');if(!h||!l)return;h.innerHTML=head();l.innerHTML=listHTML();var f=g('fpa-f');if(f)f.value=S.f;bind()}
  function renderList(){var w=g('fpa-wait');if(w){w.innerHTML=waitHTML();bindFill()}var l=g('fpa-list');if(l){l.innerHTML=listHTML();if(S.tab==='follow')bindFollowList();else bindList()}}
  // كل الطلبات بتتبعت مع بعض بدل ما تستنى واحدة ورا التانية
  async function load(){FW.loaded=false;FW.prof={};FW.use={};var l=g('fpa-list');if(l)l.innerHTML='<div class="fpa-m" style="text-align:center;padding:20px">⏳ جاري التحميل…</div>';
    var mon=new Date().toISOString().slice(0,7);
    var pOrgs=db.collection('orgs').get(),pMem=db.collectionGroup('members').get().catch(function(e){console.warn('members',e);return null}),
      pWait=db.collection('funding_waitlist').get().catch(function(){return null}),pUse=db.collection('fp_usage').where('month','==',mon).get().catch(function(){return null});
    Promise.all([db.collection('fp_meta').doc('trial').get(),db.collection('quote_public').get().catch(function(){return null})]).then(function(r){S.trial=(r[0].exists&&r[0].data())||{};
      S.qpub=r[1]?r[1].docs.map(function(d){var x=d.data();x.tok=d.id;return x}).filter(function(x){return x.status==='open'&&x.source!=='trial'&&+x.monthly>0}).sort(function(a,b){return (toD(b.updatedAt)||0)-(toD(a.updatedAt)||0)}):[];
      var b=g('fpa-trialcfg');if(b)b.outerHTML=trialCfgHTML();bindTrial()}).catch(function(){});
    try{var s=await pOrgs;S.orgs=s.docs.map(function(d){var x=d.data();x.id=d.id;return x}).sort(function(a,b){return (toD(b.createdAt)||0)-(toD(a.createdAt)||0)})}
    catch(e){if(l)l.innerHTML='<div style="color:#b33a3a;padding:12px;text-align:center">❌ '+(e.code==='permission-denied'?'محتاج تنشر قواعد Firestore الجديدة (orgs)':esc(e.message))+'</div>';return}
    var r=await Promise.all([pMem,pWait,pUse]);
    S.mem={};if(r[0])r[0].docs.forEach(function(d){var x=d.data();x.uid=d.id;var oid=d.ref.parent.parent.id;(S.mem[oid]=S.mem[oid]||[]).push(x)});
    S.wait=r[1]?r[1].docs.map(function(d){var x=d.data();x.id=d.id;return x}):[];
    try{var qr=await db.collection('quote_responses').get();var RESP={};qr.docs.forEach(function(d){RESP[d.id]=d.data()});
      S.wait.forEach(function(w){var tok=w.quoteToken||(w.quote&&w.quote.token);var x=tok&&RESP[tok];if(x&&x.decision==='accepted'&&['pending','contacted','quoted'].indexOf(w.status||'pending')>-1)w.status='accepted'})}catch(e){}
    // أي حجز عليه إيصال صالح (عربون أو إعداد أو اشتراك) يبقى «حوّل الجدية» حتى لو حالته في الحجوزات لسه متحدثتش
    try{var rq=await db.collection('receipts').get();var RC={},RA={};S.gifts=[];S.graces=[];S.pseudo={};rq.docs.forEach(function(d){var x=d.data();x.id=d.id;if(x.kind==='gift'){if(x.status!=='void')S.gifts.push(x);return}/* الهدايا مش إيصالات: مش مدفوعات ومالهاش نسخة عامة */
        if(x.kind==='grace'){S.graces.push(x);return}/* فترة سماح: مش إيصال ومش مدفوعات */if(x.kind==='due')return;
        var key=x.bookingId||(x.orgId?'org:'+x.orgId:'');if(!key)return;(RA[key]=RA[key]||[]).push(x);if(x.status==='void')return;(RC[key]=RC[key]||[]).push(x)});S.RA=RA;
      // كل الإيصالات بالتاريخ (ومعاها الملغية) علشان تظهر في كارت الحساب زي حجز المنصة بالظبط
      S.wait.forEach(function(w){w._rcAll=(RA[w.id]||[]).sort(function(a,b){return String(a.no).localeCompare(String(b.no))})});
      S.wait.forEach(function(w){var L=RC[w.id];if(!L)return;w._rc=L.sort(function(a,b){return String(b.date||'').localeCompare(String(a.date||''))});w._paid=L.reduce(function(a,x){return a+(+x.amount||0)},0);
        if(['pending','contacted','quoted','accepted'].indexOf(w.status||'pending')>-1)w.status='paid'})}catch(e){console.warn('receipts',e)}
    S.use={};if(r[2])r[2].docs.forEach(function(d){var x=d.data();S.use[x.orgId]=x});
    render()}
  async function upd(id,data,msg){data.updatedAt=FV().serverTimestamp();try{await db.collection('orgs').doc(id).update(data);var o=S.orgs.find(function(x){return x.id===id});
      if(o){Object.keys(data).forEach(function(k){if(k!=='updatedAt')o[k]=data[k]})}T(msg);render()}catch(e){T('❌ '+(e.code==='permission-denied'?'مش مسموح: اتأكد إنك داخل بحساب الأدمن':e.message))}}
  function bind(){
    var c=g('fpa-create');if(c)c.onclick=async function(){var st=g('fpa-st');
      var dup=findDup({name:g('fpa-name').value,regNumber:g('fpa-reg').value,phone:g('fpa-phone').value});
      if(dup.length&&!confirm('⚠️ ممكن الجمعية دي عندها حساب بالفعل:\n\n'+dup.map(function(x){return '• '+x.o.name+' ('+x.o.email+') — نفس '+x.why.join(' و ')}).join('\n')+
        '\n\nكل جمعية المفروض يبقى ليها حساب واحد. لو عايزة تغير الإيميل، تغيره من لوحتها.\n\nتكمل وتعمل حساب جديد برضه؟'))return;c.disabled=true;st.textContent='⏳ جاري الإنشاء…';
      try{var u=g('fpa-until').value;await createAccount({name:g('fpa-name').value.trim(),email:g('fpa-email').value,phone:g('fpa-phone').value.trim(),gov:g('fpa-gov').value.trim(),regNumber:g('fpa-reg').value.trim(),contactName:g('fpa-cn').value.trim(),
          until:u?new Date(u+'T23:59:00'):null,waitlistId:g('fpa-wid').value});
        T(S.lastExisted?'✅ اتعمل حساب الجمعية. الإيميل ده عليه حساب على تنمويين مصر بالفعل، فهيدخلوا المنصة بنفس كلمة المرور بتاعته':'✅ اتعمل الحساب واتبعت للجمعية إيميل تحط منه كلمة المرور');['fpa-name','fpa-email','fpa-reg','fpa-phone','fpa-gov','fpa-wid','fpa-cn'].forEach(function(k){g(k).value=''});c.disabled=false;g('fpa-st').textContent='';await load()}
      catch(e){st.textContent='❌ '+e.message;c.disabled=false}};
    document.querySelectorAll('#fpa-head [data-tab]').forEach(function(b){b.onclick=function(){if(S.tab===b.dataset.tab)return;S.tab=b.dataset.tab;S.f='';render()}});
    bindFill();bindTrial();bindMail();if(S.tab==='follow')bindFollow();
    var q=g('fpa-q');if(q)q.oninput=function(){S.q=q.value;var a=g('adm-search');if(a)a.value=q.value;renderList()};
    // خانة البحث اللي فوق خالص في لوحة الأدمن بتبحث هنا كمان لما تبويب حسابات المنصة مفتوح
    var top=g('adm-search');if(top&&!top._fpa){top._fpa=1;top.addEventListener('input',function(){var b=g('adm-form-fpaccounts');if(!b||b.style.display==='none')return;S.q=top.value;var m=g('fpa-q');if(m)m.value=top.value;renderList()})}var f=g('fpa-f');if(f)f.onchange=function(){S.f=f.value;renderList()};
    bindList()}
  function bindFill(){document.querySelectorAll('[data-fill]').forEach(function(b){b.onclick=function(){var w=S.wait.find(function(x){return x.id===b.dataset.fill});if(!w)return;
      g('fpa-name').value=w.orgName||'';g('fpa-email').value=w.contactEmail||w.email||'';g('fpa-phone').value=w.phone||'';g('fpa-gov').value=w.gov||'';g('fpa-reg').value=w.regNumber||'';g('fpa-cn').value=w.contactName||'';g('fpa-wid').value=w.id;g('fpa-name').scrollIntoView({behavior:'smooth',block:'center'})}});}
  function bindList(){document.querySelectorAll('#fpa-list [data-tabgo]').forEach(function(b){b.onclick=function(){S.tab=b.dataset.tabgo;S.f='';render();var x=g('adm-form-fpaccounts');if(x)x.scrollIntoView({behavior:'smooth'})}});document.querySelectorAll('#fpa-list [data-org]').forEach(function(card){var id=card.dataset.org;var o=S.orgs.find(function(x){return x.id===id});if(!o)return;
    card.querySelectorAll('[data-ext]').forEach(function(b){b.onclick=function(){var d=addMonths(toD(o.paidUntil),+b.dataset.ext),x={paidUntil:TS(d),status:'active'};if(o.plan==='trial'){if(!confirm('تحويل «'+o.name+'» من حساب تجريبي لاشتراك مدفوع لحد '+fmt(d)+'؟'))return;x.plan='paid';x.seats=Math.max(3,+o.seats||0)}extend(o,d,x,o.plan==='trial'?'✅ اتحول لاشتراك لحد '+fmt(d):'✅ اتمد الاشتراك حتى '+fmt(d),+b.dataset.ext)}});
    var gb=card.querySelector('[data-gift]');if(gb)gb.onclick=function(){giftOnly(o,gb)};
    var s=card.querySelector('[data-set]');if(s)s.onclick=function(){var v=card.querySelector('[data-date]').value;if(!v){T('اختار التاريخ');return}var d=new Date(v+'T23:59:00'),x={paidUntil:TS(d),status:'active'};if(o.plan==='trial'&&confirm('تحوّل «'+o.name+'» لاشتراك مدفوع؟\n\nOK = اشتراك مدفوع بـ 3 مستخدمين\nCancel = يفضل تجريبي ويتمد بس')){x.plan='paid';x.seats=Math.max(3,+o.seats||0)}extend(o,d,x,'✅ الحساب شغال حتى '+fmt(d))};
    var off=card.querySelector('[data-off]');if(off)off.onclick=function(){if(confirm('إيقاف حساب '+o.name+'؟ الجمعية مش هتقدر تستخدم المنصة لحد ما تشغله تاني.'))upd(id,{status:'suspended'},'⏸ اتوقف الحساب')};
    var on=card.querySelector('[data-on]');if(on)on.onclick=function(){var until=toD(o.paidUntil);if(!until||until<new Date()){T('الاشتراك منتهي: مد الاشتراك أو حدد تاريخ جديد');return}upd(id,{status:'active'},'▶ اتشغل الحساب')};
    var r=card.querySelector('[data-reset]');if(r)r.onclick=function(){sendReset(o.email,id,r)};
    var rl=card.querySelector('[data-rlink]');if(rl)rl.onclick=function(){copyReset(o.email,o.phone,o.name,rl)};
    card.querySelectorAll('[data-mlink]').forEach(function(b){b.onclick=function(){copyReset(b.dataset.mlink,o.phone,o.name,b)}});
    card.querySelectorAll('[data-mreset]').forEach(function(b){b.onclick=function(){sendReset(b.dataset.mreset,id,b)}});
    card.querySelectorAll('[data-mdel]').forEach(function(b){b.onclick=async function(){var m=mems(o).find(function(x){return x.uid===b.dataset.mdel});if(!m)return;
      if(!confirm('حذف '+(m.name||m.email)+' ('+m.email+') من فريق «'+o.name+'»؟\n\nمش هيقدر يدخل على بيانات الجمعية. حسابه نفسه على تنمويين مصر هيفضل زي ما هو.'))return;
      b.disabled=true;try{await team({action:'remove',orgId:id,uid:m.uid});S.mem[id]=mems(o).filter(function(x){return x.uid!==m.uid});T('🗑 اتحذف '+(m.name||m.email)+' من الفريق');renderList()}
      catch(e){b.disabled=false;T('❌ '+e.message)}}});
    var se=card.querySelector('[data-seats]');if(se)se.onchange=function(){var v=Math.max(1,Math.min(20,+se.value||3));upd(id,{seats:v},'✅ الحد الأقصى بقى '+v+' مستخدمين')};
    var n=card.querySelector('[data-notes]');if(n)n.onchange=function(){upd(id,{notes:n.value.trim()},'اتحفظت الملاحظة')}})}
  // ---------- 📋 متابعة الحسابات المفعلة ----------
  // كل بيانات المتابعة متخزنة في orgs/{id}.follow: training / papers / next / lastContact / note
  var SLA={account:2,training:7,profile:14},PROF_OK=70;
  var FW={prof:{},use:{},loaded:false,loading:false,f:''};
  var dd=function(a,b){return Math.floor(((b||new Date())-a)/864e5)};
  var pd=function(s){if(!s)return null;var d=new Date(String(s).length<=10?s+'T12:00:00':s);return isNaN(d)?null:d};
  function depDate(o){var w=bk(o),L=((w&&w._rcAll)||[]).filter(function(x){return x.status!=='void'});
    var dep=L.filter(function(x){return x.kind==='deposit'}),src=dep.length?dep:L,ds=src.map(function(x){return pd(x.date)}).filter(Boolean).sort(function(a,b){return a-b});
    return ds[0]?{d:ds[0],k:dep.length?'العربون':'أول دفعة'}:null}
  function profPct(P){if(!P)return null;var A=function(x){return Array.isArray(x)?x:[]},miss=[],c=function(v,m){if(!v)miss.push(m)},sy=P.systems||{},docs=P.docs||{},bud=P.budgets||{};
    c(P.name,'اسم الجمعية');c(P.reg,'رقم الإشهار');c(P.vision,'الرؤية');c(P.mission,'الرسالة');c(A(P.themes).length,'مجالات العمل');c(A(P.govs).length,'المحافظات');c(A(P.groups).length,'الفئات المستهدفة');
    c(Object.values(bud).filter(Number).length>=2,'ميزانيات آخر سنتين');c(A(P.projects).length>=2,'مشروعات سابقة');c(A(P.team).length>=3,'الفريق الرئيسي');c(A(P.partners).length,'الشركاء');c(sy.me,'نظام المتابعة والتقييم');c(sy.finance,'النظام المالي');
    var dv=Object.values(docs);c(dv.filter(function(d){return d&&d.s==='متوفر'}).length>=6,'مستندات وسياسات');c(dv.every(function(d){return !d||d.s!=='متوفر'||d.ref}),'مراجع المستندات');c(P.achievements,'الإنجازات');c(+P.ownFunds,'الموارد الذاتية');
    return {pct:Math.round((17-miss.length)/17*100),miss:miss}}
  async function loadProfiles(){if(FW.loading||FW.loaded)return;FW.loading=true;
    // الأول من السيرفر (نفس معادلة المنصة وبصلاحيات كاملة) + الاستهلاك الإجمالي
    try{var r=await firebase.app().functions('europe-west1').httpsCallable('fpFollow')({});var M=(r.data&&r.data.orgs)||{};
      Object.keys(M).forEach(function(id){var x=M[id];FW.prof[id]={pct:x.pct,miss:x.miss||[],none:!x.has,at:x.at?new Date(x.at):null};FW.use[id]=x.use||null});
      FW.srv=true;FW.loading=false;FW.loaded=true;if(S.tab==='follow')render();return}catch(e){console.warn('fpFollow',e);FW.srv=false}
    var L=S.orgs.filter(function(o){return !isTr(o)});
    // نفس حسبة المنصة بالظبط: لو الجمعية لسه ما فتحتش البروفايل، المنصة بتبدأه باسمها ورقم إشهارها من حسابها
    await Promise.all(L.map(function(o){var ref=db.collection('orgs').doc(o.id).collection('fp').doc('profile');
      return ref.get({source:'server'}).catch(function(){return ref.get()}).then(function(s){var x=s.exists?s.data():null,P=null,at=null;
      if(x&&typeof x.j==='string'){try{P=JSON.parse(x.j)}catch(e){}at=toD(x.u)}else P=x;
      if(!P)P={name:o.name||'',short:o.name||'',email:o.email||'',phone:o.phone||'',hq:o.gov||'',reg:o.regNumber||''};
      var r=profPct(P);r.at=at;r.none=!x;FW.prof[o.id]=r}).catch(function(e){FW.prof[o.id]={err:e.code||e.message}})}));
    FW.loading=false;FW.loaded=true;if(S.tab==='follow')render()}
  // حالة كل بند: k = ok / warn / bad / na
  function fState(o){var F=o.follow||{},now=new Date(),st=state(o),until=toD(o.paidUntil),dep=depDate(o),created=toD(o.createdAt),li=lastIn(o),pr=FW.prof[o.id],it={};
    if(st.k==='off')it.pay={k:'bad',t:'الحساب موقوف'};
    else if(!until||until<now)it.pay={k:'bad',t:'متأخرة في الدفع '+(until?dd(until)+' يوم':'')+' (انتهى '+fmt(until)+')'};
    else{var left=Math.ceil((until-now)/864e5);it.pay=left<=7?{k:'warn',t:'التجديد خلال '+left+' يوم ('+fmt(until)+')'}:{k:'ok',t:'مدفوع لحد '+fmt(until)}}
    var tr=F.training||{};it.tr=tr.done?{k:'ok',t:'خدت التدريب'+(tr.at?' '+fmt(toD(tr.at)):'')}:{k:dep&&dd(dep.d)>SLA.training?'bad':'warn',t:'لسه ما خدتش تدريب'+(dep?' • '+dd(dep.d)+' يوم من '+dep.k:'')};
    if(!pr)it.pf={k:'na',t:FW.loading?'⏳ بنحسب البروفايل…':'البروفايل مش متحمّل'};
    else if(pr.err)it.pf={k:'na',t:'مش قادر أقرا البروفايل ('+pr.err+')'};
    else{var late=dep&&dd(dep.d)>SLA.profile;it.pf={k:pr.pct>=PROF_OK?'ok':late?'bad':'warn',t:'البروفايل '+pr.pct+'%'+(F.profileOk?' • اتراجع ✔':''),miss:pr.miss}}
    var pp=F.papers||{};it.pp=pp.done?{k:'ok',t:'الورق وصل'+(pp.at?' '+fmt(toD(pp.at)):'')}:{k:'warn',t:'الورق لسه ما وصلش'+(pp.miss?' • ناقص: '+pp.miss:'')};
    // التزامنا: من تاريخ العربون لحد إنشاء الحساب والتدريب
    if(!dep)it.us={k:'na',t:'مفيش إيصال عربون مسجل'};
    else{var accDays=created?dd(dep.d,created):null,lateAcc=accDays!=null&&accDays>SLA.account,lateTr=!tr.done&&dd(dep.d)>SLA.training;
      it.us={k:lateTr?'bad':lateAcc?'warn':'ok',t:dep.k+' '+fmt(dep.d)+' • الحساب اتعمل بعد '+(accDays==null?'—':Math.max(0,accDays)+' يوم')+(lateTr?' • احنا متأخرين في التدريب '+(dd(dep.d)-SLA.training)+' يوم':'')}}
    var idle=li?dd(li):null;it.use=!li?{k:'bad',t:'محدش دخل الحساب لحد دلوقتي'}:idle>14?{k:'warn',t:'آخر دخول من '+idle+' يوم'}:{k:'ok',t:'آخر دخول '+fmt(li)};
    var nx=pd(F.next);it.nx=nx?{k:nx<now?'bad':'ok',t:'المتابعة الجاية '+fmt(nx)+(nx<now?' (فاتت)':'')}:null;
    var n=0;['pay','tr','pf','pp','us','use'].forEach(function(k){if(it[k].k==='bad')n+=2;else if(it[k].k==='warn')n++});if(it.nx&&it.nx.k==='bad')n++;it.score=n;return it}
  var FC={ok:['#0f8a5f','#e0f4ec','✅'],warn:['#a86300','#fdf0d7','⚠️'],bad:['#b33a3a','#fbe6e6','⛔'],na:['#64758a','#eef2f6','•']};
  function waT(o,k,s){var n=o.waName||o.contactName||o.name;
    return {pay:'أهلا '+n+' 👋\nمعاك فريق منصة فرص تنمويين مصر. حابين نفكركم إن اشتراك «'+o.name+'» على المنصة '+(s.pay.k==='bad'?'انتهى بتاريخ ':'بيخلص بتاريخ ')+fmt(toD(o.paidUntil))+'، وعشان حسابكم يفضل شغال من غير ما يقف، ياريت نرتب التجديد. تحبوا نبعتلكم تفاصيل التحويل؟',
      tr:'أهلا '+n+' 👋\nمعاك فريق منصة فرص تنمويين مصر. عايزين نحدد معاكم ميعاد للتدريب على المنصة (حوالي ساعة أونلاين) عشان فريقكم يستفيد من كل أدواتها. إيه الأيام والمواعيد المناسبة ليكم؟',
      pf:'أهلا '+n+' 👋\nبروفايل «'+o.name+'» على المنصة مكتمل '+((FW.prof[o.id]||{}).pct||0)+'% بس. كل ما البروفايل يكمل، المقترحات والميزانيات بتطلع أدق وأقرب لجمعيتكم. الناقص: '+(((FW.prof[o.id]||{}).miss)||[]).slice(0,5).join('، ')+'. لو محتاجين مساعدة قولولنا.',
      pp:'أهلا '+n+' 👋\nمعاك فريق منصة فرص تنمويين مصر. لسه مستنيين منكم الورق الخاص بالاشتراك'+((o.follow&&o.follow.papers&&o.follow.papers.miss)?' ('+o.follow.papers.miss+')':'')+'. ممكن تبعتوه هنا على الواتساب؟ شكرا ليكم 🙏'}[k]}
  // ---- واجهة بسيطة: صف لكل جمعية + شاشة «تحديث» واحدة + شاشة «واتساب» ----
  var FF=[['','الكل'],['pay','💰 الدفع'],['tr','🎓 التدريب'],['pf','👤 البروفايل'],['pp','📄 الورق'],['use','🔑 مش بيدخلوا'],['ai','⚡ استهلاك قليل'],['us','⏱️ احنا متأخرين']];
  var kU=function(n){n=+n||0;return n>=1e3?(n/1e3).toFixed(1).replace('.0','')+'K':String(n)};
  function useAll(o){var u=FW.use[o.id];if(!FW.loaded)return {t:'…',k:'na'};if(!u||!u.calls)return {t:'ولا طلب',k:'bad'};
    var m=u.month||{};return {t:kU(u.calls)+' طلب • $'+(u.usd||0).toFixed(2)+(m.calls?' • الشهر ده '+kU(m.calls):' • الشهر ده 0'),k:m.calls?'ok':'warn'}}
  function short(o,s){var F=o.follow||{},until=toD(o.paidUntil),now=new Date(),li=lastIn(o),pr=FW.prof[o.id];
    return {pay:s.pay.k==='ok'?'مدفوع':s.pay.k==='warn'?'التجديد بعد '+Math.ceil((until-now)/864e5)+' يوم':(state(o).k==='off'?'موقوف':'متأخرة '+(until?dd(until):'')+' يوم'),
      tr:(F.training||{}).done?'اتدربوا':'لسه',pf:pr&&pr.pct!=null?pr.pct+'%':'…',pp:(F.papers||{}).done?'وصل':'لسه',
      use:!li?'محدش دخل':dd(li)===0?'دخلوا النهارده':'آخر دخول '+dd(li)+' يوم'}}
  function followHead(){var L=S.orgs.filter(function(o){return !isTr(o)}),c={need:0,pay:0,tr:0,pp:0};
    L.forEach(function(o){var x=fState(o);if(x.score)c.need++;if(x.pay.k==='bad')c.pay++;if(x.tr.k!=='ok')c.tr++;if(x.pp.k!=='ok')c.pp++});
    var box=function(n,t,red){return '<div><b'+(red&&n?' style="color:#b33a3a"':'')+'>'+n+'</b><small>'+t+'</small></div>'};
    return '<div class="fpa-k">'+box(c.need,'محتاجين متابعة',1)+box(c.pay,'متأخرين في الدفع',1)+box(c.tr,'لسه ما اتدربوش')+box(c.pp,'الورق لسه')+'</div>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 8px">'+FF.map(function(x){var on=FW.f===x[0];return '<button type="button" data-fwf="'+x[0]+'" style="border:1px solid '+(on?'#1a3a6e':'#d6e0ea')+';background:'+(on?'#1a3a6e':'#fff')+';color:'+(on?'#fff':'#1a3a6e')+';border-radius:20px;padding:5px 12px;font-family:inherit;font-size:12.5px;font-weight:700;cursor:pointer">'+x[1]+'</button>'}).join('')+'</div>'+
      '<div class="fpa-m" style="margin-bottom:8px">✅ تمام • ⚠️ خد بالك • ⛔ متأخر — دوس «✏️ تحديث» على أي جمعية عشان تسجل التدريب والورق ورقم التواصل.</div>'}
  function followCard(o){var s=fState(o),t=short(o,s);
    var b=function(ic,lbl,txt,k){var c=FC[k]||FC.na;return '<span style="display:inline-flex;align-items:center;gap:4px;background:'+c[1]+';color:'+c[0]+';border-radius:8px;padding:4px 8px;font-size:12px;font-weight:700;white-space:nowrap">'+ic+' '+lbl+': '+esc(txt)+'</span>'};
    return '<div class="fpa-card" data-fw="'+o.id+'" style="padding:12px'+(s.score>=4?';border-color:#f1b4b4':'')+'">'+
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font-size:15px">'+(s.score>=2?'🔴 ':s.score?'🟡 ':'🟢 ')+esc(o.name)+'</b>'+
      '<div style="display:flex;gap:6px;flex:none"><button class="fpa-b p" data-fwedit>✏️ تحديث</button>'+(waPh(o)?'<button class="fpa-b" data-fwwa style="background:#e7f8ee;color:#0a7a45">💬 واتساب</button>':'')+'</div></div>'+
      '<div class="fpa-m" style="margin:4px 0 8px">📱 '+(waPh(o)?esc(o.waName||o.contactName||'')+' <span dir="ltr">'+esc(waPh(o))+'</span>':'<span style="color:#b33a3a">مفيش رقم تواصل، دوس تحديث وضيفه</span>')+'</div>'+
      '<div style="display:flex;flex-wrap:wrap;gap:5px">'+b('💰','الدفع',t.pay,s.pay.k)+b('🎓','التدريب',t.tr,s.tr.k)+b('👤','البروفايل',t.pf,s.pf.k)+b('📄','الورق',t.pp,s.pp.k)+b('🔑','الدخول',t.use,s.use.k)+(function(){var u=useAll(o);return b('⚡','الاستهلاك',u.t,u.k)})()+
        (s.us.k==='bad'?b('⏱️','احنا','متأخرين في التدريب','bad'):'')+(s.nx?b('📅','المتابعة',fmt(pd((o.follow||{}).next))+(s.nx.k==='bad'?' فاتت':''),s.nx.k):'')+'</div>'+
      ((o.follow||{}).note?'<div class="fpa-m" style="margin-top:6px">📝 '+esc(o.follow.note)+'</div>':'')+'</div>'}
  function followList(){if(!FW.loaded)loadProfiles();var q=nq(S.q);
    var L=S.orgs.filter(function(o){return !isTr(o)&&(!q||q.split(' ').every(function(t){return hay(o).indexOf(t)>-1}))}).map(function(o){return {o:o,s:fState(o)}})
      .filter(function(x){var f=FW.f;if(!f)return true;if(f==='ai'){var u=useAll(x.o);return u.k!=='ok'}return x.s[f].k==='bad'||(f!=='us'&&x.s[f].k==='warn')}).sort(function(a,b){return b.s.score-a.s.score});
    if(!L.length)return '<div class="fpa-m" style="text-align:center;padding:20px">'+(FW.f?'مفيش جمعيات عندها المشكلة دي 👌':'مفيش حسابات مفعلة')+'</div>';
    return L.map(function(x){return followCard(x.o)}).join('')+'<div style="text-align:center;margin-top:10px"><button class="fpa-b" id="fw-csv">⬇️ تنزيل ملف المتابعة</button></div>'}
  function fwSheet(title,html){var old=g('fw-sheet');if(old)old.remove();var d=document.createElement('div');d.id='fw-sheet';
    d.style.cssText='position:fixed;inset:0;background:rgba(10,25,45,.55);z-index:99999;display:flex;align-items:flex-end;justify-content:center';
    d.innerHTML='<div style="background:#fff;width:100%;max-width:560px;max-height:92vh;overflow:auto;border-radius:18px 18px 0 0;padding:16px 16px 24px;font-family:Cairo,sans-serif;direction:rtl;box-sizing:border-box">'+
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b style="font-size:16px;color:#1a3a6e">'+title+'</b><button type="button" data-x style="border:0;background:#eef2f6;border-radius:50%;width:34px;height:34px;font-size:16px;cursor:pointer">✕</button></div>'+html+'</div>';
    d.onclick=function(e){if(e.target===d||e.target.closest('[data-x]'))d.remove()};document.body.appendChild(d);return d}
  var SEC=function(t,h){return '<div style="border:1px solid #e3eaf2;border-radius:12px;padding:12px;margin-bottom:10px"><div style="font-weight:800;color:#1a3a6e;margin-bottom:8px">'+t+'</div>'+h+'</div>'};
  var LB=function(t){return '<div style="font-size:12.5px;font-weight:700;color:#3c4a5c;margin:6px 0 3px">'+t+'</div>'};
  var IN='width:100%;box-sizing:border-box;border:1px solid #cfd9e4;border-radius:10px;padding:10px;font-family:inherit;font-size:14px';
  var CK=function(id,on,t){return '<label style="display:flex;align-items:center;gap:10px;font-size:14px;font-weight:700;padding:6px 0;cursor:pointer"><input type="checkbox" id="'+id+'"'+(on?' checked':'')+' style="width:22px;height:22px">'+t+'</label>'};
  function openEdit(o){var F=o.follow||{},tr=F.training||{},pp=F.papers||{},pr=FW.prof[o.id]||{};
    var h=SEC('📱 بنكلمهم على مين؟',LB('اسم المسؤول')+'<input id="fe-cn" style="'+IN+'" value="'+esc(o.waName||o.contactName||'')+'">'+LB('رقم الواتساب')+'<input id="fe-ph" dir="ltr" inputmode="tel" placeholder="01xxxxxxxxx" style="'+IN+'" value="'+esc(waPh(o))+'">'+
        '<div class="fpa-m" style="margin-top:4px">لو المسؤول اتغير، امسح الرقم واكتب رقم المسؤول الجديد. ده الرقم اللي زرار الواتساب هيفتحه.</div>')+
      SEC('✅ الخطوات',CK('fe-tr',tr.done,'🎓 الجمعية خدت التدريب على المنصة')+'<div id="fe-trw" style="'+(tr.done?'':'display:none')+'">'+LB('تاريخ التدريب')+'<input id="fe-trd" type="date" style="'+IN+'" value="'+ymd(toD(tr.at)||new Date())+'"></div>'+
        CK('fe-pp',pp.done,'📄 الورق وصل')+'<div id="fe-ppw" style="'+(pp.done?'display:none':'')+'">'+LB('الورق الناقص')+'<input id="fe-ppm" style="'+IN+'" placeholder="مثلا: العقد الموقع، صورة الإشهار" value="'+esc(pp.miss||'')+'"></div>'+
        CK('fe-po',F.profileOk,'👤 راجعت البروفايل بتاعهم')+(pr.pct!=null?'<div class="fpa-m">البروفايل مكتمل '+pr.pct+'%'+(pr.none?' (الجمعية لسه ما فتحتش البروفايل)':pr.at?' • آخر تعديل '+fmt(pr.at):'')+(pr.miss&&pr.miss.length?' • ناقص: '+esc(pr.miss.join('، ')):'')+'</div>':''))+
      (function(){var u=FW.use[o.id];if(!u||!u.calls)return SEC('⚡ الاستهلاك','<div class="fpa-m">الجمعية لسه ما استخدمتش أدوات الكتابة على المنصة.</div>');
        var T={full:'مقترح كامل',section:'أقسام',budget:'ميزانية',translate:'ترجمة',idea:'أفكار',concept:'ورقة مفاهيمية'},tk=Object.keys(u.tasks||{}).sort(function(a,b){return u.tasks[b]-u.tasks[a]}).slice(0,6).map(function(k){return (T[k]||k)+': '+u.tasks[k]}).join(' • ');
        return SEC('⚡ الاستهلاك','<div style="font-size:14px;font-weight:700">'+kU(u.calls)+' طلب من أول الاشتراك • $'+(u.usd||0).toFixed(2)+'</div><div class="fpa-m">الشهر ده: '+kU((u.month||{}).calls)+' طلب • آخر استخدام: '+(u.last?fmt(new Date(u.last)):'—')+'</div>'+(tk?'<div class="fpa-m" style="margin-top:4px">'+esc(tk)+'</div>':''))})()+
      SEC('📅 المتابعة',LB('ميعاد المتابعة الجاية')+'<input id="fe-nx" type="date" style="'+IN+'" value="'+esc(F.next||'')+'">'+LB('ملاحظة')+'<textarea id="fe-nt" rows="2" style="'+IN+'" placeholder="اتفقنا على إيه…">'+esc(F.note||'')+'</textarea>'+CK('fe-call',false,'📞 كلمتهم النهارده')+
        (F.lastContact?'<div class="fpa-m">آخر تواصل: '+fmt(toD(F.lastContact))+'</div>':''))+
      '<div style="display:flex;gap:8px"><button type="button" id="fe-save" style="flex:1;border:0;background:#1a3a6e;color:#fff;border-radius:12px;padding:13px;font-family:inherit;font-size:15px;font-weight:800;cursor:pointer">💾 حفظ</button><button type="button" data-x style="border:0;background:#eef2f6;border-radius:12px;padding:13px 18px;font-family:inherit;font-weight:700;cursor:pointer">إلغاء</button></div>';
    var d=fwSheet('✏️ '+esc(o.name),h),q=function(s){return d.querySelector(s)};
    q('#fe-tr').onchange=function(){q('#fe-trw').style.display=this.checked?'':'none'};q('#fe-pp').onchange=function(){q('#fe-ppw').style.display=this.checked?'none':''};
    q('#fe-save').onclick=async function(){var raw=q('#fe-ph').value.trim(),dg=phone(raw);if(raw&&!dg){T('رقم الواتساب مش مظبوط: اكتبه 11 رقم زي 01012345678');return}
      var trd=q('#fe-trd').value,up={updatedAt:FV().serverTimestamp(),waName:q('#fe-cn').value.trim(),waPhone:dg?'0'+dg:'',
        'follow.training':q('#fe-tr').checked?{done:true,at:TS(trd?new Date(trd+'T12:00:00'):new Date())}:{done:false},
        'follow.papers':q('#fe-pp').checked?{done:true,at:(pp.done&&pp.at)||TS(new Date())}:{done:false,miss:q('#fe-ppm').value.trim()},
        'follow.profileOk':q('#fe-po').checked,'follow.next':q('#fe-nx').value||'','follow.note':q('#fe-nt').value.trim()};
      if(q('#fe-call').checked)up['follow.lastContact']=TS(new Date());this.disabled=true;this.textContent='⏳ جاري الحفظ…';
      try{await db.collection('orgs').doc(o.id).update(up);o.waName=up.waName;o.waPhone=up.waPhone;o.follow=o.follow||{};
        Object.keys(up).forEach(function(k){if(k.indexOf('follow.')===0)o.follow[k.slice(7)]=up[k]});d.remove();T('✅ اتحفظت بيانات '+o.name);render()}
      catch(e){this.disabled=false;this.textContent='💾 حفظ';T('❌ '+(e.code==='permission-denied'?'مش مسموح: اتأكد إنك داخل بحساب الأدمن':e.message))}}}
  function openWa(o){var s=fState(o),ks=['pay','tr','pf','pp'],need=ks.filter(function(k){return s[k].k!=='ok'&&s[k].k!=='na'}),rest=ks.filter(function(k){return need.indexOf(k)<0});
    var L={pay:'💰 تذكير بالدفع والتجديد',tr:'🎓 تحديد ميعاد التدريب',pf:'👤 تكملة البروفايل',pp:'📄 طلب الورق'};
    var btn=function(k,hi){return '<a target="_blank" rel="noopener" href="'+waLink(waPh(o),waT(o,k,s))+'" style="display:block;text-decoration:none;border-radius:12px;padding:12px;margin-bottom:8px;font-weight:800;font-size:14px;'+(hi?'background:#e7f8ee;color:#0a7a45;border:1px solid #9fdcbc':'background:#f3f6f9;color:#3c4a5c;border:1px solid #e3eaf2')+'">'+L[k]+'</a>'};
    fwSheet('💬 واتساب: '+esc(o.waName||o.contactName||o.name),'<div class="fpa-m" style="margin-bottom:8px">هيفتح واتساب على <span dir="ltr">'+esc(waPh(o))+'</span> والرسالة جاهزة، وانت تراجعها وتبعت.</div>'+
      (need.length?'<div style="font-weight:800;margin-bottom:6px">المطلوب معاهم دلوقتي</div>'+need.map(function(k){return btn(k,1)}).join(''):'<div class="fpa-m" style="margin-bottom:8px">مفيش حاجة متأخرة عندهم 👌</div>')+
      (rest.length?'<div style="font-weight:800;margin:6px 0">رسايل تانية</div>'+rest.map(function(k){return btn(k,0)}).join(''):'')+
      '<a target="_blank" rel="noopener" href="'+waLink(waPh(o),'')+'" style="display:block;text-align:center;text-decoration:none;color:#1a3a6e;font-weight:700;padding:8px">فتح الشات من غير رسالة</a>')}
  function bindFollow(){document.querySelectorAll('#fpa-head [data-fwf]').forEach(function(b){b.onclick=function(){FW.f=b.dataset.fwf;render()}});bindFollowList()}
  function bindFollowList(){
    var cv=g('fw-csv');if(cv)cv.onclick=function(){var rows=[['الجمعية','الإيميل','مسؤول التواصل','واتساب','الدفع','التدريب','البروفايل','الورق','التزامنا','الاستخدام','إجمالي الطلبات','التكلفة $','طلبات الشهر ده','المتابعة الجاية','آخر تواصل','ملاحظة']];
      S.orgs.filter(function(o){return !isTr(o)}).forEach(function(o){var s=fState(o),F=o.follow||{};rows.push([o.name,o.email,o.waName||o.contactName||'',waPh(o),s.pay.t,s.tr.t,s.pf.t,s.pp.t,s.us.t,s.use.t,(FW.use[o.id]||{}).calls||0,((FW.use[o.id]||{}).usd||0).toFixed(2),((FW.use[o.id]||{}).month||{}).calls||0,F.next||'',F.lastContact?fmt(toD(F.lastContact)):'',F.note||''])});
      var csv='\ufeff'+rows.map(function(r){return r.map(function(v){v=String(v==null?'':v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(',')}).join('\n');
      var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='متابعة حسابات المنصة '+ymd(new Date())+'.csv';document.body.appendChild(a);a.click();a.remove()};
    document.querySelectorAll('#fpa-list [data-fw]').forEach(function(card){var o=S.orgs.find(function(x){return x.id===card.dataset.fw});if(!o)return;
      var e=card.querySelector('[data-fwedit]');if(e)e.onclick=function(){openEdit(o)};var w=card.querySelector('[data-fwwa]');if(w)w.onclick=function(){openWa(o)}})}
  // ---------- ربط التبويب في لوحة الأدمن (نفس طريقة تبويب التواصل) ----------
  function mount(){var bar=document.querySelector('.adm-tab[onclick*="\'settings\'"]');var list=g('adm-list');
    if(!bar||!list)return false;if(document.querySelector('.adm-tab[data-tma]'))return true;
    var t=document.createElement('div');t.className='adm-tab';t.setAttribute('data-tma','1');t.style.cssText='background:#eef3ff;color:#1a3a6e;border-color:#1a3a6e';t.textContent='🔑 حسابات المنصة';
    t.onclick=function(){try{setAdmTab(t,'fpaccounts')}catch(e){console.warn(e)}};bar.parentNode.insertBefore(t,bar);
    var box=document.createElement('div');box.id='adm-form-fpaccounts';box.style.cssText='display:none;padding:0 16px 100px';
    box.innerHTML='<div style="font-size:13px;font-weight:800;color:#1a3a6e;margin:12px 0 8px">🔑 حسابات الجمعيات على منصة الفرص</div><div id="fpa-head"></div><div id="fpa-list"></div>';
    list.parentNode.insertBefore(box,list.nextSibling);
    var orig=window.setAdmTab;
    window.setAdmTab=function(el,tab){var b=g('adm-form-fpaccounts');
      if(tab==='fpaccounts'){try{admTab='fpaccounts'}catch(e){}
        document.querySelectorAll('.adm-tab').forEach(function(x){x.classList.remove('on')});el.classList.add('on');
        document.querySelectorAll('[id^="adm-form-"]').forEach(function(x){if(x.id!=='adm-form-fpaccounts')x.style.display='none'});
        ['adm-list','tm-list-export'].forEach(function(id){var x=g(id);if(x)x.style.display='none'});
        b.style.display='block';if(typeof auth==='undefined'||!auth.currentUser){g('fpa-list').innerHTML='<div style="text-align:center;padding:20px;color:#e05050">❌ يجب تسجيل دخول الأدمن أولاً</div>';return}
        var tq=g('adm-search');S.q=tq?tq.value:'';load();return}
      if(b)b.style.display='none';return orig.apply(this,arguments)};
    for(var k in orig)window.setAdmTab[k]=orig[k];
    return true}
  var tries=0;var iv=setInterval(function(){if(mount()||++tries>40)clearInterval(iv)},500);
  window.tmaCreateAccount=createAccount;
})();
