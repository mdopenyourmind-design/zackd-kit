// _phystest_pairs — cảnh tự kiểm qa_physics cho 3 lỗi công cụ đã sửa (đợt cuối). Không dựng video, chỉ chạy qa_physics.
// Đơn vị 1 mm (metersPerUnit 0,001). Mọi vật đứng yên; params.case chọn tình huống:
//   child_ok   — 'tay' là CON của 'dao_cu' (đặt lệch sang bên, không chạm dao_cu) và lún 5 mm vào 'ban' (allow_overlap 6 mm).
//                Lỗi (a) cũ: lưới của tay bị gộp vào dao_cu → báo dao_cu ↔ ban xuyên 5 mm. Đúng: 0 lỗi.
//   child_bad  — như trên nhưng tay (vẫn là con) lún 3 mm vào chính dao_cu → PHẢI báo tay ↔ dao_cu (vật con vẫn được kiểm).
//   clamp      — tấm mỏng 'tam' 1 mm bị hai hàm của 'kep' (soft) kẹp, mỗi hàm lún 0,5 mm; thân kep nằm lệch về −x.
//                Lỗi (b) cũ: đo quãng thoát theo một hướng chung (dọc tấm) → vài chục mm. Đúng: ≈ 0,5 mm (< ngưỡng soft 1,2 mm).
//   held       — 'que' (solid, heldBy 'tay') lún 1,4 mm vào 'tay' (soft). Không heldBy sẽ trượt ngưỡng soft 1,2 mm.
//                Lỗi (c) cũ: heldBy bị bỏ qua. Đúng: ngưỡng cầm (heldWarnMm 1,5 / heldFailMm 2,5) → đạt.
//   held_bad   — như held nhưng lún 4 mm → PHẢI báo (quá heldFailMm 2,5).
export const id = '_phystest_pairs';
export const duration = 1;

const CASE_DECL = {
  child_ok: {
    objects: [{ name: 'dao_cu', role: 'solid', support: 'none' }, { name: 'tay', role: 'soft', support: 'none' }, { name: 'ban', role: 'soft', support: 'none' }],
    relations: [{ a: 'tay', b: 'ban', type: 'allow_overlap', maxDepthMm: 6 }],
  },
  clamp: {
    objects: [{ name: 'tam', role: 'solid', support: 'none' }, { name: 'kep', role: 'soft', support: 'none' }],
    relations: [],
  },
  held: {
    objects: [{ name: 'tay', role: 'soft', support: 'none' }, { name: 'que', role: 'solid', heldBy: 'tay' }],
    relations: [],
  },
};
CASE_DECL.child_bad = CASE_DECL.child_ok;
CASE_DECL.held_bad = CASE_DECL.held;

export const config = {
  physics: (ctx) => ({ metersPerUnit: 0.001, ...(CASE_DECL[ctx.params.case] || CASE_DECL.child_ok) }),
};

export async function setup(ctx) {
  const { THREE, scene } = ctx, c = ctx.params.case || 'child_ok';
  scene.background = new THREE.Color('#1b2a3a');
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const box = (name, sx, sy, sz, color, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat(color)); m.name = name; m.position.set(x, y, z); return m; };
  if (c === 'child_ok' || c === 'child_bad') {
    const dao = box('dao_cu', 40, 10, 20, '#c8c8d0');                       // y −5 … 5
    scene.add(dao);
    // tay là con của dao_cu: child_ok → lệch sang +x (x 30…50), không chạm dao_cu; child_bad → ngồi trên dao_cu, lún 3 mm
    const tay = c === 'child_ok' ? box('tay', 20, 10, 10, '#e0a080', 40, 0, 0) : box('tay', 20, 10, 10, '#e0a080', 0, 10 - 3, 0);
    dao.add(tay);
    // ban (mô mềm) dưới tay của child_ok: mặt trên y = −5 + 5 → tay (đáy y −5) lún 5 mm; cách dao_cu (x ≤ 20) 8 mm theo x
    scene.add(box('ban', 20, 20, 20, '#d98c8c', 40, -5 - 10 + 5, 0));
  } else if (c === 'clamp') {
    scene.add(box('tam', 60, 1, 10, '#c8c8d0'));                            // x −30 … 30, y −0,5 … 0,5
    const kep = new THREE.Group(); kep.name = 'kep';
    kep.add(box('ham_tren', 10, 4, 12, '#e0a080', 25, 2.0, 0));             // đáy y 0,0 → lún 0,5 mm vào mặt trên tấm
    kep.add(box('ham_duoi', 10, 4, 12, '#e0a080', 25, -2.0, 0));            // đỉnh y 0,0 → lún 0,5 mm vào mặt dưới tấm
    kep.add(box('than', 10, 12, 12, '#e0a080', -55, 0, 25));                // thân lệch −x, ngoài bề rộng tấm (z 19 … 31)
    scene.add(kep);
  } else {
    scene.add(box('tay', 20, 20, 20, '#e0a080'));                           // mặt trên y = 10
    const sink = c === 'held_bad' ? 4 : 1.4;
    const que = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 60, 48), mat('#c8c8d0'));
    que.name = 'que'; que.rotation.z = Math.PI / 2; que.position.set(0, 10 + 2 - sink, 0);
    scene.add(que);
  }
  ctx.camera.fov = 30; ctx.camera.near = 1; ctx.camera.far = 5000;
}

export function update(t, ctx) {
  ctx.camera.position.set(0, 80, 300);
  ctx.camera.lookAt(0, 0, 0);
}

export function dispose(ctx) { ctx.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
