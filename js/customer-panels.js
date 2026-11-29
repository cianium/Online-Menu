/* On-demand customer panels; shared state is passed explicitly by commerce.js. */
(() => {
  "use strict";
  function render(deps) {
    const {panel,content,element,demo,mode,labels,words,chat,profileId,lang,h,x,panelText,guestContext,contextLabel,config,tenant,renderHeroRating,close,openPanel,origin,dialog,isDemo,restaurantDialUrl}=deps;
    const requestKinds=["waiter","bill","water","napkin"];
    const serviceCopy={
      fa:{quick:"خدمات میز",bill:"صورتحساب",water:"آب",napkin:"دستمال",local:"درخواست فقط در این مرورگر ثبت می‌شود.",selectTable:"QR میز را اسکن کنید.",unconnected:"درخواست گارسون در دسترس نیست.",request:"ثبت شد",cancel:"لغو درخواست"},
      en:{quick:"Table services",bill:"Bill",water:"Water",napkin:"Napkins",local:"Requests stay in this browser.",selectTable:"Scan your table QR.",unconnected:"Waiter requests are unavailable.",request:"Requested",cancel:"Cancel request"},
      tr:{quick:"Masa hizmetleri",bill:"Hesap",water:"Su",napkin:"Peçete",local:"İstekler bu tarayıcıda kalır.",selectTable:"Masa QR kodunu tarayın.",unconnected:"Garson çağırma kullanılamıyor.",request:"İstek kaydedildi",cancel:"İsteği iptal et"},
      ar:{quick:"خدمات الطاولة",bill:"الفاتورة",water:"ماء",napkin:"مناديل",local:"تُحفظ الطلبات في هذا المتصفح فقط.",selectTable:"امسح رمز الطاولة.",unconnected:"استدعاء النادل غير متاح.",request:"تم الحفظ",cancel:"إلغاء الطلب"}
    };
    const serviceText=key=>(serviceCopy[lang()]||serviceCopy.fa)[key]||h(key);
    const panelActive=()=>dialog.open&&content.isConnected;
  function guestServices(content, element, demo, kinds=requestKinds, compact=false) {
    const section=element("section",null,"hp-services");
    section.classList.toggle("connect-service-compact",compact);
    if(!compact){section.append(element("h3",serviceText("quick")));if(contextLabel())section.append(element("p",contextLabel(),"hp-context"));}
    const context=guestContext();
    const enabled=demo && Boolean(context.code) && Boolean(navigator.locks?.request);
    const model=window.RomanoDemoMembers;
    const key= model.requestPrefix+context.code;
    const status=element("p",enabled?serviceText("local"):demo&&!context.code?(compact?chat.words(lang()).tableRequired:serviceText("selectTable")+" "+serviceText("local")):demo?panelText().storageError:serviceText("unconnected"),"hp-service-notice");
    const grid=element("div",null,"hp-service-grid");
    if(compact){grid.tabIndex=0;grid.setAttribute("role","group");grid.setAttribute("aria-label",serviceText("quick"));}
    const live=element("p",null,"hp-service-live");live.setAttribute("role","status");
    function readRequests() {
      try{return enabled?model.requestDetails(localStorage,context.code):{};}catch{live.textContent=panelText().storageError;return null;}
    }
    const icons={waiter:"M3 17h18M5 17a7 7 0 0 1 14 0M12 7V5m-2 0h4M2 20h20",bill:"M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6m-6 4h6",water:"M12 3c-2 4-6 8-6 12a6 6 0 0 0 12 0c0-4-4-8-6-12Z",napkin:"M4 4h16v16H4zM4 20 20 4M12 12h8v8"};
    for(const kind of kinds) {
      const button=element("button",null,compact?"hp-service-action connect-chip":"hp-service-action");button.type="button";button.disabled=!enabled;
      const icon=document.createElementNS("http://www.w3.org/2000/svg","svg");icon.setAttribute("viewBox","0 0 24 24");icon.setAttribute("class","hp-service-icon");icon.setAttribute("aria-hidden","true");icon.setAttribute("focusable","false");
      const stroke=document.createElementNS("http://www.w3.org/2000/svg","path");stroke.setAttribute("d",icons[kind]);icon.append(stroke);
      const label=element("strong",serviceText(kind));const detail=element("span",null,"hp-service-detail");
      button.append(icon,label,detail);
      let displayed=null,inFlight=false;
      function refresh() {
        const values=readRequests();displayed=values?.[kind]??null;
        const state=displayed?.state;
        const active=state==="pending"||state==="accepted";
        button.disabled=!enabled||!values||inFlight||state==="accepted";
        button.setAttribute("aria-pressed",String(active));
        button.setAttribute("aria-label",serviceText(kind)+(state==="pending"?" — "+serviceText("cancel"):state==="accepted"?" — "+x(6):state==="completed"?" — "+x(7):""));
        detail.textContent=state==="pending"?serviceText("request")+" · "+serviceText("cancel"):state==="accepted"?x(6):state==="completed"?x(7):"";
      }
      button.addEventListener("click",async()=>{
        if(!panelActive()||!section.isConnected||!isDemo()||guestContext().code!==context.code||!enabled||inFlight||button.disabled)return;
        const before=displayed?.state,expectedId=displayed?.id??null,next=before==="pending"?undefined:"pending";
        inFlight=true;button.disabled=true;
        try {
          await model.mutateRequest(context.code,()=>{
            if(!panelActive()||!section.isConnected||!isDemo()||guestContext().code!==context.code)throw Error("HP_TABLE");
            return model.setRequest(localStorage,context.code,kind,next,before,expectedId);
          });
          live.textContent=serviceText(kind)+" — "+serviceText(next?"request":"cancel")+(compact?"":" · "+serviceText("local"));
        }catch{live.textContent=panelText().storageError;}
        finally{inFlight=false;section.dispatchEvent(new Event("hp-request-updated"));}
      });
      section.addEventListener("hp-request-updated",refresh);
      refresh();grid.append(button);
      if(!compact&&panel==='waiter'&&kind==='waiter'&&enabled&&(!displayed||displayed.state==='completed')){
        // Direct waiter action: submit once after the dialog is attached. Reopening an active request never cancels it.
        requestAnimationFrame(()=>{if(panelActive()&&section.isConnected&&!button.disabled&&button.getAttribute('aria-pressed')==='false')button.click();});
      }
    }
    section.dataset.requestKey=key;
    if(!compact||!enabled)section.append(status);section.append(grid,live);content.append(section);
  }
      if(panel==='chat'&&chat){
        let branchId=null;
        if(demo){try{window.RomanoDemoBranches?.context();branchId='primary';}catch{/* invalid demo branch */}}
        chat.render(content,{language:lang(),mode,branchId,tableCode:guestContext().code,profileId:profileId(),context:contextLabel(),brand:document.querySelector('[data-restaurant-brand]')?.textContent.trim(),onServices:host=>{if(demo)guestServices(host,element,demo,["waiter"],true);},phoneUrl:restaurantDialUrl()});
      }else{
      if(panel==='waiter')guestServices(content,element,demo,['waiter']);
      if(panel==='profile' && !window.RomanoCustomerEntry?.renderProfile(content,close))content.append(element('p',labels.guest,'ramen-contact-note'));
      if(panel==='feedback') {
        content.append(element('p',demo?labels.draft:labels.unavailable,'ramen-contact-note'));
        if(demo) {
          const review=window.RomanoDemoReview;
          let existing=null;try{existing=review.read(localStorage,tenant());}catch{/* invalid local data is not trusted */}
          const field=element('fieldset',null,'feedback-rating');field.append(element('legend',labels.rating));
          for(let n=1;n<=5;n++) {
            const label=element('label');const input=element('input');input.type='radio';input.name='demo-rating';input.value=String(n);input.checked=existing?.rating===n;
            label.append(input,element('span',String(n)));field.append(label);
          }
          const commentLabel=element("label",null,"feedback-comment");
          commentLabel.append(element("span",labels.comment));const comment=element("textarea");comment.maxLength=500;comment.rows=3;comment.dir='auto';comment.value=existing?.comment||"";commentLabel.append(comment);
          const button=element('button',labels.save,'feedback-save');button.type='button';button.disabled=!field.querySelector('input:checked');
          const status=element('p',null,'ramen-contact-note');status.setAttribute('role','status');
          field.addEventListener('change',()=>{button.disabled=false;status.textContent='';});
          button.addEventListener('click',()=>{const selected=Number(field.querySelector('input:checked')?.value);if(!Number.isInteger(selected)||selected<1||selected>5||!isDemo()||!content.isConnected||!dialog.open)return;try{const id=globalThis.crypto.randomUUID();review.submit(localStorage,tenant(),selected,comment.value,id);renderHeroRating();status.textContent=labels.saved;}catch{status.textContent=labels.storageError;}});
          content.append(field,commentLabel,button,status);
        }
      }
      }
  }
  const profileCopy={"fa":{"phone":"شماره تلفن","joined":"عضویت از","orders":"سفارش‌ها","points":"امتیاز وفاداری","payments":"پرداخت‌ها","discounts":"تخفیف‌ها","noPay":"پرداخت واقعی انجام نشده است.","offer":"کد تخفیف","noOffer":"تخفیف فعالی ندارید.","used":"تخفیف‌های استفاده‌شده","show":"نمایش شماره","hide":"پنهان‌کردن شماره","demo":"اطلاعات ذخیره‌شده در این مرورگر","history":"تاریخچه سفارش‌ها","empty":"هنوز سفارشی ثبت نکرده‌اید.","detail":"جزئیات سفارش","total":"مبلغ سفارش","sample":"سفارش ذخیره‌شده","bundle":"فقط برای ترکیب محصولات تعیین‌شده","unavailable":"اطلاعات تخفیف در دسترس نیست.","note":"توضیحات","offline":"تاریخچه سفارش‌ها فعلاً در دسترس نیست.","loading":"در حال بررسی حساب…","retry":"تلاش مجدد","logoutError":"خروج انجام نشد. دوباره تلاش کنید."},"en":{"phone":"Phone number","joined":"Member since","orders":"Orders","points":"Loyalty points","payments":"Payments","discounts":"Discounts","noPay":"No real payments were made.","offer":"Discount code","noOffer":"No active discounts.","used":"Used discounts","show":"Show number","hide":"Hide number","demo":"Stored in this browser","history":"Order history","empty":"You have no orders yet.","detail":"Order details","total":"Order total","sample":"Saved order","bundle":"Only for the specified product bundle","unavailable":"Discount information is unavailable.","note":"Notes","offline":"Order history is currently unavailable.","loading":"Checking account…","retry":"Retry","logoutError":"Could not sign out. Try again."},"tr":{"phone":"Telefon numarası","joined":"Üyelik tarihi","orders":"Siparişler","points":"Sadakat puanı","payments":"Ödemeler","discounts":"İndirimler","noPay":"Gerçek ödeme yapılmadı.","offer":"İndirim kodu","noOffer":"Etkin indirim yok.","used":"Kullanılan indirimler","show":"Numarayı göster","hide":"Numarayı gizle","demo":"Bu tarayıcıda kayıtlı","history":"Sipariş geçmişi","empty":"Henüz siparişiniz yok.","detail":"Sipariş ayrıntıları","total":"Sipariş toplamı","sample":"Kayıtlı sipariş","bundle":"Yalnızca belirtilen ürün paketi için","unavailable":"İndirim bilgileri kullanılamıyor.","note":"Notlar","offline":"Sipariş geçmişi şu anda kullanılamıyor.","loading":"Hesap kontrol ediliyor…","retry":"Tekrar dene","logoutError":"Çıkış yapılamadı. Tekrar deneyin."},"ar":{"phone":"رقم الهاتف","joined":"عضو منذ","orders":"الطلبات","points":"نقاط الولاء","payments":"المدفوعات","discounts":"الخصومات","noPay":"لم تُجرَ مدفوعات حقيقية.","offer":"رمز الخصم","noOffer":"لا توجد خصومات فعالة.","used":"الخصومات المستخدمة","show":"إظهار الرقم","hide":"إخفاء الرقم","demo":"محفوظ في هذا المتصفح","history":"سجل الطلبات","empty":"لا توجد طلبات بعد.","detail":"تفاصيل الطلب","total":"إجمالي الطلب","sample":"طلب محفوظ","bundle":"لمجموعة المنتجات المحددة فقط","unavailable":"معلومات الخصم غير متاحة.","note":"ملاحظات","offline":"سجل الطلبات غير متاح حاليًا.","loading":"جارٍ التحقق من الحساب…","retry":"إعادة المحاولة","logoutError":"تعذر تسجيل الخروج. حاول مجددًا."}};
  const profileWords=locale=>profileCopy[locale]||profileCopy.fa;
  function profileNode(tag,value,cls){const n=document.createElement(tag);if(value!=null)n.textContent=value;if(cls)n.className=cls;return n;}
  function renderIdentity(host,member,locale){
    const w=profileWords(locale),el=profileNode;
    const name=String(member.name||member.displayName||'').trim();
    const identity=el('section',null,'r27-profile-identity'),avatar=el('span',Array.from(name)[0]||'R','r27-profile-avatar'),copy=el('div',null,'profile-identity-copy');
    avatar.setAttribute('aria-hidden','true');avatar.dir='auto';
    const title=el('strong',name);title.dir='auto';copy.append(title);
    if(typeof member.phone==='string'&&/^\+?[0-9]{7,15}$/.test(member.phone)){
      const row=el('div',null,'profile-phone-row'),number=el('span',null,'profile-phone'),toggle=el('button',w.show,'profile-phone-toggle');
      const masked=member.phone.slice(0,3)+'••••'+member.phone.slice(-3);number.dir='ltr';number.textContent=masked;toggle.type='button';toggle.setAttribute('aria-pressed','false');
      toggle.addEventListener('click',()=>{const visible=toggle.getAttribute('aria-pressed')==='true';number.textContent=visible?masked:member.phone;toggle.textContent=visible?w.show:w.hide;toggle.setAttribute('aria-pressed',String(!visible));});
      row.append(number,toggle);copy.append(row);
    }
    const date=new Date(member.createdAt);
    if(member.createdAt&&Number.isFinite(date.getTime()))copy.append(el('small',w.joined+' · '+new Intl.DateTimeFormat(locale,{dateStyle:'medium'}).format(date)));
    identity.append(avatar,copy);host.append(identity);
  }
  function profileSection(host,title){
    const section=profileNode('section',null,'profile-section');section.append(profileNode('h3',title));host.append(section);return section;
  }
  function renderDemoProfile(host,member,{model,lang}){
    const locale=lang(),w=profileWords(locale),nf=new Intl.NumberFormat(locale),el=profileNode;
    const money=(amount,currency)=>window.OnlineMenuMoney?window.OnlineMenuMoney.formatCatalog(amount,{currency:currency||'IRT',language:locale}):nf.format(amount);
    const date=value=>new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
    renderIdentity(host,member,locale);
    host.append(el('p',w.demo,'profile-mode'));
    const stats=el('section',null,'r27-profile-stats');
    for(const [label,value] of [[w.orders,member.orders.length],[w.points,model.pointsFor(member)]]){
      const box=el('div');box.append(el('small',label),el('strong',nf.format(value)));stats.append(box);
    }host.append(stats);
    const history=profileSection(host,w.history),orders=[...member.orders].sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
    if(!orders.length)history.append(el('p',w.empty,'profile-empty'));
    for(const order of orders){
      const card=el('article',null,'ramen-contact-item profile-order'),top=el('div',null,'profile-order-top'),stamp=el('div',null,'profile-order-stamp'),amount=el('strong',money(order.total,order.currency));
      stamp.append(el('small',w.sample),el('time',date(order.createdAt)));stamp.lastChild.dateTime=order.createdAt;amount.dir='auto';top.append(stamp,amount);
      const details=el('details',null,'profile-order-details'),summary=el('summary',w.detail+' · '+nf.format(order.items.reduce((n,i)=>n+i.quantity,0)));
      const items=el('div',null,'profile-order-items');
      for(const item of order.items){
        const row=el('div',null,'profile-order-line'),name=el('span',(window.ROMANO_I18N?.displayBrand(item.name)||item.name)+' × '+nf.format(item.quantity));name.dir='auto';
        row.append(name,el('span',money(item.price*item.quantity,order.currency)));items.append(row);
        if(item.note){const note=el('p',item.note,'hp-history-notes');note.dir='auto';items.append(note);}
      }
      if(order.notes){const note=el('p',w.note+': '+order.notes,'hp-history-notes');note.dir='auto';items.append(note);}
      if(order.offer)items.append(el('p',w.discounts+': '+money(order.offer.discount,order.currency),'profile-order-discount'));
      details.append(summary,items);card.append(top,details);history.append(card);
    }
    const payments=profileSection(host,w.payments);payments.append(el('p',w.noPay,'profile-empty'));
    const discounts=profileSection(host,w.discounts);let cfg;
    try{cfg=model.settings(localStorage);}catch{discounts.append(el('p',w.unavailable,'profile-empty')); }
    if(cfg?.coupon){
      const offer=el('div',null,'profile-offer'),code=el('strong',cfg.coupon);code.dir='ltr';offer.append(el('small',w.offer),code,el('span',new Intl.NumberFormat(locale,{style:'percent'}).format(cfg.percent/100)));
      if(cfg.bundle.length)offer.append(el('small',w.bundle));discounts.append(offer);
    }else if(cfg)discounts.append(el('p',w.noOffer,'profile-empty'));
    const used=orders.filter(o=>o.offer);
    if(used.length){discounts.append(el('h4',w.used));for(const order of used){const offer=el('div',null,'profile-offer'),code=el('strong',order.offer.code);code.dir='ltr';offer.append(el('small',date(order.createdAt)),code,el('span',money(order.offer.discount,order.currency)));discounts.append(offer);}}
  }
  window.RomanoCustomerPanels=Object.freeze({render,renderDemoProfile,renderIdentity,profileWords});
})();
