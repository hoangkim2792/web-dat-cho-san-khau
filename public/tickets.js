import qrcode from './vendor/qr/qrcode.mjs';
import { BRAND, SEAT, TIERS } from './data.js';
import { $$, day, esc, files, hour, toast, vnd } from './ui.js';

const BARS = '212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232';
const STOP = '2331112';
// Mã vạch Code 128 bộ B, trả về đường nét SVG rộng w, cao h.
export function barcode(text, x, y, w, h) {
  const values = [104, ...Array.from(text, (c) => c.charCodeAt(0) - 32)];
  values.push(values.reduce((sum, v, i) => sum + v * Math.max(1, i), 0) % 103);
  const widths = values.map((v) => BARS.slice(v * 6, v * 6 + 6)).join('') + STOP;
  const unit = w / Array.from(widths, Number).reduce((a, b) => a + b);
  let at = x, path = '';
  Array.from(widths, Number).forEach((n, i) => { if (i % 2 === 0) path += `M${at.toFixed(2)} ${y}h${(n * unit).toFixed(2)}v${h}H${at.toFixed(2)}z`; at += n * unit; });
  return `<path d="${path}" fill="#111"/>`;
}
export function qrPath(text, x, y, size, margin = 0) {
  const code = qrcode(0, 'M');
  code.addData(text); code.make();
  const n = code.getModuleCount(), k = size / (n + margin * 2);
  let path = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (code.isDark(r, c)) path += `M${(x + (c + margin) * k).toFixed(2)} ${(y + (r + margin) * k).toFixed(2)}h${(k + 0.03).toFixed(2)}v${(k + 0.03).toFixed(2)}h-${(k + 0.03).toFixed(2)}z`;
  return `<path d="${path}" fill="#111" shape-rendering="crispEdges"/>`;
}
const wrap = (text, max) => text.split(' ').reduce((lines, word) => { if ((lines.at(-1) + word).length < max) lines[lines.length - 1] += `${word} `; else lines.push(`${word} `); return lines; }, ['']).slice(0, 2);
const t = (x, y, size, text, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" ${extra}>${esc(text)}</text>`;
const card = (h, tear, inside, label) => `<svg class="pass" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 ${h}" width="360" height="${h}" role="img" aria-label="${esc(label)}" font-family="Inter, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" fill="#1b1b1f">
  <path d="M16 1h328a15 15 0 0 1 15 15v${tear - 26}a10 10 0 0 0 0 20v${h - tear - 26}a15 15 0 0 1-15 15H16a15 15 0 0 1-15-15v-${h - tear - 26}a10 10 0 0 0 0-20V16A15 15 0 0 1 16 1z" fill="#fff" stroke="#f08a2c" stroke-width="2"/>
  <path d="M18 ${tear}h324" stroke="#c9c3ba" stroke-width="1.5" stroke-dasharray="5 5"/>${inside}</svg>`;

export const seatPass = (order, item) => {
  const s = SEAT[item.id], title = wrap(order.title, 30), y = 76 + title.length * 25;
  return card(470, 340, `
    ${t(22, 36, 19, BRAND.name, 'font-family="Georgia, serif" font-style="italic" font-weight="700" fill="#c2611a"')}${t(338, 35, 11, 'Vé vào cổng', 'text-anchor="end" fill="#77706a" font-weight="600"')}
    ${title.map((line, i) => t(22, 72 + i * 25, 20, line.trim(), 'font-weight="800"')).join('')}
    ${t(22, y, 12.5, day(order.start), 'fill="#55504b"')}${t(22, y + 18, 12.5, `${hour(order.start)} • Soát vé từ 15:00 • ${BRAND.place}`, 'fill="#55504b"')}
    <rect x="22" y="160" width="${22 + item.tier.length * 8.4}" height="22" rx="11" fill="${TIERS[item.tier].color}"/>${t(33, 175.5, 12, item.tier, 'fill="#fff" font-weight="700"')}
    ${t(21, 232, 44, item.id, 'font-weight="800" letter-spacing="-1"')}
    ${[['Khu', s.zone.replace('Khu ', '')], ['Hàng', s.group], ['Ghế', s.n]].map(([k, v], i) => t(22 + [0, 74, 122][i], 262, 10.5, k, 'fill="#8a837c"') + t(22 + [0, 74, 122][i], 279, 14, v, 'font-weight="700"')).join('')}
    ${qrPath(item.ticket, 218, 158, 122)}
    ${t(22, 306, 10.5, 'Người đặt', 'fill="#8a837c"')}${t(22, 322, 13, (order.name || order.phone).slice(0, 26), 'font-weight="600"')}
    ${t(218, 306, 10.5, 'Mã đơn', 'fill="#8a837c"')}${t(218, 322, 13, order.code, 'font-weight="700"')}
    ${barcode(item.ticket, 30, 362, 300, 62)}${t(180, 446, 12.5, item.ticket, 'text-anchor="middle" letter-spacing="2" font-family="ui-monospace, Menlo, Consolas, monospace"')}
    ${item.usedAt ? `<g transform="rotate(-14 180 250)"><rect x="96" y="222" width="168" height="44" rx="8" fill="#fff" stroke="#c22" stroke-width="3"/>${t(180, 251, 19, 'ĐÃ SOÁT VÉ', 'text-anchor="middle" fill="#c22" font-weight="800"')}</g>` : ''}`, `Vé ghế ${item.id}, mã ${item.ticket}`);
};
export const drinkPass = (order) => card(300, 176, `
    ${t(22, 36, 19, BRAND.name, 'font-family="Georgia, serif" font-style="italic" font-weight="700" fill="#c2611a"')}${t(22, 76, 26, 'Vé nước', 'font-weight="800"')}
    ${t(22, 102, 14, `Còn ${order.drink.total - order.drink.used}/${order.drink.total} đồ uống`, 'font-weight="700" fill="#1a7a4c"')}${t(22, 124, 12, 'Đổi tại quầy bar trong đêm diễn.', 'fill="#55504b"')}${t(22, 148, 12, `Mã đơn ${order.code}`, 'fill="#55504b"')}
    ${qrPath(order.drink.code, 222, 24, 118)}
    ${barcode(order.drink.code, 30, 194, 300, 60)}${t(180, 277, 12.5, order.drink.code, 'text-anchor="middle" letter-spacing="2" font-family="ui-monospace, Menlo, Consolas, monospace"')}`, `Vé nước ${order.drink.total} ly, mã ${order.drink.code}`);

export const ticketSheet = (order) => `<div class="passes">${order.items.map((i) => seatPass(order, i)).join('')}${drinkPass(order)}</div>`;

// Gộp mọi vé, hoặc mã QR thanh toán, trong khung thành một ảnh PNG.
export async function saveImage(root, name) {
  const pictures = await Promise.all($$('.pass, .qr', root).map((svg) => new Promise((done, fail) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => fail(new Error('Trình duyệt không tạo được ảnh.'));
    img.src = `data:image/svg+xml,${encodeURIComponent(svg.outerHTML)}`;
  })));
  const k = 2, gap = 20, canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  canvas.width = 400 * k; canvas.height = (gap + pictures.reduce((sum, p) => sum + p.height + gap, 0)) * k;
  pen.fillStyle = '#f3ede4'; pen.fillRect(0, 0, canvas.width, canvas.height);
  let y = gap;
  for (const p of pictures) { pen.drawImage(p, gap * k, y * k, p.width * k, p.height * k); y += p.height + gap; }
  if (await files.save(name, await new Promise((done) => canvas.toBlob(done, 'image/png'))) !== false) toast('Đã lưu ảnh.');
}
export const receipt = (order) => `<ul class="lines">${order.items.map((i) => `<li><span>${i.id} <span class="muted">${i.tier}</span></span><span>${vnd(i.price)}</span></li>`).join('')}
  ${order.discount ? `<li><span>Tạm tính</span><span>${vnd(order.subtotal)}</span></li><li class="off"><span>Ưu đãi ${esc(order.offer)}</span><span>−${vnd(order.discount)}</span></li>` : ''}<li class="sum"><span>Tổng thanh toán</span><b>${vnd(order.total)}</b></li></ul>`;
