// finger_shot — đầu ngón tay có móng, cận cảnh macro, có đèn ngược sáng ấm (không đổ bóng) phía sau đầu ngón để lộ thấu quang:
// đầu ngón và mép tự do của móng ửng hồng / sáng trong. Ngón dựng giải tích: tiết diện elip (bụng ngón đầy hơn), đầu bo cầu,
// lõm giường móng + nếp móng (gốc, hai bên) nổi lên phủ mép móng, nếp nhăn khớp. Móng: nailGeometry "phủ" theo mặt ngón.
import * as THREE from 'three';
import { createSoft, setSoftAttr, recomputeSmoothNormals, nailGeometry, cuticleGeometry } from '../../materials/soft.js';
import { createNoise, smoothstep, clamp, lerp, ease } from '../../core/util.js';

const L = 2.2, R = 0.4;                              // dài ngón (đơn vị cảnh), bán kính bo đầu
const XA = L - 0.62, XB = L - 0.015, HW = 0.2;      // móng: gốc, mép tự do, nửa rộng
const RECESS = 0.016;
const nz = createNoise(31);

const tipF = (x) => (x < L - R ? 1 : Math.sqrt(Math.max(0, 1 - ((x - (L - R)) / R) ** 2)));
const rz = (x) => (0.3 + 0.02 * Math.exp(-((x - 1.85) ** 2) / 0.06) - 0.012 * Math.exp(-((x - 1.12) ** 2) / 0.01)) * tipF(x);
const ryT = (x) => (0.225 - 0.008 * Math.exp(-((x - 1.12) ** 2) / 0.01)) * tipF(x);
const ryB = (x) => (0.26 + 0.035 * Math.exp(-((x - 1.85) ** 2) / 0.05)) * tipF(x);
const yc = (x) => -0.03 * smoothstep(L - 0.9, L, x);
// khoảng cách có dấu tới viền móng trong mặt (x, z) (hộp bo góc)
function nailSD(x, z) {
  const cx = (XA + XB) / 2, hx = (XB - XA) / 2 - 0.06, hz = HW - 0.06;
  const qx = Math.abs(x - cx) - hx, qz = Math.abs(z) - hz;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - 0.06;
}
const topY = (x, z) => { const r = rz(x); const k = r > 1e-4 ? clamp(z / r, -1, 1) : 0; return yc(x) + ryT(x) * Math.sqrt(1 - k * k); };

function fingerGeometry() {
  const NS = 420, NT = 160, pos = [], uv = [], idx = [], soft = [];
  for (let i = 0; i <= NS; i++) {
    const s = i / NS, x = L * (1 - Math.pow(1 - s, 1.25));          // dày hơn ở đầu ngón
    for (let j = 0; j <= NT; j++) {
      const th = (j / NT) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
      const ry = sn >= 0 ? ryT(x) : ryB(x);
      let y = yc(x) + ry * sn, z = rz(x) * c;
      // độ dời theo pháp tuyến xuyên tâm (ước lượng) cho giường móng / nếp móng / nếp khớp
      let d = 0, flush = 0, thin = 0;
      if (sn > 0) {
        const sd = nailSD(x, z);
        const inside = 1 - smoothstep(-0.035, 0.0, sd);                   // rãnh chữ U bo mềm (không sắc như đúc khuôn)
        d -= RECESS * inside;
        const distal = smoothstep(XB - 0.2, XB - 0.08, x);                // không có nếp ở mép tự do
        const fold = Math.exp(-(((sd - 0.01) / 0.03) ** 2)) * (1 - distal); // nếp da rộng, tròn — phủ lên mép móng (móng chui dưới)
        d += 0.024 * fold * sn;
        flush += 0.4 * fold;
        // nếp nhăn ngang ở khớp
        for (const [xi, a] of [[1.03, 0.6], [1.09, 1], [1.15, 0.8], [1.21, 0.5]]) {
          const w = 0.011 + 0.003 * nz.noise2(z * 6, xi * 9);
          d -= 0.0055 * a * Math.exp(-(((x - xi - 0.012 * nz.noise2(z * 5, xi)) / w) ** 2)) * smoothstep(0.1, 0.6, sn);
        }
        flush += 0.35 * Math.exp(-((x - 1.12) ** 2) / 0.012) * sn;
      }
      flush += 0.45 * smoothstep(L - 0.3, L, x) * (0.4 + 0.6 * (1 - Math.abs(sn)));
      thin += 0.75 * smoothstep(L - 0.42, L - 0.02, x);
      d += 0.003 * nz.noise3(x * 4, y * 4, z * 4);
      const nl = Math.hypot(sn * (ry > 0 ? 1 / ry : 0), c * (rz(x) > 0 ? 1 / rz(x) : 0)) || 1;
      const ny = (ry > 0 ? sn / ry : 0) / nl, nzz = (rz(x) > 0 ? c / rz(x) : 0) / nl;
      y += ny * d; z += nzz * d;
      pos.push(x, y, z); uv.push(s, j / NT); soft.push(clamp(thin), clamp(flush));
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NT; j++) {
    const a = i * (NT + 1) + j, b = a + 1, c = a + NT + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aSoft', new THREE.Float32BufferAttribute(soft, 2));
  g.setIndex(idx);
  recomputeSmoothNormals(g, 1e-6);
  return g;
}

const FE = 0.87;
const nailTaper = (x) => clamp(rz(Math.min(x, L - 0.02)) / rz(XA + 0.2), 0.62, 1);     // móng thon theo đầu ngón

// lớp biểu bì (cuticle) mỏng phủ lên gốc móng, bám mặt móng
function cuticleGeo() {
  const thick = 0.02;
  return cuticleGeometry((x, z) => { const zs = z * nailTaper(x); return [x, topY(x, zs) - RECESS + thick * 1.05 + 0.0012, zs]; },
    { x0: XA + 0.004, x1: XA + 0.07, z0: -(HW - 0.015), z1: HW - 0.015, segU: 72, segV: 12 });
}

function drapedNail() {
  // móng rộng hơn lòng giường 0,02 mỗi bên và kéo dài 0,035 vào dưới nếp gốc: mép bên + gốc chui dưới nếp da, không hở khe
  const X0 = XA - 0.035, len = XB - X0, thick = 0.02;
  const g = nailGeometry({ width: HW * 2 + 0.04, length: len, arch: 0, curve: 0, thickness: thick, freeEdge: FE, segU: 80, segV: 96 });
  const p = g.attributes.position, uvA = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = X0 + p.getX(i), z = p.getZ(i), off = p.getY(i), u = uvA.getX(i), v = uvA.getY(i);
    const zs = z * nailTaper(x);
    const base = topY(Math.min(x, L - 0.035), zs);
    const lift = 0.012 * Math.max(0, (v - FE) / (1 - FE));
    const droop = 0.007 * Math.pow(Math.abs(2 * u - 1), 4) * (1 - smoothstep(FE - 0.05, FE + 0.05, v));
    p.setXYZ(i, x, base - RECESS + thick * 0.55 + off + lift - droop, zs);
  }
  g.computeVertexNormals();
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

export async function setup(ctx) {
  const { scene } = ctx, s = ctx.state;
  const soft = await createSoft(ctx);
  s.soft = soft;
  // tông be hồng (M2, khi bật pass SSS màn hình): ít vàng hơn '#D0AC9C' cũ → da không ngả nâu cam ở phơi sáng thấp
  const skinM = soft.skin({ tone: '#D2B0B4', pores: 1, wetness: 0.08, sss: 1, scale: 0.36, dir: [1, 0, 0], flush: { color: '#DE9C92', amount: 0.55 }, veins: 0.25 });
  const nailM = soft.keratin({ thickness: 0.35, translucency: 1, freeEdge: FE, lunula: 0.75, ridges: 0.4, gloss: 0.6, bed: '#EC9C9A' });
  const cutM = soft.cuticle({ color: '#E6C2B4', opacity: 0.85 });

  const outer = new THREE.Group(), inner = new THREE.Group();
  outer.add(inner); scene.add(outer);
  outer.position.set(0, 0.55, 0.9); outer.rotation.x = 0.42;
  inner.rotation.y = Math.PI / 2;
  const finger = new THREE.Mesh(fingerGeometry(), skinM); finger.castShadow = finger.receiveShadow = true; inner.add(finger);
  const nail = new THREE.Mesh(drapedNail(), nailM); nail.castShadow = nail.receiveShadow = true; inner.add(nail);
  const cut = new THREE.Mesh(cuticleGeo(), cutM); cut.receiveShadow = true; cut.renderOrder = 2; inner.add(cut);
  s.finger = finger; s.nail = nail;
  outer.updateMatrixWorld(true);
  s.nailC = inner.localToWorld(new THREE.Vector3(XA + 0.32, topY(XA + 0.32, 0) + 0.01, 0));
  s.tipW = inner.localToWorld(new THREE.Vector3(L - 0.1, 0, 0));

  // đèn ngược sáng ấm phía sau đầu ngón (không đổ bóng): thấu quang ở đầu ngón, mép ngón, mép tự do của móng
  const back = new THREE.DirectionalLight('#FFE3CC', 2.4);
  back.position.copy(s.tipW).add(new THREE.Vector3(-0.3, 0.12, -2.4));
  back.target.position.copy(s.tipW);
  back.castShadow = false;
  scene.add(back, back.target);

  s.focus = s.nailC.clone();
  s.tmp = new THREE.Vector3();
}

export function update(t, ctx) {
  const s = ctx.state, cam = ctx.camera;
  const k = ease.inOutSine(clamp(t / 3.0));
  const dist = lerp(3.5, 2.7, k), az = lerp(18, 8, k) * Math.PI / 180, el = lerp(38, 30, k) * Math.PI / 180;
  const tgt = s.tmp.copy(s.nailC).add(new THREE.Vector3(0, lerp(-0.12, -0.02, k), lerp(0.25, 0.05, k)));
  cam.position.set(tgt.x + dist * Math.sin(az) * Math.cos(el), tgt.y + dist * Math.sin(el), tgt.z + dist * Math.cos(az) * Math.cos(el));
  cam.lookAt(tgt);
  cam.near = 0.03; cam.far = 60; cam.updateProjectionMatrix();   // near/far phải áp ngay (tránh lệch theo cảnh vẽ trước)
  s.focus.copy(s.nailC).lerp(cam.position, 0.1);     // lấy nét hơi trước móng: giảm mờ tiền cảnh (nếp khớp gần máy)
  s.soft.setTime(t);
  // phơi sáng riêng cảnh ngón (móng + da sáng chiếm gần hết khung): cùng kênh ghi đè như M5, nhường khi công cụ QA đang ghi đè
  if (!ctx.postOverride || ctx.postOverride.__m7) ctx.postOverride = { __m7: true, exposure: lerp(0.505, 0.428, k) };
}

export function anchors(t, ctx) { return { mong: ctx.state.nailC.clone(), dau_ngon: ctx.state.tipW.clone() }; }
