// ──────────────────────────────────────────────
// Y2K desktop — every .page section becomes a draggable window
// ──────────────────────────────────────────────
const desk = document.getElementById('main');
const tasksEl = document.getElementById('tasks');
const small = window.matchMedia('(max-width: 720px)');
const DEFAULT_WINDOW = 'home';

const icon = id => `<img class="ico" src="images/icons/${id}.png" alt="" width="16" height="16">`;
const clamp = (v, min, max) => Math.max(min, Math.min(v, max));

const BTN_ICONS = {
  min: '<svg viewBox="0 0 10 9"><rect x="1" y="6" width="6" height="2"/></svg>',
  max: '<svg viewBox="0 0 10 9"><path d="M1 0h8v9H1zM2 2v6h6V2z" fill-rule="evenodd"/></svg>',
  close: '<svg viewBox="0 0 10 9"><path d="M1 1h2l2 2 2-2h2L6 4.5 9 8H7L5 6 3 8H1l3-3.5z"/></svg>',
};

const wins = new Map();   // id → { el, task }
let zTop = 10;
let activeId = null;

// ── Build the window chrome around each section ──────────────
document.querySelectorAll('.page').forEach((el, i) => {
  const id = el.id;
  const title = el.dataset.title || id;
  const ico = el.dataset.icon || 'doc';

  const body = document.createElement('div');
  body.className = 'win-body';
  while (el.firstChild) body.appendChild(el.firstChild);

  const bar = document.createElement('div');
  bar.className = 'titlebar';
  bar.innerHTML =
    `${icon(ico)}<span class="titlebar-text"></span>` +
    `<span class="titlebar-btns">` +
    `<button type="button" data-act="min" aria-label="Minimize">${BTN_ICONS.min}</button>` +
    `<button type="button" data-act="max" aria-label="Maximize">${BTN_ICONS.max}</button>` +
    `<button type="button" data-act="close" aria-label="Close">${BTN_ICONS.close}</button>` +
    `</span>`;
  bar.querySelector('.titlebar-text').textContent = title;

  const menu = document.createElement('div');
  menu.className = 'menubar';
  menu.setAttribute('aria-hidden', 'true');
  menu.innerHTML = '<span>File</span><span>Edit</span><span>View</span><span>Help</span>';

  el.append(bar, menu, body);
  el.classList.add('window');
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', title);

  const task = document.createElement('button');
  task.type = 'button';
  task.className = 'task';
  task.hidden = true;
  task.innerHTML = `${icon(ico)}<span></span>`;
  task.querySelector('span').textContent = title;
  task.addEventListener('click', () => {
    if (el.classList.contains('is-min')) openWindow(id);
    else if (activeId === id) minimizeWindow(id);
    else focusWindow(id);
  });
  tasksEl.appendChild(task);

  wins.set(id, { el, task, index: i, placed: false });

  // Title bar buttons
  bar.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.act === 'close') closeWindow(id);
    if (btn.dataset.act === 'min') minimizeWindow(id);
    if (btn.dataset.act === 'max') el.classList.toggle('is-max');
  });
  bar.addEventListener('dblclick', e => {
    if (!e.target.closest('button')) el.classList.toggle('is-max');
  });

  // Bring to front on any interaction
  el.addEventListener('pointerdown', () => focusWindow(id), true);

  // Drag by the title bar
  bar.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button')) return;
    if (small.matches || el.classList.contains('is-max')) return;
    const dx = e.clientX - el.offsetLeft;
    const dy = e.clientY - el.offsetTop;
    bar.setPointerCapture(e.pointerId);
    const move = ev => {
      el.style.left = clamp(ev.clientX - dx, 80 - el.offsetWidth, desk.clientWidth - 80) + 'px';
      el.style.top = clamp(ev.clientY - dy, 0, desk.clientHeight - 28) + 'px';
    };
    const stop = () => {
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', stop);
      bar.removeEventListener('pointercancel', stop);
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', stop);
    bar.addEventListener('pointercancel', stop);
  });
});

// ── Window manager ───────────────────────────────────────────
// Pick the spot that overlaps the other open windows (and the desktop icons)
// as little as possible; ties go to the spot nearest the centre.
function placeWindow(w) {
  const { el } = w;
  const dw = desk.clientWidth;
  const dh = desk.clientHeight;
  const width = Math.min(Number(el.dataset.w) || 640, dw - 16);
  const height = Math.min(Number(el.dataset.h) || 520, dh - 16);

  const obstacles = [];
  wins.forEach(other => {
    const o = other.el;
    if (o === el || !o.classList.contains('is-open') || o.classList.contains('is-min')) return;
    obstacles.push({ x: o.offsetLeft, y: o.offsetTop, w: o.offsetWidth, h: o.offsetHeight, weight: 1 });
  });
  document.querySelectorAll('.desk-icon').forEach(a => {
    const r = a.getBoundingClientRect();
    obstacles.push({ x: r.left, y: r.top, w: r.width, h: r.height, weight: 1.5 });
  });

  const maxX = Math.max(8, dw - width - 8);
  const maxY = Math.max(8, dh - height - 8);
  const homeX = (dw - width) / 2;
  const homeY = Math.min(14, maxY);
  const STEP = 16;
  let best = { x: clamp(homeX, 8, maxX), y: homeY, score: Infinity };

  for (let y = 8; y <= maxY; y += STEP) {
    for (let x = 8; x <= maxX; x += STEP) {
      let score = 0;
      for (const o of obstacles) {
        const ox = Math.min(x + width, o.x + o.w) - Math.max(x, o.x);
        const oy = Math.min(y + height, o.y + o.h) - Math.max(y, o.y);
        if (ox > 0 && oy > 0) score += ox * oy * o.weight;
      }
      // Small pull toward the centre so an empty desktop still opens in the middle
      score += (Math.abs(x - homeX) + Math.abs(y - homeY)) * 0.5;
      if (score < best.score) best = { x, y, score };
    }
  }

  el.style.width = width + 'px';
  el.style.height = height + 'px';
  el.style.left = best.x + 'px';
  el.style.top = best.y + 'px';
  w.placed = true;
}

function openWindow(id) {
  const w = wins.get(id);
  if (!w) return;
  if (!w.placed) placeWindow(w);
  w.el.classList.add('is-open');
  w.el.classList.remove('is-min');
  w.task.hidden = false;
  focusWindow(id);
}

function focusWindow(id) {
  const w = wins.get(id);
  if (!w) return;
  if (activeId !== id) w.el.style.zIndex = ++zTop;
  activeId = id;
  wins.forEach((other, otherId) => {
    other.el.classList.toggle('is-active', otherId === id);
    other.task.classList.toggle('is-active', otherId === id);
  });
  if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
}

function focusTopmost() {
  let best = null;
  wins.forEach((w, id) => {
    if (!w.el.classList.contains('is-open') || w.el.classList.contains('is-min')) return;
    if (!best || Number(w.el.style.zIndex) > Number(wins.get(best).el.style.zIndex)) best = id;
  });
  activeId = null;
  if (best) {
    focusWindow(best);
  } else {
    wins.forEach(w => {
      w.el.classList.remove('is-active');
      w.task.classList.remove('is-active');
    });
    history.replaceState(null, '', location.pathname + location.search);
  }
}

function minimizeWindow(id) {
  wins.get(id).el.classList.add('is-min');
  focusTopmost();
}

function closeWindow(id) {
  const w = wins.get(id);
  w.el.classList.remove('is-open', 'is-min', 'is-max');
  w.task.hidden = true;
  w.placed = false;   // find a fresh free spot the next time it opens
  // Stop any video that is still playing inside the closed window
  w.el.querySelectorAll('iframe').forEach(f => { f.src = f.src; });
  focusTopmost();
}

// ── Links to #section open that window ───────────────────────
document.addEventListener('click', e => {
  const link = e.target.closest('a[href^="#"]');
  if (!link) return;
  const id = link.getAttribute('href').slice(1);
  if (!wins.has(id)) return;
  e.preventDefault();
  openWindow(id);
  setStartMenu(false);
});

window.addEventListener('hashchange', () => {
  const id = location.hash.slice(1);
  if (wins.has(id) && activeId !== id) openWindow(id);
});

// ── Start menu ───────────────────────────────────────────────
const startBtn = document.getElementById('start-btn');
const startMenu = document.getElementById('start-menu');

function setStartMenu(open) {
  startMenu.hidden = !open;
  startBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
}

startBtn.addEventListener('click', () => setStartMenu(startMenu.hidden));
document.addEventListener('pointerdown', e => {
  if (!startMenu.hidden && !e.target.closest('#start-menu, #start-btn')) setStartMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') setStartMenu(false);
});
startMenu.addEventListener('click', e => {
  if (e.target.closest('a')) setStartMenu(false);
});

// ── Shut down (just for fun) ─────────────────────────────────
const shutdown = document.getElementById('shutdown');
document.getElementById('shutdown-btn').addEventListener('click', () => {
  setStartMenu(false);
  shutdown.hidden = false;
});
shutdown.addEventListener('click', () => { shutdown.hidden = true; });

// ── Clock ────────────────────────────────────────────────────
const clock = document.getElementById('clock');
function tick() {
  clock.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
tick();
setInterval(tick, 15000);

// ── Boot ─────────────────────────────────────────────────────
const initial = location.hash.slice(1);
openWindow(DEFAULT_WINDOW);
if (wins.has(initial) && initial !== DEFAULT_WINDOW) openWindow(initial);
