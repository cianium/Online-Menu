/* Local VPS customer club and settled-receipt report. Never interprets demo orders as income. */
(()=>{
 "use strict";
 const $=id=>document.getElementById(id),api=window.RomanoAPI,app=document.querySelector('.admin-app');
 const lang=()=>document.documentElement.lang||'fa';
 const num=n=>new Intl.NumberFormat(lang(),{maximumFractionDigits:1}).format(n);
 const format=(amount,code,exponent)=>window.OnlineMenuMoney.formatMinor(amount,{currency:code,exponent,language:lang()});
 const el=(tag,text,className)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;};
 const button=(text,action)=>{const b=el('button',text,'secondary-button');b.type='button';b.addEventListener('click',action);return b;};
 const live=()=>api?.enabled&&app&&!app.inert;
 const active=page=>document.querySelector('#page-'+page)?.classList.contains('is-active');
 const localUnavailable=e=>[401,403,404].includes(e?.status);
 let q='',offset=0,memberSerial=0,reportSerial=0;
 const tier={member:'عضو',regular:'مشتری ثابت',loyal:'مشتری وفادار'};

 async function members(){
  const stamp=++memberSerial,mount=$('vps-club-admin'),list=$('vps-club-list'),status=$('vps-club-status');
  list.replaceChildren();$('vps-club-prev').hidden=true;$('vps-club-next').hidden=true;
  if(!live()||!active('loyalty')){mount.hidden=true;return;}
  if(!mount.hidden)status.textContent='در حال دریافت…';
  try{
   const data=await api.clubMembers(q,offset);
   if(stamp!==memberSerial||!live()||!active('loyalty'))return;
   if(!Array.isArray(data?.rows))throw Error('Invalid member response');
   mount.hidden=false;$('loyalty-connected').hidden=true;
   status.textContent=data.rows.length?'':'عضوی برای نمایش پیدا نشد.';
   $('vps-club-prev').hidden=offset===0;
   $('vps-club-next').hidden=!Number.isSafeInteger(data.nextOffset);
   $('vps-club-next').onclick=()=>{offset=data.nextOffset;void members();};
   for(const row of data.rows){
    const card=el('article',undefined,'panel'),title=el('h3',row.name||'عضو باشگاه');
    const phone=el('bdi',row.phone||'');phone.dir='ltr';
    const stats=el('p',num(row.points)+' امتیاز · '+(tier[row.tier]||tier.member));
    const label=el('label','یادداشت داخلی (فقط مدیران)'),input=el('textarea');
    input.maxLength=500;input.rows=2;input.value=row.note||'';label.append(input);
    const feedback=el('p');feedback.setAttribute('role','status');
    const form=el('form');const save=el('button','ذخیره یادداشت','secondary-button');
    form.append(label,save,feedback);card.append(title,phone,stats,form);list.append(card);
    let noteVersion=row.version;
    form.onsubmit=async e=>{
     e.preventDefault();if(!live()||save.disabled)return;
     save.disabled=true;feedback.textContent='';
     try{const result=await api.saveClubNote(row.id,input.value,noteVersion);if(!result.saved)throw Error('Not saved');noteVersion=result.version;input.value=result.note;feedback.textContent='یادداشت ثبت شد.';}
     catch(error){feedback.textContent=error?.code==='CLUB_NOTE_CHANGED'?'مدیر دیگری یادداشت را تغییر داده است. متن خود را کپی کنید و دوباره جست‌وجو کنید.':'ثبت نشد؛ متن را نگه داشتیم. دوباره تلاش کنید.';}
     finally{save.disabled=false;}
    };
   }
  }catch(error){
   if(stamp!==memberSerial||!live()||!active('loyalty'))return;
   if(localUnavailable(error)){mount.hidden=true;return;}
   mount.hidden=false;status.textContent='بارگیری اعضا انجام نشد. دوباره جست‌وجو کنید.';
  }
 }

 const shift=(day,delta)=>{const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+delta);return d.toISOString().slice(0,10);};
 const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s);
 const localDay=s=>new Intl.DateTimeFormat(lang(),{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(s+'T12:00:00Z'));
 const amount=(big,code,exponent)=>{const asNumber=Number(big);if(!Number.isSafeInteger(asNumber))throw Error('Invalid report total');return format(asNumber,code,exponent);};
 function figure(report){
  if(!Array.isArray(report?.rows)||!validDay(report.today)||![7,30,90].includes(report.days))throw Error('Invalid report');
  const start=shift(report.today,1-report.days),byCurrency=new Map();
  for(const row of report.rows){
   if(!validDay(row.day)||!/^[A-Z]{3}$/.test(row.currencyCode)||!Number.isInteger(row.currencyExponent)||row.currencyExponent<0||row.currencyExponent>3||
      !Number.isSafeInteger(row.netMinor)||!Number.isSafeInteger(row.receivedCount)||!Number.isSafeInteger(row.refundedCount))throw Error('Invalid report row');
   const key=row.currencyCode+':'+row.currencyExponent;
   if(!byCurrency.has(key))byCurrency.set(key,{code:row.currencyCode,exponent:row.currencyExponent,current:0n,previous:0n,received:0,refunds:0,days:new Map()});
   const c=byCurrency.get(key);
   if(row.day>=start){c.current+=BigInt(row.netMinor);c.received+=row.receivedCount;c.refunds+=row.refundedCount;c.days.set(row.day,row);}
   else c.previous+=BigInt(row.netMinor);
  }
  const wrap=el('div');
  for(const c of byCurrency.values()){
   const section=el('section',undefined,'panel'),stats=el('dl',undefined,'revenue-kpis');
   const val=v=>amount(v,c.code,c.exponent);
   const ratio=c.previous>0n?Number((c.current-c.previous)*1000n/c.previous)/1000:null;
   for(const [label,value] of [
     ['درآمد خالص',val(c.current)],['دوره قبل',val(c.previous)],
     ['تغییر نسبت به دوره قبل',ratio===null?'قابل محاسبه نیست':new Intl.NumberFormat(lang(),{style:'percent',maximumFractionDigits:1,signDisplay:'exceptZero'}).format(ratio)],
     ['دریافت‌ها / استردادها',num(c.received)+' / '+num(c.refunds)]
   ]) {const box=el('div');box.append(el('dt',label),el('dd',value));stats.append(box);}
   const details=el('details',undefined,'revenue-table'),summary=el('summary','جزئیات روزانه');
   const scroller=el('div',undefined,'revenue-table-scroll');scroller.tabIndex=0;
   const table=el('table'),thead=el('thead'),header=el('tr'),body=el('tbody');
   for(const k of ['روز','درآمد خالص','دریافت‌ها','استردادها']){const th=el('th',k);th.scope='col';header.append(th);}
   thead.append(header);
   for(let i=0;i<report.days;i++){
    const day=shift(start,i),r=c.days.get(day),tr=el('tr');
    tr.append(el('td',localDay(day)),el('td',val(BigInt(r?.netMinor??0))),el('td',num(r?.receivedCount??0)),el('td',num(r?.refundedCount??0)));body.append(tr);
   }
   table.append(thead,body);scroller.append(table);details.append(summary,scroller);
   section.append(el('h3',c.code),stats,details);wrap.append(section);
  }
  return {node:wrap,start,hasData:byCurrency.size>0};
 }
 async function revenue(){
   const stamp=++reportSerial,mount=$('vps-finance'),status=$('vps-finance-status'),results=$('vps-finance-result'),previous=$('revenue-title')?.closest('article');
   if(!live()||!active('dashboard'))return;
   if(!mount.hidden)status.textContent='در حال دریافت…';
   try{
    const report=await api.financeRevenue($('vps-finance-days').value);
    if(stamp!==reportSerial||!live()||!active('dashboard'))return;
    const rendered=figure(report);
    mount.classList.add('overview-revenue');mount.hidden=false;if(previous)previous.hidden=true;results.replaceChildren(rendered.node);
    status.textContent=rendered.hasData?(localDay(rendered.start)+' تا '+localDay(report.today)+' · امروز ممکن است هنوز کامل نباشد.'):'در این دو دوره پرداخت ثبت‌شده‌ای وجود ندارد.';
   }catch(error){
    if(stamp!==reportSerial||!live()||!active('dashboard'))return;
    if(localUnavailable(error)){mount.hidden=true;mount.classList.remove('overview-revenue');if(previous)previous.hidden=false;return;}
    status.textContent='دریافت گزارش انجام نشد. دوباره تلاش کنید.';results.replaceChildren();mount.classList.add('overview-revenue');mount.hidden=false;
   }
 }
 $('vps-club-search')?.addEventListener('submit',e=>{e.preventDefault();q=new FormData(e.target).get('q').trim();offset=0;void members();});
 $('vps-club-prev')?.addEventListener('click',()=>{offset=Math.max(0,offset-25);void members();});
 $('vps-finance-days')?.addEventListener('change',revenue);$('vps-finance-refresh')?.addEventListener('click',revenue);
 document.addEventListener('romano:admin-page-changed',()=>{if(active('dashboard'))void revenue();if(active('loyalty'))void members();else $('vps-club-list').replaceChildren();});
 document.addEventListener('romano:receipt-changed',()=>{if(active('dashboard'))void revenue();});
 new MutationObserver(()=>{
   if(live()){if(active('dashboard'))void revenue();if(active('loyalty'))void members();return;}
   memberSerial++;reportSerial++;$('vps-club-admin').hidden=true;$('vps-club-search').reset();$('vps-club-list').replaceChildren();$('vps-finance').hidden=true;$('vps-finance').classList.remove('overview-revenue');
   $('vps-finance-result').replaceChildren();const previous=$('revenue-title')?.closest('article');if(previous)previous.hidden=false;
   q='';offset=0;
 }).observe(app,{attributes:true,attributeFilter:['inert']});
 if(active('dashboard')&&live())void revenue();

 function openReceipt(order,operation,refresh,trigger){
   if(!live())return;
   const received=operation==='received';
   const dialog=el('dialog',undefined,'vps-receipt-dialog'),title=el('h2',received?'ثبت دریافت حضوری':'ثبت استرداد کامل');
   title.id='vps-receipt-title';dialog.setAttribute('aria-labelledby',title.id);
   const form=el('form'),money=format(order.totalMinor,order.currencyCode,order.currencyExponent);
   const explanation=el('p',received?'فقط وقتی پول را دریافت کرده‌اید ثبت کنید. مبلغ: '+money:'فقط پس از بازپرداخت کل مبلغ، رسید را ثبت کنید. پول از اینجا منتقل نمی‌شود. مبلغ: '+money);
   const method=el('select'),methodLabel=el('label','روش دریافت'),reference=el('input'),referenceLabel=el('label',received?'مرجع رسید (اختیاری)':'مرجع استرداد');
   for(const [value,name] of [['cash','نقدی'],['terminal','کارت‌خوان']]){const opt=el('option',name);opt.value=value;method.append(opt);}
   reference.maxLength=80;reference.required=!received;referenceLabel.append(reference);methodLabel.append(method);
   const confirm=el('input');confirm.type='checkbox';confirm.required=true;
   const confirmLabel=el('label');confirmLabel.append(confirm,document.createTextNode(received?' دریافت وجه را تأیید می‌کنم.':' استرداد وجه را تأیید می‌کنم.'));
   const submit=el('button','ثبت','primary-button'),cancel=button('انصراف',()=>dialog.close()),feedback=el('p');feedback.setAttribute('role','alert');
   form.append(explanation,...(received?[methodLabel]:[]),referenceLabel,confirmLabel,submit,cancel,feedback);dialog.append(title,form);
   let busy=false;
   const restore=()=>{dialog.remove();if(trigger.isConnected)trigger.focus();};
   dialog.addEventListener('close',restore,{once:true});
   dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
   form.onsubmit=async e=>{
    e.preventDefault();if(!live()||busy||!confirm.checked)return;
    busy=true;submit.disabled=true;cancel.disabled=true;feedback.textContent='';
    try{
     await api.recordReceipt(order.id,{operation,reference:reference.value,confirmed:true,...(received?{method:method.value}:{})});
     dialog.close();document.dispatchEvent(new CustomEvent('romano:receipt-changed'));await refresh();
    }catch(error){feedback.textContent=error?.code==='RECEIPT_CONFLICT'?'رسید دیگری ثبت شده است. وضعیت را به‌روزرسانی کنید.':'ثبت تأیید نشد. دوباره تلاش کنید؛ ثبت تکراری انجام نمی‌شود.';}
    finally{busy=false;submit.disabled=false;cancel.disabled=false;}
   };
   document.body.append(dialog);dialog.showModal();
 }
 window.RomanoVpsReceipts=Object.freeze({openReceipt});
})();
