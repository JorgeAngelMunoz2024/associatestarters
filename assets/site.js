(() => {
  const header = document.querySelector(".site-header");
  const menuButton = document.querySelector(".menu-toggle");
  const navigation = document.querySelector(".nav-links");

  document.documentElement.classList.add("js-ready");

  if (menuButton && navigation) {
    menuButton.addEventListener("click", () => {
      const isOpen = menuButton.getAttribute("aria-expanded") === "true";
      menuButton.setAttribute("aria-expanded", String(!isOpen));
      menuButton.textContent = isOpen ? "Menu" : "Close";
      navigation.classList.toggle("menu-open", !isOpen);
    });

    navigation.addEventListener("click", (event) => {
      if (event.target.closest("a")) {
        navigation.classList.remove("menu-open");
        menuButton.setAttribute("aria-expanded", "false");
        menuButton.textContent = "Menu";
      }
    });
  }

  const dropdown = document.querySelector(".nav-dropdown");
  if (dropdown) {
    document.addEventListener("click", (event) => {
      if (!dropdown.contains(event.target)) dropdown.removeAttribute("open");
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") dropdown.removeAttribute("open");
    });
  }

  const updateHeader = () => {
    if (header) header.classList.toggle("scrolled", window.scrollY > 8);
  };
  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const initRecycler = (root) => {
    const track = root.querySelector(".recycler-track");
    const originals = track ? Array.from(track.children) : [];
    if (originals.length < 2) return;

    const autoplay = root.hasAttribute("data-autoplay");
    const speed = Number(root.dataset.speed) || 34;
    const gap = () => parseFloat(getComputedStyle(track).columnGap) || 0;

    let setWidth = 0;
    let lead = 0;
    let looping = false;
    let pos = 0;
    let last = 0;
    let resumeAt = 0;
    let hovering = false;
    let focused = false;
    let dragging = false;
    let visible = true;
    let userPaused = false;
    let idleTimer = 0;
    let lastWidth = 0;

    const makeButton = (label, text) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "recycler-button";
      button.setAttribute("aria-label", label);
      button.textContent = text;
      return button;
    };

    const controls = document.createElement("div");
    controls.className = "recycler-controls";
    const prev = makeButton("Previous", "←");
    const next = makeButton("Next", "→");
    const pause = makeButton("Pause scrolling", "❚❚");
    controls.append(prev, next);
    if (autoplay) controls.prepend(pause);
    root.append(controls);

    const makeClone = (element) => {
      const clone = element.cloneNode(true);
      clone.dataset.clone = "";
      clone.setAttribute("aria-hidden", "true");
      clone.inert = true;
      clone.querySelectorAll("a, button").forEach((node) => { node.tabIndex = -1; });
      clone.querySelectorAll("img").forEach((image) => { image.loading = "eager"; });
      return clone;
    };

    const build = () => {
      track.querySelectorAll("[data-clone]").forEach((node) => node.remove());
      looping = false;
      lastWidth = track.clientWidth;

      const first = originals[0];
      const finalItem = originals[originals.length - 1];
      const spacing = gap();
      setWidth = finalItem.offsetLeft + finalItem.offsetWidth - first.offsetLeft + spacing;

      const fits = setWidth - spacing <= track.clientWidth + 1;
      controls.hidden = fits && !autoplay;
      if (fits && !autoplay) {
        track.scrollLeft = 0;
        return;
      }

      const copies = Math.max(1, Math.ceil(track.clientWidth / setWidth));
      const before = document.createDocumentFragment();
      const after = document.createDocumentFragment();
      for (let i = 0; i < copies; i += 1) {
        originals.forEach((item) => {
          before.append(makeClone(item));
          after.append(makeClone(item));
        });
      }
      track.prepend(before);
      track.append(after);

      lead = first.offsetLeft;
      looping = true;
      track.scrollLeft = lead;
      pos = lead;
    };

    // Jump by whole sets so the visible content never changes.
    const normalize = () => {
      if (!looping) return;
      const x = track.scrollLeft;
      if (x < lead || x >= lead + setWidth) {
        track.scrollLeft = x - Math.floor((x - lead) / setWidth) * setWidth;
        pos = track.scrollLeft;
      }
    };

    const delay = (ms) => { resumeAt = performance.now() + ms; };

    const shouldRun = (now) => autoplay && looping && !reducedMotion.matches && !userPaused
      && !hovering && !focused && !dragging && visible && !document.hidden && now >= resumeAt;

    const tick = (now) => {
      requestAnimationFrame(tick);
      const elapsed = last ? Math.min(now - last, 64) : 0;
      last = now;
      if (!shouldRun(now)) {
        pos = track.scrollLeft;
        return;
      }
      pos += (speed * elapsed) / 1000;
      if (pos >= lead + setWidth) pos -= setWidth;
      track.scrollLeft = pos;
    };

    const step = (direction) => {
      const width = originals[0].offsetWidth + gap();
      track.scrollBy({ left: direction * width, behavior: reducedMotion.matches ? "auto" : "smooth" });
      delay(3500);
    };

    prev.addEventListener("click", () => step(-1));
    next.addEventListener("click", () => step(1));
    pause.addEventListener("click", () => {
      userPaused = !userPaused;
      pause.textContent = userPaused ? "▶" : "❚❚";
      pause.setAttribute("aria-label", userPaused ? "Resume scrolling" : "Pause scrolling");
    });

    track.tabIndex = 0;
    track.addEventListener("dragstart", (event) => event.preventDefault());
    track.addEventListener("keydown", (event) => {
      if (event.key === "ArrowRight") { event.preventDefault(); step(1); }
      if (event.key === "ArrowLeft") { event.preventDefault(); step(-1); }
    });

    track.addEventListener("scroll", () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(normalize, 140);
    }, { passive: true });

    track.addEventListener("wheel", () => delay(1500), { passive: true });
    track.addEventListener("touchstart", () => delay(2500), { passive: true });
    track.addEventListener("touchend", () => delay(2500), { passive: true });
    root.addEventListener("focusin", () => { focused = true; });
    root.addEventListener("focusout", () => { focused = false; });
    root.addEventListener("pointerenter", (event) => { if (event.pointerType === "mouse") hovering = true; });
    root.addEventListener("pointerleave", () => { hovering = false; });

    // Mouse dragging; touch and trackpads already scroll natively.
    let startX = 0;
    let startScroll = 0;
    let pressed = false;
    let moved = 0;
    track.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      pressed = true;
      moved = 0;
      startX = event.clientX;
      startScroll = track.scrollLeft;
    });
    track.addEventListener("pointermove", (event) => {
      if (!pressed) return;
      const delta = event.clientX - startX;
      moved = Math.max(moved, Math.abs(delta));
      if (!dragging && moved > 5) {
        dragging = true;
        track.classList.add("is-dragging");
        track.setPointerCapture(event.pointerId);
      }
      if (dragging) track.scrollLeft = startScroll - delta;
    });
    const endDrag = () => {
      pressed = false;
      if (!dragging) return;
      dragging = false;
      track.classList.remove("is-dragging");
      delay(1500);
    };
    track.addEventListener("pointerup", endDrag);
    track.addEventListener("pointercancel", endDrag);
    track.addEventListener("click", (event) => {
      if (moved > 5) {
        event.preventDefault();
        event.stopPropagation();
        moved = 0;
      }
    }, true);

    if ("IntersectionObserver" in window) {
      new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; }).observe(root);
    }

    const syncMotionPreference = () => { pause.hidden = reducedMotion.matches; };
    syncMotionPreference();
    reducedMotion.addEventListener("change", syncMotionPreference);

    build();
    if ("ResizeObserver" in window) {
      new ResizeObserver(() => {
        if (track.clientWidth !== lastWidth) build();
      }).observe(track);
    }
    if (autoplay) requestAnimationFrame(tick);
  };

  document.querySelectorAll("[data-recycler]").forEach(initRecycler);

  const revealItems = document.querySelectorAll("[data-reveal]");
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          currentObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    revealItems.forEach((item) => observer.observe(item));
  } else {
    revealItems.forEach((item) => item.classList.add("is-visible"));
  }
})();
