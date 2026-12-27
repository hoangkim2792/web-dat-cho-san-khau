// Tiện ích dùng chung cho trang khách (app.js) và trang nội bộ (staff.js)
export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const icon = (name) => `<svg><use href="#i-${name}"/></svg>`;
export const vnd = (n) => `${n.toLocaleString('vi-VN')}đ`;
const inVN = (options) => { const f = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', ...options }); return (at) => f.format(new Date(at)); };
const longDay = inVN({ weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
export const day = (at) => { const text = longDay(at); return text[0].toUpperCase() + text.slice(1); };
export const hour = inVN({ hour: '2-digit', minute: '2-digit' });
const shortDay = inVN({ day: '2-digit', month: '2-digit' });
export const moment = (at) => `${hour(at)} ${shortDay(at).replace('-', '/')}`;
export const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
export const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

// localStorage có thể bị trình duyệt chặn: khi đó chỉ nhớ trong lần mở này.
const memory = {};
export const store = {
  get: (key, fallback) => { try { return JSON.parse(localStorage[key]); } catch { return memory[key] ?? fallback; } },
  set: (key, value) => { memory[key] = value; try { localStorage[key] = JSON.stringify(value); } catch {} },
};
export const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');

export async function api(name, body) {
  const res = await fetch(`/api/${name}`, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .catch(() => { throw new Error('Mất kết nối máy chủ, vui lòng thử lại.'); });
  const data = await res.json().catch(() => ({ error: 'Máy chủ trả lời sai định dạng.' }));
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status, info: data.info });
  return data;
}

let timer;
export function toast(message, ms = 3400) {
  const el = $('#toast');
  // Mở lại popover mỗi lần để thông báo luôn nằm trên hộp thoại đang mở.
  el.hidePopover(); el.showPopover();
  el.textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => el.hidePopover(), ms);
}

export function modal(title, body, kind = '') {
  const el = $('#modal');
  el.dataset.kind = kind;
  el.innerHTML = `<header><h2>${title}</h2><button class="round" data-act="close" aria-label="Đóng">${icon('x')}</button></header>${body}`;
  if (!el.open) el.showModal();
  el.scrollTop = 0;
  return el;
}
export const closeModal = () => $('#modal').close();

export function report(error) {
  const slot = $('#modal').open && $('#modal .error');
  if (slot) slot.textContent = error.message; else toast(error.message);
  if (!error.status) console.error(error);
}

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Đã sao chép.'); } catch { toast(`Chưa sao chép được, hãy chép tay: ${text}`, 7000); }
}

// Những việc phụ thuộc nơi trang đang chạy; bản xem thử thay bằng cách riêng của khung xem.
export const files = {
  // Trả về false khi khách đóng bảng chia sẻ mà không lưu.
  async save(name, blob) {
    const file = new File([blob], name, { type: blob.type });
    // iPhone cất file tải về trong mục Tệp; bảng chia sẻ mới có nút lưu vào thư viện ảnh, nơi app ngân hàng đọc mã QR.
    if (/iPhone/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
      const error = await navigator.share({ files: [file] }).then(() => null, (e) => e);
      if (!error || error.name === 'AbortError') return !error;
    }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  },
  canPrint: true,
  link: (hash) => `${location.origin}${location.pathname}#${hash}`,
};
