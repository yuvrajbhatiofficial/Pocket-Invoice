/*
 * Pocket Invoice app screens. Uses PICore from core.js.
 * Everything is kept in this browser's storage. Nothing is sent anywhere.
 */
(function () {
  'use strict';
  var Core = window.PICore;
  var KEY = 'pocketinvoice_data_v1';
  var APP_NAME = 'Pocket Invoice';

  // ---------------------------------------------------------------- basics
  var html = document.documentElement;
  var view = document.getElementById('view');
  var scroller = document.getElementById('scroll');
  var bar = document.getElementById('bar');
  var data = load();
  var state = { view: 'invoices', id: '', seg: 'all', pseg: 'all', q: '', from: '', edit: null, editKind: '', settingsPart: '' };
  var bizVer = 1, pdfCache = { key: '', file: null, blob: null };
  var logoImg = null;

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function opt(v, label, sel) { return '<option value="' + esc(v) + '"' + (String(v) === String(sel) ? ' selected' : '') + '>' + esc(label === undefined ? v : label) + '</option>'; }
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.style.display = 'none'; }, 3200);
  }
  function closest(el, sel) {
    while (el && el !== document) { if (el.matches && el.matches(sel)) return el; el = el.parentNode; }
    return null;
  }
  function findInvoice(id) { for (var i = 0; i < data.invoices.length; i++) if (data.invoices[i].id === id) return data.invoices[i]; return null; }
  function findProposal(id) { for (var i = 0; i < data.proposals.length; i++) if (data.proposals[i].id === id) return data.proposals[i]; return null; }
  function findService(id) { for (var i = 0; i < data.services.length; i++) if (data.services[i].id === id) return data.services[i]; return null; }
  function curDoc() { return state.view === 'proposal' ? findProposal(state.id) : findInvoice(state.id); }
  function findClient(id) { for (var i = 0; i < data.clients.length; i++) if (data.clients[i].id === id) return data.clients[i]; return null; }
  function bizCur() { return Core.curOf(data.biz); }
  function money(n, cur) { return Core.money(n, cur || bizCur()); }
  function date(iso) { return Core.fmtDate(iso, data.biz.dateStyle); }
  function initials(name) {
    var p = String(name || '?').trim().split(/\s+/);
    return ((p[0] || '?').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase();
  }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  var STATUS_LABEL = { draft: 'Draft', sent: 'Sent', overdue: 'Overdue', paid: 'Paid', accepted: 'Accepted', declined: 'Declined', expired: 'Expired' };

  var I = {
    doc: '<svg class="ic" viewBox="0 0 24 24"><path d="M7 3.5h10v17l-2.5-1.6-2.5 1.6-2.5-1.6L7 20.5z"/><path d="M9.5 8h5M9.5 11.5h5M9.5 15h3"/></svg>',
    people: '<svg class="ic" viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 19.5c.8-3.3 3.4-5 6.5-5s5.7 1.7 6.5 5"/><path d="M15.5 5.2a3.3 3.3 0 0 1 0 6.6M18 14.8c1.9.6 3.1 2.2 3.5 4.7"/></svg>',
    gear: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2L5.5 5.5"/></svg>',
    chev: '<svg class="ic sm chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
    search: '<svg class="ic sm" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/></svg>',
    share: '<svg class="ic sm" viewBox="0 0 24 24"><path d="M12 3.5v11M8 7.5l4-4 4 4"/><path d="M6.5 11H6a1.5 1.5 0 0 0-1.5 1.5v6A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 18 11h-.5"/></svg>',
    phone: '<svg class="ic sm" viewBox="0 0 24 24"><path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"/></svg>',
    chat: '<svg class="ic sm" viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-11.6 7.1L4 20l1.4-4.2A8 8 0 1 1 20 11.5z"/></svg>',
    prop: '<svg class="ic" viewBox="0 0 24 24"><rect x="5" y="4.5" width="14" height="16" rx="2"/><path d="M9 4.5V3.5h6v1"/><path d="M8.5 10.5l1.5 1.5 3-3M8.5 16h7"/></svg>',
    mail: '<svg class="ic sm" viewBox="0 0 24 24"><rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/></svg>'
  };

  // ---------------------------------------------------------------- storage
  function load() {
    var raw = '';
    try { raw = localStorage.getItem(KEY) || ''; } catch (e) { raw = ''; }
    if (!raw) return Core.emptyData();
    try { return Core.cleanData(raw); }
    catch (e) {
      try { localStorage.setItem(KEY + '_unreadable_' + Date.now(), raw); } catch (e2) { /* full */ }
      return Core.emptyData();
    }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch (e) {
      toast('Storage is full. Export a backup, then try a smaller logo.');
      return false;
    }
  }
  function askPersist() {
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* not supported */ }
  }

  // ---------------------------------------------------------------- theme and layout
  var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function applyTheme() {
    var t = data.prefs.theme, dark = t === 'dark' || (t === 'auto' && darkQuery && darkQuery.matches);
    html.setAttribute('data-theme', dark ? 'dark' : 'light');
    var m = document.getElementById('themeColor');
    if (m) m.setAttribute('content', dark ? '#000000' : '#f2f2f7');
  }
  if (darkQuery) {
    if (darkQuery.addEventListener) darkQuery.addEventListener('change', applyTheme);
    else if (darkQuery.addListener) darkQuery.addListener(applyTheme);
  }
  function applyLayout() {
    html.style.setProperty('--appH', window.innerHeight + 'px');
    var l = window.innerWidth >= 900 ? 'desk' : 'phone';
    if (html.getAttribute('data-l') !== l) { html.setAttribute('data-l', l); if (state.view === 'invoice') render(); }
  }
  window.addEventListener('resize', function () { clearTimeout(applyLayout.t); applyLayout.t = setTimeout(applyLayout, 120); });

  // ---------------------------------------------------------------- logo
  function loadLogo() {
    logoImg = null;
    if (!data.biz.logo) return;
    var img = new Image();
    img.onload = function () { logoImg = img; bizVer++; if (state.view === 'invoice') drawPreview(); };
    img.src = data.biz.logo;
  }

  // ---------------------------------------------------------------- navigation
  var TABS = [['invoices', 'Invoices', I.doc], ['proposals', 'Proposals', I.prop], ['clients', 'Clients', I.people], ['settings', 'Settings', I.gear]];
  function navHtml(cls) {
    var top = { invoice: 'invoices', proposal: 'proposals', client: 'clients', services: 'settings' }[state.view] || state.view;
    return TABS.map(function (t) {
      return '<button type="button" class="' + cls + (top === t[0] ? ' on' : '') + '" data-go="' + t[0] + '">' + t[2] + '<span>' + t[1] + '</span></button>';
    }).join('');
  }
  function go(v, id, from) {
    state.view = v; state.id = id || ''; state.from = from || '';
    render();
    scroller.scrollTop = 0;
  }
  function title() {
    if (state.view === 'invoice') { var i = findInvoice(state.id); return i ? i.number : 'Invoice'; }
    if (state.view === 'client') { var c = findClient(state.id); return c ? c.name : 'Client'; }
    if (state.view === 'proposal') { var p = findProposal(state.id); return p ? p.number : 'Proposal'; }
    return { clients: 'Clients', settings: 'Settings', proposals: 'Proposals', services: 'Services' }[state.view] || 'Invoices';
  }
  function render() {
    document.getElementById('tabs').innerHTML = navHtml('');
    document.getElementById('sideNav').innerHTML = navHtml('sItem');
    var vw = state.view, detail = /^(invoice|client|proposal|services)$/.test(vw);
    document.getElementById('backBtn').classList.toggle('hide', !detail);
    document.getElementById('barLeftPad').classList.toggle('hide', detail);
    document.getElementById('backLabel').textContent = state.from === 'client' ? 'Client' : state.from === 'proposal' ? 'Proposal' : { invoice: 'Invoices', proposal: 'Proposals', services: 'Settings' }[vw] || 'Clients';
    document.getElementById('addBtn').classList.toggle('hide', !/^(invoices|clients|proposals|services)$/.test(vw));
    document.getElementById('editBtn').classList.toggle('hide', !(vw === 'invoice' || vw === 'client' || vw === 'proposal'));
    document.getElementById('barTitle').textContent = title();
    if (vw === 'invoice') return renderInvoice();
    if (vw === 'proposal') return renderProposal();
    if (vw === 'proposals') return renderProposals();
    if (vw === 'services') return renderServices();
    if (state.view === 'client') return renderClient();
    if (state.view === 'clients') return renderClients();
    if (state.view === 'settings') return renderSettings();
    return renderInvoices();
  }
  scroller.addEventListener('scroll', function () { bar.classList.toggle('scrolled', scroller.scrollTop > 30); });

  // ---------------------------------------------------------------- invoices list
  function sameCur(inv) { return !inv.cur || inv.cur.code === data.biz.currency; }
  function totals() {
    var t = { unpaid: 0, unpaidN: 0, overdue: 0, overdueN: 0, paidMonth: 0, paidMonthN: 0, other: false };
    var month = Core.today().slice(0, 7);
    data.invoices.forEach(function (inv) {
      if (!sameCur(inv)) { t.other = true; return; }
      var s = Core.statusOf(inv), tot = Core.compute(inv).total;
      if (s === 'sent' || s === 'overdue') { t.unpaid += tot; t.unpaidN++; }
      if (s === 'overdue') { t.overdue += tot; t.overdueN++; }
      if (s === 'paid' && String(inv.paidOn).slice(0, 7) === month) { t.paidMonth += tot; t.paidMonthN++; }
    });
    return t;
  }
  function sorted(list) {
    return list.slice().sort(function (a, b) {
      return (b.issue || '').localeCompare(a.issue || '') || (b.created || 0) - (a.created || 0);
    });
  }
  function invCell(inv, from) {
    var s = Core.statusOf(inv), c = Core.compute(inv), who = inv.client && inv.client.name ? inv.client.name : 'No client';
    var when = s === 'paid' ? 'Paid ' + date(inv.paidOn) : s === 'draft' ? date(inv.issue) : 'Due ' + date(inv.due);
    return '<button type="button" class="cell tap" data-open="' + esc(inv.id) + '"' + (from ? ' data-from="' + from + '"' : '') + '>' +
      '<div class="grow"><div class="t trunc">' + esc(who) + '</div><div class="t2 trunc">' + esc(inv.number) + ' · ' + esc(when) + '</div></div>' +
      '<div class="right"><div class="t num">' + esc(Core.money(c.total, c.cur)) + '</div><span class="tag ' + s + '">' + STATUS_LABEL[s] + '</span></div>' + I.chev + '</button>';
  }
  function invListHtml() {
    var q = state.q.trim().toLowerCase();
    var list = sorted(data.invoices).filter(function (inv) {
      var s = Core.statusOf(inv);
      if (state.seg === 'unpaid' && s !== 'sent' && s !== 'overdue') return false;
      if (state.seg === 'paid' && s !== 'paid') return false;
      if (state.seg === 'draft' && s !== 'draft') return false;
      if (!q) return true;
      var hay = [inv.number, inv.client && inv.client.name, inv.client && inv.client.company].concat((inv.items || []).map(function (i) { return i.d; })).join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
    return list.length ? list.map(function (i) { return invCell(i); }).join('') : '<p class="empty">Nothing here.</p>';
  }
  function renderInvoices() {
    var t = totals(), all = data.invoices;
    var h = '<h1 class="large">Invoices</h1>';
    if (!data.biz.name) h += '<p class="sub">Start with your business details in <a href="#" data-go="settings">Settings</a>, so they show on every bill.</p>';
    else h += '<p class="sub">' + esc(data.biz.name) + '</p>';
    if (!all.length) {
      h += '<div class="group pad"><div class="t" style="font-weight:600">No invoices yet</div><p class="muted" style="margin:6px 0 4px">Pick a client, add what you did and the price. You get a clean PDF you can send on WhatsApp.</p>' +
        '<div class="btns"><button type="button" class="btn primary" data-act="newInvoice">New invoice</button>' +
        (data.clients.length ? '' : '<button type="button" class="btn" data-act="sample">Try with sample data</button>') + '</div></div>';
      view.innerHTML = h; return;
    }
    h += '<div class="tiles">' +
      '<div class="tile"><div class="lb">Unpaid</div><div class="v">' + esc(money(t.unpaid)) + '</div><div class="d">' + t.unpaidN + ' invoice' + (t.unpaidN === 1 ? '' : 's') + '</div></div>' +
      '<div class="tile"><div class="lb">Overdue</div><div class="v" style="color:' + (t.overdueN ? 'var(--orange)' : 'inherit') + '">' + esc(money(t.overdue)) + '</div><div class="d">' + t.overdueN + ' invoice' + (t.overdueN === 1 ? '' : 's') + '</div></div>' +
      '<div class="tile"><div class="lb">Paid this month</div><div class="v" style="color:var(--green)">' + esc(money(t.paidMonth)) + '</div><div class="d">' + t.paidMonthN + ' invoice' + (t.paidMonthN === 1 ? '' : 's') + '</div></div></div>';
    if (t.other) h += '<p class="foot">Totals count only invoices in ' + esc(data.biz.currency) + '.</p>';
    h += '<div class="seg" role="tablist">' + [['all', 'All'], ['unpaid', 'Unpaid'], ['paid', 'Paid'], ['draft', 'Drafts']].map(function (s) {
      return '<button type="button" data-seg="' + s[0] + '" class="' + (state.seg === s[0] ? 'on' : '') + '">' + s[1] + '</button>';
    }).join('') + '</div>';
    h += '<label class="search">' + I.search + '<input type="search" id="q" placeholder="Search client, number or item" value="' + esc(state.q) + '"></label>';
    h += '<div class="group" id="invList">' + invListHtml() + '</div>';
    view.innerHTML = h;
  }

  // ---------------------------------------------------------------- invoice detail
  function pdfKey(inv) { return inv.id + ':' + inv.updated + ':' + bizVer + ':' + (logoImg ? 1 : 0); }
  function measureCtx() {
    if (!measureCtx.c) measureCtx.c = document.createElement('canvas').getContext('2d');
    return measureCtx.c;
  }
  function env() { return { measure: measureCtx(), logo: logoImg }; }
  function buildPdf(inv) {
    var key = pdfKey(inv);
    if (pdfCache.key === key && pdfCache.blob) return pdfCache;
    var r = Core.renderPdf(inv, data.biz, env(), function (w, h) {
      var c = document.createElement('canvas'); c.width = w; c.height = h; return c;
    }, function (c) { return c.toDataURL('image/jpeg', 0.9); });
    var blob = new Blob([r.bytes], { type: 'application/pdf' }), file = null;
    try { file = new File([blob], Core.fileName(inv), { type: 'application/pdf' }); } catch (e) { file = null; }
    pdfCache = { key: key, blob: blob, file: file, name: Core.fileName(inv) };
    return pdfCache;
  }
  function drawPreview() {
    var inv = curDoc(), box = document.getElementById('pages');
    if (!inv || !box) return;
    var lay = Core.layout(inv, data.biz, env());
    var w = Math.min(box.clientWidth || 360, 640), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var scale = w / lay.W * dpr;
    box.innerHTML = '';
    lay.pages.forEach(function (p, i) {
      var c = document.createElement('canvas');
      c.width = Math.round(lay.W * scale); c.height = Math.round(lay.H * scale);
      c.setAttribute('aria-label', 'Page ' + (i + 1));
      Core.drawPage(c.getContext('2d'), lay, i, scale);
      box.appendChild(c);
    });
    // get the PDF ready, so Share opens straight away when tapped
    clearTimeout(drawPreview.t);
    drawPreview.t = setTimeout(function () { try { if (curDoc()) buildPdf(curDoc()); } catch (e) { /* made again on tap */ } }, 60);
  }
  function waDigits(phone, cur) {
    var d = String(phone || '').replace(/[^\d]/g, '');
    if (d.length === 10 && cur && cur.code === 'INR') d = '91' + d;
    if (d.length === 11 && d.charAt(0) === '0' && cur && cur.code === 'INR') d = '91' + d.slice(1);
    return d.length >= 8 ? d : '';
  }
  function renderInvoice() {
    var inv = findInvoice(state.id);
    if (!inv) { go('invoices'); return; }
    var s = Core.statusOf(inv), c = Core.compute(inv);
    var h = '<div class="split"><div><h1 class="large">' + esc(inv.number) + '</h1><p class="sub">' + esc(inv.client && inv.client.name || 'No client') +
      ' · <span class="tag ' + s + '">' + STATUS_LABEL[s] + '</span></p><div class="pages" id="pages"></div></div><div class="pane">';
    h += '<div class="group"><div class="cell"><div class="grow t2">Total</div><div class="t num" style="font-weight:700">' + esc(Core.money(c.total, c.cur)) + '</div></div>' +
      '<div class="cell"><div class="grow t2">Issued</div><div class="val">' + esc(date(inv.issue)) + '</div></div>' +
      (inv.due ? '<div class="cell"><div class="grow t2">Due</div><div class="val">' + esc(date(inv.due)) + '</div></div>' : '') +
      (inv.sentOn && s !== 'draft' ? '<div class="cell"><div class="grow t2">Sent</div><div class="val">' + esc(date(inv.sentOn)) + '</div></div>' : '') +
      (s === 'paid' ? '<div class="cell"><div class="grow t2">Paid</div><div class="val">' + esc(date(inv.paidOn)) + '</div></div>' : '') + '</div>';
    h += '<div class="btns"><button type="button" class="btn primary wide" data-act="share">' + I.share + 'Share PDF</button></div>';
    h += '<div class="btns">';
    if (s === 'draft') h += '<button type="button" class="btn" data-act="markSent">Mark as sent</button>';
    if (s === 'sent' || s === 'overdue') h += '<button type="button" class="btn" data-act="markPaid">Mark as paid</button>';
    if (s === 'paid') h += '<button type="button" class="btn" data-act="markUnpaid">Mark as unpaid</button>';
    h += '<button type="button" class="btn" data-act="savePdf">Save PDF</button></div>';
    var wa = inv.client ? waDigits(inv.client.phone, inv.cur) : '';
    if (wa && s !== 'paid' && s !== 'draft') h += '<div class="btns"><button type="button" class="btn" data-act="remind">' + I.chat + 'Remind on WhatsApp</button></div>';
    h += '<div class="group" style="margin-top:6px"><button type="button" class="cell tap" data-act="edit"><div class="grow">Edit invoice</div>' + I.chev + '</button>' +
      '<button type="button" class="cell tap" data-act="duplicate"><div class="grow">Duplicate</div>' + I.chev + '</button>' +
      (inv.clientId && findClient(inv.clientId) ? '<button type="button" class="cell tap" data-client="' + esc(inv.clientId) + '"><div class="grow">Open client</div>' + I.chev + '</button>' : '') +
      data.proposals.filter(function (p) { return p.invoiceId === inv.id; }).map(function (p) {
        return '<button type="button" class="cell tap" data-openprop="' + esc(p.id) + '"><div class="grow">From proposal ' + esc(p.number) + '</div>' + I.chev + '</button>';
      }).join('') +
      '<button type="button" class="cell tap" data-act="deleteInvoice"><div class="grow danger">Delete invoice</div></button></div>';
    h += '</div></div>';
    view.innerHTML = h;
    drawPreview();
  }
  function setStatus(inv, s) {
    var t = Core.today();
    if (s === 'accepted') { inv.status = 'accepted'; inv.acceptedOn = t; if (!inv.sentOn) inv.sentOn = t; }
    if (s === 'declined') { inv.status = 'declined'; inv.acceptedOn = ''; }
    if (s === 'sent') { inv.status = 'sent'; inv.sentOn = inv.sentOn || t; inv.paidOn = ''; }
    if (s === 'paid') { inv.status = 'paid'; inv.paidOn = t; if (!inv.sentOn) inv.sentOn = t; }
    if (s === 'draft') { inv.status = 'draft'; inv.paidOn = ''; }
    inv.updated = Date.now();
    save(); render();
  }
  function share() {
    var inv = curDoc(); if (!inv) return;
    var p;
    try { p = buildPdf(inv); } catch (e) { toast('Could not make the PDF. Try again.'); return; }
    if (p.file && navigator.canShare && navigator.share) {
      var ok = false;
      try { ok = navigator.canShare({ files: [p.file] }); } catch (e) { ok = false; }
      if (ok) {
        navigator.share({ files: [p.file], title: p.name }).then(function () {
          if (inv.status === 'draft') { setStatus(inv, 'sent'); toast('Shared and marked as sent'); }
        }, function (err) {
          if (err && err.name !== 'AbortError') download(p);
        });
        return;
      }
    }
    download(p);
  }
  function download(p) {
    var url = URL.createObjectURL(p.blob), a = document.createElement('a');
    a.href = url; a.download = p.name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.parentNode.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  function remind() {
    var inv = findInvoice(state.id); if (!inv || !inv.client) return;
    var c = Core.compute(inv), first = String(inv.client.name || '').split(' ')[0];
    var msg = 'Hi ' + first + ', a gentle reminder about invoice ' + inv.number + ' for ' + Core.money(c.total, c.cur) +
      (inv.due ? ', due on ' + date(inv.due) : '') + '. Please let me know once it is paid. Thank you!';
    var up = Core.upiLink(data.biz, inv, c.total);
    if (up) msg += '\nUPI: ' + data.biz.upiId;
    window.open('https://wa.me/' + waDigits(inv.client.phone, inv.cur) + '?text=' + encodeURIComponent(msg), '_blank');
  }

  // ---------------------------------------------------------------- clients
  function clientStats(id) {
    var st = { n: 0, unpaid: 0, paid: 0 };
    data.invoices.forEach(function (inv) {
      if (inv.clientId !== id || !sameCur(inv)) return;
      st.n++;
      var s = Core.statusOf(inv), t = Core.compute(inv).total;
      if (s === 'paid') st.paid += t; else if (s !== 'draft') st.unpaid += t;
    });
    return st;
  }
  function cliListHtml() {
    var q = state.q.trim().toLowerCase();
    var list = data.clients.slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); }).filter(function (c) {
      return !q || [c.name, c.company, c.phone, c.email].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    return list.length ? list.map(function (c) {
      var st = clientStats(c.id);
      return '<button type="button" class="cell tap" data-client="' + esc(c.id) + '"><span class="avatar">' + esc(initials(c.name)) + '</span><div class="grow"><div class="t trunc">' + esc(c.name) + '</div><div class="t2 trunc">' +
        esc(c.company || (st.n + ' invoice' + (st.n === 1 ? '' : 's'))) + '</div></div>' + (st.unpaid ? '<div class="val num" style="color:var(--orange)">' + esc(money(st.unpaid)) + '</div>' : '') + I.chev + '</button>';
    }).join('') : '<p class="empty">No match.</p>';
  }
  function renderClients() {
    var h = '<h1 class="large">Clients</h1><p class="sub">' + data.clients.length + ' client' + (data.clients.length === 1 ? '' : 's') + '</p>';
    if (!data.clients.length) {
      view.innerHTML = h + '<div class="group pad"><div class="t" style="font-weight:600">No clients yet</div><p class="muted" style="margin:6px 0 4px">Save a client once and their details fill in on every invoice.</p><div class="btns"><button type="button" class="btn primary" data-act="newClient">Add a client</button></div></div>';
      return;
    }
    h += '<label class="search">' + I.search + '<input type="search" id="q" placeholder="Search clients" value="' + esc(state.q) + '"></label>';
    h += '<div class="group" id="cliList">' + cliListHtml() + '</div>';
    view.innerHTML = h;
  }
  function renderClient() {
    var c = findClient(state.id);
    if (!c) { go('clients'); return; }
    var st = clientStats(c.id), cur = bizCur();
    var h = '<h1 class="large">' + esc(c.name) + '</h1><p class="sub">' + esc(c.company || ' ') + '</p>';
    h += '<div class="tiles"><div class="tile"><div class="lb">Unpaid</div><div class="v">' + esc(money(st.unpaid)) + '</div></div>' +
      '<div class="tile"><div class="lb">Paid</div><div class="v" style="color:var(--green)">' + esc(money(st.paid)) + '</div></div>' +
      '<div class="tile"><div class="lb">Invoices</div><div class="v">' + st.n + '</div></div></div>';
    var rows = '';
    if (c.phone) {
      rows += '<a class="cell tap" href="tel:' + esc(c.phone.replace(/[^\d+]/g, '')) + '">' + I.phone + '<div class="grow">' + esc(c.phone) + '</div></a>';
      var wa = waDigits(c.phone, cur);
      if (wa) rows += '<a class="cell tap" href="https://wa.me/' + esc(wa) + '" target="_blank" rel="noopener">' + I.chat + '<div class="grow">WhatsApp</div></a>';
    }
    if (c.email) rows += '<a class="cell tap" href="mailto:' + esc(c.email) + '">' + I.mail + '<div class="grow trunc">' + esc(c.email) + '</div></a>';
    if (c.address) rows += '<div class="cell"><div class="grow t2" style="white-space:pre-wrap">' + esc(c.address) + '</div></div>';
    if (c.taxId) rows += '<div class="cell"><div class="grow t2">' + esc(data.biz.taxLabel || 'Tax ID') + '</div><div class="val">' + esc(c.taxId) + '</div></div>';
    if (rows) h += '<div class="group">' + rows + '</div>';
    h += '<div class="btns"><button type="button" class="btn primary" data-act="newInvoice" data-for="' + esc(c.id) + '">New invoice</button><button type="button" class="btn" data-act="newProposal" data-for="' + esc(c.id) + '">New proposal</button></div>';
    var invs = sorted(data.invoices.filter(function (i) { return i.clientId === c.id; }));
    h += '<h2 class="sec">Invoices</h2><div class="group">' + (invs.length ? invs.map(function (i) { return invCell(i, 'client'); }).join('') : '<p class="empty">No invoices for ' + esc(c.name) + ' yet.</p>') + '</div>';
    var props = sorted(data.proposals.filter(function (p) { return p.clientId === c.id; }));
    if (props.length) h += '<h2 class="sec">Proposals</h2><div class="group">' + props.map(function (p) { return propCell(p, 'client'); }).join('') + '</div>';
    h += '<div class="group"><button type="button" class="cell tap" data-act="deleteClient"><div class="grow danger">Delete client</div></button></div>';
    view.innerHTML = h;
  }

  // ---------------------------------------------------------------- proposals
  function propCell(p, from) {
    var s = Core.statusOf(p), c = Core.compute(p), who = p.client && p.client.name ? p.client.name : 'No client';
    var when = s === 'accepted' ? 'Accepted ' + date(p.acceptedOn) : p.validUntil && s !== 'declined' ? 'Valid until ' + date(p.validUntil) : date(p.issue);
    return '<button type="button" class="cell tap" data-openprop="' + esc(p.id) + '"' + (from ? ' data-from="' + from + '"' : '') + '>' +
      '<div class="grow"><div class="t trunc">' + esc(p.title || who) + '</div><div class="t2 trunc">' + esc(p.title ? who + ' · ' : '') + esc(p.number) + ' · ' + esc(when) + '</div></div>' +
      '<div class="right"><div class="t num">' + esc(Core.money(c.total, c.cur)) + '</div><span class="tag ' + s + '">' + STATUS_LABEL[s] + '</span></div>' + I.chev + '</button>';
  }
  function propListHtml() {
    var q = state.q.trim().toLowerCase();
    var list = sorted(data.proposals).filter(function (p) {
      var s = Core.statusOf(p);
      if (state.pseg === 'open' && s !== 'sent' && s !== 'expired') return false;
      if (state.pseg === 'accepted' && s !== 'accepted') return false;
      if (state.pseg === 'draft' && s !== 'draft') return false;
      if (!q) return true;
      var hay = [p.number, p.title, p.client && p.client.name, p.client && p.client.company].concat((p.items || []).map(function (i) { return i.d; })).join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
    return list.length ? list.map(function (p) { return propCell(p); }).join('') : '<p class="empty">Nothing here.</p>';
  }
  function renderProposals() {
    var h = '<h1 class="large">Proposals</h1><p class="sub">Quotes for new work. When a client says yes, turn it into an invoice.</p>' +
      '<div class="btns" style="margin-top:-4px"><button type="button" class="btn" data-act="calc">Price calculator</button><button type="button" class="btn" data-go="services">Services</button></div>';
    if (!data.proposals.length) {
      h += '<div class="group pad"><div class="t" style="font-weight:600">No proposals yet</div><p class="muted" style="margin:6px 0 4px">Pick a client and a service, tick what is included, set your price. You get a clean PDF to send on WhatsApp.</p>' +
        '<div class="btns"><button type="button" class="btn primary" data-act="newProposal">New proposal</button></div></div>';
      view.innerHTML = h; return;
    }
    var t = { open: 0, openN: 0, won: 0, wonN: 0, lost: 0 };
    data.proposals.forEach(function (p) {
      if (!sameCur(p)) return;
      var s = Core.statusOf(p), tot = Core.compute(p).total;
      if (s === 'sent') { t.open += tot; t.openN++; }
      if (s === 'accepted') { t.won += tot; t.wonN++; }
      if (s === 'declined') t.lost++;
    });
    var decided = t.wonN + t.lost;
    h += '<div class="tiles">' +
      '<div class="tile"><div class="lb">Waiting on clients</div><div class="v">' + esc(money(t.open)) + '</div><div class="d">' + t.openN + ' proposal' + (t.openN === 1 ? '' : 's') + '</div></div>' +
      '<div class="tile"><div class="lb">Accepted</div><div class="v" style="color:var(--green)">' + esc(money(t.won)) + '</div><div class="d">' + t.wonN + ' proposal' + (t.wonN === 1 ? '' : 's') + '</div></div>' +
      '<div class="tile"><div class="lb">Win rate</div><div class="v">' + (decided ? Math.round(t.wonN / decided * 100) + '%' : '-') + '</div><div class="d">' + (decided ? t.wonN + ' of ' + decided + ' decided' : 'None decided yet') + '</div></div></div>';
    h += '<div class="seg" role="tablist">' + [['all', 'All'], ['open', 'Open'], ['accepted', 'Accepted'], ['draft', 'Drafts']].map(function (s) {
      return '<button type="button" data-pseg="' + s[0] + '" class="' + (state.pseg === s[0] ? 'on' : '') + '">' + s[1] + '</button>';
    }).join('') + '</div>';
    h += '<label class="search">' + I.search + '<input type="search" id="q" placeholder="Search client, title or number" value="' + esc(state.q) + '"></label>';
    h += '<div class="group" id="propList">' + propListHtml() + '</div>';
    view.innerHTML = h;
  }
  function renderProposal() {
    var p = findProposal(state.id);
    if (!p) { go('proposals'); return; }
    var s = Core.statusOf(p), c = Core.compute(p), linked = p.invoiceId ? findInvoice(p.invoiceId) : null;
    var h = '<div class="split"><div><h1 class="large">' + esc(p.number) + '</h1><p class="sub">' + esc(p.title || (p.client && p.client.name) || 'No client') +
      ' · <span class="tag ' + s + '">' + STATUS_LABEL[s] + '</span></p><div class="pages" id="pages"></div></div><div class="pane">';
    h += '<div class="group"><div class="cell"><div class="grow t2">Total</div><div class="t num" style="font-weight:700">' + esc(Core.money(c.total, c.cur)) + '</div></div>' +
      '<div class="cell"><div class="grow t2">Client</div><div class="val trunc">' + esc(p.client && p.client.name || '-') + '</div></div>' +
      '<div class="cell"><div class="grow t2">Date</div><div class="val">' + esc(date(p.issue)) + '</div></div>' +
      (p.validUntil ? '<div class="cell"><div class="grow t2">Valid until</div><div class="val">' + esc(date(p.validUntil)) + '</div></div>' : '') +
      (s === 'accepted' && p.acceptedOn ? '<div class="cell"><div class="grow t2">Accepted</div><div class="val">' + esc(date(p.acceptedOn)) + '</div></div>' : '') + '</div>';
    if (s === 'accepted') {
      h += linked ? '<div class="btns"><button type="button" class="btn primary wide" data-open="' + esc(linked.id) + '" data-from="proposal">Open invoice ' + esc(linked.number) + '</button></div>'
        : '<div class="btns"><button type="button" class="btn primary wide" data-act="toInvoice">Make invoice from this</button></div>';
      h += '<div class="btns"><button type="button" class="btn" data-act="share">' + I.share + 'Share PDF</button><button type="button" class="btn" data-act="savePdf">Save PDF</button></div>';
    } else {
      h += '<div class="btns"><button type="button" class="btn primary wide" data-act="share">' + I.share + 'Share PDF</button></div>';
      h += '<div class="btns">';
      if (s === 'draft') h += '<button type="button" class="btn" data-act="markSent">Mark as sent</button>';
      if (s === 'sent' || s === 'expired') h += '<button type="button" class="btn" data-act="markAccepted">Client said yes</button><button type="button" class="btn" data-act="markDeclined">Client said no</button>';
      if (s === 'declined') h += '<button type="button" class="btn" data-act="reopen">Reopen</button>';
      h += '<button type="button" class="btn" data-act="savePdf">Save PDF</button></div>';
    }
    var wa = p.client ? waDigits(p.client.phone, p.cur) : '';
    if (wa && (s === 'sent' || s === 'expired')) h += '<div class="btns"><button type="button" class="btn" data-act="followUp">' + I.chat + 'Follow up on WhatsApp</button></div>';
    h += '<div class="group" style="margin-top:6px"><button type="button" class="cell tap" data-act="edit"><div class="grow">Edit proposal</div>' + I.chev + '</button>' +
      '<button type="button" class="cell tap" data-act="duplicate"><div class="grow">Duplicate</div>' + I.chev + '</button>' +
      (p.clientId && findClient(p.clientId) ? '<button type="button" class="cell tap" data-client="' + esc(p.clientId) + '"><div class="grow">Open client</div>' + I.chev + '</button>' : '') +
      '<button type="button" class="cell tap" data-act="deleteInvoice"><div class="grow danger">Delete proposal</div></button></div>';
    h += '</div></div>';
    view.innerHTML = h;
    drawPreview();
  }
  function followUp() {
    var p = curDoc(); if (!p || !p.client) return;
    var first = String(p.client.name || '').split(' ')[0];
    var msg = 'Hi ' + first + ', did you get a chance to look at my proposal ' + p.number + (p.title ? ' for ' + p.title : '') + '?' +
      (p.validUntil ? ' The price is valid until ' + date(p.validUntil) + '.' : '') + ' I can start as soon as you say yes.';
    window.open('https://wa.me/' + waDigits(p.client.phone, p.cur) + '?text=' + encodeURIComponent(msg), '_blank');
  }

  // ---------------------------------------------------------------- price calculator
  function calcDefaults() {
    var b = data.biz;
    return { name: '', rate: '', buffer: 15, roundTo: 500, taxOn: !!b.taxOn,
      parts: [{ name: 'Planning and design', hours: '' }, { name: 'Building', hours: '' }, { name: 'Testing and changes', hours: '' }],
      extras: [] };
  }
  function openCalc() {
    state.editKind = 'calc'; state.edit = copy(data.prefs.calc || calcDefaults());
    openSheet('Price calculator', calcHtml(), false);
    updateCalc();
  }
  function calcHtml() {
    var c = state.edit, cur = bizCur(), sym = cur.symbol.trim() || cur.code, b = data.biz;
    var h = '<p class="muted" style="margin:4px 2px 0">Add your hours and costs. It works out a fair price to quote.</p>';
    h += field('Project name', 'k_name', c.name, 'text', ' placeholder="For example: Website for Green Leaf Cafe"');
    h += '<h3 style="margin-left:2px">Work and hours</h3><div class="group pad">' + c.parts.map(function (p, i) {
      return '<div class="scRow"><input type="text" data-kp="' + i + '" value="' + esc(p.name) + '" placeholder="Part of the work" aria-label="Part of the work">' +
        '<input type="number" class="hrs" inputmode="decimal" step="any" min="0" data-kh="' + i + '" value="' + esc(p.hours) + '" placeholder="Hours" aria-label="Hours">' +
        '<button type="button" class="xbtn" data-act="rmPart" data-i="' + i + '" aria-label="Remove">✕</button></div>';
    }).join('') + '<button type="button" class="btn sm" data-act="addPart">+ Add work</button></div>';
    h += field('Your rate per hour (' + esc(sym) + ')', 'k_rate', c.rate, 'number', ' inputmode="decimal" step="any" min="0" placeholder="For example 500"');
    h += '<h3 style="margin-left:2px">Extra costs</h3><div class="group pad">' + c.extras.map(function (x, i) {
      return '<div class="scRow"><input type="text" data-xn="' + i + '" value="' + esc(x.name) + '" placeholder="Domain, hosting, photos" aria-label="Cost name">' +
        '<input type="number" class="hrs" inputmode="decimal" step="any" min="0" data-xa="' + i + '" value="' + esc(x.amt) + '" placeholder="' + esc(sym) + '" aria-label="Amount">' +
        '<button type="button" class="xbtn" data-act="rmExtra" data-i="' + i + '" aria-label="Remove">✕</button></div>';
    }).join('') + (c.extras.length ? '' : '<p class="muted" style="margin:0 0 8px">Things you pay for on the client\'s behalf.</p>') + '<button type="button" class="btn sm" data-act="addExtra">+ Add cost</button></div>';
    h += '<div class="two"><div>' + field('Buffer for surprises %', 'k_buffer', c.buffer, 'number', ' inputmode="decimal" step="any" min="0"') + '</div><div><label class="l" for="k_round">Round up to</label><select id="k_round">' +
      [0, 10, 100, 500, 1000].map(function (n) { return opt(n, n ? 'Nearest ' + Core.money(n, { symbol: cur.symbol, locale: cur.locale, decimals: 0 }) : 'No rounding', c.roundTo); }).join('') + '</select></div></div>';
    h += sw('Add ' + esc(b.taxName || 'tax') + ' (' + esc(b.taxRate) + '%)', 'k_tax', c.taxOn);
    h += '<div class="sum" id="calcSum"></div>';
    h += '<div class="btns"><button type="button" class="btn primary" data-act="calcProposal">Make a proposal</button><button type="button" class="btn" data-act="calcInvoice">Make an invoice</button></div>';
    h += '<p class="foot" style="margin:4px 2px">Tax rate and name come from Settings &gt; Currency and tax.</p>';
    return h;
  }
  function readCalc() {
    var c = state.edit; if (!c || state.editKind !== 'calc') return;
    c.name = v('k_name'); c.rate = v('k_rate'); c.buffer = v('k_buffer'); c.roundTo = Core.num(v('k_round')); c.taxOn = on('k_tax');
    var a = sheetBody.querySelectorAll('[data-kp]'), hh = sheetBody.querySelectorAll('[data-kh]');
    for (var i = 0; i < a.length; i++) if (c.parts[i]) { c.parts[i].name = a[i].value; c.parts[i].hours = hh[i] ? hh[i].value : ''; }
    var xn = sheetBody.querySelectorAll('[data-xn]'), xa = sheetBody.querySelectorAll('[data-xa]');
    for (var j = 0; j < xn.length; j++) if (c.extras[j]) { c.extras[j].name = xn[j].value; c.extras[j].amt = xa[j] ? xa[j].value : ''; }
  }
  function calcResult() {
    var c = state.edit, cur = bizCur();
    return Core.priceCalc({ parts: c.parts, rate: c.rate, extras: c.extras, buffer: c.buffer, roundTo: c.roundTo, taxOn: c.taxOn, taxRate: data.biz.taxRate, decimals: cur.decimals });
  }
  function updateCalc() {
    var box = document.getElementById('calcSum'); if (!box) return;
    var r = calcResult(), cur = bizCur(), m = function (n) { return esc(Core.money(n, cur)); };
    var h = '<div class="r"><span>' + r.hours + ' hours of work</span><span>' + m(r.labour) + '</span></div>';
    if (r.extras) h += '<div class="r"><span>Extra costs</span><span>' + m(r.extras) + '</span></div>';
    if (r.buffer) h += '<div class="r"><span>Buffer</span><span>' + m(r.buffer) + '</span></div>';
    if (r.roundUp) h += '<div class="r"><span>Rounded up</span><span>' + m(r.roundUp) + '</span></div>';
    h += '<div class="r tot"><span>Quote</span><span>' + m(r.price) + '</span></div>';
    if (r.tax) h += '<div class="r"><span>' + esc(data.biz.taxName || 'Tax') + ' ' + esc(data.biz.taxRate) + '%</span><span>' + m(r.tax) + '</span></div><div class="r"><span>Client pays</span><span>' + m(r.total) + '</span></div>';
    if (r.perHour) h += '<div class="r"><span>You earn per hour</span><span>' + m(r.perHour) + '</span></div>';
    box.innerHTML = h;
  }
  function rerenderCalc() { var y = sheetBody.scrollTop; sheetBody.innerHTML = calcHtml(); sheetBody.scrollTop = y; updateCalc(); }
  function calcUse(kind) {
    readCalc();
    var c = state.edit, r = calcResult();
    if (!(r.price > 0)) { toast('Add hours and a rate first.'); return; }
    data.prefs.calc = copy(c); save();
    var d = kind === 'proposal' ? Core.newProposal(data, '') : Core.newInvoice(data, '');
    var name = String(c.name).trim() || 'Project work';
    d.items = [{ d: name, code: '', q: 1, r: r.price }];
    d.taxOn = !!c.taxOn;
    if (kind === 'proposal') {
      d.title = String(c.name).trim();
      d.scope = c.parts.filter(function (p) { return String(p.name).trim(); }).map(function (p) { return { t: String(p.name).trim(), on: true }; });
    }
    invoiceEditor(d);
  }

  // ---------------------------------------------------------------- saved services
  function renderServices() {
    var cur = bizCur();
    var h = '<h1 class="large">Services</h1><p class="sub">Save what you sell once, with its price and what is included. Add it to a proposal or invoice in one tap.</p>';
    if (!data.services.length) h += '<div class="group pad"><div class="t" style="font-weight:600">No services yet</div><p class="muted" style="margin:6px 0 4px">For example: Business website, Logo design, Monthly website care.</p><div class="btns"><button type="button" class="btn primary" data-act="newService">Add a service</button></div></div>';
    else h += '<div class="group">' + data.services.map(function (x) {
      return '<button type="button" class="cell tap" data-service="' + esc(x.id) + '"><div class="grow"><div class="t trunc">' + esc(x.name || 'Untitled') + '</div><div class="t2 trunc">' +
        x.includes.length + ' included item' + (x.includes.length === 1 ? '' : 's') + (x.timeline ? ' · ' + esc(x.timeline) : '') + '</div></div>' +
        (x.price !== '' ? '<div class="val num">' + esc(Core.money(Core.num(x.price), cur)) + '</div>' : '') + I.chev + '</button>';
    }).join('') + '</div>';
    view.innerHTML = h;
  }
  function serviceForm(x) {
    var isNew = !x;
    x = x || { id: Core.uid(), name: '', price: '', code: '', includes: [], timeline: '' };
    state.edit = copy(x); state.edit.isNew = isNew; state.editKind = 'service';
    openSheet(isNew ? 'New service' : 'Edit service',
      field('Service name', 'v_name', x.name, 'text', ' placeholder="For example: Business website, 5 pages"') +
      field('Price (' + esc(bizCur().symbol.trim() || bizCur().code) + ')', 'v_price', x.price, 'number', ' inputmode="decimal" step="any" min="0" placeholder="Optional"') +
      (data.biz.showCode ? field(esc(data.biz.codeLabel || 'Code'), 'v_code', x.code, 'text', ' placeholder="Optional"') : '') +
      area('What\'s included, one per line', 'v_includes', x.includes.join('\n'), ' placeholder="5 pages\nWorks well on phones\nOne round of changes" style="min-height:140px"') +
      field('Usual timeline', 'v_timeline', x.timeline, 'text', ' placeholder="Optional, for example: 2 weeks"') +
      (isNew ? '' : '<div class="btns" style="margin-top:20px"><button type="button" class="btn danger wide" data-act="deleteService">Delete service</button></div>'));
  }
  function saveService() {
    var e = state.edit, name = v('v_name').trim();
    if (!name) { toast('Add the service name.'); return; }
    var x = e.isNew ? { id: e.id } : findService(e.id);
    if (!x) { closeSheet(); return; }
    x.name = name; x.price = v('v_price') === '' ? '' : Core.num(v('v_price')); x.code = v('v_code').trim(); x.timeline = v('v_timeline').trim();
    x.includes = v('v_includes').split(/\r?\n/).map(function (t) { return t.trim(); }).filter(Boolean);
    if (e.isNew) data.services.push(x);
    if (save()) { closeSheet(); render(); toast(e.isNew ? 'Service saved' : 'Changes saved'); }
  }
  // puts a saved service on the proposal or invoice being edited
  function addService(x) {
    if (!x) return;
    readEditor();
    var e = state.edit, first = e.items[0];
    var row = { d: x.name, code: x.code || '', q: 1, r: x.price === '' ? '' : x.price };
    if (e.items.length === 1 && first && !String(first.d).trim() && String(first.r) === '') e.items[0] = row; else e.items.push(row);
    if (e.kind === 'proposal') {
      var have = {};
      e.scope.forEach(function (s2) { have[String(s2.t).trim().toLowerCase()] = 1; });
      x.includes.forEach(function (t) { if (!have[t.toLowerCase()]) e.scope.push({ t: t, on: true }); });
      if (!String(e.timeline || '').trim() && x.timeline) e.timeline = x.timeline;
      if (!String(e.title || '').trim()) e.title = x.name + (e.clientId && findClient(e.clientId) ? ' for ' + findClient(e.clientId).name : '');
    }
    rerenderEditor();
    toast(x.name + ' added');
  }

  // ---------------------------------------------------------------- settings
  function renderSettings() {
    var b = data.biz;
    var h = '<h1 class="large">Settings</h1><p class="sub">These details print on every invoice.</p>';
    function row(part, label, value) {
      return '<button type="button" class="cell tap" data-part="' + part + '"><div class="grow">' + label + '</div><div class="val trunc" style="max-width:45%">' + esc(value) + '</div>' + I.chev + '</button>';
    }
    h += '<div class="group">' + row('biz', 'Business details', b.name || 'Not set') + row('pay', 'Payment details', b.upiId || (b.payment ? 'Added' : 'Not set')) + '</div>';
    h += '<div class="group">' + row('inv', 'Invoice style and numbers', Core.invoiceNumber(b)) + row('prop', 'Proposal style and numbers', Core.proposalNumber(b)) + row('money', 'Currency and tax', b.currency + (b.taxOn ? ' · ' + (b.taxName || 'Tax') + ' ' + b.taxRate + '%' : '')) + '</div>';
    h += '<div class="group"><button type="button" class="cell tap" data-go="services"><div class="grow">Saved services</div><div class="val">' + data.services.length + '</div>' + I.chev + '</button></div>';
    h += '<h3>Appearance</h3><div class="group pad"><div class="seg" style="margin:0">' + [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']].map(function (t) {
      return '<button type="button" data-themepick="' + t[0] + '" class="' + (data.prefs.theme === t[0] ? 'on' : '') + '">' + t[1] + '</button>';
    }).join('') + '</div></div>';
    var last = data.prefs.lastBackup ? 'Last backup ' + date(data.prefs.lastBackup) : 'No backup yet';
    h += '<h3>Backup</h3><div class="group"><button type="button" class="cell tap" data-act="exportData"><div class="grow">Export backup</div><div class="val">' + esc(last) + '</div></button>' +
      '<button type="button" class="cell tap" data-act="importData"><div class="grow">Restore from a backup</div></button></div>' +
      '<p class="foot">Your invoices live only on this device. Export a backup now and then and keep the file somewhere safe, like Files or Google Drive.</p>';
    h += '<div class="group"><button type="button" class="cell tap" data-act="wipe"><div class="grow danger">Erase all data</div></button></div>';
    h += '<p class="foot">' + esc(APP_NAME) + ' ' + esc(Core.VERSION) + '. Works offline. Nothing is sent anywhere.</p>';
    view.innerHTML = h;
  }

  // ---------------------------------------------------------------- sheets (forms)
  var sheetWrap = document.getElementById('sheetWrap'), sheetBody = document.getElementById('sheetBody');
  function openSheet(titleText, bodyHtml, saveLabel) {
    document.getElementById('sheetTitle').textContent = titleText;
    var sv = document.getElementById('sheetSave');
    sv.textContent = saveLabel || 'Save';
    sv.classList.toggle('hide', saveLabel === false);
    sheetBody.innerHTML = bodyHtml;
    sheetBody.scrollTop = 0;
    sheetWrap.className = 'open';
  }
  function closeSheet() { sheetWrap.className = ''; state.edit = null; state.editKind = ''; sheetBody.innerHTML = ''; }
  function field(label, id, value, type, extra) {
    return '<label class="l" for="' + id + '">' + label + '</label><input type="' + (type || 'text') + '" id="' + id + '" value="' + esc(value) + '"' + (extra || '') + '>';
  }
  function area(label, id, value, extra) { return '<label class="l" for="' + id + '">' + label + '</label><textarea id="' + id + '"' + (extra || '') + '>' + esc(value) + '</textarea>'; }
  function sw(label, id, on) { return '<label class="swRow"><span>' + label + '</span><input type="checkbox" class="sw" id="' + id + '"' + (on ? ' checked' : '') + '></label>'; }
  function v(id) { var e = document.getElementById(id); return e ? e.value : ''; }
  function on(id) { var e = document.getElementById(id); return !!(e && e.checked); }

  // ---- client form
  function clientForm(c, isNew) {
    state.edit = copy(c); state.editKind = 'client'; state.edit.isNew = !!isNew;
    openSheet(isNew ? 'New client' : 'Edit client',
      field('Name', 'c_name', c.name, 'text', ' autocomplete="off" placeholder="Client or contact name"') +
      field('Company', 'c_company', c.company, 'text', ' placeholder="Optional"') +
      field('Phone (for WhatsApp)', 'c_phone', c.phone, 'tel', ' placeholder="Optional"') +
      field('Email', 'c_email', c.email, 'email', ' placeholder="Optional" autocapitalize="off"') +
      area('Address', 'c_address', c.address, ' placeholder="Optional"') +
      field(esc(data.biz.taxLabel || 'Tax ID'), 'c_tax', c.taxId, 'text', ' placeholder="Optional" autocapitalize="characters"'));
  }
  function saveClient() {
    var e = state.edit, name = v('c_name').trim();
    if (!name) { toast('Add the client\'s name.'); return; }
    var c = e.isNew ? { id: Core.uid(), created: Date.now() } : findClient(e.id);
    if (!c) { closeSheet(); return; }
    c.name = name; c.company = v('c_company').trim(); c.phone = v('c_phone').trim(); c.email = v('c_email').trim();
    c.address = v('c_address').trim(); c.taxId = v('c_tax').trim();
    if (e.isNew) data.clients.push(c);
    // drafts pick up the new details; sent and paid invoices keep what was on them
    data.invoices.concat(data.proposals).forEach(function (inv) { if (inv.clientId === c.id && inv.status === 'draft') { inv.client = Core.clientSnapshot(c); inv.updated = Date.now(); } });
    if (save()) { closeSheet(); toast(e.isNew ? 'Client added' : 'Client saved'); if (e.isNew && state.view === 'clients') go('client', c.id); else render(); }
  }

  // ---- invoice editor
  function pastItems() {
    var seen = {}, out = [];
    sorted(data.invoices).forEach(function (inv) {
      (inv.items || []).forEach(function (it) {
        var k = String(it.d || '').trim();
        if (k && !seen[k.toLowerCase()]) { seen[k.toLowerCase()] = 1; out.push({ d: k, r: it.r, code: it.code }); }
      });
    });
    return out.slice(0, 200);
  }
  function invoiceEditor(inv) {
    state.edit = copy(inv); state.editKind = inv.kind === 'proposal' ? 'proposal' : 'invoice';
    if (state.edit.clientId && !findClient(state.edit.clientId)) state.edit.clientId = '';
    openSheet(inv.isNew ? (inv.kind === 'proposal' ? 'New proposal' : 'New invoice') : 'Edit ' + inv.number, editorHtml());
    updateSum();
  }
  function isDocEdit() { return state.editKind === 'invoice' || state.editKind === 'proposal'; }
  function scopeHtml() {
    return (state.edit.scope || []).map(function (x, i) {
      return '<div class="scRow"><input type="checkbox" class="ck" data-son="' + i + '"' + (x.on ? ' checked' : '') + ' aria-label="Include on proposal">' +
        '<input type="text" data-s="' + i + '" value="' + esc(x.t) + '" placeholder="Something you will do or deliver" aria-label="Included item">' +
        '<button type="button" class="xbtn" data-act="rmScope" data-i="' + i + '" aria-label="Remove">✕</button></div>';
    }).join('');
  }
  function editorHtml() {
    var e = state.edit, b = data.biz, cur = e.cur, P = e.kind === 'proposal';
    var h = '<label class="l" for="e_client">Client</label><select id="e_client">' + opt('', 'Choose a client', e.clientId) +
      data.clients.slice().sort(function (a, b2) { return String(a.name).localeCompare(String(b2.name)); }).map(function (c) {
        return opt(c.id, c.name + (c.company ? ' · ' + c.company : ''), e.clientId);
      }).join('') + opt('__new', '+ New client', e.clientId === '__new' ? '__new' : '') + '</select>';
    h += '<div id="newClientBox" class="' + (e.clientId === '__new' ? '' : 'hide') + '">' +
      '<div class="two"><div>' + field('Client name', 'n_name', e.nc ? e.nc.name : '', 'text') + '</div><div>' + field('Phone', 'n_phone', e.nc ? e.nc.phone : '', 'tel') + '</div></div>' +
      field('Address', 'n_address', e.nc ? e.nc.address : '', 'text', ' placeholder="Optional"') + '</div>';
    if (P) h += field('Title', 'e_title', e.title, 'text', ' placeholder="For example: New website for Green Leaf Cafe"');
    h += field(P ? 'Proposal no.' : 'Invoice no.', 'e_number', e.number, 'text', ' autocapitalize="characters"') +
      '<div class="two"><div>' + field(P ? 'Date' : 'Issue date', 'e_issue', e.issue, 'date') + '</div><div>' +
      (P ? field('Valid until', 'e_valid', e.validUntil, 'date') : field('Due date', 'e_due', e.due, 'date')) + '</div></div>';
    if (P) h += area('Opening note', 'e_intro', e.intro, ' placeholder="Optional, a line or two about what you suggest" style="min-height:64px"');
    if (data.services.length) {
      h += '<label class="l" for="e_service">Add a saved service</label><select id="e_service">' + opt('', 'Pick a service', '') +
        data.services.map(function (x) { return opt(x.id, x.name + (x.price !== '' ? ' · ' + Core.money(Core.num(x.price), cur) : ''), ''); }).join('') + '</select>';
    }
    h += '<h3 style="margin-left:2px">' + (P ? 'Pricing' : 'Items') + '</h3><datalist id="pastItems">' + pastItems().map(function (p) { return '<option value="' + esc(p.d) + '">'; }).join('') + '</datalist><div id="items">';
    e.items.forEach(function (it, i) {
      h += '<div class="item" data-row="' + i + '"><div class="head"><b>Item ' + (i + 1) + '</b><span class="amt" id="amt' + i + '"></span></div>' +
        '<input type="text" data-k="d" data-i="' + i + '" value="' + esc(it.d) + '" placeholder="What you did or sold" list="pastItems" aria-label="Item ' + (i + 1) + ' description">' +
        '<div class="' + (b.showCode ? 'three' : 'two') + '" style="margin-top:8px">' +
        (b.showCode ? '<div><input type="text" data-k="code" data-i="' + i + '" value="' + esc(it.code) + '" placeholder="' + esc(b.codeLabel || 'Code') + '" aria-label="' + esc(b.codeLabel || 'Code') + '"></div>' : '') +
        '<div><input type="number" inputmode="decimal" step="any" min="0" data-k="q" data-i="' + i + '" value="' + esc(it.q) + '" placeholder="Qty" aria-label="Quantity"></div>' +
        '<div><input type="number" inputmode="decimal" step="any" min="0" data-k="r" data-i="' + i + '" value="' + esc(it.r) + '" placeholder="Price (' + esc(cur.symbol.trim() || cur.code) + ')" aria-label="Price"></div></div>' +
        (e.items.length > 1 ? '<button type="button" class="xbtn" data-act="rmItem" data-i="' + i + '">Remove</button>' : '') + '</div>';
    });
    h += '</div><button type="button" class="btn wide" data-act="addItem">+ Add item</button>';
    if (P) {
      h += '<h3 style="margin-left:2px">What\'s included</h3><div class="group pad" id="scope">' + (scopeHtml() || '<p class="muted" style="margin:0">List what the client gets, one line each. Untick a line to leave it off the PDF.</p>') + '</div>' +
        '<button type="button" class="btn wide" data-act="addScope">+ Add line</button>' +
        field('Timeline', 'e_timeline', e.timeline, 'text', ' placeholder="For example: 2 weeks from the day we start"');
    }
    h += '<h3 style="margin-left:2px">Discount and tax</h3><div class="group pad">';
    h += '<div class="seg" style="margin-bottom:8px">' + [['pct', 'Discount %'], ['amt', 'Discount amount']].map(function (d) {
      return '<button type="button" data-disc="' + d[0] + '" class="' + (e.discType === d[0] ? 'on' : '') + '">' + d[1] + '</button>';
    }).join('') + '</div><input type="number" inputmode="decimal" step="any" min="0" id="e_disc" value="' + esc(e.disc) + '" placeholder="No discount" aria-label="Discount">';
    h += sw('Add ' + esc(e.taxName || 'tax'), 'e_taxOn', e.taxOn);
    h += '<div id="taxBox" class="' + (e.taxOn ? '' : 'hide') + '">' + field('Rate %', 'e_taxRate', e.taxRate, 'number', ' inputmode="decimal" step="any" min="0"') +
      sw('Split into ' + esc(e.splitA || 'A') + ' and ' + esc(e.splitB || 'B'), 'e_split', e.taxSplit) + '</div>';
    if (cur.decimals > 0) h += sw('Round total to whole number', 'e_round', e.roundOff);
    h += '</div>';
    h += '<div class="sum" id="sum"></div>';
    if (!P) h += area('Notes', 'e_notes', e.notes, ' placeholder="Shown on the invoice"');
    h += area('Terms', 'e_terms', e.terms, P ? ' placeholder="Optional, for example: 50% to start, 50% on delivery"' : ' placeholder="Optional, for example payment within 7 days"');
    if (!e.isNew) h += '<p class="foot" style="margin:12px 2px">Status: ' + STATUS_LABEL[Core.statusOf(e)] + '. You can change it from the ' + (P ? 'proposal' : 'invoice') + ' screen.</p>';
    return h;
  }
  function readEditor() {
    var e = state.edit; if (!e) return;
    e.clientId = v('e_client'); e.number = v('e_number').trim(); e.issue = v('e_issue');
    if (e.kind === 'proposal') {
      e.title = v('e_title'); e.validUntil = v('e_valid'); e.intro = v('e_intro'); e.timeline = v('e_timeline');
      var st = sheetBody.querySelectorAll('[data-s]'), so = sheetBody.querySelectorAll('[data-son]');
      for (var q = 0; q < st.length; q++) if (e.scope[q]) { e.scope[q].t = st[q].value; e.scope[q].on = !!(so[q] && so[q].checked); }
    } else e.due = v('e_due');
    e.disc = v('e_disc'); e.taxOn = on('e_taxOn');
    if (document.getElementById('e_taxRate')) e.taxRate = Core.num(v('e_taxRate'));
    e.taxSplit = on('e_split');
    e.roundOff = on('e_round');
    if (document.getElementById('e_notes')) e.notes = v('e_notes');
    e.terms = v('e_terms');
    e.nc = { name: v('n_name').trim(), phone: v('n_phone').trim(), address: v('n_address').trim() };
    var inputs = sheetBody.querySelectorAll('#items [data-k]');
    for (var k = 0; k < inputs.length; k++) {
      var el = inputs[k], i = +el.getAttribute('data-i'), key = el.getAttribute('data-k');
      if (e.items[i]) e.items[i][key] = el.value;
    }
  }
  function updateSum() {
    var e = state.edit; if (!e || !isDocEdit()) return;
    var c = Core.compute(e), cur = e.cur, box = document.getElementById('sum');
    e.items.forEach(function (it, i) {
      var a = document.getElementById('amt' + i);
      if (a) a.textContent = (it.r !== '' && it.r !== undefined) ? Core.money(Core.round(Core.num(it.q === '' ? 1 : it.q) * Core.num(it.r), cur.decimals), cur) : '';
    });
    if (!box) return;
    var h = '<div class="r"><span>Subtotal</span><span>' + esc(Core.money(c.sub, cur)) + '</span></div>';
    if (c.disc) h += '<div class="r"><span>' + esc(c.discLabel) + '</span><span>-' + esc(Core.money(c.disc, cur)) + '</span></div>';
    c.taxes.forEach(function (t) { h += '<div class="r"><span>' + esc(t.label) + '</span><span>' + esc(Core.money(t.amt, cur)) + '</span></div>'; });
    if (c.roundOff) h += '<div class="r"><span>Round off</span><span>' + esc(Core.money(c.roundOff, cur)) + '</span></div>';
    h += '<div class="r tot"><span>Total</span><span>' + esc(Core.money(c.total, cur)) + '</span></div>';
    box.innerHTML = h;
  }
  // callers read the form first, so the screen is drawn from state.edit as it now stands
  function rerenderEditor() {
    var y = sheetBody.scrollTop;
    sheetBody.innerHTML = editorHtml();
    sheetBody.scrollTop = y;
    updateSum();
  }
  function saveInvoice() {
    readEditor();
    var e = state.edit, b = data.biz, P = e.kind === 'proposal', list = P ? data.proposals : data.invoices, word = P ? 'proposal' : 'invoice';
    var items = e.items.filter(function (it) { return String(it.d).trim() || String(it.r).trim(); });
    if (!items.length) { toast('Add at least one item with a price.'); return; }
    if (!e.number) { toast('Add a ' + word + ' number.'); return; }
    if (!Core.validIso(e.issue)) { toast('Pick the date.'); return; }
    if (!P && e.due && e.due < e.issue) { toast('The due date is before the issue date.'); return; }
    if (P && e.validUntil && e.validUntil < e.issue) { toast('The valid until date is before the proposal date.'); return; }
    var client = null;
    if (e.clientId === '__new') {
      if (!e.nc.name) { toast('Add the new client\'s name.'); return; }
    } else if (e.clientId) client = findClient(e.clientId);
    if (e.clientId !== '__new' && !client) { toast('Choose a client.'); return; }
    var clash = list.some(function (i) { return i.id !== e.id && String(i.number).toLowerCase() === e.number.toLowerCase(); });
    if (clash && !window.confirm('Another ' + word + ' already uses number ' + e.number + '. Save anyway?')) return;
    if (e.clientId === '__new') {
      client = { id: Core.uid(), name: e.nc.name, company: '', phone: e.nc.phone, email: '', address: e.nc.address, taxId: '', created: Date.now() };
      data.clients.push(client);
      e.clientId = client.id;
    }
    var isNew = !!e.isNew, existing = P ? findProposal(e.id) : findInvoice(e.id), oldClientId = existing ? existing.clientId : '';
    var inv = existing || {}, fromProp = e.fromProposal ? findProposal(e.fromProposal) : null;
    Object.keys(e).forEach(function (k) { if (k !== 'nc' && k !== 'isNew' && k !== 'fromProposal') inv[k] = e[k]; });
    if (P) inv.scope = (e.scope || []).filter(function (x) { return String(x.t).trim(); }).map(function (x) { return { t: String(x.t).trim(), on: !!x.on }; });
    inv.items = items.map(function (it) {
      return { d: String(it.d).trim(), code: String(it.code || '').trim(), q: it.q === '' ? 1 : Core.num(it.q), r: it.r === '' ? 0 : Core.num(it.r) };
    });
    inv.disc = e.disc === '' ? '' : Core.num(e.disc);
    if (inv.status === 'draft' || isNew) inv.client = Core.clientSnapshot(client);
    else if (!inv.client || oldClientId !== client.id) inv.client = Core.clientSnapshot(client);
    inv.updated = Date.now();
    delete inv.isNew; delete inv.nc; delete inv.fromProposal;
    if (!existing) list.push(inv);
    if (isNew) {
      var pre = P ? b.propPrefix : b.prefix, m = inv.number.indexOf(pre) === 0 ? inv.number.slice(pre.length) : '';
      if (P) { if (/^\d+$/.test(m) && +m >= b.propNextNo) b.propNextNo = +m + 1; }
      else if (/^\d+$/.test(m) && +m >= b.nextNo) b.nextNo = +m + 1;
    }
    if (fromProp && !P) { fromProp.invoiceId = inv.id; fromProp.updated = Date.now(); }
    if (save()) { closeSheet(); go(P ? 'proposal' : 'invoice', inv.id); toast(isNew ? (P ? 'Proposal saved' : 'Invoice saved') : 'Changes saved'); }
  }
  function newInvoice(clientId) {
    if (!data.biz.name && !data.invoices.length) toast('Tip: add your business details in Settings');
    invoiceEditor(Core.newInvoice(data, clientId));
  }
  function newProposal(clientId) {
    if (!data.biz.name && !data.proposals.length) toast('Tip: add your business details in Settings');
    invoiceEditor(Core.newProposal(data, clientId));
  }
  // an accepted proposal becomes a new invoice with the same client, prices and tax
  function proposalToInvoice(p) {
    var d = Core.newInvoice(data, p.clientId && findClient(p.clientId) ? p.clientId : '');
    d.items = copy(p.items); d.taxOn = p.taxOn; d.taxRate = p.taxRate; d.taxSplit = p.taxSplit; d.taxName = p.taxName;
    d.splitA = p.splitA; d.splitB = p.splitB; d.discType = p.discType; d.disc = p.disc; d.roundOff = p.roundOff; d.cur = copy(p.cur);
    d.notes = 'As per proposal ' + p.number + (p.title ? ': ' + p.title : '') + (data.biz.notes ? '\n' + data.biz.notes : '');
    d.fromProposal = p.id;
    invoiceEditor(d);
  }
  function duplicate(inv) {
    if (inv.kind === 'proposal') {
      var dp = Core.newProposal(data, inv.clientId);
      ['items', 'scope', 'cur'].forEach(function (k) { dp[k] = copy(inv[k]); });
      ['taxOn', 'taxRate', 'taxSplit', 'taxName', 'splitA', 'splitB', 'discType', 'disc', 'roundOff', 'title', 'intro', 'timeline', 'terms'].forEach(function (k) { dp[k] = inv[k]; });
      invoiceEditor(dp); return;
    }
    var d = Core.newInvoice(data, inv.clientId);
    d.items = copy(inv.items); d.taxOn = inv.taxOn; d.taxRate = inv.taxRate; d.taxSplit = inv.taxSplit; d.taxName = inv.taxName;
    d.splitA = inv.splitA; d.splitB = inv.splitB; d.discType = inv.discType; d.disc = inv.disc; d.roundOff = inv.roundOff;
    d.notes = inv.notes; d.terms = inv.terms; d.cur = copy(inv.cur);
    invoiceEditor(d);
  }

  // ---- settings forms
  var ACCENTS = ['#007aff', '#5856d6', '#30b0c7', '#34c759', '#ff9500', '#ff3b30', '#af52de', '#1d1d1f'];
  function settingsForm(part) {
    var b = data.biz; state.editKind = 'settings'; state.settingsPart = part; state.edit = { logo: b.logo, accent: b.accent };
    var h = '';
    if (part === 'biz') {
      h += '<label class="l">Logo</label><div class="logoBox" id="logoBox">' + logoBoxHtml() + '</div>';
      h += field('Business name', 's_name', b.name, 'text', ' placeholder="Your name or business name"') +
        area('Address', 's_address', b.address, ' placeholder="Optional"') +
        '<div class="two"><div>' + field('Phone', 's_phone', b.phone, 'tel') + '</div><div>' + field('Email', 's_email', b.email, 'email', ' autocapitalize="off"') + '</div></div>' +
        field('Website', 's_website', b.website, 'text', ' autocapitalize="off" placeholder="Optional"') +
        '<div class="two"><div>' + field('Tax ID name', 's_taxLabel', b.taxLabel, 'text', ' placeholder="GSTIN, VAT, EIN"') + '</div><div>' + field('Tax ID', 's_taxId', b.taxId, 'text', ' autocapitalize="characters" placeholder="Optional"') + '</div></div>';
      return openSheet('Business details', h);
    }
    if (part === 'pay') {
      h += area('How to pay you', 's_payment', b.payment, ' placeholder="Bank name, account name, account number, IFSC or SWIFT" style="min-height:120px"') +
        '<p class="foot" style="margin:8px 2px">Printed in the payment section of every invoice.</p>' +
        field('UPI ID (India)', 's_upi', b.upiId, 'text', ' autocapitalize="off" placeholder="yourname@okbank"') +
        field('Name on UPI', 's_upiName', b.upiName, 'text', ' placeholder="Optional, defaults to business name"') +
        '<p class="foot" style="margin:8px 2px">With a UPI ID, rupee invoices get a QR code that fills in the exact amount when scanned. Check the ID carefully: payments go to it.</p>';
      return openSheet('Payment details', h);
    }
    if (part === 'inv') {
      h += field('Title on the invoice', 's_docTitle', b.docTitle, 'text', ' placeholder="Invoice or Tax Invoice"') +
        '<div class="three"><div>' + field('Number prefix', 's_prefix', b.prefix, 'text', ' autocapitalize="characters"') + '</div><div>' + field('Next number', 's_next', b.nextNo, 'number', ' inputmode="numeric" min="1"') + '</div><div>' + field('Digits', 's_pad', b.pad, 'number', ' inputmode="numeric" min="1" max="8"') + '</div></div>' +
        '<p class="foot" style="margin:6px 2px" id="numPrev">Next invoice: ' + esc(Core.invoiceNumber(b)) + '</p>' +
        '<div class="two"><div>' + field('Due after (days)', 's_due', b.dueDays, 'number', ' inputmode="numeric" min="0"') + '</div><div><label class="l" for="s_dateStyle">Date style</label><select id="s_dateStyle">' +
        opt('DMY', '05 Jan 2027', b.dateStyle) + opt('MDY', 'Jan 5, 2027', b.dateStyle) + opt('NUM', '05/01/2027', b.dateStyle) + opt('ISO', '2027-01-05', b.dateStyle) + '</select></div></div>' +
        '<label class="l" for="s_paper">Paper size</label><select id="s_paper">' + opt('A4', 'A4', b.paper) + opt('Letter', 'US Letter', b.paper) + '</select>' +
        '<label class="l">Accent colour</label><div class="swatches" id="swatches">' + swatchesHtml() + '</div>' +
        area('Default notes', 's_notes', b.notes) + area('Default terms', 's_terms', b.terms, ' placeholder="Optional"') +
        sw('Show item code column', 's_showCode', b.showCode) + field('Code column name', 's_codeLabel', b.codeLabel, 'text', ' placeholder="HSN/SAC, SKU"') +
        sw('Show signature line', 's_showSign', b.showSign) + sw('Show amount in words', 's_showWords', b.showWords);
      return openSheet('Invoice style', h);
    }
    if (part === 'prop') {
      h += field('Title on the proposal', 's_propTitle', b.propTitle, 'text', ' placeholder="Proposal, Quotation or Estimate"') +
        '<div class="two"><div>' + field('Number prefix', 's_propPrefix', b.propPrefix, 'text', ' autocapitalize="characters"') + '</div><div>' + field('Next number', 's_propNext', b.propNextNo, 'number', ' inputmode="numeric" min="1"') + '</div></div>' +
        field('Valid for (days)', 's_validDays', b.validDays, 'number', ' inputmode="numeric" min="1"') +
        area('Default opening note', 's_propIntro', b.propIntro, ' placeholder="Optional, for example: Thanks for the chat. Here is what I suggest."') +
        area('Default terms', 's_propTerms', b.propTerms, ' placeholder="Optional, for example: 50% to start, 50% on delivery"') +
        '<p class="foot" style="margin:8px 2px">Proposals use the same logo, colour, currency and tax settings as invoices.</p>';
      return openSheet('Proposal style', h);
    }
    if (part === 'money') {
      var known = Core.CURRENCIES[b.currency] && Core.CURRENCIES[b.currency].symbol === b.symbol;
      h += '<label class="l" for="s_cur">Currency</label><select id="s_cur">' + Object.keys(Core.CURRENCIES).map(function (k) { return opt(k, k + ' (' + Core.CURRENCIES[k].symbol.trim() + ')', known ? b.currency : ''); }).join('') + opt('custom', 'Other', known ? '' : 'custom') + '</select>' +
        '<div id="customCur" class="' + (known ? 'hide' : '') + '"><div class="three"><div>' + field('Code', 's_code', b.currency, 'text', ' autocapitalize="characters" maxlength="5"') + '</div><div>' + field('Symbol', 's_symbol', b.symbol, 'text') + '</div><div>' + field('Decimals', 's_dec', b.decimals, 'number', ' inputmode="numeric" min="0" max="3"') + '</div></div>' +
        '<div class="two"><div>' + field('Main unit (words)', 's_major', b.major, 'text', ' placeholder="Dollars"') + '</div><div>' + field('Small unit', 's_minor', b.minor, 'text', ' placeholder="Cents"') + '</div></div></div>' +
        '<p class="foot" style="margin:6px 2px">Changing the currency affects new invoices. Old invoices keep theirs.</p>' +
        '<h3 style="margin-left:2px">Tax on new invoices</h3><div class="group pad" style="margin-top:0">' + sw('Add tax by default', 's_taxOn', b.taxOn) +
        '<div class="two"><div>' + field('Tax name', 's_taxName', b.taxName, 'text', ' placeholder="GST, VAT"') + '</div><div>' + field('Rate %', 's_taxRate', b.taxRate, 'number', ' inputmode="decimal" step="any" min="0"') + '</div></div>' +
        sw('Split tax in two halves', 's_split', b.taxSplit) +
        '<div class="two"><div>' + field('First half', 's_splitA', b.splitA, 'text', ' placeholder="CGST"') + '</div><div>' + field('Second half', 's_splitB', b.splitB, 'text', ' placeholder="SGST"') + '</div></div>' +
        '<p class="foot" style="margin:8px 0 0">India: split into CGST and SGST for a client in your state. Turn split off and name it IGST for other states.</p></div>' +
        sw('Round totals to whole numbers', 's_round', b.roundOff);
      return openSheet('Currency and tax', h);
    }
  }
  function logoBoxHtml() {
    var l = state.edit && state.edit.logo;
    return (l ? '<img src="' + esc(l) + '" alt="Logo">' : '<span class="muted">No logo</span>') +
      '<button type="button" class="btn sm" data-act="pickLogo">' + (l ? 'Change' : 'Add logo') + '</button>' +
      (l ? '<button type="button" class="btn sm danger" data-act="rmLogo">Remove</button>' : '');
  }
  function swatchesHtml() {
    return ACCENTS.map(function (c) { return '<button type="button" aria-label="Colour ' + c + '" data-accent="' + c + '" style="background:' + c + '" class="' + (state.edit.accent === c ? 'on' : '') + '"></button>'; }).join('');
  }
  function saveSettings() {
    var b = data.biz, p = state.settingsPart;
    if (p === 'biz') {
      b.name = v('s_name').trim(); b.address = v('s_address').trim(); b.phone = v('s_phone').trim(); b.email = v('s_email').trim();
      b.website = v('s_website').trim(); b.taxLabel = v('s_taxLabel').trim(); b.taxId = v('s_taxId').trim(); b.logo = state.edit.logo || '';
    } else if (p === 'pay') {
      var u = v('s_upi').trim();
      if (u && !/^[\w.\-]{2,}@[\w.\-]{2,}$/.test(u)) { toast('That UPI ID does not look right. It should look like name@bank.'); return; }
      b.payment = v('s_payment').trim(); b.upiId = u; b.upiName = v('s_upiName').trim();
    } else if (p === 'inv') {
      var next = Math.floor(Core.num(v('s_next')));
      if (next < 1) { toast('The next number must be 1 or more.'); return; }
      b.docTitle = v('s_docTitle').trim() || 'Invoice'; b.prefix = v('s_prefix'); b.nextNo = next;
      b.pad = Math.max(1, Math.min(8, Math.floor(Core.num(v('s_pad'))) || 1)); b.dueDays = Math.max(0, Math.floor(Core.num(v('s_due'))));
      b.dateStyle = v('s_dateStyle'); b.paper = v('s_paper'); b.accent = state.edit.accent;
      b.notes = v('s_notes'); b.terms = v('s_terms'); b.showCode = on('s_showCode'); b.codeLabel = v('s_codeLabel').trim();
      b.showSign = on('s_showSign'); b.showWords = on('s_showWords');
    } else if (p === 'prop') {
      var pn = Math.floor(Core.num(v('s_propNext')));
      if (pn < 1) { toast('The next number must be 1 or more.'); return; }
      b.propTitle = v('s_propTitle').trim() || 'Proposal'; b.propPrefix = v('s_propPrefix'); b.propNextNo = pn;
      b.validDays = Math.max(1, Math.floor(Core.num(v('s_validDays'))) || 14);
      b.propIntro = v('s_propIntro'); b.propTerms = v('s_propTerms');
    } else if (p === 'money') {
      var k = v('s_cur');
      if (k !== 'custom') {
        var cc = Core.CURRENCIES[k];
        b.currency = cc.code; b.symbol = cc.symbol; b.locale = cc.locale; b.decimals = cc.decimals; b.major = cc.major; b.minor = cc.minor; b.words = cc.words;
      } else {
        var code = v('s_code').trim().toUpperCase();
        if (!code) { toast('Add a currency code, like EUR.'); return; }
        b.currency = code; b.symbol = v('s_symbol'); b.decimals = Math.max(0, Math.min(3, Math.floor(Core.num(v('s_dec')))));
        b.major = v('s_major').trim(); b.minor = v('s_minor').trim(); b.locale = 'en-US'; b.words = 'intl';
      }
      b.taxOn = on('s_taxOn'); b.taxName = v('s_taxName').trim() || 'Tax'; b.taxRate = Math.max(0, Core.num(v('s_taxRate')));
      b.taxSplit = on('s_split'); b.splitA = v('s_splitA').trim(); b.splitB = v('s_splitB').trim(); b.roundOff = on('s_round');
    }
    if (save()) {
      bizVer++;
      if (p === 'biz') loadLogo();
      closeSheet(); render(); toast('Saved');
    }
  }
  function pickLogo(file) {
    if (!file) return;
    var fr = new FileReader();
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        var sc = Math.min(1, 600 / img.width, 240 / img.height), w = Math.max(1, Math.round(img.width * sc)), h = Math.max(1, Math.round(img.height * sc));
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        var url = c.toDataURL('image/png');
        if (url.length > 350000) {
          var g = c.getContext('2d'), c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
          var g2 = c2.getContext('2d'); g2.fillStyle = '#ffffff'; g2.fillRect(0, 0, w, h); g2.drawImage(c, 0, 0);
          url = c2.toDataURL('image/jpeg', 0.85); g = null;
        }
        if (state.edit) { state.edit.logo = url; var box = document.getElementById('logoBox'); if (box) box.innerHTML = logoBoxHtml(); }
      };
      img.onerror = function () { toast('That image could not be opened. Try a PNG or JPG.'); };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  }

  // ---------------------------------------------------------------- backup
  function exportData() {
    data.prefs.lastBackup = Core.today();
    save();
    var name = 'pocket-invoice-backup-' + Core.today() + '.json';
    var blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), file = null;
    try { file = new File([blob], name, { type: 'application/json' }); } catch (e) { file = null; }
    var ok = false;
    try { ok = !!(file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })); } catch (e) { ok = false; }
    if (ok) navigator.share({ files: [file], title: name }).then(function () { toast('Backup exported'); }, function (err) { if (err && err.name !== 'AbortError') download({ blob: blob, name: name }); });
    else download({ blob: blob, name: name });
    render();
  }
  function importData(file) {
    if (!file) return;
    var fr = new FileReader();
    fr.onload = function () {
      var next;
      try { next = Core.cleanData(String(fr.result)); } catch (e) { toast(e && e.message ? e.message : 'That file could not be read.'); return; }
      var msg = 'Replace everything on this device with this backup? It has ' + next.invoices.length + ' invoices and ' + next.clients.length + ' clients.';
      if (!window.confirm(msg)) return;
      data = next; save(); bizVer++; loadLogo(); applyTheme(); go('invoices'); toast('Backup restored');
    };
    fr.onerror = function () { toast('That file could not be read.'); };
    fr.readAsText(file);
  }

  // ---------------------------------------------------------------- events
  document.addEventListener('click', function (ev) {
    var t = ev.target, el;
    if ((el = closest(t, '[data-go]'))) { ev.preventDefault(); state.q = ''; closeSheetIfOpen(); go(el.getAttribute('data-go')); return; }
    if ((el = closest(t, '[data-open]'))) { go('invoice', el.getAttribute('data-open'), el.getAttribute('data-from') || ''); return; }
    if ((el = closest(t, '[data-client]'))) { go('client', el.getAttribute('data-client')); return; }
    if ((el = closest(t, '[data-seg]'))) { state.seg = el.getAttribute('data-seg'); render(); return; }
    if ((el = closest(t, '[data-pseg]'))) { state.pseg = el.getAttribute('data-pseg'); render(); return; }
    if ((el = closest(t, '[data-openprop]'))) { go('proposal', el.getAttribute('data-openprop'), state.view === 'client' ? 'client' : ''); return; }
    if ((el = closest(t, '[data-service]'))) { serviceForm(findService(el.getAttribute('data-service'))); return; }
    if ((el = closest(t, '[data-part]'))) { settingsForm(el.getAttribute('data-part')); return; }
    if ((el = closest(t, '[data-themepick]'))) { data.prefs.theme = el.getAttribute('data-themepick'); save(); applyTheme(); render(); return; }
    if ((el = closest(t, '[data-disc]'))) { readEditor(); state.edit.discType = el.getAttribute('data-disc'); rerenderEditor(); return; }
    if ((el = closest(t, '[data-accent]'))) { state.edit.accent = el.getAttribute('data-accent'); document.getElementById('swatches').innerHTML = swatchesHtml(); return; }
    if (!(el = closest(t, '[data-act]'))) return;
    var act = el.getAttribute('data-act'), inv = curDoc();
    switch (act) {
      case 'newProposal': newProposal(el.getAttribute('data-for') || ''); break;
      case 'markAccepted': if (inv) { setStatus(inv, 'accepted'); toast('Marked as accepted'); } break;
      case 'markDeclined': if (inv) { setStatus(inv, 'declined'); toast('Marked as declined'); } break;
      case 'reopen': if (inv) { setStatus(inv, 'sent'); toast('Proposal reopened'); } break;
      case 'toInvoice': if (inv) proposalToInvoice(inv); break;
      case 'followUp': followUp(); break;
      case 'calc': openCalc(); break;
      case 'addPart': readCalc(); state.edit.parts.push({ name: '', hours: '' }); rerenderCalc(); break;
      case 'rmPart': readCalc(); state.edit.parts.splice(+el.getAttribute('data-i'), 1); rerenderCalc(); break;
      case 'addExtra': readCalc(); state.edit.extras.push({ name: '', amt: '' }); rerenderCalc(); break;
      case 'rmExtra': readCalc(); state.edit.extras.splice(+el.getAttribute('data-i'), 1); rerenderCalc(); break;
      case 'calcProposal': calcUse('proposal'); break;
      case 'calcInvoice': calcUse('invoice'); break;
      case 'addScope': readEditor(); state.edit.scope.push({ t: '', on: true }); rerenderEditor();
        var ls = sheetBody.querySelectorAll('[data-s]'); if (ls.length) ls[ls.length - 1].focus(); break;
      case 'rmScope': readEditor(); state.edit.scope.splice(+el.getAttribute('data-i'), 1); rerenderEditor(); break;
      case 'newService': serviceForm(null); break;
      case 'deleteService':
        var sv = state.edit && findService(state.edit.id);
        if (sv && window.confirm('Delete the saved service ' + (sv.name || '') + '? Proposals already made keep it.')) {
          data.services = data.services.filter(function (x) { return x.id !== sv.id; }); save(); closeSheet(); render(); toast('Service deleted');
        }
        break;
      case 'newInvoice': newInvoice(el.getAttribute('data-for') || ''); break;
      case 'newClient': clientForm({ name: '', company: '', phone: '', email: '', address: '', taxId: '' }, true); break;
      case 'sample':
        if (data.invoices.length || data.clients.length || data.proposals.length) return;
        var keepTheme = data.prefs.theme; data = Core.sampleData(); data.prefs.theme = keepTheme;
        save(); bizVer++; go('invoices'); toast('Sample data loaded. Erase it in Settings when you are ready.'); break;
      case 'share': share(); break;
      case 'savePdf': if (inv) { try { download(buildPdf(inv)); } catch (e) { toast('Could not make the PDF. Try again.'); } } break;
      case 'markSent': if (inv) { setStatus(inv, 'sent'); toast('Marked as sent'); } break;
      case 'markPaid': if (inv) { setStatus(inv, 'paid'); toast('Marked as paid'); } break;
      case 'markUnpaid': if (inv) { setStatus(inv, 'sent'); toast('Marked as unpaid'); } break;
      case 'remind': remind(); break;
      case 'edit': if (inv) invoiceEditor(inv); break;
      case 'duplicate': if (inv) duplicate(inv); break;
      case 'deleteInvoice':
        if (inv && inv.kind === 'proposal') {
          if (window.confirm('Delete proposal ' + inv.number + '? This cannot be undone.')) {
            data.proposals = data.proposals.filter(function (i) { return i.id !== inv.id; }); save(); go(state.from === 'client' && inv.clientId ? 'client' : 'proposals', inv.clientId); toast('Proposal deleted');
          }
        } else if (inv && window.confirm('Delete invoice ' + inv.number + '? This cannot be undone.')) {
          data.invoices = data.invoices.filter(function (i) { return i.id !== inv.id; });
          data.proposals.forEach(function (p) { if (p.invoiceId === inv.id) p.invoiceId = ''; });
          save(); go(state.from === 'client' && inv.clientId ? 'client' : 'invoices', inv.clientId); toast('Invoice deleted');
        }
        break;
      case 'deleteClient':
        var c = findClient(state.id); if (!c) return;
        var n = data.invoices.filter(function (i) { return i.clientId === c.id; }).length;
        if (window.confirm('Delete ' + c.name + '?' + (n ? ' Their ' + n + ' invoice' + (n === 1 ? '' : 's') + ' stay, with the details already on them.' : ''))) {
          data.clients = data.clients.filter(function (x) { return x.id !== c.id; });
          data.invoices.concat(data.proposals).forEach(function (i) { if (i.clientId === c.id) i.clientId = ''; });
          save(); go('clients'); toast('Client deleted');
        }
        break;
      case 'addItem': readEditor(); state.edit.items.push({ d: '', code: '', q: 1, r: '' }); rerenderEditor();
        var last = sheetBody.querySelectorAll('#items [data-k="d"]'); if (last.length) last[last.length - 1].focus(); break;
      case 'rmItem': readEditor(); state.edit.items.splice(+el.getAttribute('data-i'), 1); rerenderEditor(); break;
      case 'pickLogo': document.getElementById('logoFile').click(); break;
      case 'rmLogo': state.edit.logo = ''; document.getElementById('logoBox').innerHTML = logoBoxHtml(); break;
      case 'exportData': exportData(); break;
      case 'importData': document.getElementById('importFile').click(); break;
      case 'wipe':
        if (window.confirm('Erase all invoices, clients and settings on this device? Export a backup first if you might need them.') &&
          window.confirm('Are you sure? This cannot be undone.')) {
          var theme = data.prefs.theme; data = Core.emptyData(); data.prefs.theme = theme; save(); bizVer++; loadLogo(); go('invoices'); toast('All data erased');
        }
        break;
    }
  });
  function closeSheetIfOpen() { if (sheetWrap.className === 'open') closeSheet(); }
  document.getElementById('backBtn').addEventListener('click', function () {
    if ((state.view === 'invoice' || state.view === 'proposal') && state.from === 'client') { var inv = curDoc(); if (inv && inv.clientId) { go('client', inv.clientId); return; } }
    if (state.view === 'invoice' && state.from === 'proposal') { var src = data.proposals.filter(function (p) { return p.invoiceId === state.id; })[0]; if (src) { go('proposal', src.id); return; } }
    go({ client: 'clients', proposal: 'proposals', services: 'settings' }[state.view] || 'invoices');
  });
  document.getElementById('addBtn').addEventListener('click', function () {
    if (state.view === 'clients') clientForm({ name: '', company: '', phone: '', email: '', address: '', taxId: '' }, true);
    else if (state.view === 'proposals') newProposal('');
    else if (state.view === 'services') serviceForm(null);
    else newInvoice('');
  });
  document.getElementById('editBtn').addEventListener('click', function () {
    if (state.view === 'invoice' || state.view === 'proposal') { var inv = curDoc(); if (inv) invoiceEditor(inv); }
    if (state.view === 'client') { var c = findClient(state.id); if (c) clientForm(c, false); }
  });
  document.getElementById('sheetClose').addEventListener('click', closeSheet);
  document.getElementById('shade').addEventListener('click', closeSheet);
  document.getElementById('sheetSave').addEventListener('click', function () {
    if (isDocEdit()) saveInvoice();
    else if (state.editKind === 'service') saveService();
    else if (state.editKind === 'client') saveClient();
    else if (state.editKind === 'settings') saveSettings();
  });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && sheetWrap.className === 'open') closeSheet(); });
  document.getElementById('importFile').addEventListener('change', function () { var f = this.files && this.files[0]; this.value = ''; importData(f); });
  document.getElementById('logoFile').addEventListener('change', function () { var f = this.files && this.files[0]; this.value = ''; pickLogo(f); });
  view.addEventListener('input', function (ev) {
    if (ev.target.id === 'q') {
      state.q = ev.target.value;
      var which = state.view === 'clients' ? 'cliList' : state.view === 'proposals' ? 'propList' : 'invList';
      var box = document.getElementById(which);
      if (box) box.innerHTML = which === 'cliList' ? cliListHtml() : which === 'propList' ? propListHtml() : invListHtml();
    }
  });
  sheetBody.addEventListener('input', function (ev) {
    var t = ev.target;
    if (state.editKind === 'calc') { readCalc(); updateCalc(); data.prefs.calc = copy(state.edit); clearTimeout(saveCalcT); saveCalcT = setTimeout(save, 400); return; }
    if (isDocEdit()) {
      readEditor();
      if (t.getAttribute('data-k') === 'd') {
        // a past item fills in its price and code
        var i = +t.getAttribute('data-i'), it = state.edit.items[i], hit = null;
        pastItems().forEach(function (p) { if (!hit && p.d.toLowerCase() === String(t.value).trim().toLowerCase()) hit = p; });
        if (hit && it && (it.r === '' || it.r === undefined)) {
          it.r = hit.r; if (hit.code && !it.code) it.code = hit.code;
          var rr = sheetBody.querySelector('[data-k="r"][data-i="' + i + '"]'); if (rr) rr.value = hit.r;
          var cc = sheetBody.querySelector('[data-k="code"][data-i="' + i + '"]'); if (cc && hit.code) cc.value = hit.code;
        }
      }
      updateSum();
    }
    if (state.editKind === 'settings' && /^s_(prefix|next|pad)$/.test(t.id) && document.getElementById('s_pad')) {
      var p = document.getElementById('numPrev');
      if (p) p.textContent = 'Next invoice: ' + Core.invoiceNumber({ prefix: v('s_prefix'), nextNo: Math.max(1, Math.floor(Core.num(v('s_next')))), pad: Math.max(1, Math.floor(Core.num(v('s_pad'))) || 1) });
    }
  });
  var saveCalcT = 0;
  sheetBody.addEventListener('change', function (ev) {
    var t = ev.target;
    if (state.editKind === 'calc') { readCalc(); updateCalc(); data.prefs.calc = copy(state.edit); save(); return; }
    if (isDocEdit()) {
      if (t.id === 'e_service' && t.value) { addService(findService(t.value)); return; }
      if (t.id === 'e_client') { readEditor(); document.getElementById('newClientBox').classList.toggle('hide', t.value !== '__new'); }
      if (t.id === 'e_taxOn') document.getElementById('taxBox').classList.toggle('hide', !t.checked);
      if (t.id === 'e_issue' && Core.validIso(t.value) && state.edit.isNew) {
        var d = document.getElementById('e_due'); if (d) d.value = Core.addDays(t.value, Core.num(data.biz.dueDays));
        var vu = document.getElementById('e_valid'); if (vu) vu.value = Core.addDays(t.value, Core.num(data.biz.validDays) || 14);
      }
      readEditor(); updateSum();
    }
    if (state.editKind === 'settings' && t.id === 's_cur') document.getElementById('customCur').classList.toggle('hide', t.value !== 'custom');
  });

  // ---------------------------------------------------------------- start
  applyTheme(); applyLayout(); loadLogo(); render(); askPersist();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* offline mode not available */ }); });
  }
  window.PocketInvoice = { state: state, get data() { return data; } }; // for tests
}());
