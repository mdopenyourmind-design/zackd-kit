// look.js — plugin M2 "Ánh sáng, nền, hậu kỳ": install(kit) gắn env + phông/sàn, rig đèn, chuỗi hậu kỳ vào hooks của lõi.
// Nạp: project.json  "plugins": ["core/look.js"]   (hoặc ?plugins=core/look.js, hoặc khối kit-plugins của index.html)
// Cảnh chọn look qua config.look / config.post — xem core/README_LOOK.md.
// Trong setup của cảnh dùng được ctx.look (đã gom cấu hình): ctx.look.markBloom(obj), ctx.look.preset, ctx.look.backdrop...
import { installSoftShadows, lookLights, resolveLook, LOOK_PRESETS } from './lights.js';
import { setupEnvironment, useEnv } from './env.js';
import { createBackdrop } from './backdrop.js';
import { createPost, markBloom, BLOOM_LAYER, resolvePost } from './post.js';

export const VERSION = '0.2.0';
export { LOOK_PRESETS, BLOOM_LAYER, markBloom, resolveLook, resolvePost };

export const lookEnvironment = {
  name: 'm2-env',
  async setup(ctx) {
    const look = resolveLook(ctx);
    look.markBloom = markBloom;
    look.BLOOM_LAYER = BLOOM_LAYER;
    look.useEnv = (material, factor = 1) => useEnv(ctx, look, material, factor);
    look.onSubject = look.onSubject || [];
    // nền ngoài trời dùng chung (kit/env): "env" của mục timeline / params.env / config.env. Không khai hoặc studio_blue → như cũ.
    const envSpec = ctx.entry?.env ?? ctx.params?.env ?? ctx.config?.env;
    if (envSpec != null && (typeof envSpec === 'string' ? envSpec : envSpec.preset ?? 'sea_day') !== 'studio_blue') {
      const { createEnv } = await import('../env/env.js');
      look.outdoor = await createEnv(ctx, envSpec);     // tắt phông studio + HDRI studio, thêm trời / biển
    }
    // phông + sàn thêm TRƯỚC vật của cảnh (thứ tự cố định giữa các lần nạp)
    const bd = createBackdrop(ctx, look);
    look.backdropObj = bd;
    if (bd) look.onSubject.push((c, subject) => bd.fit(subject));
    await setupEnvironment(ctx, look);
  },
  // sau scene.setup, trước lights.setup: env đọc tư thế camera giữa shot → hướng nắng, mực nước, đèn khớp nền
  async afterSetup(ctx) { if (ctx.look?.outdoor) await ctx.look.outdoor.afterSetup(ctx); },
};

export function install(kit) {
  installSoftShadows();
  kit.hooks.setEnvironment(lookEnvironment);
  kit.hooks.setLights(lookLights);
  kit.hooks.setPost((opts) => createPost(opts));
  if (typeof window !== 'undefined') window.__look = { version: VERSION, presets: Object.keys(LOOK_PRESETS) };
}

export default { install };
