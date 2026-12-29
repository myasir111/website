(function () {
  const Ru = 8314.46, ST_LO = 0.27, ST_HI = 0.55;
  // One rounding rule per quantity: Hz and speed of sound 1 decimal, metres and m/s 2. Very small values keep 3 figures.
  const fx = (v, dp) => (!isFinite(v) || Math.abs(v) < 10 ** (1 - dp) || Math.abs(v) >= 1e6) ? T.fmt(v, 3)
    : v.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  function calc() {
    const gas = T.$('cm').value === 'gas';
    T.$('g-gas').hidden = !gas; T.$('g-direct').hidden = gas;
    const c = gas ? Math.sqrt(T.num('gam') * T.num('z') * Ru * (T.num('tc') + 273.15) / T.num('mw')) : T.num('c');
    const L = T.num('L'), bc = T.$('bc').value;
    const f = [1, 2, 3, 4].map((n) => (bc === 'co' ? (2 * n - 1) * c / (4 * L) : n * c / (2 * L)));
    T.$('o-c').innerHTML = `${fx(c, 1)}<small>m/s</small>`;
    T.$('o-f1').innerHTML = `${fx(f[0], 1)}<small>Hz</small>`;
    T.$('out').innerHTML = f.map((v, i) => `<tr><td>${i + 1}</td><td class="num">${fx(v, 1)}</td><td class="num">${fx(c / v, 2)}</td></tr>`).join('');
    const d = T.num('d') / 1000, V = T.num('V');
    const fs = (St) => St * V / d;
    const vLo = f[0] * d / ST_HI, vHi = f[0] * d / ST_LO; // velocity band that excites mode 1
    T.$('vx').innerHTML = [
      ['Shedding frequency at branch mouth (St 0.27–0.55)', `${fx(fs(ST_LO), 1)} – ${fx(fs(ST_HI), 1)} Hz`],
      ['Main-line velocity that can excite mode 1', `${fx(vLo, 2)} – ${fx(vHi, 2)} m/s`, bc === 'co'],
      ['Branch length / diameter', fx(L / d, 1)],
    ].map(([k, v, key]) => `<tr><td>${k}</td><td class="num${key ? ' key' : ''}">${v}</td></tr>`).join('');
    // No verdict unless every input it depends on is usable: a blank must never read as an all-clear.
    const missing = [[c > 0 && isFinite(c), gas ? 'valid gas properties' : 'a speed of sound'], [L > 0, 'a branch length'], [d > 0, 'a branch diameter'], [V >= 0, 'a main line velocity']]
      .filter(([ok]) => !ok).map(([, name]) => name);
    T.$('o-msg').innerHTML = bc !== 'co' ? '' : missing.length
      ? `<div class="warn">No result yet. Enter ${missing.join(', ').replace(/, ([^,]*)$/, ' and $1')}.</div>`
      : (V >= vLo && V <= vHi)
      ? `<div class="warn">The main-line velocity sits inside the band that can excite the first acoustic mode of this dead leg. Check for pulsation, or detune the branch.</div>`
      : V > vHi
        ? `<div class="ok">The flow is above the first-mode excitation band (${fx(vLo, 2)}–${fx(vHi, 2)} m/s). Check the band isn't crossed at start-up or turndown, and check higher modes.</div>`
        : `<div class="ok">The flow is below the first-mode excitation band. Check higher flow cases.</div>`;
  }
  T.live(calc);
})();
