// Decorative motion runs only while the start screen is visible.
(() => {
  const visible = () => document.body.dataset.view === 'home';
  const home = document.querySelector('.home-page'),
    tram = document.getElementById('tram');
  const { sin, cos, PI } = Math;
  const ns = 'http://www.w3.org/2000/svg';
  function part(parent, tag, props) {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
    parent.append(el);
    return el;
  }
  // A short electric tram comes through between groups of pedestrians.
  for (let k = 0; k < 2; k++) {
    const car = part(tram, 'g', { transform: 'translate(' + k * 177 + ' 701)' });
    part(car, 'rect', { x: 7, y: 38, width: 159, height: 9, rx: 4, fill: '#302037' });
    for (const x of [20, 148]) part(car, 'circle', { cx: x, cy: 44, r: 6, fill: '#302037' });
    part(car, 'rect', { x: 0, y: 0, width: 173, height: 43, rx: 9, fill: '#64344b' });
    part(car, 'rect', { x: 0, y: 3, width: 173, height: 37, rx: 7, class: 'day-train' });
    part(car, 'rect', { x: 0, y: 29, width: 173, height: 7, fill: '#ec695b' });
    for (let x = 6; x < 160; x += 24)
      part(car, 'rect', {
        x,
        y: 7,
        width: 19,
        height: x === 30 || x === 126 ? 32 : 17,
        rx: 3,
        fill: '#452943',
      });
    part(car, 'path', {
      d: 'M64 0L78 -10L64 -19H91',
      fill: 'none',
      stroke: '#4b283c',
      'stroke-width': 2,
    });
    part(car, 'circle', { cx: 169, cy: 27, r: 3, fill: '#fff9c6' });
  }
  const lights = [...document.querySelectorAll('.stop-lamp')].map((red) => [
    red,
    red.parentElement.querySelector('.go-lamp'),
  ]);
  const windowsList = [...document.querySelectorAll('#windows rect')];
  const people = [...document.querySelectorAll('.person')].map((el, i) => {
    const body = el.querySelector('svg>g');
    const group = body.querySelector('.torso');
    const skin = group.querySelector('.face').getAttribute('fill');
    const shirt = group.querySelector('.shirt').getAttribute('fill');
    body.replaceChildren();
    function limb(color, size) {
      return part(body, 'path', {
        stroke: color,
        fill: 'none',
        'stroke-width': size,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      });
    }
    const legs = [0, 1].map((j) => {
      const leg = limb(j ? '#322039' : '#50304b', 12);
      const shoe = part(body, 'g', {});
      part(shoe, 'path', { d: 'M-4 -3Q-3 -7 4 -5L13 -1Q16 3 11 4H-4Z', fill: '#23162a' });
      part(shoe, 'path', {
        d: 'M-4 4H11L14 3',
        fill: 'none',
        stroke: '#ffe9d2',
        'stroke-width': 2,
      });
      return { leg, shoe };
    });
    const arms = [0, 1].map((j) => {
      if (j) body.append(group);
      const hand = limb(skin, 8),
        sleeve = limb(shirt, 12);
      if (!j) sleeve.setAttribute('opacity', 0.92);
      return { hand, sleeve };
    });
    const dir = i % 2 === 0 ? 1 : -1;
    return { el, i, group, legs, arms, dir };
  });
  let width, pad, duration, cycle;
  function resize() {
    width = home.clientWidth;
    pad = Math.min(158, home.clientHeight * 0.16);
    const title = home.querySelector('.welcome');
    const available = home.offsetHeight - title.offsetTop - title.offsetHeight - 22;
    for (const p of people) {
      const depth = parseFloat(getComputedStyle(p.el).top) / home.offsetHeight;
      p.scale = Math.max(
        0.4,
        Math.min(p.el.offsetHeight / 155, (available - (1 - depth) * home.offsetHeight) / 145),
      );
      p.el.style.zIndex = String(Math.round(depth * 100));
      p.half = p.el.offsetWidth / 2;
      p.size = (p.scale * 155) / p.el.offsetHeight;
    }
    duration = Math.max(8, (width + 2 * pad) / (95 * people[0].scale));
    cycle = duration * (width <= 550 ? 1.07 : 1.51) + 4.4;
  }
  // Solve a two-segment leg for each foot position in the walking cycle.
  function stride(p, step) {
    // The support foot advances backwards at exactly the walker's ground speed.
    const hipY = -63 + 2.1 * cos(4 * PI * step);
    p.group.setAttribute('transform', 'translate(0 ' + (hipY + 63) + ')');
    p.legs.forEach(({ leg, shoe }, j) => {
      const u = (step + j * 0.5) % 1;
      const swing = u > 0.54 ? (u - 0.54) / 0.46 : 0;
      const x = u <= 0.54 ? 27 - 100 * u : -27 + 54 * swing - 12 * sin(2 * PI * swing);
      const y = -5 - 15 * sin(PI * swing) ** 2;
      const dx = x + 2,
        dy = y - hipY,
        d = Math.hypot(dx, dy);
      const bend = Math.sqrt(Math.max(0, 33.6 ** 2 - (d * d) / 4));
      const kx = dx * 0.5 - 2 + (bend * dy) / d,
        ky = hipY + dy * 0.5 - (bend * dx) / d;
      leg.setAttribute('d', 'M-2 ' + hipY + 'L' + kx + ' ' + ky + 'L' + x + ' ' + y);
      shoe.setAttribute(
        'transform',
        'translate(' + x + ' ' + y + ') rotate(' + 30 * sin(swing * 2 * PI) + ')',
      );
      const { hand, sleeve } = p.arms[j],
        a = -0.62 * cos(2 * PI * u);
      const sx = j ? -9 : 2,
        sy = hipY - 33;
      const ex = sx + 22 * sin(a),
        ey = sy + 22 * cos(a);
      const wx = ex + 22 * sin(a + 0.66),
        wy = ey + 22 * cos(a + 0.66);
      sleeve.setAttribute(
        'd',
        'M' +
          sx +
          ' ' +
          sy +
          'L' +
          ex +
          ' ' +
          ey +
          'L' +
          (ex * 0.34 + wx * 0.66) +
          ' ' +
          (ey * 0.34 + wy * 0.66),
      );
      hand.setAttribute('d', 'M' + ex + ' ' + ey + 'L' + wx + ' ' + wy);
    });
  }
  const halo = document.querySelector('.sun-halo');
  function draw(t) {
    const narrow = width <= 550;
    const pos = (t + duration * (narrow ? 0.3 : 0.69)) % cycle;
    const wait = pos - (cycle - 4.4);
    const on = wait < 0;
    for (const [red, green] of lights) {
      red.setAttribute('fill', on ? '#743445' : '#ff7263');
      green.setAttribute('fill', on ? '#98f9c6' : '#325052');
    }
    tram.setAttribute(
      'transform',
      'translate(' + (on ? -500 : -395 + Math.max(0, wait - 0.25) * 515) + ' 0)',
    );
    windowsList.forEach((el, i) => {
      el.setAttribute(
        'opacity',
        (
          0.05 +
          0.74 * Math.max(0, Math.min(1, sin(t * (0.33 + (i % 3) * 0.1) + i * 56.1) * 2))
        ).toFixed(2),
      );
    });
    halo.setAttribute('r', 421 + sin(t * 0.76) * 18);
    halo.setAttribute('opacity', 0.65 + 0.35 * sin(t * 0.76));
    for (const p of people) {
      if (!p.half) continue;
      const progress = pos / duration - (narrow ? [0, 0, 0, 0.07] : [0.48, 0.16, 0, 0.51])[p.i];
      p.el.style.visibility = progress >= 0 && progress <= 1 ? 'visible' : 'hidden';
      if (progress < 0 || progress > 1) continue;
      const distance = (width + 2 * pad) * progress;
      const x = p.dir > 0 ? distance - pad : width + pad - distance;
      const size = p.size;
      p.el.style.transform = 'translate3d(' + (x - p.half) + 'px,-100%,0) scale(' + size + ')';
      stride(p, (distance / p.scale / 100 + p.i * 0.18) % 1);
    }
  }

  const root = document.documentElement,
    motion = document.getElementById('motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let manual = null;
  try {
    manual = localStorage.getItem('scenery-motion');
  } catch {}
  let paused = manual === null ? reduced.matches : manual === 'off';
  let request = 0,
    last = 0,
    elapsed = 0;
  function tick(now) {
    if (!last || now - last >= 1000 / 40 - 1) {
      if (last) elapsed += Math.min(0.08, (now - last) / 1000);
      draw(elapsed);
      last = now;
    }
    request = requestAnimationFrame(tick);
  }
  function refresh() {
    cancelAnimationFrame(request);
    last = 0;
    root.toggleAttribute('data-paused', paused);
    const action = paused ? 'Animer le décor' : 'Mettre le décor en pause';
    motion.setAttribute('aria-label', action);
    motion.title = action;
    document.getElementById('theme-toggle').title =
      root.dataset.theme === 'dark' ? 'Activer le thème clair' : 'Activer le thème sombre';
    if (!visible() || document.hidden) return;
    resize();
    draw(elapsed);
    if (!paused) request = requestAnimationFrame(tick);
  }
  motion.onclick = () => {
    paused = !paused;
    try {
      localStorage.setItem('scenery-motion', paused ? 'off' : 'on');
    } catch {}
    refresh();
  };
  reduced.addEventListener('change', () => {
    paused = reduced.matches;
    refresh();
  });
  const observer = new MutationObserver(refresh);
  observer.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-view'] });
  observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('resize', refresh);
  window.addEventListener('pageshow', refresh);
  document.fonts.ready.then(refresh);
  refresh();
})();
