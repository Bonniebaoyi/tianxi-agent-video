/* 2026-11-05：本文件只把 toc() 换成 liandan-ui.js v1.6 的写法（目录能收起、窄屏折叠成窄栏不消失），其余保持原版本。 */
/* 炼丹科技官网风网页 · 交互小工具 liandan-ui.js v1.5（2026-11-02）
   不依赖任何框架。页面内容由 HTML（或 Python 生成脚本）直接写好，这里只负责：
   表格排序、筛选和“当前显示 N / 总数 条”计数、分段切换、原生弹窗、悬停预览视频、回到顶部、本地打开时的下载按钮。
   v1.5：加 theme()——日间模式开关，自动放进顶栏 .lt-header（没有顶栏就浮在右上角），不用调用；默认深色、不跟随系统，点了切日间并记住（localStorage「ldk-theme」，和官网同名）。配皮肤 v2.2。
   v1.4：看大图拆成公共图片查看器 liandan-viewer.js（点开就是原图、可缩放拖动、写明分辨率格式大小），这里自动加载它；去掉“原图”跳转按钮。
   v1.3：加 lightbox()——页面里每张内容图（不用加标记）、图片链接（.jpg .png .webp 等，或带 data-lightbox）都能点开在本页弹层看大图，不跳走；← → 翻同组、Esc 或点空白关。自动接上，不用调用。
   v1.2：加 toc()——左侧大纲目录跟着滚动高亮、只展开当前一级的二级、窄屏变成“目录”按钮加弹窗（配皮肤 v2.1 的 .lt-toc）。
   v1.1：加 downloads()——双击打开（file://）时浏览器不认 <a download>，点了会跳到文件本身；这里改成真下载或开新标签。
   配 liandan-official-skin.css v2.0 用；用法见 skill liandan-web-pages 正文“交互小工具”一节。 */
(function () {
  'use strict';
  const $ = (s, r = document) => (typeof s === 'string' ? r.querySelector(s) : s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const zh = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });
  // 这些写法当作“空值”，排序时不管升序降序都排最后
  const EMPTY = new Set(['', '—', '–', '-', '--', '待实测', '暂无', 'N/A', 'n/a']);
  const icon = d => `<svg class="ri" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
  const UP = 'M13.0001 7.82843V20H11.0001V7.82843L5.63614 13.1924L4.22192 11.7782L12.0001 4L19.7783 11.7782L18.3641 13.1924L13.0001 7.82843Z';

  // 单元格的排序值：优先读 data-v，否则读文字；数字列去掉 ¥、积分、逗号等再取数
  function cellValue(tr, i, type) {
    const td = tr.cells[i];
    if (!td) return null;
    const raw = (td.dataset.v ?? td.textContent).trim();
    if (EMPTY.has(raw)) return null;
    if (type === 'num') {
      const n = parseFloat(raw.replace(/,/g, '').replace(/^[^\d.\-]+/, ''));
      return Number.isFinite(n) ? n : null;
    }
    return raw;
  }

  // 表格排序：<th data-sort="num"> 或 <th data-sort="text">；表头只能一行、不能有 colspan
  function sortable(table) {
    table = $(table);
    if (!table || table.dataset.ltSortable) return;
    table.dataset.ltSortable = '1';
    const ths = $$('th[data-sort]', table.tHead || table);
    ths.forEach(th => {
      th.tabIndex = 0;
      th.setAttribute('aria-sort', 'none');
      if (!$('.lt-sort-ico', th)) th.insertAdjacentHTML('beforeend', '<span class="lt-sort-ico" aria-hidden="true"></span>');
      const go = () => {
        const dir = th.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending';
        ths.forEach(o => o.setAttribute('aria-sort', 'none'));
        th.setAttribute('aria-sort', dir);
        const i = th.cellIndex, type = th.dataset.sort, k = dir === 'ascending' ? 1 : -1;
        for (const tbody of table.tBodies) {
          const rows = [...tbody.rows].map(tr => [tr, cellValue(tr, i, type)]);
          rows.sort((a, b) => {
            if (a[1] === null || b[1] === null) return (a[1] === null) - (b[1] === null);
            return (type === 'num' ? a[1] - b[1] : zh.compare(a[1], b[1])) * k;
          });
          tbody.append(...rows.map(r => r[0]));
        }
        table.dispatchEvent(new CustomEvent('lt:sort', { detail: { index: i, dir } }));
      };
      th.addEventListener('click', go);
      th.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }

  // 筛选和计数。条目（表格行或卡片）用 data-* 写好筛选字段，多个值用 | 隔开，例如 data-platform="可灵|即梦"。
  // 同一份数据做了表格和卡片两种视图时，items 两边都写上，计数只算当前视图。
  // LT.collection({ items: '#list tr', search: '#q', selects: { platform: '#platform' }, chips: { cat: '#cats' }, count: '#count', empty: '#empty' })
  function collection(o) {
    const search = o.search && $(o.search), count = o.count && $(o.count), empty = o.empty && $(o.empty);
    const selects = Object.entries(o.selects || {}).map(([k, s]) => [k, $(s)]);
    const chipSets = Object.entries(o.chips || {}).map(([k, s]) => [k, $(s)]);
    const extra = o.test || (() => true); // 页面自己的额外条件，比如价格区间
    function apply() {
      const terms = search ? search.value.trim().toLowerCase().split(/\s+/).filter(Boolean) : [];
      const picked = chipSets.map(([k, box]) => [k, $$('.lt-chip[aria-pressed="true"]', box).map(c => c.dataset.value).filter(v => v !== '')]);
      let shown = 0, total = 0;
      for (const el of $$(o.items)) {
        const text = (el.dataset.search || el.textContent).toLowerCase();
        let ok = terms.every(t => text.includes(t));
        for (const [k, s] of selects) if (ok && s.value) ok = (el.dataset[k] || '').split('|').includes(s.value);
        for (const [k, on] of picked) if (ok && on.length) ok = (el.dataset[k] || '').split('|').some(v => on.includes(v));
        if (ok) ok = extra(el);
        el.hidden = !ok;
        // 同一份数据有“表格 / 卡片”两种视图时，只数当前显示的那个视图里的条目
        if (el.closest('[data-view][hidden]')) continue;
        total++;
        if (ok) shown++;
      }
      if (count) count.innerHTML = `当前显示 <b>${shown}</b> / ${total} 条`;
      if (empty) empty.hidden = shown > 0;
      if (o.onChange) o.onChange(shown, total);
    }
    if (search) search.addEventListener('input', apply);
    selects.forEach(([, s]) => s.addEventListener('change', apply));
    chipSets.forEach(([, box]) => box.addEventListener('click', e => {
      const c = e.target.closest('.lt-chip');
      if (!c || !box.contains(c)) return;
      const all = $('.lt-chip[data-value=""]', box);
      if (c === all) $$('.lt-chip', box).forEach(x => x.setAttribute('aria-pressed', String(x === c)));
      else {
        c.setAttribute('aria-pressed', String(c.getAttribute('aria-pressed') !== 'true'));
        if (all) all.setAttribute('aria-pressed', String(!$('.lt-chip[aria-pressed="true"]:not([data-value=""])', box)));
      }
      apply();
    }));
    apply();
    return { apply };
  }

  // 分段器：<div class="lt-seg"><button data-value="grid" aria-pressed="true">…</button>…</div>
  function segmented(el, onChange) {
    el = $(el);
    const btns = $$('button', el);
    el.setAttribute('role', 'group');
    const pick = b => { btns.forEach(x => x.setAttribute('aria-pressed', String(x === b))); if (onChange) onChange(b.dataset.value, b); };
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (b && el.contains(b)) pick(b); });
    const cur = btns.find(b => b.getAttribute('aria-pressed') === 'true') || btns[0];
    if (cur) pick(cur);
  }

  // 视图切换：分段器按钮的 data-value 对应页面里 [data-view="…"] 的区块；切换后调 onChange（比如重新计数）
  function views(seg, onChange) {
    segmented(seg, v => { $$('[data-view]').forEach(p => { p.hidden = p.dataset.view !== v; }); if (onChange) onChange(v); });
  }

  // 弹窗：原生 <dialog class="lt-dialog">；点遮罩或 [data-close] 关闭，关闭时暂停里面的视频；Esc 由浏览器处理
  function dialog(d) {
    d = $(d);
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    d.addEventListener('close', () => $$('video', d).forEach(v => v.pause()));
    return { el: d, open(fill) { if (fill) fill(d); d.showModal(); }, close() { d.close(); } };
  }

  // 悬停预览视频：卡片加 data-hover-video，里面放 <video data-src="…" muted loop playsinline preload="none">；鼠标移上去才加载
  function hoverVideos(root) {
    root = root ? $(root) : document;
    root.addEventListener('pointerover', e => {
      const card = e.target.closest('[data-hover-video]');
      if (!card || card.classList.contains('playing')) return;
      const v = $('video', card);
      if (!v) return;
      if (!v.getAttribute('src') && v.dataset.src) v.src = v.dataset.src;
      card.classList.add('playing');
      v.play().catch(() => {});
    });
    root.addEventListener('pointerout', e => {
      const card = e.target.closest('[data-hover-video]');
      if (!card || card.contains(e.relatedTarget)) return;
      card.classList.remove('playing');
      const v = $('video', card);
      if (v) v.pause();
    });
  }

  // 回到顶部：滚过一屏后出现
  function backtop() {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'lt-backtop'; b.setAttribute('aria-label', '回到顶部'); b.innerHTML = icon(UP);
    b.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    document.body.append(b);
    const f = () => b.classList.toggle('show', window.scrollY > window.innerHeight);
    window.addEventListener('scroll', f, { passive: true });
    f();
  }


  // 左侧大纲目录：<nav class="lt-toc"> 里的链接由 HTML 写好；这里只做滚动高亮、展开当前一级的二级（a.sub[data-group]）、收起展开
  // v1.6：宽屏目录头上有“收起”按钮，收起后变成左侧一条窄栏（展开按钮 + 每个一级一格编号，悬停看名字，跟着滚动高亮），选择记在 localStorage「ldk-toc」；
  //       窄屏（≤1100）不再整个藏掉，默认就是这条窄栏，点展开从左边滑出完整目录（盖在正文上，点条目、点空白、按 Esc 收回）；手机（≤640）窄栏收成贴左边的“目录”小标签。
  const MENU = 'M3 4H21V6H3V4ZM3 11H21V13H3V11ZM3 18H21V20H3V18Z';
  const CLOSE = 'M11.9997 10.5865L16.9495 5.63672L18.3637 7.05093L13.4139 12.0007L18.3637 16.9504L16.9495 18.3646L11.9997 13.4149L7.04996 18.3646L5.63574 16.9504L10.5855 12.0007L5.63574 7.05093L7.04996 5.63672L11.9997 10.5865Z';
  const FOLD = 'M5 5H13V19H5V5ZM19 19H15V5H19V19ZM4 3C3.44772 3 3 3.44772 3 4V20C3 20.5523 3.44772 21 4 21H20C20.5523 21 21 20.5523 21 20V4C21 3.44772 20.5523 3 20 3H4ZM7 12L11 8.5V15.5L7 12Z';
  const UNFOLD = 'M5 5H13V19H5V5ZM19 19H15V5H19V19ZM4 3C3.44772 3 3 3.44772 3 4V20C3 20.5523 3.44772 21 4 21H20C20.5523 21 21 20.5523 21 20V4C21 3.44772 20.5523 3 20 3H4ZM11 12L7 8.5V15.5L11 12Z';
  const TOC_KEY = 'ldk-toc';
  function toc(nav) {
    nav = $(nav || '.lt-toc');
    if (!nav || nav.dataset.ltBound) return;
    nav.dataset.ltBound = '1';
    const box = nav.closest('.lt-with-toc');
    const links = $$('a[href^="#"]', nav).filter(a => a.getAttribute('href').length > 1);
    const items = links.map(a => ({ a, el: document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1))) })).filter(x => x.el);

    // 目录头：原来的 <h4> 加一个收起按钮
    const head = document.createElement('div');
    head.className = 'lt-toc-head';
    const h4 = $('h4', nav);
    if (h4) head.append(h4); else head.innerHTML = '<h4>目录</h4>';
    const foldBtn = document.createElement('button');
    foldBtn.type = 'button'; foldBtn.className = 'lt-toc-btn';
    head.append(foldBtn);
    nav.prepend(head);
    // 窄栏：展开按钮 + 一级条目编号
    const rail = document.createElement('div');
    rail.className = 'lt-toc-rail';
    rail.innerHTML = '<button type="button" class="lt-toc-btn open" aria-label="展开目录" title="展开目录">' + icon(UNFOLD) + '<span>目录</span></button>';
    const tops = links.filter(a => !a.classList.contains('sub'));
    const railLinks = tops.map((a, i) => {
      const r = document.createElement('a');
      r.href = a.getAttribute('href'); r.textContent = String(i + 1).padStart(2, '0');
      r.title = a.textContent.trim(); r.setAttribute('aria-label', r.title);
      rail.append(r); return r;
    });
    nav.append(rail);
    const mask = document.createElement('div');
    mask.className = 'lt-toc-mask'; mask.hidden = true;
    document.body.append(mask);

    const narrow = matchMedia('(max-width: 1100px)');
    let userFolded = false;
    try { userFolded = localStorage.getItem(TOC_KEY) === 'folded'; } catch (e) {}
    const isDrawer = () => nav.classList.contains('drawer');
    let lastFolded = null;
    const paint = () => {
      const folded = narrow.matches || userFolded;
      if (box) box.classList.toggle('toc-folded', folded);
      // 正文宽度变了：发一次 resize，让图表（ECharts、canvas）按新宽度重排，不撑出横向滚动条
      if (folded !== lastFolded) { if (lastFolded !== null || folded) requestAnimationFrame(() => window.dispatchEvent(new Event('resize'))); lastFolded = folded; }
      nav.classList.toggle('toc-folded', folded);
      const d = isDrawer();
      foldBtn.innerHTML = icon(d ? CLOSE : FOLD);
      foldBtn.title = d ? '关闭目录' : '收起目录'; foldBtn.setAttribute('aria-label', foldBtn.title);
    };
    const openDrawer = () => { nav.classList.add('drawer'); mask.hidden = false; paint(); spy(true); };
    const closeDrawer = () => { nav.classList.remove('drawer'); mask.hidden = true; nav.scrollTop = 0; paint(); };
    const remember = v => { userFolded = v; try { localStorage.setItem(TOC_KEY, v ? 'folded' : 'open'); } catch (e) {} paint(); spy(true); };
    foldBtn.addEventListener('click', () => { if (isDrawer()) closeDrawer(); else remember(true); });
    $('.open', rail).addEventListener('click', () => { if (narrow.matches) openDrawer(); else remember(false); });
    mask.addEventListener('click', closeDrawer);
    nav.addEventListener('click', e => { if (isDrawer() && e.target.closest('a')) closeDrawer(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && isDrawer()) closeDrawer(); });
    narrow.addEventListener('change', () => { if (!narrow.matches && isDrawer()) closeDrawer(); paint(); });

    let cur = null;
    function spy(force) {
      const line = window.innerHeight * 0.3;
      let hit = null;
      for (const x of items) if (x.el.getBoundingClientRect().top <= line) { if (!hit || x.el.getBoundingClientRect().top >= hit.el.getBoundingClientRect().top) hit = x; }
      if (!hit) hit = items[0];
      if (!hit || (hit === cur && force !== true)) return;
      cur = hit;
      const group = hit.a.classList.contains('sub') ? hit.a.dataset.group : decodeURIComponent(hit.a.getAttribute('href').slice(1));
      links.forEach(a => {
        const id = decodeURIComponent(a.getAttribute('href').slice(1));
        a.classList.toggle('on', a === hit.a || (!a.classList.contains('sub') && id === group));
        if (a.classList.contains('sub')) a.classList.toggle('show', a.dataset.group === group);
      });
      railLinks.forEach(r => r.classList.toggle('on', decodeURIComponent(r.getAttribute('href').slice(1)) === group));
      // 当前条目滚进目录栏可视范围，不动页面本身；窄栏时看编号那一格
      const on = (box && box.classList.contains('toc-folded') && !isDrawer()) ? railLinks.find(r => r.classList.contains('on')) : hit.a;
      if (!on || !on.offsetParent) return;
      const r = on.getBoundingClientRect(), n = nav.getBoundingClientRect();
      if (r.top < n.top || r.bottom > n.bottom) nav.scrollTop += r.top - n.top - n.height / 3;
    }
    let raf = 0;
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; spy(); }); }, { passive: true });
    window.addEventListener('resize', () => spy());
    paint();
    spy();
  }

  // 底部轻提示：toast('已下载 xx.png')，几秒后自己消失
  function toast(msg, ms = 4000) {
    let box = $('.lt-toast');
    if (!box) {
      box = document.createElement('div'); box.className = 'lt-toast'; box.setAttribute('role', 'status');
      box.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:9999;max-width:min(92vw,560px);padding:12px 18px;border-radius:12px;'
        + 'background:var(--lt-panel-2,#15191b);color:var(--lt-text,#f4f4f4);border:1px solid var(--lt-line,#323638);box-shadow:0 12px 40px rgba(0,0,0,.45);font-size:14px;line-height:1.6;transition:opacity .25s';
      document.body.append(box);
    }
    box.textContent = msg; box.style.opacity = '1'; box.hidden = false;
    clearTimeout(box._t); box._t = setTimeout(() => { box.style.opacity = '0'; setTimeout(() => { box.hidden = true; }, 300); }, ms);
  }

  // 下载按钮：<a href="素材/x.png" download>。网址打开（http）时浏览器自己会下载，这里不管。
  // 双击打开（file://）时浏览器不认 download、也不让脚本读本地文件，点了就跳到图片本身。处理办法：
  //   1. 页面旁边有 下载数据/（skill 的 make_download_data.py 生成，图片和文字文件转成的脚本）→ 取出来直接存进“下载”文件夹；
  //   2. 浏览器本来就会下载的类型（zip、docx 等）→ 不拦；
  //   3. 其余（视频、音频、没生成数据的）→ 在新标签打开，当前页面不动，并提示怎么存。
  const NATIVE = /\.(zip|rar|7z|docx?|xlsx?|pptx?|epub|mid|midi|psd|aep|exe|dmg)$/i;
  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', txt: 'text/plain;charset=utf-8',
    md: 'text/markdown;charset=utf-8', srt: 'text/plain;charset=utf-8', json: 'application/json', csv: 'text/csv;charset=utf-8' };
  const loadScript = src => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = () => { s.remove(); ok(); }; s.onerror = () => { s.remove(); bad(); }; document.head.append(s); });
  let dlIndex = {}; const waiting = {};
  window.__LT_DL = (key, b64) => { const w = waiting[key]; if (w) { delete waiting[key]; w(b64); } };
  async function fromData(file, key) {
    const got = new Promise(ok => { waiting[key] = ok; });
    await loadScript('下载数据/' + file);
    const b64 = await got, bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  function downloads() {
    if (location.protocol !== 'file:' || !$('a[download]')) return;
    // 目录先读好，点击时就能当场决定（开新标签必须在点击当下，晚了会被浏览器当弹窗拦掉）
    loadScript('下载数据/目录.js').then(() => { dlIndex = window.__LT_DL_INDEX || {}; }, () => {});
    document.addEventListener('click', async e => {
      const a = e.target.closest('a[download]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const href = a.getAttribute('href') || '';
      if (!href || href.startsWith('#') || /^(https?:|data:|blob:)/.test(href) || NATIVE.test(href.split(/[?#]/)[0])) return;
      e.preventDefault();
      const key = decodeURI(href.split(/[?#]/)[0]);
      const name = a.getAttribute('download') || key.split('/').pop();
      const ext = (key.split('.').pop() || '').toLowerCase();
      const file = dlIndex[key];
      if (!file) {
        window.open(a.href, '_blank', 'noopener');
        const how = /^(mp4|webm|mov|mp3|wav|m4a|ogg|flac)$/.test(ext) ? '点播放器右下角 ⋮ →“下载”' : /^(png|jpe?g|webp|gif)$/.test(ext) ? '右键图片 →“图片另存为”' : '按 ⌘S（Windows 按 Ctrl+S）';
        toast(`本地打开的网页不能直接下载，已在新标签打开 ${name}：${how}。这个文件也就在教程文件夹的 ${key}`, 7000);
        return;
      }
      if (a.dataset.busy) return; a.dataset.busy = '1';
      try {
        const bytes = await fromData(file, key).catch(() => null);
        if (bytes) {
          const url = URL.createObjectURL(new Blob([bytes], { type: MIME[ext] || 'application/octet-stream' }));
          const t = document.createElement('a'); t.href = url; t.download = name; document.body.append(t); t.click(); t.remove();
          setTimeout(() => URL.revokeObjectURL(url), 60000);
          toast(`已下载 ${name}，在“下载”文件夹里`);
        } else toast(`下载数据读不出来：${name} 在教程文件夹的 ${key}，直接去那里拿`, 7000);
      } finally { delete a.dataset.busy; }
    });
  }


  // 日间模式开关（v1.5）：默认深色、不跟随系统；点了切到日间并记住，切回深色清掉记录（同官网 官网主题/主题/theme.js 的规矩）。
  // 页面 <head> 里那一行小脚本先把记住的日间模式套上，免得打开时先黑一下再变白；没写那行这里也会补上。
  const THEME_KEY = 'ldk-theme';
  const SUN = 'M12 18C8.68629 18 6 15.3137 6 12C6 8.68629 8.68629 6 12 6C15.3137 6 18 8.68629 18 12C18 15.3137 15.3137 18 12 18ZM12 16C14.2091 16 16 14.2091 16 12C16 9.79086 14.2091 8 12 8C9.79086 8 8 9.79086 8 12C8 14.2091 9.79086 16 12 16ZM11 1H13V4H11V1ZM11 20H13V23H11V20ZM3.51472 4.92893L4.92893 3.51472L7.05025 5.63604L5.63604 7.05025L3.51472 4.92893ZM16.9497 18.364L18.364 16.9497L20.4853 19.0711L19.0711 20.4853L16.9497 18.364ZM19.0711 3.51472L20.4853 4.92893L18.364 7.05025L16.9497 5.63604L19.0711 3.51472ZM5.63604 16.9497L7.05025 18.364L4.92893 20.4853L3.51472 19.0711L5.63604 16.9497ZM23 11V13H20V11H23ZM4 11V13H1V11H4Z';
  const MOON = 'M10 7C10 10.866 13.134 14 17 14C18.9584 14 20.729 13.1957 21.9995 11.8995C22 11.933 22 11.9665 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C12.0335 2 12.067 2 12.1005 2.00049C10.8043 3.27098 10 5.04157 10 7ZM4 12C4 16.4183 7.58172 20 12 20C15.0583 20 17.7158 18.2839 19.062 15.7621C18.3945 15.9187 17.7035 16 17 16C12.0294 16 8 11.9706 8 7C8 6.29648 8.08133 5.60547 8.2379 4.938C5.71611 6.28423 4 8.9417 4 12Z';
  const root = document.documentElement;
  const curTheme = () => (root.dataset.theme === 'light' ? 'light' : 'dark');
  function paintTheme() {
    const light = curTheme() === 'light', label = light ? '切换为夜间模式' : '切换为日间模式';
    $$('[data-theme-toggle]').forEach(b => { b.title = label; b.setAttribute('aria-label', label); b.setAttribute('aria-pressed', String(light)); b.innerHTML = icon(light ? MOON : SUN); });
    const meta = $('meta[name="theme-color"]'); if (meta) meta.content = light ? '#f6f9fe' : '#080b0d';
  }
  function setTheme(t) {
    try { if (t === 'light') localStorage.setItem(THEME_KEY, 'light'); else localStorage.removeItem(THEME_KEY); } catch (e) { /* 存不了就只在本页生效 */ }
    root.classList.add('lt-theme-switching');   // 切换那一下关掉过渡，免得各处颜色快慢不一地渐变
    if (t === 'light') root.dataset.theme = 'light'; else root.dataset.theme = 'dark';
    paintTheme();
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('lt-theme-switching')));
    dispatchEvent(new CustomEvent('lt-theme-change', { detail: { theme: t } }));   // 图表这类自己画颜色的，听这个事件重画
  }
  function theme() {
    if (!$('[data-theme-toggle]')) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'lt-theme-toggle'; b.setAttribute('data-theme-toggle', '');
      const bar = $('.lt-header .lt-container') || $('.lt-header');
      if (bar) bar.append(b); else { b.classList.add('float'); document.body.append(b); }
    }
    $$('[data-theme-toggle]').forEach(b => { if (b.dataset.ltBound) return; b.dataset.ltBound = '1'; b.addEventListener('click', () => setTheme(curTheme() === 'light' ? 'dark' : 'light')); });
    paintTheme();
  }
  try { if (!root.dataset.theme && localStorage.getItem(THEME_KEY) === 'light') root.dataset.theme = 'light'; } catch (e) {}
  addEventListener('storage', e => { if (e.key === THEME_KEY) { if (e.newValue === 'light') root.dataset.theme = 'light'; else root.dataset.theme = 'dark'; paintTheme(); } });
  theme.get = curTheme; theme.set = setTheme;

  // 看大图：交给公共图片查看器 liandan-viewer.js（同目录），这里自动加载；页面已经自己引用了就不重复加载
  const HERE_JS = (document.currentScript && document.currentScript.src || '').replace(/[^/]*$/, '');
  if (!window.LTViewer && HERE_JS) loadScript(HERE_JS + 'liandan-viewer.js').catch(() => console.warn('liandan-viewer.js 没找到：重跑 setup_assets.sh 把它拷进 assets/'));
  const lightbox = () => window.LTViewer;

  window.LT = { sortable, collection, segmented, views, dialog, hoverVideos, backtop, icon, toast, downloads, toc, lightbox, theme };
  // 自动接上：放日间模式开关（body 加 data-no-theme 可不放，只限视频渲染页这类不给人读的页面）；所有带 data-sort 表头的 table.lt-table 都能排序；本地打开时接管下载按钮
  const auto = () => { if (!document.body.hasAttribute('data-no-theme')) theme(); $$('table.lt-table').forEach(t => { if ($('th[data-sort]', t)) sortable(t); }); downloads(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
})();
