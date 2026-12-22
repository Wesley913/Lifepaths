/*
 * advice-now.js — 人生選擇模擬器「當前建議方向」模組
 *
 * 用途：只根據玩家的起點資料（還沒做任何選擇前），列出
 *   1. 你的優勢（這個階段讓什麼事情變容易）
 *   2. 要留意的風險
 *   3. 現在可以規劃的事（依「這一年／3–5 年內／持續做」分組）
 *   4. 幾個粗估數字（預備金月數、資產約年收入幾倍、退休目標）
 *
 * 輸入 profile（與 index.html v2 的起點欄位相同）：
 *   age  目前年齡（18–65）
 *   inc  月收入（萬）
 *   ast  目前資產（萬，可為負）
 *   mar  0 單身／1 已婚
 *   kid  0 沒有／1 有
 *   sib  0 獨生／1 一位／2 兩位以上
 *   inh  0 沒有／1 房產／2 現金存款／3 不清楚、可能有負債
 *   hp   0 良好／1 普通／2 有慢性病
 *   sex  （選填，v3 新增）'m' 男／'f' 女／其他或空白＝不分
 *
 * 對外介面（瀏覽器掛在 window.AdviceNow；Node 用 module.exports）：
 *   AdviceNow.analyze(profile) → {headline, band, nums, strengths, watch, plan}
 *   AdviceNow.render(profile, {limit}) → HTML 字串（使用遊戲現有的 .card/.pro/.con/.tip/.ctx/.dl 樣式）
 *   AdviceNow.topPlan(profile, n) → 最優先的 n 項規劃（可放在結果頁回顧）
 *
 * 所有金額單位與遊戲一致：萬元。月支出粗估為月收入 7 成，與遊戲結果頁的退休目標算法一致。
 * 內容為一般性的規劃方向，不是個人化的理財、保險或法律建議。
 */
(function (root) {
  'use strict';
  /* 多語：T() 由 index.html 開頭的 i18n 腳本提供；在 Node 裡沒有時直接回傳中文 */
  const T = (root && root.T) || ((s, ...v) => Array.isArray(s) ? s.reduce((a, x, i) => a + v[i - 1] + x) : s), Z = (root && root.Z) || (s => s);

  // ---------- 小工具 ----------
  const fmt = v => {
    if (root && root.LANG === 'en' && root.T && root.T.w) return root.T.w(v);
    const a = Math.abs(v);
    const t = a >= 10000 ? (a / 10000).toFixed(1) + ' 億' : Math.round(a).toLocaleString('zh-TW') + ' 萬';
    return (v < 0 ? '-' : '') + t;
  };
  const r1 = v => Math.round(v * 10) / 10;

  // 常見的粗估參考線：資產約為年收入的幾倍（隨年齡線性內插）
  const TARGET_PTS = [[18, 0], [25, 0.5], [30, 1], [40, 3], [50, 6], [60, 8], [65, 10]];
  function targetMultiple(age) {
    for (let i = 1; i < TARGET_PTS.length; i++) {
      const [a0, v0] = TARGET_PTS[i - 1], [a1, v1] = TARGET_PTS[i];
      if (age <= a1) return v0 + (v1 - v0) * (age - a0) / (a1 - a0);
    }
    return 10;
  }

  function bandOf(age) {
    if (age < 30) return { k: 'a20', t: T('20 幾歲') };
    if (age < 40) return { k: 'a30', t: T('30 幾歲') };
    if (age < 50) return { k: 'a40', t: T('40 幾歲') };
    if (age < 60) return { k: 'a50', t: T('50 幾歲') };
    return { k: 'a60', t: T('60 歲以上') };
  }

  // 由 profile 算出規則會用到的情境值
  function ctx(p) {
    const age = Math.max(18, Math.min(65, +p.age || 30));
    const inc = Math.max(0.5, +p.inc || 4);
    const ast = +p.ast || 0;
    const spend = inc * 0.7;                       // 月支出粗估
    const efMonths = ast > 0 ? ast / spend : 0;    // 資產可撐幾個月
    const incYears = ast / (inc * 12);             // 資產約為年收入幾倍
    const target = targetMultiple(age);
    const lifeYears = p.sex === 'f' ? 25 : 20;     // 退休後要準備幾年（女性平均壽命較長，多算 5 年）
    const retireNeed = inc * 12 * 0.7 * lifeYears;
    return {
      age, inc, ast, spend, efMonths, incYears, target, lifeYears, retireNeed,
      mar: +p.mar || 0, kid: +p.kid || 0, sib: +p.sib || 0, inh: +p.inh || 0, hp: +p.hp || 0,
      sex: p.sex === 'm' || p.sex === 'f' ? p.sex : '',
      single: !(+p.mar) && !(+p.kid), band: bandOf(age)
    };
  }

  // ---------- 規則資料 ----------
  // g: 分組標籤（顯示用）  pri: 1 最優先 → 3  when: 'now' 這一年 / 'mid' 3–5 年內 / 'ongoing' 持續做
  // if: 觸發條件  d: 說明文字（字串或函式）

  const STRENGTHS = [
    // 年齡
    { id: 's_a20', g: T('年齡'), if: c => c.age < 30, t: T('時間是你最大的本錢'),
      d: T('距離退休還有 35 年以上，小額定期投入也能靠複利長大；換跑道、進修的試錯成本也最低。') },
    { id: 's_a30', g: T('年齡'), if: c => c.age >= 30 && c.age < 40, t: T('收入正在往上爬'),
      d: T('工作經驗開始值錢，轉職或談加薪的籌碼變多；距退休還有 25 年以上，長期投資的時間仍然充足。') },
    { id: 's_a40', g: T('年齡'), if: c => c.age >= 40 && c.age < 50, t: T('經驗和收入接近高峰'),
      d: T('專業和人脈累積最多，收入通常是一生中較高的時候；距退休還有 15–25 年，現在開始的每一筆投入都還有時間成長。') },
    { id: 's_a50', g: T('年齡'), if: c => c.age >= 50 && c.age < 60, t: T('退休的樣子已經看得清楚'),
      d: T('收支、住處、家人的狀況都比較確定，退休計畫可以算得很具體；孩子若已獨立，存錢空間會變大。') },
    { id: 's_a60', g: T('年齡'), if: c => c.age >= 60, t: T('時間的選擇權回到自己手上'),
      d: T('可以決定何時退、退了做什麼；勞保年金和勞退的請領時間也能依需要安排。') },
    // 婚姻與子女
    { id: 's_single', g: T('婚姻'), if: c => c.single, t: T('決策自由、支出單純'),
      d: T('換工作、搬家、進修、出國都能自己決定；生活費主要只顧自己，存錢率可以拉得比有家庭的人高。') },
    { id: 's_single_time', g: T('婚姻'), if: c => c.single && c.age >= 30, t: T('有時間投資自己'),
      d: T('下班後的時間比較能自己安排，用來運動、學新技能或經營副業，長期回報都很高。') },
    { id: 's_married', g: T('婚姻'), if: c => c.mar === 1, t: T('兩個人一起分擔風險'),
      d: T('一方失業或生病時，另一份收入能撐住家計；家務、照顧父母也可以分工。') },
    { id: 's_kid', g: T('子女'), if: c => c.kid === 1, t: T('生活有重心和動力'),
      d: T('孩子是往前走的動力，長大後也可能是你老年的情感支持；不過養老最好還是靠自己規劃。') },
    // 健康
    { id: 's_hp0', g: T('健康'), if: c => c.hp === 0, t: T('現在投保最容易'),
      d: T('身體健康時投保不容易被除外或加費，保費也比較低；運動習慣現在建立，老後的差距最大。') },
    // 手足
    { id: 's_sib', g: T('手足'), if: c => c.sib >= 1, t: T('有手足可以分擔'),
      d: T('父母的照顧和家中大事可以分工，不會全部落在你一個人身上。') },
    // 遺產
    { id: 's_inh_house', g: T('遺產'), if: c => c.inh === 1, t: T('老年可能多一條居住的路'),
      d: T('如果未來繼承房子，退休後有機會搬回去住、省下房租，或出租補貼收入。') },
    { id: 's_inh_cash', g: T('遺產'), if: c => c.inh === 2, t: T('未來可能多一筆安全墊'),
      d: T('如果有現金遺產，可以拿來補退休缺口或提早還債。') },
    // 財務
    { id: 's_ef', g: T('財務'), if: c => c.efMonths >= 6, t: T('已經有緊急預備金'),
      d: c => T`目前資產約可撐 ${r1(c.efMonths)} 個月生活費，遇到失業或意外不用借錢，做決定比較從容。` },
    { id: 's_track', g: T('財務'), if: c => c.age >= 30 && c.incYears >= c.target, t: T('資產累積在參考線以上'),
      d: c => T`資產約為年收入的 ${r1(c.incYears)} 倍，高於這個年紀常見的粗估參考（約 ${r1(c.target)} 倍）。` }
  ];

  const WATCH = [
    // 年齡
    { id: 'w_a20', g: T('年齡'), if: c => c.age < 30, t: T('花錢習慣最容易定型'),
      d: T('這時養成的消費方式和卡債，很容易跟著走很多年。') },
    { id: 'w_a30', g: T('年齡'), if: c => c.age >= 30 && c.age < 40, t: T('大筆支出容易集中'),
      d: T('成家、買車、買房、育兒常擠在這幾年，一不小心就把存款和每月現金流綁死。') },
    { id: 'w_a40', g: T('年齡'), if: c => c.age >= 40 && c.age < 50, t: T('中年職涯和身體的轉折'),
      d: T('產業或公司調整時，40 歲以上找工作通常比較慢；血壓、血糖、睡眠等問題也開始出現。') },
    { id: 'w_a50', g: T('年齡'), if: c => c.age >= 50 && c.age < 60, t: T('能修正的時間變少'),
      d: T('離退休只剩 10 年左右，投資大賠能回補的時間有限；被裁員或提早退休的機率也上升。') },
    { id: 'w_a60', g: T('年齡'), if: c => c.age >= 60, t: T('收入停止後的現金流'),
      d: T('退休後多半靠存款、勞保和勞退過活，醫療和照護支出會逐年增加。') },
    // 婚姻
    { id: 'w_solo_parent', g: T('婚姻'), if: c => c.mar === 0 && c.kid === 1, t: T('一個人撐起家計和照顧'),
      d: T('單親的收入只有一份，孩子的照顧也大多落在你身上；你生病或失業時，家裡同時少了收入和照顧的人，保障和緊急聯絡人要先安排好。') },
    { id: 'w_single', g: T('婚姻'), if: c => c.mar === 0 && c.kid !== 1, t: T('風險只有自己扛'),
      d: T('生病、失能或失業時，沒有另一份收入可以撐；開刀、住院需要有人陪同或簽同意書時，要先想好找誰。') },
    { id: 'w_single_old', g: T('婚姻'), if: c => c.single && c.age >= 40, t: T('老年照護要自己先安排'),
      d: T('沒有配偶和子女時，日常照顧、就醫陪同和重大醫療決定都需要事先找好可以信任的人。') },
    { id: 'w_married', g: T('婚姻'), if: c => c.mar === 1, t: T('一方出事會影響全家'),
      d: T('家庭支出綁在一起，任一方生病或失業，整個家的現金流都會受影響；兩人對錢的想法不同也常是衝突來源。') },
    // 子女
    { id: 'w_kid', g: T('子女'), if: c => c.kid === 1 && c.age < 55, t: T('支出又大又長'),
      d: T('教育費用會持續十幾二十年；如果你是主要收入來源，你的健康和收入就是孩子的保障。') },
    { id: 'w_sandwich', g: T('子女'), if: c => c.kid === 1 && c.age >= 35 && c.age < 58, t: T('三明治壓力'),
      d: T('養孩子、照顧父母、存退休金三件事，會搶同一份收入。') },
    // 健康
    { id: 'w_hp1', g: T('健康'), if: c => c.hp === 1, t: T('健康開始需要投資'),
      d: T('「普通」的健康狀態如果放著不管，十年後很可能變成慢性病。') },
    { id: 'w_hp2', g: T('健康'), if: c => c.hp === 2, t: T('保險和工作都可能受限'),
      d: T('新保單可能被拒保、除外或加費；病情若惡化，工作能力和收入也會受影響。') },
    // 手足
    { id: 'w_only', g: T('手足'), if: c => c.sib === 0, t: T('照顧父母的責任集中在你身上'),
      d: T('父母的照顧、醫療決定和後事都要一個人面對，時間和錢都要提早準備。') },
    { id: 'w_sib_money', g: T('手足'), if: c => c.sib >= 1 && c.inh >= 1, t: T('手足間容易為錢和分工起衝突'),
      d: T('誰出錢、誰出力、遺產怎麼分，沒說清楚最容易傷感情。') },
    // 遺產
    { id: 'w_inh_house', g: T('遺產'), if: c => c.inh === 1, t: T('繼承的房子不一定能住'),
      d: c => (c.sib >= 1 ? T('和手足共同繼承時，要其他人同意才好處理；') : '') + T('老屋可能要修繕，每年還有房屋稅、地價稅要繳。') },
    { id: 'w_inh_cash', g: T('遺產'), if: c => c.inh === 2, t: T('遺產的金額和時間都不確定'),
      d: T('父母的醫療和照護也可能把存款用掉，不能當成確定的收入。') },
    { id: 'w_inh_debt', g: T('遺產'), if: c => c.inh === 3, t: T('可能繼承到債務'),
      d: T('沒查清楚就繼承，可能要處理債權人催收；拋棄繼承有 3 個月的期限。') },
    // 財務
    { id: 'w_debt', g: T('財務'), if: c => c.ast < 0, t: T('目前是負債狀態'),
      d: T('利息會一直吃掉收入，越早處理越省。') },
    { id: 'w_ef_low', g: T('財務'), if: c => c.ast >= 0 && c.efMonths < 3, t: T('預備金不足'),
      d: c => T`目前資產約只夠 ${r1(c.efMonths)} 個月生活費，一次失業或住院就可能要借錢。` },
    { id: 'w_behind', g: T('財務'), if: c => c.age >= 30 && c.ast >= 0 && c.incYears < c.target * 0.5, t: T('資產累積落後參考線'),
      d: c => T`資產約為年收入的 ${r1(c.incYears)} 倍，這個年紀常見的粗估參考約 ${r1(c.target)} 倍，要加快存錢速度。` }
  ];

  const PLAN = [
    // ---- 財務 ----
    { id: 'p_debt', g: T('財務'), pri: 1, when: 'now', if: c => c.ast < 0, t: T('先還高利率的負債'),
      d: T('列出所有負債和利率，卡債、信貸這類高利率的先還；還不出來可以主動找銀行協商分期，不要以債養債。') },
    { id: 'p_ef', g: T('財務'), pri: 1, when: 'now', if: c => c.ast >= 0 && c.efMonths < 6, t: T('存到 6 個月生活費的預備金'),
      d: c => T`以你的收入粗估約 ${fmt(c.spend * 6)}（目前約 ${r1(c.efMonths)} 個月）。放活存或定存，不拿去投資` +
        (c.mar === 0 || c.hp === 2 ? T('；單身或健康有狀況的人，可以存到 9–12 個月。') : T('。')) },
    { id: 'p_a20_habit', g: T('財務'), pri: 2, when: 'ongoing', if: c => c.age < 30, t: T('先存再花'),
      d: T('薪水一進帳就自動轉 20% 到另一個帳戶；避免信用卡循環和零利率分期。') },
    { id: 'p_invest', g: T('財務'), pri: 2, when: 'ongoing', if: c => c.efMonths >= 6, t: T('每月固定投入長期投資'),
      d: T('預備金之外，把收入的 15–20% 定期定額投入分散、低成本的指數型 ETF；不追高、不借錢投資。') },
    { id: 'p_pension', g: T('財務'), pri: 2, when: 'now', if: c => c.age < 60, t: T('檢查勞保年資和勞退帳戶'),
      d: T('受僱者可以在勞保局 e 化服務系統查勞保年資和勞退個人專戶；還沒自提的話，可考慮勞退自提 6%，自提的部分不計入當年度薪資所得。') },
    { id: 'p_retire_calc', g: T('財務'), pri: 1, when: 'now', if: c => c.age >= 40, t: T('算出你的退休數字'),
      d: c => T`估一下退休後每月要花多少、要過幾年，扣掉勞保年金和勞退後的缺口，就是接下來每年要存的目標。用遊戲的粗估（月收入 7 成 × ${c.lifeYears} 年）約 ${fmt(c.retireNeed)}` +
        (c.sex === 'f' ? T('，女性平均壽命較長，所以多算了 5 年。') : T('。')) },
    { id: 'p_derisk', g: T('財務'), pri: 2, when: 'mid', if: c => c.age >= 50, t: T('逐步降低投資波動'),
      d: T('離退休 10 年內，把一部分資產移到波動較低的配置，先備好退休後前幾年的生活費，避免剛退休就碰上大跌。') },
    { id: 'p_claim', g: T('財務'), pri: 2, when: 'now', if: c => c.age >= 55, t: T('決定勞保年金何時請領'),
      d: T('勞保老年年金可以提前最多 5 年請領（每年減給 4%），也可以延後最多 5 年（每年增給 4%），依健康和存款來決定。') },
    // ---- 保險 ----
    { id: 'p_ins_base', g: T('保險'), pri: 1, when: 'now', if: c => c.hp !== 2, t: T('補齊基本保障'),
      d: c => T('先確認有實支實付醫療險和意外險，保費抓年收入的 10% 以內') +
        (c.single ? T('；單身沒有人要養，通常不需要高額壽險。') : T('。')) },
    { id: 'p_ins_chronic', g: T('保險'), pri: 1, when: 'now', if: c => c.hp === 2, t: T('先盤點還能保的部分'),
      d: T('慢性病投保可能被拒或除外：先看清楚公司團保和現有保單，不要隨意解約舊保單；投保新保單要誠實告知病史。') },
    { id: 'p_ins_dis', g: T('保險'), pri: 2, when: 'mid', if: c => c.mar === 0 || c.age >= 40, t: T('加上失能或長照保障'),
      d: c => (c.mar === 0 ? T('單身最怕的不是身故，而是失能後沒收入又需要人照顧；') : T('40 歲後失能和長照的機率開始上升；')) + T('失能險或長照險可以補這一塊。') },
    { id: 'p_ins_life', g: T('保險'), pri: 1, when: 'now', if: c => c.kid === 1 && c.age < 60, t: T('有孩子就加定期壽險'),
      d: T('保額抓到孩子獨立前的生活費和教育費，常見粗估是年收入的 10 倍；定期險比終身險便宜很多。') },
    // ---- 健康 ----
    { id: 'p_checkup', g: T('健康'), pri: 2, when: 'ongoing', if: c => c.age >= 40, t: T('用好公費健檢'),
      d: T('國健署成人預防保健 40–64 歲每 3 年一次、65 歲以上每年一次，另外依年齡做公費癌症篩檢。') },
    { id: 'p_checkup_young', g: T('健康'), pri: 3, when: 'ongoing', if: c => c.age < 40, t: T('定期看一次三高數字'),
      d: T('用公司或勞工健檢掌握血壓、血糖、血脂，有異常早點處理。') },
    { id: 'p_exercise', g: T('健康'), pri: 2, when: 'ongoing', if: c => true, t: T('建立運動和肌力習慣'),
      d: c => T('每週累積 150 分鐘中等強度運動，加上每週 2 次肌力訓練') +
        (c.age >= 40 ? T('；40 歲後肌肉量會逐年流失，現在練最划算。') : T('。')) },
    { id: 'p_chronic', g: T('健康'), pri: 1, when: 'ongoing', if: c => c.hp === 2, t: T('把病情控制在穩定範圍'),
      d: T('固定回診、按時服藥，追蹤醫師給的目標數字；退休和預備金都多留一筆醫療費。') },
    // ---- 單身 ----
    { id: 'p_contact', g: T('婚姻'), pri: 2, when: 'now', if: c => c.mar === 0, t: T('指定緊急聯絡人'),
      d: T('在公司、醫院和手機裡設好緊急聯絡人，並讓這個人知道你的保單、帳戶大致放在哪裡。') },
    { id: 'p_guardian', g: T('婚姻'), pri: 2, when: 'mid', if: c => c.single && c.age >= 40, t: T('安排意定監護和預立醫療決定'),
      d: T('意定監護可以事先指定萬一你失去判斷能力時由誰幫你處理事務（要經公證）；預立醫療決定則先寫下你要或不要的醫療處置（要先做預立醫療照護諮商）。') },
    { id: 'p_will', g: T('婚姻'), pri: 3, when: 'mid', if: c => c.single && c.age >= 40, t: T('寫一份遺囑'),
      d: T('單身無子女時，財產會依法由父母、兄弟姊妹等順位繼承；想留給特定的人或公益，要用遺囑寫清楚，並留意法定繼承人的特留分。') },
    { id: 'p_social', g: T('婚姻'), pri: 2, when: 'ongoing', if: c => c.mar === 0, t: T('經營幾段長期的關係'),
      d: T('朋友、社團、社區或志工，都是老年時互相照應的網絡；平常就有來往，需要時才找得到人。') },
    { id: 'p_partner', g: T('婚姻'), pri: 3, when: 'ongoing', if: c => c.mar === 0 && c.age < 55, t: T('要不要找伴，自己決定'),
      d: T('想找的話，就把它當成值得花時間的事；不打算的話，就把上面的照顧安排做完整。兩條路都能過得好。') },
    { id: 'p_kid_time', g: T('子女'), pri: 3, when: 'now', if: c => c.kid === 0 && c.age >= 33 && c.age <= 44, t: T('如果還想要孩子，先問醫師時間表'),
      d: T('生育力會隨年齡下降，可以到生殖醫學門診了解你（和伴侶）的選項，再決定時間。') },
    // ---- 已婚與子女 ----
    { id: 'p_couple_money', g: T('婚姻'), pri: 2, when: 'now', if: c => c.mar === 1, t: T('夫妻一起對帳'),
      d: T('每年一起看一次收支、保單和退休目標；講清楚哪些錢共用、哪些各自管。') },
    { id: 'p_couple_cover', g: T('婚姻'), pri: 2, when: 'mid', if: c => c.mar === 1, t: T('雙方都要有保障'),
      d: T('不只主要收入者，另一方的醫療和失能保障也要補齊；想好萬一一方先走，另一方的住處和生活怎麼辦。') },
    { id: 'p_edu', g: T('子女'), pri: 2, when: 'ongoing', if: c => c.kid === 1 && c.age < 58, t: T('教育金和退休金分開存'),
      d: T('退休金借不到錢，教育費還有助學貸款和孩子打工可以補，順序上先顧好自己的退休。') },
    { id: 'p_kid_guard', g: T('子女'), pri: 3, when: 'mid', if: c => c.kid === 1 && c.age < 55, t: T('先想好孩子的照顧人'),
      d: T('孩子未成年時，可以用遺囑指定監護人，並和家人先談好萬一你不在了由誰照顧。') },
    // ---- 父母與手足 ----
    { id: 'p_parents', g: T('手足'), pri: 2, when: 'now', if: c => c.age >= 35 && c.age < 62, t: T('和父母聊照顧與財產'),
      d: T('趁父母還健康時，問清楚他們的保險、存款、負債和想要的照顧方式；需要時可打 1966 長照專線申請評估。') },
    { id: 'p_only_care', g: T('手足'), pri: 2, when: 'mid', if: c => c.sib === 0 && c.age < 62, t: T('為照顧父母先準備'),
      d: T('預留一筆照顧預備金，了解公司的家庭照顧假和彈性工時，避免突然要離職照顧。') },
    { id: 'p_sib_split', g: T('手足'), pri: 2, when: 'mid', if: c => c.sib >= 1 && c.age >= 30, t: T('和手足先談好分工'),
      d: T('誰負責陪診、誰出錢、費用怎麼分，可以寫下來，每年檢視一次。') },
    // ---- 遺產 ----
    { id: 'p_inh_house', g: T('遺產'), pri: 2, when: 'mid', if: c => c.inh === 1, t: T('把繼承的房子當備案，不當確定'),
      d: c => T('先和家人談好未來誰住、要不要賣，了解屋況和稅費') +
        (c.sib >= 1 ? T('；如果打算退休搬回去住，先確認其他繼承人同不同意、要不要付租金或補償。共有房地依法可由多數共有人決定處分，提早談比事後吵好。') : T('。')) },
    { id: 'p_inh_cash', g: T('遺產'), pri: 3, when: 'ongoing', if: c => c.inh === 2, t: T('退休計畫先不算遺產'),
      d: T('有拿到再當作加速器；也提醒父母留好自己的醫療和照護費。') },
    { id: 'p_inh_debt', g: T('遺產'), pri: 2, when: 'now', if: c => c.inh === 3, t: T('先摸清父母的負債'),
      d: T('在父母同意下了解借款和保證人狀況；繼承時可向國稅局申請遺產參考清單、向聯徵中心查負債，要拋棄繼承須在知道可繼承後 3 個月內向法院申請。') },
    // ---- 居住與職涯 ----
    { id: 'p_rent_old', g: T('居住'), pri: 3, when: 'mid', if: c => c.age >= 40, t: T('打算一直租屋的話，把房租算進退休'),
      d: T('高齡租屋可能被房東拒絕，可以提早了解社會住宅、包租代管等方案，並留一筆搬家和押金的錢。') },
    { id: 'p_skill', g: T('職涯'), pri: 2, when: 'ongoing', if: c => c.age < 55, t: T('讓自己一直有人要'),
      d: c => c.age < 40
        ? T('把時間投資在專業和證照上，維持業界人脈，每兩三年檢視一次自己的市場行情。')
        : T('每年學一項和工作相關的新技能、維持人脈；也可以慢慢經營副業或顧問類的第二收入，降低只靠一份薪水的風險。') }
  ];

  const WHEN = { now: T('這一年'), mid: T('3–5 年內'), ongoing: T('持續做') };

  function headline(c) {
    if (c.age >= 55) return T('你現在的重點，是讓退休後的現金流穩定，並把醫療和照護的安排先說清楚。');
    if (c.kid) return T('你的重點是保護家人：先讓保障到位，再分配教育金和退休金。');
    if (c.mar) return T('兩個人分擔風險是你的優勢；把錢和保障一起規劃，會比各自努力更有效。');
    if (c.age >= 40) return T('你的優勢是自由度和收入高峰；接下來最值得做的，是替「萬一自己生病或變老」先安排好人和錢。');
    return T('你的優勢是時間和彈性；現在打好存錢和健康的底，未來不管要不要成家都有選擇。');
  }

  function pickText(r, c) { return { id: r.id, g: r.g, t: r.t, d: typeof r.d === 'function' ? r.d(c) : r.d, pri: r.pri, when: r.when }; }

  function analyze(p) {
    const c = ctx(p || {});
    const strengths = STRENGTHS.filter(r => r.if(c)).map(r => pickText(r, c));
    const watch = WATCH.filter(r => r.if(c)).map(r => pickText(r, c));
    const plan = PLAN.filter(r => r.if(c)).map(r => pickText(r, c))
      .sort((a, b) => a.pri - b.pri || ['now', 'mid', 'ongoing'].indexOf(a.when) - ['now', 'mid', 'ongoing'].indexOf(b.when));
    // 財務風險放前面（最需要先處理）
    watch.sort((a, b) => (Z(a.g) === '財務' ? 0 : 1) - (Z(b.g) === '財務' ? 0 : 1));
    return {
      headline: headline(c),
      band: c.band.t,
      nums: {
        efMonths: r1(c.efMonths),
        incYears: r1(c.incYears),
        target: r1(c.target),
        retireNeed: Math.round(c.retireNeed),
        lifeYears: c.lifeYears
      },
      strengths, watch, plan
    };
  }

  function topPlan(p, n) { return analyze(p).plan.slice(0, n || 3); }

  function profileLine(p) {
    const c = ctx(p || {});
    return [c.band.t, c.mar ? T('已婚') : T('單身'), c.kid ? T('有子女') : T('沒有子女'),
      c.sib ? (c.sib === 1 ? T('1 位手足') : T('2 位以上手足')) : T('獨生'),
      [T('健康良好'), T('健康普通'), T('有慢性病')][c.hp] || ''].filter(Boolean).join(T('・'));
  }

  // 產生 HTML；limit: 優勢／風險各顯示幾項、規劃顯示幾項，其餘收在「看全部」
  function render(p, opt) {
    const o = Object.assign({ limit: 4, planLimit: 7 }, opt || {});
    const a = analyze(p);
    const box = (cls, x) => `<div class="${cls}"><b>${x.t}</b>${x.d}</div>`;
    const more = (arr, n, cls) => arr.length > n
      ? T`<details><summary class="mut">看其他 ${arr.length - n} 項</summary><div class="two">${arr.slice(n).map(x => box(cls, x)).join('')}</div></details>` : '';
    const planList = (items) => ['now', 'mid', 'ongoing'].map(w => {
      const xs = items.filter(x => x.when === w);
      return xs.length ? `<p style="margin:12px 0 4px"><b>${WHEN[w]}</b></p><ul>${xs.map(x => T`<li><b>${x.t}</b>（${x.g}）：${x.d}</li>`).join('')}</ul>` : '';
    }).join('');
    const shown = a.plan.slice(0, o.planLimit), rest = a.plan.slice(o.planLimit);
    return T`<div class="card adv">
 <p class="mut">你的起點：${profileLine(p)}</p>
 <h2>當前建議方向</h2>
 <div class="ctx"><b>一句話</b><br>${a.headline}</div>
 <div class="dl">
  <span>${a.nums.incYears < 0 ? T('目前負債中') : a.nums.efMonths > 24 ? T('資產超過 24 個月生活費') : T`預備金約 ${a.nums.efMonths} 個月`}</span>
  ${a.nums.incYears < 0 ? '' : T`<span>資產約年收入 ${a.nums.incYears} 倍（參考 ${a.nums.target} 倍）</span>`}
  <span>退休目標粗估 ${fmt(a.nums.retireNeed)}</span>
 </div>
</div>
<div class="card"><h2>你的優勢</h2><div class="two">${a.strengths.slice(0, o.limit).map(x => box('pro', x)).join('')}</div>${more(a.strengths, o.limit, 'pro')}</div>
<div class="card"><h2>要留意的風險</h2><div class="two">${a.watch.slice(0, o.limit).map(x => box('con', x)).join('')}</div>${more(a.watch, o.limit, 'con')}</div>
<div class="card"><h2>現在可以規劃的事</h2>${planList(shown)}
 ${rest.length ? T`<details><summary class="mut">看其他 ${rest.length} 項</summary>${planList(rest)}</details>` : ''}
 <p class="mut" style="margin-top:10px">這是依起點資料的一般性方向，數字為粗估，不是個人化的理財、保險或法律建議。</p>
</div>`;
  }

  const api = { analyze, render, topPlan, profileLine, rules: { STRENGTHS, WATCH, PLAN }, WHEN };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AdviceNow = api;
})(typeof window !== 'undefined' ? window : this);
