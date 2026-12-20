(function () {
  "use strict";

  const lerp = (a, b, t) => ({
    x: (1 - t) * a.x + t * b.x,
    y: (1 - t) * a.y + t * b.y,
  });

  function deCasteljau(points, t) {
    const levels = [points.map((p) => ({ x: p.x, y: p.y }))];
    for (let r = 1; r < points.length; r++) {
      const prev = levels[r - 1];
      const next = [];
      for (let i = 0; i < prev.length - 1; i++) next.push(lerp(prev[i], prev[i + 1], t));
      levels.push(next);
    }
    return { point: levels[levels.length - 1][0], levels };
  }

  function elevate(points) {
    const n = points.length - 1;
    if (n < 1) return points.map((p) => ({ x: p.x, y: p.y }));
    const q = [{ x: points[0].x, y: points[0].y }];
    for (let i = 1; i <= n; i++) {
      const a = i / (n + 1);
      q.push({
        x: a * points[i - 1].x + (1 - a) * points[i].x,
        y: a * points[i - 1].y + (1 - a) * points[i].y,
      });
    }
    q.push({ x: points[n].x, y: points[n].y });
    return q;
  }

  function elevateSteps(points, k) {
    const out = [points];
    for (let s = 0; s < k; s++) out.push(elevate(out[out.length - 1]));
    return out;
  }

  function sampleCurve(points, segments) {
    const out = [];
    for (let j = 0; j <= segments; j++) out.push(deCasteljau(points, j / segments).point);
    return out;
  }

  function maxDeviation(a, b, samples = 200) {
    let worst = 0;
    for (let j = 0; j <= samples; j++) {
      const t = j / samples;
      const p = deCasteljau(a, t).point;
      const q = deCasteljau(b, t).point;
      worst = Math.max(worst, Math.hypot(p.x - q.x, p.y - q.y));
    }
    return worst;
  }

  const api = {
    lerp,
    deCasteljau,
    elevate,
    elevateSteps,
    sampleCurve,
    maxDeviation,
  };

  window.Bezier = api;
})();
