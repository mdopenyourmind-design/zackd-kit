// _template — cảnh mẫu tối giản. Mỗi cảnh là một ES module theo HỢP ĐỒNG CẢNH:
//   export const id, duration;            // tên cảnh và độ dài mặc định (giây)
//   export async function setup(ctx)      // dựng MỘT lần: tạo vật, nạp asset (await), không phụ thuộc thời gian
//   export function update(tLocal, ctx)   // đặt MỌI thứ chuyển động theo tLocal (0 → duration). Thuần: không cộng dồn,
//                                         // không nguồn ngẫu nhiên / đồng hồ. Gọi theo thứ tự t bất kỳ phải cho cùng hình.
//   export function dispose(ctx)          // (tùy chọn) giải phóng
//   export const config                   // (tùy chọn) thông số cho module cắm: lights, camera (M5), post (M2), exposure
//   export function overlay(g, tLocal, ctx) / anchors(tLocal, ctx)   // (tùy chọn) lớp 2D riêng / điểm neo chủ thể cho QA
// Dữ liệu (vật, mốc thời gian, camera) nằm ở scene.data.js — đổi nội dung không cần sửa mã.
import DATA from './scene.data.js';

export const id = DATA.id;
export const duration = DATA.duration;
export const config = { lights: DATA.lights };

export async function setup(ctx) {
  const { THREE, scene, tokens, util } = ctx;
  const s = ctx.state;                       // chỗ giữ tham chiếu vật dựng ở setup (không dùng để cộng dồn theo khung)

  // sàn hứng bóng
  const floor = new THREE.Mesh(new THREE.CircleGeometry(5, 64), new THREE.MeshStandardMaterial({ color: tokens.COLOR.floorTint, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  // vật theo dữ liệu
  s.objects = {};
  for (const o of DATA.objects) {
    const geo = o.kind === 'box' ? new THREE.BoxGeometry(o.size, o.size, o.size) : new THREE.SphereGeometry(o.size / 2, 64, 32);
    const mat = new THREE.MeshStandardMaterial({ color: tokens.COLOR[o.color] || o.color, roughness: o.roughness ?? 0.6, metalness: o.metalness ?? 0 });
    const m = new THREE.Mesh(geo, mat);
    m.position.fromArray(o.pos); m.castShadow = m.receiveShadow = true;
    scene.add(m); s.objects[o.name] = m;
  }

  // hàm thời gian dựng sẵn từ dữ liệu (nội suy đơn điệu: không vọt lố)
  s.bobY = util.monotone(DATA.bob.map((k) => k[0]), DATA.bob.map((k) => k[1]));
  s.camPos = util.monotoneVec(DATA.camera.keys);
  ctx.camera.fov = DATA.camera.fovY;
}

export function update(t, ctx) {
  const s = ctx.state;
  s.objects.chu_the.position.y = s.bobY(t);
  s.objects.khoi_phu.rotation.y = 0.5 * t;
  ctx.camera.position.fromArray(s.camPos(t));
  ctx.camera.lookAt(...DATA.camera.lookAt);
}

export function anchors(t, ctx) { return { chu_the: ctx.state.objects.chu_the.position.clone() }; }

export function dispose(ctx) { ctx.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
