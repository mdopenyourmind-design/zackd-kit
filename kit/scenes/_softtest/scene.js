// _softtest — cảnh thử M7 "Da và mô mềm". Một module, hai cảnh con chọn bằng params.shot của timeline:
//   shot: 'tissue'  khối mặt cắt da nhiều lớp (thượng bì – trung bì viêm phồng – mỡ – cơ), 2 mạch nửa chìm, giọt mủ trên miệng vết
//   shot: 'finger'  đầu ngón tay có móng, cận cảnh, đèn ngược sáng ấm để thấy thấu quang
// Dự án: projects/_softtest/project.json (plugins: core/look.js). Look macro_wet, camera đẩy macro chậm.
import * as TISSUE from './tissue_shot.js';
import * as FINGER from './finger_shot.js';

export const id = '_softtest';
export const duration = 3.5;
export const config = {
  look: { preset: 'macro_wet' },
  post: { dof: { focus: (t, ctx) => ctx.state.focus, fStop: 11 }, ao: { intensity: 0.85 }, grain: 0.005 },   // hạt phim giảm: vi chi tiết ướt đã đủ nhiễu tần cao (giữ PSNR ghép ≥ 38 dB)
};

const pick = (ctx) => (ctx.params.shot === 'finger' ? FINGER : TISSUE);

export async function setup(ctx) { ctx.state.shot = pick(ctx); await ctx.state.shot.setup(ctx); }
export function update(t, ctx) { ctx.state.shot.update(t, ctx); }
export function anchors(t, ctx) { return ctx.state.shot.anchors(t, ctx); }
export function dispose(ctx) {
  ctx.state.soft?.dispose();
  ctx.scene.traverse((o) => { if (o.isMesh) o.geometry?.dispose(); });
}
