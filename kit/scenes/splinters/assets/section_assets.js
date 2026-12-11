// splinters / assets / section_assets — cảnh CHỤP KIỂM TÀI SẢN mặt cắt (KE_HOACH_CHI_TIET mục 2: A01–A04, A07–A14). Không phải shot của phim.
//   params.view = 'A01' … ; params.t0 = giây phim − tLocal; params.camera = góc máy của ảnh kiểm
import * as THREE from 'three';
import { BEATS, PAL, filmT, setupSection, SECTION_CONFIG, SECTION, createWbc, createBacteria, createConveyor, createScaleBar, createTweezers, splinterOut, ss, H } from '../common.js';
import { placeTweezers } from '../light__shared.js';

export const id = 'splinters_section_assets';
export const duration = 1;
export const config = SECTION_CONFIG({ fStop: 9 });

export async function setup(ctx) {
  const s = ctx.state, v = ctx.params.view || 'A01';
  s.view = v;
  const sec = await setupSection(ctx, { surface: v === 'A12' });
  const T = filmT(ctx, 0.5);
  if (v === 'A07' || v === 'A08') {
    sec.setVesselOpacity(0.35, ['artery']);
    s.wbc = createWbc(ctx, { count: 40, lead: v === 'A07' });
    s.tr = sec.trunk('artery');
  }
  if (v === 'A09') {
    s.bact = createBacteria(ctx, sec);
    s.wbc = createWbc(ctx, { count: 12 });
  }
  if (v === 'A13') s.conv = createConveyor(ctx, sec);
  if (v === 'A11') s.bar = createScaleBar({ x: 510, w: 400, t0: T - 3, t1: T + 10, dur: 0.01 });
  if (v === 'A14') { s.tw = createTweezers(ctx); ctx.scene.add(s.tw.root); }
}

const pt = (P, u) => { const n = P.length - 1, f = u * n, i = Math.min(n - 1, Math.floor(f)), k = f - i; return new THREE.Vector3().fromArray(P[i]).lerp(new THREE.Vector3().fromArray(P[i + 1]), k); };

export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), sec = s.sec;
  sec.update(T);
  s.focusPoint.copy(sec.focusAt(T));
  const Z1 = sec.block.Z1;
  if (s.view === 'A07' && s.tr) {   // 6 con + con dẫn đầu lăn trong động mạch
    const P = s.tr.points, u0 = 0.36, rv = s.tr.r0;
    for (let i = 0; i < 18; i++) {   // 3 hàng so le trong ± 60 % bán kính lòng mạch
      const row = i % 3, u = u0 - 0.006 - 0.0105 * i - 0.004 * H(5, i) + 0.06, p = pt(P, u), p2 = pt(P, u + 0.002), dir = p2.clone().sub(p).normalize();
      const nrm = new THREE.Vector3(-dir.y, dir.x, 0);
      p.addScaledVector(nrm, rv * 0.6 * ((row - 1) + (H(6, i) - 0.5) * 0.4)); p.z = sec.faceZ(p.x, p.y) + 0.01;
      if (Math.abs(u - u0) < 0.012) { s.wbc.hide(i); continue; }
      s.wbc.set(i, p, s.wbc.roll(dir, u * 3 + i, s.wbc.radius), 0.72);
    }
    const pl = pt(P, u0), pl2 = pt(P, u0 + 0.002), dl = pl2.clone().sub(pl).normalize(); pl.z = sec.faceZ(pl.x, pl.y) + 0.022;
    s.wbc.setLead(pl, s.wbc.roll(dl, u0 * 3, s.wbc.leadRadius));
    s.wbc.commit(); s.focusPoint.copy(pl); s.leadPos = pl;
  }
  if (s.view === 'A08' && s.tr) {   // 3 con ép dẹt qua thành mạch (trục ép = pháp tuyến thành trong mặt cắt)
    const P = s.tr.points, r = s.tr.r0;
    for (let i = 0; i < 3; i++) {
      const u = 0.36 + 0.03 * i, p = pt(P, u), p2 = pt(P, u + 0.002), dir = p2.clone().sub(p).normalize();
      const nrm = new THREE.Vector3(-dir.y, dir.x, 0).normalize(); if (nrm.y < 0) nrm.negate();
      const k = [0.2, 0.55, 0.9][i];                      // tiến độ chui qua
      p.addScaledVector(nrm, r * (k * 2 - 0.3)); p.z = sec.faceZ(p.x, p.y) + 0.012;
      const sq = 1 - 0.55 * Math.sin(Math.PI * k);
      s.wbc.set(i, p, new THREE.Quaternion(), 0.9, sq, nrm.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2).normalize());
    }
    for (let i = 3; i < 8; i++) { const u = 0.30 + 0.012 * i, p = pt(P, u); p.z = sec.faceZ(p.x, p.y) + 0.01; s.wbc.set(i, p, s.wbc.roll(new THREE.Vector3(1, 0, 0), u * 3, s.wbc.radius), 0.85); }
    s.wbc.commit(); s.focusPoint.copy(pt(P, 0.39)).setZ(Z1);
  }
  if (s.view === 'A09') {
    for (let i = 0; i < s.bact.count; i++) s.bact.eatAt[i] = Infinity;
    s.bact.update(T);
    const tip = sec.anchors(T).splinter_tip;
    for (let i = 0; i < 9; i++) {                         // bạch cầu đang bò tới từ 3 phía
      const a = [-2.4, -0.6, -1.5][i % 3] + (H(8, i) - 0.5) * 0.6, d = 0.075 + 0.045 * Math.floor(i / 3) + 0.02 * H(9, i);
      const p = new THREE.Vector3(tip.x + Math.cos(a) * d, tip.y + Math.sin(a) * d * 0.9, 0); p.z = sec.faceZ(p.x, p.y) + 0.02;
      s.wbc.set(i, p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a), 1, 1 + 0.1 * Math.sin(T * 18.8 + i));
    }
    s.wbc.commit();
  }
  if (s.conv) s.conv.update(T);
  if (s.view === 'A14' && s.tw) {   // nhíp kẹp phần nhô ngay trên mặt da (T = snap − 0,1)
    const a = sec.anchors(T), ax = sec.axis;
    const grip = a.skin_entry.clone().addScaledVector(ax, 0.10); grip.z += 0.0;
    const pinch = new THREE.Vector3(-ax.y, ax.x, 0);
    placeTweezers(s.tw, grip, [ax.x, ax.y, ax.z], [pinch.x, pinch.y, 0], 0);
    s.tw.prop.setState(0.85);
  }
}

export function overlay(g, t, ctx) { if (ctx.state.bar) ctx.state.bar.draw(g, filmT(ctx, t), ctx); }
export function textBoxes(t, ctx) { return ctx.state.bar ? ctx.state.bar.boxes(filmT(ctx, t), ctx) : []; }

export function anchors(t, ctx) {
  const s = ctx.state, a = s.sec.anchors(filmT(ctx, t));
  if (s.leadPos) a.lead = s.leadPos.clone();
  if (s.view === 'A08' && s.tr) a.wall = pt(s.tr.points, 0.39).setZ(s.sec.block.Z1);
  const keep = ctx.params.anchors || Object.keys(a);
  const out = {}; for (const k of keep) if (a[k]) out[k] = a[k];
  return out;
}
export function dispose(ctx) { ctx.state.soft?.dispose(); }
