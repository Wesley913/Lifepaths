/* 結局六角雷達圖模組（人生選擇模擬器用）
 * 單獨一個檔案，不改動 index.html，不需要任何外部套件。
 * 讀取遊戲結束時的狀態物件 S，算出六個面向的分數，畫成六角雷達圖（inline SVG），
 * 並給每一項分數等級、做得好的地方、要加強的地方。
 *
 * 六個面向（由上方順時針）：
 *   財務      退休資金和目標的距離（與結果頁 fin 同算法）
 *   安定度    有 RiskResilience 模組就用它的總分，沒有就用簡化版估算
 *   居住安全  老後住哪裡、會不會被收回、要不要付房租
 *   老後照顧  伴侶、子女、手足、朋友與照顧安排（與結果頁 care 同算法）
 *   幸福      S.j
 *   健康      S.h
 *   錢相關的三項在右半邊，生活相關的三項在左半邊，圖形偏向哪一邊一眼就看得出來。
 *
 * 用到的 S 欄位：cash, inc0, h, j, mar, kid, sib, inh, chr, sex, ins, ef, vol, rent, own, home2, coown, fr, cb, hist, age
 *
 * 用法：
 *   const R = EndingRadar.analyze(S, { fin, care, need });  // 建議把結果頁算好的 fin、care、need 傳進來，數字就和計分條完全一致
 *   EndingRadar.panelHTML(R)                                 // 完整卡片（雷達圖＋總評＋六項評分建議）
 *   EndingRadar.svg(R.axes, { compare })                    // 只要圖；compare 可傳另一組 axes（例如起點）畫成虛線
 *   EndingRadar.CSS                                          // 需要附加的樣式（沿用遊戲的 CSS 變數）
 *
 * 分數等級與遊戲計分條的顏色一致：65 以上綠、40–64 黃、40 以下紅。
 */
(function (root) {
'use strict';
  /* 多語：T() 由 index.html 開頭的 i18n 腳本提供；在 Node 裡沒有時直接回傳中文 */
  const T = (root && root.T) || ((s, ...v) => Array.isArray(s) ? s.reduce((a, x, i) => a + v[i - 1] + x) : s), Z = (root && root.Z) || (s => s);
const cl = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const fmt = v => { if (root.LANG === 'en' && root.T && root.T.w) return root.T.w(v); const a = Math.abs(v); const t = a >= 10000 ? (a / 10000).toFixed(1) + ' 億' : Math.round(a).toLocaleString('zh-TW') + ' 萬'; return (v < 0 ? '-' : '') + t; };
const done = (S, t) => !!(S.hist && S.hist.some(h => h.stage === t));

/* 分數等級 */
const BANDS = [
  { min: 80, k: 3, t: T('很好'), c: 'var(--ok)' },
  { min: 65, k: 2, t: T('穩定'), c: 'var(--ok)' },
  { min: 40, k: 1, t: T('有缺口'), c: 'var(--mid)' },
  { min: 0,  k: 0, t: T('要優先補'), c: 'var(--bad)' }
];
const band = s => BANDS.find(b => s >= b.min);
/* 依等級挑文字：arr 依序為 [要優先補, 有缺口, 穩定, 很好] */
const by = (s, arr) => arr[band(s).k];

/* ---------- 各面向分數 ---------- */
function needOf(S) { const rentAll = S.rent && !S.home2; return S.inc0 * 12 * .7 * 20 * (rentAll ? 1.3 : 1); }
/* 和 index.html 的 finScore 同算法：依資產是目標的幾倍分段，10 倍以上才滿分 */
function finOf(S, need) { const x = S.cash / need; return Math.round(x <= 0 ? Math.max(0, 10 + x * 10) : x < .5 ? 20 + x * 60 : x < 1 ? 50 + (x - .5) * 40 : x < 2 ? 70 + (x - 1) * 10 : x < 4 ? 80 + (x - 2) * 4 : Math.min(100, 88 + (x - 4) * 2)); }
function careOf(S) {
  const sup = (S.mar ? 2 : 0) + (S.kid ? 2 : 0) + (S.sib ? 1 : 0) + (S.fr ? 2 : 0);
  return cl(15 + sup * 10 + (S.cb || 0) + (S.cash > 0 ? 10 : 0) + (S.home2 || S.own ? 5 : 0));
}
/* 沒有 RiskResilience 模組時的簡化估算：預備金月數、保險、投資波動、健康 */
function resFallback(S) {
  const exp = Math.max(1, S.inc * .9), mo = Math.max(0, S.cash) / exp;
  return Math.round(cl(10 + Math.min(30, mo * 2.5) + (S.ef ? 15 : 0) + [0, 8, 8, 25][S.ins || 0] + (S.h >= 60 ? 10 : 0) + (S.mar || S.sib ? 5 : 0) - (S.vol >= .2 ? 15 : 0) - (S.cash < 0 ? 20 : 0)));
}
/* 居住型態：home2 住繼承房、own 自有、fam 和家人住、rent 租屋、none 還沒選 */
function homeType(S) {
  if (S.home2) return 'home2';
  if (S.own) return 'own';
  if (S.rent) return 'rent';
  return done(S, T('住在哪裡')) ? 'fam' : 'none';
}
function homeOf(S) {
  const t = homeType(S);
  let s = { home2: 90, own: 75, fam: 55, rent: S.age >= 60 ? 25 : 40, none: 50 }[t];
  /* 還沒走到繼承那一關，未來可能繼承房子算加分；走過了就以實際結果為準 */
  if ((t === 'rent' || t === 'none') && S.inh === 1 && !done(S, T('遺產繼承'))) s += S.sib ? 12 : 20;
  if (S.coown) s -= 5;
  const cv = root.RiskResilience && root.RiskResilience.cover ? root.RiskResilience.cover(S) : 0;
  return Math.round(cl(s + (100 - s) * cv * .8));
}

/* ---------- 各面向文字：pro 做得好的地方、con 要加強的地方 ---------- */
function finText(S, c) {
  const s = c.fin, gap = Math.max(0, c.need - S.cash), early = S.fireAt || S.ret <= S.age0 + 1;
  const pro = by(s, [
    S.cash > 0 ? T('手上還有一些存款，現在調整還有空間。') : T('缺口攤開來看了，越早調整，時間和複利越幫得上忙。'),
    T('已經存下一部分退休金，有基礎可以繼續累積。'),
    T('退休資金大致足夠，一般生活開銷不用擔心。'),
    T('退休資金達到目標，老後的生活選擇很多。')
  ]);
  const con = by(s, [
    S.cash < 0 ? T('資產是負的：先還高利率的信貸和卡債，暫停高風險投資，再開始存預備金。')
      : early ? T`退休資金約差 ${fmt(gap)}：你很早就退休，沒有薪水可以補，先把生活費降一級、每年提領壓在資產的 3% 左右，再考慮做幾年兼職。`
      : T`退休資金約差 ${fmt(gap)}：先檢查每月固定支出，把儲蓄拉到收入的 2 成，並評估多工作幾年或退休後兼職。`,
    early ? T`退休資金約差 ${fmt(gap)}：沒有薪水可以存，就從花的那一端調：生活費抓簡單一點、提領壓在資產的 3% 左右，大額支出先等一天再決定。`
      : T`退休資金約差 ${fmt(gap)}：先留 6 個月預備金，再把收入的 15–20% 定期定額投入低成本指數型 ETF，並考慮勞退自提 6%。`,
    T`離目標還差約 ${fmt(gap)}，活得比預期久或醫療費用變多時會吃緊：維持定期定額，退休後每年提領控制在 4% 左右。`,
    T('錢夠的時候，最大的風險是一次賠大錢或被詐騙：大額投資或借錢給別人之前先等一天再決定，資產也要分散。')
  ]);
  return { pro, con, why: T`最後資產 ${fmt(S.cash)}，扣掉勞保勞退後，個人資產目標約 ${fmt(c.need)}${S.rent && !S.home2 ? T('（含終身房租）') : ''}。` };
}

function healthText(S) {
  const s = S.h;
  const pro = by(s, [
    T('把健康排到第一位，其他分數也會跟著回來。'),
    T('還有不少改善空間，作息和運動的小調整就看得到效果。'),
    T('健康維持得不錯，日常生活和工作都不受影響。'),
    T('身體狀況很好，生病和醫療支出的機率低，也能工作得更久。')
  ]);
  let con = by(s, [
    T('健康偏弱會同時拉低收入、提高醫療支出：先到家醫科做完整檢查，和醫師一起訂改善計畫，並確認實支實付的額度夠用。'),
    T('健康已經在扣分：每週累積 150 分鐘中等強度運動，固定睡眠時間，減少應酬和久坐。'),
    T('年紀越大肌力流失越快：每週加兩次肌力訓練，定期追蹤血壓、血糖和血脂。'),
    T('好狀態要靠維持：繼續運動和規律作息，40 到 64 歲每 3 年、65 歲後每年可以用國健署的免費成人健檢。')
  ]);
  if (S.chr) con += T('你有慢性病：固定回診、按時用藥，退休預算多留一筆醫療費。');
  if (S.obSed) con += T('體重偏重時，追劇和運動可以並存：國健署建議成人每週累積 150 分鐘中等強度運動，從每天快走 20 分鐘開始，心情和身體都會照顧到。');
  return { pro, con, why: T('作息、運動、應酬與意外的累積結果。') };
}

function joyText(S) {
  const s = S.j;
  const net = S.fr || S.mar || S.kid || S.sib;
  let pro = by(s, [
    T('能看出自己過得不開心，就是調整的起點。'),
    T('生活還算平穩，沒有長期的大衝突。'),
    T('生活大致滿意，有可以依靠的人和喜歡的事。'),
    T('生活有重心，人際和家庭關係穩定，心情狀態好。')
  ]);
  const con = by(s, [
    T('幸福感偏低：先找一件每週固定做、會期待的事，也可以找信任的人或心理諮商聊聊。'),
    T('幸福感普通：維持兩三段穩定的人際關係，培養不太花錢、可以長期做的興趣。'),
    T('把讓你開心的事變成固定安排，例如每月固定和朋友見面，會比偶爾犒賞自己更持久。'),
    T('心情好的時候容易忽略身體和存款：兩邊都顧到，一次大病或財務壓力才不會打亂生活。')
  ]);
  if (!net && s >= 60) pro = T('心情還不錯，但身邊支持你的人不多，要多經營人際。');
  return { pro, con, why: T('家庭、人際與生活重心。') };
}

function careText(S, c) {
  const s = c.care;
  const who = [S.mar && T('伴侶'), S.kid && T('子女'), S.sib && T('手足'), S.fr && T('朋友')].filter(Boolean);
  const pro = by(s, [
    T('現在開始安排還來得及，多數照顧安排花一點時間就能辦好。'),
    who.length ? T`出事時可以找${who.join(T('、'))}幫忙。` : T('還有時間建立可以互相照應的關係。'),
    who.length ? T`老後有一定的支援，${who.join(T('、'))}都是你的後盾。` : T('身邊可以靠的人不多，老後主要靠存款請人照顧。'),
    S.mar ? T('老後有伴侶和家人支援，加上照顧安排，生病或意外時有人幫忙。') : who.length || S.cb ? (S.wid ? T('配偶已過世，但你有') : T('雖然單身，但你有')) + T('朋友、手足或照顧安排，老後有人照應。') : T('身邊可以靠的人不多，但存款夠，可以請看護或住進好的機構，照顧靠錢安排。')
  ]);
  let con = by(s, [
    (!S.sib && !S.mar ? (S.wid ? T('你是獨生，配偶也已過世，') : T('你是獨生又單身，')) : '') + T('老後可能沒人陪病或簽同意書：先辦意定監護和預立醫療決定，加入社區或興趣團體，並預留看護或安養費用。'),
    S.mar ? T('結婚不等於老後一定有人照顧：配偶可能先走、孩子可能在外地，要預留照顧費用，並了解長照 2.0 的服務（長照專線 1966）。')
      : (S.wid ? T('配偶過世後，') : T('單身')) + T('老後最大的風險是生病、跌倒或要做醫療決定時身邊沒人：提早辦意定監護和預立醫療決定，經營可以互相照應的朋友。'),
    S.mar ? T('配偶可能比你先走、孩子可能在外地：還是要預留看護或安養費用，並了解長照 2.0 的服務。')
      : T('朋友也會一起變老：預留看護或安養費用，並趁健康時辦好意定監護。'),
    T('有人照顧也要先說清楚：趁健康時寫下預立醫療決定和財產安排，家人才不用替你猜。')
  ]);
  if (!S.mar && S.sex === 1) con += T('女性平均壽命比較長，獨居時間可能更久，照顧費用要多估幾年。');
  return { pro, con, why: T`伴侶、子女、手足、朋友與照顧安排${S.mar ? '' : T`（${S.wid ? T('配偶已過世') : T('單身')}要靠自己提早準備）`}。` };
}

function resText(S, c) {
  const s = c.res, R = c.rr;
  const top = R && R.strengths && R.strengths[0], low = R && R.weakest;
  const pro = (top ? T`${top.n}是你的強項：${top.good}` : by(s, [
    T('至少知道缺口在哪，可以一項一項補。'),
    T('一般的小意外還撐得過去。'),
    T('一般的意外撐得過去，不必馬上改變生活。'),
    T('大部分意外都撐得住，可以放心規劃下一步。')
  ]));
  let con;
  if (low && low.s < 70) con = T`最弱的一項是${low.n}（${low.s}）：${low.weak}`;
  else if (low) con = T('各方面都穩，每年檢查一次保單、預備金和投資比例就好。');
  else con = by(s, [
    T('幾乎沒有緩衝：先存到 6 個月生活費的預備金，補上實支實付和意外險，不借錢投資。'),
    T('緩衝偏薄：預備金拉到 6 個月，收入不穩的人拉到 12 個月，保險以保障型為主。'),
    T('再補強預備金或保障型保險，遇到大病或失業會更從容。'),
    T('每年檢查一次保單、預備金和投資比例，維持現在的安全網。')
  ]);
  return { pro, con, why: R ? T`${R.lv.t}：${R.lv.d}` : T('預備金、保險、投資波動和健康的綜合估算。') };
}

function homeText(S, c) {
  const t = homeType(S), s = c.home;
  const pro = {
    home2: T('老後住繼承的房子，不用付房租，固定支出低很多。'),
    own: T('有自己的房子，老後不怕被房東收回，也不用付房租。'),
    fam: T('和家人同住，房租壓力小，存錢速度快。'),
    rent: T('租屋保留了搬家和換工作的彈性，頭期款可以拿去投資。'),
    none: T('還沒有被房貸綁住，之後怎麼住都還能選。')
  }[t] + (S.inh === 1 && !done(S, T('遺產繼承')) && (t === 'rent' || t === 'none') ? T('未來可能繼承房子，老後有退路。') : '');
  let con = {
    home2: T('老房子要預留修繕和無障礙改裝的錢（扶手、防滑地板、浴室），也要想好之後房子留給誰。'),
    own: T('房子是資產也是負擔：預留修繕費，老後可以考慮換小一點、有電梯的房子，或了解以房養老。'),
    fam: T('要想好家人過世或房子分家後住哪裡，提早和家人談清楚，退休目標也要留一筆居住費用。'),
    rent: s < 40 ? T('年紀大時比較難租到房子，房租也會漲：退休目標要算進終身房租，提早了解社會住宅和長租方案。')
      : T('房租會漲、房東可能收回：退休目標要算進終身房租，60 歲前先想好老後住哪裡。'),
    none: T('先決定老後想住哪裡，再把房租或房貸算進退休目標。')
  }[t];
  if (S.coown) con += T('繼承的房子仍和手足共有：趁大家都還健在時談好分割或買賣，避免持分傳到下一代越分越細。');
  return { pro, con, why: { home2: T('住在繼承的房子。'), own: T('住在自己的房子。'), fam: T('和家人同住。'), rent: T('長期租屋。'), none: T('還沒決定居住方式。') }[t] };
}

/* 六個面向，順序就是雷達圖由上方順時針的位置 */
const AXES = [
  { id: 'fin',    n: T('財務'),     tx: finText },
  { id: 'res',    n: T('安定度'),   tx: resText },
  { id: 'home',   n: T('居住安全'), tx: homeText },
  { id: 'care',   n: T('老後照顧'), tx: careText },
  { id: 'joy',    n: T('幸福'),     tx: joyText },
  { id: 'health', n: T('健康'),     tx: healthText }
];

/* ---------- 主計算 ---------- */
function analyze(S, opt = {}) {
  const need = opt.need || needOf(S);
  const RR = opt.resilience || (root.RiskResilience ? root.RiskResilience.assess(S) : null);
  const c = {
    need,
    fin: Math.round(opt.fin !== undefined ? opt.fin : finOf(S, need)),
    care: Math.round(opt.care !== undefined ? opt.care : careOf(S)),
    res: RR ? RR.score : resFallback(S),
    rr: RR,
    home: homeOf(S),
    joy: Math.round(S.j),
    health: Math.round(S.h)
  };
  const axes = AXES.map(a => {
    const s = Math.round(cl(c[a.id])), t = a.tx(S, c);
    return { id: a.id, n: a.n, s, band: band(s), pro: t.pro, con: t.con, why: t.why };
  });
  const sorted = [...axes].sort((a, b) => b.s - a.s);
  const avg = Math.round(axes.reduce((x, a) => x + a.s, 0) / axes.length);
  const spread = sorted[0].s - sorted[sorted.length - 1].s;
  const money = Math.round((c.fin + c.res + c.home) / 3), life = Math.round((c.care + c.joy + c.health) / 3);
  return { axes, avg, spread, money, life, top: sorted.slice(0, 2), low: sorted.slice(-2).reverse(), shape: shape(avg, spread, money, life, sorted) };
}

/* 圖形總評：先看是否飽滿，再看偏向錢或生活，再看整體大小與最凹的一角 */
function shape(avg, spread, money, life, sorted) {
  const hi = sorted[0], lo = sorted[sorted.length - 1], lo2 = sorted[sorted.length - 2];
  const lows = lo2.s < 40 ? T`${lo.n}和${lo2.n}` : lo.n;
  if (avg >= 70 && spread <= 25) return { t: T('六邊都飽滿'), d: T('各方面都顧到了，接下來維持就好，別讓一次大意外打破平衡。') };
  if (money - life >= 20) return { t: T('錢顧好了，生活這半邊要補'), d: T`右半邊的財務、安定度和居住平均 ${money} 分，左半邊的健康、幸福和老後照顧只有 ${life} 分。存款撐得住意外，但${lows}要多花點心思，錢才用得上。` };
  if (life - money >= 20) return { t: T('生活過得好，錢這半邊要補'), d: T`左半邊的健康、幸福和老後照顧平均 ${life} 分，右半邊的財務、安定度和居住只有 ${money} 分。現在過得開心，但${lows}要提早準備，老後才不會被錢綁住。` };
  if (avg < 45) return { t: T('整體偏小的六角形'), d: T`每一項都還有空間，不用同時處理，先從${lows}開始拉。` };
  if (lo.s < 40) return { t: T`${lo.n}這一角特別凹`, d: T`${hi.n}做得很好，但${lows}偏低。人生像木桶，最短的那塊板子最容易出事，先把它補起來。` };
  return { t: T('大致均衡，有一兩個缺口'), d: T`強項是${hi.n}，最需要補的是${lo.n}。` };
}

/* ---------- 雷達圖 SVG ---------- */
const W = 360, H = 304, CX = 180, CY = 152, RAD = 96;
const pt = (i, r) => { const a = (-90 + i * 60) * Math.PI / 180; return [CX + r * Math.cos(a), CY + r * Math.sin(a)]; };
const poly = vals => vals.map((v, i) => pt(i, RAD * cl(v) / 100).map(n => n.toFixed(1)).join(',')).join(' ');

function svg(axes, opt = {}) {
  const vals = axes.map(a => a.s), cmp = opt.compare ? opt.compare.map(a => a.s !== undefined ? a.s : a) : null;
  const rings = [20, 40, 60, 80, 100].map(p => `<polygon points="${poly([p, p, p, p, p, p])}" class="er-ring${p === 100 ? ' o' : ''}"/>`).join('');
  const spokes = axes.map((_, i) => { const [x, y] = pt(i, RAD); return `<line x1="${CX}" y1="${CY}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="er-spoke"/>`; }).join('');
  const marks = [40, 65].map(p => { const [x, y] = pt(0, RAD * p / 100); return `<text x="${x + 4}" y="${y + 4}" class="er-tick">${p}</text>`; }).join('');
  const dots = axes.map((a, i) => { const [x, y] = pt(i, RAD * a.s / 100); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" style="fill:${a.band.c}" class="er-dot"/>`; }).join('');
  const labels = axes.map((a, i) => {
    const [x, y] = pt(i, RAD + 16), anc = i === 0 || i === 3 ? 'middle' : i < 3 ? 'start' : 'end';
    const y0 = i === 0 ? y - 20 : i === 3 ? y + 6 : y - 6;
    return `<text x="${x.toFixed(1)}" y="${y0.toFixed(1)}" text-anchor="${anc}" class="er-lb"><tspan>${a.n}</tspan><tspan x="${x.toFixed(1)}" dy="18" class="er-sc" style="fill:${a.band.c}">${a.s}</tspan></text>`;
  }).join('');
  const aria = axes.map(a => T`${a.n} ${a.s} 分`).join(T('、'));
  return T`<svg class="er-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="六角雷達圖：${aria}">
  ${rings}${spokes}${marks}
  ${cmp ? `<polygon points="${poly(cmp)}" class="er-cmp"/>` : ''}
  <g class="er-shape"><polygon points="${poly(vals)}" class="er-area"/>${dots}</g>
  ${labels}</svg>`;
}

/* ---------- 畫面 ---------- */
function rowHTML(a, open, icon) {
  return T`<details class="er-d"${open ? ' open' : ''}><summary><span class="er-n">${icon ? icon(a.id) || '' : ''}${a.n}</span><i class="bar"><i style="width:${a.s}%;background:${a.band.c}"></i></i><b>${a.s}</b><em style="color:${a.band.c};background:color-mix(in srgb,${a.band.c} 14%,transparent)">${a.band.t}</em></summary>
  <p class="mut">${a.why}</p>
  <div class="two"><div class="pro"><b>做得好的地方</b>${a.pro}</div><div class="con"><b>要加強的地方</b>${a.con}</div></div></details>`;
}

function panelHTML(R, opt = {}) {
  const lowIds = R.low.filter(a => a.s < 65).map(a => a.id);
  return T`<div class="card er">
  <p class="mut" style="margin:0">${opt.title || T('人生六角圖')}</p>
  <h2>${R.shape.t}</h2>
  ${svg(R.axes, opt)}
  ${opt.compare ? T`<p class="mut er-leg"><i class="er-k a"></i>結局<i class="er-k b"></i>${opt.compareLabel || T('起點')}</p>` : ''}
  <div class="tip">${R.shape.d}</div>
  <div class="dl"><span>六項平均 ${R.avg}</span><span>錢的三項 ${R.money}</span><span>生活三項 ${R.life}</span></div>
 </div>
 <div class="card er"><h2>六項評分與建議</h2>
  <p class="mut">分數越低的項目排越前面，點開可以看做得好與要加強的地方。</p>
  ${[...R.axes].sort((a, b) => a.s - b.s).map(a => rowHTML(a, lowIds.includes(a.id), opt.icon)).join('')}
  ${R.low[0].s < 65 ? T`<div class="er-first"><b>先從這裡開始</b>${R.low.filter(a => a.s < 65).map(a => a.n).join(T('和'))}的分數最低，先補這${R.low.filter(a => a.s < 65).length > 1 ? T('兩') : T('一')}項，整個六角形會撐得最開。</div>` : T('<div class="er-first ok"><b>維持就好</b>六項都在穩定以上，每年回頭檢查一次就好。</div>')}
 </div>`;
}

const CSS = `
.er-svg{display:block;width:100%;max-width:400px;height:auto;margin:4px auto 6px;overflow:visible}
.er-ring{fill:none;stroke:var(--ln);stroke-width:1}
.er-ring.o{fill:color-mix(in srgb,var(--sf2) 70%,transparent);stroke-width:1.5}
.er-spoke{stroke:var(--ln);stroke-width:1}
.er-tick{font-size:10px;fill:var(--mut)}
.er-area{fill:color-mix(in srgb,var(--ac) 28%,transparent);stroke:var(--ac);stroke-width:2.5;stroke-linejoin:round}
.er-cmp{fill:color-mix(in srgb,var(--sky) 10%,transparent);stroke:var(--sky);stroke-width:2;stroke-dasharray:5 4}
.er-dot{stroke:#fff;stroke-width:2}
.er-lb{font-size:14px;font-weight:700;fill:var(--ink)}
.er-sc{font-size:16px;font-weight:900;font-variant-numeric:tabular-nums}
.er-shape{transform-origin:${CX}px ${CY}px;animation:er-in .7s cubic-bezier(.2,.8,.3,1.2) both}
@keyframes er-in{from{transform:scale(.1);opacity:0}to{transform:scale(1);opacity:1}}
.er-leg{display:flex;align-items:center;gap:6px;justify-content:center}
.er-k{display:inline-block;width:18px;height:0;border-top:3px solid var(--ac);margin-left:8px}
.er-k.b{border-top:3px dashed var(--sky)}
.er-d{border-bottom:1px solid var(--ln)}
.er-d:last-of-type{border:0}
.er-d summary{display:grid;grid-template-columns:6.3em minmax(0,1fr) 2em 4.6em;gap:8px;align-items:center;padding:10px 0;cursor:pointer;list-style:none;font-size:15px;font-weight:700}
.er-d summary::-webkit-details-marker{display:none}
.er-n{display:flex;align-items:center;gap:6px;white-space:nowrap}
.er-n .ic{width:22px;height:22px}
.er-d summary b{text-align:right;font-variant-numeric:tabular-nums}
.er-d summary .bar{display:block;margin:0;height:8px}
.er-d summary em{font-style:normal;font-size:12px;text-align:center;border-radius:999px;padding:1px 0}
.er-d .two{margin:6px 0 12px}
.er-d p.mut{margin:0 0 4px}
.er-first{margin-top:12px;font-size:15px;background:color-mix(in srgb,var(--bad) 8%,transparent);border-left:4px solid var(--bad);border-radius:12px;padding:10px 12px}
.er-first.ok{background:color-mix(in srgb,var(--ok) 10%,transparent);border-color:var(--ok)}
.er-first b{display:block;font-size:13px;margin-bottom:2px}
@media (prefers-reduced-motion:reduce){.er-shape{animation:none}}`;

const API = { analyze, svg, panelHTML, CSS, AXES, BANDS, band, needOf, finOf, careOf, homeOf };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.EndingRadar = API;
})(typeof window !== 'undefined' ? window : globalThis);
