/* ============================================================
   LevelUp Finance · app.js (Tailwind Edition)
   Todas las clases CSS propias reemplazadas por Tailwind utilities.
   ============================================================ */
(() => {
  const API = './api';
  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
  const root = $('#root');
  const APP_TIMEZONE = 'America/Lima';
  const today = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: APP_TIMEZONE, year:'numeric', month:'2-digit', day:'2-digit'
    }).formatToParts(new Date());
    const get = (type) => parts.find(p => p.type === type)?.value || '';
    return `${get('year')}-${get('month')}-${get('day')}`;
  };
  const fmt = (n, sign=false) => {
    n = Number(n || 0);
    const p = n < 0 ? '-' : sign && n > 0 ? '+' : '';
    return p + 'S/ ' + Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const attrJson = (v) => esc(JSON.stringify(v));
  const parseLocal = (v) => { const [y,m,d] = String(v || today()).split('-').map(Number); return new Date(y, (m||1)-1, d||1); };
  const MOS = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
  const CHART_COLORS = ['#2F6BFF','#21A67A','#E24A5A','#F2A81D','#7C5CFF','#00A6A6','#C45A9A','#64748B'];
  const ml = (v) => { const d=parseLocal(v); return `${MOS[d.getMonth()]} ${d.getFullYear()}`; };
  const ym = (v) => { const d=parseLocal(v); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; };
  let state = { resetToken:null, mobileMenuOpen:false, user:null, csrf:'', page:'dashboard', dashboardTab:'overview', theme:localStorage.getItem('fp_theme')||'dark', sidebarCollapsed:localStorage.getItem('levelup_sidebar')==='1', txs:[], cats:[], recs:[], banks:[], creditCards:[], accounts:[], loading:false, filterType:'all', filterMonth:'all', filterCategory:'all', cardDebtFilter:'all', cardDebtStatusFilter:'all', recurrentKindFilter:'all', recurrentEntityFilter:'all', loanBankFilter:'all', loanStatusFilter:'all', search:'', recDateFrom:'', recDateTo:'' };
  document.documentElement.dataset.theme = state.theme;

  async function api(path, opts={}) {
    const headers = {'Content-Type':'application/json', ...(opts.headers||{})};
    if (state.csrf) headers['X-CSRF-Token'] = state.csrf;
    const res = await fetch(`${API}/${path}`, { credentials:'include', ...opts, headers });
    const type = res.headers.get('content-type') || '';
    const data = type.includes('application/json') ? await res.json() : await res.text();
    if (!res.ok || (data && data.ok === false)) throw new Error(data.message || 'Error de servidor');
    return data;
  }
  async function boot() {
    let verifyMsg = null; let verifyType = 'ok';
    const params = new URLSearchParams(window.location.search);
    const verifyToken = params.get('verify');
    const resetToken = params.get('reset');
    if(verifyToken){
      try {
        const res = await api('auth.php?action=verify', {method:'POST', body:JSON.stringify({token:verifyToken})});
        verifyMsg = res.message;
      } catch(e) { verifyMsg = e.message; verifyType = 'danger'; }
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if(resetToken){
      state.resetToken = resetToken;
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    try {
      const me = await api('auth.php?action=me', {method:'GET'});
      state.user = me.user || null;
      state.csrf = me.csrf || '';
      if (state.user) await loadAll();
    } catch(e) {
      renderError('No se pudo conectar con el servidor PHP. Revisa api/config.php y la base de datos.');
      return;
    }
    render();
    if(verifyMsg) setTimeout(()=>toast(verifyMsg, verifyType), 500);
  }
  async function loadAll() {
    if (!state.user) return;
    try {
      const [cats, txs, recs, banks, creditCards, accounts] = await Promise.all([
        api('categories.php'), api('transactions.php'), api('recurring.php'), api('banks.php'), api('credit_cards.php'), api('accounts.php?action=balances')
      ]);
      state.cats = cats.items || [];
      state.txs = (txs.items || []).map(x => ({...x, id:+x.id, monto:+x.monto, cuenta_id:x.cuenta_id?+x.cuenta_id:null, tarjeta_id:x.tarjeta_id?+x.tarjeta_id:null}));
      state.recs = (recs.items || []).map(x => ({...x, id:+x.id, banco_id:x.banco_id?+x.banco_id:null, tarjeta_id:x.tarjeta_id?+x.tarjeta_id:null, monto_total:+x.monto_total, cuota_mensual:+x.cuota_mensual, cuotas_total:+x.cuotas_total, cuotas_pagadas:+x.cuotas_pagadas}));
      state.banks = (banks.items || []).map(x => ({...x, id:+x.id}));
      state.creditCards = (creditCards.items || []).map(x => ({...x, id:+x.id, limite_credito:+(x.limite_credito||0), dia_pago:+(x.dia_pago||0)}));
      state.accounts = (accounts.items || []).map(x => ({...x, id:+x.id, saldo_inicial:+x.saldo_inicial, saldo_actual:+x.saldo_actual}));
    } catch(e) { toast(e.message, 'danger'); }
  }
  function setPage(p){ state.page=p; render(); }
  function catsBy(type){ return state.cats.filter(c=>c.tipo===type); }
  function iconFor(name){ return (state.cats.find(c=>c.nombre===name)||{}).icono || '📦'; }
  function accountNameById(id){ return (state.accounts.find(a=>+a.id===+id)||{}).nombre || (id ? 'Cuenta cerrada' : ''); }
  function bankNameById(id){ return (state.banks.find(b=>+b.id===+id)||{}).nombre || (id ? 'Banco eliminado' : ''); }
  function loanBankLabel(r){ return r.banco_nombre || bankNameById(r.banco_id) || ''; }
  function creditCardLabel(card){
    if(!card) return 'Tarjeta eliminada';
    const last = card.ultimos4 ? ` •••• ${card.ultimos4}` : '';
    const bank = card.banco_nombre ? ` · ${card.banco_nombre}` : '';
    return `${card.nombre}${last}${bank}`;
  }
  function creditCardById(id){ return state.creditCards.find(c=>+c.id===+id) || null; }
  function creditCardNameById(id){ return creditCardLabel(creditCardById(id)); }
  function nextMonthDate(base=today()){
    const d=parseLocal(base); d.setMonth(d.getMonth()+1);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }
  function paymentDayDate(cardId, base=today()){
    const card = creditCardById(cardId);
    const d=parseLocal(base); d.setMonth(d.getMonth()+1);
    const day = Math.min(Math.max(1, Number(card?.dia_pago || d.getDate() || 1)), 28);
    d.setDate(day);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }
  function ymdFromDate(d){ return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
  function addMonthsDate(base, months){ const d=parseLocal(base || today()); d.setMonth(d.getMonth()+Number(months||0)); return ymdFromDate(d); }
  function formatDateHuman(v){ if(!v) return '-'; const d=parseLocal(v); return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`; }
  function nextRecDueDate(r){
    if(!r) return '';
    const paid = Number(r.cuotas_pagadas || 0);
    const total = Number(r.cuotas_total || 0);
    if(paid >= total) return '';
    return addMonthsDate(r.fecha_inicio || today(), paid);
  }
  function nextMonthKey(){ return ym(nextMonthDate(today())); }
  function monthOffsetDate(offset=0){ const d = parseLocal(today()); d.setDate(1); d.setMonth(d.getMonth()+Number(offset||0)); return d; }
  function monthOffsetKey(offset=0){ return monthKey(monthOffsetDate(offset)); }
  function scheduledDebtForMonth(recs=state.recs, offset=0){
    const target = monthOffsetKey(offset);
    return recs.reduce((sum,r)=>{
      const paid = Number(r.cuotas_pagadas || 0), total = Number(r.cuotas_total || 0), cuota = Number(r.cuota_mensual || 0);
      if(!cuota || paid >= total) return sum;
      let subtotal = 0;
      for(let i=paid; i<total; i++){ const due = addMonthsDate(r.fecha_inicio || today(), i); if(monthKey(parseLocal(due)) === target) subtotal += cuota; }
      return sum + subtotal;
    },0);
  }
  function nextMonthPayment(recs=state.recs){
    const target = nextMonthKey();
    return recs.reduce((s,r)=>{ const due = nextRecDueDate(r); return due && ym(due) === target ? s + Number(r.cuota_mensual || 0) : s; },0);
  }
  function cardDebtItems(){ return state.recs.filter(r=>r.tipo === 'creditcard'); }
  function recBelongsToCard(r, cardId){ return String(r.tarjeta_id || '') === String(cardId || ''); }
  function manualCardDebtItems(){ return cardDebtItems().filter(r=>!r.tarjeta_id); }
  function cardDebtStatus(r){
    const paid = Number(r.cuotas_pagadas || 0) >= Number(r.cuotas_total || 0);
    if(paid) return 'paid';
    const due = nextRecDueDate(r);
    if(due && parseLocal(due) < parseLocal(today())) return 'overdue';
    if(due && ym(due) === nextMonthKey()) return 'next_month';
    return 'pending';
  }
  function cardDebtMatchesStatus(r){ const f = state.cardDebtStatusFilter || 'all'; return f === 'all' || cardDebtStatus(r) === f; }
  function cardDebtFilteredItems(){
    let arr = cardDebtItems();
    if(state.cardDebtFilter === 'manual') arr = arr.filter(r=>!r.tarjeta_id);
    else if(state.cardDebtFilter !== 'all') arr = arr.filter(r=>recBelongsToCard(r,state.cardDebtFilter));
    return filterByRecDate(arr.filter(cardDebtMatchesStatus));
  }
  function filteredTxs(){
    let arr = [...state.txs];
    if (state.filterType !== 'all') arr = arr.filter(t=>t.tipo===state.filterType);
    if (state.filterMonth !== 'all') arr = arr.filter(t=>ml(t.fecha)===state.filterMonth);
    if (state.filterCategory !== 'all') arr = arr.filter(t=>t.categoria===state.filterCategory);
    const q = state.search.trim().toLowerCase();
    if (q) arr = arr.filter(t => String(t.descripcion||'').toLowerCase().includes(q) || String(t.categoria||'').toLowerCase().includes(q));
    return arr.sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)) || b.id-a.id);
  }
  function stats(arr=state.txs){
    const initialBalances = state.accounts.reduce((sum, a) => sum + Number(a.saldo_inicial || 0), 0);
    const income = arr.filter(t=>t.tipo==='income' && t.categoria!=='Transferencia').reduce((s,t)=>s+t.monto,0) + initialBalances;
    const expense = arr.filter(t=>t.tipo==='expense' && t.categoria!=='Transferencia').reduce((s,t)=>s+t.monto,0);
    return {income, expense, balance:income-expense, rate:income>0?((income-expense)/income*100).toFixed(1):'0'};
  }
  function debt(recs=state.recs){ return recs.filter(r=>r.tipo!=='subscription').reduce((s,r)=>s+Math.max(0,r.cuotas_total-r.cuotas_pagadas)*r.cuota_mensual,0); }
  function pendingMonth(recs=state.recs){
    const cur = ym(today());
    return recs.reduce((s,r)=>{
      const st = parseLocal(r.fecha_inicio);
      for(let i=0;i<r.cuotas_total;i++){ const d = new Date(st); d.setMonth(d.getMonth()+i); if(ym(d)===cur && i>=r.cuotas_pagadas) return s+r.cuota_mensual; }
      return s;
    },0);
  }
  function activeMonthlyDebt(recs=state.recs){
    const currentMonthKey = ym(today());
    return recs.reduce((s,r)=>{
      const paid = Number(r.cuotas_pagadas||0), total = Number(r.cuotas_total||0);
      if(paid >= total) return s;
      let sum = 0;
      for(let i=paid; i<total; i++){
        const due = addMonthsDate(r.fecha_inicio || today(), i);
        if(ym(due) <= currentMonthKey) sum += Number(r.cuota_mensual||0);
        else break;
      }
      return s + sum;
    },0);
  }
  function projectedMonthly(recs=state.recs){ return recs.filter(r=>Number(r.cuotas_pagadas||0)<Number(r.cuotas_total||0)).reduce((s,r)=>s+Number(r.cuota_mensual||0),0); }
  function paidThisMonth(recs=state.recs){
    const curMonth = ym(today());
    return state.txs.reduce((sum, t) => {
      if(t.tipo === 'expense' && ym(t.fecha) === curMonth) {
        const desc = String(t.descripcion || '');
        const matched = recs.some(r => {
          const prefix = r.tipo === 'creditcard' ? 'Pago de tarjeta' : r.tipo === 'subscription' ? 'Pago de suscripción' : r.tipo === 'loan' ? 'Pago de préstamo' : 'Pago recurrente';
          return desc.startsWith(`${prefix}: ${r.nombre}`);
        });
        if(matched) return sum + Number(t.monto||0);
      }
      return sum;
    }, 0);
  }
  function activeRecs(recs=state.recs){ return recs.filter(r=>Number(r.cuotas_pagadas||0)<Number(r.cuotas_total||0)); }
  function loanRecs(){ return state.recs.filter(r=>r.tipo==='loan'); }
  function fixedPaymentRecs(){ return state.recs.filter(r=>r.tipo==='subscription'); }
  function cardRecs(){ return state.recs.filter(r=>r.tipo==='creditcard'); }
  function recurrentSummary(recs){ return { monthly:activeMonthlyDebt(recs), total:debt(recs), projected:projectedMonthly(recs), paid:paidThisMonth(recs), active:activeRecs(recs).length, count:recs.length }; }
  function months(){ return [...new Set(state.txs.map(t=>ml(t.fecha)))]; }
  function monthKey(d){ return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; }
  function monthLabelFromKey(k){ const [y,m] = String(k).split('-').map(Number); return `${MOS[(m||1)-1]} ${y||''}`.trim(); }
  function clampPct(n){ return Math.max(0, Math.min(100, Number(n || 0))); }

  /* === Render === */
  function renderError(msg){ root.innerHTML = `<div class="min-h-screen grid place-items-center p-6" style="background:var(--background)"><div class="w-full max-w-md p-8 rounded-2xl border" style="background:var(--card);border-color:var(--border)"><div class="w-16 h-16 rounded-2xl bg-white border grid place-items-center mx-auto mb-4" style="border-color:var(--border)">FP</div><h1 class="text-center text-2xl font-bold m-0">Error</h1><p class="text-center text-sm mt-2" style="color:var(--muted-foreground)">${esc(msg)}</p></div></div>`; }
  function toast(msg, type='ok'){
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id='toast'; el.style.cssText='position:fixed;right:18px;bottom:18px;z-index:100;max-width:360px'; document.body.appendChild(el); }
    const cls = type==='danger' ? 'bg-red-500/10 border-red-500/25 text-red-400' : 'bg-green-500/10 border-green-500/25 text-green-500';
    el.innerHTML = `<div class="px-3 py-2.5 rounded-xl text-sm border ${cls}">${esc(msg)}</div>`;
    setTimeout(()=>{ if(el) el.innerHTML=''; }, 3200);
  }
  function render(){
    document.documentElement.dataset.theme = state.theme;
    root.innerHTML = state.user ? appShell() : authShell();
    bind();
    if(state.user) setTimeout(renderChartJsDoughnuts, 0);
  }

  /* === Auth Shell === */
  function authShell(){
    if (state.resetToken) {
      return `<main class="min-h-screen grid place-items-center p-6" style="background:var(--background)">
        <section class="w-full max-w-md rounded-2xl p-8 border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
          <h1 class="text-center text-3xl font-bold m-0 tracking-tight">Nueva Contraseña</h1>
          <p class="text-center text-sm mt-1.5 mb-5" style="color:var(--muted-foreground)">Ingresa tu nueva contraseña para recuperar tu cuenta.</p>
          <form id="resetForm" class="grid gap-3">
            <div><label>Nueva contraseña</label><input name="password" type="password" minlength="8" required placeholder="Mínimo 8 caracteres"></div>
            <div id="resetMsg"></div>
            <button class="h-10 border-0 rounded-xl font-bold px-4 inline-flex items-center justify-center" style="background:var(--primary);color:var(--primary-foreground)" type="submit">Guardar contraseña</button>
            <button type="button" class="mt-2 text-sm bg-transparent border-0 hover:underline cursor-pointer" style="color:var(--muted-foreground)" onclick="location.reload()">Cancelar</button>
          </form>
        </section>
      </main>`;
    }

    return `<main class="min-h-screen grid place-items-center p-6" style="background:var(--background)">
      <section class="w-full max-w-md rounded-2xl p-8 border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
        <div class="w-16 h-16 rounded-2xl bg-white border grid place-items-center mx-auto mb-4 overflow-hidden p-2.5" style="border-color:var(--border)"><img src="./assets/levelup-logo.png" alt="LevelUp Finance" class="w-full h-full object-contain"></div>
        <h1 class="text-center text-3xl font-bold m-0 tracking-tight">LevelUp Finance</h1>
        <p class="text-center text-sm mt-1.5 mb-5" style="color:var(--muted-foreground)">Control financiero privado por usuario</p>
        <div id="tabsContainer" class="grid grid-cols-2 gap-1.5 p-1 rounded-xl mb-5" style="background:var(--muted)">
          <button id="tabLogin" class="active border-0 rounded-lg py-2.5 font-semibold text-sm" style="background:var(--card);color:var(--foreground);box-shadow:0 1px 2px rgba(15,23,42,.08)">Ingresar</button>
          <button id="tabRegister" class="border-0 rounded-lg py-2.5 font-semibold text-sm bg-transparent" style="color:var(--muted-foreground)">Crear cuenta</button>
        </div>
        <form id="authForm" class="grid gap-3">
          <div id="nameBox" class="hidden"><label>Nombre</label><input name="nombre" placeholder="Tu nombre"></div>
          <div><label>Correo</label><input name="email" type="email" required placeholder="correo@dominio.com"></div>
          <div id="passBox">
            <div class="flex justify-between items-end"><label>Contraseña</label><button type="button" id="forgotBtn" class="text-xs bg-transparent border-0 mb-1.5 hover:underline cursor-pointer" style="color:var(--blue)">¿Olvidaste tu contraseña?</button></div>
            <input name="password" type="password" minlength="8" required placeholder="Mínimo 8 caracteres">
          </div>
          <div id="authMsg"></div>
          <button class="h-10 border-0 rounded-xl font-bold px-4 inline-flex items-center justify-center" style="background:var(--primary);color:var(--primary-foreground)" type="submit">Ingresar</button>
          <button type="button" id="backToLoginBtn" class="hidden mt-2 text-sm bg-transparent border-0 hover:underline cursor-pointer" style="color:var(--muted-foreground)">Volver al inicio</button>
        </form>
      </section>
    </main>`;
  }

  /* === Icons === */
  function iconSvg(name){
    const attrs = 'width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
    const icons = {
      command:`<svg ${attrs}><path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0 0-6Z"/></svg>`,
      panel:`<svg ${attrs}><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/></svg>`,
      dashboard:`<svg ${attrs}><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>`,
      tasks:`<svg ${attrs}><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`,
      apps:`<svg ${attrs}><path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/></svg>`,
      landmark:`<svg ${attrs}><line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/></svg>`,
      shield:`<svg ${attrs}><path d="M20 13c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V5l8-3 8 3z"/><path d="m9 12 2 2 4-4"/></svg>`,
      bug:`<svg ${attrs}><path d="m8 2 1.88 1.88"/><path d="M14.12 3.88 16 2"/><path d="M9 7.13v-1a3 3 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6"/><path d="M12 20v-9"/><path d="M6.53 9C4.6 9 3 7.4 3 5.47"/><path d="M20.97 5.47C20.97 7.4 19.4 9 17.47 9"/><path d="M6 13H2"/><path d="M22 13h-4"/></svg>`,
      settings:`<svg ${attrs}><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.74v-.51a2 2 0 0 1 1-1.72l.15-.1a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>`,
      help:`<svg ${attrs}><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.82 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>`,
      credit:`<svg ${attrs}><rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/></svg>`,
      repeat:`<svg ${attrs}><path d="m17 2 4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
      users:`<svg ${attrs}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
      wallet:`<svg ${attrs}><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a8 8 0 0 1-5 2.16V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9"/><path d="M19 15V9h2v6z"/></svg>`,
      chevron:`<svg ${attrs}><path d="m9 18 6-6-6-6"/></svg>`
    };
    return icons[name] || icons.dashboard;
  }

  /* === App Shell === */
  function appShell(){
    const initials = String(state.user.nombre || 'U').trim().split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase();
    const collapsed = state.sidebarCollapsed && window.innerWidth > 900;
    return `<div class="min-h-screen" style="background:var(--background)">
      <div class="mobileBackdrop" id="mobileBackdrop" style="${state.mobileMenuOpen?'':'display:none'}"></div>
      <aside class="sidebar-mobile fixed left-0 top-0 bottom-0 h-screen flex flex-col border-r sidebar-transition ${state.mobileMenuOpen?'mobile-open':''}" style="z-index:1000;width:${collapsed?'78px':'250px'};min-width:${collapsed?'78px':'250px'};max-width:${collapsed?'78px':'250px'};background:var(--card);border-color:var(--border)">
        <button class="absolute -right-3.5 top-6 w-7 h-7 rounded-full border place-items-center cursor-pointer z-50 transition-all hover:scale-110 shadow-sm" id="collapseBtn" title="${collapsed?'Expandir menú':'Colapsar menú'}" style="${window.innerWidth > 900 ? 'display:grid;' : 'display:none;'} background:var(--card);border-color:var(--border);color:var(--muted-foreground)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="transform:${collapsed?'rotate(180deg)':'none'}"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <div class="h-[78px] px-4 pt-4 pb-3 flex items-start gap-2.5 shrink-0 ${collapsed?'justify-center px-0':''}">
          <button class="w-9 h-9 min-w-[36px] rounded-xl bg-white border grid place-items-center overflow-hidden p-1 cursor-pointer shrink-0" style="border-color:var(--line)" data-page="dashboard" type="button" title="Ir al inicio"><img src="./assets/levelup-logo.png" alt="LevelUp Finance" class="w-full h-full object-contain"></button>
          ${collapsed?'':`<div class="min-w-0 flex-1 pt-px"><b class="block text-sm leading-tight font-bold tracking-tight whitespace-nowrap overflow-hidden text-ellipsis" style="letter-spacing:-.04em">LevelUp Finance</b><span class="block mt-0.5 text-xs leading-tight whitespace-nowrap overflow-hidden text-ellipsis" style="color:var(--foreground)">Finanzas personales</span></div>`}
        </div>
        <nav class="flex-1 ${collapsed?'px-3 items-center gap-1.5':'px-3.5 pb-4'} flex flex-col overflow-y-auto overflow-x-hidden">
          ${collapsed?'':`<div class="mx-2.5 mt-3.5 mb-2 text-xs font-medium" style="color:var(--muted-foreground)">General</div>`}
          ${navBtn('dashboard','Dashboard','dashboard')}
          ${navBtn('accounts','Cuentas','wallet')}
          ${navBtn('transactions','Transacciones','tasks')}
          ${navBtn('recurring','Recurrentes','apps')}
          ${navBtn('loans','Deudas Bancarias','landmark')}
          ${navBtn('creditcard','Tarjeta','credit')}
          ${collapsed?'':`<div class="mx-2.5 mt-3.5 mb-2 text-xs font-medium" style="color:var(--muted-foreground)">Pages</div>`}
          ${navBtn('categories','Categorías','users')}
          ${navBtn('profile','Mi Perfil','shield')}
          ${navStatic('Errores','bug')}
          ${collapsed?'':`<div class="mx-2.5 mt-3.5 mb-2 text-xs font-medium" style="color:var(--muted-foreground)">Other</div>`}
          ${navBtn('settings','Ajustes','settings')}
          ${navStatic('Help Center','help')}
        </nav>
        ${collapsed?'':`<div class="h-16 px-3.5 border-t flex items-center gap-2 shrink-0" style="background:var(--card);border-color:var(--border)">
          <span class="w-8 h-8 rounded-full grid place-items-center font-extrabold text-xs shrink-0" style="background:var(--muted);color:var(--foreground)">${esc(initials)}</span>
          <div class="min-w-0 flex-1 leading-tight"><b class="block text-xs whitespace-nowrap overflow-hidden text-ellipsis">${esc(state.user.nombre)}</b><span class="block mt-0.5 text-[10px] whitespace-nowrap overflow-hidden text-ellipsis" style="color:var(--muted-foreground)">${esc(state.user.email)}</span></div>
          <button class="h-7 px-2 text-[10px] rounded-lg border font-bold" style="background:var(--card);color:var(--foreground);border-color:var(--border)" id="logoutBtn">Salir</button>
        </div>`}
      </aside>
      <section class="min-h-screen main-transition" style="margin-left:${collapsed?'78px':'250px'}">
        <header class="sticky top-0 z-40 px-5 flex items-center gap-4 overflow-hidden border-b topbar-mobile" style="background:var(--card);border-color:var(--border)">
          <button class="w-8 h-8 min-w-[34px] rounded-lg border hidden lg:grid place-items-center p-0" style="background:var(--card);color:var(--foreground);border-color:var(--border);box-shadow:0 2px 10px rgba(15,23,42,.05);grid-area:panel" id="collapseBtnTop" title="Abrir menú">${iconSvg('panel')}</button>
          <span class="w-px h-6 hidden lg:block" style="background:var(--border);grid-area:div"></span>
          <button class="mobileMenuIconBtn place-items-center w-10 h-10 min-w-[42px] rounded-xl border-0 p-0" style="border:1px solid var(--line);background:var(--card);color:var(--fg);grid-area:menu" id="collapseBtnMobileAlt" type="button" title="Abrir menú"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/></svg></button>
          <button class="mobileTopLogo place-items-center w-10 h-10 min-w-[42px] rounded-xl border-0 bg-transparent p-1" style="grid-area:logo" data-page="dashboard" type="button" title="Ir al inicio"><img src="./assets/levelup-logo.png" alt="LevelUp Finance" class="w-full h-full object-contain"></button>
          <div class="topTabs-area">
            <nav class="flex items-center gap-7 min-w-max" style="color:var(--muted-foreground)">
              <button class="border-0 bg-transparent text-base font-medium tracking-tight py-1.5 whitespace-nowrap ${state.page==='dashboard'?'font-semibold':''}" style="color:${state.page==='dashboard'?'var(--foreground)':'inherit'}" data-page="dashboard">Overview</button>
              <button class="border-0 bg-transparent text-base font-medium tracking-tight py-1.5 whitespace-nowrap ${state.page==='accounts'?'font-semibold':''}" style="color:${state.page==='accounts'?'var(--foreground)':'inherit'}" data-page="accounts">Cuentas</button>
              <button class="border-0 bg-transparent text-base font-medium tracking-tight py-1.5 whitespace-nowrap ${state.page==='transactions'?'font-semibold':''}" style="color:${state.page==='transactions'?'var(--foreground)':'inherit'}" data-page="transactions">Transacciones</button>
              <button class="border-0 bg-transparent text-base font-medium tracking-tight py-1.5 whitespace-nowrap ${state.page==='loans'?'font-semibold':''}" style="color:${state.page==='loans'?'var(--foreground)':'inherit'}" data-page="loans">Deudas Bancarias</button>
              <button class="border-0 bg-transparent text-base font-medium tracking-tight py-1.5 whitespace-nowrap ${state.page==='creditcard'?'font-semibold':''}" style="color:${state.page==='creditcard'?'var(--foreground)':'inherit'}" data-page="creditcard">Tarjetas</button>
              <button class="border-0 bg-transparent text-base font-medium tracking-tight py-1.5 whitespace-nowrap ${state.page==='recurring'?'font-semibold':''}" style="color:${state.page==='recurring'?'var(--foreground)':'inherit'}" data-page="recurring">Fijos</button>
            </nav>
          </div>
          <div class="flex-1 hidden lg:block"></div>
          <div class="search-area w-full lg:w-auto">
            <div class="h-10 lg:h-8 w-full lg:min-w-[190px] lg:max-w-[250px] border rounded-lg flex items-center gap-2 px-2.5 text-xs" style="border-color:var(--border);background:var(--card);color:var(--muted-foreground)"><span>⌕</span><input class="min-w-0 h-auto border-0 bg-transparent p-0 shadow-none focus:shadow-none" placeholder="Search" aria-label="Buscar"><span class="ml-auto border rounded px-1.5 py-0.5 text-[10px] whitespace-nowrap" style="border-color:var(--border);background:var(--muted);color:var(--muted-foreground)">⌘ K</span></div>
          </div>
          <div class="actions-area">
            <div class="flex items-center gap-2 min-w-max">
              <button class="w-8 h-8 rounded-full border grid place-items-center transition-all hover:-translate-y-px min-w-[34px]" style="background:var(--card);border-color:var(--border);color:var(--foreground)" id="themeBtn" type="button" title="Cambiar tema">${state.theme==='dark'?'☾':'☼'}</button>
              <button class="w-8 h-8 rounded-full border grid place-items-center transition-all hover:-translate-y-px min-w-[34px]" style="background:var(--card);border-color:var(--border);color:var(--foreground)" id="reloadData" type="button" title="Recargar">↻</button>
              <button class="w-8 h-8 rounded-full border grid place-items-center min-w-[34px]" style="background:var(--card);border-color:var(--border);color:var(--foreground)" type="button" title="Notificaciones">♧</button>
              <div class="h-8 hidden lg:flex items-center gap-2 font-bold max-w-[260px] overflow-hidden text-sm"><span class="w-8 h-8 rounded-full grid place-items-center font-extrabold text-xs" style="background:var(--muted);color:var(--foreground)">${esc(initials)}</span><span class="whitespace-nowrap overflow-hidden text-ellipsis">${esc(state.user.nombre)}</span></div>
              <button class="hidden h-8 px-3 text-sm rounded-lg border font-bold items-center justify-center" style="background:var(--card);color:var(--foreground);border-color:var(--border)" id="logoutBtn2">Salir</button>
            </div>
          </div>
        </header>
        <main class="w-full max-w-[1500px] px-9 pt-10 pb-14 overflow-hidden">${pageContent()}</main>
      </section>
    </div>`;
  }

  function navBtn(id,label,icon){
    const collapsed = state.sidebarCollapsed && window.innerWidth > 900;
    if(collapsed){
      return `<button class="w-11 h-11 rounded-xl border-0 grid place-items-center transition-colors ${state.page===id?'':'bg-transparent'}" style="${state.page===id?'background:var(--accent);color:var(--accent-foreground)':'color:var(--foreground)'}" data-page="${id}" type="button" title="${label}"><span class="w-5 h-5 grid place-items-center">${iconSvg(icon)}</span></button>`;
    }
    return `<button class="w-full h-9 min-h-[36px] px-2.5 border-0 rounded-lg flex items-center justify-start gap-2 text-left mb-0.5 transition-colors ${state.page===id?'font-semibold':'font-normal'}" style="background:${state.page===id?'var(--accent)':'transparent'};color:${state.page===id?'var(--accent-foreground)':'var(--foreground)'}" data-page="${id}" type="button"><span class="w-4 h-4 min-w-[17px] grid place-items-center">${iconSvg(icon)}</span><span class="flex-1 text-[13px] leading-none whitespace-nowrap overflow-hidden text-ellipsis">${label}</span></button>`;
  }
  function navStatic(label,icon){
    const collapsed = state.sidebarCollapsed && window.innerWidth > 900;
    if(collapsed) return `<button class="w-11 h-11 rounded-xl border-0 grid place-items-center bg-transparent" style="color:var(--foreground)" type="button" title="${label}"><span class="w-5 h-5 grid place-items-center">${iconSvg(icon)}</span></button>`;
    return `<button class="w-full h-9 min-h-[36px] px-2.5 border-0 rounded-lg bg-transparent flex items-center justify-start gap-2 text-left mb-0.5" style="color:var(--foreground)" type="button"><span class="w-4 h-4 min-w-[17px] grid place-items-center">${iconSvg(icon)}</span><span class="flex-1 text-[13px] leading-none font-normal whitespace-nowrap overflow-hidden text-ellipsis">${label}</span><span class="w-4 h-4 ml-auto grid place-items-center">${iconSvg('chevron')}</span></button>`;
  }

  function pageContent(){
    if(state.page==='accounts') return accountsPage();
    if(state.page==='transactions') return transactionsPage();
    if(state.page==='recurring') return recurringPage(false);
    if(state.page==='creditcard') return recurringPage(true);
    if(state.page==='loans') return loansPage();
    if(state.page==='categories') return categoriesPage();
    if(state.page==='settings') return settingsPage();
    if(state.page==='profile') return profilePage();
    return dashboardPage();
  }

  /* === Card component === */
  function card(label,value,sub,className=''){
    const isFeatured = className.includes('balanceFeatured');
    return `<div class="p-6 rounded-2xl border min-w-0 ${isFeatured?'balanceFeatured':''}" style="${isFeatured?'':'background:var(--card);border-color:var(--border);box-shadow:var(--shadow)'}"><div class="cardTitle text-sm font-bold mb-3" style="${isFeatured?'':'color:var(--foreground)'}">${label}</div><div class="big font-mono text-3xl font-black tracking-tighter">${value}</div><div class="sub text-sm mt-1.5" style="${isFeatured?'':'color:var(--muted-foreground)'}">${sub||''}</div>${isFeatured?'<span class="balanceHint relative z-[1] inline-flex mt-3.5 px-2.5 py-1.5 rounded-full bg-white/15 text-xs font-bold text-white">Saldo actual disponible</span>':''}</div>`;
  }

  /* === Chart functions === */
  function monthlySummary(limit=6){
    const end = parseLocal(today()); end.setDate(1);
    const rows = [];
    for(let i=limit-1;i>=0;i--){
      const d = new Date(end); d.setMonth(d.getMonth()-i);
      const key = monthKey(d);
      rows.push({key, label:`${MOS[d.getMonth()]}`, full:monthLabelFromKey(key), income:0, expense:0});
    }
    const map = Object.fromEntries(rows.map(r=>[r.key,r]));
    state.txs.forEach(t=>{
      if(t.categoria === 'Transferencia') return;
      const d = parseLocal(t.fecha); d.setDate(1); const k = monthKey(d);
      if(map[k] && (t.tipo==='income' || t.tipo==='expense')) map[k][t.tipo] += Number(t.monto || 0);
    });
    return rows;
  }

  function monthlyBarChart(){
    const rows = monthlySummary(12);
    const max = Math.max(1, ...rows.flatMap(r=>[Number(r.income||0), Number(r.expense||0)]));
    const W=900,H=390,L=62,R=26,T=36,B=72;
    const PW=W-L-R, PH=H-T-B, groupW=PW/rows.length, barW=Math.min(22, groupW/4.2);
    const ticks = [0,.25,.5,.75,1];
    const grid = ticks.map(p=>{
      const y = T + PH - PH*p; const val = max*p;
      return `<line x1="${L}" y1="${y}" x2="${W-R}" y2="${y}" stroke="var(--line)" stroke-width="1"/><text x="${L-12}" y="${y+4}" text-anchor="end" class="axisText">${Math.round(val)}</text>`;
    }).join('');
    const bars = rows.map((r,i)=>{
      const income = Number(r.income||0), expense = Number(r.expense||0), net = income-expense;
      const cx = L + i*groupW + groupW/2;
      const hI = (income/max)*PH, hE = (expense/max)*PH;
      const yI = T + PH - hI, yE = T + PH - hE;
      return `<g class="monthlySvgGroup" style="--delay:${i*55}ms">
        <rect class="animatedSvgBar" x="${cx-barW-4}" y="${yI}" width="${barW}" height="${Math.max(2,hI)}" rx="7" fill="#21A67A"><title>${r.full} | Ingresos: ${fmt(income)}</title></rect>
        <rect class="animatedSvgBar" x="${cx+4}" y="${yE}" width="${barW}" height="${Math.max(2,hE)}" rx="7" fill="#E24A5A"><title>${r.full} | Gastos: ${fmt(expense)}</title></rect>
        <text x="${cx}" y="${H-38}" text-anchor="middle" class="axisText">${r.label}</text>
        <text x="${cx}" y="${H-18}" text-anchor="middle" class="axisText ${net>=0?'netPositive':'netNegative'}" style="font-size:10px;font-weight:800">${net!==0?fmt(net).replace('S/ ',''):''}</text>
      </g>`;
    }).join('');
    return `<div class="p-6 rounded-2xl border min-h-[410px]" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
      <div class="flex justify-between items-start gap-3 mb-4">
        <div><div class="text-lg font-bold mb-1">Ingresos vs gastos mensuales</div><div class="text-sm" style="color:var(--muted-foreground)">Barras agrupadas por mes con saldo neto debajo.</div></div>
        <div class="flex gap-3 flex-wrap text-xs" style="color:var(--muted-foreground)">
          <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full inline-block" style="background:#21A67A"></span>Ingresos</span>
          <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full inline-block" style="background:#E24A5A"></span>Gastos</span>
          <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full inline-block" style="background:#2563eb"></span>Saldo neto</span>
        </div>
      </div>
      <svg class="upgradedSvgChart svgChart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Ingresos y gastos mensuales">${grid}${bars}</svg>
    </div>`;
  }

  function expenseDonutChart(){
    const expenseTxs = state.txs.filter(t=>t.tipo==='expense' && t.categoria !== 'Transferencia');
    if(!expenseTxs.length) return `<div class="p-6 rounded-2xl border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)"><div class="text-sm font-bold mb-3">Distribución mensual de gastos</div><div class="text-center py-10" style="color:var(--muted-foreground)">Aún no hay gastos para graficar</div></div>`;
    const monthTotals = {};
    expenseTxs.forEach(t=>{ const d=parseLocal(t.fecha); d.setDate(1); const k=monthKey(d); monthTotals[k]=(monthTotals[k]||0)+Number(t.monto||0); });
    let selectedKey = monthKey(parseLocal(today()));
    if(!monthTotals[selectedKey]) selectedKey = Object.keys(monthTotals).sort().reverse()[0];
    const byCat = {};
    expenseTxs.forEach(t=>{ const d=parseLocal(t.fecha); d.setDate(1); const k=monthKey(d); if(k===selectedKey) byCat[t.categoria]=(byCat[t.categoria]||0)+Number(t.monto||0); });
    let parts = Object.entries(byCat).sort((a,b)=>b[1]-a[1]);
    if(!parts.length) return `<div class="p-6 rounded-2xl border" style="background:var(--card);border-color:var(--border)"><div class="text-sm font-bold mb-3">Distribución mensual de gastos</div><div class="text-center py-10" style="color:var(--muted-foreground)">Sin gastos en el mes seleccionado</div></div>`;
    if(parts.length>7){ const top = parts.slice(0,6); const other = parts.slice(6).reduce((s,x)=>s+x[1],0); parts = [...top, ['Otros', other]]; }
    const total = parts.reduce((s,x)=>s+x[1],0);
    const labels = parts.map(x=>x[0]), values = parts.map(x=>Number(x[1]||0));
    const colors = labels.map((_,i)=>CHART_COLORS[i%CHART_COLORS.length]);
    const payload = {labels, values, colors, center:fmt(total), subtitle:'gasto mensual'};
    return `<div class="p-6 rounded-2xl border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
      <div class="flex justify-between items-start gap-3 mb-4">
        <div><div class="text-lg font-bold mb-1">Distribución mensual de gastos</div><div class="text-sm" style="color:var(--muted-foreground)">${esc(monthLabelFromKey(selectedKey))} · total gastado ${fmt(total)}</div></div>
      </div>
      <div class="flex gap-6 items-start flex-wrap lg:flex-nowrap">
        <div class="chartJsCanvasBox"><canvas data-chartjs-doughnut="${attrJson(payload)}" aria-label="Distribución mensual de gastos" role="img"></canvas></div>
        <div class="flex-1 min-w-0 grid gap-1">
          ${parts.map(([name,value],i)=>{
            const pct = total ? Number(value||0)/total*100 : 0;
            return `<div class="chartJsLegendRow" style="--c:${colors[i]};--delay:${i*65}ms" title="${esc(name)} · ${fmt(value)} · ${pct.toFixed(1)}%">
              <div class="legendLabel"><i></i><span>${iconFor(name)} ${esc(name)}</span></div>
              <div class="legendBar"><em style="width:${Math.max(3,pct)}%"></em></div>
              <b class="font-mono">${fmt(value)}</b>
              <small>${pct.toFixed(1)}%</small>
            </div>`;
          }).join('')}
        </div>
      </div>
    </div>`;
  }

  function debtTypeChart(){
    const rows = [
      {key:'loan', label:'Préstamos / bancos', icon:'🏦', value:debt(state.recs.filter(r=>r.tipo==='loan')), monthly:activeMonthlyDebt(state.recs.filter(r=>r.tipo==='loan')), color:'#2F6BFF'},
      {key:'subscription', label:'Pagos fijos', icon:'📌', value:debt(state.recs.filter(r=>r.tipo==='subscription')), monthly:activeMonthlyDebt(state.recs.filter(r=>r.tipo==='subscription')), color:'#F2A81D'},
      {key:'creditcard', label:'Tarjetas', icon:'💳', value:debt(state.recs.filter(r=>r.tipo==='creditcard')), monthly:activeMonthlyDebt(state.recs.filter(r=>r.tipo==='creditcard')), color:'#7C5CFF'}
    ].filter(r=>Number(r.value||0)>0 || Number(r.monthly||0)>0);
    const total = rows.reduce((s,r)=>s+Number(r.value||0),0);
    if(!rows.length || !total) return `<div class="p-6 rounded-2xl border" style="background:var(--card);border-color:var(--border)"><div class="text-sm font-bold mb-3">Distribución de deuda</div><div class="text-center py-6" style="color:var(--muted-foreground)">Sin deuda pendiente</div></div>`;
    const labels=rows.map(r=>r.label), values=rows.map(r=>Number(r.value||0)), colors=rows.map(r=>r.color);
    const payload = {labels, values, colors, center:fmt(total), subtitle:'deuda total'};
    return `<div class="p-6 rounded-2xl border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
      <div class="flex justify-between items-start gap-3 mb-4"><div><div class="text-lg font-bold mb-1">Distribución de deuda</div><div class="text-sm" style="color:var(--muted-foreground)">Préstamos, pagos fijos y tarjetas.</div></div></div>
      <div class="flex gap-6 items-start flex-wrap lg:flex-nowrap">
        <div class="chartJsCanvasBox"><canvas data-chartjs-doughnut="${attrJson(payload)}" aria-label="Distribución de deuda" role="img"></canvas></div>
        <div class="flex-1 min-w-0 grid gap-1">
          ${rows.map((r,i)=>{
            const pct = total ? Number(r.value||0)/total*100 : 0;
            return `<div class="chartJsLegendRow" style="--c:${r.color};--delay:${i*70}ms" title="${esc(r.label)} · Total ${fmt(r.value)} · Mensual ${fmt(r.monthly)}">
              <div class="legendLabel"><i></i><span>${r.icon} ${esc(r.label)}</span></div>
              <div class="legendBar"><em style="width:${Math.max(3,pct)}%"></em></div>
              <b class="font-mono">${fmt(r.value)}</b>
              <small>${pct.toFixed(1)}%</small>
            </div>`;
          }).join('')}
        </div>
      </div>
    </div>`;
  }

  function netLineSvg(rows){
    const W=640,H=240,L=48,R=22,T=26,B=42;
    const values = rows.map(r=>Number(r.income||0)-Number(r.expense||0));
    const maxAbs = Math.max(1,...values.map(v=>Math.abs(v)));
    const mid = T+(H-T-B)/2, PH = H-T-B;
    const step = (W-L-R)/Math.max(1,rows.length-1);
    const pts = rows.map((r,i)=>{ const v = values[i]; return [L+i*step, mid-(v/maxAbs)*(PH/2), v, r]; });
    const line = pts.map(p=>`${p[0]},${p[1]}`).join(' ');
    return `<svg class="netLineSvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Saldo neto mensual">
      <line x1="${L}" y1="${mid}" x2="${W-R}" y2="${mid}" stroke="var(--line)" stroke-width="1.4" stroke-dasharray="5 5"/>
      <polyline class="netLinePath" points="${line}" fill="none" stroke="#2563eb" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${pts.map(([x,y,v,r])=>`<circle class="netDot ${v>=0?'positive':'negative'}" cx="${x}" cy="${y}" r="4"><title>${r.full} | Saldo: ${fmt(v)}</title></circle>`).join('')}
      ${pts.map(([x,,,,r])=>`<text x="${x}" y="${H-16}" text-anchor="middle" class="axisText">${r?.label||''}</text>`).join('')}
    </svg>`;
  }

  function topExpensesModern(){
    const byCat={};
    state.txs.filter(t=>t.tipo==='expense' && t.categoria !== 'Transferencia').forEach(t=>byCat[t.categoria]=(byCat[t.categoria]||0)+Number(t.monto||0));
    const rows = Object.entries(byCat).sort((a,b)=>b[1]-a[1]).slice(0,6);
    const max = Math.max(1,...rows.map(r=>r[1]));
    return `<div class="p-5 rounded-2xl border" style="background:var(--card);border-color:var(--border);box-shadow:0 10px 34px rgba(15,23,42,.04)">
      <div class="flex justify-between items-start gap-3 mb-4"><div><div class="text-sm font-bold mb-1">Top gastos</div><div class="text-sm" style="color:var(--muted-foreground)">Categorías con mayor salida de dinero.</div></div></div>
      <div class="grid gap-3">
        ${rows.length?rows.map(([name,value],i)=>`<div class="topExpenseRow" style="--delay:${i*70}ms">
          <div class="flex justify-between gap-3 text-sm font-extrabold mb-1.5"><span>${iconFor(name)} ${esc(name)}</span><b class="font-mono">${fmt(value)}</b></div>
          <div class="topExpenseBar"><i style="--w:${Math.max(4,value/max*100)}%;background:${CHART_COLORS[i%CHART_COLORS.length]}"></i></div>
        </div>`).join(''):'<div class="text-center py-6" style="color:var(--muted-foreground)">Sin gastos registrados</div>'}
      </div>
    </div>`;
  }

  /* === Visual Analysis Panel === */
  function animatedIndicatorsPanel(){
    const s = stats();
    const rows = monthlySummary(12);
    const activeMonthly = activeMonthlyDebt();
    const net = s.balance;
    const maxMain = Math.max(1,s.income,s.expense,debt());
    const ratioExpense = s.income>0 ? s.expense/s.income*100 : 0;
    const ratioDebtMonthly = debt()>0 ? activeMonthly/debt()*100 : 0;
    return `<section class="my-4 p-5 rounded-2xl border" style="background:var(--card);border-color:var(--line);box-shadow:var(--shadow)">
      <div class="flex justify-between gap-4 items-start mb-4">
        <div><h2 class="text-xl font-bold tracking-tight m-0">Análisis financiero visual</h2><p class="text-sm mt-1.5 m-0" style="color:var(--muted-foreground)">Indicadores clave con lectura rápida, barras proporcionales y distribución clara.</p></div>
        <div class="flex gap-3 flex-wrap text-xs font-bold" style="color:var(--muted-foreground)">
          <span class="inline-flex items-center gap-1.5"><i class="w-2 h-2 rounded-full inline-block" style="background:#21A67A"></i>Ingresos</span>
          <span class="inline-flex items-center gap-1.5"><i class="w-2 h-2 rounded-full inline-block" style="background:#E24A5A"></i>Gastos</span>
          <span class="inline-flex items-center gap-1.5"><i class="w-2 h-2 rounded-full inline-block" style="background:var(--blue)"></i>Deuda</span>
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 mb-3.5">
        <article class="p-4 rounded-2xl border transition-all hover:-translate-y-0.5" style="border-color:var(--line);background:var(--card)"><span class="block text-xs font-extrabold mb-2.5" style="color:var(--muted-foreground)">Ingresos acumulados</span><b class="block font-mono text-2xl font-black tracking-tight" style="color:#21A67A">${fmt(s.income)}</b><div class="metricProgress metricProgress-income"><i style="--w:${clampPct(s.income/maxMain*100)}%"></i></div><small class="block text-xs font-bold mt-2" style="color:var(--muted-foreground)">Total registrado</small></article>
        <article class="p-4 rounded-2xl border transition-all hover:-translate-y-0.5" style="border-color:var(--line);background:var(--card)"><span class="block text-xs font-extrabold mb-2.5" style="color:var(--muted-foreground)">Gastos acumulados</span><b class="block font-mono text-2xl font-black tracking-tight" style="color:#E24A5A">${fmt(s.expense)}</b><div class="metricProgress metricProgress-expense"><i style="--w:${clampPct(s.expense/maxMain*100)}%"></i></div><small class="block text-xs font-bold mt-2" style="color:var(--muted-foreground)">${ratioExpense.toFixed(1)}% de tus ingresos</small></article>
        <article class="p-4 rounded-2xl border transition-all hover:-translate-y-0.5" style="border-color:var(--line);background:var(--card)"><span class="block text-xs font-extrabold mb-2.5" style="color:var(--muted-foreground)">Saldo neto</span><b class="block font-mono text-2xl font-black tracking-tight" style="color:${net>=0?'#21A67A':'#E24A5A'}">${fmt(net)}</b><div class="metricProgress metricProgress-${net>=0?'positive':'negative'}"><i style="--w:${clampPct(Math.abs(net)/Math.max(1,s.income)*100)}%"></i></div><small class="block text-xs font-bold mt-2" style="color:var(--muted-foreground)">${net>=0?'Resultado positivo':'Resultado negativo'}</small></article>
        <article class="p-4 rounded-2xl border transition-all hover:-translate-y-0.5" style="border-color:var(--line);background:var(--card)"><span class="block text-xs font-extrabold mb-2.5" style="color:var(--muted-foreground)">Deuda mensual activa</span><b class="block font-mono text-2xl font-black tracking-tight" style="color:var(--blue)">${fmt(activeMonthly)}</b><div class="metricProgress metricProgress-debt"><i style="--w:${clampPct(ratioDebtMonthly)}%"></i></div><small class="block text-xs font-bold mt-2" style="color:var(--muted-foreground)">${fmt(debt())} deuda total</small></article>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-3.5">
        <div class="p-5 rounded-2xl border" style="background:var(--card);border-color:var(--line);box-shadow:0 10px 34px rgba(15,23,42,.04)">
          <div class="flex justify-between items-start gap-3 mb-4"><div><div class="text-sm font-bold mb-1">Saldo neto mensual</div><div class="text-sm" style="color:var(--muted-foreground)">Evolución del resultado: ingresos menos gastos.</div></div></div>
          ${netLineSvg(rows)}
        </div>
        ${topExpensesModern()}
      </div>
    </section>`;
  }

  /* === Debt Panel === */
  function recurrentDebtPanel(){
    const loans = recurrentSummary(loanRecs()), fixed = recurrentSummary(fixedPaymentRecs()), cards = recurrentSummary(cardRecs());
    const debtCard = (icon, title, sub, m1l, m1v, m2l, m2v, m3l, m3v, m4l, m4v) =>
      `<article class="p-4 rounded-2xl border flex flex-col justify-between transition-all hover:-translate-y-px" style="border-color:var(--line);background:var(--card)">
        <div class="flex items-center gap-3 mb-4"><span class="w-10 h-10 rounded-xl grid place-items-center text-xl shrink-0" style="background:var(--card2)">${icon}</span><div><h3 class="m-0 text-base">${title}</h3><p class="m-0 mt-1 text-xs" style="color:var(--muted-foreground)">${sub}</p></div></div>
        <div class="grid grid-cols-2 gap-2.5 mb-2.5">
          <div class="p-3 rounded-xl" style="background:var(--card2)"><span class="block text-[10px] uppercase tracking-wider font-semibold mb-1" style="color:var(--muted-foreground)">${m1l}</span><b class="block font-mono text-sm lg:text-base truncate">${m1v}</b></div>
          <div class="p-3 rounded-xl" style="background:var(--card2)"><span class="block text-[10px] uppercase tracking-wider font-semibold mb-1" style="color:var(--muted-foreground)">${m2l}</span><b class="block font-mono text-sm lg:text-base truncate">${m2v}</b></div>
        </div>
        <div class="grid grid-cols-2 gap-2.5">
          <div class="p-3 rounded-xl" style="background:var(--card2)"><span class="block text-[10px] uppercase tracking-wider font-semibold mb-1" style="color:var(--muted-foreground)">${m3l}</span><b class="block font-mono text-sm lg:text-base text-green-500 truncate">${m3v}</b></div>
          <div class="p-3 rounded-xl" style="background:var(--card2)"><span class="block text-[10px] uppercase tracking-wider font-semibold mb-1" style="color:var(--muted-foreground)">${m4l}</span><b class="block font-mono text-sm lg:text-base text-red-400 truncate">${m4v}</b></div>
        </div>
      </article>`;
    return `<section class="my-4 p-5 rounded-2xl border" style="background:var(--card);border-color:var(--line);box-shadow:var(--shadow)">
      <div class="flex justify-between items-center gap-4 mb-4"><div><h2 class="text-xl font-bold tracking-tight m-0">Deudas y pagos recurrentes</h2><p class="text-sm mt-1.5 m-0" style="color:var(--muted-foreground)">Separado por préstamos bancarios, pagos fijos mensuales y tarjetas.</p></div><button class="h-10 px-4 rounded-xl border font-bold text-sm" style="background:var(--card);color:var(--foreground);border-color:var(--border)" data-page="recurring">Ver recurrentes</button></div>
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        ${debtCard('🏦','Préstamos / bancos','Deuda recurrente bancaria','Deuda total',fmt(loans.total),'Total mensual',fmt(loans.projected),'Pagado del mes',fmt(loans.paid),'Pendiente mes',fmt(loans.monthly))}
        ${debtCard('📌','Pagos fijos mensuales','Suscripciones y cuotas fijas','Deuda total',fmt(fixed.total),'Total mensual',fmt(fixed.projected),'Pagado del mes',fmt(fixed.paid),'Pendiente mes',fmt(fixed.monthly))}
        ${debtCard('💳','Tarjetas','Compras o pagos con tarjeta','Deuda total',fmt(cards.total),'Total mensual',fmt(cards.projected),'Pagado del mes',fmt(cards.paid),'Pendiente mes',fmt(cards.monthly))}
      </div>
    </section>`;
  }

  /* === Dashboard === */
  function dashboardPage(){
    const s = stats();
    const currentBalance = state.accounts.length ? state.accounts.reduce((sum,a)=>sum+Number(a.saldo_actual||0), 0) : s.balance;
    const last = [...state.txs].sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha))).slice(0,6);
    const recent = last.length ? last.map(t=>{
      const initials = String(t.categoria || 'TX').split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase();
      return `<div class="flex items-center gap-3.5 py-4 border-b last:border-0" style="border-color:var(--border)">
        <div class="w-10 h-10 rounded-full grid place-items-center font-extrabold shrink-0" style="background:var(--muted);color:var(--foreground)">${esc(initials)}</div>
        <div class="flex-1"><b>${esc(t.descripcion||t.categoria)}</b><div class="text-xs mt-0.5" style="color:var(--muted-foreground)">${esc(t.categoria)} · ${esc(t.fecha)}</div></div>
        <b class="font-mono ${t.categoria==='Transferencia'?'text-amber-500':(t.tipo==='income'?'text-green-500':'text-red-400')}">${t.categoria==='Transferencia'?'⇄ ':(t.tipo==='income'?'+':'-')}${fmt(t.monto)}</b>
      </div>`;
    }).join('') : '<div class="text-center py-10" style="color:var(--muted-foreground)">Sin movimientos recientes</div>';

    return `<div class="flex items-center gap-4 mb-5">
        <h1 class="text-3xl font-bold tracking-tight m-0">Dashboard</h1>
        <a class="ml-auto h-10 px-4 rounded-xl font-bold text-sm inline-flex items-center justify-center" style="background:var(--primary);color:var(--primary-foreground)" href="./api/export.php" target="_blank">Download</a>
      </div>
      <div class="inline-flex items-center gap-0.5 p-1 rounded-xl mb-9 max-w-full overflow-x-auto" style="background:var(--muted)">
        <button type="button" data-dash-tab="overview" class="border-0 text-base font-medium px-3 py-2 rounded-xl whitespace-nowrap ${state.dashboardTab==='overview'?'font-semibold':''}" style="${state.dashboardTab==='overview'?'background:var(--card);color:var(--foreground);box-shadow:0 1px 2px rgba(15,23,42,.08)':'background:transparent;color:var(--muted-foreground)'}">Overview</button>
        <button type="button" data-dash-tab="analytics" class="border-0 text-base font-medium px-3 py-2 rounded-xl whitespace-nowrap ${state.dashboardTab==='analytics'?'font-semibold':''}" style="${state.dashboardTab==='analytics'?'background:var(--card);color:var(--foreground);box-shadow:0 1px 2px rgba(15,23,42,.08)':'background:transparent;color:var(--muted-foreground)'}">Analítica</button>
        <button type="button" data-dash-tab="reports" class="border-0 text-base font-medium px-3 py-2 rounded-xl whitespace-nowrap ${state.dashboardTab==='reports'?'font-semibold':''}" style="${state.dashboardTab==='reports'?'background:var(--card);color:var(--foreground);box-shadow:0 1px 2px rgba(15,23,42,.08)':'background:transparent;color:var(--muted-foreground)'}">Reportes</button>
      </div>
      ${state.dashboardTab==='analytics' ? analyticsPageContent() : state.dashboardTab==='reports' ? reportsPageContent() : `
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-4 cards-responsive">
          ${card('Saldo actual',fmt(currentBalance),`${s.rate}% tasa de ahorro`,'balanceFeatured')}
          ${card('Ingresos',fmt(s.income),'Total registrado')}
          ${card('Gastos',fmt(s.expense),'Total registrado')}
          ${card('Deuda total recurrente',fmt(debt()),`${fmt(activeMonthlyDebt())} deuda mensual activa`)}
        </div>
        ${animatedIndicatorsPanel()}
        ${recurrentDebtPanel()}
        <div class="grid grid-cols-1 lg:grid-cols-[1.25fr_0.75fr] gap-4 mb-4 grid-responsive">
          ${monthlyBarChart()}
          <div class="p-6 rounded-2xl border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
            <div class="text-sm font-bold mb-3">Transacciones recientes</div>
            ${recent}
          </div>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-[1.25fr_0.75fr] gap-4 grid-responsive">
          ${expenseDonutChart()}
          ${debtTypeChart()}
        </div>
      `}`;
  }

  /* Stubs for analytics/reports - similar structure */
  function analyticsPageContent(){
    const s = stats();
    const currentBalance = state.accounts.length ? state.accounts.reduce((sum,a)=>sum+Number(a.saldo_actual||0), 0) : s.balance;
    return `<div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-4 cards-responsive">
      ${card('Saldo actual',fmt(currentBalance),`${s.rate}% tasa de ahorro`,'balanceFeatured')}
      ${card('Deuda pendiente',fmt(debt()),`${fmt(activeMonthlyDebt())} deuda mensual activa`)}
    </div>
    ${animatedIndicatorsPanel()}
    ${recurrentDebtPanel()}
    <div class="grid grid-cols-1 lg:grid-cols-[1.25fr_0.75fr] gap-4 mb-4 grid-responsive">${monthlyBarChart()}<div class="p-6 rounded-2xl border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)"><div class="text-sm font-bold mb-3">Indicadores clave</div><div class="text-center py-6" style="color:var(--muted-foreground)">Sin datos suficientes</div></div></div>
    <div class="grid grid-cols-1 lg:grid-cols-[1.25fr_0.75fr] gap-4 grid-responsive">${expenseDonutChart()}${debtTypeChart()}</div>`;
  }
  function monthlyRowsForReports(limit=12){ return monthlySummary(limit).map(r => ({...r, balance: Number(r.income||0)-Number(r.expense||0), savingRate: Number(r.income||0)>0?((Number(r.income||0)-Number(r.expense||0))/Number(r.income||0)*100):0 })); }
  function reportsPageContent(){
    const s = stats();
    const currentBalance = state.accounts.length ? state.accounts.reduce((sum,a)=>sum+Number(a.saldo_actual||0), 0) : s.balance;
    const rows = monthlyRowsForReports(12).filter(r => r.income || r.expense);
    const byCat = {}; state.txs.filter(t=>t.tipo==='expense' && t.categoria !== 'Transferencia').forEach(t=>byCat[t.categoria]=(byCat[t.categoria]||0)+Number(t.monto||0));
    const topCat = Object.entries(byCat).sort((a,b)=>b[1]-a[1])[0];
    return `<div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-4 cards-responsive">
        ${card('Saldo actual',fmt(currentBalance),'Disponible en tus cuentas','balanceFeatured')}
        ${card('Total ingresos',fmt(s.income),'Acumulado histórico')}
        ${card('Total gastos',fmt(s.expense),'Acumulado histórico')}
        ${card('Resultado neto',fmt(s.balance),s.balance>=0?'Superávit':'Déficit')}
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4 grid-responsive">
        <div class="p-5 rounded-2xl border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)"><h3 class="m-0 mb-2.5 text-lg">Resumen ejecutivo</h3><p class="m-0 text-sm leading-relaxed" style="color:var(--muted-foreground)">El saldo actual en tus cuentas es <b>${fmt(currentBalance)}</b>. La tasa de ahorro registrada es <b>${s.rate}%</b>.</p></div>
        <div class="p-5 rounded-2xl border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)"><h3 class="m-0 mb-2.5 text-lg">Categoría crítica</h3><p class="m-0 text-sm leading-relaxed" style="color:var(--muted-foreground)">${topCat ? `La categoría con mayor gasto es <b>${esc(topCat[0])}</b>, con un acumulado de <b>${fmt(topCat[1])}</b>.` : 'Sin datos suficientes.'}</p></div>
        <div class="p-5 rounded-2xl border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)"><h3 class="m-0 mb-2.5 text-lg">Deuda</h3><p class="m-0 text-sm leading-relaxed" style="color:var(--muted-foreground)">La deuda total es <b>${fmt(debt())}</b>. Deuda mensual activa <b>${fmt(activeMonthlyDebt())}</b>.</p></div>
      </div>
      <div class="rounded-2xl border overflow-hidden" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
        <div class="grid gap-2.5 p-4 text-xs font-bold border-b" style="grid-template-columns:1fr 1fr 1fr 1fr;color:var(--muted-foreground);background:var(--muted);border-color:var(--border)"><span>Mes</span><span>Ingresos</span><span>Gastos</span><span>Balance</span></div>
        ${rows.length?rows.map(r=>`<div class="grid gap-2.5 p-4 text-sm border-b last:border-0" style="grid-template-columns:1fr 1fr 1fr 1fr;border-color:var(--border)"><span>${esc(r.full)}</span><span class="font-mono text-green-500">${fmt(r.income)}</span><span class="font-mono text-red-400">${fmt(r.expense)}</span><span class="font-mono">${fmt(r.balance)}</span></div>`).join(''):'<div class="text-center py-10" style="color:var(--muted-foreground)">Sin datos suficientes</div>'}
      </div>`;
  }

  /* === Accounts Page === */
  function accountsPage() {
    let cardsHtml = '';
    const totalGlobal = state.accounts.reduce((s, a) => s + Number(a.saldo_actual || 0), 0);

    state.accounts.forEach(a => {
      const color = a.color || '#21A67A';
      const n = (a.nombre||'').toLowerCase();
      let accIcon = '💳';
      if (n.includes('efectivo') || n.includes('cash') || n.includes('billete')) accIcon = '💵';
      else if (n.includes('banco') || n.includes('bcp') || n.includes('bbva') || n.includes('interbank') || n.includes('scotia') || n.includes('caja')) accIcon = '🏦';
      cardsHtml += '<div class="flex flex-col gap-2">';
      cardsHtml +=   '<div class="relative w-full aspect-[1.58] rounded-xl p-4 text-white shadow-md flex flex-col justify-between overflow-hidden transition-transform hover:-translate-y-1 cursor-default" style="background: linear-gradient(135deg, ' + color + ' 0%, rgba(0,0,0,0.6) 160%)">';
      cardsHtml +=     '<div class="absolute inset-0 bg-gradient-to-tr from-white/10 to-transparent pointer-events-none"></div>';
      cardsHtml +=     '<div class="flex justify-between items-start relative z-10">';
      cardsHtml +=       '<div class="text-xs font-bold tracking-widest uppercase opacity-90 truncate pr-2">CUENTA</div>';
      cardsHtml +=       '<div class="text-2xl opacity-90 drop-shadow-sm">' + accIcon + '</div>';
      cardsHtml +=     '</div>';
      cardsHtml +=     '<div class="text-xl sm:text-2xl font-bold tracking-tight opacity-95 relative z-10 truncate mt-2">' + esc(a.nombre) + '</div>';
      cardsHtml +=     '<div class="flex justify-between items-end w-full relative z-10 mt-auto pt-2">';
      cardsHtml +=       '<div class="flex flex-col min-w-0 flex-1 pr-2"><span class="text-[8px] uppercase tracking-widest opacity-70 font-semibold mb-0.5">Saldo actual</span><span class="whitespace-nowrap text-lg sm:text-xl font-mono font-bold tracking-tight">' + fmt(a.saldo_actual) + '</span></div>';
      cardsHtml +=     '</div>';
      cardsHtml +=   '</div>';
      cardsHtml +=   '<div class="flex gap-1.5 px-0.5">';
      cardsHtml +=     '<button class="flex-1 h-8 px-2 text-[11px] rounded-lg border font-bold transition-all hover:bg-black/5 dark:hover:bg-white/5" style="border-color:var(--border);background:var(--card);color:var(--foreground)" data-edit-account="' + a.id + '">Editar</button>';
      cardsHtml +=     '<button class="w-8 h-8 rounded-lg border grid place-items-center transition-all hover:bg-red-500/10 text-red-500" style="border-color:rgba(239,68,68,.25);background:rgba(239,68,68,.1)" data-del-account="' + a.id + '" title="Eliminar"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>';
      cardsHtml +=   '</div>';
      cardsHtml += '</div>';
    });

    const gridHtml = state.accounts.length ? '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-6 cards-responsive">' + cardsHtml + '</div>' : '<div class="p-6 rounded-2xl border text-center mb-6" style="background:var(--card);border-color:var(--border);color:var(--muted-foreground)">No tienes cuentas registradas. Crea una para controlar tus saldos.</div>';

    return '<div class="flex justify-between items-center gap-3 mb-5 flex-wrap"><h1 class="text-3xl font-bold tracking-tight m-0">Cuentas y Saldos</h1><div class="flex gap-2"><button class="h-10 px-4 rounded-xl border font-bold text-sm" style="background:var(--card);color:var(--foreground);border-color:var(--border)" data-open="transfer">⇄ Transferir</button><button class="h-10 px-4 rounded-xl font-bold text-sm" style="background:var(--primary);color:var(--primary-foreground)" data-open="account">+ Nueva cuenta</button></div></div>' +
      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6 cards-responsive">' +
          card('Saldo Total Global',fmt(totalGlobal),'Suma de todas tus cuentas') +
          card('Cuentas activas',String(state.accounts.length),'Bancos, billeteras, efectivo') +
      '</div>' + gridHtml;
  }

  /* === Transactions Page === */
  function transactionsPage(){
    const arr = filteredTxs();
    const sumInc = arr.filter(t=>t.tipo==='income' && t.categoria!=='Transferencia').reduce((s,t)=>s+t.monto,0);
    const sumExp = arr.filter(t=>t.tipo==='expense' && t.categoria!=='Transferencia').reduce((s,t)=>s+t.monto,0);
    const mo = months();
    
    const typeOptions = [ { value: 'all', label: 'Todos' }, { value: 'income', label: 'Ingresos' }, { value: 'expense', label: 'Gastos' } ];
    const typeButtons = typeOptions.map(opt => `<button class="${state.filterType===opt.value?'bg-blue-600 text-white shadow-sm':'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'} border-none px-3 rounded-lg w-full text-sm font-semibold transition-all whitespace-nowrap" style="${state.filterType===opt.value?'':'color:var(--foreground)'}" data-tx-filter-type="${opt.value}">${opt.label}</button>`).join('');

    const monthOptions = ['all', ...mo];
    const monthButtons = monthOptions.map(m => `<button class="${state.filterMonth===m?'bg-blue-600 text-white shadow-sm':'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'} border-none px-3 rounded-lg text-sm font-semibold transition-all whitespace-nowrap" style="${state.filterMonth===m?'':'color:var(--foreground)'}" data-tx-filter-month="${m}">${m==='all'?'Todos':m}</button>`).join('');

    const catSelectOptions = `<option value="all" ${state.filterCategory==='all'?'selected':''}>Todas las categorías</option>${[...new Set(state.txs.map(t=>t.categoria))].sort().map(c=>`<option value="${esc(c)}" ${state.filterCategory===c?'selected':''}>${esc(c)}</option>`).join('')}`;

    return `<div class="flex justify-between items-center gap-3 mb-5 flex-wrap">
        <h1 class="text-3xl font-bold tracking-tight m-0">Transacciones</h1>
        <div class="flex gap-2"><button class="h-10 px-4 rounded-xl border font-bold text-sm" style="background:var(--card);color:var(--foreground);border-color:var(--border)" data-open="transfer">⇄ Transferir</button><button class="h-10 px-4 rounded-xl font-bold text-sm inline-flex items-center justify-center" style="background:var(--primary);color:var(--primary-foreground)" data-open="tx">+ Nueva</button></div>
      </div>
      <div class="p-5 rounded-2xl border mb-5" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div class="w-full min-w-0">
            <label>Buscar</label>
            <input id="search" placeholder="Descripción..." value="${esc(state.search)}">
          </div>
          <div class="w-full min-w-0">
            <label>Tipo</label>
            <div class="flex flex-auto justify-evenly border rounded-xl w-full p-1 gap-1 overflow-x-auto" style="border-color:var(--border);background:var(--card2);height:42px">${typeButtons}</div>
          </div>
          <div class="w-full min-w-0">
            <label>Mes</label>
            <div class="flex flex-auto justify-start border rounded-xl w-full p-1 gap-1 overflow-x-auto" style="border-color:var(--border);background:var(--card2);height:42px">${monthButtons}</div>
          </div>
          <div class="w-full min-w-0">
            <label>Categoría</label>
            <select id="filterCategory" class="w-full border rounded-xl px-3 outline-none" style="border-color:var(--border);background:var(--card2);height:42px;color:var(--foreground)">${catSelectOptions}</select>
          </div>
        </div>
      </div>
      <div class="overflow-x-auto rounded-xl border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
        <table class="w-full table-auto">
          <thead>
            <tr class="text-xs uppercase tracking-wider" style="background:var(--muted);color:var(--muted-foreground)">
              <th class="py-3 px-4 text-left font-bold">Descripción</th>
              <th class="py-3 px-4 text-left font-bold">Categoría</th>
              <th class="py-3 px-4 text-left font-bold">Origen / Método</th>
              <th class="py-3 px-4 text-left font-bold">Monto</th>
              <th class="py-3 px-4 text-left font-bold">Fecha</th>
              <th class="py-3 px-4 text-center font-bold">Acciones</th>
            </tr>
          </thead>
          <tbody class="text-sm" style="color:var(--foreground)">
            ${arr.length ? arr.map(t=>`
              <tr class="border-b hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors" style="border-color:var(--border)">
                <td class="py-3 px-4 text-left">
                  <div class="font-semibold text-sm">${esc(t.descripcion||t.categoria)}</div>
                </td>
                <td class="py-3 px-4 text-left">
                  <div class="text-sm flex items-center gap-1.5"><span class="text-base">${iconFor(t.categoria)}</span> <span class="truncate max-w-[120px]">${esc(t.categoria)}</span></div>
                </td>
                <td class="py-3 px-4 text-left">
                  ${t.categoria === 'Transferencia' ? `<span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider" style="color:var(--amber);background:rgba(245, 158, 11, 0.1);">⇄ Transferencia</span>` : (t.cuenta_id ? `<span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider" style="color:var(--blue);background:rgba(47, 107, 255, 0.1);">🏦 ${esc(accountNameById(t.cuenta_id))}</span>` : (t.tarjeta_id ? `<span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider" style="color:var(--violet);background:rgba(139, 92, 246, 0.1);">💳 ${esc(creditCardNameById(t.tarjeta_id))}</span>` : `<span class="text-xs" style="color:var(--muted-foreground)">-</span>`))}
                </td>
                <td class="py-3 px-4 text-left font-mono text-sm font-semibold ${t.tipo==='income'?'text-green-500':'text-red-400'}">${t.tipo==='income'?'+':'-'}${fmt(t.monto)}</td>
                <td class="py-3 px-4 text-left text-sm">${formatDateHuman(t.fecha)}</td>
                <td class="py-3 px-4 text-center">
                  <div class="flex items-center justify-center gap-1">
                    ${t.categoria !== 'Transferencia' ? `<button class="w-7 h-7 rounded-lg border grid place-items-center transition-colors hover:bg-blue-50 hover:text-blue-600 hover:border-blue-300" style="border-color:var(--border);color:var(--foreground)" data-edit-tx="${t.id}" title="Editar"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg></button>` : ''}
                    <button class="w-7 h-7 rounded-lg border grid place-items-center transition-colors hover:bg-red-50 hover:text-red-500 hover:border-red-300" style="border-color:var(--border);color:var(--foreground)" data-del-tx="${t.id}" title="Eliminar"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
                  </div>
                </td>
              </tr>
            `).join('') : `<tr><td colspan="5" class="py-10 text-center text-sm" style="color:var(--muted-foreground)">Sin transacciones</td></tr>`}
          </tbody>
        </table>
        ${arr.length ? `<div class="flex justify-between items-center px-4 py-3 border-t text-sm flex-wrap gap-2" style="border-color:var(--border);color:var(--muted-foreground)">
          <span>Mostrando ${arr.length} transacciones</span>
          <div class="flex gap-4 font-mono font-bold"><span class="text-green-500" title="Ingresos Filtrados">In: ${fmt(sumInc)}</span><span class="text-red-400" title="Gastos Filtrados">Out: ${fmt(sumExp)}</span></div>
        </div>` : ''}
      </div>`;
  }

  /* === Credit cards panel === */
  function creditCardsPanel(){
    let cardsHtml = '';
    state.creditCards.forEach(c => {
      const color = c.color || '#2F6BFF';
      const banco = esc(c.banco_nombre || 'Banco');
      const ultimos4 = esc(c.ultimos4 || 'XXXX');
      const nombre = esc(c.nombre);
      const diaPago = c.dia_pago;
      const limite = fmt(c.limite_credito);

      cardsHtml += '<div class="flex flex-col gap-2">';
      cardsHtml +=   '<div class="relative w-full aspect-[1.58] rounded-xl p-4 text-white shadow-md flex flex-col justify-between overflow-hidden transition-transform hover:-translate-y-1 cursor-default" style="background: linear-gradient(135deg, ' + color + ' 0%, rgba(0,0,0,0.7) 160%)">';
      cardsHtml +=     '<div class="absolute inset-0 bg-gradient-to-tr from-white/10 to-transparent pointer-events-none"></div>';
      cardsHtml +=     '<div class="flex justify-between items-start relative z-10">';
      cardsHtml +=       '<div class="text-xs font-bold tracking-widest uppercase opacity-90 truncate pr-2">' + banco + '</div>';
      cardsHtml +=       '<div class="text-xs font-black italic tracking-wider opacity-80">CREDIT</div>';
      cardsHtml +=     '</div>';
      cardsHtml +=     '<div class="w-8 h-5 rounded bg-gradient-to-br from-yellow-200 to-yellow-500 opacity-90 shadow-sm relative z-10"></div>';
      cardsHtml +=     '<div class="text-lg sm:text-xl font-bold tracking-[0.12em] opacity-90 relative z-10" style="font-family: monospace;">**** **** **** ' + ultimos4 + '</div>';
      cardsHtml +=     '<div class="flex justify-between items-end w-full relative z-10 mt-1">';
      cardsHtml +=       '<div class="flex flex-col min-w-0 flex-1 pr-2"><span class="text-[8px] uppercase tracking-widest opacity-70 font-semibold mb-0.5">Titular</span><span class="whitespace-nowrap text-xs font-semibold tracking-widest truncate uppercase">' + nombre + '</span></div>';
      cardsHtml +=       '<div class="flex gap-3 shrink-0 text-right">';
      cardsHtml +=         '<div class="flex flex-col"><span class="text-[8px] uppercase tracking-widest opacity-70 font-semibold mb-0.5">Día</span><span class="whitespace-nowrap text-xs font-semibold tracking-widest">' + diaPago + '</span></div>';
      cardsHtml +=         '<div class="flex flex-col"><span class="text-[8px] uppercase tracking-widest opacity-70 font-semibold mb-0.5">Límite</span><span class="whitespace-nowrap text-xs font-semibold tracking-widest">' + limite + '</span></div>';
      cardsHtml +=       '</div>';
      cardsHtml +=     '</div>';
      cardsHtml +=   '</div>';
      cardsHtml +=   '<div class="flex gap-1.5 px-0.5">';
      cardsHtml +=     '<button class="flex-1 h-8 px-2 text-[11px] rounded-lg border font-bold transition-all hover:bg-black/5 dark:hover:bg-white/5" style="border-color:var(--border);background:var(--card);color:var(--foreground)" data-edit-credit-card="' + c.id + '">Editar</button>';
      cardsHtml +=     '<button class="w-8 h-8 rounded-lg border grid place-items-center transition-all hover:bg-red-500/10 text-red-500" style="border-color:rgba(239,68,68,.25);background:rgba(239,68,68,.1)" data-del-credit-card="' + c.id + '" title="Eliminar"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>';
      cardsHtml +=   '</div>';
      cardsHtml += '</div>';
    });
    return '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-6 cards-responsive">' + cardsHtml + '</div>';
  }
  function cardDebtSummaryPanel(){ return ''; }
  function cardDebtFilterPanel(arr){
    const cardFilterButtons = [];
    cardFilterButtons.push(`<button class="${state.cardDebtFilter==='all'?'bg-blue-600 text-white shadow-sm':'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'} border-none px-3 rounded-lg text-sm font-semibold transition-all whitespace-nowrap" style="${state.cardDebtFilter==='all'?'':'color:var(--foreground)'}" data-card-debt-filter="all">Todas</button>`);
    state.creditCards.forEach(c => {
      cardFilterButtons.push(`<button class="${String(state.cardDebtFilter)===String(c.id)?'bg-blue-600 text-white shadow-sm':'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'} border-none px-3 rounded-lg text-sm font-semibold transition-all whitespace-nowrap" style="${String(state.cardDebtFilter)===String(c.id)?'':'color:var(--foreground)'}" data-card-debt-filter="${c.id}">${esc(c.nombre)}</button>`);
    });
    if (manualCardDebtItems().length) {
      cardFilterButtons.push(`<button class="${state.cardDebtFilter==='manual'?'bg-blue-600 text-white shadow-sm':'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'} border-none px-3 rounded-lg text-sm font-semibold transition-all whitespace-nowrap" style="${state.cardDebtFilter==='manual'?'':'color:var(--foreground)'}" data-card-debt-filter="manual">Sin asignar</button>`);
    }

    const statusOptions = [ { value: 'all', label: 'Todos' }, { value: 'pending', label: 'Pendiente' }, { value: 'next_month', label: 'Próx. mes' }, { value: 'overdue', label: 'Vencido' }, { value: 'paid', label: 'Pagado' } ];
    const statusFilterButtons = statusOptions.map(opt => `<button class="${state.cardDebtStatusFilter===opt.value?'bg-blue-600 text-white shadow-sm':'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'} border-none px-2 rounded-lg w-full text-sm font-semibold transition-all" style="${state.cardDebtStatusFilter===opt.value?'':'color:var(--foreground)'}" data-card-debt-status-filter="${opt.value}">${esc(opt.label)}</button>`).join('');

    return `<div class="p-5 rounded-2xl border mb-4" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
        <div class="w-full min-w-0">
            <label>Tarjeta asociada</label>
            <div class="flex flex-auto justify-start border rounded-xl w-full p-1 gap-1 overflow-x-auto" style="border-color:var(--border);background:var(--card2);height:42px">
                ${cardFilterButtons.join('')}
            </div>
        </div>
        <div class="w-full min-w-0">
            <label>Estado</label>
            <div class="flex flex-auto justify-evenly border rounded-xl w-full p-1 gap-1" style="border-color:var(--border);background:var(--card2);height:42px">
                ${statusFilterButtons}
            </div>
        </div>
      </div>
    </div>`;
  }
  function cardDebtThreeMonthPanel(arr){ return ''; }

  /* === Recurring page === */
  function recurrentFilterPanel(arr){
    return `<div class="p-5 rounded-2xl border mb-4" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
        <div class="w-full min-w-0">
            <label>Filtrar por tipo</label>
            <div class="flex flex-auto justify-evenly border rounded-xl w-full p-1 gap-1" style="border-color:var(--border);background:var(--card2);height:42px">
                <button class="${state.recurrentKindFilter==='all'?'bg-blue-600 text-white shadow-sm':'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'} border-none px-2 rounded-lg w-full text-sm font-semibold transition-all" style="${state.recurrentKindFilter==='all'?'':'color:var(--foreground)'}" data-rec-kind="all">
                    Todos
                </button>
                <button class="${state.recurrentKindFilter==='creditcard'?'bg-blue-600 text-white shadow-sm':'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'} border-none px-2 rounded-lg w-full text-sm font-semibold transition-all" style="${state.recurrentKindFilter==='creditcard'?'':'color:var(--foreground)'}" data-rec-kind="creditcard">
                    Tarjetas
                </button>
                <button class="${state.recurrentKindFilter==='loan'?'bg-blue-600 text-white shadow-sm':'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'} border-none px-2 rounded-lg w-full text-sm font-semibold transition-all" style="${state.recurrentKindFilter==='loan'?'':'color:var(--foreground)'}" data-rec-kind="loan">
                    Bancos
                </button>
                <button class="${state.recurrentKindFilter==='subscription'?'bg-blue-600 text-white shadow-sm':'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'} border-none px-2 rounded-lg w-full text-sm font-semibold transition-all" style="${state.recurrentKindFilter==='subscription'?'':'color:var(--foreground)'}" data-rec-kind="subscription">
                    Fijos
                </button>
            </div>
        </div>
        <div class="w-full min-w-0">
            <label>Detalle</label>
            <select id="recurrentEntityFilter">${recurrentDetailOptions(state.recurrentKindFilter || 'all')}</select>
        </div>
      </div>
    </div>`;
  }
  function recurrentDetailOptions(kind){
    const isAll = state.recurrentEntityFilter === 'all' || !state.recurrentEntityFilter ? 'selected' : '';
    const isPaid = state.recurrentEntityFilter === 'paid' ? 'selected' : '';
    const isOverdue = state.recurrentEntityFilter === 'overdue' ? 'selected' : '';
    const extras = `<option value="paid" ${isPaid}>Pagados del mes / Al día</option><option value="overdue" ${isOverdue}>Pendientes / Vencidos del mes</option>`;
    
    if(kind==='creditcard'){ const opts=[`<option value="all" ${isAll}>Todas las tarjetas</option>`]; state.creditCards.forEach(c=>opts.push(`<option value="${c.id}" ${String(state.recurrentEntityFilter)===String(c.id)?'selected':''}>${esc(creditCardLabel(c))}</option>`)); if(manualCardDebtItems().length) opts.push(`<option value="manual" ${state.recurrentEntityFilter==='manual'?'selected':''}>Sin tarjeta asignada</option>`); return opts.join('') + `<option disabled>──────────</option>` + extras; }
    if(kind==='loan'){ const opts=[`<option value="all" ${isAll}>Todos los bancos</option>`]; state.banks.forEach(b=>opts.push(`<option value="${b.id}" ${String(state.recurrentEntityFilter)===String(b.id)?'selected':''}>${esc(b.nombre)}</option>`)); opts.push(`<option value="manual" ${state.recurrentEntityFilter==='manual'?'selected':''}>Sin banco asignado</option>`); return opts.join('') + `<option disabled>──────────</option>` + extras; }
    return `<option value="all" ${isAll}>Todos</option>${extras}`;
  }
  function recurrentFilteredItems(){
    let arr = [...state.recs]; const kind = state.recurrentKindFilter || 'all'; const detail = state.recurrentEntityFilter || 'all';
    if(kind !== 'all') arr = arr.filter(r=>r.tipo === kind);
    
    if(detail === 'paid'){
      arr = arr.filter(r => {
        const paid = Number(r.cuotas_pagadas||0);
        const total = Number(r.cuotas_total||0);
        if (paid >= total && r.tipo !== 'subscription') return true; // Completados
        if (paid === 0 && ym(r.fecha_inicio) > ym(today())) return false; // Excluye deudas que inician a futuro
        
        const due = nextRecDueDate(r);
        return due && ym(due) > ym(today());
      });
    } else if(detail === 'overdue'){
      arr = arr.filter(r => {
        const done = Number(r.cuotas_pagadas||0) >= Number(r.cuotas_total||0);
        if (done) return false;
        if (ym(r.fecha_inicio) > ym(today())) return false; // Excluye deudas que inician a futuro
        const due = nextRecDueDate(r);
        return due && ym(due) <= ym(today());
      });
    } else if(detail !== 'all'){
      if(kind === 'creditcard'){ if(detail === 'manual') arr = arr.filter(r=>!r.tarjeta_id); else arr = arr.filter(r=>recBelongsToCard(r, detail)); }
      if(kind === 'loan'){ if(detail === 'manual') arr = arr.filter(r=>!r.banco_id && !r.banco_nombre); else arr = arr.filter(r=>String(r.banco_id || '') === String(detail)); }
    }
    return filterByRecDate(arr);
  }

  function tableDateFilter(){
    const hasFilter = state.recDateFrom || state.recDateTo;
    return `<div class="flex justify-end items-center gap-3 mb-3 flex-wrap">
      <div class="flex items-center gap-2">
          <label class="text-[10px] font-bold uppercase tracking-wider" style="color:var(--muted-foreground)">Vence desde</label>
          <input type="date" id="recDateFrom" value="${state.recDateFrom}" class="h-9 text-xs rounded-xl px-2.5 w-auto border outline-none cursor-pointer" style="background:var(--card);border-color:var(--border);color:var(--foreground);">
      </div>
      <div class="flex items-center gap-2">
          <label class="text-[10px] font-bold uppercase tracking-wider" style="color:var(--muted-foreground)">Hasta</label>
          <input type="date" id="recDateTo" value="${state.recDateTo}" class="h-9 text-xs rounded-xl px-2.5 w-auto border outline-none cursor-pointer" style="background:var(--card);border-color:var(--border);color:var(--foreground);">
      </div>
      ${hasFilter ? `<button id="clearDateFilter" class="h-9 px-3 text-xs rounded-xl border font-bold transition-all hover:bg-red-500/10 text-red-500 flex items-center gap-1.5" style="border-color:rgba(239,68,68,.25);background:rgba(239,68,68,.05)" title="Limpiar filtro de fechas"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg> Limpiar</button>` : ''}
    </div>`;
  }

  function recurringPage(onlyCard){
    const arr = onlyCard ? cardDebtFilteredItems() : recurrentFilteredItems();
    const title = onlyCard ? 'Tarjetas de crédito' : 'Gastos recurrentes';
    const actions = onlyCard
      ? `<div class="flex gap-2 flex-wrap"><button class="h-10 px-4 rounded-xl border font-bold text-sm" style="background:var(--card);color:var(--foreground);border-color:var(--border)" data-open="credit-card">+ Nueva tarjeta</button><button class="h-10 px-4 rounded-xl font-bold text-sm" style="background:var(--primary);color:var(--primary-foreground)" data-open="card">+ Nueva deuda</button></div>`
      : `<button class="h-10 px-4 rounded-xl font-bold text-sm" style="background:var(--primary);color:var(--primary-foreground)" data-open="rec">+ Nuevo</button>`;

    /* --- Card debt table (for Tarjetas page) --- */
    function cardDebtTable(items){
      if(!items.length) return `<div class="p-6 rounded-2xl border text-center" style="background:var(--card);border-color:var(--border);color:var(--muted-foreground)">Sin deudas registradas</div>`;
      const rows = items.map(r=>{
        const pct=Math.round((Number(r.cuotas_pagadas||0)/Number(r.cuotas_total||1))*100);
        const rem=Math.max(0,Number(r.cuotas_total||0)-Number(r.cuotas_pagadas||0))*Number(r.cuota_mensual||0);
        const done=Number(r.cuotas_pagadas||0)>=Number(r.cuotas_total||0);
        const cardLabel=r.tarjeta_nombre?`${r.tarjeta_nombre}${r.tarjeta_ultimos4?' •••• '+r.tarjeta_ultimos4:''}`:creditCardNameById(r.tarjeta_id);
        const due = nextRecDueDate(r);
        const dueText = done ? 'Completado' : formatDateHuman(due);
        const statusColor = done ? 'bg-green-100 text-green-700' : (due && parseLocal(due) < parseLocal(today()) ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700');
        const statusLabel = done ? 'Pagado' : (due && parseLocal(due) < parseLocal(today()) ? 'Vencido' : 'Activo');
        return `<tr class="border-b hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors" style="border-color:var(--border)">
          <td class="py-3 px-4 text-left">
            <div class="font-semibold text-sm">💳 ${esc(r.nombre)}</div>
            <div class="text-xs mt-0.5" style="color:var(--muted-foreground)">${esc(r.categoria)}</div>
          </td>
          <td class="py-3 px-4 text-left text-xs" style="color:var(--muted-foreground)">${esc(cardLabel)}</td>
          <td class="py-3 px-4 text-left text-sm">${dueText}</td>
          <td class="py-3 px-4 text-left font-mono text-sm font-semibold">${fmt(r.cuota_mensual)}</td>
          <td class="py-3 px-4 text-left font-mono text-sm font-semibold">${fmt(rem)}</td>
          <td class="py-3 px-4 text-left">
            <div class="flex items-center gap-2">
              <div class="w-20 h-2 rounded-full overflow-hidden" style="background:var(--muted)"><div class="h-full rounded-full transition-all" style="width:${Math.min(100,pct)}%;background:var(--violet)"></div></div>
              <span class="text-xs font-bold whitespace-nowrap">${r.cuotas_pagadas}/${r.cuotas_total}</span>
            </div>
          </td>
          <td class="py-3 px-4 text-left">
            <span class="inline-block px-2 py-0.5 rounded-md text-xs font-bold ${statusColor}">${statusLabel}</span>
          </td>
          <td class="py-3 px-4 text-center">
            <div class="flex items-center justify-center gap-1">
              ${!done?`<button class="w-7 h-7 rounded-lg border grid place-items-center transition-colors hover:bg-green-50 hover:text-green-600 hover:border-green-300" style="border-color:var(--border);color:var(--foreground)" data-pay-rec="${r.id}" title="Pagar cuota"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></button>`:''}
              ${r.cuotas_pagadas>0?`<button class="w-7 h-7 rounded-lg border grid place-items-center transition-colors hover:bg-amber-50 hover:text-amber-600 hover:border-amber-300" style="border-color:var(--border);color:var(--foreground)" data-unpay-rec="${r.id}" title="Desmarcar cuota"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>`:''}
              <button class="w-7 h-7 rounded-lg border grid place-items-center transition-colors hover:bg-blue-50 hover:text-blue-600 hover:border-blue-300" style="border-color:var(--border);color:var(--foreground)" data-edit-rec="${r.id}" title="Editar"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg></button>
              <button class="w-7 h-7 rounded-lg border grid place-items-center transition-colors hover:bg-red-50 hover:text-red-500 hover:border-red-300" style="border-color:var(--border);color:var(--foreground)" data-del-rec="${r.id}" title="Eliminar"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
            </div>
          </td>
        </tr>`;
      }).join('');
      return `<div class="overflow-x-auto rounded-xl border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
        <table class="w-full table-auto">
          <thead>
            <tr class="text-xs uppercase tracking-wider" style="background:var(--muted);color:var(--muted-foreground)">
              <th class="py-3 px-4 text-left font-bold">Nombre</th>
              <th class="py-3 px-4 text-left font-bold">Tarjeta</th>
              <th class="py-3 px-4 text-left font-bold">Vencimiento</th>
              <th class="py-3 px-4 text-left font-bold">Cuota</th>
              <th class="py-3 px-4 text-left font-bold">Saldo</th>
              <th class="py-3 px-4 text-left font-bold">Progreso</th>
              <th class="py-3 px-4 text-left font-bold">Estado</th>
              <th class="py-3 px-4 text-center font-bold">Acciones</th>
            </tr>
          </thead>
          <tbody class="text-sm" style="color:var(--foreground)">${rows}</tbody>
        </table>
        <div class="flex justify-between items-center px-4 py-3 border-t text-sm flex-wrap gap-2" style="border-color:var(--border);color:var(--muted-foreground)">
          <span>Mostrando ${items.length} deuda${items.length!==1?'s':''}</span>
          <div class="font-mono font-bold" style="color:var(--foreground)"><span class="mr-4" style="color:var(--blue)">Pendiente mes: ${fmt(activeMonthlyDebt(items))}</span><span>Total pendiente: ${fmt(items.reduce((s,r)=>s+Math.max(0,Number(r.cuotas_total||0)-Number(r.cuotas_pagadas||0))*Number(r.cuota_mensual||0),0))}</span></div>
        </div>
      </div>`;
    }

    /* --- Recurring cards (for Recurrentes page) --- */
    function recurrentCardList(items){
      if(!items.length) return `<div class="p-6 rounded-2xl border text-center" style="background:var(--card);border-color:var(--border);color:var(--muted-foreground)">Sin registros</div>`;
      const rows = items.map(r=>{
        const pct=Math.round((Number(r.cuotas_pagadas||0)/Number(r.cuotas_total||1))*100);
        const rem=Math.max(0,Number(r.cuotas_total||0)-Number(r.cuotas_pagadas||0))*Number(r.cuota_mensual||0);
        const done=Number(r.cuotas_pagadas||0)>=Number(r.cuotas_total||0);
        const cardLabel=r.tipo==='creditcard'?(r.tarjeta_nombre?`${r.tarjeta_nombre}${r.tarjeta_ultimos4?' •••• '+r.tarjeta_ultimos4:''}`:creditCardNameById(r.tarjeta_id)):'';
        const bankLabel=r.tipo==='loan'?loanBankLabel(r):'';
        const detailLabel=r.tipo==='creditcard'?cardLabel:(r.tipo==='loan'?bankLabel:'Pago fijo');
        const due = nextRecDueDate(r);
        const dueText = done ? 'Completado' : formatDateHuman(due);
        const icon = r.tipo==='creditcard'?'💳':r.tipo==='subscription'?'📌':'🏦';
        const statusColor = done ? 'bg-green-100 text-green-700' : (due && parseLocal(due) < parseLocal(today()) ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700');
        const statusLabel = done ? 'Pagado' : (due && parseLocal(due) < parseLocal(today()) ? 'Vencido' : 'Activo');
        const isSub = r.tipo === 'subscription';

        return `<tr class="border-b hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors" style="border-color:var(--border)">
          <td class="py-3 px-4 text-left">
            <div class="font-semibold text-sm">${icon} ${esc(r.nombre)}</div>
            <div class="text-xs mt-0.5" style="color:var(--muted-foreground)">${esc(r.categoria)}${r.notas?' · '+esc(r.notas):''}</div>
          </td>
          <td class="py-3 px-4 text-left text-xs" style="color:var(--muted-foreground)">${esc(detailLabel)}</td>
          <td class="py-3 px-4 text-left text-sm">${dueText}</td>
          <td class="py-3 px-4 text-left font-mono text-sm font-semibold">${fmt(r.cuota_mensual)}</td>
          <td class="py-3 px-4 text-left font-mono text-sm font-semibold">${isSub ? '-' : fmt(rem)}</td>
          <td class="py-3 px-4 text-left">
            ${isSub ? `<span class="text-xs font-bold text-gray-500 whitespace-nowrap">∞ Recurrente</span>` : `<div class="flex items-center gap-2">
              <div class="w-20 h-2 rounded-full overflow-hidden" style="background:var(--muted)"><div class="h-full rounded-full transition-all" style="width:${Math.min(100,pct)}%;background:${r.tipo==='creditcard'?'var(--violet)':'var(--blue)'}"></div></div>
              <span class="text-xs font-bold whitespace-nowrap">${r.cuotas_pagadas}/${r.cuotas_total}</span>
            </div>`}
          </td>
          <td class="py-3 px-4 text-left">
            <span class="inline-block px-2 py-0.5 rounded-md text-xs font-bold ${statusColor}">${statusLabel}</span>
          </td>
          <td class="py-3 px-4 text-center">
            <div class="flex items-center justify-center gap-1">
              ${!done?`<button class="w-7 h-7 rounded-lg border grid place-items-center transition-colors hover:bg-green-50 hover:text-green-600 hover:border-green-300" style="border-color:var(--border);color:var(--foreground)" data-pay-rec="${r.id}" title="Pagar cuota"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></button>`:''}
              ${r.cuotas_pagadas>0?`<button class="w-7 h-7 rounded-lg border grid place-items-center transition-colors hover:bg-amber-50 hover:text-amber-600 hover:border-amber-300" style="border-color:var(--border);color:var(--foreground)" data-unpay-rec="${r.id}" title="Desmarcar cuota"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>`:''}
              <button class="w-7 h-7 rounded-lg border grid place-items-center transition-colors hover:bg-blue-50 hover:text-blue-600 hover:border-blue-300" style="border-color:var(--border);color:var(--foreground)" data-edit-rec="${r.id}" title="Editar"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg></button>
              <button class="w-7 h-7 rounded-lg border grid place-items-center transition-colors hover:bg-red-50 hover:text-red-500 hover:border-red-300" style="border-color:var(--border);color:var(--foreground)" data-del-rec="${r.id}" title="Eliminar"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
            </div>
          </td>
        </tr>`;
      }).join('');

      return `<div class="overflow-x-auto rounded-xl border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
        <table class="w-full table-auto">
          <thead>
            <tr class="text-xs uppercase tracking-wider" style="background:var(--muted);color:var(--muted-foreground)">
              <th class="py-3 px-4 text-left font-bold">Nombre</th>
              <th class="py-3 px-4 text-left font-bold">Detalle</th>
              <th class="py-3 px-4 text-left font-bold">Vencimiento</th>
              <th class="py-3 px-4 text-left font-bold">Cuota</th>
              <th class="py-3 px-4 text-left font-bold">Saldo</th>
              <th class="py-3 px-4 text-left font-bold">Progreso</th>
              <th class="py-3 px-4 text-left font-bold">Estado</th>
              <th class="py-3 px-4 text-center font-bold">Acciones</th>
            </tr>
          </thead>
          <tbody class="text-sm" style="color:var(--foreground)">${rows}</tbody>
        </table>
        <div class="flex justify-between items-center px-4 py-3 border-t text-sm flex-wrap gap-2" style="border-color:var(--border);color:var(--muted-foreground)">
          <span>Mostrando ${items.length} registro${items.length!==1?'s':''}</span>
          <div class="font-mono font-bold" style="color:var(--foreground)"><span class="mr-4" style="color:var(--blue)">Pendiente mes: ${fmt(activeMonthlyDebt(items))}</span><span>Total pendiente: ${fmt(items.filter(r=>r.tipo!=='subscription').reduce((s,r)=>s+Math.max(0,Number(r.cuotas_total||0)-Number(r.cuotas_pagadas||0))*Number(r.cuota_mensual||0),0))}</span></div>
        </div>
      </div>`;
    }

    return `<div class="flex justify-between items-center gap-3 mb-5 flex-wrap"><h1 class="text-3xl font-bold tracking-tight m-0">${title}</h1>${actions}</div>
      ${onlyCard ? creditCardsPanel() : ''}
      ${onlyCard ? cardDebtFilterPanel(arr) : recurrentFilterPanel(arr)}
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4 cards-responsive">
        ${(!onlyCard && state.recurrentKindFilter === 'subscription') ? 
          `${card('Gasto mensual',fmt(projectedMonthly(arr)),'Proyección del mes')}
           ${card('Pendiente mes',fmt(activeMonthlyDebt(arr)),'Por pagar este mes')}
           ${card('Pagado en el mes',fmt(paidThisMonth(arr)),'Abonado este mes')}
           ${card('Suscripciones activas',String(arr.filter(r=>r.cuotas_pagadas<r.cuotas_total).length),'Registros vigentes')}` : 
          `${card('Deuda total',fmt(debt(arr)),'Total pendiente global')}
           ${card('Pendiente mes',fmt(activeMonthlyDebt(arr)),'Por pagar este mes')}
           ${card('Pagado en el mes',fmt(paidThisMonth(arr)),'Abonado este mes')}
           ${card('Activos',String(arr.filter(r=>r.cuotas_pagadas<r.cuotas_total).length),'Registros vigentes')}`
        }
      </div>
      ${tableDateFilter()}
      ${onlyCard ? cardDebtTable(arr) : recurrentCardList(arr)}`;
  }

  /* === Loans Filters === */
  function loanDebtStatus(r){
    const paid = Number(r.cuotas_pagadas || 0) >= Number(r.cuotas_total || 0);
    if(paid) return 'paid';
    const due = nextRecDueDate(r);
    if(due && parseLocal(due) < parseLocal(today())) return 'overdue';
    if(due && ym(due) === nextMonthKey()) return 'next_month';
    return 'pending';
  }
  function filterByRecDate(arr) {
    if (state.recDateFrom) arr = arr.filter(r => { const due = nextRecDueDate(r); return due && parseLocal(due) >= parseLocal(state.recDateFrom); });
    if (state.recDateTo) arr = arr.filter(r => { const due = nextRecDueDate(r); return due && parseLocal(due) <= parseLocal(state.recDateTo); });
    return arr;
  }
  function loanDebtFilteredItems(){
    let arr = loanRecs();
    if(state.loanBankFilter === 'manual') arr = arr.filter(r=>!r.banco_id);
    else if(state.loanBankFilter !== 'all') arr = arr.filter(r=>String(r.banco_id || '') === String(state.loanBankFilter));
    const f = state.loanStatusFilter || 'all';
    if (f === 'pending') arr = arr.filter(r => Number(r.cuotas_pagadas || 0) < Number(r.cuotas_total || 0));
    else if(f !== 'all') arr = arr.filter(r => loanDebtStatus(r) === f);
    return filterByRecDate(arr);
  }
  function loanDebtFilterPanel(){
    const bankFilterButtons = [];
    bankFilterButtons.push(`<button class="${state.loanBankFilter==='all'?'bg-blue-600 text-white shadow-sm':'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'} border-none px-3 rounded-lg text-sm font-semibold transition-all whitespace-nowrap" style="${state.loanBankFilter==='all'?'':'color:var(--foreground)'}" data-loan-bank-filter="all">Todos</button>`);
    state.banks.forEach(b => {
      bankFilterButtons.push(`<button class="${String(state.loanBankFilter)===String(b.id)?'bg-blue-600 text-white shadow-sm':'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'} border-none px-3 rounded-lg text-sm font-semibold transition-all whitespace-nowrap" style="${String(state.loanBankFilter)===String(b.id)?'':'color:var(--foreground)'}" data-loan-bank-filter="${b.id}">${esc(b.nombre)}</button>`);
    });
    if (loanRecs().filter(r=>!r.banco_id).length) {
      bankFilterButtons.push(`<button class="${state.loanBankFilter==='manual'?'bg-blue-600 text-white shadow-sm':'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'} border-none px-3 rounded-lg text-sm font-semibold transition-all whitespace-nowrap" style="${state.loanBankFilter==='manual'?'':'color:var(--foreground)'}" data-loan-bank-filter="manual">Sin asignar</button>`);
    }
    const statusOptions = [ { value: 'all', label: 'Todos' }, { value: 'pending', label: 'Pendiente' }, { value: 'next_month', label: 'Próx. mes' }, { value: 'overdue', label: 'Vencido' }, { value: 'paid', label: 'Pagado' } ];
    const statusFilterButtons = statusOptions.map(opt => `<button class="${state.loanStatusFilter===opt.value?'bg-blue-600 text-white shadow-sm':'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'} border-none px-2 rounded-lg w-full text-sm font-semibold transition-all whitespace-nowrap" style="${state.loanStatusFilter===opt.value?'':'color:var(--foreground)'}" data-loan-status-filter="${opt.value}">${esc(opt.label)}</button>`).join('');
    return `<div class="p-5 rounded-2xl border mb-4" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
        <div class="w-full min-w-0"><label>Banco asociado</label><div class="flex flex-auto justify-start border rounded-xl w-full p-1 gap-1 overflow-x-auto" style="border-color:var(--border);background:var(--card2);height:42px">${bankFilterButtons.join('')}</div></div>
        <div class="w-full min-w-0"><label>Estado</label><div class="flex flex-auto justify-evenly border rounded-xl w-full p-1 gap-1 overflow-x-auto" style="border-color:var(--border);background:var(--card2);height:42px">${statusFilterButtons}</div></div>
      </div>
    </div>`;
  }

  /* === Loans Page === */
  function loansPanel(items) {
    if(!items.length) return '';
    let html = '';
    items.forEach(r => {
      const banco = esc(loanBankLabel(r) || 'Banco');
      const nombre = esc(r.nombre);
      const total = Number(r.cuotas_total||1);
      const pagadas = Number(r.cuotas_pagadas||0);
      const pct = Math.min(100, Math.round((pagadas / total) * 100));
      const cuota = fmt(r.cuota_mensual);
      const pendiente = fmt(Math.max(0, total - pagadas) * Number(r.cuota_mensual||0));
      const done = pagadas >= total;

      html += '<div class="flex flex-col gap-2">';
      html +=   '<div class="relative w-full aspect-[1.58] rounded-xl p-4 text-white shadow-md flex flex-col justify-between overflow-hidden transition-transform hover:-translate-y-1 cursor-default" style="background: linear-gradient(135deg, #0f172a 0%, #334155 100%); border-left: 6px solid #3b82f6;">';
      html +=     '<div class="absolute inset-0 bg-gradient-to-tr from-white/5 to-transparent pointer-events-none"></div>';
      html +=     '<div class="flex justify-between items-start relative z-10">';
      html +=       '<div class="text-[10px] font-bold tracking-widest uppercase opacity-80 truncate pr-2">' + banco + '</div>';
      html +=       '<div class="text-[10px] font-black tracking-widest opacity-70 border border-white/20 px-1.5 py-0.5 rounded">PRÉSTAMO</div>';
      html +=     '</div>';
      html +=     '<div class="text-lg sm:text-xl font-bold opacity-95 relative z-10 leading-tight mt-2 line-clamp-2">' + nombre + '</div>';
      html +=     '<div class="w-full relative z-10 mt-auto mb-2">';
      html +=       '<div class="flex justify-between text-[9px] mb-1.5 opacity-80 uppercase tracking-widest font-semibold"><span>Progreso (' + pct + '%)</span><span>' + pagadas + ' / ' + total + ' cuotas</span></div>';
      html +=       '<div class="w-full h-1.5 bg-black/40 rounded-full overflow-hidden"><div class="h-full bg-blue-400 rounded-full" style="width:' + pct + '%"></div></div>';
      html +=     '</div>';
      html +=     '<div class="flex justify-between items-end w-full relative z-10">';
      html +=       '<div class="flex flex-col min-w-0 flex-1 pr-2"><span class="text-[8px] uppercase tracking-widest opacity-70 font-semibold mb-0.5">Cuota Mensual</span><span class="whitespace-nowrap text-sm font-semibold tracking-widest">' + cuota + '</span></div>';
      html +=       '<div class="flex flex-col shrink-0 text-right"><span class="text-[8px] uppercase tracking-widest opacity-70 font-semibold mb-0.5">Pendiente</span><span class="whitespace-nowrap text-sm font-semibold tracking-widest text-blue-200">' + pendiente + '</span></div>';
      html +=     '</div>';
      html +=   '</div>';
      html +=   '<div class="flex gap-1.5 px-0.5">';
      html +=     '<button class="flex-1 h-8 px-2 text-[11px] rounded-lg border font-bold transition-all hover:bg-black/5 dark:hover:bg-white/5" style="border-color:var(--border);background:var(--card);color:var(--foreground)" data-edit-loan="' + r.id + '">Editar</button>';
      if(!done) html += '<button class="flex-1 h-8 px-2 text-[11px] rounded-lg border font-bold transition-all hover:bg-green-50 hover:border-green-300 text-green-600" style="border-color:var(--border);background:var(--card)" data-pay-rec="' + r.id + '">Pagar cuota</button>';
      html +=     '<button class="w-8 h-8 rounded-lg border grid place-items-center transition-all hover:bg-red-500/10 text-red-500" style="border-color:rgba(239,68,68,.25);background:rgba(239,68,68,.1)" data-del-rec="' + r.id + '" title="Eliminar"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>';
      html +=   '</div>';
      html += '</div>';
    });
    return '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-6 cards-responsive">' + html + '</div>';
  }

  function loansPage() {
    const arr = loanDebtFilteredItems();
    const pendingM = activeMonthlyDebt(arr);
    const paidM = paidThisMonth(arr);
    const totalM = pendingM + paidM;
    const rows = arr.map(r=>{
      const pct=Math.round((Number(r.cuotas_pagadas||0)/Number(r.cuotas_total||1))*100);
      const rem=Math.max(0,Number(r.cuotas_total||0)-Number(r.cuotas_pagadas||0))*Number(r.cuota_mensual||0);
      const done=Number(r.cuotas_pagadas||0)>=Number(r.cuotas_total||0);
      const due = nextRecDueDate(r);
      const dueText = done ? 'Completado' : formatDateHuman(due);
      const statusColor = done ? 'bg-green-100 text-green-700' : (due && parseLocal(due) < parseLocal(today()) ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700');
      const statusLabel = done ? 'Pagado' : (due && parseLocal(due) < parseLocal(today()) ? 'Vencido' : 'Activo');
      return `<tr class="border-b hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors" style="border-color:var(--border)">
        <td class="py-3 px-4 text-left"><div class="font-semibold text-sm">🏦 ${esc(r.nombre)}</div><div class="text-xs mt-0.5" style="color:var(--muted-foreground)">${esc(r.categoria)}${r.notas?' · '+esc(r.notas):''}</div></td>
        <td class="py-3 px-4 text-left text-xs" style="color:var(--muted-foreground)">${esc(loanBankLabel(r))}</td>
        <td class="py-3 px-4 text-left text-sm">${dueText}</td>
        <td class="py-3 px-4 text-left font-mono text-sm font-semibold">${fmt(r.cuota_mensual)}</td>
        <td class="py-3 px-4 text-left font-mono text-sm font-semibold">${fmt(rem)}</td>
        <td class="py-3 px-4 text-left"><div class="flex items-center gap-2"><div class="w-20 h-2 rounded-full overflow-hidden" style="background:var(--muted)"><div class="h-full rounded-full transition-all" style="width:${Math.min(100,pct)}%;background:var(--blue)"></div></div><span class="text-xs font-bold whitespace-nowrap">${r.cuotas_pagadas}/${r.cuotas_total}</span></div></td>
        <td class="py-3 px-4 text-left"><span class="inline-block px-2 py-0.5 rounded-md text-xs font-bold ${statusColor}">${statusLabel}</span></td>
        <td class="py-3 px-4 text-center"><div class="flex items-center justify-center gap-1">
          ${!done?`<button class="w-7 h-7 rounded-lg border grid place-items-center transition-colors hover:bg-green-50 hover:text-green-600 hover:border-green-300" style="border-color:var(--border);color:var(--foreground)" data-pay-rec="${r.id}" title="Pagar cuota"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></button>`:''}
          ${r.cuotas_pagadas>0?`<button class="w-7 h-7 rounded-lg border grid place-items-center transition-colors hover:bg-amber-50 hover:text-amber-600 hover:border-amber-300" style="border-color:var(--border);color:var(--foreground)" data-unpay-rec="${r.id}" title="Desmarcar cuota"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>`:''}
          <button class="w-7 h-7 rounded-lg border grid place-items-center transition-colors hover:bg-blue-50 hover:text-blue-600 hover:border-blue-300" style="border-color:var(--border);color:var(--foreground)" data-edit-loan="${r.id}" title="Editar"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg></button>
          <button class="w-7 h-7 rounded-lg border grid place-items-center transition-colors hover:bg-red-50 hover:text-red-500 hover:border-red-300" style="border-color:var(--border);color:var(--foreground)" data-del-rec="${r.id}" title="Eliminar"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
        </div></td>
      </tr>`;
    }).join('');

    const tableHtml = arr.length ? `<div class="overflow-x-auto rounded-xl border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
      <table class="w-full table-auto">
        <thead>
          <tr class="text-xs uppercase tracking-wider" style="background:var(--muted);color:var(--muted-foreground)">
            <th class="py-3 px-4 text-left font-bold">Nombre</th><th class="py-3 px-4 text-left font-bold">Banco</th><th class="py-3 px-4 text-left font-bold">Vencimiento</th><th class="py-3 px-4 text-left font-bold">Cuota</th><th class="py-3 px-4 text-left font-bold">Saldo</th><th class="py-3 px-4 text-left font-bold">Progreso</th><th class="py-3 px-4 text-left font-bold">Estado</th><th class="py-3 px-4 text-center font-bold">Acciones</th>
          </tr>
        </thead>
        <tbody class="text-sm" style="color:var(--foreground)">${rows}</tbody>
      </table>
      <div class="flex justify-between items-center px-4 py-3 border-t text-sm flex-wrap gap-2" style="border-color:var(--border);color:var(--muted-foreground)">
        <span>Mostrando ${arr.length} préstamo${arr.length!==1?'s':''}</span>
        <div class="font-mono font-bold" style="color:var(--foreground)"><span class="mr-4" style="color:var(--blue)">Pendiente mes: ${fmt(activeMonthlyDebt(arr))}</span><span>Total pendiente: ${fmt(arr.reduce((s,r)=>s+Math.max(0,Number(r.cuotas_total||0)-Number(r.cuotas_pagadas||0))*Number(r.cuota_mensual||0),0))}</span></div>
      </div>
    </div>` : '<div class="p-6 rounded-2xl border text-center" style="background:var(--card);border-color:var(--border);color:var(--muted-foreground)">Sin préstamos registrados</div>';

    return '<div class="flex justify-between items-center gap-3 mb-5 flex-wrap"><h1 class="text-3xl font-bold tracking-tight m-0">Deudas Bancarias</h1><button class="h-10 px-4 rounded-xl font-bold text-sm" style="background:var(--primary);color:var(--primary-foreground)" data-open="loan">+ Nueva deuda</button></div>' +
      loanDebtFilterPanel() +
      loansPanel(arr) +
      '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4 cards-responsive">' +
          card('Pago total del mes',fmt(totalM),'Proyección de este mes') +
          card('Pagado del mes',fmt(paidM),'Abonado este mes') +
          card('Pendiente del mes',fmt(pendingM),'Por pagar este mes') +
          card('Deuda total',fmt(debt(arr)),'Pendiente global de préstamos') +
      '</div>' +
      tableDateFilter() + tableHtml;
  }

  /* === Categories === */
  function categoriesPage(){
    const inc=catsBy('income'), exp=catsBy('expense');
    const list = (arr)=>arr.map(c=>`<div class="flex justify-between items-center p-3.5 border-b last:border-0 text-sm" style="border-color:var(--border)"><span>${esc(c.icono)} ${esc(c.nombre)}</span><div class="flex gap-1.5"><button class="w-8 h-8 rounded-lg border grid place-items-center transition-colors hover:bg-blue-50 hover:text-blue-600 hover:border-blue-300" style="border-color:var(--border);background:var(--card);color:var(--foreground)" data-edit-cat="${c.id}" title="Editar"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg></button><button class="w-8 h-8 rounded-lg border grid place-items-center transition-colors hover:bg-red-50 hover:text-red-500 hover:border-red-300" style="border-color:var(--border);background:var(--card);color:var(--foreground)" data-del-cat="${c.id}" title="Eliminar">🗑</button></div></div>`).join('');
    return `<div class="flex justify-between items-center gap-3 mb-5 flex-wrap"><h1 class="text-3xl font-bold tracking-tight m-0">Categorías</h1><button class="h-10 px-4 rounded-xl font-bold text-sm" style="background:var(--primary);color:var(--primary-foreground)" data-open="cat">+ Nueva categoría</button></div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 grid-responsive">
        <div class="rounded-2xl border overflow-hidden" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)"><div class="p-3.5 text-xs font-bold border-b" style="background:var(--muted);color:var(--muted-foreground);border-color:var(--border)">Ingresos</div>${inc.length?list(inc):'<div class="text-center py-10" style="color:var(--muted-foreground)">Sin categorías</div>'}</div>
        <div class="rounded-2xl border overflow-hidden" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)"><div class="p-3.5 text-xs font-bold border-b" style="background:var(--muted);color:var(--muted-foreground);border-color:var(--border)">Gastos</div>${exp.length?list(exp):'<div class="text-center py-10" style="color:var(--muted-foreground)">Sin categorías</div>'}</div>
      </div>`;
  }

  /* === User Profile === */
  function profilePage(){
    return `<div class="flex justify-between items-center gap-3 mb-5"><h1 class="text-3xl font-bold tracking-tight m-0">Mi Perfil</h1></div>
      <div class="p-6 rounded-2xl border max-w-xl" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">
        <h3 class="m-0 mb-4 text-lg">Información de la Cuenta</h3>
        <form id="profileForm" class="grid gap-4">
          <div><label>Nombre completo</label><input name="nombre" required value="${esc(state.user.nombre)}"></div>
          <div><label>Correo electrónico</label><input name="email" type="email" required value="${esc(state.user.email)}"></div>
          <div class="p-4 rounded-xl border mt-2" style="background:var(--card2);border-color:var(--border)">
            <h4 class="m-0 mb-2 text-sm">Cambiar contraseña</h4>
            <p class="text-xs mb-3" style="color:var(--muted-foreground)">Deja este campo en blanco si no deseas cambiarla.</p>
            <div><label>Nueva contraseña</label><input name="password" type="password" minlength="8" placeholder="Mínimo 8 caracteres (Opcional)"></div>
          </div>
          <button class="h-10 rounded-xl font-bold mt-2" style="background:var(--primary);color:var(--primary-foreground)" type="submit">Guardar cambios</button>
        </form>
      </div>`;
  }

  /* === Settings === */
  function settingsPage(){
    return `<div class="flex justify-between items-center gap-3 mb-5"><h1 class="text-3xl font-bold tracking-tight m-0">Ajustes</h1></div><div class="p-6 rounded-2xl border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)"><h3 class="m-0 mb-3">Cuenta</h3><p class="m-0 mb-1"><b>Usuario:</b> ${esc(state.user.nombre)}</p><p class="m-0 mb-1"><b>Correo:</b> ${esc(state.user.email)}</p><p class="m-0 text-sm" style="color:var(--muted-foreground)">Los datos están guardados por usuario en MySQL.</p><button class="mt-4 h-10 px-4 rounded-xl border font-bold text-sm" style="background:var(--card);color:var(--foreground);border-color:var(--border)" id="reloadData">Recargar datos</button></div>`;
  }

  /* === Chart.js Doughnuts Renderer === */
  function renderChartJsDoughnuts(){
    const canvases = document.querySelectorAll('[data-chartjs-doughnut]');
    if(!canvases.length) return;
    if(!window.Chart){ canvases.forEach(canvas=>{ const wrap = canvas.closest('.chartJsCanvasBox'); if(wrap && !wrap.querySelector('.chartJsFallback')) wrap.insertAdjacentHTML('beforeend','<div class="chartJsFallback">No se pudo cargar Chart.js.</div>'); }); return; }
    const centerTextPlugin = { id:'levelupCenterText', afterDraw(chart){ const opts = chart.options.plugins?.levelupCenterText; if(!opts) return; const {ctx, chartArea} = chart; if(!chartArea) return; const x=(chartArea.left+chartArea.right)/2, y=(chartArea.top+chartArea.bottom)/2; ctx.save(); ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillStyle=opts.color||'#0f172a'; ctx.font='800 18px system-ui,sans-serif'; ctx.fillText(opts.title||'',x,y-8); ctx.fillStyle=opts.subColor||'#64748b'; ctx.font='700 11px system-ui,sans-serif'; ctx.fillText(opts.subtitle||'',x,y+13); ctx.restore(); } };
    if(!Chart.registry.plugins.get('levelupCenterText')) Chart.register(centerTextPlugin);
    canvases.forEach(canvas=>{
      const existing = Chart.getChart(canvas); if(existing) existing.destroy();
      const payload = JSON.parse(canvas.dataset.chartjsDoughnut || '{}');
      const total = (payload.values||[]).reduce((a,b)=>a+Number(b||0),0);
      new Chart(canvas.getContext('2d'), { type:'doughnut', data:{ labels:payload.labels||[], datasets:[{ data:payload.values||[], backgroundColor:payload.colors||[], borderColor:'#ffffff', borderWidth:4, borderRadius:12, spacing:3, hoverOffset:16 }] }, options:{ responsive:true, maintainAspectRatio:false, cutout:'64%', radius:'92%', animation:{animateRotate:true,animateScale:true,duration:900,easing:'easeOutQuart'}, plugins:{ legend:{display:false}, tooltip:{ enabled:true, backgroundColor:'#0f172a', titleColor:'#fff', bodyColor:'#fff', borderColor:'rgba(255,255,255,.16)', borderWidth:1, padding:12, displayColors:true, callbacks:{ label(ctx){ const val=Number(ctx.raw||0); const pct=total?(val/total*100).toFixed(1):'0.0'; return ` ${ctx.label}: ${fmt(val)} · ${pct}%`; } } }, levelupCenterText:{ title:payload.center||fmt(total), subtitle:payload.subtitle||'', color:'#0f172a', subColor:'#64748b' } }, onHover(evt,elements){ evt.native.target.style.cursor=elements.length?'pointer':'default'; } } });
    });
  }

  /* === Bind Events === */
  function bind(){
    $$('.navBtn,[data-page]').forEach(b=>{ if(b.dataset && b.dataset.page) b.onclick=()=>{ state.mobileMenuOpen=false; setPage(b.dataset.page); }; });
    $$('[data-dash-tab]').forEach(b=>b.onclick=()=>{state.dashboardTab=b.dataset.dashTab; render();});
    $$('#collapseBtn,#collapseBtnTop').forEach(btn=>btn?.addEventListener('click',()=>{state.sidebarCollapsed=!state.sidebarCollapsed;localStorage.setItem('levelup_sidebar',state.sidebarCollapsed?'1':'0');render();}));
    $('#collapseBtnMobileAlt')?.addEventListener('click',(e)=>{
      e.stopPropagation();
      state.mobileMenuOpen = true;
      $('.sidebar-mobile')?.classList.add('mobile-open');
      if ($('#mobileBackdrop')) $('#mobileBackdrop').style.display = '';
    });
    $('#mobileBackdrop')?.addEventListener('click',()=>{
      state.mobileMenuOpen = false;
      $('.sidebar-mobile')?.classList.remove('mobile-open');
      if ($('#mobileBackdrop')) $('#mobileBackdrop').style.display = 'none';
    });
    $('#themeBtn')?.addEventListener('click',()=>{state.theme=state.theme==='dark'?'light':'dark';localStorage.setItem('fp_theme',state.theme);render();});
    $('#logoutBtn')?.addEventListener('click',logout); $('#logoutBtn2')?.addEventListener('click',logout);
    $$('#reloadData').forEach(btn=>btn?.addEventListener('click',async()=>{await loadAll();render();toast('Datos recargados');}));
    $('#profileForm')?.addEventListener('submit', async(e)=>{
      e.preventDefault(); const fd=Object.fromEntries(new FormData(e.target).entries());
      try{
        const btn=e.target.querySelector('button[type=submit]');
        await withLoading(btn, async()=>{
          await api('auth.php?action=update_profile', {method:'POST', body:JSON.stringify(fd)});
          state.user.nombre = fd.nombre;
          state.user.email = fd.email;
          render();
          toast('Perfil actualizado correctamente');
        });
      }catch(err){toast(err.message,'danger');}
    });
    $$('[data-open]').forEach(b=>b.onclick=()=>openModal(b.dataset.open));
    $('#search')?.addEventListener('input',e=>{state.search=e.target.value; render();});
    $$('[data-tx-filter-type]').forEach(b=>b.onclick=()=>{ state.filterType=b.dataset.txFilterType; render(); });
    $$('[data-tx-filter-month]').forEach(b=>b.onclick=()=>{ state.filterMonth=b.dataset.txFilterMonth; render(); });
    $('#filterCategory')?.addEventListener('change',e=>{state.filterCategory=e.target.value; render();});
    $$('[data-edit-tx]').forEach(b=>b.onclick=()=>openTxModal(state.txs.find(x=>x.id==b.dataset.editTx)));
    $$('[data-del-tx]').forEach(b=>b.onclick=()=>del('transactions.php', b.dataset.delTx));
    $$('[data-edit-account]').forEach(b=>b.onclick=()=>openAccountModal(state.accounts.find(x=>x.id==b.dataset.editAccount)));
    $$('[data-del-account]').forEach(b=>b.onclick=()=>del('accounts.php', b.dataset.delAccount));
    $$('[data-edit-cat]').forEach(b=>b.onclick=()=>openCatModal(state.cats.find(x=>x.id==b.dataset.editCat)));
    $$('[data-del-cat]').forEach(b=>b.onclick=()=>del('categories.php', b.dataset.delCat));
    $$('[data-edit-rec]').forEach(b=>b.onclick=()=>openRecModal(state.recs.find(x=>x.id==b.dataset.editRec)));
    $$('[data-edit-loan]').forEach(b=>b.onclick=()=>openLoanModal(state.recs.find(x=>x.id==b.dataset.editLoan)));
    $$('[data-edit-credit-card]').forEach(b=>b.onclick=()=>openCreditCardModal(state.creditCards.find(x=>x.id==b.dataset.editCreditCard)));
    $$('[data-del-credit-card]').forEach(b=>b.onclick=()=>del('credit_cards.php', b.dataset.delCreditCard));
    $$('[data-card-debt-filter]').forEach(b=>b.onclick=()=>{ state.cardDebtFilter=b.dataset.cardDebtFilter; render(); });
    $$('[data-card-debt-status-filter]').forEach(b=>b.onclick=()=>{ state.cardDebtStatusFilter=b.dataset.cardDebtStatusFilter; render(); });
    $$('[data-loan-bank-filter]').forEach(b=>b.onclick=()=>{ state.loanBankFilter=b.dataset.loanBankFilter; render(); });
    $$('[data-loan-status-filter]').forEach(b=>b.onclick=()=>{ state.loanStatusFilter=b.dataset.loanStatusFilter; render(); });
    $('#recDateFrom')?.addEventListener('change', e=>{ state.recDateFrom=e.target.value; render(); });
    $('#recDateTo')?.addEventListener('change', e=>{ state.recDateTo=e.target.value; render(); });
    $('#clearDateFilter')?.addEventListener('click', ()=>{ state.recDateFrom=''; state.recDateTo=''; render(); });
    $$('[data-rec-kind]').forEach(b=>b.onclick=()=>{ state.recurrentKindFilter=b.dataset.recKind; state.recurrentEntityFilter='all'; render(); });
    $('#recurrentEntityFilter')?.addEventListener('change', e=>{ state.recurrentEntityFilter=e.target.value; render(); });
    $$('[data-del-rec]').forEach(b=>b.onclick=()=>del('recurring.php', b.dataset.delRec));
    $$('[data-pay-rec]').forEach(b=>b.onclick=()=>payRec(b.dataset.payRec));
    $$('[data-unpay-rec]').forEach(b=>b.onclick=()=>unpayRec(b.dataset.unpayRec));
    $$('.actionsMenuBtn').forEach(btn=>btn.addEventListener('click',(e)=>{ e.stopPropagation(); const menu=$(`#${btn.dataset.menuId}`); if(menu){ const vis=menu.style.display!=='none'; $$('.actionsMenu').forEach(m=>m.style.display='none'); menu.style.display=vis?'none':'block'; } }));
    document.addEventListener('click',()=>$$('.actionsMenu').forEach(m=>m.style.display='none'));
    bindAuth();
  }

  function bindAuth(){
    if (state.resetToken) {
      const form = $('#resetForm'); if(!form) return;
      const msg = $('#resetMsg');
      form.onsubmit = async(e) => {
        e.preventDefault(); const fd = Object.fromEntries(new FormData(form).entries());
        fd.token = state.resetToken; const btn = form.querySelector('button[type=submit]');
        try {
          await withLoading(btn, async() => {
            const res = await api('auth.php?action=reset_password', {method:'POST', body:JSON.stringify(fd)});
            msg.innerHTML = `<div class="px-3 py-2.5 rounded-xl text-sm border bg-green-500/10 border-green-500/25 text-green-500">${esc(res.message)}</div>`;
            form.reset(); setTimeout(()=> { state.resetToken = null; render(); }, 3000);
          });
        } catch(err) { msg.innerHTML = `<div class="px-3 py-2.5 rounded-xl text-sm border bg-red-500/10 border-red-500/25 text-red-400">${esc(err.message)}</div>`; }
      };
      return;
    }

    const form = $('#authForm'); if(!form) return;
    let mode='login';
    const tabLogin=$('#tabLogin'), tabRegister=$('#tabRegister'), nameBox=$('#nameBox'), passBox=$('#passBox'), forgotBtn=$('#forgotBtn'), backToLoginBtn=$('#backToLoginBtn'), tabsContainer=$('#tabsContainer'), msg=$('#authMsg');
    
    function setMode(m){
      mode = m; msg.innerHTML='';
      if(m==='login'){
        tabsContainer?.classList.remove('hidden'); if(tabLogin){ tabLogin.style.background='var(--card)'; tabLogin.style.color='var(--foreground)'; tabLogin.style.boxShadow='0 1px 2px rgba(15,23,42,.08)'; } if(tabRegister){ tabRegister.style.background='transparent'; tabRegister.style.color='var(--muted-foreground)'; tabRegister.style.boxShadow='none'; }
        nameBox?.classList.add('hidden'); if(form.nombre) form.nombre.required=false;
        passBox?.classList.remove('hidden'); if(form.password) form.password.required=true; backToLoginBtn?.classList.add('hidden'); form.querySelector('button[type=submit]').textContent='Ingresar';
      } else if(m==='register') {
        tabsContainer?.classList.remove('hidden'); if(tabRegister){ tabRegister.style.background='var(--card)'; tabRegister.style.color='var(--foreground)'; tabRegister.style.boxShadow='0 1px 2px rgba(15,23,42,.08)'; } if(tabLogin){ tabLogin.style.background='transparent'; tabLogin.style.color='var(--muted-foreground)'; tabLogin.style.boxShadow='none'; }
        nameBox?.classList.remove('hidden'); if(form.nombre) form.nombre.required=true;
        passBox?.classList.remove('hidden'); if(form.password) form.password.required=true; backToLoginBtn?.classList.add('hidden'); form.querySelector('button[type=submit]').textContent='Crear cuenta';
      } else if(m==='forgot') {
        tabsContainer?.classList.add('hidden'); nameBox?.classList.add('hidden'); if(form.nombre) form.nombre.required=false;
        passBox?.classList.add('hidden'); if(form.password) form.password.required=false; backToLoginBtn?.classList.remove('hidden'); form.querySelector('button[type=submit]').textContent='Enviar enlace de recuperación';
      }
    }
    tabLogin?.addEventListener('click',()=>setMode('login'));
    tabRegister?.addEventListener('click',()=>setMode('register'));
    forgotBtn?.addEventListener('click',()=>setMode('forgot'));
    backToLoginBtn?.addEventListener('click',()=>setMode('login'));

    form.onsubmit=async(e)=>{
      e.preventDefault();
      const fd=Object.fromEntries(new FormData(form).entries());
      const btn = form.querySelector('button[type=submit]');
      try{
        await withLoading(btn, async()=>{
          if (mode === 'forgot') {
            const res = await api('auth.php?action=forgot_password', {method:'POST', body:JSON.stringify(fd)});
            msg.innerHTML = `<div class="px-3 py-2.5 rounded-xl text-sm border bg-green-500/10 border-green-500/25 text-green-500">${esc(res.message).replace(/\n/g, '<br>')}</div>`;
            form.reset(); return;
          }
          const res = await api(`auth.php?action=${mode}`,{method:'POST',body:JSON.stringify(fd)});
          if(mode === 'register') {
            msg.innerHTML = '';
            form.reset();
            const m = modal(`<div class="text-center p-4 sm:p-6"><div class="text-6xl mb-4">✉️</div><h2 class="text-2xl font-bold m-0 mb-3 tracking-tight">Confirma tu correo</h2><p class="text-sm m-0 mb-8 leading-relaxed" style="color:var(--muted-foreground)">${esc(res.message).replace(/\n/g, '<br>')}</p><button class="h-11 px-8 rounded-xl font-bold w-full" style="background:var(--primary);color:var(--primary-foreground)" data-close>Entendido</button></div>`);
            $('[data-close]', m).onclick = () => { closeModal(); tabLogin?.click(); };
          } else {
            state.user=res.user; state.csrf=res.csrf;
            await loadAll(); render();
          }
        });
      }catch(err){ msg.innerHTML=`<div class="px-3 py-2.5 rounded-xl text-sm border bg-red-500/10 border-red-500/25 text-red-400">${esc(err.message)}</div>`; }
    };
  }
  async function logout(){ try{ await api('auth.php?action=logout',{method:'POST',body:'{}'}); }catch(e){} state.user=null; state.txs=[]; state.cats=[]; state.recs=[]; state.creditCards=[]; state.accounts=[]; render(); }

  /* === Modals === */
  function modal(html){ const wrap=document.createElement('div'); wrap.className='fixed inset-0 grid place-items-center p-4 z-[100]'; wrap.style.background='rgba(0,0,0,.58)'; wrap.innerHTML=`<div class="w-full max-w-xl max-h-[90vh] overflow-auto rounded-2xl p-5 border" style="background:var(--card);border-color:var(--border);box-shadow:var(--shadow)">${html}</div>`; wrap.onmousedown=e=>{if(e.target===wrap)wrap.remove();}; document.body.appendChild(wrap); return wrap; }
  function customConfirm(opts){
    const o = (typeof opts==='string') ? {message:opts} : (opts||{});
    return new Promise(resolve => {
      const m = modal(`<div class="flex justify-between items-center mb-4"><h3 class="m-0">${esc(o.title||'Confirmar acción')}</h3><button class="w-8 h-8 rounded-xl border grid place-items-center" style="border-color:var(--border);background:var(--card)" data-close>×</button></div><p class="m-0 mb-4 text-sm leading-relaxed" style="color:var(--muted-foreground)">${esc(o.message||'')}</p><div class="flex gap-2.5 justify-end"><button type="button" class="h-10 px-4 rounded-xl border font-bold text-sm" style="background:var(--card);color:var(--foreground);border-color:var(--border)" data-cancel>${esc(o.cancelText||'Cancelar')}</button><button type="button" class="h-10 px-4 rounded-xl font-bold text-sm ${o.danger?'':'text-white'}" style="background:${o.danger?'rgba(239,68,68,.1)':'var(--primary)'};color:${o.danger?'var(--destructive)':'var(--primary-foreground)'};${o.danger?'border:1px solid rgba(239,68,68,.25)':''}" data-ok>${esc(o.confirmText||'Confirmar')}</button></div>`);
      let resolved = false;
      const cleanup = (val) => { if(resolved) return; resolved=true; m.remove(); resolve(val); };
      $('[data-close]',m).onclick=()=>cleanup(false);
      $('[data-cancel]',m).onclick=()=>cleanup(false);
      $('[data-ok]',m).onclick=()=>cleanup(true);
      m.addEventListener('mousedown',(e)=>{if(e.target===m)cleanup(false);});
      setTimeout(()=>$('[data-ok]',m)?.focus(),50);
      const onKey=(e)=>{ if(e.key==='Escape')cleanup(false); if(e.key==='Enter')cleanup(true); };
      document.addEventListener('keydown',onKey,{once:false});
    });
  }
  async function withLoading(btn, fn){
    if(!btn) return await fn();
    const original = btn.textContent; btn.disabled=true; btn.dataset.loading='1'; btn.textContent=btn.dataset.loadingText||'Procesando…';
    try{ return await fn(); } finally{ btn.disabled=false; delete btn.dataset.loading; btn.textContent=original; }
  }
  function closeModal(){ $('.fixed.inset-0.grid')?.remove(); }
  function openModal(type){ if(type==='transfer') return openTransferModal(); if(type==='tx') return openTxModal(); if(type==='account') return openAccountModal(); if(type==='card') return openRecModal(null,'creditcard'); if(type==='credit-card') return openCreditCardModal(); if(type==='rec') return openRecModal(); if(type==='loan') return openLoanModal(); if(type==='cat') return openCatModal(); }

  /* === Account Modal === */
  function openAccountModal(acc=null){
    const m=modal(`<div class="flex justify-between items-center mb-4"><h3 class="m-0">${acc?'Editar':'Nueva'} cuenta</h3><button class="w-8 h-8 rounded-xl border grid place-items-center" style="border-color:var(--border);background:var(--card)" data-close>×</button></div><form id="accountForm" class="grid gap-3">
      <div><label>Nombre de la cuenta</label><input name="nombre" required maxlength="120" value="${esc(acc?.nombre||'')}" placeholder="Ej: BCP Soles, Efectivo, Billetera"></div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        ${!acc ? `<div><label>Saldo Inicial</label><input name="saldo_inicial" type="number" step="0.01" value="0"></div>` : ''}
        <div class="${acc ? 'sm:col-span-2' : ''}"><label>Color</label><input type="color" name="color" value="${esc(acc?.color||'#21A67A')}" class="w-full h-10 p-1 rounded-lg cursor-pointer" style="background:var(--card);border:1px solid var(--input)"></div>
      </div>
      <button class="h-10 rounded-xl font-bold mt-2" style="background:var(--primary);color:var(--primary-foreground)" type="submit">${acc?'Guardar':'Crear cuenta'}</button></form>`);
    $('[data-close]',m).onclick=closeModal;
    $('#accountForm',m).onsubmit=async(e)=>{ e.preventDefault(); const fd=Object.fromEntries(new FormData(e.target).entries()); fd.saldo_inicial=Number(fd.saldo_inicial||0); try{ const btn=e.target.querySelector('button[type=submit]'); await withLoading(btn,async()=>{ await api(`accounts.php${acc?'?id='+acc.id:''}`,{method:acc?'PUT':'POST',body:JSON.stringify(fd)}); closeModal(); await loadAll(); render(); toast('Cuenta guardada'); }); }catch(err){toast(err.message,'danger');} };
  }

  /* === Transfer Modal === */
  function openTransferModal(){
    if(state.accounts.length < 2) { toast('Necesitas al menos 2 cuentas para transferir.', 'danger'); return; }
    const accOptions = state.accounts.map(a=>`<option value="${a.id}">${esc(a.nombre)}</option>`).join('');
    const m = modal(`<div class="flex justify-between items-center mb-4"><h3 class="m-0">Transferir entre cuentas</h3><button class="w-8 h-8 rounded-xl border grid place-items-center" style="border-color:var(--border);background:var(--card)" data-close>×</button></div><form id="transferForm" class="grid gap-3">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label>Cuenta de origen</label><select name="cuenta_origen" required><option value="">Selecciona origen</option>${accOptions}</select></div><div><label>Cuenta de destino</label><select name="cuenta_destino" required><option value="">Selecciona destino</option>${accOptions}</select></div></div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label>Monto a mover</label><input name="monto" type="number" step="0.01" min="0.01" required></div><div><label>Fecha</label><input name="fecha" type="date" required value="${today()}"></div></div>
      <button class="h-10 rounded-xl font-bold mt-2" style="background:var(--primary);color:var(--primary-foreground)" type="submit">Confirmar transferencia</button></form>`);
    $('[data-close]',m).onclick=closeModal;
    $('#transferForm',m).onsubmit=async(e)=>{
      e.preventDefault(); const fd=Object.fromEntries(new FormData(e.target).entries());
      if(fd.cuenta_origen === fd.cuenta_destino){ toast('El origen y destino deben ser diferentes.', 'danger'); return; }
      try{ const btn=e.target.querySelector('button[type=submit]'); await withLoading(btn,async()=>{ await api('transactions.php?action=transfer',{method:'POST',body:JSON.stringify(fd)}); closeModal(); await loadAll(); render(); toast('Transferencia exitosa'); }); }catch(err){toast(err.message,'danger');}
    };
  }
  /* === Loan Modal === */
  function openLoanModal(rec=null){
    const expenses=catsBy('expense');
    const bankOptions = state.banks.map(b=>`<option value="${b.id}" ${+rec?.banco_id===+b.id?'selected':''}>${esc(b.nombre)}</option>`).join('');
    const m=modal(`<div class="flex justify-between items-center mb-4"><h3 class="m-0">${rec?'Editar':'Nueva'} deuda bancaria</h3><button class="w-8 h-8 rounded-xl border grid place-items-center" style="border-color:var(--border);background:var(--card)" data-close>×</button></div><form id="loanForm" class="grid gap-3">
      <div><label>Motivo / Nombre del préstamo</label><input name="nombre" required value="${esc(rec?.nombre||'')}" placeholder="Ej: Crédito Hipotecario"></div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label>Banco</label><select name="banco_id"><option value="">Selecciona banco</option>${bankOptions}<option value="__new__">+ Crear nuevo banco</option></select></div>
        <div id="newBankBoxL" class="hidden"><label>Nombre del nuevo banco</label><input name="nuevo_banco" placeholder="Ej: Scotiabank"></div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div><label>Monto total prestado</label><input name="monto_total" type="number" step="0.01" min="0.01" required value="${rec?esc(rec.monto_total):''}"></div>
        <div><label>N° de Cuotas totales</label><input name="cuotas_total" type="number" min="1" required value="${rec?esc(rec.cuotas_total):''}"></div>
        <div><label>Cuotas ya pagadas</label><input name="cuotas_pagadas" type="number" min="0" value="${rec?esc(rec.cuotas_pagadas):'0'}"></div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label>Cuota mensual (S/)</label><input name="cuota_mensual" type="number" step="0.01" min="0.01" value="${rec?esc(rec.cuota_mensual):''}" placeholder="Auto (Monto/Cuotas)"></div>
        <div><label>Fecha del 1er pago</label><input name="fecha_inicio" type="date" required value="${esc(rec?.fecha_inicio||today())}"></div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label>Categoría contable</label><select name="categoria">${expenses.map(c=>`<option ${rec?.categoria===c.nombre?'selected':''}>${esc(c.nombre)}</option>`).join('')}</select></div>
        <div><label>Notas / Tasa</label><input name="notas" value="${esc(rec?.notas||'')}" placeholder="Detalles de interés..."></div>
      </div>
      <input type="hidden" name="tipo" value="loan">
      <button class="h-10 rounded-xl font-bold mt-2" style="background:var(--primary);color:var(--primary-foreground)" type="submit">${rec?'Guardar cambios':'Crear deuda bancaria'}</button></form>`);
    
    const form=$('#loanForm',m), bankSel=form.banco_id, newBankBox=$('#newBankBoxL',m);
    bankSel.onchange=()=>newBankBox.classList.toggle('hidden', bankSel.value!=='__new__');
    if(rec?.banco_id) bankSel.value=String(rec.banco_id);
    $('[data-close]',m).onclick=closeModal;
    form.onsubmit=async(e)=>{
      e.preventDefault(); const fd=Object.fromEntries(new FormData(form).entries());
      ['monto_total','cuotas_total','cuotas_pagadas','cuota_mensual'].forEach(k=>{ if(fd[k]!=='') fd[k]=Number(fd[k]); });
      try{ const btn=e.target.querySelector('button[type=submit]'); await withLoading(btn,async()=>{
        if(fd.banco_id==='__new__'){ const nb=String(fd.nuevo_banco||'').trim(); if(!nb){toast('Ingresa el nombre del banco.','danger');return;} const created=await api('banks.php',{method:'POST',body:JSON.stringify({nombre:nb})}); fd.banco_id=created.id; } 
        if(!fd.banco_id){toast('Selecciona un banco.','danger');return;} fd.banco_id=Number(fd.banco_id); delete fd.nuevo_banco;
        await api(`recurring.php${rec?'?id='+rec.id:''}`,{method:rec?'PUT':'POST',body:JSON.stringify(fd)}); closeModal(); await loadAll(); render(); toast('Deuda bancaria guardada');
      }); }catch(err){toast(err.message,'danger');}
    };
  }

  /* === Transaction Modal === */
  function openTxModal(tx=null){
    const income=catsBy('income'), expense=catsBy('expense'); const tipo=tx?.tipo||'expense';
    const cardOptions = state.creditCards.map(c=>`<option value="${c.id}">${esc(creditCardLabel(c))}</option>`).join('');
    const accOptions = state.accounts.map(a=>`<option value="${a.id}" ${tx?.cuenta_id==a.id?'selected':''}>${esc(a.nombre)}</option>`).join('');
    const m=modal(`<div class="flex justify-between items-center mb-4"><h3 class="m-0">${tx?'Editar':'Nueva'} transacción</h3><button class="w-8 h-8 rounded-xl border grid place-items-center" style="border-color:var(--border);background:var(--card)" data-close>×</button></div><form id="txForm" class="grid gap-3">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label>Tipo</label><select name="tipo"><option value="expense" ${tipo==='expense'?'selected':''}>Gasto</option><option value="income" ${tipo==='income'?'selected':''}>Ingreso</option></select></div><div><label>Categoría</label><select name="categoria"></select></div></div>
      <div id="paymentMethodBox"><label>Forma de registro</label><select name="metodo_pago"><option value="cash">Cuenta / Efectivo</option><option value="creditcard">Tarjeta de crédito</option></select></div>
      <div id="accountBox"><label>Cuenta de origen/destino</label><select name="cuenta_id"><option value="">Selecciona una cuenta</option>${accOptions}</select></div>
      <div id="creditPurchaseBox" class="hidden"><div class="px-3 py-2.5 rounded-xl text-sm border bg-green-500/10 border-green-500/25 text-green-500 mb-3">La compra con tarjeta se programará como deuda.</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label>Tarjeta</label><select name="tarjeta_id"><option value="">Selecciona tarjeta</option>${cardOptions}</select></div><div><label>Tipo de pago</label><select name="tipo_pago_tarjeta"><option value="direct">Pago directo próximo mes</option><option value="installments">En cuotas</option></select></div></div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3"><div id="installmentsBox" class="hidden"><label>Cuotas</label><input name="cuotas_tarjeta" type="number" min="2" value="2"></div><div><label>Primer pago</label><input name="fecha_primer_pago" type="date" value="${nextMonthDate()}"></div></div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label>Monto</label><input name="monto" type="number" step="0.01" min="0.01" required value="${tx?esc(tx.monto):''}"></div><div><label>Fecha</label><input name="fecha" type="date" required value="${esc(tx?.fecha||today())}"></div></div>
      <div><label>Descripción</label><input name="descripcion" value="${esc(tx?.descripcion||'')}" placeholder="Ej: Almuerzo"></div><button class="h-10 rounded-xl font-bold" style="background:var(--primary);color:var(--primary-foreground)" type="submit">${tx?'Guardar':'Registrar'}</button></form>`);
    const form=$('#txForm',m), catSel=form.categoria, paymentBox=$('#paymentMethodBox',m), creditBox=$('#creditPurchaseBox',m), installmentsBox=$('#installmentsBox',m), accountBox=$('#accountBox',m);
    function fill(){ const list=form.tipo.value==='income'?income:expense; catSel.innerHTML=list.map(c=>`<option ${tx?.categoria===c.nombre?'selected':''}>${esc(c.nombre)}</option>`).join('')||'<option>Otros gastos</option>'; syncCreditBox(); }
    function syncCreditBox(){ 
        const isExpense = form.tipo.value === 'expense' && !tx; 
        paymentBox.classList.toggle('hidden', !isExpense); 
        const method = isExpense ? form.metodo_pago.value : 'cash';
        const isCard = method === 'creditcard'; 
        creditBox.classList.toggle('hidden', !isCard); 
        installmentsBox.classList.toggle('hidden', !(isCard && form.tipo_pago_tarjeta.value === 'installments')); 
        accountBox.classList.toggle('hidden', isCard);
        form.cuenta_id.required = !isCard;
        if(isCard && form.tarjeta_id.value) form.fecha_primer_pago.value = paymentDayDate(form.tarjeta_id.value, form.fecha.value || today()); 
    }
    form.tipo.onchange=fill; form.metodo_pago?.addEventListener('change',syncCreditBox); form.tipo_pago_tarjeta?.addEventListener('change',syncCreditBox); form.tarjeta_id?.addEventListener('change',syncCreditBox);
    form.fecha?.addEventListener('change',()=>{ if(form.metodo_pago?.value==='creditcard'&&form.tarjeta_id?.value) form.fecha_primer_pago.value=paymentDayDate(form.tarjeta_id.value,form.fecha.value||today()); });
    fill(); $('[data-close]',m).onclick=closeModal;
    form.onsubmit=async(e)=>{ e.preventDefault(); const fd=Object.fromEntries(new FormData(form).entries()); fd.monto=Number(fd.monto); if(fd.tipo!=='expense'||tx) fd.metodo_pago='cash';
      const method = fd.tipo === 'expense' && !tx ? fd.metodo_pago : 'cash';
      if(method === 'cash'){
          if(!state.accounts.length){toast('Primero crea una cuenta.','danger');return;} 
          if(!fd.cuenta_id){toast('Selecciona una cuenta de origen/destino.','danger');return;} 
          fd.cuenta_id=Number(fd.cuenta_id); 
          } else { delete fd.cuenta_id; }
      if(fd.metodo_pago==='creditcard'){ if(!state.creditCards.length){toast('Primero crea una tarjeta.','danger');return;} if(!fd.tarjeta_id){toast('Selecciona una tarjeta.','danger');return;} fd.tarjeta_id=Number(fd.tarjeta_id); fd.cuotas_tarjeta=fd.tipo_pago_tarjeta==='installments'?Number(fd.cuotas_tarjeta||0):1; if(fd.tipo_pago_tarjeta==='installments'&&fd.cuotas_tarjeta<2){toast('Mínimo 2 cuotas.','danger');return;} }
      try{ const btn=e.target.querySelector('button[type=submit]'); await withLoading(btn,async()=>{ 
          const res=await api(`transactions.php${tx?'?id='+tx.id:''}`,{method:tx?'PUT':'POST',body:JSON.stringify(fd)}); 
          closeModal(); await loadAll(); render(); toast(res.scheduled_credit_card?'Compra programada como deuda de tarjeta':'Transacción guardada'); 
      }); }catch(err){toast(err.message,'danger');} };
  }

  /* === Category Modal === */
  function openCatModal(cat=null){
    const m=modal(`<div class="flex justify-between items-center mb-4"><h3 class="m-0">${cat?'Editar':'Nueva'} categoría</h3><button class="w-8 h-8 rounded-xl border grid place-items-center" style="border-color:var(--border);background:var(--card)" data-close>×</button></div><form id="catForm" class="grid gap-3"><div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label>Tipo</label><select name="tipo"><option value="expense" ${cat?.tipo==='expense'?'selected':''}>Gasto</option><option value="income" ${cat?.tipo==='income'?'selected':''}>Ingreso</option></select></div><div><label>Icono</label><input name="icono" maxlength="8" value="${esc(cat?.icono||'📦')}"></div></div><div><label>Nombre</label><input name="nombre" required placeholder="Ej: Mascota" value="${esc(cat?.nombre||'')}"></div><button class="h-10 rounded-xl font-bold mt-2" style="background:var(--primary);color:var(--primary-foreground)" type="submit">${cat?'Guardar':'Agregar'}</button></form>`);
    $('[data-close]',m).onclick=closeModal;
    $('#catForm',m).onsubmit=async(e)=>{ e.preventDefault(); const fd=Object.fromEntries(new FormData(e.target).entries()); const btn=e.target.querySelector('button[type=submit]'); try{ await withLoading(btn,async()=>{ await api(`categories.php${cat?'?id='+cat.id:''}`,{method:cat?'PUT':'POST',body:JSON.stringify(fd)}); closeModal(); await loadAll(); render(); toast(cat?'Categoría actualizada':'Categoría creada'); }); }catch(err){toast(err.message,'danger');} };
  }

  /* === Credit Card Modal === */
  function openCreditCardModal(card=null){
    const m=modal(`<div class="flex justify-between items-center mb-4"><h3 class="m-0">${card?'Editar':'Nueva'} tarjeta de crédito</h3><button class="w-8 h-8 rounded-xl border grid place-items-center" style="border-color:var(--border);background:var(--card)" data-close>×</button></div><form id="creditCardForm" class="grid gap-3">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label>Nombre</label><input name="nombre" required maxlength="120" value="${esc(card?.nombre||'')}" placeholder="Ej: Visa BCP"></div><div><label>Banco</label><input name="banco_nombre" maxlength="120" value="${esc(card?.banco_nombre||'')}" placeholder="Ej: BCP, BBVA"></div></div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3"><div><label>Últimos 4</label><input name="ultimos4" inputmode="numeric" maxlength="4" value="${esc(card?.ultimos4||'')}" placeholder="1234"></div><div><label>Día pago</label><input name="dia_pago" type="number" min="1" max="28" value="${esc(card?.dia_pago||'15')}"></div><div><label>Límite</label><input name="limite_credito" type="number" step="0.01" min="0" value="${esc(card?.limite_credito||'')}"></div></div>
      <div><label>Color de tarjeta</label><input type="color" name="color" value="${esc(card?.color||'#2F6BFF')}" class="w-full h-10 p-1 rounded-lg cursor-pointer" style="background:var(--card);border:1px solid var(--input)"></div>
      <button class="h-10 rounded-xl font-bold mt-2" style="background:var(--primary);color:var(--primary-foreground)" type="submit">${card?'Guardar':'Crear tarjeta'}</button></form>`);
    $('[data-close]',m).onclick=closeModal;
    $('#creditCardForm',m).onsubmit=async(e)=>{ e.preventDefault(); const fd=Object.fromEntries(new FormData(e.target).entries()); fd.limite_credito=fd.limite_credito===''?0:Number(fd.limite_credito); fd.dia_pago=fd.dia_pago===''?15:Number(fd.dia_pago); try{ const btn=e.target.querySelector('button[type=submit]'); await withLoading(btn,async()=>{ await api(`credit_cards.php${card?'?id='+card.id:''}`,{method:card?'PUT':'POST',body:JSON.stringify(fd)}); closeModal(); await loadAll(); render(); toast('Tarjeta guardada'); }); }catch(err){toast(err.message,'danger');} };
  }

  /* === Recurring Modal === */
  function openRecModal(rec=null, forcedType=null){
    const type=forcedType||rec?.tipo||'loan', expenses=catsBy('expense');
    const bankOptions = state.banks.map(b=>`<option value="${b.id}" ${+rec?.banco_id===+b.id?'selected':''}>${esc(b.nombre)}</option>`).join('');
    const creditCardOptions = state.creditCards.map(c=>`<option value="${c.id}" ${+rec?.tarjeta_id===+c.id?'selected':''}>${esc(creditCardLabel(c))}</option>`).join('');
    const m=modal(`<div class="flex justify-between items-center mb-4"><h3 class="m-0">${rec?'Editar':'Nuevo'} recurrente</h3><button class="w-8 h-8 rounded-xl border grid place-items-center" style="border-color:var(--border);background:var(--card)" data-close>×</button></div><form id="recForm" class="grid gap-3">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label>Tipo</label><select name="tipo"><option value="loan" ${type==='loan'?'selected':''}>Préstamo / deuda bancaria</option><option value="creditcard" ${type==='creditcard'?'selected':''}>Tarjeta</option><option value="subscription" ${type==='subscription'?'selected':''}>Pago fijo mensual</option></select></div><div><label>Categoría</label><select name="categoria">${expenses.map(c=>`<option ${rec?.categoria===c.nombre?'selected':''}>${esc(c.nombre)}</option>`).join('')}</select></div></div>
      <div id="bankBox" class="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label>Banco</label><select name="banco_id"><option value="">Selecciona banco</option>${bankOptions}<option value="__new__">+ Crear nuevo banco</option></select></div><div id="newBankBox" class="hidden"><label>Nuevo banco</label><input name="nuevo_banco" value="" placeholder="Ej: BCP, BBVA"></div></div>
      <div id="creditCardBox" class="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label>Tarjeta</label><select name="tarjeta_id"><option value="">Selecciona tarjeta</option>${creditCardOptions}</select></div></div>
      <div><label>Nombre</label><input name="nombre" required value="${esc(rec?.nombre||'')}" placeholder="Ej: Préstamo personal"></div>
      <div id="cuotasBox" class="grid grid-cols-1 sm:grid-cols-3 gap-3"><div><label>Monto total</label><input name="monto_total" type="number" step="0.01" min="0.01" value="${rec?esc(rec.monto_total):''}"></div><div><label>Cuotas total</label><input name="cuotas_total" type="number" min="1" value="${rec?esc(rec.cuotas_total):''}"></div><div><label>Cuotas pagadas</label><input name="cuotas_pagadas" type="number" min="0" value="${rec?esc(rec.cuotas_pagadas):'0'}"></div></div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label>Cuota mensual</label><input name="cuota_mensual" type="number" step="0.01" min="0.01" value="${rec?esc(rec.cuota_mensual):''}" placeholder="Auto"></div><div><label>Fecha inicio</label><input name="fecha_inicio" type="date" required value="${esc(rec?.fecha_inicio||today())}"></div></div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label>Nombre tarjeta</label><input name="nombre_tarjeta" value="${esc(rec?.nombre_tarjeta||'')}" placeholder="Solo si aplica"></div><div><label>Notas</label><input name="notas" value="${esc(rec?.notas||'')}" placeholder="Opcional"></div></div>
      <button class="h-10 rounded-xl font-bold" style="background:var(--primary);color:var(--primary-foreground)" type="submit">${rec?'Guardar':'Registrar'}</button></form>`);
    const form=$('#recForm',m), tipoSel=form.tipo, bankBox=$('#bankBox',m), bankSel=form.banco_id, newBankBox=$('#newBankBox',m), creditCardBox=$('#creditCardBox',m), cardSel=form.tarjeta_id;
    if(rec?.banco_id) bankSel.value=String(rec.banco_id);
    if(rec?.tarjeta_id) cardSel.value=String(rec.tarjeta_id);
    function syncBoxes(){ const isLoan=tipoSel.value==='loan'; const isCard=tipoSel.value==='creditcard'; const isSub=tipoSel.value==='subscription'; bankBox.classList.toggle('hidden',!isLoan); creditCardBox.classList.toggle('hidden',!isCard); newBankBox.classList.toggle('hidden',!(isLoan&&bankSel.value==='__new__')); $('#cuotasBox',m).classList.toggle('hidden',isSub); form.monto_total.required=!isSub; form.cuotas_total.required=!isSub; form.cuota_mensual.required=isSub; form.monto_total.disabled=isSub; form.cuotas_total.disabled=isSub; }
    tipoSel.onchange=syncBoxes; bankSel.onchange=syncBoxes; syncBoxes();
    $('[data-close]',m).onclick=closeModal;
    form.onsubmit=async(e)=>{ e.preventDefault(); const fd=Object.fromEntries(new FormData(form).entries());
      ['monto_total','cuotas_total','cuotas_pagadas','cuota_mensual'].forEach(k=>{ if(fd[k]!=='') fd[k]=Number(fd[k]); });
      try{ const btn=e.target.querySelector('button[type=submit]'); await withLoading(btn,async()=>{
        if(fd.tipo==='loan'){ if(fd.banco_id==='__new__'){ const nb=String(fd.nuevo_banco||'').trim(); if(!nb){toast('Ingresa el nombre del banco.','danger');return;} const created=await api('banks.php',{method:'POST',body:JSON.stringify({nombre:nb})}); fd.banco_id=created.id; } if(!fd.banco_id){toast('Selecciona un banco.','danger');return;} fd.banco_id=Number(fd.banco_id); } else { fd.banco_id=null; }
        if(fd.tipo==='creditcard'){ fd.tarjeta_id=fd.tarjeta_id?Number(fd.tarjeta_id):null; if(fd.tarjeta_id&&!fd.nombre_tarjeta){ const c=creditCardById(fd.tarjeta_id); if(c) fd.nombre_tarjeta=creditCardLabel(c); } } else { fd.tarjeta_id=null; }
        delete fd.nuevo_banco;
        await api(`recurring.php${rec?'?id='+rec.id:''}`,{method:rec?'PUT':'POST',body:JSON.stringify(fd)}); closeModal(); await loadAll(); render(); toast('Recurrente guardado');
      }); }catch(err){toast(err.message,'danger');} };
  }

  /* === CRUD Actions === */
  async function del(file,id){ if(!await customConfirm({title:'Eliminar registro',message:'¿Estás seguro? Esta acción no se puede deshacer.',confirmText:'Sí, eliminar',danger:true})) return; try{ await api(`${file}?id=${id}`,{method:'DELETE'}); await loadAll(); render(); toast('Eliminado'); }catch(err){toast(err.message,'danger');} }
  function payRec(id){ 
    if(!state.accounts.length){ toast('Primero crea una cuenta para pagar.', 'danger'); return; }
    const accOptions = state.accounts.map(a=>`<option value="${a.id}">${esc(a.nombre)}</option>`).join('');
    const m = modal(`<div class="flex justify-between items-center mb-4"><h3 class="m-0">Pagar cuota</h3><button class="w-8 h-8 rounded-xl border grid place-items-center" style="border-color:var(--border);background:var(--card)" data-close>×</button></div><form id="payRecForm" class="grid gap-3"><p class="text-sm m-0 mb-1" style="color:var(--muted-foreground)">Se registrará un gasto descontando de la cuenta seleccionada.</p><div><label>Cuenta de origen</label><select name="cuenta_id" required><option value="">Selecciona cuenta</option>${accOptions}</select></div><button class="h-10 rounded-xl font-bold mt-2" style="background:var(--primary);color:var(--primary-foreground)" type="submit">Confirmar pago</button></form>`);
    $('[data-close]', m).onclick = closeModal;
    $('#payRecForm', m).onsubmit = async(e) => {
        e.preventDefault(); const fd=Object.fromEntries(new FormData(e.target).entries());
        if(!fd.cuenta_id){ toast('Selecciona una cuenta.', 'danger'); return; }
        try{ const btn=e.target.querySelector('button[type=submit]'); await withLoading(btn,async()=>{ await api(`recurring.php?action=pay&id=${id}`,{method:'POST',body:JSON.stringify({cuenta_id: Number(fd.cuenta_id)})}); closeModal(); await loadAll(); render(); toast('Cuota pagada y descontada de la cuenta'); }); }catch(err){toast(err.message,'danger');}
    };
  }
  async function unpayRec(id){ if(!await customConfirm({title:'Desmarcar última cuota',message:'Se desmarcará la última cuota y se eliminará el gasto generado. ¿Continuar?',confirmText:'Sí, desmarcar',danger:true})) return; try{ await api(`recurring.php?action=unpay&id=${id}`,{method:'POST',body:'{}'}); await loadAll(); render(); toast('Cuota desmarcada y gasto eliminado'); }catch(err){toast(err.message,'danger');} }

  boot();
})();
