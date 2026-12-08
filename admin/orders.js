/* Online-Menu-vq.3 live orders, KDS and branch payment settings. */
(() => {
  "use strict";
  let orders = [];
  let branches = [];
  let filter = "active";
  let timer = 0;
  let audioContext = null;
  let soundEnabled = false;
  let orderBaselineReady = false;
  let orderDataAvailable = false;
  let refreshVersion = 0;
  let tableVersion = 0;
  let branchVersion = 0;
  let qrRequest = 0;
  let canManageTables = false;
  let branchLoadingError = false;
  const localGatewayNotice = {fa:"در این نصب، پرداخت در رستوران انجام می‌شود.",en:"This installation supports payment at the restaurant.",tr:"Bu kurulumda ödeme restoranda yapılır.",ar:"يتم الدفع في المطعم في هذا التثبيت."};
  const localQrNotice = {fa:"برای ساخت QR، نشانی HTTPS رستوران باید روی سرور تنظیم شود.",en:"Set the restaurant’s public HTTPS origin on the server to print QR links.",tr:"QR bağlantılarını yazdırmak için sunucuda restoranın HTTPS adresini ayarlayın.",ar:"اضبط عنوان HTTPS العام للمطعم على الخادم لطباعة روابط QR."};

  function updateSoundButton() {
    const button=document.querySelector("#orders-sound");
    if(!button) return;
    button.textContent=t(soundEnabled?"قطع اعلان صوتی":"فعال‌سازی اعلان صوتی");
    button.setAttribute("aria-pressed",String(soundEnabled));
  }

  async function toggleSound() {
    if(soundEnabled){soundEnabled=false;updateSoundButton();return;}
    const AudioConstructor=window.AudioContext || window.webkitAudioContext;
    if(!AudioConstructor){window.alert(t("اعلان صوتی در این مرورگر پشتیبانی نمی‌شود."));return;}
    try{
      audioContext=audioContext || new AudioConstructor();
      await audioContext.resume();
      soundEnabled=audioContext.state==="running";
      updateSoundButton();
    }catch{soundEnabled=false;updateSoundButton();}
  }

  function alertNewOrder() {
    if(!soundEnabled || !audioContext || audioContext.state!=="running") return;
    const now=audioContext.currentTime;
    for(const offset of [0,.23]){
      const oscillator=audioContext.createOscillator();
      const volume=audioContext.createGain();
      oscillator.type="sine";
      oscillator.frequency.setValueAtTime(880,now+offset);
      volume.gain.setValueAtTime(0.001,now+offset);
      volume.gain.exponentialRampToValueAtTime(0.16,now+offset+.025);
      volume.gain.exponentialRampToValueAtTime(0.001,now+offset+.16);
      oscillator.connect(volume);volume.connect(audioContext.destination);
      oscillator.start(now+offset);
      oscillator.stop(now+offset+.17);
    }
  }

  const t = (key) => window.ROMANO_ADMIN_I18N?.get(key) || key;
  const locale = () => window.ROMANO_ADMIN_I18N?.language || "fa";
  const number = (value) => Number(value || 0).toLocaleString(locale() === "fa" ? "fa-IR" : locale());
  const terminal = new Set(["completed", "rejected", "cancelled"]);
  const labels = {
    submitted:"جدید", accepted:"پذیرفته شد", preparing:"در حال آماده‌سازی", ready:"آماده", served:"سرو شد", delivered:"تحویل شد", completed:"تکمیل", rejected:"رد شده", cancelled:"لغو شده"
  };
  const next = {
    submitted:["accepted","پذیرش سفارش"], accepted:["preparing","شروع آماده‌سازی"], preparing:["ready","اعلام آماده"], ready:["served","ثبت سرو"], served:["completed","تکمیل سفارش"], delivered:["completed","تکمیل سفارش"]
  };
  const safe = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"})[char]);
  const money = (minor, order = {}) => window.OnlineMenuMoney?.formatMinor
    ? window.OnlineMenuMoney.formatMinor(minor, {
        currency:order.currencyCode || "IRR",
        exponent:order.currencyExponent ?? 0,
        language:locale(),
      })
    : `${Math.round(Number(minor || 0) / 10).toLocaleString("fa-IR")} تومان`;
  const time = (value) => new Intl.DateTimeFormat(locale() === "fa" ? "fa-IR" : locale(), { hour:"2-digit", minute:"2-digit" }).format(new Date(value));

  function selectedOrders() {
    if (filter === "all") return orders;
    if (filter === "active") return orders.filter((order) => !terminal.has(order.status));
    if (filter === "preparing") return orders.filter((order) => ["accepted","preparing"].includes(order.status));
    return orders.filter((order) => order.status === filter);
  }

  function renderSampleOrders(board) {
    const status = document.querySelector('#orders-summary');
    board.replaceChildren();
    status.textContent = '';
    if (!adminInitialized || document.querySelector('.admin-app').inert) return;
    try {
      const members = window.RomanoDemoMembers.read(localStorage);
      const rows = window.RomanoRevenueModel.orders(members).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
      status.textContent = `${t('تعداد سفارش‌های نمونه')} · ${number(rows.length)}`;
      if (rows.length > 50) status.append(` · ${t('نمایش ۵۰ سفارش اخیر')}`);
      if (!rows.length) {
        board.innerHTML = `<p class="orders-empty">${safe(t('هنوز سفارش نمونه‌ای ثبت نشده است.'))}</p>`;
        return;
      }
      const date = new Intl.DateTimeFormat(locale(),{dateStyle:'medium',timeStyle:'short'});
      board.innerHTML = rows.slice(0,50).map(order=>{
        const total = order.currency
          ? window.OnlineMenuMoney.formatCatalog(order.total,{currency:order.currency,language:locale()})
          : `${number(order.total)} · ${t('واحد پول ثبت نشده')}`;
        return `<article class="order-ticket sample-order-ticket">
          <time datetime="${safe(order.createdAt)}" dir="auto">${safe(date.format(new Date(order.createdAt)))}</time>
          ${order.tableName ? '<span data-admin-user-text="true">'+safe(order.tableName)+'</span>' : ''}
          <ul class="order-ticket-items" data-admin-user-text="true">${order.items.map(item=>`<li><bdi>${safe(item.name)}</bdi> × ${number(item.quantity)}${item.note?'<p>'+safe(item.note)+'</p>':''}</li>`).join('')}</ul>
          ${order.notes?'<p data-admin-user-text="true">'+safe(order.notes)+'</p>':''}
          ${order.offer?'<p data-admin-user-text="true">'+safe(order.offer.code)+' · −'+safe(window.OnlineMenuMoney.formatCatalog(order.offer.discount,{currency:order.currency,language:locale()}))+'</p>':''}
          <footer class="order-ticket-footer"><strong dir="auto">${safe(total)}</strong></footer>
        </article>`;
      }).join('');
    } catch {
      status.textContent = t('خواندن داده محلی ممکن نیست.');
    }
  }

  let receiptStates=null;
  function render() {
    const board = document.querySelector("#orders-board");
    if (!board) return;
    const sample = !window.RomanoAPI.enabled;
    document.querySelector('#orders-mode-label').textContent = t(sample?'فقط داده آزمایشی مرورگر':'عملیات زنده · آشپزخانه');
    document.querySelector('#orders-mode-description').textContent = t(sample?'سفارش‌های نمونه ثبت‌شده در همین مرورگر.':'سفارش‌های QR را از پذیرش تا سرو، زنده مدیریت کنید.');
    document.querySelector('.orders-filters').hidden = sample;
    document.querySelector('#orders-sound').hidden = sample;
    const summary=orderDataAvailable && window.RomanoAPI?.enabled === true ? window.AdminStage12Model.summarizeOrders(orders) : null;
    const badge = document.querySelector("#orders-nav-badge");
    if(!summary){
      document.dispatchEvent(new CustomEvent("romano:orders-summary",{detail:{available:false}}));
      badge.hidden=true;badge.textContent='';
      if (sample) {renderSampleOrders(board);return;}
      document.querySelector('#orders-summary').textContent=t('داده زنده در دسترس نیست.');
      board.innerHTML=`<div class="orders-empty">${safe(t(window.RomanoAPI?.enabled ? "دریافت سفارش‌ها ناموفق بود." : "برای مشاهده سفارش‌های زنده، پنل را به سرویس سرور متصل کنید."))}</div>`;
      return;
    }
    const {counts,count}=summary;
    document.dispatchEvent(new CustomEvent("romano:orders-summary",{detail:{available:true,...summary}}));
    document.querySelector("#orders-summary").innerHTML = `<span>${number(count)} ${safe(t("سفارش فعال"))}</span><span>${number(counts.submitted)} ${safe(t("جدید"))}</span><span>${number(counts.preparing)} ${safe(t("در آشپزخانه"))}</span><span>${number(counts.ready)} ${safe(t("آماده"))}</span>`;
    badge.hidden = counts.submitted === 0;
    badge.textContent = String(counts.submitted);
    const rows = selectedOrders();
    if (!rows.length) { board.innerHTML = `<div class="orders-empty">${safe(t("سفارشی در این وضعیت وجود ندارد."))}</div>`; return; }
    board.innerHTML = rows.map((order) => {
      const action = next[order.status];
      const collected=receiptStates?.get(order.id);
      const canAddReceipt=receiptStates!==null&&order.paymentStatus!=='paid'&&['served','delivered','completed'].includes(order.status);
      const receiptOperation=collected==='received'?'refunded':(!collected&&canAddReceipt?'received':null);
      const receiptLabel=collected==='received'?'وجه حضوری دریافت شد':collected==='refunded'?'وجه مسترد شد':order.paymentStatus==='paid'?'پرداخت آنلاین ✓':'پرداخت‌نشده';
      const items = (order.items || []).map((item) => `<div class="order-ticket-item"><span><b>${number(item.quantity)}×</b> ${safe(item.name)}</span><span>${safe(money(item.lineTotalMinor, order))}</span></div>`).join("");
      return `<article class="order-ticket" data-status="${safe(order.status)}">
        <header class="order-ticket-head"><div><small>${safe(order.tableName || "")}</small><h2>#${safe(order.orderNumber)}</h2></div><span class="order-status">${safe(t(labels[order.status] || order.status))}</span></header>
        <div class="order-ticket-items">${items}</div>
        ${order.notes ? `<p class="order-ticket-note">${safe(order.notes)}</p>` : ""}
        <span class="order-ticket-meta">${safe(time(order.submittedAt))} · ${safe(t(receiptLabel))}</span>
        ${receiptOperation ? `<button class="secondary-button" type="button" data-receipt-operation="${safe(receiptOperation)}" data-receipt-order="${safe(order.id)}">${safe(t(receiptOperation==='received'?'ثبت دریافت حضوری':'ثبت استرداد کامل'))}</button>` : ""}
        <footer class="order-ticket-footer"><strong>${safe(money(order.totalMinor, order))}</strong>${action ? `<button class="order-next" type="button" data-order-id="${safe(order.id)}" data-version="${safe(order.version)}" data-next="${safe(action[0])}">${safe(t(action[1]))}</button>` : ""}</footer>
      </article>`;
    }).join("");
    board.querySelectorAll(".order-next").forEach((button) => button.addEventListener("click", () => transition(button)));
    board.querySelectorAll("[data-receipt-operation]").forEach(button=>button.addEventListener("click",()=>{
      const order=orders.find(item=>item.id===button.dataset.receiptOrder);
      if(order)window.RomanoVpsReceipts?.openReceipt(order,button.dataset.receiptOperation,refresh,button);
    }));
  }

  async function refresh() {
    const version=++refreshVersion;
    if (!window.RomanoAPI?.enabled) {
      orderDataAvailable=false;orders=[];orderBaselineReady=false;receiptStates=null;render();return;
    }
    try {
      const [data,financial] = await Promise.all([
        window.RomanoAPI.orders(),window.RomanoAPI.receiptStates?.().catch(()=>null)
      ]);
      if(version!==refreshVersion)return;
      if(!window.RomanoAPI?.enabled)throw Error('Order session unavailable');
      const incoming=data?.orders;
      if(!window.AdminStage12Model.summarizeOrders(incoming))throw Error('Invalid order response');
      const previous=new Set(orders.map(item=>item.id));
      if(orderBaselineReady && incoming.some(item=>item.status==="submitted" && !previous.has(item.id)))alertNewOrder();
      orders=incoming;
      receiptStates=Array.isArray(financial?.receipts)?new Map():null;
      for(const row of financial?.receipts||[]){
        if(row.operation==='refunded'||!receiptStates.has(row.orderId))receiptStates.set(row.orderId,row.operation);
      }
      orderBaselineReady=true;
      orderDataAvailable=true;
      render();
    } catch (error) {
      if(version!==refreshVersion)return;
      orderDataAvailable=false;orders=[];orderBaselineReady=false;receiptStates=null;render();
    }
  }

  async function transition(button) {
    button.disabled = true;
    try {
      await window.RomanoAPI.transitionOrder(button.dataset.orderId, Number(button.dataset.version), button.dataset.next);
      await refresh();
    } catch (error) {
      button.disabled = false;
      window.alert(t("تغییر وضعیت انجام نشد."));
    }
  }

  async function loadBranches() {
    const version=++branchVersion;
    if (!window.RomanoAPI?.enabled) {branches=[];canManageTables=false;syncGateway();syncBranchManagement();return;}
    try {
      const data = await window.RomanoAPI.branches();
      if(version!==branchVersion)return;
      canManageTables=data?.canManageTables===true;
      branchLoadingError=false;
      const configured = Array.isArray(data?.branches) ? data.branches.filter(row=>row.active!==false) : [];
      branches = configured.length===1?configured:[];
      const select = document.querySelector("#gateway-branch");
      const selected=select.value;
      select.innerHTML = branches.map((branch) => `<option value="${safe(branch.id)}">${safe(branch.name)}</option>`).join("");
      if(branches.some(item=>item.id===selected)) select.value=selected;
      syncGateway();
      syncBranchManagement();
    } catch {
      if(version!==branchVersion)return;
      branches=[];canManageTables=false;branchLoadingError=true;syncGateway();syncBranchManagement();
    }
  }

  function syncDemoGateways(){
    const host=document.querySelector("#demo-payment-gateways");
    if(!host)return;
    const demo=typeof adminDemoMode!=="undefined"&&adminDemoMode&&!window.RomanoAPI?.enabled;
    host.hidden=!demo;
    if(demo){const selected=window.RamenCartCheckout.demoGateways();for(const input of host.querySelectorAll("input"))input.checked=selected.includes(input.value);}
  }
  function saveDemoGateways(){
    if(typeof adminDemoMode==="undefined"||!adminDemoMode||window.RomanoAPI?.enabled)return;
    const host=document.querySelector("#demo-payment-gateways"),status=document.querySelector("#demo-gateway-message");
    try{window.RamenCartCheckout.saveDemoGateways([...host.querySelectorAll("input:checked")].map(input=>input.value));status.textContent=t("تنظیمات درگاه با موفقیت ذخیره شد.");}
    catch{status.textContent=t("ذخیره تنظیمات ناموفق بود.");}
  }
  function syncGateway() {
    syncDemoGateways();
    const id = document.querySelector("#gateway-branch")?.value;
    const branch = branches.find((item) => item.id === id);
    const form=document.querySelector("#gateway-settings-form");
    const unsupported=branch?.onlinePaymentSupported===false;
    const enabled=Boolean(branch&&canManageTables&&window.RomanoAPI?.enabled&&!unsupported);
    if(form)for(const input of form.querySelectorAll("input,select,button"))input.disabled=!enabled;
    if(form)form.hidden=typeof adminDemoMode!=="undefined"&&adminDemoMode&&!window.RomanoAPI?.enabled;
    const message=document.querySelector("#gateway-message");
    if(message&&unsupported)message.textContent=localGatewayNotice[locale()]||localGatewayNotice.fa;
    else if(message&&Object.values(localGatewayNotice).includes(message.textContent))message.textContent="";
    if(!enabled){
      if(form){if(!unsupported)document.querySelector("#gateway-branch").replaceChildren();document.querySelector("#gateway-merchant-id").value="";document.querySelector("#gateway-active").checked=false;}
      return;
    }
    document.querySelector("#gateway-merchant-id").value = "";
    document.querySelector("#gateway-merchant-id").placeholder = branch.gateway?.merchantMasked || "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx";
    document.querySelector("#gateway-sandbox").checked = branch.gateway?.sandbox !== false;
    document.querySelector("#gateway-active").checked = branch.gateway?.active === true;
  }

  async function saveGateway(event) {
    event.preventDefault();
    const message = document.querySelector("#gateway-message");
    const branchId = document.querySelector("#gateway-branch").value;
    const merchantId = document.querySelector("#gateway-merchant-id").value.trim();
    if (!canManageTables || !window.RomanoAPI?.enabled || !branches.some(item=>item.id===branchId&&item.onlinePaymentSupported!==false)) return;
    if (document.querySelector("#gateway-provider").value!=="zarinpal") return;
    if (!merchantId) { message.textContent = t("برای تغییر تنظیمات، Merchant ID کامل را وارد کنید."); return; }
    try {
      await window.RomanoAPI.saveGateway(branchId, {
        provider:"zarinpal", merchantId,
        sandbox:document.querySelector("#gateway-sandbox").checked,
        active:document.querySelector("#gateway-active").checked,
      });
      message.textContent = t("تنظیمات درگاه با موفقیت ذخیره شد.");
      await loadBranches();
    } catch (error) { message.textContent = t("ذخیره تنظیمات ناموفق بود."); }
  }


  function opsMessage(key) {
    const el=document.querySelector("#ops-message");
    if(el) el.textContent=key ? t(key) : "";
  }

  function syncBranchManagement() {
    const select=document.querySelector("#ops-branch");
    if(!select) return;
    const selected=select.value;
    select.innerHTML=branches.map((branch) => `<option value="${safe(branch.id)}">${safe(branch.name)}</option>`).join("");
    if(branches.some((item)=>item.id===selected)) select.value=selected;
    const branch=window.RomanoAPI?.enabled?branches.find((item)=>item.id===select.value):null;
    select.disabled=!branch;
    const checkbox=document.querySelector("#ops-qr-enabled");
    checkbox.checked=branch?.qr_ordering_enabled===true;
    const qrMessage=document.querySelector("#ops-message");
    if(qrMessage&&branch?.qrConfigured===false)qrMessage.textContent=localQrNotice[locale()]||localQrNotice.fa;
    else if(qrMessage&&Object.values(localQrNotice).includes(qrMessage.textContent))qrMessage.textContent="";
    checkbox.disabled=!branch||!canManageTables || (branch.qrConfigured===false&&!branch.qr_ordering_enabled);
    document.querySelector("#ops-save-branch").disabled=checkbox.disabled;
    for(const input of document.querySelectorAll("#create-table-form input,#create-table-form button"))input.disabled=!branch||!canManageTables;
    document.querySelector("#create-table-form").hidden=!branch||!canManageTables;
    document.querySelector("#ops-ordering-form").hidden=!branch||!canManageTables;
    refreshTables();
  }

  function renderQrResult(parent, table, url) {
    document.querySelectorAll("#ops-tables .ops-qr-result").forEach(node => node.remove());
    if(typeof window.QRCode!=="function") throw new Error("QR_RENDERER_UNAVAILABLE");
    const container=document.createElement("div");
    container.className="ops-qr-result";
    const heading=document.createElement("h3");
    heading.textContent=`${t("QR میز")} · ${table.display_name}`;
    const note=document.createElement("p");
    note.textContent=t("برای دیدن منو و ثبت سفارش اسکن کنید.");
    const qr=document.createElement("div");
    qr.className="ops-qr-image";
    const input=document.createElement("input");
    input.type="url";input.dir="ltr";input.readOnly=true;input.value=url;
    input.setAttribute("aria-label",t("لینک سفارش میز"));
    const buttons=document.createElement("div");
    buttons.className="ops-qr-buttons";
    const copy=document.createElement("button");
    copy.type="button";copy.textContent=t("کپی لینک");
    copy.addEventListener("click",async()=>{
      try { await navigator.clipboard.writeText(url);opsMessage("لینک کپی شد."); }
      catch { input.focus();input.select();opsMessage("برای کپی، لینک را انتخاب کنید."); }
    });
    const print=document.createElement("button");
    print.type="button";print.textContent=t("چاپ QR");
    print.addEventListener("click",()=>window.print());
    buttons.append(copy,print);
    container.append(heading,note,qr,input,buttons);
    parent.append(container);
    try {
      new window.QRCode(qr,{
        text:url,width:240,height:240,
        colorDark:"#142B2A",colorLight:"#FFFFFF",
        correctLevel:window.QRCode.CorrectLevel.M
      });
    }catch(error){container.remove();throw error;}
  }

  async function refreshTables() {
    const select=document.querySelector("#ops-branch");
    const host=document.querySelector("#ops-tables");
    if(!host) return;
    const selected=select?.value || "";
    const version=++tableVersion;
    host.replaceChildren();
    if(!window.RomanoAPI?.enabled||!selected) {
      host.textContent=t(branchLoadingError?"بارگیری تنظیمات میزها انجام نشد.":window.RomanoAPI?.enabled?"رستوران عملیاتی هنوز پیکربندی نشده است.":"تنظیمات عملیاتی در نسخه مستقل در دسترس نیست.");
      return;
    }
    host.textContent=t("در حال بارگیری میزها…");
    try {
      const result=await window.RomanoAPI.tables(selected);
      if(version!==tableVersion || select.value!==selected) return;
      const tables=Array.isArray(result?.tables)?result.tables:[];
      if(!tables.length){host.textContent=t("میزی ثبت نشده است.");return;}
      const canPrint=branches.find(item=>item.id===selected)?.qrConfigured!==false;
      host.innerHTML=tables.map((table)=>`
        <div class="ops-table">
          <div class="ops-table-info"><strong>${safe(table.display_name)}</strong>
            <small> · ${safe(table.code)} · ${safe(t(table.active?"میز فعال":"میز غیرفعال"))}</small>
          </div>
          ${canManageTables?`<div class="ops-table-actions">
            <button type="button" data-table-qr="${safe(table.id)}" ${table.active&&canPrint?"":"disabled"}>${safe(t("دریافت لینک QR"))}</button>
            <button type="button" data-table-status="${safe(table.id)}" data-active="${table.active?"true":"false"}">${safe(t(table.active?"غیرفعال‌کردن میز":"فعال‌کردن میز"))}</button>
            <button type="button" data-table-rotate="${safe(table.id)}">${safe(t("باطل‌کردن QR قبلی"))}</button>
          </div>`:""}
        </div>`).join("");
      const byId=new Map(tables.map(table=>[table.id,table]));
      function invalidateRowQr(button){
        qrRequest++;
        const row=button.closest(".ops-table");
        row.setAttribute("aria-busy","true");
        row.querySelector(".ops-qr-result")?.remove();
        row.querySelectorAll("button").forEach(control=>control.disabled=true);
      }
      function unlockRow(button,id){
        if(!button.isConnected||version!==tableVersion)return;
        const row=button.closest(".ops-table");
        row.removeAttribute("aria-busy");
        row.querySelectorAll(".ops-table-actions button").forEach(control=>{
          control.disabled=Boolean(control.dataset.tableQr&&(!canPrint||!byId.get(id)?.active));
        });
      }
      host.querySelectorAll("[data-table-qr]").forEach(button=>button.addEventListener("click",async()=>{
        const request=++qrRequest;
        button.disabled=true;opsMessage("");
        try {
          const output=await window.RomanoAPI.tableQr(selected,button.dataset.tableQr);
          if(request!==qrRequest||version!==tableVersion||select.value!==selected||!button.isConnected)return;
          const table=byId.get(button.dataset.tableQr);
          if(!table||output?.qrVersion!==table.qr_version||typeof output.qrUrl!=="string")throw new Error("INVALID_QR_RESPONSE");
          const url=new URL(output.qrUrl);
          if(url.protocol!=="https:"||url.username||url.password||!url.searchParams.get("qr"))throw new Error("INVALID_QR_RESPONSE");
          renderQrResult(button.closest(".ops-table"),table,url.href);
        }catch{if(request===qrRequest&&version===tableVersion)opsMessage("ساخت QR انجام نشد.");}
        finally{if(!button.closest(".ops-table")?.hasAttribute("aria-busy"))button.disabled=false;}
      }));
      host.querySelectorAll("[data-table-status]").forEach(button=>button.addEventListener("click",async()=>{
        const active=button.dataset.active!=="true";
        if(!active && !window.confirm(t("غیرفعال‌کردن میز، سفارش‌گیری از این میز را متوقف می‌کند. ادامه می‌دهید؟"))) return;
        invalidateRowQr(button);
        button.disabled=true;opsMessage("");
        try{
          await window.RomanoAPI.setTableActive(selected,button.dataset.tableStatus,active);
          if(select.value===selected){await refreshTables();opsMessage("وضعیت میز ذخیره شد.");}
        }catch(error){opsMessage(error?.code==="LAST_ACTIVE_TABLE"?"ابتدا سفارش‌گیری QR را غیرفعال کنید.":"تغییر وضعیت میز انجام نشد.");}
        finally{unlockRow(button,button.dataset.tableStatus);}
      }));
      host.querySelectorAll("[data-table-rotate]").forEach(button=>button.addEventListener("click",async()=>{
        if(!window.confirm(t("QR قبلی و نشست‌های فعال این میز باطل می‌شوند. ادامه می‌دهید؟")))return;
        invalidateRowQr(button);
        button.disabled=true;opsMessage("");
        try{
          await window.RomanoAPI.rotateTableQr(selected,button.dataset.tableRotate);
          if(select.value===selected){await refreshTables();opsMessage("QR قبلی باطل شد. کد جدید را چاپ کنید.");}
        }catch{opsMessage("باطل‌کردن QR انجام نشد.");}
        finally{unlockRow(button,button.dataset.tableRotate);}
      }));
    } catch { if (version===tableVersion) host.textContent=t("عملیات انجام نشد."); }
  }

  async function addTable(event) {
    event.preventDefault();
    const form=event.currentTarget;
    const button=form.querySelector("button");
    const branchId=document.querySelector("#ops-branch")?.value;
    if(button.disabled||!canManageTables||!window.RomanoAPI?.enabled||!branches.some(item=>item.id===branchId))return;
    button.disabled=true;opsMessage("");
    try {
      const input=new FormData(form);
      await window.RomanoAPI.createTable(branchId,{
        code:String(input.get("tableCode")||"").trim(),
        name:String(input.get("tableName")||"").trim()
      });
      form.reset();await refreshTables();opsMessage("میز ایجاد شد.");
    }catch(error){opsMessage(error?.code==="TABLE_CODE_EXISTS"?"کد میز تکراری است.":"عملیات انجام نشد.");}
    finally{button.disabled=!canManageTables;}
  }

  async function saveOrderingStatus() {
    const branchId=document.querySelector("#ops-branch")?.value;
    const enabled=document.querySelector("#ops-qr-enabled")?.checked===true;
    const button=document.querySelector("#ops-save-branch");
    if(button.disabled||!canManageTables||!window.RomanoAPI?.enabled||!branches.some(item=>item.id===branchId))return;
    button.disabled=true;opsMessage("");
    try{
      await window.RomanoAPI.branchSettings(branchId,{qrOrderingEnabled:enabled});
      await loadBranches();opsMessage("وضعیت ذخیره شد.");
    }catch(error){opsMessage(error?.code==="QR_ORDERING_NOT_READY"?"برای سفارش QR، قیمت‌ها و دست‌کم یک میز فعال لازم است.":"عملیات انجام نشد.");}
    finally{button.disabled=!canManageTables;}
  }

  function init() {
    document.querySelector("#orders-refresh")?.addEventListener("click", () => refresh());
    document.querySelector("#orders-sound")?.addEventListener("click", toggleSound);
    updateSoundButton();
    document.querySelectorAll("[data-order-filter]").forEach((button) => button.addEventListener("click", () => {
      filter = button.dataset.orderFilter;
      document.querySelectorAll("[data-order-filter]").forEach((item) => {
        const selected = item === button;
        item.classList.toggle("is-active", selected);
        item.setAttribute("aria-pressed", String(selected));
      });
      render();
    }));
    document.addEventListener("romano:language-changed", () => { render(); syncBranchManagement(); updateSoundButton(); });
    document.addEventListener("romano:admin-page-changed", event => {
      if(event.detail?.page==="settings")loadBranches();
      if(event.detail?.page==="orders")refresh();
    });
    window.addEventListener('storage',event=>{
      if(!window.RomanoAPI.enabled&&(event.key===window.RomanoDemoMembers.key||event.key===null)&&document.querySelector('#page-orders.is-active'))render();
    });
    document.querySelector("#ops-branch")?.addEventListener("change", syncBranchManagement);
    document.querySelector("#create-table-form")?.addEventListener("submit", addTable);
    document.querySelector("#ops-save-branch")?.addEventListener("click", saveOrderingStatus);
    document.querySelector("#gateway-branch")?.addEventListener("change", syncGateway);
    document.querySelector("#gateway-settings-form")?.addEventListener("submit", saveGateway);
    document.querySelector("#save-demo-gateways")?.addEventListener("click",saveDemoGateways);
    window.setTimeout(() => {
      // The settings page may already have loaded tables (or be rendering a QR).
      if (!refreshVersion) refresh();
      if (!branchVersion) loadBranches();
    }, 900);
    timer = window.setInterval(() => { if (window.RomanoAPI.enabled && document.querySelector("#page-orders.is-active, #page-dashboard.is-active")) refresh(); }, 10_000);
    window.addEventListener("beforeunload", () => window.clearInterval(timer));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
