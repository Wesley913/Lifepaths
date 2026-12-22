/* 安定度模組（人生選擇模擬器用）
 * 單獨一個檔案，不改動 index.html。讀取遊戲的狀態物件 S（欄位見下），
 * 算出 0–100 的安定度、7 個面向、最短板、強項與弱點、壓力測試，並提供畫面 HTML。
 *
 * 用到的 S 欄位（皆為遊戲原有，單位：萬）
 *   age, age0, inc(月收入), cash(資產), rate(儲蓄率), r, vol(波動), ef, ins(0無 1儲蓄險 2團保 3保障型),
 *   unst(0穩定 1高壓 2接案), free, mar, kid, sib(0/1/2), inh(0無 1房 2現金 3不明), chr, h,
 *   rent, own, home2, coown, fr, cb, care
 * 另外可選（建議加在起點設定，見 EXTRA_FIELDS）：
 *   jobT(0正職 1高壓 2接案 3待業中)、insT(同 ins)、debt(0無 1信貸卡債)、live(0租屋 1自有無貸 2自有有房貸 3和家人住)
 *
 * 用法：
 *   const R = RiskResilience.assess(S);          // 計算
 *   RiskResilience.panelHTML(R)                  // 完整面板（起點、結果頁）
 *   RiskResilience.hudHTML(R)                    // HUD 小格
 *   RiskResilience.deltaHTML(R0, R1)             // 每次選擇後的變化
 *   RiskResilience.CSS                           // 需要附加的樣式
 */
(function (root) {
'use strict';
  /* 多語：T() 由 index.html 開頭的 i18n 腳本提供；在 Node 裡沒有時直接回傳中文 */
  const T = (root && root.T) || ((s, ...v) => Array.isArray(s) ? s.reduce((a, x, i) => a + v[i - 1] + x) : s), Z = (root && root.Z) || (s => s);
const cl = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const fmt = v => { if (root.LANG === 'en' && root.T && root.T.w) return root.T.w(v); const a = Math.abs(v); const t = a >= 10000 ? (a / 10000).toFixed(1) + ' 億' : Math.round(a).toLocaleString('zh-TW') + ' 萬'; return (v < 0 ? '-' : '') + t; };
const has = v => v !== undefined && v !== null;

/* 等級 */
const LEVELS = [
  { min: 75, t: T('強韌'), d: T('大部分意外都撐得住，可以放心規劃下一步。'), c: 'var(--ok)' },
  { min: 55, t: T('穩定'), d: T('一般的意外撐得過去，但有一兩個缺口要補。'), c: 'var(--ok)' },
  { min: 35, t: T('偏脆弱'), d: T('遇到一次大意外就可能要借錢或改變生活。'), c: 'var(--mid)' },
  { min: 0,  t: T('很脆弱'), d: T('目前幾乎沒有緩衝，先補最短的那塊板子。'), c: 'var(--bad)' }
];
const level = s => LEVELS.find(l => s >= l.min);

/* 各面向權重：加權平均佔 7 成，最短板佔 3 成（木桶原理：最弱的地方決定撐不撐得住） */
const W = { cash: .2, income: .15, ins: .15, health: .15, debt: .1, home: .1, support: .15 };

/* 是否已經走過某一關（看遊戲的 S.hist） */
const done = (S, t) => !!(S.hist && S.hist.some(h => h.stage === t));
/* 工作型態、保險：走過那一關就用遊戲的值，否則用起點欄位，都沒有就是 undefined（推估） */
const jobOf = S => done(S, T('職涯方向')) || has(S.unst) ? (S.unst || 0) : has(S.jobT) ? S.jobT : undefined;
const insOf = S => done(S, T('保險規劃')) ? S.ins : has(S.insT) ? S.insT : undefined;

/* 每月生活費估計：月收入扣掉儲蓄的部分 */
function monthly(S) { return Math.max(1, S.inc * (1 - (has(S.rate) ? cl(S.rate, -.05, .6) : .08))); }
/* 可以馬上動用的錢：高波動、槓桿部位打折 */
function liquid(S) { const k = S.vol >= .2 ? .6 : S.vol > 0 ? .85 : 1; return Math.max(0, S.cash) * k; }

/* 錢能掩護的程度 0–1：可動用的錢 300 萬以下沒有，1,500 萬以上最大。
 * 道理：存款可以請看護、住好的機構、買保障、租買好房，替「健康以外」的風險買單；感情和身體本身買不到。 */
const COVER_LO = 300, COVER_HI = 1500, COVER_K = .8;
function cover(S) { return cl((liquid(S) - COVER_LO) / (COVER_HI - COVER_LO), 0, 1); }

/* 各面向：回傳 {id,n 名稱,s 分數,why 原因,good 強項(≥75),mid 中間(45–74),weak 弱點與建議(<45),guess 是否為推估} */
function dims(S) {
  const exp = monthly(S), liq = liquid(S), mo = liq / exp, retired = S.age >= 65;
  const unst = jobOf(S), ins = insOf(S);
  /* 遊戲裡選過居住方式就以選擇為準，否則看起點欄位 live */
  const gh = S.rent || S.own || S.home2 || done(S, T('住在哪裡')), live = gh ? undefined : S.live;
  const own = S.own || live === 1 || live === 2, mort = (S.own || live === 2) && S.age < 60;
  const rent = S.rent || live === 0, fam = (gh && !S.rent && !S.own) || live === 3;
  const D = [];

  /* 1 現金緩衝 */
  let s = mo <= 0 ? 0 : mo < 3 ? mo / 3 * 40 : mo < 6 ? 40 + (mo - 3) / 3 * 30 : mo < 12 ? 70 + (mo - 6) / 6 * 25 : 95 + Math.min(5, (mo - 12) / 12 * 5);
  if (S.cash < 0) s = 0;
  D.push({ id: 'cash', n: T('現金緩衝'), s,
    why: S.cash < 0 ? T('目前是負債狀態，沒有可以動用的錢。') : T`可動用的錢約 ${fmt(liq)}，夠付 ${mo >= 24 ? T('兩年以上') : Math.floor(mo) + T(' 個月')}的生活費（每月約 ${fmt(exp)}）${S.vol >= .2 ? T('；高風險投資的部分先打六折計算') : ''}。`,
    good: T('預備金充足，失業或生病時不用借錢，也不必在低點賣掉投資。'),
    mid: T('有一些緩衝，但還不到 6 個月生活費。建議持續存到 6 個月，收入不穩的人存到 12 個月。'),
    weak: T('預備金太薄，一次意外就要刷卡或借錢。建議先存到 6 個月生活費，收入不穩的人存到 12 個月，放在隨時可以領的帳戶。') });

  /* 2 收入穩定 */
  let why;
  if (retired) {
    s = 55 + (S.r >= .04 ? 15 : 0) + (S.mar ? 5 : 0);
    why = T('退休後收入主要靠勞保、勞退和自己的投資') + (S.r >= .04 ? T('，你有持續投資，現金流比較有來源。') : T('，沒有其他投資時要靠存款慢慢提領。'));
  } else {
    s = [75, 55, 35, 25][unst || 0] - (S.chr ? 10 : 0) - (S.age >= 50 ? 10 : 0) + (S.mar && !S.hm ? 10 : 0) - (S.hm ? 10 : 0) - (S.care ? 5 : 0);
    why = [T('固定月薪，有勞保和就業保險'), T('高薪但壓力大，部門調整時比較容易被裁'), T('接案或創業，收入看案量，沒有就業保險'), T('目前待業中，收入中斷，靠存款和失業給付撐到找到工作')][unst || 0]
      + (S.age >= 50 ? T('；50 歲後轉職比較難') : '') + (S.chr ? T('；慢性病可能影響工作') : '') + (S.hm ? T('；家裡只有一份收入，賺錢的人出狀況時沒有備援') : S.mar ? T('；已婚可能有第二份收入') : '') + T('。');
  }
  D.push({ id: 'income', n: T('收入穩定'), s, guess: !retired && !has(unst), why: !retired && !has(unst) ? T('還不知道工作型態，先以一般正職估算。') : why,
    good: T('收入來源穩定，就算有開銷變動也能預期每月進帳。'),
    mid: T('收入大致穩定，但有一些變數。建議預備金多留一點，並保持可以帶走的技能。'),
    weak: T('收入容易中斷。建議預備金拉高到 12 個月，並培養第二份收入或可以帶走的技能。') });

  /* 3 保險保障 */
  if (!has(ins)) { s = 25; why = T('還沒選保險安排，先以沒有完整保障估算。'); }
  else {
    s = [10, 45, S.free ? 20 : 50, 90][ins] - (ins === 0 && S.chr ? 5 : 0) - ((S.mar || S.kid) && ins !== 3 ? 5 : 0);
    why = [T('沒有保險，大額醫療和收入中斷都要自己扛。'), T('儲蓄險為主，保費高但保障額度低。'), T('只靠公司團保，離職就斷，額度通常不夠。'), T('有實支實付、意外和定期壽險，大額風險已經轉嫁出去。')][ins]
      + ((S.mar || S.kid) && ins !== 3 ? T('有家人要照顧，壽險額度更重要。') : '');
  }
  D.push({ id: 'ins', n: T('保險保障'), s, guess: !has(ins), why,
    good: T('保障型保險用不高的保費擋住大額醫療和意外風險。'),
    mid: T('有一部分保障，但額度或範圍可能不夠。建議檢查是否有實支實付和意外險，團保之外自己再補一份基本保障。'),
    weak: T('保障不足時，一次重病就可能花掉好幾年的存款。建議先補實支實付和意外險，有家人要養再加定期壽險') + (S.chr ? T('；有慢性病投保要誠實告知，可能加費或除外，但其他疾病仍有保障') : '') + T('。') });

  /* 4 健康 */
  s = has(S.h) ? S.h : 72; if (S.chr) s = Math.min(s, 80);
  D.push({ id: 'health', n: T('健康'), s,
    why: (S.chr ? T('有慢性病，醫療支出和工作能力都要多留一點餘裕。') : T('健康是收入和照顧能力的基礎。')) + T`目前健康分數 ${Math.round(s)}。`,
    good: T('身體狀況好，生病機率和醫療支出低，也比較能繼續工作。'),
    mid: T('健康還可以，但要靠習慣維持。建議固定作息和運動，定期健檢，別讓小問題變成慢性病。'),
    weak: T('健康偏弱會同時拉低收入和提高醫療支出。建議固定作息、每週累積 150 分鐘中等強度運動，40 歲後定期使用國健署免費成人健檢。') });

  /* 5 負債與槓桿 */
  s = 90; const dn = [];
  if (S.cash < 0) { s -= 50; dn.push(T('目前資產是負的')); }
  if (S.debt === 1) { s -= 35; dn.push(T('有信貸或卡債')); }
  if (mort) { s -= 25; dn.push(T('有房貸要繳')); } else if (own && S.age >= 60) { s -= 5; }
  if (S.vol >= .2) { s -= 30; dn.push(T('有高波動或槓桿投資')); }
  D.push({ id: 'debt', n: T('負債與槓桿'), s,
    why: dn.length ? dn.join(T('、')) + T('，收入一中斷，每月固定支出還是要付。') : T('沒有明顯負債或槓桿，收入中斷時不會有人追著你要錢。'),
    good: T('沒有高利負債或槓桿，遇到意外時不會雪上加霜。'),
    mid: T('有一些固定負擔，收入中斷時壓力會放大。建議月付金額控制在收入三分之一內，手邊留足預備金。'),
    weak: T('負債和槓桿會放大意外的傷害。建議先還高利率的信貸和卡債，房貸月付不超過收入三分之一，不借錢投資。') });

  /* 6 居住安全 */
  let hg = false;
  if (S.home2) { s = 90; why = T('老後住繼承的房子，不用再付房租。'); }
  else if (own) { s = 75; why = T('有自己的房子，老後不用擔心被房東收回。'); }
  else if (fam) { s = 60; why = T('和家人同住，房租壓力小，但要看能住多久。'); }
  else if (rent) {
    s = S.age >= 60 ? 25 : 40; why = T('長期租屋，房租會漲，年紀大時較難租到房子。');
    if (S.inh === 1) { s += S.sib ? 12 : 20; why += S.sib ? T('未來可能繼承房子，老後有退路，但要先和手足講好誰住、怎麼補償。') : T('未來可能繼承房子，老後有退路。'); }
  } else { s = S.inh === 1 ? 60 : 50; hg = true; why = T('還沒選居住方式，先以一般情況估算') + (S.inh === 1 ? T('；未來可能繼承房子，是加分。') : T('。')); }
  if (S.coown) { s -= 5; why += T('繼承的房子仍和手足共有，之後處理會更複雜。'); }
  D.push({ id: 'home', n: T('居住安全'), s, guess: hg, why,
    good: T('住的地方有保障，老後的固定支出低，不怕被房東收回。'),
    mid: T('目前住得穩，但還不確定能住多久。建議想好老後要住哪裡，把可能的房租或修繕費算進退休目標。'),
    weak: T('居住不穩定是老後最常被忽略的風險。建議把終身房租算進退休目標，提早了解社會住宅和長租方案') + (S.inh === 1 ? T('，並和家人談好繼承房子的使用方式') : '') + T('。') });

  /* 7 支援網絡 */
  s = 20 + (S.mar ? 25 : 0) + (S.kid ? 15 : 0) + [0, 15, 20][S.sib || 0] + (S.fr ? 20 : 0) + (S.cb || 0) * .8 - (S.care ? 8 : 0);
  const who = [S.mar && T('伴侶'), S.kid && T('子女'), S.sib && T('手足'), S.fr && T('朋友圈'), S.cb && T('照顧安排')].filter(Boolean);
  D.push({ id: 'support', n: T('支援網絡'), s,
    why: (who.length ? T`生病、跌倒或要做醫療決定時，可以找${who.join(T('、'))}。` : T('目前出事時身邊比較少人可以馬上幫忙。')) + (S.care ? T('你同時也在照顧別人，自己的餘力會少一些。') : '') + (!S.mar && !S.sib ? (S.wid ? T('配偶已過世又是獨生，更要提早安排。') : T('單身又是獨生，更要提早安排。')) : ''),
    good: T('出事時有人可以幫忙陪病、簽同意書和處理大事。'),
    mid: T('有人可以幫忙，但不一定能長時間陪伴。建議多經營一兩段互相照應的關係，並預先寫下緊急聯絡人和醫療意願。'),
    weak: T('支援網絡薄時，住院沒人陪、跌倒沒人發現的風險比較高。建議經營兩三段能互相照應的關係，') + (S.mar ? T('並預留看護或安養費用。') : T('提早辦意定監護和預立醫療決定，並預留看護或安養費用。')) });

  const cv = cover(S);
  if (cv > 0) D.forEach(d => { if (['income', 'ins', 'health', 'home', 'support'].includes(d.id)) { const up = (100 - d.s) * cv * COVER_K; if (up >= 3) { d.s += up; d.why += T('存款夠多，可以請人幫忙、買保障、換住處，已補回一部分。'); } } });
  D.forEach(d => { d.s = Math.round(cl(d.s)); });
  return D;
}

/* 壓力測試：把遊戲裡的意外換算成要多少錢，看可動用的錢夠不夠。st: 0 撐得住 1 吃力 2 撐不住 */
function stress(S, D) {
  const exp = monthly(S), liq = liquid(S), TS = [], unst = jobOf(S) || 0, ins = insOf(S) || 0;
  const judge = (need, txt) => { const st = liq >= need ? 0 : liq >= need * .5 ? 1 : 2; return { need, st, x: txt(st) }; };
  if (S.age < 65) {
    const m = unst === 2 ? 9 : 6, need = exp * m;
    TS.push({ n: T`失業或沒案子 ${m} 個月`, ...judge(need, st => [T`約需 ${fmt(need)}，你的預備金撐得住。`, T`約需 ${fmt(need)}，撐得過一半，之後要縮減開銷。`, T`約需 ${fmt(need)}，很快就要借錢或刷卡。`][st]
      + (unst === 2 ? '' : T('非自願離職可申請就業保險失業給付，能補上一部分。'))) });
  }
  const sick = [80, 45, 30, 10][ins] * S.inc / 4 * (S.chr ? 1.3 : 1) + exp * 2;
  TS.push({ n: T('重病住院'), ...judge(sick, st => T`醫療自費加上兩個月休養，約需 ${fmt(sick)}${ins === 3 ? T('（保險已理賠大部分）') : ''}，` + [T('撐得住。'), T('會吃掉大半預備金。'), T('要借錢或賣掉投資。')][st]) });
  if (S.age < 70) {
    const L = root.LTC || { helper: 2.9, up: .015 }, p = L.helper * 12 * (S.sib ? .5 : 1) * Math.pow(1 + L.up, Math.max(0, S.age - (S.age0 || S.age))) + exp; // 父母請外籍看護第一年的自付費用，和手足分攤，加照護通膨
    const r = judge(p, st => T`前期安排和看護費用約需 ${fmt(p)}${S.sib ? T('（和手足分攤後）') : T('（獨生要自己扛）')}，` + [T('撐得住。'), T('會很吃緊。'), T('錢不夠，可能要減少工作。')][st]);
    if (!S.sib && !S.mar && r.st === 0) { r.st = 1; r.x += T('但時間和體力只有你一個人。'); }
    TS.push({ n: T('父母需要長期照顧'), ...r });
  }
  if (S.vol > 0) {
    const loss = Math.max(0, S.cash) * (S.vol >= .2 ? .5 : .3), left = Math.max(0, S.cash) - loss;
    const st = S.vol >= .2 ? (left >= exp * 6 ? 1 : 2) : (left >= exp * 6 ? 0 : 1);
    TS.push({ n: T('股市大跌'), need: loss, st, x: T`帳面可能少 ${fmt(loss)}。` + (S.vol >= .2 ? T('高波動或槓桿部位可能被斷頭，跌到底時沒有錢可以等回升。') : st ? T('剩下的錢不夠 6 個月生活費，要撐住不賣比較難。') : T('只要不急著賣，通常能等到回升。')) });
  }
  const sup = D.find(d => d.id === 'support').s;
  TS.push({ n: T('老後住院或跌倒'), need: 0, st: sup >= 60 ? 0 : sup >= 35 ? 1 : 2,
    x: [T('身邊有人可以陪病、簽同意書，也有人會發現你出事。'), T('有人可以幫忙，但不一定能長時間陪伴。'), T('身邊可能沒人陪病或簽同意書，跌倒也可能很久才被發現。')][sup >= 60 ? 0 : sup >= 35 ? 1 : 2] });
  return TS;
}

/* 主計算 */
function assess(S) {
  /* 推估的項目只算進平均，不當最短板，避免還沒選擇就被扣重分 */
  const D = dims(S), avg = D.reduce((a, d) => a + d.s * W[d.id], 0), K = D.filter(d => !d.guess), min = Math.min(...K.map(d => d.s));
  const score = Math.round(cl(avg * .7 + min * .3)), low = K.find(d => d.s === min);
  const TS = stress(S, D);
  return {
    score, lv: level(score), dims: D, weakest: low, tests: TS,
    strengths: D.filter(d => d.s >= 75 && !d.guess).sort((a, b) => b.s - a.s),
    weakSpots: D.filter(d => d.s < 45).sort((a, b) => a.s - b.s),
    guess: D.some(d => d.guess)
  };
}

/* 兩次計算之間的變化 */
function delta(A, B) {
  const ch = B.dims.map((d, i) => ({ n: d.n, from: A.dims[i].s, to: d.s, d: d.s - A.dims[i].s })).filter(x => Math.abs(x.d) >= 3).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  return { d: B.score - A.score, ch };
}

/* ---------- 畫面 ---------- */
const bc = v => v >= 65 ? 'var(--ok)' : v >= 40 ? 'var(--mid)' : 'var(--bad)';
const ST = [[T('撐得住'), 'var(--ok)', '✓'], [T('吃力'), 'var(--mid)', '!'], [T('撐不住'), 'var(--bad)', '✕']];

function hudHTML(R) {
  return T`<div class="st rr-hud"><span>安定度</span><b style="color:${R.lv.c}">${R.score}</b><span>${R.lv.t}</span></div>`;
}

function panelHTML(R, opt = {}) {
  const title = opt.title || T('安定度');
  return T`<div class="card rr">
  <div class="rr-top"><div class="rr-ring" style="--v:${R.score};--c:${R.lv.c}"><b>${R.score}</b></div>
   <div><p class="mut" style="margin:0">${title}</p><h2 style="margin:2px 0">${R.lv.t}</h2><p class="mut" style="margin:0">${R.lv.d}</p></div></div>
  <div class="rr-short"><b>最短的一塊板子：${R.weakest.n}（${R.weakest.s}）</b><br>${R.weakest.why}</div>
  ${R.dims.map(d => `<details class="rr-d"><summary><span>${d.n}${d.guess ? T('<em>推估</em>') : ''}</span><i class="bar"><i style="width:${d.s}%;background:${bc(d.s)}"></i></i><b>${d.s}</b></summary><p>${d.why}</p><p class="${d.s >= 75 ? 'up' : d.s < 45 ? 'dn' : ''}">${d.s >= 75 ? d.good : d.s >= 45 ? d.mid : d.weak}</p></details>`).join('')}
  <p class="mut" style="margin:6px 0 0">安定度是遇到失業、生病、意外或股災時撐不撐得住，分數越高越穩。點各項可以看原因和建議。${R.guess ? T('標「推估」的項目還沒做選擇，先用一般情況估算。') : ''}</p>
 </div>
 <div class="card"><h2>你的優勢</h2>${R.strengths.length ? `<ul>${R.strengths.map(d => T`<li><b>${d.n}</b>：${d.good}</li>`).join('')}</ul>` : T('<p class="mut">目前還沒有特別穩固的一塊，先從最短的板子補起。</p>')}
  <h2 style="margin-top:14px">你的弱點</h2>${R.weakSpots.length ? `<ul>${R.weakSpots.map(d => T`<li><b>${d.n}</b>：${d.weak}</li>`).join('')}</ul>` : T('<p class="mut">沒有明顯偏低的項目。</p>')}</div>
 <div class="card"><h2>如果明天發生這些事</h2>
  ${R.tests.map(t => `<div class="rr-t"><i style="background:${ST[t.st][1]}">${ST[t.st][2]}</i><div><b>${t.n}</b><span style="color:${ST[t.st][1]}">${ST[t.st][0]}</span><p>${t.x}</p></div></div>`).join('')}
  <p class="mut" style="margin:6px 0 0">金額是依遊戲設定換算的示意數字，不是精算結果。</p></div>`;
}

function deltaHTML(A, B) {
  const x = delta(A, B);
  if (!x.d && !x.ch.length) return '';
  return T`<div class="rr-delta"><b>安定度 ${A.score} → ${B.score}</b>${x.d ? T`<span class="${x.d > 0 ? 'up' : 'dn'}">（${x.d > 0 ? '+' : ''}${x.d}）</span>` : ''}
  <div class="dl">${x.ch.slice(0, 4).map(c => `<span class="${c.d > 0 ? 'up' : 'dn'}">${c.n} ${c.from}→${c.to}</span>`).join('')}</div></div>`;
}

const CSS = `
.rr-top{display:flex;gap:14px;align-items:center;margin-bottom:10px}
.rr-ring{--v:50;--c:var(--ok);flex:none;width:84px;height:84px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--c) calc(var(--v)*1%),var(--sf2) 0)}
.rr-ring b{display:grid;place-items:center;width:66px;height:66px;border-radius:50%;background:var(--sf);font-size:28px;font-weight:900;font-variant-numeric:tabular-nums}
.rr-short{font-size:14px;background:color-mix(in srgb,var(--bad) 8%,transparent);border-left:4px solid var(--bad);border-radius:12px;padding:8px 12px;margin:8px 0}
.rr-d{border-bottom:1px solid var(--ln)}
.rr-d:last-of-type{border:0}
.rr-d summary{display:grid;grid-template-columns:6.5em minmax(0,1fr) 2.2em;gap:10px;align-items:center;padding:8px 0;cursor:pointer;list-style:none;font-size:15px}
.rr-d summary::-webkit-details-marker{display:none}
.rr-d summary b{text-align:right;font-variant-numeric:tabular-nums}
.rr-d summary .bar{display:block;margin:0;height:8px}
.rr-d summary em{font-style:normal;font-size:11px;color:var(--mut);background:var(--sf2);border-radius:6px;padding:0 4px;margin-left:4px}
.rr-d p{font-size:14px;margin:0 0 8px}
.rr-t{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid var(--ln)}
.rr-t:last-of-type{border:0}
.rr-t>i{flex:none;width:24px;height:24px;border-radius:50%;color:#fff;font-style:normal;font-weight:700;display:grid;place-items:center;font-size:14px;margin-top:2px}
.rr-t b{margin-right:8px}.rr-t span{font-size:13px;font-weight:700}
.rr-t p{font-size:14px;margin:2px 0 0}
.rr-delta{background:var(--sf2);border-radius:12px;padding:10px 12px;margin-top:10px;font-size:15px}
.rr-delta .dl{margin-top:6px}
.rr-hud b{font-size:18px}`;

/* 建議加在起點的四個欄位（可選）。沒加也能算，只是對應項目會標「推估」。 */
const EXTRA_FIELDS = [
  { id: 'jobT', label: T('工作型態'), opts: [T('穩定正職'), T('高薪高壓'), T('接案或創業'), T('目前待業中')] },
  { id: 'insT', label: T('目前保險'), opts: [T('幾乎沒有'), T('儲蓄險為主'), T('只有公司團保'), T('實支實付＋意外＋壽險')] },
  { id: 'live', label: T('目前居住'), opts: [T('租屋'), T('自有房，沒房貸'), T('自有房，有房貸'), T('和家人住')] },
  { id: 'debt', label: T('房貸以外的負債'), opts: [T('沒有'), T('有信貸或卡債')] }
];
function fieldsHTML() {
  return EXTRA_FIELDS.map(f => T`<div><label for="rr-${f.id}">${f.label}</label><select id="rr-${f.id}"><option value="">不確定，先跳過</option>${f.opts.map((o, i) => `<option value="${i}">${o}</option>`).join('')}</select></div>`).join('');
}
/* 把起點欄位寫進 S（jobT、insT、live、debt）；遊戲之後的選擇會優先於這些起始值 */
function applyFields(S, get) {
  EXTRA_FIELDS.forEach(f => { const v = get('#rr-' + f.id); if (v !== null && v !== undefined && v !== '') S[f.id] = +v; });
  /* 只同步保險的起始值，讓遊戲在保險關之前的生病事件也用得到；工作和居住交給模組自己判斷，避免影響遊戲之後的選擇 */
  if (has(S.insT)) S.ins = S.insT;
  return S;
}

const API = { assess, delta, panelHTML, hudHTML, deltaHTML, CSS, EXTRA_FIELDS, fieldsHTML, applyFields, monthly, liquid, cover, COVER_K };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.RiskResilience = API;
})(typeof window !== 'undefined' ? window : globalThis);
