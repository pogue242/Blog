(async function () {
  const $ = id => document.getElementById(id);
  const esc = MF.esc;
  const PAGE = 48;
  const params = new URLSearchParams(location.search);

  let data = { labels: [], items: [] };
  try {
    data = await (await fetch("collection/index.json", { cache: "no-cache" })).json();
  } catch (e) {
    $("status").textContent = "Couldn't open the catalog (collection/index.json).";
    return;
  }
  const items = data.items;

  const FACETS = [
    { key: "topic", name: "Topic", of: it => it.labels || [] },
    { key: "region", name: "Region", of: it => it.regions || [] },
    { key: "country", name: "Country", of: it => it.countries || [] },
    { key: "place", name: "Place", of: it => it.places || [] },
    { key: "type", name: "Chart", of: it => [it.kind === "article" ? "article" : it.chart_type].filter(Boolean) },
    { key: "source", name: "Source", of: it => [(it.src_name || "").replace(/\s*\(.*\)\s*$/, "")].filter(Boolean) },  
    { key: "tag", name: "Tag", of: it => it.tags || [], hidden: true },  
  ];
  const F = Object.fromEntries(FACETS.map(f => [f.key, f]));

  items.forEach(it => {
    if (!it.title && it.url) { try { it.title = new URL(it.url).hostname.replace(/^www\./, ""); } catch (e) {} }
    it._f = Object.fromEntries(FACETS.map(f => [f.key, f.of(it)]));
    it._hay = [it.call, it.title, it.desc, it.summary, it.src_name, it.src_url, it.url, it.text,
      ...FACETS.flatMap(f => it._f[f.key]), (it.years || []).join(" "), it.published].join(" ").toLowerCase();
  });

  const state = {
    q: params.get("q") || "",
    sort: params.get("sort") || "new",
    from: +params.get("from") || 0,
    to: +params.get("to") || 0,
    f: Object.fromEntries(FACETS.map(f => [f.key, new Set((params.get(f.key) || "").split("|").filter(Boolean))])),
    open: new Set(),     
    shown: PAGE,
  };
  $("q").value = state.q; $("sort").value = state.sort;
  $("from").value = state.from || ""; $("to").value = state.to || "";

  function saveState() {
    const p = new URLSearchParams();
    if (state.q) p.set("q", state.q);
    FACETS.forEach(f => state.f[f.key].size && p.set(f.key, [...state.f[f.key]].join("|")));
    if (state.from) p.set("from", state.from);
    if (state.to) p.set("to", state.to);
    if (state.sort !== "new") p.set("sort", state.sort);
    if (view !== "cards") p.set("view", view);
    const qs = p.toString();
    history.replaceState(null, "", qs ? "?" + qs : location.pathname);
  }
  const anyFilter = () => state.from || state.to || FACETS.some(f => state.f[f.key].size);
  function clearFilters() {
    FACETS.forEach(f => state.f[f.key].clear());
    state.from = state.to = 0; $("from").value = $("to").value = "";
  }

  const words = () => state.q.toLowerCase().split(/\s+/).filter(Boolean);
  function inYears(it) {
    if (!state.from && !state.to) return true;
    const y = it.years || [];
    if (!y.length) return false;
    return (!state.from || y[1] >= state.from) && (!state.to || y[0] <= state.to);
  }
  function passes(it, w, skip) {
    if (!w.every(x => it._hay.includes(x))) return false;
    if (!inYears(it)) return false;
    return FACETS.every(f => f.key === skip || !state.f[f.key].size || it._f[f.key].some(v => state.f[f.key].has(v)));
  }
  function matches() {
    const w = words();
    const out = items.filter(it => passes(it, w));
    const last = it => (it.years || [])[1] || 0;
    const by = {
      new: (a, b) => (b.added || "").localeCompare(a.added || "") || b.seq - a.seq,
      old: (a, b) => (a.added || "").localeCompare(b.added || "") || a.seq - b.seq,
      year: (a, b) => last(b) - last(a) || b.seq - a.seq,
      call: (a, b) => (a.call || "").localeCompare(b.call || ""),
      name: (a, b) => (a.title || "").localeCompare(b.title || ""),
      source: (a, b) => (a.src_name || "~").localeCompare(b.src_name || "~") || b.seq - a.seq,
    }[state.sort] || ((a, b) => b.seq - a.seq);
    return out.sort(by);
  }
  function counts(key) {
    const w = words(), c = {};
    items.forEach(it => { if (passes(it, w, key)) it._f[key].forEach(v => c[v] = (c[v] || 0) + 1); });
    return c;
  }

  const SHOW = 6;
  function renderFacets() {
    const rows = FACETS.filter(f => !f.hidden).map(f => {
      const c = counts(f.key), sel = state.f[f.key];
      let vals = Object.keys(c).concat([...sel].filter(v => !c[v]));
      if (!vals.length) return "";
      vals.sort((a, b) => (c[b] || 0) - (c[a] || 0) || a.localeCompare(b));
      const open = state.open.has(f.key);
      const shown = open ? vals : vals.filter((v, i) => i < SHOW || sel.has(v));
      const more = vals.length - shown.length;
      return `<div class="frow"><span class="fname">${f.name}</span><span class="fvals">${shown.map(v =>
        `<button type="button" data-f="${f.key}" data-v="${esc(v)}" aria-pressed="${sel.has(v)}">${esc(v)} <span class="muted">${c[v] || 0}</span></button>`).join("")}${
        more > 0 ? `<button type="button" class="link" data-more="${f.key}">+${more} more</button>`
          : open && vals.length > SHOW ? `<button type="button" class="link" data-more="${f.key}">fewer</button>` : ""}</span></div>`;
    }).join("");
    const active = FACETS.flatMap(f => [...state.f[f.key]].map(v =>
      `<button type="button" class="chip" data-f="${f.key}" data-v="${esc(v)}" title="Remove">${f.name}: ${esc(v)} ×</button>`));
    if (state.from || state.to) active.push(`<button type="button" class="chip" data-years="1" title="Remove">Years: ${state.from || "…"}–${state.to || "…"} ×</button>`);
    $("labels").innerHTML = rows + (active.length ? `<div class="frow active"><span class="fname">Showing</span><span class="fvals">${active.join("")}<button type="button" class="link" data-clear="1">clear all</button></span></div>` : "");
  }

  const yearsText = it => {
    const y = it.years || [];
    return !y.length ? "" : y[0] === y[1] ? String(y[0]) : `${y[0]}–${y[1]}`;
  };
  const geoText = it => {
    const g = (it.places || []).length === 1 ? it.places : it.countries || [];
    return g.length > 3 ? `${g.slice(0, 2).join(", ")} +${g.length - 2}` : g.join(", ");
  };
  const fl = (key, v) => `<a href="#" data-f="${key}" data-v="${esc(v)}">${esc(v)}</a>`;
  const thumbOf = it => it.thumb ? `collection/${esc(it.thumb)}` : "";

  function cardBody(it) {
    const src = it.src_url
      ? `<a href="${esc(it.src_url)}" rel="noopener">${esc(it.src_name || it.src_url)}</a>`
      : esc(it.src_name || "unknown");
    const llmSrc = it.src_by === "llm" ? ` <span class="llmflag" title="Found by an LLM, not checked by me yet">LLM-found, unverified</span>` : "";
    const row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : "";
    return `${(it.desc || "").split(/\n\s*\n/).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join("")}
      ${it.url ? `<p><a class="btn" href="${esc(it.url)}" rel="noopener">Read the article</a></p>` : ""}
      <dl class="catalogcard">
        ${row("Call no.", esc(it.call))}
        ${row("Type", esc(it.kind) + (it.chart_type ? ` (${fl("type", it.chart_type)})` : ""))}
        ${row("Years", [yearsText(it), it.published ? `<span class="muted">published ${esc(it.published)}</span>` : ""].filter(Boolean).join(" · "))}
        ${row("Countries", (it.countries || []).map(c => fl("country", c)).join(", "))}
        ${row("Places", (it.places || []).map(c => fl("place", c)).join(", "))}
        ${row("Topics", (it.labels || []).map(l => fl("topic", l)).join(", "))}
        ${row("Tags", (it.tags || []).map(t => fl("tag", t)).join(", "))}
        ${row("Source", src + llmSrc)}
        ${it.summary ? row("Abstract", `${esc(it.summary)} <span class="llmflag">LLM</span>`) : ""}
        ${row("Filed", esc(it.added))}
      </dl>`;
  }
  const zf = () => parseFloat(document.querySelector(".window")?.style.zoom) || 1;

  function viewHTML(it) {
    const title = `<h3 class="vh">${esc(it.title || "(untitled)")}</h3>`;
    if (!it.img) return `<div class="vgrid"><div class="vgrid-in nopic"><div class="vtext">${title}${cardBody(it)}</div></div></div>`;
    const src = `collection/${esc(it.img)}`;
    return `<div class="vgrid"><div class="vgrid-in" style="--side:${sideW}px">
      <div>
        <div class="vtools"><button type="button" data-zoom="fit" aria-pressed="true">Fit</button><button type="button" data-zoom="actual" aria-pressed="false">Actual size</button><a class="btn" href="${src}" target="_blank" rel="noopener">Open image in new tab</a></div>
        <div class="vpic"><img src="${src}" alt="${esc(it.title)}" title="Click to switch between fit and actual size"></div>
      </div>
      <div class="vsplit" role="separator" aria-orientation="vertical" aria-label="Drag to change the size of each side" tabindex="0" title="Drag to change the size of each side"></div>
      <div class="vtext">${title}${cardBody(it)}</div>
    </div></div>`;
  }
  let sideW = 260, splitDragged = false;
  try { sideW = Math.max(160, +localStorage.getItem("mf-side") || 260); } catch (e) {}
  const setSide = (g, px) => {
    sideW = Math.round(Math.max(160, Math.min(g.offsetWidth - 220, px)));
    g.style.setProperty("--side", sideW + "px");
    try { localStorage.setItem("mf-side", sideW); } catch (e) {}
  };
  document.addEventListener("pointerdown", e => {
    const sp = e.target.closest?.(".vsplit"); if (!sp) return;
    e.preventDefault(); e.stopPropagation();
    const g = sp.parentElement, z = g.getBoundingClientRect().width / g.offsetWidth || 1;
    const sx = e.clientX, start = g.querySelector(".vtext").offsetWidth;
    sp.classList.add("drag");
    const move = ev => { splitDragged = true; setSide(g, start - (ev.clientX - sx) / z); };
    const up = () => {
      sp.classList.remove("drag");
      removeEventListener("pointermove", move); removeEventListener("pointerup", up);
      setTimeout(() => { splitDragged = false; }, 0);
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up);
  }, true);
  document.addEventListener("keydown", e => {
    const sp = e.target.closest?.(".vsplit"); if (!sp) return;
    const d = { ArrowLeft: 30, ArrowRight: -30 }[e.key]; if (!d) return;
    e.preventDefault();
    const g = sp.parentElement; setSide(g, g.querySelector(".vtext").offsetWidth + d);
  });

  document.addEventListener("click", e => {
    const b = e.target.closest("[data-zoom]"), im = e.target.closest(".vpic img");
    if (!b && !im) return;
    const g = (b || im).closest(".vgrid"), pic = g.querySelector(".vpic");
    const actual = b ? b.dataset.zoom === "actual" : !pic.classList.contains("actual");
    pic.classList.toggle("actual", actual);
    g.querySelectorAll("[data-zoom]").forEach(x => x.setAttribute("aria-pressed", (x.dataset.zoom === "actual") === actual));
  });

  function sizeDialog() {
    const d = $("full"), z = zf();
    d.style.width = Math.min(1280, (innerWidth - 32) / z) + "px";
    d.style.maxHeight = (innerHeight - 24) / z + "px";
    d.style.setProperty("--pic-h", Math.max(240, (innerHeight - 130) / z) + "px");
  }
  addEventListener("resize", () => $("full").open && sizeDialog());
  addEventListener("textsize", () => $("full").open && sizeDialog());
  function openCard(it) {
    $("full").innerHTML = `<div class="titlebar"><span>Catalog card ${esc(it.call)}</span><span class="btns"><span role="button" tabindex="0" id="x" aria-label="Close">×</span></span></div>
      <div class="body">${viewHTML(it)}</div>`;
    sizeDialog();
    $("full").showModal();
    document.dispatchEvent(new CustomEvent("catalog:card", { detail: { item: it, el: $("full").querySelector(".body") } }));
    const x = $("x");
    x.onclick = () => $("full").close();
    x.onkeydown = e => { if (e.key === "Enter" || e.key === " ") $("full").close(); };
  }

  const coarse = matchMedia("(pointer: coarse)").matches;
  const box = $("view");

  const cards = {
    facets: true,
    mount() { box.innerHTML = `<div class="drawer" id="drawer"></div>`; },
    render(found) {
      $("drawer").innerHTML = found.slice(0, state.shown).map((it, i) => `
        <div class="card" tabindex="0" role="button" data-i="${i}" aria-label="${esc(it.title || it.call)}">
          <div class="callno">${esc(it.call)}</div>
          <div class="thumb ${it.thumb ? "" : "article"}">${it.thumb ? `<img loading="lazy" src="${thumbOf(it)}" alt="">` : `<span aria-hidden="true">${it.kind === "article" ? "📰" : "📊"}</span>`}</div>
          <div class="ttl">${esc(it.title || "(untitled)")}</div>
          <div class="meta">${esc([yearsText(it), geoText(it)].filter(Boolean).join(" · "))}</div>
          <div class="lbls">${esc((it.labels || []).join(" · "))}</div>
        </div>`).join("") || `<p class="muted">Nothing matches.</p>`;
    },
    click(e) { const c = e.target.closest(".card"); if (c) openCard(current[+c.dataset.i]); },
    key(e) {
      const c = e.target.closest(".card");
      if (c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openCard(current[+c.dataset.i]); }
    },
  };

  const FOLDER = `<svg class="fold" viewBox="0 0 16 14" aria-hidden="true"><path d="M1 3h5l1.5 1.5H15V13H1z" fill="#f3d36b" stroke="#7a6214"/><path d="M1 5h14" stroke="#fff3b8"/></svg>`;
  const DOC = `<svg viewBox="0 0 32 40" aria-hidden="true"><path d="M2 1h20l8 8v30H2z" fill="#fff" stroke="#000"/><path d="M22 1v8h8" fill="#ddd" stroke="#000"/><path d="M7 15h18M7 20h18M7 25h18M7 30h12" stroke="#000080"/></svg>`;
  const LOOKS = [["huge", "Huge icons"], ["large", "Large icons"], ["small", "Small icons"], ["list", "List"], ["details", "Details"]];
  const SORTS = [["new", "Filed (newest)"], ["old", "Filed (oldest)"], ["year", "Latest data"], ["name", "Title"], ["source", "Source"], ["call", "Call number"]];
  let look = "large";
  try { look = localStorage.getItem("mf-exlook") || "large"; } catch (e) {}
  if (!LOOKS.some(l => l[0] === look)) look = "large";
  let zTop = 10, winCount = 0, sel = -1;
  const shut = new Set(["place", "source", "type"]);   
  const back = [], fwd = [];
  const snap = () => JSON.stringify({ f: Object.fromEntries(FACETS.map(f => [f.key, [...state.f[f.key]]])), from: state.from, to: state.to });
  function restore(s) {
    const o = JSON.parse(s);
    FACETS.forEach(f => { state.f[f.key] = new Set(o.f[f.key] || []); });
    state.from = o.from; state.to = o.to;
    $("from").value = state.from || ""; $("to").value = state.to || "";
    state.shown = PAGE; saveState(); render();
  }
  const go = fn => { const before = snap(); fn(); if (snap() !== before) { back.push(before); fwd.length = 0; } state.shown = PAGE; saveState(); render(); };
  const FOLDERNAME = { topic: "Topics", region: "Countries", country: "Countries", place: "Places", type: "Chart types", source: "Sources", tag: "Tags" };
  function pathText() {
    const parts = [];
    FACETS.forEach(f => state.f[f.key].size && parts.push(`${FOLDERNAME[f.key]}\\${[...state.f[f.key]].join(" + ")}`));
    if (state.from || state.to) parts.push(`Years\\${state.from || "…"}-${state.to || "…"}`);
    return `C:\\Charts\\${parts.join("\\") || "All items"}${state.q ? `  (search: ${state.q})` : ""}`;
  }

  function layer() {
    let L = $("ex-wins");
    if (!L) { L = document.createElement("div"); L.id = "ex-wins"; L.className = "float-wins"; document.body.appendChild(L); }
    L.style.zoom = zf() === 1 ? "" : zf();
    return L;
  }
  addEventListener("textsize", () => $("ex-wins") && layer());
  const deskXY = (cx, cy) => [cx / zf(), cy / zf()];

  let menuEl = null;
  function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; box.querySelectorAll(".menubar [aria-expanded]").forEach(b => b.setAttribute("aria-expanded", "false")); } }
  function showMenu(entries, x, y) {
    closeMenu();
    menuEl = document.createElement("div");
    menuEl.className = "menu"; menuEl.setAttribute("role", "menu");
    menuEl.innerHTML = entries.map((e, i) => e === "-" ? "<hr>" :
      `<button type="button" role="${e.checked != null ? "menuitemradio" : "menuitem"}" data-m="${i}" ${e.checked != null ? `aria-checked="${!!e.checked}"` : ""}>${esc(e.label)}${e.kbd ? `<span class="kbd">${e.kbd}</span>` : ""}</button>`).join("");
    const L = layer();
    L.appendChild(menuEl);
    menuEl.style.left = Math.max(0, Math.min(x, L.clientWidth - menuEl.offsetWidth - 4)) + "px";
    menuEl.style.top = Math.max(0, Math.min(y, L.clientHeight - menuEl.offsetHeight - 4)) + "px";
    menuEl.addEventListener("click", ev => {
      const b = ev.target.closest("[data-m]"); if (!b) return;
      const fn = entries[+b.dataset.m].run; closeMenu(); fn && fn();
    });
    menuEl.addEventListener("keydown", ev => {
      const bs = [...menuEl.querySelectorAll("button")], i = bs.indexOf(document.activeElement);
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); bs[(i + (ev.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length].focus(); }
      if (ev.key === "Escape") closeMenu();
    });
    menuEl.querySelector("button")?.focus({ preventScroll: true });
  }
  document.addEventListener("pointerdown", e => { if (menuEl && !e.target.closest?.(".menu, .menubar")) closeMenu(); });

  const itemMenu = it => [
    { label: it.img ? "Open" : "Open card", run: () => explorer.openWin(it) },
    it.url && { label: "Read the article", run: () => open(it.url, "_blank", "noopener") },
    it.src_url && { label: `Go to source (${(it.src_name || "").replace(/\s*\(.*\)\s*$/, "") || "link"})`, run: () => open(it.src_url, "_blank", "noopener") },
    it.img && { label: "Open image in new tab", run: () => open(`collection/${it.img}`, "_blank", "noopener") },
    "-",
    { label: "Copy link to this chart", run: () => navigator.clipboard?.writeText(`${location.origin}${location.pathname}?q=${encodeURIComponent(it.call)}&view=explorer`) },
    "-",
    { label: "Properties", run: () => explorer.openWin(it) },
  ].filter(Boolean);
  const MENUS = {
    file: () => [
      { label: "Open", kbd: "Enter", run: () => current[sel] && explorer.openWin(current[sel]) },
      { label: "Close all windows", run: () => { layer().querySelectorAll(".viewer").forEach(v => v.remove()); taskbar(); } },
      { label: "Cascade windows", run: cascade },
    ],
    edit: () => [
      { label: "Find…", run: () => $("q").focus() },
      { label: "Clear search and filters", run: () => go(() => { clearFilters(); state.q = ""; $("q").value = ""; }) },
    ],
    view: () => [
      ...LOOKS.map(([k, label]) => ({ label, checked: look === k, run: () => setLook(k) })),
      "-",
      ...SORTS.map(([k, label]) => ({ label: `Arrange by ${label.toLowerCase()}`, checked: state.sort === k, run: () => { state.sort = k; $("sort").value = k; saveState(); render(); } })),
      "-",
      { label: "Bigger text", run: () => document.querySelector('.textsize [data-d="1"]')?.click() },
      { label: "Smaller text", run: () => document.querySelector('.textsize [data-d="-1"]')?.click() },
    ],
    help: () => [{ label: "About this catalog", run: aboutWin }],
  };
  function setLook(k) { look = k; try { localStorage.setItem("mf-exlook", k); } catch (e) {} render(); }

  function focusWin(w) {
    w.style.zIndex = ++zTop;
    layer().querySelectorAll(".viewer").forEach(v => v.classList.toggle("inactive", v !== w));
    taskbar();
  }
  function taskbar() {
    const wins = [...layer().querySelectorAll(".viewer")];
    const top = wins.filter(w => !w.classList.contains("min")).sort((a, b) => b.style.zIndex - a.style.zIndex)[0];
    $("ex-task").innerHTML = wins.length
      ? wins.map((w, i) => `<button type="button" data-w="${i}" aria-pressed="${w === top}" title="${esc(w.dataset.name)}">${esc(w.dataset.name)}</button>`).join("")
      : `<span class="muted" style="padding:2px 4px">Double-click a chart to open it. Right-click for more.</span>`;
  }
  function cascade() {
    [...layer().querySelectorAll(".viewer")].forEach((w, i) => {
      w.classList.remove("min", "max");
      placeWin(w, i, 1000, 720); focusWin(w);
    });
  }
  function placeWin(w, n, maxW, maxH) {
    const L = layer(), W = L.clientWidth, H = L.clientHeight, z = zf();
    const d = box.querySelector(".desk").getBoundingClientRect();
    const off = n * 26;
    const l = Math.max(0, Math.min(d.left / z + 20 + off, W - 280)), t = Math.max(0, Math.min(Math.max(0, d.top / z) + 20 + off, H - 200));
    w.style.left = l + "px"; w.style.top = t + "px";
    w.style.width = Math.max(260, Math.min(maxW, W - l - 8)) + "px";
    w.style.height = Math.max(180, Math.min(maxH, H - t - 8)) + "px";
  }
  function makeWin(name, inner, maxW = 1000, maxH = 720) {
    const w = document.createElement("div");
    const n = winCount++ % 6;
    w.className = "viewer"; w.dataset.name = name;
    w.innerHTML = `<div class="titlebar"><span>${esc(name)}</span><span class="btns"><span role="button" tabindex="0" class="wmin" aria-label="Minimize">_</span><span role="button" tabindex="0" class="wmax" aria-label="Maximize">□</span><span role="button" tabindex="0" class="wx" aria-label="Close">×</span></span></div>
      <div class="vbody">${inner}</div>`;
    layer().appendChild(w);
    placeWin(w, n, maxW, maxH);
    const act = (cls, fn) => { const b = w.querySelector(cls); b.onclick = fn; b.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } }; };
    const toggleMax = () => { w.classList.toggle("max"); fitPic(); };
    act(".wx", () => { w.remove(); taskbar(); });
    act(".wmin", () => { w.classList.add("min"); taskbar(); });
    act(".wmax", toggleMax);
    w.addEventListener("pointerdown", () => focusWin(w));
    const fitPic = () => w.style.setProperty("--pic-h", Math.max(120, w.clientHeight - 90) + "px");
    new ResizeObserver(fitPic).observe(w);
    const bar = w.querySelector(".titlebar");
    bar.addEventListener("dblclick", e => { if (!e.target.closest(".btns")) toggleMax(); });
    bar.addEventListener("pointerdown", e => {
      if (e.target.closest(".btns") || w.classList.contains("max")) return;
      e.preventDefault();
      const z = w.getBoundingClientRect().width / w.offsetWidth || 1;
      const sx = e.clientX, sy = e.clientY, l = w.offsetLeft, t = w.offsetTop;
      const move = ev => {
        const L = layer();
        w.style.left = Math.max(-w.offsetWidth + 80, Math.min(L.clientWidth - 80, l + (ev.clientX - sx) / z)) + "px";
        w.style.top = Math.max(0, Math.min(L.clientHeight - 30, t + (ev.clientY - sy) / z)) + "px";
      };
      const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
      addEventListener("pointermove", move); addEventListener("pointerup", up);
    });
    focusWin(w);
    return w;
  }
  function aboutWin() {
    const w = makeWin("About this catalog", `<p>Charts and articles I've saved, filed by topic, country, place, years, chart type and source.</p>
      <ul><li>Click a folder on the left to open it. Back, Forward and Up work like Explorer.</li>
      <li>Double-click a chart to open it in a picture viewer. Right-click for more.</li>
      <li>Drag a window by its title bar, resize it from the bottom-right corner, or press □ to fill the desk. _ puts it on the taskbar.</li>
      <li>In a picture viewer, drag the bar between the chart and the text to change how much room each side gets.</li>
      <li>View changes the icon size, the list style and the order. A− / A+ at the top of the page change the text size.</li></ul>`, 480, 380);
  }

  const explorer = {
    facets: false,
    mount() {
      box.innerHTML = `<div class="desk">
        <div class="explorer">
          <div class="menubar">${["file", "edit", "view", "help"].map(m => `<button type="button" data-menu="${m}" aria-haspopup="menu" aria-expanded="false"><u>${m[0].toUpperCase()}</u>${m.slice(1)}</button>`).join("")}</div>
          <div class="ex-toolbar">
            <button type="button" id="ex-back" title="Back">&larr; Back</button><button type="button" id="ex-fwd" title="Forward">Forward &rarr;</button><button type="button" id="ex-up" title="Up to All items">&uarr; Up</button>
            <span class="sepv"></span>
            <button type="button" id="ex-look" title="Change the view">Views &#9662;</button>
          </div>
          <div class="ex-addr"><span>Address</span><span class="path" id="ex-path"></span></div>
          <div class="ex-body">
            <div class="tree" id="ex-tree"></div>
            <div class="icons" id="ex-icons" role="listbox" aria-label="Charts and articles"></div>
          </div>
          <div class="statusbar"><span id="ex-count"></span><span id="ex-sel"></span></div>
        </div>
        <div class="taskbar" id="ex-task"></div>
      </div>`;
      sel = -1;
      taskbar();
      $("ex-tree").addEventListener("click", e => {
        const t = e.target.closest("[data-toggle]");
        if (t) { shut.has(t.dataset.toggle) ? shut.delete(t.dataset.toggle) : shut.add(t.dataset.toggle); render(); return; }
        const b = e.target.closest("[data-k]"); if (!b) return;
        go(() => {
          clearFilters();
          if (b.dataset.k === "decade") {
            state.from = +b.dataset.v; state.to = state.from + 9;
            $("from").value = state.from; $("to").value = state.to;
          } else if (b.dataset.k) state.f[b.dataset.k].add(b.dataset.v);
        });
      });
      $("ex-back").onclick = () => { if (back.length) { fwd.push(snap()); restore(back.pop()); } };
      $("ex-fwd").onclick = () => { if (fwd.length) { back.push(snap()); restore(fwd.pop()); } };
      $("ex-up").onclick = () => go(clearFilters);
      $("ex-look").onclick = e => { const [x, y] = deskXY(e.clientX, e.clientY); showMenu(LOOKS.map(([k, label]) => ({ label, checked: look === k, run: () => setLook(k) })), x, y + 10); };
      box.querySelector(".menubar").addEventListener("click", e => {
        const b = e.target.closest("[data-menu]"); if (!b) return;
        const was = b.getAttribute("aria-expanded") === "true";
        closeMenu(); if (was) return;
        const r = b.getBoundingClientRect();
        showMenu(MENUS[b.dataset.menu](), ...deskXY(r.left, r.bottom));
        b.setAttribute("aria-expanded", "true");
      });
      $("ex-task").addEventListener("click", e => {
        const b = e.target.closest("[data-w]"); if (!b) return;
        const w = layer().querySelectorAll(".viewer")[+b.dataset.w];
        if (b.getAttribute("aria-pressed") === "true") { w.classList.add("min"); taskbar(); }
        else { w.classList.remove("min"); focusWin(w); }
      });
      box.querySelector(".desk").addEventListener("contextmenu", e => {
        const b = e.target.closest("[data-i]");
        if (!b || !box.contains(b)) return;
        e.preventDefault();
        explorer.select(+b.dataset.i);
        const [x, y] = deskXY(e.clientX, e.clientY);
        showMenu(itemMenu(current[+b.dataset.i]), x, y);
      });
    },
    render(found) {
      const w = words(), pool = items.filter(it => w.every(x => it._hay.includes(x)));
      const only = (k, v) => {
        if (k === "decade") return state.from === +v && state.to === +v + 9 && !FACETS.some(f => state.f[f.key].size);
        if (state.from || state.to) return false;
        return FACETS.every(f => f.key === k ? state.f[f.key].size === 1 && state.f[f.key].has(v) : !state.f[f.key].size);
      };
      const node = (k, v, label, n, depth) =>
        `<button type="button" class="node d${depth} ${only(k, v) ? "on" : ""}" data-k="${k}" data-v="${esc(v)}">${FOLDER}<span>${esc(label)}</span> <span class="muted">(${n})</span></button>`;
      const tally = key => {
        const c = {};
        pool.forEach(it => it._f[key].forEach(v => c[v] = (c[v] || 0) + 1));
        return Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b)).map(v => [v, c[v]]);
      };
      const branch = (key, title, inner) =>
        `<button type="button" class="node d1 grp" data-toggle="${key}" aria-expanded="${!shut.has(key)}">${shut.has(key) ? "⊞" : "⊟"} ${FOLDER}<span>${title}</span></button>` +
        (shut.has(key) ? "" : inner);

      const regions = tally("region").map(([r, n]) => {
        const inside = tally("country").filter(([c]) => (data.countries?.[c]?.region || "Other") === r);
        return node("region", r, r, n, 2) + inside.map(([c, m]) => node("country", c, c, m, 3)).join("");
      }).join("");
      const dec = {};
      pool.forEach(it => {
        const y = it.years || [];
        if (y.length) for (let d = Math.floor(y[0] / 10) * 10; d <= y[1]; d += 10) dec[d] = (dec[d] || 0) + 1;
      });
      const decades = Object.keys(dec).sort((a, b) => b - a).map(d => node("decade", d, `${d}s`, dec[d], 2)).join("");
      const simple = key => tally(key).map(([v, n]) => node(key, v, v, n, 2)).join("");

      $("ex-tree").innerHTML =
        `<div class="node d0 root">${FOLDER}<span>Charts on Matteo's PC</span></div>` +
        `<button type="button" class="node d1 ${!anyFilter() ? "on" : ""}" data-k="" data-v="">${FOLDER}<span>All items</span> <span class="muted">(${pool.length})</span></button>` +
        branch("topic", "Topics", simple("topic")) +
        branch("region", "Countries", regions) +
        branch("place", "Places", simple("place")) +
        branch("decade", "Years", decades) +
        branch("type", "Chart types", simple("type")) +
        branch("source", "Sources", simple("source"));

      const shown = found.slice(0, state.shown);
      const icons = $("ex-icons");
      icons.className = `icons v-${look}`;
      if (look === "details") {
        const col = (k, label) => `<th><button type="button" data-sort="${k}">${label}${state.sort === k || (k === "new" && state.sort === "old") ? (state.sort === "old" ? " ▲" : " ▼") : ""}</button></th>`;
        icons.innerHTML = `<table class="details"><thead><tr>${col("name", "Name")}${col("year", "Years")}<th><button type="button" disabled>Where</button></th>${col("source", "Source")}${col("new", "Filed")}${col("call", "Call no.")}</tr></thead><tbody>${
          shown.map((it, i) => `<tr data-i="${i}" tabindex="0" role="option">
            <td class="nm">${it.thumb ? `<img loading="lazy" src="${thumbOf(it)}" alt="">` : DOC}<span>${esc(it.title || it.call)}</span></td>
            <td>${esc(yearsText(it))}</td><td>${esc(geoText(it))}</td><td>${esc((it.src_name || "").replace(/\s*\(.*\)\s*$/, ""))}</td>
            <td>${esc(it.added || "")}</td><td class="mono">${esc(it.call)}</td></tr>`).join("")}</tbody></table>`;
        icons.querySelector("thead").onclick = e => {
          const b = e.target.closest("[data-sort]"); if (!b) return;
          state.sort = b.dataset.sort === "new" && state.sort === "new" ? "old" : b.dataset.sort;
          $("sort").value = state.sort; saveState(); render();
        };
      } else {
        icons.innerHTML = shown.map((it, i) => `
          <button type="button" class="ico" role="option" data-i="${i}" title="${esc(it.title)}">
            <span class="ic-img">${it.thumb ? `<img loading="lazy" src="${thumbOf(it)}" alt="">` : DOC}</span>
            <span class="ic-lbl">${esc(it.title || it.call)}</span>
          </button>`).join("");
      }
      if (!found.length) icons.innerHTML = `<p class="muted" style="padding:10px">This folder is empty.</p>`;
      $("ex-count").textContent = `${found.length} object(s)`;
      $("ex-sel").textContent = "";
      $("ex-path").textContent = pathText();
      $("ex-back").disabled = !back.length; $("ex-fwd").disabled = !fwd.length; $("ex-up").disabled = !anyFilter();
      sel = -1;
    },
    select(i) {
      sel = i;
      box.querySelectorAll("#ex-icons .on").forEach(x => x.classList.remove("on"));
      const b = box.querySelector(`#ex-icons [data-i="${i}"]`); if (!b) return;
      b.classList.add("on");
      const it = current[i];
      $("ex-sel").textContent = `${it.call} · ${[yearsText(it), geoText(it)].filter(Boolean).join(" · ")}`;
    },
    click(e) {
      const b = e.target.closest("#ex-icons [data-i]"); if (!b) return;
      explorer.select(+b.dataset.i);
      if (coarse || e.detail >= 2) explorer.openWin(current[+b.dataset.i]);
    },
    key(e) {
      const b = e.target.closest("#ex-icons [data-i]"); if (!b) return;
      const i = +b.dataset.i, all = [...box.querySelectorAll("#ex-icons [data-i]")];
      if (e.key === "Enter") { e.preventDefault(); explorer.openWin(current[i]); return; }
      if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
        e.preventDefault();
        const r = b.getBoundingClientRect(), [x, y] = deskXY(r.left + 20, r.top + 20);
        showMenu(itemMenu(current[i]), x, y); return;
      }
      const cols = look === "list" || look === "details" ? 1 : all.filter(x => x.offsetTop === all[0].offsetTop).length || 1;
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, Home: -all.length, End: all.length }[e.key];
      if (step == null) return;
      e.preventDefault();
      const j = Math.max(0, Math.min(all.length - 1, i + step));
      all[j].focus(); explorer.select(j);
    },
    openWin(it) {
      makeWin(`${it.call} - ${it.kind === "article" ? "Notepad" : "Picture Viewer"}`, viewHTML(it), it.img ? 1000 : 620, it.img ? 720 : 520);
    },
  };

  const VIEWS = { cards, explorer };
  let view = params.get("view") || "";
  try { view = view || localStorage.getItem("mf-view") || ""; } catch (e) {}
  if (!VIEWS[view]) view = "cards";
  let V = VIEWS[view];

  let current = [];
  function render() {
    current = matches();
    $("labels").hidden = !V.facets;
    if (V.facets) renderFacets();
    const total = items.length;
    $("status").textContent = total === 0 ? "Nothing has been filed yet."
      : `${current.length.toLocaleString()} of ${total.toLocaleString()} items`;
    V.render(current);
    $("more").hidden = current.length <= state.shown;
  }
  function useView(key) {
    view = key; V = VIEWS[key];
    try { localStorage.setItem("mf-view", key); } catch (e) {}
    box.className = "view view-" + key;
    $("ex-wins")?.remove();   
    closeMenu();
    document.querySelectorAll("#views button").forEach(b => b.setAttribute("aria-pressed", b.dataset.view === key));
    V.mount();
    saveState();
    render();
  }

  const changed = () => { state.shown = PAGE; saveState(); render(); };
  let t;
  $("q").addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { state.q = $("q").value.trim(); changed(); }, 120); });
  $("sort").addEventListener("change", () => { state.sort = $("sort").value; changed(); });
  ["from", "to"].forEach(k => $(k).addEventListener("change", () => {
    const v = parseInt($(k).value, 10);
    state[k] = v >= 1000 && v <= 2100 ? v : 0;
    if (!state[k]) $(k).value = "";
    changed();
  }));
  $("views").addEventListener("click", e => { const b = e.target.closest("[data-view]"); if (b && b.dataset.view !== view) useView(b.dataset.view); });
  $("labels").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.more) { state.open.has(b.dataset.more) ? state.open.delete(b.dataset.more) : state.open.add(b.dataset.more); render(); return; }
    if (b.dataset.clear) clearFilters();
    else if (b.dataset.years) { state.from = state.to = 0; $("from").value = $("to").value = ""; }
    else if (b.dataset.f) { const s = state.f[b.dataset.f]; s.has(b.dataset.v) ? s.delete(b.dataset.v) : s.add(b.dataset.v); }
    changed();
  });
  document.addEventListener("click", e => {
    const a = e.target.closest("a[data-f]"); if (!a) return;
    e.preventDefault();
    clearFilters();
    state.f[a.dataset.f].add(a.dataset.v);
    if ($("full").open) $("full").close();
    if (view === "explorer") layer().querySelectorAll(".viewer").forEach(v => v.remove());
    changed();
    $("labels").scrollIntoView({ block: "nearest" });
  });
  $("more").addEventListener("click", () => { state.shown += PAGE; render(); });
  box.addEventListener("click", e => V.click && V.click(e));
  box.addEventListener("keydown", e => V.key && V.key(e));
  $("full").addEventListener("click", e => { if (e.target === $("full") && !splitDragged) $("full").close(); });

  useView(view);
})();
