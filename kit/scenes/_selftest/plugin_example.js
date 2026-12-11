// plugin_example.js — ví dụ cắm vào hooks của lõi (mẫu cho M2 / M4 / M5, đồng thời để tự kiểm).
// Nạp: index.html?scene=_selftest&plugins=scenes/_selftest/plugin_example.js   (đường dẫn plugin tính từ kit/)
import { defaultLights } from '../../core/engine.js';

export function install(kit) {
  const { hooks, THREE, makePass, GLSL_COMMON, tokens } = kit;

  // M2 — post: nhận sceneRT (HDR tuyến tính, RW×RH, có depthTexture), phải ghi ảnh đã mã hóa sRGB W×H vào f.output.
  hooks.setPost(({ renderer, format }) => {
    const pass = makePass(GLSL_COMMON + /* glsl */`
      uniform sampler2D tScene; uniform vec2 uRes; uniform float uVig;
      void main(){
        ivec2 p = ivec2(gl_FragCoord.xy) * SS; vec4 a = vec4(0.);
        for (int y = 0; y < SS; y++) for (int x = 0; x < SS; x++) a += texelFetch(tScene, p + ivec2(x, y), 0);
        vec3 c = kitOETF(clamp(kitNeutral(a.rgb / float(SS * SS)), 0., 1.));
        vec2 q = gl_FragCoord.xy / uRes - 0.5;
        c *= 1. - uVig * smoothstep(0.3, 0.75, length(q * vec2(0.75, 1.)));
        gl_FragColor = vec4(c, 1.);
      }`, { tScene: { value: null }, uRes: { value: new THREE.Vector2(format.W, format.H) }, uVig: { value: tokens.POST.vignette } }, { defines: { SS: format.SS } });
    return { name: 'example-post', render(f) { pass.uniforms.tScene.value = f.sceneRT.texture; pass.render(renderer, f.output); }, dispose: () => pass.dispose() };
  });

  // M2 — đèn: dùng lại đèn mặc định rồi thêm rim theo tokens (hướng trong hệ camera).
  hooks.setLights({
    name: 'example-lights',
    setup(ctx) {
      const st = defaultLights.setup(ctx), L = tokens.LIGHT.rim;
      st.rim = new THREE.DirectionalLight(L.color, L.intensity); st.rimDir = new THREE.Vector3().fromArray(L.dirCam).normalize();
      ctx.scene.add(st.rim, st.rim.target);
      return st;
    },
    update(ctx, t, st) {
      defaultLights.update(ctx, t, st);
      st.rim.target.position.copy(st.target);
      st.rim.position.copy(st.target).addScaledVector(st.rimDir.clone().applyQuaternion(ctx.camera.quaternion), st.radius * 3);
      st.rim.target.updateMatrixWorld(); st.rim.updateMatrixWorld();
    },
  });

  // M5 — camera: chỉ chạy cho cảnh có config.camera (ví dụ { orbit: { target, dist, az: [a0, a1], el } }).
  hooks.setCamera({
    name: 'example-camera',
    update(ctx, t) {
      const o = ctx.config.camera?.orbit; if (!o) return;
      const k = t / ctx.entry.dur, az = (o.az[0] + (o.az[1] - o.az[0]) * k) * Math.PI / 180, el = o.el * Math.PI / 180;
      ctx.camera.position.set(o.target[0] + o.dist * Math.sin(az) * Math.cos(el), o.target[1] + o.dist * Math.sin(el), o.target[2] + o.dist * Math.cos(az) * Math.cos(el));
      ctx.camera.lookAt(...o.target);
    },
  });

  // M4 — lớp chữ: vẽ lên canvas 2D W×H (đã xóa sẵn mỗi khung), ghép trên cùng ảnh cuối, không chịu post.
  hooks.addOverlay((g, info) => {
    const u = info.format.u, S = tokens.safeRect(info.format);
    g.font = `800 ${Math.round(44 * u)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = tokens.COLOR.accentKey; g.strokeStyle = tokens.COLOR.textInk; g.lineWidth = 7 * u;
    const s = `khung ${info.frame} · ${info.layers.map((l) => l.id).join('+')}`;
    g.strokeText(s, info.format.W / 2, (S.label[0] + S.label[1]) / 2); g.fillText(s, info.format.W / 2, (S.label[0] + S.label[1]) / 2);
  }, { order: 10 });

  hooks.addReadyTask(Promise.resolve('example-ready'));   // ví dụ: M4 đưa document.fonts.load(...) vào đây
  window.__pluginExample = true;
}
