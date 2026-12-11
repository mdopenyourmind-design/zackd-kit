// light_loop.js — S13 `loop` · câu 14 „Und beim nächsten Splitter geht alles wieder von vorne los." (KE_HOACH_CHI_TIET mục 4, S13)
// Ngón trỏ lành (createFinger của common.js, cm), quầng ửng 0. Mảnh gỗ thô (plankMesh 6 × 0,55 × 3 cm (kế hoạch 1,2 cm: hạ còn 0,55 để chỉ lộ một góc ~ 180 px), 4 xơ dựng) trượt vào từ mép trái
// BEATS.touch−0,90 → −0,10 (2,5 cm, ease out), BEATS.touch: ngón nhích 2 mm về trái chạm gỗ, dằm xuất hiện đúng tư thế S01 (mọc ra từ chính điểm chạm,
// scale dọc trục quanh điểm cắm), mảnh gỗ rút ra BEATS.touch+0,15 → +0,70; quầng ửng 0 → 1 (0,55 độ đục) BEATS.touch → +0,80; ngón trở về đúng chỗ.
// 0,2 s cuối đứng yên đúng trạng thái khung 0 của S01 (dằm hiện, quầng 1, ngón dx = 0, không gỗ trong khung).
// Cú máy: params.camera (pull_scale 0 → BEATS.loop+1,4 s: fill 0,85 → 0,50, azim 12° → 18°, elev 12°; rồi drift giữ FINGER_CAM; đích dam_dau, f/5,6).
// Chữ do lead khai: phụ đề „beim *nächsten* Splitter …". Anchor trả ra: dam_dau (đứng yên).
// SFX: whoosh nhẹ BEATS.loop; tick gỗ BEATS.touch (cùng mẫu S01).
// params.loop (tuỳ chọn): { nudge (0,2 cm), plank ([6, 0.55, 3] cm), slide (2,5), contact (-0,98) }.
import * as THREE from 'three';
import { BEATS, filmT, createFinger, FINGER_CONFIG, FINGER_CAM, plankMesh, keyed, ss, sm } from './common.js';

export const id = 'splinters_loop';
export const duration = 2.8;
// cú máy mặc định: pull_scale (BEATS.loop → +1,4 s) fill 0,85 → FINGER_CAM.fill, azim 12° → FINGER_CAM.azim, rồi drift giữ đúng FINGER_CAM (khung cuối = khung 0 của S01)
const camera = (ctx) => {
  const t0 = (ctx.params && ctx.params.t0) ?? BEATS.loop, end = ctx.entry?.dur ?? 2.8, pe = Math.min(end, BEATS.loop + 1.4 - t0), F = FINGER_CAM;
  return { ...FINGER_CONFIG().camera, shots: [
    // DUYET_NHAP mục 2 (lead sửa): cùng hằng số FINGER_CAM + frameY 800 như S01, không drift ở cuối → khung cuối = khung 0
    // kéo lùi chậm dần tới đúng tư thế khung 0 ở end − 0,25 s (không có đoạn đứng chết > 0,8 s), 0,25 s cuối giữ yên
    { t0: 0, t1: end - 0.25, preset: 'custom', target: 'dam_dau', focus: 'target', ease: 'outCubic', from: { fill: F.fill * 1.5, azim: 12, elev: F.elev, frameY: 800 }, to: { fill: F.fill, azim: F.azim, elev: F.elev, frameY: 800 }, fStop: F.fStop },
    { t0: end - 0.25, t1: end, preset: 'custom', target: 'dam_dau', focus: 'target', from: { fill: F.fill, azim: F.azim, elev: F.elev, frameY: 800, drift: 0 }, to: { fill: F.fill, azim: F.azim, elev: F.elev, frameY: 800, drift: 0 }, fStop: F.fStop }], drift: 0 };
};
export const config = { ...FINGER_CONFIG(), camera };

export async function setup(ctx) {
  const s = ctx.state, P = (ctx.params && ctx.params.loop) || {};
  const f = s.f = await createFinger(ctx);
  // máy macro đứng gần lòng bàn tay → nằm trong hộp bao của lưới tay (qa_motion: trong_vat). Tay không phải vật cần tránh: đánh dấu camIgnore.
  f.hand.group.traverse((o) => { if (o.isMesh) o.userData.camIgnore = true; });
  const [pw, ph, pd] = P.plank || [6, 0.55, 3];
  s.plank = plankMesh(ctx, { w: pw, h: ph, d: pd, r: 0.05, name: 'van_go' });
  s.plankW = pw;
  s.plank.userData.qaIgnore = true;
  ctx.scene.add(s.plank);
  // gốc chuyển động
  s.hand0 = f.hand.group.position.clone();
  s.spl0 = f.splinter.position.clone();
  s.flush0 = f.flush.position.clone();
  s.entry = f.entryW.clone();
  s.stubL = f.tipW.distanceTo(f.entryW);
  s.dam0 = f.anchors().dam_dau.clone();
  s.focusPoint = s.dam0.clone();
  s.nudge = P.nudge ?? 0.2;
  s.slide = P.slide ?? 2.5;
  s.contact = P.contact ?? -0.98;                    // x mép phải mảnh gỗ khi chạm (mép trái của ngón ≈ −0,80)
  const TC = BEATS.touch;
  s.plankX = keyed([{ t: TC - 0.9, v: s.contact - s.slide }, { t: TC - 0.1, v: s.contact }, { t: TC + 0.15, v: s.contact }, { t: TC + 0.7, v: s.contact - s.slide - 0.5 }]);
  s.dx = keyed([{ t: TC - 0.1, v: 0 }, { t: TC, v: -s.nudge }, { t: TC + 0.2, v: -s.nudge }, { t: TC + 0.55, v: 0 }]);
  s.grow = keyed([{ t: TC - 0.02, v: 0 }, { t: TC + 0.12, v: 1 }]);
  s.flushA = keyed([{ t: TC, v: 0 }, { t: TC + 0.8, v: 1 }]);
}

export function update(t, ctx) {
  const s = ctx.state, f = s.f, T = filmT(ctx, t), TC = BEATS.touch;
  s.soft.setTime(T);
  const dx = s.dx(T), k = T < TC - 0.02 ? 0 : s.grow(T);
  f.hand.group.position.set(s.hand0.x + dx, s.hand0.y, s.hand0.z);
  // dằm: mọc ra từ điểm cắm (scale dọc trục quanh điểm cắm); ẩn hẳn khi k = 0
  f.splinter.visible = k > 1e-3;
  f.splinter.scale.set(Math.max(1e-4, k), 1, 1);
  f.splinter.position.copy(s.entry).addScaledVector(f.outDir, k * s.stubL); f.splinter.position.x += dx;
  f.flush.position.set(s.flush0.x + dx, s.flush0.y, s.flush0.z);
  f.setFlush(T < TC ? 0 : s.flushA(T));
  // mảnh gỗ: nằm bên trái ngón, mép phải tại plankX(T); đáy hơi dưới điểm cắm
  const px = s.plankX(T);
  s.plank.visible = px > -9;
  s.plank.position.set(px - s.plankW / 2, s.entry.y - 0.1 + (s.plankY || 0), s.entry.z - 0.9);
  s.focusPoint.copy(s.dam0);
}

export function anchors(t, ctx) {
  return { dam_dau: ctx.state.dam0.clone() };       // đứng yên: máy không bám theo cú nhích 2 mm (để thấy ngón nhích)
}
export function dispose(ctx) { ctx.state.soft?.dispose(); }
