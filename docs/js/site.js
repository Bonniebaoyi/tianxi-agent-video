(function () {
  function copyText(text) {
    function fallback() {
      return new Promise(function (resolve, reject) {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      var ok = document.execCommand("copy");
      area.remove();
      if (ok) resolve();
      else reject(new Error("copy failed"));
    });
    }
    var write = navigator.clipboard && window.isSecureContext
      ? navigator.clipboard.writeText(text)
      : fallback();
    var timedOut = new Promise(function (_resolve, reject) {
      window.setTimeout(function () { reject(new Error("copy timeout")); }, 1200);
    });
    timedOut.catch(function () {});
    return Promise.race([write, timedOut]).catch(function () { return fallback(); });
  }

  document.querySelectorAll(".copy-btn").forEach(function (button) {
    button.addEventListener("click", function () {
      var block = button.closest(".copy-block");
      var pre = block ? block.querySelector("pre") : null;
      if (!pre) return;
      var original = button.getAttribute("data-label") || button.textContent;
      button.setAttribute("data-label", original);
      copyText(pre.textContent).then(function () {
        button.textContent = "已复制";
        button.classList.add("is-done");
      }).catch(function () {
        button.textContent = "请长按文本复制";
      });
      window.setTimeout(function () {
        button.textContent = original;
        button.classList.remove("is-done");
      }, 1600);
    });
  });

  var sections = Array.prototype.slice.call(document.querySelectorAll(".episode"));
  var epLinks = Array.prototype.slice.call(document.querySelectorAll(".ep-bar a, .ep-side a"));
  if (sections.length && epLinks.length) {
    var active = "";
    function setCurrent(id) {
      if (!id || active === id) return;
      active = id;
      epLinks.forEach(function (link) {
        if (link.getAttribute("href") === "#" + id) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      });
      var chip = document.querySelector('.ep-bar a[href="#' + id + '"]');
      var bar = document.querySelector(".ep-bar");
      if (chip && bar) {
        var left = chip.offsetLeft - bar.clientWidth / 2 + chip.clientWidth / 2;
        bar.scrollTo({ left: left, behavior: "smooth" });
      }
    }
    function spy() {
      var mark = 140;
      var current = sections[0];
      sections.forEach(function (section) {
        if (section.getBoundingClientRect().top <= mark) current = section;
      });
      setCurrent(current.id);
    }
    document.addEventListener("scroll", function () { window.requestAnimationFrame(spy); }, { passive: true });
    window.addEventListener("hashchange", spy);
    spy();
  }

  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tabs button"));
  var search = document.getElementById("asset-search");
  var empty = document.getElementById("empty-search");
  var jump = document.getElementById("asset-jump");
  var current = "all";

  function applyFilter() {
    if (!tabs.length) return;
    var query = search ? search.value.trim().toLowerCase() : "";
    var shown = 0;
    document.querySelectorAll(".asset").forEach(function (card) {
      var groupOk = current === "all" || current === "guide" ? current !== "guide" : card.getAttribute("data-group") === current;
      if (current === "all") groupOk = true;
      if (current === "guide") groupOk = false;
      var textOk = !query || card.textContent.toLowerCase().indexOf(query) !== -1;
      card.hidden = !(groupOk && textOk);
      if (!card.hidden) shown += 1;
    });
    document.querySelectorAll(".asset-group").forEach(function (group) {
      group.hidden = !group.querySelector(".asset:not([hidden])");
    });
    document.querySelectorAll("[data-guide]").forEach(function (block) {
      var kind = block.getAttribute("data-guide");
      if (kind === "usage" || kind === "rules") {
        block.hidden = query ? block.textContent.toLowerCase().indexOf(query) === -1 && current !== "all" : false;
        if (!query) block.hidden = false;
        return;
      }
      var showGuide = current === "all" || current === "guide";
      if (query && current === "all") showGuide = block.textContent.toLowerCase().indexOf(query) !== -1;
      block.hidden = !showGuide;
    });
    if (empty) empty.hidden = shown !== 0 || current === "guide";
  }

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      current = tab.getAttribute("data-filter");
      tabs.forEach(function (other) {
        other.setAttribute("aria-selected", other === tab ? "true" : "false");
      });
      applyFilter();
    });
  });

  if (search) search.addEventListener("input", applyFilter);

  if (jump) {
    jump.addEventListener("change", function () {
      if (!jump.value) return;
      current = "all";
      tabs.forEach(function (tab) {
        tab.setAttribute("aria-selected", tab.getAttribute("data-filter") === "all" ? "true" : "false");
      });
      if (search) search.value = "";
      applyFilter();
      var target = document.getElementById(jump.value);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      jump.value = "";
    });
  }
})();


(function () {
  var box = document.getElementById("video-lightbox");
  if (!box) return;
  var video = box.querySelector("video");
  var titleEl = document.getElementById("video-lightbox-title");
  var cards = Array.prototype.slice.call(document.querySelectorAll("article.ref-card[data-video]"));
  if (!video || !cards.length) return;
  var lastFocus = null;

  function openFromCard(card) {
    var src = card.getAttribute("data-video");
    if (!src) return;
    lastFocus = card;
    var poster = card.getAttribute("data-poster") || "";
    var heading = card.querySelector(".ref-title");
    var title = heading ? heading.textContent.trim() : "对标参考视频";
    if (titleEl) titleEl.textContent = title;
    video.pause();
    video.muted = false;
    video.poster = poster;
    video.src = src;
    box.hidden = false;
    document.body.style.overflow = "hidden";
    var closeBtn = box.querySelector(".video-lightbox-close");
    if (closeBtn) closeBtn.focus();
    var playPromise = video.play();
    if (playPromise && playPromise.catch) playPromise.catch(function () {});
  }

  function closeLightbox() {
    if (box.hidden) return;
    video.pause();
    video.removeAttribute("src");
    video.load();
    box.hidden = true;
    document.body.style.overflow = "";
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  cards.forEach(function (card) {
    card.addEventListener("click", function () {
      openFromCard(card);
    });
    card.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openFromCard(card);
      }
    });
  });

  box.addEventListener("click", function (event) {
    if (event.target && event.target.getAttribute && event.target.getAttribute("data-close")) {
      closeLightbox();
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeLightbox();
  });
})();

(function () {
  var nav = document.querySelector(".page-toc");
  if (!nav || nav.getAttribute("data-toc-ready") === "1") return;
  nav.setAttribute("data-toc-ready", "1");
  if (!nav.id) nav.id = "page-toc";

  var closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "page-toc-close";
  closeBtn.textContent = "关闭";
  var title = nav.querySelector(".page-toc-title");
  if (title) title.after(closeBtn);
  else nav.prepend(closeBtn);

  var fab = document.createElement("button");
  fab.type = "button";
  fab.className = "page-toc-fab";
  fab.textContent = "目录";
  fab.setAttribute("aria-expanded", "false");
  fab.setAttribute("aria-controls", nav.id);

  var mask = document.createElement("div");
  mask.className = "page-toc-mask";
  mask.hidden = true;
  document.body.appendChild(mask);
  document.body.appendChild(fab);

  var narrow = window.matchMedia("(max-width: 1100px)");

  function openDrawer() {
    nav.classList.add("is-open");
    mask.classList.add("is-open");
    mask.hidden = false;
    fab.setAttribute("aria-expanded", "true");
    document.body.classList.add("toc-open");
    closeBtn.focus();
    window.requestAnimationFrame(function () { spy(true); });
  }

  function closeDrawer(restoreFocus) {
    if (!nav.classList.contains("is-open")) return;
    nav.classList.remove("is-open");
    mask.classList.remove("is-open");
    mask.hidden = true;
    fab.setAttribute("aria-expanded", "false");
    document.body.classList.remove("toc-open");
    if (restoreFocus) fab.focus();
  }

  fab.addEventListener("click", function () {
    if (nav.classList.contains("is-open")) closeDrawer(false);
    else openDrawer();
  });
  closeBtn.addEventListener("click", function () { closeDrawer(true); });
  mask.addEventListener("click", function () { closeDrawer(true); });
  nav.addEventListener("click", function (event) {
    if (event.target.closest("a")) closeDrawer(false);
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeDrawer(true);
  });
  if (narrow.addEventListener) {
    narrow.addEventListener("change", function () {
      if (!narrow.matches) closeDrawer(false);
    });
  }

  function links() {
    return Array.prototype.slice.call(nav.querySelectorAll('a[href^="#"]')).filter(function (a) {
      return a.getAttribute("href").length > 1;
    });
  }

  function items() {
    return links().map(function (a) {
      var id = decodeURIComponent(a.getAttribute("href").slice(1));
      return { a: a, el: document.getElementById(id) };
    }).filter(function (item) { return item.el; });
  }

  var currentId = "";

  function clearCurrent() {
    links().forEach(function (a) {
      a.classList.remove("is-current", "is-ancestor");
      a.removeAttribute("aria-current");
    });
  }

  function spy(force) {
    var list = items();
    if (!list.length) return;
    var line = 96;
    var hit = null;
    list.forEach(function (item) {
      var top = item.el.getBoundingClientRect().top;
      if (top <= line && (!hit || top >= hit.top)) hit = { item: item, top: top };
    });
    if (!hit) {
      if (currentId !== "") {
        currentId = "";
        clearCurrent();
      }
      return;
    }
    var id = hit.item.a.getAttribute("href");
    if (id === currentId && !force) return;
    currentId = id;
    clearCurrent();
    hit.item.a.classList.add("is-current");
    hit.item.a.setAttribute("aria-current", "location");
    if (hit.item.a.classList.contains("sub")) {
      var group = hit.item.a.getAttribute("data-group");
      if (group) {
        var parent = nav.querySelector('a[href="#' + group + '"]');
        if (parent && parent !== hit.item.a) parent.classList.add("is-ancestor");
      }
    }
    var on = hit.item.a;
    if (!on.offsetParent) return;
    var row = on.getBoundingClientRect();
    var box = nav.getBoundingClientRect();
    if (row.top < box.top + 8 || row.bottom > box.bottom - 8) {
      nav.scrollTop += row.top - box.top - box.height / 3;
    }
  }

  var raf = 0;
  document.addEventListener("scroll", function () {
    if (!raf) raf = window.requestAnimationFrame(function () { raf = 0; spy(); });
  }, { passive: true });
  window.addEventListener("hashchange", function () { currentId = ""; spy(); });
  window.addEventListener("resize", function () { currentId = ""; spy(); });
  spy();
})();
