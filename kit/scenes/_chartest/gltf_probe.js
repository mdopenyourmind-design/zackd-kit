// gltf_probe — M10: thử GLTFLoader (vendor r178) trên three r186 bằng một mẫu Quaternius CC0 trong _research (CHỈ để thử, không dùng trong video).
export const id = 'gltf_probe';
export const duration = 1;
export const config = { look: { preset: 'studio_soft', unitScale: 0.01 }, camera: null };
const SRC = new URL('../../../_research/37_quaternius-rigged-gltf/UltimateAnimatedCharacter/glTF/Casual_Male.gltf', import.meta.url);

export async function setup(ctx) {
  const THREE = ctx.THREE, s = ctx.state, log = [];
  try {
    const g = await ctx.assets.gltf(SRC);
    const root = g.scene; let meshes = 0, skinned = 0, bones = 0, tris = 0;
    root.traverse((o) => { if (o.isMesh) { meshes++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } if (o.isSkinnedMesh) skinned++; if (o.isBone) bones++; });
    root.scale.setScalar(100); root.position.set(0, 0, 0);
    ctx.scene.add(root);
    s.mixer = new THREE.AnimationMixer(root);
    const clip = g.animations.find((a) => /idle/i.test(a.name)) || g.animations[0];
    if (clip) s.mixer.clipAction(clip).play();
    s.root = root; s.sk = null; root.traverse((o) => { if (o.isSkinnedMesh && !s.sk) s.sk = o; });
    log.push(`GLTF OK: meshes ${meshes}, skinned ${skinned}, bones ${bones}, tris ${Math.round(tris)}, anims ${g.animations.length} (${clip ? clip.name : '-'})`);
  } catch (e) { log.push('GLTF LỖI: ' + (e && e.stack || e)); }
  ctx.camera.position.set(0, 110, 420); ctx.camera.lookAt(0, 95, 0); ctx.camera.near = 1; ctx.camera.far = 5000; ctx.camera.updateProjectionMatrix();
  if (typeof window !== 'undefined') { window.__m10log = window.__m10log || []; window.__m10log.push(...log); }
}
export function update(t, ctx) {
  const s = ctx.state; if (!s.mixer) return;
  s.mixer.setTime(t);
  if (s.sk) { s.root.updateMatrixWorld(true); const v = new ctx.THREE.Vector3(); s.sk.getVertexPosition(100, v); s.probe = v.toArray().map((x) => x.toFixed(2)).join(','); }
}
export function anchors() { return {}; }
export function dispose() {}
