/* Native DOM port of Barber's owner registration / password + TOTP sign-in.
 * Auth secrets remain in memory; no browser storage or simulated owner authentication. */
(()=>{
"use strict";
const copy={
 fa:{language:'زبان',back:'بازگشت به سایت',setup:'ثبت‌نام مدیر',login:'ورود مدیر',factor:'تأیید دومرحله‌ای',totp:'فعال‌سازی ورود دومرحله‌ای',recovery:'کدهای اضطراری',setupIntro:'با کلید فعال‌سازی، حساب مالک رستوران را بسازید.',loginIntro:'با نام کاربری، شماره موبایل یا ایمیل و رمز عبور وارد شوید.',username:'نام کاربری',usernameHint:'۳ تا ۳۲ کاراکتر انگلیسی، عدد، نقطه، خط تیره یا زیرخط.',identifier:'شماره موبایل یا ایمیل',loginIdentifier:'نام کاربری، موبایل یا ایمیل',license:'کلید فعال‌سازی',password:'رمز عبور',confirmPassword:'تأیید رمز عبور',passwordHint:'حداقل ۱۲ کاراکتر.',show:'نمایش رمز عبور',next:'ادامه',secureLogin:'ورود امن',enable:'فعال‌سازی و دریافت کدهای اضطراری',totpIntro:'QR را با Authenticator اسکن کنید یا کلید راه‌اندازی را دستی وارد کنید. این مرحله ۱۰ دقیقه اعتبار دارد.',copy:'کپی کلید Authenticator',copied:'کلید کپی شد.',manual:'کلید را انتخاب و دستی کپی کنید.',code:'کد شش‌رقمی Authenticator',factorIntro:'کد شش‌رقمی برنامه Authenticator را وارد کنید.',recoveryIntro:'یکی از کدهای اضطراری استفاده‌نشده را وارد کنید.',recoveryCode:'کد اضطراری',useRecovery:'استفاده از کد اضطراری',useTotp:'استفاده از Authenticator',backLogin:'بازگشت به ورود',restart:'شروع مجدد ثبت‌نام',saveIntro:'این کدها فقط یک بار نمایش داده می‌شوند. آن‌ها را در مکانی امن خارج از گوشی نگه دارید.',saved:'کدها را ذخیره کردم.',enterAdmin:'ورود به مدیریت',step1:'۱. ساخت حساب',step2:'۲. امنیت حساب',staff:'ورود کارکنان با پیامک',unready:'ثبت‌نام مالک هنوز روی سرور فعال نشده است.',busy:'در حال بررسی…',mismatch:'تکرار رمز عبور یکسان نیست.',invalid:'اطلاعات واردشده معتبر نیست.',denied:'اطلاعات ورود یا کد تأیید نادرست است.',conflict:'ثبت‌نام ممکن نیست یا این شناسه قبلاً استفاده شده است.',limited:'تعداد تلاش‌ها زیاد است. کمی بعد تلاش کنید.',unavailable:'سرویس ورود در دسترس نیست. دوباره تلاش کنید.',qr:'QR تنظیم Authenticator'},
 en:{language:'Language',back:'Back to website',setup:'Owner registration',login:'Admin sign in',factor:'Two-step verification',totp:'Set up two-step verification',recovery:'Recovery codes',setupIntro:'Create the restaurant owner account using your activation key.',loginIntro:'Sign in with your username, phone or email and password.',username:'Username',usernameHint:'3–32 English letters, digits, periods, hyphens or underscores.',identifier:'Phone number or email',loginIdentifier:'Username, phone or email',license:'Activation key',password:'Password',confirmPassword:'Confirm password',passwordHint:'At least 12 characters.',show:'Show password',next:'Continue',secureLogin:'Secure sign in',enable:'Activate and receive recovery codes',totpIntro:'Scan the QR code in an Authenticator app or enter the setup key manually. This step expires in 10 minutes.',copy:'Copy Authenticator key',copied:'Key copied.',manual:'Select and copy the key manually.',code:'Six-digit Authenticator code',factorIntro:'Enter the six-digit code from your Authenticator app.',recoveryIntro:'Enter one unused recovery code.',recoveryCode:'Recovery code',useRecovery:'Use a recovery code',useTotp:'Use Authenticator',backLogin:'Back to sign in',restart:'Restart registration',saveIntro:'These codes are shown only once. Store them somewhere safe outside your phone.',saved:'I have saved the codes.',enterAdmin:'Enter management',step1:'1. Account',step2:'2. Security',staff:'Staff SMS sign in',unready:'Owner registration has not been enabled on the server.',busy:'Please wait…',mismatch:'Passwords do not match.',invalid:'Check your registration details.',denied:'Invalid credentials or verification code.',conflict:'Enrollment is unavailable or this identity is already in use.',limited:'Too many attempts. Try again later.',unavailable:'Sign-in service unavailable. Try again.',qr:'Authenticator setup QR'},
 tr:{language:'Dil',back:'Siteye dön',setup:'İşletme sahibi kaydı',login:'Yönetici girişi',factor:'İki adımlı doğrulama',totp:'İki adımlı doğrulamayı kur',recovery:'Kurtarma kodları',setupIntro:'Etkinleştirme anahtarınızla restoran sahibi hesabını oluşturun.',loginIntro:'Kullanıcı adı, telefon veya e-posta ve şifre ile giriş yapın.',username:'Kullanıcı adı',usernameHint:'3–32 İngilizce harf, rakam, nokta, tire veya alt çizgi.',identifier:'Telefon veya e-posta',loginIdentifier:'Kullanıcı adı, telefon veya e-posta',license:'Etkinleştirme anahtarı',password:'Şifre',confirmPassword:'Şifreyi doğrula',passwordHint:'En az 12 karakter.',show:'Şifreyi göster',next:'Devam et',secureLogin:'Güvenli giriş',enable:'Etkinleştir ve kurtarma kodlarını al',totpIntro:'QR kodunu Authenticator ile tarayın veya anahtarı elle girin. Bu adım 10 dakika geçerlidir.',copy:'Authenticator anahtarını kopyala',copied:'Anahtar kopyalandı.',manual:'Anahtarı seçip elle kopyalayın.',code:'Altı haneli Authenticator kodu',factorIntro:'Authenticator uygulamasındaki altı haneli kodu girin.',recoveryIntro:'Kullanılmamış bir kurtarma kodu girin.',recoveryCode:'Kurtarma kodu',useRecovery:'Kurtarma kodu kullan',useTotp:'Authenticator kullan',backLogin:'Girişe dön',restart:'Kaydı yeniden başlat',saveIntro:'Bu kodlar yalnızca bir kez gösterilir. Telefon dışında güvenli bir yerde saklayın.',saved:'Kodları kaydettim.',enterAdmin:'Yönetim paneline gir',step1:'1. Hesap',step2:'2. Güvenlik',staff:'Personel SMS girişi',unready:'İşletme sahibi kaydı sunucuda etkin değil.',busy:'Kontrol ediliyor…',mismatch:'Şifreler eşleşmiyor.',invalid:'Kayıt bilgilerinizi kontrol edin.',denied:'Geçersiz giriş bilgileri veya doğrulama kodu.',conflict:'Kayıt yapılamıyor veya kimlik kullanımda.',limited:'Çok fazla deneme. Daha sonra deneyin.',unavailable:'Giriş hizmeti kullanılamıyor. Tekrar deneyin.',qr:'Authenticator kurulum QR kodu'},
 ar:{language:'اللغة',back:'العودة إلى الموقع',setup:'تسجيل المالك',login:'دخول الإدارة',factor:'التحقق بخطوتين',totp:'إعداد التحقق بخطوتين',recovery:'رموز الاسترداد',setupIntro:'أنشئ حساب مالك المطعم باستخدام مفتاح التفعيل.',loginIntro:'سجّل الدخول باسم المستخدم أو الهاتف أو البريد وكلمة المرور.',username:'اسم المستخدم',usernameHint:'من ٣ إلى ٣٢ حرفًا إنجليزيًا أو رقمًا أو نقطة أو شرطة أو شرطة سفلية.',identifier:'رقم الهاتف أو البريد الإلكتروني',loginIdentifier:'اسم المستخدم أو الهاتف أو البريد',license:'مفتاح التفعيل',password:'كلمة المرور',confirmPassword:'تأكيد كلمة المرور',passwordHint:'١٢ حرفًا على الأقل.',show:'إظهار كلمة المرور',next:'متابعة',secureLogin:'دخول آمن',enable:'التفعيل واستلام رموز الاسترداد',totpIntro:'امسح رمز QR في تطبيق Authenticator أو أدخل المفتاح يدويًا. تنتهي هذه الخطوة بعد ١٠ دقائق.',copy:'نسخ مفتاح Authenticator',copied:'تم نسخ المفتاح.',manual:'حدد المفتاح وانسخه يدويًا.',code:'رمز Authenticator من ستة أرقام',factorIntro:'أدخل الرمز المكوّن من ستة أرقام من التطبيق.',recoveryIntro:'أدخل رمز استرداد لم يُستخدم.',recoveryCode:'رمز الاسترداد',useRecovery:'استخدام رمز استرداد',useTotp:'استخدام Authenticator',backLogin:'العودة إلى تسجيل الدخول',restart:'بدء التسجيل من جديد',saveIntro:'تظهر هذه الرموز مرة واحدة فقط. احفظها في مكان آمن خارج الهاتف.',saved:'حفظت الرموز.',enterAdmin:'الدخول إلى الإدارة',step1:'١. الحساب',step2:'٢. الأمان',staff:'دخول الموظفين برسالة نصية',unready:'لم يُفعّل تسجيل المالك على الخادم.',busy:'جارٍ التحقق…',mismatch:'كلمتا المرور غير متطابقتين.',invalid:'تحقق من بيانات التسجيل.',denied:'بيانات الدخول أو رمز التحقق غير صحيح.',conflict:'التسجيل غير متاح أو الهوية مستخدمة.',limited:'محاولات كثيرة. حاول لاحقًا.',unavailable:'خدمة الدخول غير متاحة. حاول مجددًا.',qr:'رمز QR لإعداد Authenticator'}
};
const digits=v=>v.replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const t=k=>(copy[window.ROMANO_ADMIN_I18N.language]||copy.fa)[k];
let opened=false;
function open(status,{staffPhoneEnabled=false}={}){
 if(opened)return;opened=true;
 const panel=document.querySelector('#admin-gate .admin-gate-panel');
 if(!panel)throw Error('Owner auth mount missing');
 panel.classList.add('ramen-owner-auth');
 panel.setAttribute('data-admin-user-text','');
 let phase=status.enrolled?'login':'setup',busy=false,error='',notice='',useRecovery=false,showPassword=false,saved=false;
 let state={username:'',identifier:'',licenseKey:'',password:'',passwordConfirm:'',code:'',token:'',secret:'',uri:'',recoveryCodes:[]};
 const reset=next=>{state={username:'',identifier:'',licenseKey:'',password:'',passwordConfirm:'',code:'',token:'',secret:'',uri:'',recoveryCodes:[]};phase=next;error='';notice='';useRecovery=false;showPassword=false;saved=false;render();};
 const button=(key,cls,action)=>{const b=el('button',cls,t(key));b.type='button';b.disabled=busy;b.addEventListener('click',action);return b;};
 const input=(key,name,attrs={})=>{
   const label=el('label','admin-gate-field'),span=el('span','',t(key)),field=el('input');
   Object.assign(field,{name,value:state[name]||'',required:true,disabled:busy,...attrs});
   field.addEventListener('input',()=>{let value=field.value;if(name==='code'&&!useRecovery)value=digits(value).replace(/\D/g,'').slice(0,6);else if(name==='identifier')value=digits(value);if(value!==field.value)field.value=value;state[name]=value;});
   label.append(span,field);return label;
 };
 const passwordField=(key,name,autoComplete)=>input(key,name,{type:showPassword?'text':'password',dir:'ltr',autoComplete,minLength:12,maxLength:256});
 const checkbox=(key,checked,onChange)=>{const l=el('label','ramen-auth-consent'),box=el('input');box.type='checkbox';box.checked=checked;box.disabled=busy;box.onchange=()=>onChange(box.checked);l.append(box,el('span','',t(key)));return l;};
 const progress=()=>{
   const p=el('div','ramen-owner-progress');
   for(const [key,current] of [['step1',phase==='setup'],['step2',phase==='totp']]){const n=el('span',current?'is-current':'',t(key));if(current)n.setAttribute('aria-current','step');p.append(n);}return p;
 };
 const codeField=()=>input(useRecovery?'recoveryCode':'code','code',{dir:'ltr',type:'text',inputMode:useRecovery?'text':'numeric',autoComplete:useRecovery?'off':'one-time-code',maxLength:useRecovery?23:6,...(useRecovery?{}:{pattern:'[0-9]{6}'})});
 function render(){
   panel.replaceChildren();
   const langLabel=el('label','admin-gate-field ramen-owner-language'),select=el('select');langLabel.append(el('span','',t('language')));
   for(const [value,name] of Object.entries({fa:'فارسی',en:'English',tr:'Türkçe',ar:'العربية'})){const o=el('option','',name);o.value=value;select.append(o);}
   select.value=window.ROMANO_ADMIN_I18N.language;select.disabled=busy;select.setAttribute('aria-label',t('language'));select.onchange=()=>window.ROMANO_ADMIN_I18N.setLanguage(select.value);langLabel.append(select);panel.append(langLabel);
   const back=button('back','ramen-owner-text',()=>location.assign('../'));back.disabled=busy||phase==='recovery';panel.append(back);
   const brand=el('div','admin-gate-brand'),logo=el('img','admin-gate-logo');logo.src='../assets/images/logo/brand-mark-144.webp';logo.alt='RAMEN';logo.width=56;logo.height=56;brand.append(logo);panel.append(brand);
   const title=el('h1','ramen-owner-title',t(phase));title.id='admin-gate-title';title.tabIndex=-1;panel.append(title);
   if(error){const alert=el('p','ramen-owner-alert',t(error));alert.setAttribute('role','alert');alert.tabIndex=-1;panel.append(alert);}
   if(notice){const info=el('p','ramen-owner-note',t(notice));info.setAttribute('role','status');panel.append(info);}
   if(phase==='recovery'){
     panel.append(el('p','ramen-owner-note',t('saveIntro')));
     const grid=el('div','ramen-owner-recovery');grid.dir='ltr';for(const value of state.recoveryCodes)grid.append(el('code','',value));panel.append(grid);
     const done=button('enterAdmin','admin-gate-submit',()=>{state.recoveryCodes=[];location.replace('./');});
     done.disabled=!saved;panel.append(checkbox('saved',saved,value=>{saved=value;done.disabled=!value;}),done);
   }else{
     const form=el('form','admin-gate-form');form.setAttribute('aria-busy',String(busy));
     if(phase==='setup'){
       panel.append(progress(),el('p','ramen-owner-note',t('setupIntro')));
       if(!status.enrollmentReady){const message=el('p','ramen-owner-alert',t('unready'));message.setAttribute('role','alert');panel.append(message);}
       form.append(input('username','username',{dir:'ltr',autoComplete:'username',minLength:3,maxLength:32,spellcheck:false}),el('p','ramen-owner-hint',t('usernameHint')),input('identifier','identifier',{dir:'ltr',autoComplete:'off',maxLength:254}),input('license','licenseKey',{dir:'ltr',type:'password',autoComplete:'off',minLength:32,maxLength:200}),passwordField('password','password','new-password'),el('p','ramen-owner-hint',t('passwordHint')),passwordField('confirmPassword','passwordConfirm','new-password'),checkbox('show',showPassword,value=>{showPassword=value;for(const field of form.querySelectorAll('input[name=password],input[name=passwordConfirm]'))field.type=value?'text':'password';}));
     }else if(phase==='login'){
       panel.append(el('p','ramen-owner-note',t('loginIntro')));
       form.append(input('loginIdentifier','identifier',{dir:'ltr',autoComplete:'username',maxLength:254}),passwordField('password','password','current-password'),checkbox('show',showPassword,value=>{showPassword=value;form.elements.password.type=value?'text':'password';}));
     }else if(phase==='totp'){
       panel.append(progress(),el('p','ramen-owner-note',t('totpIntro')));
       const qr=el('div','ramen-owner-qr');qr.setAttribute('aria-label',t('qr'));qr.setAttribute('role','img');
       if(window.QRCode){try{new window.QRCode(qr,{text:state.uri,width:200,height:200,correctLevel:window.QRCode.CorrectLevel.M});panel.append(qr);}catch{}}
       const secret=el('code','ramen-owner-secret',state.secret);secret.dir='ltr';panel.append(secret,button('copy','ramen-owner-secondary',async()=>{try{await navigator.clipboard.writeText(state.secret);notice='copied';}catch{notice='manual';}render();}));
       form.append(codeField());
     }else if(phase==='factor'){
       panel.append(el('p','ramen-owner-note',t(useRecovery?'recoveryIntro':'factorIntro')));form.append(codeField());
     }
     const submit=el('button','admin-gate-submit',t(busy?'busy':phase==='factor'?'secureLogin':phase==='totp'?'enable':'next'));
     submit.type='submit';submit.disabled=busy||(phase==='setup'&&!status.enrollmentReady);form.append(submit);form.onsubmit=submitForm;panel.append(form);
     if(phase==='factor'){
       panel.append(button(useRecovery?'useTotp':'useRecovery','ramen-owner-secondary',()=>{useRecovery=!useRecovery;state.code='';error='';render();}),button('backLogin','ramen-owner-secondary',()=>reset('login')));
     }
     if(phase==='totp')panel.append(button('restart','ramen-owner-secondary',()=>reset('setup')));
     if(staffPhoneEnabled&&phase==='login')panel.append(button('staff','ramen-owner-text',()=>location.assign('../?login=1')));
   }
   requestAnimationFrame(()=>{(panel.querySelector('[role=alert]')||title).focus({preventScroll:true});});
 }
 async function submitForm(event){
   event.preventDefault();if(busy)return;error='';notice='';
   // Read the submitted controls as well as input events: password managers
   // and browser autofill do not consistently emit an input event.
   for(const [name,value] of new FormData(event.currentTarget)){
     if(Object.hasOwn(state,name)&&typeof value==='string')state[name]=name==='identifier'||(name==='code'&&!useRecovery)?digits(value):value;
   }
   if(phase==='login'){showPassword=false;phase='factor';state.code='';render();return;}
   if(phase==='setup'&&state.password!==state.passwordConfirm){error='mismatch';render();return;}
   busy=true;render();
   try{
     if(phase==='setup'){
       const result=await window.RomanoAPI.ownerAuth('enroll',{username:state.username,identifier:state.identifier,licenseKey:state.licenseKey,password:state.password,passwordConfirm:state.passwordConfirm});
       if(!/^[A-Za-z0-9_-]{43}$/.test(result?.token||'')||!/^[A-Z2-7]{32}$/.test(result?.secret||'')||typeof result.otpauthUri!=='string'||!result.otpauthUri.startsWith('otpauth://totp/')||new URL(result.otpauthUri).searchParams.get('secret')!==result.secret)throw Error('Invalid enrollment response');
       state={username:'',identifier:'',licenseKey:'',password:'',passwordConfirm:'',code:'',token:result.token,secret:result.secret,uri:result.otpauthUri,recoveryCodes:[]};
       phase='totp';showPassword=false;
     }else if(phase==='totp'){
       const result=await window.RomanoAPI.ownerAuth('confirm',{token:state.token,code:state.code});
       if(result?.authenticated!==true||!Array.isArray(result.recoveryCodes)||result.recoveryCodes.length!==8||!result.recoveryCodes.every(v=>/^[A-F0-9]{5}(?:-[A-F0-9]{5}){3}$/.test(v)))throw Error('Invalid recovery response');
       state.token=state.secret=state.uri=state.code='';state.recoveryCodes=result.recoveryCodes;phase='recovery';
     }else if(phase==='factor'){
       const result=await window.RomanoAPI.ownerAuth('login',{identifier:state.identifier,password:state.password,code:state.code});
       if(result?.authenticated!==true)throw Error('Invalid sign-in response');
       state.password=state.code='';location.replace('./');return;
     }
   }catch(e){error=e.status===429?'limited':e.status===400?'invalid':e.status===401?'denied':e.status===409?'conflict':'unavailable';state.code='';}
   finally{busy=false;render();}
 }
 document.addEventListener('romano:language-changed',()=>{if(!busy)render();});
 render();
}
window.RamenOwnerAuth=Object.freeze({open});
})();
