// ao.js — M2: ambient occlusion từ depth (không temporal, tất định).
//  - Đọc depth của sceneRT (RW×RH, Float) bằng texelFetch, tính ở độ phân giải đầu ra W×H.
//  - Hai bán kính theo ĐƠN VỊ THẾ GIỚI: radius (khe lớn, bóng tiếp xúc vật–sàn) và radius2 (khe nhỏ, nếp gấp).
//    Bán kính trên màn hình tính MỘT lần mỗi khung (JS, số thực 64 bit) tại độ sâu của chủ thể; giới hạn thế giới
//    vẫn áp theo từng mẫu (mẫu xa hơn 1,5·R không che) → vật gần/xa máy không bị AO quá tay.
//  - Vị trí mẫu là SỐ NGUYÊN điểm ảnh, tính sẵn trong JS (bảng 8×8 kiểu xoay × số mẫu) → GPU không đổi số thực
//    thành chỉ số texel. Lý do: driver có thể thay bản biên dịch shader sau vài giây (cùng đầu vào, khác ulp);
//    phép cắt float → int khuếch đại lệch ulp thành chọn texel khác → ±1 LSB ở ~1 % điểm ảnh giữa các lần nạp.
//  - Pháp tuyến dựng lại từ depth (chọn phía có chênh lệch nhỏ hơn để không lem qua mép).
//  - Blur tách 2 chiều 9 mẫu, trọng số theo chênh lệch độ sâu TƯƠNG ĐỐI (không phụ thuộc thang đơn vị của cảnh).
// API: createAO({ renderer, THREE, format, makePass }) → { render(f, cfg) → texture (R = ao 0..1), dispose() }
//      cfg = { intensity, radius, radius2, intensity2, bias, maxPx }
export const AO_TAPS1 = 20, AO_TAPS2 = 14;
const CELLS = 64;    // bảng xoay 8×8 điểm ảnh

// Bảng vị trí mẫu nguyên (dx, dy) cho bán kính px cho trước. Thuần JS → mọi lần nạp ra cùng số.
export function diskTable(radiusPx, taps, phase, out, col0, width) {
  for (let c = 0; c < CELLS; c++) {
    const x = (c & 7) + 0.5, y = (c >> 3) + 0.5;
    const ign = ((52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1)) % 1);
    const rot = ign * 6.283185307179586 + phase;
    for (let i = 0; i < taps; i++) {
      const a = i * 2.39996323 + rot, rr = Math.sqrt((i + 0.5) / taps) * radiusPx;
      let dx = Math.round(Math.cos(a) * rr), dy = Math.round(Math.sin(a) * rr);
      if (dx === 0 && dy === 0) { if (Math.abs(Math.cos(a)) >= Math.abs(Math.sin(a))) dx = Math.cos(a) >= 0 ? 1 : -1; else dy = Math.sin(a) >= 0 ? 1 : -1; }
      const k = (c * width + col0 + i) * 4;
      out[k] = dx; out[k + 1] = dy; out[k + 2] = Math.hypot(dx, dy); out[k + 3] = 0;
    }
  }
}

export function createAO({ renderer, THREE, format, makePass }) {
  const { W, H, RW, RH, SS } = format;
  const rtOpt = { type: THREE.HalfFloatType, depthBuffer: false, samples: 0, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
  const rtA = new THREE.WebGLRenderTarget(W, H, rtOpt), rtB = new THREE.WebGLRenderTarget(W, H, rtOpt);
  const TW = AO_TAPS1 + AO_TAPS2, tapData = new Float32Array(TW * CELLS * 4);
  const taps = new THREE.DataTexture(tapData, TW, CELLS, THREE.RGBAFormat, THREE.FloatType);
  taps.minFilter = taps.magFilter = THREE.NearestFilter; taps.generateMipmaps = false;
  let tapKey = '';

  const aoPass = makePass(/* glsl */`
    uniform sampler2D tDepth, tTaps; uniform mat4 uProjInv; uniform vec2 uFull;
    uniform float uR1, uR2, uI1, uI2, uBias; uniform int uOn1, uOn2;
    ivec2 fullOf(ivec2 q){ return q * SS + ivec2(SS / 2); }
    float depthPx(ivec2 q){ return texelFetch(tDepth, fullOf(q), 0).x; }
    vec3 vpos(ivec2 q, float d){ vec2 uv = (vec2(fullOf(q)) + 0.5) / uFull; vec4 v = uProjInv * vec4(uv * 2. - 1., d * 2. - 1., 1.); return v.xyz / v.w; }
    float occl(vec3 p, vec3 n, ivec2 p0, int cell, int col0, int N, float R){
      float occ = 0.;
      for (int i = 0; i < 24; i++) { if (i >= N) break;
        ivec2 q = p0 + ivec2(texelFetch(tTaps, ivec2(col0 + i, cell), 0).xy);
        if (q.x < 0 || q.y < 0 || q.x >= OW || q.y >= OH) continue;
        float ds = depthPx(q); if (ds >= 1.) continue;
        vec3 v = vpos(q, ds) - p; float dist = length(v);
        occ += max(dot(n, v) / (dist + 1e-6) - uBias, 0.) * (1. - smoothstep(0.6, 1., dist / (R * 1.5)));
      }
      return occ / float(N);
    }
    void main(){
      ivec2 p0 = ivec2(gl_FragCoord.xy);
      float d = depthPx(p0);
      if (d >= 1.) { gl_FragColor = vec4(1., 60000., 0., 1.); return; }
      vec3 p = vpos(p0, d);
      ivec2 lo = ivec2(0), hi = ivec2(OW - 1, OH - 1);
      ivec2 qr = min(p0 + ivec2(1, 0), hi), ql = max(p0 - ivec2(1, 0), lo), qu = min(p0 + ivec2(0, 1), hi), qd = max(p0 - ivec2(0, 1), lo);
      vec3 pr = vpos(qr, depthPx(qr)), pl = vpos(ql, depthPx(ql)), pu = vpos(qu, depthPx(qu)), pd = vpos(qd, depthPx(qd));
      // mép ảnh: phía bị kẹp trùng điểm tâm (hiệu = 0 → pháp tuyến NaN) → dùng phía còn lại
      vec3 dx = p0.x == 0 ? pr - p : p0.x == OW - 1 ? p - pl : (abs(pr.z - p.z) < abs(p.z - pl.z) ? pr - p : p - pl);
      vec3 dy = p0.y == 0 ? pu - p : p0.y == OH - 1 ? p - pd : (abs(pu.z - p.z) < abs(p.z - pd.z) ? pu - p : p - pd);
      vec3 cr = cross(dx, dy);
      vec3 n = dot(cr, cr) > 1e-30 ? normalize(cr) : vec3(0., 0., 1.); if (dot(n, p) > 0.) n = -n;
      int cell = (p0.x & 7) + (p0.y & 7) * 8;
      float o = 0.;
      if (uOn1 == 1) o += uI1 * occl(p, n, p0, cell, 0, ${AO_TAPS1}, uR1);
      if (uOn2 == 1) o += uI2 * occl(p, n, p0, cell, ${AO_TAPS1}, ${AO_TAPS2}, uR2);
      gl_FragColor = vec4(clamp(1. - o, 0., 1.), -p.z, 0., 1.);
    }`, {
    tDepth: { value: null }, tTaps: { value: taps }, uProjInv: { value: new THREE.Matrix4() }, uFull: { value: new THREE.Vector2(RW, RH) },
    uR1: { value: 1 }, uR2: { value: 0.2 }, uI1: { value: 1.9 }, uI2: { value: 1.4 }, uBias: { value: 0.1 }, uOn1: { value: 1 }, uOn2: { value: 1 },
  }, { defines: { SS, OW: W, OH: H } });

  const blurPass = makePass(/* glsl */`
    uniform sampler2D tAO; uniform ivec2 uDir; uniform float uTol;
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy), sz = textureSize(tAO, 0);
      vec4 c = texelFetch(tAO, p, 0); float acc = c.r, ws = 1.;
      for (int i = -4; i <= 4; i++) { if (i == 0) continue;
        ivec2 q = clamp(p + uDir * i * 2, ivec2(0), sz - 1);
        vec4 s = texelFetch(tAO, q, 0);
        float rel = abs(s.g - c.g) / max(c.g, 1e-4);
        float w = exp(-float(i * i) / 9.) * (1. - smoothstep(uTol, uTol * 3., rel));
        acc += s.r * w; ws += w; }
      gl_FragColor = vec4(acc / ws, c.g, 0., 1.);
    }`, { tAO: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uTol: { value: 0.015 } });

  const _c = new THREE.Vector3();
  return {
    texture: rtA.texture,
    // cfg.refDepth: độ sâu nhìn (đơn vị thế giới) để đổi bán kính thế giới → px; mặc định = khoảng cách tới chủ thể
    render(f, cfg) {
      const cam = f.camera, u = aoPass.uniforms;
      let zRef = cfg.refDepth;
      if (!(zRef > 0)) {
        const c = f.ctx?.look?.subject?.center;
        zRef = c ? -_c.copy(c).applyMatrix4(cam.matrixWorldInverse).z : cam.position.length();
        if (!(zRef > cam.near)) zRef = Math.max(cam.near * 4, cam.position.length());
      }
      const pxPerUnit = cam.projectionMatrix.elements[5] / zRef * 0.5 * H, maxPx = (cfg.maxPx ?? 160) * format.u;
      const r1 = Math.min(cfg.radius * pxPerUnit, maxPx), r2 = Math.min(cfg.radius2 * pxPerUnit, maxPx);
      // bảng mẫu chỉ dựng lại khi bán kính px đổi (làm tròn 1/64 px để khóa không đổi vì sai số in)
      const key = `${Math.round(r1 * 64)}|${Math.round(r2 * 64)}`;
      if (key !== tapKey) {
        tapKey = key;
        diskTable(Math.round(r1 * 64) / 64, AO_TAPS1, 0, tapData, 0, TW);
        diskTable(Math.round(r2 * 64) / 64, AO_TAPS2, 1.7, tapData, AO_TAPS1, TW);
        taps.needsUpdate = true;
      }
      u.tDepth.value = f.sceneRT.depthTexture;
      u.uProjInv.value.copy(cam.projectionMatrixInverse);
      u.uR1.value = cfg.radius; u.uR2.value = cfg.radius2;
      u.uOn1.value = r1 >= 1 ? 1 : 0; u.uOn2.value = r2 >= 1 ? 1 : 0;
      u.uI1.value = 1.9 * cfg.intensity; u.uI2.value = 1.4 * (cfg.intensity2 ?? cfg.intensity);
      u.uBias.value = cfg.bias ?? 0.1;
      aoPass.render(renderer, rtA);
      const b = blurPass.uniforms;
      b.tAO.value = rtA.texture; b.uDir.value.set(1, 0); blurPass.render(renderer, rtB);
      b.tAO.value = rtB.texture; b.uDir.value.set(0, 1); blurPass.render(renderer, rtA);
      return rtA.texture;
    },
    dispose() { rtA.dispose(); rtB.dispose(); aoPass.dispose(); blurPass.dispose(); taps.dispose(); },
  };
}
