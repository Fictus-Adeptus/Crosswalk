const $ = (id) => document.getElementById(id);
const state = {
  source: 'Penn',
  contrast: 'original',
  detector: 'YOLOv8n',
  scope: 'target',
  index: 0,
  data: null,
  threshold: null,
  zoom: 1,
  panX: 0,
  panY: 0,
  view: 'home',
};
const methods = ['HOG+SVM', 'YOLOv8n'];
const percent = (value) =>
  value == null
    ? '—'
    : (value * 100).toLocaleString('fr-FR', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }) + ' %';
const delta = (value) =>
  value == null ? '—' : (value > 0 ? '−' : value < 0 ? '+' : '') + percent(Math.abs(value));
const deltaClass = (value) => (value == null ? '' : value > 0 ? 'bad' : 'good');
const contrastName = (value) => (value === 'original' ? 'Original' : 'CLAHE');
const getRun = (method = state.detector, contrast = state.contrast) =>
  state.data.runs.find(
    (r) => r.source === state.source && r.method === method && r.contrast === contrast,
  );
const target = () => (state.source === 'Penn' ? 'Fudan' : 'Penn');
const formatScore = (value) => Number(value).toFixed(2).replace('.', ',');
const curveColors = { 'HOG+SVM': 'var(--chart-hog)', YOLOv8n: 'var(--chart-yolo)' };

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('crosswalk-scene-theme', theme);
  } catch (error) {}

  $('theme-label').textContent = theme === 'dark' ? 'Clair' : 'Sombre';
  $('theme-toggle').setAttribute('aria-pressed', String(theme === 'dark'));
  $('theme-toggle').setAttribute(
    'aria-label',
    theme === 'dark' ? 'Activer le thème clair' : 'Activer le thème sombre',
  );
}
setTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
$('theme-toggle').addEventListener('click', () =>
  setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'),
);

function renderMetrics() {
  $('metric-grid').innerHTML = methods
    .map((method) => {
      const r = getRun(method),
        a = r.evaluations.source,
        b = r.evaluations.target;
      return `<article class="metric">
      <div class="metric-head"><strong>${method}</strong><span class="badge">${method === 'HOG+SVM' ? 'Classique · entraîné' : 'Profond · COCO'}</span></div>
      <div class="metric-row">
      <div class="metric-value"><label>AP50 · ${target()}</label><strong>${percent(b.ap50)}</strong><small>${state.source} : ${percent(a.ap50)}</small><span class="delta ${deltaClass(r.relative_drop.ap50)}">${delta(r.relative_drop.ap50)} relatif</span></div>
      <div class="metric-value"><label>Rappel · ${target()}</label><strong>${percent(b.recall)}</strong><small>${state.source} : ${percent(a.recall)}</small><span class="delta ${deltaClass(r.relative_drop.recall)}">${delta(r.relative_drop.recall)} relatif</span></div></div></article>`;
    })
    .join('');
}

function renderChart() {
  const width = 550,
    height = 280,
    left = 48,
    right = 17,
    top = 12,
    bottom = 39,
    w = width - left - right,
    h = height - top - bottom;
  const colors = curveColors;
  let grid = '',
    labels = '',
    paths = '';
  for (let i = 0; i <= 5; i++) {
    const x = left + (i * w) / 5,
      y = top + h - (i * h) / 5,
      tick = Math.round(i * 20) + '%';
    grid += `<path d="M${left},${y}H${left + w} M${x},${top}V${top + h}" stroke="var(--chart-grid)" stroke-width="1"/>`;
    labels += `<text x="${left - 9}" y="${y + 4}" text-anchor="end">${tick}</text><text x="${x}" y="${top + h + 17}" text-anchor="middle">${tick}</text>`;
  }
  for (const method of methods) {
    const run = getRun(method);
    for (const scope of ['source', 'target']) {
      const pr = run.evaluations[scope].pr;
      const step = Math.max(1, Math.floor(pr.recall.length / 900));
      let d = '';
      for (let i = 0; i < pr.recall.length; i++) {
        if (i % step !== 0 && i !== pr.recall.length - 1) continue;
        d += `${d ? 'L' : 'M'}${(left + pr.recall[i] * w).toFixed(2)},${(top + h - pr.precision[i] * h).toFixed(2)}`;
      }
      paths += `<path d="${d}" fill="none" stroke="${colors[method]}" stroke-width="2.3" ${scope === 'source' ? 'stroke-dasharray="5 5" opacity=".8"' : ''}/>`;
    }
  }
  $('pr-legend').innerHTML = methods
    .flatMap((method) =>
      ['source', 'target'].map(
        (scope) =>
          `<span><i style="border-color:${colors[method]};border-style:${scope === 'source' ? 'dashed' : 'solid'};border-width:2px 0 0"></i>${method} · ${scope === 'source' ? state.source : target()}</span>`,
      ),
    )
    .join('');
  $('chart').innerHTML =
    `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Courbes précision-rappel source et cible">
      <g fill="none">${grid}<path d="M${left},${top}V${top + h}H${left + w}" stroke="var(--chart-axis)" stroke-width="1"/>${paths}<line id="pr-guide" x1="${left + w / 2}" x2="${left + w / 2}" y1="${top}" y2="${top + h}" stroke="var(--chart-label)" stroke-width="1" stroke-dasharray="3 4"/></g>
      <g font-family="Segoe UI,Arial,sans-serif" font-size="10" fill="var(--chart-label)">${labels}<text x="${left + w / 2}" y="${height - 4}" text-anchor="middle">Rappel</text><text transform="translate(12 ${top + h / 2}) rotate(-90)" text-anchor="middle">Précision</text></g></svg>`;
  renderPRInspector();
}

function closestPR(pr, recall) {
  if (!pr.recall.length || recall > pr.recall[pr.recall.length - 1]) return null;
  let best = 0;
  for (let i = 1; i < pr.recall.length; i++) {
    const distance = Math.abs(pr.recall[i] - recall),
      oldDistance = Math.abs(pr.recall[best] - recall);
    if (
      distance < oldDistance ||
      (distance === oldDistance && pr.precision[i] > pr.precision[best])
    )
      best = i;
  }
  return { recall: pr.recall[best], precision: pr.precision[best] };
}
function renderPRInspector() {
  const recall = Number($('recall-inspector').value) / 100;
  $('recall-value').textContent = percent(recall);
  const guide = $('pr-guide');
  if (guide) {
    const x = 48 + recall * (550 - 48 - 17);
    guide.setAttribute('x1', x);
    guide.setAttribute('x2', x);
  }
  $('pr-readout').innerHTML = methods
    .flatMap((method) =>
      ['source', 'target'].map((scope) => {
        const point = closestPR(getRun(method).evaluations[scope].pr, recall);
        return `<div title="${point ? 'Rappel mesuré : ' + percent(point.recall) : 'Rappel non atteint'}"><span style="color:${curveColors[method]}">${method} · ${scope === 'source' ? state.source : target()}</span><b>${point ? percent(point.precision) : '—'}</b></div>`;
      }),
    )
    .join('');
}

function renderContrast() {
  $('contrast-bars').innerHTML = methods
    .map((method) => {
      const base = getRun(method, 'original').evaluations.target.ap50,
        enhanced = getRun(method, 'CLAHE').evaluations.target.ap50;
      const improvement = enhanced - base;
      return `<div class="bar-group">
      <div class="bar-label"><span>${method}</span><span class="${improvement >= 0 ? 'good' : 'bad'}">${improvement >= 0 ? '+' : '−'}${(Math.abs(improvement) * 100).toFixed(1).replace('.', ',')} pts</span></div>
      <div class="bar-row"><span>Original</span>
      <div class="track"><span style="width:${base * 100}%"></span></div><b>${percent(base)}</b></div>
      <div class="bar-row"><span>CLAHE</span>
      <div class="track"><span class="clahe" style="width:${enhanced * 100}%"></span></div><b>${percent(enhanced)}</b></div></div>`;
    })
    .join('');
  $('contrast-note').textContent =
    'Le CLAHE est sélectionné uniquement sur la source. Un gain sur la cible indique une amélioration observée du transfert.';
}

function renderTable() {
  const runs = [...state.data.runs].sort(
    (a, b) =>
      String(a.source).localeCompare(b.source) ||
      methods.indexOf(a.method) - methods.indexOf(b.method) ||
      Number(a.contrast === 'CLAHE') - Number(b.contrast === 'CLAHE'),
  );
  $('matrix').innerHTML = runs
    .map((r) => {
      const a = r.evaluations.source,
        b = r.evaluations.target;
      return `<tr class="${r.source === state.source && r.contrast === state.contrast ? 'highlight' : ''}">
      <td>${r.source} → ${r.target}</td>
      <td><b>${r.method}</b></td>
      <td>${contrastName(r.contrast)}</td>
      <td>${percent(a.ap50)}</td>
      <td>${percent(b.ap50)}</td>
      <td class="${deltaClass(r.relative_drop.ap50)}">${delta(r.relative_drop.ap50)}</td>
      <td>${percent(a.recall)}</td>
      <td>${percent(b.recall)}</td>
      <td class="${deltaClass(r.relative_drop.recall)}">${delta(r.relative_drop.recall)}</td></tr>`;
    })
    .join('');
}

function currentExample() {
  const run = getRun();
  return run.evaluations[state.scope].examples[state.index];
}
function updateThreshold(reset = false) {
  const run = getRun(),
    example = currentExample(),
    threshold = $('threshold');
  threshold.min = run.params.threshold;
  threshold.max = Math.max(
    run.params.threshold + 0.1,
    state.detector === 'YOLOv8n' ? 1 : 2.5,
    state.threshold ?? run.params.threshold,
    ...example.predictions.map((p) => p[4]),
  );
  if (reset || state.threshold == null) state.threshold = run.params.threshold;
  threshold.value = state.threshold;
  $('threshold-value').textContent = formatScore(threshold.value);
}
function imageIoU(a, b) {
  const intersection =
    Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
    Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const areaA = (a[2] - a[0]) * (a[3] - a[1]),
    areaB = (b[2] - b[0]) * (b[3] - b[1]);
  return intersection / Math.max(1e-9, areaA + areaB - intersection);
}
function imageScore(gt, predictions) {
  const matched = new Set();
  let tp = 0,
    fp = 0;
  for (const p of [...predictions].sort((a, b) => b[4] - a[4])) {
    const overlaps = gt.map((g) => imageIoU(p, g)),
      best = Math.max(-1, ...overlaps),
      index = overlaps.indexOf(best);
    if (best >= 0.5 && !matched.has(index)) {
      matched.add(index);
      tp++;
    } else fp++;
  }
  return { tp, fp, fn: gt.length - tp, recall: gt.length ? tp / gt.length : null };
}
function drawBoxes() {
  const image = $('sample'),
    svg = $('boxes'),
    example = currentExample();
  if (!image.naturalWidth || !example) return;
  const scale = Math.max(image.naturalWidth, image.naturalHeight) / 550;
  svg.setAttribute('viewBox', `0 0 ${image.naturalWidth} ${image.naturalHeight}`);
  const selected = example.predictions.filter((p) => p[4] >= Number($('threshold').value));
  const rect = (p, color, caption = null) => {
    const [x1, y1, x2, y2] = p;
    const font = 10 * scale;
    return `<rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" fill="none" stroke="${color}" stroke-width="${2 * scale}"/>${caption ? `<rect x="${x1}" y="${Math.max(0, y1 - 15 * scale)}" width="${33 * scale}" height="${15 * scale}" fill="${color}"/><text x="${x1 + 3 * scale}" y="${Math.max(0, y1 - 15 * scale) + 11 * scale}" font-size="${font}" fill="#132b32" font-weight="700">${caption}</text>` : ''}`;
  };
  svg.innerHTML =
    ($('show-gt').checked ? example.gt.map((p) => rect(p, '#70d481')).join('') : '') +
    ($('show-pred').checked
      ? selected.map((p) => rect(p, '#f9a357', formatScore(p[4]))).join('')
      : '');
  $('box-count').textContent = `${example.gt.length} annotations · ${selected.length} prédictions`;
  $('threshold-value').textContent = formatScore($('threshold').value);
  const score = imageScore(example.gt, selected);
  $('image-metrics').innerHTML =
    `<div class="good"><label>Vrais positifs</label><b>${score.tp}</b></div>
      <div class="bad"><label>Faux positifs</label><b>${score.fp}</b></div>
      <div class="bad"><label>Faux négatifs</label><b>${score.fn}</b></div><div><label>Rappel · image</label><b>${percent(score.recall)}</b></div>`;
}
function setZoom(zoom, reset = false) {
  state.zoom = Math.max(1, Math.min(4, zoom));
  if (reset || state.zoom === 1) {
    state.panX = 0;
    state.panY = 0;
  }
  const image = $('sample'),
    stage = $('stage');
  const maxX = Math.max(0, (image.clientWidth * state.zoom - stage.clientWidth) / 2);
  const maxY = Math.max(0, (image.clientHeight * state.zoom - stage.clientHeight) / 2);
  if (Number.isFinite(maxX)) state.panX = Math.max(-maxX, Math.min(maxX, state.panX));
  if (Number.isFinite(maxY)) state.panY = Math.max(-maxY, Math.min(maxY, state.panY));
  $('image-wrap').style.transform =
    `translate(${state.panX}px,${state.panY}px) scale(${state.zoom})`;
  $('zoom-reset').textContent = Math.round(state.zoom * 100) + ' %';
  $('stage').style.cursor = state.zoom > 1 ? 'grab' : 'default';
}
// The annotation-only view uses the original pixel dimensions, so it shares
// exactly the same overlay and scoring code as the photographic view.
function showAnnotations(id) {
  const [width, height] = state.sizes[id];
  const frame =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '"/>';
  $('preview-note').hidden = false;
  $('sample').alt = 'Cadre des annotations de ' + id;
  $('sample').src = 'data:image/svg+xml,' + encodeURIComponent(frame);
}
function renderExplorer(resetIndex = false) {
  const run = getRun(),
    evaluation = run.evaluations[state.scope];
  if (resetIndex) state.index = 0;
  state.index = Math.min(state.index, evaluation.examples.length - 1);
  const example = currentExample();
  $('image-count').textContent = `${state.index + 1} / ${evaluation.examples.length} images`;
  $('current-id').textContent = example.id;
  $('image-picker').innerHTML = evaluation.examples
    .map((e, i) => `<option value="${i}" ${i === state.index ? 'selected' : ''}>${e.id}</option>`)
    .join('');
  $('params').innerHTML =
    `<b>Calibrage source · ${state.source}</b><br>Seuil : ${formatScore(run.params.threshold)}<br>NMS : ${formatScore(run.params.nms)}${run.params.cell ? `<br>Cellule HOG : ${run.params.cell} px` : ''}${run.params.clip ? `<br>CLAHE L : ${formatScore(run.params.clip)}` : ''}`;
  updateThreshold();
  setZoom(1, true);
  $('boxes').innerHTML = '';
  $('image-empty').textContent = 'Image en chargement…';
  $('image-empty').hidden = false;
  $('sample').style.visibility = 'hidden';
  $('preview-note').hidden = true;
  $('sample').alt = 'Photo ' + example.id;
  if (!state.assets.photos || (run.params.clip && !state.assets.clahe)) {
    showAnnotations(example.id);
    return;
  }
  $('sample').src = `/image/${encodeURIComponent(example.id)}.png?clip=${run.params.clip}`;
  if ($('sample').complete && $('sample').naturalWidth) {
    $('sample').style.visibility = 'visible';
    $('image-empty').hidden = true;
    drawBoxes();
  }
}
function updateAll() {
  state.threshold = null;
  renderMetrics();
  renderChart();
  renderContrast();
  renderTable();
  if (state.view === 'inspection') renderExplorer(true);
}
const routes = {
  '#accueil': 'home',
  '#resultats': 'results',
  '#inspection': 'inspection',
  '#methodologie': 'methodology',
};
const viewTitles = {
  results: 'Expériences et résultats',
  inspection: 'Inspection des images',
  methodology: 'Méthodologie',
};
function applyView() {
  state.view = routes[window.location.hash] || 'home';
  document.body.dataset.view = state.view;
  document.querySelectorAll('nav [data-route]').forEach((link) => {
    const active = link.dataset.route === state.view;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  $('workspace-title').textContent = viewTitles[state.view] || 'Crosswalk';
  if (state.data && (state.view === 'results' || state.view === 'inspection')) updateAll();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', applyView);
applyView();
function selectGroup(id, attribute, handler) {
  $(id)
    .querySelectorAll('button')
    .forEach((x) => x.setAttribute('aria-pressed', String(x.classList.contains('selected'))));
  $(id).addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    $(id)
      .querySelectorAll('button')
      .forEach((x) => {
        x.classList.toggle('selected', x === button);
        x.setAttribute('aria-pressed', String(x === button));
      });
    handler(button.dataset[attribute]);
  });
}
function navigateImage(step) {
  const n = getRun().evaluations[state.scope].examples.length;
  state.index = (state.index + step + n) % n;
  renderExplorer();
}
function download(content, type, name) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
function metricsCSV() {
  const header = [
    'Source',
    'Cible',
    'Méthode',
    'Contraste',
    'AP50 source',
    'AP50 cible',
    'Baisse AP50 relative',
    'Rappel source',
    'Rappel cible',
    'Baisse rappel relative',
  ];
  const rows = state.data.runs.map((r) => [
    r.source,
    r.target,
    r.method,
    r.contrast,
    r.evaluations.source.ap50,
    r.evaluations.target.ap50,
    r.relative_drop.ap50,
    r.evaluations.source.recall,
    r.evaluations.target.recall,
    r.relative_drop.recall,
  ]);
  return (
    '\ufeff' +
    [header, ...rows]
      .map((row) =>
        row
          .map((v) =>
            v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v),
          )
          .join(';'),
      )
      .join('\r\n')
  );
}
function wire() {
  selectGroup('directions', 'source', (source) => {
    state.source = source;
    updateAll();
  });
  selectGroup('contrasts', 'contrast', (contrast) => {
    state.contrast = contrast;
    updateAll();
  });
  selectGroup('scopes', 'scope', (scope) => {
    state.scope = scope;
    renderExplorer(true);
  });
  $('detector').addEventListener('change', (event) => {
    state.detector = event.target.value;
    state.threshold = null;
    renderExplorer(true);
  });
  $('image-picker').addEventListener('change', (event) => {
    state.index = Number(event.target.value);
    renderExplorer();
  });
  for (const [button, step] of [
    ['previous', -1],
    ['next', 1],
  ])
    $(button).addEventListener('click', () => navigateImage(step));
  $('sample').addEventListener('load', () => {
    $('sample').style.visibility = 'visible';
    $('image-empty').hidden = true;
    drawBoxes();
  });
  $('sample').addEventListener('error', () => {
    if ($('preview-note').hidden) showAnnotations(currentExample().id);
    else $('image-empty').textContent = 'Impossible de charger les annotations.';
  });
  for (const id of ['show-gt', 'show-pred']) $(id).addEventListener('input', drawBoxes);
  $('threshold').addEventListener('input', () => {
    state.threshold = Number($('threshold').value);
    drawBoxes();
  });
  $('reset-threshold').addEventListener('click', () => {
    updateThreshold(true);
    drawBoxes();
  });
  $('recall-inspector').addEventListener('input', renderPRInspector);
  $('zoom-plus').addEventListener('click', () => setZoom(state.zoom + 0.25));
  $('zoom-minus').addEventListener('click', () => setZoom(state.zoom - 0.25));
  $('zoom-reset').addEventListener('click', () => setZoom(1, true));
  $('fullscreen').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else
      $('stage')
        .requestFullscreen?.()
        .catch(() => {});
  });
  $('stage').addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      navigateImage(event.key === 'ArrowLeft' ? -1 : 1);
    } else if (event.key === '+' || event.key === '-') {
      event.preventDefault();
      setZoom(state.zoom + (event.key === '+' ? 0.25 : -0.25));
    }
  });
  let dragging = null;
  $('stage').addEventListener('pointerdown', (event) => {
    if (state.zoom <= 1 || event.target.closest('button')) return;
    dragging = { x: event.clientX, y: event.clientY, panX: state.panX, panY: state.panY };
    $('stage').setPointerCapture(event.pointerId);
    $('stage').style.cursor = 'grabbing';
  });
  $('stage').addEventListener('pointermove', (event) => {
    if (!dragging) return;
    state.panX = dragging.panX + event.clientX - dragging.x;
    state.panY = dragging.panY + event.clientY - dragging.y;
    setZoom(state.zoom);
    $('stage').style.cursor = 'grabbing';
  });
  for (const event of ['pointerup', 'pointercancel'])
    $('stage').addEventListener(event, () => {
      dragging = null;
      $('stage').style.cursor = state.zoom > 1 ? 'grab' : 'default';
    });
  $('export').addEventListener('click', () =>
    download(
      JSON.stringify(state.data, null, 2),
      'application/json',
      'crosswalk-resultats-v46.json',
    ),
  );
  $('export-csv').addEventListener('click', () =>
    download(metricsCSV(), 'text/csv;charset=utf-8', 'crosswalk-matrice-v46.csv'),
  );
}

async function loadJSON(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Fichier indisponible ' + path);
  return response.json();
}

async function start() {
  try {
    const [data, sizes, assets] = await Promise.all([
      loadJSON('experiment/results.json'),
      loadJSON('experiment/sizes.json'),
      loadJSON('health'),
    ]);
    if (data.runs.length !== 8) throw new Error('L’expérience est incomplète.');
    Object.assign(state, { data, sizes, assets });
    wire();
    applyView();
  } catch (error) {
    const alert = document.createElement('p');
    alert.className = 'error';
    alert.setAttribute('role', 'alert');
    alert.textContent =
      'Lancez Crosswalk avec server.py et vérifiez les résultats fournis. ' + error.message;
    document.querySelector('.commandbar').after(alert);
  }
}
start();

const filterSwitch = document.querySelector('.filter-switch');
filterSwitch.onclick = () =>
  filterSwitch.setAttribute(
    'aria-expanded',
    String(filterSwitch.getAttribute('aria-expanded') !== 'true'),
  );
