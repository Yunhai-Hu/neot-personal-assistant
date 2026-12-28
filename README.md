# Neot Personal Assistant

简体中文 | [English](README.en.md) | [交互预览](https://yunhai-hu.github.io/neot-personal-assistant/) | [Hugging Face Space](https://huggingface.co/spaces/Modujo-AI/neot-personal-assistant)

Neot 是一个可以自己部署的个人 AI 助理。它在 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 上实现连续主对话、独立工作任务、多机协作和长期记忆，不需要 fork 上游，也不绑定某一个模型。

| | |
|---|---|
| ![主对话与活动看板](assets/screenshots/preview-light.png) | ![跨会话记忆](assets/screenshots/preview-dark-memory.png) |

[在线预览](https://yunhai-hu.github.io/neot-personal-assistant/) 使用同一套前端和模拟数据。可以体验界面，不会调用真实 Agent、记忆、远程机器或语音服务。

## 一个主对话，多个独立工作任务

- **Focus Mode**：日常交流保留在主对话。耗时任务可以派发到独立子会话和工作目录，主对话继续接收新消息。主对话提供实时进度提示，工具、思考及中间答复可展开查看，完成后结果回流。
- **活动看板**：一个任务对应一个工作档案，区分运行、需要关注、完成和待清理等状态；记录摘要、里程碑、机器、子会话和文件。长期项目可关联已有目录，临时任务有独立生命周期。
- **伴随抽屉**：活动、定时任务、跨会话记忆、工作区文件预览、个性设置；通过 `#` 引用会话、档案和文件。支持消息复制、引用回复、反应、浅色与深色主题和移动端输入框。
- **多机协作**：宿主节点自带控制面，可注册主动连接的 Worker，根据能力和既有任务选择机器并恢复对应子会话。不同机器隔离工作目录。外部节点可以主动运行[独立 Worker](docs/setup.md)，不能仅凭打开网页获得本机权限。
- **长期记忆**：接入 [EverOS](https://github.com/EverMind-AI/EverOS) 后展示 Profile、Episode 和检索结果；上游插件负责采集、召回和提炼。可另配后台 Organizer 整理会话的话题和偏好；不用配置也能运行核心助理。
- **语音通话**：可选 ASR/TTS 桥接，支持转写、语音轮次检测、流式朗读以及 Agent 控制挂断、暂停和音色等操作。需要兼容的本地语音服务。

## 从零开始

需要 Git、**Node.js ≥24.9.0**。当前生产基线为 DSH **0.2.2-rc.5**，暂不要直接使用未验证的 0.3/0.4 版本。

```bash
git clone https://github.com/Yunhai-Hu/neot-personal-assistant.git
cd neot-personal-assistant

# 单独的 DSH 数据目录，不覆盖已有 ~/.dsh
export DSH_HOME="$HOME/.neot-dsh"
./scripts/install-local.sh
npx @deepseek-ai/dsh@0.2.2-rc.5 web --host 127.0.0.1 --no-open
```

打开终端输出的登录链接，在 DSH 中配置你想使用的模型（DeepSeek、OpenAI-compatible 或本地模型）。已有模型配置也可手动合并，新 profile 无需复制你的旧凭据。

安装器会链接插件、生成配置和首次使用的 Agent 指引，保留 DSH 标准、PTC 和 Cordis 三种模式的原生工具。已有配置不会被覆盖。完整模型配置、已有 profile 迁移、Docker、记忆和语音见[安装及部署指南](docs/setup.md)。

## 运行拓扑

```text
浏览器 / 移动浏览器
        │ 认证 Web UI + API
Neot + DeepSeek Harness（Agent、主会话、调度、工具）
        ├─ 工作档案、子会话、文件、定时任务
        ├─ 可选 Organizer：会话归档和话题索引
        ├─ 可选 EverOS：跨会话记忆
        ├─ 可选 ASR / TTS：语音服务
        └─ 可选 Worker：远程工作节点（主动连接）
```

核心 Web 插件和后端控制面在本仓库。模型服务、EverOS 引擎和语音引擎独立安装；原部署的原生桌面客户端、专有设备配置和模型凭据不随开源版本分发。详见[功能边界与架构](docs/architecture.md)。

## 文档

- [安装、模型与 Docker](docs/setup.md)
- [功能、数据流与控制面](docs/architecture.md)
- [发布前验证](docs/verification.md)

## 许可

Neot 使用 [MIT License](LICENSE)。DeepSeek Harness 与 EverOS 仍由各自上游提供，第三方许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。本项目为独立社区项目，非上游官方产品。
