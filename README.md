# AGY Corner Dots

> 将 Claude 六态语义思考与活动动效（`default` / `search` / `write` / `read` / `code` / `think`）带入 Google Antigravity —— **独立轻量、零外部依赖，专为广泛兼容主流 AGY 主题插件（如 Obsidian Prism）与官方插件市场主题而设计。**

<p align="center">
  <img src="./assets/demo.webp" alt="AGY Corner Dots — 六态切换与中心汇聚 Hub 过渡演示 (60fps)" width="740" />
</p>

[English Overview](#english-overview) · [核心兼容特性](#为什么广泛兼容主流主题插件) · [六态语义映射](#六态语义与平滑-hub-过渡) · [安装与使用](#安装与使用)

---

## 为什么广泛兼容主流主题插件？

市面上不少视觉类插件会接管整套配色、全局样式与侧栏布局，与其他主题插件（尤其是 **[Obsidian Prism](https://github.com/MT-SUPER-POWER/obsidian-prism)** 等主流视觉套件）同时启用时容易发生 CSS / DOM 冲突。**AGY Corner Dots** 从架构层坚持「单一职责、零侵入共存」：

- **原生兼容 Obsidian Prism（实测验证）**：
  - **独立命名空间**：全程使用 `agy-cd-*` / `data-agy-cd-*` 隔离前缀，不触碰 `ag-cs-*` / `op-*` 节点与全局主题样式。
  - **免疫图标隐藏规则**：显式防护 `obsidian-prism` 的 `[data-ag-cs-icon-injected] svg:not(.ag-anim-icon)` 隐藏样式，保证动效 SVG 稳定显示。
  - **不受轻柔模式（`motionLevel: "subtle"`）冻结**：动画由 `requestAnimationFrame` 直接驱动 SVG 参数，独立尊重系统 `prefers-reduced-motion`。
  - **无损让位与还原**：思考活跃时仅非破坏性隐藏 `.ag-cs-thinking-spark` 与原生加载图标，任务结束或停用插件后立即无损恢复原貌，不影响 Prism 桌宠、侧栏与步骤计划环。
- **广泛兼容 AGY 插件市场主题与亮/暗双模**：
  - 实时读取宿主窗口生效的 `--ag-cs-accent`、`--primary`、`--ag-prism-pc`、`--foreground`、`--background` 等 CSS 变量，无论是官方 JSON 主题（`themes/*.json`）、内置主题，还是第三方 CDP 视觉主题，动效与侧栏设置面板都会**自动跟随当前主题主色与明暗色板**。
  - 设置面板采用 Antigravity 原生侧栏（`SIDECAR_UI_ENTRYPOINT_AUX_PANE`），**零侵入原生设置页**，与任何主题的设置面板美化互不干扰。
  - 多客户端 CDP 安全共存，只注入必要的最小化运行时脚本，不改包、不破签名。

---

## 六态语义与平滑过渡

| 状态 | 几何动效 | 自动触发场景（中 / 英双语） |
|---|---|---|
| `default` | 三点景深呼吸 | 回合启动、通用 `Working…` / `正在处理` / `加载中`（等待授权时柔和切换琥珀黄 `#F0AC55`） |
| `think` | 3D 俯仰陀螺环 | 思考折叠栏流式输出、`Thinking…` / `思考中` / `推理中` |
| `search` | 景深旋转木马 | 网页搜索与抓取、`Web Search` / `Fetching` / `搜索网页` / `浏览网页` |
| `read` | 三轴六角星摆动 | 读取/查看文件、本地 `grep` / `glob` / `list` / `探索` |
| `write` | 键帽弹性双跳波纹 | 文件写入/编辑/创建、任务清单更新，以及扩展支持 AI 正文流式回复 |
| `code` | 四角对角弧线交换（带拍重叠与前后景深） | 终端命令执行、构建/测试、子代理与 MCP 工具调用 |

- **动态循环 Hub 过渡（无冻结急刹）**：状态切换期间底层循环继续运行，并按各状态独立时长与中心点半径完成 `seam → out → hub → in → loop` 过渡；首次入场带大点收缩 `grow` 引导，`read.in` 与 `write.in` 带独立逐点编排；回合结束平滑汇聚淡出，中途新任务唤醒无缝衔接零跳变。
- **回合级连续不中断**：只要当前对话回合仍在运行，命令切换间隙自动保持上一动效不断开；默认 20px（低尺寸时自动最小半径保护）、默认仅隐藏窗口暂停（副屏不卡死）。
- **三种动效模式**：`auto`（六态自动语义切换，默认）/ `cycle`（六态自动轮播）/ 锁定单个指定动效。
- **五种配色策略**：`theme`（自动跟随当前主题主色，默认）/ `camp`（跟随 Obsidian Prism 模型阵营色）/ `claude`（经典陶土橙 `#D97757`）/ `text`（跟随文字色 `currentColor`）/ `custom`（自定义色值）。

---

## 安装与使用

### 方式一：本地安装（推荐）

1. 克隆或下载 Release 到 Antigravity 全局插件目录：
   ```bash
   git clone https://github.com/Aperfish/agy-corner-dots.git ~/.gemini/config/plugins/agy-corner-dots
   ```
   Windows PowerShell：
   ```powershell
   git clone https://github.com/Aperfish/agy-corner-dots.git "$env:USERPROFILE\.gemini\config\plugins\agy-corner-dots"
   ```
2. 在 Antigravity 插件管理中启用 **Corner Dots**（或重启一次 Antigravity），即可在右侧栏打开 **Corner Dots** 实时六态预览与设置面板。
3. 确保 Antigravity 已开启 CDP 调试端口（若已使用 Obsidian Prism 等 CDP 主题插件则已默认就绪）。

### 方式二：命令行快捷操作

```bash
npm test          # 运行 9 项单元测试（零外部依赖，需 Node.js >= 22）
npm run once      # 单次热注入到当前运行的 Antigravity 窗口
npm run unmount   # 从当前 Antigravity 窗口无损卸载
```

---

## English Overview

**AGY Corner Dots** brings Claude's iconic six-state parametric loading animation (`default`, `search`, `write`, `read`, `code`, `think`) with smooth seam-aware hub transitions (`seam → out → hub → in → loop`) to **Google Antigravity**.

- **Built for Theme Compatibility**: Designed from the ground up to coexist cleanly with mainstream AGY visual suites like **Obsidian Prism** as well as all official Antigravity marketplace themes (`themes/*.json`, dark & light).
- **Zero-Dependency & Non-Destructive**: Pure Node.js + SVG (`requestAnimationFrame`), isolated `agy-cd-*` namespace, native `SIDECAR_UI_ENTRYPOINT_AUX_PANE` settings panel with live 6-tile playground, and instant clean restoration when disabled.
- **Turn-Persistent Continuity**: Keeps animating seamlessly across inter-command gaps until the turn completes, morphing smoothly through the center hub as Antigravity transitions between thinking, searching, reading, editing/streaming replies, and running commands.

---

## 致谢 / Credits

- 六态参数化几何方程与中心汇聚（Hub）状态机改编自 [sentacraft/corner-dots](https://github.com/sentacraft/corner-dots)（MIT License）。
- 本项目采用 [MIT License](./LICENSE) 开源。
