// _selftest — cảnh tự kiểm 3 s của lõi: vài khối + quả cầu chuyển động theo t, texture canvas thủ tục dùng rng,
// HDRI nhỏ qua assets (thử RGBELoader + PMREM + cache), bóng đổ, lớp overlay 2D. Dùng để thử tất định hai lần nạp trang.
export const id = '_selftest';
export const duration = 3;
export const config = { lights: { target: [0, 0.6, 0], radius: 3.2 } };   // vùng bóng cho đèn mặc định / M2

export async function setup(ctx) {
  const { THREE, scene, tokens, util, assets, params } = ctx, C = tokens.COLOR, s = ctx.state;
  const seed = params.seed ?? 1;

  // môi trường: HDRI nhỏ đặt cạnh cảnh (đường dẫn URL nên không đi qua kit/assets)
  scene.environment = await assets.envMap(new URL('./env_test.hdr', import.meta.url));
  scene.environmentIntensity = tokens.LIGHT.envIntensity;
  scene.background = new THREE.Color(C.bgMid);

  // texture thủ tục: canvas phần mềm + rng có seed + noise có seed
  const { canvas, g } = util.makeCanvas(256, 256);
  const r = ctx.rng(seed), nz = util.createNoise(seed + 11);
  const img = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const n = 0.5 + 0.5 * nz.fbm2(x / 48, y / 48), i = (y * 256 + x) * 4;
    img.data[i] = 200 + 50 * n; img.data[i + 1] = 120 + 60 * n; img.data[i + 2] = 90 + 40 * n; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (let k = 0; k < 60; k++) {                       // chấm màu ngẫu nhiên CÓ SEED
    g.fillStyle = r.pick([C.dermis, C.fat, C.epi, C.accentInfo, C.textInk]);
    g.beginPath(); g.arc(r.range(0, 256), r.range(0, 256), r.range(4, 18), 0, Math.PI * 2); g.fill();
  }
  const tex = ctx.canvasTexture(canvas, { srgb: true });

  const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 96), new THREE.MeshStandardMaterial({ color: C.floorTint, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const mk = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  s.boxA = mk(new THREE.BoxGeometry(0.9, 0.9, 0.9), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }), -1.2, 0.45, -0.3);
  s.boxB = mk(new THREE.BoxGeometry(0.6, 1.4, 0.6), new THREE.MeshStandardMaterial({ color: C.steel, metalness: 1, roughness: 0.3 }), 1.2, 0.7, -0.6);
  s.boxC = mk(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshPhysicalMaterial({ color: C.accentKey, roughness: 0.35, clearcoat: 1 }), 0.1, 0.25, -0.2);
  s.ball = mk(new THREE.SphereGeometry(0.42, 64, 32), new THREE.MeshPhysicalMaterial({ color: C.skinLight, roughness: 0.45, sheen: 0.4 }), 0, 0.42, 0);

  // đường camera: nội suy đơn điệu theo các mốc (không vọt lố)
  s.camAz = util.monotone([0, 1.5, 3], [-28, -8, 14]);
  s.camEl = util.monotone([0, 3], [18, 12]);
  s.camDist = util.monotone([0, 3], [13, 11.5]);
}

export function update(t, ctx) {
  const { util, camera } = ctx, s = ctx.state, D = Math.PI / 180;
  // mọi giá trị là hàm của t — không cộng dồn
  s.boxA.rotation.y = 0.6 * t;
  s.boxB.rotation.y = -0.4 * t + 0.3;
  s.boxC.position.y = 0.25 + 0.35 * Math.abs(Math.sin(t * 2.4));
  const a = util.lerp(-2.4, 2.4, util.ease.inOutSine(t / duration));
  s.ball.position.set(0.62 * a, 0.42 + 0.9 * Math.abs(Math.sin(t * Math.PI * 1.3)), 1.5);    // lăn ngang phía trước, nảy theo t
  const az = s.camAz(t) * D, el = s.camEl(t) * D, d = s.camDist(t);
  camera.position.set(d * Math.sin(az) * Math.cos(el), 0.6 + d * Math.sin(el), d * Math.cos(az) * Math.cos(el));
  camera.lookAt(0, 0.5, 0.3);   // đích thấp hơn → bóng (điểm neo) ở chạm sàn vẫn trong dải y 480–1180 của qa_motion
}

// lớp 2D riêng của cảnh (vẽ ở độ phân giải đầu ra, không chịu post) — chỉ để thử đường ghép chữ của lõi
export function overlay(g, t, ctx) {
  const u = ctx.format.u, S = ctx.tokens.safeRect(ctx.format);
  g.font = `800 ${Math.round(46 * u)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 8 * u; g.strokeStyle = ctx.tokens.COLOR.textInk; g.fillStyle = ctx.tokens.COLOR.text;
  const s = `SELFTEST  t = ${t.toFixed(2)} s`;
  g.strokeText(s, ctx.format.W / 2, S.captionCenterY); g.fillText(s, ctx.format.W / 2, S.captionCenterY);
}

// điểm neo chủ thể cho QA vùng an toàn
export function anchors(t, ctx) { return { ball: ctx.state.ball.position.clone() }; }

export function dispose(ctx) { ctx.scene.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose?.(); }); }
