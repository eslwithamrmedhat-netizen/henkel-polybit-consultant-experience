"""Generates the asset catalogs (app icon and named colors) for Amr Daily. Re-run to regenerate."""
import json, os, sys
from PIL import Image, ImageDraw

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def write(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump(obj, f, indent=2)

def comps(hexv):
    return {"red": f"0x{hexv[0:2]}", "green": f"0x{hexv[2:4]}", "blue": f"0x{hexv[4:6]}", "alpha": "1.000"}

def color(cat, name, light, dark):
    write(os.path.join(cat, f"{name}.colorset", "Contents.json"), {
        "colors": [
            {"idiom": "universal", "color": {"color-space": "srgb", "components": comps(light)}},
            {"idiom": "universal", "appearances": [{"appearance": "luminosity", "value": "dark"}],
             "color": {"color-space": "srgb", "components": comps(dark)}},
        ],
        "info": {"author": "xcode", "version": 1}})

def icon(path, size=1024):
    import math
    s = size
    img = Image.new("RGB", (s, s), (11, 65, 62))
    d = ImageDraw.Draw(img)
    cx, horizon, r = s * 0.5, s * 0.60, s * 0.20
    # Sunrise over a horizon, then two timeline rows: a day that starts with one clear next step.
    d.pieslice([cx - r, horizon - r, cx + r, horizon + r], 180, 360, fill=(255, 237, 203))
    for ang in (-150, -120, -90, -60, -30):
        a = math.radians(ang)
        r1, r2 = r * 1.32, r * 1.72
        d.line([cx + r1 * math.cos(a), horizon + r1 * math.sin(a), cx + r2 * math.cos(a), horizon + r2 * math.sin(a)],
               fill=(180, 241, 210), width=int(s * 0.035))
    d.rounded_rectangle([s * 0.16, horizon - s * 0.018, s * 0.84, horizon + s * 0.018], radius=s * 0.018, fill=(180, 241, 210))
    d.rounded_rectangle([s * 0.26, s * 0.70, s * 0.74, s * 0.735], radius=s * 0.018, fill=(42, 90, 87))
    d.rounded_rectangle([s * 0.34, s * 0.79, s * 0.66, s * 0.825], radius=s * 0.018, fill=(42, 90, 87))
    img.save(path)

app = os.path.join(root, "App/AmrDaily/Resources/Assets.xcassets")
write(os.path.join(app, "Contents.json"), {"info": {"author": "xcode", "version": 1}})
os.makedirs(os.path.join(app, "AppIcon.appiconset"), exist_ok=True)
icon(os.path.join(app, "AppIcon.appiconset", "AppIcon.png"))
write(os.path.join(app, "AppIcon.appiconset", "Contents.json"), {
    "images": [{"filename": "AppIcon.png", "idiom": "universal", "platform": "ios", "size": "1024x1024"}],
    "info": {"author": "xcode", "version": 1}})
color(app, "AccentColor", "006859", "9DE9C8")
color(app, "Canvas", "FCFCF9", "101A1B")

wid = os.path.join(root, "App/Widgets/Assets.xcassets")
write(os.path.join(wid, "Contents.json"), {"info": {"author": "xcode", "version": 1}})
color(wid, "AccentColor", "006859", "9DE9C8")
color(wid, "WidgetBackground", "FCFCF9", "101A1B")
print("assets written")
