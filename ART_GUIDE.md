# 人生路口 美術規範（ART_GUIDE）

給接手美術維護的人和 AI 工具（例如 Antigravity）看的規範。開始改任何圖之前先讀完這份。
遊戲宗旨和數值規則在 [DESIGN_GUIDE.md](DESIGN_GUIDE.md)。

> 遊戲方向（Wesley）：「勸人向善，警惕世人，數據可查，加點樂趣」
> 美術的任務是讓畫面柔和、溫暖、讓人願意看完風險提醒，而不是嚇人。

依據：main v0.93 的實際檔案（`img/`、`img/sm/`、`dev/manifest.md`、`index.html` 的樣式和圖示），以及 2026-12-21 的美術風格審核。

---

## 1. 分工與流程（一定要遵守）

| 項目 | 規則 |
|---|---|
| **美術這邊可以改** | `img/` 和 `img/sm/` 的圖檔、`dev/manifest.md`、`dev/icons/`（新圖示草稿，見第 4 節）、這份 `ART_GUIDE.md` |
| **美術這邊不要改** | `index.html`、所有 `.js`、數值、文字內容。圖示和「哪張圖用在哪個選項」的對應都寫在 `index.html` 裡，由 Claude 那邊改 |
| **分支** | 一律開工作分支，不直接推 `main`。開工前先拉最新 `main` |
| **合併** | 只有 Wesley 說「合併上線」才合併進 `main`。合併前再拉一次最新 `main`，有衝突先解決 |
| **版本號** | 版本照 v0.93、v0.94… 往上加，**由合併的人改**（頁尾 `人生路口 v0.xx · 作者 Wesley`）。分支裡不要自己改版號，免得兩邊撞號 |
| **頁尾聲明** | 頁尾的版權、僅供娛樂、不收集個人資料、數據來自政府網站這幾行**一字不能動** |
| **原始九宮格** | Gemini 產出的原始九宮格大圖**不進 repo**，只放切好的 webp |

### 1.1 協作注意事項（開工前一定要知道）

**圖示和插圖對應都寫在 `index.html` 裡**

- 67 個自繪粉彩圖示寫在 `index.html` 的 `PIC` 物件裡，**不是獨立的 SVG 檔**
- 「哪張插圖用在哪個選項或畫面」也寫在 `index.html`：`SIMG`（路口情境大圖）、`EIMG`（隨機事件）、`OIMG`（選項，由上往下比對文字）、`NEWIMG`（新圖預留位）
- 所以美術這邊**不改 `index.html`**：
  - 新圖示或改圖示：存成 `dev/icons/名稱.svg`（格式見第 4 節），由 Claude 這邊搬進 `PIC`
  - 新插圖：放進 `img/` 和 `img/sm/`、登記 `dev/manifest.md`，並寫清楚要用在哪個選項；對應由 Claude 這邊加進 `index.html`
  - 同檔名覆蓋現有插圖：不用改程式，遊戲直接換上新圖

**平衡模擬腳本不在 repo**

- 腳本放在 Claude 專案的共享資料夾 `lifepaths-balance/`，**Antigravity 和其他工具讀不到**
- 任何改到分數、扣分、機率、金額的修改，**交給 Claude 這邊做**，改前改後各跑一次模擬
- 若不得已在其他工具改了數值，分支說明裡要寫明「**尚未跑平衡模擬**」，合併前由 Claude 這邊補跑

**中英文（v0.94 起）**

- **文字寫在程式裡（中文），英文在 `i18n-en.js`**：畫面上的中文都包在 `T('中文')` 或 `` T`中文${x}` `` 裡；`i18n-en.js` 用中文原文當 key、英文當 value，模板的 `${…}` 依序寫成 `{0}`、`{1}`…
- **新增或修改畫面上的文字，一定要同時在 `i18n-en.js` 加上（或改好）英文**。中文一改，key 就變了，舊的英文會失效，英文版會直接顯示中文。新文字要記得包 `T()`，沒包的英文版永遠是中文
- 英文裡的特殊寫法：`{0|w}` 把「萬元」換成 NT$ 金額（例如 300 萬 → NT$3M）、`{0|z}` 把「幾折」換成百分比、`{0|l}` 把開頭字母改小寫（接在句中用）
- **檢查漏翻**：網址加 `?lang=en` 打開遊戲玩一輪，瀏覽器 console 輸入 `[...T.miss]` 會列出還沒有英文的中文。Claude 這邊另有掃描全部 `T()` 和重建字典的腳本，放在共享資料夾 `lifepaths-i18n/`
- **判斷邏輯一律比中文**：正規式、`==`、用文字當 key 的物件（例如 `OIMG`、`OIC`、`MIS`、`HZN`、結局故事的 `LINE`／`OPEN`／`AGED`）都寫中文；英文模式下拿到的是英文字串，要先用 `Z()` 換回中文再比，例如 `/買房/.test(Z(o.t))`。新寫的判斷碰到畫面文字，記得加 `Z()`
- **選項名稱、路口名稱的英文不能重複**：`Z()` 靠英文反查中文，兩個不同的中文翻成同一句英文，判斷就會錯（例如願景的「結婚生小孩」和選項的「結婚並生小孩」要用不同英文）
- 語言決定順序：網址 `?lang=en`／`?lang=zh` → 上次的選擇（localStorage `lrk-lang`）→ 瀏覽器語言（不是中文就預設英文）。頁首「EN／中」按鈕切換，切換會重新載入頁面，遊戲中途會先確認
- 頁面上寫死在 HTML 的中文（網頁標題、頁首、怎麼玩、頁尾兩行聲明）在主程式開頭的英文區塊換掉；改頁尾或說明文字時，中英兩份一起改。英文頁尾要保留同樣的版權、僅供娛樂和不收集個人資料聲明
- 英文版金額先維持新台幣（NT$），輸入欄位仍以「萬」為單位，標示為「in NT$10,000」。台灣制度的英文說明、約略美元、資料來源英文機關名和英文分享圖是 v0.95 的範圍
- 平衡模擬要用中文模式跑：共享資料夾 `lifepaths-balance/load.js` 已改成網址帶 `?lang=zh`（jsdom 的瀏覽器語言是英文，不指定會跑成英文版）；中英分數應該完全一樣，`v094/cmp2.js` 可以逐局比對
- 結局分享圖（v0.95 起）有中英兩版，都由 `index.html` 的 `mkCard()` 畫，版面相同；英文字比較長，程式會自動縮字。美術這邊如果要換分享圖的配色或結局插圖，交付時說明一下，由 Claude 這邊兩種語言各產一張檢查
- 對美術這邊的影響：插圖和圖示**不能有任何文字**（本來就是），中英文版共用；`i18n-en.js` 和 `index.html` 一樣**美術這邊不改**。交付說明裡如果有要顯示在畫面上的新文字（例如新選項名稱），**中英文都附上**，由 Claude 這邊加進程式和字典

**其他**

- `index.html` 約 1,700 行、單一檔案，兩邊同時改一定衝突；同一時間只讓一個分支動它。`i18n-en.js` 也一樣
- 圖片清單在 `dev/manifest.md`，不在 `img/` 底下
- Gemini 原始九宮格不進 repo；Claude 這邊的共享資料夾 `img-src/` 有第 1 到 8 張原圖，需要參考圖時跟 Wesley 或 Claude 這邊拿

這一節和 [DESIGN_GUIDE.md 第 4 節](DESIGN_GUIDE.md#4-協作注意事項claude-和-antigravity-等工具共用)內容相同，之後遇到新的注意事項兩份一起補。

---

## 2. 插圖規格

### 2.1 風格

全部 96 張插圖是同一套：**柔和霧面黏土 3D**，像手捏的軟陶小物。新圖要接得上這套，不要畫成扁平向量或寫實。

| 項目 | 規則 |
|---|---|
| 質感 | 柔和霧面立體，圓潤厚實、沒有尖角；輕微漸層陰影，**光從左上來** |
| 輪廓 | **不描邊**。必要時只用同色系稍深一點的邊，不用黑線或深棕線 |
| 底色 | 產圖時用奶油底 **#FFF8EE**（切圖時會去背成透明） |
| 背景色塊 | 淡色、**不規則**的柔和色塊，不要正圓盤；邊緣不能有灰白邊（v0.97 起） |
| 構圖 | 主物件置中、佔格子約 70%；底下一塊淡色地面陰影 |
| 場景 | 房子、街景、食物畫**台灣**的樣子（老公寓、鐵窗、三合院、夜市攤、機車），不要歐洲童話小屋（v0.98 起） |
| 人物 | 圓潤簡化，不畫五官或只畫兩個小點眼睛；長輩要看得出白髮或拐杖 |
| 情緒 | 平靜、友善、帶希望 |
| 分辨度 | 同一個路口裡每個選項的圖要一眼分得出來；意思相近的（例如穩健投資和借錢投資）要特別畫出差別 |

### 2.2 色票

| 用途 | 顏色 |
|---|---|
| 奶油底 | `#FFF8EE` |
| 蜜桃 | `#F6C485` |
| 奶油黃 | `#FDDA8B` |
| 鼠尾草綠 | `#B2C9AB` |
| 灰藍綠 | `#9FC4C6` |
| 淡薰衣草 | 淡紫，低飽和 |
| 木頭 | 淺暖棕 |

**不要用：** 深藏青（海軍藍）、黑、正紅、螢光色。金幣、太陽、獎盃要偏**奶油黃**，不要亮金（舊圖裡金黃色系偏鮮豔，新圖不要再跟進）。

### 2.3 柔和、不具攻擊性

風險只用溫和比喻表達：**雨傘、小雲、轉彎路標、OK 繃、小盾牌**、雨後發芽。

**禁畫：** 驚嘆號、火焰、警笛、警報、骷髏、武器、哭臉、香菸、血、任何文字或數字。

結局 D 也要是鼓勵的意象（目前是雨中小傘下的新芽），符合「努力堅持是有效果的」。

### 2.4 檔案規格

| 項目 | 規則 |
|---|---|
| 格式 | `webp`，背景透明（奶油底去背，邊緣柔和），畫面裡的淡色圓盤和地面陰影保留 |
| 尺寸 | 每張兩個尺寸：`img/名稱.webp` **256×256**（四邊約留 7px），`img/sm/名稱.webp` **112×112**（約留 3px） |
| 檔名 | 英文小寫、用 `-` 連接，加前綴分類（見下表） |
| 登記 | 每張新圖都要登記在 [`dev/manifest.md`](dev/manifest.md)：檔名、來自哪張九宮格第幾格、用在哪裡 |
| 不重複 | 同一個路口畫面裡，選項圖不重複用同一張，也不和上方情境大圖重複 |

| 前綴 | 用途 | 例子 |
|---|---|---|
| `stage-` | 路口上方的情境大圖 | `stage-career`、`stage-elder` |
| `stat-` | 數值與評分 | `stat-finance`、`stat-resilience` |
| `opt-` | 選項卡 | `opt-rent`、`opt-invest-leverage` |
| `care-` | 健康與長照 | `care-doctor`、`care-facility` |
| `event-` | 隨機事件情境圖 | `event-scam`、`event-grief` |
| `ui-` | 介面與提醒 | `ui-sources`、`ui-restart` |
| `ending-` | 結局 | `ending-s` 到 `ending-d`（640×640）、`ending-retired-life` |
| `reward-` | 結局獎勵圖（640×640，沒有 `sm`） | `reward-wealth`、`reward-health`、`reward-family`、`reward-joy` |

插圖在畫面上的樣子：情境大卡裡放在奶油色圓盤上（深色模式圓盤也維持奶油色），選項卡放在淡色圓角方塊裡。所以圖本身在奶油底上好看就好，**不用另做深色版**。

---

## 3. 產圖流程（Gemini 九宮格）

1. 在 Gemini **先上傳一張參考圖**：一張現有的九宮格原圖（Wesley 手上有），或幾張 `img/` 裡風格相近的圖。
2. 貼上「共用風格」，後面接「九格內容」，九格內容照下面的模板換成這次要畫的東西。
3. 產好後先跟現有圖並排看：有沒有描邊、顏色有沒有太深、比例是不是一樣。
4. 有描邊或風格跑掉：**上傳參考圖，並加上「不要描邊」那一句**再產一次（第 7 張九宮格第一次出來有描邊，就是這樣修好的）。
5. 只壞一格：用「單張重畫」那段，不用整張重產。
6. 切圖、去背、轉 webp（第 3.4 節的腳本），登記 `dev/manifest.md`，推工作分支。

### 3.1 共用風格（每次都貼）

```text
A 3x3 grid of 9 separate illustrations on one square 1:1 image, 2048x2048. Each illustration sits centered in its own equal square cell with generous even spacing. No grid lines, no borders, no text, no letters, no numbers anywhere. Style: soft matte 3D clay-like illustration, like small handmade polymer clay objects, rounded chunky shapes, no sharp corners, subtle soft gradient shading, gentle light from the top-left, a soft pale ground shadow under each object, one soft irregular pastel blob behind it, never a perfect circle, no gray or white rim. No outlines, at most a slightly darker edge of the same color. Pastel low-saturation palette: peach (#F6C485), butter yellow (#FDDA8B), sage green (#B2C9AB), dusty teal blue (#9FC4C6), light lavender and warm light wood brown. Coins and suns are soft butter yellow, never shiny gold. Never use navy, black, pure red or neon colors. Plain warm cream background (#FFF8EE). Each subject fills about 70% of its cell, with the same scale and visual weight in every cell. People are simple rounded figures with no facial features or only two tiny dot eyes; older people have white hair. Calm, friendly, hopeful mood. Show risk only with gentle metaphors such as an umbrella, a small cloud, a bandage or a curved road sign. No exclamation marks, fire, sirens, weapons, skulls, crying faces or cigarettes. If a reference image is attached, match its art style exactly.
```

### 3.2 九格內容（換成這次的內容）

```text
Cells from top-left, row by row: 1) [第 1 格：主物件＋一兩個小配件＋它代表的意思]; 2) [第 2 格]; 3) [第 3 格]; 4) [第 4 格]; 5) [第 5 格]; 6) [第 6 格]; 7) [第 7 格]; 8) [第 8 格]; 9) [第 9 格].
```

寫法參考（第 8 張的第 2 格）：`a seesaw with a big stack of coins on one end and a small tied money bag with a curved arrow on the other end, borrowing money to invest`。
每格寫清楚畫什麼東西，最後用幾個字說它代表的意思，Gemini 比較不會亂加東西。

### 3.3 「不要描邊」那句（出現描邊時加在最後）

```text
Absolutely no outlines and no dark contour lines around any object; edges are defined only by soft shading, exactly like the attached reference image.
```

### 3.4 只重畫一格（單張版）

```text
One single illustration centered on a square 1:1 image, 1024x1024, on a plain warm cream background (#FFF8EE). No text, no letters, no numbers. Style: soft matte 3D clay-like illustration, like a small handmade polymer clay object, rounded chunky shapes, subtle soft gradient shading, light from the top-left, a soft pale ground shadow, no outlines. Pastel low-saturation palette of peach, butter yellow, sage green, dusty teal blue, light lavender and warm light wood brown; never navy, black, pure red or neon. The subject fills about 70% of the image. Calm, friendly, hopeful mood. If a reference image is attached, match its art style exactly. Subject: 
```

單張圖切圖時不用分九格，直接去背、裁空白、縮成 256 和 112 兩種即可。

### 3.5 切圖腳本（九宮格 → 18 個 webp）

需要 Python 3 和 Pillow。在 repo 根目錄執行，九個檔名由左上往右、一列一列給：

```bash
python3 slice_grid.py 九宮格.png opt-a opt-b opt-c opt-d opt-e opt-f opt-g opt-h opt-i
```

```python
# slice_grid.py：九宮格切成 img/名.webp（256px）與 img/sm/名.webp（112px）
import sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter
src, names = sys.argv[1], sys.argv[2:]
assert len(names) == 9, '要給 9 個檔名'
sheet = Image.open(src).convert('RGB')
W, H = sheet.size
for i, name in enumerate(names):
    r, c = divmod(i, 3)
    cell = sheet.crop((c*W//3, r*H//3, (c+1)*W//3, (r+1)*H//3))
    bg = cell.getpixel((3, 3))                                  # 奶油底色
    diff = ImageChops.difference(cell, Image.new('RGB', cell.size, bg)).convert('L')
    m = diff.point(lambda v: 255 if v <= 6 else 0)              # 接近底色的像素
    w, h = m.size
    for x in range(0, w, 8):                                    # 只去掉跟外框相連的底色，
        for y in (0, h-1):                                      # 畫面裡的淡色圓盤和地面保留
            if m.getpixel((x, y)) == 255: ImageDraw.floodfill(m, (x, y), 128)
    for y in range(0, h, 8):
        for x in (0, w-1):
            if m.getpixel((x, y)) == 255: ImageDraw.floodfill(m, (x, y), 128)
    alpha = m.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.GaussianBlur(1.2))  # 邊緣柔和
    cell = cell.convert('RGBA'); cell.putalpha(alpha)
    cell = cell.crop(alpha.point(lambda v: 255 if v > 8 else 0).getbbox())   # 裁掉空白
    for size, folder, pad in ((256, 'img', 7), (112, 'img/sm', 3)):
        t = cell.copy(); t.thumbnail((size-pad*2,)*2, Image.LANCZOS)
        out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        out.paste(t, ((size-t.width)//2, (size-t.height)//2), t)
        out.save(f'{folder}/{name}.webp', 'WEBP', quality=88, method=6)
    print('ok', name)
```

這段已用第 8 張九宮格試過，切出來的 `ending-s`、`opt-invest-leverage` 和 repo 裡現有的大小、位置一致。腳本本身不用放進 repo。
切完請在深色底上看一眼邊緣，若底色和圖太接近被吃掉一塊，把 `v <= 6` 調小再切。

---

## 4. 圖示規格（自繪粉彩 SVG）

小的介面圖示（按鈕、數值條、小標、沒有插圖的選項）用 **67 個自繪粉彩 SVG**，作者自有。**Lucide 已在 v0.87 全部移除，不要再加回任何圖示庫。**

| 項目 | 規則 |
|---|---|
| 畫布 | `viewBox="1 1 22 22"`（24 格網格內縮 1） |
| 線 | `fill="none"`、`stroke-width="1.8"`、`stroke-linecap="round"`、`stroke-linejoin="round"`；線色不寫死，由頁面給（亮色模式深棕 `#773300`） |
| 淡色底 | 一塊 `class="f"` 的填色形狀放在線條下方，`stroke="none"`，只能從這 5 色挑：`#FFF0B8` 奶油黃、`#D4ECFF` 淡藍、`#FFD9E4` 淡粉、`#FFDCC2` 淡蜜桃、`#D6F2E0` 淡綠 |
| 造型 | 圓角、線條簡單，跟現有圖示同樣的視覺重量；不要細節過多 |

一個圖示的長相（星星）：

```svg
<svg viewBox="1 1 22 22" fill="none" stroke="#773300" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
  <path class="f" fill="#fff0b8" stroke="none" d="M12 3.4l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.6-5 2.6.9-5.6-4-4 5.6-.8z"/>
  <path d="M12 3.4l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.6-5 2.6.9-5.6-4-4 5.6-.8z"/>
</svg>
```

**圖示放在哪裡：** 67 個圖示寫在 `index.html` 的 `PIC` 物件裡（不是獨立檔案）。為了不和程式那邊衝突：

- 新圖示或修改：存成 `dev/icons/名稱.svg`（照上面的格式），名稱沿用現有的英文名（例如 `piggy-bank`），新的用英文小寫加 `-`
- Claude 那邊合併時再把它搬進 `PIC`，並把 `dev/icons/` 的檔案留作原稿

目前 67 個名稱：armchair, baby, ban, book-open, briefcase, building-2, calendar-clock, car, circle-check, circle-help, coffee, compass, dumbbell, eye, flag, flame, git-compare, globe, graduation-cap, hand-coins, hand-heart, heart, heart-handshake, heart-pulse, hourglass, house, info, key, key-round, landmark, map-pin, moon, octagon-alert, palette, phone-off, piggy-bank, pill, plane, receipt, rocket, rotate-ccw, scroll-text, shield, shield-check, signpost, siren, sliders-horizontal, smile, sparkles, sprout, star, stethoscope, sun, sunrise, sunset, target, tree-palm, trending-up, triangle-alert, trophy, truck, tv, user, users, wallet, wine, zap。

---

## 5. 介面

| 項目 | 規則 |
|---|---|
| 設計系統 | Material 3（v0.77 起），主色暖橘 `#BB5400`，表面 `#FFF8F6` |
| 預設亮色 | **永遠預設亮色**，深色只能手動切換。Wesley：「人生應該是光明的」 |
| 深色模式 | 情境大卡用同色系深色漸層（每個路口自己的顏色混深棕），插圖圓盤維持奶油色；選項圖示線色固定深棕，深色模式也看得清楚 |
| 分享圖 | 結算的「存成分享圖」固定產亮色粉彩版（1080×1350），深色模式也一樣 |
| 品牌橘 | 頁首 Logo 的橘色漸層屬於介面層的品牌色，可以比插圖鮮豔，不用改 |
| 選項卡 | 只有一種圖框：淡色圓角方塊。有插圖放插圖，沒插圖放粉彩圖示 |
| 語言切換 | 頁首右上「EN／中」文字按鈕（v0.94）；窄螢幕（420px 以下）標誌縮小，英文標題字縮小並允許換行 |

介面的 CSS 和配色寫在 `index.html`，要調整請提給 Claude 那邊做。

---

## 6. 交付前檢查

- [ ] 不描邊、光從左上、霧面黏土質感，和現有圖並排不突兀
- [ ] 沒有禁用色、沒有禁畫的東西、沒有任何文字
- [ ] 256 和 112 兩個尺寸都有，透明背景，檔名照前綴規則
- [ ] 已登記 `dev/manifest.md`
- [ ] 同一個路口不會出現兩張一樣的圖
- [ ] 沒動到 `index.html`、`.js`（含 `i18n-en.js`）、頁尾和版本號
- [ ] 有新文字要上畫面的話，中英文都寫在交付說明裡
- [ ] 推的是工作分支，訊息裡寫清楚每張新圖要用在哪裡
