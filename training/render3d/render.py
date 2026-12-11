# Renders the zChocolat 3D chocolate (read in place, never copied) for the 3D-render pilot (10 Dec 2026).
# Run in the background, never in Lorcan's open Blender:
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P render.py -- <out dir> <views json>
# views json: [{"id": "13", "num": "13", "finish": "dark", "tilt": 0, "spin": 37, "light": 0, "bg": "card", "file": "13_a.png"}, ...]
import bpy, sys, json, math, os
from mathutils import Vector
A = os.path.expanduser(os.environ.get("CHOC3D", "~/zChocolat 3D/sources/assets/chocolate/"))
argv = sys.argv[sys.argv.index("--") + 1:]; OUT, VIEWS = argv[0], json.load(open(argv[1])); SIZE = int(argv[2]) if len(argv) > 2 else 320
os.makedirs(OUT, exist_ok=True)
TRANSPARENT = os.environ.get("TRANSPARENT") == "1"   # 11 Dec: see-through background, the ground kept only as a shadow catcher (for pasting into real photos)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = int(os.environ.get("SAMPLES", "48")); sc.cycles.use_denoising = True
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences; prefs.compute_device_type = "METAL"; prefs.get_devices()
    for d in prefs.devices: d.use = True
    sc.cycles.device = "GPU"
except Exception: sc.cycles.device = "CPU"
sc.render.resolution_x = sc.render.resolution_y = SIZE; sc.render.film_transparent = False
sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = float(os.environ.get("EXPOSURE", "-2.6"))
bpy.ops.import_scene.gltf(filepath=A + "chocolat_true_size.gltf")
choc = [o for o in sc.objects if o.type == "MESH"][0]
for p in choc.data.polygons: p.use_smooth = True
# material: finish colour + roughness, number mask as a bump (the mask is white where the number stands up)
img = lambda f, col: (lambda i: (setattr(i.colorspace_settings, "name", "sRGB" if col else "Non-Color"), i)[1])(bpy.data.images.load(A + f, check_existing=True))
mat = bpy.data.materials.new("choc"); mat.use_nodes = True; nt = mat.node_tree; bsdf = nt.nodes["Principled BSDF"]
tc = nt.nodes.new("ShaderNodeTexImage"); tr = nt.nodes.new("ShaderNodeTexImage"); tn = nt.nodes.new("ShaderNodeTexImage"); bump = nt.nodes.new("ShaderNodeBump")
hs = nt.nodes.new("ShaderNodeHueSaturation"); hs.inputs["Saturation"].default_value = float(os.environ.get("SAT", "0.6")); nt.links.new(tc.outputs["Color"], hs.inputs["Color"]); nt.links.new(tr.outputs["Color"], bsdf.inputs["Roughness"])
nt.links.new(tn.outputs["Color"], bump.inputs["Height"]); nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
bump.inputs["Distance"].default_value = 0.0004; bump.inputs["Strength"].default_value = 1.0
# bloom: a pale, rough film mixed over the shell (aged chocolate)
sock = lambda socks, ident: [x for x in socks if x.identifier == ident][0]   # ShaderNodeMix has a float, vector and colour socket of each name
mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"; sock(mix.inputs, "B_Color").default_value = (0.62, 0.58, 0.52, 1)
nt.links.new(hs.outputs["Color"], sock(mix.inputs, "A_Color")); nt.links.new(sock(mix.outputs, "Result_Color"), bsdf.inputs["Base Color"])
choc.data.materials.clear(); choc.data.materials.append(mat)
# ground: a big plane, colour per view
bpy.ops.mesh.primitive_plane_add(size=0.5, location=(0, 0, 0)); ground = bpy.context.object
gm = bpy.data.materials.new("ground"); gm.use_nodes = True; gb = gm.node_tree.nodes["Principled BSDF"]; ground.data.materials.append(gm)
BG = {"card": ((0.78, 0.76, 0.72, 1), 0.85), "dark": ((0.09, 0.06, 0.045, 1), 0.55)}
# optional grain on the ground (wood, napkin weave): a wave texture mixed into its colour
gw = gm.node_tree.nodes.new("ShaderNodeTexWave"); gmix = gm.node_tree.nodes.new("ShaderNodeMix"); gmix.data_type = "RGBA"
gm.node_tree.links.new(gw.outputs["Fac"], sock(gmix.inputs, "Factor_Float")); gm.node_tree.links.new(sock(gmix.outputs, "Result_Color"), gb.inputs["Base Color"])
# light: soft area light plus a dim grey world
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.35
bpy.ops.object.light_add(type="AREA"); lamp = bpy.context.object; lamp.data.size = 0.25; lamp.data.energy = 9
bpy.ops.object.camera_add(); cam = bpy.context.object; sc.camera = cam; cam.data.lens = 105; cam.data.sensor_width = 36; cam.data.clip_start = 0.001
CENTRE = Vector((0, 0, 0.012))
def aim(o, target): o.rotation_euler = (target - o.location).to_track_quat("-Z", "Y").to_euler()
for v in VIEWS:
    if os.path.exists(os.path.join(OUT, v["file"])) and os.environ.get("RESUME"): continue
    tn.image = img(f"num/{v['num']}.jpg", False); tc.image = img(f"pbr/{v['finish']}_color.jpg", True); tr.image = img(f"pbr/{v['finish']}_rough.jpg", False)
    col, rough = (tuple(v["bgcol"]) + (1,), v.get("bgrough", 0.7)) if "bgcol" in v else BG[v["bg"]]
    sock(gmix.inputs, "A_Color").default_value = col; sock(gmix.inputs, "B_Color").default_value = tuple(max(0, c * v.get("grainDark", 1)) for c in col[:3]) + (1,)
    gw.inputs["Scale"].default_value = v.get("grainScale", 3); gw.inputs["Distortion"].default_value = v.get("grainDistort", 4); gb.inputs["Roughness"].default_value = rough
    hs.inputs["Saturation"].default_value = v.get("sat", float(os.environ.get("SAT", "0.6"))); hs.inputs["Value"].default_value = v.get("val", 1.0); hs.inputs["Hue"].default_value = 0.5 + v.get("hue", 0)
    sock(mix.inputs, "Factor_Float").default_value = v.get("bloom", 0); bump.inputs["Strength"].default_value = v.get("bump", 1.0)
    lamp.data.size = v.get("lightSize", 0.25); lamp.data.energy = v.get("energy", 9); lamp.data.color = v.get("lightCol", (1, 1, 1))
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = v.get("world", 0.35); sc.view_settings.exposure = v.get("exposure", float(os.environ.get("EXPOSURE", "-2.6")))
    choc.rotation_mode = "XYZ"; choc.rotation_euler = (0, 0, math.radians(v["spin"]))   # the glTF import already stands it up (y up -> z up); spin about the vertical
    t = math.radians(v["tilt"]); d = v.get("dist", 0.12)
    cam.location = (0, -d * math.sin(t), CENTRE.z + d * math.cos(t)); aim(cam, CENTRE)
    a = math.radians(v["light"]); el = math.radians(v.get("lightElev", 55.7)); r = 0.266
    lamp.location = (r * math.cos(el) * math.cos(a), r * math.cos(el) * math.sin(a), r * math.sin(el)); aim(lamp, CENTRE)
    if TRANSPARENT: ground.is_shadow_catcher = True; sc.render.film_transparent = True; sc.render.image_settings.color_mode = "RGBA"
    sc.render.filepath = os.path.join(OUT, v["file"]); bpy.ops.render.render(write_still=True)
    print("rendered", v["file"], flush=True)
