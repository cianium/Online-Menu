(()=>{
 "use strict";
 const copy={
 fa:['پنل پیامکی ملی پیامک','نام کاربری','کلید API یا رمز وب‌سرویس','شناسه الگو (Body ID)','ذخیره تنظیمات','بررسی اعتبار حساب','فعال‌سازی پیامک','غیرفعال‌سازی پیامک','ارسال پیامک غیرفعال است.','پیامک فعال است.','ابتدا کلید رمزنگاری و تنظیمات سرور را آماده کنید.','تنظیمات ذخیره شد.','اعتبار حساب بررسی شد؛ تحویل پیامک و الگو هنوز باید آزمایش شود.','عملیات انجام نشد. دوباره تلاش کنید.','ابتدا تغییرات را ذخیره کنید.','رمز جدید فقط در صورت تغییر لازم است.','الگوی تأییدشده با یک متغیر کد شش‌رقمی را انتخاب کنید. با ذخیره مجدد، ارسال غیرفعال می‌شود.','در حال بررسی…','اطلاعات تغییر کرده است؛ دوباره بارگذاری کنید.'],
 en:['Meli Payamak SMS','Username','API key or web service password','Template ID (Body ID)','Save settings','Check account credit','Enable SMS','Disable SMS','SMS is disabled.','SMS is enabled.','Configure the server encryption key first.','Settings saved.','Account checked; template and delivery still need testing.','Could not complete the request. Try again.','Save your changes first.','Enter a new password only to change it.','Use an approved template with one six-digit code variable. Saving disables SMS.','Checking…','Settings changed; reload and try again.'],
 tr:['Meli Payamak SMS','Kullanıcı adı','API anahtarı veya web servis şifresi','Şablon kimliği (Body ID)','Ayarları kaydet','Hesap bakiyesini kontrol et','SMS etkinleştir','SMS devre dışı bırak','SMS devre dışı.','SMS etkin.','Önce sunucu şifreleme anahtarını yapılandırın.','Ayarlar kaydedildi.','Hesap kontrol edildi; şablon ve teslimat test edilmeli.','İşlem tamamlanamadı. Tekrar deneyin.','Önce değişiklikleri kaydedin.','Yalnızca değiştirmek için yeni şifre girin.','Tek altı haneli kod değişkenli onaylı şablon kullanın. Kaydetmek SMS’i devre dışı bırakır.','Kontrol ediliyor…','Ayarlar değişti; yeniden yükleyin.'],
 ar:['خدمة الرسائل ملي پیامک','اسم المستخدم','مفتاح API أو كلمة مرور الخدمة','معرّف القالب (Body ID)','حفظ الإعدادات','التحقق من رصيد الحساب','تفعيل الرسائل','إيقاف الرسائل','الرسائل غير مفعلة.','الرسائل مفعلة.','اضبط مفتاح التشفير على الخادم أولًا.','حُفظت الإعدادات.','تم التحقق من الحساب؛ يجب اختبار القالب والتسليم.','تعذر إكمال الطلب. حاول مجددًا.','احفظ التغييرات أولًا.','أدخل كلمة مرور جديدة للتغيير فقط.','استخدم قالبًا معتمدًا بمتغير واحد لرمز من ستة أرقام. الحفظ يوقف الرسائل.','جارٍ التحقق…','تغيرت الإعدادات؛ أعد التحميل.']
 };
 const templateCopy={
  fa:['آزمایش ارسال الگو','ملی‌پیامک پیام آزمایشی را پذیرفت. دریافت آن را روی گوشی بررسی کنید.','شماره تأییدشدهٔ مدیر یا شماره آزمایشی سرور لازم است.','شناسه الگوی تأییدشده را از پنل ملی‌پیامک بردارید. الگو فقط یک متغیر کد دارد.'],
  en:['Test template delivery','Meli Payamak accepted the test message. Check the phone for delivery.','A verified owner mobile or a server-configured test mobile is required.','Copy the approved template ID from Meli Payamak. The template takes one code variable.'],
  tr:['Şablon teslimatını test et','Meli Payamak test mesajını kabul etti. Teslimatı telefondan kontrol edin.','Doğrulanmış yönetici veya sunucuda yapılandırılmış test telefonu gerekiyor.','Onaylı şablon kimliğini Meli Payamak’tan alın. Şablon tek kod değişkeni alır.'],
  ar:['اختبار إرسال القالب','قبلت ملي پیامک رسالة الاختبار. تحقق من وصولها إلى الهاتف.','يلزم هاتف مدير موثّق أو هاتف اختبار مضبوط على الخادم.','انسخ معرّف القالب المعتمد من ملي پیامک. يقبل القالب متغير رمز واحدًا.']
 };
 for(const [locale,values] of Object.entries(templateCopy))copy[locale].push(...values);
 const w=()=>copy[window.ROMANO_ADMIN_I18N?.language]||copy.fa;
 const host=document.getElementById('sms-settings'),api=window.RomanoAPI;
 if(!host||!api)return;
 let current=null,busy=false,dirty=false,message=null;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const title=el('h2');title.id='sms-settings-title';
 const status=el('p',null,'sms-status'),help=el('p'),form=el('form',null,'gateway-settings-form'),feedback=el('p');feedback.setAttribute('role','status');
 function field(name,index,type){const label=el('label'),caption=el('span'),input=el('input');input.name=name;input.type=type;label.append(caption,input);form.append(label);return {caption,input,index};}
 const user=field('username',1,'text'),password=field('password',2,'password'),body=field('bodyId',3,'text');
 user.input.required=true;user.input.maxLength=128;user.input.autocomplete='off';
 password.input.maxLength=256;password.input.autocomplete='new-password';
 body.input.required=true;body.input.inputMode='numeric';body.input.pattern='[0-9]{1,10}';body.input.maxLength=10;body.input.dir='ltr';
 const normalizeId=value=>value.replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776)).replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632));
 const actions=el('div',null,'sms-actions');
 const button=(type,cls)=>{const n=el('button',null,cls);n.type=type;actions.append(n);return n;};
 const save=button('submit','primary-button'),check=button('button','secondary-button'),test=button('button','secondary-button'),toggle=button('button','secondary-button');
 form.append(actions,feedback);host.append(title,status,help,form);
 function paint(){
  const t=w();title.textContent=t[0];help.textContent=t[22]+' '+t[16];
  for(const f of [user,password,body])f.caption.textContent=t[f.index];
  password.input.placeholder=current?.configured?t[15]:'';
  save.textContent=t[4];check.textContent=t[5];test.textContent=t[19];toggle.textContent=t[current?.enabled?7:6];
  status.textContent=busy?t[17]:!current?.available?t[10]:t[current.enabled?9:8];
  form.hidden=!current?.available;help.hidden=!current?.available;
  for(const f of [user,password,body])f.input.disabled=busy||!current?.available;
  save.disabled=busy||!current?.available||!dirty;check.disabled=busy||dirty||!current?.configured;
  test.disabled=busy||dirty||!current?.checked;
  toggle.disabled=busy||dirty||!current?.configured||(!current?.enabled&&(!current?.checked||!current?.templateChecked));
  feedback.textContent=message===null?'':t[message];
 }
 function adopt(value){current=value;dirty=false;user.input.value=value.username||'';password.input.value='';body.input.value=value.bodyId||'';password.input.required=!value.configured;host.hidden=false;}
 async function run(action,success){if(busy)return;busy=true;message=null;paint();try{adopt(await action());message=success;}catch(e){message=e?.code==='SMS_TEST_PHONE_REQUIRED'?21:e?.status===409?18:13;}finally{busy=false;password.input.value='';paint();}}
 async function load(){if(busy||dirty||!api.enabled)return;busy=true;try{adopt(await api.smsSettings());message=null;}catch{host.hidden=true;current=null;}finally{busy=false;paint();}}
 form.addEventListener('input',event=>{if(event.target===body.input)body.input.value=normalizeId(body.input.value);dirty=true;message=14;paint();});
 form.addEventListener('submit',event=>{event.preventDefault();if(!current?.available||!dirty||!form.reportValidity())return;if(Number(body.input.value)<1||Number(body.input.value)>2147483647){message=13;paint();body.input.focus();return;}const value={username:user.input.value,password:password.input.value,bodyId:Number(body.input.value),version:current.version};run(()=>api.saveSmsSettings(value),11);});
 check.onclick=()=>{if(!check.disabled)run(()=>api.checkSmsSettings(current.version),12);};
 test.onclick=()=>{if(!test.disabled)run(()=>api.testSmsTemplate(current.version),20);};
 toggle.onclick=()=>{if(!toggle.disabled)run(()=>api.setSmsEnabled(!current.enabled,current.version),null);};
 document.addEventListener('romano:admin-page-changed',e=>{if(e.detail?.page==='settings')load();else{password.input.value='';if(dirty){dirty=false;current=null;host.hidden=true;}}});
 document.addEventListener('romano:language-changed',paint);
 paint();
})();
