// tokens.js — hằng số đồ họa của kit (màu, đèn, hậu kỳ, vùng an toàn, chữ).
// Nguồn: STYLE_BIBLE.md mục 2.2, 3.2, 6.2, 9; chuyển nguyên giá trị từ _tests/_shared/tokens.js.
// Khổ khung KHÔNG khai ở đây: xem format.js. Số px dưới đây là px trên khung chuẩn BASE_W×BASE_H;
// nhân với format.u (hoặc dùng safeRect(format)) để ra px đầu ra.
import { BASE_H, BASE_W } from './format.js';

export const SAFE = Object.freeze({
  top: 0.15 * BASE_H,      // 288 — 15 % trên: chỉ nền
  bottom: 0.75 * BASE_H,   // 1440 — 25 % dưới bắt đầu từ đây: chỉ nền hoặc thân vật kéo dài
  textX0: 96,
  textX1: 918,             // từ y = rightColY trở xuống, chữ không vượt quá x này (cột nút bên phải)
  rightColY: 0.5 * BASE_H, // 960 — nửa dưới khung
  label: [300, 640],       // dải nhãn / tiêu đề
  subject: [480, 1180],
  focusY: [760, 900],      // điểm nhìn chính
  caption: [1190, 1340],
  captionCenterY: 1267,
});

export const COLOR = Object.freeze({
  bgCenter: '#BFEBFF', bgMid: '#5BB6F2', bgEdge: '#1F7FCC', floorTint: '#3F97DC',
  skinLight: '#EDB194', skinMid: '#D08A6C', skinShadow: '#8E4F3A',
  epi: '#F7B9AE', dermis: '#D9574C', dermisInflamed: '#F2452C',
  fat: '#E89A3C', muscle: '#B23A36', bone: '#EFE6D2',
  artery: '#D4202B', vein: '#7A2A55', bloodWet: '#8E0D12', pus: '#F2DA58',
  keratin: '#EADCC6', steel: '#9AA3A6', wood: '#8A6A4A',
  accentForce: '#FF4D4D', accentKey: '#FDE047', accentKey2: '#FB7185', accentInfo: '#9FE6FF',
  text: '#FFFFFF', textInk: '#0B1220',
});

// Rig ánh sáng: hướng tính trong HỆ CAMERA (x phải, y lên, z về phía người xem), chuẩn hóa khi dùng.
export const LIGHT = Object.freeze({
  key: Object.freeze({ color: '#FFF2E2', intensity: 4.4, dirCam: [-0.55, 0.64, 0.53], castShadow: true, shadowMap: 4096 }),
  hemi: Object.freeze({ sky: '#E2F1FF', ground: '#A77C64', intensity: 0.55 }),
  rim: Object.freeze({ color: '#74D0FF', intensity: 2.0, dirCam: [0.62, 0.35, -0.70], castShadow: false }),
  envIntensity: 0.32,
});

export const POST = Object.freeze({
  toneMap: 'neutral', blackPoint: 0.04, saturation: 1.08, sCurve: 0.18,
  vignette: 0.12,            // không tối quá 12 %
  grain: 0.015,
  bloom: Object.freeze({ threshold: 1.0, strength: 0.35 }), // chỉ vật phát sáng
  maxWhitePct: 1.0,          // % điểm ảnh gần trắng tối đa
  meanLuma: [0.48, 0.56],
  maxForegroundBlurPct: 25,
});

// Chữ: mọi cỡ là "đơn vị u" (u = W / BASE_W).
export const TYPE = Object.freeze({
  font: 'Montserrat', weightCaption: 900, weightSmall: 800,
  captionSizeU: 78, captionStrokeU: 7, captionMaxChars: 18, captionWords: [2, 3],
  activeWordScale: 1.06, pendingWordAlpha: 0.72,
  titleSizeU: 90, titleCenterY: 0.27 * BASE_H,
  labelMinSizeU: 44, maxLabels: 2,
});

// Chuyển cảnh mặc định (STYLE_BIBLE mục 7): nháy tối 0,27 s về màu phông tối thay vì đen hẳn.
export const TRANSITION = Object.freeze({
  dipColor: '#0A2C52',       // xanh phông rất tối (bgEdge tối đi), không phải đen tuyền
  dipDur: 0.27,
  dissolveDur: 0.5,
});

// Camera mặc định của lõi khi cảnh / M5 chưa đặt gì.
export const CAMERA = Object.freeze({ fovY: 30, near: 0.1, far: 1000 });

// Đổi vùng an toàn sang px đầu ra theo một format (W, H, u).
export function safeRect(format) {
  const k = format.u;
  const s = (v) => v * k;
  return {
    top: s(SAFE.top), bottom: s(SAFE.bottom), textX0: s(SAFE.textX0), textX1: s(SAFE.textX1), rightColY: s(SAFE.rightColY),
    label: SAFE.label.map(s), subject: SAFE.subject.map(s), focusY: SAFE.focusY.map(s), caption: SAFE.caption.map(s),
    captionCenterY: s(SAFE.captionCenterY), W: format.W, H: format.H,
  };
}

export const BASE = Object.freeze({ W: BASE_W, H: BASE_H });

export default { SAFE, COLOR, LIGHT, POST, TYPE, TRANSITION, CAMERA, BASE, safeRect };
