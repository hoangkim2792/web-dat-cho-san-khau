import { BRAND, GROUP, PROMOS, SEAT, SEATS, SHOWS, TIERS, ZONES, facts, priceIn, tierIn } from './data.js';
import { $, $$, api, clock, closeModal, copy, day, esc, files, hour, icon, modal, plain, randomId, report, store, toast, vnd } from './ui.js';
import { createPlan } from './plan.js';
import { qrPath, receipt, saveImage, ticketSheet } from './tickets.js';

const session = store.get('session') ?? randomId();
store.set('session', session);
const S = {
  demo: false, mail: false, shows: [], show: null, sold: new Set(), held: new Set(), selected: new Set(), until: 0,
  chip: 'all', q: '', zone: '', tier: '', free: false, find: '', list: false,
  view: 'Toàn cảnh', near: [], focus: null, byTier: false, labels: false, light: store.get('light', 'dusk'), quality: store.get('quality', 'HIGH'), stop: null,
};
let stage = null, plan = null, shot = null;
const wide = matchMedia('(min-width: 1024px)');
const screen = () => document.body.dataset.screen;

// ---------- Ghế ----------
const isFree = (s) => !S.sold.has(s.id) && !S.held.has(s.id);
const stateOf = (s) => (S.selected.has(s.id) ? 'picked' : S.sold.has(s.id) ? 'sold' : S.held.has(s.id) ? 'held' : 'open');
const STATE = { picked: 'Đang chọn', sold: 'Đã đặt', held: 'Đang giữ', open: 'Còn trống' };
const tierOf = (s) => tierIn(s, S.show), priceOf = (s) => priceIn(s, S.show);
const visible = (s) => (!S.zone || s.zone === S.zone) && (!S.tier || tierOf(s) === S.tier) && (!S.free || isFree(s)) && plain(s.id).includes(S.find);
const chip = (s) => `<span class="tier" style="--c:${TIERS[tierOf(s)].color}">${tierOf(s)}</span>`;
const total = () => [...S.selected].reduce((sum, id) => sum + priceOf(SEAT[id]), 0);
const from = () => Math.min(...Object.values(S.show.prices));
const NEAR = {
  'Khu A1': ['A1'], 'Khu A2': ['A2'], 'Khu A3 (Lưới)': ['A3 Lưới'], 'Khu A4 – A5': ['A4 – A5'], 'Khu B': ['B1 – B4', 'B5 – B6', 'B7 – B12'],
  'Khu C': ['Khu C'], 'Khu D': ['D1 – D2', 'D3 – D10'], 'Khu E': ['E0 – E5', 'E7 – E12'],
};
const LABEL = [['Khu A1', [0.7, 2.1, 0.6], 'KHU A1'], ['Khu A2', [-1, 2.6, 2.2], 'KHU A2'], ['Khu A3 (Lưới)', [-10, 1.7, -9.4], 'LƯỚI A3'], ['Khu A4 – A5', [-10.2, 2.2, -5.4], 'A4 – A5'],
  ['Khu B', [0, 3.6, 7], 'KHU B'], ['Khu C', [9.4, 3, -9.6], 'KHU C'], ['Khu D', [12.4, 7.6, -6.6], 'KHÁN ĐÀI D'], ['Khu E', [0.4, 8, 8.6], 'TẦNG E']];

// Máy chủ luôn hết giờ trước đồng hồ trên máy một chút, nên cả lần hỏi ghế lẫn đồng hồ đều gọi hàm này.
function expired() {
  S.until = 0;
  if ($('#buyer')) closeModal();
  toast('Hết thời gian giữ chỗ, các ghế đã được nhả.');
}
function applySeats({ sold, held, mine, msLeft }) {
  if (S.until && !msLeft && S.until < Date.now() + 3000) expired();
  S.until = msLeft ? Date.now() + msLeft : 0;
  const key = JSON.stringify([S.show.id, sold, held, mine]);
  if (key === S.key) return;
  Object.assign(S, { key, sold: new Set(sold), held: new Set(held), selected: new Set(mine) });
  paint();
}
async function refresh() {
  if (!S.show) return;
  const { id } = S.show, status = await api('seats', { showId: id, session });
  if (id === S.show.id) applySeats(status);
}
// Các lần bấm nhanh liên tiếp được xếp hàng để không mất ghế nào.
let queue = Promise.resolve(), waiting = 0;
function change(next) {
  waiting++;
  queue = queue.then(async () => {
    const { id } = S.show;
    try {
      const status = await api('holds', { showId: id, session, seats: next([...S.selected]) });
      if (id === S.show.id) applySeats(status);
      return true;
    }
    catch (error) { report(error); await refresh().catch(() => {}); return false; }
    finally { waiting--; }
  });
  return queue;
}
async function toggle(id) {
  await queue;
  const s = SEAT[id], adding = !S.selected.has(id);
  if (adding && !isFree(s)) return toast(`Ghế ${id} ${S.sold.has(id) ? 'đã đặt' : 'đang có khách giữ'}.`);
  if (await change((now) => (adding ? [...now, id] : now.filter((x) => x !== id)))) toast(adding ? `Đã thêm ghế ${id} (${tierOf(s)}) vào giỏ vé.` : `Đã bỏ ghế ${id}.`);
}
// Ghế đẹp: hạng cao trước, rồi gần sân khấu và ít lệch góc.
function best(count) {
  const rank = Object.keys(TIERS), pool = (s) => s && isFree(s) && !S.selected.has(s.id) && (!S.zone || s.zone === S.zone) && (!S.tier || tierOf(s) === S.tier);
  const runs = SEATS.map((_, i) => SEATS.slice(i, i + count)).filter((run) => run.length === count && run.every((s) => pool(s) && s.row === run[0].row));
  if (!runs.length) return toast(count > 1 ? `Không còn ${count} ghế liền nhau theo bộ lọc này.` : 'Không còn ghế trống theo bộ lọc này.');
  const score = ([s]) => { const f = facts(s); return rank.indexOf(tierOf(s)) * 100 + f.far + f.angle * 0.12; };
  const run = runs.reduce((a, b) => (score(b) < score(a) ? b : a));
  change((now) => [...now, ...run.map((s) => s.id)]).then((ok) => { if (ok) { toast(`Đã chọn ghế ${run.map((s) => s.id).join(', ')}.`); if (screen() === 'map' && !S.list) plan.focus(run, 2.2); } });
}

// ---------- Vẽ giao diện ----------
function paint() {
  if (!S.show) return;
  const n = S.selected.size, sum = total();
  $('#cart').hidden = !n;
  $('#cart').textContent = `${n} ghế • ${vnd(sum)}`;
  const free = SEATS.filter(isFree).length;
  $('#left').innerHTML = `<b>${free}</b>/${SEATS.length} trống`;
  const names = Object.keys(S.show.prices);
  $('#prices').innerHTML = names.map((name) => { const list = SEATS.filter((s) => tierOf(s) === name); return `<button data-tier="${name}" class="${S.tier === name ? 'on' : ''}" style="--c:${TIERS[name].color}"><i></i><span><b>${name}</b><small>${TIERS[name].note} • Còn ${list.filter(isFree).length} ghế</small></span><b class="price">${vnd(S.show.prices[name])}</b></button>`; }).join('');
  $('#zones').innerHTML = ['', ...ZONES].map((z) => { const left = SEATS.filter((s) => (!z || s.zone === z) && isFree(s)).length; return `<button data-zone="${z}" class="${S.zone === z ? 'on' : ''}">${z || 'Tất cả'}<small>${left ? `${left} trống` : 'Hết chỗ'}</small></button>`; }).join('');
  $('#all-zones').hidden = !S.zone;
  $('#foot').innerHTML = `<div>${n ? `<small>${n} ghế: ${[...S.selected].join(', ')}</small><b class="price">${vnd(sum)}</b>` : `<small>Giá vé từ, đã gồm 01 đồ uống</small><b class="price">${vnd(from())}</b>`}</div>
    <button class="cta gold" ${n ? 'data-act="checkout"' : 'data-best="2"'}>${n ? 'Đặt vé và thanh toán' : 'Gợi ý ghế đẹp'}</button>`;
  $('#dock').innerHTML = `<button data-act="map">${icon('map')}Sơ đồ 2D</button><button data-act="by-tier" aria-pressed="${S.byTier}">${icon('layers')}Hạng vé</button>
    <span><small>${n ? `${n} ghế` : 'Giá vé từ'}</small><b class="price">${vnd(n ? sum : from())}</b></span><button class="cta gold" ${n ? 'data-act="checkout"' : 'data-act="map"'}>Đặt vé</button>`;
  $('#tiers').innerHTML = names.map((name) => `<li style="--c:${TIERS[name].color}">${name} <b>${vnd(S.show.prices[name])}</b></li>`).join('');
  $('#tiers').hidden = !S.byTier;
  $('#map [data-act=free]').setAttribute('aria-pressed', S.free);
  plan?.paint({ stateOf, visible, show: S.show, zone: S.zone, text: (s) => `${s.id} (${s.zone} • ${tierOf(s)} • ${vnd(priceOf(s))}), ${STATE[stateOf(s)].toLowerCase()}` });
  paintList();
  paintCard();
  paintPlay();
  paint3d();
}
const paint3d = () => stage?.setSeats({ sold: S.sold, held: S.held, selected: S.selected, near: S.near, byTier: S.byTier, show: S.show, focus: stage.mode === 'orbit' ? S.focus : null });

function paintList() {
  $('#list').innerHTML = !S.list ? '' : SEATS.filter(visible).map((s) => { const state = stateOf(s), off = state === 'sold' || state === 'held'; return `<div class="${state}" style="--c:${TIERS[tierOf(s)].color}"><span><b>${s.id}</b> <small>${s.zone}</small><br><small>~${facts(s).far}m • ${off ? STATE[state] : vnd(priceOf(s))}</small></span>
    <button class="round" data-sit="${s.id}" aria-label="Ngồi thử ghế ${s.id}">${icon('eye')}</button><button class="pill ${state === 'picked' ? 'gold' : ''}" data-pick="${s.id}" ${off ? 'disabled' : ''}>${off ? 'Hết' : state === 'picked' ? 'Bỏ' : 'Chọn'}</button></div>`; }).join('') || '<p class="muted">Không có ghế phù hợp bộ lọc.</p>';
}

function paintCard() {
  const s = SEAT[S.focus], card = $('#card');
  card.hidden = !s || screen() !== 'scene' || (stage && stage.mode !== 'orbit');
  $('#spot').hidden = card.hidden || !stage;
  if (card.hidden) return;
  const f = facts(s), state = stateOf(s), off = state === 'sold' || state === 'held';
  $('#spot').innerHTML = `<b>Ghế ${s.id} • ${tierOf(s)}</b><span>${vnd(priceOf(s))} ${STATE[state]}</span>`;
  stage?.anchor($('#spot'), [s.x, s.y + 1.35, s.z]);
  card.innerHTML = `<header><h2>${s.id}</h2>${chip(s)}<span class="price">${vnd(priceOf(s))}</span><button class="round" data-act="unfocus" aria-label="Đóng thẻ ghế">${icon('x')}</button></header>
    <p class="muted">Khu ${s.zone.replace('Khu ', '')} • ~${f.far}m • ${f.space} • gồm 01 đồ uống</p>
    <div class="acts"><button class="pill" data-sit="${s.id}">${icon('eye')}Ngồi thử 360°</button><button class="pill" data-compare="${s.id}" aria-label="So sánh ghế ${s.id}">${icon('swap')}</button><button class="pill" data-pick="${s.id}" ${off ? 'disabled' : ''}>${off ? STATE[state] : state === 'picked' ? 'Bỏ chọn' : '+ Chọn'}</button></div>
    <button class="cta gold" data-book="${s.id}" ${off ? 'disabled' : ''}>Đặt ghế ${s.id} và thanh toán</button>`;
}

function paintPlay() {
  const mode = stage?.mode ?? 'orbit', play = $('#play');
  document.body.dataset.mode = mode;
  play.hidden = mode === 'orbit';
  $('#pad').hidden = mode !== 'walk';
  $('#hint').hidden = mode !== 'sit' && mode !== 'walk';
  $('#hint').textContent = mode === 'walk' ? (wide.matches ? 'Bấm vòng tròn trên sàn hoặc phím W A S D để đi, kéo chuột để nhìn quanh' : 'Chạm vòng tròn trên sàn hoặc kéo cần tròn để đi, vuốt để nhìn quanh') : `${wide.matches ? 'Kéo chuột để nhìn quanh 360°, cuộn để phóng nhẹ' : 'Vuốt màn hình để nhìn quanh 360°'}${stage?.spot?.far > 0.3 ? `. Ảnh chụp từ ghế ${stage.spot.id}, cách ghế này ${stage.spot.far.toFixed(1).replace('.', ',')} m` : ''}`;
  const out = `<button class="pill" data-act="leave">${icon('back')}Thoát</button>`;
  if (mode === 'tour' && S.stop) play.innerHTML = `<span><b>Tour ${S.stop[0] + 1}/${S.stop[1]}</b> ${S.stop[2]}</span><i style="--n:${(S.stop[0] + 1) / S.stop[1]}"></i><button class="pill" data-act="leave">Dừng</button>`;
  if (mode === 'walk') play.innerHTML = `${out}<b>Đi dạo 360°</b>`;
  if (mode === 'sit') {
    const s = SEAT[S.focus], f = facts(s), state = stateOf(s), off = state === 'sold' || state === 'held';
    play.innerHTML = `${out}<span><b>Ghế ${s.id}</b> ${chip(s)} <b class="price">${vnd(priceOf(s))}</b></span><span class="muted">~${f.far}m • Cao +${f.high}m • ${f.angle}° • ${f.space}</span>
      <button class="pill" data-compare="${s.id}">${icon('swap')}So sánh</button><button class="pill gold" data-pick="${s.id}" ${off ? 'disabled' : ''}>${off ? STATE[state] : state === 'picked' ? 'Bỏ chọn' : '+ Chọn ghế này'}</button>`;
  }
}

function paintTop() {
  const { title, start, end, special } = S.show;
  $('#picker').innerHTML = `${poster(S.show)}<span><b>${esc(title)}</b><small>${day(start)}</small></span>`;
  $('#hero p').textContent = `${BRAND.place} • ${BRAND.slogan}`;
  $('#hero h1').textContent = title;
  const time = `${day(start)} • ${hour(start)} – ${hour(end)}`;
  $('#hero time').textContent = time;
  $('#map h2').innerHTML = `${esc(title)}${special ? ' <span class="tag">Show đặc biệt</span>' : ''} <span class="tag">Đang mở bán</span>`;
  $('#map time').textContent = time;
  document.title = `${title} | ${BRAND.name}`;
}

const poster = (show) => { const i = SHOWS.findIndex((s) => s.id === show.id); return `<span class="poster" style="--h:${[265, 335, 12, 205, 295, 350, 225, 180][i % 8]}"><b>${show.id.slice(8)}</b><i>${esc(show.title)}</i></span>`; };
const month = (show) => show.id.slice(0, 7);
const chips = () => [['all', `Tất cả`], ['special', 'Đặc biệt'], ['normal', 'Show thường'], ['free', 'Còn vé'], ...[...new Set(S.shows.map(month))].map((m) => [m, `T${+m.slice(5)}/${m.slice(2, 4)}`])]
  .map(([id, label]) => `<button data-chip="${id}" class="${S.chip === id ? 'on' : ''}">${label}</button>`).join('');
const found = () => S.shows.filter((s) => ({ all: true, special: s.special, normal: !s.special, free: s.available > 0 })[S.chip] ?? month(s) === S.chip).filter((s) => plain(`${s.title} ${day(s.start)}`).includes(plain(S.q)));
function paintShows() {
  $('#drop-title').textContent = `Lịch diễn (${S.shows.length} đêm nhạc)`;
  $('#show-chips').innerHTML = chips();
  $('#show-list').innerHTML = found().map((s) => `<button data-show="${s.id}" class="${s.id === S.show?.id ? 'on' : ''}">${poster(s)}<span><b>${esc(s.title)}</b><small>${day(s.start)} • ${hour(s.start)} – ${hour(s.end)}</small><small class="price">${s.available ? `Từ ${vnd(Math.min(...Object.values(s.prices)))} • gồm 01 đồ uống` : 'Hết vé'}</small></span></button>`).join('') || '<p class="muted">Không có đêm nhạc phù hợp.</p>';
}

// ---------- Màn hình ----------
const PAGES = {
  shows: () => `<header><h1>Lịch diễn</h1><p class="muted">${S.shows.length} đêm nhạc tại ${BRAND.place}. Chọn đêm rồi chọn ghế trên không gian 3D.</p></header>
    <div class="chips">${chips()}</div><div class="cards">${found().map((s) => `<article class="${s.id === S.show.id ? 'on' : ''}">${poster(s)}<div><p>${s.special ? '<span class="tag">Show đặc biệt</span>' : ''}<span class="tag">${s.available ? 'Đang mở bán' : 'Hết vé'}</span></p>
      <h3>${esc(s.title)}</h3><p><b>${day(s.start)}</b><br><span class="muted">Diễn ${hour(s.start)} – ${hour(s.end)} • Soát vé 15:00 – 20:00</span></p>
      <p class="prices">${Object.entries(s.prices).map(([name, p]) => `<span style="--c:${TIERS[name].color}">${name} ${vnd(p)}</span>`).join('')}</p>
      <button class="cta ${s.id === S.show.id ? '' : 'gold'}" data-show="${s.id}">${s.id === S.show.id ? 'Đang xem trên 3D' : 'Chọn ghế đêm này'}</button></div></article>`).join('') || '<p class="muted">Không có đêm nhạc phù hợp.</p>'}</div>`,
  about: () => `<header><h1>${BRAND.name}</h1><p>${BRAND.about}</p></header>
    <div class="gallery" ${stage ? '' : 'hidden'}>${['Sân khấu', 'Khu A1', 'Khu A3 (Lưới)', 'Khu A4 – A5', 'Khu B', 'Khu C', 'Khu D', 'Khu E'].map((v) => `<button data-view="${v}"><img data-shot="${v}" src="${stage ? shot(v, S.light) : ''}" width="480" height="300" loading="lazy" alt=""><span>${v}</span></button>`).join('')}</div>
    <div class="cards two"><article><div><h3>Trước khi đến</h3><p><b>${BRAND.hours}</b></p><ul>${BRAND.rules.map((r) => `<li>${r}</li>`).join('')}</ul></div></article>
    <article><div><h3>Liên hệ</h3><p>${BRAND.address}</p>${contacts()}</div></article></div>`,
  tickets: () => `<header><h1>Vé của tôi</h1><p class="muted">Tra cứu bằng mã đơn cùng số điện thoại hoặc email đã đặt.</p></header>
    <form id="lookup"><label>Mã đơn<input id="look-code" name="code" required maxlength="20" placeholder="SK1234567" autocomplete="off"></label><label>Số điện thoại hoặc email<input id="look-contact" name="contact" required maxlength="120"></label><button class="cta gold">Tra cứu vé</button></form>
    <h3>Đơn đặt trên máy này</h3><div class="orders">${store.get('orders', []).map((o) => `<button data-order="${esc(o.code)}" data-contact="${esc(o.phone)}"><b>${esc(o.code)}</b><span>${esc(o.title)}<small>${day(o.start)}</small></span></button>`).join('')
      || '<p class="muted">Chưa có đơn nào.</p>'}</div><div class="acts"><button class="pill gold" data-act="map">Chọn ghế ngay</button><button class="pill" data-act="sample">Xem mẫu vé</button></div>`,
  staff: () => '<p class="muted">Đang mở…</p>',
};
const contacts = () => `<p class="contacts">${BRAND.hotline.map((n) => `<a class="pill" href="tel:${n.replaceAll(' ', '')}">${icon('phone')}${n}</a>`).join('')}${[['Messenger', BRAND.messenger], ['Zalo', BRAND.zalo]].map(([name, url]) => (url ? `<a class="pill" href="${esc(url)}" target="_blank" rel="noopener">${icon('chat')}${name}</a>` : '')).join('')}</p>`;

// Trang có địa chỉ riêng, để đánh dấu trang hoặc gửi cho nhân viên
const PLACES = { ve: 'tickets', 'noi-bo': 'staff' };
async function go(name) {
  document.body.dataset.screen = name;
  const place = Object.keys(PLACES).find((k) => PLACES[k] === name) ?? S.show?.id;
  if (place) history.replaceState(null, '', `#${place}`);
  closePops();
  for (const b of $$('[data-go]')) b.classList.toggle('on', b.dataset.go === name && b.closest('.seg'));
  $('#to-map').innerHTML = name === 'map' ? `${icon('x')}Đóng sơ đồ` : `${icon('map')}Sơ đồ 2D`;
  $('#to-map').classList.toggle('gold', name === 'map');
  if (name !== 'scene' && stage && stage.mode !== 'orbit') leave();
  stage?.setActive(name === 'scene' || (wide.matches && name === 'map'));
  if (name === 'map') plan.refit();
  if (PAGES[name]) {
    $('#page').innerHTML = PAGES[name]();
    $('#page').scrollTop = 0;
    if (name === 'staff') await (await import('./staff.js')).openStaff($('#page'), S.demo);
  }
  paintCard();
}
function closePops(keep) {
  for (const [id, button] of [['drop', '#picker'], ['options', '[data-act=options]'], ['menu', '[data-act=menu]']]) if (id !== keep) { $(`#${id}`).hidden = true; $(button).setAttribute('aria-expanded', 'false'); }
}
function pop(id, button, fill) {
  const el = $(`#${id}`), open = el.hidden;
  closePops();
  if (!open) return;
  if (fill) el.innerHTML = fill();
  el.hidden = false;
  button.setAttribute('aria-expanded', 'true');
}
async function openShow(id) {
  const show = S.shows.find((s) => s.id === id);
  const status = await api('seats', { showId: id, session });
  Object.assign(S, { show, key: '', focus: null, tier: '' });
  if (location.hash.slice(1) !== id) history.replaceState(null, '', `#${id}`);
  paintTop(); paintShows(); applySeats(status);
}

// ---------- 3D ----------
function trouble(title, advice, { message }, more = '') {
  $('#veil').hidden = false;
  $('#veil').innerHTML = `<b>${title}</b><p role="alert">${advice}</p><div class="acts"><button class="pill gold" data-act="reload">Thử lại</button>${more}</div><small class="muted">Chi tiết: ${esc(message)}</small>`;
}
const loading = () => $('#veil [role=status]'); // không có khi khung này đang báo lỗi
async function start3d() {
  try {
    const slow = new Promise((_, fail) => setTimeout(() => fail(new Error('Mạng tải ảnh quá lâu.')), 40_000));
    const scene = await Promise.race([import('./scene.js'), slow]);
    const made = scene.createStage($('#stage'), {
      seat: onSeat, sit, mode: () => { paintPlay(); paintCard(); paint3d(); }, tour: (...stop) => { S.stop = stop; paintPlay(); }, lost: toast,
      hover: (id, x, y) => { const tip = $('#tip'), s = S.show && SEAT[id]; tip.hidden = !s || id === S.focus; if (s) { tip.innerHTML = `<b>Ghế ${id} • ${tierOf(s)}</b><span>${vnd(priceOf(s))} ${STATE[stateOf(s)]}</span>`; tip.style.transform = `translate(clamp(50% + 8px, ${x}px, 100vw - 50% - 8px), ${y - 14}px) translate(-50%, -100%)`; } },
    }, { light: S.light, quality: S.quality });
    await Promise.race([made.ready, slow]);
    stage = made; ({ shot } = scene);
    if (loading()) $('#veil').hidden = true;
    if (screen() !== 'scene') stage.setActive(false);
    $('#labels').innerHTML = LABEL.map(([view, , text]) => `<button data-view="${view}">${text}</button>`).join('');
    $$('#labels button').forEach((b, i) => stage.anchor(b, LABEL[i][1]));
    if (S.show) paint(); else paint3d();
    $('#thumbs').innerHTML = Object.keys(scene.VIEWS).filter((v) => v !== 'Trên cao').map((v) => `<button data-view="${v}" class="${v === S.view ? 'on' : ''}"><img data-shot="${v}" src="${shot(v, S.light)}" alt=""><span>${v}</span></button>`).join('');
  } catch (error) { console.error(error); trouble('Chưa mở được không gian 3D', 'Hãy kiểm tra mạng rồi bấm Thử lại. Bạn vẫn chọn ghế và đặt vé trên sơ đồ 2D được.', error, '<button class="pill" data-act="map">Chọn ghế trên sơ đồ 2D</button>'); }
}
const need3d = () => (stage && S.show) || toast('Không gian 3D chưa sẵn sàng, vui lòng chờ một chút.');
const orbit = () => (S.view || !S.near.length ? stage.view(S.view || 'Toàn cảnh') : stage.zone(S.near[0]));
function look(view) {
  if (!need3d()) return;
  if (screen() !== 'scene') go('scene');
  Object.assign(S, { view, near: NEAR[view] ?? [], focus: null });
  orbit();
  near(view);
}
function near(text) {
  for (const b of $$('[data-view]')) b.classList.toggle('on', b.dataset.view === S.view && !b.closest('#labels'));
  const home = S.view === 'Toàn cảnh';
  document.body.dataset.near = home ? '' : '1';
  $('#near').hidden = home;
  $('#near span').innerHTML = `<b>${text}</b>${S.near.length ? ' Nhấn ghế bất kỳ để chọn mua' : ''}`;
  paintCard(); paint3d();
}
function onSeat(id) {
  if (!S.show) return;
  if (!id) { S.focus = null; paintCard(); return paint3d(); }
  const { zone } = SEAT[id];
  if (S.near.includes(zone)) { S.focus = id; $('#tip').hidden = true; if (!wide.matches) stage.face(id); paintCard(); return paint3d(); }
  Object.assign(S, { view: '', near: [zone], focus: null });
  orbit();
  near(`Khu ${zone.replace('Khu ', '')}`);
}
function sit(id) {
  if (!need3d()) return;
  S.focus = id ?? S.focus ?? [...S.selected][0] ?? 'A1-10';
  if ($('#modal').open) closeModal();
  if (screen() !== 'scene') go('scene');
  $('#tip').hidden = true;
  stage.sit(S.focus);
  paintPlay(); paintCard();
}
function leave() {
  stage.stopTour();
  if (!S.near.length) S.focus = null;
  orbit(); paintCard(); paint3d();
}

function compare(a = S.focus ?? 'A1-10', b) {
  if (!need3d()) return;
  const pair = [a, b ?? (a === 'D5-10' ? 'A1-10' : 'D5-10')];
  const options = (id) => ZONES.map((z) => `<optgroup label="${z}">${SEATS.filter((s) => s.zone === z).map((s) => `<option ${s.id === id ? 'selected' : ''}>${s.id}</option>`).join('')}</optgroup>`).join('');
  const el = modal('So sánh góc nhìn từ hai ghế', `<div class="pair">${pair.map((id, i) => `<section><div class="pane"></div><label class="row">Ghế ${i + 1}<select id="seat-${i}" data-side="${i}">${options(id)}</select></label>
    <label class="row">Quay đầu<input id="turn-${i}" data-side="${i}" type="range" min="-0.84" max="0.84" step="0.02" value="0"></label><div></div></section>`).join('')}</div>`, 'compare');
  const panes = $$('.pane', el).map((box) => stage.pane(box));
  const draw = (i) => {
    const id = pair[i], s = SEAT[id], f = facts(s), state = stateOf(s), off = state === 'sold' || state === 'held';
    $$('section', el)[i].lastChild.innerHTML = `<dl><div><dt>Khoảng cách</dt><dd>~${f.far}m</dd></div><div><dt>Cao độ, góc lệch</dt><dd>+${f.high}m • ${f.angle}°</dd></div><div><dt>Không gian</dt><dd>${f.space}</dd></div><div><dt>Giá vé</dt><dd>${chip(s)} ${vnd(priceOf(s))}</dd></div></dl>
      <div class="acts"><button class="pill" data-sit="${id}">${icon('eye')}Ngồi thử 360°</button><button class="pill gold" data-pick="${id}" ${off ? 'disabled' : ''}>${off ? STATE[state] : state === 'picked' ? 'Bỏ chọn' : 'Chọn mua ghế này'}</button></div>`;
  };
  const seat = (i) => { draw(i); panes[i].seat(pair[i]).catch(report); };
  el.oninput = ({ target }) => { const i = target.dataset.side; if (i === undefined) return; if (target.type === 'range') panes[i].turn(+target.value); else { pair[i] = target.value; seat(i); } };
  el.redraw = () => [0, 1].forEach(draw);
  [0, 1].forEach(seat);
}

const optionsPanel = () => `<div class="row">Đồ họa<div class="seg">${['ULTRA', 'HIGH', 'NHẸ'].map((q) => `<button data-quality="${q}" class="${S.quality === q ? 'on' : ''}">${q}</button>`).join('')}</div></div>
  <div class="acts"><button class="pill" data-act="near">${icon('plus')}Phóng to</button><button class="pill" data-act="far">${icon('minus')}Thu nhỏ</button></div>
  <button class="line" data-act="labels" aria-pressed="${S.labels}">${icon('tag')}Nhãn khu trên 3D<b>${S.labels ? 'Bật' : 'Tắt'}</b></button><button class="line" data-act="zen">${icon('hide')}Ẩn toàn bộ giao diện</button><button class="line" data-act="home">${icon('reset')}Đặt lại góc mặc định</button>
  <p class="muted">NHẸ tải nhanh, ít tốn dữ liệu di động. ULTRA luôn tải ảnh 3K, 4K, hợp khi phóng to.</p>`;
const menuPanel = () => `<h3>Tìm và chọn ghế nhanh</h3><form id="quick"><input id="quick-seat" name="seat" placeholder="Mã ghế, ví dụ A1-10" aria-label="Mã ghế" maxlength="8" autocomplete="off"><button class="pill gold">Xem ghế</button></form>
  <div class="grid">${[['map', 'map', 'Sơ đồ 2D'], ['list', 'menu', 'Danh sách ghế'], ['pair', 'star', '2 ghế liền'], ['only-free', 'eye', 'Chỉ ghế trống']].map(([act, i, text]) => `<button data-act="${act}">${icon(i)}${text}</button>`).join('')}</div>
  <h3>Điều hướng</h3><div class="grid"><button data-go="scene">${icon('cube')}Khám phá 3D</button><button data-go="shows">${icon('calendar')}Lịch diễn</button><button data-go="tickets">${icon('tag')}Vé của tôi</button><button data-go="about">${icon('star')}Giới thiệu</button></div>
  <h3>Không gian 3D</h3><div class="grid"><button data-act="home">${icon('cube')}Toàn cảnh</button><button data-act="tour">${icon('play')}Tour tự động</button><button data-act="walk">${icon('walk')}Đi dạo 360°</button><button data-view="Trên cao">${icon('top')}Từ trên cao</button><button data-act="compare">${icon('swap')}So sánh 2 ghế</button><button data-act="labels">${icon('tag')}Nhãn khu: ${S.labels ? 'Bật' : 'Tắt'}</button></div>
  <div class="row">Đồ họa<div class="seg">${['ULTRA', 'HIGH', 'NHẸ'].map((q) => `<button data-quality="${q}" class="${S.quality === q ? 'on' : ''}">${q}</button>`).join('')}</div></div>
  <button class="line" data-act="help">${icon('chat')}Hỗ trợ khách hàng</button><button class="line" data-act="staff">${icon('chart')}Đăng nhập Sale / CTV</button>`;

// ---------- Đặt vé ----------
async function checkout() {
  if (!S.selected.size) return go('map');
  const typed = store.get('buyer', {});
  const price = (promo) => api('quote', { showId: S.show.id, session, promo });
  const q = await price(typed.promo).catch(() => price());
  const el = modal('Xác nhận giữ chỗ và thanh toán', `<p class="muted">${esc(S.show.title)}<br>${day(S.show.start)} • ${hour(S.show.start)} • ${BRAND.place}</p>
    <p class="hold">Thời gian giữ ghế còn lại ${timer(S.until)}</p>
    <form id="buyer"><h3>Ghế đã chọn (${q.items.length})</h3><p class="picked">${q.items.map((i) => `<button type="button" class="pill" data-drop="${i.id}" aria-label="Bỏ ghế ${i.id}">${i.id}${icon('x')}</button>`).join('')}</p>
      <p class="muted">${q.items.length} vé vào cổng và 01 mã nước (${q.items.length} ly).</p>
      <label>Mã ưu đãi<span class="row"><input id="buy-promo" name="promo" maxlength="20" placeholder="Ví dụ ${Object.keys(PROMOS)[0]}" autocomplete="off"><button type="button" class="pill" data-act="promo">Áp dụng</button></span></label>
      <label>Họ và tên (tuỳ chọn)<input id="buy-name" name="name" autocomplete="name" maxlength="80"></label>
      <label>Số điện thoại *<input id="buy-phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" required maxlength="20" placeholder="09xx xxx xxx"></label>
      <label>Email nhận vé (tuỳ chọn)<span class="row"><input id="buy-email" name="email" type="email" autocomplete="email" maxlength="120"><button type="button" class="pill" data-act="gmail">@gmail.com</button></span></label>
      <div id="quote">${receipt(q)}</div><p class="muted">Đặt từ ${GROUP.seats} ghế tự giảm ${GROUP.percent}%.${store.get('ref', '') ? ` Mã giới thiệu: ${esc(store.get('ref'))}.` : ''}</p>
      <p class="error" role="alert"></p><button class="cta gold">Tạo mã VietQR thanh toán</button></form>`, 'order');
  for (const [key, value] of Object.entries(typed)) $(`[name=${key}]`, el).value = value;
}
const timer = (until) => `<b class="timer" data-until="${until}">${clock(until - Date.now())}</b>`;
let watching;
function payment(order) {
  clearInterval(watching);
  S.order = order;
  if (order.status === 'paid') return tickets(order);
  if (order.status !== 'pending') {
    const text = { expired: 'Hết thời gian giữ chỗ nên ghế đã được nhả. Nếu bạn đã chuyển khoản, hãy liên hệ hỗ trợ kèm mã đơn.', refund: 'Tiền đã nhận nhưng chưa xuất được vé. Nhân viên sẽ liên hệ để đổi ghế hoặc hoàn tiền.', cancelled: 'Đơn này đã được huỷ.' }[order.status];
    return modal(`Đơn ${order.code}`, `<p>${text}</p>${contacts()}${receipt(order)}`);
  }
  const { pay } = order, line = (name, value, raw = value) => `<li><span>${name}</span><b>${esc(value)}</b><button type="button" class="round" data-copy="${esc(raw)}" aria-label="Sao chép ${name.toLowerCase()}">${icon('copy')}</button></li>`;
  modal('Quét mã để thanh toán', `<p class="hold">Đơn <b>${order.code}</b>, giữ chỗ còn ${timer(Date.now() + order.msLeft)}</p>
    <div class="pay"><svg class="qr" xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="0 0 200 200" role="img" aria-label="Mã VietQR chuyển khoản"><rect width="200" height="200" rx="12" fill="#fff"/>${qrPath(pay.qr, 8, 8, 184)}</svg>
    <ul class="bank">${line('Ngân hàng', pay.name || `Mã BIN ${pay.bin}`)}${line('Số tài khoản', pay.account)}${line('Chủ tài khoản', pay.owner)}${line('Số tiền', vnd(order.total), order.total)}${line('Nội dung', pay.note)}</ul></div>
    <p class="muted" role="status">Mở app ngân hàng, quét mã và giữ nguyên nội dung. Vé tự hiện ở đây sau khi tiền về.</p>
    <div class="acts"><button class="pill" data-act="save">Lưu ảnh mã QR</button>${pay.url ? `<a class="pill" href="${esc(pay.url)}" target="_blank" rel="noopener">Mở trang thanh toán payOS</a>` : ''}</div>
    ${S.demo ? `<div class="demo"><p>Bản chạy thử: tài khoản trên là giả, đừng chuyển tiền thật.</p><button class="cta gold" data-pay="${order.code}">Giả lập đã chuyển khoản</button></div>` : ''}<p class="error" role="alert"></p>`, 'order');
  watching = setInterval(async () => {
    if (!$('#modal').open || $('#modal').dataset.kind !== 'order') return clearInterval(watching);
    const now = await api('lookup', { code: order.code, contact: order.phone }).catch(() => null);
    if (now && now.status !== 'pending') { payment(now); refresh().catch(() => {}); }
  }, 3000);
}
function tickets(order) {
  S.order = order;
  modal(`Vé của bạn • ${order.code}`, `<p class="muted">Đưa mã QR hoặc mã vạch cho nhân viên soát vé.${S.mail && order.email ? ` Vé cũng đã gửi tới ${esc(order.email)}.` : ''}</p>${ticketSheet(order)}
    <div class="acts"><button class="pill gold" data-act="save">Lưu ảnh vé</button>${files.canPrint ? '<button class="pill" data-act="print">In hoặc lưu PDF</button>' : ''}</div>
    <p class="muted">Vé chỉ dùng cho đêm ghi trên vé, mỗi mã vào cổng một lần. Xem lại tại mục Vé của tôi.</p>`, 'tickets');
}
const sample = () => tickets({ code: 'SK0000000', title: S.show.title, start: S.show.start, name: 'Khách mẫu', phone: '', items: [{ id: 'A1-10', tier: tierOf(SEAT['A1-10']), ticket: 'VMAUTHAMKHAO' }], drink: { code: 'NMAUTHAMKHAO', total: 1, used: 0 } });

function tick() {
  for (const el of $$('.timer')) el.textContent = clock(el.dataset.until - Date.now());
  if (!S.until || S.until > Date.now()) return;
  expired();
  refresh().catch(() => {});
}

// ---------- Sự kiện ----------
const LIGHTS = ['night', 'dusk', 'day'];
function setLight(name) {
  S.light = name;
  store.set('light', name);
  document.body.dataset.light = name;
  for (const b of $$('[data-light]')) if (b.tagName === 'BUTTON') b.classList.toggle('on', b.dataset.light === name);
  $('[data-act=next-light] use').setAttribute('href', `#i-${{ night: 'moon', dusk: 'dusk', day: 'sun' }[name]}`);
  if (!stage) return;
  stage.light(name);
  for (const img of $$('[data-shot]')) img.src = shot(img.dataset.shot, name);
}
const ACTIONS = {
  home: () => look('Toàn cảnh'),
  map: () => go(screen() === 'map' ? 'scene' : 'map'),
  list: () => { setList(true); go('map'); }, pair: () => { go('map'); best(2); }, 'only-free': () => { S.free = true; go('map'); paint(); },
  drop: (b) => { pop('drop', b); paintShows(); if (!$('#drop').hidden && wide.matches) $('#show-search').focus(); },
  options: (b) => { if (need3d()) pop('options', b, optionsPanel); },
  menu: (b) => pop('menu', b, menuPanel),
  'next-light': () => setLight(LIGHTS[(LIGHTS.indexOf(S.light) + 1) % 3]),
  sit: () => sit(), leave,
  tour: () => { if (need3d()) { if (screen() !== 'scene') go('scene'); closePops(); S.focus = null; stage.tour(); } },
  walk: () => { if (need3d()) { if (screen() !== 'scene') go('scene'); closePops(); S.focus = null; stage.walk(); } },
  compare: () => { closePops(); compare(); },
  'by-tier': () => { S.byTier = !S.byTier; $('#tools [data-act=by-tier]').setAttribute('aria-pressed', S.byTier); if (S.byTier && screen() !== 'scene') go('scene'); paint(); },
  near: () => stage.zoom(0.8), far: () => stage.zoom(1.25),
  labels: () => { S.labels = !S.labels; document.body.dataset.labels = S.labels ? '1' : ''; if (!$('#options').hidden) $('#options').innerHTML = optionsPanel(); else closePops(); },
  zen: () => { closePops(); document.body.dataset.zen = document.body.dataset.zen ? '' : '1'; },
  unfocus: () => onSeat(null), free: (b) => { S.free = !S.free; b.setAttribute('aria-pressed', S.free); paint(); },
  staff: () => go('staff'), reload: () => location.reload(), close: closeModal, checkout, sample,
  promo: async (b) => { const slot = $('.error', b.form); slot.textContent = ''; $('#quote').innerHTML = receipt(await api('quote', { showId: S.show.id, session, promo: b.form.promo.value })); },
  gmail: (b) => { const { email } = b.form; email.value = `${email.value.split('@')[0]}@gmail.com`; email.dispatchEvent(new Event('input', { bubbles: true })); email.focus(); },
  save: () => saveImage($('#modal'), `${S.order.status === 'pending' ? 'ma-qr' : 've'}-${S.order.code}.png`), print: () => print(),
  help: () => modal('Hỗ trợ khách hàng', `<p>Cần đổi ghế, đặt cho đoàn hoặc chưa nhận được vé, hãy liên hệ:</p>${contacts()}<p class="muted">${BRAND.hours}</p>`),
};
function setList(on) {
  S.list = on;
  for (const b of $$('[data-list]')) b.classList.toggle('on', !!b.dataset.list === on);
  $('#plan').hidden = $('.zoom').hidden = $('#left').hidden = on;
  $('#list').hidden = !on;
  paintList();
}
const HANDLERS = {
  act: (name, b) => ACTIONS[name]?.(b),
  go: (name) => go(name),
  show: async (id) => { const page = screen(); await openShow(id); if (page === 'shows') go('scene'); else closePops(); },
  chip: (value) => { S.chip = value; paintShows(); if (screen() === 'shows') { const at = $('#page').scrollTop; $('#page').innerHTML = PAGES.shows(); $('#page').scrollTop = at; } },
  light: (name, b) => { if (b.tagName === 'BUTTON') setLight(name); },
  view: look,
  quality: (q) => { S.quality = q; store.set('quality', q); for (const b of $$('[data-quality]')) b.classList.toggle('on', b.dataset.quality === q); if (need3d()) setTimeout(() => stage.quality(q), 30); },
  zone: (z) => { S.zone = S.zone === z ? '' : z; paint(); if (S.list) return; if (S.zone) plan.focus(SEATS.filter((s) => s.zone === S.zone)); else plan.zoom(0); },
  tier: (name) => { S.tier = S.tier === name ? '' : name; paint(); },
  list: (value) => setList(!!value),
  zoom: (k) => plan.zoom(+k),
  best: (n) => best(+n),
  pick: async (id) => { await toggle(id); if ($('#modal').open) $('#modal').redraw?.(); },
  drop: async (id) => { await toggle(id); if (S.selected.size) await checkout(); else closeModal(); },
  book: async (id) => { if (S.selected.has(id) || await change((now) => [...now, id])) await checkout(); },
  sit, compare: (id) => compare(id),
  copy,
  order: async (code, b) => payment(await api('lookup', { code, contact: b.dataset.contact })),
  pay: async (code) => { payment(await api('demo-pay', { code })); await refresh(); },
};
const HOOKS = Object.keys(HANDLERS).map((k) => `[data-${k}]`).join();
document.addEventListener('click', async (event) => {
  const el = event.target.closest(HOOKS);
  if (!el || el === document.body) { if (!event.target.closest('.panel, dialog, #top')) closePops(); return; }
  const key = Object.keys(HANDLERS).find((k) => k in el.dataset), value = el.dataset[key];
  try { await HANDLERS[key](value, el); } catch (error) { report(error); }
  // Nút vừa bấm có thể đã được vẽ lại: trả tiêu điểm cho người dùng bàn phím.
  if (!el.isConnected) document.querySelector(`[data-${key}="${CSS.escape(value)}"]`)?.focus({ preventScroll: true });
});
document.addEventListener('submit', async (event) => {
  event.preventDefault();
  const { target, submitter } = event, data = Object.fromEntries(new FormData(target));
  if (!['buyer', 'lookup', 'quick'].includes(target.id)) return;
  if (submitter) submitter.disabled = true;
  try {
    if (target.id === 'quick') {
      const id = data.seat.trim().toUpperCase().replace(/^([A-E]\d*)[ -]?0*(\d+)$/, (_, row, n) => `${row}-${n.padStart(2, '0')}`);
      if (!SEAT[id]) toast('Không có mã ghế này, ví dụ đúng là A1-10.'); else { closePops(); onSeat(id); onSeat(id); }
    } else if (target.id === 'lookup') payment(await api('lookup', data));
    else {
      const order = await api('orders', { showId: S.show.id, session, ref: store.get('ref', ''), ...data });
      store.set('buyer', { name: data.name, phone: data.phone, email: data.email });
      store.set('orders', [{ code: order.code, phone: order.phone, title: order.title, start: order.start }, ...store.get('orders', [])].slice(0, 30));
      payment(order);
    }
  } catch (error) { report(error); }
  if (submitter) submitter.disabled = false;
});
// Khách đóng bảng đặt vé để đổi ghế rồi mở lại thì không phải gõ lại từ đầu.
document.addEventListener('input', ({ target: { form } }) => { if (form?.id === 'buyer') store.set('buyer', Object.fromEntries(new FormData(form))); });
$('#show-search').addEventListener('input', (e) => { S.q = e.target.value; paintShows(); });
$('#seat-search').addEventListener('input', (e) => { S.find = plain(e.target.value.trim()); if (S.find) S.zone = S.tier = ''; paint(); const hit = SEATS.filter(visible); if (!S.list && S.find.length > 2 && hit.length) plan.focus(hit); });
$('#modal').addEventListener('close', () => { const el = $('#modal'); if (!el.open) { el.oninput = el.redraw = null; el.innerHTML = ''; } });
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || $('#modal').open) return;
  if (document.body.dataset.zen) return ACTIONS.zen();
  if ($$('#drop, #options, #menu').some((el) => !el.hidden)) return closePops();
  if (screen() !== 'scene') go('scene'); else if (stage && stage.mode !== 'orbit') leave(); else onSeat(null);
});
// Cần tròn để đi dạo bằng ngón tay
const pad = $('#pad');
const steer = (e) => { const r = pad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1, k = Math.max(1, Math.hypot(x, y)); stage.steer(x / k, y / k); pad.firstChild.style.transform = `translate(${(x / k) * 32}px, ${(y / k) * 32}px)`; };
pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); steer(e); });
pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) steer(e); });
for (const end of ['pointerup', 'pointercancel']) pad.addEventListener(end, () => { stage.steer(0, 0); pad.firstChild.style.transform = ''; });
wide.addEventListener('change', () => { closePops(); if (S.show) paint(); });
addEventListener('hashchange', () => { const id = location.hash.slice(1); if (PLACES[id]) go(PLACES[id]).catch(report); else if (id !== S.show?.id && S.shows.some((s) => s.id === id)) openShow(id).catch(report); });
setInterval(tick, 1000);
// shortcut: hỏi lại trạng thái ghế mỗi 5 giây; chuyển sang WebSocket khi có hàng nghìn khách cùng lúc.
setInterval(() => { if (!document.hidden && !waiting) refresh().catch(() => {}); }, 5000);

// ---------- Khởi động ----------
for (const el of $$('.logo')) el.textContent = BRAND.name;
setLight(S.light);
plan = createPlan($('#plan'), { pick: (id) => toggle(id), sit, zoomed: (k) => { $('.zoom b').textContent = `${k.toFixed(1)}x`; } });
setList(false);
const link = location.hash.slice(1);
if (link.startsWith('ref-')) { store.set('ref', link.slice(4)); history.replaceState(null, '', '#'); }
go('scene');
start3d();
try {
  Object.assign(S, await api('shows'));
  if (!S.shows.length) throw new Error('Chưa có đêm nhạc nào đang mở bán.');
  await openShow((S.shows.find((s) => s.id === link) ?? S.shows[0]).id);
  if (PLACES[link]) go(PLACES[link]).catch(report);
} catch (error) { console.error(error); trouble('Chưa tải được lịch diễn', 'Hãy kiểm tra mạng rồi bấm Thử lại.', error); }
