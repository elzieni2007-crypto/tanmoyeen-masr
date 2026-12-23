// ===== تنظيف بيانات الاستشاريين من ملف (لوحة الأدمن، تاب الاستشاريين) =====
// الأدمن بيرفع ملف patch.json اتعمل وراجعه برا التطبيق. الأداة بتنزّل نسخة احتياطية من كل الاستشاريين الأول،
// وبعدين بتطبق التعديلات والحذف على دفعات. الملف مش متخزن في الريبو عشان فيه بيانات تواصل.
(function(){
  var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
  var P=null,COL='consultants';
  function dl(name,text){var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){a.remove()},500)}
  window.consCleanBox=function(col){COL=col||'consultants';var W=COL==='suppliers'?'الموردين':'الاستشاريين';
    return '<details id="cc-box" style="background:#fff7e6;border:1px solid #f3d9a4;border-radius:10px;padding:8px 10px;margin:0 4px 10px"><summary style="font-weight:800;color:#7a4b00;font-size:13px;cursor:pointer">🧹 تنظيف بيانات '+W+' من ملف</summary>'+
      '<div style="font-size:12px;color:#5e7282;margin:6px 0;line-height:1.7">ارفع ملف التنظيف (patch.json). هنعرضلك عدد التعديلات والحذف الأول، وقبل التطبيق هيتنزل ملف نسخة احتياطية بكل '+W+' زي ما هما دلوقتي.</div>'+
      '<input type="file" id="cc-file" accept=".json,application/json" style="font-size:12px;margin:4px 0">'+
      '<div id="cc-out" style="font-size:12.5px;margin-top:6px"></div></details>';
  };
  window.consCleanBind=function(){
    var f=document.getElementById('cc-file');if(!f)return;
    f.onchange=function(){var file=f.files[0];if(!file)return;var rd=new FileReader();rd.onload=function(){
      var out=document.getElementById('cc-out');
      try{P=JSON.parse(rd.result);if(P.kind!=='cons-clean'||['consultants','suppliers'].indexOf(P.col)<0||P.col!==COL)throw 0}catch(e){P=null;out.innerHTML='<div style="color:#b42318">❌ ده مش ملف تنظيف '+(COL==='suppliers'?'الموردين':'الاستشاريين')+'</div>';return}
      out.innerHTML='<div>✏️ <b>'+P.updates.length+'</b> سجل هيتعدل • 🗑️ <b>'+P.deletes.length+'</b> سجل هيتمسح</div>'+
        '<details style="margin:6px 0"><summary style="cursor:pointer">اللي هيتمسحوا</summary><ol style="margin:4px 0;padding-inline-start:18px">'+P.deletes.map(function(d){return '<li>'+esc(String(d.name).slice(0,70))+' <span style="color:#8a94a3">('+esc(d.why)+')</span></li>'}).join('')+'</ol></details>'+
        '<button id="cc-go" style="width:100%;padding:10px;border:0;border-radius:10px;background:#b42318;color:#fff;font-family:Cairo,sans-serif;font-weight:800">💾 نزّل نسخة احتياطية وطبّق التنظيف</button><div id="cc-st" style="margin-top:6px"></div>';
      document.getElementById('cc-go').onclick=apply;
    };rd.readAsText(file,'utf-8')};
  };
  async function apply(){
    if(!P)return;var st=document.getElementById('cc-st'),b=document.getElementById('cc-go');
    if(!confirm('هيتعدل '+P.updates.length+' سجل ويتمسح '+P.deletes.length+' سجل. هتتنزل نسخة احتياطية الأول. نكمل؟'))return;
    b.disabled=true;var db=firebase.firestore(),col=db.collection(COL);
    try{
      st.textContent='⏳ بنجهز النسخة الاحتياطية…';
      var snap=await col.get(),bk={};snap.forEach(function(d){bk[d.id]=d.data()});
      dl(COL+'-backup-'+new Date().toISOString().slice(0,16).replace(/[:T]/g,'-')+'.json',JSON.stringify(bk,null,1));
      var ops=[],skip=0;
      P.updates.forEach(function(u){if(bk[u.id])ops.push(['u',u.id,u.set]);else skip++});
      P.deletes.forEach(function(d){if(bk[d.id])ops.push(['d',d.id]);else skip++});
      var done=0,fail=[];
      for(var i=0;i<ops.length;i+=400){
        var bt=db.batch();ops.slice(i,i+400).forEach(function(o){if(o[0]==='u')bt.update(col.doc(o[1]),o[2]);else bt.delete(col.doc(o[1]))});
        try{await bt.commit();done+=Math.min(400,ops.length-i)}
        catch(e){ // لو الدفعة فشلت نجرب واحدة واحدة عشان نعرف مين المشكلة
          for(var j=i;j<Math.min(i+400,ops.length);j++){var o=ops[j];try{if(o[0]==='u')await col.doc(o[1]).update(o[2]);else await col.doc(o[1]).delete();done++}catch(e2){fail.push(o[1])}}
        }
        st.textContent='⏳ اتطبق '+done+' من '+ops.length;
      }
      st.innerHTML='✅ خلصنا: اتطبق '+done+' من '+ops.length+(skip?' • '+skip+' سجل مكانش موجود':'')+(fail.length?'<br><span style="color:#b42318">❌ فشل '+fail.length+': '+esc(fail.join('، '))+'</span>':'')+'<br>اعمل تحديث للصفحة عشان تشوف البيانات الجديدة.';
      try{localStorage.removeItem(COL==='suppliers'?'cache_sups':'cache_cons')}catch(e){}
    }catch(e){st.innerHTML='<span style="color:#b42318">❌ '+esc(e&&e.message||e)+'</span>';b.disabled=false}
  }
})();
