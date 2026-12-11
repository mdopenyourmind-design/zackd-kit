// soft.js — M7 "Da và mô mềm": chỉ mục xuất chung. Xem materials/README_SOFT.md.
//   import { createSoft } from '../../materials/soft.js';        // từ kit/scenes/<id>/scene.js
//   const soft = await createSoft(ctx);                            // trong setup (sau env của M2): nạp texture, tự gọi ctx.look.useEnv
//   const m = soft.tissue({ type: 'dermis', wet: 1 });  soft.skin({ tone: 'light' });  soft.pus();  soft.keratin();
//   update(t): soft.setTime(t)                                     // pulse mạch, vệt chảy
export * from './tissue.js';
export * from './skin.js';
export * from './wet.js';
export { keratin, nailGeometry, cuticle, cuticleGeometry } from './keratin.js';

import { tissue, vesselMaterial, setSoftTime } from './tissue.js';
import { skin, loadSkinTextures } from './skin.js';
import { blood, pus, mucus, wetFilm } from './wet.js';
import { keratin, cuticle } from './keratin.js';

export const SOFT_TEX = Object.freeze({ capillary: 'tex/Organic_Matter_001/Organic_matter_001_COLOR.jpg' });

/**
 * createSoft(ctx, { env = true }) → nhà máy vật liệu gắn với một bản dựng cảnh:
 *  - nạp texture da + mao mạch qua ctx.assets (cache của lõi),
 *  - mỗi vật liệu tạo ra được ctx.look.useEnv(material, envBoost) (phản chiếu ướt mạnh hơn mức env chung 0,32 của M2),
 *  - giữ danh sách vật liệu để setTime(t) và dispose().
 * Mọi hàm nhận cùng tham số như bản rời (tissue.js / skin.js / wet.js / keratin.js); texture được điền sẵn.
 */
export async function createSoft(ctx, { env = true } = {}) {
  const skinTex = await loadSkinTextures(ctx);
  const cap = await ctx.assets.texture(SOFT_TEX.capillary, { srgb: true, repeat: true, anisotropy: 8 });
  const list = [];
  const tag = String(ctx.id ?? ctx.sceneId ?? '');
  const reg = (m) => {
    list.push(m);
    m.userData.softTag = tag; m.needsUpdate = true;
    if (env && ctx.look && ctx.look.useEnv && m.userData.envBoost) ctx.look.useEnv(m, m.userData.envBoost);
    return m;
  };
  return {
    textures: { ...skinTex, capillary: cap },
    materials: list,
    tissue: (o = {}) => reg(tissue({ ...o, cap: o.cap === false ? null : (o.cap ?? (['dermis', 'inflamed', 'fat'].includes(o.type) ? { tex: cap, amount: o.type === 'fat' ? 0.3 : 0.4, scale: o.type === 'fat' ? 2.4 : 1.6, color: '#A8141C' } : null)) })),
    skin: (o = {}) => reg(skin({ ...o, tex: o.tex || skinTex })),
    vessel: (o = {}) => reg(vesselMaterial(o)),
    vesselMaterial: (o = {}) => reg(vesselMaterial(o)),
    blood: (o) => reg(blood(o)),
    pus: (o) => reg(pus(o)),
    mucus: (o) => reg(mucus(o)),
    keratin: (o) => reg(keratin(o)),
    cuticle: (o) => reg(cuticle(o)),
    wetFilm: (m, o) => { wetFilm(m, o); if (!list.includes(m)) reg(m); else if (env && ctx.look?.useEnv) ctx.look.useEnv(m, m.userData.envBoost); return m; },
    setTime: (t) => setSoftTime(list, t),
    dispose: () => { for (const m of list) m.dispose(); list.length = 0; },
  };
}
