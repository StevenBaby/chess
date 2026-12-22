# 中国象棋

![界面截图](assets/screenshots/screenshots1.png)

## 功能

- **棋盘 / 棋子**：9×10 棋盘、河界、九宫、炮位 / 兵位标记及 32 枚棋子全部程序生成（SVG）
- **完整规则**：马腿、象眼、炮架、士 / 将九宫限制、将帅照面，将军 / 将死 / 困毙判定
- **对局操作**：中文着法记录、变着树（点击着法跳转预览，可切换变着）、悔棋 / 重走、重置、翻转棋盘、复制 FEN
- **棋谱读写**：FEN 保存 / 载入（`fen <FEN> moves <ICCS...>` 兼容格式）；粘贴（Ctrl+V）支持 FEN 或中文纵线记谱（含多行、注释、兵卒进退等容错）
- **引擎**：内置兵河五四 1.20、象棋旋风 0.55、象棋巫师 3.21 三个引擎（打包进 exe，首次运行解压到应用数据目录）；也可通过「浏览引擎…」手动加载任意 UCI / UCCI 引擎（例如皮卡鱼）
  - 红方 / 黑方 / 提示三个引擎槽位（提示引擎始终启用）
  - 思考模式支持「按时间 / 按深度」（深度 1–24）
- **引擎分析**：左侧「引擎分析」tab
  - 实时分析当前着法线的每个局面，绘制多引擎评分曲线（统一到红方视角，支持按时间 / 按深度、多选分析引擎）
  - 图表当前步虚线、拖动调整图表高度（双击恢复默认）
  - 向前探测演示：小棋盘按「探测步数」循环推演引擎最佳着法，带箭头及步数标记、可调每步间隔
- **界面**：4 套主题（宣纸 / 砚墨 / 竹青 / 靛蓝）、3 种棋盘样式（素纸 / 青玉 / 墨玉）、5 种简约棋子风格、棋子 / 棋盘 / 界面三套字体（内置京华老宋体 + 系统字体枚举）、棋盘线条颜色、辅助标记主题与提示开关
- **侧边栏**：左右侧边栏可显示 / 隐藏并拖动宽度；左侧栏 tab 含引擎设置 / 引擎输出 / 引擎分析
- **音效**：Web Audio 实时合成（落子、提子、将军、非法操作、新局），可在界面菜单开关
- **设置**：主题、样式、字体、引擎、分析、主菜单显示等设置自动保存；「高级」中可重置全部设置（带确认弹窗）
- **其它**：调试面板（FEN / 状态等）、界面菜单勾选项与设置双向同步、关闭程序时自动结束所有引擎进程

## 开发

需要 Node.js（建议 20+）、Rust（`stable-x86_64-pc-windows-msvc`）与 WebView2 Runtime。

```bash
npm install
npm run dev      # 开发运行
npm run build    # 打包
```

版本号只有一个来源：修改根目录 `package.json` 的 `version`。`npm run dev` / `npm run build` 会通过 `utils/tauri.mjs` 读取该版本号，并以 Tauri CLI `--config` 的方式传入（不需要也不修改仓库里的其它文件）；发布产物自动命名为 `chess-v{version}.exe`，窗口标题与「关于」中的版本在运行时读取应用版本。

构建产物在 `build/`（`.cargo/config.toml` 把 Cargo target 目录也指到这里）：
- `build/debug/chess.exe` — 开发构建
- `build/release/chess-v*.exe` — 发布构建（文件名自动带版本号）
- `build/release/bundle/` — 安装包（NSIS / MSI）

测试：

```bash
cd src/tauri
cargo test --lib
```

## 目录

- `web/` — 前端（`index.html`、`style.css`、`main.js`、字体子集）
- `src/tauri/` — Tauri 外壳
  - `backend/` — Rust 后端模块：`lib.rs`（入口）、`engine.rs`（UCI/UCCI 引擎与内置引擎）、`menu.rs`（菜单）、`dialogs.rs`（文件对话框）、`clipboard.rs`、`fonts.rs`、`window.rs`
  - `tauri.conf.json`、`Cargo.toml`
- `engines/` — 内置的三个引擎（`binghe/`、`cyclone/`、`eleeye/`），由 `include_bytes!` 编入 exe；`engines/pikafish/` 不入库
- `assets/` — `icon.svg` / `icon.png`（图标母版及渲染图）、`icons/`（Tauri 全套平台图标）、`screenshot.png`（界面截图）
- `utils/refresh-icon.mjs` — 图标重新生成脚本
- `utils/tauri.mjs` — 读取 `package.json` 版本号并调用 Tauri CLI（`npm run dev/build` 的实际入口）

## 设置与数据存储

- 用户设置保存在 WebView2 localStorage（`%LOCALAPPDATA%\com.xiangqi.desktop\EBWebView\Default\Local Storage\leveldb`）
  - 键：`chess.theme`、`chess.board`、`chess.pieces`、`chess.line`、`chess.fonts`、`chess.assistTheme`、`chess.assistMoves`、`chess.assistCaptures`、`chess.showSidebar`、`chess.showLeftSidebar`、`chess.showMainMenu`、`chess.sidebarWidth`、`chess.leftSidebarWidth`、`chess.sound`、`chess.debug`、`chess.engine`、`chess.customEngines`、`chess.analysisEngines`、`chess.analysisMode`、`chess.analysisMovetime`、`chess.analysisDepth`、`chess.probeDepth`、`chess.probeInterval`、`chess.analysisChartHeightV2` 等
  - 设置 → 高级 → 重置设置 可清空全部设置
- 内置引擎首次启动解压到 `%LOCALAPPDATA%\com.xiangqi.desktop\engines\`

## 图标

母版是 `assets/icon.svg`（1024×1024 的 SVG，直接编辑里面的颜色、圆角、线条、文字即可）。改完后运行：

```bash
npm run icon
```

脚本会先把 `assets/icon.svg` 用 resvg 渲染成 1024×1024 的 `assets/icon.png`，再重新生成 `assets/icons/` 下的全套图标（icon.ico、icon.icns、各尺寸 PNG、Store logo），删掉用不到的 android/ios 目录，并清掉 chess 包的编译缓存以便把新图标重新嵌入 exe。然后 `npm run dev` 或 `npm run build` 即可看到新图标。

说明：Windows / macOS 的打包图标必须是位图（.ico / .icns / PNG），Tauri 不能直接用 SVG 作为应用图标，所以 SVG 只作为母版。SVG 里的「象」用 KingHwaOldSongLT（京华老宋体 LT）；字体文件放在 `assets/fonts/`（已随仓库提交），`npm run icon` 渲染时会用 resvg 的 `fontFiles` 加载它们。
