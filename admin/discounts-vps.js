/* Existing settings-panel controls for server-backed discounts. Demo data is untouched. */
(() => {
  "use strict";
  const copy = {
    fa:["تخفیف سفارش","کد تخفیف","درصد","از (زمان محلی)","تا (زمان محلی)","حداکثر استفاده","حداقل مبلغ سبد","ساخت کد","هنوز کدی ثبت نشده است.","فعال","غیرفعال","غیرفعال‌کردن","فعال‌کردن","تعداد استفاده","کد ذخیره شد.","به‌روزرسانی شد.","ذخیره یا دریافت تخفیف انجام نشد.","این کد قبلاً ثبت شده است.","در انتظار شروع","پایان‌یافته","ظرفیت تکمیل","تلاش مجدد","تومان","بدون محدودیت","۲۰۰ کد آخر نمایش داده می‌شود.","تاریخ‌ها بر اساس ساعت این دستگاه‌اند."],
    en:["Order discounts","Discount code","Percentage","Starts (local time)","Ends (local time)","Maximum uses","Minimum cart amount","Create code","No codes yet.","Active","Inactive","Deactivate","Activate","Uses","Code saved.","Updated.","Could not save or load discounts.","This code already exists.","Scheduled","Expired","Limit reached","Retry","Toman","Unlimited","Showing the 200 newest codes.","Dates use this device’s local time."],
    tr:["Sipariş indirimleri","İndirim kodu","Yüzde","Başlangıç (yerel saat)","Bitiş (yerel saat)","Kullanım sınırı","Asgari sepet tutarı","Kod oluştur","Henüz kod yok.","Etkin","Devre dışı","Devre dışı bırak","Etkinleştir","Kullanım","Kod kaydedildi.","Güncellendi.","İndirimler alınamadı veya kaydedilemedi.","Bu kod zaten var.","Zamanlandı","Süresi doldu","Sınır doldu","Tekrar dene","Tümen","Sınırsız","En yeni 200 kod gösteriliyor.","Tarihler cihazın yerel saatini kullanır."],
    ar:["خصومات الطلب","رمز الخصم","النسبة المئوية","البداية (التوقيت المحلي)","النهاية (التوقيت المحلي)","أقصى عدد للاستخدام","الحد الأدنى للسلة","إنشاء رمز","لا توجد رموز بعد.","نشط","غير نشط","تعطيل","تفعيل","الاستخدامات","تم حفظ الرمز.","تم التحديث.","تعذّر تحميل الخصومات أو حفظها.","هذا الرمز موجود بالفعل.","مجدول","منتهي","بلغ الحد","إعادة المحاولة","تومان","غير محدود","تُعرض أحدث ٢٠٠ رمز.","تُستخدم ساعة هذا الجهاز المحلية."]
  };
  const labels=()=>copy[window.ROMANO_ADMIN_I18N?.language]||copy.fa;
  const element=(tag,text,className)=>{ const n=document.createElement(tag); if(text!==undefined)n.textContent=text; if(className)n.className=className; return n; };
  const button=(label)=>{const b=element("button",label,"secondary-button");b.type="button";return b;};
  let host,data,busy=false,error=null,status="",draft={},loaded=false,request=0;
  const formFields=["code","percent","startsAt","endsAt","maxUses","minSubtotal"];
  function readDraft(){
    const form=host.querySelector("form");
    if(form)for(const key of formFields){draft[key]=form.elements[key].value;}
  }
  function field(form,key,title,type,opts={}){
    const wrapper=element("label",undefined,"form-field");
    const control=element("input");
    Object.assign(control,{type,name:key,...opts});
    control.value=draft[key]??"";
    wrapper.append(element("span",title),control);
    form.append(wrapper);
  }
  function convertAmount(value,code,decimalPlaces){
    const raw=value||"0";
    if(!/^\d{1,16}(?:\.\d{1,3})?$/.test(raw))throw Error("DISCOUNT_BAD_AMOUNTS");
    const [whole,fraction=""]=raw.split(".");
    const digits=code==="IRR"?1:decimalPlaces;
    if(fraction.length>digits&&Number(fraction.slice(digits)))throw Error("DISCOUNT_BAD_AMOUNTS");
    const minor=BigInt(whole)*10n**BigInt(digits)+BigInt(fraction.padEnd(digits,"0").slice(0,digits)||"0");
    if(minor>BigInt(Number.MAX_SAFE_INTEGER))throw Error("DISCOUNT_BAD_AMOUNTS");
    return Number(minor);
  }
  const formatDate=value=>value?new Intl.DateTimeFormat(window.ROMANO_ADMIN_I18N?.language||"fa",{dateStyle:"medium",timeStyle:"short"}).format(new Date(value)):"—";
  const dateValue=raw=>raw?new Date(raw).toISOString():null;
  async function load(){
    if(!host||busy||!window.RomanoAPI?.enabled||typeof window.RomanoAPI.discountList!=="function")return;
    const turn=++request;
    try{
      const payload=await window.RomanoAPI.discountList();
      if(turn!==request)return;
      if(!Array.isArray(payload?.discounts))throw Error("INVALID_DISCOUNTS");
      readDraft();data=payload;loaded=true;error=null;host.hidden=false;render();
    }catch(cause){
      if(turn!==request)return;
      // Hosted service or a staff viewer does not expose this Fastify manager feature.
      if([401,403,404,405].includes(cause?.status)){data=null;host.hidden=true;return;}
      readDraft();loaded=true;error=cause;host.hidden=false;render();
    }
  }
  function render(){
    const t=labels();
    host.replaceChildren(element("h2",t[0]));
    if(error){
      const alert=element("p",error.code==="DISCOUNT_CODE_EXISTS"?t[17]:t[16]);
      alert.setAttribute("role","alert");host.append(alert);
    }
    const note=element("p",status?t[status]:"");
    note.setAttribute("role","status");host.append(note);
    if(!data){
      const retry=button(t[21]);retry.addEventListener("click",load);host.append(retry);return;
    }
    if(data.currencyCode){
      const form=element("form",undefined,"gateway-settings-form");
      field(form,"code",t[1],"text",{required:true,maxLength:24,dir:"ltr",pattern:"[A-Za-z0-9][A-Za-z0-9_\\-]{1,23}",autocomplete:"off"});
      field(form,"percent",t[2],"number",{required:true,min:"1",max:"99",step:"1"});
      field(form,"startsAt",t[3],"datetime-local");
      field(form,"endsAt",t[4],"datetime-local");
      field(form,"maxUses",t[5],"number",{min:"1",max:"1000000",step:"1",placeholder:t[23]});
      const unit=data.currencyCode==="IRR"?t[22]:data.currencyCode;
      field(form,"minSubtotal",t[6]+" · "+unit,"number",{min:"0",step:"any"});
      const add=button(t[7]);add.type="submit";form.append(add,element("p",t[25]));
      for(const field of form.elements)field.disabled=busy;
      form.addEventListener("submit",event=>{
        event.preventDefault();readDraft();
        void write(async()=>{
          await window.RomanoAPI.createDiscount({code:draft.code,percent:Number(draft.percent),startsAt:dateValue(draft.startsAt),
            endsAt:dateValue(draft.endsAt),maxUses:draft.maxUses?Number(draft.maxUses):null,
            minSubtotalMinor:convertAmount(draft.minSubtotal,data.currencyCode,data.currencyExponent)});
          draft={};status=14;
        });
      });
      host.append(form);
    }
    const list=element("div",undefined,"ops-tables");
    if(!data.discounts.length)list.append(element("p",t[8]));
    for(const discount of data.discounts){
      const row=element("div",undefined,"ops-table"),info=element("div",undefined,"ops-table-info");
      const code=element("bdi",discount.code);code.dir="ltr";
      const flag=!discount.active?10:Date.parse(discount.startsAt)>Date.now()?18:discount.endsAt&&Date.parse(discount.endsAt)<=Date.now()?19:discount.maxUses&&discount.usedCount>=discount.maxUses?20:9;
      info.append(code,element("small",` · ${discount.percent}% · ${t[flag]} · ${t[13]}: ${discount.usedCount}/${discount.maxUses??t[23]} · ${formatDate(discount.startsAt)} — ${formatDate(discount.endsAt)}`));
      const toggle=button(t[discount.active?11:12]);toggle.disabled=busy;
      toggle.setAttribute("aria-label",t[discount.active?11:12]+" "+discount.code);
      toggle.addEventListener("click",()=>{readDraft();void write(async()=>{
        await window.RomanoAPI.setDiscountActive(discount.id,!discount.active);status=15;
      });});
      row.append(info,toggle);list.append(row);
    }
    host.append(list);
    if(data.hasMore)host.append(element("p",t[24]));
  }
  async function write(task){
    if(busy)return;
    ++request;busy=true;status="";error=null;render();
    try{
      await task();
      // The submitted form no longer holds the previous successful draft.
      host.querySelector("form")?.remove();
    }catch(cause){
      if([401,403].includes(cause?.status)){data=null;host.hidden=true;return;}
      error=cause;
    }finally{
      busy=false;render();
    }
    if(!error)await load();
  }
  function init(){
    host=document.querySelector("#vps-discounts");
    if(!host)return;
    host.hidden=true;host.classList.add("panel");
    document.addEventListener("romano:admin-page-changed",event=>{if(event.detail?.page==="loyalty")void load();});
    document.addEventListener("romano:language-changed",()=>{if(loaded&&!host.hidden){readDraft();render();}});
    if(document.querySelector("#page-loyalty.is-active")&&!document.querySelector(".admin-app")?.inert)void load();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
