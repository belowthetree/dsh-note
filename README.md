# dsh-floating-note

[English](README.en.md) | **简体中文**

一个悬浮在 DeepSeek Harness 聊天界面上的笔记面板。把可复用的提示词和片段放在输入框旁边，点一下即可填入当前对话。

- npm：`@belowthetree/dsh-floating-note`
- 仓库：<https://github.com/belowthetree/dsh-note>
- 许可证：MITNC-1.0

## 特性

- 悬浮面板可拖动，展开态和折叠态都支持；位置会被记住。
- 支持新增、编辑和删除笔记；每张卡片提供「编辑」「删除」「填写」。
- 「填写」会把笔记放入当前对话的输入框：空输入框直接填入，普通草稿另起一段追加；带引用卡片、引用文字或命令的结构化草稿则插入到光标处，保证这些结构不被破坏。
- 界面支持中英文；笔记只保存在本地，模型无法读取。

## 安装

### 从 npm 安装

请安装到 DSH 的 profile 中，而不是任意项目。

1. 在 DSH 中打开 **插件 → 添加插件**。
2. 输入 `@belowthetree/dsh-floating-note` 并安装。

也可以在终端将它加入 desktop profile：

```sh
dsh plugin --profile desktop add @belowthetree/dsh-floating-note
```

把 `desktop` 换成你的 profile 名称。如果 registry 上还没有这个包，请使用下面的源码安装。

### 从源码安装

```sh
git clone https://github.com/belowthetree/dsh-note.git
```

然后在 **插件 → 添加插件** 中选择克隆下来的 `dsh-note` 目录。无需构建。

## 用法

| 位置 | 操作 |
|---|---|
| 标题栏 | 拖动标题栏移动面板；聚焦左侧 grip 后可用方向键微调 |
| 标题栏 | `+` 新建笔记；箭头按钮收起面板 |
| 折叠胶囊 | 拖动移动；点击展开；聚焦后可用方向键微调 |
| 编辑器 | 保存、关闭（保留草稿）或取消（丢弃本次编辑） |
| 卡片 | 「编辑」原地更新；「删除」需要再点一次确认；「填写」填入输入框 |

`Ctrl/Cmd+Enter` 保存。`Esc` 对新建笔记会保留草稿；编辑模式下则取消编辑。
方向键每次移动面板或胶囊 16px，按住 Shift 为 48px。
编辑时只显示「保存」和「取消」——「保存」会原地更新现有卡片。
打开设置或其他中央面板时，本面板会隐藏。

## 存储

笔记、草稿和面板位置都保存在当前浏览器配置的 localStorage 中，键名形如 `dsh-note.*`。Host 端不存储任何内容，模型无法读取这些笔记；清除页面的站点数据会将它们一并删除。

## 开发

| 文件 | 作用 |
|---|---|
| `client.js` | 面板、编辑器、卡片、输入框桥接与界面文案 |
| `index.js` | 空的 Host 半边；功能完全在浏览器端 |
| `cordis.patch.yml` | Bundle 加载器行 |
| `locale/`、`docs/`、`icon.svg` | 插件元数据、详情图与图标 |

`client.js` 是纯 JavaScript，无需构建。可用下面的命令检查改动：

```sh
node --check client.js
```

修改以链接方式安装的本地副本后，在「插件」中重新加载该行，或刷新页面。

## 许可证

[MIT + NO CLAUDE License (MITNC-1.0)](LICENSE)
