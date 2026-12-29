// Lesson P6: valve transients. Derive why a pipe kicks when a valve moves: the forces on a shut valve, why the news of an
// opening runs both ways, the pressure step from momentum, F = mdot*c on each straight for L/c, what a slower opening does,
// how far the pipe swings, and what changes on closing; then work the film's gas line and a published water line by hand.
(function () {
  const { TAU, ease } = Lab;
  const r = String.raw;
  const F = (v, d = 2) => { const x = +(+v).toFixed(d); return (Object.is(x, -0) || Math.abs(x) < 1e-12 ? 0 : x).toString(); };

  // ---- truth: the film's line (an invented example, not a real plant)
  const LINE = (() => { const D = 0.3032, A = Math.PI * D * D / 4, g = 1.3, M = 0.019, T = 310, R = 8.314462, c = Math.sqrt(g * R * T / M), m = 80, P1 = 60e5, P2 = 15e5, L = 12, x0 = 7;
    const dP = m * c / A, rho = (P2 + dP) * M / (R * T); return { D, A, c, m, P1, P2, L, x0, dP, rho, v: m / (rho * A), F: m * c, fn: 12, z: 0.04 }; })();
  const cms = LINE.c / 1000;                                   // m per ms
  const WATER = (() => { const D = 0.3048, A = Math.PI * D * D / 4, rho = 1000, a = 1463, v = 1.524, L = 73.15; return { D, A, rho, a, v, L, dP: rho * a * v, m: rho * A * v }; })();

  // force on a straight whose near end is x0 from the valve, for a flow that ramps up linearly over T (ms); 1 = mdot*c
  const ramp01 = (t, T) => (t <= 0 ? 0 : T <= 0 ? 1 : Math.min(1, t / T));
  const kick = (t, T, L, x0 = 0, c = cms) => ramp01(t - x0 / c, T) - ramp01(t - (x0 + L) / c, T);
  // step response of a mass on a spring (static deflection = 1), f in Hz, t in ms
  function stepResp(t, f, z) { if (t <= 0) return 0; const w = TAU * f / 1000, wd = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + z * w / wd * Math.sin(wd * t)); }
  const swing = (t, td, f, z) => stepResp(t, f, z) - stepResp(t - td, f, z);

  // ---- drawing helpers
  function frame(g, P, xt, yt, o = {}) {
    const ctx = g.ctx, c = g.col, yb = P.t + P.h;
    ctx.strokeStyle = c.line; ctx.lineWidth = 1; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(P.l, yb); ctx.lineTo(P.l + P.w, yb); ctx.moveTo(P.l, P.t); ctx.lineTo(P.l, yb); ctx.stroke();
    if (P.y0 < 0 && P.y1 > 0) { ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(P.l, P.Y(0)); ctx.lineTo(P.l + P.w, P.Y(0)); ctx.stroke(); ctx.setLineDash([]); }
    xt.forEach(([x, s]) => g.text(s, P.X(x), yb + 13, { size: 11 }));
    yt.forEach(([y, s]) => g.text(s, P.l - 6, P.Y(y), { size: 11, align: 'right' }));
    if (o.ylab) g.text(o.ylab, P.l + 4, P.t - 9, { size: 11, align: 'left' });
  }
  function arrow(g, x, y, dx, dy, color, w = 5) {              // from (x, y) by (dx, dy) in px
    const L = Math.hypot(dx, dy); if (L < 3) return; const ctx = g.ctx, ux = dx / L, uy = dy / L, h = Math.min(L * 0.6, w * 2.4), hw = w * 1.35;
    ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = w; ctx.lineCap = 'butt'; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx - ux * h, y + dy - uy * h); ctx.stroke();
    const bx = x + dx - ux * h, by = y + dy - uy * h; ctx.beginPath(); ctx.moveTo(x + dx, y + dy); ctx.lineTo(bx - uy * hw, by + ux * hw); ctx.lineTo(bx + uy * hw, by - ux * hw); ctx.fill();
  }
  function route(g, pts, s0, s1, o = {}) {                     // a pipe along pts (px); the part between path lengths s0..s1 has heard
    const ctx = g.ctx, c = g.col, w = o.w || 16, seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), tot = seg.reduce((a, b) => a + b, 0);
    const path = () => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); };
    ctx.lineJoin = 'round'; ctx.lineCap = 'butt'; ctx.setLineDash([]);
    path(); ctx.strokeStyle = c.muted; ctx.lineWidth = w + 4; ctx.stroke();
    path(); ctx.strokeStyle = c.bg; ctx.lineWidth = w; ctx.stroke();
    path(); ctx.globalAlpha = 0.35; ctx.strokeStyle = c.blue; ctx.lineWidth = w; ctx.stroke(); ctx.globalAlpha = 1;
    if (s1 > s0) { ctx.setLineDash([0, Math.max(0, s0), Math.min(tot, s1) - Math.max(0, s0), tot * 2]); path(); ctx.strokeStyle = o.hot || c.orange; ctx.lineWidth = w; ctx.stroke(); ctx.setLineDash([]); }
    return { seg, tot };
  }
  const valveMark = (g, x, y, open, s = 13) => { const ctx = g.ctx; ctx.fillStyle = g.col.bg; ctx.strokeStyle = g.col.ink; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill(); ctx.stroke(); ctx.lineWidth = 4; ctx.beginPath(); if (open) { ctx.moveTo(x - s * 0.7, y); ctx.lineTo(x + s * 0.7, y); } else { ctx.moveTo(x, y - s * 0.7); ctx.lineTo(x, y + s * 0.7); } ctx.stroke(); };

  // one straight between two elbows, with the front somewhere along it
  function bridge(g, box, ms, o = {}) {
    const [l, t, w, h] = [box[0] * g.w, box[1] * g.h, box[2] * g.w, box[3] * g.h], c = g.col, sh = o.shift || 0;
    const xa = l + w * 0.17 + sh, xb = l + w * 0.83 + sh, y = t + h * 0.42, yb = t + h, rise = yb - y;
    const x = cms * ms - LINE.x0, k = Math.max(0, Math.min(1, x / LINE.L)), near = x > 0, far = x > LINE.L;
    const heard = x <= -4 ? 0 : x < 0 ? rise * (1 + x / 4) : x <= LINE.L ? rise + k * (xb - xa) : rise + (xb - xa) + Math.min(1, (x - LINE.L) / 4) * rise;
    route(g, [[xa, yb], [xa, y], [xb, y], [xb, yb]], 0, heard, { w: Math.max(11, Math.min(20, g.h * 0.045)) });
    const S = w * 0.13 / 141.9, pn = (near ? 141.9 : 108.3), pf = (far ? 141.9 : 108.3);
    if (o.loads !== false) {
      arrow(g, xa - 16, y, -pn * S, 0, near ? c.orange : c.muted); arrow(g, xb + 16, y, pf * S, 0, far ? c.orange : c.muted);
      g.text(`${F(pn, 0)} kN`, xa - 16 - pn * S / 2, y - 16, { size: 12, color: near ? c.orange : c.ink, weight: 600 }); g.text(`${F(pf, 0)} kN`, xb + 16 + pf * S / 2, y - 16, { size: 12, color: far ? c.orange : c.ink, weight: 600 });
    }
    if (near && !far) { const xm = (xa + xb) / 2; arrow(g, xm + 46, y - h * 0.24, -92, 0, c.bad, 8); g.text('34 kN left over', xm, y - h * 0.24 - 17, { size: 13, color: c.bad, weight: 600 }); }
    return { near, far, x };
  }

  // a tube seen from the side, x in metres from the valve; gas parcels start to move when the front reaches them
  const PART = (() => { let a = 5; const u = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; const o = []; for (let x = -9; x < 0; x += 0.055) o.push([x, u() * 2 - 1]); for (let x = 0.05; x < 7.4; x += 0.17) o.push([x, u() * 2 - 1]); return o; })();
  function tube(g, box, ms, mode, api) {                       // mode +1: opening, -1: closing (gas was flowing right)
    const [l, t, w, h] = [box[0] * g.w, box[1] * g.h, box[2] * g.w, box[3] * g.h], c = g.col, ctx = g.ctx, X = (x) => l + w * (x + 6) / 12, y0 = t + h / 2, u = 0.12 * cms * 1.6;
    ctx.save(); ctx.beginPath(); ctx.rect(l, t, w, h); ctx.clip();
    PART.forEach(([a, q]) => {
      let x, hot;
      if (mode > 0) { const d = Math.max(0, ms - Math.abs(a) / cms); x = a + u * d; hot = d > 0; } else { const b = a < 0 ? a - 0.6 : a - 0.6, tm = b < 0 ? -b / (cms + u) : b / Math.max(cms - u, 0.01); x = b + u * Math.min(ms, tm); hot = ms < tm; }
      ctx.fillStyle = hot ? c.orange : c.blue; ctx.globalAlpha = 0.95; ctx.beginPath(); ctx.arc(X(x), y0 + q * h * 0.36, 2.6, 0, TAU); ctx.fill();
    });
    ctx.restore(); ctx.globalAlpha = 1; ctx.strokeStyle = c.muted; ctx.lineWidth = 2.5; [t, t + h].forEach((y) => { ctx.beginPath(); ctx.moveTo(l, y); ctx.lineTo(l + w, y); ctx.stroke(); });
    ctx.fillStyle = c.ink; const open = mode > 0 ? ms > 0 : ms <= 0; ctx.globalAlpha = open ? 0.35 : 1; ctx.fillRect(X(0) - 3, open ? t - h * 0.9 : t, 6, h); ctx.globalAlpha = 1;
    const f = cms * ms; if (f > 0 && f < 6) [-f, f].forEach((x) => { ctx.strokeStyle = c.ink; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(X(x), t - 7); ctx.lineTo(X(x), t + h + 7); ctx.stroke(); });
    return { X, f };
  }
  function stairs(g, box, f, up, dn, o = {}) {                 // pressure along the pipe: up/dn in bar relative to each side's starting pressure
    const c = g.col, P = g.plot({ box, x: [-6, 6], y: o.y || [0, 72] }), hi = o.hi ?? 60, lo = o.lo ?? 15;
    frame(g, P, [[-6, '6 m'], [-3, '3'], [0, 'valve'], [3, '3'], [6, '6 m']], o.yt || [[15, '15'], [60, '60 bar']], { ylab: 'pressure along the pipe' });
    const ff = Math.max(0, Math.min(6, f)), xs = [-6, -ff, -ff, 0, 0, ff, ff, 6], ys = [hi, hi, hi + up, hi + up, lo + dn, lo + dn, lo, lo], ctx = g.ctx;
    ctx.strokeStyle = c.orange; ctx.lineWidth = 3; ctx.lineJoin = 'miter'; ctx.beginPath(); xs.forEach((x, i) => (i ? ctx.lineTo(P.X(x), P.Y(ys[i])) : ctx.moveTo(P.X(x), P.Y(ys[i])))); ctx.stroke();
    return P;
  }

  // the film's whole line: far straight, riser, valve straight, riser, far straight
  function wholeLine(g, ms, sign, api) {
    const c = g.col, w = g.w, h = g.h, yt = h * 0.34, yb = h * 0.72, xs = [0.03, 0.34, 0.66, 0.97].map((k) => k * w), pts = [[xs[0], yt], [xs[1], yt], [xs[1], yb], [xs[2], yb], [xs[2], yt], [xs[3], yt]];
    const seg = [xs[1] - xs[0], yb - yt, xs[2] - xs[1], yb - yt, xs[3] - xs[2]], mid = seg[0] + seg[1] + seg[2] / 2, d = cms * ms;
    const px = (m) => (m <= 3 ? m / 3 * seg[2] / 2 : m <= 7 ? seg[2] / 2 + (m - 3) / 4 * seg[1] : seg[2] / 2 + seg[1] + Math.min(1, (m - 7) / 12) * seg[0]);
    if (sign > 0) route(g, pts, mid - px(d), mid + px(d), { w: 15 });
    else { route(g, pts, 0, 1e5, { w: 15 }); const dd = px(d); if (dd > 1) { const ctx = g.ctx, tot = seg.reduce((a, b) => a + b, 0); ctx.setLineDash([0, mid - dd, 2 * dd, tot * 2]); ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.strokeStyle = c.bg; ctx.lineWidth = 15; ctx.stroke(); ctx.strokeStyle = c.blue; ctx.globalAlpha = 0.4; ctx.stroke(); ctx.globalAlpha = 1; ctx.setLineDash([]); } }
    valveMark(g, (xs[1] + xs[2]) / 2, yb, sign > 0 ? ms > 0 : ms <= 0);
    const on = (a, b) => d > a && d < b, dir = -sign, A = 74, col = c.bad, live = [];
    if (on(0, 3)) { arrow(g, (xs[1] + xs[2]) / 2 - dir * A * 0.7, yb + 34, dir * A * 1.4, 0, col, 9); live.push('valve straight 67 kN'); }
    if (on(3, 7)) { arrow(g, xs[1] - 30, (yt + yb) / 2 - dir * 26, 0, dir * 52, col, 8); arrow(g, xs[2] + 30, (yt + yb) / 2 + dir * 26, 0, -dir * 52, col, 8); live.push('both risers 34 kN'); }
    if (on(7, 19)) { [(xs[0] + xs[1]) / 2, (xs[2] + xs[3]) / 2].forEach((x) => arrow(g, x - dir * A / 2, yt - 32, dir * A, 0, col, 8)); live.push('both long straights 34 kN'); }
    arrow(g, w * 0.44, h * 0.13, w * 0.12, 0, c.orange, 5); g.text('gas flows', w * 0.42, h * 0.13, { size: 12, align: 'right', color: c.ink });
    api.legend([[sign > 0 ? 'has heard: moving' : 'still flowing', c.orange], [sign > 0 ? 'still at rest' : 'has heard: stopped', c.blue], ['force on the pipe', c.bad]]);
    api.verdict(d <= 0 ? '0 ms' : d < 19 ? `${F(ms, 1)} ms: ${live[0] || ''}` : `${F(ms, 1)} ms: everyone has heard, balanced again`, d > 0 && d < 19 ? 'bad' : 'good');
  }

  // ---- the working
  const WORK = [];
  WORK.push([
    ['>By the end of this lesson we will have answered:'],
    ['>A valve opens and the pipe jumps, but nothing outside touched it. What pushed?'],
    ['>Why does it push against the flow, on both sides of the valve?'],
    ['>How big is the push, how long does it last, and what makes it small?'],
    ['>How far does the pipe swing, and what changes when the valve closes?'],
    ['>Then we solve two lines with every operation shown, and you try one yourself.'],
  ]);
  WORK.push([
    ['>Pressure pushes on an area. For a pipe of inside diameter \\(D\\):'],
    [r`F=PA,\qquad A=\frac{\pi D^2}{4}`, '', 'A'],
    ['>Newton’s second law, in the form he wrote it: force is momentum gained per second.'],
    [r`F=\frac{\Delta(mv)}{\Delta t}`, '', 'B'],
    ['>A disturbance in a gas travels at the speed of sound (\\(T\\) in kelvin, \\(M\\) the molar mass):'],
    [r`c=\sqrt{\frac{\gamma RT}{M}}`, '', 'C'],
    ['>A mass on a spring swings at its own frequency \\(f_n\\) (Lesson P1). A pipe on its supports is one:'],
    [r`x(t)=\frac{F_0}{k}\,(1-\cos\omega t),\qquad \omega=2\pi f_n`, '← a push F₀ that arrives suddenly and stays', 'D'],
  ]);
  WORK.push([
    ['>The film’s line: \\(D=0.3032\\) m, 60 bar on the left of a shut valve and 15 bar on the right. By (A):'],
    [r`A=\frac{\pi\times0.3032^2}{4}=0.0722\ \text m^2`, '', 1],
    [r`P_1A=60\times10^5\times0.0722=433\ \text{kN}`],
    [r`P_2A=15\times10^5\times0.0722=108\ \text{kN}`, '', 2],
    ['>What is left over lands on the ball, and from there on the valve body:'],
    [r`(P_1-P_2)A=433-108=325\ \text{kN}`, '← the weight of 33 tonnes', 3],
    ['>The gas also pushes on the elbows, away from the valve, so the pipe wall is in tension: it pulls the valve left with 433 and right with 108. Add up every force on the valve, right positive:'],
    [r`-433+325+108=0`, '', 4, 'box'],
    ['>The pipe wall closes the loop, so the supports are asked for no net push. (Cut the wall with a bellows and that 433 kN has nowhere to go but an anchor.)'],
    ['>“Net” matters. If the pipe is free to stretch, the supports carry only the weight. If stiff stops hold it at both ends, each one takes a share as the pressure stretches the pipe: equal and opposite, so still zero in total.'],
  ]);
  WORK.push([
    ['>The valve opens. Gas on the right is squeezed by its neighbour, starts to move right, and squeezes the next layer. Pressure rises. The edge of the moving region runs right, at \\(c\\).'],
    ['>Gas on the left loses the wall it was leaning on, moves right into the gap, and leaves a gap for the layer behind it. Pressure drops. The edge runs left, also at \\(c\\).'],
    ['>Two different directions, then:'],
    [r`\text{gas: always right, at } v\qquad\quad \text{news: both ways, at } c`, '', 5, 'box'],
    ['>With (C), for the film’s gas (\\(\\gamma=1.3\\), \\(M=0.019\\) kg/mol, 310 K):'],
    [r`c=\sqrt{\frac{1.3\times8.314\times310}{0.019}}=420\ \text{m/s}`, '', 6],
    ['>A place \\(x\\) metres away hears after \\(x/c\\). An elbow 3 m from the valve hears after 7 ms.'],
  ]);
  WORK.push([
    ['>Watch the front for a short time \\(\\Delta t\\). It covers \\(c\\,\\Delta t\\) of pipe, so the mass that has just started to move is'],
    [r`\Delta m=\rho A\,c\,\Delta t`, '', 7],
    ['>It went from rest to \\(v\\). By (B), the force that did it is'],
    [r`F=\frac{\Delta m\,v}{\Delta t}=\rho A\,c\,v`, '← Δt cancels', 8],
    ['>That force can only come from the pressure step \\(\\Delta P\\) across the front, acting on \\(A\\):'],
    [r`\Delta P\,A=\rho A c v\quad\Rightarrow\quad \Delta P=\rho\,c\,v`, '← Joukowsky, 1898', 9, 'box'],
    ['>But \\(\\rho Av\\) is just the mass flow \\(\\dot m\\), in kilograms per second. So the same thing reads'],
    [r`F=\Delta P\,A=\dot m\,c`, '', 10, 'box'],
    ['>(We took \\(\\rho\\) as one number and \\(v\\) small next to \\(c\\). “Further reading” below shows how far off that is.)'],
  ]);
  WORK.push([
    ['>Now a straight of length \\(L\\) between two elbows. The gas pushes each elbow outward with \\(PA\\). Before the news arrives the two pushes are equal and cancel.'],
    ['>The news passes the near elbow first. Its pressure goes up by \\(\\Delta P\\); the far elbow still has the old pressure:'],
    [r`F=(P+\Delta P)A-PA=\Delta P\,A=\dot m c`, '', 11],
    ['>It points toward the near elbow: against the flow. (B) says the same: the gas gains momentum to the right, so something pushes it right, and the pipe gets the equal push left.'],
    ['>Once the far elbow has heard, both have \\(P+\\Delta P\\) and the pushes cancel again. So the push lasts exactly as long as the news takes to cross:'],
    [r`t_d=\frac{L}{c}`, '', 12, 'box'],
  ]);
  WORK.push([
    ['>(10) has no \\(L\\) in it. (12) has no \\(\\dot m\\) in it. So:'],
    [r`\text{flow}\to\text{size }(\dot m c),\qquad \text{length}\to\text{time }(L/c)`, '', 13, 'box'],
    ['>A longer straight is not pushed harder. It is pushed for longer, and step 10 will show why that still matters.'],
  ]);
  WORK.push([
    ['>Upstream, the news runs left and the pressure behind it is lower by \\(\\Delta P\\). On a straight there, the elbow nearer the valve is the right one, and it loses \\(\\Delta P\\,A\\):'],
    [r`P_1A-(P_1-\Delta P)A=\Delta P\,A=\dot m c`, '← to the left again', 14],
    ['>Same size, same direction as downstream: against the flow. No surprise, by (B): on both sides, gas is being pushed right.'],
    ['>The valve’s own straight holds two fronts, one running each way, so two lots of gas are being woken at once:'],
    [r`F_{\text{valve}}=2\,\dot m c`, '← until the news reaches its elbows', 15],
    ['>That is why supports are checked upstream as well as downstream of a fast valve.'],
  ]);
  WORK.push([
    ['>Let the flow grow evenly from 0 to \\(\\dot m\\) over a time \\(T\\). The straight feels the difference between what its two elbows have heard, and they hear \\(L/c\\) apart:'],
    [r`F=c\,\big[\dot m_{\text{near}}-\dot m_{\text{far}}\big]`, '', 16],
    ['>While the flow is still growing, it changes by \\(\\dot m/T\\) every second, so in \\(L/c\\) seconds it changes by \\(\\dot m L/(cT)\\):'],
    [r`F=c\cdot\frac{\dot m}{T}\cdot\frac Lc=\frac{\dot m L}{T}\qquad\Big(T\ge\frac Lc\Big)`, '← c cancels', 17, 'box'],
    [r`F=\dot m c\qquad\Big(T\le\frac Lc\Big)`, '← the full kick: the valve beat the news', 18],
    ['>“Fast” is not a number of seconds. It is a comparison with \\(L/c\\). The film’s straight (12 m) and a one-second opening:'],
    [r`F=\frac{80\times12}{1}=960\ \text N\approx1\ \text{kN}`, '', 19],
    ['>Over a whole second the news has time to reach the ends of the line and come back, and those reflections can about double it. A step-by-step wave calculation for the film’s line peaks at 2 kN, which is the number the film shows.'],
  ]);
  WORK.push([
    ['>A push \\(F_0\\) that arrives suddenly and lasts \\(t_d\\) is a step up, then an equal step down \\(t_d\\) later. After both, by (D):'],
    [r`x=\frac{F_0}{k}\big[\cos\omega(t-t_d)-\cos\omega t\big]`, '', 20],
    ['>The rule \\(\\cos a-\\cos b=2\\sin\\frac{a+b}{2}\\sin\\frac{b-a}{2}\\) turns that into one sine:'],
    [r`x=\frac{F_0}{k}\cdot2\sin\frac{\omega t_d}{2}\cdot\sin\omega\Big(t-\frac{t_d}{2}\Big)`, '', 21],
    ['>With \\(\\omega=2\\pi f_n\\), its size compared with the same push held still, \\(F_0/k\\):'],
    [r`\text{DLF}=2\sin(\pi f_nt_d)\qquad\Big(f_nt_d\le\tfrac12\Big)`, '← dynamic load factor', 22, 'box'],
    ['>If the push lasts half a swing or longer, the pipe reaches the top of its first swing while still being pushed: \\(1-\\cos\\pi=2\\). So'],
    [r`\text{DLF}\le2`, '← for one push that arrives once', 23, 'box'],
    ['>(No damping here. Damping trims it a little.)'],
  ]);
  WORK.push([
    ['>Slam the valve shut and moving gas has to stop. Left of the valve it piles up: \\(+\\Delta P\\). Right of it, it pulls away: \\(-\\Delta P\\). Every sign in (11) and (14) flips:'],
    [r`F=\dot m c,\ \text{now with the flow}`, '', 24, 'box'],
    ['>So a support has to hold both ways. The size and time rules are the same, with the closing time in place of \\(T\\) in (17).'],
    ['>In a liquid, (9) is water hammer. Water is 70 times denser than this gas and its news runs over three times faster, so even a slow flow makes a big step:'],
    [r`v=1.5\ \text{m/s}:\quad \Delta P=1000\times1463\times1.524=22.3\ \text{bar}`, '', 25],
    ['>In a gas, a closing that is slow next to \\(L/c\\) just squeezes it. A fast one does not: a published steam line whose stop valve shuts in 0.1 s puts about 95 kN on a 12 m straight (Lang and Walters, 2022).'],
  ]);
  WORK.push([
    ['>\\(D=0.3032\\) m, 60 to 15 bar, \\(\\dot m=80\\) kg/s, \\(c=420\\) m/s. The straight: \\(L=12\\) m, starting 7 m from the valve, \\(f_n=12\\) Hz.'],
    ['>When does it start, and how long does it last? By (12):'],
    [r`\frac{7}{420}=16.7\ \text{ms},\qquad t_d=\frac{12}{420}=28.6\ \text{ms}`, '', 26],
    ['>How big? By (10):'],
    [r`F=80\times420=33{,}600\ \text N=33.6\ \text{kN}`, '', 27, 'box'],
    ['>Check it with the pressures. The step is \\(\\Delta P=33{,}600/0.0722=4.65\\) bar, so the near elbow goes from 15 to 19.65 bar:'],
    [r`(19.65-15)\times10^5\times0.0722=33.6\ \text{kN}`, '← same answer', 28],
    ['>How far does it swing? By (22):'],
    [r`f_nt_d=12\times0.0286=0.343,\qquad \text{DLF}=2\sin(\pi\times0.343)=1.76`, '', 29],
    [r`F_{\text{design}}=1.76\times33.6=59\ \text{kN}`, '← 1.66 with 4 % damping, the film’s 1.7', 30, 'box'],
    ['>And the gas itself? It moves at about 76 m/s, so it needs 40 ms to reach a bend 3 m away, and pushes with \\(\\dot m v=80\\times76=6\\) kN: later, and five times softer than the news.'],
  ]);
  WORK.push([
    ['>An example published by Lang and Walters (ASME PVP2022-84740), so we can check ourselves: water, \\(D=0.3048\\) m, \\(v=1.524\\) m/s, wave speed 1463 m/s, a straight of \\(L=73.15\\) m, and a valve that closes at once. By (9):'],
    [r`\Delta P=1000\times1463\times1.524=2.23\ \text{MPa}`, '', 31],
    [r`A=\frac{\pi\times0.3048^2}{4}=0.07297\ \text m^2`, '', 32],
    [r`F=\Delta P\,A=2.23\times10^6\times0.07297=163\ \text{kN}`, '← the paper: 162.6 kN', 33, 'box'],
    [r`t_d=\frac{73.15}{1463}=0.050\ \text s`, '← the paper: 0.05 s', 34, 'box'],
    ['>Now close it over half a second instead. \\(L/c=0.05\\) s is much shorter, so (17) applies, with \\(\\dot m=\\rho Av=111\\) kg/s:'],
    [r`F=\frac{111.2\times73.15}{0.5}=16.3\ \text{kN}`, '← ten times less, before reflections', 35],
  ]);
  const newEx = (s) => { const pick = (a) => a[Math.floor(Math.random() * a.length)]; s.ex = { m: pick([20, 30, 45, 60, 90]), c: pick([350, 380, 400, 420, 450]), L: pick([6, 9, 14, 18]), fn: pick([5, 6, 8, 10]), T: pick([0.2, 0.4, 0.5, 0.8]) }; s.showSol = false; };
  const exN = (s) => { const e = s.ex, F0 = e.m * e.c / 1000, td = e.L / e.c * 1000, q = e.fn * td / 1000; return { F0, td, q, dlf: q >= 0.5 ? 2 : 2 * Math.sin(Math.PI * q), slow: e.m * e.L / e.T / 1000 }; };
  WORK.push((s) => {
    if (!s.ex) newEx(s); const e = s.ex, E = exN(s);
    if (!s.showSol) return [['>Work it out on paper first: (10), then (12), then (22), then (17). Press “Show working” to check line by line.']];
    return [
      [String.raw`F=\dot mc=${e.m}\times${e.c}=${F(E.F0, 1)}\ \text{kN}`, '(10)'],
      [String.raw`t_d=\frac Lc=\frac{${e.L}}{${e.c}}=${F(E.td, 1)}\ \text{ms}`, '(12)'],
      E.q >= 0.5 ? [String.raw`f_nt_d=${F(E.q, 2)}\ge\tfrac12\ \Rightarrow\ \text{DLF}=2`, '(23)'] : [String.raw`\text{DLF}=2\sin(\pi\times${e.fn}\times${F(E.td / 1000, 4)})=${F(E.dlf, 2)}`, '(22)'],
      [String.raw`F_{\text{slow}}=\frac{\dot mL}{T}=\frac{${e.m}\times${e.L}}{${e.T}}=${F(E.slow, 2)}\ \text{kN}`, '(17), since T is longer than L/c', '', 'box'],
    ];
  });
  WORK.push([
    ['>Shut: every push cancels in the pipe wall.'],
    [r`F=\dot mc=\Delta P\,A,\qquad t_d=\frac Lc`, '', '', 'box'],
    [r`F_{\text{slow}}=\frac{\dot mL}{T},\qquad \text{DLF}=2\sin(\pi f_nt_d)\le2`, '', '', 'box'],
    ['>Opening pushes the pipe against the flow; closing pushes it with the flow; both sides of the valve feel it.'],
  ]);

  const barTick = [[0, '0'], [20, '20'], [40, '40'], [60, '60 ms']];
  Lab.lesson({
    work: WORK, heads: true, next: '../../explainers/valve-transients/',
    state: { p2: 15, tn: 6, dt: 6, ms: 28, L: 12, T: 200, Ls: 12, fn: 12, td: 28.6, way: 'open', fl: 'gas' },
    steps: [
      { part: 'The puzzle', title: 'What pushed?',
        text: `<p>A valve opens somewhere to the left. Milliseconds later this straight of pipe jumps to the left, against the flow. Nothing outside touched it, and the gas from the valve has not arrived yet.</p><p>So what pushed?</p>
               <p class="hint">The working builds up below the board. Click any heading there to fold it away.</p>`,
        draw(g, s, t, api) { const ms = Math.min(150, (t % 7) * 22), sh = -swing(ms - LINE.x0 / cms, LINE.L / cms, 12, 0.04) * g.w * 0.02; const b = bridge(g, [0.04, 0.2, 0.92, 0.62], ms, { shift: sh, loads: false });
          api.legend([['has heard that the valve opened', g.col.orange], ['has not', g.col.blue]]); api.verdict(`${F(ms, 0)} ms (slowed down, movement exaggerated)`, b.near && !b.far ? 'bad' : ''); } },
      { part: 'What we already know', title: 'The tools',
        text: `<p>Four facts, lettered (A) to (D): pressure pushes on area, force is momentum gained per second, sound has a speed, and a pipe on its supports is a mass on a spring.</p><p>On the board: (D), a push that arrives suddenly and stays. The mass overshoots to twice where it finally rests.</p>`,
        draw(g, s, t, api) { const c = g.col, P = g.plot({ box: [0.1, 0.12, 0.84, 0.68], x: [0, 400], y: [0, 2.2] }); frame(g, P, [[0, '0'], [100, '100'], [200, '200'], [300, '300'], [400, '400 ms']], [[0, '0'], [1, '1'], [2, '2']], { ylab: 'movement ÷ (F₀/k)' });
          P.curve(() => 1, { color: c.muted, width: 1.6, dash: [5, 5] }); P.curve((x) => stepResp(x, 8, 0.04), { color: c.orange, width: 2.6, to: 400 * ease(t / 2) + 0.1, glow: true });
          api.legend([['a mass on a spring, pushed suddenly', c.orange], ['where the same push would hold it still', c.muted]]); api.verdict('peak 1.9× with 4 % damping, 2× with none', 'good'); } },
      { part: 'Derivation', title: 'Shut: where does the push go?',
        text: `<p>Two pressures lean on one ball. The bigger one wins by \\((P_1-P_2)A\\) (3). The stretched pipe wall holds the rest, and the sum on the valve is exactly zero (4).</p><p>Change the pressure on the right. The ball’s share changes. The sum doesn’t.</p>`,
        controls: [{ type: 'range', key: 'p2', label: 'Pressure on the right', min: 0, max: 60, step: 5, fmt: (v) => `${v} bar` }],
        draw(g, s, t, api) { const c = g.col, A = LINE.A, f1 = 60e5 * A / 1e3, f2 = s.p2 * 1e5 * A / 1e3, y = g.h * 0.46, k = ease(t / 0.8), S = g.w * 0.3 / 433, H = Math.min(46, g.h * 0.13), ctx = g.ctx, cx = g.w / 2;
          ctx.globalAlpha = 0.4; ctx.fillStyle = c.blue; ctx.fillRect(g.w * 0.05, y - H, cx - g.w * 0.05, 2 * H); ctx.globalAlpha = 0.08 + 0.32 * s.p2 / 60; ctx.fillRect(cx, y - H, g.w * 0.95 - cx, 2 * H); ctx.globalAlpha = 1;
          ctx.strokeStyle = c.good; ctx.lineWidth = 6; [-1, 1].forEach((q) => { ctx.beginPath(); ctx.moveTo(g.w * 0.05, y + q * (H + 3)); ctx.lineTo(g.w * 0.95, y + q * (H + 3)); ctx.stroke(); }); valveMark(g, cx, y, false, H * 0.92);
          arrow(g, cx - (f1 - f2) * S / 2, y, (f1 - f2) * S * k, 0, c.bad, 10);
          [-1, 1].forEach((q) => { arrow(g, cx - H - 6, y + q * (H + 24), -f1 * S * k, 0, c.good, 7); arrow(g, cx + H + 6, y + q * (H + 24), f2 * S * k, 0, c.good, 7); });
          g.text('60 bar', g.w * 0.12, y, { size: 14, color: c.ink, weight: 600 }); g.text(`${s.p2} bar`, g.w * 0.88, y, { size: 14, color: c.ink, weight: 600 });
          g.text(`wall pulls ${F(f1, 0)} kN`, g.w * 0.22, y - H - 46, { size: 12, color: c.good, weight: 600 }); g.text(`wall pulls ${F(f2, 0)} kN`, g.w * 0.76, y - H - 46, { size: 12, color: c.good, weight: 600 });
          api.legend([['left over, on the ball', c.bad], ['tension in the pipe wall', c.good]]); api.verdict(`−${F(f1, 0)} + ${F(f1 - f2, 0)} + ${F(f2, 0)} = 0 kN`, 'good'); } },
      { part: 'Derivation', title: 'Why the news runs both ways',
        text: `<p>Every parcel of gas moves right. But on the left, each layer leaves room for the one behind it, so the <i>start</i> of the motion travels left, like the “go” in a queue of cars at a green light.</p><p>Drag the time. Orange gas has heard and is moving. Blue gas has not.</p>`,
        controls: [{ type: 'range', key: 'tn', label: 'Time after opening', min: 0, max: 14, step: 0.2, fmt: (v) => `${F(v, 1)} ms` }],
        draw(g, s, t, api) { const c = g.col, T = tube(g, [0.09, 0.16, 0.86, 0.2], s.tn, 1); stairs(g, [0.09, 0.54, 0.86, 0.32], T.f, -4.65, 4.65); arrow(g, T.X(-0.9), g.h * 0.44, T.X(0.9) - T.X(-0.9), 0, c.orange, 5);
          api.legend([['gas that has heard: moving right', c.orange], ['gas still at rest', c.blue], ['the front', c.ink]]); api.verdict(`${F(s.tn, 1)} ms × 420 m/s = ${F(T.f, 1)} m, both ways`, 'good'); } },
      { part: 'Derivation', title: 'The size of the step',
        text: `<p>In \\(\\Delta t\\) the front wakes \\(\\rho Ac\\,\\Delta t\\) of gas and gives it speed \\(v\\) (7). Force is momentum gained per second, so the step is \\(\\Delta P=\\rho cv\\) (9), and the force is simply \\(\\dot mc\\) (10).</p><p>Pick a longer \\(\\Delta t\\): more gas, more momentum, but the force stays put.</p>`,
        controls: [{ type: 'range', key: 'dt', label: 'Δt', min: 1, max: 12, step: 0.5, fmt: (v) => `${F(v, 1)} ms` }],
        draw(g, s, t, api) { const c = g.col, l = g.w * 0.07, w = g.w * 0.86, y = g.h * 0.34, H = g.h * 0.12, X = (m) => l + w * m / 6, f = cms * s.dt * ease(t / 0.8), ctx = g.ctx, mass = LINE.rho * LINE.A * cms * s.dt;
          ctx.fillStyle = c.blue; ctx.globalAlpha = 0.25; ctx.fillRect(l, y - H, w, 2 * H); ctx.fillStyle = c.orange; ctx.globalAlpha = 0.55; ctx.fillRect(l, y - H, X(f) - l, 2 * H); ctx.globalAlpha = 1; ctx.strokeStyle = c.muted; ctx.lineWidth = 2.5; [-1, 1].forEach((q) => { ctx.beginPath(); ctx.moveTo(l, y + q * H); ctx.lineTo(l + w, y + q * H); ctx.stroke(); });
          ctx.strokeStyle = c.ink; ctx.beginPath(); ctx.moveTo(X(f), y - H - 8); ctx.lineTo(X(f), y + H + 8); ctx.stroke(); if (X(f) - l > 60) arrow(g, l + (X(f) - l) / 2 - 24, y, 48, 0, c.ink, 5);
          g.text(`c·Δt = ${F(cms * s.dt, 2)} m`, l + (X(f) - l) / 2, y + H + 22, { size: 13, color: c.ink, weight: 600 });
          const row = [['mass woken, ρAcΔt', `${F(mass, 2)} kg`], ['momentum, × 76 m/s', `${F(mass * LINE.v, 0)} kg·m/s`], ['force, ÷ Δt', `${F(mass * LINE.v / s.dt, 1)} kN`]]; row.forEach(([a, b], i) => { const yy = g.h * (0.66 + 0.1 * i); g.text(a, g.w * 0.5 - 12, yy, { size: 13, align: 'right', color: c.muted }); g.text(b, g.w * 0.5 + 12, yy, { size: 14, align: 'left', color: i === 2 ? c.bad : c.ink, weight: 600 }); });
          api.legend([['gas woken in Δt', c.orange], ['gas still at rest', c.blue]]); api.verdict(`ṁ·c = 80 × 420 = ${F(LINE.F / 1000, 1)} kN, whatever Δt is`, 'good'); } },
      { part: 'Derivation', title: 'The push on a straight',
        text: `<p>One elbow has heard and the other hasn’t. For that long, two pushes that used to cancel don’t, and \\(\\Delta P\\,A\\) is left over (11). When the far elbow hears, it is over (12).</p><p>Drag the time and watch the two elbows.</p>`,
        controls: [{ type: 'range', key: 'ms', label: 'Time after opening', min: 0, max: 60, step: 0.5, fmt: (v) => `${F(v, 1)} ms` }],
        draw(g, s, t, api) { const c = g.col, b = bridge(g, [0.03, 0.05, 0.94, 0.44], s.ms), P = g.plot({ box: [0.1, 0.64, 0.84, 0.24], x: [0, 60], y: [0, 42] }); frame(g, P, barTick, [[0, '0'], [33.6, '34 kN']], { ylab: 'force left over on this straight' });
          P.curve((x) => LINE.F / 1000 * kick(x, 0, LINE.L, LINE.x0), { color: c.bad, width: 2.6, n: 1400 }); P.vline(s.ms, { color: c.ink }); api.legend([['pressure up: has heard', c.orange], ['old pressure', c.muted], ['left over', c.bad]]);
          api.verdict(!b.near ? 'neither elbow has heard: 108 − 108 = 0' : b.far ? 'both have heard: 142 − 142 = 0' : 'one has heard: 142 − 108 = 34 kN, to the left', b.near && !b.far ? 'bad' : 'good'); } },
      { part: 'Derivation', title: 'Size and time are separate',
        text: `<p>The flow sets how hard the straight is pushed. Its length sets how long (13).</p><p>Change the length. The height of the pulse does not move.</p>`,
        controls: [{ type: 'range', key: 'L', label: 'Length of the straight', min: 3, max: 40, step: 1, fmt: (v) => `${v} m` }],
        draw(g, s, t, api) { const c = g.col, P = g.plot({ box: [0.1, 0.14, 0.84, 0.64], x: [0, 140], y: [0, 44] }), td = s.L / cms, f = (x) => LINE.F / 1000 * kick(x, 0, s.L, LINE.x0); frame(g, P, [[0, '0'], [50, '50'], [100, '100'], [140, '140 ms']], [[0, '0'], [33.6, '34 kN']], { ylab: 'force on the straight' });
          P.area(f, { pos: c.bad, alpha: 0.22, n: 1200 }); P.curve(f, { color: c.bad, width: 2.8, n: 1600, to: 140 * ease(t / 0.9) + 0.1 }); g.text(`L/c = ${F(td, 1)} ms`, P.X(LINE.x0 / cms + td / 2), P.Y(37.5), { size: 13, color: c.ink, weight: 600 });
          api.legend([['force on the straight', c.bad]]); api.verdict(`${s.L} m ÷ 420 m/s = ${F(td, 1)} ms; size still ${F(LINE.F / 1000, 1)} kN`, 'good'); } },
      { part: 'Derivation', title: 'Both sides, against the flow',
        text: `<p>The news runs outward and kicks one straight after another. Upstream the pressure drops, downstream it rises, and both leave the pipe pushed the same way: against the flow (14).</p><p>The valve’s own straight feels two fronts at once, so it gets double (15).</p>`,
        controls: [{ type: 'button', label: 'Play again', action: (s, api) => api.restart() }],
        draw(g, s, t, api) { wholeLine(g, Math.max(0, (t - 0.6) * 7) % 75, 1, api); } },
      { part: 'Derivation', title: 'Open it slowly',
        text: `<p>The two elbows hear the same story \\(L/c\\) apart. If the valve takes much longer than that, both hear almost the same thing at any moment, and only \\(\\dot mL/T\\) is left (17).</p><p>Change the opening time. Below \\(L/c\\), going faster makes no difference: you already have the full kick (18).</p>`,
        controls: [{ type: 'range', key: 'T', label: 'Opening time', min: 0, max: 1000, step: 10, fmt: (v) => (v ? `${v} ms` : 'instant') }, { type: 'range', key: 'Ls', label: 'Length of the straight', min: 3, max: 40, step: 1, fmt: (v) => `${v} m` }],
        draw(g, s, t, api) { const c = g.col, td = s.Ls / cms, X1 = Math.max(120, (s.T + td + 20) * 1.1), P = g.plot({ box: [0.1, 0.14, 0.84, 0.64], x: [0, X1], y: [0, 44] }), f = (x) => LINE.F / 1000 * kick(x, s.T, s.Ls, LINE.x0), pk = LINE.F / 1000 * (s.T <= td ? 1 : td / s.T);
          frame(g, P, [[0, '0'], [X1 / 2, F(X1 / 2, 0)], [X1, `${F(X1, 0)} ms`]], [[0, '0'], [33.6, '34 kN']], { ylab: 'force on the straight' }); P.curve((x) => LINE.F / 1000 * kick(x, 0, s.Ls, LINE.x0), { color: c.muted, width: 1.4, dash: [4, 4], n: 1600 }); P.area(f, { pos: c.bad, alpha: 0.25, n: 1400 }); P.curve(f, { color: c.bad, width: 2.8, n: 1600 });
          api.legend([['this opening time', c.bad], ['an instant opening', c.muted]]); api.verdict(s.T <= td ? `T ≤ L/c = ${F(td, 0)} ms: the full ${F(pk, 1)} kN` : `peak ṁL/T = ${F(pk, 1)} kN (L/c = ${F(td, 0)} ms), before reflections`, pk > 20 ? 'bad' : 'good'); } },
      { part: 'Derivation', title: 'How far does it swing?',
        text: `<p>The pipe is a mass on a spring, so a short push sets it swinging, and it can go further than the same push would hold it (22). How much further depends on how the push compares with the pipe’s own rhythm.</p><p>Try a very short push, then one longer than half a swing.</p>`,
        controls: [{ type: 'range', key: 'fn', label: 'Natural frequency', min: 2, max: 40, step: 1, fmt: (v) => `${v} Hz` }, { type: 'range', key: 'td', label: 'The push lasts', min: 2, max: 100, step: 0.2, fmt: (v) => `${F(v, 1)} ms` }],
        draw(g, s, t, api) { const c = g.col, q = s.fn * s.td / 1000, dlf = q >= 0.5 ? 2 : 2 * Math.sin(Math.PI * q), X1 = Math.max(150, 2500 / s.fn), P = g.plot({ box: [0.1, 0.12, 0.84, 0.68], x: [0, X1], y: [-2.2, 2.2] }); frame(g, P, [[0, '0'], [X1 / 2, F(X1 / 2, 0)], [X1, `${F(X1, 0)} ms`]], [[-2, '−2'], [-1, '−1'], [0, '0'], [1, '1'], [2, '2']], { ylab: 'movement ÷ (F₀/k), no damping' });
          P.area((x) => (x < s.td ? 1 : 0), { pos: c.bad, alpha: 0.25, n: 1500 }); P.curve((x) => swing(x, s.td, s.fn, 0), { color: c.ink, width: 2.6, n: 1500, to: X1 * ease(t / 1.4) + 0.1, glow: true }); [dlf, -dlf].forEach((v) => P.curve(() => v, { color: c.muted, width: 1.2, dash: [4, 4], alpha: 0.7 }));
          api.legend([['the push', c.bad], ['the pipe', c.ink]]); api.verdict(`fₙ·t_d = ${F(q, 2)}: swings to ${F(dlf, 2)}× the push held still`, dlf > 1.5 ? 'bad' : 'good'); } },
      { part: 'Derivation', title: 'Close it, and every sign flips',
        text: `<p>Moving gas has to stop. It piles up on the left and pulls away on the right, so the pressures swap roles and the pipe is kicked the other way: with the flow (24).</p><p>Switch to water to see the same formula with a much heavier fluid.</p>`,
        controls: [{ type: 'choice', key: 'fl', options: [['gas', 'The film’s gas'], ['water', 'Water, 1.5 m/s']], onPick: (s, api) => api.restart() }, { type: 'button', label: 'Play again', action: (s, api) => api.restart() }],
        draw(g, s, t, api) { const c = g.col, ms = Math.min(14, Math.max(0, (t - 1) * 2.6)), T = tube(g, [0.09, 0.16, 0.86, 0.2], ms, -1), k = s.fl === 'gas'; if (k) stairs(g, [0.09, 0.54, 0.86, 0.32], T.f, 4.65, -4.65, { hi: 55.35, lo: 19.65 }); else stairs(g, [0.09, 0.54, 0.86, 0.32], T.f, 22.3, -22.3, { hi: 40, lo: 38, y: [0, 72], yt: [[0, '0'], [40, '40'], [62, '62 bar']] });
          if (ms > 0) { arrow(g, g.w * 0.4, g.h * 0.44, g.w * 0.16, 0, c.bad, 8); g.text('push on the pipe', g.w * 0.59, g.h * 0.44, { size: 12, align: 'left', color: c.bad, weight: 600 }); }
          api.legend([['still flowing', c.orange], ['stopped', c.blue]]); api.verdict(k ? 'ΔP = 4.65 bar each side: ṁc = 34 kN on each straight' : 'ΔP = ρcv = 22.3 bar: water hammer (distances drawn for gas)', 'bad'); } },
      { part: 'Worked example 1', title: 'The gas line from the film',
        text: `<p>Eighty kilograms a second through a 12-inch line. The 12 m straight starts 7 m from the valve and swings at 12 Hz on its supports.</p><p>Find when the kick arrives, how long it lasts, how big it is, and what the supports should be ready for.</p>`,
        draw(g, s, t, api) { const c = g.col, P = g.plot({ box: [0.1, 0.12, 0.84, 0.68], x: [0, 220], y: [-55, 65] }), x0 = LINE.x0 / cms, td = LINE.L / cms; frame(g, P, [[0, '0'], [50, '50'], [100, '100'], [150, '150'], [220, '220 ms']], [[-34, '−34'], [0, '0'], [33.6, '34'], [59, '59 kN']], { ylab: 'force, and what the supports feel (kN)' });
          P.area((x) => 33.6 * kick(x, 0, 12, 7), { pos: c.bad, alpha: 0.28, n: 1600 }); P.curve((x) => 33.6 * swing(x - x0, td, 12, 0.04), { color: c.ink, width: 2.6, n: 1500, to: 220 * ease(t / 2) + 0.1, glow: true });
          api.legend([['the push from the gas', c.bad], ['what the supports carry (4 % damping)', c.ink]]); api.verdict('33.6 kN for 28.6 ms; swings to 1.66×, about 56 kN (59 with no damping)', 'good'); } },
      { part: 'Worked example 2', title: 'A water line, checked against a paper',
        text: `<p>The numbers come from a published ASME example, so there is an answer to compare with. Find the pressure step, the force and how long it lasts.</p><p>Then close the valve in half a second and see what is left.</p>`,
        draw(g, s, t, api) { const c = g.col, W = WATER, cw = W.a / 1000, F0 = W.dP * W.A / 1000, P = g.plot({ box: [0.1, 0.12, 0.84, 0.68], x: [0, 620], y: [0, 190] }); frame(g, P, [[0, '0'], [200, '200'], [400, '400'], [600, '600 ms']], [[0, '0'], [16.3, '16'], [163, '163 kN']], { ylab: 'force on the 73 m straight' });
          P.area((x) => F0 * kick(x, 0, W.L, 0, cw), { pos: c.bad, alpha: 0.28, n: 1600 }); P.curve((x) => F0 * kick(x, 0, W.L, 0, cw), { color: c.bad, width: 2.4, n: 2000 }); if (t > 0.9) P.curve((x) => F0 * kick(x, 500, W.L, 0, cw), { color: c.good, width: 2.8, n: 1200, to: 620 * ease((t - 0.9) / 1.2) + 0.1 });
          api.legend([['closed at once', c.bad], ['closed over 0.5 s', c.good]]); api.verdict(`${F(F0, 0)} kN for ${F(W.L / cw, 0)} ms (paper: 162.6 kN, 50 ms); slowly: ${F(W.m * W.L / 0.5 / 1000, 1)} kN`, 'good'); } },
      { part: 'Your turn', title: 'Try it with a calculator', tryLabel: 'Your answers',
        text: (s) => { if (!s.ex) newEx(s); const e = s.ex; return `<div class="problem"><p>A gas line passes ${e.m} kg/s once its valve is open. Sound travels at ${e.c} m/s. One straight is ${e.L} m long and swings at ${e.fn} Hz.</p><p>The valve opens at once: find the force on the straight, how long it lasts and the dynamic load factor (no damping). Then find the force if the flow builds evenly over ${e.T} s instead (no reflections).</p></div>`; },
        controls: [
          { type: 'answer', label: 'Force \\(F\\)', unit: 'kN', value: (s) => exN(s).F0, rel: 0.02 }, { type: 'answer', label: 'It lasts \\(t_d\\)', unit: 'ms', value: (s) => exN(s).td, rel: 0.02 },
          { type: 'answer', label: 'Dynamic load factor', unit: '', value: (s) => exN(s).dlf, rel: 0.03 }, { type: 'answer', label: 'Force, slow opening', unit: 'kN', value: (s) => exN(s).slow, rel: 0.03 },
          { type: 'check' }, { type: 'button', label: 'Show working', action: (s, api) => { s.showSol = true; api.rewrite(); } }, { type: 'button', label: 'New numbers', action: (s, api) => { newEx(s); api.refresh(); api.rewrite(); } } ],
        draw(g, s, t, api) { if (!s.ex) newEx(s); const c = g.col, e = s.ex, E = exN(s), X1 = Math.max(60, E.td * 2.4), P = g.plot({ box: [0.1, 0.14, 0.84, 0.64], x: [0, X1], y: [0, 1.3] }); frame(g, P, [[0, '0'], [E.td, s.showSol ? `${F(E.td, 1)} ms` : '?']], [[0, '0'], [1, s.showSol ? `${F(E.F0, 1)} kN` : '?']], { ylab: 'force on the straight, instant opening' });
          P.area((x) => (x < E.td ? 1 : 0), { pos: c.bad, alpha: 0.28, n: 1200 }); P.curve((x) => (x < E.td ? 1 : 0), { color: c.bad, width: 2.6, n: 1600, to: X1 * ease(t / 0.8) + 0.01 }); api.legend([['the push', c.bad]]); } },
      { part: 'Summary', title: 'On one card',
        text: `<p>A shut valve’s push goes round a loop in the pipe wall and cancels. When the valve moves, that news travels both ways at the speed of sound. While one elbow has heard and the other hasn’t, the straight between them is pushed with \\(\\dot mc\\), for \\(L/c\\). Opening pushes against the flow, closing with it. The pipe can swing to twice the push. Time is the cheapest cure: over a time \\(T\\) longer than \\(L/c\\), only \\(\\dot mL/T\\) is left.</p>`,
        draw(g, s, t, api) { wholeLine(g, Math.max(0, (t - 0.6) * 7) % 75, 1, api); } },
    ],
  });
})();
