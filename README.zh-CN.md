# shepherd-web

**[English](README.md) | 中文**

Shepherd 的默认 Web 壳。它提供会话列表、消息流、垂类面板槽，以及登录页和移动端两级布局。

交付物只有**静态 UI 资源**，不包含服务端、垂类或平台适配代码。

## 它是什么

- **静态壳** —— 纯 HTML、CSS、JavaScript，由内核提供静态服务，不需要再部署第二个服务。
- **HTTP/SSE 客户端** —— 只通过 HTTP 和 Server-Sent Events 与内核通信，不 import 内核 Python 代码。
- **面板宿主** —— 垂类只提供面板，壳体把它加载到右侧 iframe。
- **主题感知** —— 支持跟随系统、跟随时间，或固定浅色/深色。

## 它不是什么

- 不是独立 Web 应用：需要 Shepherd 的 Web runner 才能起来。
- 不承载垂类业务逻辑：垂类逻辑放在自己的面板里。
- 不包含游戏：壳里没有游戏，也没有游戏专用代码。

## 快速开始

在 Shepherd 检出里，把 Web runner 指向本目录：

```bash
WEB_UI_DIR=/srv/shepherd-web \
  python -m shepherd.plugins.platforms.web.runner --port 8800
```

也可以显式传目录：

```bash
python -m shepherd.plugins.platforms.web.runner --port 8800 --ui-dir /srv/shepherd-web
```

然后打开 `http://localhost:8800`。runner 启动时会读 `shell.json`：

- `api_version` 与内核一致 → 使用这份壳。
- 版本不一致、文件缺失或路径不对 → 内核回落到自带壳，并在日志和 `GET /api/ui` 里说明原因。

```bash
curl -s localhost:8800/api/ui
```

## 目录

```
shell.json            壳契约：api_version 与依赖的接口
ui/
  index.html          顶栏、会话列表、对话流、右侧 iframe
  app.js              页签、对话、SSE、搜索、账号菜单、移动端布局
  md.js               小型 Markdown 渲染器（先转义再加标签）
  base.css            布局与设计变量
  theme.css           浅色与深色配色
  theme.js            在 CSS 绘制前应用已保存的主题
  login.html          登录页
  login.css
  login.js
  panel_default.html  没有垂类时的默认面板
```

## 契约

`shell.json` 是壳与内核集成面的唯一真源：

- `api_version` 表示契约版本。
- `endpoints` 列出壳会调用的内核路由。
- `ui` 指向资源目录。

接口变化时先改 `shell.json`，再改两边代码。删除、重命名已有接口或改变字段含义时递增 `api_version`；只加字段不需要升版本。

## 开发注意事项

- 资源路径保持相对（`ui/...`、`panel/...`），这样挂在 `/` 或 `/app/` 这类子路径下都不会 404。
- 右侧槽位永远是 `<iframe id="panel">`；垂类替换它的内容，不复制壳。
- 垂类有自己的配色，暂不自动跟随外壳主题。
- `index.html` 里的 CSS/JS 带 `?v=N`。改过 `base.css`、`theme.css`、`app.js` 或 `md.js` 后必须递增对应版本，否则浏览器（尤其 iOS Safari）可能继续使用旧文件。
- 移动端是两级结构（列表或对话），不是三栏压缩。

## 贡献

开 PR 前请读 [CONTRIBUTING.md](CONTRIBUTING.md)。推送前跑共享红线扫描：

```bash
bash scripts/prepush-redline-check.sh . origin/main
```

私有词表放在仓库外，用 `REDLINE_PRIVATE_PATTERNS` 指向它。不要提交凭据、平台 ID 或绝对 home 路径。

安全漏洞请走私密渠道，见 [安全策略](SECURITY.md)，不要开公开 issue。

## 许可证

[MIT](LICENSE)
