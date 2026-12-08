/* The connected club never falls back to local membership data. */
(()=>{"use strict";
 const copy={
  fa:['باشگاه مشتریان','برای هر سفارش حضوری با پرداخت ثبت‌شده، یک امتیاز.','عضویت در باشگاه','امتیاز','عضویت عادی','مشتری ثابت','مشتری وفادار','دریافت اطلاعات باشگاه ممکن نیست.','تلاش دوباره'],
  en:['Customer club','Earn one point per recorded in-restaurant payment.','Join the club','Points','Member','Regular','Loyal customer','Could not load the customer club.','Retry'],
  tr:['Müşteri kulübü','Restoranda kaydedilen her ödeme için bir puan.','Kulübe katıl','Puan','Üye','Düzenli müşteri','Sadık müşteri','Müşteri kulübü yüklenemedi.','Tekrar dene'],
  ar:['نادي العملاء','نقطة لكل طلب دُفع في المطعم وسُجّل دفعه.','الانضمام إلى النادي','النقاط','عضو','عميل دائم','عميل وفيّ','تعذر تحميل نادي العملاء.','إعادة المحاولة']
 };
 function mount(host,slug,request,current){
   const lang=document.documentElement.lang||'fa',c=copy[lang]||copy.fa,route='/public/'+encodeURIComponent(slug)+'/club';
   const section=document.createElement('section'),title=document.createElement('h3'),description=document.createElement('p'),status=document.createElement('p'),button=document.createElement('button');
   title.textContent=c[0];description.textContent=c[1];section.className='profile-card';status.setAttribute('role','status');
   button.type='button';button.className='feedback-save';button.hidden=true;
   section.append(title,description,status,button);
   let busy=false;
   async function load(join=false){
     if(!current()||busy)return;
     busy=true;button.disabled=true;
     try{
       const data=await request(route,join?{}:undefined);
       if(!current())return;
       if(!section.isConnected)host.append(section);
       const m=data?.membership;
       if(!m){status.textContent='';button.textContent=c[2];button.hidden=false;button.onclick=()=>load(true);return;}
       if(!Number.isSafeInteger(m.points)||m.points<0||!['member','regular','loyal'].includes(m.tier))throw Error('Invalid membership');
       status.textContent=c[3]+': '+new Intl.NumberFormat(lang).format(m.points)+' · '+c[{member:4,regular:5,loyal:6}[m.tier]];
       button.hidden=true;
     }catch(error){
       if(!current()||[401,403,404].includes(error.status))return;
       if(!section.isConnected)host.append(section);
       status.textContent=c[7];button.hidden=false;button.textContent=c[8];button.onclick=()=>load(false);
     }finally{busy=false;button.disabled=false;}
   }
   void load();
 }
 window.RomanoCustomerClub=Object.freeze({mount});
})();
