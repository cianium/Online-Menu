/* Checkout presentation only. The server, not this UI, authorizes live payments. */
(()=>{
 "use strict";
 const providers=Object.freeze([
  {id:"zarinpal",name:{fa:"زرین‌پال",ar:"زرين بال",en:"Zarinpal",tr:"Zarinpal"}},
  {id:"sep",name:{fa:"سامان (سپ)",ar:"سامان (SEP)",en:"Saman (SEP)",tr:"Saman (SEP)"}},
  {id:"zibal",name:{fa:"زیبال",ar:"زيبال",en:"Zibal",tr:"Zibal"}}
 ]);
 const copy={
  fa:{methods:"روش پرداخت",gateway:"انتخاب درگاه",demo:"فقط آزمایشی؛ هیچ مبلغی دریافت نمی‌شود.",inactive:"متصل نیست",ready:"درگاه فعال",preview:"قابل انتخاب",submit:"ثبت سفارش",pay:"ادامه به درگاه",order:"ثبت سفارش"},
  en:{methods:"Payment method",gateway:"Payment gateway",demo:"Demo only. No money is charged.",inactive:"Not connected",ready:"Enabled",preview:"Available",submit:"Place order",pay:"Continue to payment",order:"Place order"},
  tr:{methods:"Ödeme yöntemi",gateway:"Ödeme geçidi",demo:"Yalnızca demo. Ücret alınmaz.",inactive:"Bağlı değil",ready:"Etkin",preview:"Seçilebilir",submit:"Siparişi ver",pay:"Ödemeye devam et",order:"Siparişi ver"},
  ar:{methods:"طريقة الدفع",gateway:"بوابة الدفع",demo:"تجريبي فقط؛ لن يتم خصم أي مبلغ.",inactive:"غير متصلة",ready:"متاحة",preview:"متاحة",submit:"إرسال الطلب",pay:"المتابعة إلى الدفع",order:"إرسال الطلب"}
 };
 const key="ramen_demo_checkout_gateways_v1";
 const ids=Object.freeze(providers.map(p=>p.id));
 function demoGateways(storage=localStorage){
  try{const raw=storage.getItem(key);if(raw===null)return [...ids];const value=JSON.parse(raw);
   return Array.isArray(value)&&new Set(value).size===value.length&&value.every(id=>ids.includes(id))?ids.filter(id=>value.includes(id)):[];
  }catch{return [];}
 }
 function saveDemoGateways(value,storage=localStorage){
  if(!Array.isArray(value)||new Set(value).size!==value.length||!value.every(id=>ids.includes(id)))throw Error("INVALID_DEMO_GATEWAYS");
  const selected=ids.filter(id=>value.includes(id));storage.setItem(key,JSON.stringify(selected));return selected;
 }
 let lastRender=null;
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 function render(options){
  const {language,demo,enabled,submitting}=options;
  const w=copy[language]||copy.fa,methods=document.querySelector(".commerce-pay-method");
  if(!methods)return;
  const online=methods.querySelector('[value="online"]'),later=methods.querySelector('[value="later"]');
  lastRender=options;
  const allowedIds=demo?demoGateways():enabled?["zarinpal"]:[];
  const available=allowedIds.length>0;
  methods.hidden=false;methods.querySelector("legend").textContent=w.methods;
  if(!available&&online.checked)later.checked=true;
  online.disabled=!available||submitting;online.closest("label").hidden=!available;later.disabled=submitting;
  let group=document.querySelector("#commerce-gateways");
  if(!group){
   group=el("fieldset","cart-gateways");group.id="commerce-gateways";
   group.append(el("legend",null,w.gateway));
   for(const provider of providers){
    const row=el("label","cart-gateway"),input=el("input");input.type="radio";input.name="commerce-gateway";input.value=provider.id;input.checked=provider.id==="zarinpal";
    const name=el("span","cart-gateway-name"),state=el("small","cart-gateway-state");
    row.append(input,name,state);group.append(row);
   }
   group.append(el("p","cart-gateway-notice"));methods.after(group);
  }
  group.hidden=!available||!online.checked;
  group.querySelector("legend").textContent=w.gateway;
  for(const input of group.querySelectorAll("input")){
   const provider=providers.find(p=>p.id===input.value),allowed=allowedIds.includes(provider.id);
   input.disabled=!allowed||submitting;
   const row=input.closest("label");row.querySelector(".cart-gateway-name").textContent=provider.name[language]||provider.name.en;
   row.querySelector(".cart-gateway-state").textContent=allowed?(demo?w.preview:w.ready):w.inactive;
   if(!allowed&&input.checked)input.checked=false;
  }
  if(!group.querySelector("input:checked")&&allowedIds.length)group.querySelector('input[value="'+allowedIds[0]+'"]').checked=true;
  const notice=group.querySelector(".cart-gateway-notice");notice.hidden=true;notice.textContent="";
  const submit=document.querySelector("#commerce-submit");if(submit&&!submitting)submit.textContent=demo?w.submit:online.checked?w.pay:w.order;
 }
 window.addEventListener("storage",event=>{if((event.key===key||event.key===null)&&lastRender?.demo&&document.querySelector("#commerce-drawer.is-open"))render(lastRender);});
 const receipts={
  fa:["سفارش ثبت شد","در این مرورگر ذخیره شد؛ به رستوران ارسال نشده و مبلغی دریافت نشده است.","شماره سفارش","جمع سفارش","تعداد"],
  en:["Order saved","Saved in this browser; nothing was sent to the restaurant and no money was charged.","Order ID","Order total","Quantity"],
  tr:["Sipariş kaydedildi","Bu tarayıcıya kaydedildi; restorana gönderilmedi ve ücret alınmadı.","Sipariş no","Sipariş toplamı","Adet"],
  ar:["تم حفظ الطلب","حُفظ في هذا المتصفح؛ لم يُرسل إلى المطعم ولم يُخصم أي مبلغ.","رقم الطلب","إجمالي الطلب","الكمية"]
 };
 function receipt(host,order,language){
  const w=receipts[language]||receipts.fa;
  const nf=new Intl.NumberFormat(language),money=n=>window.OnlineMenuMoney?.formatCatalog(n,{currency:order.currency||"IRT",language})||nf.format(n);
  const mark=el("span","cart-receipt-mark","✓");mark.setAttribute("aria-hidden","true");
  const title=el("h3",null,w[0]);title.tabIndex=-1;
  const details=el("div","cart-receipt-details"),id=el("p","cart-receipt-id",w[2]+": ");
  id.append(el("bdi",null,order.id.slice(0,8).toUpperCase()));
  details.append(id);
  const items=el("ul","cart-receipt-items");
  for(const item of order.items){const row=el("li"),name=el("span"),price=el("bdi",null,money(item.price*item.quantity));name.append(el("strong",null,item.name),el("small",null,w[4]+": "+nf.format(item.quantity)));row.append(name,price);items.append(row);}
  const total=el("div","cart-receipt-total");total.append(el("span",null,w[3]),el("bdi",null,money(order.total)));
  details.append(items,total);
  host.replaceChildren(mark,title,details,el("p","cart-receipt-note",w[1]));
 }
 window.RamenCartCheckout=Object.freeze({render,receipt,demoGateways,saveDemoGateways,key});
})();
