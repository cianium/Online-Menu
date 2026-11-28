/* R24.4: customer demo messaging backed by local IndexedDB. */
(function(root){
const copy={
  "fa": {
    "title": "گفت‌وگو",
    "demo": "نسخه آزمایشی",
    "offline": "غیرفعال",
    "notice": "آزمایشی؛ پیام‌ها فقط در این مرورگر ذخیره می‌شوند. اطلاعات واقعی وارد نکنید.",
    "fallback": "برای ارتباط واقعی از گزینه‌های تماس رستوران استفاده کنید.",
    "hello": "چطور می‌توانیم کمک کنیم؟",
    "hint": "پیام خود را بنویسید.",
    "quick": "درخواست گارسون",
    "waiter": "لطفاً گارسون را بفرستید.",
    "bill": "لطفاً صورتحساب را بیاورید.",
    "water": "لطفاً آب بیاورید.",
    "question": "درباره منو سوال دارم.",
    "input": "متن پیام",
    "placeholder": "پیام خود را بنویسید…",
    "send": "ارسال پیام",
    "napkin": "لطفاً دستمال بیاورید.",
    "phone": "تماس تلفنی",
    "saved": "ذخیره محلی",
    "error": "دسترسی به پیام‌ها ممکن نیست. دوباره تلاش کنید.",
    "ended": "مکالمه پایان یافته است.",
    "newChat": "گفت‌وگوی جدید",
    "confirm": "گفت‌وگوی جدید شروع شود؟ مکالمه قبلی موقتاً در مرورگر باقی می‌ماند.",
    "contact": "تماس و خدمات میز",
    "chat": "گفت‌وگو",
    "language": "زبان",
    "log": "پیام‌های مکالمه",
    "you": "شما",
    "invalid": "پیام باید بین ۱ تا ۲۰۰۰ نویسه باشد.",
    "staff": "کارکنان آزمایشی",
    "loading": "در حال بارگذاری…",
    "retry": "تلاش مجدد",
    "orderQuestion": "وضعیت سفارش من چگونه است؟",
    "orderLocal": "سفارش مرتبط در همین مرورگر ثبت شده است؛ وضعیت آماده‌سازی آنلاین نیست.",
    "live": "ارتباط با سرور",
    "liveNotice": "حضور کارکنان تأیید نشده است.",
    "scanAgain": "برای ارتباط آنلاین، QR میز را دوباره اسکن کنید.",
    "connecting": "در حال اتصال…",
    "connected": "متصل به سرور",
    "disconnected": "اتصال قطع است؛ تلاش مجدد انجام می‌شود.",
    "serverSaved": "ثبت در سرور",
    "liveStaff": "کارکنان رستوران",
    "rateLimited": "تعداد پیام‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.",
    "unavailable": "ارتباط آنلاین در حال حاضر در دسترس نیست.",
    "waiterAction": "درخواست گارسون",
    "tableRequired": "برای درخواست گارسون، QR میز را اسکن کنید.",
    "pending": "در حال ارسال…",
    "sendingWaiter": "درخواست گارسون"
  },
  "en": {
    "title": "Chat",
    "demo": "Demo",
    "offline": "Unavailable",
    "notice": "Demo only. Messages stay in this browser. Use fictional details.",
    "fallback": "Use the restaurant's contact options to reach staff.",
    "hello": "How can we help?",
    "hint": "Write a message to start.",
    "quick": "Request a waiter",
    "waiter": "Could you send a waiter, please?",
    "bill": "Could we have the bill, please?",
    "water": "Could we have some water, please?",
    "question": "I have a question about the menu.",
    "input": "Message",
    "placeholder": "Write your message…",
    "send": "Send message",
    "napkin": "Could we have some napkins, please?",
    "phone": "Call restaurant",
    "saved": "Saved locally",
    "error": "Could not access messages. Try again.",
    "ended": "This conversation has ended.",
    "newChat": "New chat",
    "confirm": "Start a new conversation? Previous messages remain temporarily in this browser.",
    "contact": "Contact & table services",
    "chat": "Chat",
    "language": "Language",
    "log": "Conversation messages",
    "you": "You",
    "invalid": "Enter a message of 1 to 2,000 characters.",
    "staff": "Demo staff",
    "loading": "Loading…",
    "retry": "Retry",
    "orderQuestion": "What is the status of my order?",
    "orderLocal": "Linked order saved locally; live preparation status is unavailable.",
    "live": "Server chat",
    "liveNotice": "Staff availability is not verified.",
    "scanAgain": "Scan the table QR again for online chat.",
    "connecting": "Connecting…",
    "connected": "Server connected",
    "disconnected": "Disconnected; retrying.",
    "serverSaved": "Saved on server",
    "liveStaff": "Restaurant staff",
    "rateLimited": "Too many messages. Try again shortly.",
    "unavailable": "Online chat is currently unavailable.",
    "waiterAction": "Request a waiter",
    "tableRequired": "Scan your table QR to request a waiter.",
    "pending": "Sending…",
    "sendingWaiter": "Request a waiter"
  },
  "tr": {
    "title": "Sohbet",
    "demo": "Demo",
    "offline": "Kullanılamıyor",
    "notice": "Demo. Mesajlar bu tarayıcıda kalır. Kurgusal bilgi kullanın.",
    "fallback": "Personele ulaşmak için restoranın iletişim seçeneklerini kullanın.",
    "hello": "Nasıl yardımcı olabiliriz?",
    "hint": "Başlamak için bir mesaj yazın.",
    "quick": "Garson çağır",
    "waiter": "Garson gönderebilir misiniz?",
    "bill": "Hesabı alabilir miyiz?",
    "water": "Su alabilir miyiz?",
    "question": "Menü hakkında bir sorum var.",
    "input": "Mesaj",
    "placeholder": "Mesajınızı yazın…",
    "send": "Mesaj gönder",
    "napkin": "Peçete alabilir miyiz?",
    "phone": "Restoranı ara",
    "saved": "Yerel kayıt",
    "error": "Mesajlara erişilemedi. Tekrar deneyin.",
    "ended": "Sohbet sona erdi.",
    "newChat": "Yeni sohbet",
    "confirm": "Yeni sohbet başlatılsın mı? Önceki mesajlar geçici olarak bu tarayıcıda kalır.",
    "contact": "İletişim ve masa hizmetleri",
    "chat": "Sohbet",
    "language": "Dil",
    "log": "Sohbet mesajları",
    "you": "Siz",
    "invalid": "1 ile 2.000 karakter arasında mesaj yazın.",
    "staff": "Demo personeli",
    "loading": "Yükleniyor…",
    "retry": "Tekrar dene",
    "orderQuestion": "Siparişimin durumu nedir?",
    "orderLocal": "Bağlı sipariş yerel olarak kaydedildi; canlı hazırlık durumu kullanılamıyor.",
    "live": "Sunucu sohbeti",
    "liveNotice": "Personelin müsaitliği doğrulanmadı.",
    "scanAgain": "Çevrimiçi sohbet için masa QR kodunu tekrar tarayın.",
    "connecting": "Bağlanıyor…",
    "connected": "Sunucuya bağlı",
    "disconnected": "Bağlantı kesildi; yeniden deneniyor.",
    "serverSaved": "Sunucuya kaydedildi",
    "liveStaff": "Restoran personeli",
    "rateLimited": "Çok fazla mesaj. Biraz sonra tekrar deneyin.",
    "unavailable": "Çevrimiçi sohbet şu anda kullanılamıyor.",
    "waiterAction": "Garson çağır",
    "tableRequired": "Garson çağırmak için masa QR kodunu tarayın.",
    "pending": "Gönderiliyor…",
    "sendingWaiter": "Garson çağır"
  },
  "ar": {
    "title": "المحادثة",
    "demo": "نسخة تجريبية",
    "offline": "غير متاح",
    "notice": "تجريبي؛ تُحفظ الرسائل في هذا المتصفح فقط. استخدم بيانات وهمية.",
    "fallback": "استخدم خيارات الاتصال بالمطعم للتواصل مع الموظفين.",
    "hello": "كيف يمكننا مساعدتك؟",
    "hint": "اكتب رسالة للبدء.",
    "quick": "استدعاء النادل",
    "waiter": "يرجى إرسال النادل.",
    "bill": "يرجى إحضار الفاتورة.",
    "water": "يرجى إحضار الماء.",
    "question": "لدي سؤال عن القائمة.",
    "input": "نص الرسالة",
    "placeholder": "اكتب رسالتك…",
    "send": "إرسال الرسالة",
    "napkin": "يرجى إحضار المناديل.",
    "phone": "الاتصال بالمطعم",
    "saved": "محفوظ محليًا",
    "error": "تعذر الوصول إلى الرسائل. حاول مجددًا.",
    "ended": "انتهت المحادثة.",
    "newChat": "محادثة جديدة",
    "confirm": "بدء محادثة جديدة؟ تبقى الرسائل السابقة مؤقتًا في هذا المتصفح.",
    "contact": "الاتصال وخدمات الطاولة",
    "chat": "محادثة",
    "language": "اللغة",
    "log": "رسائل المحادثة",
    "you": "أنت",
    "invalid": "أدخل رسالة من ١ إلى ٢٠٠٠ حرف.",
    "staff": "موظف تجريبي",
    "loading": "جارٍ التحميل…",
    "retry": "إعادة المحاولة",
    "orderQuestion": "ما حالة طلبي؟",
    "orderLocal": "حُفظ الطلب المرتبط محليًا؛ حالة التحضير المباشرة غير متاحة.",
    "live": "محادثة عبر الخادم",
    "liveNotice": "لم يتم التحقق من توفر الموظفين.",
    "scanAgain": "امسح رمز الطاولة مرة أخرى للمحادثة عبر الإنترنت.",
    "connecting": "جارٍ الاتصال…",
    "connected": "متصل بالخادم",
    "disconnected": "انقطع الاتصال؛ جارٍ إعادة المحاولة.",
    "serverSaved": "محفوظ على الخادم",
    "liveStaff": "موظفو المطعم",
    "rateLimited": "رسائل كثيرة. حاول مجددًا بعد قليل.",
    "unavailable": "المحادثة عبر الإنترنت غير متاحة حاليًا.",
    "waiterAction": "استدعاء النادل",
    "tableRequired": "امسح رمز الطاولة لاستدعاء النادل.",
    "pending": "جارٍ الإرسال…",
    "sendingWaiter": "استدعاء النادل"
  }
};
const customerChat=function customerChat(core,copy,engine,root){
  "use strict";
  const doc=root.document;
  let generation=0,dispose=()=>{},draft="",draftScope=null,pending=null,busy=false;
  const words=l=>copy[l]||copy.fa;
  const node=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  const btn=(text,cls,action)=>{const n=node("button",text,cls);n.type="button";n.addEventListener("click",action);return n;};
  function suspend(){generation++;dispose();dispose=()=>{};activeSync=null;}
  function clear(){suspend();draft="";draftScope=null;pending=null;try{engine.forget();}catch{/* never fall back to memory */}}
  function render(host,options){
    suspend();const run=generation;
    const {language,mode,branchId,context,brand,onServices,phoneUrl}=options,w=words(language);
    const liveMode=mode==="public",liveClient=root.RomanoConnectLive;
    const proof=liveMode?liveClient?.binding():null;
    const eligible=(mode==="demo"&&typeof branchId==="string"||liveMode&&Boolean(proof))&&typeof root.crypto?.randomUUID==="function";
    const transport=liveMode?liveClient:engine;
    const scope=liveMode?"public:"+String(proof||"missing"):branchId+":"+String(options.tableCode||"")+":"+String(options.profileId||"guest");
    if(!eligible){draft="";pending=null;}
    if(draftScope!==scope){draft="";pending=null;draftScope=scope;}
    const current=()=>run===generation&&host.isConnected&&host.closest("dialog")?.open;
    let session=null,enabled=false,loaded=false,refreshing=false,lastVersion=-1,ended=false;
    host.replaceChildren();host.classList.add("connect-content");
    const head=node("div",null,"connect-top"),summary=node("div",null,"connect-summary"),identity=node("div",null,"connect-identity");
    const avatar=node("img",null,"connect-avatar");avatar.src=new URL("assets/images/logo/brand-mark-144.webp",root.location.href).href;avatar.alt="";avatar.width=36;avatar.height=36;
    const details=node("div",null,"connect-identity-text"),name=node("strong",brand||"RAMEN");name.dir="auto";
    details.append(name);if(context)details.append(node("span",context,"connect-context"));identity.append(avatar,details);
    const connection=node("span",liveMode?(eligible?w.connecting:w.offline):eligible?w.demo:w.offline,"connect-badge");connection.setAttribute("role","status");details.append(connection);summary.append(identity);
    const dial=typeof phoneUrl==="string"&&/^tel:\+?[0-9]{3,15}$/.test(phoneUrl)?phoneUrl:null;
    const call=node(dial?"a":"button",null,"connect-call");if(dial)call.href=dial;else{call.type="button";call.disabled=true;call.hidden=true;}
    call.setAttribute("aria-label",w.phone);call.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3H4a1 1 0 0 0-1 1c0 9 8 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a13 13 0 0 1-7-7l2-2-2-5Z"/></svg>';
    summary.append(call);
    head.append(summary,node("p",liveMode?(eligible?w.liveNotice:w.scanAgain):eligible?w.notice:w.fallback,"ramen-contact-note connect-notice"));
    const timeline=node("div",null,"connect-timeline");timeline.setAttribute("role","log");timeline.setAttribute("aria-label",w.log);timeline.setAttribute("aria-live","polite");timeline.tabIndex=0;
    const empty=node("div",null,"connect-empty"),symbol=node("span","···","connect-symbol");symbol.setAttribute("aria-hidden","true");empty.append(symbol,node("h3",w.hello),node("p",eligible?w.hint:liveMode?w.scanAgain:w.fallback));timeline.append(empty);
    function bubble(m){
      const row=node("article",null,"connect-message"),body=node("p",m.text,"connect-bubble"),meta=node("div",null,"connect-meta");
      row.classList.toggle("is-staff",!m.own);body.dir="auto";body.lang=m.language;
      const time=node("time",new Intl.DateTimeFormat(language,{hour:"2-digit",minute:"2-digit"}).format(m.createdAt));time.dateTime=new Date(m.createdAt).toISOString();
      if(!m.own)meta.append(node("span",liveMode?w.liveStaff:w.staff));
      meta.append(time);if(m.own){const mark=node("span",liveMode?"✓":"·","connect-delivery");mark.setAttribute("role","img");mark.setAttribute("aria-label",liveMode?w.serverSaved:w.saved);mark.title=liveMode?w.serverSaved:w.saved;meta.append(mark);}row.append(body,meta);return row;
    }
    const bottom=node("div",null,"connect-bottom"),quick=node("div",null,"connect-quick"),chips=node("div",null,"connect-chips");
    bottom.tabIndex=0;bottom.setAttribute("role","region");bottom.setAttribute("aria-label",w.input);
    chips.tabIndex=0;chips.setAttribute("role","group");chips.setAttribute("aria-label",w.quick);
    quick.append(chips);
    const status=node("p",eligible?(liveMode?w.connecting:w.loading):liveMode?w.scanAgain:"","connect-status");status.setAttribute("role","status");
    const form=node("form",null,"connect-compose"),input=node("textarea",null,"connect-input");
    input.id="connect-message-input";input.rows=1;input.maxLength=core.maxText*2;input.dir="auto";input.setAttribute("aria-label",w.input);input.placeholder=w.placeholder;input.value=eligible?draft:"";
    const foot=node("div",null,"connect-compose-footer"),count=node("span",null,"connect-count"),send=node("button",null,"connect-send");send.type="submit";send.setAttribute("aria-label",w.send);send.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 19 9-19 9 4-9-4-9Z"/><path d="M7 12h15"/></svg>';count.dir="ltr";
    const messageLength=()=>Array.from(input.value.trim()).length;
    const valid=()=>enabled&&!busy&&messageLength()>0&&messageLength()<=core.maxText;
    function update(){const length=messageLength();count.textContent=length+" / "+core.maxText;foot.hidden=length<core.maxText-200;input.disabled=!enabled;input.readOnly=busy;send.disabled=!valid();form.setAttribute("aria-busy",String(busy));for(const c of chips.querySelectorAll("button:not(.hp-service-action)"))c.disabled=!enabled||busy;reset.disabled=busy;reset.hidden=!eligible||liveMode||(!ended&&!timeline.querySelector(".connect-message")&&!draft);retry.disabled=busy;}
    function display(data){
      const v=data.conversation?.version??0;
      if(v<lastVersion)return;
      if(v!==lastVersion){
        const atBottom=lastVersion<0||timeline.scrollHeight-timeline.scrollTop-timeline.clientHeight<80;
        timeline.replaceChildren(...(data.messages.length?data.messages.map(bubble):[empty]));lastVersion=v;
        if(atBottom)timeline.scrollTop=timeline.scrollHeight;
      }
      // A timed-out POST may already have committed. Reconcile its stable client ID before enabling retries.
      if(pending&&data.messages.some(m=>m.own&&m.clientId===pending.id&&m.text===pending.text.trim()&&m.language===pending.language)){pending=null;draft="";input.value="";}
      if(liveMode)connection.textContent=w.connected;
      ended=Boolean(data.conversation&&(["closed","resolved"].includes(data.conversation.status)||Date.now()>=data.conversation.expiresAt));
      enabled=!ended;loaded=true;retry.hidden=true;if(ended)status.textContent=w.ended;update();
    }
    function showError(error){
      enabled=false;loaded=false;
      const revoked=liveMode&&["CONNECT_EXPIRED","CONNECT_NOT_FOUND","CONNECT_FORBIDDEN"].includes(error.message);
      ended=revoked||["CONNECT_EXPIRED","CONNECT_MESSAGE_LIMIT","CONNECT_INACTIVE"].includes(error.message);
      if(revoked){timeline.replaceChildren(empty);draft="";pending=null;input.value="";session=null;liveClient.clearBinding();}
      if(liveMode)connection.textContent=w.disconnected;
      status.textContent=revoked?w.scanAgain:error.message==="CONNECT_RATE_LIMIT"?w.rateLimited:ended?w.ended:liveMode?(error.message==="CONNECT_UNAVAILABLE"?w.unavailable:w.disconnected):w.error;
      retry.hidden=ended;update();
    }
    async function refresh(){
      if(!eligible||!current()||refreshing||busy)return null;
      if(liveMode&&!liveClient.binding())return null;
      refreshing=true;
      try{
        if(!session)session=transport.sessionForCurrent();
        const data=await transport.get(session);
        if(!current()||busy)return null;
        display(data);if(!ended)status.textContent="";
        return true;
      }
      catch(error){if(current()&&!busy)showError(error);return false;}
      finally{refreshing=false;}
    }
    if(liveMode){const chip=btn(w.waiterAction,"connect-chip",()=>{if(!enabled||busy)return;const before=input.value.trim();if(before.split("\n").includes(w.waiter)){input.focus();return;}const next=(before?before+"\n":"")+w.waiter;if(Array.from(next.trim()).length>core.maxText){status.textContent=w.invalid;return;}input.value=next;draft=next;pending=null;update();input.focus();});chips.append(chip);}

    input.addEventListener("input",()=>{draft=input.value;pending=null;update();});
    form.addEventListener("submit",async event=>{
      event.preventDefault();if(!valid()||!session)return;
      const attempt=pending&&pending.text===input.value?pending:{id:root.crypto.randomUUID(),text:input.value,language};
      pending=attempt;busy=true;status.textContent=w.pending;update();
      try{
        const data=await transport.send(session,attempt.id,attempt.text,attempt.language);
        if(pending===attempt){pending=null;draft="";if(!current())activeSync?.();}
        if(current()){input.value=draft;display(data);if(!ended)status.textContent="";timeline.scrollTop=timeline.scrollHeight;}
      }catch(error){if(current()){if(error.message==="CONNECT_INVALID_MESSAGE"){status.textContent=w.invalid;pending=null;}else showError(error);}}
      finally{busy=false;if(current())update();else {activeSync?.();root.setTimeout(()=>{if(activeRefresh)activeRefresh();},0);}}
    });
    foot.append(count);form.append(input,send);
    const retry=btn(w.retry,"connect-secondary",()=>refresh());retry.hidden=true;
    const reset=btn(w.newChat,"connect-reset",()=>{if(!eligible||busy)return;if((draft||timeline.querySelector(".connect-message"))&&!root.confirm(w.confirm))return;try{engine.newConversation();}catch(error){showError(error);return;}draft="";pending=null;render(host,options);});
    reset.hidden=!eligible||liveMode;summary.append(reset);if(typeof onServices==="function"&&!liveMode)onServices(chips);quick.hidden=!chips.childElementCount;bottom.append(quick,status,form,foot,retry);const conversation=node("div",null,"connect-conversation");conversation.append(timeline);host.append(head,conversation,bottom);activeSync=()=>{if(current()){input.value=draft;update();}};update();
    if(eligible){
      if(liveMode){
        const poll=liveClient.createPoller(refresh,{interval:5000,maxDelay:30000,visible:()=>current()&&doc.visibilityState!=="hidden"});
        const wake=()=>poll.wake();doc.addEventListener("visibilitychange",wake);root.addEventListener("online",wake);
        activeRefresh=refresh;dispose=()=>{poll.stop();doc.removeEventListener("visibilitychange",wake);root.removeEventListener("online",wake);if(activeRefresh===refresh)activeRefresh=null;};
      }else{
        const off=engine.subscribe(()=>refresh()),timer=root.setInterval(()=>{if(current()&&doc.visibilityState!=="hidden")refresh();},2000);
        activeRefresh=refresh;dispose=()=>{off();root.clearInterval(timer);if(activeRefresh===refresh)activeRefresh=null;};
        root.setTimeout(refresh,0);
      }
    }
  }
  let activeRefresh=null,activeSync=null;
  return Object.freeze({render,words,clear,suspend});
};
if(typeof module==='object'&&module.exports)module.exports={copy,customerChat};
else if(root.RomanoConnectCore&&root.RomanoConnectDemo)root.RomanoCustomerChat=customerChat(root.RomanoConnectCore,copy,root.RomanoConnectDemo,root);
})(globalThis);
