// backdrop.js — M2: phông trời gradient theo tokens.COLOR.bg* + sàn nhận bóng mềm hòa vào phông (không đường chân trời cứng).
//  - Phông: quad toàn màn hình (không ghi depth, renderOrder −10), alpha 0 → post giữ nguyên màu token (không tone map).
//  - Sàn: đĩa phẳng y = floorY ghi depth (để AO/DOF thấy), màu floorTint, nhận bóng (ShadowMaterial vá lại),
//    mờ dần theo bán kính thế giới về đúng màu phông tại chính điểm ảnh đó → không có mép.
//    Bán kính mờ tự đo theo vùng chủ thể (sau scene.setup) nếu cảnh không khai.
//  - Tùy chọn: config.look.backdrop = false (không phông/sàn), { floor: false } (chỉ phông).
import * as THREE from 'three';

// Hàm gradient dùng chung cho phông và sàn. uv ∈ [0,1]² trên màn hình.
export const GLSL_BACKDROP = /* glsl */`
uniform vec3 uBgC, uBgM, uBgE, uBgFloor;
uniform vec2 uBgCenter, uBgInner, uBgOuter, uBgRes;
uniform float uBgAspect, uBgShapeY, uBgFloorMix;
vec3 kitBackdrop(vec2 uv){
  vec2 q = uv * 2. - 1.;
  vec2 p = q - uBgCenter; p.x *= uBgAspect; p.y *= uBgShapeY;
  float r = length(p);
  vec3 c = mix(uBgC, uBgM, smoothstep(uBgInner.x, uBgInner.y, r));
  c = mix(c, uBgE, smoothstep(uBgOuter.x, uBgOuter.y, r));
  c = mix(c, uBgFloor, uBgFloorMix * smoothstep(0.35, -0.9, q.y));
  return c;
}`;

export function createBackdrop(ctx, look) {
  const B = look.backdrop;
  if (!B) return null;
  const C = ctx.tokens.COLOR, f = ctx.format;
  const col = (v, d) => new THREE.Color(v || d);
  const U = {
    uBgC: { value: col(B.center, C.bgCenter) }, uBgM: { value: col(B.mid, C.bgMid) }, uBgE: { value: col(B.edge, C.bgEdge) },
    uBgFloor: { value: col(B.floorColor, C.floorTint) },
    uBgCenter: { value: new THREE.Vector2(...(B.gradientCenter || [-0.06, 0.2])) },
    uBgInner: { value: new THREE.Vector2(...(B.inner || [-0.22, 0.34])) },
    uBgOuter: { value: new THREE.Vector2(...(B.outer || [0.08, 0.8])) },
    uBgRes: { value: new THREE.Vector2(f.RW, f.RH) },
    uBgAspect: { value: f.W / f.H }, uBgShapeY: { value: B.shapeY ?? 0.82 }, uBgFloorMix: { value: B.floorMix ?? 0.25 },
  };
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.99999, 1.); }',
    fragmentShader: GLSL_BACKDROP + 'void main(){ gl_FragColor = vec4(kitBackdrop(gl_FragCoord.xy / uBgRes), 0.); }',
    depthWrite: false, depthTest: false,
  }));
  bg.frustumCulled = false; bg.renderOrder = -10; bg.name = 'look.backdrop'; bg.userData.lookIgnore = true;
  ctx.scene.add(bg);
  const out = { mesh: bg, uniforms: U, floor: null };

  if (B.floor !== false) {
    const FU = {
      uFloorColor: { value: col(B.floorColor, C.floorTint) },
      uFloorCenter: { value: new THREE.Vector2() },
      uFade: { value: new THREE.Vector2(2, 8) },
      uFloorFalloff: { value: B.floorFalloff ?? 0.1 },
    };
    const mat = new THREE.ShadowMaterial({ color: new THREE.Color(B.shadowColor || '#0B3466'), opacity: B.shadowOpacity ?? 0.55 });
    mat.transparent = false; mat.depthWrite = true; mat.blending = THREE.NoBlending;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, FU);
      sh.vertexShader = 'varying vec2 vFloorW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvFloorW = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = 'varying vec2 vFloorW;\nuniform vec3 uFloorColor; uniform vec2 uFloorCenter, uFade; uniform float uFloorFalloff;\n' + GLSL_BACKDROP + '\n' +
        sh.fragmentShader.replace('gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );', `
          float rr = length(vFloorW - uFloorCenter);
          vec3 fl = uFloorColor * (1. - uFloorFalloff * (1. - smoothstep(0., uFade.x, rr)));   // tâm sàn sẫm nhẹ: chủ thể không lơ lửng
          fl = mix(fl, color, opacity * (1.0 - getShadowMask()));
          vec3 bgc = kitBackdrop(gl_FragCoord.xy / uBgRes);
          gl_FragColor = vec4(mix(fl, bgc, smoothstep(uFade.x, uFade.y, rr)), 0.);`);
    };
    mat.customProgramCacheKey = () => 'kit-look-floor';
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 128), mat);
    floor.rotation.x = -Math.PI / 2; floor.position.y = B.floorY ?? 0;
    floor.receiveShadow = true; floor.castShadow = false; floor.renderOrder = -5; floor.name = 'look.floor'; floor.userData.lookIgnore = true;
    ctx.scene.add(floor);
    out.floor = floor; out.floorUniforms = FU;
  }
  // đo lại vùng sàn khi đã biết vùng chủ thể (lights.setup gọi sau scene.setup)
  out.fit = (subject) => {
    if (!out.floor) return;
    const R = subject.radius, c = subject.center;
    const fade = B.fade || [R * 1.4, R * 5.5];
    out.floorUniforms.uFade.value.set(fade[0], fade[1]);
    out.floorUniforms.uFloorCenter.value.set(B.floorCenter ? B.floorCenter[0] : c.x, B.floorCenter ? B.floorCenter[1] : c.z);
    const rad = fade[1] * 1.08;
    out.floor.scale.set(rad, rad, 1);
    // hạ sàn 0,1 % bán kính chủ thể: nếu cảnh tự có sàn đồng phẳng thì sàn của cảnh thắng depth, không nhấp nháy z-fight
    out.floor.position.set(out.floorUniforms.uFloorCenter.value.x, (B.floorY ?? 0) - R * 0.001, out.floorUniforms.uFloorCenter.value.y);
    out.floor.updateMatrixWorld();
  };
  return out;
}
