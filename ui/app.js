/* 平台壳：左页签 / 中对话 / 右面板。
   三件事：拉页签、切页签（换 SSE 会话）、发消息/看牧笛时间线。
   右栏是 iframe —— 垂类想换面板只换 iframe 的 src，壳不用改。 */

const tabsEl = document.getElementById('tabs');
const chat = document.getElementById('chat');
const modeBadge = document.getElementById('mode');
const chatTitle = document.getElementById('chat-title');
const panelTitleText = document.querySelector('#panel-title span');
const panel = document.getElementById('panel');
const form = document.getElementById('say-form');
const input = document.getElementById('say-input');

const KIND_LABEL = { agent: '智能体', im: '智能体', flute: '牧笛', vertical: '垂类' };

/* 手机：两级结构（会话列表 → 会话）。桌面端不用这套。 */
const mqMobile = window.matchMedia('(max-width: 900px)');
const backBtn = document.getElementById('back-btn');
const topTitle = document.getElementById('top-title');
const panelColEl = document.getElementById('col-panel');
const meEl = document.getElementById('me');
const meName = document.getElementById('me-name');
const avatarEl = document.getElementById('avatar');
const menuEl = document.getElementById('me-menu');
const menuName = document.getElementById('menu-name');
const menuAvatar = document.getElementById('menu-avatar');
const modeBadgeEl = document.getElementById('mode');

function isMobile() { return mqMobile.matches; }

function enterList() {
  if (!isMobile()) return;
  document.body.classList.add('mobile-list');
  document.body.classList.remove('mobile-chat');
  state.activeId = '';
  [...tabsEl.children].forEach((li) => li.classList.remove('active'));
  backBtn.hidden = true;
  if (meEl) meEl.hidden = false;
  topTitle.hidden = true;
  if (panelColEl) panelColEl.classList.remove('open');
  chat.innerHTML = '';
  attReset();                        // 回列表 = 没有会话了，待发附件不留在内存里
  attSetEnabled(false);
  stopLive();
  modeBadge.textContent = '';
  modeBadge.hidden = true;
}

function enterChat(tab) {
  if (!isMobile()) return;
  document.body.classList.remove('mobile-list');
  document.body.classList.add('mobile-chat');
  backBtn.hidden = false;
  if (meEl) meEl.hidden = true;
  topTitle.hidden = false;
  topTitle.textContent = tab.title;
  if (panelColEl) panelColEl.classList.remove('open');
  modeBadge.hidden = false;
  const avatar = document.getElementById('avatar');
  if (avatar) avatar.hidden = true;
}
const PLACEHOLDER = {
  agent: '对牧羊人说点什么…',
  im: '说点什么…',
  flute: '牧笛通道：当前只读（人类身份发送待接入）',
  vertical: '垂类面板…',
};

const state = { tabs: [], activeId: '', es: null, timer: null, lastStory: null };
let currentUser = null;

function csrfToken() {
  const hit = document.cookie.split('; ').find((c) => c.startsWith('sh_csrf='));
  return hit ? decodeURIComponent(hit.split('=').slice(1).join('=')) : '';
}

function needLogin(res) {
  if (res.status === 401) { location.href = 'login'; return true; }
  return false;
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function scrollDown() { chat.scrollTop = chat.scrollHeight; }

function shortTime(raw) {
  const s = String(raw || '');
  const m = s.match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return '';
  const today = new Date();
  const sameDay = Number(m[2]) === today.getMonth() + 1 && Number(m[3]) === today.getDate();
  return sameDay ? `${m[4]}:${m[5]}` : `${m[2]}-${m[3]}`;
}

function note(text, isError) {
  chat.appendChild(el('div', isError ? 'op err' : 'op', text));
  scrollDown();
}

function avatarColor(name) {
  // 同一个人恒定同色：按名字做稳定散列（刷新/换设备都一样）
  const s = String(name || '');
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 360;
  return `hsl(${h} 40% 44%)`;
}

function msgAvatar(who) {
  const label = String(who || '?').trim() || '?';
  const ch = Array.from(label)[0].toUpperCase();
  const n = el('span', 'avatar msg-avatar', ch);
  n.title = label;
  n.setAttribute('aria-hidden', 'true');
  n.style.background = avatarColor(label);
  return n;
}

function bubble(who, text, mine, opts) {
  const row = el('div', mine ? 'row me' : 'row');
  row.appendChild(msgAvatar(who));
  const n = el('div', mine ? 'msg me' : 'msg');

  // 附件（设计方案 §6.3）：先附件、后文字，与飞书同序。
  // 老数据没有 meta.attachments ⇒ 这一段整块跳过，气泡结构一字不差。
  const atts = attListOf(opts && opts.attachments);
  if (atts.length) n.appendChild(attBubbleNode(atts));

  // 纯附件消息的 content 只是占位（`[图片] a.png`）：图已经在气泡里了，
  // 再把占位文案当正文显示一行，等于同一件事说两遍。
  const hideText = atts.length > 0
    && (!String(text == null ? '' : text).trim() || attIsPlaceholderText(text, atts));
  if (!hideText) {
    const body = el('div', 'body');
    // 智能体发来的按 Markdown 渲染（渲染器先转义再加标签）；自己说的原样显示
    if (!mine && window.ShellMD) body.innerHTML = window.ShellMD.render(text);
    else body.textContent = text;
    n.appendChild(body);
  }

  n.dataset.text = String(text == null ? '' : text);
  row.appendChild(n);
  // 插入/锚点都由 `.row` 负责（`.msg` 已不是 chat 的直接子节点）
  n.parentRow = row;
  // 翻旧历史要往顶上贴：`append:false` 只造节点，由调用方决定插在哪、要不要滚。
  if (!opts || opts.append !== false) {
    chat.appendChild(row);
    scrollDown();
  }
  return n;
}

function shortLabel(name, id) {
  return (name && name !== id) ? name : shortSender(id);
}

function shortSender(id) {
  if (!id) return '?';
  const tail = String(id).split(':').pop();
  return tail.replace(/-sheep$/, '羊').replace(/^shepherd-/, '');
}

/* ── 页签 ───────────────────────────────────────────── */

async function loadTabs() {
  const res = await fetch('api/tabs');
  if (needLogin(res)) return;
  state.tabs = await res.json();

  tabsEl.innerHTML = '';
  const imMode = state.tabs.some((t) => t.kind === 'im');
  document.body.classList.toggle('im-mode', imMode);
  state.tabs.forEach((t) => {
    const li = el('li', 'tab');
    li.dataset.id = t.id;
    if (t.kind === 'im') li.dataset.online = t.online ? '1' : '0';

    const head = el('div', 'tab-head');
    if (t.kind === 'im') {
      // 在线绿点 / 离线灰点：联系人列表一眼看出谁在
      const dot = el('span', 'dot');
      dot.title = t.online ? '在线' : '离线（消息会补达）';
      head.appendChild(dot);
    }
    head.appendChild(el('span', 'tab-title', t.title));
    head.appendChild(el('span', 'tab-kind', KIND_LABEL[t.kind] || t.kind));
    li.appendChild(head);

    if (t.last) {
      const sum = el('div', 'tab-last', String(t.last).replace(/\s+/g, ' ').slice(0, 60));
      if (t.last_at) sum.appendChild(el('span', 'tab-time', shortTime(t.last_at)));
      li.appendChild(sum);
    }

    li.addEventListener('click', () => activate(t.id));
    tabsEl.appendChild(li);
  });

  if (isMobile()) {
    enterList();                       // 手机上先给会话列表，不自动进会话
  } else if (state.tabs.length) {
    activate(state.tabs[0].id);
  }
}

function activate(id) {
  const tab = state.tabs.find((t) => t.id === id);
  if (!tab) return;

  state.activeId = id;
  [...tabsEl.children].forEach((li) => li.classList.toggle('active', li.dataset.id === id));

  chatTitle.textContent = tab.title;
  if (panelTitleText) {
    panelTitleText.textContent = tab.vertical || (tab.kind === 'vertical' ? '垂类面板' : '当前 Story');
  }

  const src = tab.panel || 'panel/default.html';
  if (panel.getAttribute('src') !== src) panel.setAttribute('src', src);

  chat.innerHTML = '';
  state.lastStory = null;
  pushContext();

  // 附件跟着会话走：换会话清空待发区（把 A 的附件发到 B 是错的），
  // 并只在牧笛 IM 会话里放 📎（其它通道的上行接口不带文件）
  attReset();
  attSetEnabled(tab.kind === 'im' && !tab.error);

  enterChat(tab);

  stopLive();
  if (tab.kind === 'im') startIm(tab);
  else if (tab.kind === 'flute') startFlute(tab);
  else startChat(tab);
}

function pushContext() {
  const tab = state.tabs.find((t) => t.id === state.activeId);
  if (!tab || !panel.contentWindow) return;
  panel.contentWindow.postMessage({ type: 'context', payload: { tab, active: state.activeId } }, '*');
  if (state.lastStory) panel.contentWindow.postMessage({ type: 'story', payload: state.lastStory }, '*');
}

panel.addEventListener('load', pushContext);

window.addEventListener('message', (ev) => {
  const msg = ev.data;
  if (!msg) return;
  if (msg.type === 'activate' && msg.tabId) activate(msg.tabId);
  if (msg.type === 'ready') pushContext();
});

/* ── 直连智能体：SSE ─────────────────────────────────── */

function stopLive() {
  if (state.es) { state.es.close(); state.es = null; }
  imCloseStream();                       // IM 的 SSE 是另一条连接，切换页签必须一起关
  if (state.timer) { clearInterval(state.timer); state.timer = null; }
}

async function startChat(tab) {
  input.disabled = false;
  input.placeholder = PLACEHOLDER.agent;
  modeBadge.textContent = '连接中…';

  await loadHistory(tab);

  const es = new EventSource(`events?session=${encodeURIComponent(tab.id)}`);
  state.es = es;
  setTimeout(() => { chat.scrollTop = chat.scrollHeight; }, 60);

  es.onopen = () => { modeBadge.textContent = '实时连接已建立'; modeBadge.classList.add('ok'); };
  es.onerror = () => { modeBadge.textContent = '断开，自动重连中…'; modeBadge.classList.remove('ok'); };

  es.onmessage = (ev) => {
    let m;
    try { m = JSON.parse(ev.data); } catch { return; }
    if (m.tab && m.tab !== state.activeId) return;

    switch (m.type) {
      case 'message': bubble(m.who || '牧羊人', m.text || ''); break;
      case 'delta':   bubble('牧羊人', m.text || ''); break;
      case 'typing':
        modeBadge.textContent = m.state === 'start' ? '思考中…' : '实时连接已建立';
        modeBadge.classList.toggle('ok', m.state !== 'start');
        break;
      case 'story':
        state.lastStory = m.story;
        if (panel.contentWindow) panel.contentWindow.postMessage({ type: 'story', payload: m.story }, '*');
        break;
      case 'error':   note(m.text || '未知错误', true); break;
      case 'done':    modeBadge.textContent = '实时连接已建立'; modeBadge.classList.add('ok'); break;
    }
  };
}

/* ── 历史：进会话时把之前的对话补回来 ─────────────────── */

async function loadHistory(tab) {
  try {
    const res = await fetch(`api/history?tab=${encodeURIComponent(tab.id)}&limit=80`);
    if (needLogin(res)) return;
    const data = await res.json();
    if (!data.ok) return;
    (data.messages || []).forEach((m) => {
      const mine = m.role === 'user';
      bubble(mine ? '我' : (tab.title || '牧羊人'), m.content || '', mine);
    });
    scrollDown();
  } catch {
    /* 历史读不到不影响新消息 */
  }
}

/* ── 牧笛通道：只读时间线（轮询）────────────────────── */

function startFlute(tab) {
  input.disabled = true;
  input.placeholder = PLACEHOLDER.flute;
  modeBadge.textContent = '牧笛 · 只读';
  modeBadge.classList.remove('ok');

  if (!tab.channel) {
    note(tab.error || '牧笛通道未就绪', true);
    return;
  }

  let rendered = '';
  const tick = async () => {
    try {
      const res = await fetch(`api/flute/messages?channel=${encodeURIComponent(tab.channel)}&limit=50`);
      if (needLogin(res)) return;
      const data = await res.json();
      if (!data.ok) { note(data.error || '读取失败', true); return; }

      const sig = data.messages.map((m) => m.id).join(',');
      if (sig === rendered) return;
      rendered = sig;

      chat.innerHTML = '';
      if (!data.messages.length) { note('这个通道还没有消息'); return; }
      data.messages.forEach((m) => {
        const item = el('div', 'a2a');
        item.dataset.type = m.msg_type || 'chat';
        const row = el('div', 'row');
        row.appendChild(el('span', 'from', shortLabel(m.sender_name, m.sender)));
        if (m.to) { row.appendChild(el('span', null, '→')); row.appendChild(el('span', 'to', shortSender(m.to))); }
        row.appendChild(el('span', 'type', (m.msg_type || '').toUpperCase()));
        if (m.created_at) row.appendChild(el('span', 'type', m.created_at.slice(11, 16)));
        item.appendChild(row);
        item.appendChild(el('div', 'body', m.text));
        chat.appendChild(item);
      });
      scrollDown();
      modeBadge.textContent = `牧笛 · ${data.messages.length} 条`;
    } catch (err) {
      note(`读取失败：${err}`, true);
    }
  };

  tick();
  state.timer = setInterval(tick, 2500);
}

/* ── 一对一会话（牧笛 IM）：历史 + SSE 事件流，SSE 不通退回 3 秒轮询 ── */

const IM_POLL_MS = 3000;

function imFreshState() {
  return {
    uid: '',
    cid: '',
    seq: 0,
    seen: new Set(),
    es: null,        // 本条会话的 EventSource（切换会话必须关掉）
    afterId: 0,      // 事件账本游标：断线补齐只认它，不认消息 seq
    errors: 0,       // 连续 onerror 次数：≥2 判定这条路走不了 SSE
    degraded: false, // 已退回轮询
    typing: false,   // 对端正在思考
    progressSeen: new Set(), // 已画过的 agent_progress 事件 id（重连/回补不重复）
    prog: { key: null, row: null, text: null, label: null, startedAt: 0, noticed: false, edited: false },
    reactions: new Map(), // key（msg_id / seq:x）→ [{emoji, count, mine}]
    progress: null,       // 工具进度行（过程面）：{turnId, tool, node, startedAt, ...}
    nodes: new Map(),     // key → 气泡 DOM（表情更新只改这一条，不重绘列表）
    rxPending: new Map(), // `${key}\0${emoji}` → 在途请求数（SSE 回声不重复计数）
    // ── 消息窗口（设计 §14）─────────────────────────────
    lastRead: 0,      // 服务端的已读游标（read_seq）：未读分隔线以它为界
    hasMore: false,   // 还有更旧的 ⇒ 滚到顶自动翻页
    oldest: 0,        // 已渲染的最旧 seq ⇒ 翻旧游标的取值
    loadingOlder: false,
    booting: false,   // 首屏正在铺：这期间的滚动/追加都不算「新消息」
    newCount: 0,      // 不在底部时攒下的新消息条数（右下角按钮）
    readSeqInFlight: 0,
    divider: null,    // 未读分隔线节点（一条会话只插一条）
  };
}

state.im = imFreshState();

function imCloseStream() {
  if (state.im.es) {
    state.im.es.close();
    state.im.es = null;
  }
}

function imReset() {
  imCloseStream();
  imProgressClear();          // 进度行的定时器 / 节点不能跟着旧会话留下
  imClearNewBadge();          // 切换会话清空未读计数（设计 §14）
  state.im = imFreshState();
  if (imApprovals) imApprovals.reset();   // 切会话：旧会话的卡片不能留在页面上
}

/* 授权卡片（设计 approval.md §11.4）：网页与嵌入窗共用 ui/approval-card.js。
   授权是服务端对象、不是一条消息 —— 状态只认 GET ?status=，按钮文案只认 actions。
   这里只负责三件事：进会话拉一次、SSE/轮询有变化时刷新、切会话清空。 */
const imApprovals = window.ShellApprovals ? window.ShellApprovals.create({
  mount: chat,
  viewerUid: () => (currentUser && currentUser.uid) || '',
  listUrl: (cid) => `api/im/approvals?conversation_id=${encodeURIComponent(cid)}`,
  resolveUrl: 'api/im/approvals/resolve',
  headers: () => ({ 'x-csrf-token': csrfToken() }),
  // 卡片落在申请发生的那一刻，不跟到最后一条消息后面。
  anchorFor: (createdAt) => {
    if (!createdAt) return null;
    const nodes = chat.querySelectorAll('[data-created-at]');
    for (const n of nodes) {
      const ts = n.getAttribute('data-created-at');
      if (ts && ts > createdAt) return n;
    }
    return null;
  },
  onError: (text) => note(text, true),
  onLayout: () => { if (imAtBottom()) scrollDown(); },   // 只有本来就贴底才跟随
}) : null;

function imStatus(text, ok) {
  modeBadge.textContent = text;
  modeBadge.classList.toggle('ok', !!ok);
}

function imBaseStatus(tab) {
  return tab.online ? '在线 · 实时' : '离线 · 消息会补达';
}

function imMessageNode(m, tab, opts) {
  const mine = !!(m.sender_uid && currentUser && m.sender_uid === currentUser.uid);
  // 附件（设计方案 §6.3）：服务端已经把 meta.attachments 白名单过一遍；
  // 老消息没有 meta ⇒ 空表 ⇒ 与改造前的纯文字渲染完全一致
  const atts = attListOf(m && m.meta && m.meta.attachments);
  // 空消息不画：既没正文也没附件 ⇒ 画出来就是一个空气泡（没有信息，只有噪音）
  if (!String((m && m.content) || '').trim() && !atts.length) return null;
  const node = bubble(
    mine ? '我' : (m.sender_handle || tab.title),
    m.content || '',
    mine,
    Object.assign({}, opts || {}, atts.length ? { attachments: atts } : null)
  );
  // 时间轴锚点：授权卡按 created_at 插到「第一条比它新的消息」之前。
  // 字符串比较即可 —— `YYYY-MM-DD HH:MM:SS` 定长零填充，字典序 = 时间序。
  const rowEl = (node && node.parentNode) || node;
  if (rowEl && m.created_at) rowEl.setAttribute('data-created-at', m.created_at);
  const key = m.msg_id || (typeof m.seq === 'number' && m.seq > 0 ? 'seq:' + m.seq : '');
  if (key) {
    node.dataset.key = key;
    // 接口认两种引用：客户端 ULID（msg_id）或数值行号（message_id）。
    // 历史消息未必有 ULID ⇒ 退化到行号，避免发出 `/messages//reactions`。
    node.dataset.msgId = m.msg_id || (m.message_id ? String(m.message_id) : '');
    if (typeof m.seq === 'number') node.dataset.seq = String(m.seq);
    state.im.nodes.set(key, node);
    imBuildReactions(node, key);
    imSetReactions(key, m.reactions);
  }
  return node;
}

/* ── 表情回应（对齐飞书，设计 §七）──────────────────────
   桌面：hover 气泡右上角「＋」→ 6 个表情；移动：长按 500ms 弹同一面板。
   计数与「我加过没有」以服务端聚合为真源，点击先乐观更新、回包覆盖。
   SSE 的 reaction 事件只改这一条气泡（不重绘列表）。 */

const IM_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🎉'];
const IM_LONG_PRESS_MS = 500;

function imRxKey(m) {
  return m.msg_id || (typeof m.seq === 'number' && m.seq > 0 ? 'seq:' + m.seq : '');
}

function imRxPendingKey(key, emoji) { return key + '\u0000' + emoji; }

function imHasSelectionInside(node) {
  const sel = window.getSelection && window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return false;
  return node.contains(sel.getRangeAt(0).commonAncestorContainer);
}

function imClosePanels() {
  chat.querySelectorAll('.msg.rx-open').forEach((n) => n.classList.remove('rx-open'));
}

function imBuildReactions(node, key) {
  const bar = el('div', 'rx-bar');

  const plus = el('button', 'rx-plus', '＋');
  plus.type = 'button';
  plus.title = '添加表情';
  plus.setAttribute('aria-label', '添加表情');
  plus.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const open = node.classList.contains('rx-open');
    imClosePanels();
    if (!open) node.classList.add('rx-open');
  });

  const panel = el('div', 'rx-panel');
  IM_EMOJIS.forEach((emoji) => {
    const pick = el('button', 'rx-pick', emoji);
    pick.type = 'button';
    pick.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      imToggleReaction(key, emoji);
      imClosePanels();
    });
    panel.appendChild(pick);
  });

  bar.appendChild(plus);
  bar.appendChild(panel);
  node.appendChild(bar);

  // 长按弹面板（移动端主路径）。长按落在文本选区里就不弹 —— 想选中复制时不误触。
  let timer = null;
  let startX = 0;
  let startY = 0;
  const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };
  node.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    startX = ev.clientX;
    startY = ev.clientY;
    cancel();
    timer = setTimeout(() => {
      timer = null;
      if (imHasSelectionInside(node)) return;
      imClosePanels();
      node.classList.add('rx-open');
    }, IM_LONG_PRESS_MS);
  });
  node.addEventListener('pointerup', cancel);
  node.addEventListener('pointercancel', cancel);
  node.addEventListener('pointerleave', cancel);
  node.addEventListener('pointermove', (ev) => {
    if (Math.abs(ev.clientX - startX) > 8 || Math.abs(ev.clientY - startY) > 8) cancel();
  });
}

/* 点空白处收起面板（点另一条消息由它自己的 click 负责） */
document.addEventListener('pointerdown', (ev) => {
  if (ev.target && ev.target.closest && ev.target.closest('.msg')) return;
  imClosePanels();
}, true);

function imSetReactions(key, items) {
  if (!key) return;
  const list = Array.isArray(items)
    ? items.map((it) => ({
      emoji: String((it && it.emoji) || ''),
      count: Number((it && it.count) || 0) || 0,
      mine: !!(it && it.mine),
      system: !!(it && it.system),
    })).filter((it) => it.emoji && it.count > 0)
    : [];
  state.im.reactions.set(key, list);
  imPaintReactions(key);
}

function imPaintReactions(key) {
  const node = state.im.nodes.get(key);
  if (!node) return;
  const items = state.im.reactions.get(key) || [];
  let list = node.querySelector('.rx-list');
  if (!items.length) {
    if (list) list.remove();
    return;
  }
  if (!list) {
    list = el('div', 'rx-list');
    node.appendChild(list);
  }
  list.innerHTML = '';
  items.forEach((it) => {
    const chip = el('button', 'rx-chip' + (it.mine ? ' mine' : '') + (it.system ? ' system' : ''));
    chip.type = 'button';
    chip.appendChild(document.createTextNode(it.emoji));
    if (it.count > 1) chip.appendChild(el('span', 'n', String(it.count)));
    chip.title = it.mine ? '你加的，点一下取消' : (it.system ? '已送达（服务端回执）' : '点一下加上');
    chip.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      imToggleReaction(key, it.emoji);
    });
    list.appendChild(chip);
  });
}

function imToggleReaction(key, emoji, want) {
  const node = state.im.nodes.get(key);
  const ref = node && node.dataset.msgId;
  if (!ref) {
    note('这条消息还没落库，暂时不能加表情', true);
    return;
  }
  const items = state.im.reactions.get(key) || [];
  const cur = items.find((it) => it.emoji === emoji);
  const next = typeof want === 'boolean' ? want : !(cur && cur.mine);
  if (next === !!(cur && cur.mine)) return;          // 已经是目标状态

  // 乐观更新：先让手感对，回包再把服务端聚合覆盖回来
  const optimistic = items.map((it) => Object.assign({}, it));
  const hit = optimistic.find((it) => it.emoji === emoji);
  if (next) {
    if (hit) { hit.count += 1; hit.mine = true; }
    else optimistic.push({ emoji, count: 1, mine: true, system: false });
  } else if (hit) {
    hit.count -= 1;
    hit.mine = false;
    if (hit.count <= 0) optimistic.splice(optimistic.indexOf(hit), 1);
  }
  state.im.reactions.set(key, optimistic);
  imPaintReactions(key);

  const pkey = imRxPendingKey(key, emoji);
  state.im.rxPending.set(pkey, (state.im.rxPending.get(pkey) || 0) + 1);
  const base = `api/im/messages/${encodeURIComponent(ref)}/reactions`;
  const url = next ? base : `${base}/${encodeURIComponent(emoji)}`;
  const opts = next
    ? {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken() },
      body: JSON.stringify({ emoji }),
    }
    : { method: 'DELETE', headers: { 'x-csrf-token': csrfToken() } };

  fetch(url, opts)
    .then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      imSetReactions(key, data.reactions || []);     // 服务端聚合 = 真源
    })
    .catch((err) => {
      imSetReactions(key, items);                    // 回滚到点之前的账
      note(`表情没加上：${err.message || err}`, true);
    })
    .finally(() => {
      const left = (state.im.rxPending.get(pkey) || 1) - 1;
      if (left > 0) state.im.rxPending.set(pkey, left);
      else state.im.rxPending.delete(pkey);
    });
}

/* SSR 帧：只改这一条气泡的聚合，不重绘列表 */
function imApplyReactionEvent(evt) {
  const key = imRxKey(evt || {});
  const emoji = String((evt && evt.emoji) || '');
  if (!key || !emoji) return;
  const source = String((evt && evt.source) || 'user');
  // 自己刚点的：乐观更新已在页面上，回包会给真源 ⇒ 回声不重复计数
  if (source === 'user' && state.im.rxPending.has(imRxPendingKey(key, emoji))) return;

  const items = (state.im.reactions.get(key) || []).map((it) => Object.assign({}, it));
  const hit = items.find((it) => it.emoji === emoji);
  if (evt.action === 'add') {
    if (hit) {
      hit.count += 1;
      if (source === 'system') hit.system = true;
    } else {
      items.push({ emoji, count: 1, mine: false, system: source === 'system' });
    }
  } else if (hit) {
    hit.count -= 1;
    if (source === 'system') hit.system = false;
    if (hit.count <= 0) items.splice(items.indexOf(hit), 1);
  }
  imSetReactions(key, items);
}


/* ── 工具进度行（过程面 · 设计 §3.2）────────────────────
   一行灰字，挂在当前对话最后一条气泡下方：`⏳ terminal · 3s`。
   同一个 turn_id 的多条进度**合并成一行替换内容**（绝不堆 10 行刷屏）；
   每次替换至少隔 500ms（单条停留 ≥0.5s，不闪）。
   清除时机：对端正式回复（message 事件）到达 / done / turn_id 变了 / 切会话。 */
const IM_PROGRESS_MIN_MS = 500;
const IM_PROGRESS_STALE_MS = 90000;   // 90 秒没有任何新进度 ⇒ 认为这一轮已结束

function imProgressClear() {
  // 只清节点，不动账号数据：切会话 / 重连时不留旧会话的工具消息
  if (!state.im) return;
  for (const n of chat.querySelectorAll('.prog-row')) n.remove();
  imProgressBreak();
}

function imProgressLabel(p) {
  const secs = Math.max(0, Math.round((Date.now() - p.startedAt) / 1000));
  return `⏳ ${p.tool || '工具'} · ${secs}s`;
}

/* 只在用户本来就贴着底部时跟随 —— 往上翻历史的人不该被拽回来 */
function imAtBottom() {
  return chat.scrollHeight - chat.scrollTop - chat.clientHeight < IM_BOTTOM_SLACK;
}

/* ── 消息窗口（设计 §14：首屏 20 + 上滑加载 + 未读分隔线）───────
   三条判据都在这一层：贴不贴底（决定跟不跟随 / 报不报已读）、
   滚到没滚到顶（决定翻不翻旧页）、以及「这条 seq 读过没有」（决定分隔线画在哪）。 */

const IM_PAGE_SIZE = 20;      // 一屏 20 条：打开即到底，翻旧一次再 20 条
const IM_TOP_TRIGGER = 40;    // scrollTop 低于它就认为「滚到顶了」
const IM_BOTTOM_SLACK = 60;   // 距底 < 60px 算「停在底部」（报已读的判据）

function imActiveTab() {
  return state.tabs.find((t) => t.id === state.activeId) || null;
}

/* 未读分隔线：「以下是新消息」。只画一条，且只在服务端有已读游标时画 ——
   lastRead=0 表示这条会话从没读过，画在顶上没有任何信息量。 */
function imDrawUnreadDivider(messages) {
  imClearDivider();
  const lastRead = Number(state.im.lastRead) || 0;
  if (lastRead <= 0) return;
  const hit = (messages || []).find(
    (m) => typeof m.seq === 'number' && m.seq > lastRead
  );
  if (!hit) return;                       // 全是已读 ⇒ 没有分界
  const key = hit.msg_id || ('seq:' + hit.seq);
  const node = state.im.nodes.get(key);
  const item = node && (node.parentRow || node);
  if (!item || item.parentNode !== chat) return;
  const div = el('div', 'unread-divider', '以下是新消息');
  chat.insertBefore(div, item);
  state.im.divider = div;
}

function imClearDivider() {
  const div = state.im && state.im.divider;
  if (div && div.parentNode) div.parentNode.removeChild(div);
  if (state.im) state.im.divider = null;
}

/* 右下角「N 条新消息 ↓」：不在底部时来新消息只攒数，不抢滚动位置 */
function imBadgeNode() {
  let node = document.getElementById('im-new-jump');
  if (!node) {
    node = el('button', 'new-jump');
    node.id = 'im-new-jump';
    node.type = 'button';
    node.hidden = true;
    node.addEventListener('click', () => {
      scrollDown();
      imClearNewBadge();
      imMarkRead(imActiveTab());
    });
    const host = document.getElementById('col-chat') || document.body;
    host.appendChild(node);
  }
  return node;
}

function imBumpNew(count) {
  const im = state.im;
  if (!im || !im.cid) return;
  im.newCount = (im.newCount || 0) + (count || 1);
  const node = imBadgeNode();
  node.textContent = `${im.newCount} 条新消息 ↓`;
  node.hidden = false;
}

function imClearNewBadge() {
  if (state.im) state.im.newCount = 0;
  const node = document.getElementById('im-new-jump');
  if (node) node.hidden = true;
}

/* 停在底部 ⇒ 上报已读（只升不降；服务端也做 max()）。
   不在底部就报：滚到中途看一眼不算「读完了」。 */
async function imMarkRead(tab) {
  const im = state.im;
  if (!im || !im.cid) return;
  if (!tab || tab.uid !== im.uid) return;
  if (!imAtBottom()) return;
  const seq = Number(im.seq) || 0;
  if (seq <= 0 || seq <= (Number(im.lastRead) || 0)) return;
  if (im.readSeqInFlight === seq) return;      // 同一条只发一次
  im.readSeqInFlight = seq;
  try {
    const res = await fetch('api/im/receipts', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken() },
      body: JSON.stringify({ conversation_id: im.cid, seq }),
    });
    if (needLogin(res)) return;
    const data = await res.json().catch(() => ({}));
    // 分隔线**不**在这里抹掉：它是「这次进来时的新旧分界」，看完立刻消失等于没画。
    // 下次进来服务端已给新的 read_seq，自然就不插了。
    if (res.ok && data.ok) im.lastRead = Math.max(Number(im.lastRead) || 0, seq);
  } catch { /* 下次滚动再报，不打扰用户 */ } finally {
    if (im.readSeqInFlight === seq) im.readSeqInFlight = 0;
  }
}

/* 上滑翻旧：取 before_seq 之前的一页，插到列表顶上并**保持视口** */
async function imLoadOlder(tab) {
  const im = state.im;
  if (!im || !im.cid || !im.hasMore || im.loadingOlder || im.booting) return;
  if (!tab || tab.uid !== im.uid) return;
  const oldest = Number(im.oldest) || 0;
  if (oldest <= 0) { im.hasMore = false; return; }
  im.loadingOlder = true;
  const prevHeight = chat.scrollHeight;
  const prevTop = chat.scrollTop;
  try {
    const res = await fetch(
      `api/im/messages?conversation_id=${encodeURIComponent(im.cid)}`
      + `&before_seq=${oldest}&limit=${IM_PAGE_SIZE}`
    );
    if (needLogin(res)) return;
    const data = await res.json();
    if (!data.ok) return;
    if (state.im !== im || im.uid !== tab.uid) return;   // 等回包期间切走了
    const older = data.messages || [];
    if (older.length) {
      const anchor = chat.firstElementChild;            // 插在现有内容之前
      older.forEach((m) => imPrepend(m, tab, anchor));
      im.oldest = Number(older[0].seq) || oldest;
      // 视口不跳：内容在**上面**长高了，把差值补进 scrollTop
      chat.scrollTop = chat.scrollHeight - prevHeight + prevTop;
    }
    im.hasMore = !!data.has_more && older.length > 0;
  } catch { /* 下一次滚到顶再试 */ } finally {
    im.loadingOlder = false;
  }
}

function imProgressPaint() {
  const p = state.im.progress;
  if (!p || !p.node) return;
  p.node.textContent = imProgressLabel(p);
  p.lastPaint = Date.now();
  if (imAtBottom()) chat.scrollTop = chat.scrollHeight;
}

function imAnchorFor(createdAt) {
  if (!createdAt) return null;
  const nodes = chat.querySelectorAll('[data-created-at]');
  for (const n of nodes) {
    const ts = n.getAttribute('data-created-at');
    if (ts && ts > createdAt) return n;
  }
  return null;
}

/* 按时间戳插入；锚点可能在 .row 内部，所以统一提到顶层再插 */
function imInsertAt(node, createdAt) {
  const a = imAnchorFor(createdAt);
  const top = a ? (a.parentNode === chat ? a : a.closest('.row')) : null;
  if (top && top.parentNode === chat) chat.insertBefore(node, top);
  else chat.appendChild(node);
}

/* 工具行 = 图标 + 短名 + 「：」+ 内容 —— 词表与牧羊人同源：
   图标在 shepherd-flow/gateway/status.py 的 TOOL_ICONS，
   短名在 shepherd-flow/locales/zh.yaml 的 tool.label.*。
   适配器报的是机器名（terminal…）和带动词的摘要（「运行命令 …」），
   这里做两件事：换成人话短名、把摘要开头重复的动词削掉。 */
const TOOL_META = {
  // ── 与牧羊人同源（shepherd-flow/gateway/status.py · TOOL_ICONS
  //    + locales/zh.yaml · tool.label.*）─────────────────────────
  read_file: { icon: '📖', label: '读取' },
  write_file: { icon: '🖋️', label: '写入' },
  search_files: { icon: '🔍', label: '搜索' },
  patch: { icon: '🩹', label: '修复' },
  terminal: { icon: '💻', label: '终端' },
  process: { icon: '⚙️', label: '进程' },
  process_manage: { icon: '⚙️', label: '进程' },
  web_search: { icon: '🌐', label: '联网' },
  web_extract: { icon: '📄', label: '抓取' },
  send_message: { icon: '💬', label: '发信' },
  flute_send: { icon: '💬', label: '发信' },
  clarify: { icon: '❓', label: '追问' },
  text_to_speech: { icon: '🔊', label: '朗读' },
  execute_code: { icon: '🐍', label: '执行' },
  delegate_task: { icon: '🤝', label: '委派' },
  todo_list: { icon: '📋', label: '待办' },
  cronjob_manage: { icon: '⏰', label: '定时' },
  skill_view: { icon: '📚', label: '技能' },
  skills_list: { icon: '📚', label: '技能' },
  memory: { icon: '🧠', label: '记忆' },
  // ── 只有 Hermes 侧才有（图标取 tools/ 注册表里的 emoji）──────
  vision_analyze: { icon: '👁️', label: '看图' },
  session_search: { icon: '🔎', label: '搜历史' },
  tool_search: { icon: '🔎', label: '搜工具' },
  tool_describe: { icon: '📖', label: '工具详情' },
  tool_call: { icon: '🔧', label: '工具调用' },
  kanban: { icon: '📋', label: '看板' },
  // ── 牧羊人其余工具（本机未必注册，补齐以免哪天接线时落到 🔧）──
  skill: { icon: '📚', label: '技能' },
  fact_store: { icon: '🧠', label: '事实' },
  fact_feedback: { icon: '👍', label: '反馈' },
  db_query: { icon: '🗄️', label: '数据库' },
  todo: { icon: '📋', label: '待办' },
  cron: { icon: '⏰', label: '定时' },
  list_flute_agents: { icon: '🎵', label: '牧笛' },
  write_signal: { icon: '📡', label: '共享信号' },
  declare_closure: { icon: '🏁', label: '声明收尾' },
  story: { icon: '📋', label: '需求' },
  story_flow: { icon: '🚦', label: '需求流程' },
  story_delete: { icon: '🗑️', label: '需求' },
  story_archive: { icon: '🗂️', label: '归档需求' },
  story_approval: { icon: '🔐', label: '需求审批' },
  project_create: { icon: '🏗️', label: '项目' },
  project_list: { icon: '📁', label: '项目' },
};

const TOOL_VERBS = [
  '运行命令', '运行代码', '搜索文件', '搜索网页', '读取文件', '写入文件', '读取网页',
  '查看图片', '生成图片', '生成视频', '生成语音', '编辑', '提问', '搜索历史会话',
  '阅读技能', '列出技能', '更新技能', '更新记忆', '更新任务', '委派任务',
  '安排定时任务', '浏览', '点击', '输入',
];

function toolMeta(tool) {
  const key = String(tool || '').trim();
  if (TOOL_META[key]) return TOOL_META[key];
  for (const k of Object.keys(TOOL_META)) {
    if (key.startsWith(k)) return TOOL_META[k];
  }
  return { icon: '🔧', label: key || '工具' };
}

function stripToolVerb(summary) {
  const s = String(summary || '').trim();
  for (const v of TOOL_VERBS) {
    if (s === v) return '';
    if (s.startsWith(v)) return s.slice(v.length).replace(/^\s*[·:：\-]\s*/, '').trim();
  }
  return s;
}

function imProgressLabelOf(tool, summary) {
  const meta = toolMeta(tool);
  const body = stripToolVerb(summary);
  return body ? `${meta.icon} ${meta.label}：${body}` : `${meta.icon} ${meta.label}`;
}

/* 断段：授权卡、超时提示、回合结束都要断，断完下一条工具调用另起一条消息 */
function imProgressBreak() {
  state.im.prog = { key: null, row: null, text: null, startedAt: 0, noticed: false, edited: false };
}

function imProgressNotice(text, createdAt) {
  const row = el('div', 'row');
  row.appendChild(el('div', 'avatar msg-avatar', '·'));
  row.appendChild(el('div', 'prog-notice', text));
  imInsertAt(row, createdAt);
  if (imAtBottom()) scrollDown();
}

/* 工具调用（过程面）——对齐飞书：
   ① 同一回合的工具调用是**一条可编辑的消息**，内容随最新动作替换；
   ② 编辑过的，末尾挂灰色（已编辑）；
   ③ 被授权卡 / 3 分钟提示打断后，下一条另起新消息，不续写。 */
function imProgressEvent(evt, tab) {
  const uid = (tab && tab.uid) || state.im.uid;
  if (state.im.uid !== uid) return;                // 旧会话的迟到帧
  const id = Number(evt && evt.id) || 0;
  if (id) {
    if (state.im.progressSeen.has(id)) return;
    state.im.progressSeen.add(id);
    if (id > state.im.afterId) state.im.afterId = id;
  }

  const createdAt = String((evt && evt.created_at) || '');
  const ts = Number(evt && evt.ts) ? Number(evt.ts) * 1000
    : (Date.parse(createdAt.replace(' ', 'T')) || Date.now());
  const key = String((evt && evt.turn_id) || ('t' + id));
  const label = imProgressLabelOf(evt && evt.tool, evt && evt.summary);
  const p = state.im.prog;

  // 同一回合跑过 3 分钟：先留一条提示，再另起一条（对齐飞书的中断表现）
  if (p.key === key && p.startedAt && !p.noticed && ts - p.startedAt > 180000) {
    p.noticed = true;
    imProgressNotice('这一步已经跑了 3 分钟以上，还在继续', createdAt);
    imProgressBreak();
  }

  const cur = state.im.prog;
  if (cur.key !== key || !cur.row || !cur.row.isConnected) {
    const row = el('div', 'row prog-row');
    row.appendChild(el('div', 'avatar msg-avatar', '🧰'));
    const msg = el('div', 'msg progress-line');
    const text = el('span', 'ptext', label);
    const mark = el('span', 'edited', '（已编辑）');
    mark.hidden = true;
    msg.appendChild(text);
    msg.appendChild(mark);
    row.appendChild(msg);
    imInsertAt(row, createdAt);
    state.im.prog = {
      key, row, text, mark, lines: [label],
      startedAt: ts, noticed: false, edited: false,
    };
  } else if (cur.lines[cur.lines.length - 1] !== label) {
    // 加法：每多一次工具调用就多一行，**不覆盖**前面的（对齐飞书）
    cur.lines.push(label);
    cur.text.textContent = cur.lines.join('\n');
    if (!cur.edited) { cur.edited = true; cur.mark.hidden = false; }
  }
  if (imAtBottom()) scrollDown();
}

/* 同一条消息只画一次：乐观插入、SSE 推送与轮询回包都靠 msg_id 去重。
   `opts.quiet` = 首屏铺历史时用：不抢滚动、不算新消息。 */
function imAppend(m, tab, opts) {
  const quiet = !!(opts && opts.quiet);
  const key = m.msg_id || ('seq:' + m.seq);
  if (key && state.im.seen.has(key)) return false;
  if (key) state.im.seen.add(key);
  if (typeof m.seq === 'number' && m.seq > state.im.seq) state.im.seq = m.seq;
  const wasBottom = imAtBottom();
  const prevTop = chat.scrollTop;
  if (!imMessageNode(m, tab)) return false;      // 空消息：不占位、不计数
  const mine = !!(m.sender_uid && currentUser && m.sender_uid === currentUser.uid);
  if (quiet || state.im.booting) return true;
  if (wasBottom) {
    // 人就在底部：跟着走，并顺手把已读推进到这条
    scrollDown();
    imClearNewBadge();
    imMarkRead(tab);
  } else if (!mine) {
    // 正在往上翻：不拽人。位置还原 + 右下角攒数（设计 §14）
    chat.scrollTop = prevTop;
    imBumpNew(1);
  }
  return true;
}

/* 翻旧的一页：插到 `anchor` 之前（页内本来就是升序） */
function imPrepend(m, tab, anchor) {
  const key = m.msg_id || ('seq:' + m.seq);
  if (key && state.im.seen.has(key)) return false;
  if (key) state.im.seen.add(key);
  const node = imMessageNode(m, tab, { append: false });
  if (!node) return false;                       // 空消息：不占位
  const item = node.parentRow || node;
  const anchorItem = anchor && (anchor.parentRow || anchor);
  if (anchorItem && anchorItem.parentNode === chat) chat.insertBefore(item, anchorItem);
  else chat.appendChild(item);
  return true;
}

async function imLoad(tab) {
  imReset();
  state.im.uid = tab.uid;
  if (tab.error || !tab.uid) {
    input.disabled = true;
    imStatus('未绑定', false);
    note(tab.error || '这个联系人没有牧笛 uid', true);
    return;
  }
  input.disabled = false;
  input.placeholder = PLACEHOLDER.im;
  imStatus(imBaseStatus(tab), !!tab.online);

  const im = state.im;
  im.booting = true;
  try {
    const res = await fetch(
      `api/im/conversations/${encodeURIComponent(tab.uid)}?limit=${IM_PAGE_SIZE}`
    );
    if (needLogin(res)) return;
    const data = await res.json();
    if (!data.ok) { note(data.error || '会话读取失败', true); return; }
    if (state.im !== im || im.uid !== tab.uid) return;   // 等回包期间已经切走了
    im.cid = data.conversation_id || '';
    im.seq = data.last_seq || 0;
    im.lastRead = Math.max(0, Number(data.last_read_seq) || 0);
    im.hasMore = !!data.has_more;
    const list = data.messages || [];
    list.forEach((m) => imAppend(m, tab, { quiet: true }));
    im.oldest = list.length ? (Number(list[0].seq) || 0) : 0;
    if (!list.length) note('还没有消息，说第一句吧');
    else imDrawUnreadDivider(list);          // 未读分界：只在这次进来时画一条
    // 有会话才可能有授权：进来先拉一次（刷新页面后卡片状态也从这里恢复）
    if (imApprovals) imApprovals.setConversation(im.cid);
  } catch (err) {
    note(`会话读取失败：${err}`, true);
  } finally {
    if (state.im === im) im.booting = false;
  }
  scrollDown();
  imMarkRead(tab);                           // 落在底部 ⇒ 报已读（服务端只升不降）
}

/* 事件游标：把这条会话已有的事件走一遍 —— **顺带补画工具进度行**（刷新页面后
   过程不丢），返回最大 id 作为 SSE 的 after_id。取不到就回 0（靠事件 id 去重兜住）。 */
async function imEventCursor(cid) {
  let after = 0;
  for (let page = 0; page < 20; page++) {          // 上限 1 万条事件
    let data;
    try {
      const res = await fetch(
        `api/im/events?conversation_id=${encodeURIComponent(cid)}&after_id=${after}&limit=500`
      );
      if (!res.ok) return 0;
      data = await res.json();
    } catch {
      return 0;
    }
    if (!data.ok) return 0;
    const events = data.events || [];
    for (const evt of events) {
      if (evt && evt.kind === 'agent_progress') {
        imProgressEvent(Object.assign({ id: evt.id, created_at: evt.created_at }, evt.payload || {}),
                        { uid: state.im.uid });
      }
    }
    if (events.length) after = Number(events[events.length - 1].id) || after;
    if (!data.has_more) return after;
  }
  return 0;
}

/* 一帧事件：kind 由上游的 `event:` 决定（message 是 EventSource 的默认类型） */
function imOnEvent(kind, ev, tab) {
  if (state.im.uid !== tab.uid) return;            // 旧会话的迟到帧，丢弃
  const lastId = Number(ev.lastEventId);
  if (Number.isFinite(lastId) && lastId > state.im.afterId) state.im.afterId = lastId;
  if (!ev.data) return;                            // 连接层的 error 没有 data

  let evt;
  try { evt = JSON.parse(ev.data); } catch { return; }

  if (kind === 'typing') {
    state.im.typing = true;
    imStatus('思考中…', false);
    return;
  }
  if (kind === 'done') {
    state.im.typing = false;
    imProgressBreak();                 // 回合结束：断段，但留下的工具消息不清
    imStatus(imBaseStatus(tab), !!tab.online);
    return;
  }
  if (kind === 'agent_progress') {
    // 过程面：一行灰字，不占消息、不进 seen（设计 §3.2）
    imProgressEvent(evt, tab);
    return;
  }
  if (kind === 'message') {
    // 对端说话了 ⇒ 过程结束（typing 与 message 未必成对到达）
    if (evt.sender_uid && currentUser && evt.sender_uid !== currentUser.uid) {
      state.im.typing = false;         // 进度行留着：对齐飞书，过程可回看
      imStatus(imBaseStatus(tab), !!tab.online);
    }
    imAppend(evt, tab);
    return;
  }
  if (kind === 'reaction') {
    // 表情只有这一条气泡要改 ⇒ 局部更新，不重绘列表（设计 §7.6）
    imApplyReactionEvent(evt);
    return;
  }
  if (kind === 'approval_request' || kind === 'approval_resolved') {
    // 只是「有新变化」的信号：卡片状态仍以 GET ?status= 为准（事件不带全量）
    if (kind === 'approval_request') imProgressBreak();   // 授权卡打断工具消息
    if (imApprovals) imApprovals.refresh();
    return;
  }
  if (kind === 'error') note(evt.error || evt.message || '牧笛报错', true);
}

async function imOpenStream(tab) {
  imCloseStream();
  state.im.errors = 0;
  state.im.typing = false;
  if (state.im.degraded || !state.im.cid || state.im.uid !== tab.uid) return;

  state.im.afterId = await imEventCursor(state.im.cid);
  if (state.im.degraded || !state.im.cid || state.im.uid !== tab.uid) return;

  const es = new EventSource(
    `api/im/stream?conversation_id=${encodeURIComponent(state.im.cid)}&after_id=${state.im.afterId}`
  );
  state.im.es = es;

  es.onopen = () => {
    state.im.errors = 0;
    if (!state.im.typing) imStatus(imBaseStatus(tab), !!tab.online);
  };

  // 连续 2 次失败才降级：浏览器自己会先重连一次，一次抖动不该把 SSE 判死
  es.onerror = () => {
    state.im.errors += 1;
    if (state.im.errors < 2) {
      imStatus('重连中…', false);
      return;
    }
    imCloseStream();
    state.im.degraded = true;
    state.im.typing = false;
    imStatus(imBaseStatus(tab), !!tab.online);
    note('实时连接不可用，已切回 3 秒同步');
    imStartPolling(tab);
  };

  es.onmessage = (ev) => imOnEvent('message', ev, tab);
  es.addEventListener('typing', (ev) => imOnEvent('typing', ev, tab));
  es.addEventListener('done', (ev) => imOnEvent('done', ev, tab));
  es.addEventListener('reaction', (ev) => imOnEvent('reaction', ev, tab));
  es.addEventListener('agent_progress', (ev) => imOnEvent('agent_progress', ev, tab));
  es.addEventListener('approval_request', (ev) => imOnEvent('approval_request', ev, tab));
  es.addEventListener('approval_resolved', (ev) => imOnEvent('approval_resolved', ev, tab));
  es.addEventListener('error', (ev) => imOnEvent('error', ev, tab));
}

async function imTick(tab) {
  if (state.im.uid !== tab.uid) return;                // 旧会话的定时器
  if (!state.im.cid) return;                           // 会话要等第一条消息才建出来
  if (document.visibilityState !== 'visible') return;   // 页面不可见不轮询
  try {
    const res = await fetch(
      `api/im/messages?conversation_id=${encodeURIComponent(state.im.cid)}&after_seq=${state.im.seq}&limit=50`
    );
    if (needLogin(res)) return;
    const data = await res.json();
    if (!data.ok) return;
    (data.messages || []).forEach((m) => {
      // 已画过的消息也要同步表情（轮询是 SSE 降级后的唯一通道）
      const key = imRxKey(m);
      if (key && state.im.seen.has(key)) {
        if (m.reactions) imSetReactions(key, m.reactions);
        return;
      }
      imAppend(m, tab);
    });
    // 降级通道也要有过程面：SSE 挂了就靠这里把 agent_progress 拉回来
    const eres = await fetch(
      `api/im/events?conversation_id=${encodeURIComponent(state.im.cid)}&after_id=${state.im.afterId}&limit=200`
    );
    if (eres.ok) {
      const edata = await eres.json();
      if (edata.ok) {
        for (const evt of (edata.events || [])) {
          if (evt && evt.kind === 'agent_progress') {
            imProgressEvent(Object.assign({ id: evt.id, created_at: evt.created_at }, evt.payload || {}), tab);
          } else if (Number(evt && evt.id) > state.im.afterId) {
            state.im.afterId = Number(evt.id);
          }
        }
      }
    }
    if (imApprovals) imApprovals.refresh();   // 降级通道里卡片也要跟上
  } catch { /* 下一轮再试，不打扰用户 */ }
}

/* 轮询只在 SSE 降级后启用（两条通道同时跑 = 白花流量） */
function imStartPolling(tab) {
  if (state.timer) return;
  state.timer = setInterval(() => imTick(tab), IM_POLL_MS);
}

function startIm(tab) {
  state.im.degraded = false;
  imLoad(tab).then(() => imOpenStream(tab));
}

/* 滚动即判据（设计 §14）：滚到顶 ⇒ 翻旧一页；贴到底 ⇒ 报已读 + 收起「N 条新消息」 */
chat.addEventListener('scroll', () => {
  const tab = imActiveTab();
  if (!tab || tab.kind !== 'im') return;
  const im = state.im;
  if (!im || im.uid !== tab.uid || !im.cid) return;
  if (chat.scrollTop < IM_TOP_TRIGGER) imLoadOlder(tab);
  if (imAtBottom()) {
    imClearNewBadge();
    imMarkRead(tab);
  }
});


/* ── 附件：📎 选择 / 粘贴 / 拖拽 → 待发 chip → 上传 → 随消息发出 ─────
   设计：设计部《牧笛网页端-附件能力设计方案》§6（交互对齐飞书）

   · **选中就上传**，不等按发送：chip 里直接看进度；失败点 chip 重试，不必重选文件
   · 有附件仍在上传 / 上传失败 ⇒ 发送键置灰（绝不把半套附件发出去）
   · 只有附件没有文字 ⇒ content 填占位（`[图片] a.png` / `[文件] b.pdf` / `[附件] N 个文件`）
   · 换会话清空待发区：把 A 的附件发到 B 是错的，宁可让人重选
   · 只有牧笛 IM 会话开附件：其它通道的上行接口不带文件，摆个按钮在那儿是骗人 */

const ATT_MAX_FILES = 5;                       // 单条消息最多 5 个（服务端同口径）
const ATT_MAX_BYTES = 25 * 1024 * 1024;        // 单个文件上限（服务端 25MB）
const ATT_MAX_TOTAL = 50 * 1024 * 1024;        // 单条消息合计上限

const attachBtn = document.getElementById('say-attach');
const attachFile = document.getElementById('say-file');
const pendingEl = document.getElementById('say-pending');
const sendBtn = document.getElementById('say-send');
const colChatEl = document.getElementById('col-chat');
const dropOverlay = document.getElementById('drop-overlay');

/** 待发附件：{key,file,name,mime,size,kind,status,pctValue,file_id,error,xhr,...} */
const pending = [];
let attSeq = 0;
let attEnabled = false;

const ATT_STATUS_TEXT = { uploading: '上传中', ready: '待发', failed: '失败·重试' };

function attHumanSize(value) {
  const size = Number(value) || 0;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(size < 10 * 1024 ? 1 : 0)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

/* 图片走内联预览，其余走卡片。mime 缺失时退回扩展名判 —— 截图粘贴常常只有 name 没有 type。 */
function attKindOf(item) {
  const mime = String((item && item.mime) || '');
  if (mime.indexOf('image/') === 0) return 'image';
  if (!mime) {
    const name = String((item && item.name) || '');
    if (/\.(png|jpe?g|gif|webp|bmp|avif|svg)$/i.test(name)) return 'image';
  }
  return 'file';
}

/* 读路径：只认有 file_id 的项（没有就下不到），形状不对一律不抛 —— 旧数据不该让整页白掉 */
function attListOf(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((it) => it && typeof it === 'object' && String(it.file_id || '').trim())
    .map((it) => ({
      file_id: String(it.file_id).trim(),
      name: String(it.name || '').trim() || '附件',
      mime: String(it.mime || '').trim(),
      size: Number(it.size) > 0 ? Number(it.size) : 0,
      kind: String(it.kind || '').trim(),
    }));
}

function attPlaceholder(list) {
  if (list.length === 1) {
    const it = list[0];
    return attKindOf(it) === 'image' ? `[图片] ${it.name}` : `[文件] ${it.name}`;
  }
  return `[附件] ${list.length} 个文件`;
}

/* 这条 content 是不是「纯附件占位」：是就别再当正文渲染一遍 */
function attIsPlaceholderText(text, list) {
  const t = String(text == null ? '' : text).trim();
  if (!t || !Array.isArray(list) || !list.length) return false;
  if (t === attPlaceholder(list)) return true;
  if (list.length !== 1) return false;
  const name = String(list[0].name || '');
  return t === `[图片] ${name}` || t === `[文件] ${name}`;
}

function attFileUrl(fileId) {
  return `api/im/files/${encodeURIComponent(String(fileId || ''))}`;
}

function attFileNode(it, url) {
  const a = el('a', 'att-file');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.title = it.size ? `${it.name} · ${attHumanSize(it.size)}` : it.name;
  a.appendChild(el('span', 'att-ico', '📄'));
  const info = el('span', 'att-info');
  info.appendChild(el('span', 'att-name', it.name));
  if (it.size) info.appendChild(el('span', 'att-sub', attHumanSize(it.size)));
  a.appendChild(info);
  return a;
}

/* 图挂了也不留白块：换成同形状的卡片，点开还能拿到原文件 */
function attBrokenNode(it, url) {
  const a = attFileNode(it, url);
  a.classList.add('broken');
  const ico = a.querySelector('.att-ico');
  if (ico) ico.textContent = '⚠️';
  const info = a.querySelector('.att-info');
  if (info) {
    const sub = info.querySelector('.att-sub');
    if (sub) sub.textContent = '图片加载失败，点开试试';
    else info.appendChild(el('span', 'att-sub', '图片加载失败，点开试试'));
  }
  return a;
}

/* 气泡里的附件块：先于文字（飞书同序） */
function attBubbleNode(list) {
  const box = el('div', 'att-box');
  list.forEach((it) => {
    const url = attFileUrl(it.file_id);
    if (attKindOf(it) === 'image') {
      const wrap = el('a', 'att-img is-loading');
      wrap.href = url;
      wrap.target = '_blank';            // 点击新窗口看原图
      wrap.rel = 'noopener noreferrer';
      const img = document.createElement('img');
      img.alt = it.name || '图片';
      img.decoding = 'async';
      // **不**用 loading="lazy"：后台标签页里 visibilityState=hidden，懒加载的图永远不开始取，
      // 屏幕上就留一块空白 —— 那正是「不要留白块」要避免的。占位由 `.is-loading` 兜住。
      img.addEventListener('load', () => wrap.classList.remove('is-loading'));
      img.addEventListener('error', () => { wrap.replaceWith(attBrokenNode(it, url)); });
      img.src = url;
      wrap.appendChild(img);
      box.appendChild(wrap);
    } else {
      box.appendChild(attFileNode(it, url));
    }
  });
  return box;
}

/* ── 待发区 ─────────────────────────────────────────── */

function attReady() { return pending.filter((it) => it.status === 'ready'); }
function attBusy() { return pending.some((it) => it.status === 'uploading'); }
function attFailed() { return pending.some((it) => it.status === 'failed'); }

function attSyncSend() {
  if (sendBtn) {
    const busy = attBusy();
    const failed = attFailed();
    sendBtn.disabled = busy || failed;
    sendBtn.title = busy ? '等待上传完成'
      : (failed ? '有附件上传失败：点一下 chip 重试，或先移除' : '');
  }
  const hint = pendingEl && pendingEl.querySelector('.pending-hint');
  if (hint) {
    hint.textContent = attBusy() ? '等待上传完成…'
      : (attFailed() ? '上传失败，点一下 chip 重试' : '');
  }
}

function attSetEnabled(on) {
  attEnabled = !!on;
  if (attachBtn) {
    attachBtn.hidden = !attEnabled;
    attachBtn.title = attEnabled ? '添加附件' : '这个通道暂不支持附件';
    attachBtn.setAttribute('aria-hidden', attEnabled ? 'false' : 'true');
  }
  attSyncSend();
}

function attReset() {
  pending.forEach((it) => { if (it.xhr) { try { it.xhr.abort(); } catch (_) { /* 已结束 */ } } });
  pending.length = 0;
  attRender();
}

function attRemove(it) {
  const at = pending.indexOf(it);
  if (at < 0) return;
  if (it.xhr) { try { it.xhr.abort(); } catch (_) { /* 已结束 */ } }
  pending.splice(at, 1);
  attRender();
}

function attRetry(it) {
  if (!it || it.status !== 'failed') return;
  attUpload(it);
}

function attChipPaint(it) {
  if (!it || !it.chip) return;
  it.chip.dataset.status = it.status;
  if (it.nameNode) it.nameNode.textContent = it.name;
  if (it.sizeNode) it.sizeNode.textContent = attHumanSize(it.size);
  const uploading = it.status === 'uploading';
  if (it.fill) it.fill.style.width = `${uploading ? Math.max(4, Math.min(100, it.pctValue || 0)) : 0}%`;
  if (it.pctNode) {
    it.pctNode.textContent = uploading ? `${Math.round(it.pctValue || 0)}%` : (ATT_STATUS_TEXT[it.status] || '');
  }
  it.chip.title = it.status === 'failed'
    ? `${it.name}：${it.error || '上传失败'}`
    : `${it.name}${it.size ? ' · ' + attHumanSize(it.size) : ''}`;
}

function attChip(it) {
  const chip = el('div', 'att-chip');
  chip.setAttribute('role', 'listitem');
  chip.appendChild(el('span', 'att-ico', attKindOf(it) === 'image' ? '🖼️' : '📄'));
  it.nameNode = el('span', 'att-name', it.name);
  it.sizeNode = el('span', 'att-size', attHumanSize(it.size));
  chip.appendChild(it.nameNode);
  chip.appendChild(it.sizeNode);

  const bar = el('span', 'att-bar');
  it.fill = el('i');
  bar.appendChild(it.fill);
  chip.appendChild(bar);

  it.pctNode = el('span', 'att-pct', '');
  chip.appendChild(it.pctNode);

  const x = el('button', 'att-x', '✕');
  x.type = 'button';
  x.title = '移除';
  x.setAttribute('aria-label', `移除附件 ${it.name}`);
  x.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    attRemove(it);
  });
  chip.appendChild(x);

  // 失败：点 chip 任意处重试（✕ 除外）
  chip.addEventListener('click', (ev) => {
    if (ev.target === x || x.contains(ev.target)) return;
    if (it.status === 'failed') attRetry(it);
  });

  it.chip = chip;
  attChipPaint(it);
  return chip;
}

function attRender() {
  if (!pendingEl) return;
  pendingEl.innerHTML = '';
  if (!pending.length) {
    pendingEl.hidden = true;
    attSyncSend();
    return;
  }
  pendingEl.hidden = false;
  const row = el('div', 'pending-row');
  pending.forEach((it) => row.appendChild(attChip(it)));
  pendingEl.appendChild(row);
  pendingEl.appendChild(el('span', 'pending-hint', ''));
  attSyncSend();
}

/* ── 上传 ───────────────────────────────────────────── */

function attUpload(it) {
  if (!it) return;
  if (it.xhr) return;                       // 已经在传，别开第二条
  it.status = 'uploading';
  it.error = '';
  it.pctValue = 0;
  attChipPaint(it);
  attSyncSend();

  const xhr = new XMLHttpRequest();
  it.xhr = xhr;

  const fail = (msg) => {
    it.xhr = null;
    it.status = 'failed';
    it.error = msg || '上传失败';
    attChipPaint(it);
    attSyncSend();
  };

  xhr.open('POST', 'api/im/files', true);
  xhr.setRequestHeader('x-csrf-token', csrfToken());   // 双提交令牌：POST 一律要
  xhr.timeout = 120000;
  xhr.upload.onprogress = (ev) => {
    if (!ev.lengthComputable || !ev.total) return;
    // 留 1% 给「服务端落盘」：100% 但还没回包时进度条不该显示已完成
    it.pctValue = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
    attChipPaint(it);
  };
  xhr.onload = () => {
    if (xhr.status === 401) { location.href = 'login'; return; }
    let data = {};
    try { data = JSON.parse(xhr.responseText || '{}'); } catch (_) { data = {}; }
    if ((xhr.status === 200 || xhr.status === 201) && data && data.ok && data.file_id) {
      it.xhr = null;
      it.file_id = String(data.file_id);
      if (data.name) it.name = String(data.name);
      if (data.mime) it.mime = String(data.mime);
      if (Number(data.size) > 0) it.size = Number(data.size);
      it.kind = attKindOf(it);
      it.status = 'ready';
      it.pctValue = 100;
      attChipPaint(it);
      attSyncSend();
      return;
    }
    fail((data && data.error) || `上传失败 HTTP ${xhr.status}`);
  };
  xhr.onerror = () => fail('网络不通，点一下重试');
  xhr.ontimeout = () => fail('上传超时，点一下重试');
  xhr.onabort = () => { if (it.status === 'uploading') fail('已取消'); };

  const fd = new FormData();
  fd.append('file', it.file, it.name);      // 字段名 file：与 POST /api/im/files 约定一致
  xhr.send(fd);
}

function attAddFiles(files) {
  if (!attEnabled) { note('这个通道暂不支持附件', true); return; }
  const list = Array.from(files || []).filter(Boolean);
  if (!list.length) return;

  let rejected = 0;
  let tooBig = '';
  list.forEach((file) => {
    if (pending.length >= ATT_MAX_FILES) { rejected += 1; return; }
    const size = Number(file.size) || 0;
    if (size > ATT_MAX_BYTES) { tooBig = file.name; return; }
    const used = pending.reduce((n, it) => n + (Number(it.size) || 0), 0);
    if (used + size > ATT_MAX_TOTAL) { note('附件合计不能超过 50MB', true); return; }

    const name = String(file.name || '').trim() || `附件-${Date.now()}`;
    const item = {
      key: `att-${++attSeq}`,
      file, name, size,
      mime: String(file.type || ''),
      kind: attKindOf({ name, mime: file.type }),
      status: 'uploading',
      pctValue: 0,
      file_id: '',
      error: '',
      xhr: null,
    };
    pending.push(item);
    attUpload(item);
  });

  if (tooBig) note(`「${tooBig}」超过 25MB，未添加`, true);
  if (rejected) note(`一条消息最多 ${ATT_MAX_FILES} 个附件`, true);
  attRender();
}

/* ── 三个入口：选文件 / 粘贴截图 / 拖拽入框 ──────────── */

if (attachBtn && attachFile) {
  attachBtn.addEventListener('click', () => {
    if (!attEnabled) { note('这个通道暂不支持附件', true); return; }
    attachFile.value = '';                  // 同一个文件连选两次也要能触发 change
    attachFile.click();
  });
  attachFile.addEventListener('change', () => {
    const files = attachFile.files ? Array.from(attachFile.files) : [];
    attachFile.value = '';
    if (files.length) attAddFiles(files);
  });
}

if (input) {
  // 截图后 Ctrl+V：clipboardData.files 里有图 ⇒ 直接入队；纯文本粘贴走浏览器默认
  input.addEventListener('paste', (ev) => {
    if (!attEnabled) return;
    const dt = ev.clipboardData;
    const files = dt ? Array.from(dt.files || []) : [];
    if (!files.length) return;
    ev.preventDefault();
    attAddFiles(files);
  });
}

function attHasFiles(ev) {
  const dt = ev.dataTransfer;
  if (!dt) return false;
  const types = dt.types ? Array.from(dt.types) : [];
  if (types.indexOf('Files') >= 0) return true;
  return !!(dt.files && dt.files.length);
}

function attOverlay(on) {
  if (dropOverlay) dropOverlay.hidden = !on;
}

let attDragDepth = 0;

function attDragEnd() {
  attDragDepth = 0;
  attOverlay(false);
}

if (colChatEl) {
  colChatEl.addEventListener('dragenter', (ev) => {
    if (!attEnabled || !attHasFiles(ev)) return;
    ev.preventDefault();
    attDragDepth += 1;
    attOverlay(true);
  });
  colChatEl.addEventListener('dragover', (ev) => {
    if (!attEnabled || !attHasFiles(ev)) return;
    ev.preventDefault();                   // 不拦这一下就收不到 drop
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
    attOverlay(true);
  });
  colChatEl.addEventListener('dragleave', (ev) => {
    if (!attEnabled || !attDragDepth) return;
    attDragDepth = Math.max(0, attDragDepth - 1);   // 子元素进出也触发：数着来
    if (!attDragDepth) attOverlay(false);
  });
  colChatEl.addEventListener('drop', (ev) => {
    attDragEnd();
    if (!attEnabled) return;
    const files = ev.dataTransfer ? Array.from(ev.dataTransfer.files || []) : [];
    if (!files.length) return;
    ev.preventDefault();                   // 别让浏览器把文件当页面打开
    attAddFiles(files);
  });
}
window.addEventListener('dragend', attDragEnd);
window.addEventListener('blur', attDragEnd);

/* 发送：先乐观插入，再等回包；失败要说清楚（503 = 该账号未绑定牧笛身份）
   附件与文字是**同一条消息**：附件先上传拿 file_id，再随 meta.attachments 一起发。 */
async function sendIm(tab, text, attachments) {
  const atts = attListOf(Array.isArray(attachments) ? attachments : []);
  const meta = atts.length ? { attachments: atts } : null;
  // 只有附件没有文字 ⇒ content 填占位（服务端「content 不能为空」的约束不动）
  const content = String(text || '').trim() ? text : attPlaceholder(atts);

  const clientMsgId = (window.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : `${Date.now()}${Math.random().toString(16).slice(2)}`;
  imAppend({
    msg_id: clientMsgId, seq: 0, sender_uid: (currentUser && currentUser.uid) || '',
    content, meta: meta || {},
  }, tab);

  input.value = '';
  autoGrow();

  try {
    const body = {
      to: tab.uid,
      content,
      client_msg_id: clientMsgId,
      conversation_id: state.im.cid || undefined,
    };
    if (meta) body.meta = meta;
    const res = await fetch('api/im/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken() },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      // 失败：待发区**不清**（可重试，不用重选文件）
      note(`发送失败 HTTP ${res.status}${data.error ? '：' + data.error : ''}`, true);
      return;
    }
    if (data.conversation_id) state.im.cid = data.conversation_id;
    const msg = data.message || {};
    if (msg.msg_id) state.im.seen.add(msg.msg_id);
    if (typeof msg.seq === 'number' && msg.seq > state.im.seq) state.im.seq = msg.seq;
    if (atts.length) attReset();          // 发出去了才清空待发区
    // 第一句消息才把会话建出来 ⇒ 这时才谈得上订阅事件流
    if (!state.im.es && !state.im.degraded) imOpenStream(tab);
  } catch (err) {
    note(`发送失败：${err}`, true);
  }
}

/* ── 发送（仅直连智能体页签）────────────────────────── */

/* iOS 键盘高度：让输入区跟着键盘上移，而不是被盖住 */
if (window.visualViewport) {
  const syncViewport = () => {
    document.documentElement.style.setProperty('--vvh', `${window.visualViewport.height}px`);
  };
  window.visualViewport.addEventListener('resize', syncViewport);
  window.visualViewport.addEventListener('scroll', syncViewport);
  syncViewport();
}

/* 输入框自适应高度（最多 5 行左右） */
function autoGrow() {
  if (!input || input.tagName !== 'TEXTAREA') return;
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 132) + 'px';
}

if (input) {
  input.addEventListener('input', autoGrow);
  input.addEventListener('keydown', (ev) => {
    // 与飞书 / Slack / Discord 一致：Ctrl(⌘)+回车发送，回车 / Shift+回车都是换行。
    // 回车换行完全交给浏览器默认行为，这里不拦；中文输入法组字中的回车更不拦。
    if (ev.key !== 'Enter' || ev.isComposing) return;
    if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
    ev.preventDefault();
    form.requestSubmit();
  });
}

form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  // 空判断与内容分离：只看是不是全空白，发送的是原文 —— 首尾换行也是正文，不裁
  const text = input.value;

  const tab = state.tabs.find((t) => t.id === state.activeId);
  if (!tab) return;
  // 一对一会话：走牧笛（以登录者 uid 署名）；附件与文字同一条消息发出
  if (tab.kind === 'im') {
    if (input.disabled) return;
    if (attBusy()) { note('等待上传完成', true); return; }
    if (attFailed()) { note('有附件上传失败：点一下 chip 重试，或移除后再发', true); return; }
    const atts = attReady();
    if (!text.trim() && !atts.length) return;     // 既没字也没附件 ⇒ 不发空消息
    await sendIm(tab, text, atts);
    return;
  }

  if (!text.trim()) return;
  if (tab.kind === 'flute') return;

  const mine = bubble('我', text, true);
  mine.dataset.mine = '1';

  input.value = '';
  autoGrow();

  try {
    const res = await fetch('say', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken() },
      body: JSON.stringify({ text, tab: state.activeId, session: state.activeId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      note(`上行失败 HTTP ${res.status}${err.error ? '：' + err.error : ''}`, true);
    }
  } catch (err) {
    note(`上行失败：${err}`, true);
  }
});

/* ── 账户：头像 / 名称 / 菜单 ───────────────────────── */

function avatarKey() {
  const name = (currentUser && currentUser.username) || '';
  return 'sh_avatar:' + name;
}

/* 头像：有自定义就显示图，没有就显示首字母 */
function paintAvatar() {
  const name = (currentUser && currentUser.username) || '';
  const initial = (name || '?').charAt(0).toUpperCase();
  let src = '';
  try { src = localStorage.getItem(avatarKey()) || ''; } catch (_) { /* 隐私模式 */ }

  [avatarEl, menuAvatar].forEach((node) => {
    if (!node) return;
    if (src) {
      node.style.backgroundImage = 'url("' + src + '")';
      node.textContent = '';
      node.classList.add('has-img');
    } else {
      node.style.backgroundImage = '';
      node.textContent = initial;
      node.classList.remove('has-img');
    }
  });

  if (meName) meName.textContent = name || '未登录';
  if (menuName) menuName.textContent = name || '未登录';
}

function setMenu(open) {
  if (!menuEl) return;
  menuEl.hidden = !open;
  if (meEl) meEl.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (!open) {
    const box = document.getElementById('logout-confirm');
    if (box) box.hidden = true;
  }
}

/* 上传头像：先裁成 128×128 再存 localStorage，别把原图塞进去 */
function bindAvatar() {
  const file = document.getElementById('avatar-file');
  const pick = document.getElementById('pick-avatar');
  const reset = document.getElementById('reset-avatar');

  if (pick && file) {
    pick.addEventListener('click', () => { file.value = ''; file.click(); });
    file.addEventListener('change', () => {
      const f = file.files && file.files[0];
      if (!f || !/^image\//.test(f.type)) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const S = 128;
          const c = document.createElement('canvas');
          c.width = S; c.height = S;
          const g = c.getContext('2d');
          const k = Math.max(S / img.width, S / img.height);
          const w = img.width * k, h = img.height * k;
          g.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
          try { localStorage.setItem(avatarKey(), c.toDataURL('image/jpeg', 0.85)); } catch (_) { /* 存不下不阻断 */ }
          paintAvatar();
          setMenu(false);
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(f);
    });
  }

  if (reset) {
    reset.addEventListener('click', () => {
      try { localStorage.removeItem(avatarKey()); } catch (_) { /* 忽略 */ }
      paintAvatar();
      setMenu(false);
    });
  }
}

function bindMenu() {
  if (meEl) {
    meEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      setMenu(menuEl.hidden);
    });
  }
  document.addEventListener('click', (ev) => {
    if (!menuEl || menuEl.hidden) return;
    if (menuEl.contains(ev.target) || (meEl && meEl.contains(ev.target))) return;
    setMenu(false);
  });

  const logout = document.getElementById('logout');
  const box = document.getElementById('logout-confirm');
  const cancel = document.getElementById('logout-cancel');
  const yes = document.getElementById('logout-yes');

  if (logout) logout.addEventListener('click', () => { if (box) box.hidden = false; });
  if (cancel) cancel.addEventListener('click', () => { if (box) box.hidden = true; });
  if (yes) yes.addEventListener('click', async () => {
    yes.disabled = true;
    await fetch('api/logout', { method: 'POST', headers: { 'x-csrf-token': csrfToken() } });
    location.href = 'login';
  });
}

async function loadMe() {
  try {
    const res = await fetch('api/me');
    if (needLogin(res)) return;
    const data = await res.json();
    if (data.user) currentUser = data.user;
  } catch (_) { /* 读不到也不挡聊天 */ }
  bindAvatar();
  bindMenu();
  paintAvatar();
}

/* ── 搜索：会话名 / 最后一条 / 当前对话 ─────────────── */

const searchWrap = document.getElementById('search');
const searchInput = document.getElementById('search-input');
const searchResults = document.getElementById('search-results');

function snippet(text, q) {
  const t = String(text || '').replace(/\s+/g, ' ');
  const i = q ? t.toLowerCase().indexOf(q.toLowerCase()) : -1;
  const start = Math.max(0, i - 16);
  return (start > 0 ? '…' : '') + t.slice(start, start + 70) + (t.length > start + 70 ? '…' : '');
}

function openSearch() {
  if (!searchWrap) return;
  searchWrap.hidden = false;
  if (searchInput) { searchInput.value = ''; searchInput.focus(); }
  renderResults('');
}

function closeSearch() {
  if (searchWrap) searchWrap.hidden = true;
}

function renderResults(q) {
  if (!searchResults) return;
  const query = String(q || '').trim();
  searchResults.innerHTML = '';

  if (!query) {
    searchResults.appendChild(el('div', 'search-hint', '搜会话名、最后一条消息，或当前对话里的内容'));
    return;
  }

  const ql = query.toLowerCase();
  const hits = [];

  state.tabs.forEach((t) => {
    const hay = ((t.title || '') + ' ' + (t.last || '')).toLowerCase();
    if (hay.indexOf(ql) >= 0) hits.push({ kind: 'tab', tab: t });
  });
  [...chat.children].forEach((node) => {
    const raw = node.dataset && node.dataset.text;
    if (raw && raw.toLowerCase().indexOf(ql) >= 0) hits.push({ kind: 'msg', node: node, text: raw });
  });

  if (!hits.length) {
    searchResults.appendChild(el('div', 'search-hint', '没有匹配的内容'));
    return;
  }

  hits.slice(0, 40).forEach((h) => {
    const btn = el('button', 'search-item');
    btn.type = 'button';
    if (h.kind === 'tab') {
      btn.appendChild(el('span', 'si-kind', '会话'));
      btn.appendChild(el('span', 'si-title', h.tab.title || h.tab.id));
      if (h.tab.last) btn.appendChild(el('span', 'si-text', snippet(h.tab.last, query)));
      btn.addEventListener('click', () => { closeSearch(); activate(h.tab.id); });
    } else {
      const mine = h.node.classList.contains('me');
      btn.appendChild(el('span', 'si-kind', mine ? '我' : '对话'));
      btn.appendChild(el('span', 'si-title', snippet(h.text, query)));
      btn.addEventListener('click', () => {
        closeSearch();
        h.node.classList.add('hit');
        h.node.scrollIntoView({ block: 'center', behavior: 'smooth' });
        setTimeout(() => h.node.classList.remove('hit'), 1600);
      });
    }
    searchResults.appendChild(btn);
  });
  searchResults.appendChild(el('div', 'search-hint', '共 ' + hits.length + ' 处'));
}

const searchBtn = document.getElementById('search-btn');
const searchClose = document.getElementById('search-close');
if (searchBtn) searchBtn.addEventListener('click', openSearch);
if (searchClose) searchClose.addEventListener('click', closeSearch);
if (searchInput) searchInput.addEventListener('input', (ev) => renderResults(ev.target.value));
if (searchWrap) {
  searchWrap.addEventListener('click', (ev) => { if (ev.target === searchWrap) closeSearch(); });
}

/* ── 手机：右栏抽屉 ───────────────────────────────── */

const panelCol = document.getElementById('col-panel');
const panelToggle = document.getElementById('panel-toggle');
const panelClose = document.getElementById('panel-close');

if (backBtn) backBtn.addEventListener('click', enterList);
if (panelToggle) panelToggle.addEventListener('click', () => panelCol.classList.toggle('open'));
if (panelClose) panelClose.addEventListener('click', () => panelCol.classList.remove('open'));

/* 横竖屏 / 窗口变化：回到对应结构 */
mqMobile.addEventListener('change', (ev) => {
  document.body.classList.remove('mobile-list', 'mobile-chat');
  if (backBtn) backBtn.hidden = true;
  if (meEl) meEl.hidden = false;
  if (topTitle) topTitle.hidden = true;
  if (ev.matches) {
    enterList();
  } else if (state.tabs.length) {
    activate(state.tabs[0].id);
  }
});

loadMe();
loadTabs();


/* ── 设置：外观 ─────────────────────────────────────── */

const settingsEl = document.getElementById('settings');
const appearanceEl = document.getElementById('appearance');
const appearanceHint = document.getElementById('appearance-hint');
const APPEARANCE_LABEL = { system: '跟随系统', time: '跟随时间', light: '浅色', dark: '深色' };

function paintAppearance() {
  if (!appearanceEl || !window.ShellTheme) return;
  const mode = ShellTheme.get();
  const theme = ShellTheme.resolve(mode);
  const dark = theme === 'dark';

  [...appearanceEl.querySelectorAll('button')].forEach((b) => {
    b.setAttribute('aria-checked', b.dataset.mode === mode ? 'true' : 'false');
  });

  if (appearanceHint) {
    let why = '';
    if (mode === 'time') {
      const hhmm = new Date().toTimeString().slice(0, 5);
      why = `（现在 ${hhmm} → ${dark ? '深色' : '浅色'}）`;
    } else if (mode === 'system') {
      why = `（系统当前是${dark ? '深色' : '浅色'}）`;
    }
    appearanceHint.textContent = `当前：${APPEARANCE_LABEL[mode] || mode}${why}`;
  }
}

function openSettings() {
  if (!settingsEl) return;
  setMenu(false);
  settingsEl.hidden = false;
  paintAppearance();
}

function closeSettings() {
  if (settingsEl) settingsEl.hidden = true;
}

if (appearanceEl) {
  appearanceEl.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button[data-mode]');
    if (!btn || !window.ShellTheme) return;
    ShellTheme.set(btn.dataset.mode);
    paintAppearance();
  });
}
const openSettingsBtn = document.getElementById('open-settings');
const settingsCloseBtn = document.getElementById('settings-close');
if (openSettingsBtn) openSettingsBtn.addEventListener('click', openSettings);
if (settingsCloseBtn) settingsCloseBtn.addEventListener('click', closeSettings);
if (settingsEl) {
  settingsEl.addEventListener('click', (ev) => { if (ev.target === settingsEl) closeSettings(); });
}
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape') return;
  setMenu(false);
  closeSearch();
  closeSettings();
});

