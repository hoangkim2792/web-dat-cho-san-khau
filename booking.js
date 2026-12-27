// Toàn bộ luật đặt vé. Chạy được cả trên máy chủ (server.js) lẫn trong trình duyệt (bản xem thử).
import { BRAND, GROUP, PROMOS, SEAT, SEATS, SHOWS, tierIn } from './public/data.js';

const HOLD_MS = 10 * 60_000;
const LOGIN_MS = 12 * 3_600_000;
const MAX_SEATS = 10;

class Refused extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const has = (object, key) => typeof key === 'string' && Object.hasOwn(object, key);
const phoneOf = (value) => text(value, 24).replace(/[\s.()-]/g, '').replace(/^\+?84(?=\d{9}$)/, '0');
const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
const secret = () => hex(crypto.getRandomValues(new Uint8Array(16)));
// 60 bit ngẫu nhiên, đủ ngắn để in mã vạch và để nhân viên gõ tay; bỏ các chữ dễ nhầm.
const passCode = (kind) => kind + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[b & 31]).join('');

async function hash(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-512', salt: new TextEncoder().encode(salt), iterations: 210_000 }, key, 256));
}

// Mã chuyển khoản theo chuẩn VietQR (EMVCo + NAPAS), app ngân hàng nào cũng quét được.
export function vietqr({ bin, account }, amount, note) {
  const field = (id, value) => id + String(value.length).padStart(2, '0') + value;
  const body = `${field('00', '01')}${field('01', '12')}${field('38', field('00', 'A000000727') + field('01', field('00', bin) + field('01', account)) + field('02', 'QRIBFTTA'))}${field('53', '704')}${field('54', String(amount))}${field('58', 'VN')}${field('62', field('08', note))}6304`;
  return body + crc16(body);
}
export function crc16(value) {
  let crc = 0xffff;
  for (const c of value) { crc ^= c.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff; }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
const byTransfer = async (order) => ({ ...BRAND.bank, note: order.code, qr: vietqr(BRAND.bank, order.total, order.code) });

export const emptyState = () => ({ holds: {}, sold: {}, orders: {}, people: {}, logins: {} });

// state: holds[đêm][ghế] = { session, until }, sold[đêm][ghế] = mã đơn, orders[mã], people[tên đăng nhập], logins[token]
// pay(order) trả thông tin chuyển khoản, notify(order) chạy sau khi đơn đã thanh toán.
export function createBooking({ state, save, demo = false, mail = false, now = Date.now, pay = byTransfer, notify = () => {} }) {
  for (const [key, value] of Object.entries(emptyState())) state[key] ??= value;

  // ---------- Ghế ----------
  const openShow = (id) => {
    const show = SHOWS.find((s) => s.id === id);
    if (!show) throw new Refused(404, 'Không tìm thấy đêm nhạc.');
    if (Date.parse(show.end) < now()) throw new Refused(409, 'Đêm nhạc này đã kết thúc.');
    return show;
  };
  const sold = (id) => (state.sold[id] ??= {});
  const holds = (id) => {
    const all = (state.holds[id] ??= {});
    for (const seat in all) if (all[seat].until <= now()) delete all[seat];
    return all;
  };
  const mine = (id, session) => Object.entries(holds(id)).filter(([, h]) => h.session === session);
  const needSession = (value) => {
    const session = text(value, 64);
    if (session.length < 32) throw new Refused(400, 'Phiên đặt vé không hợp lệ.');
    return session;
  };

  const listShows = () => ({
    demo, mail,
    shows: SHOWS.filter((s) => Date.parse(s.end) >= now()).map((s) => ({ ...s, available: SEATS.length - Object.keys(sold(s.id)).length - Object.keys(holds(s.id)).length })),
  });

  function seatStatus({ showId, session }) {
    openShow(showId);
    const own = mine(showId, text(session, 64));
    return {
      sold: Object.keys(sold(showId)),
      held: Object.entries(holds(showId)).filter(([, h]) => h.session !== session).map(([seat]) => seat),
      mine: own.map(([seat]) => seat),
      msLeft: own.length ? own[0][1].until - now() : 0,
    };
  }

  // Thay toàn bộ giỏ ghế của phiên bằng danh sách mới. Đổi ghế không gia hạn giờ giữ chỗ.
  function hold({ showId, session: rawSession, seats }) {
    openShow(showId);
    const session = needSession(rawSession);
    if (!Array.isArray(seats) || seats.some((s) => !has(SEAT, s))) throw new Refused(400, 'Mã ghế không hợp lệ.');
    const wanted = [...new Set(seats)];
    if (wanted.length > MAX_SEATS) throw new Refused(400, `Mỗi lần đặt tối đa ${MAX_SEATS} ghế.`);
    const all = holds(showId);
    const taken = wanted.filter((s) => sold(showId)[s] || (all[s] && all[s].session !== session));
    if (taken.length) throw new Refused(409, `Ghế ${taken.join(', ')} vừa có khách khác giữ.`, { taken });
    const own = mine(showId, session);
    const until = own[0]?.[1].until ?? now() + HOLD_MS;
    for (const [seat] of own) delete all[seat];
    for (const seat of wanted) all[seat] = { session, until };
    save(state);
    return seatStatus({ showId, session });
  }

  // ---------- Tiền và đơn ----------
  function quote({ showId, session, promo }) {
    const show = openShow(showId);
    const seats = mine(showId, needSession(session)).map(([seat]) => seat);
    if (!seats.length) throw new Refused(409, 'Phiên giữ ghế đã hết hạn, vui lòng chọn lại ghế.');
    const code = text(promo, 20).toUpperCase();
    if (code && !has(PROMOS, code)) throw new Refused(400, 'Mã ưu đãi không hợp lệ.');
    const items = seats.map((id) => ({ id, tier: tierIn(SEAT[id], show), price: show.prices[tierIn(SEAT[id], show)] }));
    const subtotal = items.reduce((sum, i) => sum + i.price, 0);
    const cut = ({ percent = 0, amount = 0 }) => Math.min(subtotal, Math.round((subtotal * percent) / 100) + amount);
    // Không cộng dồn: mã của khách và ưu đãi nhóm, cái nào giảm nhiều hơn thì dùng.
    const offers = [code && [code, cut(PROMOS[code])], seats.length >= GROUP.seats && [`Nhóm từ ${GROUP.seats} ghế`, cut(GROUP)]].filter(Boolean).sort((a, b) => b[1] - a[1]);
    const [offer = '', discount = 0] = offers[0] ?? [];
    return { items, subtotal, offer, discount, total: subtotal - discount };
  }

  const active = (order) => { const all = holds(order.showId); return order.items.every((i) => all[i.id]?.session === order.session); };
  const view = ({ session, ...order }) => {
    const live = order.status === 'pending' && active({ session, ...order });
    return { ...order, status: order.status === 'pending' && !live ? 'expired' : order.status, msLeft: live ? holds(order.showId)[order.items[0].id].until - now() : 0 };
  };

  const forBuyer = ({ seller, commission, ...order }) => order;

  async function createOrder(body) {
    if (!demo && pay === byTransfer && BRAND.bank.bin === '999999') throw new Refused(501, 'Chưa cài đặt tài khoản nhận tiền.');
    const price = quote(body), show = openShow(body.showId);
    const name = text(body.name, 80), phone = phoneOf(body.phone), email = text(body.email, 120).toLowerCase();
    if (!/^0\d{9}$/.test(phone)) throw new Refused(400, 'Số điện thoại chưa đúng, cần 10 số bắt đầu bằng 0.');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Refused(400, 'Email chưa đúng.');
    const seller = Object.values(state.people).find((p) => p.role === 'sale' && !p.off && p.ref === text(body.ref, 20).toUpperCase());
    // Mã đơn là số để dùng làm orderCode của payOS và vừa 9 ký tự nội dung chuyển khoản.
    let code;
    do code = `SK${1_000_000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9_000_000)}`; while (has(state.orders, code));
    const order = { code, showId: show.id, title: show.title, start: show.start, name, phone, email, ...price, status: 'pending', session: body.session, seller: seller?.user ?? '', createdAt: now() };
    state.orders[code] = order;
    try {
      order.pay = order.total ? await pay(order, holds(show.id)[order.items[0].id].until) : null;
    } catch (error) {
      delete state.orders[code];
      console.error(error);
      throw new Refused(502, 'Cổng thanh toán đang lỗi, vui lòng thử lại sau ít phút.');
    }
    save(state);
    return forBuyer(order.total ? view(order) : markPaid(code, 0));
  }

  const findOrder = (code) => {
    const key = text(code, 20).toUpperCase();
    if (!has(state.orders, key)) throw new Refused(404, 'Không tìm thấy đơn hàng.');
    return state.orders[key];
  };

  // Chỉ gọi khi tiền đã về: webhook đã kiểm chữ ký, nhân viên xác nhận, hoặc thanh toán thử.
  function markPaid(code, amount) {
    const order = findOrder(code);
    if (order.status === 'paid' || order.status === 'refund') return view(order);
    const all = holds(order.showId), taken = sold(order.showId);
    const lost = order.items.filter((i) => taken[i.id] || (all[i.id] && all[i.id].session !== order.session));
    order.paidAt = now();
    // Tiền về trễ mà ghế đã thuộc khách khác, hoặc chuyển thiếu: giữ lại để nhân viên hoàn tiền, không lặng lẽ bỏ qua.
    if (lost.length || order.status === 'cancelled' || (amount !== undefined && amount < order.total)) {
      order.status = 'refund';
      order.note = lost.length ? `Ghế ${lost.map((i) => i.id).join(', ')} đã bán cho khách khác` : amount < order.total ? `Chuyển thiếu, mới nhận ${amount}đ` : 'Tiền về sau khi đơn đã huỷ';
      save(state);
      return view(order);
    }
    for (const item of order.items) {
      delete all[item.id];
      taken[item.id] = order.code;
      item.ticket = passCode('V');
    }
    order.drink = { code: passCode('N'), total: order.items.length, used: 0 };
    order.status = 'paid';
    const seller = state.people[order.seller];
    if (seller) order.commission = Math.round((order.total * seller.percent) / 100);
    save(state);
    notify(view(order));
    return view(order);
  }

  function lookup({ code, contact }) {
    const order = findOrder(code);
    if (order.phone !== phoneOf(contact) && (!order.email || order.email !== text(contact, 120).toLowerCase())) throw new Refused(404, 'Không tìm thấy đơn khớp mã và số điện thoại hoặc email.');
    return forBuyer(view(order));
  }

  // ---------- Nội bộ ----------
  const tries = {};
  async function login({ user, password }) {
    const name = text(user, 40).toLowerCase(), person = has(state.people, name) ? state.people[name] : null;
    const guard = (tries[name] ??= { n: 0, until: 0 });
    if (guard.until > now()) throw new Refused(429, 'Sai nhiều lần, vui lòng thử lại sau 1 phút.');
    const typed = await hash(text(password, 200), person?.salt ?? 'x');
    if (!person || person.off || typed !== person.hash) {
      if (++guard.n % 5 === 0) guard.until = now() + 60_000;
      throw new Refused(401, 'Sai tài khoản hoặc mật khẩu.');
    }
    delete tries[name];
    const token = secret() + secret();
    for (const [key, l] of Object.entries(state.logins)) if (l.until < now()) delete state.logins[key];
    state.logins[token] = { user: name, until: now() + LOGIN_MS };
    save(state);
    return { token, ...me(person) };
  }
  const me = ({ user, name, role, ref, percent }) => ({ user, name, role, ref, percent });
  const staff = (...roles) => (run) => (body) => {
    const l = has(state.logins, body.token) ? state.logins[body.token] : null, person = l && l.until > now() ? state.people[l.user] : null;
    if (!person || person.off) throw new Refused(401, 'Hết phiên đăng nhập, vui lòng đăng nhập lại.');
    if (roles.length && !roles.includes(person.role)) throw new Refused(403, 'Tài khoản này không có quyền đó.');
    return run(body, person);
  };

  async function savePerson({ user, name, role, password, percent, off }) {
    const id = text(user, 40).toLowerCase(), old = has(state.people, id) ? state.people[id] : null;
    if (!/^[a-z0-9._-]{3,40}$/.test(id)) throw new Refused(400, 'Tên đăng nhập gồm 3 đến 40 chữ thường, số, dấu chấm hoặc gạch.');
    if (!['admin', 'gate', 'sale'].includes(role)) throw new Refused(400, 'Chưa chọn vai trò.');
    const share = Number(percent) || 0;
    if (share < 0 || share > 50) throw new Refused(400, 'Hoa hồng từ 0 đến 50%.');
    if ((!old || password) && text(password, 200).length < 8) throw new Refused(400, 'Mật khẩu cần ít nhất 8 ký tự.');
    const lastAdmin = old?.role === 'admin' && (role !== 'admin' || off) && Object.values(state.people).filter((p) => p.role === 'admin' && !p.off).length < 2;
    if (lastAdmin) throw new Refused(409, 'Cần giữ lại ít nhất một quản trị viên.');
    const person = { ...old, user: id, name: text(name, 80) || id, role, percent: share, off: !!off, ref: old?.ref ?? id.replace(/[^a-z0-9]/g, '').toUpperCase().slice(0, 14) + String(Object.keys(state.people).length + 1) };
    if (password) {
      person.salt = secret();
      person.hash = await hash(text(password, 200), person.salt);
      for (const [key, l] of Object.entries(state.logins)) if (l.user === id) delete state.logins[key];
    }
    state.people[id] = person;
    save(state);
    return listPeople();
  }
  const listPeople = () => Object.values(state.people).map((p) => ({ ...me(p), off: !!p.off }));

  const total = (orders) => ({
    orders: orders.length, seats: orders.reduce((n, o) => n + o.items.length, 0), revenue: orders.reduce((n, o) => n + o.total, 0),
    commission: orders.reduce((n, o) => n + (o.commission ?? 0), 0), checked: orders.reduce((n, o) => n + o.items.filter((i) => i.usedAt).length, 0),
  });
  function report(body, person) {
    const own = person.role === 'sale';
    const orders = Object.values(state.orders).filter((o) => o.status === 'paid' && (!own || o.seller === person.user));
    return {
      ...me(person), demo, total: total(orders),
      shows: SHOWS.map((s) => ({ id: s.id, title: s.title, start: s.start, ...total(orders.filter((o) => o.showId === s.id)), free: SEATS.length - Object.keys(sold(s.id)).length - Object.keys(holds(s.id)).length })),
    };
  }
  // shortcut: trả hết đơn trong một lần; thêm phân trang khi vượt vài nghìn đơn.
  function listOrders({ showId, status, q }, person) {
    const find = text(q, 80).toLowerCase(), digits = phoneOf(q);
    return Object.values(state.orders).map(view).filter((o) => (person.role !== 'sale' || o.seller === person.user) && (!showId || o.showId === showId) && (!status || o.status === status)
      && (!find || o.code.toLowerCase().includes(find) || o.name.toLowerCase().includes(find) || o.email.includes(find) || (digits && o.phone.includes(digits)) || o.items.some((i) => i.id.toLowerCase() === find)))
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((o) => (person.role === 'admin' ? o : { ...o, phone: `••• ${o.phone.slice(-3)}`, email: '', pay: undefined, drink: undefined, items: o.items.map(({ ticket, ...i }) => i) }));
  }
  function cancel({ code }) {
    const order = findOrder(code), taken = sold(order.showId), all = holds(order.showId);
    for (const i of order.items) {
      if (taken[i.id] === order.code) delete taken[i.id];
      if (order.status === 'pending' && all[i.id]?.session === order.session) delete all[i.id];
    }
    order.status = 'cancelled';
    delete order.commission;
    save(state);
    return view(order);
  }
  // Quét vé vào cổng hoặc mã đồ uống. use = 0 chỉ xem, không dùng.
  function scan({ code, showId, use = 1 }) {
    const key = text(code, 80).toUpperCase();
    for (const order of Object.values(state.orders)) {
      const item = order.items.find((i) => i.ticket && i.ticket === key), drink = order.drink?.code === key;
      if (!item && !drink) continue;
      const info = { code: order.code, name: order.name, title: order.title, start: order.start, seat: item?.id, tier: item?.tier, drink: drink ? order.drink : undefined };
      if (order.status !== 'paid') throw new Refused(409, 'Vé đã bị huỷ.', { info });
      if (showId && order.showId !== showId) throw new Refused(409, `Vé của đêm khác: ${order.title}.`, { info });
      if (item) {
        if (item.usedAt) throw new Refused(409, 'Vé đã soát trước đó.', { info: { ...info, usedAt: item.usedAt } });
        if (use) item.usedAt = now();
      } else {
        const n = Math.max(0, Math.floor(Number(use) || 0));
        if (order.drink.used + n > order.drink.total) throw new Refused(409, `Chỉ còn ${order.drink.total - order.drink.used} ly.`, { info });
        order.drink.used += n;
      }
      save(state);
      return { ...info, usedAt: item?.usedAt };
    }
    throw new Refused(404, 'Không tìm thấy vé hoặc mã đồ uống này.');
  }

  const routes = {
    'GET shows': listShows,
    'POST seats': seatStatus,
    'POST holds': hold,
    'POST quote': quote,
    'POST orders': createOrder,
    'POST lookup': lookup,
    'POST demo-pay': ({ code }) => { if (!demo) throw new Refused(404, 'Không có địa chỉ này.'); return forBuyer(markPaid(code)); },
    'POST login': login,
    'POST logout': ({ token }) => { if (has(state.logins, token)) delete state.logins[token]; save(state); return {}; },
    'POST report': staff()(report),
    'POST order-list': staff('admin', 'sale')(listOrders),
    'POST order-paid': staff('admin')(({ code }) => markPaid(code)),
    'POST order-cancel': staff('admin')(cancel),
    'POST people': staff('admin')(listPeople),
    'POST person': staff('admin')(savePerson),
    'POST scan': staff('admin', 'gate')(scan),
  };

  async function handle(method, name, body) {
    const route = has(routes, `${method} ${name}`) && routes[`${method} ${name}`];
    if (!route) return [404, { error: 'Không có địa chỉ này.' }];
    try {
      return [200, await route(body ?? {})];
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      return [error.status, { error: error.message, ...error.extra }];
    }
  }

  return { handle, markPaid, savePerson, has: (code) => has(state.orders, code) };
}
