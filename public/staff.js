// Trang nội bộ cho quản trị, soát vé và Sale/CTV. app.js chỉ tải file này khi mở trang.
import { $, api, closeModal, copy, day, esc, files, icon, modal, moment, report, store, toast, vnd } from './ui.js';

const ROLES = { admin: 'Quản trị', gate: 'Soát vé', sale: 'Sale / CTV' };
const STATUS = { pending: 'Chờ thanh toán', paid: 'Đã thanh toán', refund: 'Cần hoàn tiền', expired: 'Hết giờ giữ', cancelled: 'Đã huỷ' };
const TABS = { admin: { sum: 'Tổng quan', orders: 'Đơn hàng', scan: 'Soát vé', people: 'Tài khoản' }, gate: { scan: 'Soát vé' }, sale: { sum: 'Tổng quan', orders: 'Đơn của tôi' } };
let host, demo, me, token = store.get('staff', ''), night = '', rows = [], lastCode = '';
let find = { q: '', showId: '', status: '' };

async function call(name, body) {
  try { return await api(name, { ...body, token }); } catch (error) { if (error.status === 401) signOut(); throw error; }
}
const fill = (html) => { const desk = $('#desk', host); if (desk) desk.innerHTML = html; };
const pick = (list, value) => list.map(([id, label]) => `<option value="${esc(id)}" ${id === value ? 'selected' : ''}>${esc(label)}</option>`).join('');
const nights = () => me.shows.map((s) => [s.id, `${s.id.slice(8)}/${s.id.slice(5, 7)} ${s.title}`]);

export async function openStaff(el, isDemo) {
  host = el; demo = isDemo;
  if (!token) return signOut();
  me = await call('report');
  await open(Object.keys(TABS[me.role])[0]);
}
function signOut() {
  token = ''; store.set('staff', '');
  host.innerHTML = `<header><h1>Đăng nhập nội bộ</h1><p class="muted">Dành cho Sale / CTV, nhân viên soát vé và quản trị. Tài khoản do quản trị viên cấp.</p></header>
    <form class="form" data-staff="login"><label>Tài khoản<input id="staff-user" name="user" required maxlength="40" autocomplete="username" autocapitalize="none"></label><label>Mật khẩu<input id="staff-password" name="password" type="password" required maxlength="200" autocomplete="current-password"></label><button class="cta gold">Đăng nhập</button></form>
    ${demo ? `<p class="muted">Bản chạy thử có sẵn ba tài khoản, mật khẩu chung là demo1234.</p><div class="acts">${[['admin', 'admin'], ['soatve', 'gate'], ['sale', 'sale']].map(([user, role]) => `<button class="pill" data-staff="try:${user}">${ROLES[role]}: ${user}</button>`).join('')}</div>` : ''}`;
}
async function signIn(data) {
  me = await api('login', data);
  token = me.token; store.set('staff', token);
  if (me.role === 'sale') store.set('ref', me.ref); // đơn Sale tự đặt trên máy này cũng được tính cho họ
  await openStaff(host, demo);
}
async function open(tab) {
  const tabs = Object.entries(TABS[me.role]);
  host.innerHTML = `<div class="row"><header><h1>${TABS[me.role][tab]}</h1><p class="muted">${esc(me.name)} • ${ROLES[me.role]}</p></header><button class="pill" data-staff="logout">Đăng xuất</button></div>
    ${tabs.length > 1 ? `<div class="chips">${tabs.map(([id, label]) => `<button data-staff="open:${id}" class="${id === tab ? 'on' : ''}">${label}</button>`).join('')}</div>` : ''}<div id="desk"><p class="muted">Đang tải…</p></div>`;
  await VIEWS[tab]();
}

const VIEWS = {
  async sum() {
    me = await call('report');
    const { total, role, ref, percent } = me, sale = role === 'sale', link = files.link(`ref-${ref}`);
    fill(`<dl class="kpis">${[['Doanh thu', vnd(total.revenue)], ['Vé đã bán', total.seats], ['Đơn đã thanh toán', total.orders], sale ? [`Hoa hồng ${percent}%`, vnd(total.commission)] : ['Đã vào cổng', `${total.checked}/${total.seats}`]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      ${sale ? `<h3>Link giới thiệu của bạn</h3><p>Khách mở link này rồi đặt vé trên cùng máy thì đơn tự gắn mã <b>${ref}</b>.</p><p class="row"><input id="ref-link" readonly value="${esc(link)}" aria-label="Link giới thiệu"><button class="pill gold" data-copy="${esc(link)}">${icon('copy')}Sao chép</button></p>` : ''}
      <div class="scroll"><table><thead><tr><th>Đêm nhạc</th><th>Đơn</th><th>Vé</th><th>Doanh thu</th><th>${sale ? 'Hoa hồng' : 'Vào cổng'}</th><th>Còn trống</th></tr></thead>
      <tbody>${me.shows.map((s) => `<tr><td>${esc(s.title)}<br><small>${day(s.start)}</small></td><td>${s.orders}</td><td>${s.seats}</td><td>${vnd(s.revenue)}</td><td>${sale ? vnd(s.commission) : `${s.checked}/${s.seats}`}</td><td>${s.free}</td></tr>`).join('')}</tbody></table></div>`);
  },
  async orders() {
    rows = await call('order-list', find);
    fill(`<form class="form" data-staff="find"><label>Tìm đơn<input id="find-q" name="q" type="search" maxlength="80" value="${esc(find.q)}" placeholder="Mã đơn, tên, số điện thoại, ghế"></label><label>Đêm nhạc<select id="find-show" name="showId">${pick([['', 'Tất cả'], ...nights()], find.showId)}</select></label>
        <label>Trạng thái<select id="find-status" name="status">${pick([['', 'Tất cả'], ...Object.entries(STATUS)], find.status)}</select></label><div class="acts"><button class="pill gold">Tìm</button><button type="button" class="pill" data-staff="csv">Tải file CSV</button></div></form>
      <p class="muted">${rows.length} đơn, đã thu ${vnd(rows.reduce((sum, o) => sum + (o.status === 'paid' ? o.total : 0), 0))}</p><div class="orders">${rows.map(orderCard).join('') || '<p class="muted">Không có đơn phù hợp.</p>'}</div>`);
  },
  async scan() {
    me = await call('report');
    const tonight = me.shows.find((s) => Date.parse(s.start) > Date.now() - 4 * 3_600_000) ?? me.shows.at(-1);
    night ||= tonight.id;
    const now = me.shows.find((s) => s.id === night);
    fill(`<div class="desk"><div><label>Đêm đang soát<select id="night">${pick(nights(), night)}</select></label><video id="lens" playsinline muted hidden></video><button class="cta gold" data-staff="camera">Bật camera quét mã</button>
        <form class="form" data-staff="check"><label>Hoặc nhập mã, dùng máy quét cầm tay<input id="pass-code" name="code" required maxlength="80" autocomplete="off" autocapitalize="characters" placeholder="Mã trên vé"></label><button class="cta">Kiểm tra</button></form></div>
      <div><p class="muted">Đã vào cổng <b id="checked">${now.checked}</b>/${now.seats} vé đã bán</p><div id="verdict" role="status"><p class="muted">Kết quả soát vé hiện ở đây.${demo ? ' Muốn thử, hãy đặt một vé rồi nhập mã in dưới mã vạch.' : ''}</p></div></div></div>`);
  },
  async people() {
    rows = await call('people');
    fill(`<p><button class="pill gold" data-staff="edit:">${icon('plus')}Thêm tài khoản</button></p><div class="scroll"><table><thead><tr><th>Tên</th><th>Vai trò</th><th>Mã giới thiệu</th><th>Hoa hồng</th><th>Trạng thái</th><th></th></tr></thead>
      <tbody>${rows.map((p) => `<tr><td>${esc(p.name)}<br><small>${p.user}</small></td><td>${ROLES[p.role]}</td><td>${p.role === 'sale' ? p.ref : ''}</td><td>${p.role === 'sale' ? `${p.percent}%` : ''}</td><td>${p.off ? 'Đã khoá' : 'Đang dùng'}</td><td><button class="pill" data-staff="edit:${p.user}">Sửa</button></td></tr>`).join('')}</tbody></table></div>`);
  },
};

const orderCard = (o) => `<article><div class="row"><b>${o.code}</b><span class="tag">${STATUS[o.status]}</span></div><p>${esc(o.name || 'Khách')} • ${esc(o.phone)}${o.email ? `<br>${esc(o.email)}` : ''}</p>
  <p class="muted">${esc(o.title)}, ${day(o.start)}<br>Ghế ${o.items.map((i) => (i.usedAt ? `${i.id} (đã vào)` : i.id)).join(', ')}</p><div class="row"><b class="price">${vnd(o.total)}</b><small>${o.seller ? `${esc(o.seller)}${o.commission ? ` +${vnd(o.commission)}` : ''} • ` : ''}đặt ${moment(o.createdAt)}</small></div>
  ${o.note ? `<p class="error">${esc(o.note)}</p>` : ''}${me.role === 'admin' && o.status !== 'cancelled' ? `<div class="acts">${['pending', 'expired'].includes(o.status) ? `<button class="pill gold" data-staff="paid:${o.code}">Đã nhận tiền</button>` : ''}<button class="pill" data-staff="ask:${o.code}">${o.status === 'refund' ? 'Đã hoàn tiền' : 'Huỷ đơn'}</button></div>` : ''}</article>`;

function saveCsv() {
  // Dấu ' chặn Excel chạy công thức mà khách gõ vào ô tên; số điện thoại có khoảng trắng để không mất số 0.
  const cell = (v) => `"${String(v ?? '').replace(/^[=+\-@\t]/, "'$&").replaceAll('"', '""')}"`, at = (ms) => (ms ? moment(ms) : '');
  const table = [['Mã đơn', 'Trạng thái', 'Đêm nhạc', 'Ngày diễn', 'Khách', 'Điện thoại', 'Email', 'Ghế', 'Tạm tính', 'Ưu đãi', 'Giảm', 'Tổng', 'Sale', 'Hoa hồng', 'Đặt lúc', 'Trả lúc', 'Ghi chú'],
    ...rows.map((o) => [o.code, STATUS[o.status], o.title, day(o.start), o.name, o.phone.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3'), o.email, o.items.map((i) => i.id).join(' '), o.subtotal, o.offer, o.discount, o.total, o.seller, o.commission, at(o.createdAt), at(o.paidAt), o.note])];
  return files.save('don-hang.csv', new Blob([`\ufeff${table.map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv' }));
}

async function check(code, use = /^\s*n/i.test(code) ? 0 : 1) {
  const box = $('#verdict', host);
  if (!box) return;
  lastCode = code;
  let good = true, title, info;
  try { info = await call('scan', { code, showId: night, use }); } catch (error) { if (!error.status || error.status === 401) throw error; good = false; title = error.message; info = error.info; }
  const { seat, drink } = info ?? {}, left = drink ? drink.total - drink.used : 0;
  if (good) title = seat ? 'Hợp lệ, mời vào' : use ? `Đã đổi ${use} ly` : left ? 'Vé nước hợp lệ' : 'Vé nước đã dùng hết';
  if (good && seat) $('#checked').textContent++;
  box.className = good && (seat || left || use) ? 'ok' : 'bad';
  box.innerHTML = `<b>${esc(title)}</b>${info ? `<p><b>${seat ? `Ghế ${seat} • ${info.tier}` : `Còn ${left}/${drink.total} ly`}</b></p><p class="muted">${esc(info.name || 'Khách')} • ${info.code}<br>${esc(info.title)}${!good && info.usedAt ? `<br>Đã vào lúc ${moment(info.usedAt)}` : ''}</p>` : ''}
    ${good && left ? `<div class="acts"><button class="pill gold" data-staff="drink:1">Đổi 1 ly</button>${left > 1 ? `<button class="pill" data-staff="drink:${left}">Đổi cả ${left} ly</button>` : ''}</div>` : ''}`;
}

// Trình duyệt chưa có BarcodeDetector (Safari, Firefox) thì đọc mã QR bằng jsQR.
async function reader() {
  const known = await self.BarcodeDetector?.getSupportedFormats().catch(() => []) ?? [];
  if (known.includes('qr_code')) { const eye = new BarcodeDetector({ formats: ['qr_code', 'code_128'].filter((f) => known.includes(f)) }); return async (video) => (await eye.detect(video))[0]?.rawValue; }
  await import('./vendor/jsqr/jsQR.js');
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  return (video) => {
    const w = pen.canvas.width = 480, h = pen.canvas.height = Math.round((480 * video.videoHeight) / video.videoWidth);
    pen.drawImage(video, 0, 0, w, h);
    return self.jsQR(pen.getImageData(0, 0, w, h).data, w, h)?.data;
  };
}
async function camera(button) {
  const video = $('#lens', host);
  button.disabled = true;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const read = await reader();
    video.srcObject = stream; video.hidden = false; button.hidden = true;
    await video.play();
    let seen = '', until = 0;
    const look = async () => {
      if (!video.isConnected) return stream.getTracks().forEach((t) => t.stop());
      const code = video.readyState > 1 && await read(video);
      // Giữ yên một vé trước ống kính thì không soát lại vé đó.
      if (code) { if (code !== seen || Date.now() > until) await check(code).catch(report); seen = code; until = Date.now() + 3000; }
      return setTimeout(look, 160);
    };
    look();
  } catch (error) {
    stream?.getTracks().forEach((t) => t.stop());
    button.disabled = false; button.hidden = false; video.hidden = true;
    throw new Error(`Chưa mở được camera (${error.name}). Hãy cho phép camera hoặc nhập mã trên vé.`);
  }
}

function personForm(p) {
  modal(p ? `Sửa tài khoản ${p.user}` : 'Thêm tài khoản', `<form data-staff="person">${p ? `<input type="hidden" name="user" value="${p.user}">` : '<label>Tên đăng nhập<input id="p-user" name="user" required minlength="3" maxlength="40" autocapitalize="none" autocomplete="off"></label>'}
    <label>Họ và tên<input id="p-name" name="name" maxlength="80" value="${esc(p?.name)}" autocomplete="off"></label><label>Vai trò<select id="p-role" name="role">${pick(Object.entries(ROLES), p?.role ?? 'sale')}</select></label><label>Hoa hồng cho Sale / CTV, phần trăm<input id="p-percent" name="percent" type="number" min="0" max="50" step="0.5" value="${p?.percent ?? 5}"></label>
    <label>${p ? 'Mật khẩu mới, để trống nếu giữ nguyên' : 'Mật khẩu, từ 8 ký tự'}<input id="p-password" name="password" type="password" minlength="8" maxlength="200" autocomplete="new-password" ${p ? '' : 'required'}></label><label class="check"><input name="off" type="checkbox" ${p?.off ? 'checked' : ''}>Khoá tài khoản này</label><p class="error" role="alert"></p><button class="cta gold">Lưu tài khoản</button></form>`);
}

const DO = {
  login: (_, el) => signIn(Object.fromEntries(new FormData(el))),
  try: (user) => signIn({ user, password: 'demo1234' }),
  logout: async () => { await call('logout'); signOut(); },
  open: (tab) => open(tab),
  find: (_, el) => { find = Object.fromEntries(new FormData(el)); return VIEWS.orders(); },
  csv: saveCsv,
  paid: async (code) => { const o = await call('order-paid', { code }); toast(o.status === 'paid' ? `Đơn ${code} đã xuất vé.` : `Đơn ${code} cần hoàn tiền.`); await VIEWS.orders(); },
  ask: (code) => { const o = rows.find((r) => r.code === code); modal(`${o.status === 'refund' ? 'Đã hoàn tiền' : 'Huỷ'} đơn ${code}?`, `<p>Ghế ${o.items.map((i) => i.id).join(', ')} được nhả để bán lại.${o.status === 'paid' ? ` Vé của khách hết hiệu lực, bạn cần hoàn ${vnd(o.total)}.` : ''}</p><p class="error" role="alert"></p><div class="acts"><button class="pill gold" data-staff="cancel:${code}">Xác nhận</button><button class="pill" data-act="close">Để sau</button></div>`); },
  cancel: async (code) => { await call('order-cancel', { code }); closeModal(); await VIEWS.orders(); },
  camera: (_, el) => camera(el),
  check: async (_, el) => { const code = el.code.value; el.reset(); el.code.focus(); await check(code); },
  drink: (n) => check(lastCode, +n),
  edit: (user) => personForm(rows.find((p) => p.user === user)),
  person: async (_, el) => { await call('person', { ...Object.fromEntries(new FormData(el)), off: el.off.checked }); closeModal(); toast('Đã lưu tài khoản.'); await VIEWS.people(); },
};
async function run(event, type) {
  const el = event.target.closest('[data-staff]');
  if (!el || (el.tagName === 'FORM') !== (type === 'submit')) return;
  const [name, value] = el.dataset.staff.split(':');
  try { await DO[name](value, el); } catch (error) { report(error); }
}
document.addEventListener('click', (e) => run(e, 'click'));
document.addEventListener('submit', (e) => run(e, 'submit'));
document.addEventListener('change', (e) => {
  if (e.target.matches('[data-staff=find] select')) e.target.form.requestSubmit();
  if (e.target.id === 'night') { night = e.target.value; VIEWS.scan().catch(report); }
});
