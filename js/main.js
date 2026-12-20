(function () {
  "use strict";

  const B = window.Bezier;
  const WORLD = { w: 16, h: 10 };
  const MIN_POINTS = 2;
  const MAX_POINTS = 12;
  const MAX_K = 30;

  const PRESETS = {
    arch: [[2, 2], [8, 9], [14, 2]],
    s: [[2, 2], [5, 9], [11, 1], [14, 8]],
    wave: [[1, 5], [3.5, 9], [6, 1], [9, 9], [12, 1], [15, 5]],
    loop: [[3, 2], [14, 8], [8, 9.5], [2, 8], [13, 2]],
    line: [[3, 3], [13, 7]],
  };

  const COLORS = {
    grid: "rgba(0, 0, 0, 0.05)",
    axis: "rgba(0, 0, 0, 0.12)",
    curve: "#18181b",
    poly: "#a1a1aa",
    elev: "#2563eb",
    cast: "#16a34a",
    text: "#18181b",
  };

  const $ = (id) => document.getElementById(id);
  const canvas = $("stage");
  const ctx = canvas.getContext("2d");
  const ui = {
    preset: $("preset"),
    addPoint: $("addPoint"),
    removePoint: $("removePoint"),
    clearElevation: $("clearElevation"),
    k: $("k"), kOut: $("kOut"),
    stepUp: $("stepUp"), stepDown: $("stepDown"),
    showHistory: $("showHistory"),
    showCast: $("showCast"),
    t: $("t"), tOut: $("tOut"), animate: $("animate"),
    showPoly: $("showPoly"), showElev: $("showElev"), showCurve: $("showCurve"),
    showLabels: $("showLabels"), showGrid: $("showGrid"), savePng: $("savePng"),
    degP: $("degP"), degQ: $("degQ"), dev: $("dev"),
    tableP: $("tableP"), tableQ: $("tableQ"), captionQ: $("captionQ"),
  };

  const state = {
    points: toPoints(PRESETS.s),
    k: 0,
    t: 0.5,
    drag: -1,
    hover: -1,
    animating: false,
    animDir: 1,
    steps: [],
  };

  let view = { scale: 1, ox: 0, oy: 0, cssW: 0, cssH: 0 };

  function toPoints(arr) {
    return arr.map(([x, y]) => ({ x, y }));
  }

  function fitView() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pad = 36;
    const scale = Math.min((rect.width - 2 * pad) / WORLD.w, (rect.height - 2 * pad) / WORLD.h);
    view = {
      scale,
      ox: (rect.width - WORLD.w * scale) / 2,
      oy: (rect.height - WORLD.h * scale) / 2,
      cssW: rect.width,
      cssH: rect.height,
    };
  }

  const toScreen = (p) => ({ x: view.ox + p.x * view.scale, y: view.oy + (WORLD.h - p.y) * view.scale });
  const toWorld = (sx, sy) => ({ x: (sx - view.ox) / view.scale, y: WORLD.h - (sy - view.oy) / view.scale });
  const clampWorld = (p) => ({
    x: Math.min(WORLD.w, Math.max(0, p.x)),
    y: Math.min(WORLD.h, Math.max(0, p.y)),
  });

  function recompute() {
    state.steps = B.elevateSteps(state.points, state.k);
  }

  const current = () => state.steps[state.steps.length - 1];

  function draw() {
    ctx.clearRect(0, 0, view.cssW, view.cssH);
    if (ui.showGrid.checked) drawGrid();

    const P = state.points;
    const Q = current();

    if (ui.showElev.checked && state.k > 0) {
      if (ui.showHistory.checked) {
        for (let s = 1; s < state.steps.length - 1; s++) {
          const alpha = 0.12 + 0.35 * (s / state.steps.length);
          drawPolyline(state.steps[s], { color: COLORS.elev, width: 1, alpha });
        }
      }
      drawPolyline(Q, { color: COLORS.elev, width: 1.6 });
      drawPoints(Q, { color: COLORS.elev, r: 4, label: state.k <= 10 ? "b" : null, sup: state.k, labelSide: 1 });
    }

    if (ui.showPoly.checked) {
      drawPolyline(P, { color: COLORS.poly, width: 1.6, dash: [6, 5] });
    }

    if (ui.showCurve.checked) {
      drawPolyline(B.sampleCurve(P, Math.max(120, P.length * 40)), { color: COLORS.curve, width: 3 });
    }

    if (ui.showCast.checked) drawCasteljau(P);

    if (ui.showPoly.checked) {
      drawPoints(P, { color: "#3f3f46", r: 7, label: "b", labelSide: -1, interactive: true });
    }
  }

  function drawGrid() {
    ctx.save();
    ctx.lineWidth = 1;
    for (let x = 0; x <= WORLD.w; x++) {
      const a = toScreen({ x, y: 0 });
      const b = toScreen({ x, y: WORLD.h });
      ctx.strokeStyle = x % 4 === 0 ? COLORS.axis : COLORS.grid;
      line(a, b);
    }
    for (let y = 0; y <= WORLD.h; y++) {
      const a = toScreen({ x: 0, y });
      const b = toScreen({ x: WORLD.w, y });
      ctx.strokeStyle = y % 5 === 0 ? COLORS.axis : COLORS.grid;
      line(a, b);
    }
    ctx.restore();
  }

  function line(a, b) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  function drawPolyline(pts, { color, width = 1, dash = [], alpha = 1 }) {
    if (pts.length < 2) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.setLineDash(dash);
    ctx.beginPath();
    pts.forEach((p, i) => {
      const s = toScreen(p);
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();
    ctx.restore();
  }

  function drawPoints(pts, { color, r, label, sup = 0, labelSide, interactive = false }) {
    ctx.save();
    ctx.font = "12px Inter, system-ui, sans-serif";
    ctx.textBaseline = "middle";
    pts.forEach((p, i) => {
      const s = toScreen(p);
      const active = interactive && (i === state.drag || i === state.hover);
      if (active) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.08)";
        ctx.beginPath();
        ctx.arc(s.x, s.y, r + 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = interactive ? "#ffffff" : color;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, active ? r + 2 : r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (label && ui.showLabels.checked) {
        ctx.fillStyle = color;
        const dx = labelSide > 0 ? r + 5 : -(r + 5);
        ctx.textAlign = labelSide > 0 ? "left" : "right";
        ctx.fillText(`${label}${toSub(i)}${sup ? toSup(sup) : ""}`, s.x + dx, s.y + (labelSide > 0 ? 10 : -10));
      }
    });
    ctx.restore();
  }

  function drawCasteljau(pts) {
    const { point, levels } = B.deCasteljau(pts, state.t);
    ctx.save();
    for (let r = 1; r < levels.length - 1; r++) {
      const a = 0.35 + 0.6 * (r / levels.length);
      drawPolyline(levels[r], { color: COLORS.cast, width: 1.2, alpha: a });
      levels[r].forEach((p) => {
        const s = toScreen(p);
        ctx.globalAlpha = a;
        ctx.fillStyle = COLORS.cast;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.globalAlpha = 1;
    const s = toScreen(point);
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = COLORS.cast;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.text;
    ctx.font = "12px Inter, system-ui, sans-serif";
    ctx.fillText(`bⁿ(${state.t.toFixed(2)})`, s.x + 10, s.y - 10);
    ctx.restore();
  }

  const SUB = "₀₁₂₃₄₅₆₇₈₉";
  const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  const toSub = (n) => String(n).replace(/\d/g, (d) => SUB[d]);
  const htmlSup = (n) => `<sup>(${n})</sup>`;
  const toSup = (n) => "⁽" + String(n).replace(/\d/g, (d) => SUP[d]) + "⁾";

  function gcd(a, b) {
    return b ? gcd(b, a % b) : a;
  }
  function frac(a, b) {
    if (a === 0) return "0";
    if (a === b) return "1";
    const g = gcd(a, b);
    return `${a / g}/${b / g}`;
  }
  const fmt = (v) => v.toFixed(3);

  function updateReadout() {
    const P = state.points;
    const Q = current();
    const n = P.length - 1;

    ui.kOut.textContent = state.k;
    ui.k.value = state.k;
    ui.tOut.textContent = state.t.toFixed(2);
    ui.t.value = state.t;
    ui.degP.textContent = n;
    ui.degQ.textContent = Q.length - 1;
    ui.dev.textContent = state.k === 0 ? "–" : B.maxDeviation(P, Q, 100).toExponential(1);

    ui.tableP.innerHTML = P.map((p, i) => `<tr><td>b<sub>${i}</sub></td><td>${fmt(p.x)}</td><td>${fmt(p.y)}</td></tr>`).join("");

    const R = state.steps[state.steps.length - 2];
    const prevSup = state.k === 1 ? "" : htmlSup(state.k - 1);
    ui.captionQ.innerHTML =
      state.k === 0
        ? "Нови контролни точки (натисни „Увеличи степента“)"
        : state.k === 1
          ? `Нови контролни точки b<sub>i</sub>${htmlSup(1)} (степен ${Q.length - 1})`
          : `Нови контролни точки b<sub>i</sub>${htmlSup(state.k)} (степен ${Q.length - 1}), получени от P${htmlSup(state.k - 1)}`;
    if (state.k === 0) {
      ui.tableQ.innerHTML = "";
      return;
    }
    const m = R.length;
    ui.tableQ.innerHTML = Q.map((q, i) => {
      let src;
      if (i === 0) src = `b<sub>0</sub>${prevSup}`;
      else if (i === Q.length - 1) src = `b<sub>${R.length - 1}</sub>${prevSup}`;
      else src = `${frac(i, m)}·b<sub>${i - 1}</sub>${prevSup} + ${frac(m - i, m)}·b<sub>${i}</sub>${prevSup}`;
      return `<tr><td>b<sub>${i}</sub>${htmlSup(state.k)}</td><td>${fmt(q.x)}</td><td>${fmt(q.y)}</td><td>${src}</td></tr>`;
    }).join("");
  }

  function updateButtons() {
    ui.stepUp.disabled = state.k >= MAX_K;
    ui.stepDown.disabled = state.k <= 0;
    ui.clearElevation.disabled = state.k === 0;
    ui.addPoint.disabled = state.points.length >= MAX_POINTS;
    ui.removePoint.disabled = state.points.length <= MIN_POINTS;
    ui.animate.textContent = state.animating ? "❚❚ Спри анимацията" : "▶ Анимирай t";
  }

  function refresh() {
    recompute();
    draw();
    updateReadout();
    updateButtons();
  }

  function setK(k) {
    state.k = Math.max(0, Math.min(MAX_K, k));
    refresh();
  }

  function addPoint() {
    if (state.points.length >= MAX_POINTS) return;
    state.points = B.elevate(state.points);
    refresh();
  }

  function removePoint() {
    if (state.points.length <= MIN_POINTS) return;
    state.points.pop();
    state.hover = -1;
    ui.preset.value = "";
    refresh();
  }

  function eventPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function pick(sx, sy, pointerType) {
    if (!ui.showPoly.checked) return -1;
    const radius = pointerType === "touch" ? 24 : 14;
    let best = -1;
    let bestD = radius * radius;
    state.points.forEach((p, i) => {
      const s = toScreen(p);
      const d = (s.x - sx) ** 2 + (s.y - sy) ** 2;
      if (d <= bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  }

  canvas.addEventListener("pointerdown", (e) => {
    const { x, y } = eventPos(e);
    const i = pick(x, y, e.pointerType);
    if (i < 0 || e.button !== 0) return;
    state.drag = i;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("is-drag");
    ui.preset.value = "";
    draw();
  });

  canvas.addEventListener("pointermove", (e) => {
    const { x, y } = eventPos(e);
    if (state.drag >= 0) {
      state.points[state.drag] = clampWorld(toWorld(x, y));
      refresh();
      return;
    }
    const h = pick(x, y, e.pointerType);
    if (h !== state.hover) {
      state.hover = h;
      canvas.classList.toggle("is-over", h >= 0);
      draw();
    }
  });

  function endDrag(e) {
    if (state.drag < 0) return;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    state.drag = -1;
    canvas.classList.remove("is-drag");
    draw();
  }
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("pointerleave", () => {
    if (state.drag < 0 && state.hover >= 0) {
      state.hover = -1;
      draw();
    }
  });

  ui.preset.addEventListener("change", () => {
    const p = PRESETS[ui.preset.value];
    if (!p) return;
    state.points = toPoints(p);
    refresh();
  });
  ui.addPoint.addEventListener("click", addPoint);
  ui.removePoint.addEventListener("click", removePoint);
  ui.clearElevation.addEventListener("click", () => setK(0));
  ui.k.addEventListener("input", () => setK(Number(ui.k.value)));
  ui.stepUp.addEventListener("click", () => setK(state.k + 1));
  ui.stepDown.addEventListener("click", () => setK(state.k - 1));
  ui.t.addEventListener("input", () => {
    state.t = Number(ui.t.value);
    if (!ui.showCast.checked) ui.showCast.checked = true;
    ui.tOut.textContent = state.t.toFixed(2);
    draw();
  });
  ui.animate.addEventListener("click", toggleAnimation);
  ui.savePng.addEventListener("click", savePng);

  ["showHistory", "showCast", "showPoly", "showElev", "showCurve", "showLabels", "showGrid"].forEach((id) =>
    ui[id].addEventListener("change", () => {
      if (id === "showPoly" && !ui.showPoly.checked) state.hover = state.drag = -1;
      if (id === "showCast" && !ui.showCast.checked && state.animating) toggleAnimation();
      draw();
    })
  );

  let lastTime = 0;
  function toggleAnimation() {
    state.animating = !state.animating;
    if (state.animating) {
      ui.showCast.checked = true;
      lastTime = performance.now();
      requestAnimationFrame(tick);
    }
    updateButtons();
  }
  function tick(now) {
    if (!state.animating) return;
    const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
    lastTime = now;
    state.t = Math.min(1, Math.max(0, state.t + state.animDir * dt * 0.25));
    if (state.t === 1 || state.t === 0) state.animDir *= -1;
    ui.t.value = state.t;
    ui.tOut.textContent = state.t.toFixed(2);
    draw();
    requestAnimationFrame(tick);
  }

  function savePng() {
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    const o = out.getContext("2d");
    o.fillStyle = "#ffffff";
    o.fillRect(0, 0, out.width, out.height);
    o.drawImage(canvas, 0, 0);
    const a = document.createElement("a");
    a.download = `degree-elevation-n${state.points.length - 1}-r${state.k}.png`;
    a.href = out.toDataURL("image/png");
    a.click();
  }

  const VIEWS = ["lab", "theory", "help"];
  function currentView() {
    const v = location.hash.slice(1);
    return VIEWS.includes(v) ? v : "lab";
  }
  function showView() {
    const v = currentView();
    document.querySelectorAll("[data-view-panel]").forEach((el) => {
      el.hidden = el.dataset.viewPanel !== v;
    });
    document.querySelectorAll(".tab").forEach((a) => {
      if (a.dataset.view === v) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    if (v === "lab") {
      fitView();
      draw();
    } else if (state.animating) {
      toggleAnimation();
    }
  }
  window.addEventListener("hashchange", showView);

  new ResizeObserver(() => {
    if (currentView() !== "lab") return;
    fitView();
    draw();
  }).observe(canvas);

  ui.preset.value = "s";
  showView();
  refresh();

  window.addEventListener("load", () => {
    if (typeof window.renderMathInElement === "function") {
      window.renderMathInElement(document.body, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "\\(", right: "\\)", display: false },
        ],
        throwOnError: false,
      });
    }
  });
})();
