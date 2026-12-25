// تاب «📊 زيارات الموقع» في الأدمن: أرقام tanmoyeenmasr.com من Google Analytics عن طريق function siteStats
(function(){
  var DAYS=30, busy=false;
  var T_AR={grants:'💰 منصة المنح',suppliers:'🏭 منصة التوريدات',google_play:'📲 تحميل من Google Play',facebook:'👥 جروب فيسبوك',whatsapp:'💬 واتساب',email:'✉️ إيميل',
    menu:'☰ تنقّل جوه الصفحة (مش خروج)',app:'📱 الصفحة الرئيسية للتطبيق',app_job:'💼 فتح وظيفة معيّنة',app_tender:'📋 فتح مناقصة معيّنة',
    app__form_jobs:'💼 قايمة كل الوظائف',app__form_tenders:'📋 قايمة كل المناقصات',app__form_job:'📢 انشر وظيفة',app__form_tender:'📢 انشر مناقصة',
    app__form_consult:'🤝 اطلب استشارة',app__form_funding:'💰 حجز منصة المنح (من التطبيق)',app__form_account:'🗂️ سجّل في الأدلة',app__form_volunteer:'🙋 دليل المتطوعين',
    app_academy:'🎓 الأكاديمية',app_assoc:'🏆 مسابقة أفضل جمعية',app_volunteer:'🙋 مسابقة أفضل متطوع',app_donor_guide:'📘 دليل المانحين',
    app_english_plan_index:'🗣️ خطة الإنجليزي',app_privacy_policy:'سياسة الخصوصية',app_child_safety:'معايير حماية الأطفال'};
  var S_AR={header:'الشريط اللي فوق',hero:'أول الصفحة',free:'خدماتنا مجانية',app:'قسم التطبيق',platforms:'المنصات',suppliers:'قسم التوريدات',grants:'قسم منصة المنح',
    opps:'أحدث الفرص',dirs:'الأدلة',work:'من شغلنا',contests:'المسابقات',orgs:'الجمعيات',join:'انضم للمجتمع'};
  var SRC_AR={'(direct)':'كتبوا العنوان / مباشر','m.facebook.com':'فيسبوك (موبايل)','l.facebook.com':'فيسبوك','facebook.com':'فيسبوك','lm.facebook.com':'فيسبوك (لايت)',
    'google':'جوجل','bing':'Bing','l.instagram.com':'إنستجرام','wa.me':'واتساب','(not set)':'غير معروف'};
  var REG_AR={Cairo:'القاهرة',Giza:'الجيزة',Alexandria:'الإسكندرية',Qalyubia:'القليوبية',Sharqia:'الشرقية',Dakahlia:'الدقهلية',Gharbia:'الغربية',Monufia:'المنوفية',Beheira:'البحيرة','Kafr El Sheikh':'كفر الشيخ',Damietta:'دمياط','Port Said':'بورسعيد',Ismailia:'الإسماعيلية',Suez:'السويس',Faiyum:'الفيوم','Beni Suef':'بني سويف',Minya:'المنيا',Asyut:'أسيوط',Sohag:'سوهاج',Qena:'قنا',Luxor:'الأقصر',Aswan:'أسوان','Red Sea':'البحر الأحمر','New Valley':'الوادي الجديد',Matrouh:'مطروح','North Sinai':'شمال سيناء','South Sinai':'جنوب سيناء'};
  var DEV_AR={mobile:'📱 موبايل',desktop:'💻 كمبيوتر',tablet:'📲 تابلت'};
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function fmt(n){return (+n||0).toLocaleString('en-US');}
  function tLabel(k){ if(T_AR[k]) return T_AR[k]; if(/^app_/.test(k)) return 'التطبيق: '+k.slice(4).replace(/_+/g,' ').trim(); return k; }
  function box(){ var el=document.getElementById('adm-form-sitestats'); if(!el){ el=document.createElement('div'); el.id='adm-form-sitestats'; el.style.cssText='display:none;padding:0 12px 100px';
      var list=document.getElementById('adm-list'); list.parentNode.insertBefore(el,list); } return el; }
  function card(title,body){return '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:12px;margin-bottom:10px"><div style="font-weight:800;font-size:13px;color:#1c355f;margin-bottom:8px">'+title+'</div>'+body+'</div>';}
  function bars(rows,label,unit){ if(!rows||!rows.length) return '<div style="font-size:12px;color:#6b7a8d">لسه مافيش بيانات</div>';
    var max=Math.max.apply(null,rows.map(function(r){return r.n;}))||1;
    return rows.map(function(r){var w=Math.max(3,Math.round(r.n/max*100));
      return '<div style="margin:6px 0"><div style="display:flex;justify-content:space-between;font-size:12px"><span>'+esc(label(r.k))+'</span><b>'+fmt(r.n)+(r.u!=null?' <span style="font-weight:400;color:#6b7a8d">('+fmt(r.u)+' زائر)</span>':'')+'</b></div>'+
      '<div style="height:7px;background:#eef3f8;border-radius:5px;margin-top:3px"><div style="height:7px;width:'+w+'%;background:#0a6fa6;border-radius:5px;margin-right:0;margin-left:auto"></div></div></div>';}).join(''); }
  function daily(rows){ if(!rows||!rows.length) return '<div style="font-size:12px;color:#6b7a8d">لسه مافيش بيانات</div>';
    var max=Math.max.apply(null,rows.map(function(r){return r.users;}))||1, W=Math.max(6,Math.floor(300/rows.length));
    var svg='<svg viewBox="0 0 '+(rows.length*W)+' 110" style="width:100%;height:120px;direction:ltr">'+rows.map(function(r,i){var h=Math.round(r.users/max*90);
      return '<rect x="'+(i*W+1)+'" y="'+(100-h)+'" width="'+(W-2)+'" height="'+h+'" rx="2" fill="#19a7e6"><title>'+r.date.slice(6)+'/'+r.date.slice(4,6)+': '+r.users+' زائر</title></rect>';}).join('')+'</svg>';
    var a=rows[0].date,b=rows[rows.length-1].date;
    return svg+'<div style="display:flex;justify-content:space-between;font-size:10px;color:#6b7a8d;direction:ltr"><span>'+a.slice(6)+'/'+a.slice(4,6)+'</span><span>أعلى يوم: '+fmt(max)+' زائر</span><span>'+b.slice(6)+'/'+b.slice(4,6)+'</span></div>'; }
  function tile(lbl,t){t=t||{};return '<div style="flex:1;min-width:90px;background:#f3f8fc;border-radius:12px;padding:10px;text-align:center"><div style="font-size:11px;color:#6b7a8d">'+lbl+'</div><div style="font-size:22px;font-weight:900;color:#1c355f">'+fmt(t.users)+'</div><div style="font-size:10px;color:#6b7a8d">زائر • '+fmt(t.views)+' مشاهدة</div></div>';}
  async function load(){
    var el=box(); if(busy) return; busy=true;
    el.innerHTML='<div style="padding:20px;text-align:center;color:#6b7a8d">⏳ بجيب الأرقام من Google Analytics…</div>';
    try{
      var d=(await firebase.app().functions('europe-west1').httpsCallable('siteStats')({days:DAYS})).data||{};
      var T=d.totals||{};
      var sel='<select id="ss-days" style="padding:6px 10px;border-radius:8px;border:1px solid #cfd8e3;font-family:Cairo">'+[7,30,90].map(function(n){return '<option value="'+n+'"'+(n===DAYS?' selected':'')+'>آخر '+n+' يوم</option>';}).join('')+'</select>';
      var head='<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 10px"><div style="font-weight:900;color:#1c355f">📊 زيارات tanmoyeenmasr.com</div><div style="display:flex;gap:6px">'+sel+'<button id="ss-re" style="padding:6px 10px;border-radius:8px;border:0;background:#0a6fa6;color:#fff;font-family:Cairo">تحديث</button></div></div>';
      var tiles='<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">'+tile('النهارده',T.today)+tile('آخر ٧ أيام',T.d7)+tile('آخر ٣٠ يوم',T.d30)+'</div>';
      var avg=T.d30&&T.d30.avgSec?'<div style="font-size:11px;color:#6b7a8d;margin:-4px 0 10px">متوسط مدة الزيارة (٣٠ يوم): '+Math.floor(T.d30.avgSec/60)+' دقيقة و'+(T.d30.avgSec%60)+' ثانية • '+fmt(T.d30.sessions)+' زيارة</div>':'';
      var out=d.clicks?d.clicks.filter(function(r){return r.k!=='menu';}):null, menuN=d.clicks?(d.clicks.filter(function(r){return r.k==='menu';})[0]||{n:0}).n:0, outN=out?out.reduce(function(a,r){return a+r.n;},0):0;
      var clk = d.clicks ? bars(out,tLabel)+(menuN?'<div style="font-size:11px;color:#6b7a8d;margin-top:6px">☰ وكمان '+fmt(menuN)+' ضغطة على قايمة الموقع للتنقّل بين الأقسام (مش محسوبة فوق).</div>':'') : '<div style="font-size:12px;color:#856404;background:#fff3cd;border-radius:8px;padding:8px">إجمالي الضغطات على المنصات: <b>'+fmt(d.clicksTotal)+'</b><br>'+esc(d.clicksNote||'')+'</div>';
      var clkTitle='🎯 الزوار خرجوا من الموقع على فين (آخر '+d.days+' يوم)'+(d.clicks?' • '+fmt(outN)+' ضغطة':'');
      el.innerHTML=head+tiles+avg+
        card(clkTitle,clk+'<div style="font-size:10px;color:#6b7a8d;margin-top:6px">الرقم = عدد الضغطات، وبين القوسين عدد الزوار المختلفين.</div>')+
        (d.sections?card('📍 الضغطات جت من أنهي قسم',bars(d.sections,function(k){return S_AR[k]||k;})):'')+
        card('📈 الزوار يوم بيوم',daily(d.daily))+
        card('🔗 جايين منين',bars(d.sources,function(k){return SRC_AR[k]||k;}))+
        card('📱 الأجهزة',bars(d.devices,function(k){return DEV_AR[k]||k;}))+
        card('🗺️ المحافظات / المناطق',bars(d.regions,function(k){return k==='(not set)'?'غير معروف':(REG_AR[k.replace(/ Governorate$/,'')]||k.replace(/ Governorate$/,''));}))+
        '<div style="font-size:10px;color:#6b7a8d;line-height:1.7">الأرقام من Google Analytics، ومجمّعة من غير بيانات أي زائر بعينه. ممكن تتأخر لحد ساعات، وبتبقى أقل من الحقيقة شوية لأن بعض المتصفحات بتمنع القياس. آخر تحديث: '+new Date(d.at||Date.now()).toLocaleString('ar-EG')+'</div>';
      document.getElementById('ss-days').onchange=function(){DAYS=+this.value; busy=false; load();};
      document.getElementById('ss-re').onclick=function(){busy=false; load();};
    }catch(e){
      var m=(e&&e.message)||String(e);
      el.innerHTML='<div style="padding:14px;color:#991b1b;background:#fee2e2;border-radius:10px;line-height:1.8">تعذر جلب الأرقام: '+esc(m)+
        (/not-found|NOT_FOUND|internal/i.test((e&&e.code)||'')?'<br>اتأكد إن function <b>siteStats</b> اترفعت (deploy).':'')+'</div><button onclick="tmLoadSiteStats()" style="margin-top:8px;padding:8px 14px;border:0;border-radius:8px;background:#0a6fa6;color:#fff;font-family:Cairo">حاول تاني</button>';
    }finally{ busy=false; }
  }
  window.tmLoadSiteStats=function(){ var el=box(); el.style.display='block'; load(); };
})();
