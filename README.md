# AI小说创作助手桌面端

一个本地优先的 Electron + Vue3 + TypeScript 桌面端小说创作助手，聚焦小说创作闭环：项目管理、人物/世界观/大纲/伏笔资产、TXT/DOCX 导入、AI 接入与精细控制、续写生成、一致性校验、本地加密存储、导出与删除。

## 开发命令

```bash
npm install
npm run dev
npm test
npm run build
npm run package:win
```

若 Electron 或 electron-builder 二进制下载超时，可在 PowerShell 中使用镜像后重试：

```powershell
$env:ELECTRON_MIRROR='https://npmmirror.com/mirrors/electron/'
$env:ELECTRON_BUILDER_BINARIES_MIRROR='https://npmmirror.com/mirrors/electron-builder-binaries/'
npm run package:win
```

## 当前交付物

- Windows 安装包：`release/AI小说创作助手 Setup 0.1.0.exe`
- 免安装运行目录：`release/win-unpacked/AI小说创作助手.exe`
- 本地数据目录：Electron `userData` 目录，应用内右侧状态面板会显示实际路径。

## 首次使用

1. 首次启动会弹出合规协议弹窗，阅读并同意后进入应用。
2. 打开"AI接入"页，选择一个供应商模板。
3. 填写接口地址、模型名和 API Key；Ollama/vLLM 本地接口通常可以不填 Key。
4. 点击"保存配置"或"保存并测试"。API Key 只会在本机 AES 加密保存。
5. 回到"写作台"，选择续写模式或从零创作模式，填写指令后生成正文。

## 一期已实现能力

### 基础架构
- Electron 主进程统一托管 SQLite 加密文件、AI 调用、导入、审核、记忆检索与章节备份。
- Preload 暴露 typed IPC：`projects`、`entity`、`chapters`、`ai`、`analysis`、`memory`、`audit`、`import`、`sync`。
- SQLite 以 AES-256-GCM 加密文件落盘；API Key 通过主进程加密保存，渲染端不直接读明文。

### AI 供应商与安全
- 内置 8 家供应商预设：OpenAI 兼容、Ollama、vLLM、Claude 兼容代理、通义、豆包、智谱、月之暗面。
- AI 请求从用户本机直连配置的接口；没有云端中转。
- 调用日志 UI + 配额统计 + 日志导出。
- 安全防护：Token 消耗预警、异常调用拦截、一键禁用/删除 Key、大额调用二次确认开关。
- 多模型场景绑定：为不同创作场景指定不同 AI 模型。

### AI 生成控制（增强版）
- 章节类型选择：开篇/爽点高潮/过渡衔接/悬念收尾/自定义。
- 情绪基调、叙事视角、爽点/反转密度（1-10 滑块）。
- 定向指令锁：强制生成指令 + 禁止生成指令。
- 去 AI 味模式开关。
- 文风参考样本输入（粘贴即可注入 prompt）。
- 从零创作模式：灵感构思 → 大纲生成 → 正文生成 → 润色优化。

### 结构化创作资产管控
- 人物档案全生命周期管理：结构化人设编辑器 + 锁定强约束 + 出场记录。
- 世界观规则管控：层级化管理 + 禁忌词校验引擎。
- 大纲与伏笔闭环：多线并行管理 + 拖拽排序 + 可视化时间轴 + 伏笔全周期管理 + 回收自动提醒。

### 长文本记忆与一致性
- BM25 评分算法 + 智能分块策略（段落/句子边界切割），替代简单关键词匹配。
- 全本一致性扫描：OOC 检测 + 世界观违规 + 时间线矛盾 + 伏笔遗漏 + n-gram 侵权检测。
- 伏笔回收自动提醒：到达计划回收章节时弹窗提示。

### 版本管理
- 章节保存自动记录历史版本。
- 版本对比 UI（基于 diff-match-patch）：左右分栏差异高亮 + 一键回退。

### 内容同步
- AI 生成内容保存时自动后置分析，提取新出场人物、伏笔状态更新、世界观涉及等建议。
- 用户确认后才写入资产库，避免误操作。

### 合规与安全
- 首次启动合规弹窗：用户协议 + 版权声明 + 数据与隐私声明。
- 前置内容审核 + 后置内容审核，主进程强制执行，不可绕过。
- TXT/DOCX 导入带版权合规提醒。
- 一键导出全部数据、一键删除本地数据。

### 预解析流水线
- 五步解析：人物分析 → 文风拆解 → 世界观规则 → 剧情/伏笔梳理 → 续写启动包。
- 解析结果可编辑后保存到资产库。

## 降级说明

- ChromaDB sidecar 会在主进程尝试启动；若本机未安装 `chromadb` Python 包，应用自动降级为 BM25 全文检索。
- 内容安全与版权风险检测当前为本地规则引擎 + n-gram 相似度基础能力，不等同于商业级审核模型。
- Windows 安装包为未签名构建；正式分发需要证书签名。
- macOS DMG 脚本已保留，但需要 macOS 构建机和签名配置后验收。

## 技术栈

| 层级 | 技术 |
|---|---|
| 桌面框架 | Electron 33 + electron-vite 2 |
| 前端 | Vue 3.5 + Pinia 2.3 + TypeScript 5.7 |
| UI | 原生 CSS + lucide-vue-next 图标 + vuedraggable |
| 数据库 | sql.js（SQLite WASM）+ AES-256-GCM 加密落盘 |
| 记忆检索 | ChromaDB sidecar（可选）+ BM25 全文检索降级 |
| AI | OpenAI 兼容 HTTP 直连（fetch） |
| 文件导入 | mammoth（DOCX）+ fs（TXT） |
| 校验 | Zod 3.24（IPC 输入校验） |
| 版本对比 | diff-match-patch |
| 测试 | Vitest 2.1（20 个测试用例） |
| 打包 | electron-builder 25（NSIS/DMG） |
