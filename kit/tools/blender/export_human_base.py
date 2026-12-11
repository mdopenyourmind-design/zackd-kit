# export_human_base.py — M10b: lấy realistic_hand / realistic_foot từ Blender Human Base Meshes Bundle v1.4.1 (CC0)
# → dọn (áp multires, chia mịn vừa phải), đổi sang cm, dựng xương đơn giản theo hình học, trọng số tự động (bone heat),
# tách tấm móng thành vật liệu riêng (UV móng: u ngang, v dọc), xuất GLB có skin.
#
# Chạy (từ bất kỳ đâu, Blender 5.2, không add-on):
#   blender.exe -b <đường dẫn>/human_base_meshes_bundle.blend --python kit/tools/blender/export_human_base.py -- <thư mục ra>
# Ra: <thư mục ra>/hand_r.glb, hand_l.glb, foot_l.glb, foot_r.glb (bản trái/phải còn lại = lưới lật gương nướng sẵn), export_log.json
#
# Toạ độ khớp (mét, hệ cục bộ của lưới gốc, Blender Z lên) đo trên ảnh trực giao có lưới 1 cm; chiều sâu khớp
# (Y với tay, Z với chân) tự tính bằng ray cast: trung điểm khoảng đặc đầu tiên dọc tia.
import bpy, bmesh, sys, json, math, os
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = ARGV[0] if ARGV else os.path.join(os.path.dirname(bpy.data.filepath), "out")
os.makedirs(OUT, exist_ok=True)
S = 100.0          # m → cm
LOG = {}

def ctx_override(objs, active):
    return bpy.context.temp_override(object=active, active_object=active, selected_objects=objs, selected_editable_objects=objs)

def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)

def prep_mesh(src_name, new_name, subsurf, decimate_to=None, mirror=False):
    src = bpy.data.objects[src_name]
    ob = src.copy(); ob.data = src.data.copy(); ob.name = new_name; ob.data.name = new_name
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = None
    ob.matrix_world.identity()                     # toạ độ cục bộ của lưới gốc
    for m in list(ob.modifiers):
        with ctx_override([ob], ob):
            bpy.ops.object.modifier_apply(modifier=m.name)
    ob.scale = (-S if mirror else S, S, S)         # mirror: lật gương qua mặt YZ NƯỚNG vào lưới (không để scale âm cho three)
    with ctx_override([ob], ob):
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if mirror:                                     # đảm bảo pháp tuyến hướng ra ngoài sau khi lật
        bm = bmesh.new(); bm.from_mesh(ob.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.to_mesh(ob.data); bm.free(); ob.data.update()
    if subsurf:
        md = ob.modifiers.new("sub", 'SUBSURF'); md.levels = subsurf; md.render_levels = subsurf; md.uv_smooth = 'PRESERVE_BOUNDARIES'
        with ctx_override([ob], ob):
            bpy.ops.object.modifier_apply(modifier=md.name)
    if decimate_to and tri_count(ob) > decimate_to:
        md = ob.modifiers.new("dec", 'DECIMATE'); md.decimate_type = 'COLLAPSE'; md.ratio = decimate_to / tri_count(ob) * 0.98
        with ctx_override([ob], ob):
            bpy.ops.object.modifier_apply(modifier=md.name)
    # bịt lỗ hở (miệng cắt cổ tay / cổ chân) → lưới kín: QA vật lý đo trong/ngoài đúng, máy không nhìn thấy lòng ống
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bnd = [e for e in bm.edges if e.is_boundary]
    if bnd:
        bmesh.ops.holes_fill(bm, edges=bnd, sides=0)
    bm.to_mesh(ob.data); bm.free(); ob.data.update()
    LOG.setdefault("holes_filled", {})[new_name] = len(bnd)
    for p in ob.data.polygons: p.use_smooth = True
    return ob

def first_interval_mid(bvh, origin, direction):
    """trung điểm khoảng đặc đầu tiên dọc tia (cm)"""
    d = direction.normalized()
    h1 = bvh.ray_cast(origin, d)
    if h1[0] is None: return None
    h2 = bvh.ray_cast(h1[0] + d * 0.01, d)
    if h2[0] is None: return h1[0]
    return (h1[0] + h2[0]) * 0.5

def build_rig(ob, arm_name, bones, dorsal_of):
    """bones: [(tên, đầu(cm), đuôi(cm), cha)] → armature, roll: trục Z xương = mu (dorsal)"""
    ad = bpy.data.armatures.new(arm_name)
    arm = bpy.data.objects.new(arm_name, ad)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    with ctx_override([arm], arm):
        bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for name, h, t, parent in bones:
        b = ad.edit_bones.new(name); b.head = h; b.tail = t
        b.align_roll(dorsal_of(name, (t - h).normalized()))
        if parent: b.parent = eb[parent]; b.use_connect = False
        eb[name] = b
    with ctx_override([arm], arm):
        bpy.ops.object.mode_set(mode='OBJECT')
    return arm

def auto_weights(ob, arm):
    for o in bpy.context.view_layer.objects: o.select_set(False)
    ob.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
    with bpy.context.temp_override(active_object=arm, object=arm, selected_objects=[ob, arm], selected_editable_objects=[ob, arm]):
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    # kiểm: đỉnh không có trọng số → trọng số theo khoảng cách tới đoạn xương gần nhất (dự phòng)
    zero = [v.index for v in ob.data.vertices if sum(g.weight for g in v.groups) < 1e-4]
    if zero:
        segs = [(b.name, b.head_local.copy(), b.tail_local.copy()) for b in arm.data.bones]
        for vi in zero:
            p = ob.data.vertices[vi].co
            best = None
            for n, a, c in segs:
                ab = c - a; u = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared)); d = (a + ab * u - p).length
                if best is None or d < best[0]: best = (d, n)
            vg = ob.vertex_groups.get(best[1]) or ob.vertex_groups.new(name=best[1])
            vg.add([vi], 1.0, 'REPLACE')
    return len(zero)

NAIL_FE = 0.90      # v (UV) nơi bắt đầu bờ tự do trên hình học (vật liệu keratin dùng freeEdge ≈ 0,935: đường "cười" cong)

def nail_halfwidth(wh, v):
    """nửa rộng tấm móng theo v (0 gốc → 1 mép tự do): gốc cung elip (nếp da), thân hơi nở, hai góc đầu bo tròn kiểu siêu elip"""
    if v < 0.2: f = 0.30 + 0.70 * math.sqrt(max(0.0, 1 - ((0.2 - v) / 0.2) ** 2))
    else: f = 1.0 + 0.05 * (v - 0.2)
    if v > 0.74: f *= max(0.58, (1 - ((v - 0.74) / 0.26) ** 2.5) ** (1 / 2.5))
    return wh * f

def make_nail_plates(ob, digits, bvh_src=None):
    """Tấm móng cong: lưới NU×(NV+NF) (u ngang, v dọc) chiếu xuống da theo −mu bằng ray cast, rồi:
      • vồng ngang: giữa cao hơn da ~0,5 mm, hai mép bên lún dưới da ~0,2 mm (da ôm thành rãnh móng), gốc lún dưới nếp da;
      • vồng dọc nhẹ; dày 0,28 mm giữa → 0,14 mm mép; góc đầu bo tròn;
      • bờ tự do NF hàng nhô FREE cm qua chỗ đầu ngón bắt đầu cong xuống, mỏng dần (UV v ≥ NAIL_FE).
    Trọng số = 1 cho xương đốt xa. digits: [(gốc(cm), đỉnh(cm), mu, nửa rộng(cm), t0, tên xương, FREE(cm))]"""
    me = ob.data
    if len(me.materials) == 0: me.materials.append(bpy.data.materials.new("skin"))
    while len(me.materials) < 2: me.materials.append(bpy.data.materials.new("nail"))
    me.materials[0].name = "skin"; me.materials[1].name = "nail"
    bvh = bvh_src or BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())
    bm = bmesh.new(); bm.from_mesh(me)
    uv = bm.loops.layers.uv.active
    dl = bm.verts.layers.deform.verify()
    NU, NV, NF = 12, 14, 3
    stats = []
    for (a, b, dors, wh, t0, bone, FREE) in digits:
        gi = ob.vertex_groups[bone].index
        ax = (b - a); L = ax.length; ax.normalize()
        d = (dors - ax * dors.dot(ax)).normalized(); side = ax.cross(d)
        def cast(p):
            o = p + d * 3.0
            h = bvh.ray_cast(o, -d)
            if h[0] is not None and (h[0] - o).length < 5.0 and h[1].dot(d) > 0.35: return h[0], h[1].normalized()   # mặt quá dốc (sườn ngón) → coi như trượt
            return None
        # mép đầu ngón: điểm xa nhất trên đường giữa mà mặt da còn quay lên (pháp tuyến · mu > 0,55)
        t_edge = t0 + 0.3
        t = t0
        while t < 1.5:
            h = cast(a + ax * (t * L))
            if h is None or h[1].dot(d) < 0.72: break
            t_edge = t; t += 0.01
        top, bot, uvs = {}, {}, {}
        last = {}
        for j in range(NV + 1):
            vv = NAIL_FE * j / NV
            t = t0 + (t_edge - t0) * j / NV
            hw = nail_halfwidth(wh, vv)
            for i in range(NU + 1):
                s = i / NU * 2 - 1
                h = cast(a + ax * (t * L) + side * (s * hw))
                if h is None:
                    pj, pp, pn = last.get(i, (j, a + ax * (t * L) + side * (s * hw), d))
                    guess = pp + ax * ((t - (t0 + (t_edge - t0) * pj / NV)) * L)
                    nn = bvh.find_nearest(guess)                                           # bám lại mặt da (không chìa ngang ra không khí)
                    h = (nn[0], nn[1].normalized()) if nn[0] is not None else (guess, pn)
                else: last[i] = (j, h[0], h[1])
                p, n = h
                lift = 0.004 + 0.034 * (1 - s * s) + 0.006 * math.sin(math.pi * vv / NAIL_FE)
                if abs(s) > 0.75: lift -= 0.035 * (abs(s) - 0.75) / 0.25                 # mép bên lún dưới da
                if vv < 0.10: lift -= 0.045 * (1 - vv / 0.10)                             # gốc lún dưới nếp móng
                th = 0.028 * (1 - 0.5 * s * s)
                top[(i, j)] = (p + n * lift, n); bot[(i, j)] = (p + n * (lift - th), n)
                uvs[(i, j)] = (0.5 + 0.5 * s, 1.0 - vv)      # glTF lật V khi xuất → trong three: v = 0 gốc, 1 mép tự do
        # bờ tự do: kéo dài hàng cuối theo trục ngón, hơi cong xuống, mỏng dần; bề ngang theo nail_halfwidth
        hw_last = nail_halfwidth(wh, NAIL_FE)
        for k in range(1, NF + 1):
            f = k / NF; vv = NAIL_FE + (1 - NAIL_FE) * f; j = NV + k
            hw = nail_halfwidth(wh, vv)
            for i in range(NU + 1):
                s = i / NU * 2 - 1
                pt, n = top[(i, NV)]
                c = pt - side * (s * hw_last) + side * (s * hw)                           # co bề ngang (góc bo)
                pt2 = c + ax * (FREE * f) - n * (0.25 * FREE * f * f)
                th = 0.028 * (1 - 0.5 * s * s) * (1 - 0.55 * f)
                top[(i, j)] = (pt2, n); bot[(i, j)] = (pt2 - n * th, n)
                uvs[(i, j)] = (0.5 + 0.5 * s, 1.0 - vv)
        NVT = NV + NF
        top = {k: bm.verts.new(v[0]) for k, v in top.items()}
        bot = {k: bm.verts.new(v[0]) for k, v in bot.items()}
        NV_ = NV; NV = NVT
        newf = []
        for j in range(NV):
            for i in range(NU):
                q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                f1 = bm.faces.new([top[k] for k in q]); f2 = bm.faces.new([bot[k] for k in reversed(q)])
                for f, keys in ((f1, q), (f2, list(reversed(q)))):
                    for lp, k in zip(f.loops, keys): lp[uv].uv = uvs[k]
                newf += [f1, f2]
        ring = [(i, 0) for i in range(NU)] + [(NU, j) for j in range(NV)] + [(i, NV) for i in range(NU, 0, -1)] + [(0, j) for j in range(NV, 0, -1)]
        for k in range(len(ring)):
            p, q = ring[k], ring[(k + 1) % len(ring)]
            f = bm.faces.new([top[q], top[p], bot[p], bot[q]])
            for lp, kk in zip(f.loops, [q, p, p, q]): lp[uv].uv = uvs[kk]
            newf.append(f)
        for f in newf:
            f.material_index = 1; f.smooth = True
        for vv in list(top.values()) + list(bot.values()):
            vv[dl][gi] = 1.0
        bmesh.ops.recalc_face_normals(bm, faces=newf)     # vỏ kín → pháp tuyến hướng ra ngoài
        bm.normal_update()
        stats.append(len(newf))
        NV = NV_
    bm.to_mesh(me); bm.free(); me.update()
    return stats

def export(objs, path):
    for o in bpy.context.view_layer.objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=False, export_skins=True,
              export_animations=False, export_morph=False, export_extras=True, export_yup=True,
              export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT')
    try:
        bpy.ops.export_scene.gltf(**kw)
    except TypeError as e:
        print("gltf kw fallback:", e)
        for k in ['export_morph', 'export_tangents', 'export_texcoords']: kw.pop(k, None)
        bpy.ops.export_scene.gltf(**kw)

def gl(v):  # Blender (x, y, z) → glTF (x, z, −y)
    return [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]

def clear_scene_except(keep):
    for o in list(bpy.data.objects):
        if o not in keep: bpy.data.objects.remove(o, do_unlink=True)

# ============================================================ BÀN TAY: ngón trỏ chĩa −Z, lòng +Y, ngón cái +X·sx
# sx = +1 → tay phải (lưới gốc) · sx = −1 → tay trái (lưới lật gương nướng sẵn, toạ độ khớp lật X)
def do_hand(sx=1):
    nm = "hand_r" if sx > 0 else "hand_l"
    ob = prep_mesh("Hand  - Realistic", nm, subsurf=1, decimate_to=40000, mirror=sx < 0)
    bvh = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())
    def J(x, z, from_palm=False):     # khớp (mét, theo tay phải) → cm, chiều sâu Y bằng ray cast
        x *= S * sx; z *= S
        if from_palm: p = first_interval_mid(bvh, Vector((x, 20, z)), Vector((0, -1, 0)))
        else: p = first_interval_mid(bvh, Vector((x, -20, z)), Vector((0, 1, 0)))
        return p if p is not None else Vector((x, 0, z))
    bones = []
    wrist = J(0.0, -0.010); top = Vector((wrist.x, wrist.y, 0.07 * S))
    bones.append(("forearm", top, wrist, None))
    mid_mcp = J(0.011, -0.101)
    bones.append(("hand", wrist, mid_mcp, "forearm"))
    fingers = {"index": ((0.035, -0.099), (0.0538, -0.1875)), "middle": ((0.011, -0.101), (0.0175, -0.2025)),
               "ring": ((-0.0138, -0.101), (-0.0138, -0.191)), "pinky": ((-0.036, -0.104), (-0.0505, -0.164))}
    nails = []
    for f, ((x0, z0), (x1, z1)) in fingers.items():
        P = [J(x0 + (x1 - x0) * u, z0 + (z1 - z0) * u) for u in (0.0, 0.47, 0.76)]
        tip = J(x1 - (x1 - x0) * 0.03, z1 - (z1 - z0) * 0.03)
        bones += [(f + "1", P[0], P[1], "hand"), (f + "2", P[1], P[2], f + "1"), (f + "3", P[2], tip, f + "2")]
        nails.append((P[2], tip, Vector((0, -1, 0)), 0.45 if f != "pinky" else 0.36, 0.30, f + "3", 0.06))
    th = [J(0.030, -0.035, True), J(0.055, -0.071, True), J(0.074, -0.091, True), J(0.0905, -0.1075, True)]
    bones += [("thumb1", th[0], th[1], "hand"), ("thumb2", th[1], th[2], "thumb1"), ("thumb3", th[2], th[3], "thumb2")]
    tdir = (th[3] - th[1]).normalized()
    outward = Vector((tdir.z, 0, -tdir.x))                          # vuông góc trong mặt XZ, hướng ra xa các ngón (+X·sx)
    if outward.x * sx < 0: outward = -outward
    thumb_dorsal = (Vector((0, -1, 0)) * 0.55 + outward * 0.85).normalized()
    nails.append((th[2], th[3], thumb_dorsal, 0.54, 0.26, "thumb3", 0.06))
    def dorsal_of(name, d):
        return thumb_dorsal if name.startswith("thumb") else Vector((0, -1, 0))
    arm = build_rig(ob, nm + "_rig", bones, dorsal_of)
    nz = auto_weights(ob, arm)
    ns = make_nail_plates(ob, nails)
    rig = {"side": "right" if sx > 0 else "left", "mirrored": sx < 0, "unit": "cm",
           "dorsal": {b[0]: gl(dorsal_of(b[0], (b[2] - b[1]).normalized())) for b in bones},
           "palm": gl(Vector((0, 1, 0))), "bones": {b[0]: {"head": gl(b[1]), "tail": gl(b[2])} for b in bones}}
    arm["m10"] = json.dumps(rig)
    LOG[nm] = {"tris": tri_count(ob), "verts": len(ob.data.vertices), "bones": len(bones), "zero_weight_verts_fixed": nz, "nail_faces": ns}
    export([arm, ob], os.path.join(OUT, nm + ".glb"))
    return ob, arm

# ============================================================ BÀN CHÂN: ngón chĩa −Y, mu +Z, ngón cái −X·sx
# sx = +1 → chân trái (lưới gốc) · sx = −1 → chân phải (lật gương nướng sẵn)
def do_foot(sx=1):
    nm = "foot_l" if sx > 0 else "foot_r"
    ob = prep_mesh("Foot - Realistic", nm, subsurf=1, decimate_to=36500, mirror=sx < 0)
    bvh = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())
    def J(x, y):
        x *= S * sx; y *= S
        p = first_interval_mid(bvh, Vector((x, y, 30)), Vector((0, 0, -1)))
        return p if p is not None else Vector((x, y, -9))
    leg_top = Vector((0.0025 * S * sx, 0.004 * S, 0.07 * S)); ankle = Vector((0.0025 * S * sx, 0.004 * S, -0.04 * S))
    ball = J(0.012, -0.135)
    bones = [("leg", leg_top, ankle, None), ("foot", ankle, ball, "leg")]
    h0, h1, h2 = J(-0.016, -0.138), J(-0.016, -0.166), J(-0.016, -0.188)
    bones += [("hallux1", h0, h1, "foot"), ("hallux2", h1, h2, "hallux1")]
    nails = [(h1, h2, Vector((0, 0, 1)), 0.68, 0.14, "hallux2", 0.05)]
    toes = {"toe2": ((0.0070, -0.135), (0.0075, -0.183)), "toe3": ((0.0205, -0.132), (0.021, -0.176)),
            "toe4": ((0.0335, -0.125), (0.035, -0.165)), "toe5": ((0.044, -0.117), (0.046, -0.155))}
    for n, ((x0, y0), (x1, y1)) in toes.items():
        a, b = J(x0, y0), J(x1, y1)
        bones.append((n, a, b, "foot"))
        mid = a.lerp(b, 0.55)
        nails.append((mid, b, Vector((0, 0, 1)), 0.25 if n != "toe5" else 0.21, 0.25, n, 0.03))
    def dorsal_of(name, d):
        return Vector((0, -1, 0)) if name == "leg" else Vector((0, 0, 1))
    arm = build_rig(ob, nm + "_rig", bones, dorsal_of)
    nz = auto_weights(ob, arm)
    ns = make_nail_plates(ob, nails)
    rig = {"side": "left" if sx > 0 else "right", "mirrored": sx < 0, "unit": "cm",
           "dorsal": {b[0]: gl(dorsal_of(b[0], None)) for b in bones}, "up": gl(Vector((0, 0, 1))),
           "bones": {b[0]: {"head": gl(b[1]), "tail": gl(b[2])} for b in bones}}
    arm["m10"] = json.dumps(rig)
    LOG[nm] = {"tris": tri_count(ob), "verts": len(ob.data.vertices), "bones": len(bones), "zero_weight_verts_fixed": nz, "nail_faces": ns}
    export([arm, ob], os.path.join(OUT, nm + ".glb"))
    return ob, arm

for sx in (1, -1):
    do_hand(sx)
    do_foot(sx)
with open(os.path.join(OUT, "export_log.json"), "w", encoding="utf-8") as fp:
    json.dump(LOG, fp, indent=1)
print("M10B_LOG " + json.dumps(LOG))