/*
 * Pocket Invoice core: money maths, invoice layout, PDF writer and QR codes.
 * No dependencies. Runs in the browser (window.PICore) and in Node (require) for tests.
 * Written for Safari 15 and newer, so it avoids newer JavaScript features.
 */
(function (root) {
  'use strict';

  var VERSION = '1.1.0';

  // ------------------------------------------------------------------ small helpers
  function num(v) { var n = parseFloat(String(v === undefined || v === null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
  function round(x, d) {
    var p = Math.pow(10, d || 0);
    var s = x < 0 ? -1 : 1;
    return s * Math.round((Math.abs(x) + 1e-9) * p) / p;
  }
  function pad(n, w) { var s = String(Math.max(0, Math.floor(n))); while (s.length < w) s = '0' + s; return s; }
  function str(v) { return v === undefined || v === null ? '' : String(v); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2); }
  function today() { return isoDate(new Date()); }
  function addDays(iso, n) {
    var p = String(iso || today()).split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2] + (n || 0), 12);
    return isoDate(d);
  }
  function validIso(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
  function fmtDate(iso, style) {
    if (!validIso(iso)) return str(iso);
    var p = iso.split('-'), y = p[0], m = +p[1], d = +p[2];
    if (style === 'MDY') return MONTHS[m - 1] + ' ' + d + ', ' + y;
    if (style === 'NUM') return pad(d, 2) + '/' + pad(m, 2) + '/' + y;
    if (style === 'ISO') return iso;
    return pad(d, 2) + ' ' + MONTHS[m - 1] + ' ' + y;
  }

  // ------------------------------------------------------------------ currencies
  var CURRENCIES = {
    INR: { code: 'INR', symbol: '₹', locale: 'en-IN', decimals: 2, major: 'Rupees', minor: 'Paise', words: 'indian' },
    USD: { code: 'USD', symbol: '$', locale: 'en-US', decimals: 2, major: 'Dollars', minor: 'Cents', words: 'intl' },
    EUR: { code: 'EUR', symbol: '€', locale: 'en-IE', decimals: 2, major: 'Euros', minor: 'Cents', words: 'intl' },
    GBP: { code: 'GBP', symbol: '£', locale: 'en-GB', decimals: 2, major: 'Pounds', minor: 'Pence', words: 'intl' },
    AUD: { code: 'AUD', symbol: 'A$', locale: 'en-AU', decimals: 2, major: 'Dollars', minor: 'Cents', words: 'intl' },
    CAD: { code: 'CAD', symbol: 'C$', locale: 'en-CA', decimals: 2, major: 'Dollars', minor: 'Cents', words: 'intl' },
    SGD: { code: 'SGD', symbol: 'S$', locale: 'en-SG', decimals: 2, major: 'Dollars', minor: 'Cents', words: 'intl' },
    AED: { code: 'AED', symbol: 'AED ', locale: 'en-AE', decimals: 2, major: 'Dirhams', minor: 'Fils', words: 'intl' },
    NPR: { code: 'NPR', symbol: 'Rs ', locale: 'en-IN', decimals: 2, major: 'Rupees', minor: 'Paisa', words: 'indian' },
    PKR: { code: 'PKR', symbol: 'Rs ', locale: 'en-IN', decimals: 2, major: 'Rupees', minor: 'Paisa', words: 'indian' },
    LKR: { code: 'LKR', symbol: 'Rs ', locale: 'en-US', decimals: 2, major: 'Rupees', minor: 'Cents', words: 'intl' },
    BDT: { code: 'BDT', symbol: '৳', locale: 'en-IN', decimals: 2, major: 'Taka', minor: 'Poisha', words: 'indian' },
    NGN: { code: 'NGN', symbol: '₦', locale: 'en-US', decimals: 2, major: 'Naira', minor: 'Kobo', words: 'intl' },
    ZAR: { code: 'ZAR', symbol: 'R ', locale: 'en-US', decimals: 2, major: 'Rand', minor: 'Cents', words: 'intl' },
    JPY: { code: 'JPY', symbol: '¥', locale: 'en-US', decimals: 0, major: 'Yen', minor: '', words: 'intl' }
  };

  var nfCache = {};
  function numberFmt(n, locale, d) {
    var key = locale + '|' + d, f = nfCache[key];
    if (!f) {
      try { f = new Intl.NumberFormat(locale || 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
      catch (e) { f = new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
      nfCache[key] = f;
    }
    return f.format(n);
  }
  function money(n, cur) {
    cur = cur || CURRENCIES.INR;
    var d = cur.decimals === undefined ? 2 : cur.decimals;
    var v = round(n, d);
    return (v < 0 ? '-' : '') + (cur.symbol || '') + numberFmt(Math.abs(v), cur.locale, d);
  }
  function qtyFmt(n) {
    var v = round(n, 3);
    return String(v).indexOf('.') >= 0 ? String(v) : String(v);
  }

  // ------------------------------------------------------------------ amount in words
  var ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
    'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  var TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  function two(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''); }
  function three(n) {
    var h = Math.floor(n / 100), r = n % 100, out = [];
    if (h) out.push(ONES[h] + ' Hundred');
    if (r) out.push(two(r));
    return out.join(' ');
  }
  function wordsIndian(n) {
    if (n === 0) return 'Zero';
    var out = [];
    var crore = Math.floor(n / 1e7); n = n % 1e7;
    var lakh = Math.floor(n / 1e5); n = n % 1e5;
    var th = Math.floor(n / 1e3); n = n % 1e3;
    if (crore) out.push(wordsIndian(crore) + ' Crore');
    if (lakh) out.push(two(lakh) + ' Lakh');
    if (th) out.push(two(th) + ' Thousand');
    if (n) out.push(three(n));
    return out.join(' ');
  }
  function wordsIntl(n) {
    if (n === 0) return 'Zero';
    var units = ['', ' Thousand', ' Million', ' Billion', ' Trillion'], out = [], i = 0;
    while (n > 0 && i < units.length) {
      var c = n % 1000;
      if (c) out.unshift(three(c) + units[i]);
      n = Math.floor(n / 1000); i++;
    }
    return out.join(' ');
  }
  function amountWords(total, cur) {
    cur = cur || CURRENCIES.INR;
    var d = cur.decimals === undefined ? 2 : cur.decimals;
    var v = Math.abs(round(total, d));
    var major = Math.floor(v + 1e-9);
    var minor = d ? Math.round((v - major) * Math.pow(10, d)) : 0;
    var fn = cur.words === 'indian' ? wordsIndian : wordsIntl;
    var s = (cur.major ? cur.major + ' ' : '') + fn(major);
    if (minor && cur.minor) s += ' and ' + fn(minor) + ' ' + cur.minor;
    return s + ' Only';
  }

  // ------------------------------------------------------------------ data model
  function defaultBiz() {
    return {
      name: '', logo: '', address: '', email: '', phone: '', website: '',
      taxLabel: 'GSTIN', taxId: '',
      payment: '', upiId: '', upiName: '',
      currency: 'INR', symbol: '₹', locale: 'en-IN', decimals: 2, major: 'Rupees', minor: 'Paise', words: 'indian',
      prefix: 'INV-', nextNo: 1, pad: 3, dueDays: 7, dateStyle: 'DMY',
      docTitle: 'Invoice', notes: 'Thank you for your business.', terms: '',
      taxOn: false, taxName: 'GST', taxRate: 18, taxSplit: true, splitA: 'CGST', splitB: 'SGST',
      roundOff: false, showWords: true, showCode: false, codeLabel: 'HSN/SAC',
      paper: 'A4', accent: '#007aff', showSign: false,
      propTitle: 'Proposal', propPrefix: 'PR-', propNextNo: 1, validDays: 14,
      propIntro: '', propTerms: ''
    };
  }
  function emptyData() {
    return { v: 2, biz: defaultBiz(), clients: [], invoices: [], proposals: [], services: [], prefs: { theme: 'auto' } };
  }
  function curOf(biz) {
    return { code: str(biz.currency), symbol: str(biz.symbol), locale: str(biz.locale) || 'en-US',
      decimals: Math.max(0, Math.min(3, Math.floor(num(biz.decimals)))), major: str(biz.major), minor: str(biz.minor),
      words: biz.words === 'indian' ? 'indian' : 'intl' };
  }
  function invoiceNumber(biz, n) { return str(biz.prefix) + pad(n === undefined ? biz.nextNo : n, Math.max(1, Math.min(8, num(biz.pad) || 1))); }

  function proposalNumber(biz, n) { return str(biz.propPrefix) + pad(n === undefined ? biz.propNextNo : n, Math.max(1, Math.min(8, num(biz.pad) || 1))); }

  function newProposal(data, clientId) {
    var b = data.biz, d = newInvoice(data, clientId);
    d.kind = 'proposal'; d.number = proposalNumber(b); d.due = ''; d.notes = '';
    d.title = ''; d.validUntil = addDays(today(), num(b.validDays) || 14); d.intro = b.propIntro; d.terms = b.propTerms;
    d.scope = []; d.timeline = ''; d.invoiceId = ''; d.acceptedOn = '';
    return d;
  }

  function newInvoice(data, clientId) {
    var b = data.biz;
    return {
      id: uid(), number: invoiceNumber(b), clientId: clientId || '', client: null,
      issue: today(), due: addDays(today(), num(b.dueDays)),
      items: [{ d: '', code: '', q: 1, r: '' }],
      taxOn: !!b.taxOn, taxName: b.taxName, taxRate: num(b.taxRate), taxSplit: !!b.taxSplit, splitA: b.splitA, splitB: b.splitB,
      discType: 'pct', disc: '', roundOff: !!b.roundOff,
      notes: b.notes, terms: b.terms, status: 'draft', sentOn: '', paidOn: '',
      cur: curOf(b), created: Date.now(), updated: Date.now(), isNew: true
    };
  }

  function clientSnapshot(c) {
    if (!c) return null;
    return { name: str(c.name), company: str(c.company), email: str(c.email), phone: str(c.phone), address: str(c.address), taxId: str(c.taxId) };
  }

  // Works out every figure on an invoice. Rounds each line, then the totals, to the currency's decimals.
  function compute(inv) {
    var cur = inv.cur || CURRENCIES.INR, d = cur.decimals === undefined ? 2 : cur.decimals;
    var items = [], sub = 0;
    (inv.items || []).forEach(function (it) {
      if (!str(it.d).trim() && !num(it.r)) return;
      var q = num(it.q === '' ? 1 : it.q), r = num(it.r), amt = round(q * r, d);
      sub = round(sub + amt, d);
      items.push({ d: str(it.d), code: str(it.code), q: q, r: r, amt: amt });
    });
    var disc = 0, discLabel = '';
    var dv = num(inv.disc);
    if (dv > 0) {
      if (inv.discType === 'amt') { disc = Math.min(round(dv, d), sub); discLabel = 'Discount'; }
      else { var pct = Math.min(dv, 100); disc = round(sub * pct / 100, d); discLabel = 'Discount (' + round(pct, 2) + '%)'; }
    }
    var taxable = round(sub - disc, d), taxes = [], tax = 0;
    if (inv.taxOn && num(inv.taxRate) > 0) {
      var rate = num(inv.taxRate);
      tax = round(taxable * rate / 100, d);
      if (inv.taxSplit) {
        var a = round(tax / 2, d), b = round(tax - a, d), half = round(rate / 2, 3);
        taxes.push({ label: (str(inv.splitA) || 'Tax A') + ' (' + half + '%)', amt: a });
        taxes.push({ label: (str(inv.splitB) || 'Tax B') + ' (' + half + '%)', amt: b });
      } else {
        taxes.push({ label: (str(inv.taxName) || 'Tax') + ' (' + round(rate, 3) + '%)', amt: tax });
      }
    }
    var total = round(taxable + tax, d), roundOff = 0;
    if (inv.roundOff && d > 0) {
      var whole = Math.round(total);
      roundOff = round(whole - total, d);
      total = whole;
    }
    return { cur: cur, items: items, sub: sub, disc: disc, discLabel: discLabel, taxable: taxable, taxes: taxes, tax: tax,
      roundOff: roundOff, total: total, words: amountWords(total, cur) };
  }

  function statusOf(inv, now) {
    if (inv.kind === 'proposal') {
      if (inv.status === 'accepted' || inv.status === 'declined') return inv.status;
      if (inv.status === 'sent') return validIso(inv.validUntil) && inv.validUntil < (now || today()) ? 'expired' : 'sent';
      return 'draft';
    }
    if (inv.status === 'paid') return 'paid';
    if (inv.status === 'sent') return validIso(inv.due) && inv.due < (now || today()) ? 'overdue' : 'sent';
    return 'draft';
  }

  // Checks a backup file before it replaces anything. Returns clean data or throws a readable error.
  function cleanData(raw) {
    var o = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!o || typeof o !== 'object' || !o.biz || !Array.isArray(o.clients) || !Array.isArray(o.invoices)) {
      throw new Error('This file is not a Pocket Invoice backup.');
    }
    var out = emptyData(), b = defaultBiz();
    Object.keys(b).forEach(function (k) {
      if (o.biz[k] === undefined || o.biz[k] === null) return;
      out.biz[k] = typeof b[k] === 'number' ? num(o.biz[k]) : typeof b[k] === 'boolean' ? !!o.biz[k] : str(o.biz[k]);
    });
    if (out.biz.logo && out.biz.logo.indexOf('data:image/') !== 0) out.biz.logo = '';
    if (!/^#[0-9a-fA-F]{6}$/.test(out.biz.accent)) out.biz.accent = '#007aff';
    out.biz.nextNo = Math.max(1, Math.floor(out.biz.nextNo));
    var ids = {};
    out.clients = o.clients.filter(function (c) { return c && typeof c === 'object'; }).map(function (c) {
      var id = str(c.id) || uid(); ids[id] = 1;
      return { id: id, name: str(c.name), company: str(c.company), email: str(c.email), phone: str(c.phone),
        address: str(c.address), taxId: str(c.taxId), created: num(c.created) || Date.now() };
    });
    function cleanDoc(i) {
      var cur = i.cur && typeof i.cur === 'object' ? curOf(i.cur.code !== undefined ? { currency: i.cur.code, symbol: i.cur.symbol,
        locale: i.cur.locale, decimals: i.cur.decimals, major: i.cur.major, minor: i.cur.minor, words: i.cur.words } : {}) : curOf(out.biz);
      return {
        id: str(i.id) || uid(), number: str(i.number), clientId: ids[str(i.clientId)] ? str(i.clientId) : '',
        client: i.client && typeof i.client === 'object' ? clientSnapshot(i.client) : null,
        issue: validIso(i.issue) ? i.issue : today(), due: validIso(i.due) ? i.due : '',
        items: (Array.isArray(i.items) ? i.items : []).map(function (it) {
          it = it || {};
          return { d: str(it.d), code: str(it.code), q: it.q === '' ? '' : num(it.q), r: it.r === '' ? '' : num(it.r) };
        }),
        taxOn: !!i.taxOn, taxName: str(i.taxName), taxRate: num(i.taxRate), taxSplit: !!i.taxSplit, splitA: str(i.splitA), splitB: str(i.splitB),
        discType: i.discType === 'amt' ? 'amt' : 'pct', disc: i.disc === '' ? '' : num(i.disc), roundOff: !!i.roundOff,
        notes: str(i.notes), terms: str(i.terms),
        status: i.status === 'paid' || i.status === 'sent' ? i.status : 'draft',
        sentOn: validIso(i.sentOn) ? i.sentOn : '', paidOn: validIso(i.paidOn) ? i.paidOn : '',
        cur: cur, created: num(i.created) || Date.now(), updated: num(i.updated) || Date.now()
      };
    }
    function isObj(x) { return x && typeof x === 'object'; }
    out.invoices = o.invoices.filter(isObj).map(cleanDoc);
    var invIds = {};
    out.invoices.forEach(function (i) { invIds[i.id] = 1; });
    out.proposals = (Array.isArray(o.proposals) ? o.proposals : []).filter(isObj).map(function (p) {
      var d = cleanDoc(p);
      d.kind = 'proposal';
      d.status = /^(sent|accepted|declined)$/.test(p.status) ? p.status : 'draft';
      d.paidOn = '';
      d.title = str(p.title); d.validUntil = validIso(p.validUntil) ? p.validUntil : '';
      d.intro = str(p.intro); d.timeline = str(p.timeline);
      d.scope = (Array.isArray(p.scope) ? p.scope : []).filter(isObj).map(function (x) { return { t: str(x.t), on: x.on !== false }; });
      d.invoiceId = invIds[str(p.invoiceId)] ? str(p.invoiceId) : '';
      d.acceptedOn = validIso(p.acceptedOn) ? p.acceptedOn : '';
      return d;
    });
    out.services = (Array.isArray(o.services) ? o.services : []).filter(isObj).map(function (x) {
      return { id: str(x.id) || uid(), name: str(x.name), price: x.price === '' ? '' : num(x.price), code: str(x.code),
        includes: (Array.isArray(x.includes) ? x.includes : []).map(str).filter(function (t) { return t.trim(); }),
        timeline: str(x.timeline) };
    });
    if (o.prefs && o.prefs.calc && typeof o.prefs.calc === 'object') {
      var pc = o.prefs.calc;
      out.prefs.calc = { name: str(pc.name), rate: pc.rate === '' ? '' : num(pc.rate), buffer: num(pc.buffer), roundTo: num(pc.roundTo), taxOn: !!pc.taxOn,
        parts: (Array.isArray(pc.parts) ? pc.parts : []).filter(isObj).map(function (p) { return { name: str(p.name), hours: p.hours === '' ? '' : num(p.hours) }; }),
        extras: (Array.isArray(pc.extras) ? pc.extras : []).filter(isObj).map(function (x) { return { name: str(x.name), amt: x.amt === '' ? '' : num(x.amt) }; }) };
    }
    if (o.prefs && validIso(o.prefs.lastBackup)) out.prefs.lastBackup = o.prefs.lastBackup;
    if (o.prefs && /^(auto|light|dark)$/.test(o.prefs.theme)) out.prefs.theme = o.prefs.theme;
    return out;
  }

  // ------------------------------------------------------------------ project price calculator
  // o: { parts: [{ name, hours }], rate, extras: [{ name, amt }], buffer (%), roundTo, taxOn, taxRate, decimals }
  function priceCalc(o) {
    o = o || {};
    var d = o.decimals === undefined ? 2 : o.decimals, hours = 0, extras = 0;
    (o.parts || []).forEach(function (p) { hours += Math.max(0, num(p.hours)); });
    (o.extras || []).forEach(function (x) { extras += Math.max(0, num(x.amt)); });
    hours = round(hours, 2);
    var labour = round(hours * Math.max(0, num(o.rate)), d);
    var base = round(labour + extras, d);
    var buffer = round(base * Math.max(0, num(o.buffer)) / 100, d);
    var price = round(base + buffer, d), step = Math.max(0, num(o.roundTo)), rounded = price;
    if (step > 0 && price > 0) rounded = Math.ceil(price / step - 1e-9) * step;
    var roundUp = round(rounded - price, d);
    var tax = o.taxOn ? round(rounded * Math.max(0, num(o.taxRate)) / 100, d) : 0;
    return { hours: hours, labour: labour, extras: round(extras, d), buffer: buffer, price: rounded, roundUp: roundUp,
      tax: tax, total: round(rounded + tax, d), perHour: hours > 0 ? round(rounded / hours, d) : 0 };
  }

  // ------------------------------------------------------------------ UPI payment link (India)
  function upiLink(biz, inv, total) {
    var id = str(biz.upiId).trim();
    if (!id || !/^[\w.\-]{2,}@[\w.\-]{2,}$/.test(id)) return '';
    if (!inv.cur || inv.cur.code !== 'INR' || !(total > 0)) return '';
    var parts = ['pa=' + id, 'pn=' + encodeURIComponent((str(biz.upiName) || str(biz.name) || 'Payee').slice(0, 40)),
      'am=' + round(total, 2).toFixed(2), 'cu=INR'];
    if (inv.number) parts.push('tn=' + encodeURIComponent(('Invoice ' + inv.number).slice(0, 40)));
    return 'upi://pay?' + parts.join('&');
  }

  // ------------------------------------------------------------------ QR code (byte mode, medium error correction)
  // Follows the QR Code specification (ISO/IEC 18004). Versions 1 to 10 cover up to 213 bytes, plenty for a UPI link.
  var QR = (function () {
    var ECC_M = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
    var BLOCKS_M = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
    function rawModules(ver) {
      var r = (16 * ver + 128) * ver + 64;
      if (ver >= 2) { var na = Math.floor(ver / 7) + 2; r -= (25 * na - 10) * na - 55; if (ver >= 7) r -= 36; }
      return r;
    }
    function dataCodewords(ver) { return Math.floor(rawModules(ver) / 8) - ECC_M[ver] * BLOCKS_M[ver]; }
    function gfMul(x, y) {
      var z = 0;
      for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; }
      return z & 0xFF;
    }
    function rsDivisor(deg) {
      var res = [], i, j, root = 1;
      for (i = 0; i < deg - 1; i++) res.push(0);
      res.push(1);
      for (i = 0; i < deg; i++) {
        for (j = 0; j < res.length; j++) { res[j] = gfMul(res[j], root); if (j + 1 < res.length) res[j] ^= res[j + 1]; }
        root = gfMul(root, 0x02);
      }
      return res;
    }
    function rsRemainder(data, div) {
      var res = div.map(function () { return 0; });
      data.forEach(function (b) {
        var f = b ^ res.shift(); res.push(0);
        div.forEach(function (c, i) { res[i] ^= gfMul(c, f); });
      });
      return res;
    }
    function utf8(s) {
      var out = [], e = unescape(encodeURIComponent(s));
      for (var i = 0; i < e.length; i++) out.push(e.charCodeAt(i));
      return out;
    }
    function alignPos(ver, size) {
      if (ver === 1) return [];
      var na = Math.floor(ver / 7) + 2;
      var step = Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2;
      var res = [6];
      for (var p = size - 7; res.length < na; p -= step) res.splice(1, 0, p);
      return res;
    }
    function encode(text) {
      var bytes = utf8(text), ver, i;
      for (ver = 1; ver <= 10; ver++) {
        var cc = ver < 10 ? 8 : 16;
        if (4 + cc + bytes.length * 8 <= dataCodewords(ver) * 8) break;
      }
      if (ver > 10) throw new Error('Too long for a QR code');
      var ccBits = ver < 10 ? 8 : 16, bits = [];
      function put(v, n) { for (var k = n - 1; k >= 0; k--) bits.push((v >>> k) & 1); }
      put(4, 4); put(bytes.length, ccBits);
      bytes.forEach(function (b) { put(b, 8); });
      var cap = dataCodewords(ver) * 8;
      put(0, Math.min(4, cap - bits.length));
      put(0, (8 - bits.length % 8) % 8);
      for (var padB = 0xEC; bits.length < cap; padB ^= 0xEC ^ 0x11) put(padB, 8);
      var data = [];
      for (i = 0; i < bits.length; i += 8) { var v = 0; for (var k = 0; k < 8; k++) v = (v << 1) | bits[i + k]; data.push(v); }

      // error correction and interleaving
      var nb = BLOCKS_M[ver], eccLen = ECC_M[ver], raw = Math.floor(rawModules(ver) / 8);
      var nShort = nb - raw % nb, shortLen = Math.floor(raw / nb), div = rsDivisor(eccLen), blocks = [], pos = 0;
      for (i = 0; i < nb; i++) {
        var dat = data.slice(pos, pos + shortLen - eccLen + (i < nShort ? 0 : 1));
        pos += dat.length;
        var ecc = rsRemainder(dat, div);
        if (i < nShort) dat.push(0);
        blocks.push(dat.concat(ecc));
      }
      var cw = [];
      for (i = 0; i < blocks[0].length; i++) {
        for (var j = 0; j < blocks.length; j++) if (i !== shortLen - eccLen || j >= nShort) cw.push(blocks[j][i]);
      }

      var size = ver * 4 + 17, mod = [], fn = [];
      for (i = 0; i < size; i++) { mod.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
      function setF(x, y, dark) { mod[y][x] = dark; fn[y][x] = true; }
      for (i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
      [[3, 3], [size - 4, 3], [3, size - 4]].forEach(function (c) {
        for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
          var d = Math.max(Math.abs(dx), Math.abs(dy)), xx = c[0] + dx, yy = c[1] + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) setF(xx, yy, d !== 2 && d !== 4);
        }
      });
      var ap = alignPos(ver, size), last = ap.length - 1;
      for (i = 0; i < ap.length; i++) for (var j2 = 0; j2 < ap.length; j2++) {
        if ((i === 0 && j2 === 0) || (i === 0 && j2 === last) || (i === last && j2 === 0)) continue;
        for (var ay = -2; ay <= 2; ay++) for (var ax = -2; ax <= 2; ax++) setF(ap[i] + ax, ap[j2] + ay, Math.max(Math.abs(ax), Math.abs(ay)) !== 1);
      }
      function formatBits(mask) {
        var dat = (0 << 3) | mask, rem = dat; // 0 = medium
        for (var k = 0; k < 10; k++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
        var b = ((dat << 10) | rem) ^ 0x5412;
        function bit(n) { return ((b >>> n) & 1) !== 0; }
        for (var q = 0; q <= 5; q++) setF(8, q, bit(q));
        setF(8, 7, bit(6)); setF(8, 8, bit(7)); setF(7, 8, bit(8));
        for (q = 9; q < 15; q++) setF(14 - q, 8, bit(q));
        for (q = 0; q < 8; q++) setF(size - 1 - q, 8, bit(q));
        for (q = 8; q < 15; q++) setF(8, size - 15 + q, bit(q));
        setF(8, size - 8, true);
      }
      formatBits(0);
      if (ver >= 7) {
        var rem = ver;
        for (i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
        var vb = (ver << 12) | rem;
        for (i = 0; i < 18; i++) {
          var bt = ((vb >>> i) & 1) !== 0, a = size - 11 + i % 3, b2 = Math.floor(i / 3);
          setF(a, b2, bt); setF(b2, a, bt);
        }
      }
      // place data
      var bi = 0;
      for (var right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (var vert = 0; vert < size; vert++) for (var jj = 0; jj < 2; jj++) {
          var x = right - jj, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
          if (!fn[y][x] && bi < cw.length * 8) { mod[y][x] = ((cw[bi >>> 3] >>> (7 - (bi & 7))) & 1) !== 0; bi++; }
        }
      }
      function maskFn(m, x, y) {
        switch (m) {
          case 0: return (x + y) % 2 === 0;
          case 1: return y % 2 === 0;
          case 2: return x % 3 === 0;
          case 3: return (x + y) % 3 === 0;
          case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
          case 5: return x * y % 2 + x * y % 3 === 0;
          case 6: return (x * y % 2 + x * y % 3) % 2 === 0;
          default: return ((x + y) % 2 + x * y % 3) % 2 === 0;
        }
      }
      function applyMask(m) {
        for (var yy = 0; yy < size; yy++) for (var xx = 0; xx < size; xx++) if (!fn[yy][xx] && maskFn(m, xx, yy)) mod[yy][xx] = !mod[yy][xx];
      }
      function penalty() {
        var p = 0, dark = 0, yy, xx;
        for (yy = 0; yy < size; yy++) {
          var runR = 1, runC = 1;
          for (xx = 0; xx < size; xx++) {
            if (mod[yy][xx]) dark++;
            if (xx > 0) {
              if (mod[yy][xx] === mod[yy][xx - 1]) { runR++; if (runR === 5) p += 3; else if (runR > 5) p++; } else runR = 1;
              if (mod[xx][yy] === mod[xx - 1][yy]) { runC++; if (runC === 5) p += 3; else if (runC > 5) p++; } else runC = 1;
            }
            if (xx < size - 1 && yy < size - 1) {
              var c = mod[yy][xx];
              if (c === mod[yy][xx + 1] && c === mod[yy + 1][xx] && c === mod[yy + 1][xx + 1]) p += 3;
            }
          }
        }
        var total = size * size, k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
        return p + Math.max(0, k) * 10;
      }
      var best = 0, bestP = Infinity;
      for (var m = 0; m < 8; m++) {
        applyMask(m); formatBits(m);
        var pp = penalty();
        if (pp < bestP) { bestP = pp; best = m; }
        applyMask(m);
      }
      applyMask(best); formatBits(best);
      return { size: size, version: ver, mask: best, modules: mod };
    }
    return { encode: encode };
  }());

  // ------------------------------------------------------------------ invoice page layout
  var FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, "Noto Sans", sans-serif';
  var PAPER = { A4: [595.28, 841.89], Letter: [612, 792] };
  var C = { text: '#1d1d1f', grey: '#6e6e73', light: '#8e8e93', line: '#e3e3e8', fill: '#f4f4f7', green: '#248a3d', greenSoft: '#e3f5e8' };

  function font(size, weight) { return (weight || 400) + ' ' + size + 'px ' + FONT; }

  // Splits text into lines that fit a width. Keeps the user's own line breaks and breaks very long words.
  function wrap(ctx, text, width, f) {
    ctx.font = f;
    var out = [];
    String(text || '').split(/\r?\n/).forEach(function (para) {
      var words = para.split(/ +/), line = '';
      if (!para.trim()) { out.push(''); return; }
      words.forEach(function (w) {
        var test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width <= width) { line = test; return; }
        if (line) out.push(line);
        line = '';
        while (ctx.measureText(w).width > width && w.length > 1) {
          var k = w.length - 1;
          while (k > 1 && ctx.measureText(w.slice(0, k)).width > width) k--;
          out.push(w.slice(0, k)); w = w.slice(k);
        }
        line = w;
      });
      out.push(line);
    });
    while (out.length && out[out.length - 1] === '') out.pop();
    return out;
  }

  // Builds the pages of an invoice as lists of drawing steps. Drawing units are PDF points.
  // env: { measure: 2D context for measuring text, logo: decoded image or null }
  function layout(inv, biz, env) {
    var paper = PAPER[biz.paper] || PAPER.A4, W = paper[0], H = paper[1], M = 40, R = W - M, CW = W - 2 * M;
    var ctxm = env.measure, calc = compute(inv), cur = calc.cur, accent = /^#[0-9a-fA-F]{6}$/.test(biz.accent) ? biz.accent : '#007aff';
    var cl = inv.client || {}, ds = biz.dateStyle, pages = [], ops = null, y = 0, BOTTOM = H - M - 22;
    var status = statusOf(inv), P = inv.kind === 'proposal';
    var docT = P ? (str(biz.propTitle) || 'Proposal') : (str(biz.docTitle) || 'Invoice');

    function op(f) { ops.push(f); }
    function text(s, x, yy, size, weight, color, align) {
      op(function (c) { c.font = font(size, weight); c.fillStyle = color || C.text; c.textAlign = align || 'left'; c.textBaseline = 'alphabetic'; c.fillText(s, x, yy); });
    }
    function rect(x, yy, w, h, color, r) {
      op(function (c) {
        c.fillStyle = color;
        if (!r) { c.fillRect(x, yy, w, h); return; }
        c.beginPath(); c.moveTo(x + r, yy); c.lineTo(x + w - r, yy); c.quadraticCurveTo(x + w, yy, x + w, yy + r);
        c.lineTo(x + w, yy + h - r); c.quadraticCurveTo(x + w, yy + h, x + w - r, yy + h); c.lineTo(x + r, yy + h);
        c.quadraticCurveTo(x, yy + h, x, yy + h - r); c.lineTo(x, yy + r); c.quadraticCurveTo(x, yy, x + r, yy); c.closePath(); c.fill();
      });
    }
    function hline(x1, x2, yy, color, w) { rect(x1, yy, x2 - x1, w || 0.6, color || C.line); }
    function width(s, size, weight) { ctxm.font = font(size, weight); return ctxm.measureText(s).width; }
    function pill(label, xRight, yy, fg, bg) {
      var w = width(label, 8.5, 700) + 16;
      rect(xRight - w, yy, w, 16, bg, 8);
      text(label, xRight - w / 2, yy + 11.3, 8.5, 700, fg, 'center');
      return w;
    }
    function newPage(first) {
      ops = []; pages.push(ops); y = M;
      rect(0, 0, W, 4, accent);
      if (!first) {
        text(str(biz.name) || ' ', M, y + 10, 10, 600, C.text);
        text(docT + ' ' + inv.number + ' (continued)', R, y + 10, 9.5, 400, C.grey, 'right');
        y += 24; hline(M, R, y); y += 14;
      }
    }
    function room(h) { if (y + h > BOTTOM) { newPage(false); return true; } return false; }

    // ---- header
    newPage(true);
    var ly = y, rx = R;
    if (env.logo && (env.logo.naturalWidth || env.logo.width)) {
      var lw = env.logo.naturalWidth || env.logo.width, lh = env.logo.naturalHeight || env.logo.height, sc = Math.min(150 / lw, 52 / lh, 1);
      var dw = lw * sc, dh = lh * sc, img = env.logo, ly0 = ly;
      op(function (c) { c.drawImage(img, M, ly0, dw, dh); });
      ly += dh + 10;
    }
    var leftW = CW * 0.55;
    if (str(biz.name).trim()) {
      wrap(ctxm, biz.name, leftW, font(14.5, 700)).forEach(function (l) { ly += 15; text(l, M, ly, 14.5, 700); });
      ly += 3;
    }
    var bizLines = [];
    if (str(biz.address).trim()) bizLines = bizLines.concat(wrap(ctxm, biz.address, leftW, font(9.5)));
    [biz.phone, biz.email, biz.website].forEach(function (v) { if (str(v).trim()) bizLines = bizLines.concat(wrap(ctxm, str(v).trim(), leftW, font(9.5))); });
    if (str(biz.taxId).trim()) bizLines.push((str(biz.taxLabel) || 'Tax ID') + ': ' + str(biz.taxId).trim());
    bizLines.forEach(function (l) { ly += 12.5; text(l, M, ly, 9.5, 400, C.grey); });

    var ry = y + 22;
    text(docT, rx, ry, 24, 700, C.text, 'right');
    ry += 8;
    var meta = [[P ? 'Proposal no.' : 'Invoice no.', inv.number || '-'], [P ? 'Date' : 'Issue date', fmtDate(inv.issue, ds)]];
    if (P) { if (inv.validUntil) meta.push(['Valid until', fmtDate(inv.validUntil, ds)]); }
    else {
      if (inv.due && status !== 'paid') meta.push(['Due date', fmtDate(inv.due, ds)]);
      if (status === 'paid' && inv.paidOn) meta.push(['Paid on', fmtDate(inv.paidOn, ds)]);
    }
    var metaLabelX = rx - Math.max(150, width(inv.number || '', 9.5, 600) + 70);
    meta.forEach(function (m) {
      ry += 14.5;
      text(m[0], metaLabelX, ry, 9.5, 400, C.grey, 'left');
      text(m[1], rx, ry, 9.5, 600, C.text, 'right');
    });
    if (status === 'paid' || status === 'accepted') { ry += 8; pill(status === 'paid' ? 'PAID' : 'ACCEPTED', rx, ry, C.green, C.greenSoft); ry += 16; }
    y = Math.max(ly, ry) + 20;
    hline(M, R, y); y += 18;

    // ---- bill to and amount box
    var by = y, boxW = 196, billW = CW - boxW - 24;
    text(P ? 'PREPARED FOR' : 'BILL TO', M, by + 8, 8, 700, C.light);
    by += 12;
    var billLines = [];
    if (str(cl.name).trim()) wrap(ctxm, cl.name, billW, font(12, 700)).forEach(function (l) { by += 14; text(l, M, by, 12, 700); });
    else { by += 14; text('No client chosen', M, by, 12, 400, C.light); }
    by += 2;
    if (str(cl.company).trim()) billLines = billLines.concat(wrap(ctxm, cl.company, billW, font(9.5)));
    if (str(cl.address).trim()) billLines = billLines.concat(wrap(ctxm, cl.address, billW, font(9.5)));
    [cl.phone, cl.email].forEach(function (v) { if (str(v).trim()) billLines = billLines.concat(wrap(ctxm, str(v).trim(), billW, font(9.5))); });
    if (str(cl.taxId).trim()) billLines.push((str(biz.taxLabel) || 'Tax ID') + ': ' + str(cl.taxId).trim());
    billLines.forEach(function (l) { by += 12.5; text(l, M, by, 9.5, 400, C.grey); });

    var bx = R - boxW, boxY = y, boxH = 70;
    rect(bx, boxY, boxW, boxH, C.fill, 10);
    text(P ? 'Proposal total' : status === 'paid' ? 'Amount paid' : 'Amount due', bx + 14, boxY + 20, 9, 500, C.grey);
    var big = money(calc.total, cur), bigSize = 21;
    while (bigSize > 12 && width(big, bigSize, 700) > boxW - 28) bigSize -= 1;
    text(big, bx + 14, boxY + 45, bigSize, 700, status === 'paid' ? C.green : C.text);
    var sub2 = P ? (inv.validUntil ? 'Valid until ' + fmtDate(inv.validUntil, ds) : '') : status === 'paid' ? (inv.paidOn ? 'Paid on ' + fmtDate(inv.paidOn, ds) : 'Thank you') : (inv.due ? 'Due ' + fmtDate(inv.due, ds) : '');
    if (sub2) text(sub2, bx + 14, boxY + 60, 8.5, 400, C.grey);
    y = Math.max(by, boxY + boxH) + 24;

    // ---- proposal: title, intro and what's included
    if (P) {
      if (str(inv.title).trim()) {
        wrap(ctxm, inv.title, CW, font(15, 700)).forEach(function (l) { room(20); y += 17; text(l, M, y, 15, 700); });
        y += 8;
      }
      if (str(inv.intro).trim()) {
        wrap(ctxm, inv.intro, CW, font(10)).forEach(function (l) { room(14); y += 14; text(l, M, y, 10, 400, C.grey); });
        y += 10;
      }
      var inc = (inv.scope || []).filter(function (x) { return x.on && str(x.t).trim(); });
      if (inc.length) {
        room(34); y += 8;
        text("WHAT'S INCLUDED", M, y, 8, 700, C.light); y += 4;
        var colW = (CW - 20) / 2, rowsInc = [];
        inc.forEach(function (x) { rowsInc.push(wrap(ctxm, x.t, colW - 20, font(9.5))); });
        for (var k = 0; k < rowsInc.length; k += 2) {
          var hRow = Math.max(rowsInc[k].length, rowsInc[k + 1] ? rowsInc[k + 1].length : 0) * 12.5 + 6;
          room(hRow);
          [0, 1].forEach(function (c2) {
            var lines = rowsInc[k + c2]; if (!lines) return;
            var cx = M + c2 * (colW + 20), cy = y;
            op(function (g) {
              g.strokeStyle = accent; g.lineWidth = 1.4; g.lineCap = 'round'; g.lineJoin = 'round';
              g.beginPath(); g.moveTo(cx + 1, cy + 9); g.lineTo(cx + 4.5, cy + 12.5); g.lineTo(cx + 11, cy + 5); g.stroke();
            });
            lines.forEach(function (l, j) { text(l, cx + 18, cy + 12.5 + j * 12.5, 9.5, 400, C.text); });
          });
          y += hRow;
        }
        y += 14;
      }
    }

    // ---- items table
    var showCode = !!biz.showCode;
    var colAmt = 84, colRate = 78, colQty = 40, colCode = showCode ? 62 : 0, colNo = 22;
    var xAmt = R - 8, xRate = xAmt - colAmt, xQty = xRate - colRate, xCode = xQty - colQty - colCode + 4;
    var xDesc = M + 8 + colNo, descW = (showCode ? xCode - 8 : xQty - colQty) - xDesc - 4;
    function tableHead() {
      rect(M, y, CW, 22, C.fill, 6);
      var ty = y + 14.5;
      text('#', M + 8, ty, 8, 700, C.grey);
      text('DESCRIPTION', xDesc, ty, 8, 700, C.grey);
      if (showCode) text((str(biz.codeLabel) || 'Code').toUpperCase(), xCode, ty, 8, 700, C.grey);
      text('QTY', xQty, ty, 8, 700, C.grey, 'right');
      text('RATE', xRate, ty, 8, 700, C.grey, 'right');
      text('AMOUNT', xAmt, ty, 8, 700, C.grey, 'right');
      y += 22;
    }
    room(60); tableHead();
    if (!calc.items.length) { y += 22; text('No items yet', xDesc, y, 10, 400, C.light); y += 12; }
    calc.items.forEach(function (it, i) {
      var lines = wrap(ctxm, it.d || ' ', descW, font(10));
      var codeLines = showCode ? wrap(ctxm, it.code, colCode - 6, font(9)) : [];
      var rh = Math.max(lines.length, codeLines.length, 1) * 13 + 12;
      if (room(rh)) tableHead();
      var ty = y + 6 + 10;
      text(String(i + 1), M + 8, ty, 9.5, 400, C.light);
      lines.forEach(function (l, k) { text(l, xDesc, ty + k * 13, 10, 400); });
      codeLines.forEach(function (l, k) { text(l, xCode, ty + k * 13, 9, 400, C.grey); });
      text(qtyFmt(it.q), xQty, ty, 10, 400, C.text, 'right');
      text(money(it.r, cur), xRate, ty, 10, 400, C.text, 'right');
      text(money(it.amt, cur), xAmt, ty, 10, 500, C.text, 'right');
      y += rh;
      hline(M + 6, R - 6, y);
    });
    y += 16;

    // ---- totals (right) and amount in words (left)
    var rows = [['Subtotal', money(calc.sub, cur)]];
    if (calc.disc) rows.push([calc.discLabel, '-' + money(calc.disc, cur)]);
    if (calc.disc && calc.taxes.length) rows.push(['Taxable amount', money(calc.taxable, cur)]);
    calc.taxes.forEach(function (t) { rows.push([t.label, money(t.amt, cur)]); });
    if (calc.roundOff) rows.push(['Round off', (calc.roundOff > 0 ? '+' : '') + money(calc.roundOff, cur)]);
    var totW = 226, tx = R - totW, totH = rows.length * 17 + 36;
    var wordsLines = biz.showWords ? wrap(ctxm, calc.words, CW - totW - 30, font(9.5, 500)) : [];
    var leftH = wordsLines.length ? 16 + wordsLines.length * 13 : 0;
    room(Math.max(totH, leftH));
    var ty0 = y;
    rows.forEach(function (r) {
      y += 17;
      text(r[0], tx + 8, y, 10, 400, C.grey);
      text(r[1], xAmt, y, 10, 400, C.text, 'right');
    });
    y += 9;
    rect(tx, y, totW, 28, accent, 8);
    text('Total', tx + 12, y + 18.5, 11.5, 700, '#ffffff');
    var tot = money(calc.total, cur), tSize = 13;
    while (tSize > 9 && width(tot, tSize, 700) > totW - 70) tSize -= 0.5;
    text(tot, R - 12, y + 18.5, tSize, 700, '#ffffff', 'right');
    y += 28;
    if (wordsLines.length) {
      var wy = ty0 + 12;
      text('AMOUNT IN WORDS', M, wy, 8, 700, C.light);
      wordsLines.forEach(function (l) { wy += 13; text(l, M, wy, 9.5, 500, C.text); });
    }
    y = Math.max(y, ty0 + leftH) + 22;

    // ---- payment details with UPI QR
    var upi = status === 'paid' || P ? '' : upiLink(biz, inv, calc.total);
    var qr = null;
    if (upi) { try { qr = QR.encode(upi); } catch (e) { qr = null; } }
    var payText = P ? '' : str(biz.payment).trim();
    if (payText || qr) {
      var qrS = qr ? 92 : 0, payW = CW - (qr ? qrS + 30 : 0);
      var pl = payText ? wrap(ctxm, payText, payW, font(9.5)) : [];
      var payH = Math.max(18 + pl.length * 13, qr ? qrS + 22 : 0);
      if (payH > BOTTOM - M - 40) payH = 18 + 13; // very long text flows line by line below
      room(payH);
      var py = y;
      text('PAYMENT DETAILS', M, py + 8, 8, 700, C.light);
      if (qr) {
        var qx = R - qrS, qy = py, cell = qrS / (qr.size + 8), mods = qr.modules, qn = qr.size;
        op(function (c) {
          c.fillStyle = '#ffffff'; c.fillRect(qx, qy, qrS, qrS);
          c.fillStyle = '#000000';
          for (var a = 0; a < qn; a++) for (var b = 0; b < qn; b++) if (mods[a][b]) c.fillRect(qx + (b + 4) * cell, qy + (a + 4) * cell, cell + 0.02, cell + 0.02);
        });
        text('Scan to pay with UPI', qx + qrS / 2, qy + qrS + 12, 8, 500, C.grey, 'center');
      }
      var lineY = py + 8;
      pl.forEach(function (l) {
        if (lineY + 13 > BOTTOM) { newPage(false); lineY = y - 5; py = lineY; }
        lineY += 13; text(l, M, lineY, 9.5, 400, C.text);
      });
      y = Math.max(lineY, qr ? py + qrS + 18 : 0) + 20;
    }

    // ---- notes and terms
    function para(title, body) {
      body = str(body).trim();
      if (!body) return;
      var lines = wrap(ctxm, body, CW, font(9.5));
      room(18 + Math.min(lines.length, 2) * 13);
      text(title, M, y + 8, 8, 700, C.light);
      y += 8;
      lines.forEach(function (l) { if (room(13)) y += 0; y += 13; text(l, M, y, 9.5, 400, C.grey); });
      y += 20;
    }
    if (P) para('TIMELINE', inv.timeline);
    para('NOTES', inv.notes);
    para('TERMS', inv.terms);

    // ---- proposal acceptance
    if (P) {
      room(70);
      var ay = y + 10;
      text('Accepted by', M, ay, 9.5, 600, C.text);
      hline(M, M + 190, ay + 38, C.light);
      text('Name, signature and date', M, ay + 50, 8.5, 400, C.grey);
      text('For ' + (str(biz.name) || 'the business'), R, ay, 9.5, 600, C.text, 'right');
      hline(R - 190, R, ay + 38, C.light);
      text('Authorised signatory', R, ay + 50, 8.5, 400, C.grey, 'right');
      y = ay + 56;
    }

    // ---- signature
    if (biz.showSign && !P) {
      room(64);
      var sy = y + 10;
      text('For ' + (str(biz.name) || 'the business'), R, sy, 9.5, 600, C.text, 'right');
      hline(R - 150, R, sy + 38, C.light);
      text('Authorised signatory', R, sy + 50, 8.5, 400, C.grey, 'right');
      y = sy + 56;
    }

    // ---- footers
    var n = pages.length;
    pages.forEach(function (p, i) {
      p.push(function (c) {
        c.font = font(8, 400); c.fillStyle = C.light; c.textBaseline = 'alphabetic';
        c.textAlign = 'left'; c.fillText(docT + ' ' + (inv.number || ''), M, H - M + 14);
        c.textAlign = 'right'; c.fillText('Page ' + (i + 1) + ' of ' + n, R, H - M + 14);
      });
    });
    return { W: W, H: H, pages: pages, calc: calc, upi: upi };
  }

  // Draws one page onto a 2D context at the given scale (pixels per point), on a white background.
  function drawPage(ctx, lay, index, scale) {
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, lay.W, lay.H);
    lay.pages[index].forEach(function (f) { f(ctx); });
    ctx.restore();
  }

  // ------------------------------------------------------------------ PDF writer
  // Each page holds one full-page JPEG. That keeps every script, emoji and currency sign exactly as drawn.
  function base64ToBytes(b64) {
    var bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function jpegSize(b) {
    var i = 2;
    while (i < b.length) {
      if (b[i] !== 0xFF) { i++; continue; }
      var m = b[i + 1];
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
      i += 2 + ((b[i + 2] << 8) | b[i + 3]);
    }
    throw new Error('Could not read the page image.');
  }
  function pdfString(s) {
    // Latin-1 only in the info dictionary; anything else becomes '?'
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c === 40 || c === 41 || c === 92) out += '\\' + s[i];
      else if (c >= 32 && c < 127) out += s[i];
      else out += '?';
    }
    return '(' + out + ')';
  }
  // pages: [{ jpeg: Uint8Array, w: points, h: points }]
  function buildPdf(pages, info) {
    var chunks = [], len = 0, offsets = [];
    function addStr(s) { var b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xFF; chunks.push(b); len += b.length; }
    function addBytes(b) { chunks.push(b); len += b.length; }
    function obj(n, body) { offsets[n] = len; addStr(n + ' 0 obj\n' + body + '\nendobj\n'); }
    addStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    var n = pages.length, kids = [];
    for (var i = 0; i < n; i++) kids.push((4 + i * 3) + ' 0 R');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Count ' + n + ' /Kids [' + kids.join(' ') + '] >>');
    var d = new Date(), stamp = 'D:' + d.getFullYear() + pad(d.getMonth() + 1, 2) + pad(d.getDate(), 2) + pad(d.getHours(), 2) + pad(d.getMinutes(), 2) + pad(d.getSeconds(), 2);
    obj(3, '<< /Title ' + pdfString(info && info.title || 'Invoice') + ' /Author ' + pdfString(info && info.author || '') +
      ' /Producer (Pocket Invoice ' + VERSION + ') /CreationDate (' + stamp + ') >>');
    pages.forEach(function (p, k) {
      var pn = 4 + k * 3, cn = pn + 1, im = pn + 2, sz = jpegSize(p.jpeg);
      var w = round(p.w, 2), h = round(p.h, 2);
      obj(pn, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + w + ' ' + h + '] /Resources << /XObject << /Im0 ' + im + ' 0 R >> >> /Contents ' + cn + ' 0 R >>');
      var content = 'q ' + w + ' 0 0 ' + h + ' 0 0 cm /Im0 Do Q';
      obj(cn, '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
      offsets[im] = len;
      addStr(im + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + sz.w + ' /Height ' + sz.h +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.jpeg.length + ' >>\nstream\n');
      addBytes(p.jpeg);
      addStr('\nendstream\nendobj\n');
    });
    var total = 4 + n * 3, xref = len;
    var x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (var j = 1; j < total; j++) x += pad(offsets[j], 10) + ' 00000 n \n';
    addStr(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    var out = new Uint8Array(len), o = 0;
    chunks.forEach(function (c) { out.set(c, o); o += c.length; });
    return out;
  }

  // Renders every page and returns PDF bytes. makeCanvas(w, h) gives a canvas; toJpeg(canvas) gives a data URL.
  function renderPdf(inv, biz, env, makeCanvas, toJpeg, scale) {
    var lay = layout(inv, biz, env), s = scale || 2.6, pages = [];
    lay.pages.forEach(function (p, i) {
      var cv = makeCanvas(Math.round(lay.W * s), Math.round(lay.H * s));
      drawPage(cv.getContext('2d'), lay, i, s);
      var url = toJpeg(cv);
      pages.push({ jpeg: base64ToBytes(url.slice(url.indexOf(',') + 1)), w: lay.W, h: lay.H });
      cv.width = 1; cv.height = 1; // frees memory on older iPhones
    });
    return { bytes: buildPdf(pages, { title: (inv.kind === 'proposal' ? (str(biz.propTitle) || 'Proposal') : (str(biz.docTitle) || 'Invoice')) + ' ' + inv.number, author: str(biz.name) }), pages: lay.pages.length, layout: lay };
  }

  function fileName(inv) {
    var who = inv.client && inv.client.name ? ' ' + inv.client.name : '';
    return (str(inv.number) + who).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) + '.pdf';
  }

  // ------------------------------------------------------------------ sample data (only loaded when the user asks)
  function sampleData() {
    var d = emptyData(), b = d.biz;
    b.name = 'Sample Studio'; b.address = '12 Market Road\nJaipur, Rajasthan 302001';
    b.email = 'hello@example.com'; b.phone = '+91 90000 00000'; b.taxId = '08ABCDE1234F1Z5';
    b.payment = 'Bank: Example Bank\nAccount name: Sample Studio\nAccount no: 000000000000\nIFSC: EXMP0000001';
    b.upiId = 'samplestudio@upi'; b.taxOn = true; b.nextNo = 4;
    var c1 = { id: uid(), name: 'Asha Mehta', company: 'Green Leaf Cafe', email: 'asha@example.com', phone: '+91 98000 00001', address: '4 Lake View, Udaipur', taxId: '', created: Date.now() };
    var c2 = { id: uid(), name: 'Rohan Shah', company: 'Shah Interiors', email: 'rohan@example.com', phone: '+91 98000 00002', address: 'Andheri West, Mumbai', taxId: '27ABCDE1234F1Z5', created: Date.now() };
    d.clients = [c1, c2];
    function inv(no, c, items, status, issue, due) {
      var i = newInvoice(d, c.id);
      i.number = invoiceNumber(b, no); i.client = clientSnapshot(c); i.items = items; i.status = status;
      i.issue = issue; i.due = due; i.isNew = false;
      if (status !== 'draft') i.sentOn = issue;
      if (status === 'paid') i.paidOn = addDays(issue, 3);
      return i;
    }
    var t = today();
    d.invoices = [
      inv(1, c1, [{ d: 'Website design, 5 pages', code: '998314', q: 1, r: 18000 }, { d: 'Menu QR setup', code: '998314', q: 1, r: 2500 }], 'paid', addDays(t, -40), addDays(t, -33)),
      inv(2, c2, [{ d: 'Logo and brand kit', code: '998391', q: 1, r: 12000 }, { d: 'Social media posts', code: '998391', q: 8, r: 750 }], 'sent', addDays(t, -20), addDays(t, -6)),
      inv(3, c1, [{ d: 'Monthly website care, January', code: '998314', q: 1, r: 3000 }], 'sent', addDays(t, -2), addDays(t, 5))
    ];
    d.services = [
      { id: uid(), name: 'Business website, 5 pages', price: 18000, code: '998314', timeline: '2 weeks from the day we start',
        includes: ['Home, About, Menu or Services, Gallery, Contact pages', 'Works well on phones', 'Google Maps and WhatsApp button', 'Basic Google search setup', 'One round of changes', 'Help to go live on your domain'] },
      { id: uid(), name: 'Logo and brand kit', price: 12000, code: '998391', timeline: '7 to 10 days',
        includes: ['3 logo ideas to pick from', 'Colours and fonts guide', 'Files for print and social media', 'Two rounds of changes'] }
    ];
    var pr = newProposal(d, c2.id);
    pr.number = proposalNumber(b, 1); pr.client = clientSnapshot(c2); pr.isNew = false; delete pr.isNew;
    pr.title = 'New website for Shah Interiors';
    pr.intro = 'Thanks for the chat. Here is what I suggest for your new website, with the price and timeline.';
    pr.items = [{ d: 'Business website, 5 pages', code: '998314', q: 1, r: 18000 }];
    pr.scope = d.services[0].includes.map(function (x) { return { t: x, on: true }; });
    pr.timeline = d.services[0].timeline; pr.terms = '50% to start, 50% when the site goes live.';
    pr.status = 'sent'; pr.sentOn = addDays(t, -1); pr.issue = addDays(t, -1); pr.validUntil = addDays(t, 13);
    d.proposals = [pr]; b.propNextNo = 2;
    return d;
  }

  var api = {
    VERSION: VERSION, CURRENCIES: CURRENCIES, num: num, round: round, pad: pad, uid: uid, today: today, addDays: addDays,
    fmtDate: fmtDate, validIso: validIso, money: money, qtyFmt: qtyFmt, amountWords: amountWords,
    defaultBiz: defaultBiz, emptyData: emptyData, curOf: curOf, invoiceNumber: invoiceNumber, newInvoice: newInvoice,
    priceCalc: priceCalc, proposalNumber: proposalNumber, newProposal: newProposal, clientSnapshot: clientSnapshot, compute: compute, statusOf: statusOf, cleanData: cleanData, upiLink: upiLink,
    QR: QR, wrap: wrap, layout: layout, drawPage: drawPage, buildPdf: buildPdf, renderPdf: renderPdf,
    base64ToBytes: base64ToBytes, jpegSize: jpegSize, fileName: fileName, sampleData: sampleData, PAPER: PAPER
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PICore = api;
}(typeof self !== 'undefined' ? self : this));
