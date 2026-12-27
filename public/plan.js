import { LABELS, SEAT, SEATS, TIERS, ZONES, tierIn } from './data.js';
import { $, $$ } from './ui.js';

const BOX = { x: 2, y: 6, w: 624, h: 446 };
const TAP = 2.1; // tỉ lệ nhỏ nhất để ngón tay chạm trúng một ghế
const bounds = (list, pad = 5) => { const x = list.map((s) => s.mx), y = list.map((s) => s.my), a = Math.min(...x) - pad, b = Math.min(...y) - pad; return [a, b, Math.max(...x) + pad - a, Math.max(...y) + pad - b]; };
const rect = ([x, y, w, h], extra = '') => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" ${extra}/>`;
const inZone = (zone) => SEATS.filter((s) => s.zone === zone);

// Sơ đồ 2D vẽ bằng SVG trong một khung cuộn, nên vuốt trên điện thoại mượt như cuộn trang.
export function createPlan(host, { pick, sit, zoomed }) {
  let scale = 1, fit = 1, zone = '';
  const star = Array.from({ length: 90 }, (_, i) => `<circle cx="${(i * 97.3) % 624 + 2}" cy="${(i * 61.7) % 446 + 6}" r="${0.35 + (i % 4) * 0.16}"/>`).join('');
  const names = new Map();
  for (const s of SEATS) { const ends = names.get(s.group); if (ends) ends[1] = s; else names.set(s.group, [s, s]); }
  const rowNames = [...names].map(([name, [a, b]]) => {
    const flat = Math.abs(a.my - b.my) < 14 && Math.abs(a.mx - b.mx) > 20, x = flat ? Math.min(a.mx, b.mx) - 9 : a.mx, y = flat ? a.my : Math.min(...SEATS.filter((s) => s.group === name).map((s) => s.my)) - 6.5;
    return `<text class="row" x="${x}" y="${y}">${name}</text>`;
  });
  host.innerHTML = `<svg viewBox="${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}" role="img" aria-label="Sơ đồ ghế. Dùng Danh sách để chọn ghế bằng bàn phím.">
    <g class="star">${star}</g>
    <path class="cloud" d="M283 164c-19 0-25-20-10-29-9-19 13-35 28-24 5-25 41-32 53-10 15-19 48-9 46 14 23-5 34 21 16 33 8 11-1 17-12 16z"/>
    <text class="stage" x="347" y="140">SÂN KHẤU</text>
    ${LABELS.map(([text, x, y, w, h, fill, color, turn]) => `${rect([x, y, w, h], `rx="2.5" fill="${fill}"`)}<text class="label" fill="${color}" x="${x + w / 2}" y="${y + h / 2}" ${turn ? `transform="rotate(-90 ${x + w / 2} ${y + h / 2})"` : ''}>${text}</text>`).join('')}
    ${ZONES.map((z) => rect(bounds(inZone(z)), `rx="4" class="zone" data-box="${z}"`)).join('')}
    ${rowNames.join('')}
    ${SEATS.map((s) => `<g data-seat="${s.id}">${rect([s.mx - 3.3, s.my - 2.9, 6.6, 5.8], 'rx="1.7"')}<text x="${s.mx.toFixed(1)}" y="${s.my.toFixed(1)}">${s.n}</text><title></title></g>`).join('')}</svg>`;
  const svg = host.firstElementChild, dots = new Map($$('[data-seat]', host).map((g) => [g.dataset.seat, g]));

  function setScale(next, at) {
    const { left, top } = host.getBoundingClientRect(), [px, py] = at ? [at[0] - left, at[1] - top] : [host.clientWidth / 2, host.clientHeight / 2];
    const x = (host.scrollLeft + px) / scale, y = (host.scrollTop + py) / scale;
    scale = Math.min(fit * 7, Math.max(fit, next));
    svg.style.width = `${BOX.w * scale}px`; svg.style.height = `${BOX.h * scale}px`;
    host.scrollTo(x * scale - px, y * scale - py);
    host.classList.toggle('zoomed', scale > fit * 1.02);
    zoomed(scale / fit);
  }
  function refit() {
    const was = scale / fit;
    if (!host.clientWidth) return;
    fit = Math.min(host.clientWidth / BOX.w, host.clientHeight / BOX.h);
    setScale(fit * (was || 1));
  }
  function focus(list, least = 1.7) {
    const [x, y, w, h] = bounds(list, 12);
    setScale(Math.max(fit * least, Math.min(fit * 5, host.clientWidth / w, host.clientHeight / h)));
    host.scrollTo({ left: (x + w / 2 - BOX.x) * scale - host.clientWidth / 2, top: (y + h / 2 - BOX.y) * scale - host.clientHeight / 2, behavior: 'smooth' });
  }
  new ResizeObserver(refit).observe(host);

  let from = null, dragged = false, spread = 0, picked = '';
  host.addEventListener('pointerdown', (e) => { dragged = false; if (e.pointerType === 'mouse' && e.button === 0) from = [e.clientX, e.clientY, host.scrollLeft, host.scrollTop]; });
  addEventListener('pointermove', (e) => {
    if (!from) return;
    const dx = e.clientX - from[0], dy = e.clientY - from[1];
    if (Math.abs(dx) + Math.abs(dy) > 5) dragged = true;
    if (dragged) host.scrollTo(from[2] - dx, from[3] - dy);
  });
  addEventListener('pointerup', () => { from = null; });
  host.addEventListener('wheel', (e) => { e.preventDefault(); setScale(scale * Math.exp(-Math.max(-90, Math.min(90, e.deltaY)) * 0.004), [e.clientX, e.clientY]); }, { passive: false });
  const two = ([a, b]) => [Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), [(a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2]];
  host.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 2) return;
    e.preventDefault();
    const [far, at] = two(e.touches);
    if (spread) setScale(scale * (far / spread), at);
    spread = far;
  }, { passive: false });
  host.addEventListener('touchend', () => { spread = 0; });
  host.addEventListener('click', (e) => {
    const id = !dragged && e.target.closest('[data-seat]')?.dataset.seat;
    if (!id) return;
    // Ghế còn quá nhỏ so với đầu ngón tay thì phóng to quanh chỗ vừa chạm trước.
    if (matchMedia('(pointer: coarse)').matches && scale < TAP) { picked = ''; return focus([SEAT[id]], TAP / fit); }
    if (e.detail < 2) { picked = id; pick(id); }
  });
  host.addEventListener('dblclick', (e) => {
    const id = e.target.closest('[data-seat]')?.dataset.seat;
    if (!id) return;
    if (picked === id) pick(id); // cú nhấn đầu đã chọn hoặc bỏ ghế, nhấn lại để giỏ vé như cũ
    sit(id);
  });

  return {
    refit, focus, zoom: (k) => (k ? setScale(scale * k) : setScale(fit)),
    title(id) { return dots.get(id); },
    paint({ stateOf, visible, show, text, zone: z }) {
      zone = z;
      for (const s of SEATS) {
        const g = dots.get(s.id), state = stateOf(s), look = `${state} ${visible(s) || state === 'picked' ? '' : 'off'}`;
        if (g.dataset.look !== `${look}${show.id}`) {
          g.dataset.look = `${look}${show.id}`;
          g.setAttribute('class', look);
          g.style.setProperty('--c', TIERS[tierIn(s, show)].color);
          g.children[1].textContent = state === 'sold' ? '×' : s.n;
          g.children[2].textContent = text(s);
        }
      }
      for (const box of $$('[data-box]', svg)) box.classList.toggle('on', box.dataset.box === zone);
    },
  };
}
