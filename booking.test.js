import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBooking, crc16, emptyState, vietqr } from './booking.js';
import { SEAT, SEATS } from './public/data.js';

const A = 'a'.repeat(36);
const B = 'b'.repeat(36);
const showId = '2027-01-02'; // đêm bốn hạng: VVIP 1.400k, VIP 1.300k, Standard 950k, Economy 650k
const buyer = { name: 'Nguyễn An', phone: '0912 345 678', email: 'an@example.com' };

function setup(options = {}) {
  const clock = { t: Date.parse('2026-12-26T00:00:00Z') }, sent = [];
  const booking = createBooking({ state: emptyState(), save() {}, demo: true, now: () => clock.t, notify: (o) => sent.push(o.code), ...options });
  const post = (name, body) => booking.handle('POST', name, { showId, ...body });
  const order = async (session, seats, more) => { await post('holds', { session, seats }); return (await post('orders', { session, ...buyer, ...more }))[1]; };
  const login = async (user, role, percent) => { await booking.savePerson({ user, role, percent, password: 'matkhau123' }); return (await post('login', { user, password: 'matkhau123' }))[1]; };
  return { clock, sent, booking, post, order, login };
}

test('mã ghế không trùng và mã VietQR đúng chuẩn', () => {
  assert.equal(Object.keys(SEAT).length, SEATS.length);
  assert.equal(SEATS.length, 869);
  assert.equal(crc16('123456789'), '29B1');
  const qr = vietqr({ bin: '970422', account: '113366668888' }, 100000, 'SK1234567');
  assert.match(qr, /^00020101021238560010A0000007270126000697042201121133666688880208QRIBFTTA530370454061000005802VN62130809SK12345676304[0-9A-F]{4}$/);
});

test('hai khách không giữ được cùng một ghế, hết 10 phút thì ghế được nhả', async () => {
  const { clock, post } = setup();
  assert.equal((await post('holds', { session: A, seats: ['A1-01'] }))[0], 200);
  assert.deepEqual((await post('holds', { session: B, seats: ['A1-01', 'A1-02'] }))[1].taken, ['A1-01']);
  clock.t += 9 * 60_000;
  await post('holds', { session: A, seats: ['A1-01', 'A1-02'] });
  clock.t += 60_000;
  assert.equal((await post('holds', { session: B, seats: ['A1-01'] }))[0], 200);
});

test('máy chủ tự tính tiền, bán xong khoá ghế, tra cứu cần đúng số điện thoại hoặc email', async () => {
  const { post, order, sent } = setup();
  const o = await order(A, ['A1-01', 'E5-01'], { promo: 'may10', total: 1 });
  assert.equal(o.total, (1_400_000 + 650_000) * 0.9);
  assert.equal(o.session, undefined);
  assert.equal(o.pay.note, o.code);
  assert.match(o.pay.qr, new RegExp(`54071845000.*${o.code}`));
  const [, paid] = await post('demo-pay', { code: o.code });
  assert.equal(paid.status, 'paid');
  assert.equal(new Set(paid.items.map((i) => i.ticket)).size, 2);
  assert.equal(paid.drink.total, 2);
  assert.deepEqual(sent, [o.code]);
  assert.equal((await post('holds', { session: B, seats: ['A1-01'] }))[0], 409);
  assert.equal((await post('lookup', { code: o.code, contact: '+84 912 345 678' }))[0], 200);
  assert.equal((await post('lookup', { code: o.code, contact: 'AN@example.com' }))[0], 200);
  assert.equal((await post('lookup', { code: o.code, contact: '0999999999' }))[0], 404);
  assert.equal((await post('lookup', { code: o.code, contact: '' }))[0], 404);
});

test('đêm thường chỉ có hai hạng, đủ số ghế thì tự giảm giá nhóm và không cộng dồn với mã', async () => {
  const { post } = setup();
  const night = { showId: '2026-12-27', session: A };
  await post('holds', { ...night, seats: SEATS.filter((s) => s.group === 'A1').slice(0, 8).map((s) => s.id) });
  const [, q] = await post('quote', night);
  assert.deepEqual([q.items[0].tier, q.subtotal, q.discount], ['VIP', 1_600_000, 80_000]);
  assert.equal((await post('quote', { ...night, promo: 'MAY10' }))[1].discount, 160_000);
});

test('tiền về trễ: ghế còn trống thì vẫn ra vé, ghế đã thuộc khách khác hoặc chuyển thiếu thì chờ hoàn tiền', async () => {
  const { clock, post, order, booking, sent } = setup();
  const late = await order(A, ['A1-01']), lost = await order(B, ['A1-02']), short = await order('c'.repeat(36), ['A1-03']);
  assert.equal(booking.markPaid(short.code, 1000).status, 'refund');
  clock.t += 10 * 60_000;
  assert.equal((await post('lookup', { code: late.code, contact: buyer.phone }))[1].status, 'expired');
  await post('holds', { session: A, seats: ['A1-02'] });
  assert.equal(booking.markPaid(late.code, late.total).status, 'paid');
  assert.equal(booking.markPaid(lost.code, lost.total).status, 'refund');
  assert.deepEqual(sent, [late.code]);
});

test('từ chối dữ liệu sai, và không cho thanh toán thử khi bán thật', async () => {
  const { post } = setup({ demo: false, pay: async () => ({}) });
  assert.equal((await post('holds', { session: A, seats: ['constructor'] }))[0], 400);
  assert.equal((await post('holds', { session: 'x', seats: ['A1-01'] }))[0], 400);
  assert.equal((await post('holds', { session: A, seats: SEATS.slice(0, 11).map((s) => s.id) }))[0], 400);
  await post('holds', { session: A, seats: ['A1-01'] });
  assert.equal((await post('orders', { session: A, ...buyer, phone: '123' }))[0], 400);
  assert.equal((await post('orders', { session: A, ...buyer, email: 'sai' }))[0], 400);
  const [, o] = await post('orders', { session: A, phone: buyer.phone });
  assert.equal(o.status, 'pending');
  assert.equal((await post('demo-pay', { code: o.code }))[0], 404);
  const unset = setup({ demo: false });
  await unset.post('holds', { session: A, seats: ['A1-01'] });
  assert.equal((await unset.post('orders', { session: A, ...buyer }))[0], 501);
});

test('soát vé: mỗi vé vào cổng một lần, vé nước đổi đủ số ly, đơn huỷ thì vé hết hiệu lực và ghế mở lại', async () => {
  const { post, order, login } = setup();
  const o = await order(A, ['A1-01', 'A1-02']);
  const [, paid] = await post('demo-pay', { code: o.code });
  const { token } = await login('cong', 'gate'), scan = (code, more) => post('scan', { token, code, ...more });
  assert.equal((await scan(paid.items[0].ticket, { use: 0 }))[1].usedAt, undefined);
  assert.equal((await scan(paid.items[0].ticket, { showId: '2027-01-03' }))[0], 409);
  assert.equal((await scan(paid.items[0].ticket))[0], 200);
  assert.equal((await scan(paid.items[0].ticket))[0], 409);
  assert.equal((await scan(paid.drink.code, { use: 2 }))[0], 200);
  assert.equal((await scan(paid.drink.code, { use: 1 }))[0], 409);
  const admin = await login('sep', 'admin');
  assert.equal((await post('order-cancel', { token, code: o.code }))[0], 403);
  assert.equal((await post('order-cancel', { token: admin.token, code: o.code }))[1].status, 'cancelled');
  assert.equal((await scan(paid.items[1].ticket))[0], 409);
  assert.equal((await post('holds', { session: B, seats: ['A1-01'] }))[0], 200);
});

test('Sale: đơn qua link giới thiệu được tính hoa hồng, chỉ xem được đơn của mình và số điện thoại bị che', async () => {
  const { post, order, login, booking } = setup();
  const sale = await login('lan', 'sale', 10);
  await booking.savePerson({ user: 'minh', role: 'sale', percent: 5, password: 'matkhau123' });
  const o = await order(A, ['A1-01'], { ref: sale.ref });
  assert.equal(o.seller, undefined);
  await post('demo-pay', { code: o.code });
  await post('demo-pay', { code: (await order(B, ['A1-02'])).code });
  const [, mine] = await post('report', { token: sale.token });
  assert.deepEqual([mine.total.orders, mine.total.commission], [1, 140_000]);
  const [, list] = await post('order-list', { token: sale.token, showId: '' });
  assert.deepEqual(list.map((x) => [x.code, x.phone, x.items[0].ticket]), [[o.code, '••• 678', undefined]]);
  assert.equal((await post('people', { token: sale.token }))[0], 403);
  assert.equal((await post('people', { token: 'x' }))[0], 401);
});

test('đăng nhập sai 5 lần bị khoá 1 phút, luôn còn ít nhất một quản trị viên', async () => {
  const { clock, post, login } = setup();
  const { token } = await login('sep', 'admin');
  for (let i = 0; i < 5; i++) assert.equal((await post('login', { user: 'sep', password: 'sai' }))[0], 401);
  assert.equal((await post('login', { user: 'sep', password: 'matkhau123' }))[0], 429);
  clock.t += 60_000;
  assert.equal((await post('login', { user: 'sep', password: 'matkhau123' }))[0], 200);
  assert.equal((await post('person', { token, user: 'sep', role: 'sale' }))[0], 409);
  assert.equal((await post('person', { token, user: 'moi', role: 'gate', password: 'ngan' }))[0], 400);
});
