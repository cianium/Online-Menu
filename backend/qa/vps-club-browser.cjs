/* Launch only after migrating a disposable loopback vps_club_qa database. */
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const https=require('node:https');
const http=require('node:http');
const {randomBytes,createHash}=require('node:crypto');
const pg=require('pg');
const {chromium,expect}=require(process.env.PW_TEST_DIR);
const dbUrl=new URL(process.env.DATABASE_URL);
assert.equal(process.env.VPS_CLUB_TEST_DATABASE,'isolated-ci');
assert.equal(dbUrl.pathname,'/vps_club_qa');
assert.equal(dbUrl.hostname,'127.0.0.1');
const host='127.0.0.1',base='https://127.0.0.1:8390';
Object.assign(process.env,{HOST:host,PORT:'8391',NODE_ENV:'production',AUTO_TRANSLATE:'false',ROMANO_VPS_PUBLIC_ORIGIN:base});
const pool=new pg.Pool({connectionString:dbUrl.href});
const row=async(sql,args=[]) => (await pool.query(sql,args)).rows[0];
const digest=v=>createHash('sha256').update(v).digest('hex');
async function session(id){
  const token=randomBytes(32).toString('base64url');
  await row("insert into sessions(user_id,session_hash,csrf_hash,expires_at) values($1,$2,$3,now()+interval '1 hour')",[id,digest(token),digest('fixture-csrf')]);
  return token;
}
(async()=>{
  let app,proxy,browser;
  try{
    const r=await row("insert into restaurants(slug,name) values('romano','RAMEN QA') returning id");
    const a=await row("insert into users(email,display_name) values('qa@example.test','RAMEN QA') returning id");
    const u=await row("insert into users(phone,display_name) values('+989121112222','مشتری مرورگر') returning id");
    await row("insert into restaurant_memberships(restaurant_id,user_id,role) values($1,$2,'owner')",[r.id,a.id]);
    const category=await row("insert into categories(restaurant_id,slug) values($1,'food') returning id",[r.id]);
    const product=await row("insert into products(restaurant_id,category_id,slug,price) values($1,$2,'rice',12000) returning id",[r.id,category.id]);
    await row("insert into product_translations(product_id,language_code,name) values($1,'fa','برنج')",[product.id]);
    const table=await row("insert into vps_qr_tables(restaurant_id,code,display_name) values($1,'B','میز مرورگر') returning id",[r.id]);
    const visit=await row("insert into vps_qr_sessions(restaurant_id,table_id,token_hash,qr_version,expires_at) values($1,$2,$3,1,now()+interval '1 hour') returning id",[r.id,table.id,digest('fixture-visit')]);
    await row("insert into vps_qr_orders(restaurant_id,session_id,idempotency_key,fingerprint,status,table_name,currency_code,currency_exponent,total_minor,items,customer_user_id) values($1,$2,'qa-browser-order001','fixture','served','میز مرورگر','IRR',0,120000,$3,$4)",[r.id,visit.id,JSON.stringify([{name:'برنج',quantity:1,lineTotalMinor:120000}]),u.id]);
    const previous=await row("insert into vps_qr_orders(restaurant_id,session_id,idempotency_key,fingerprint,status,table_name,currency_code,currency_exponent,total_minor,items,submitted_at) values($1,$2,'qa-browser-order002','fixture','completed','میز قدیمی','IRR',0,60000,'[]',now()-interval '31 days') returning id",[r.id,visit.id]);
    await row("insert into vps_receipt_events(restaurant_id,order_id,event_type,currency_code,currency_exponent,amount_minor,method,recorded_at) values($1,$2,'received','IRR',0,60000,'cash',now()-interval '31 days')",[r.id,previous.id]);
    const sessions=await Promise.all([session(a.id),session(u.id)]);
    app=(await import('../server.mjs')).default;
    const upstream=new URL('http://127.0.0.1:8391');
    proxy=https.createServer({key:await fs.readFile(process.env.QA_TLS_KEY),cert:await fs.readFile(process.env.QA_TLS_CERT)},(req,res)=>{
      const out=http.request({hostname:host,port:upstream.port,path:req.url,headers:req.headers,method:req.method},up=>{res.writeHead(up.statusCode,up.headers);up.pipe(res);});
      out.on('error',()=>{res.writeHead(502);res.end();});req.pipe(out);
    });
    await new Promise(resolve=>proxy.listen(8390,host,resolve));
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
    async function page(index){
      const ctx=await browser.newContext({ignoreHTTPSErrors:true,serviceWorkers:'block',reducedMotion:'reduce',viewport:index===0?{width:1280,height:900}:{width:390,height:844}});
      await ctx.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
      await ctx.addCookies([{name:'romano_session',value:sessions[index],url:base,httpOnly:true,secure:true,sameSite:'Lax'}]);
      return ctx.newPage();
    }
    const admin=await page(0),customer=await page(1);
    const errors=[];
    for(const p of [admin,customer])p.on('pageerror',err=>errors.push(err.message));
    await customer.goto(base+'/');
    await customer.waitForFunction(()=>window.RomanoPhoneAuth?.customer()?.id);
    await customer.locator('#menu-toggle').click();
    await customer.locator('[data-nav-panel="profile"]:visible').first().click();
    await customer.getByRole('button',{name:'عضویت در باشگاه'}).click();
    await expect(customer.getByText(/^امتیاز: ۰/)).toBeVisible();

    await admin.goto(base+'/admin/');
    await admin.waitForFunction(()=>!document.querySelector('.admin-app').inert);
    await admin.locator('.nav-item[data-page="loyalty"]').click();
    const crm=admin.locator('#vps-club-admin');
    await expect(crm.getByRole('heading',{name:'مشتری مرورگر'})).toBeVisible();
    await crm.getByLabel(/یادداشت داخلی/).fill('یادداشت خصوصی مرورگر');
    await crm.getByRole('button',{name:'ذخیره یادداشت'}).click();
    await expect(crm.getByText('یادداشت ثبت شد.')).toBeVisible();
    await expect(customer.getByText('یادداشت خصوصی مرورگر')).toHaveCount(0);

    await admin.locator('.nav-item[data-page="orders"]').click();
    const ticket=admin.locator('.order-ticket').filter({hasText:'میز مرورگر'});
    await ticket.getByRole('button',{name:'ثبت دریافت حضوری'}).click();
    const receipt=admin.getByRole('dialog',{name:'ثبت دریافت حضوری'});
    await receipt.getByRole('checkbox').check();
    await receipt.getByRole('button',{name:'ثبت',exact:true}).click();
    await expect(ticket.getByText(/وجه حضوری دریافت شد/)).toBeVisible();
    await admin.locator('.nav-item[data-page="dashboard"]').click();
    const dashboard=admin.locator('#vps-finance');
    await expect(dashboard.getByText(/[۱1][۰0]{2}[%٪]/)).toBeVisible();

    await admin.locator('.nav-item[data-page="orders"]').click();
    await ticket.getByRole('button',{name:'ثبت استرداد کامل'}).click();
    const refund=admin.getByRole('dialog',{name:'ثبت استرداد کامل'});
    await refund.getByLabel('مرجع استرداد').fill('مرجع آزمایشی');
    await refund.getByRole('checkbox').check();
    await refund.getByRole('button',{name:'ثبت',exact:true}).click();
    await expect(ticket.getByText(/وجه مسترد شد/)).toBeVisible();
    assert.deepEqual(errors,[]);
    console.log('PASS real Chromium: member joins, manager saves private notes, records and refunds a restaurant receipt, and dashboard shows +100% net growth before refund');
  }finally{
    await browser?.close();
    if(proxy)await new Promise(resolve=>proxy.close(resolve));
    await app?.close();
    await pool.end();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
