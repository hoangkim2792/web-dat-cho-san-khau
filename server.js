import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createBooking, emptyState } from './booking.js';
import { mailer } from './mail.js';

const { PORT = 3000, DEMO, DATA_FILE, ADMIN_PASSWORD, SITE_URL = `http://localhost:${PORT}`, TRUST_PROXY,
  PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY, SMTP_URL, MAIL_FROM } = process.env;
const root = import.meta.dirname;
const file = DATA_FILE ?? join(root, 'data.json');

// ---------- payOS: https://payos.vn/docs/api ----------
// payOS chỉ trả mã BIN. Tên lấy theo https://api.vietqr.io/v2/banks; mã lạ thì trang hiện số BIN.
const BANKS = { 970422: 'MB Bank', 970416: 'ACB', 970418: 'BIDV', 970448: 'OCB', 970452: 'KienlongBank', 970415: 'VietinBank', 970436: 'Vietcombank', 970405: 'Agribank', 970407: 'Techcombank', 970432: 'VPBank', 970423: 'TPBank', 970403: 'Sacombank', 970437: 'HDBank', 970441: 'VIB', 970443: 'SHB', 970426: 'MSB' };
const sign = (data) => createHmac('sha256', PAYOS_CHECKSUM_KEY)
  .update(Object.keys(data).sort().map((k) => `${k}=${[null, undefined, 'null', 'undefined'].includes(data[k]) ? '' : data[k]}`).join('&')).digest('hex');
async function payos(order, until) {
  const back = `${SITE_URL}/#${order.showId}`;
  const data = { orderCode: Number(order.code.slice(2)), amount: order.total, description: order.code, cancelUrl: back, returnUrl: back };
  const res = await fetch('https://api-merchant.payos.vn/v2/payment-requests', {
    method: 'POST', signal: AbortSignal.timeout(10_000),
    headers: { 'Content-Type': 'application/json', 'x-client-id': PAYOS_CLIENT_ID, 'x-api-key': PAYOS_API_KEY },
    body: JSON.stringify({ ...data, expiredAt: Math.floor(until / 1000), signature: sign(data) }),
  });
  const { code, desc, data: link } = await res.json();
  if (code !== '00') throw new Error(`payOS từ chối: ${code} ${desc}`);
  return { bin: link.bin, name: BANKS[link.bin] ?? '', account: link.accountNumber, owner: link.accountName, note: link.description, qr: link.qrCode, url: link.checkoutUrl };
}
function payosPaid({ data, signature }) {
  const ours = Buffer.from(sign(data ?? {})), theirs = Buffer.from(String(signature));
  if (ours.length !== theirs.length || !timingSafeEqual(ours, theirs)) return [401, { error: 'Sai chữ ký.' }];
  const code = `SK${data.orderCode}`;
  // payOS gửi một đơn mẫu khi đăng ký webhook, nên mã lạ vẫn trả 200.
  if (data.code === '00' && booking.has(code)) booking.markPaid(code, data.amount);
  return [200, { ok: true }];
}

// shortcut: một tiến trình, lưu một file JSON; chuyển sang cơ sở dữ liệu khi chạy nhiều máy chủ.
const state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : emptyState();
const booking = createBooking({
  state,
  save: () => { writeFileSync(`${file}.tmp`, JSON.stringify(state)); renameSync(`${file}.tmp`, file); },
  demo: DEMO === '1',
  mail: !!SMTP_URL,
  ...(PAYOS_CHECKSUM_KEY && { pay: payos }),
  ...(SMTP_URL && { notify: mailer(SMTP_URL, MAIL_FROM, SITE_URL) }),
});
if (ADMIN_PASSWORD) await booking.savePerson({ user: 'admin', name: 'Quản trị', role: 'admin', password: ADMIN_PASSWORD });
else if (DEMO === '1') for (const [user, name, role, percent] of [['admin', 'Chủ sân khấu', 'admin'], ['soatve', 'Nhân viên soát vé', 'gate'], ['sale', 'Bạn Sale mẫu', 'sale', 10]]) await booking.savePerson({ user, name, role, percent, password: 'demo1234' });

// ---------- HTTP ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.webp': 'image/webp' };
const VENDOR = { qr: 'qrcode-generator/dist', jsqr: 'jsqr/dist' };
const SAFE = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; frame-ancestors 'self'; base-uri 'none'; form-action 'self'",
};

async function readBody(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) throw new SyntaxError('too large');
  }
  const body = raw ? JSON.parse(raw) : {};
  if (typeof body !== 'object' || !body) throw new SyntaxError('not an object');
  return body;
}

function locate(pathname) {
  const [, first, ...rest] = pathname.split('/');
  const vendor = first === 'vendor' && Object.hasOwn(VENDOR, rest[0]);
  const base = vendor ? join(root, 'node_modules', VENDOR[rest[0]]) : join(root, 'public');
  const path = normalize(join(base, vendor ? rest.slice(1).join('/') : pathname === '/' ? 'index.html' : pathname));
  return path.startsWith(base + sep) ? [path, vendor] : [];
}

const packed = new Map(), calls = new Map();
setInterval(() => calls.clear(), 60_000).unref();
// Chặn một địa chỉ gọi dồn dập (giữ chỗ hàng loạt, dò mật khẩu).
const tooMany = (req) => {
  const ip = (TRUST_PROXY && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;
  calls.set(ip, (calls.get(ip) ?? 0) + 1);
  return calls.get(ip) > 300;
};

const server = createServer(async (req, res) => {
  const json = (status, body) => res.writeHead(status, { ...SAFE, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
  try {
    const pathname = decodeURIComponent(req.url.split('?')[0]);
    if (pathname.startsWith('/api/')) {
      if (req.method === 'POST' && tooMany(req)) return json(429, { error: 'Thao tác quá nhanh, vui lòng thử lại sau một phút.' });
      const body = req.method === 'POST' ? await readBody(req) : {};
      if (pathname === '/api/payos' && PAYOS_CHECKSUM_KEY) return json(...payosPaid(body));
      return json(...await booking.handle(req.method, pathname.slice(5), body));
    }
    const [path, vendor] = locate(pathname);
    let body = path && (packed.get(path) ?? await readFile(path).catch(() => null));
    if (!body) return res.writeHead(404, { ...SAFE, 'Content-Type': 'text/plain; charset=utf-8' }).end('Không tìm thấy');
    const image = extname(path) === '.webp';
    const head = { ...SAFE, 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'Cache-Control': vendor || image ? 'public, max-age=604800' : 'no-cache' };
    if (!image && /\bgzip\b/.test(req.headers['accept-encoding'])) {
      if (!packed.has(path)) { body = gzipSync(body); if (vendor) packed.set(path, body); }
      head['Content-Encoding'] = 'gzip';
    } else if (packed.has(path)) body = await readFile(path);
    return res.writeHead(200, head).end(body);
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof URIError) return json(400, { error: 'Yêu cầu không hợp lệ.' });
    console.error(error);
    return json(500, { error: 'Máy chủ gặp lỗi.' });
  }
});
server.listen(PORT, () => console.log(`http://localhost:${server.address().port}`));
