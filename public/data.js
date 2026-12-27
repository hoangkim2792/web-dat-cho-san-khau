// Toàn bộ nội dung cần thay khi dùng thật: thương hiệu, liên hệ, tài khoản nhận tiền, hạng vé, sơ đồ ghế, lịch diễn, ưu đãi.
export const BRAND = {
  name: 'Sân Khấu Mây',
  place: 'Đồi Thông',
  slogan: 'Nhạc sống giữa rừng thông',
  about: 'Sân khấu gỗ tròn ngoài trời bên vách núi, khán đài ba phía ôm trọn sân khấu, quầy bar và quán cà phê ngay trong khuôn viên.',
  address: 'Địa chỉ mẫu, Đồi Thông',
  hours: 'Soát vé từ 15:00 đến 20:00. Biểu diễn 20:00 – 22:30.',
  rules: [
    'Giá vé đã gồm 01 đồ uống mỗi ghế.',
    'Trẻ dưới 6 tuổi miễn phí khi ngồi cùng ghế phụ huynh.',
    'Khu B, C, D, E có mái che. Khu A ngoài trời, có sẵn áo mưa.',
    'Không mang đồ ăn, thức uống, chất dễ cháy vào khu biểu diễn.',
  ],
  hotline: ['0900 000 000', '0900 000 001'],
  messenger: '',
  zalo: '',
  // bin là mã ngân hàng theo chuẩn VietQR; 999999 là mã giả để không ai chuyển nhầm tiền.
  bank: { bin: '999999', name: 'Ngân hàng mẫu', account: '0000000000', owner: 'SAN KHAU MAY' },
};

export const TIERS = {
  VVIP: { color: '#d9298a', note: 'Sát sân khấu' },
  VIP: { color: '#e72d35', note: 'Tầm nhìn đẹp' },
  Standard: { color: '#2f5bff', note: 'Thoáng rộng' },
  Economy: { color: '#12915a', note: 'Tiết kiệm' },
};

export const PROMOS = { MAY10: { percent: 10 }, DOITHONG50K: { amount: 50000 } };
export const GROUP = { seats: 8, percent: 5 }; // tự giảm khi đặt đủ số ghế

// Mỗi dòng là một đoạn ghế liền nhau, tọa độ tính bằng mét, tâm sân khấu ở (0, -14.4), z dương là phía khán giả:
// hàng, khu, kiểu ghế, hạng (số ghế + chữ X=VVIP V=VIP S=Standard E=Economy), số ghế đầu, [x,y,z] đầu, [x,z] cuối, điểm đầu và cuối trên sơ đồ 2D
const ROWS = [
  ['A1', 'A1', 'shell', '18X', 1, [-4.2, 0.22, 0.15], [5.66, 0.15], [285, 240.5], [492.4, 240.5]],
  ['A1', 'A1', 'shell', '17X', 19, [5.24, 0.48, 1.15], [-4.04, 1.15], [480.2, 250.5], [285, 250.5]],
  ['A2', 'A2', 'bean', '12X', 1, [-4.2, 0.74, 2.25], [2.18, 2.25], [285, 260.5], [419.2, 260.5]],
  ...[0, 1, 2, 3, 4].map((i) => ['A3', 'A3 Lưới', 'bean', '2S', 1 + 2 * i, [-14.8 + 2.15 * i, 0.34, -9.4], [-13.95 + 2.15 * i, -9.4], [113 + 23 * i, 165], [121.5 + 23 * i, 165]]),
  ['A4', 'A4 – A5', 'white', '20V', 1, [-15.8, 0.34, -6.5], [-4.78, -6.5], [110, 186], [250.6, 186]],
  ['A4', 'A4 – A5', 'white', '20V', 21, [-15.56, 0.58, -5.38], [-4.54, -5.38], [110, 195], [250.6, 195]],
  ['A5', 'A4 – A5', 'director', '18S', 1, [-15.56, 0.82, -4.26], [-4.76, -4.26], [110, 205], [250.6, 205]],
  ['A6', 'A6', 'shell', '9S', 1, [-17.3, 1.45, -4.05], [-17.3, -8.85], [93, 216], [93, 150.4]],
  ['A6', 'A6', 'shell', '8S', 10, [-18.35, 1.84, -4.05], [-18.35, -8.25], [83, 216], [83, 158.6]],
  ['A7', 'A7 – A9', 'director', '9V', 1, [5.2, 0.22, -6], [5.2, -10.88], [431, 198], [437.8, 130.8]],
  ['A8', 'A7 – A9', 'director', '10V', 1, [6.25, 0.48, -6.26], [6.25, -11.75], [442, 198], [449.7, 122.4]],
  ['A9', 'A7 – A9', 'director', '12V', 1, [7.3, 0.74, -6], [7.3, -12.71], [453, 198], [462.4, 105.6]],
  ...[[1.3, 5.95, 0, '19V'], [1.58, 7.07, 0.2, '19S'], [1.88, 8.19, 0, '19S']].flatMap(([y, z, dx, tiers], i) => [
    [`B${i + 1}`, 'B1 – B4', 'white', '4S', 1, [-6.45 + dx, y, z], [-4.77 + dx, z], [216, 294 + 9.5 * i], [249.6, 294 + 9.5 * i]],
    [`B${i + 1}`, 'B1 – B4', 'white', tiers, 5, [-4.05 + dx, y, z], [6.21 + dx, z], [282, 294 + 9.5 * i], [512.4, 294 + 9.5 * i]]]),
  ['B4', 'B1 – B4', 'bench', '20S', 1, [-4.7, 2.26, 10.55], [6.32, 10.55], [286, 343], [515.9, 343]],
  ['B4', 'B1 – B4', 'bench', '5V2S8V2S4V', 21, [6.75, 2.64, 11.7], [-4.85, 11.7], [528, 354], [286, 354]],
  ['B5', 'B5 – B6', 'shell', '3S7V', 1, [-11.75, 2.46, 0.75], [-6.53, 0.75], [179, 272], [251.9, 272]],
  ['B6', 'B5 – B6', 'shell', '3S7V', 1, [-11.51, 2.68, 1.85], [-6.29, 1.85], [179, 281], [251.9, 281]],
  ['B7', 'B7 – B12', 'white', '5S10V', 1, [-14, 3.18, 6.22], [-14, -2.32], [62, 262], [62, 150]],
  ['B8', 'B7 – B12', 'white', '5S10V', 1, [-15.1, 3.44, 5.94], [-15.1, -2.6], [52, 262], [52, 150]],
  ['B9', 'B7 – B12', 'white', '15S', 1, [-16.2, 3.71, 6.22], [-16.2, -2.32], [42, 262], [42, 150]],
  ['B10', 'B7 – B12', 'white', '13S', 1, [-17.3, 3.99, 4.72], [-17.3, -2.6], [32, 246], [32, 150]],
  ['B11', 'B7 – B12', 'white', '13E', 1, [-18.4, 4.28, 5], [-18.4, -2.32], [22, 246], [22, 150]],
  ['B12', 'B7 – B12', 'white', '13E', 1, [-19.5, 4.58, 4.72], [-19.5, -2.6], [12, 246], [12, 150]],
  ...[1.02, 1.32, 1.63, 1.95].map((y, i) => ['C', 'Khu C', 'white', i ? '8S' : '8V', 1 + 8 * i, [8.65 + 1.1 * i, y, i % 2 ? -7.03 : -6.75], [8.65 + 1.1 * i, i % 2 ? -12.49 : -12.21], [483 + 10.2 * i, 163], [483 + 10.2 * i, 104.2]]),
  ['D1', 'D1 – D2', 'shell', '4V', 1, [8.5, 4.55, 1.18], [10.48, 1.18], [484, 196], [512.5, 196]],
  ['D2', 'D1 – D2', 'shell', '4V', 1, [8.74, 5.08, 2.28], [10.72, 2.28], [484, 206], [512.5, 206]],
  ...[3.96, 4.49, 5.04, 5.62, 6.22, 6.85, 7.5].flatMap((y, i) => {
    const x = 8.65 + 1.16 * i, z = i % 2 ? -13.21 : -13.48, mx = 539 + 9.8 * i;
    return [[`D${i + 3}`, 'D3 – D10', 'shell', i === 6 ? '12S' : i ? '4S6V2S' : '4S8V', 1, [x, y, z], [x, z + 6.27], [mx, 51], [mx, 129.1]],
      [`D${i + 3}`, 'D3 – D10', 'shell', i === 6 ? '10S' : '10V', 13, [x, y, z + 7.89], [x, z + 13.02], [mx, 148], [mx, 211.9]]];
  }),
  ['D10', 'D3 – D10', 'shell', '23S', 1, [16.77, 8.18, -13.21], [16.77, -0.19], [607.6, 51], [607.6, 211.9]],
  ['E0', 'E0 – E5', 'shell', '28V', 1, [-8.78, 4.95, 5.95], [6.745, 5.95], [198, 379], [491, 379]],
  ['E1', 'E0 – E5', 'shell', '12V2S12V3S3V', 1, [-8.52, 5.4, 7.1], [9.305, 7.1], [198, 390.2], [534.3, 390.2]],
  ['E2', 'E0 – E5', 'white', '12V2S12V2S4V', 1, [-8.78, 5.87, 8.25], [9.045, 8.25], [198, 401.4], [534.3, 401.4]],
  ['E3', 'E0 – E5', 'white', '12V2S12V2S4V', 1, [-8.52, 6.36, 9.4], [9.305, 9.4], [198, 412.6], [534.3, 412.6]],
  ['E4', 'E0 – E5', 'white', '32S', 1, [-8.78, 6.87, 10.55], [9.045, 10.55], [198, 423.8], [534.3, 423.8]],
  ['E5', 'E0 – E5', 'white', '32E', 1, [-8.52, 7.4, 11.7], [9.305, 11.7], [198, 435], [534.3, 435]],
  ...[[6.08, '15V'], [6.6, '15V'], [7.15, '15V'], [7.73, '14V'], [8.34, '14S'], [8.98, '14S']].map(([y, tiers], i) => {
    const x = -14.2 - 1.12 * i, z = i % 2 ? 8.96 : 9.24, mx = 146.5 - 10.5 * i, long = i < 3;
    return [`E${i + 7}`, 'E7 – E12', 'shell', tiers, 1, [x, y, z], [x, z - (long ? 8.54 : 7.93)], [mx, 426], [mx, long ? 305.6 : 314.2]];
  }),
];

const LETTER = { X: 'VVIP', V: 'VIP', S: 'Standard', E: 'Economy' };
export const SEATS = ROWS.flatMap(([group, zone, type, tiers, first, [x, y, z], [x2, z2], [mx, my], [mx2, my2]], row) => {
  const each = [...tiers.matchAll(/(\d+)(\w)/g)].flatMap(([, n, letter]) => Array(+n).fill(LETTER[letter]));
  return each.map((tier, i) => {
    const t = i / (each.length - 1), n = first + i;
    return {
      id: `${group}-${String(n).padStart(2, '0')}`, n, row, group, zone, type, tier,
      x: x + (x2 - x) * t, y, z: z + (z2 - z) * t, mx: mx + (mx2 - mx) * t, my: my + (my2 - my) * t,
    };
  });
});
export const SEAT = Object.fromEntries(SEATS.map((s) => [s.id, s]));
export const ZONES = [...new Set(SEATS.map((s) => s.zone))];

export const STAGE = { x: 0, y: 0.82, z: -14.4, r: 4.35 };
const OPEN = ['A1', 'A2', 'A3 Lưới', 'A4 – A5', 'A6'];
export const facts = (s) => ({
  far: Math.round(Math.hypot(s.x, s.y - STAGE.y, s.z - STAGE.z) * 10) / 10,
  high: Math.round(s.y * 10) / 10,
  angle: Math.round((Math.atan2(Math.abs(s.x), s.z - STAGE.z) * 180) / Math.PI),
  space: OPEN.includes(s.zone) ? 'Ngoài trời' : s.zone === 'A7 – A9' ? 'Bán ngoài trời' : s.zone === 'Khu C' ? 'Trong nhà' : 'Dưới mái che',
});

// Hình trang trí và chữ trên sơ đồ 2D: chữ, x, y, rộng, cao, nền, màu chữ, xoay dọc
export const LABELS = [
  ['', 325, 172, 45, 48, '#6b4526'],
  ['LỐI ĐI', 166, 217, 443, 13, '#f4f6fb', '#101a3c'],
  ['QUẦY VÉ • QUẦY BAR', 166, 237, 91, 23, '#ffd21f', '#101a3c'],
  ['BẬC THANG', 259, 235, 9, 51, '#6b4526', '#fff', 1],
  ['CỔNG CHÍNH', 150, 217, 14, 58, '#6b4526', '#fff', 1],
  ['LƯỚI VÕNG', 282, 271, 194, 12, '#ffd21f', '#101a3c'],
  ['LỐI ĐI', 166, 320, 399, 10, '#2857d1', '#fff'],
  ['', 548, 329, 17, 34, '#2857d1'],
  ['LỐI ĐI', 75, 279, 83, 11, '#2857d1', '#fff'],
  ['CẦU THANG', 573, 238, 26, 69, '#6b4526', '#fff', 1],
  ['CẦU THANG', 553, 364, 66, 22, '#6b4526', '#fff'],
  ['SÂN VƯỜN', 523, 45, 9, 172, '#2857d1', '#fff', 1],
  ['LỐI ĐI', 533, 134, 82, 9, '#2857d1', '#fff'],
  ['KHÁN ĐÀI D', 533, 14, 82, 22, '#0c1c5c', '#ffe08a'],
  ['TẦNG TRÊN', 478, 80, 42, 10, '#0c1c5c', '#ffe08a'],
  ['KHU LƯỚI', 130, 144, 66, 9, 'none', '#fff'],
  ['BỒN HOA', 8, 254, 28, 12, '#0c1c5c', '#fff'],
];

const show = (date, title, prices, special) => ({
  id: date, title, special: !!special,
  start: `${date}T20:00:00+07:00`, end: `${date}T22:30:00+07:00`,
  prices: Object.fromEntries(prices.map((k, i) => [(prices.length === 4 ? Object.keys(TIERS) : ['VIP', 'Standard'])[i], k * 1000])),
});
// Đêm thường chỉ bán hai hạng: VVIP tính như VIP, Economy tính như Standard.
export const tierIn = (s, night) => (s.tier in night.prices ? s.tier : s.tier === 'VVIP' ? 'VIP' : 'Standard');
export const priceIn = (s, night) => night.prices[tierIn(s, night)];

const THUONG = [200, 150];
const CUOI_TUAN = [300, 250];
export const SHOWS = [
  show('2026-12-27', 'Minh Khang - Bảo Vy', THUONG),
  show('2026-12-28', 'Hải Phong - Thu Lam', THUONG),
  show('2026-12-30', 'Minh Khang - Diệu Anh', THUONG),
  show('2026-12-31', 'Đêm giao thừa: Hải Phong - Ngọc Hà', CUOI_TUAN),
  show('2027-01-01', 'Chào năm mới: Trần Vũ & Khách mời', [1350, 1000, 800, 650], true),
  show('2027-01-02', 'Lam Phương Anh - Mùa Yêu', [1400, 1300, 950, 650], true),
  show('2027-01-03', 'Minh Khang - Bảo Vy', THUONG),
  show('2027-01-08', 'Hải Phong - Thuỳ Chi', CUOI_TUAN),
  show('2027-01-09', 'Quốc Hiếu - Diệu Anh', CUOI_TUAN),
  show('2027-01-15', 'Acoustic dưới tán thông', THUONG),
  show('2027-01-23', 'Đêm Saxophone', CUOI_TUAN),
  show('2027-02-11', 'Đức Thiện - Du Xuân (Mùng 6 Tết)', [2500, 2100, 1800, 1500], true),
  show('2027-02-20', 'Anh Tú Band - May Mắn', [1200, 1000, 800, 600], true),
  show('2027-03-06', 'Lệ Thu Trang - Đêm Tình Ca', [1800, 1600, 1400, 1200], true),
];
