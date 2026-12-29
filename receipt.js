// Reads a receipt photo on this device and picks out the total, shop, date and category.
const Receipt = (() => {
  const MONTHS = { jan: 1, feb: 2, mar: 3, mac: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, ogo: 8, ogos: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, dis: 12 };
  const KEYS = [
    ['Petrol and transport', /petron|petronas|shell|caltex|bhp|ron ?9[57]|diesel|litre|parking|parkir|toll|touch ?'?n|grab ?car|lrt|mrt/i],
    ['Health', /farmasi|pharmacy|watson|guardian|klinik|clinic|hospital|dental|caring|alpro/i],
    ['Groceries', /lotus|tesco|aeon|giant|mydin|econsave|jaya grocer|village grocer|99 ?speed|speedmart|pasar|supermarket|hypermarket|mini ?market|grocer|nsk|kk mart|7-?eleven|family ?mart|runcit/i],
    ['Bills', /tnb|tenaga|air selangor|unifi|maxis|celcom|digi|astro|telekom/i],
    ['Food', /restoran|restaurant|cafe|kafe|kopi|coffee|starbucks|zus|mcdonald|kfc|pizza|burger|nasi|mee|ayam|teh|roti|mamak|bakery|bistro|kitchen|food|makan|warung|dine|sushi/i],
    ['Shopping', /uniqlo|h&m|mr ?\.? ?diy|ikea|padini|decathlon|shopee|lazada|fashion|electronics?|hardware|daiso|eco-?shop|popular/i],
    ['Fun', /cinema|gsc|tgv|karaoke|bowling|arcade/i]
  ];
  const MONEY = /(\d{1,3}(?:[, ]\d{3})+|\d+)\s?[.,]\s?(\d{2})(?!\d)/g;
  const amounts = s => [...s.replace(/(\d)[oO](?=[\d.,\s]|$)/g, '$10').matchAll(MONEY)].map(m => +(m[1].replace(/[, ]/g, '') + '.' + m[2]));
  const norm = s => s.toLowerCase().replace(/t[o0]t[a4@][l1i|!]/g, 'total').replace(/jum[l1i|]ah/g, 'jumlah');
  function rank(s) {
    if (/sub[\s-]*(total|jumlah)|(total|jumlah)\s*(sst|gst|tax|cukai|disc|diskaun|sav|jimat|qty|quantity|item|kuantiti|point|excl|before)|excl/.test(s) && !/incl/.test(s)) return 0;
    if (/grand\s*total|total\s*(payable|due|amount|round|sales|incl|\(incl|bayaran|\(?rm|\(?myr)|(net+|rounded|final)\s*(total|amount)|amount\s*(due|payable)|jumlah\s*(besar|bayaran|perlu)|total\s*after/.test(s)) return 3;
    if (/\btotal\b|\bjumlah\b/.test(s)) return 2;
    if (/amount paid|visa|master|debit|credit card|duitnow|e-?wallet|tng|grabpay|boost|qr ?pay/.test(s)) return 1;
    return 0;
  }
  function total(lines) {
    let best = null, cash = null, change = null;
    lines.forEach((raw, i) => {
      const s = norm(raw); let a = amounts(raw);
      if (!a.length && /[a-z]/.test(s) && lines[i + 1] && !/[a-z]{3}/i.test(lines[i + 1].replace(/rm|myr/i, ''))) a = amounts(lines[i + 1]);
      if (!a.length) return;
      const v = a[a.length - 1];
      if (/\b(change|baki)\b/.test(s)) change = v; else if (/\b(cash|tunai|tendered)\b/.test(s)) cash = v;
      const r = rank(s);
      if (r && v > 0 && (!best || r >= best.r)) best = { r, v };
    });
    if (cash && change != null && cash >= change) { const v = Math.round((cash - change) * 100) / 100; if (v > 0 && (!best || Math.abs(best.v - v) <= 0.05 || best.r < 3)) return v; }
    return best ? best.v : null;
  }
  const iso = (y, m, d) => { y = +y < 100 ? 2000 + +y : +y; const x = new Date(y, m - 1, d); return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === +d ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null; };
  function date(text, today) {
    const c = [];
    for (const m of text.matchAll(/\b(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) c.push(iso(m[1], +m[2], +m[3]));
    for (const m of text.matchAll(/\b(\d{1,2})\s?[-/.]\s?(\d{1,2})\s?[-/.]\s?(20\d\d|\d\d)\b/g)) c.push(iso(m[3], +m[2], +m[1]));
    for (const m of text.matchAll(/\b(\d{1,2})[\s-]*([a-z]{3,4})[a-z]*[\s,-]*(20\d\d|\d\d)\b/gi)) { const k = MONTHS[m[2].toLowerCase()] || MONTHS[m[2].toLowerCase().slice(0, 3)]; if (k) c.push(iso(m[3], k, +m[1])); }
    const oldest = (+today.slice(0, 4) - 2) + today.slice(4);
    return c.find(d => d && d <= today && d >= oldest) || null;
  }
  function shop(lines) {
    const l = lines.slice(0, 8).find(s => { const n = (s.match(/[a-z]/gi) || []).length; return n >= 4 && n / s.replace(/\s/g, '').length > .7 && !/receipt|invoice|resit|welcome|selamat|\btel\b|table|cashier|jalan|\bno\b/i.test(s); });
    return l ? l.replace(/[^\p{L}\p{N}&'.\- ]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase().replace(/(^|[\s.-])\p{L}/gu, c => c.toUpperCase()).slice(0, 60) : '';
  }
  function parse(text, today) {
    const lines = text.split('\n').map(s => s.trim()).filter(Boolean), t = total(lines);
    return { receipt: t != null || lines.filter(l => amounts(l).length).length > 1, total: t, shop: shop(lines), date: date(text, today), category: (KEYS.find(([, r]) => r.test(lines.slice(0, 6).join(' '))) || KEYS.find(([, r]) => r.test(text)) || ['Other'])[0] };
  }
  let worker;
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.append(s); });
  async function engine() {
    if (!self.Tesseract) await script('vendor/tesseract.min.js');
    const base = new URL('vendor/', document.baseURI).href;
    const w = await Tesseract.createWorker('eng', 1, { workerPath: base + 'worker.min.js', workerBlobURL: false, corePath: base, langPath: base });
    await w.setParameters({ tessedit_pageseg_mode: '6' });
    return w;
  }
  async function read(canvas, today) {
    worker ??= engine().catch(e => { worker = null; throw e; });
    const w = await worker, { data } = await w.recognize(canvas);
    return parse(data.text, today);
  }
  return { parse, read };
})();
if (typeof module !== 'undefined') module.exports = Receipt;
