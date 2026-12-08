/* Browser UI contract only; real SQL/auth is covered by the HTTP integration tests. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=new URL(process.env.ADMIN_TEST_URL||'http://127.0.0.1:8765');
assert.ok(['127.0.0.1','localhost'].includes(base.hostname)&&base.protocol==='http:');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const catalog={restaurant:{name:'QA Restaurant',currency:'TRY'},categories:[],products:[]};
  for(const scenario of ['new-customer','returning-customer','new-admin','returning-admin','sms-disabled-customer']){
   const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
   try{
    const registered=scenario.startsWith('returning'),admin=scenario.endsWith('admin'),smsDisabled=scenario==='sms-disabled-customer';
    const calls=[],errors=[];
    const license='x'.repeat(43),enrollment='y'.repeat(43),secret='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const username='qa_owner',password='QA-password-only-123';
    let session=null;
    await ctx.route('**/*',async route=>{
     const url=new URL(route.request().url());
     if(url.origin!==base.origin)return route.abort();
     if(!url.pathname.startsWith('/api/v1/'))return route.continue();
     const p=url.pathname.slice('/api/v1'.length),method=route.request().method(),body=method==='POST'?route.request().postDataJSON():null;
     calls.push({p,method,body});
     let data=null,status=200,error=null;
     const fail=(code)=>{status=401;error={code,message:'QA mock rejected'};};
     if(p.startsWith('/public/restaurants/'))data=catalog;
     else if(p==='/auth/admin/status')data={enabled:true,configured:true};
     else if(p==='/auth/phone/status')data={enabled:!admin&&!smsDisabled};
     else if(p==='/auth/me')data=session;
     else if(p==='/auth/csrf')data={csrfToken:'qa-csrf'};
     else if(p==='/auth/phone/lookup'){assert.equal(admin,false);data={needsName:!registered};}
     else if(p==='/auth/phone/start'){
      assert.equal(admin,false);assert.ok(body.phone);assert.equal(Boolean(body.name),!registered);
      assert.equal(Object.hasOwn(body,'role'),false);assert.equal(Object.hasOwn(body,'accessKey'),false);
      data={challenge:'qa-challenge',resendAfter:60,expiresIn:300};
     }else if(p==='/auth/phone/verify'){
      assert.deepEqual(body,{challenge:'qa-challenge',code:'123456'});
      session={user:{id:'qa-user',displayName:'Sample account'},membership:null};
      data={user:session.user,role:'customer',csrfToken:'qa-csrf-next'};
     }else if(p==='/auth/admin/enroll'){
      assert.equal(admin&&!registered,true);
      assert.deepEqual(body,{username,contact:'owner@example.test',license,password,passwordConfirm:password});
      data={enrollment,secret,uri:'otpauth://totp/RAMEN%3Aqa_owner?secret='+secret+'&issuer=RAMEN',expiresIn:600};
     }else if(p==='/auth/admin/confirm'||p==='/auth/admin/login'){
      assert.equal(admin,true);
      if(p.endsWith('/confirm'))assert.equal(body.enrollment,enrollment);
      else{assert.equal(body.username,username);assert.equal(body.password,password);}
      if(body.code!=='123456')fail('ADMIN_AUTH_INVALID');
      else{
       session={user:{id:'qa-admin',displayName:'QA Owner'},membership:{restaurant_id:'qa-restaurant',role:'owner'}};
       data={user:session.user,role:'admin',csrfToken:'qa-csrf-next'};
      }
     }else if(p==='/admin/data')data=catalog;
     else if(p==='/auth/logout'){session=null;data={loggedOut:true};}
     else {status=404;error={code:'NOT_FOUND',message:'Mock route absent'};}
     return route.fulfill({status,contentType:'application/json',body:JSON.stringify({data,error})});
    });
    const page=await ctx.newPage();page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(new URL(admin?'admin/':'?login=1',base).href);
    const form=page.locator(admin?'#admin-auth-entry':'#phone-auth-entry');
    await form.waitFor({state:'visible'});
    assert.equal(new URL(page.url()).pathname,'/');
    for(const lang of ['fa','ar','tr','en']){
     await form.locator('select').selectOption(lang);
     assert.equal(await page.locator('html').getAttribute('lang'),lang);
     assert.equal(await page.locator('html').getAttribute('dir'),['fa','ar'].includes(lang)?'rtl':'ltr');
     for(const width of [320,390,1440]){
      await page.setViewportSize({width,height:844});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
     }
    }
    await page.setViewportSize({width:390,height:844});
    const submit=form.locator('button[type=submit]');
    assert.equal(await page.locator('html').evaluate(n=>n.classList.contains('auth-entry-only')),true);
    if(admin){
     assert.equal(await form.locator('input[name=username],input[name=password],input[name=code]').count(),3);
     assert.equal(await form.locator('input[name=phone],input[name=email]').count(),0);
     if(!registered){
      await form.getByRole('button',{name:'Management registration',exact:true}).click();
      await form.locator('input[name=username]').fill(username);
      assert.equal(await form.locator('input[name=contact]').count(),1);
      await form.locator('input[name=contact]').fill('owner@example.test');
      await form.locator('input[name=license]').fill(license);
      await form.locator('input[name=password]').fill(password);
      await form.locator('input[name=passwordConfirm]').fill('Mismatch-password-123');
      await submit.click();
      assert.equal(calls.filter(c=>c.p==='/auth/admin/enroll').length,0);
      await form.locator('input[name=passwordConfirm]').fill(password);
      await submit.click();
      await form.locator('.ramen-auth-secret code').waitFor({state:'visible'});
      assert.equal(await form.locator('.ramen-auth-secret code').innerText(),secret);
      assert.equal(await form.locator('input[name=password]').count(),0);
      assert.equal(session,null);
     }else{
      await form.locator('input[name=username]').fill(username);
      await form.locator('input[name=password]').fill(password);
     }
     const code=form.locator('input[name=code]');
     await code.fill('000000');await submit.click();
     await form.getByRole('alert').waitFor({state:'visible'});
     assert.equal(session,null);
     await code.fill('۱۲۳۴۵۶');await submit.click();
     await page.waitForURL(url=>url.pathname==='/admin/');
     assert.equal(session.membership.role,'owner');
     assert.ok(!calls.some(c=>c.p==='/auth/phone/start'||c.p==='/auth/phone/enroll-admin'));
    }else{
     const phone=form.locator('input[name=phone]');
     assert.equal(await phone.count(),1);
     assert.equal(await form.locator('input[name=name],input[name=password],input[name=code]').count(),0);
     assert.equal(await form.getByRole('button',{name:'Management sign in',exact:true}).count(),0);
     assert.equal(await form.locator('a[href*="admin"]').count(),0);
     await phone.fill('۰۹۱۲۳۴۵۶۷۸۹');await submit.click();
     if(smsDisabled){await form.getByRole('alert').waitFor({state:'visible'});assert.equal(await phone.inputValue(),'۰۹۱۲۳۴۵۶۷۸۹');assert.equal(calls.filter(c=>c.p==='/auth/phone/lookup'||c.p==='/auth/phone/start').length,0);assert.equal(await form.locator('input[name=code]').count(),0);await form.getByRole('button',{name:'Browse the menu for now'}).click();await form.waitFor({state:'detached'});assert.equal(await page.locator('html').evaluate(n=>n.classList.contains('auth-entry-only')),false);continue;}
     if(!registered){
      const name=form.locator('input[name=name]');await name.waitFor({state:'visible'});await name.fill('Sample Name');
      assert.equal(await form.locator('input[name=accessKey],input[name=password]').count(),0);
      await submit.click();
     }
     const otp=form.locator('input[name=code]');await otp.waitFor({state:'visible'});await otp.fill('۱۲۳۴۵۶');
     assert.equal(await form.locator('input[name=name],input[name=accessKey]').count(),0);
     await submit.click();await form.waitFor({state:'detached'});
     assert.equal(new URL(page.url()).searchParams.has('login'),false);
     assert.equal(calls.find(c=>c.p==='/auth/phone/lookup').body.phone,'+989123456789');
     assert.equal(calls.filter(c=>c.p==='/auth/phone/verify').length,1);
    }
    assert.ok(!page.url().includes(license)&&!page.url().includes(secret));
    assert.deepEqual(errors,[]);
    console.log('PASS auth entry '+scenario+' in all four locales (mocked API)');
   }finally{await ctx.close();}
  }
  for(const admin of [false,true]){
   const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
   const counts={start:0,verify:0};
   try{
    await ctx.route('**/*',async route=>{
     const url=new URL(route.request().url()),path=url.pathname.slice('/api/v1'.length);
     if(url.origin!==base.origin)return route.abort();
     if(!url.pathname.startsWith('/api/v1/'))return route.continue();
     let data=null;
     if(path.startsWith('/public/restaurants/'))data={restaurant:{name:'QA Restaurant',currency:'TRY'},categories:[],products:[]};
     if(path==='/auth/admin/status')data={enabled:true,configured:true};
     if(path==='/auth/phone/status')data={enabled:true};
     if(path==='/auth/csrf')data={csrfToken:'qa-csrf'};
     if(path==='/auth/phone/lookup')data={needsName:false};
     if(path==='/auth/phone/start'){counts.start++;data={challenge:'challenge-'+counts.start,resendAfter:60,expiresIn:300};}
     if(path==='/auth/admin/enroll'){counts.start++;data={enrollment:'y'.repeat(43),secret:'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',uri:'otpauth://totp/RAMEN%3Aqa_owner?secret=ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',expiresIn:600};}
     if(path==='/auth/phone/verify'||path==='/auth/admin/confirm')counts.verify++;
     return route.fulfill({json:{data,error:null}});
    });
    const page=await ctx.newPage();
    await page.clock.install();
    await page.goto(new URL(admin?'?login=admin':'?login=1',base).href);
    const form=page.locator(admin?'#admin-auth-entry':'#phone-auth-entry'),submit=form.locator('button[type=submit]');
    await form.locator('select').selectOption('en');
    if(admin){
     await form.getByRole('button',{name:'Management registration',exact:true}).click();
     const values={username:'qa_owner',contact:'owner@example.test',license:'x'.repeat(43),password:'QA-password-only-123',passwordConfirm:'QA-password-only-123'};
     for(const [name,value] of Object.entries(values))await form.locator('input[name="'+name+'"]').fill(value);
    }else{
     await form.locator('input[name=phone]').fill('۰۹۱۲۳۴۵۶۷۸۹');
    }
    await submit.click();
    const code=form.locator('input[name=code]');
    await code.fill('۱۲۳۴۵۶');
    await page.clock.fastForward(admin?601000:301000);
    assert.equal(await code.isDisabled(),true);
    assert.equal(await submit.isDisabled(),true);
    assert.match(await form.locator('.customer-entry-intro').innerText(),/expired/);
    await form.locator('form').evaluate(n=>n.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true})));
    assert.equal(counts.verify,0);
    if(admin){
     await form.getByRole('button',{name:/Back to registration/}).click();
     assert.equal(await form.locator('input[name=contact]').isVisible(),true);
    }else{
     await form.getByRole('button',{name:'Resend code',exact:true}).click();
     await form.getByText('Enter the six-digit code sent to your number.',{exact:true}).waitFor();
     assert.equal(counts.start,2);
     await code.fill('۱۲۳۴۵۶');
     assert.equal(await submit.isDisabled(),false);
    }
    console.log('PASS expired '+(admin?'admin setup':'customer code')+' blocks stale submit and permits restart');
   }finally{await ctx.close();}
  }
  // A production admin entry must stay isolated and usable even when the public catalog is unavailable.
  const prod=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  try{
   let releaseCatalog,releaseIdentity;
   const catalogGate=new Promise(resolve=>{releaseCatalog=resolve;});
   const identityGate=new Promise(resolve=>{releaseIdentity=resolve;});
   let catalogRequested=false,identityRequested=false;
   await prod.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==base.origin)return route.abort();
    const p=url.pathname;
    if(p==='/'&&url.searchParams.get('login')==='admin'){
     const response=await route.fetch();
     const html=(await response.text()).replace('</head>','<meta name="online-menu-mode" content="production"></head>');
     return route.fulfill({response,body:html});
    }
    if(!p.startsWith('/api/v1/'))return route.continue();
    if(p.startsWith('/api/v1/public/restaurants/')){
     catalogRequested=true;await catalogGate;
     return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({data:null,error:{code:'UNAVAILABLE'}})});
    }
    if(p==='/api/v1/auth/me'){identityRequested=true;await identityGate;}
    const data=p==='/api/v1/auth/admin/status'?{enabled:true,configured:true}:p==='/api/v1/auth/phone/status'?{enabled:false}:null;
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data,error:null})});
   });
   const page=await prod.newPage();
   await page.goto(new URL('?login=admin',base).href,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.documentElement.classList.contains('auth-entry-only'));
   assert.equal(await page.locator('#main-content').isVisible(),false);
   const started=Date.now();
   while(!catalogRequested||!identityRequested){assert.ok(Date.now()-started<5000,'auth must start without catalog completion');await new Promise(r=>setTimeout(r,25));}
   releaseIdentity();
   await page.locator('#admin-auth-entry').waitFor({state:'visible'});
   assert.equal(await page.locator('#main-content').isVisible(),false);
   releaseCatalog();
   await page.waitForFunction(()=>menuDataMode==='unavailable');
   assert.equal(await page.locator('#admin-auth-entry').isVisible(),true);
   assert.equal(await page.locator('#main-content').isVisible(),false);
   console.log('PASS production admin entry independent from unavailable catalog and pre-auth menu hidden');
  }finally{await prod.close();}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
