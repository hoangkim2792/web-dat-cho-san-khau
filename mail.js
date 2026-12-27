import { createTransport } from 'nodemailer';
import qrcode from 'qrcode-generator';
import { BRAND } from './public/data.js';

const esc = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const when = (iso) => new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const picture = (text) => { const code = qrcode(0, 'M'); code.addData(text); code.make(); return Buffer.from(code.createDataURL(6, 24).split(',')[1], 'base64'); };

export function letter(order, site) {
  const codes = [...order.items.map((i) => [i.ticket, `Ghế ${i.id}`, i.tier]), [order.drink.code, 'Vé nước', `${order.drink.total} ly`]];
  return {
    subject: `Vé ${order.title} • ${order.code}`,
    html: `<div style="font:15px/1.5 Arial,sans-serif;color:#1b1b1f;max-width:560px"><h2>${esc(order.title)}</h2><p>${esc(when(order.start))}, ${esc(BRAND.place)}<br>Mã đơn <b>${order.code}</b>. Đã thanh toán ${order.total.toLocaleString('vi-VN')}đ.</p>
      ${codes.map(([, name, note], i) => `<table style="border:1px solid #ddd;border-radius:10px;margin:0 0 12px;padding:8px"><tr><td><img src="cid:qr${i}" width="140" height="140" alt="Mã QR ${esc(name)}"></td><td style="padding-left:14px"><b style="font-size:20px">${esc(name)}</b><br>${esc(note)}</td></tr></table>`).join('')}
      <p>Đưa mã QR cho nhân viên soát vé. Xem lại vé tại <a href="${esc(site)}/#ve">${esc(site)}</a>, mục Vé của tôi, bằng mã đơn và số điện thoại.</p></div>`,
    attachments: codes.map(([text], i) => ({ filename: `ve-${i + 1}.gif`, content: picture(text), cid: `qr${i}` })),
  };
}

export function mailer(url, from, site) {
  const post = createTransport(url);
  return (order) => {
    if (order.email) post.sendMail({ from: from ?? `"${BRAND.name}" <${decodeURIComponent(new URL(url).username)}>`, to: order.email, ...letter(order, site) }).catch((error) => console.error(`Không gửi được email đơn ${order.code}:`, error.message));
  };
}
