# Splitmeow · 1对1与群组朋友记账 PWA（路径 1：$0 不绑卡方案）

一个安全、简洁、零苹果开发者年费（$0）、支持添加到 iPhone / Android 主屏幕的 Splitwise 替代方案。

## 核心功能
- **1 对 1 好友记账 & 多人群组记账**：与 Splitwise 一致，左侧清晰分为「好友（1 对 1）」和「群组（多人）」，顶部实时汇总所有账本的总应收 / 总应付 / 总净额。
- **清晰的「未结清 / 已结清」状态视图**：
  - 点进任意好友或群组，顶部可一键切换 **全部 / 未结清 / 已结清**。
  - 「全部」视图中自动将 **未结清账单** 与 **已结清账单** 分区展示，每笔账单带明确状态徽章与结清日期。
  - 支持 **单笔「标记已结清 / 撤回结清」**，也支持 **一键全部结清**（结清至 $0 后自动将对应未结清账单全部标为已结清）。
- **1 对 1 快捷分账模板**：我付全款两人均分 / 对方付全款两人均分 / 我付全款对方欠全部 / 对方付全款我欠全部。
- **整数分记账引擎 (`src/ledger.js`)**：所有金额以整数「分」存储与运算，杜绝浮点误差。
- **最少转账结算算法 & 群聊文案复制 & CSV 导出**。

## 路径 1：彻底不绑卡的 $0 上线部署步骤（约 3 分钟）
本方案全程 **无需绑定信用卡**，永远不会产生意外扣费：

### 第 1 步：创建免费的 Firebase Spark 云端数据库与登录
1. 打开 [Firebase 控制台](https://console.firebase.google.com/) → 点击「添加项目」（保持免费 **Spark 计划**，不要升级 Blaze）。
2. 在左侧菜单开启：
   - **Authentication** → 登录方式 → 开启 **Google 登录**。
   - **Firestore Database** → 创建数据库（生产模式）。
3. 进入 Firestore 的 **规则（Rules）** 标签页，把本项目中的 `firestore.rules` 完整粘贴进去并点击「发布」（强制隔离：仅账本成员可读写，防止他人偷看账单）。
4. 进入 **项目设置 → 您的应用 → 添加 Web 应用**，复制页面里的 `firebaseConfig` JSON。

### 第 2 步：免费托管静态前端（任选其一，均 $0 不绑卡）
- **GitHub Pages**（推荐）：把 `splitmeow/` 目录推送到 GitHub 仓库 → Settings → Pages → Deploy from branch。
- **Cloudflare Pages** 或 **Vercel Hobby Free**：连接 GitHub 仓库直接免费部署，自带 HTTPS 链接。

### 第 3 步：在 Firebase 中授权你的域名并开始使用
1. 在 Firebase 控制台 → **Authentication → 设置 → 已获授权的网域** 中，加入你部署后的域名（例如 `yourname.github.io` 或 `xxx.pages.dev`）。
2. 打开线上网址 → 点击左上角「云端同步设置」粘贴第 1 步的 `firebaseConfig` JSON → 用 Google 登录即可开启多人实时同步！
3. 发链接给朋友，用 iPhone Safari 点击「分享 → 添加到主屏幕」，即刻拥有全屏 App 体验。

## 运行单元测试
```bash
node --test tests/ledger.test.mjs
```
