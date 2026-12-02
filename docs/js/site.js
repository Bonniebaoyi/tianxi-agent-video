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
