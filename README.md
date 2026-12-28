<div align="center">
  <a href="https://yunhai-hu.github.io/neot-personal-assistant/">
    <picture>
      <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="assets/neot-readme-brand-still-dark.svg">
      <source media="(prefers-reduced-motion: reduce)" srcset="assets/neot-readme-brand-still.svg">
      <source media="(prefers-color-scheme: dark)" srcset="assets/neot-readme-brand-dark.svg">
      <img alt="Neot Personal Assistant · Living Emblem" src="assets/neot-readme-brand.svg" width="300">
    </picture>
  </a>

  <h1>把对话变成持续的工作。</h1>

  <p><sub>徽标会动。<a href="https://yunhai-hu.github.io/neot-personal-assistant/">打开互动预览</a>，将鼠标靠近伴随抽屉的 Neot，体验跟随和点击反馈。</sub></p>

  <p>一个可以自己部署的 AI 个人助理。记得你的上下文，独立推进任务，<br>让多个 Agent 和多台机器在同一个工作台协作。</p>

  <p>
    <a href="https://yunhai-hu.github.io/neot-personal-assistant/"><strong>在线体验 ↗</strong></a>
    &nbsp;·&nbsp;
    <a href="#快速开始">快速开始</a>
    &nbsp;·&nbsp;
    <a href="docs/setup.md">部署文档</a>
    &nbsp;·&nbsp;
    <a href="README.en.md">English</a>
  </p>

  <p>
    <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-527563?style=flat-square"></a>
    <a href="https://github.com/deepseek-ai/deepseek-harness"><img alt="DeepSeek Harness 0.2.2-rc.5" src="https://img.shields.io/badge/DSH-0.2.2--rc.5-527563?style=flat-square"></a>
    <a href="https://github.com/EverMind-AI/EverOS"><img alt="EverOS integration" src="https://img.shields.io/badge/memory-EverOS-527563?style=flat-square"></a>
    <a href="docs/setup.md"><img alt="Self-hosted" src="https://img.shields.io/badge/self--hosted-your%20models-5d6963?style=flat-square"></a>
  </p>
</div>

<br>

<p align="center">
  <a href="https://yunhai-hu.github.io/neot-personal-assistant/">
    <img src="assets/screenshots/readme-focus.png" alt="Neot 主对话与活动看板：研究任务、独立模型评测、日程和工作节点" width="100%">
  </a>
</p>
<p align="center"><sub>Focus Mode · 活动看板 · 多机节点　|　真实前端渲染，示例数据</sub></p>

## 一直是同一个助理

不必为每一件事重新开一个聊天窗口。Neot 将日常对话、长期记忆和执行中的工作收敛到一个主会话。复杂任务进入各自的工作档案、子会话与工作目录，进度可回看，完成后结果回到主对话。

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>01 &nbsp; 连续对话</strong><br><br>
      Focus Mode 自动恢复主会话。边聊边工作，实时进度和中间过程可展开查看。
    </td>
    <td width="50%" valign="top">
      <strong>02 &nbsp; 工作档案</strong><br><br>
      活动看板持续记录正在做什么、需要你决定什么，以及结果存在哪里。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <strong>03 &nbsp; 长期记忆</strong><br><br>
      可选接入 EverOS 读取用户画像、情景记忆与检索结果，Organizer 补充会话话题与偏好索引。
    </td>
    <td valign="top">
      <strong>04 &nbsp; 多机协作</strong><br><br>
      基于节点能力派发任务，独立 Worker 主动连接；同一事项可以恢复已有子会话和工作目录。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <strong>05 &nbsp; 文件与日程</strong><br><br>
      在伴随抽屉浏览文件、档案和定时事项，通过 <code>#</code> 引用已有上下文。
    </td>
    <td valign="top">
      <strong>06 &nbsp; 语音与个性化</strong><br><br>
      支持可选 ASR/TTS 通话桥接、流式朗读和语音控制，以及浅色、深色主题和个性设置。
    </td>
  </tr>
</table>

<p align="center">
  <img src="assets/screenshots/readme-memory.png" alt="Neot Obsidian 深色主题与长期记忆面板" width="100%">
</p>
<p align="center"><sub>Obsidian · 记忆面板　|　示例数据，EverOS 为可选接入</sub></p>

<details>
  <summary>更多界面 · 文件预览与工作档案</summary>
  <p align="center"><img src="assets/screenshots/preview-files.png" alt="伴随抽屉文件浏览与文件预览" width="100%"></p>
</details>

## 快速开始

**环境：** Git · Node.js ≥ 24.9.0 · DSH 0.2.2-rc.5（当前已验证基线）

```bash
git clone https://github.com/Yunhai-Hu/neot-personal-assistant.git
cd neot-personal-assistant

export DSH_HOME="$HOME/.neot-dsh"
./scripts/install-local.sh
npx @deepseek-ai/dsh@0.2.2-rc.5 web --host 127.0.0.1 --no-open
```

打开终端输出的登录链接，在 DSH 中配置你的模型即可开始。新建的独立 profile 不会覆盖原有 `~/.dsh`。

<details>
  <summary>使用 Docker</summary>

  ```bash
  docker compose -f templates/docker-compose.example.yml up --build -d
  docker compose -f templates/docker-compose.example.yml logs -f neot-web
  ```

  Compose 模板默认仅发布本机端口；完整镜像运行尚待端到端验证。详见[部署指南](docs/setup.md)。
</details>

还不想安装？[直接体验浏览器预览 ↗](https://yunhai-hu.github.io/neot-personal-assistant/) · [Hugging Face Space ↗](https://huggingface.co/spaces/Modujo-AI/neot-personal-assistant)。交互预览只使用模拟数据，不调用模型、真实记忆、远程机器或语音服务。

## 你自己的模型、记忆和算力

Neot 通过 Cordis 插件扩展 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)，不需要 Fork 上游，也不绑定某个模型供应商。

| 组件 | 职责 |
| :--- | :--- |
| **Neot** | 连续主对话、活动看板、工作档案、多机控制面、个性化界面 |
| **DeepSeek Harness** | Agent 运行时、模型、工具、子会话和定时任务 |
| **EverOS / Organizer** | 可选的长期记忆、会话话题和偏好整理 |
| **Worker / ASR / TTS** | 可选的外部工作节点及语音服务 |

模型、记忆与语音引擎按需独立部署。公开版本不包含私人原生桌面客户端、生产配置或个人凭据。

## 文档

[安装及部署](docs/setup.md) &nbsp;·&nbsp; [架构与能力边界](docs/architecture.md) &nbsp;·&nbsp; [发布验证](docs/verification.md)

---

<p align="center">
  <sub>MIT License · <a href="LICENSE">许可</a> · <a href="THIRD_PARTY_NOTICES.md">上游与第三方致谢</a><br>
  独立社区项目，非 DeepSeek AI 或 EverMind AI 官方产品。</sub>
</p>
