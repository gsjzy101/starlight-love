<div align="center">

# 🌌 暗夜星海连麦站 · Starlight Confession Site

**一款专为异地恋 / 情侣打造的暗夜紫色手绘风表白纪念网站**  
双口令端到端加密 · 微信聊天与通话时长深度解析 · 3D 翻页手账统计 · 照片墙 · 拆封签收情书箱 · 跨端实时云同步

[![Live Demo](https://img.shields.io/badge/✨_在线体验站-show.gsjzy.de5.net-ff7eb3?style=for-the-badge)](https://show.gsjzy.de5.net)
[![Demo Password](https://img.shields.io/badge/🔑_体验口令-9999-9b6bff?style=for-the-badge)](https://show.gsjzy.de5.net)
[![React](https://img.shields.io/badge/React-18-61dafb?style=flat-square&logo=react)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6-646cff?style=flat-square&logo=vite)](https://vitejs.dev/)
[![EdgeOne Pages](https://img.shields.io/badge/Deploy-EdgeOne_Pages-0052d9?style=flat-square)](https://edgeone.ai/)

</div>

---

## 🌐 在线体验（展示站）

> **⚠️ 说明**：在线体验链接为脱敏展示站（只保留界面效果与真实脱敏统计，隐藏了私人照片、聊天检索与写消息权限）；**本开源仓库为完整版源码（包含完整照片墙、零延迟聊天检索、云端写信/留言/增删时间轴等全部读写功能）**。

- **在线展示地址**：**https://show.gsjzy.de5.net**
- **体验口令**：**`9999`**

---

## 📸 界面预览（截取自展示站 `show.gsjzy.de5.net`）

| 星夜双口令锁屏 | 星空主页 · 计时器与深夜连麦绘本 |
| :---: | :---: |
| ![星夜双口令锁屏](docs/screenshots/01-lock.webp) | ![星空主页](docs/screenshots/02-home-top.webp) |

| 名字密码故事与小树懒彩蛋 | 3D 翻页星夜手账 · 扉页总览 |
| :---: | :---: |
| ![名字密码故事](docs/screenshots/03-home-story.webp) | ![星夜手账扉页](docs/screenshots/04-stats-cover.webp) |

| 24 小时深夜连麦热力柱状图 | 心动剪贴簿 · 精准情感词统计 |
| :---: | :---: |
| ![24小时深夜热力图](docs/screenshots/05-stats-24h.webp) | ![心动剪贴簿](docs/screenshots/06-stats-sentiment.webp) |

| 字里行间统计 & 撕一张甜话小纸签 | 相遇星轨 · 拍立得时间轴 |
| :---: | :---: |
| ![字里行间统计](docs/screenshots/07-stats-words.webp) | ![相遇星轨](docs/screenshots/08-timeline.webp) |

| 星夜情书箱（火漆拆封 + 已签收）& 留言板 | 手机端微信内完美适配（iOS / Android） |
| :---: | :---: |
| ![星夜情书箱](docs/screenshots/09-mailbox.webp) | <img src="docs/screenshots/10-mobile-home.webp" width="260" alt="手机端适配" /> |

> 🎨 **插画来源说明**：本项目内所有的手绘风背景图与人物插画（`public/images/bg-desktop.webp`、`bg-mobile.webp`、`couple-call.webp`、`sloth-tree.webp`）均由 **ChatGPT** 生成，你也可以直接用 ChatGPT 生成属于你们两个人的专属插画并覆盖替换。

---

## ✨ 核心特性

- **🔐 双口令端到端加密（零明文上云）**
  - 使用 **PBKDF2-SHA256（120,000 次迭代）+ AES-256-GCM** 信封加密，男女双方各自输入自己的 4 位生日口令，均可解密同一份主数据仓，并**自动识别当前登录身份**（不同口令展示不同视角文案与默认署名）。
  - 所有聊天记录、图片、语音均以 `.enc` 密文形式托管，浏览器本地按需解密，无口令无法还原任何内容。
- **📊 微信聊天 & 通话记录全自动深度解析**
  - 支持读取 **[Moect](https://github.com/mofan6/Moect)** 导出的微信聊天记录 `.zip` 及本机 Moect SQLite 解密数据库，自动解压 `<voipmsg>` XML，精准还原**累计连麦时长、通宵连麦次数、单次最长通话、单日最久/最多次数、24 小时陪伴曲线**。
  - 内置语义过滤规则（[scripts/sentiment_rules.json](scripts/sentiment_rules.json)），精准统计说给彼此听的**「爱你 / 想你 / 喜欢你 / 宝宝」**次数，自动过滤“我爱火鸡面”“我想睡觉”“可爱”等非表白语境。
- **📖 3D 立体翻页星夜手账（`星光统计`）**
  - 电脑端双页摊开 3D 翻页、手机端左右轻滑切页，包含 5 大章节：连麦总览、每日波形与 24h 月相热力图、心动词剪贴簿、完整通话时间表（支持筛选与二次点击取消）、字数对比与随机甜话纸签。
- **🖼️ 星海拾光（拍立得照片墙 + 零延迟聊天检索）**
  - 自动汇聚聊天记录中的珍藏图片，支持**网页端直接上传新照片 + 写描述、多选 / 全选 / 批量删除**，以及毫秒级本地全文检索聊天记录与语音播放。
- **💌 星夜信箱 & 星空悄悄话留言板**
  - 情书点开触发 **3D 火漆拆封动效**，拆封后永久记录 **`已签收` 与精确到秒的签收时间**并云端同步；支持自由起可爱署名写信、留言，触发「好想你 / 我爱你」小星星雨。
- **☁️ 免费云端持久化（三后端自动择优）**
  - 边缘函数 `edge-functions/api/*` 自动按优先级检测并接入：**Upstash Redis → 私有 GitHub Gist（强烈推荐，免费且免审核）→ EdgeOne KV**，未配置时自动降级本地浏览器缓存不报错。
- **📱 全端丝滑适配（PC / 平板 / 安卓 / iPhone 微信内置浏览器）**
  - 针对 iOS 微信 WebView 做过专项修复（CSS 背景渲染防误触查看大图、WebCrypto 兼容、GPU 硬件加速防卡顿、防下拉穿透与顶部一键手动同步刷新）。

---

## 🛠️ 使用前必读：你需要准备与修改什么？

**把本项目改造成属于你们两个人的专属网站，只需按顺序完成下面 6 步（带加粗的为必改项）：**

### 第 1 步：准备基础环境

1. **Node.js ≥ 18**（用于前端构建）
2. **Python ≥ 3.10**（用于解析聊天记录与加密打包）
3. **Git**（用于推送到你自己的 GitHub 仓库）
4. **微信聊天记录导出工具 [Moect](https://github.com/mofan6/Moect)**（开源项目地址：`https://github.com/mofan6/Moect`，[点此下载最新版](https://github.com/mofan6/Moect/releases/latest)，用于导出 `.zip` 聊天包与精确通话时长）
5. **（可选）FFmpeg**：若聊天记录里有微信语音消息，需要转码为 `.mp3` 加密播放

克隆仓库并安装依赖：

```bash
git clone https://github.com/gsjzy101/starlight-love.git my-love-site
cd my-love-site

# 安装前端依赖
npm install

# 安装 Python 数据解析与加密依赖
pip install cryptography pillow zstandard
```

---

### 第 2 步：准备你的专属配置文件（🔥 必改）

1. 复制模板文件 [docs/profile_config.example.json](docs/profile_config.example.json) 到**仓库目录之外的安全位置**（例如 `D:\my-love-config\profile_config.json`，**切勿把含真实口令和隐私的明文配置文件提交到 Git 仓库！**）。
2. 打开你的 `profile_config.json`，**必须修改以下加粗字段**：

| 字段路径 | 说明 | **是否必改** |
| :--- | :--- | :---: |
| **`pins.he.code` / `pins.she.code`** | **男主 / 女主各自的 4 位解锁口令**（如双方生日 `0520`、`1314`） | **必改** |
| **`apiAuthSalt`** | **任意一串随机字符串**（用于生成服务端 API 鉴权哈希，切勿留默认值） | **必改** |
| **`dates.firstMet` / `coupleBound`** | **初遇时间、确认恋人时间**（ISO 8601 格式，精确到秒，带 `+08:00`） | **必改** |
| **`couple.he` / `couple.she`** | 双方故事名、昵称、星座、城市、以及 **`couple.she.wxid`**（用于匹配 Moect 数据库通话时长） | **必改** |
| **`sources.defaultWechatZipDir`** | 你存放微信导出 `.zip` 的文件夹路径，以及 `wechatZipGlob` 文件名通配符 | **必改** |
| **`sources.moectArchiveRoot`** | 本机 Moect 数据库快照目录（通常为 `%LOCALAPPDATA%\Moect\archives`，若无则留空） | 按需 |
| **`initialTimeline` / `initialLetters`** | 你们的初始相遇时间轴节点 & 写给对方的第一封告白长信 | **必改** |

---

### 第 3 步：替换你们的图片、音乐与个性化文案（🔥 必改）

1. **替换图片素材（零代码改动，直接覆盖同名文件即可；原版内置手绘插画均由 ChatGPT 生成）**：
   - **`public/images/bg-desktop.webp`** — 电脑 / 平板横屏背景图（推荐 16:9，可用 **ChatGPT** 生成）
   - **`public/images/bg-mobile.webp`** — 手机竖屏背景图（推荐 9:16，可用 **ChatGPT** 生成）
   - **`public/images/couple-call.webp`** — 首页核心双人连麦手绘插画（16:9，可用 **ChatGPT** 生成）
   - **`public/images/sloth-tree.webp`** — 首页故事区小插画（1:1 或 4:3，可用 **ChatGPT** 生成）
   - > 如果换成了 `.jpg` 或 `.png`，运行第 4 步脚本时会自动更新 `public/images/bg-manifest.json`。
2. **替换背景音乐**：
   - 将你们喜欢的歌重命名为 **`public/audio/yao-tai-yang.mp3`**（或修改配置里 `bgm.src` 指向新文件名，默认静音，点击右上角音符可开关）。
3. **按需自定义固定页面文案**：
   - **`index.html` & `public/manifest.json`**：修改网页标题、分享卡片标题/描述。
   - **`src/components/HomeTab.jsx`**：修改名字故事彩蛋、恋人契约标题等专属剧情文案。
   - **`scripts/sentiment_rules.json`**：按你们的聊天习惯增减「爱你 / 想你 / 喜欢你 / 宝宝」的命中词与排除词。

---

### 第 4 步：导出微信记录并生成专属加密数据仓（🔥 核心步骤）

1. 打开 **[Moect](https://github.com/mofan6/Moect)**（下载地址：`https://github.com/mofan6/Moect/releases/latest`），解密并导出与 TA 的微信聊天记录为 **`.zip`**（格式包含 `c0.js` / `c1.js` 等分片）。
2. 在项目根目录执行加密打包脚本：

```bash
python -u scripts/sync_love_data.py "C:\你的路径\聊天记录导出.zip" --config "D:\my-love-config\profile_config.json"
```

3. **🔥 重点注意终端输出的这一行（务必复制保存！）**：

```text
[Auth] 服务端双哈希校验值(供 edge-functions 使用): ['hash_he_xxxxx...', 'hash_she_yyyyy...']
```

> **⚠️ 一定要记下这两个哈希值，用英文逗号拼接成 `hash_he_xxxxx...,hash_she_yyyyy...`！**  
> 在第 6 步配置云端环境变量 **`LOVE_AUTH_HASHES`** 时必须填入它，否则修改口令后留言板、情书、照片墙、时间轴的云端保存接口会返回 `401 未授权`。

---

### 第 5 步：本地运行与检查

```bash
# 本地开发预览
npm run dev

# 生产构建 & 本地验证
npm run build
npm run preview
```

打开浏览器访问 `http://localhost:5173`，分别输入你在 `profile_config.json` 中设置的**男主口令**与**女主口令**，确认计时器、统计数字、照片墙、情书、音乐均正常。

---

## 🚀 保姆级部署指南（GitHub + 腾讯云 EdgeOne Pages）

本项目推荐使用 **GitHub 私有仓库 + 腾讯云 EdgeOne Pages**（支持全球加速区免备案、自带边缘函数 Edge Functions、支持国内及海外访问、自带免费 HTTPS 证书）。

### 1. 推送代码到你自己的 GitHub 私有仓库

1. 在 GitHub 新建一个仓库（**强烈建议勾选 `Private` 私有仓库**，避免你的 `vault.enc.json` 暴露在公开仓库）。
2. 将本地代码推送到你的仓库：

```bash
git remote set-url origin https://github.com/你的用户名/你的仓库名.git
git add .
git commit -m "init: my starlight love site"
git push -u origin main
```

---

### 2. 在腾讯云 EdgeOne Pages 创建项目并关联构建

1. 登录 **[腾讯云 EdgeOne 控制台](https://console.cloud.tencent.com/edgeone/pages)**（或国际站 `https://edgeone.ai`），进入 **Pages（边缘函数与静态托管）**。
2. 点击 **「新建项目」→「导入 Git 仓库」**，授权并选中你刚才创建的私有仓库。
3. **构建配置按下面填写**：
   - **生产分支**：`main`
   - **加速区域**：**全球可用区（不含中国内地）**（**免备案**，国内手机微信与海外均可直连）
   - **安装命令**：`npm install`
   - **构建命令**：**`npm run build`**
   - **输出目录**：**`dist`**
   - **Node.js 版本**：`18` 或 `20`
4. 点击 **「开始部署」**，等待约 1 分钟即可生成默认临时预览域名。

---

### 3. 配置云端持久化存储（🔥 让留言板 / 情书签收 / 上传照片 / 时间轴跨设备同步）

项目 `edge-functions/api/` 内置了 **3 套存储后端自动适配**，**任选其一即可（最推荐方案 A：免费、零审核、2 分钟搞定）**：

#### ✅ 方案 A（强烈推荐）：私有 GitHub Gist 存储（免费 · 零等待 · 跨设备实时同步）

1. 打开 **[https://gist.github.com](https://gist.github.com)**：
   - 文件名随便填 `init.txt`，内容填 `ok`；
   - 点击右下角绿色按钮旁的小箭头，**务必选择 `Create secret gist`（创建私密 Gist）**；
   - 创建后，浏览器地址栏类似 `https://gist.github.com/你的用户名/a1b2c3d4e5f67890a1b2c3d4e5f67890`，末尾那串 **32 位字符**就是你的 **`LOVE_GIST_ID`**。
2. 生成 GitHub 访问令牌（Token）：
   - 打开 GitHub → **Settings → Developer settings → Personal access tokens → Tokens (classic)** → **Generate new token (classic)**；
   - **只需勾选 `gist` 这一个权限**（最小权限更安全），过期时间选 `No expiration` 或按需设置；
   - 复制生成的个人访问令牌（Token），这就是你的 **`LOVE_GIST_TOKEN`**。
3. 回到 **EdgeOne Pages 项目 →「项目设置」→「环境变量」**，添加以下 **3 个环境变量**（**生产环境与预览环境都勾选**）：

| 变量名（区分大小写） | 填写内容 |
| :--- | :--- |
| **`LOVE_AUTH_HASHES`** | **第 4 步脚本打印的两个哈希值，用英文逗号拼接**（如 `hash1,hash2`） |
| **`LOVE_GIST_ID`** | 刚才创建的私密 Gist 的 **32 位 ID** |
| **`LOVE_GIST_TOKEN`** | 刚才生成的带 `gist` 权限的 **GitHub Personal Access Token** |

4. **🔥 关键一步**：保存环境变量后，去 **「部署记录」点一次「重新部署（Redeploy）」**，环境变量才会正式注入边缘函数！

#### 方案 B：Upstash Redis REST（免费额度同样够用）
在 [Upstash](https://upstash.com/) 创建免费 Redis 数据库，在 EdgeOne Pages 环境变量填入：
- **`LOVE_AUTH_HASHES`** = `hash1,hash2`
- **`UPSTASH_REDIS_REST_URL`** = `https://xxxx.upstash.io`
- **`UPSTASH_REDIS_REST_TOKEN`** = `你的 REST Token`
然后重新部署一次。

#### 方案 C：EdgeOne 原生 KV 存储
若你的账号已开通 EdgeOne KV：在项目设置 → **KV 存储** 新建命名空间并绑定，**变量名必须填 `LOVE_KV`**，同时配置环境变量 **`LOVE_AUTH_HASHES`**，然后重新部署一次。

---

## 🌍 绑定自定义域名与 DNS 解析步骤（🔥 保姆级详解）

EdgeOne 自带的临时预览域名有防滥用限制且不好记，**强烈建议绑定自定义域名**（可用自己购买的域名，也可用免费的二级域名如 `DNSHE / de5.net` 等）。

### 第 1 步：在 EdgeOne Pages 添加自定义域名

1. 打开 EdgeOne Pages 你的项目 → 左侧菜单进入 **「域名管理」** → 点击 **「添加自定义域名」**。
2. 输入你想绑定的域名，例如 **`love.yourdomain.com`**，点击确认。
3. 此时页面会给出 **两条必须要配置的 DNS 解析记录**（请直接点击复制，以你控制台实际显示的为准）：

| 用途 | 记录类型 | 主机记录（名称 / Host） | 记录值（内容 / Value） |
| :--- | :---: | :--- | :--- |
| **1. 域名所有权校验** | **`TXT`** | **`edgeonereclaim.love`** *(若绑定的是 `a.b.com` 则为 `edgeonereclaim.a`)* | **`reclaim-xxxxxxxxxxxxxxxx...`** *(EdgeOne 控制台给出的专属校验码)* |
| **2. 流量解析指向** | **`CNAME`** | **`love`** *(子域名前缀，根域名填 `@`)* | **`love.yourdomain.com.pages.dnsoe4.com`** *(EdgeOne 控制台给出的 CNAME 目标)* |

---

### 第 2 步：在你的 DNS 服务商添加上述两条记录

> 无论你使用的是 **DNSHE（`https://my.dnshe.com`）**、**腾讯云 DNSPod（`https://console.cloud.tencent.com/cns`）**、**阿里云 DNS** 还是 **Cloudflare**，操作完全一致：

1. 登录你的域名解析控制台，进入目标域名的 **「DNS 解析记录」** 页面。
2. **添加第 1 条（所有权 TXT 记录）**：
   - **类型**：选择 **`TXT`**
   - **名称 / 主机记录**：填入 **`edgeonereclaim.love`**（注意：**不要重复粘贴主域名后缀**，大部分 DNS 平台会自动补全主域名！）
   - **记录值 / 内容**：粘贴 EdgeOne 给的 **`reclaim-...`** 字符串（不要多空格）
   - **TTL**：保持默认或填 **`600`**
3. **添加第 2 条（网站 CNAME 记录）**：
   - **类型**：选择 **`CNAME`**
   - **名称 / 主机记录**：填入 **`love`**（你的子域名前缀）
   - **记录值 / 内容**：粘贴 EdgeOne 给的 **`*.pages.dnsoe4.com`** 目标地址
   - **TTL**：保持默认或填 **`600`**
   - **⚠️ 如果你使用 Cloudflare 做 DNS 解析**：**必须把这条 CNAME 的「代理状态（橙色小云朵）」关掉，切换为灰色云朵「仅 DNS（DNS Only）」**，否则 EdgeOne 无法自动签发 SSL 证书且会导致回环报错！

---

### 第 3 步：验证域名并等待免费 HTTPS 证书签发

1. 返回 EdgeOne Pages **「域名管理」**，点击 **「验证 / 刷新状态」**（通常等待 **1~3 分钟** DNS 生效）。
2. 状态变为 **「已验证 / 证书签发中」** 后，EdgeOne 会自动申请并部署免费的 **HTTPS SSL 证书**，一般等待 **2~10 分钟** 即可变为 **「已生效 / 正常」**。
3. 在手机微信（安卓 & iPhone）和电脑浏览器中打开 **`https://love.yourdomain.com`**，输入口令，发一条测试留言并刷新页面——如果刷新后留言还在，说明 **前端 + 加密仓 + 边缘函数 + 云端持久化 + DNS + HTTPS 全链路已 100% 跑通！**

---

## 🔄 日常更新聊天记录与统计（一键同步）

后续只要新增了微信聊天记录和通话，重新用 Moect 导出最新 `.zip`，执行一条命令即可自动重算全部统计、重新加密并推送触发 EdgeOne 自动构建上线：

```bash
python -u scripts/sync_love_data.py "C:\路径\最新导出.zip" --config "D:\my-love-config\profile_config.json" --push
```

> **提示**：你的在线留言板、情书、签收状态、网页端上传的照片和自建时间轴都保存在云端（Gist / Redis / KV），**每次重新跑同步脚本更新代码，绝不会丢失任何云端留言与情书！**

---

## 📂 项目目录结构

```text
├── docs/
│   ├── profile_config.example.json   # 配置文件完整模板（请复制到仓库外修改）
│   └── screenshots/                  # 展示站界面截图
├── edge-functions/api/               # EdgeOne 边缘函数（留言/情书与签收/时间轴/照片墙）
│   ├── guestbook.js
│   ├── letters.js
│   ├── photos.js
│   └── timeline.js
├── public/
│   ├── audio/                        # 背景音乐（默认静音可切换）
│   ├── images/                       # 手绘插画与双端自适应背景图
│   └── vault/                        # AES-256-GCM 加密数据仓（由脚本自动生成）
├── scripts/
│   ├── sentiment_rules.json          # 「爱你 / 想你 / 喜欢你 / 宝宝」语义精准匹配规则
│   └── sync_love_data.py             # 微信导出解析 + 统计计算 + 双口令加密同步脚本
├── src/
│   ├── components/                   # 锁屏 / 首页 / 3D 手账统计 / 星轨 / 照片墙与检索 / 信箱
│   ├── styles/                       # 暗夜紫色手绘主题与 3D 翻页样式
│   └── utils/                        # 前端 WebCrypto 解密 / 云端 API / 时间格式化
├── edgeone.json                      # EdgeOne Pages 缓存与构建策略（防止 HTML/数据旧缓存）
└── package.json
```

---

## 📄 License

本项目基于 [MIT License](https://opensource.org/licenses/MIT) 开源。欢迎 Star ⭐ 与 Fork 改造成属于你们自己的浪漫星空！

---

> 💡 **小贴士**：如果觉得部署步骤麻烦或者不会弄，直接把这个仓库和本 README 全部交给 AI——推荐 **WorkBuddy（国内首选）**、Trae、豆包、DeepSeek、通义千问等国内 AI，或 Antigravity / Cursor / Claude Code / ChatGPT——**把一切交给 AI，按照 AI 的方法一步步完成配置和上线即可！** ✨
