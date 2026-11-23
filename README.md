# shepherd-web · 牧羊人的基础 Web 界面

牧羊人的「脸」。左栏会话列表、中间对话流、右栏面板槽，外加登录页与移动端两级结构。

**垂类不复制这个仓库** —— 它们只交一张面板，由内核填进右栏。

## 它是什么 / 不是什么

- **是**：纯静态资源（HTML/CSS/JS）。不 import 内核，只通过 HTTP/SSE 跟内核说话。
- **不是**：不是第二个服务，不是垂类，不含任何平台适配代码（适配在内核）。

## 目录

```
shell.json        壳契约：api_version + 它依赖的接口
ui/
  index.html      壳：顶栏 / 左栏 / 中栏 / 右栏 iframe
  app.js          页签、对话、SSE、搜索、账号菜单、移动端两级切换
  md.js           极小的 Markdown 渲染器（先转义再加标签）
  base.css        布局与设计系统（CSS 变量）
  theme.css       默认配色
  login.html      登录页
  login.css
  login.js
  panel_default.html  没有垂类时的默认右栏
```

## 怎么用

内核支持外部壳，两种方式等价：

```bash
# 方式一：环境变量
WEB_UI_DIR=/srv/shepherd-web \
  python -m shepherd.plugins.platforms.web.runner --port 8800

# 方式二：命令行
python -m shepherd.plugins.platforms.web.runner --port 8800 --ui-dir /srv/shepherd-web
```

内核启动时会读 `shell.json`：

- `api_version` 与内核一致 → 用这份壳
- 版本不一致 / 缺文件 / 路径不对 → **回落内核自带的壳**，并在日志与 `GET /api/ui` 里说明原因

```bash
curl -s localhost:8800/api/ui
# {"ok":true,"source":"external","api_version":1,"name":"shepherd-web","version":"0.1.0","path":".../ui"}
```

## 顶栏与账号

- 左上角是**头像 + 用户名**（不是产品名）。点它开账号菜单：换头像 / 恢复默认 / 退出登录（红色 + 二次确认）
- 头像支持上传，压到 128×128 存在浏览器 `localStorage`（键 `sh_avatar:<用户名>`），不上传服务器
- 右上角是**搜索**：搜会话名、每个会话的最后一条、以及当前对话里已加载的消息
- 聊天内容按 Markdown 渲染（`ui/md.js`）：先整体转义再加标签，`<script>` 之类只会显示成文字

## 外观

设置入口在账号菜单里（头像 → 设置…），支持四种：

- **跟随系统** —— 读 `prefers-color-scheme`，系统切换时实时跟随
- **跟随时间** —— 6:00–18:00 走浅色，其余走深色，每分钟重算
- **浅色 / 深色** —— 固定

选择存在 `localStorage: sh_appearance`。`ui/theme.js` 在 CSS 之前加载并先把 `data-theme` 打到 `<html>` 上，所以刷新不会先闪一下深色。调色板在 `theme.css`：`:root` 是深色，`:root[data-theme="light"]` 是浅色，两套变量名完全一致。

⚠️ 垂类面板（iframe）有自己的配色，**暂时不跟随外壳主题** —— 亮色外壳里右边仍是深色画布，这需要垂类自己接 `context.theme` 才行，还没做。

## 改完记得升版本号

`index.html` 里 CSS/JS 都带 `?v=N`。改了 `base.css` / `theme.css` / `app.js` / `md.js` 必须把对应的 `v` 加一，否则浏览器（尤其 iOS Safari）会继续用旧文件，改了半天不生效。

## 契约

壳调用的每个接口都写在 `shell.json` 的 `endpoints` 里。改动接口时先改这里，再改两边代码 —— 这份文件是唯一硬约定。

`api_version` 什么时候 +1：**删掉或改名一个已有接口、改字段含义**。只加字段不升版本。

## 改这份壳之前

- 所有资源路径保持**相对**（`ui/…`、`panel/…`）：壳要能挂在 `/`、也能挂在 `/app/`
- 右栏永远是 `<iframe id="panel">`，垂类靠它替换；不要把垂类逻辑写进壳里
- iOS 输入框是 `textarea` + `enterkeyhint="send"`，别换回 `input`
- 移动端是两级结构（列表 / 对话二选一），不是三栏压缩

## 仓库标配：提交前红线检查

本仓库带 `pre-push` hook：推送前自动跑 `scripts/prepush-redline-check.sh`，
未推送提交里出现凭据 / 真实平台 ID / 绝对 home 路径等红线时**直接拒绝 push**。

克隆后装一次（每个仓库一次）：

```bash
bash scripts/install-git-hooks.sh
```

它会设置 `core.hooksPath=.githooks`。验证：`git config --get core.hooksPath`。
私有词表不进仓库，用 `REDLINE_PRIVATE_PATTERNS` 指向仓库外的文件；没有加载
私有词表时脚本会明确提示「仅运行通用规则」。

## 许可

待定。
