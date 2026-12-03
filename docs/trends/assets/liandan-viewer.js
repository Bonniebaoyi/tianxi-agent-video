/* 炼丹科技 · 公共图片查看器 liandan-viewer.js v1.1（2026-10-31）
   v1.1：加“原尺寸拼接大图”——合集（逐帧拼图、每秒 N 帧、对照拼图、缩略图墙）配一个按钮，点了把这一组的原图按网页上的行列拼起来看，
     每格是原图的原始像素，能缩放、拖动、切 1:1，底部写总尺寸和格数；不另存大图。写法见文末“拼接大图”。
   不依赖任何框架和皮肤，任何网页加一行 <script src="assets/liandan-viewer.js"></script> 就能用；liandan-ui.js v1.4 起会自动加载它。
   做什么：页面里每张内容图、每个图片链接点了都在本页弹层打开，显示的就是原图文件本身（不另开标签、没有“原图”跳转按钮）。
     · 打开时适应屏幕（小图按 100% 显示，不放大发糊）；滚轮、双指捏合缩放，按住拖动；单击或双击在“适应屏幕”和“1:1 原始像素”之间切换
     · 底部写明：文件名、分辨率、宽高比、格式、文件大小、透明通道、当前显示比例；外网图写来源站点
     · ← → 翻同一组，+ − 缩放，0 适应屏幕，1 原始像素，Esc 或点空白关闭，关掉停在原处
   哪些图会被接管：不在链接里、不在页头和目录里、显示边长 ≥ 48 像素、没写 data-no-zoom 的 <img>；指向图片文件（.jpg .png .webp 等）或带 data-lightbox 的链接。
     · 缩略图和原图不是同一个文件：<img src="缩略图" data-zoom="原图">
     · 分组：data-lightbox="组名"；没写的，同一个 section / article / .lt-card 里的图一起翻
     · 说明文字：data-caption → figcaption → alt → 链接文字
     · 不接管：图加 data-no-zoom，链接加 data-no-lightbox，带 download 的下载按钮
   文件大小、格式、色彩：双击打开（file://）时浏览器读不到，生成页面后跑一次
     python3 ~/.claude/skills/liandan-web-pages/scripts/make_image_meta.py <页面.html>
   写出同目录的 <页面名>_图片信息.js，查看器打开时自动读。没跑也能用，只是少文件大小（分辨率总能读到）。
   拼接大图（v1.1）：按钮带 data-grid-zoom，点了在查看器里拼。两种写法：
     · 格子是一张张 <img>：<button data-grid-zoom>原尺寸大图</button> 放在合集的 figure / section / article 里（或 data-grid-zoom="#合集id"），
       拼的是里面每张图的原图（data-zoom，没有就用 src），列数按网页上第一行有几张自动数，也可以写 data-grid-cols="8"
     · 合集在网页上是一张预先拼好的小图：按钮直接写 data-grid-items='[["原图1.png","格子标签"],…]' 和 data-grid-cols
     · 可选：data-caption（标题）、data-grid-gap（格子间距，原图像素，默认 8）
     每格大小按第一张原图算；格子标签在任何缩放下都按屏幕 13 像素显示。图按顺序几张几张地载入，关掉就释放。 */
(function () {
  'use strict';
  if (window.LTViewer) return;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const IMG_EXT = /\.(jpe?g|png|webp|gif|avif|bmp|svg)$/i;
  const ic = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
  const P = {
    close: 'M11.9997 10.5865L16.9495 5.63672L18.3637 7.05093L13.4139 12.0007L18.3637 16.9504L16.9495 18.3646L11.9997 13.4149L7.04996 18.3646L5.63574 16.9504L10.5855 12.0007L5.63574 7.05093L7.04996 5.63672L11.9997 10.5865Z',
    prev: 'M10.8284 12.0007L15.7782 16.9504L14.364 18.3646L8 12.0007L14.364 5.63672L15.7782 7.05093L10.8284 12.0007Z',
    next: 'M13.1717 12.0007L8.22192 7.05093L9.63614 5.63672L16.0001 12.0007L9.63614 18.3646L8.22192 16.9504L13.1717 12.0007Z',
    zin: 'M18.031 16.6168L22.3137 20.8995L20.8995 22.3137L16.6168 18.031C15.0769 19.263 13.124 20 11 20C6.032 20 2 15.968 2 11C2 6.032 6.032 2 11 2C15.968 2 20 6.032 20 11C20 13.124 19.263 15.0769 18.031 16.6168ZM16.0247 15.8748C17.2475 14.6146 18 12.8956 18 11C18 7.1325 14.8675 4 11 4C7.1325 4 4 7.1325 4 11C4 14.8675 7.1325 18 11 18C12.8956 18 14.6146 17.2475 15.8748 16.0247L16.0247 15.8748ZM10 10V7H12V10H15V12H12V15H10V12H7V10H10Z',
    zout: 'M18.031 16.6168L22.3137 20.8995L20.8995 22.3137L16.6168 18.031C15.0769 19.263 13.124 20 11 20C6.032 20 2 15.968 2 11C2 6.032 6.032 2 11 2C15.968 2 20 6.032 20 11C20 13.124 19.263 15.0769 18.031 16.6168ZM16.0247 15.8748C17.2475 14.6146 18 12.8956 18 11C18 7.1325 14.8675 4 11 4C7.1325 4 4 7.1325 4 11C4 14.8675 7.1325 18 11 18C12.8956 18 14.6146 17.2475 15.8748 16.0247L16.0247 15.8748ZM7 10H15V12H7V10Z',
    fit: 'M16 3H22V9H20V5H16V3ZM2 3H8V5H4V9H2V3ZM20 19V15H22V21H16V19H20ZM4 19H8V21H2V15H4V19Z',
  };

  // ---------- 图片参数 ----------
  let META = null, metaTry = null;
  const abs = u => { try { return decodeURI(new URL(u, location.href).href); } catch (_) { return u; } };
  function loadMeta() {
    if (metaTry) return metaTry;
    const page = decodeURIComponent(location.pathname.split('/').pop() || 'index.html').replace(/\.html?$/i, '');
    metaTry = new Promise(ok => {
      const s = document.createElement('script');
      s.src = encodeURI(page + '_图片信息.js');
      const done = () => {
        s.remove(); META = {};
        const raw = window.__LT_IMG_META || {};
        for (const k in raw) META[abs(k)] = raw[k];
        ok();
      };
      s.onload = done; s.onerror = done; document.head.append(s);
    });
    return metaTry;
  }
  const fmtBytes = b => b >= 1048576 ? (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : b + ' B';
  function ratio(w, h) {
    const g = (a, b) => b ? g(b, a % b) : a, k = g(w, h);
    return w / k <= 32 && h / k <= 32 ? `${w / k}:${h / k}` : `${(w / h).toFixed(2)}:1`;
  }
  async function bytesOf(src) {
    const e = performance.getEntriesByName(new URL(src, location.href).href).pop();
    if (e && e.encodedBodySize) return e.encodedBodySize;
    if (/^https?:$/.test(location.protocol) && new URL(src, location.href).origin === location.origin) {
      try { const r = await fetch(src, { method: 'HEAD' }); const n = +r.headers.get('content-length'); if (n) return n; } catch (_) {}
    }
    return 0;
  }

  // ---------- 哪些元素能点开 ----------
  function srcOf(el) {
    if (el.tagName === 'IMG') return el.dataset.zoom ? el.dataset.zoom : (el.currentSrc || el.src);
    return el.getAttribute('href');
  }
  function zoomable(img) {
    if (img.hasAttribute('data-no-zoom') || img.closest('.lt-viewer')) return false;
    if (img.hasAttribute('data-zoom')) return true;
    if (img.closest('a[href], button, header, .lt-header, nav, .lt-toc, footer')) return false;
    const r = img.getBoundingClientRect();
    return Math.min(r.width, r.height) >= 48 && !!(img.currentSrc || img.src);
  }
  const isImgLink = a => !a.hasAttribute('download') && !a.hasAttribute('data-no-lightbox') &&
    (a.hasAttribute('data-lightbox') || IMG_EXT.test((a.getAttribute('href') || '').split(/[?#]/)[0]));
  const targets = () => $$('a[href], img').filter(el => el.tagName === 'IMG' ? zoomable(el) : isImgLink(el));
  function captionOf(el) {
    if (el.dataset.caption) return el.dataset.caption;
    const img = el.tagName === 'IMG' ? el : $('img', el);
    const cap = el.closest('figure') && $('figcaption', el.closest('figure'));
    return (cap && cap.textContent.trim()) || (img && img.alt) || el.title || el.textContent.trim() || '';
  }

  // ---------- 弹层 ----------
  let V = null;
  function build() {
    const st = document.createElement('style');
    st.textContent = `.lt-viewer{width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:rgba(6,8,13,.97);color:#e8ecf3;font:14px/1.6 Inter,"PingFang SC","Microsoft YaHei",sans-serif}
.lt-viewer[open]{display:grid;grid-template-rows:auto 1fr auto}
.lt-viewer::backdrop{background:transparent}
.lt-viewer .bar{display:flex;align-items:center;gap:4px;padding:8px 10px 8px 18px;color:#aab3c2}
.lt-viewer .bar .n{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lt-viewer button{all:unset;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:36px;min-width:36px;padding:0 6px;box-sizing:border-box;border-radius:8px;color:#e8ecf3;font-size:13px}
.lt-viewer button:hover{background:rgba(255,255,255,.1)}
.lt-viewer .pct{min-width:52px;text-align:center;font-variant-numeric:tabular-nums;color:#cfd6e2}
.lt-viewer .stage{position:relative;overflow:hidden;min-height:0;touch-action:none;cursor:zoom-in}
.lt-viewer .stage.one{cursor:grab}.lt-viewer .stage.drag{cursor:grabbing}
.lt-viewer .stage img{position:absolute;left:0;top:0;transform-origin:0 0;max-width:none;max-height:none;user-select:none;-webkit-user-drag:none;box-shadow:0 20px 80px rgba(0,0,0,.6);background:repeating-conic-gradient(#2a2f38 0 25%,#1d2129 0 50%) 0 0/16px 16px}
.lt-viewer .stage .grid{position:absolute;left:0;top:0;transform-origin:0 0;box-shadow:0 20px 80px rgba(0,0,0,.6)}
.lt-viewer .stage .grid .c{position:absolute;background:#1a1e26;overflow:hidden}
.lt-viewer .stage .grid img{position:static;display:block;width:100%;height:100%;transform:none;box-shadow:none;background:none}
.lt-viewer .stage .grid .lab{position:absolute;left:0;top:0;padding:.15em .5em;background:rgba(0,0,0,.72);color:#fff;font:600 calc(13px * var(--inv,1))/1.4 Menlo,Consolas,monospace;white-space:nowrap;pointer-events:none}
.lt-viewer .msg{position:absolute;inset:0;display:grid;place-items:center;padding:24px;text-align:center;color:#aab3c2}
.lt-viewer .nav{position:absolute;top:50%;transform:translateY(-50%);width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.08);z-index:2}
.lt-viewer .nav.prev{left:10px}.lt-viewer .nav.next{right:10px}.lt-viewer .nav[hidden]{display:none}
.lt-viewer .foot{padding:8px 20px 14px;text-align:center;max-height:24dvh;overflow:auto}
.lt-viewer .cap{color:#e8ecf3}
.lt-viewer .meta{margin-top:2px;font-size:12.5px;color:#8e98a8;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.lt-viewer .meta b{font-weight:500;color:#cfd6e2}
@media (max-width:640px){.lt-viewer .nav{top:auto;bottom:10px;transform:none}.lt-viewer .bar .n{display:none}}`;
    document.head.append(st);
    const d = document.createElement('dialog');
    d.className = 'lt-viewer';
    d.innerHTML = `<div class="bar"><span class="n"></span>
<button type="button" data-z="out" title="缩小（−）">${ic(P.zout)}</button><span class="pct"></span><button type="button" data-z="in" title="放大（+）">${ic(P.zin)}</button>
<button type="button" data-z="fit" title="适应屏幕（0）">${ic(P.fit)}</button><button type="button" data-z="one" title="原始像素 1:1（1）">1:1</button>
<button type="button" data-close title="关闭（Esc）">${ic(P.close)}</button></div>
<div class="stage"><img alt="" referrerpolicy="no-referrer" draggable="false"><div class="grid" hidden></div><div class="msg" hidden></div>
<button type="button" class="nav prev" title="上一张（←）">${ic(P.prev)}</button><button type="button" class="nav next" title="下一张（→）">${ic(P.next)}</button></div>
<div class="foot"><div class="cap"></div><div class="meta"></div></div>`;
    document.body.append(d);
    const stage = $('.stage', d), img = $('.stage > img', d), grid = $('.grid', d), msg = $('.msg', d), pct = $('.pct', d), metaEl = $('.meta', d);
    let list = [], i = 0, s = 1, fitS = 1, tx = 0, ty = 0, w = 0, h = 0, info = {};
    let view = img, G = null;   // G：拼接大图的状态 {n, cols, rows, cw, ch, loaded, cap}

    const apply = () => {
      view.style.transform = `translate(${tx}px,${ty}px) scale(${s})`;
      if (G) grid.style.setProperty('--inv', 1 / s);
      pct.textContent = w ? Math.round(s * 100) + '%' : '';
      stage.classList.toggle('one', s > fitS + 1e-3);
      renderMeta();
    };
    const clampPan = () => {
      const W = stage.clientWidth, H = stage.clientHeight, iw = w * s, ih = h * s;
      tx = iw <= W ? (W - iw) / 2 : Math.min(0, Math.max(W - iw, tx));
      ty = ih <= H ? (H - ih) / 2 : Math.min(0, Math.max(H - ih, ty));
    };
    const fit = () => {
      if (!w) return;
      fitS = Math.min(1, (stage.clientWidth - 24) / w, (stage.clientHeight - 24) / h);
      s = fitS; clampPan(); apply();
    };
    const zoomAt = (ns, cx = stage.clientWidth / 2, cy = stage.clientHeight / 2) => {
      if (!w) return;
      ns = Math.min(Math.max(ns, Math.min(fitS, 1) * .5), 16);
      tx = cx - (cx - tx) * ns / s; ty = cy - (cy - ty) * ns / s; s = ns; clampPan(); apply();
    };
    function renderMeta() {
      if (G) {
        metaEl.innerHTML = [`<b>原尺寸拼接</b>`, `${G.n} 格（${G.cols} 列 × ${G.rows} 行）`, w ? `总尺寸 <b>${w} × ${h}</b> 像素` : '', G.cw ? `每格 ${G.cw} × ${G.ch}` : '',
          G.loaded < G.n ? `已载入 ${G.loaded} / ${G.n}` : '全部载入', w ? `当前显示 ${Math.round(s * 100)}%` : ''].filter(Boolean).join(' · ');
        return;
      }
      const el = list[i]; if (!el) return;
      const src = srcOf(el), u = new URL(src, location.href);
      const name = decodeURIComponent(u.pathname.split('/').pop() || '') || src;
      const m = (META || {})[abs(src)] || [];
      const fmt = m[2] || ((name.match(/\.([a-z0-9]+)$/i) || [])[1] || '').toUpperCase().replace('JPG', 'JPEG');
      const parts = [];
      parts.push(`<b>${name.replace(/</g, '&lt;')}</b>`);
      if (w) parts.push(`分辨率 <b>${w} × ${h}</b> 像素`, `宽高比 ${ratio(w, h)}`);
      if (fmt) parts.push(`格式 ${fmt}`);
      const b = m[4] || info.bytes;
      if (b) parts.push(`文件大小 ${fmtBytes(b)}`);
      if (m.length) parts.push(m[3] ? '带透明通道' : '不透明');
      if (w) parts.push(`当前显示 ${Math.round(s * 100)}%`);
      if (u.origin !== location.origin && /^https?:/.test(u.protocol)) parts.push(`来源站点 ${u.host}`);
      metaEl.innerHTML = parts.join(' · ');
    }
    const show = k => {
      i = (k + list.length) % list.length;
      const el = list[i];
      endGrid();
      w = h = 0; info = {}; msg.hidden = true; img.hidden = false; img.style.transform = '';
      img.removeAttribute('src'); img.src = srcOf(el); img.alt = captionOf(el);
      $('.cap', d).textContent = captionOf(el);
      $('.n', d).textContent = list.length > 1 ? `${i + 1} / ${list.length}` : '';
      $$('.nav', d).forEach(b => { b.hidden = list.length < 2; });
      renderMeta();
    };
    function endGrid() { if (!G) return; G.stop = true; G = null; grid.hidden = true; grid.innerHTML = ''; view = img; }
    // 拼接大图：items = [[原图地址, 格子标签], …]
    async function showGrid(items, cols, cap, gap) {
      endGrid();
      img.hidden = true; img.removeAttribute('src'); msg.hidden = true; grid.hidden = false; grid.innerHTML = ''; view = grid;
      const n = items.length; cols = Math.max(1, Math.min(cols || n, n));
      const g = G = { n, cols, rows: Math.ceil(n / cols), cw: 0, ch: 0, loaded: 0 };
      w = h = 0; $('.cap', d).textContent = cap || ''; $('.n', d).textContent = ''; $$('.nav', d).forEach(b => { b.hidden = true; });
      renderMeta();
      const first = new Image(); first.src = items[0][0];
      try { await first.decode(); } catch (_) { if (g !== G) return; msg.hidden = false; msg.textContent = '第一张原图载入不了，拼不出来：' + items[0][0]; return; }
      if (g !== G) return;
      g.cw = first.naturalWidth; g.ch = first.naturalHeight;
      w = cols * g.cw + (cols - 1) * gap; h = g.rows * g.ch + (g.rows - 1) * gap;
      grid.style.width = w + 'px'; grid.style.height = h + 'px';
      const cells = items.map(([src, lab], k) => {
        const c = document.createElement('div'); c.className = 'c';
        c.style.cssText = `left:${(k % cols) * (g.cw + gap)}px;top:${Math.floor(k / cols) * (g.ch + gap)}px;width:${g.cw}px;height:${g.ch}px`;
        if (lab) { const l = document.createElement('span'); l.className = 'lab'; l.textContent = lab; c.append(l); }
        grid.append(c); return [c, src];
      });
      fit();
      // 按顺序几张几张地载入，不一次塞几十张原图给浏览器
      let next = 0;
      const one = async () => {
        while (next < cells.length && g === G) {
          const [c, src] = cells[next++];
          const im = new Image(); im.decoding = 'async'; im.alt = ''; im.draggable = false; im.src = src;
          try { await im.decode(); } catch (_) {}
          if (g !== G) return;
          c.prepend(im); g.loaded++; renderMeta();
        }
      };
      await Promise.all(Array.from({ length: 4 }, one));
    }
    img.addEventListener('load', async () => {
      w = img.naturalWidth; h = img.naturalHeight; img.style.width = w + 'px'; img.style.height = h + 'px'; fit();
      const el = list[i]; const b = await bytesOf(img.src); if (el === list[i] && b) { info.bytes = b; renderMeta(); }
    });
    img.addEventListener('error', () => {
      if (!img.getAttribute('src')) return;
      img.hidden = true; msg.hidden = false; pct.textContent = '';
      msg.textContent = '这张图显示不出来：原网站可能不让别的网页引用，或者图已经下架。可以去页面上写的来源文章里看。';
    });

    // 拖动、捏合、单击切换
    const pts = new Map(); let moved = 0, pinch0 = null, downOn = null;   // 按下时点在哪（抓了指针以后松开事件的 target 都变成 stage，不能用）
    stage.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      if (!pts.size) downOn = e.target;
      stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s }; }
      stage.classList.add('drag');
    });
    stage.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      const [x0, y0] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2 && pinch0) {
        const [a, b] = [...pts.values()], r = stage.getBoundingClientRect();
        zoomAt(pinch0.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch0.d, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); moved = 99; return;
      }
      tx += e.clientX - x0; ty += e.clientY - y0; moved += Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0); clampPan(); apply();
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId); if (pts.size < 2) pinch0 = null; if (!pts.size) stage.classList.remove('drag');
      if (e.type === 'pointerup' && moved < 6 && !pts.size) {
        if (downOn === img || (G && grid.contains(downOn))) {
          const r = stage.getBoundingClientRect();
          if (Math.abs(s - 1) < .01 || s > 1) fit(); else zoomAt(1, e.clientX - r.left, e.clientY - r.top);
        } else if (downOn === stage) d.close();
      }
    };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', e => { e.preventDefault(); const r = stage.getBoundingClientRect(); zoomAt(s * Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    d.addEventListener('click', e => {
      const z = e.target.closest('[data-z]');
      if (e.target.closest('[data-close]') || e.target === d) d.close();
      else if (e.target.closest('.prev')) show(i - 1);
      else if (e.target.closest('.next')) show(i + 1);
      else if (z) ({ in: () => zoomAt(s * 1.25), out: () => zoomAt(s / 1.25), fit, one: () => zoomAt(1) })[z.dataset.z]();
    });
    d.addEventListener('keydown', e => {
      const k = { ArrowLeft: () => G || show(i - 1), ArrowRight: () => G || show(i + 1), '+': () => zoomAt(s * 1.25), '=': () => zoomAt(s * 1.25), '-': () => zoomAt(s / 1.25), '0': fit, '1': () => zoomAt(1) }[e.key];
      if (k) { e.preventDefault(); k(); }
    });
    addEventListener('resize', () => { if (d.open) fit(); });
    d.addEventListener('close', () => { endGrid(); img.removeAttribute('src'); pts.clear(); });
    return {
      el: d,
      open(el, group) {
        list = group && group.length ? group : [el];
        d.showModal(); show(Math.max(0, list.indexOf(el)));
        if (!META) loadMeta().then(renderMeta);
      },
      openGrid(items, cols, cap, gap) {
        if (!d.open) d.showModal();
        showGrid(items, cols, cap, gap);
      },
      close() { d.close(); }
    };
  }

  function open(el) {
    V = V || build();
    const g = el.dataset.lightbox;
    const box = g ? null : el.closest('section, article, .lt-card, dialog') || document.body;
    const all = targets().filter(x => x.offsetParent !== null || x === el);
    let list = g ? all.filter(x => x.dataset.lightbox === g) : all.filter(x => !x.dataset.lightbox && box.contains(x));
    // 同一张图挂了好几处（缩略图 + 原图链接）只留一处
    const seen = new Set([srcOf(el)]);
    list = list.filter(x => x === el || (!seen.has(srcOf(x)) && seen.add(srcOf(x))));
    if (!list.includes(el)) list.unshift(el);
    V.open(el, list);
  }

  // 拼接大图按钮：data-grid-items 直接给原图清单，或者拼合集里那些 <img> 的原图
  function gridSpec(btn) {
    const gap = btn.dataset.gridGap ? +btn.dataset.gridGap : 8;
    const box = (btn.dataset.gridZoom && $(btn.dataset.gridZoom)) || btn.closest('figure, section, article, .lt-card') || document.body;
    const capEl = box.querySelector('figcaption');
    const cap = btn.dataset.caption || (capEl && capEl.textContent.replace(btn.textContent, '').trim()) || '';
    if (btn.dataset.gridItems) return { items: JSON.parse(btn.dataset.gridItems), cols: +btn.dataset.gridCols || 0, cap, gap };
    const imgs = $$('img', box).filter(x => !x.closest('.lt-viewer') && (x.dataset.zoom || x.src));
    let cols = +btn.dataset.gridCols || 0;
    if (!cols && imgs.length) { const t = imgs[0].getBoundingClientRect().top; cols = imgs.filter(x => Math.abs(x.getBoundingClientRect().top - t) < 2).length || 1; }
    return { items: imgs.map(x => [srcOf(x), x.dataset.caption || x.alt || '']), cols, cap, gap };
  }
  function openGrid(btn) {
    const g = gridSpec(btn);
    if (!g.items.length) return;
    V = V || build();
    V.openGrid(g.items, g.cols, g.cap, g.gap);
  }

  document.addEventListener('mouseover', e => {
    const img = e.target.tagName === 'IMG' ? e.target : null;
    if (img && !img.style.cursor && !img.closest('a[href]') && zoomable(img)) img.style.cursor = 'zoom-in';
  });
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const gb = e.target.closest('[data-grid-zoom]');
    if (gb && !gb.closest('.lt-viewer')) { e.preventDefault(); openGrid(gb); return; }
    const el = e.target.closest('a[href]') || (e.target.tagName === 'IMG' ? e.target : null);
    if (!el || el.closest('.lt-viewer')) return;
    if (el.tagName === 'IMG' ? !zoomable(el) : !isImgLink(el)) return;
    e.preventDefault();
    open(el);
  });

  window.LTViewer = { open, openGrid, version: '1.1' };
})();
