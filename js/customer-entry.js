/* Sample-only customer entry and history. A QR marker is not an authorization token. */
(()=>{
 "use strict";
 const model=window.RomanoDemoMembers;
 const entryUrl=new URL(document.currentScript.src),initialQuery=new URLSearchParams(location.search);
 const phoneLaunch=['1','admin'].includes(initialQuery.get('login'))||(initialQuery.has('qr')&&initialQuery.get('qr')!=='demo');
 const production=document.querySelector('meta[name="online-menu-mode"]')?.content==='production';
 const explicitLogin=['1','admin'].includes(initialQuery.get('login'));
 const independentLogin=production&&explicitLogin;
 let phoneLoading=false;
 function loadPhoneEntry(){
  if(phoneLoading)return;
  if(!independentLogin&&menuDataMode==='loading')return;
  if((!independentLogin&&menuDataMode!=='public')||window.RomanoPublicAPI.standalone){document.documentElement.classList.remove('auth-entry-only');return;}
  phoneLoading=true;
  if(!document.getElementById('connected-auth-style')){
   const style=document.createElement('link');
   style.id='connected-auth-style';
   style.rel='stylesheet';
   const styleUrl=new URL('../css/phone-auth.css',entryUrl);
   styleUrl.searchParams.set('v','auth-entry-3');style.href=styleUrl.href;
   document.head.append(style);
  }
  const script=document.createElement('script'),url=new URL('phone-auth.js',entryUrl);
  url.searchParams.set('v','auth-entry-3');
  script.src=url.href;
  script.onload=()=>window.RomanoPhoneAuth?.boot(phoneLaunch);
  script.onerror=()=>{phoneLoading=false;script.remove();document.documentElement.classList.remove('auth-entry-only');};
  document.head.append(script);
 }
 window.addEventListener('romano:data-updated',loadPhoneEntry);
 if(independentLogin){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',loadPhoneEntry,{once:true});else loadPhoneEntry();}
 const words={
 fa:{eyebrow:'باشگاه مشتریان',title:'ورود به رامن',intro:'شماره تلفن را وارد کنید.',nameIntro:'نام خود را وارد کنید.',codeIntro:'کد ورود: ۱۲۳۴۵۶ (بدون پیامک).',code:'کد تأیید',edit:'تغییر شماره',badCode:'کد نادرست است.',name:'نام',phone:'شماره تلفن',continue:'ادامه',error:'ورود انجام نشد. اطلاعات را بررسی کنید.',active:'برای تغییر پروفایل، ابتدا از پروفایل فعلی خارج شوید.',existing:'این شماره با نام دیگری ثبت شده است. نام قبلی را دقیق وارد کنید.',history:'تاریخچه سفارش‌ها',empty:'هنوز سفارشی ندارید.',logout:'خروج',join:'ورود / ثبت‌نام',order:'ثبت سفارش',saved:'سفارش ذخیره شد؛ برای رستوران ارسال نشد.',orderError:'ثبت سفارش انجام نشد.',language:'زبان',guest:'فعلاً فقط منو را ببینید'},
 en:{eyebrow:'Customer club',title:'Enter RAMEN',intro:'Enter your phone number.',nameIntro:'Enter your name.',codeIntro:'Entry code: 123456 (no SMS).',code:'Verification code',edit:'Change number',badCode:'Incorrect code.',name:'Name',phone:'Phone number',continue:'Continue',error:'Unable to sign in. Check your details.',active:'Sign out before switching accounts.',existing:'This number is registered under a different name. Enter the previous name exactly.',history:'Order history',empty:'No orders yet.',logout:'Sign out',join:'Sign in / Register',order:'Place order',saved:'Order saved; nothing was sent to the restaurant.',orderError:'Could not save the order.',language:'Language',guest:'Browse the menu for now'},
 tr:{eyebrow:'Müşteri kulübü',title:'RAMEN’ya giriş',intro:'Telefon numaranızı girin.',nameIntro:'Adınızı girin.',codeIntro:'Giriş kodu: 123456 (SMS yok).',code:'Doğrulama kodu',edit:'Numarayı değiştir',badCode:'Kod yanlış.',name:'Ad',phone:'Telefon numarası',continue:'Devam et',error:'Giriş yapılamadı. Bilgilerinizi kontrol edin.',active:'Hesap değiştirmeden önce çıkış yapın.',existing:'Bu numara farklı bir adla kayıtlı. Önceki adı tam olarak girin.',history:'Sipariş geçmişi',empty:'Henüz sipariş yok.',logout:'Çıkış yap',join:'Giriş / Kayıt',order:'Siparişi ver',saved:'Sipariş kaydedildi; restorana gönderilmedi.',orderError:'Sipariş kaydedilemedi.',language:'Dil',guest:'Şimdilik menüye göz at'},
 ar:{eyebrow:'نادي العملاء',title:'الدخول إلى رامن',intro:'أدخل رقم هاتفك.',nameIntro:'أدخل اسمك.',codeIntro:'رمز الدخول: ١٢٣٤٥٦ (دون رسالة نصية).',code:'رمز التحقق',edit:'تغيير الرقم',badCode:'الرمز غير صحيح.',name:'الاسم',phone:'رقم الهاتف',continue:'متابعة',error:'تعذر تسجيل الدخول. تحقق من بياناتك.',active:'سجّل الخروج قبل تبديل الحساب.',existing:'هذا الرقم مسجل باسم مختلف. أدخل الاسم السابق كما هو.',history:'سجل الطلبات',empty:'لا توجد طلبات بعد.',logout:'تسجيل الخروج',join:'الدخول / التسجيل',order:'إرسال الطلب',saved:'حُفظ الطلب ولم يُرسل للمطعم.',orderError:'تعذر حفظ الطلب.',language:'اللغة',guest:'تصفح القائمة الآن'}
 };
 const entryWords={"fa":{"nameTitle":"ثبت‌نام در رامن","codeTitle":"تأیید شماره تلفن","verify":"تأیید و ورود","phoneInvalid":"شماره تلفن معتبر وارد کنید.","nameInvalid":"نام معتبر (۲ تا ۸۰ نویسه) وارد کنید.","phoneHint":"مثلاً ۰۹۱۲۳۴۵۶۷۸۹","nameHint":"نام و نام خانوادگی","codeHint":"۶ رقم","notice":"فقط اطلاعات ساختگی وارد کنید؛ پیامک ارسال نمی‌شود.","busy":"در حال بررسی…"},"en":{"nameTitle":"Create your account","codeTitle":"Verify your phone","verify":"Verify & sign in","phoneInvalid":"Enter a valid phone number.","nameInvalid":"Enter a valid name (2–80 characters).","phoneHint":"+1 202 555 0101","nameHint":"Full name","codeHint":"6 digits","notice":"Use fictional details. No SMS is sent.","busy":"Please wait…"},"tr":{"nameTitle":"Hesap oluştur","codeTitle":"Telefonu doğrula","verify":"Doğrula ve giriş yap","phoneInvalid":"Geçerli bir telefon numarası girin.","nameInvalid":"Geçerli bir ad girin (2–80 karakter).","phoneHint":"+90 555 123 4567","nameHint":"Ad soyad","codeHint":"6 rakam","notice":"Kurgusal bilgi kullanın. SMS gönderilmez.","busy":"Kontrol ediliyor…"},"ar":{"nameTitle":"إنشاء حساب","codeTitle":"تأكيد رقم الهاتف","verify":"تأكيد ودخول","phoneInvalid":"أدخل رقم هاتف صالحًا.","nameInvalid":"أدخل اسمًا صالحًا (٢ إلى ٨٠ حرفًا).","phoneHint":"+90 555 123 4567","nameHint":"الاسم الكامل","codeHint":"٦ أرقام","notice":"استخدم بيانات وهمية؛ لا تُرسل رسالة نصية.","busy":"جارٍ التحقق…"}};
 for(const [locale,copy] of Object.entries(entryWords))Object.assign(words[locale],copy);
 const lang=()=>window.ROMANO_I18N?.language||'fa';
 const t=k=>words[lang()]?.[k]||words.fa[k];
 const demo=()=>typeof menuDataMode!=='undefined'&&menuDataMode==='demo';
 const current=()=>{try{return demo()?model.active(localStorage,sessionStorage):null;}catch{return null;}};
 const el=(tag,value,cls)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;if(cls)n.className=cls;return n;};
 let dialog,opener,returnToCart=null,required=false,entered=false,pending=false;
 const qr=()=>new URLSearchParams(location.search).get('qr')==='demo';
 function announce(){document.dispatchEvent(new CustomEvent('romano:demo-membership-changed'));}
 function removeMarker(){const url=new URL(location.href);if(qr()){url.searchParams.delete('qr');history.replaceState(history.state,'',url.pathname+url.search+url.hash);}}
 function close(){if(dialog?.open)dialog.close();}
 function labels(){if(!dialog?.open)return;dialog.querySelectorAll('[data-member-text]').forEach(n=>n.textContent=t(n.dataset.memberText));dialog.querySelector('select').value=lang();dialog.querySelector('select').setAttribute('aria-label',t('language'));dialog.querySelectorAll('[data-member-placeholder]').forEach(n=>n.placeholder=t(n.dataset.memberPlaceholder));}
 function text(tag,key,cls){const n=el(tag,t(key),cls);n.dataset.memberText=key;return n;}
 function open(must=false,onReturn=null){
  if(!demo()||typeof HTMLDialogElement==='undefined'||!HTMLDialogElement.prototype.showModal)return false;
  if(dialog?.open)return true;
  required=must;
  returnToCart=typeof onReturn==="function"?onReturn:null;
  opener=document.activeElement;
  dialog=document.querySelector('#customer-entry');
  if(!dialog){dialog=el('dialog',undefined,'customer-entry');dialog.id='customer-entry';dialog.setAttribute('aria-labelledby','customer-entry-title');document.body.append(dialog);
   dialog.addEventListener('cancel',e=>{if(required||pending)e.preventDefault();});
   dialog.addEventListener('close',()=>{window.RamenOverlayHistory.leave("entry");const resume=returnToCart;returnToCart=null;if(resume)resume();else if(opener?.isConnected&&!opener.closest('[inert]'))opener.focus({preventScroll:true});});
  }
  const panel=el('section',undefined,'customer-entry-panel'),top=el('div',undefined,'customer-entry-top');
  const brand=el('div',undefined,'customer-entry-brand'),logo=el('img');
  logo.src='assets/images/logo/brand-mark-144.webp';logo.alt='';logo.width=48;logo.height=48;
  logo.alt='RAMEN';brand.append(logo);top.append(brand);
  const select=el('select');select.setAttribute('aria-label',t('language'));
  for(const [code,label] of Object.entries({fa:'فارسی',en:'English',tr:'Türkçe',ar:'العربية'})){const o=el('option',label);o.value=code;select.append(o);}
  select.value=lang();select.addEventListener('change',()=>window.ROMANO_I18N.setLanguage(select.value,false));top.append(select);
  const title=text('h1','title');title.id='customer-entry-title';
  const form=el('form'),intro=text('p','intro','customer-entry-intro'),error=el('p','','customer-entry-error'),phoneContext=el('p',undefined,'customer-entry-phone');
  form.noValidate=true;phoneContext.hidden=true;phoneContext.dir='ltr';error.id='customer-entry-error';
  error.setAttribute('role','alert');
  let stage='phone',phoneValue='',nameValue='',knownId=null,input;
  const submit=text('button','continue','customer-entry-submit');submit.type='submit';
  const guest=text('button','guest','customer-entry-guest');guest.type='button';guest.onclick=()=>{entered=true;removeMarker();close();};
  const edit=text('button','edit','customer-entry-guest');edit.type='button';edit.onclick=()=>{if(!pending){stage='phone';knownId=null;nameValue='';render();}};
  function fail(key){error.dataset.memberText=key;error.textContent=t(key);input.setAttribute('aria-invalid','true');}
  function render(){
   const label=el('label');input=el('input');input.name=stage;input.required=true;input.autocomplete=stage==='phone'?'tel':stage==='name'?'name':'one-time-code';input.maxLength=stage==='phone'?32:stage==='name'?80:6;input.dir=stage==='name'?'auto':'ltr';input.type=stage==='phone'?'tel':'text';input.inputMode=stage==='phone'?'tel':stage==='code'?'numeric':'text';
   dialog.dataset.stage=stage;
   if(stage==='phone')input.value=phoneValue;if(stage==='name')input.value=nameValue;
   input.dataset.memberPlaceholder=stage+'Hint';input.placeholder=t(input.dataset.memberPlaceholder);
   input.setAttribute('aria-describedby','customer-entry-notice customer-entry-error');label.append(text('span',stage),input);
   title.dataset.memberText=stage==='phone'?'title':stage==='name'?'nameTitle':'codeTitle';title.textContent=t(title.dataset.memberText);
   submit.dataset.memberText=stage==='code'?'verify':'continue';submit.textContent=t(submit.dataset.memberText);
   phoneContext.hidden=stage==='phone';phoneContext.textContent=stage==='phone'?'':phoneValue;
   input.addEventListener('input',()=>{input.removeAttribute('aria-invalid');delete error.dataset.memberText;error.textContent='';});
   intro.dataset.memberText=stage==='phone'?'intro':stage==='name'?'nameIntro':'codeIntro';intro.textContent=t(intro.dataset.memberText);
   delete error.dataset.memberText;error.textContent='';edit.hidden=stage==='phone';form.replaceChildren(label,submit,edit,error);if(dialog.open)input.focus();
  }
  form.onsubmit=async event=>{
   event.preventDefault();if(!demo()||pending)return;delete error.dataset.memberText;error.textContent='';
   try{
    if(stage==='phone'){
     phoneValue=model.phone(input.value);if(!/^\+?[0-9]{7,15}$/.test(phoneValue)){fail('phoneInvalid');return;}
     const member=model.read(localStorage).find(row=>model.phone(row.phone)===phoneValue);knownId=member?.id||null;nameValue=member?.name||'';stage=member?'code':'name';render();return;
    }
    if(stage==='name'){nameValue=input.value.trim().normalize('NFC');if(nameValue.length<2||nameValue.length>80||/[\p{Cc}\p{Cf}]/u.test(nameValue.replace(/[\u200c\u200d]/g,''))){fail('nameInvalid');return;}stage='code';render();return;}
    const code=input.value.replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));
    if(code!=='123456'){fail('badCode');return;}
    pending=submit.disabled=guest.disabled=edit.disabled=true;input.readOnly=true;select.disabled=true;submit.dataset.memberText='busy';submit.textContent=t('busy');form.setAttribute('aria-busy','true');
    await model.mutate(()=>{
     if(!demo()||!dialog?.open)throw Error('INVALID_INPUT');
     const member=model.read(localStorage).find(row=>model.phone(row.phone)===phoneValue);
     if(knownId&&member?.id!==knownId)throw Error('INVALID_INPUT');
     return model.register(localStorage,sessionStorage,knownId?member.name:nameValue,phoneValue);
    });
    entered=true;removeMarker();close();announce();
   }catch(err){fail(err.message==='EXISTING_PROFILE'?'existing':err.message==='ACTIVE_PROFILE'?'active':'error');}
   finally{pending=submit.disabled=guest.disabled=edit.disabled=false;input.readOnly=false;select.disabled=false;submit.dataset.memberText=stage==='code'?'verify':'continue';submit.textContent=t(submit.dataset.memberText);form.removeAttribute('aria-busy');}
  };
  render();
  const notice=text('p','notice','customer-entry-notice');notice.id='customer-entry-notice';
  panel.append(top,title);
  const branch=window.RomanoDemoBranches?.context();
  if(branch){
    const table=branch.tables.find(row=>row.code===window.RomanoDemoBranches.table);
    if(table)panel.append(el('p',window.ROMANO_I18N.displayBrand(table.name)));
  }
  panel.append(intro,phoneContext,form,notice,guest);
  dialog.replaceChildren(panel);dialog.showModal();
  window.RamenOverlayHistory.enter("entry",()=>{if(required){entered=true;removeMarker();}close();},{onBack:()=>pending});
  input.focus();return true;
 }
 function renderProfile(host,closePanel){
  if(!demo())return window.RomanoPhoneAuth?.renderProfile(host,closePanel)??false;
  const member=current();
  if(!member){const button=text('button','join','feedback-save');button.type='button';button.addEventListener('click',()=>{closePanel();open();});host.append(text('p','notice','ramen-contact-note'),button);return true;}
  window.RomanoCustomerPanels.renderDemoProfile(host,member,{model,lang,el,text});
  const logout=text('button','logout','feedback-save profile-logout'),error=el('p','','profile-error');error.setAttribute('role','alert');logout.type='button';logout.addEventListener('click',()=>{if(!host.isConnected||!host.closest('dialog')?.open)return;logout.disabled=true;error.textContent='';try{model.signOut(sessionStorage);if(model.active(localStorage,sessionStorage))throw Error('SIGN_OUT');}catch{logout.disabled=false;error.textContent=window.RomanoCustomerPanels.profileWords(lang()).logoutError;return;}host.replaceChildren();closePanel();announce();});host.append(logout,error);return true;
 }
 function scan(){if(demo()&&qr()&&!entered){if(current()){removeMarker();entered=true;}else open(true);}}
 window.addEventListener("popstate",()=>{if(entered&&qr())removeMarker();});
 window.addEventListener('romano:data-updated',scan);
 document.addEventListener('romano:language-changed',labels);
 window.RomanoCustomerEntry=Object.freeze({t,current,open,renderProfile,scan,isDemoQr:qr});
})();
