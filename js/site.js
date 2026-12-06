/* Gallo de Tierra Landscape: site behaviour. Vanilla JS, no build step. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const NS = "http://www.w3.org/2000/svg";
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const PHONE = "+16027177747";
  const TEX = (n) => `assets/tex/${n}.webp`;
  const I = window.I18N;
  let lang = "en";
  const T = () => I.dyn[lang];

  /* ------------------------------------------------------------ SMS links */
  const isApple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) || /Macintosh/.test(navigator.userAgent);
  const smsHref = (body) => `sms:${PHONE}${isApple ? "&" : "?"}body=${encodeURIComponent(body)}`;
  function updateSmsLinks() {
    const body = T().sms + T().smsBlank;
    $$(".js-sms").forEach((a) => (a.href = smsHref(body)));
  }

  /* ------------------------------------------------------------ language */
  const orig = new Map();
  function applyLang(l, save = true) {
    lang = l === "es" ? "es" : "en";
    document.documentElement.lang = lang;
    $$("[data-i18n]").forEach((el) => {
      if (!orig.has(el)) orig.set(el, el.innerHTML);
      const k = el.dataset.i18n;
      el.innerHTML = lang === "es" && I.es[k] != null ? I.es[k] : orig.get(el);
    });
    $$("[data-i18n-alt]").forEach((el) => {
      const key = "alt:" + el.dataset.i18nAlt;
      if (!orig.has(key + el.src)) orig.set(key + el.src, el.alt);
      el.alt = lang === "es" ? I.es[el.dataset.i18nAlt] : orig.get(key + el.src);
    });
    $$("[data-i18n-attr]").forEach((el) => {
      const [attr, k] = el.dataset.i18nAttr.split(":");
      const ok = "attr:" + attr;
      if (el[ok] == null) el[ok] = el.getAttribute(attr) || "";
      el.setAttribute(attr, lang === "es" ? I.es[k] : el[ok]);
    });
    $$(".lang button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
    if (save) try { localStorage.setItem("gdt-lang", lang); } catch (e) { /* private mode */ }
    updateSmsLinks();
    document.dispatchEvent(new CustomEvent("langchange"));
  }
  $$(".lang button").forEach((b) => b.addEventListener("click", () => applyLang(b.dataset.lang)));

  /* ------------------------------------------------------------ nav */
  const nav = $("#nav");
  const hero = $(".hero");
  const onScrollNav = () => nav.classList.toggle("is-solid", scrollY > (innerWidth <= 860 ? 40 : hero.offsetHeight * 0.55));
  addEventListener("scroll", onScrollNav, { passive: true });

  /* ------------------------------------------------------------ hero topo lines */
  function drawPaths(container, paths, base = 0) {
    if (RM) return;
    paths.forEach((p, i) => {
      const len = Math.ceil(p.getTotalLength());
      p.style.setProperty("--len", len);
      p.style.setProperty("--delay", (base + Math.random() * 1.4).toFixed(2) + "s");
      p.style.setProperty("--dur", (2.2 + Math.min(len / 900, 2.6)).toFixed(2) + "s");
    });
    container.classList.add("draw");
  }
  fetch("assets/topo-hero.svg").then((r) => r.text()).then((txt) => {
    const box = $("#heroTopo");
    box.innerHTML = txt;
    drawPaths(box, $$("path", box), 0.3);
  }).catch(() => {});

  /* ------------------------------------------------------------ helpers */
  function el(tag, attrs = {}, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function onVisible(target, cb, margin = "300px") {
    if (!("IntersectionObserver" in window)) return cb();
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { io.disconnect(); cb(); }
    }, { rootMargin: margin });
    io.observe(target);
  }

  /* ============================================================ THE BUILD */
  const xs = $("#xsec");
  const X0 = 250, X1 = 790, DX = 150, DY = -100;
  const GRADE = 300;
  let buildMat = "pavers";
  let buildP = 0;
  let layers = [];
  let compactor = null;

  function texPattern(defs, id, name, size, top) {
    const p = el("pattern", { id, patternUnits: "userSpaceOnUse", width: size, height: size }, defs);
    if (top) p.setAttribute("patternTransform", `matrix(1 0 ${DX / 200} ${DY / 200} 0 0)`);
    el("image", { href: TEX(name), width: size, height: size, preserveAspectRatio: "none" }, p);
  }

  function prism(g, yTop, yBot, front, top, opts = {}) {
    const side = el("path", { d: `M${X1},${yTop} L${X1 + DX},${yTop + DY} L${X1 + DX},${yBot + DY} L${X1},${yBot} Z`, fill: front }, g);
    el("path", { d: side.getAttribute("d"), fill: "#000", opacity: opts.sideShade ?? 0.42 }, g);
    el("rect", { x: X0, y: yTop, width: X1 - X0, height: yBot - yTop, fill: front }, g);
    el("rect", { x: X0, y: yTop, width: X1 - X0, height: yBot - yTop, fill: "url(#xs-front-shade)" }, g);
    const topD = `M${X0},${yTop} L${X1},${yTop} L${X1 + DX},${yTop + DY} L${X0 + DX},${yTop + DY} Z`;
    el("path", { d: topD, fill: top }, g);
    el("path", { d: topD, fill: "#fff", opacity: opts.topLight ?? 0.06 }, g);
    el("path", { d: `M${X0},${yTop} H${X1} L${X1 + DX},${yTop + DY}`, fill: "none", stroke: "rgba(255,255,255,.35)", "stroke-width": 1.2 }, g);
    // active outline (shown for the current step's layer)
    el("path", { class: "hl", d: `M${X0},${yBot} V${yTop} L${X0 + DX},${yTop + DY} H${X1 + DX} V${yBot + DY} L${X1},${yBot} Z`, fill: "none", stroke: "#7DC243", "stroke-width": 3, "stroke-linejoin": "round", opacity: 0 }, g);
    return g;
  }

  let labelQ = [];
  function label(g, y, text, depth) { labelQ.push({ g, y, text, depth }); }
  function layoutLabels() {
    // bottom-up: keep labels apart, elbow the leader lines back to their layer
    labelQ.sort((a, b) => b.y - a.y);
    let prev = Infinity;
    labelQ.forEach((q) => {
      const ly = Math.min(q.y, prev - 62);
      prev = ly;
      const gl = el("g", { class: "lbl-g" }, q.g);
      el("path", { class: "lead-line", d: `M${X0 - 2},${q.y} H${X0 - 10} L${X0 - 22},${ly} H${X0 - 26}`, fill: "none" }, gl);
      const t = el("text", { class: "lbl", x: X0 - 32, y: ly + (q.depth ? -2 : 8), "text-anchor": "end" }, gl);
      t.textContent = q.text;
      if (q.depth) {
        const d = el("text", { class: "lbl-d", x: X0 - 32, y: ly + 22, "text-anchor": "end" }, gl);
        d.textContent = q.depth;
      }
    });
    labelQ = [];
  }

  function buildXsec() {
    const S = T().steps;
    const top2 = S[buildMat];
    xs.innerHTML = `<title id="xsec-t">${lang === "es" ? "Corte de un patio construyéndose, capa por capa" : "Cross-section of a yard being built, layer by layer"}</title>`;
    const defs = el("defs", {}, xs);
    const sh = el("linearGradient", { id: "xs-front-shade", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el("stop", { offset: 0, "stop-color": "#000", "stop-opacity": 0 }, sh);
    el("stop", { offset: 1, "stop-color": "#000", "stop-opacity": 0.28 }, sh);
    const shadow = el("radialGradient", { id: "xs-shadow" }, defs);
    el("stop", { offset: 0, "stop-color": "#000", "stop-opacity": 0.45 }, shadow);
    el("stop", { offset: 1, "stop-color": "#000", "stop-opacity": 0 }, shadow);
    texPattern(defs, "f-dirt", "dirt", 300); texPattern(defs, "t-dirt", "dirt", 300, true);
    texPattern(defs, "f-base", "base", 260); texPattern(defs, "t-base", "base", 260, true);
    texPattern(defs, "f-sand", "sand", 200); texPattern(defs, "t-sand", "sand", 200, true);
    texPattern(defs, "f-dg", "dg", 220); texPattern(defs, "t-dg", "dg", 220, true);
    texPattern(defs, "f-pav", "pavers-runningbond", 220); texPattern(defs, "t-pav", "pavers-herringbone", 300, true);
    texPattern(defs, "f-trav", "travertine-straight", 300); texPattern(defs, "t-trav", "travertine-french", 300, true);
    texPattern(defs, "f-conc", "concrete-broom", 400); texPattern(defs, "t-conc", "concrete-broom", 400, true);
    texPattern(defs, "t-turf", "turf", 160, true);

    el("ellipse", { cx: (X0 + X1 + DX) / 2, cy: 672, rx: 470, ry: 40, fill: "url(#xs-shadow)" }, xs);

    layers = []; labelQ = [];
    const add = (g, start, dur, kind = "drop", hl = start) => { layers.push({ g, start, dur, kind, hl: Math.floor(hl) }); return g; };

    // native soil (stays) + the chunk that gets dug out
    const soil = prism(el("g", { class: "layer" }, xs), 420, 660, "url(#f-dirt)", "url(#t-dirt)");
    label(soil, 560, S.common[0].lbl);
    add(soil, -1, 0.01, "static", 0);
    const chunk = prism(el("g", { class: "layer" }, xs), GRADE, 420, "url(#f-dirt)", "url(#t-dirt)");
    add(chunk, 0.55, 0.5, "lift", 1);

    // dashed original grade line (front + side)
    const grade = el("g", { class: "layer" }, xs);
    el("path", { class: "grade", d: `M${X0 - 4},${GRADE} H${X1} L${X1 + DX},${GRADE + DY} H${X1 + DX + 40}`, fill: "none" }, grade);
    const gt = el("text", { class: "grade-t", x: X1 + DX + 40, y: GRADE + DY - 12, "text-anchor": "end" }, grade);
    gt.textContent = T().grade;
    add(grade, 0.9, 0.3, "fade", 1);

    // base course in three lifts
    const lifts = [[397, 420], [373, 397], [350, 373]];
    lifts.forEach(([a, b], i) => {
      const g = prism(el("g", { class: "layer" }, xs), a, b, "url(#f-base)", "url(#t-base)");
      if (i === 1) label(g, 385, S.common[2].lbl, T().depthBase[buildMat]);
      add(g, 1.45 + i * 0.36, 0.3, "drop", 2);
    });

    // plate compactor: rides across each fresh lift
    compactor = el("g", { class: "compactor" }, xs);
    el("rect", { x: -34, y: -10, width: 68, height: 10, rx: 2, fill: "#2B2E27" }, compactor);
    el("rect", { x: -22, y: -34, width: 40, height: 24, rx: 4, fill: "#7DC243" }, compactor);
    el("rect", { x: -16, y: -46, width: 24, height: 12, rx: 3, fill: "#1C1F19" }, compactor);
    el("path", { d: "M14,-26 L56,-78 L66,-74", fill: "none", stroke: "#1C1F19", "stroke-width": 5, "stroke-linecap": "round" }, compactor);
    el("path", { d: "M-40,-2 h-10 M-44,-8 h-8 M40,-2 h10", stroke: "#7DC243", "stroke-width": 2, "stroke-linecap": "round", opacity: 0.8 }, compactor);

    // material-specific top two layers
    if (buildMat === "pavers" || buildMat === "travertine") {
      const sand = prism(el("g", { class: "layer" }, xs), 333, 350, "url(#f-sand)", "url(#t-sand)");
      label(sand, 341, top2[0].lbl, top2[0].depth);
      add(sand, 2.5, 0.4, "drop", 3);
      const isP = buildMat === "pavers";
      const yT = isP ? 297 : 309;
      const surf = el("g", { class: "layer" }, xs);
      prism(surf, yT, 333, isP ? "url(#f-pav)" : "url(#f-trav)", isP ? "url(#t-pav)" : "url(#t-trav)", { topLight: 0.04 });
      // individual units on the front face
      const unit = isP ? 66 : 120;
      for (let x = X0 + unit; x < X1; x += unit) el("line", { x1: x, x2: x, y1: yT, y2: 333, stroke: "rgba(40,30,20,.65)", "stroke-width": 3 }, surf);
      // edge restraint (pavers) / bullnose hint (travertine)
      if (isP) el("rect", { x: X0 - 10, y: yT + 4, width: 10, height: 44, rx: 2, fill: "#2B2E27" }, surf);
      label(surf, (yT + 333) / 2 - 4, top2[1].lbl, top2[1].depth);
      add(surf, 3.5, 0.45, "drop", 4);
    } else if (buildMat === "concrete") {
      const forms = el("g", { class: "layer" }, xs);
      const wood = "#8A6A44";
      el("rect", { x: X0 - 14, y: 296, width: 14, height: 56, fill: wood }, forms);
      el("path", { d: `M${X1},296 L${X1 + DX},${296 + DY} V${352 + DY} L${X1},352 Z`, fill: wood, opacity: 0.9 }, forms);
      el("path", { d: `M${X1},296 L${X1 + DX},${296 + DY} V${352 + DY} L${X1},352 Z`, fill: "#000", opacity: 0.25 }, forms);
      // rebar grid on the base plane, lifted on chairs
      const yR = 330;
      for (let i = 1; i < 6; i++) {
        const f = i / 6;
        el("line", { x1: X0 + DX * f, y1: yR + DY * f, x2: X1 + DX * f, y2: yR + DY * f, stroke: "#4A3B2E", "stroke-width": 4, "stroke-linecap": "round" }, forms);
      }
      for (let x = X0 + 45; x < X1; x += 90) el("line", { x1: x, y1: yR, x2: x + DX, y2: yR + DY, stroke: "#5C4A3A", "stroke-width": 4, "stroke-linecap": "round" }, forms);
      label(forms, 330, top2[0].lbl, top2[0].depth);
      add(forms, 2.5, 0.4, "drop", 3);
      const slab = el("g", { class: "layer" }, xs);
      prism(slab, 296, 350, "url(#f-conc)", "url(#t-conc)", { topLight: 0.02 });
      for (let x = X0 + 45; x < X1; x += 90) el("circle", { cx: x, cy: 326, r: 5, fill: "#4A3B2E", opacity: 0.85 }, slab);
      // control joints sawn into the top
      [0.34, 0.67].forEach((f) => {
        const x = X0 + (X1 - X0) * f;
        el("path", { d: `M${x},296 L${x + DX},${296 + DY}`, stroke: "rgba(30,30,30,.55)", "stroke-width": 3 }, slab);
        el("line", { x1: x, x2: x, y1: 296, y2: 310, stroke: "rgba(30,30,30,.6)", "stroke-width": 3 }, slab);
      });
      label(slab, 320, top2[1].lbl, top2[1].depth);
      add(slab, 3.5, 0.45, "drop", 4);
    } else {
      const fines = prism(el("g", { class: "layer" }, xs), 333, 350, "url(#f-dg)", "url(#t-dg)");
      label(fines, 341, top2[0].lbl, top2[0].depth);
      add(fines, 2.5, 0.4, "drop", 3);
      const turf = el("g", { class: "layer" }, xs);
      prism(turf, 318, 333, "#3E4A26", "url(#t-turf)", { topLight: 0 });
      // backing + blades along the front edge
      el("rect", { x: X0, y: 328, width: X1 - X0, height: 5, fill: "#2A2A22" }, turf);
      let d = "";
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let x = X0 + 2; x < X1; x += 3.2) {
        const h = 14 + rnd() * 16;
        d += `M${x.toFixed(1)},330 q${(rnd() * 6 - 3).toFixed(1)},${-h / 2} ${(rnd() * 10 - 5).toFixed(1)},${-h}`;
      }
      el("path", { d, stroke: "#6FA23E", "stroke-width": 2.2, fill: "none", "stroke-linecap": "round" }, turf);
      let d2 = "";
      for (let x = X0 + 1; x < X1; x += 4.1) {
        const h = 10 + rnd() * 14;
        d2 += `M${x.toFixed(1)},331 q${(rnd() * 6 - 3).toFixed(1)},${-h / 2} ${(rnd() * 8 - 4).toFixed(1)},${-h}`;
      }
      el("path", { d: d2, stroke: "#8DBE52", "stroke-width": 1.6, fill: "none", "stroke-linecap": "round" }, turf);
      label(turf, 318, top2[1].lbl, top2[1].depth);
      add(turf, 3.5, 0.45, "drop", 4);
    }
    layoutLabels();
    // keep compactor above lifts
    xs.appendChild(compactor);
    renderBuild(buildP, true);
  }

  function renderBuild(p, force) {
    const step = Math.min(4, Math.floor(p));
    layers.forEach((L) => {
      let t = L.kind === "static" ? 1 : clamp((p - L.start) / L.dur);
      const e = ease(t);
      let ty = 0, op = 1;
      if (L.kind === "drop") { ty = -(1 - e) * 170; op = clamp(t * 1.6); }
      else if (L.kind === "lift") { ty = -e * 150; op = 1 - clamp(t * 1.2); }
      else if (L.kind === "fade") { op = e; }
      L.g.setAttribute("transform", `translate(0 ${ty.toFixed(1)})`);
      L.g.style.opacity = op.toFixed(3);
      L.g.style.visibility = op <= 0.001 ? "hidden" : "visible";
      const hl = L.g.querySelector(".hl");
      if (hl) hl.setAttribute("opacity", L.hl === step && t >= 1 && L.kind !== "lift" ? 1 : 0);
    });
    // compactor: visible while base goes in, rides the newest lift
    if (compactor) {
      const ct = clamp((p - 1.5) / 1.2);
      const vis = p > 1.5 && p < 2.75;
      const liftsDone = clamp(Math.floor((p - 1.45) / 0.36), 0, 2);
      const yTop = [397, 373, 350][liftsDone];
      const x = X0 + 60 + ((ct * 3) % 1) * (X1 - X0 - 120) + DX * 0.45;
      const y = yTop + DY * 0.45 + (RM ? 0 : Math.sin(p * 220) * 1.2);
      compactor.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      compactor.style.opacity = vis ? 1 : 0;
    }
    // text
    if (force || renderBuild.last !== step) {
      renderBuild.last = step;
      $$(".step", $("#buildSteps")).forEach((s, i) => s.classList.toggle("is-on", i === step));
      $("#buildNum").textContent = String(step + 1).padStart(2, "0");
    }
    $$("#buildDots li i").forEach((b, i) => (b.style.width = clamp(p - i) * 100 + "%"));
  }

  function buildSteps() {
    const S = T().steps;
    const list = [...S.common, ...S[buildMat]];
    const depths = [null, S.common[1].depth, T().depthBase[buildMat], S[buildMat][0].depth, S[buildMat][1].depth];
    $("#buildSteps").innerHTML = list.map((s, i) =>
      `<div class="step${i === renderBuild.last ? " is-on" : ""}"><p class="mono" style="color:var(--fg-3);margin:0 0 10px">${T().step} ${i + 1} / 5</p><h3>${s.h}</h3><p>${s.d}</p>${depths[i] ? `<span class="depth mono">${depths[i]}</span>` : ""}</div>`).join("");
    $("#buildDots").innerHTML = list.map(() => "<li><i></i></li>").join("");
  }

  const track = $("#buildTrack");
  function onScrollBuild() {
    const r = track.getBoundingClientRect();
    const total = track.offsetHeight - innerHeight;
    const p = clamp(-r.top / total) * 4.999;
    if (Math.abs(p - buildP) < 0.0005) return;
    buildP = p;
    renderBuild(p);
  }
  let rafB = 0;
  addEventListener("scroll", () => { if (!rafB) rafB = requestAnimationFrame(() => { rafB = 0; onScrollBuild(); }); }, { passive: true });
  const fitXsec = () => xs.setAttribute("viewBox", matchMedia("(max-width: 860px)").matches ? "200 175 760 500" : "0 150 1000 560");
  fitXsec();
  addEventListener("resize", () => { fitXsec(); onScrollBuild(); });
  $$(".build__mat button").forEach((b) => b.addEventListener("click", () => {
    buildMat = b.dataset.mat;
    $$(".build__mat button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    buildSteps(); buildXsec();
  }));

  /* ============================================================ MATERIALS */
  const TILE = { "travertine-french": 640, "travertine-straight": 640, "concrete-broom": 760, "concrete-aggregate": 540, "pavers-herringbone": 600, "pavers-runningbond": 520, turf: 420 };
  const matState = { travertine: "travertine-french", concrete: "concrete-broom", pavers: "pavers-herringbone", turf: "turf" };
  let openMat = 0;
  function renderMats() {
    const rail = $("#matsRail");
    const M = T().mats;
    rail.innerHTML = M.map((m, i) => {
      const opts = m.opts.length > 1 ? `<div class="mat__opts"><div class="seg" role="group" aria-label="${m.optsLabel}"><span class="seg__label mono">${m.optsLabel}</span>${m.opts.map(([k, n]) => `<button type="button" data-tex="${k}" aria-pressed="${matState[m.key] === k}">${n}</button>`).join("")}</div></div>` : "";
      return `<article class="mat${i === openMat ? " is-open" : ""}" data-i="${i}" data-key="${m.key}" tabindex="0" aria-label="${m.name}" style="--ts:${TILE[matState[m.key]]}px">
        <div class="mat__swap"></div>
        <span class="mat__no mono">0${i + 1}</span>
        <span class="mat__spine" aria-hidden="true">${m.name}</span>
        <div class="mat__body">
          <h3 class="mat__name">${m.name}</h3>
          <p class="mat__tag">${m.tag}</p>
          <div class="mat__cols">
            <ul class="mat__facts">${m.facts.map((f) => `<li>${f}</li>`).join("")}</ul>
            <div><p class="mat__best"><b class="mono">${T().best}</b><span>${m.best}</span></p>${opts}${YARD_MATS.has(m.key) ? `<a class="mat__jobs" href="#yards" data-show="${m.key}"><span>${T().seeJobs}</span><svg class="ic" aria-hidden="true"><use href="#i-down"/></svg></a>` : ""}</div>
          </div>
        </div>
      </article>`;
    }).join("");
    $$(".mat__jobs", rail).forEach((a) => a.addEventListener("click", (e) => { e.stopPropagation(); setYardFilter(a.dataset.show); }));
    const panels = $$(".mat", rail);
    const loadTex = () => panels.forEach((p) => (p.style.backgroundImage = `url(${TEX(matState[p.dataset.key])})`));
    if (renderMats.loaded) loadTex(); else onVisible(rail, () => { renderMats.loaded = true; loadTex(); }, "800px");
    const wide = () => matchMedia("(min-width: 861px)").matches;
    panels.forEach((p, i) => {
      const open = () => { if (!wide()) return; openMat = i; panels.forEach((q) => q.classList.toggle("is-open", q === p)); };
      p.addEventListener("mouseenter", open);
      p.addEventListener("focusin", open);
      p.addEventListener("click", open);
      p.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { if (e.target === p) { e.preventDefault(); open(); } } });
      p.addEventListener("pointermove", (e) => {
        const r = p.getBoundingClientRect();
        p.style.setProperty("--mx", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%");
        p.style.setProperty("--my", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%");
      });
      $$(".mat__opts button", p).forEach((b) => b.addEventListener("click", (e) => {
        e.stopPropagation();
        const k = b.dataset.tex;
        if (matState[p.dataset.key] === k) return;
        matState[p.dataset.key] = k;
        $$(".mat__opts button", p).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        const swap = $(".mat__swap", p);
        swap.style.backgroundImage = `url(${TEX(k)})`;
        swap.style.backgroundSize = TILE[k] + "px";
        const img = new Image();
        img.onload = () => {
          swap.classList.add("is-on");
          setTimeout(() => { p.style.backgroundImage = `url(${TEX(k)})`; p.style.setProperty("--ts", TILE[k] + "px"); swap.classList.remove("is-on"); }, RM ? 0 : 520);
        };
        img.src = TEX(k);
      }));
    });
  }

  /* ============================================================ REAL YARDS */
  // Only materials that actually appear in the job photos get a filter / link.
  const YARD_MATS = new Set(["travertine", "pavers", "turf"]);
  let yardFilter = "all";
  function setYardFilter(f) {
    yardFilter = YARD_MATS.has(f) ? f : "all";
    $$(".yards__filter button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === yardFilter)));
    let n = 0;
    $$("#yardsGrid .shot").forEach((s) => {
      const on = yardFilter === "all" || s.dataset.mats.split(" ").includes(yardFilter);
      s.classList.toggle("is-dim", !on);
      s.classList.toggle("is-match", on && yardFilter !== "all");
      if (on) n++;
    });
    $("#yardsCount").textContent = T().photos(n);
  }
  $$(".yards__filter button").forEach((b) => b.addEventListener("click", () => setYardFilter(b.dataset.f)));
  document.addEventListener("langchange", () => { if ($("#yardsCount").textContent) setYardFilter(yardFilter); });

  /* ============================================================ SKETCH YOUR YARD */
  const plan = $("#plan");
  const MATS = ["travertine", "concrete", "pavers", "turf", "none"];
  const VARIANTS = { travertine: ["travertine-french", "travertine-straight"], concrete: ["concrete-broom", "concrete-aggregate"], pavers: ["pavers-herringbone", "pavers-runningbond"], turf: ["turf"], none: ["dg"] };
  const PLAN_SIZE = { "travertine-french": 140, "travertine-straight": 140, "pavers-herringbone": 120, "pavers-runningbond": 90, "concrete-broom": 220, "concrete-aggregate": 110, turf: 70, dg: 110, dirt: 160 };
  const YARDS = {
    front: {
      zones: {
        driveway: { d: "M640,250 H866 V640 H640 Z", at: [753, 430], mat: "pavers", v: 0 },
        walkway: { d: "M440,250 H505 V372 H640 V432 H440 Z", at: [520, 402], mat: "travertine", v: 0 },
        lawn: { d: "M70,330 C70,296 96,286 130,286 H372 C396,286 408,300 408,324 V560 C408,592 392,604 360,604 H118 C88,604 70,590 70,560 Z", at: [238, 445], mat: "turf", v: 0 },
        side: { d: "M874,250 H990 V640 H874 Z", at: [932, 560], mat: "none", v: 0 }
      }
    },
    back: {
      zones: {
        patio: { d: "M110,170 H640 V330 H110 Z", at: [375, 252], mat: "travertine", v: 0 },
        walkway: { d: "M640,226 H968 V284 H640 Z", at: [820, 255], mat: "pavers", v: 1 },
        lawn: { d: "M56,392 C56,370 72,360 96,360 H330 C352,360 366,372 366,394 V660 C366,686 352,698 330,698 H92 C70,698 56,686 56,664 Z", at: [211, 530], mat: "turf", v: 0 },
        pooldeck: { d: "M410,352 H926 V690 H410 Z M480,410 V632 H856 V410 Z", at: [668, 382], mat: "travertine", v: 0, pool: true }
      }
    }
  };
  const planState = { yard: "front", sel: "driveway", pool: true, touched: new Set(["front"]) };

  function planDefs(defs) {
    Object.keys(PLAN_SIZE).forEach((k) => {
      const s = PLAN_SIZE[k];
      const p = el("pattern", { id: "pp-" + k, patternUnits: "userSpaceOnUse", width: s, height: s }, defs);
      el("image", { href: TEX(k), width: s, height: s, preserveAspectRatio: "none" }, p);
    });
    const roof = el("pattern", { id: "pp-roof", patternUnits: "userSpaceOnUse", width: 22, height: 16 }, defs);
    el("rect", { width: 22, height: 16, fill: "#9C6B4E" }, roof);
    el("path", { d: "M0,15.5 H22 M11,0 V8", stroke: "#6E4A35", "stroke-width": 1.4 }, roof);
    el("path", { d: "M0,0 Q5.5,6 11,0 Q16.5,6 22,0", fill: "none", stroke: "#B78462", "stroke-width": 1 }, roof);
    const asph = el("pattern", { id: "pp-asph", patternUnits: "userSpaceOnUse", width: 160, height: 160 }, defs);
    el("rect", { width: 160, height: 160, fill: "#34332F" }, asph);
    el("image", { href: TEX("base"), width: 160, height: 160, opacity: 0.25 }, asph);
    const water = el("linearGradient", { id: "pp-water", x1: 0, y1: 0, x2: 1, y2: 1 }, defs);
    el("stop", { offset: 0, "stop-color": "#4FB7C9" }, water);
    el("stop", { offset: 1, "stop-color": "#1E7FA0" }, water);
    const shade = el("filter", { id: "pp-shadow", x: "-10%", y: "-10%", width: "130%", height: "140%" }, defs);
    el("feDropShadow", { dx: 0, dy: 10, stdDeviation: 9, "flood-color": "#000", "flood-opacity": 0.45 }, shade);
    const plantShade = el("filter", { id: "pp-soft" }, defs);
    el("feDropShadow", { dx: 6, dy: 10, stdDeviation: 5, "flood-color": "#000", "flood-opacity": 0.35 }, plantShade);
  }

  function plant(g, x, y, r, kind) {
    const pg = el("g", { filter: "url(#pp-soft)" }, g);
    if (kind === "tree") { // palo verde canopy
      el("circle", { cx: x, cy: y, r, fill: "#8DA44A", opacity: 0.82 }, pg);
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2;
        el("circle", { cx: x + Math.cos(a) * r * 0.55, cy: y + Math.sin(a) * r * 0.55, r: r * 0.42, fill: "#A3B85A", opacity: 0.55 }, pg);
      }
      el("circle", { cx: x, cy: y, r: 4, fill: "#5B4A2E" }, pg);
    } else { // agave rosette
      let d = "";
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2;
        d += `M${x},${y} L${(x + Math.cos(a - 0.12) * r * 0.4).toFixed(1)},${(y + Math.sin(a - 0.12) * r * 0.4).toFixed(1)} L${(x + Math.cos(a) * r).toFixed(1)},${(y + Math.sin(a) * r).toFixed(1)} L${(x + Math.cos(a + 0.12) * r * 0.4).toFixed(1)},${(y + Math.sin(a + 0.12) * r * 0.4).toFixed(1)} Z`;
      }
      el("path", { d, fill: "#7E9C8A", stroke: "#5F7E6C", "stroke-width": 1 }, pg);
    }
  }

  function fixedLabel(g, x, y, text, anchor = "middle") {
    const t = el("text", { class: "fixed-t", x, y, "text-anchor": anchor }, g);
    t.textContent = text;
  }

  function drawPlan() {
    const L = T().plan;
    const Y = YARDS[planState.yard];
    plan.innerHTML = "";
    el("title", { id: "plan-t" }, plan).textContent = L.yard[planState.yard];
    const defs = el("defs", {}, plan);
    planDefs(defs);
    const base = el("g", {}, plan);
    el("rect", { width: 1000, height: 720, fill: "url(#pp-dg)" }, base);
    if (planState.yard === "front") {
      el("rect", { y: 640, width: 1000, height: 32, fill: "url(#pp-concrete-broom)" }, base);
      el("rect", { y: 672, width: 1000, height: 48, fill: "url(#pp-asph)" }, base);
      el("line", { x1: 0, x2: 1000, y1: 672, y2: 672, stroke: "#C9C2B4", "stroke-width": 3 }, base);
      fixedLabel(base, 120, 702, L.fixed.street, "start");
      fixedLabel(base, 120, 662, L.fixed.sidewalk, "start");
      plant(base, 560, 540, 64, "tree");
      plant(base, 40, 640 - 40, 18, "agave");
      plant(base, 590, 290, 20, "agave");
      plant(base, 410, 640 - 22, 16, "agave");
      fixedLabel(base, 520, 600, L.fixed.beds);
    } else {
      if (planState.pool) {
        el("rect", { x: 480, y: 410, width: 376, height: 222, rx: 6, fill: "url(#pp-water)" }, base);
        let d = "";
        for (let i = 0; i < 14; i++) d += `M${500 + (i * 37) % 340},${430 + (i * 53) % 180} q14,-8 28,0 t28,0`;
        el("path", { d, stroke: "rgba(255,255,255,.45)", "stroke-width": 2, fill: "none" }, base);
        fixedLabel(base, 668, 530, L.fixed.pool);
      }
      plant(base, 400, 690, 18, "agave");
      plant(base, 960, 680, 46, "tree");
      plant(base, 74, 330, 16, "agave");
    }
    // zones
    const zg = el("g", {}, plan);
    Object.entries(Y.zones).forEach(([k, z]) => {
      if (z.pool && !planState.pool) return;
      const g = el("g", { class: "zone" + (planState.sel === k ? " is-sel" : ""), "data-z": k, tabindex: 0, role: "button", "aria-label": L[planState.yard][k] }, zg);
      const variant = VARIANTS[z.mat][z.v] || VARIANTS[z.mat][0];
      el("path", { class: "zone-shape", d: z.d, fill: `url(#pp-${variant})`, "fill-rule": "evenodd" }, g);
      if (z.mat === "none") el("path", { d: z.d, fill: "rgba(0,0,0,.18)", "fill-rule": "evenodd" }, g);
      el("path", { class: "zone-outline", d: z.d, "fill-rule": "evenodd" }, g);
      g.addEventListener("click", () => selectZone(k));
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectZone(k); } });
    });
    // house on top with shadow
    const hg = el("g", { filter: "url(#pp-shadow)" }, plan);
    if (planState.yard === "front") {
      el("rect", { x: 30, y: -20, width: 940, height: 270, fill: "url(#pp-roof)" }, hg);
      el("path", { d: "M30,250 L180,110 H820 L970,250 M180,110 L30,-20 M820,110 L970,-20", stroke: "#6E4A35", "stroke-width": 3, fill: "none" }, hg);
      el("rect", { x: 650, y: 240, width: 206, height: 10, fill: "#E9E2D3" }, hg);
      el("rect", { x: 448, y: 240, width: 50, height: 10, fill: "#4A3424" }, hg);
    } else {
      el("rect", { x: 30, y: -20, width: 940, height: 190, fill: "url(#pp-roof)" }, hg);
      el("path", { d: "M30,170 L160,60 H840 L970,170", stroke: "#6E4A35", "stroke-width": 3, fill: "none" }, hg);
      el("rect", { x: 110, y: 168, width: 530, height: 8, fill: "#3B2E24", opacity: 0.6 }, hg);
    }
    fixedLabel(plan, 500, planState.yard === "front" ? 150 : 110, L.fixed.house);
    if (planState.yard === "back") {
      const w = el("g", {}, plan);
      el("path", { d: "M8,170 V712 H992 V300 M992,212 V170", fill: "none", stroke: "#C8B596", "stroke-width": 16 }, w);
      el("path", { d: "M8,170 V712 H992 V300 M992,212 V170", fill: "none", stroke: "#A8946F", "stroke-width": 2, "stroke-dasharray": "2 30" }, w);
      fixedLabel(plan, 30, 708, L.fixed.wall, "start");
    }
    // pills last so they sit above everything
    Object.entries(Y.zones).forEach(([k, z]) => {
      if (z.pool && !planState.pool) return;
      const pg = el("g", { class: "zone-pill", "pointer-events": "none" }, plan);
      const r = el("rect", { rx: 6, ry: 6 }, pg);
      const t1 = el("text", { x: z.at[0], y: z.at[1] - 2, "text-anchor": "middle" }, pg);
      t1.textContent = L[planState.yard][k];
      const t2 = el("text", { class: "pm", x: z.at[0], y: z.at[1] + 20, "text-anchor": "middle" }, pg);
      t2.textContent = L.mat[z.mat];
      const b = pg.getBBox();
      r.setAttribute("x", b.x - 12); r.setAttribute("y", b.y - 7);
      r.setAttribute("width", b.width + 24); r.setAttribute("height", b.height + 14);
      const left = b.x - 12, right = b.x + b.width + 12;
      const pad = innerWidth <= 860 ? 34 : 6; // phones: keep tags off the plan edge
      const shift = right > 1000 - pad ? 1000 - pad - right : left < pad ? pad - left : 0;
      if (shift) pg.setAttribute("transform", `translate(${shift.toFixed(1)} 0)`);
    });
  }

  function selectZone(k) {
    planState.sel = k;
    $$(".zone", plan).forEach((g) => g.classList.toggle("is-sel", g.dataset.z === k));
    $$(".zone-row").forEach((r) => r.classList.toggle("is-sel", r.dataset.z === k));
    const row = $(`.zone-row[data-z="${k}"]`);
    if (row && matchMedia("(max-width: 860px)").matches) row.scrollIntoView({ block: "nearest", behavior: RM ? "auto" : "smooth" });
  }

  function renderZones() {
    const L = T().plan;
    const Y = YARDS[planState.yard];
    const M = T().mats;
    const optName = (variant) => { for (const m of M) for (const [k, n] of m.opts) if (k === variant) return n; return ""; };
    $("#zones").innerHTML = Object.entries(Y.zones).filter(([, z]) => !z.pool || planState.pool).map(([k, z]) => {
      const variants = VARIANTS[z.mat];
      const pat = variants.length > 1 ? `<div class="seg" style="margin-top:8px">${variants.map((v, i) => `<button type="button" data-v="${i}" aria-pressed="${z.v === i}" style="padding:6px 10px;font-size:.78rem">${optName(v)}</button>`).join("")}</div>` : "";
      return `<div class="zone-row${planState.sel === k ? " is-sel" : ""}" data-z="${k}">
        <button type="button" class="zone-row__top"><span class="zone-row__name">${L[planState.yard][k]}</span><span class="zone-row__val mono">${L.mat[z.mat]}</span></button>
        <div class="swatches" role="group" aria-label="${L[planState.yard][k]}">${MATS.map((m) => `<button type="button" class="sw" data-m="${m}" aria-pressed="${z.mat === m}"><i class="${m === "none" ? "none" : ""}" style="${m === "none" ? "" : `background-image:url(${TEX(VARIANTS[m][0])})`}"></i>${L.mat[m]}</button>`).join("")}</div>
        ${pat}
      </div>`;
    }).join("");
    $$(".zone-row").forEach((row) => {
      const k = row.dataset.z;
      $(".zone-row__top", row).addEventListener("click", () => selectZone(k));
      row.addEventListener("focusin", () => selectZone(k));
      $$(".sw", row).forEach((b) => b.addEventListener("click", () => {
        const z = YARDS[planState.yard].zones[k];
        z.mat = b.dataset.m; z.v = 0;
        planState.touched.add(planState.yard);
        planState.sel = k;
        refreshPlan(k);
      }));
      $$(".seg button[data-v]", row).forEach((b) => b.addEventListener("click", () => {
        YARDS[planState.yard].zones[k].v = +b.dataset.v;
        planState.touched.add(planState.yard);
        refreshPlan(k);
      }));
    });
  }

  function refreshPlan(flashZone) {
    drawPlan(); renderZones(); renderTicket();
    if (flashZone && !RM) {
      const s = $(`.zone[data-z="${flashZone}"] .zone-shape`, plan);
      if (s) s.classList.add("flash");
    }
  }

  function yardLines(y) {
    const L = T().plan, M = T().mats;
    const optName = (variant) => { for (const m of M) if (m.opts.length > 1) for (const [k, n] of m.opts) if (k === variant) return n; return ""; };
    return Object.entries(YARDS[y].zones).filter(([, z]) => !z.pool || planState.pool).map(([k, z]) => {
      const variant = VARIANTS[z.mat][z.v];
      const o = optName(variant);
      return [L[y][k], L.mat[z.mat] + (o ? ` (${o.toLowerCase()})` : "")];
    });
  }

  function renderTicket() {
    const L = T().plan;
    const size = $("#size"), unsure = $("#sizeUnsure").checked;
    size.disabled = unsure;
    size.style.setProperty("--p", ((size.value - size.min) / (size.max - size.min) * 100).toFixed(1) + "%");
    const sizeTxt = unsure ? L.unsure : `~${Number(size.value).toLocaleString()} ${L.sqft}`;
    $("#sizeOut").textContent = unsure ? "?" : `${Number(size.value).toLocaleString()} ${L.sqft}`;
    const city = $("#city").value;
    const cityTxt = city && city !== "__other" ? city : "";
    const name = $("#name").value.trim();
    const yards = ["front", "back"].filter((y) => planState.touched.has(y) || y === planState.yard);
    const pad = (a, b) => (a + " ").padEnd(19, ".") + " " + b;
    let lines = [];
    yards.forEach((y) => {
      lines.push(L.yard[y].toUpperCase());
      yardLines(y).forEach(([a, b]) => lines.push(pad(a, b)));
      lines.push("");
    });
    lines.push(pad(L.lines.size, sizeTxt));
    lines.push(pad(L.lines.city, cityTxt || "—"));
    if (name) lines.push(pad(L.lines.name, name));
    $("#ticket").textContent = lines.join("\n");
    // the text message
    let body = T().sms + (cityTxt || T().smsBlank) + ".\n";
    yards.forEach((y) => {
      body += `\n${L.yard[y]}:\n` + yardLines(y).map(([a, b]) => `- ${a}: ${b}`).join("\n") + "\n";
    });
    body += `\n${L.lines.size}: ${sizeTxt}`;
    if (name) body += `\n- ${name}`;
    $("#sendPlan").href = smsHref(body);
  }

  function initPlanner(cities) {
    const sel = $("#city");
    const fill = () => {
      const L = T().plan;
      const cur = sel.value;
      sel.innerHTML = `<option value="">${L.cityPick}</option>` + cities.map((c) => `<option>${c}</option>`).join("") + `<option value="__other">${L.other}</option>`;
      sel.value = cur;
    };
    fill();
    document.addEventListener("langchange", fill);
    $$(".sketch [data-yard]").forEach((b) => b.addEventListener("click", () => {
      planState.yard = b.dataset.yard;
      planState.touched.add(b.dataset.yard);
      planState.sel = Object.keys(YARDS[planState.yard].zones)[0];
      $$(".sketch [data-yard]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      $("#poolToggle").hidden = planState.yard !== "back";
      refreshPlan();
    }));
    $("#poolChk").addEventListener("change", (e) => {
      planState.pool = e.target.checked;
      if (!planState.pool && planState.sel === "pooldeck") planState.sel = "patio";
      refreshPlan();
    });
    ["input", "change"].forEach((ev) => {
      $("#size").addEventListener(ev, renderTicket);
      $("#sizeUnsure").addEventListener(ev, renderTicket);
      $("#city").addEventListener(ev, renderTicket);
      $("#name").addEventListener(ev, renderTicket);
    });
    $("#ticketNo").textContent = "#GDT-" + String(Math.floor(Math.random() * 9000) + 1000);
    onVisible(plan, () => refreshPlan(), "600px");
  }

  /* ============================================================ VALLEY MAP */
  const BIG = new Set(["Phoenix", "Scottsdale", "Mesa", "Chandler", "Gilbert", "Glendale", "Peoria", "Surprise", "Goodyear", "Buckeye", "Tempe", "Queen Creek"]);
  const QUIET = new Set(["El Mirage", "Sun City", "Tolleson", "Litchfield Park", "Avondale", "Laveen", "Ahwatukee", "Paradise Valley"]);
  const OFF = { // label nudges so names don't collide: [dx, dy, anchor]
    "Phoenix": [0, -22, "middle"], "Glendale": [-14, 8, "end"], "Peoria": [-14, -4, "end"], "Surprise": [-14, -10, "end"],
    "Goodyear": [0, 40, "middle"], "Buckeye": [0, -20, "middle"], "Scottsdale": [14, -6, "start"], "Tempe": [-14, 30, "end"],
    "Mesa": [14, 8, "start"], "Chandler": [-14, 24, "end"], "Gilbert": [14, 22, "start"],
    "Cave Creek": [14, 6, "start"], "Fountain Hills": [14, 6, "start"], "Anthem": [14, 6, "start"],
    "Apache Junction": [0, -18, "middle"], "San Tan Valley": [-14, 24, "end"], "Queen Creek": [-14, 10, "end"]
  };
  function initMap(data) {
    const svg = $("#valley");
    svg.setAttribute("viewBox", `-20 -20 ${data.w + 40} ${data.h + 40}`);
    const defs = el("defs", {}, svg);
    const rg = el("radialGradient", { id: "vmask-g", cx: "50%", cy: "50%", r: "62%" }, defs);
    el("stop", { offset: "60%", "stop-color": "#fff" }, rg);
    el("stop", { offset: "100%", "stop-color": "#fff", "stop-opacity": 0 }, rg);
    const mk = el("mask", { id: "vmask" }, defs);
    el("rect", { x: -20, y: -20, width: data.w + 40, height: data.h + 40, fill: "url(#vmask-g)" }, mk);
    const cg = el("g", { class: "contours", mask: "url(#vmask)" }, svg);
    data.contours.forEach((c) => el("path", { class: "ct " + (c.i % 5 === 0 ? "ct-0" : "ct-m"), d: c.d }, cg));
    el("path", { class: "river", d: data.river }, svg);
    const ph = data.cities.find((c) => c.n === "Phoenix");
    const cities = data.cities.slice().sort((a, b) => Math.hypot(a.x - ph.x, a.y - ph.y) - Math.hypot(b.x - ph.x, b.y - ph.y));
    const nodes = {};
    cities.forEach((c) => {
      const g = el("g", { class: "city" + (BIG.has(c.n) ? " big" : "") + (QUIET.has(c.n) ? " quiet" : ""), "data-c": c.n }, svg);
      el("circle", { class: "ring", cx: c.x, cy: c.y, r: 6 }, g);
      el("circle", { class: "dot", cx: c.x, cy: c.y, r: BIG.has(c.n) ? 7 : 5 }, g);
      const [dx, dy, an] = OFF[c.n] || [12, 6, "start"];
      const t = el("text", { x: c.x + dx, y: c.y + dy, "text-anchor": an }, g);
      t.textContent = c.n;
      nodes[c.n] = g;
    });
    // list (alphabetical) with hover sync
    const list = $("#cityList");
    const names = data.cities.map((c) => c.n).sort();
    list.innerHTML = names.map((n) => `<li data-c="${n}">${n}</li>`).join("");
    const hot = (n, on) => {
      nodes[n] && nodes[n].classList.toggle("is-hot", on);
      const li = $(`li[data-c="${n}"]`, list); li && li.classList.toggle("is-hot", on);
    };
    $$("li", list).forEach((li) => {
      li.addEventListener("mouseenter", () => hot(li.dataset.c, true));
      li.addEventListener("mouseleave", () => hot(li.dataset.c, false));
    });
    Object.entries(nodes).forEach(([n, g]) => {
      g.addEventListener("mouseenter", () => hot(n, true));
      g.addEventListener("mouseleave", () => hot(n, false));
    });
    onVisible(svg, () => {
      drawPaths(cg, $$("path", cg), 0);
      cities.forEach((c, i) => setTimeout(() => {
        nodes[c.n].classList.add("is-lit");
        const li = $(`li[data-c="${c.n}"]`, list); li && li.classList.add("is-lit");
      }, RM ? 0 : 500 + i * 110));
    }, "-15% 0px");
    initPlanner(names);
  }
  fetch("assets/valley.json").then((r) => r.json()).then(initMap).catch(() => initPlanner([]));

  /* ============================================================ reveal */
  $$(".kicker, .h2, .lead, .how li, .plate-wrap, .estimate__phone, .estimate__ctas").forEach((e) => e.setAttribute("data-reveal", ""));
  if ("IntersectionObserver" in window && !RM) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    $$("[data-reveal]").forEach((e) => io.observe(e));
  } else $$("[data-reveal]").forEach((e) => e.classList.add("is-in"));

  /* ============================================================ boot */
  $("#yr").textContent = new Date().getFullYear();
  let saved = null;
  try { saved = localStorage.getItem("gdt-lang"); } catch (e) { /* ignore */ }
  const urlLang = new URLSearchParams(location.search).get("lang");
  const start = urlLang || saved || ((navigator.language || "").toLowerCase().startsWith("es") ? "es" : "en");
  applyLang(start, false);
  buildSteps(); buildXsec(); renderMats(); onScrollNav(); onScrollBuild();
  document.addEventListener("langchange", () => {
    buildSteps(); buildXsec(); renderMats();
    if (plan.childNodes.length > 1) { drawPlan(); renderZones(); renderTicket(); }
  });
})();
