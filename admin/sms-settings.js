(()=>{
 "use strict";
 const copy={
 fa:['پنل پیامکی ملی پیامک','نام کاربری','کلید API یا رمز وب‌سرویس','شناسه الگو (Body ID)','ذخیره تنظیمات','بررسی اعتبار حساب','فعال‌سازی پیامک','غیرفعال‌سازی پیامک','ارسال پیامک غیرفعال است.','پیامک فعال است.','ابتدا کلید رمزنگاری و تنظیمات سرور را آماده کنید.','تنظیمات ذخیره شد.','اعتبار حساب بررسی شد؛ تحویل پیامک و الگو هنوز باید آزمایش شود.','عملیات انجام نشد. دوباره تلاش کنید.','ابتدا تغییرات را ذخیره کنید.','رمز جدید فقط در صورت تغییر لازم است.','الگوی تأییدشده با یک متغیر کد شش‌رقمی را انتخاب کنید. با ذخیره مجدد، ارسال غیرفعال می‌شود.','در حال بررسی…','اطلاعات تغییر کرده است؛ دوباره بارگذاری کنید.'],
 en:['Meli Payamak SMS','Username','API key or web service password','Template ID (Body ID)','Save settings','Check account credit','Enable SMS','Disable SMS','SMS is disabled.','SMS is enabled.','Configure the server encryption key first.','Settings saved.','Account checked; template and delivery still need testing.','Could not complete the request. Try again.','Save your changes first.','Enter a new password only to change it.','Use an approved template with one six-digit code variable. Saving disables SMS.','Checking…','Settings changed; reload and try again.'],
 tr:['Meli Payamak SMS','Kullanıcı adı','API anahtarı veya web servis şifresi','Şablon kimliği (Body ID)','Ayarları kaydet','Hesap bakiyesini kontrol et','SMS etkinleştir','SMS devre dışı bırak','SMS devre dışı.','SMS etkin.','Önce sunucu şifreleme anahtarını yapılandırın.','Ayarlar kaydedildi.','Hesap kontrol edildi; şablon ve teslimat test edilmeli.','İşlem tamamlanamadı. Tekrar deneyin.','Önce değişiklikleri kaydedin.','Yalnızca değiştirmek için yeni şifre girin.','Tek altı haneli kod değişkenli onaylı şablon kullanın. Kaydetmek SMS’i devre dışı bırakır.','Kontrol ediliyor…','Ayarlar değişti; yeniden yükleyin.'],
 ar:['خدمة الرسائل ملي پیامک','اسم المستخدم','مفتاح API أو كلمة مرور الخدمة','معرّف القالب (Body ID)','حفظ الإعدادات','التحقق من رصيد الحساب','تفعيل الرسائل','إيقاف الرسائل','الرسائل غير مفعلة.','الرسائل مفعلة.','اضبط مفتاح التشفير على الخادم أولًا.','حُفظت الإعدادات.','تم التحقق من الحساب؛ يجب اختبار القالب والتسليم.','تعذر إكمال الطلب. حاول مجددًا.','احفظ التغييرات أولًا.','أدخل كلمة مرور جديدة للتغيير فقط.','استخدم قالبًا معتمدًا بمتغير واحد لرمز من ستة أرقام. الحفظ يوقف الرسائل.','جارٍ التحقق…','تغيرت الإعدادات؛ أعد التحميل.']
 };
 const more={
 fa:['آخرین اعتبار گزارش‌شده','بارگذاری مجدد','دریافت تنظیمات ناموفق بود.','اتصال به حساب تأیید نشده است.'],
 en:['Last reported credit','Reload settings','Unable to load SMS settings.','Account has not been checked.'],
 tr:['Son bildirilen bakiye','Ayarları yenile','SMS ayarları yüklenemedi.','Hesap henüz kontrol edilmedi.'],
 ar:['آخر رصيد مُبلّغ عنه','إعادة تحميل الإعدادات','تعذر تحميل إعدادات الرسائل.','لم يتم التحقق من الحساب.']
 };
 const w=()=>copy[window.ROMANO_ADMIN_I18N?.language]||copy.fa;
 const extra=()=>more[window.ROMANO_ADMIN_I18N?.language]||more.fa;
 const host=document.getElementById('sms-settings'),api=window.RomanoAPI;
 if(!host||!api)return;
 let current=null,busy=false,dirty=false,message=null,loadError=false;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const title=el('h2');title.id='sms-settings-title';
 const status=el('p',null,'sms-status'),credit=el('p',null,'sms-credit'),help=el('p'),form=el('form',null,'gateway-settings-form'),feedback=el('p');feedback.setAttribute('role','status');status.setAttribute('role','status');
 const reload=el('button',null,'secondary-button');reload.type='button';
 function field(name,index,type){const label=el('label'),caption=el('span'),input=el('input');input.name=name;input.type=type;label.append(caption,input);form.append(label);return {caption,input,index};}
 const user=field('username',1,'text'),password=field('password',2,'password'),body=field('bodyId',3,'number');
 user.input.required=true;user.input.maxLength=128;user.input.autocomplete='off';
 password.input.maxLength=256;password.input.autocomplete='new-password';
 body.input.required=true;body.input.min='1';body.input.max='2147483647';body.input.step='1';
 const actions=el('div',null,'sms-actions');
 const button=(type,cls)=>{const n=el('button',null,cls);n.type=type;actions.append(n);return n;};
 const save=button('submit','primary-button'),check=button('button','secondary-button'),toggle=button('button','secondary-button');
 form.append(actions,feedback);host.append(title,status,credit,help,form,reload);
 function paint(){
  const t=w();title.textContent=t[0];help.textContent=t[16];
  for(const f of [user,password,body])f.caption.textContent=t[f.index];
  password.input.placeholder=current?.configured?t[15]:'';
  save.textContent=t[4];check.textContent=t[5];toggle.textContent=t[current?.enabled?7:6];
  const a=extra();
  status.textContent=busy?t[17]:loadError?a[2]:!current?.available?t[10]:t[current.enabled?9:8];
  credit.hidden=!current?.available||!current?.configured;
  credit.textContent=current?.credit!=null?a[0]+': '+new Intl.NumberFormat(window.ROMANO_ADMIN_I18N?.language||'fa',{maximumFractionDigits:6}).format(Number(current.credit)):a[3];
  reload.textContent=a[1];reload.hidden=!loadError&&message!==18;reload.disabled=busy;
  form.hidden=!current?.available;help.hidden=!current?.available;
  for(const f of [user,password,body])f.input.disabled=busy||!current?.available;
  save.disabled=busy||!current?.available||!dirty;check.disabled=busy||dirty||!current?.configured;
  toggle.disabled=busy||dirty||!current?.configured||(!current?.enabled&&!current?.checked);
  feedback.textContent=message===null?'':t[message];
 }
 function adopt(value){if(!value||typeof value.available!=='boolean')throw Error('INVALID_RESPONSE');loadError=false;current=value;dirty=false;user.input.value=value.username||'';password.input.value='';body.input.value=value.bodyId||'';password.input.required=!value.configured;host.hidden=false;}
 async function run(action,success){if(busy)return;busy=true;message=null;paint();try{adopt(await action());message=success;}catch(e){message=e?.status===409?18:13;}finally{busy=false;password.input.value='';paint();}}
 async function load(){if(busy||dirty||!api.enabled)return;busy=true;try{adopt(await api.smsSettings());message=null;}catch(e){host.hidden=[403,404].includes(e?.status);current=null;loadError=!host.hidden;}finally{busy=false;paint();}}
 reload.onclick=()=>{dirty=false;message=null;password.input.value='';load();};
 form.addEventListener('input',()=>{dirty=true;message=14;paint();});
 form.addEventListener('submit',event=>{event.preventDefault();if(!current?.available||!dirty||!form.reportValidity())return;const value={username:user.input.value,password:password.input.value,bodyId:Number(body.input.value),version:current.version};run(()=>api.saveSmsSettings(value),11);});
 check.onclick=()=>{if(!check.disabled)run(()=>api.checkSmsSettings(current.version),12);};
 toggle.onclick=()=>{if(!toggle.disabled)run(()=>api.setSmsEnabled(!current.enabled,current.version),null);};
 document.addEventListener('romano:admin-page-changed',e=>{if(e.detail?.page==='settings')load();else{password.input.value='';if(dirty){dirty=false;current=null;host.hidden=true;}}});
 document.addEventListener('romano:language-changed',paint);
 paint();
})();
