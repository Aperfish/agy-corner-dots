# AGY Corner Dots

> Brings Claude's six-state semantic loading animation (`default` / `search` / `write` / `read` / `code` / `think`) with smooth moving-loop Hub transitions to Google Antigravity — **zero-dependency, non-destructive, and purpose-built for wide compatibility with mainstream AGY theme plugins (such as Obsidian Prism) and all official marketplace themes.**

<p align="center">
  <img src="./assets/demo.webp" alt="AGY Corner Dots — Six-State & Hub Morph Demo (60fps)" width="740" />
</p>

[简体中文](./README.md) · [Why Theme-Compatible](#built-for-theme-compatibility) · [Six Semantic States](#six-states--smooth-moving-loop-transitions) · [Installation](#installation)

---

## Built for Theme Compatibility

Many visual suites take over global palettes, sidebars, and layouts, causing DOM/CSS clashes when paired with other themes. **AGY Corner Dots** follows a single-responsibility, zero-intrusion architecture:

- **Native Obsidian Prism Compatibility (Verified Live)**:
  - Strictly isolated `agy-cd-*` / `data-agy-cd-*` namespace — zero overlap with `ag-cs-*` / `op-*` rules or global layout CSS.
  - Explicitly guards its own SVG against `obsidian-prism`'s `[data-ag-cs-icon-injected] svg:not(.ag-anim-icon)` hiding rule.
  - Driven via `requestAnimationFrame` SVG parameters, so it is never frozen by Obsidian Prism's `motionLevel: "subtle"` CSS rules while still respecting system `prefers-reduced-motion`.
  - Non-destructively yields `.ag-cs-thinking-spark` and native row spinners only while active, restoring the original UI immediately when a turn finishes or the plugin is disabled.
- **Adapts to All Marketplace Themes (Dark & Light)**:
  - Dynamically samples live host CSS tokens (`--ag-cs-accent`, `--primary`, `--ag-prism-pc`, `--foreground`, `--background`) so both the inline dots and the sidebar settings panel automatically match official JSON themes (`themes/*.json`), built-in themes, and third-party CDP themes.
  - Settings live in a native Antigravity sidebar panel (`SIDECAR_UI_ENTRYPOINT_AUX_PANE`) with a live 6-tile playground — zero intrusion into Antigravity's native Settings view.
  - Multi-client CDP safe, zero ASAR patching, zero external npm dependencies (pure Node.js >= 22 + SVG).

---

## Six States & Smooth Moving-Loop Transitions

| State | Motion | Triggers (EN & ZH) |
|---|---|---|
| `default` | Depth breath (3 dots) | Turn start, `Working…` / `Loading…` (softly tints `#F0AC55` amber when awaiting user approval) |
| `think` | 3D pitching gyroscope ring | Active thinking stream, `Thinking…` / `Reasoning…` |
| `search` | Depth carousel | Web search, URL fetch, browsing |
| `read` | 3-axis 60° star swing | Reading/viewing files, local `grep` / `glob` / `list` / exploring |
| `write` | Keycap double-hop ripple | Editing/creating/deleting files, todo/plan updates, plus optional streaming reply indicator |
| `code` | 4-dot diagonal bow-arc swap (overlapping beats & front/back depth) | Terminal commands, tests/builds, subagents, workflows, MCP tools |

- **Moving-Loop Hub Transitions**: Underlying loops keep advancing smoothly during `out`, `in`, and `exit` transitions with per-state pacing and hub radii, choreographed `read.in` and `write.in` blooms, a contracting `grow` intro, and zero-jump mid-exit revival.
- **Turn-Persistent Continuity**: Keeps animating seamlessly across inter-command gaps until the conversation turn completes; defaults to `20px` (with sub-pixel minimum radius protection at `<20px`) and stays active on secondary monitors (`pauseWhenUnfocused: false`).
- **3 Animation Modes**: `auto` (6-state semantic), `cycle` (auto-cycle all 6 states), or lock any single state.
- **5 Color Strategies**: `theme` (auto active theme accent), `camp` (Obsidian Prism model camp color), `claude` (`#D97757`), `text` (`currentColor`), or `custom` hex.

---

## Installation

### Option 1: Install via AGY Market (Recommended)

Search for **Corner Dots** in AGY Market or install directly from GitHub:

```bash
npx --yes github:azwosile/agy-market add https://github.com/Aperfish/agy-corner-dots
```

### Option 2: Manual Clone

```bash
git clone https://github.com/Aperfish/agy-corner-dots.git ~/.gemini/config/plugins/agy-corner-dots
```

Windows PowerShell:

```powershell
git clone https://github.com/Aperfish/agy-corner-dots.git "$env:USERPROFILE\.gemini\config\plugins\agy-corner-dots"
```

Enable **Corner Dots** in Antigravity Plugins Manager (or restart Antigravity) to launch the background sync daemon and the right-hand **Corner Dots** sidebar panel. Requires Antigravity CDP debugging port (already active if you use Obsidian Prism or similar CDP plugins) and Node.js `>= 22`.

### CLI Commands

```bash
npm test          # Run 13 zero-dependency unit tests
npm run once      # One-shot live inject into running Antigravity windows
npm run unmount   # Cleanly restore host UI without residue
```

---

## Credits & License

- Base six-state analytical loop equations adapted from [sentacraft/corner-dots](https://github.com/sentacraft/corner-dots) (MIT License).
- Licensed under the [MIT License](./LICENSE).
