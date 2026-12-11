// fonts.js — sổ font của M4: nạp font biến thiên thành NHIỀU FontFace (mỗi biến thể trục một tên họ riêng).
// Vì sao: ctx.font của Canvas 2D không nhận font-variation-settings. Mỗi biến thể được đăng ký từ CÙNG một file
// (tải một lần thành ArrayBuffer) với descriptor đơn trị: weight '900', stretch '92%' (→ trục wdth = 92, wght = 900)
// và variationSettings cho trục không có descriptor CSS (GRAD, YTLC, opsz). Đã kiểm trong Chrome headless
// (ANGLE D3D11): bề rộng đo bằng measureText khớp bảng fontTools A.2 trong 0,1 % (xem checkFonts / README mục 8).
//   KitArchivo_w92 … KitArchivo_w75     Archivo 900, wdth 92 → 75 (bước 1)
//   KitRobotoFlex_w95_g0 / _g150 / _gm40 Roboto Flex 800, wdth 95/91/87/83/79/75, YTLC 535, opsz 48, GRAD 0 / +150 / −40
//   KitBricolage_w95 … _w75              Bricolage Grotesque 800, opsz 96, wdth 95/90/85/80/75
//   KitRubik (300–900), KitSpaceGrotesk (300–700), KitSpaceGroteskT (+ "tnum"), KitMontserrat (800/900)
//   Phụ (chỉ nạp khi gọi loadFamily): KitBigShoulders, KitOutfit, KitInter, KitInterT, KitPlex_w90 / _w75
// Mọi tên họ có tiền tố Kit… để không lẫn font cài trong máy.

const DIR = new URL('./fonts/', import.meta.url);
const FILES = {
  archivo: 'Archivo/Archivo[wdth,wght].ttf',
  robotoflex: 'RobotoFlex/RobotoFlex[GRAD,opsz,slnt,wdth,wght].ttf',
  bricolage: 'BricolageGrotesque/BricolageGrotesque[opsz,wdth,wght].ttf',
  rubik: 'Rubik/Rubik[wght].ttf',
  spacegrotesk: 'SpaceGrotesk/SpaceGrotesk[wght].ttf',
  montserrat900: 'Montserrat-Black.otf',
  montserrat800: 'Montserrat-ExtraBold.otf',
  bigshoulders: 'BigShouldersDisplay/BigShouldersDisplay[wght].ttf',
  outfit: 'Outfit/Outfit[wght].ttf',
  inter: 'Inter/InterVariable.ttf',
  plex: 'IBMPlexSans/IBMPlexSans[wdth,wght].ttf',
};

const range = (a, b, step) => { const o = []; for (let v = a; v >= b - 1e-9; v -= step) o.push(Math.round(v)); if (o[o.length - 1] !== b) o.push(b); return o; };
export const ARCHIVO_WDTH = range(92, 75, 1);
export const ROBOTO_WDTH = [95, 91, 87, 83, 79, 75];
export const BRICOLAGE_WDTH = [95, 90, 85, 80, 75];
export const ROBOTO_GRAD = { g0: 0, g150: 150, gm40: -40 };

// Họ font logic → danh sách biến thể { family, file, desc }.
export const FAMILIES = {
  archivo: () => ARCHIVO_WDTH.map((w) => ({ family: `KitArchivo_w${w}`, file: 'archivo', desc: { weight: '900', stretch: `${w}%` } })),
  robotoflex: () => ROBOTO_WDTH.flatMap((w) => Object.entries(ROBOTO_GRAD).map(([k, gv]) => ({
    family: `KitRobotoFlex_w${w}_${k}`, file: 'robotoflex', desc: { weight: '800', stretch: `${w}%`, variationSettings: `'GRAD' ${gv}, 'YTLC' 535, 'opsz' 48` },
  }))),
  bricolage: () => BRICOLAGE_WDTH.map((w) => ({ family: `KitBricolage_w${w}`, file: 'bricolage', desc: { weight: '800', stretch: `${w}%`, variationSettings: `'opsz' 96` } })),
  // Archivo cho chữ giao diện (0.3): nhãn 700 wdth 88, viên bước / ghi chú 800 wdth 84
  archivo_ui: () => [
    { family: 'KitArchivoL_w88', file: 'archivo', desc: { weight: '700', stretch: '88%' } },
    { family: 'KitArchivoM_w84', file: 'archivo', desc: { weight: '800', stretch: '84%' } },
  ],
  rubik: () => [{ family: 'KitRubik', file: 'rubik', desc: { weight: '300 900' } }],
  spacegrotesk: () => [
    { family: 'KitSpaceGrotesk', file: 'spacegrotesk', desc: { weight: '300 700' } },
    { family: 'KitSpaceGroteskT', file: 'spacegrotesk', desc: { weight: '300 700', featureSettings: '"tnum" 1' } },
  ],
  montserrat: () => [
    { family: 'KitMontserrat', file: 'montserrat900', desc: { weight: '900' } },
    { family: 'KitMontserrat', file: 'montserrat800', desc: { weight: '800' } },
  ],
  bigshoulders: () => [{ family: 'KitBigShoulders', file: 'bigshoulders', desc: { weight: '100 900' } }],
  outfit: () => [{ family: 'KitOutfit', file: 'outfit', desc: { weight: '100 900' } }],
  inter: () => [
    { family: 'KitInter', file: 'inter', desc: { weight: '100 900' } },
    { family: 'KitInterT', file: 'inter', desc: { weight: '100 900', featureSettings: '"tnum" 1' } },
  ],
  plex: () => [90, 75].map((w) => ({ family: `KitPlex_w${w}`, file: 'plex', desc: { weight: '100 700', stretch: `${w}%` } })),
};

// Vai trò font (cho README / mẫu chữ): họ logic → mô tả
export const ROLES = {
  archivo: 'phụ đề science_pro_de (900, wdth 92→75), thẻ cảnh báo (900, wdth 88)',
  archivo_ui: 'nhãn bám điểm + nhãn phụ thẻ số (700, wdth 88), viên bước (800, wdth 84)',
  robotoflex: 'phụ đề kinetic_impact_de (800, wdth 95→75, GRAD −40/0/+150, YTLC 535, opsz 48)',
  rubik: 'phụ đề sliding_pill_clean (850)',
  bricolage: 'tiêu đề hook / câu hỏi cuối (800, opsz 96, wdth 95→75)',
  spacegrotesk: 'chỉ CON SỐ lớn + đơn vị trong thẻ số / so sánh (700, tnum)',
  montserrat: 'preset cũ classic (900 / 800)',
  bigshoulders: 'dự phòng tiêu đề hẹp cao (bộ phối 2)',
  outfit: 'dự phòng tiêu đề (bộ phối 3)',
  inter: 'dự phòng nhãn / số (bộ phối 2, tnum)',
  plex: 'dự phòng nhãn giải phẫu dài (bộ phối 3, wdth 90/75)',
};

const buffers = new Map();   // file → Promise<ArrayBuffer>
const loaded = new Set();    // họ logic đã nạp
function getBuffer(key) {
  if (!buffers.has(key)) {
    const url = new URL(FILES[key], DIR).href;
    buffers.set(key, fetch(url).then((r) => { if (!r.ok) throw new Error(`M4: không tải được font ${FILES[key]} (HTTP ${r.status})`); return r.arrayBuffer(); }));
  }
  return buffers.get(key);
}

export async function loadFamily(name) {
  if (loaded.has(name)) return;
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return;
  const list = FAMILIES[name]?.();
  if (!list) throw new Error(`M4: không có họ font "${name}"`);
  await Promise.all(list.map(async (v) => {
    const buf = await getBuffer(v.file);
    const f = new FontFace(v.family, buf, { style: 'normal', ...v.desc });
    await f.load();
    document.fonts.add(f);
  }));
  loaded.add(name);
}
export const loadFamilies = (names) => Promise.all([...new Set(names)].map(loadFamily));
export const isLoaded = (name) => loaded.has(name);

// Kiểm biến thể trục bằng đo thật (measureText). Trả { ok, rows: [{ name, font, text, width, ref, errPct }] }.
// ref = bề rộng fontTools ở bảng A.2 (78 px, chưa giãn chữ); sai số cho phép 2 %.
export function checkFonts(g) {
  const S = 'Entzündungsreaktion', rows = [];
  const add = (name, font, ref) => { if (!loaded.has(name)) return; g.font = font; g.letterSpacing = '0px'; const width = g.measureText(S).width; rows.push({ name, font, text: S, width: Math.round(width * 10) / 10, ref, errPct: ref ? Math.round(1000 * Math.abs(width - ref) / ref) / 10 : null }); };
  add('archivo', '900 78px KitArchivo_w92', null);
  add('archivo', '900 78px KitArchivo_w75', 698.2);
  add('robotoflex', '800 78px KitRobotoFlex_w95_g0', null);
  add('robotoflex', '800 78px KitRobotoFlex_w95_g150', null);
  add('robotoflex', '800 78px KitRobotoFlex_w75_g0', null);
  add('bricolage', '800 78px KitBricolage_w75', null);   // bảng A.2 đo ở opsz mặc định; ở đây opsz 96 (hẹp hơn ~4 %)
  add('montserrat', '900 78px KitMontserrat', 921.4);
  add('rubik', '900 78px KitRubik', 908.9);
  const w = (f) => rows.find((r) => r.font.includes(f))?.width;
  const problems = [];
  for (const r of rows) if (r.ref && r.errPct > 2) problems.push(`${r.font}: ${r.width} px, bảng A.2 ${r.ref} px (lệch ${r.errPct} %)`);
  if (loaded.has('archivo') && !(w('KitArchivo_w75') < w('KitArchivo_w92') - 50)) problems.push('Archivo: wdth 75 không hẹp hơn wdth 92 — trục wdth không áp được');
  if (loaded.has('robotoflex') && Math.abs(w('KitRobotoFlex_w95_g150') - w('KitRobotoFlex_w95_g0')) > 0.5) problems.push('Roboto Flex: GRAD làm đổi bề rộng (không đúng thiết kế trục)');
  return { ok: problems.length === 0, rows, problems };
}

export default { FAMILIES, ROLES, loadFamily, loadFamilies, checkFonts, ARCHIVO_WDTH, ROBOTO_WDTH, BRICOLAGE_WDTH };
