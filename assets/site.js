/* Progressive extras. Without this file every page still shows all drawings and text. */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  document.documentElement.classList.add("js");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const inAddress = (how, hash, state = history.state) => { try { history[how](state, "", hash || location.pathname + location.search); } catch { /* preview */ } };
  const load = (img) => {
    if (!img.src && img.dataset.src) img.src = img.dataset.src;
    return img.decode();
  };

  /* ---------- copy buttons ---------- */
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copy]");
    if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copy); } catch { return prompt("", b.dataset.copy); }
    $("#say").textContent = `${b.dataset.done}: ${b.dataset.copy}`;
    const old = b.dataset.label || (b.dataset.label = b.textContent);
    b.textContent = b.dataset.done;
    setTimeout(() => { b.textContent = old; }, 1800);
  });
  $("[data-print]")?.addEventListener("click", () => print());
  if ($("[data-print]") && location.hash === "#print") addEventListener("load", () => { inAddress("replaceState"); setTimeout(() => print(), 300); });

  /* ---------- the email address appears when a visitor gets to it ---------- */
  const reveal = (box) => {
    if (!box.dataset.mail) return;
    const m = [...decodeURIComponent(atob(box.dataset.mail))].reverse().join(""), a = $("a", box), copy = $("button", box);
    a.href = "mailto:" + m; a.textContent = m;
    if (copy) copy.dataset.copy = m;
    delete box.dataset.mail;
  };
  const seen = new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { seen.unobserve(e.target); reveal(e.target); } }));
  $$("[data-mail]").forEach((box) => seen.observe(box));
  addEventListener("beforeprint", () => $$("[data-mail]").forEach(reveal));

  /* ---------- the menu shows which part of the page is on the screen ---------- */
  const parts = $$('.menu a[href^="#"]').map((a) => [a, document.getElementById(a.hash.slice(1))]).filter((p) => p[1]);
  if (parts.length) {
    let busy = false;
    const mark = () => {
      busy = false;
      const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
      const now = end ? parts.at(-1) : parts.findLast(([, el]) => el.getBoundingClientRect().top < innerHeight * 0.45) || parts[0];
      parts.forEach((p) => (p === now ? p[0].setAttribute("aria-current", "true") : p[0].removeAttribute("aria-current")));
    };
    const soon = () => { if (!busy) { busy = true; requestAnimationFrame(mark); } };
    addEventListener("scroll", soon, { passive: true }); addEventListener("resize", soon); soon();
  }

  /* ---------- all work: every drawing goes under the shortest column, uncropped ---------- */
  const work = $(".work"), wall = $(".wall"), filters = $$("[data-filter]");
  const ALL = "all", KIND = "kind/";
  const layout = () => {
    const style = getComputedStyle(wall), n = +style.getPropertyValue("--cols") || 1;
    const gap = parseFloat(style.getPropertyValue("--gap")) || 16, cap = parseFloat(style.getPropertyValue("--cap")) || 0;
    const W = (wall.clientWidth - gap * (n - 1)) / n, bottoms = Array(n).fill(0);
    if (W <= 0) return;
    $$("li:not([hidden])", wall).forEach((li) => {
      const c = bottoms.indexOf(Math.min(...bottoms)), h = W / parseFloat(li.style.getPropertyValue("--r")) + cap;
      Object.assign(li.style, { width: W + "px", height: h + "px", transform: `translate(${c * (W + gap)}px, ${bottoms[c]}px)` });
      bottoms[c] += h + gap;
    });
    wall.style.height = Math.max(0, Math.max(...bottoms) - gap) + "px";
    wall.classList.add("set");
  };
  const smoothly = (change) => { if (document.startViewTransition && !calm.matches) document.startViewTransition(change); else change(); };
  const apply = (kind) => {
    $$("li", wall).forEach((li) => { li.hidden = !!kind && li.dataset.kind !== kind; });
    filters.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === kind)));
    layout();
  };
  // The button swaps the showcase for all work, on the same page. The way back ends where the visitor was.
  let before = 0;
  const isAll = () => work.classList.contains("open");
  const showAll = (on, kind = "", stay) => {
    if (on !== isAll()) {
      if (on) before = scrollY;
      work.classList.toggle("open", on);
      if (!stay) scrollTo({ top: on ? $(".all").getBoundingClientRect().top + scrollY - 76 : before, behavior: "instant" });
      if (!stay) $(on ? ".all h2" : ".more a").focus({ preventScroll: true });
    }
    if (on) apply(kind);
  };
  if (wall) {
    let width = 0;
    new ResizeObserver(() => { if (wall.clientWidth !== width) { width = wall.clientWidth; layout(); } }).observe(wall);
    $(".more a").addEventListener("click", (e) => { e.preventDefault(); inAddress("pushState", "#" + ALL, { all: 1 }); smoothly(() => showAll(true)); });
    $("[data-less]").addEventListener("click", (e) => {
      e.preventDefault();
      if (history.state?.all) history.back(); else { inAddress("replaceState"); smoothly(() => showAll(false)); }
    });
    // the choice is in the address, so a studio can be sent one kind of work
    filters.forEach((b) => b.addEventListener("click", () => {
      const kind = b.dataset.filter;
      inAddress("replaceState", "#" + (kind ? KIND + encodeURIComponent(kind) : ALL));
      smoothly(() => apply(kind));
    }));
  }

  /* ---------- from sketch to finished ---------- */
  const scrubber = (view) => {
    const range = $(".scrub input", view);
    if (!range || range.dataset.on) return;
    range.dataset.on = "1";
    const stages = $$(".stage", view), final = $(".final", view), steps = $$("[data-step]", view), n = stages.length;
    const layers = [...stages, final];
    let ready = false;
    const show = () => {
      const v = +range.value, k = Math.floor(v), part = v - k, near = Math.round(v);
      range.setAttribute("aria-valuetext", steps[near].textContent);
      steps.forEach((b, i) => { b.classList.toggle("on", i === near); b.setAttribute("aria-current", i === near ? "step" : "false"); });
      if (!ready) return;
      // the next step wipes in from the left over the current one
      layers.forEach((img, i) => {
        const used = i === k || (i === k + 1 && part > 0);
        img.style.visibility = used ? "visible" : "hidden";
        img.style.zIndex = i === k + 1 ? 2 : 1;
        img.style.clipPath = i === k + 1 ? `inset(0 ${(1 - part) * 100}% 0 0)` : "none";
      });
    };
    const prepare = () => prepare.p || (prepare.p = Promise.all(stages.map(load)).then(() => {
      stages.forEach((s) => { s.hidden = false; }); ready = true; show();
    }).catch(() => { range.closest(".scrub").hidden = true; }));
    let run = 0;
    const go = async (to) => {
      await prepare();
      const from = +range.value, id = ++run, t0 = performance.now(), d = calm.matches ? 0 : 280 * Math.abs(to - from) + 120;
      const tick = (now) => {
        if (id !== run) return;
        const p = d ? Math.min(1, Math.max(0, (now - t0) / d)) : 1;
        range.value = from + (to - from) * (1 - (1 - p) ** 2); show();
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    range.addEventListener("input", () => { run++; prepare(); show(); });
    range.addEventListener("keydown", (e) => {      // arrow keys move one whole step
      const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
      if (d) { e.preventDefault(); run++; range.value = Math.max(0, Math.min(n, Math.round(+range.value) + d)); prepare(); show(); }
    });
    steps.forEach((b) => b.addEventListener("click", () => go(+b.dataset.step)));
    show();
    setTimeout(prepare, 400);
  };

  /* ---------- a drawing opens on top of the page and has its own address ---------- */
  const views = new Map($$(".view").map((d) => [d.id, d]));
  let opened = null;
  const show = (id) => {
    const d = views.get(id) || null, old = opened;
    if (d === old) return;
    opened = d;
    if (d) { scrubber(d); d.showModal(); d.scrollTop = 0; }
    old?.close();
  };
  const fromAddress = () => {
    let id = "";
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    show(id);
    if (!wall) return;
    const kind = id.startsWith(KIND) ? id.slice(KIND.length) : "";
    if (id === ALL || filters.some((b) => kind && b.dataset.filter === kind)) showAll(true, kind);
    else if (!id || id === "work") showAll(false, "", id === "work");
  };
  /* The drawing itself moves from its place on the page to the large view, and back, so you never lose it. */
  const tileOf = (id) => $$(".shot > img").find((i) => i.offsetWidth && decodeURIComponent(i.parentElement.hash.slice(1)) === id);
  const onScreen = (el) => { const b = el?.getBoundingClientRect(); return !!b && b.bottom > 0 && b.top < innerHeight; };
  const travel = (from, to, change) => {
    if (!document.startViewTransition || calm.matches || !onScreen(from)) return change();
    const root = document.documentElement;
    let end = null;
    root.classList.add("moving");
    from.style.viewTransitionName = "drawing";
    const move = document.startViewTransition(async () => {
      from.style.viewTransitionName = "";
      change();
      end = to();
      if (!onScreen(end)) { end = null; return; }
      const img = end.matches("img") ? end : $("img", end);
      img.loading = "eager";
      await Promise.race([img.decode().catch(() => {}), new Promise((done) => setTimeout(done, 400))]);
      end.style.viewTransitionName = "drawing";
    });
    move.finished.catch(() => {}).then(() => { if (end) end.style.viewTransitionName = ""; root.classList.remove("moving"); });
  };
  views.forEach((d) => {
    d.addEventListener("close", () => {          // the close button, Escape, or the back gesture on a phone
      if (opened !== d) return;
      opened = null;
      if (history.state?.view) history.back(); else inAddress("replaceState");
    });
    $("[data-close]", d).addEventListener("click", (e) => {
      e.preventDefault();
      const tile = tileOf(d.id);
      travel($(".canvas", d), () => tile, () => d.close());
    });
  });
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#work/"]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    const id = decodeURIComponent(a.hash.slice(1)), tile = !opened && $("img", a);
    if (opened) inAddress("replaceState", a.getAttribute("href")); else inAddress("pushState", a.getAttribute("href"), { view: 1 });
    if (tile) travel(tile, () => $(".canvas", views.get(id)), () => show(id)); else show(id);
  });
  addEventListener("popstate", fromAddress);
  if (location.hash) fromAddress();

  /* ---------- arrow keys: the previous or next drawing ---------- */
  document.addEventListener("keydown", (e) => {
    if (!opened || $(".zoom").open || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.target.closest("input, video")) return;
    const to = { ArrowLeft: "[data-prev]", ArrowRight: "[data-next]" }[e.key];
    if (to) $(to, opened)?.click();
  });

  /* ---------- zoom ---------- */
  const dialog = $(".zoom");
  if (dialog && dialog.showModal) {
    const pan = $(".pan", dialog), img = $("img", dialog);
    // First the whole drawing, then real pixels (never stretched, so lines stay sharp).
    const full = (on, fx = 0.5, fy = 0.5) => {
      pan.classList.toggle("full", on);
      if (on) pan.scrollTo(img.offsetWidth * fx - pan.clientWidth / 2, img.offsetHeight * fy - pan.clientHeight / 2);
    };
    const open = (view) => {
      const final = $(".final", view);
      if (img.getAttribute("src") !== final.getAttribute("src")) { img.src = final.getAttribute("src"); img.alt = final.alt; }
      full(false); dialog.showModal();
      // on an upright phone a wide drawing fills the height, and you slide along it
      pan.classList.toggle("fill", innerWidth < innerHeight && +$(".easel", view).style.getPropertyValue("--r") > 1.6);
    };
    views.forEach((v) => [$("[data-zoom]", v), $(".canvas", v)].forEach((el) => el.addEventListener("click", () => open(v))));
    $("[data-unzoom]", dialog).addEventListener("click", () => dialog.close());
    let drag = null, moved = false;
    pan.addEventListener("pointerdown", (e) => {
      moved = false;
      if (e.pointerType === "mouse" && pan.classList.contains("full")) { e.preventDefault(); drag = [e.clientX, e.clientY, pan.scrollLeft, pan.scrollTop]; }
    });
    addEventListener("pointermove", (e) => {
      if (!drag) return;
      if (Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) > 4) moved = true;
      pan.scrollTo(drag[2] - e.clientX + drag[0], drag[3] - e.clientY + drag[1]);
    });
    addEventListener("pointerup", () => { drag = null; });
    pan.addEventListener("click", (e) => {
      if (moved) return;
      if (e.target !== img) return dialog.close();
      const b = img.getBoundingClientRect();
      full(!pan.classList.contains("full"), (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height);
    });
    pan.addEventListener("keydown", (e) => { if (e.key === "Enter") full(!pan.classList.contains("full")); });
  }
})();
