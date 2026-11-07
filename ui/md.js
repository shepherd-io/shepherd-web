/* 极小的 Markdown 渲染器 —— 只做对话框里真正会出现的那些语法。
 *
 * 硬约束：先转义，再识别。任何输入都不能变成可执行的 HTML。
 * 支持的语法：代码块 / 行内代码 / 加粗 / 斜体 / 删除线 / 标题 / 列表 / 引用 / 分隔线 / 链接。
 * 故意不支持：表格、图片、HTML 内联、脚注 —— 这些在聊天气泡里既不好看也不安全。
 */
(function () {
  'use strict';

  const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ENT[c]);

  const LINK = '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>';

  // 输入必须已经过 esc()
  function inline(s) {
    let out = s;
    out = out.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    out = out.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
    out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    out = out.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, LINK);
    // 裸链接（避免重复处理已经在 <a href> 里的）
    out = out.replace(/(^|[\s(（])(https?:\/\/[^\s<)）]+)/g, (m, pre, url) =>
      pre + '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + url + '</a>');
    return out;
  }

  function render(src) {
    const text = String(src == null ? '' : src).replace(/\r\n?/g, '\n');
    const lines = text.split('\n');
    const html = [];
    let i = 0;
    let listType = null;
    let para = [];

    const flushPara = () => {
      if (!para.length) return;
      html.push('<p>' + para.map((l) => inline(esc(l))).join('<br>') + '</p>');
      para = [];
    };
    const closeList = () => {
      if (!listType) return;
      html.push('</' + listType + '>');
      listType = null;
    };

    while (i < lines.length) {
      const line = lines[i];

      // 代码块
      const fence = /^\s*```([A-Za-z0-9+#._-]*)\s*$/.exec(line);
      if (fence) {
        flushPara();
        closeList();
        const buf = [];
        i += 1;
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
          buf.push(lines[i]);
          i += 1;
        }
        i += 1; // 跳过结束的 ```
        const cls = fence[1] ? ' class="lang-' + esc(fence[1]) + '"' : '';
        html.push('<pre><code' + cls + '>' + esc(buf.join('\n')) + '</code></pre>');
        continue;
      }

      // 空行
      if (/^\s*$/.test(line)) {
        flushPara();
        closeList();
        i += 1;
        continue;
      }

      // 标题：## → h4（气泡里不需要更大的字号）
      const h = /^(#{1,4})\s+(.*)$/.exec(line);
      if (h) {
        flushPara();
        closeList();
        const lv = Math.min(4, h[1].length) + 2;
        html.push('<h' + lv + '>' + inline(esc(h[2])) + '</h' + lv + '>');
        i += 1;
        continue;
      }

      // 分隔线
      if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
        flushPara();
        closeList();
        html.push('<hr>');
        i += 1;
        continue;
      }

      // 列表
      const ul = /^\s*[-*+]\s+(.*)$/.exec(line);
      const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
      if (ul || ol) {
        flushPara();
        const want = ul ? 'ul' : 'ol';
        if (listType !== want) {
          closeList();
          html.push('<' + want + '>');
          listType = want;
        }
        html.push('<li>' + inline(esc((ul || ol)[1])) + '</li>');
        i += 1;
        continue;
      }

      // 引用
      const q = /^\s*>\s?(.*)$/.exec(line);
      if (q) {
        flushPara();
        closeList();
        html.push('<blockquote>' + inline(esc(q[1])) + '</blockquote>');
        i += 1;
        continue;
      }

      para.push(line);
      i += 1;
    }

    flushPara();
    closeList();
    return html.join('');
  }

  const api = { render: render, esc: esc };
  if (typeof window !== 'undefined') window.ShellMD = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
