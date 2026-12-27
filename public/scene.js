// Không gian sân khấu bằng ảnh 360° chụp sẵn từ mô hình dựng thật (cách chụp lại: README). Mỗi điểm đứng là một khối vuông dán ảnh lên
// sáu mặt, trình duyệt chỉ phải xoay khối đó, nên điện thoại yếu và máy không có WebGL vẫn mượt mà hình vẫn như ảnh chụp.
import { SEAT, SEATS, STAGE, TIERS, tierIn } from './data.js';
import { CHO, GOC, NGOI, VONG } from './anh/goc.js';

export const VIEWS = {
  'Toàn cảnh': 'toan-canh', 'Sân khấu': 'san-khau', 'Khu A1': 'a1', 'Khu A2': 'a2', 'Khu A3 (Lưới)': 'a3', 'Khu A4 – A5': 'a4',
  'Khu B': 'b', 'Khu C': 'c', 'Khu D': 'd', 'Khu E': 'e', 'Trên cao': 'vong',
};
// Góc mở ra khi bấm một ghế thuộc khu đó
const NEAR_ZONE = {
  A1: 'a1', A2: 'a2', 'A3 Lưới': 'a3', 'A4 – A5': 'a4', A6: 'a6', 'A7 – A9': 'a7', 'B1 – B4': 'b1', 'B5 – B6': 'b5', 'B7 – B12': 'b7',
  'Khu C': 'c', 'D1 – D2': 'd1', 'D3 – D10': 'd', 'E0 – E5': 'e0', 'E7 – E12': 'e7',
};
const TOUR = [
  ['san-khau', 'Sân khấu gỗ tròn vươn ra vách núi, bậc thang lượn sóng viền đèn'],
  ['w1', 'Mái kính tròn treo đèn mây, cổng hoa và chậu đèn sao trước sân khấu'],
  ['w6', 'Hàng ghế trắng A4 – A5, lưới A3 bên vách núi và quầy bar'],
  ['s-b2-04', 'Khu B1 – B4 dưới trần đèn lồng nhìn thẳng ra sân khấu'],
  ['s-c-11', 'Khu C trong nhà, nhìn ngang mặt sân khấu'],
  ['s-d9-12', 'Khán đài D3 – D10 dưới mái cam'],
];
const STOP = 6; // giây mỗi chặng
const CHU = { night: 'n', dusk: 'h', day: 'd' };
const RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const calm = matchMedia('(prefers-reduced-motion: reduce)'), touch = matchMedia('(pointer: coarse)');

// ---------- Ảnh ----------
export const photo = (name) => new URL(`./anh/${name}.webp`, import.meta.url).href;
export const shot = (view, light) => { const id = VIEWS[view]; return photo(`${GOC[id].anh ?? id}-${CHU[light]}t`); };
const kept = new Map(); // ảnh đã tải, để quay lại góc cũ là hiện ngay
function load(name) {
  const old = kept.get(name) ?? fetch(photo(name)).then((r) => { if (!r.ok) throw new Error(`Không tải được ảnh ${name} (mã ${r.status}).`); return r.blob(); });
  kept.delete(name); kept.set(name, old); // đưa xuống cuối hàng
  old.catch(() => kept.delete(name));
  if (kept.size > 96) kept.delete(kept.keys().next().value);
  return old;
}
const decode = async (name) => createImageBitmap(await load(name));
const breath = () => new Promise(requestAnimationFrame);

// ---------- Máy ảnh ----------
// Màn hình đứng thì mở rộng góc nhìn để vẫn thấy hai bên.
const fit = (fov, aspect) => (aspect >= 1.25 ? fov : Math.min(84, (Math.atan(Math.tan((fov * RAD) / 2) * Math.min(1.9, 1.25 / aspect)) * 2) / RAD));
// Điểm p trong không gian -> [x, y trên màn hình, số điểm ảnh mỗi mét, khoảng cách]; null nếu ở sau lưng
function project([x, y, z], [ex, ey, ez], yaw, pitch, P, cx, cy) {
  const dx = x - ex, dy = y - ey, dz = z - ez, sy = Math.sin(yaw), oy = Math.cos(yaw), sp = Math.sin(pitch), op = Math.cos(pitch);
  const a = dx * sy - dz * oy, d = a * op + dy * sp;
  return d < 0.4 ? null : [cx + ((dx * oy + dz * sy) / d) * P, cy - ((dy * op - a * sp) / d) * P, P / d, d];
}
// Ghế nhìn thấy được từ một điểm chụp, xếp từ xa tới gần
function inSight(bits, [x, y, z]) {
  const raw = atob(bits), far = (s) => Math.hypot(s.x - x, s.y - y, s.z - z);
  return SEATS.filter((_, i) => (raw.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1).sort((a, b) => far(b) - far(a));
}
const tag = (name, parent) => { const el = document.createElement(name); parent?.append(el); return el; };
function ease(cam, want, k) {
  let moving = false;
  for (const key in want) { const gap = want[key] - cam[key]; if (Math.abs(gap) > 2e-4) { cam[key] += gap * k; moving = true; } else cam[key] = want[key]; }
  return moving;
}

// Đứng một chỗ nhìn quanh. Số đo khớp với dung-hinh/xuong.py: ảnh nào cũng dư mỗi mép 1/66 để không lộ đường nối.
const F = 1024, SIDES = ['', 'rotateY(-90deg)', 'rotateY(90deg)', 'rotateY(180deg)', 'rotateX(-90deg)', 'rotateX(90deg)']; // trước, phải, trái, sau, trên, dưới
const PACK = [[0, 0, 2], [2, 0, 1], [2, 1, 1], [2, 2, 1], [1, 2, 1], [0, 2, 1]]; // ô của từng mặt trong gói nhỏ
// Cỡ thẻ đúng bằng cỡ ảnh thật: máy không có card đồ họa vẽ lớp này theo cỡ thẻ, thẻ nhỏ hơn thì ảnh nét mấy cũng thành răng cưa.
function measure(canvas, width, height) {
  const k = devicePixelRatio;
  canvas.width = width; canvas.height = height;
  canvas.style.cssText = `width: ${width / k}px; height: ${height / k}px; margin: ${-height / 2 / k}px ${-width / 2 / k}px`;
  return k;
}
function paint(canvas, size, image, x, y, s) {
  const m = s / 66;
  canvas.grow = (F * 1.003 * measure(canvas, size, size)) / size;
  canvas.getContext('2d', { alpha: false }).drawImage(image, x + m, y + m, s - 2 * m, s - 2 * m, 0, 0, size, size);
}
function room(id, light, from) {
  const g = GOC[id], cam = { yaw: g.yaw, pitch: g.pitch, fov: g.fov, ...from }, want = { ...cam };
  const el = tag('div'), faces = SIDES.map(() => tag('canvas', el));
  let w = 1, h = 1, P = 1;
  el.className = 'room';
  return {
    id, el, cam, want, eye: g.eye, seats: inSight(g.see, g.eye), levels: ['', 'f', 'c', 'u'], level: 0,
    stretch: () => (2 * P) / faces[0].width, // một điểm của ảnh mặt trước đang bị kéo ra bao nhiêu điểm trên màn hình
    async fill(level) {
      const image = await decode(`${g.anh ?? id}-${CHU[light]}${this.levels[level]}`), s = image.width;
      if (level && !el.isConnected) return image.close(); // khách đã sang góc khác
      if (level === 0) faces.forEach((c, i) => { const [x, y, k] = PACK[i].map((v) => (v * s) / 3); paint(c, (PACK[i][2] * F) / 2, image, x, y, k); });
      if (level === 1 || level === 3) paint(faces[0], Math.round((s * 32) / 33), image, 0, 0, s);
      if (level === 2) { // hàng trên: phải, trái (cỡ a); hàng dưới: sau, trên, dưới (cỡ b)
        const a = s / 2, b = image.height - a, at = [[0, 0, a], [a, 0, a], [0, a, b], [b, a, b], [2 * b, a, b]];
        for (let i = 0; i < 5 && el.isConnected; i++) { const [x, y, k] = at[i]; paint(faces[i + 1], Math.round((k * 32) / 33), image, x, y, k); this.draw(); await breath(); }
      }
      this.draw(); image.close(); // cỡ thẻ vừa đổi, phải đặt lại chỗ ngay trong cùng khung hình
    },
    size(width, height) { w = width; h = height; },
    draw() {
      P = h / 2 / Math.tan((fit(cam.fov, w / h) * RAD) / 2);
      // Từng mặt tự mang trọn phép xoay: gộp bằng preserve-3d thì Chrome bỏ mất mặt nào vắt qua sau lưng máy ảnh.
      const around = `perspective(${P}px) translateZ(${P}px) rotateX(${cam.pitch}rad) rotateY(${cam.yaw - g.yaw}rad) rotateX(${-g.pitch}rad)`;
      faces.forEach((c, i) => { c.style.transform = `${around} ${SIDES[i]} translateZ(${-F / 2}px) scale(${c.grow})`; });
    },
    at: (p) => project(p, g.eye, cam.yaw, cam.pitch, P, w / 2, h / 2),
    turn(dx, dy) { want.yaw -= dx / P; want.pitch = clamp(want.pitch + dy / P, -1.4, 1.4); },
    zoom(k) { want.fov = clamp(want.fov * k, 26, 84); },
    // Quay để điểm p nằm cao hơn tâm hình một đoạn (tính theo nửa chiều cao màn hình)
    look([x, y, z], lift) {
      const dx = x - g.eye[0], dy = y - g.eye[1], dz = z - g.eye[2];
      want.yaw = cam.yaw + wrap(Math.atan2(dx, -dz) - cam.yaw);
      want.pitch = Math.atan2(dy, Math.hypot(dx, dz)) - Math.atan((lift * h) / 2 / P);
    },
    drop() { el.remove(); for (const c of faces) c.width = 0; }, // iPhone giữ bộ nhớ canvas rất lâu nếu không trả ngay
  };
}

// Xoay quanh cả sân từ trên cao: VONG.n ảnh chụp cách đều. Giữa hai ảnh thì nắn ảnh đang hiện theo mặt sàn nên xoay vẫn liền;
// ảnh kế tiếp vẽ lên thẻ thứ hai rồi hiện dần (.ring trong style.css), vì cây và mái cao hơn sàn lệch đi một chút ở mỗi lần đổi ảnh.
// Ba cỡ ảnh: 0 là một ô trong bảng ảnh nhỏ, 1 là ảnh vừa dùng lúc đang xoay, 2 là ảnh lớn dùng khi xoay chậm và khi dừng.
function ring(light, from, live) {
  const { n, w: W, h: H, vua, tam, r, cao, fov, see, cot } = VONG, rim = VONG.vien[CHU[light]], step = (2 * Math.PI) / n, P0 = H / 2 / Math.tan((fov * RAD) / 2), pitch = -Math.atan2(cao, r);
  const cam = { a: 0, x: 0, y: 0, ...from }, want = { ...cam }, el = tag('div'), sights = [];
  const sheets = [0, 1].map(() => { const canvas = tag('canvas', el); return { canvas, pen: canvas.getContext('2d', { alpha: false }), at: 0, level: 0, unit: 1 }; });
  const eyeAt = (a) => [tam[0] + Math.sin(a) * r, tam[1] + cao, tam[2] + Math.cos(a) * r], index = (a) => ((Math.round(a / step) % n) + n) % n;
  const off = (i) => Math.abs(wrap(cam.a - i * step)) / step; // ảnh thứ i lệch hướng đang nhìn mấy nấc
  let w = 1, h = 1, S = 1, small = null, front = sheets[1], next = null; // S: phóng vừa đủ phủ kín màn hình; small: bảng ảnh nhỏ
  el.className = 'room ring'; el.style.background = `linear-gradient(${rim[0]} 30%, ${rim[1]} 70%)`;
  const axes = (yaw) => { const s = Math.sin(yaw), c = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch); return [[c, 0, s], [-s * sp, cp, c * sp], [-s * cp, -sp, c * cp]]; }; // phải, lên, sau
  function bend(a, b) { // ma trận đưa ảnh chụp ở góc a về góc nhìn b, đúng với mọi điểm cao 1,5 m so với sàn
    const A = axes(-a), B = axes(-b), E = eyeAt(a), G = eyeAt(b), k = 1 / (1.5 - E[1]);
    return [[1 / P0, 0, 0], [0, -1 / P0, 0], [0, 0, -1]].map((q) => {
      const v = [0, 1, 2].map((i) => A[0][i] * q[0] + A[1][i] * q[1] + A[2][i] * q[2]), t = v[1] * k;
      v[0] += t * (E[0] - G[0]); v[2] += t * (E[2] - G[2]);
      const o = B.map((axis) => axis[0] * v[0] + axis[1] * v[1] + axis[2] * v[2]);
      return [P0 * o[0], -P0 * o[1], -o[2]];
    });
  }
  const dim = rim.map((color, i) => { const g = front.pen.createLinearGradient(0, i * H, 0, H * (0.15 + 0.7 * i)); g.addColorStop(0, color); g.addColorStop(1, `${color}00`); return g; });
  function put(at, level, image, x, y, iw, ih) { // hai mép trên dưới hoà dần vào nền, vì màn hình đứng cao hơn ảnh
    front.canvas.className = ''; front = sheets.find((s) => s !== front);
    const { canvas, pen } = Object.assign(front, { at, level });
    if (canvas.width !== iw) front.unit = (measure(canvas, iw, ih) * W) / iw;
    pen.setTransform(iw / W, 0, 0, ih / H, 0, 0);
    pen.drawImage(image, x, y, iw, ih, 0, 0, W, H);
    dim.forEach((g, k) => { pen.fillStyle = g; pen.fillRect(0, k * H * 0.85, W, H * 0.15); });
    canvas.className = 'on';
  }
  const file = (i, level) => `vong-${CHU[light]}-${i}${level > 1 ? 'f' : ''}`;
  const busy = [], slow = (touch.matches ? 0.02 : 0.3) * step; // điện thoại mở ảnh lớn chậm, để dừng hẳn mới mở
  async function refine() { // mở sẵn ảnh ở hướng sắp quay tới; máy ảnh tới nơi thì draw() vẽ
    const gap = want.a - cam.a, i = index(live ? cam.a + clamp(gap, -2.5 * step, 2.5 * step) : want.a);
    const level = live && Math.abs(gap) < slow && S * want.z * W * devicePixelRatio > vua ? 2 : 1, has = (s) => s?.at === i && s.level >= level;
    if (busy[level] || has(next) || has(front)) return;
    busy[level] = true;
    const image = await decode(file(i, level)).catch(() => null);
    busy[level] = false;
    if (!image || !el.isConnected) return image?.close();
    if (live && off(i) > 2.6) image.close(); // tải lâu quá, khách đã quay sang hướng khác
    else { next?.image.close(); next = { at: i, level, image }; view.draw(); }
    refine();
  }
  const least = () => Math.min(1, w / (0.8 * W * S)); // màn hình đứng: thu nhỏ thêm cho cả sân lọt vào bề ngang
  const view = {
    id: 'vong', el, cam, want, levels: [''],
    async fill() {
      const i = index(cam.a), image = await decode(file(i, 1));
      put(i, 1, image, 0, 0, image.width, image.height); image.close();
      decode(`vong-${CHU[light]}`).then((all) => { small = all; }).catch(() => {});
    },
    get seats() { const i = index(cam.a); return (sights[i] ??= inSight(see[i], eyeAt(i * step))); },
    size(width, height) { w = width; h = height; S = Math.max(w / W, h / H) * 1.09; cam.z ??= want.z ??= least(); view.zoom(1); },
    draw() {
      if (next && (off(next.at) < (front.level ? off(front.at) : 1.5) || (next.at === front.at && next.level > front.level))) { const { at, level, image } = next; next = null; put(at, level, image, 0, 0, image.width, image.height); image.close(); }
      else if (small && off(front.at) > (front.level ? 2.5 : 0.5)) { const i = index(cam.a), s = small.width / cot, t = (s * H) / W; put(i, 0, small, (i % cot) * s, Math.floor(i / cot) * t, s, t); } // quay nhanh quá, ảnh vừa chưa kịp
      for (const { canvas, at, unit } of sheets) {
        const [p, q, o] = bend(at * step, cam.a);
        canvas.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${S * cam.z}) matrix3d(${[p[0], p[1], 0, p[2], q[0], q[1], 0, q[2], 0, 0, 1, 0, o[0], o[1], 0, o[2]].join()}) scale(${unit})`;
      }
      if (live) refine();
    },
    at: (p) => project(p, eyeAt(cam.a), -cam.a, pitch, P0 * S * cam.z, w / 2 + cam.x, h / 2 + cam.y),
    turn(dx, dy) { want.a -= (dx / w) * 3; view.pan(0, dy); },
    pan(dx, dy) { const X = Math.max(0, S * want.z * W - w) / 2, Y = Math.max(0, S * want.z * H - h) / 2; want.x = clamp(want.x + dx, -X, X); want.y = clamp(want.y + dy, -Y, Y); },
    zoom(k) { const z = clamp(want.z / k, least(), 3), f = z / want.z; want.z = z; want.x *= f; want.y *= f; view.pan(0, 0); },
    rest() { want.a = Math.round(want.a / step) * step; refine(); },
    nearby() { // cả vòng ở cỡ vừa, gần trước; máy tính thì thêm ảnh lớn của mấy góc sát bên
      const beside = (k, level) => Array.from({ length: k }, (_, i) => file(index(cam.a + (i & 1 ? 1 : -1) * ((i >> 1) + 1) * step), level));
      return [...beside(n, 1), ...(touch.matches ? [] : beside(12, 2))];
    },
    look(p, lift) { const [x, y] = view.at(p) ?? [w / 2, h / 2]; view.pan(w / 2 - x, h / 2 - (lift * h) / 2 - y); },
    drop() { el.remove(); for (const { canvas } of sheets) canvas.width = 0; small?.close(); next?.image.close(); },
  };
  return view;
}

// host: thẻ chứa. on: { seat(id), sit(id), hover(id, x, y), tour(i, n, chữ), mode(tên), lost(lý do) }
export function createStage(host, on, { light = 'dusk', quality = 'HIGH' } = {}) {
  const net = tag('canvas'), ink = net.getContext('2d'), keys = new Set(), steer = [0, 0], anchors = new Map();
  let now = null, ticket = 0, shown = 0, mode = 'orbit', active = true, width = 0, height = 0, ratio = 1, raf = 0, last = 0, rate = 18, pace = 16, heavy = false, stop = -1, clock = 0, hopAt = 0, spot = null;
  let state = { sold: new Set(), held: new Set(), selected: new Set(), near: [], byTier: false, show: null, focus: null };
  net.className = 'net'; net.tabIndex = 0; net.setAttribute('aria-label', 'Không gian sân khấu 360°. Phím mũi tên để nhìn quanh, dấu cộng trừ để phóng to thu nhỏ.');
  host.prepend(net);

  // ---------- Đổi góc: ảnh mới hiện dần lên trên, ảnh cũ lùi ra ----------
  async function show(make, ms = 480) {
    const mine = ++ticket, next = make(), wait = setTimeout(() => host.classList.add('busy'), 250);
    try { await next.fill(0); } catch (error) {
      if (mine !== ticket) return;
      if (!now) throw error;
      shown = mine;
      on.lost('Chưa tải được góc nhìn này, hãy kiểm tra mạng rồi thử lại.');
      return;
    } finally { clearTimeout(wait); if (mine === ticket) host.classList.remove('busy'); }
    if (mine !== ticket) return next.drop();
    const old = now, time = calm.matches || !old ? 0 : ms;
    now = next; shown = mine; rate = 18;
    net.before(next.el);
    next.size(width, height); next.draw();
    if (time) {
      next.el.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: time, easing: 'ease-out' });
      net.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], time * 1.4);
      old.el.animate([{ transform: 'none' }, { transform: 'scale(1.14)' }], { duration: time, easing: 'ease-in' }).finished.catch(() => {}).then(() => old.drop());
    } else old?.drop();
    seatsOf = null; wake();
    sharpen(next, mine);
  }
  // Hiện ảnh nhỏ trước rồi nét dần: mặt trước, năm mặt còn lại, cuối cùng là mặt trước cỡ 3K, 4K nếu màn hình đang phải kéo giãn ảnh (điện thoại chỉ khi khách chọn ULTRA).
  const frugal = () => { const c = navigator.connection; return (navigator.deviceMemory ?? 8) <= 2 || (!!c && (c.saveData || /2g|3g/.test(c.effectiveType))); }; // máy ít bộ nhớ hoặc mạng yếu
  const needs = (view, i) => i < view.levels.length && quality !== 'NHẸ' && (i < 2 || quality === 'ULTRA' || !frugal()) && (i < 3 || quality === 'ULTRA' || (!touch.matches && !heavy && view.stretch() * ratio > 1.25));
  async function sharpen(view, mine) {
    if (view.busy) return;
    view.busy = true;
    try { while (mine === ticket && needs(view, view.level + 1)) await view.fill(++view.level); } catch (error) { console.warn(error); } // vẫn còn ảnh nhỏ đang hiện
    view.busy = false;
    if (mine === ticket) ahead();
  }
  // Rảnh tay thì tải trước những ảnh hay cần tiếp theo.
  async function ahead() {
    if (quality === 'NHẸ' || frugal()) return;
    const mine = ticket, small = (id) => `${GOC[id].anh ?? id}-${CHU[light]}`;
    const next = now.id === 'vong' ? now.nearby()
      : mode === 'tour' ? [small(TOUR[(stop + 1) % TOUR.length][0])] : mode === 'walk' ? around().slice(0, 6).map(small) : Object.values(VIEWS).filter((id) => GOC[id]).map(small);
    for (const name of next) { if (mine !== ticket) return; await load(name).catch(() => {}); }
  }
  const setMode = (name) => { if (mode === name) return; mode = name; keys.clear(); steer.fill(0); if (name !== 'sit') spot = null; on.mode(name); };
  const place = (id, from, ms) => show(() => (id === 'vong' ? ring(light, from, quality !== 'NHẸ' && !frugal()) : room(id, light, from)), ms);

  // ---------- Khung hình ----------
  function resize() {
    width = host.clientWidth; height = host.clientHeight;
    if (!width || !height) return;
    ratio = Math.min(2, devicePixelRatio);
    net.width = Math.round(width * ratio); net.height = Math.round(height * ratio); ink.scale(ratio, ratio);
    now?.size(width, height);
    wake();
  }
  const wake = () => { raf ||= requestAnimationFrame(frame); };
  function frame(t) {
    raf = 0;
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
    if (!now || !width) return;
    if (mode === 'tour' && shown === ticket) { // ảnh chặng này tới rồi mới tính giờ
      clock += dt;
      if (!calm.matches) { now.want.yaw += dt * 0.045; now.want.fov -= dt * 0.9; } // lia máy chậm như quay phim
      if (clock > STOP) nextStop();
    }
    if (mode === 'walk') stride(t);
    if (last) pace += (Math.min(80, t - last) - pace) * 0.05;
    if (pace > 28 && now.level === 3 && quality !== 'ULTRA') { heavy = true; now.level = 2; now.fill(1).catch(() => {}); } // máy vẽ không kịp ảnh 4K thì lùi về 2K, từ đó về sau cũng vậy
    const moving = ease(now.cam, now.want, 1 - Math.exp(-dt * rate)) || mode === 'tour' || (mode === 'walk' && (keys.size > 0 || steer[0] || steer[1]));
    draw();
    last = moving && active ? t : 0;
    if (last) wake();
  }
  function draw() {
    now.draw(); paintMarks();
    for (const [el, at] of anchors) {
      if (!el.isConnected) { anchors.delete(el); continue; }
      const p = now.at(at), seen = p && p[0] > -40 && p[0] < width + 40 && p[1] > -20 && p[1] < height + 40;
      el.style.visibility = seen ? '' : 'hidden';
      if (seen) el.style.transform = `translate(clamp(50% + 8px, ${p[0]}px, 100vw - 50% - 8px), ${p[1]}px) translate(-50%, -100%)`; // không để mép màn hình cắt mất chữ
    }
  }

  // ---------- Đánh dấu ghế ngay trên ảnh ----------
  let marked = [], seatsOf = null, inked = false;
  const taken = (s) => state.sold.has(s.id) || state.held.has(s.id);
  function choose() { // ghế nào cần đánh dấu, màu gì: chỉ tính lại khi đổi góc hoặc đổi trạng thái
    if (seatsOf === now.seats) return;
    seatsOf = now.seats;
    marked = seatsOf.map((s) => {
      if (state.focus === s.id) return [s, '#fff', '#191204', 1.5];
      if (state.selected.has(s.id)) return [s, '#ffd778', '#191204', 1.25];
      if (state.byTier) return [s, TIERS[state.show ? tierIn(s, state.show) : s.tier].color, '#fff', taken(s) ? 0 : 1];
      if (mode === 'orbit' && state.near.includes(s.zone)) return taken(s) ? [s, 'rgb(24 16 18 / .72)', '#e0584f', 0.9] : [s, '#f2bd4b', '#191204', 1];
      return null;
    }).filter((m) => m && m[3]);
  }
  function paintMarks() {
    choose();
    if (inked) ink.clearRect(0, 0, width, height);
    inked = marked.length > 0 || mode === 'walk';
    if (!inked) return;
    ink.textAlign = 'center'; ink.textBaseline = 'middle';
    for (const [s, fill, line, k] of marked) {
      const p = now.at([s.x, s.y + 0.62, s.z]);
      if (!p || p[0] < -20 || p[0] > width + 20 || p[1] < -20 || p[1] > height + 20) continue;
      const r = clamp(p[2] * 0.15, 2.4, 15) * k;
      ink.beginPath(); ink.arc(p[0], p[1], r, 0, 7); ink.fillStyle = fill; ink.fill();
      ink.lineWidth = Math.min(2, r / 3); ink.strokeStyle = line; ink.stroke();
      if (r > 8) { ink.fillStyle = line; ink.font = `700 ${Math.round(r * 1.05)}px Inter, sans-serif`; ink.fillText(s.n, p[0], p[1] + 0.5); }
    }
    if (mode === 'walk') for (const id of around()) {
      const p = footOf(id);
      if (!p) continue;
      const r = clamp(p[2] * 0.42, 9, 60);
      ink.beginPath(); ink.ellipse(p[0], p[1], r, r * 0.36, 0, 0, 7); ink.fillStyle = 'rgb(255 255 255 / .22)'; ink.fill(); ink.lineWidth = 2; ink.strokeStyle = 'rgb(255 255 255 / .85)'; ink.stroke();
    }
  }
  function pick(x, y, finger) {
    const box = host.getBoundingClientRect();
    let best = null, score = 1;
    for (const s of now?.seats ?? []) {
      const p = now.at([s.x, s.y + 0.6, s.z]);
      if (!p) continue;
      const far = Math.hypot(p[0] - x + box.left, p[1] - y + box.top) / Math.max(finger ? 20 : 11, p[2] * 0.34);
      if (far < score) { score = far; best = s.id; }
    }
    return best;
  }

  // ---------- Đi dạo: bước giữa các điểm chụp gần nhau ----------
  const NODES = Object.keys(GOC).filter((id) => /^(w\d|s-)/.test(id));
  const gapTo = (id) => { const [x, y, z] = GOC[id].eye, [a, b, c] = now.eye; return [x - a, y - b, z - c]; };
  const around = () => GOC[now.id]?.di ?? []; // những điểm nhìn thấy được từ đây, gần trước
  const footOf = (id) => { const [x, y, z] = GOC[id].eye; return now.at([x, y - (id[0] === 'w' ? 1.5 : 1.05), z]); }; // chỗ đặt chân trên màn hình
  function hop(angle) { // angle: lệch so với hướng đang nhìn, 0 là đi thẳng
    let best = null, least = 1e9;
    for (const id of NODES) {
      if (id === now.id) continue;
      const [x, y, z] = gapTo(id), d = Math.hypot(x, z), off = Math.abs(wrap(Math.atan2(x, -z) - now.cam.yaw - angle));
      if (d < 0.9 || d > 11 || Math.abs(y) > 3.2 || off > 0.95) continue;
      const cost = d * (1 + 2.2 * off * off) + Math.abs(y) * 2;
      if (cost < least) { least = cost; best = id; }
    }
    if (best) step(best);
  }
  const step = (id) => { hopAt = performance.now(); return place(id, { yaw: now.cam.yaw, pitch: now.cam.pitch * 0.6, fov: now.cam.fov }, 420); };
  function stride(t) {
    const ahead = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - steer[1];
    const side = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + steer[0];
    if (shown === ticket && Math.hypot(ahead, side) > 0.35 && t - hopAt > (keys.has('shift') ? 480 : 720)) { hopAt = t; hop(Math.atan2(side, ahead)); }
  }

  // ---------- Điều khiển ----------
  const release = () => { if (mode === 'tour') api.stopTour(); };
  const fingers = new Map();
  let moved = 0, spread = 0, hoverAt = 0, speed = [0, 0], dragAt = 0;
  net.addEventListener('pointerdown', (e) => { net.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); moved = fingers.size === 1 ? 0 : 99; spread = 0; speed = [0, 0]; if (now) Object.assign(now.want, now.cam); on.hover(null); });
  net.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId);
    if (!now) return;
    if (!was) { if (e.pointerType === 'mouse' && mode === 'orbit' && e.timeStamp - hoverAt > 40) { hoverAt = e.timeStamp; const id = pick(e.clientX, e.clientY); net.style.cursor = id ? 'pointer' : ''; on.hover(id, e.clientX, e.clientY); } return; }
    const k = e.pointerType === 'mouse' ? 1.5 : 1, dx = e.clientX - was[0], dy = e.clientY - was[1];
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved < 6) return;
    release();
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()], far = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (spread) now.zoom(spread / far);
      spread = far;
      (now.pan ?? now.turn).call(now, dx / 2, dy / 2);
    } else if (now.pan && (e.buttons & 6 || e.shiftKey)) now.pan(dx, dy); else {
      now.turn(dx * k, dy * k);
      const dt = Math.max(1, e.timeStamp - dragAt); dragAt = e.timeStamp;
      speed = [speed[0] * 0.6 + ((dx * k) / dt) * 0.4, speed[1] * 0.6 + ((dy * k) / dt) * 0.4];
    }
    rate = 26; wake();
  });
  const up = (e) => {
    if (!fingers.delete(e.pointerId) || !now) return;
    spread = 0;
    if (moved < 6 && e.type === 'pointerup') return tap(e);
    // Vuốt rồi thả tay: trôi thêm một đoạn theo đà
    if (!fingers.size) { if (e.timeStamp - dragAt < 60 && !calm.matches) { now.turn(speed[0] * 260, speed[1] * 160); rate = 5; } now.rest?.(); wake(); }
  };
  net.addEventListener('pointerup', up); net.addEventListener('pointercancel', up);
  function tap(e) {
    if (mode === 'orbit') return on.seat(pick(e.clientX, e.clientY, e.pointerType !== 'mouse'));
    if (mode !== 'walk') return;
    const box = host.getBoundingClientRect(), near = around().map((id) => { const p = footOf(id); return [id, p ? Math.hypot(p[0] - e.clientX + box.left, p[1] - e.clientY + box.top) / clamp(p[2] * 0.42, 24, 60) : 9]; }).sort((a, b) => a[1] - b[1])[0];
    if (near?.[1] < 1.2) step(near[0]);
  }
  net.addEventListener('pointerleave', () => on.hover(null));
  net.addEventListener('wheel', (e) => { e.preventDefault(); release(); api.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0014)); }, { passive: false });
  net.addEventListener('contextmenu', (e) => e.preventDefault());
  net.addEventListener('dblclick', (e) => { const id = mode === 'orbit' && pick(e.clientX, e.clientY); if (id) on.sit(id); });
  const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
  addEventListener('keydown', (e) => {
    if (!active || !now || typing(e) || e.ctrlKey || e.metaKey) return;
    const key = e.key.toLowerCase();
    if (mode === 'walk') { if (/^(w|a|s|d|shift|arrow.*)$/.test(key)) { keys.add(key); if (key !== 'shift') e.preventDefault(); wake(); } return; }
    if (document.activeElement !== net) return;
    const [x, y] = { arrowleft: [90, 0], arrowright: [-90, 0], arrowup: [0, 60], arrowdown: [0, -60] }[key] ?? [];
    if (x !== undefined) { e.preventDefault(); release(); now.turn(x, y); now.rest?.(); rate = 9; wake(); }
    if (key === '+' || key === '=') api.zoom(0.85); if (key === '-') api.zoom(1.18);
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  new ResizeObserver(resize).observe(host);

  function nextStop() {
    stop = (stop + 1) % TOUR.length; clock = 0;
    const [id, text] = TOUR[stop];
    place(id, { yaw: GOC[id].yaw - 0.14, fov: 63 }, 1100);
    on.tour(stop, TOUR.length, text);
  }
  const awayFromStage = ([x, y, z]) => Math.hypot(x - STAGE.x, y - 2.02, z - STAGE.z);
  // Ghế nào cũng ngồi thử được: lấy ảnh ở điểm chụp gần nhất cùng tầng, rồi chỉnh góc mở để sân khấu to đúng như nhìn từ chính ghế đó.
  function seatView(id) {
    const s = SEAT[id], eye = [s.x, s.y + 1.12, s.z], from = CHO[NGOI[SEATS.indexOf(s)]], g = GOC[from], k = clamp(awayFromStage(eye) / awayFromStage(g.eye), 0.7, 1.4);
    return [from, { fov: (Math.atan(Math.tan(29 * RAD) * k) * 2) / RAD }, { id: g.ghe, far: Math.hypot(...eye.map((v, i) => v - g.eye[i])) }];
  }

  const api = {
    get mode() { return mode; },
    get spot() { return spot; }, // đang ngồi thử bằng ảnh chụp từ ghế nào, cách ghế của khách bao xa
    view(name) { setMode('orbit'); return place(VIEWS[name]); },
    zone(name) { setMode('orbit'); place(NEAR_ZONE[name]); },
    // Đưa ghế lên nửa trên khung hình, vì thẻ ghế che nửa dưới trên điện thoại.
    face(id) { const s = SEAT[id]; now.look([s.x, s.y + 0.5, s.z], 0.3); rate = 7; wake(); },
    sit(id) { const [from, cam, where] = seatView(id); setMode('sit'); spot = where; place(from, cam); },
    walk() { setMode('walk'); place('w1'); },
    tour() { setMode('tour'); stop = -1; nextStop(); },
    stopTour() { if (mode === 'tour') setMode('orbit'); },
    steer(x, y) { steer[0] = x; steer[1] = y; wake(); },
    zoom(k) { if (!now) return; now.zoom(k); rate = 12; wake(); if (now.level > 1) sharpen(now, ticket); },
    setActive(value) { active = value; if (value) wake(); },
    setSeats(next) { state = { ...state, ...next }; seatsOf = null; wake(); },
    light(name) { light = name; if (now) place(now.id, { ...now.cam }, 900); },
    quality(name) { quality = name; if (now) place(now.id, { ...now.cam }, 0); },
    anchor(el, at) { anchors.set(el, at); wake(); },
    // Khung nhỏ nhìn từ một ghế, dùng khi so sánh hai ghế
    pane(box) {
      let view = null, turn = 0, mine = 0;
      const fresh = () => { if (!view) return; view.size(box.clientWidth, box.clientHeight); view.cam.yaw = view.home + turn; view.draw(); };
      new ResizeObserver(fresh).observe(box);
      return {
        async seat(id) { const me = ++mine, [from, cam] = seatView(id), next = room(from, light, cam); next.home = next.cam.yaw; await next.fill(0); if (me !== mine) return next.drop(); view?.drop(); view = next; box.append(next.el); fresh(); if (quality !== 'NHẸ') next.fill(1).catch(() => {}); },
        turn(x) { turn = x; fresh(); },
      };
    },
  };
  resize();
  api.ready = api.view('Toàn cảnh');
  return api;
}
