# 《念力爆發％》手感原型 v1

離線可玩的 3D 念力動作手感原型（Three.js r170 + Jolt Physics WASM，透過本機 `vendor/` 與 import map 載入，不需外部網路或額外建置）。

## 啟動方式

```bash
cd ~/workspace/projects/psychic-burst/prototype
python3 -m http.server 8000
```

在瀏覽器開啟 `http://localhost:8000/index.html` 即可遊玩。
若要在桌機瀏覽器測試手機觸控 UI，請開啟 `http://localhost:8000/index.html?touch=1`。

## 操作說明

### 桌機
- **移動**：`W / A / S / D`（或方向鍵）
- **瞄準轉向**：點擊遊戲畫面進入滑鼠鎖定（`ESC` 釋放），或按住**滑鼠右鍵拖曳**旋轉鏡頭
- **念力抓取**：**按住滑鼠左鍵**或**按住 `E`**，自動抓起準星方向／身邊最近的物件或敵人並懸浮於身前
- **念力投擲**：**放開滑鼠左鍵**或**放開 `E`**，朝準星方向甩出
- **閃避衝刺**：`Shift`（短距離衝刺 + 短暫無敵幀）
- **重新開始**：`R` 或點擊 HUD／結算畫面的重開按鈕
- **畫質 / 全螢幕**：右上角按鈕切換畫質（高：DPR 上限 2.5／中：DPR 上限 1.5）與全螢幕

### 手機／觸控裝置（自動偵測或 `?touch=1` 強制顯示）
- **左側虛擬搖桿**：移動
- **右半螢幕拖曳**：轉向瞄準
- **右下按鈕（≥64px、避開邊緣與安全區）**：`抓取`、`投擲`、`閃避`
- 直向螢幕會顯示橫向遊玩提示（可點擊繼續）

## Jolt 物理路線設計

- **動態物件與防穿牆**：場上 26 個可抓物件（交通錐、木箱、油桶、腳踏車、垃圾桶、招牌板、輪胎、長椅、販賣機，質量 8kg–120kg）皆建立為 Jolt Dynamic RigidBody，啟用 `EMotionQuality_LinearCast`（CCD 連續碰撞偵測）與線速度上限（42 m/s），街道左右建築面、兩端路障、地面與高空皆配置厚靜態 Box 碰撞體，外加邊界安全回拉保護。
- **念力抓取（彈簧阻尼力）**：於 `js/physics.js` 的 `applySpringHold` 計算 `F = k * (target - pos) - c * vel + m * g` 重力補償與微幅懸浮晃動角速度；剛性係數依質量開次方縮放，重的物件（如 115–120kg 販賣機）拉起較慢、轉向延遲與晃動較明顯，輕物件（8–18kg）靈活迅速；100% 爆發期間提高剛性與最大推力。
- **投擲衝量與碰撞傷害**：放開抓取時以 `AddImpulse(aimDir * speed * mass)` 施加投擲衝量；拋出後與敵人碰撞時依速度與質量（`speed * mass^0.55`）計算傷害與擊飛向量，並觸發定格幀（hit-stop）、火花與情緒值上升。
- **敵人物理方式**：敵人平時以角色控制器方式追擊與執行預警攻擊（近戰 0.62s／遠程 0.72s 舉手＋驚嘆號預警）；被物件砸中或被玩家念力抓起甩出時切換為受擊擊飛／拋射物理狀態（受重力、牆壁反彈撞擊傷害、以及敵人撞敵人的保齡球連鎖擊倒）。

## 自動化測試介面（測試後門 `window.__game`）

僅供開發與自動化驗證使用，掛載於 `window.__game`：
- `ready`（boolean）：場景與 Jolt 初始化是否完成
- `playerPos()`：回傳 `{ x, y, z }`
- `emotion()` / `setEmotion(v)`：讀取或設定情緒值（0–100，設為 100 會直接觸發 8 秒爆發）
- `burstActive()`：是否處於 100% 爆發狀態
- `wave()` / `enemiesAlive()` / `score()` / `playerHp()`
- `grabNearest()` / `heldObject()` / `throwHeld()`：走實際抓取／投擲邏輯
- `spawnWave(n)` / `nextWave()`
- `damagePlayer(v)` / `restart()`
- `fps` / `objectPositions()` / `touchVisible` / `quality` / `setQuality(q)`

## 自檢結果

### 已驗證
1. **JS 語法檢查**：`node --check` 通過所有模組（`js/main.js`, `js/physics.js`, `js/street.js`, `js/textures.js`, `js/characters.js`, `js/vfx.js`, `js/audio.js`）。
2. **Jolt WASM 執行期 API 驗證（Node）**：實測 `initJolt()`、靜態碰撞體、Dynamic + `EMotionQuality_LinearCast`、質量覆寫、`AddForce`、`AddImpulse`、`SetAngularVelocity`、`Step`、`GetPosition`、`GetRotation`、`GetLinearVelocity`、`SetPositionAndRotation` 皆無錯誤（並於測試中即時修正原誤用 `BodyInterface.GetCenterOfMassPosition` 的問題）。
3. **本機 HTTP 服務**：`python3 -m http.server` 啟動後，`index.html`、`css/style.css`、所有 `js/*.js`、`vendor/three.module.js`、`vendor/jolt-physics.wasm-compat.js` 均回應 HTTP `200`。

### 未驗證
- **Headless 瀏覽器實機渲染與 console 檢查**：本環境未安裝 Chromium / Playwright / Puppeteer，因此尚未在真實瀏覽器環境下驗證 WebGL 畫面渲染、WebGL shadow map 表現、觸控手勢與瀏覽器 console 零報錯。

### 已知限制／待改進項目
- 敵人目前未綁定獨立 Jolt 膠囊剛體，而是採輕量運動學＋拋射/反彈物理模擬與 Jolt 道具進行距離碰撞判定，較大體積長條物件（如長椅）的斜角碰撞精度不如完整 Jolt ContactListener。
- 物件破壞目前表現為高速撞擊火花、音效與情緒值累積，尚未實作箱子/販賣機碎裂成多塊殘骸。
- 音效為 Web Audio 程序合成，未含背景音樂（依規格不自動播放）。

## 修正紀錄

### 修正批 1（場景光影材質與去 debug 化）
- **黃昏街道光影與材質升級**（`js/main.js`, `js/street.js`, `js/textures.js`）：
  - 提高 `ACESFilmicToneMapping` 曝光至 `1.38`，加入程序生成的黃昏環境貼圖（PMREM）提供店面玻璃、金屬與路面反光；提高半球光、夕陽主光、冷色補光與後方地面反彈光，並調淡霧氣色與密度。
  - 強化柏油路面程序貼圖（提高基礎明度、礫石噪點、輪胎磨痕粗糙度變化與 `bumpMap`）與黃白標線對比；強化人行道磚紋倒角、灰縫、凹凸貼圖並新增路緣黃色導盲磚。
  - 建築立面新增 3D 層間挑簷、女兒牆與排水管立體細節；店面玻璃重繪室內貨架/吊燈景深與斜向反光條紋；天空改為四段漸層＋夕陽雲帶，遠景天際線分近遠兩層並加入微亮窗點。
- **去除 debug 線框與優化念力特效**（`js/physics.js`, `js/vfx.js`, `js/characters.js`, `js/main.js`）：
  - 移除可抓物件的 `wireframe: true` 球體，改為自訂 Fresnel 邊緣發光 shader 光暈＋細旋轉光環＋上升念力粒子；角色光氣改為上下漸隱＋Fresnel 火焰光氣。
  - 爆發衝擊波環由粗實心圓環改為細亮加法混合衝擊波環（多層細環）搭配 2D 速度線與柔化曲線念力絲。
- **角色與敵人提亮與輪廓強化**（`js/characters.js`）：
  - 提高主角制服（靛藍校服）、白領/袖口、膚色、頭髮光澤、鞋底與敵人配色明度，補上微弱自發光打底避免背光變黑塊，並新增頸部、繞領、腰線、背後校服/敵人標記與耳朵細節。
- **手機版 HUD 精簡不遮擋**（`css/style.css`）：
  - 於窄螢幕／橫向矮螢幕／`touch-visible` 模式下縮小左上 HP 區塊、波次／統計晶片與目標列寬度與字級，並微調中央橫幅位置避免與左上資訊重疊，同時維持右下動作按鈕大而清楚且保留安全距。
- **Inline Favicon**（`index.html`）：
  - 新增 inline SVG data URI favicon，避免瀏覽器請求 `/favicon.ico` 出現 404。

## Ganganji headless 驗證紀錄（2027-01-01，Chromium+SwiftShader）
- 載入 ready、console 無錯誤（修正批後 favicon 404 已消失）；初始 wave1 敵人3、物件26、情緒0%、HP100。
- WASD 移動、grabNearest 抓交通錐(8kg)、throwHeld 投擲、連續抓投後情緒 0→25%、分數上升；等待敵人進攻情緒續漲。
- setEmotion(100) 觸發爆發 burstActive=true，爆發中分數上升；damagePlayer 後 HP0 結算，restart 回 HP100/wave1/敵人3/情緒0。
- nextWave→wave2 敵人5，spawnWave(3)→wave3 敵人7。物件26個全在街道範圍內（outOfBounds=0）。
- 手機 844×390 ?touch=1：觸控層顯示、搖桿拖曳移動、抓取成功；截圖 shots/01~05。
- FPS：SwiftShader 軟體渲染約20–60，不代表真機。真機手感/FPS/好不好玩未驗證。
