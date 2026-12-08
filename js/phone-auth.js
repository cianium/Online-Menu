/* Shared connected phone sign-in. Never simulates SMS or runs on standalone demo. */
(()=>{
 "use strict";
 const words={
  fa:{title:"ورود به رامن",phone:"شماره تلفن",name:"نام و نام خانوادگی",admin:"ثبت‌نام ادمین",staffTitle:"ثبت‌نام ادمین",customerTitle:"ثبت‌نام مشتری",staffIntro:"شماره تلفن، نام و کلید دسترسی دریافتی را وارد کنید.",backLogin:"بازگشت به ورود",key:"کلید دسترسی",code:"کد تأیید",next:"ادامه",send:"ارسال کد تأیید",verify:"ورود",edit:"تغییر شماره",resend:"ارسال مجدد کد",guest:"فعلاً فقط منو را ببینید",intro:"با شماره تلفن وارد شوید.",new:"برای ثبت‌نام نام خود را وارد کنید.",sent:"کد شش رقمی ارسال‌شده به شماره‌تان را وارد کنید.",error:"درخواست انجام نشد. اطلاعات را بررسی کنید و دوباره تلاش کنید.",invalid:"کد نادرست یا منقضی است.",limit:"تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کنید.",language:"زبان",logout:"خروج",login:"ورود / ثبت‌نام",busy:"در حال بررسی…"},
  en:{title:"Welcome to RAMEN",phone:"Phone number",name:"Full name",admin:"Admin registration",staffTitle:"Admin registration",customerTitle:"Customer registration",staffIntro:"Enter your phone number, name and issued access key.",backLogin:"Back to sign in",key:"Access key",code:"Verification code",next:"Continue",send:"Send verification code",verify:"Sign in",edit:"Change number",resend:"Resend code",guest:"Browse the menu for now",intro:"Sign in with your phone number.",new:"Enter your name to create an account.",sent:"Enter the six-digit code sent to your number.",error:"Unable to complete the request. Check your details and try again.",invalid:"The code is incorrect or expired.",limit:"Too many attempts. Try again later.",language:"Language",logout:"Sign out",login:"Sign in / Register",busy:"Please wait…"},
  tr:{title:"RAMEN’ya hoş geldiniz",phone:"Telefon numarası",name:"Ad soyad",admin:"Yönetici kaydı",staffTitle:"Yönetici kaydı",customerTitle:"Müşteri kaydı",staffIntro:"Telefon numaranızı, adınızı ve verilen erişim anahtarını girin.",backLogin:"Girişe dön",key:"Erişim anahtarı",code:"Doğrulama kodu",next:"Devam et",send:"Doğrulama kodu gönder",verify:"Giriş yap",edit:"Numarayı değiştir",resend:"Kodu yeniden gönder",guest:"Şimdilik menüye göz at",intro:"Telefon numaranızla giriş yapın.",new:"Hesap oluşturmak için adınızı girin.",sent:"Numaranıza gönderilen altı haneli kodu girin.",error:"İşlem tamamlanamadı. Bilgilerinizi kontrol edip tekrar deneyin.",invalid:"Kod yanlış veya süresi dolmuş.",limit:"Çok fazla deneme. Daha sonra tekrar deneyin.",language:"Dil",logout:"Çıkış yap",login:"Giriş / Kayıt",busy:"Kontrol ediliyor…"},
  ar:{title:"مرحبًا بك في رامن",phone:"رقم الهاتف",name:"الاسم الكامل",admin:"تسجيل المدير",staffTitle:"تسجيل المدير",customerTitle:"تسجيل العميل",staffIntro:"أدخل رقم هاتفك واسمك ومفتاح الوصول الممنوح لك.",backLogin:"العودة إلى تسجيل الدخول",key:"مفتاح الوصول",code:"رمز التحقق",next:"متابعة",send:"إرسال رمز التحقق",verify:"تسجيل الدخول",edit:"تغيير الرقم",resend:"إعادة إرسال الرمز",guest:"تصفح القائمة الآن",intro:"سجّل الدخول برقم هاتفك.",new:"أدخل اسمك لإنشاء حساب.",sent:"أدخل الرمز المكوّن من ستة أرقام المرسل إلى هاتفك.",error:"تعذر إتمام الطلب. تحقق من البيانات وحاول مرة أخرى.",invalid:"الرمز غير صحيح أو منتهي الصلاحية.",limit:"محاولات كثيرة. حاول لاحقًا.",language:"اللغة",logout:"تسجيل الخروج",login:"الدخول / التسجيل",busy:"جارٍ التحقق…"}
 };
 const entryWords={"fa":{"codeTitle":"تأیید شماره تلفن","phoneInvalid":"شماره تلفن معتبر وارد کنید.","nameInvalid":"نام معتبر (۲ تا ۸۰ نویسه) وارد کنید.","phoneHint":"مثلاً ۰۹۱۲۳۴۵۶۷۸۹","nameHint":"نام و نام خانوادگی","codeHint":"۶ رقم"},"en":{"codeTitle":"Verify your phone","phoneInvalid":"Enter a valid phone number.","nameInvalid":"Enter a valid name (2–80 characters).","phoneHint":"+1 202 555 0101","nameHint":"Full name","codeHint":"6 digits"},"tr":{"codeTitle":"Telefonu doğrula","phoneInvalid":"Geçerli bir telefon numarası girin.","nameInvalid":"Geçerli bir ad girin (2–80 karakter).","phoneHint":"+90 555 123 4567","nameHint":"Ad soyad","codeHint":"6 rakam"},"ar":{"codeTitle":"تأكيد رقم الهاتف","phoneInvalid":"أدخل رقم هاتف صالحًا.","nameInvalid":"أدخل اسمًا صالحًا (٢ إلى ٨٠ حرفًا).","phoneHint":"+90 555 123 4567","nameHint":"الاسم الكامل","codeHint":"٦ أرقام"}};
 for(const [locale,copy] of Object.entries(entryWords))Object.assign(words[locale],copy);
 const authCopy={
  fa:['ورود و ثبت‌نام مشتری','ورود مدیریت','برای ادامه، شماره موبایل خود را وارد کنید.','ورود امن با کد یک‌بارمصرف','ورود با ایمیل و رمز عبور','ورود به حساب مشتری'],
  en:['Customer sign in and registration','Management sign in','Enter your mobile number to continue.','Secure sign-in with a one-time code','Sign in with email and password','Customer sign in'],
  tr:['Müşteri girişi ve kaydı','Yönetici girişi','Devam etmek için cep telefonu numaranızı girin.','Tek kullanımlık kodla güvenli giriş','E-posta ve şifreyle giriş','Müşteri girişi'],
  ar:['دخول وتسجيل العملاء','دخول الإدارة','أدخل رقم هاتفك المحمول للمتابعة.','دخول آمن برمز لمرة واحدة','الدخول بالبريد الإلكتروني وكلمة المرور','دخول العميل']
 };
 const authKeys=['customerEntry','adminEntry','mobileIntro','secureEntry','passwordEntry','customerLogin'];
 for(const [locale,copy] of Object.entries(authCopy))authKeys.forEach((key,index)=>words[locale][key]=copy[index]);
 const expiryWords={
  fa:['مهلت این کد تمام شد. برای ادامه، کد جدید بگیرید.','مهلت راه‌اندازی تمام شد. به ثبت‌نام برگردید و دوباره مراحل راه‌اندازی را انجام دهید.'],
  en:['This code has expired. Request a new code to continue.','The setup has expired. Go back to registration and start setup again.'],
  tr:['Bu kodun süresi doldu. Devam etmek için yeni bir kod isteyin.','Kurulumun süresi doldu. Kayda dönün ve kurulumu yeniden başlatın.'],
  ar:['انتهت صلاحية هذا الرمز. اطلب رمزًا جديدًا للمتابعة.','انتهت مهلة الإعداد. ارجع إلى التسجيل وابدأ الإعداد من جديد.']
 };
 for(const [locale,copy] of Object.entries(expiryWords)){
  [words[locale].codeExpired,words[locale].ownerSetupExpired]=copy;
 }
 const deadline=(seconds,fallback)=>Date.now()+((Number.isFinite(seconds)&&seconds>0)?Math.min(seconds,fallback):fallback)*1000;
 const t=k=>(words[window.ROMANO_I18N?.language]||words.fa)[k];
 const digits=value=>value.replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));
 const normalizePhone=raw=>{let value=digits(raw.trim()).replace(/[\s()-]/g,'');if(value.startsWith('00'))value='+'+value.slice(2);if(/^09\d{9}$/.test(value))value='+98'+value.slice(1);return /^\+[1-9]\d{7,14}$/.test(value)?value:null;};
 const validName=value=>value.length>=2&&value.length<=80&&!/[\p{Cc}\p{Cf}]/u.test(value.replace(/[\u200c\u200d]/g,''));
 const el=(tag,cls)=>{const n=document.createElement(tag);if(cls)n.className=cls;return n;};
 const label=(tag,key,cls)=>{const n=el(tag,cls);n.dataset.phoneAuthText=key;n.textContent=t(key);return n;};
 const button=(key,cls,action)=>{const n=label('button',key,cls);n.type='button';n.addEventListener('click',action);return n;};
 let available=false,adminAvailable=false,booted=false,session=null,dialog=null,csrf=null,generation=0,timer,opener=null;
 function adminDestination(){return new URL('admin/',location.href.split('#')[0].split('?')[0]);}
 function removeLogin(){document.documentElement.classList.remove('auth-entry-only');const url=new URL(location.href);if(url.searchParams.has('login')){url.searchParams.delete('login');history.replaceState(history.state,'',url.pathname+url.search+url.hash);}}
 async function request(path,body,retried=false){
  const post=body!==undefined;
  if(post&&!csrf){const data=await request('/auth/csrf');csrf=data?.csrfToken;if(!csrf)throw Error('CSRF');}
  const response=await fetch('/api/v1'+path,{method:post?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),headers:post?{'Accept':'application/json','Content-Type':'application/json','X-CSRF-Token':csrf}:{Accept:'application/json'},...(post?{body:JSON.stringify(body)}:{})});
  const payload=await response.json();
  if(!response.ok||!payload||!Object.hasOwn(payload,'data')){
   const err=Error('PHONE_AUTH');err.code=payload?.error?.code;err.status=response.status;
   if(err.code==='CSRF_INVALID'){csrf=null;if(post&&!retried)return request(path,body,true);}
   throw err;
  }
  return payload.data;
 }
 function errorKey(error){return error?.status===429?'limit':error?.code==='PHONE_AUTH_CODE_INVALID'?'invalid':'error';}
 function labels(){if(!dialog?.open)return;dialog.querySelectorAll('[data-phone-auth-text]').forEach(n=>n.textContent=t(n.dataset.phoneAuthText));const note=dialog.querySelector('[data-sms-unavailable]');if(note)note.textContent=unavailableCopy[window.ROMANO_I18N.language]||unavailableCopy.fa;const select=dialog.querySelector('select');if(select){select.setAttribute('aria-label',t('language'));select.value=window.ROMANO_I18N.language;}dialog.querySelectorAll('[data-phone-placeholder]').forEach(n=>n.placeholder=t(n.dataset.phonePlaceholder));}
 const adminWords={
  fa:['ورود مدیریت','ثبت‌نام مدیریت','نام کاربری','شماره تلفن یا ایمیل','لایسنس','رمز عبور','تأیید رمز عبور','کد شش‌رقمی','ورود به حساب','ایجاد حساب','قبلاً ثبت‌نام کرده‌اید؟ ورود','فعال‌سازی تأیید دومرحله‌ای','کلید زیر را در برنامه Authenticator وارد کنید، سپس کد شش‌رقمی تولیدشده را بنویسید. کلید را محرمانه و در جای امن نگه دارید.','کلید راه‌اندازی','کپی کلید','کپی شد','تأیید و ورود','رمزها باید یکسان و حداقل ۱۲ نویسه باشند.','نام کاربری یا رمز عبور یا کد تأیید نادرست است، یا لایسنس معتبر نیست.','حساب یا لایسنس قابل ثبت نیست.','ورود به حساب مشتری','نام کاربری ۳ تا ۳۲ نویسه لاتین، عدد، نقطه، خط تیره یا زیرخط.','نام کاربری، رمز عبور و کد برنامه Authenticator را وارد کنید.','اطلاعات را وارد کنید. لایسنس یک‌بارمصرف از مدیر سرور دریافت می‌شود.','بازگشت به ثبت‌نام','در برنامه Authenticator باز کن','ورود و ثبت‌نام مشتری','نام و نام خانوادگی خود را وارد کنید.'],
  en:['Management sign in','Management registration','Username','Phone number or email','License','Password','Confirm password','Six-digit code','Sign in','Create account','Already registered? Sign in','Set up two-factor authentication','Enter the key below in your authenticator app, then enter its six-digit code. Keep the key private and secure.','Setup key','Copy key','Copied','Verify and sign in','Passwords must match and contain at least 12 characters.','Invalid username, password, code or license.','The account or license is unavailable.','Customer sign in','Username: 3–32 Latin letters, digits, dots, hyphens or underscores.','Enter your username, password and authenticator code.','Enter your details. Obtain a single-use license from the server operator.','Back to registration','Open in authenticator','Customer sign in and registration','Enter your first and last name.'],
  tr:['Yönetici girişi','Yönetici kaydı','Kullanıcı adı','Telefon veya e-posta','Lisans','Şifre','Şifreyi doğrula','Altı haneli kod','Giriş yap','Hesap oluştur','Hesabınız var mı? Giriş yapın','İki faktörlü doğrulamayı kur','Aşağıdaki anahtarı doğrulayıcı uygulamaya girin, ardından altı haneli kodu yazın. Anahtarı gizli ve güvenli tutun.','Kurulum anahtarı','Anahtarı kopyala','Kopyalandı','Doğrula ve giriş yap','Şifreler aynı olmalı ve en az 12 karakter içermeli.','Kullanıcı adı, şifre, kod veya lisans geçersiz.','Hesap veya lisans kullanılamıyor.','Müşteri girişi','Kullanıcı adı: 3–32 Latin harfi, rakam, nokta, tire veya alt çizgi.','Kullanıcı adı, şifre ve doğrulayıcı kodunu girin.','Bilgilerinizi girin. Tek kullanımlık lisansı sunucu yöneticisinden alın.','Kayda dön','Doğrulayıcıda aç','Müşteri girişi ve kaydı','Adınızı ve soyadınızı girin.'],
  ar:['دخول الإدارة','تسجيل الإدارة','اسم المستخدم','رقم الهاتف أو البريد الإلكتروني','الترخيص','كلمة المرور','تأكيد كلمة المرور','رمز من ستة أرقام','دخول','إنشاء حساب','لديك حساب؟ تسجيل الدخول','إعداد المصادقة الثنائية','أدخل المفتاح أدناه في تطبيق المصادقة ثم أدخل الرمز المكوّن من ستة أرقام. احتفظ بالمفتاح سريًا وآمنًا.','مفتاح الإعداد','نسخ المفتاح','تم النسخ','تأكيد ودخول','يجب تطابق كلمتي المرور وألا تقل عن 12 حرفًا.','اسم المستخدم أو كلمة المرور أو الرمز أو الترخيص غير صالح.','الحساب أو الترخيص غير متاح.','دخول العميل','اسم مستخدم من 3 إلى 32 حرفًا لاتينيًا أو رقمًا أو نقطة أو شرطة أو شرطة سفلية.','أدخل اسم المستخدم وكلمة المرور ورمز تطبيق المصادقة.','أدخل بياناتك. احصل على ترخيص للاستخدام مرة واحدة من مسؤول الخادم.','العودة إلى التسجيل','فتح في تطبيق المصادقة','دخول وتسجيل العملاء','أدخل اسمك الأول واسم العائلة.']
 };
 const enrollErrors={fa:['لایسنس یا اطلاعات تماس مطابق نیست، لایسنس منقضی شده یا قبلاً استفاده شده است. اطلاعات فایل صدور لایسنس را دقیق وارد کنید.','اطلاعات ثبت‌نام معتبر نیست. نام کاربری لاتین، اطلاعات تماس، لایسنس ۴۳ نویسه‌ای و رمز حداقل ۱۲ نویسه‌ای را بررسی کنید.','نام کاربری یا رمز عبور یا کد تأیید نادرست است.'],en:['The license or contact does not match, or the license has expired or been used. Enter the exact issued contact and license.','Invalid registration details. Check the Latin username, contact, 43-character license and password of at least 12 characters.','Invalid username, password or verification code.'],tr:['Lisans veya iletişim bilgisi eşleşmiyor ya da lisans süresi dolmuş veya kullanılmış. Verilen bilgileri aynen girin.','Kayıt bilgileri geçersiz. Kullanıcı adı, iletişim bilgisi, 43 karakterli lisans ve en az 12 karakterli şifreyi kontrol edin.','Kullanıcı adı, şifre veya doğrulama kodu geçersiz.'],ar:['الترخيص أو بيانات الاتصال غير متطابقة، أو انتهت صلاحيته أو استُخدم. أدخل البيانات الصادرة بدقة.','بيانات التسجيل غير صالحة. تحقق من اسم المستخدم وبيانات الاتصال والترخيص من 43 حرفًا وكلمة مرور من 12 حرفًا على الأقل.','اسم المستخدم أو كلمة المرور أو رمز التحقق غير صحيح.']};
 for(const [locale,copy] of Object.entries(enrollErrors))Object.assign(words[locale],{ownerLicenseInvalid:copy[0],ownerDetailsInvalid:copy[1],ownerLoginInvalid:copy[2]});
 const licenseHints={fa:'لایسنس ۴۳ نویسه‌ای و همان ایمیل یا شماره ثبت‌شده هنگام صدور را وارد کنید.',en:'Enter the 43-character license and the exact email or phone used when it was issued.',tr:'43 karakterli lisansı ve verilirken kaydedilen e-posta veya telefonu girin.',ar:'أدخل الترخيص المكوّن من 43 حرفًا والبريد أو الهاتف المسجل عند إصداره.'};
 for(const [locale,copy] of Object.entries(licenseHints))words[locale].ownerLicenseHint=copy;
 const adminKeys=['ownerLogin','ownerRegister','ownerUsername','ownerContact','ownerLicense','ownerPassword','ownerConfirmPassword','ownerCode','ownerSubmit','ownerCreate','ownerBackLogin','ownerSetup','ownerSetupIntro','ownerSecret','ownerCopy','ownerCopied','ownerVerify','ownerMismatch','ownerInvalid','ownerConflict','ownerCustomer','ownerUsernameHint','ownerLoginIntro','ownerRegisterIntro','ownerBackRegister','ownerOpenApp','customerEntry','new'];
 for(const [locale,copy] of Object.entries(adminWords))adminKeys.forEach((key,i)=>words[locale][key]=copy[i]);
 function switchEntry(admin){
   const url=new URL('.',location.href);url.searchParams.set('login',admin?'admin':'1');location.assign(url.href);
 }
 function openAdmin(){
  if(dialog)return false;
  const origin=document.activeElement,view=el('dialog','customer-entry ramen-auth-entry ramen-auth-owner');
  dialog=view;view.id='admin-auth-entry';view.setAttribute('aria-labelledby','admin-auth-title');
  const panel=el('section','customer-entry-panel'),top=el('div','customer-entry-top'),brand=el('div','customer-entry-brand'),logo=el('img'),wordmark=el('span');
  logo.src='assets/images/logo/brand-mark-144.webp';logo.alt='';logo.width=40;logo.height=40;wordmark.textContent='RAMEN';brand.append(logo,wordmark);top.append(brand);
  const select=el('select');select.setAttribute('aria-label',t('language'));
  for(const [value,text] of Object.entries({fa:'فارسی',en:'English',tr:'Türkçe',ar:'العربية'})){const o=el('option');o.value=value;o.textContent=text;select.append(o);}
  select.value=window.ROMANO_I18N.language;select.onchange=()=>window.ROMANO_I18N.setLanguage(select.value,false);top.append(select);
  const title=label('h1','ownerLogin'),intro=label('p','ownerLoginIntro','customer-entry-intro'),form=el('form'),error=el('p','customer-entry-error');
  title.id='admin-auth-title';intro.id='admin-auth-intro';error.id='admin-auth-error';error.setAttribute('role','alert');
  const customer=button('ownerCustomer','customer-entry-guest',()=>{if(!busy)switchEntry(false);});
  panel.append(top,title,intro,form,error,customer);view.append(panel);document.body.append(view);
  let stage='login',busy=false,enrollment=null,setupExpiresAt=0,setupTimer;
  function setText(node,key){node.dataset.phoneAuthText=key;node.textContent=t(key);}
  function showError(key){if(key)setText(error,key);else{delete error.dataset.phoneAuthText;error.textContent='';}}
  function field(key,options){
    const wrapper=el('label'),control=el('div','ramen-auth-control'),input=el('input');
    Object.assign(input,{required:true,dir:'ltr',...options});
    input.setAttribute('aria-describedby','admin-auth-intro admin-auth-error');
    input.addEventListener('input',()=>{showError(null);if(key==='ownerCode')input.value=digits(input.value).replace(/\D/g,'').slice(0,6);});
    if(key==='ownerLicense')input.addEventListener('paste',event=>{const pasted=event.clipboardData?.getData('text')?.trim();const match=pasted?.match(/^(?:License:\s*)?([A-Za-z0-9_-]{43})$/i);if(match){event.preventDefault();input.value=match[1];input.dispatchEvent(new Event('input',{bubbles:true}));}});
    control.append(input);wrapper.append(label('span',key),control);form.append(wrapper);return input;
  }
  function changeStage(next){if(busy)return;enrollment=null;stage=next;render();}
  function render(){
    clearTimeout(setupTimer);form.replaceChildren();showError(null);view.dataset.stage=stage;
    setText(title,stage==='setup'?'ownerSetup':stage==='register'?'ownerRegister':'ownerLogin');
    setText(intro,stage==='setup'?'ownerSetupIntro':stage==='register'?'ownerRegisterIntro':'ownerLoginIntro');
    let username,contact,license,password,confirmation,code;
    if(stage!=='setup'){
      username=field('ownerUsername',{name:'username',autocomplete:'username',maxLength:32,minLength:3});
      if(stage==='register'){
        form.append(label('p','ownerUsernameHint','ramen-auth-hint'));
        contact=field('ownerContact',{name:'contact',autocomplete:'off',maxLength:254});
        license=field('ownerLicense',{name:'license',type:'password',autocomplete:'off',spellcheck:false,autocapitalize:'none',minLength:43,maxLength:43,pattern:'[A-Za-z0-9_\\-]{43}'});
        form.append(label('p','ownerLicenseHint','ramen-auth-hint'));
      }
      password=field('ownerPassword',{name:'password',type:'password',autocomplete:stage==='register'?'new-password':'current-password',maxLength:128,minLength:stage==='register'?12:1});
      if(stage==='register')confirmation=field('ownerConfirmPassword',{name:'passwordConfirm',type:'password',autocomplete:'new-password',minLength:12,maxLength:128});
    }else{
      const secretBox=el('div','ramen-auth-secret'),caption=label('span','ownerSecret'),secret=el('code');
      secret.dir='ltr';secret.textContent=enrollment.secret;
      const copy=button('ownerCopy','customer-entry-guest ramen-auth-secondary',async()=>{try{await navigator.clipboard.writeText(enrollment.secret);setText(copy,'ownerCopied');}catch{secret.focus();const range=document.createRange();range.selectNodeContents(secret);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);}});
      secret.tabIndex=0;
      const appLink=label('a','ownerOpenApp','customer-entry-guest ramen-auth-link');appLink.href=enrollment.uri;
      secretBox.append(caption,secret,copy,appLink);form.append(secretBox);
    }
    if(stage!=='register')code=field('ownerCode',{name:'code',type:'text',inputMode:'numeric',autocomplete:'one-time-code',maxLength:6,minLength:6,pattern:'[0-9]{6}'});
    const submit=label('button',stage==='register'?'ownerCreate':stage==='setup'?'ownerVerify':'ownerSubmit','customer-entry-submit');submit.type='submit';form.append(submit);
    const back=button(stage==='login'?'ownerRegister':stage==='setup'?'ownerBackRegister':'ownerBackLogin','customer-entry-guest ramen-auth-secondary',()=>changeStage(stage==='login'||stage==='setup'?'register':'login'));form.append(back);
    const expireSetup=()=>{
      if(stage!=='setup'||!view.open||Date.now()<setupExpiresAt)return false;
      setText(intro,'ownerSetupExpired');submit.disabled=true;code.disabled=true;return true;
    };
    if(stage==='setup')setupTimer=setTimeout(expireSetup,Math.max(0,setupExpiresAt-Date.now()));
    (username||code)?.focus({preventScroll:true});
    form.onsubmit=async event=>{
      event.preventDefault();if(busy||expireSetup())return;showError(null);
      if(stage==='register'&&password.value!==confirmation.value){showError('ownerMismatch');confirmation.focus();return;}
      if(username&&!/^[a-z0-9][a-z0-9_.-]{2,31}$/i.test(username.value.trim())){showError('ownerUsernameHint');username.focus();return;}
      const payload=stage==='register'?{username:username.value.trim(),contact:contact.value.trim(),license:license.value.trim(),password:password.value,passwordConfirm:confirmation.value}:stage==='setup'?{enrollment:enrollment.enrollment,code:code.value}:{username:username.value.trim(),password:password.value,code:code.value};
      busy=true;form.setAttribute('aria-busy','true');setText(submit,'busy');
      form.querySelectorAll('button,input').forEach(n=>n.disabled=true);customer.disabled=true;select.disabled=true;
      try{
        const result=await request('/auth/admin/'+(stage==='register'?'enroll':stage==='setup'?'confirm':'login'),payload);
        if(stage==='register'){
          if(!/^[A-Z2-7]{32}$/.test(result?.secret)||!/^[A-Za-z0-9_-]{43}$/.test(result?.enrollment)||typeof result?.uri!=='string'||!result.uri.startsWith('otpauth://totp/'))throw Error('INVALID_RESPONSE');
          enrollment=result;setupExpiresAt=deadline(result.expiresIn,600);stage='setup';busy=false;render();return;
        }
        if(result?.role!=='admin'||!result?.user||!result?.csrfToken)throw Error('INVALID_RESPONSE');
        enrollment=null;csrf=result.csrfToken;session={user:result.user,role:'admin'};location.assign(adminDestination().href);
      }catch(e){showError(e.status===429?'limit':e.status===409?'ownerConflict':stage==='register'&&e.status===401?'ownerLicenseInvalid':stage==='register'&&e.status===400?'ownerDetailsInvalid':e.status===401||e.status===400?'ownerLoginInvalid':'error');}
      finally{busy=false;form.removeAttribute('aria-busy');form.querySelectorAll('input,button').forEach(n=>n.disabled=false);customer.disabled=false;select.disabled=false;if(submit.isConnected){expireSetup();setText(submit,stage==='register'?'ownerCreate':stage==='setup'?'ownerVerify':'ownerSubmit');}}
    };
  }
  view.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  view.addEventListener('close',()=>{clearTimeout(setupTimer);enrollment=null;form.replaceChildren();window.RamenOverlayHistory.leave('phone-entry');view.remove();dialog=null;removeLogin();if(origin?.isConnected&&!origin.closest('[inert]'))origin.focus({preventScroll:true});});
  view.showModal();window.RamenOverlayHistory.enter('phone-entry',()=>{if(!busy)view.close();},{onBack:()=>busy});render();return true;
 }
 function open({admin=false}={}){
  if(dialog)return false;
  if(admin&&adminAvailable)return openAdmin();
  if(admin&&!available){unavailableDialog(true);return true;}
  opener=document.activeElement;
  dialog=el('dialog','customer-entry ramen-auth-entry');dialog.id='phone-auth-entry';dialog.setAttribute('aria-labelledby','phone-auth-title');document.body.append(dialog);
  const panel=el('section','customer-entry-panel'),top=el('div','customer-entry-top'),brand=el('div','customer-entry-brand'),logo=el('img');logo.src='assets/images/logo/brand-mark-144.webp';logo.alt='';logo.width=48;logo.height=48;
  logo.alt='';const wordmark=el('span');wordmark.textContent='RAMEN';brand.append(logo,wordmark);top.append(brand);
  const select=el('select');select.setAttribute('aria-label',t('language'));
  for(const [value,text] of Object.entries({fa:'فارسی',en:'English',tr:'Türkçe',ar:'العربية'})){const option=el('option');option.value=value;option.textContent=text;select.append(option);}
  select.value=window.ROMANO_I18N.language;select.addEventListener('change',()=>window.ROMANO_I18N.setLanguage(select.value,false));top.append(select);
  const title=label('h1','title');title.id='phone-auth-title';
  const intro=label('p','intro','customer-entry-intro'),form=el('form'),error=el('p','customer-entry-error'),phoneContext=el('p','customer-entry-phone');error.id='phone-auth-error';error.setAttribute('role','alert');intro.id='phone-auth-intro';phoneContext.dir='ltr';phoneContext.hidden=true;form.noValidate=true;
  const guest=button('guest','customer-entry-guest',()=>dialog?.close());
  panel.append(top,title,intro,phoneContext,form,label('p','secureEntry','ramen-auth-footer'),guest);dialog.append(panel);
  let stage='phone',phone='',registration=null,challenge=null,canResendAt=0,codeExpiresAt=0,pending=false,staffEnrollment=false;
  const showError=key=>{if(key){error.dataset.phoneAuthText=key;error.textContent=t(key);}else{delete error.dataset.phoneAuthText;error.textContent='';}};
  const field=(key,options)=>{const wrapper=el('label'),control=el('div','ramen-auth-control'),input=el('input');Object.assign(input,options);if(['phone','name','code'].includes(key)){input.dataset.phonePlaceholder=key+'Hint';input.placeholder=t(input.dataset.phonePlaceholder);}input.setAttribute('aria-describedby','phone-auth-intro phone-auth-error');input.addEventListener('input',()=>{input.removeAttribute('aria-invalid');showError(null);});control.append(input);wrapper.append(label('span',key),control);form.append(wrapper);return input;};
  function render(){
   dialog.classList.toggle('ramen-auth-owner',admin);
   clearTimeout(timer);form.replaceChildren();showError(null);
   dialog.dataset.stage=stage;
   title.dataset.phoneAuthText=stage==='code'?'codeTitle':staffEnrollment?'staffTitle':stage==='name'?'customerTitle':admin?'adminEntry':'customerEntry';
   title.textContent=t(title.dataset.phoneAuthText);
   intro.dataset.phoneAuthText=stage==='phone'?'mobileIntro':stage==='name'?'new':stage==='staff'?'staffIntro':'sent';intro.textContent=t(intro.dataset.phoneAuthText);
   phoneContext.hidden=!['name','code'].includes(stage);phoneContext.textContent=phoneContext.hidden?'':phone;
   let primary,name,key,resend;
   if(stage==='phone')primary=field('phone',{type:'tel',name:'phone',inputMode:'tel',autocomplete:'tel',dir:'ltr',required:true,maxLength:40,value:phone});
   if(stage==='name')primary=field('name',{name:'name',autocomplete:'name',dir:'auto',required:true,maxLength:80,value:registration?.name||''});
   if(stage==='staff'){
    primary=field('phone',{type:'tel',name:'phone',inputMode:'tel',autocomplete:'tel',dir:'ltr',required:true,maxLength:40,value:phone});
    name=field('name',{name:'name',autocomplete:'name',dir:'auto',required:true,maxLength:80,value:registration?.name||''});
    key=field('key',{type:'password',name:'accessKey',autocomplete:'off',dir:'ltr',minLength:43,maxLength:43,required:true});
   }
   if(stage==='code')primary=field('code',{name:'code',type:'text',inputMode:'numeric',autocomplete:'one-time-code',dir:'ltr',required:true,maxLength:6});
   const submit=label('button',stage==='phone'?'next':stage==='code'?'verify':'send','customer-entry-submit');submit.type='submit';form.append(submit);
   if(stage==='phone'){
    if(admin){
     form.append(button('admin','customer-entry-guest ramen-auth-secondary',()=>{if(!pending){phone=primary.value.trim();staffEnrollment=true;stage='staff';render();}}));
     const password=label('a','passwordEntry','customer-entry-guest ramen-auth-link');
     const recovery=adminDestination();recovery.searchParams.set('recovery','1');password.href=recovery.href;form.append(password);
    }
    if(admin)form.append(button('customerLogin','customer-entry-guest',()=>{if(!pending)switchEntry(false);}));
   }
   if(stage!=='phone')form.append(button(stage==='staff'||stage==='name'?'backLogin':'edit','customer-entry-guest',()=>{if(!pending){stage='phone';staffEnrollment=false;challenge=null;registration=null;render();}}));
   const codeExpired=()=>stage==='code'&&Date.now()>=codeExpiresAt;
   function refreshExpiry(){
    if(!codeExpired())return false;
    if(intro.dataset.phoneAuthText!=='codeExpired'){intro.dataset.phoneAuthText='codeExpired';intro.textContent=t('codeExpired');}
    submit.disabled=true;primary.disabled=true;return true;
   }
   if(stage==='code'){
    resend=button('resend','customer-entry-guest',()=>{if(!pending&&Date.now()>=canResendAt)run(async()=>{await start();render();});});form.append(resend);
    const countdown=el('span','customer-entry-countdown');countdown.dir='ltr';countdown.setAttribute('aria-hidden','true');resend.after(countdown);
    const tick=()=>{if(!dialog?.open||stage!=='code')return;const seconds=Math.max(0,Math.ceil((canResendAt-Date.now())/1000));resend.disabled=pending||seconds>0;countdown.textContent=seconds?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):'';if(!refreshExpiry()||seconds)timer=setTimeout(tick,1000);};tick();
   }
   const ready=()=>stage==='phone'?!!normalizePhone(primary.value):stage==='name'?validName(primary.value.trim().normalize('NFC')):stage==='code'?/^\d{6}$/.test(digits(primary.value)):!!normalizePhone(primary.value)&&validName(name.value.trim().normalize('NFC'))&&/^[A-Za-z0-9_-]{43}$/.test(key.value.trim());
   const updateSubmit=()=>{submit.disabled=pending||!ready()||refreshExpiry();};
   form.oninput=()=>{if(stage==='code')primary.value=digits(primary.value).replace(/\D/g,'').slice(0,6);updateSubmit();};
   if(!admin&&!available){const notice=el('p','ramen-auth-unavailable');notice.dataset.smsUnavailable='';notice.textContent=unavailableCopy[window.ROMANO_I18N.language]||unavailableCopy.fa;notice.setAttribute('role','status');form.append(notice);}
   form.append(error);updateSubmit();primary.focus({preventScroll:true});
   async function start(){const data=await request(staffEnrollment?'/auth/phone/enroll-admin':'/auth/phone/start',{phone,...(registration||{})});if(!data?.challenge)throw Error('INVALID_RESPONSE');challenge=data.challenge;codeExpiresAt=deadline(data.expiresIn,300);canResendAt=Date.now()+Math.max(60,Number(data.resendAfter)||60)*1000;stage='code';}
   async function run(action){
    if(pending)return;const turn=++generation;pending=true;showError(null);const controls=[...form.querySelectorAll('input,button')];controls.forEach(n=>n.disabled=true);guest.disabled=true;select.disabled=true;submit.textContent=t('busy');form.setAttribute('aria-busy','true');
    try{await action();}catch(e){if(dialog?.open&&turn===generation)showError(errorKey(e));}
    finally{if(turn===generation){pending=false;controls.forEach(n=>n.disabled=false);guest.disabled=false;select.disabled=false;submit.textContent=t(submit.dataset.phoneAuthText);form.removeAttribute('aria-busy');if(resend)resend.disabled=Date.now()<canResendAt;refreshExpiry();form.oninput?.();}}
   }
   form.onsubmit=event=>{event.preventDefault();run(async()=>{
    if(stage==='phone'){const normalized=normalizePhone(primary.value);if(!normalized){showError('phoneInvalid');primary.setAttribute('aria-invalid','true');return;}phone=normalized;if(admin){await start();render();return;}if(!available){try{available=(await request('/auth/phone/status'))?.enabled===true;}catch{available=false;}if(!available){showError('smsUnavailable');return;}form.querySelector('[data-sms-unavailable]')?.remove();}const result=await request('/auth/phone/lookup',{phone});registration=null;if(result?.needsName===true)stage='name';else if(result?.needsName===false)await start();else throw Error('INVALID_RESPONSE');render();return;}
    if(stage==='name'){const value=primary.value.trim().normalize('NFC');if(!validName(value)){showError('nameInvalid');primary.setAttribute('aria-invalid','true');return;}registration={name:value};await start();render();return;}
    if(stage==='staff'){const normalized=normalizePhone(primary.value),value=name.value.trim().normalize('NFC');if(!normalized){showError('phoneInvalid');primary.setAttribute('aria-invalid','true');return;}if(!validName(value)){showError('nameInvalid');name.setAttribute('aria-invalid','true');return;}if(!/^[A-Za-z0-9_-]{43}$/.test(key.value.trim())){showError('error');key.setAttribute('aria-invalid','true');return;}phone=normalized;registration={name:value,accessKey:key.value.trim()};await start();render();return;}
    if(refreshExpiry())return;
    const code=digits(primary.value);if(!/^\d{6}$/.test(code)){showError('invalid');primary.setAttribute('aria-invalid','true');return;}const result=await request('/auth/phone/verify',{challenge,code,...(admin?{adminOnly:true}:{})});
    if(!result?.user||!['admin','customer'].includes(result.role))throw Error('INVALID_RESPONSE');
    csrf=result.csrfToken||null;session={user:result.user,role:result.role};challenge=null;registration=null;removeLogin();dialog.close();document.dispatchEvent(new CustomEvent('romano:customer-auth-changed'));
    if(result.role==='admin')location.assign(adminDestination().href);
   });};
  }
  dialog.addEventListener('cancel',event=>{if(pending)event.preventDefault();});
  dialog.addEventListener('close',()=>{generation++;clearTimeout(timer);registration=null;challenge=null;removeLogin();window.RamenOverlayHistory.leave('phone-entry');dialog.remove();dialog=null;if(opener?.isConnected&&!opener.closest('[inert]'))opener.focus({preventScroll:true});});
  dialog.showModal();window.RamenOverlayHistory.enter('phone-entry',()=>{if(!pending)dialog?.close();},{onBack:()=>pending});render();return true;
 }
 const unavailableCopy={fa:'ارسال کد تأیید پیامکی هنوز فعال نیست. شماره را می‌توانید وارد کنید؛ پس از فعال‌شدن سرویس دوباره تلاش کنید.',en:'SMS verification is not enabled. You can enter your number and try again once SMS is available.',tr:'SMS doğrulaması etkin değil. Numaranızı girip SMS hizmeti açıldığında tekrar deneyebilirsiniz.',ar:'التحقق عبر الرسائل النصية غير مفعل. يمكنك إدخال رقمك والمحاولة عند تفعيل الخدمة.'};
 for(const [locale,copy] of Object.entries(unavailableCopy))words[locale].smsUnavailable=copy;
 function unavailableDialog(admin){
  const origin=document.activeElement,view=el('dialog','customer-entry ramen-auth-entry'+(admin?' ramen-auth-owner':'')),panel=el('section','customer-entry-panel'),heading=label('h1',admin?'adminEntry':'customerEntry'),note=el('p','customer-entry-intro');
  heading.id='phone-unavailable-title';view.setAttribute('aria-labelledby',heading.id);
  note.dataset.smsUnavailable='';note.textContent=unavailableCopy[window.ROMANO_I18N.language]||unavailableCopy.fa;
  const browse=button('guest','customer-entry-submit',()=>view.close());
  panel.append(heading,note,browse);
  if(admin){
   const password=label('a','passwordEntry','customer-entry-guest ramen-auth-link');
   const recovery=adminDestination();recovery.searchParams.set('recovery','1');password.href=recovery.href;panel.append(password);
  }
  view.append(panel);document.body.append(view);
  dialog=view;view.addEventListener('close',()=>{window.RamenOverlayHistory.leave('phone-entry');view.remove();dialog=null;removeLogin();if(origin?.isConnected&&!origin.closest('[inert]'))origin.focus();});
  view.showModal();window.RamenOverlayHistory.enter('phone-entry',()=>view.close());browse.focus();
 }
 async function boot(launch=false){
  const explicitProductionEntry=launch&&document.querySelector('meta[name="online-menu-mode"]')?.content==='production'&&['1','admin'].includes(new URLSearchParams(location.search).get('login'));
  if(booted||window.RomanoPublicAPI?.standalone||(!explicitProductionEntry&&(typeof menuDataMode==='undefined'||menuDataMode!=='public')))return;
  booted=true;
  const admin=new URLSearchParams(location.search).get('login')==='admin';
  const [adminStatus,phoneStatus,identity]=await Promise.allSettled([request('/auth/admin/status'),request('/auth/phone/status'),request('/auth/me')]);
  adminAvailable=adminStatus.status==='fulfilled'&&adminStatus.value?.enabled===true;
  // On the explicit production management URL, do not fall back to SMS or a legacy password form if the status probe fails.
  if(explicitProductionEntry&&admin&&adminStatus.status==='rejected')adminAvailable=true;
  available=phoneStatus.status==='fulfilled'&&phoneStatus.value?.enabled===true;
  session=identity.status==='fulfilled'?identity.value:null;
  document.dispatchEvent(new CustomEvent('romano:customer-auth-changed'));
  if(launch){if(admin&&session?.membership){location.replace(adminDestination().href);}else if(admin||!session?.user||session?.membership)open({admin});else removeLogin();}
 }
 let profileLogoutPending=false;
 function renderProfile(host,closePanel){
  const panels=window.RomanoCustomerPanels,language=window.ROMANO_I18N.language,w=panels.profileWords(language);
  const current=()=>host.isConnected&&host.closest('dialog')?.open&&menuDataMode==='public';
  const status=el('p','profile-mode');status.setAttribute('role','status');status.textContent=w.loading;host.append(status);
  const guest=()=>{host.replaceChildren(button('login','feedback-save',()=>{closePanel();open();}));};
  async function refresh(){
   status.textContent=w.loading;const before=session;
   if(profileLogoutPending){const retry=el('button','feedback-save');retry.type='button';retry.textContent=w.retry;retry.onclick=()=>{retry.remove();refresh();};host.append(retry);return;}
   try{
    const fresh=await request('/auth/me');
    if(!current()||session!==before)return;
    if(profileLogoutPending){const retry=el('button','feedback-save');retry.type='button';retry.textContent=w.retry;retry.onclick=()=>{retry.remove();refresh();};host.append(retry);return;}
    session=fresh;
    if(!fresh?.user){guest();return;}
    host.replaceChildren();panels.renderIdentity(host,fresh.user,language);
    const history=el('p','profile-empty');history.textContent=w.offline;host.append(history);
    if(!fresh.membership&&fresh.user.phone)window.RomanoCustomerClub?.mount(host,restaurantSlug,request,()=>current()&&session===fresh&&!profileLogoutPending);
    const error=el('p','profile-error');error.setAttribute('role','alert');
    const logout=button('logout','feedback-save profile-logout',async()=>{
     if(profileLogoutPending||!current())return;profileLogoutPending=true;logout.disabled=true;error.textContent='';
     try{await request('/auth/logout',{});csrf=null;session=null;if(current()){host.replaceChildren();closePanel();}document.dispatchEvent(new CustomEvent('romano:customer-auth-changed'));}
     catch{if(current()){logout.disabled=false;error.textContent=w.logoutError;}}
     finally{profileLogoutPending=false;}
    });host.append(logout,error);
   }catch(e){
    if(!current()||session!==before)return;
    if(e.status===401||e.status===403){session=null;guest();return;}
    status.textContent=t('error');const retry=el('button','feedback-save');retry.type='button';retry.textContent=w.retry;retry.onclick=()=>{retry.remove();refresh();};host.append(retry);
   }
  }
  // The caller attaches the panel before the async response; never expose cached identity while revalidating.
  refresh();return true;
 }
 document.addEventListener('romano:language-changed',labels);
 window.RomanoPhoneAuth=Object.freeze({boot,open,renderProfile,customer:()=>session?.user&&!session.membership&&session.role!=='admin'?session.user:null});
})();
