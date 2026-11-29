import json
import math
import os
import zlib
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.abspath(__file__))
FRAMES_DIR = os.path.join(ROOT, "assets", "frames")
BINS_DIR = os.path.join(ROOT, "assets", "frames_bin")
MANIFEST_PATH = os.path.join(ROOT, "data", "frames_manifest.json")

SIZE = 512
SS = 2
W = SIZE * SS

# Crisp 2x2 windows (1x coords) leaving a clean decorative footer bar at y=446..512
WINDOWS_1X = [
    [34, 34, 246, 232],
    [266, 34, 478, 232],
    [34, 248, 246, 446],
    [266, 248, 478, 446],
]


def load_font(size, bold=True):
    candidates = (
        [r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf"]
        if bold
        else [r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\arial.ttf"]
    )
    for fp in candidates:
        if os.path.exists(fp):
            try:
                return ImageFont.truetype(fp, size)
            except Exception:
                pass
    return ImageFont.load_default()


def draw_4pt_star(draw, cx, cy, r_out, fill):
    r_in = max(2, r_out * 0.28)
    pts = []
    for i in range(8):
        ang = i * (math.pi / 4.0) - math.pi / 2.0
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    draw.polygon(pts, fill=fill)


def draw_heart(draw, cx, cy, sz, fill):
    pts = []
    for k in range(36):
        t = 2 * math.pi * k / 36
        hx = 16 * (math.sin(t) ** 3)
        hy = -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
        pts.append((cx + hx * sz / 32.0, cy + hy * sz / 32.0))
    draw.polygon(pts, fill=fill)


def draw_bow(draw, cx, cy, sz, fill, accent):
    # Cute coquette ribbon bow
    draw.polygon([(cx, cy), (cx - sz, cy - sz * 0.55), (cx - sz * 0.85, cy + sz * 0.55)], fill=fill)
    draw.polygon([(cx, cy), (cx + sz, cy - sz * 0.55), (cx + sz * 0.85, cy + sz * 0.55)], fill=fill)
    draw.polygon([(cx - 4, cy + 4), (cx - sz * 0.55, cy + sz * 0.95), (cx - sz * 0.25, cy + sz * 0.95)], fill=fill)
    draw.polygon([(cx + 4, cy + 4), (cx + sz * 0.55, cy + sz * 0.95), (cx + sz * 0.25, cy + sz * 0.95)], fill=fill)
    draw.ellipse((cx - sz * 0.22, cy - sz * 0.22, cx + sz * 0.22, cy + sz * 0.22), fill=accent)


def draw_centered_text(draw, cx, cy, text, font, fill):
    bb = draw.textbbox((0, 0), text, font=font)
    tw = bb[2] - bb[0]
    th = bb[3] - bb[1]
    draw.text((cx - tw / 2 - bb[0], cy - th / 2 - bb[1]), text, font=font, fill=fill)


def make_gradient_bg(c_top, c_bot):
    im = Image.new("RGBA", (W, W), (0, 0, 0, 255))
    px = im.load()
    for y in range(W):
        t = y / max(1, W - 1)
        r = int(c_top[0] * (1 - t) + c_bot[0] * t)
        g = int(c_top[1] * (1 - t) + c_bot[1] * t)
        b = int(c_top[2] * (1 - t) + c_bot[2] * t)
        for x in range(W):
            px[x, y] = (r, g, b, 255)
    return im


def punch_4cut_windows(im, corner_r=20, border_col=None, border_w=4):
    # Create alpha cutout mask cleanly
    mask = Image.new("L", (W, W), 255)
    md = ImageDraw.Draw(mask)
    for x1, y1, x2, y2 in WINDOWS_1X:
        box = [x1 * SS, y1 * SS, x2 * SS, y2 * SS]
        md.rounded_rectangle(box, radius=corner_r, fill=0)
    im.putalpha(mask)
    if border_col:
        d = ImageDraw.Draw(im)
        for x1, y1, x2, y2 in WINDOWS_1X:
            box = [x1 * SS, y1 * SS, x2 * SS, y2 * SS]
            d.rounded_rectangle(box, radius=corner_r, outline=border_col, width=border_w)
    return im


def add_gingham(im, stripe_col, step=48):
    ov = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    for x in range(0, W, step * 2):
        od.rectangle([x, 0, x + step, W], fill=stripe_col)
    for y in range(0, W, step * 2):
        od.rectangle([0, y, W, y + step], fill=stripe_col)
    return Image.alpha_composite(im, ov)


def build_frame(spec):
    fid = spec["id"]
    im = make_gradient_bg(spec["c_top"], spec["c_bot"])

    if spec.get("gingham"):
        im = add_gingham(im, spec["gingham"], step=44)

    d = ImageDraw.Draw(im)
    motif = spec.get("motif")

    if motif == "boba":
        # Tapioca boba pearls along the lower & outer edges
        for cx, cy, r in [(54, 948, 18), (110, 966, 15), (168, 954, 16), (860, 950, 17), (924, 964, 19), (976, 944, 14)]:
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(68, 41, 24, 230))
            d.ellipse((cx - r * 0.4, cy - r * 0.45, cx - r * 0.05, cy - r * 0.1), fill=(255, 240, 220, 180))
        # Cute mini boba cup on top center
        d.rounded_rectangle([488, 12, 536, 56], radius=8, fill=(246, 222, 188, 255), outline=(92, 55, 32, 255), width=3)
        d.line([512, 0, 512, 20], fill=(92, 55, 32, 255), width=6)

    elif motif == "film":
        # Crisp white 35mm sprocket holes left & right
        for y in range(28, W - 24, 48):
            d.rounded_rectangle([18, y, 42, y + 26], radius=6, fill=(245, 245, 245, 220))
            d.rounded_rectangle([W - 42, y, W - 18, y + 26], radius=6, fill=(245, 245, 245, 220))
        # Subtle frame counter numbers
        f_sm = load_font(22, bold=True)
        d.text((74, 24), "35MM  ISO 400", font=f_sm, fill=(235, 190, 95, 235))
        d.text((840, 24), "EXP 04", font=f_sm, fill=(235, 190, 95, 235))

    elif motif == "pink_bow":
        for bx, by in [(70, 36), (W - 70, 36), (86, 958), (W - 86, 958)]:
            draw_bow(d, bx, by, 26, (244, 114, 182, 255), (255, 240, 245, 255))
        draw_heart(d, 512, 34, 18, (244, 63, 94, 230))

    elif motif == "moon":
        for sx, sy, sr in [(68, 34, 18), (956, 36, 18), (110, 958, 20), (914, 958, 20), (512, 34, 14)]:
            draw_4pt_star(d, sx, sy, sr, (254, 240, 138, 255))
        # Crescent moon top left & right
        d.ellipse((140, 16, 178, 54), fill=(254, 240, 138, 255))
        d.ellipse((150, 12, 186, 48), fill=spec["c_top"] + (255,))

    elif motif == "sweet":
        for hx, hy in [(72, 34), (W - 72, 34), (92, 958), (W - 92, 958)]:
            draw_heart(d, hx, hy, 20, (225, 29, 72, 240))
        for cx, cy in [(156, 958), (W - 156, 958), (220, 34), (W - 220, 34)]:
            d.ellipse((cx - 8, cy - 8, cx + 8, cy + 8), fill=(251, 146, 60, 230))

    elif motif == "sunny":
        # Sun top-left & clouds bottom
        d.ellipse((46, 14, 94, 62), fill=(250, 204, 21, 255))
        for cx, cy in [(120, 962), (W - 120, 962)]:
            d.ellipse((cx - 32, cy - 18, cx + 4, cy + 14), fill=(255, 255, 255, 245))
            d.ellipse((cx - 12, cy - 26, cx + 28, cy + 14), fill=(255, 255, 255, 245))
            d.ellipse((cx + 8, cy - 16, cx + 44, cy + 14), fill=(255, 255, 255, 245))

    elif motif == "noir":
        d.rounded_rectangle([14, 14, W - 14, W - 14], radius=28, outline=(255, 255, 255, 70), width=3)

    elif motif == "y2k":
        for sx, sy, sr in [(64, 34, 18), (W - 64, 34, 18), (96, 958, 22), (W - 96, 958, 22)]:
            draw_4pt_star(d, sx, sy, sr, (56, 189, 248, 255))
        draw_heart(d, 160, 958, 16, (236, 72, 153, 245))
        draw_heart(d, W - 160, 958, 16, (236, 72, 153, 245))

    elif motif == "red_gold":
        d.rounded_rectangle([16, 16, W - 16, W - 16], radius=26, outline=(250, 204, 21, 220), width=4)
        for sx, sy, sr in [(84, 958, 18), (W - 84, 958, 18), (64, 34, 15), (W - 64, 34, 15)]:
            draw_4pt_star(d, sx, sy, sr, (253, 224, 71, 255))

    elif motif == "matcha":
        for hx, hy in [(80, 958), (W - 80, 958), (68, 34), (W - 68, 34)]:
            d.ellipse((hx - 14, hy - 14, hx + 14, hy + 14), fill=(134, 239, 172, 230))
            d.ellipse((hx - 6, hy - 6, hx + 6, hy + 6), fill=(255, 255, 255, 230))

    # Footer pill / crisp label
    f_title = load_font(34, bold=True)
    if spec.get("pill_bg"):
        d.rounded_rectangle([302, 926, 722, 990], radius=32, fill=spec["pill_bg"], outline=spec.get("pill_outline"), width=3)
    draw_centered_text(d, W // 2, 958, spec["title"], f_title, spec["text_col"])

    # Punch out 4 clean windows & downsample 2x -> 512x512 RGBA
    im = punch_4cut_windows(im, corner_r=22, border_col=spec.get("win_border"), border_w=4)
    im_512 = im.resize((SIZE, SIZE), Image.Resampling.LANCZOS)

    png_path = os.path.join(FRAMES_DIR, f"{fid}.png")
    bin_path = os.path.join(BINS_DIR, f"{fid}.bin")
    im_512.save(png_path, "PNG")
    compressed = zlib.compress(im_512.tobytes(), level=9)
    with open(bin_path, "wb") as bf:
        bf.write(compressed)
    return fid, len(compressed)


SPECS = [
    {
        "id": "pb_tra_sua_boba",
        "title": "BOBA  4-CUT",
        "c_top": (245, 229, 204),
        "c_bot": (232, 203, 166),
        "text_col": (82, 46, 24, 255),
        "pill_bg": (255, 248, 236, 235),
        "pill_outline": (146, 94, 54, 200),
        "win_border": (146, 94, 54, 180),
        "motif": "boba",
    },
    {
        "id": "pb_korea_film_scrapbook",
        "title": "KOREA FILM • 04",
        "c_top": (28, 30, 36),
        "c_bot": (16, 17, 21),
        "text_col": (250, 250, 250, 255),
        "win_border": (255, 255, 255, 90),
        "motif": "film",
    },
    {
        "id": "pb_kawaii_pink_4photo",
        "title": "FOUR PHOTO ♡",
        "c_top": (253, 226, 237),
        "c_bot": (251, 207, 224),
        "gingham": (244, 114, 182, 36),
        "text_col": (190, 24, 93, 255),
        "pill_bg": (255, 246, 250, 240),
        "pill_outline": (244, 114, 182, 220),
        "win_border": (244, 114, 182, 200),
        "motif": "pink_bow",
    },
    {
        "id": "pb_lavender_moonlight",
        "title": "MOONLIGHT",
        "c_top": (224, 214, 255),
        "c_bot": (196, 181, 253),
        "text_col": (76, 29, 149, 255),
        "pill_bg": (245, 243, 255, 230),
        "pill_outline": (139, 92, 246, 210),
        "win_border": (255, 255, 255, 210),
        "motif": "moon",
    },
    {
        "id": "pb_sweet_day_pastel",
        "title": "SWEET DAY",
        "c_top": (254, 243, 212),
        "c_bot": (253, 224, 230),
        "text_col": (180, 35, 75, 255),
        "pill_bg": (255, 251, 240, 240),
        "pill_outline": (244, 63, 94, 180),
        "win_border": (255, 255, 255, 230),
        "motif": "sweet",
    },
    {
        "id": "pb_sunny_mood",
        "title": "SUNNY MOOD",
        "c_top": (186, 230, 253),
        "c_bot": (125, 211, 252),
        "text_col": (12, 74, 110, 255),
        "pill_bg": (240, 249, 255, 240),
        "pill_outline": (56, 189, 248, 220),
        "win_border": (255, 255, 255, 230),
        "motif": "sunny",
    },
    {
        "id": "pb_photoism_noir",
        "title": "PHOTOISM • NOIR",
        "c_top": (18, 18, 22),
        "c_bot": (10, 10, 13),
        "text_col": (245, 245, 248, 255),
        "win_border": (255, 255, 255, 110),
        "motif": "noir",
    },
    {
        "id": "pb_digicam_y2k_2000s",
        "title": "Y2K • 2000S",
        "c_top": (226, 232, 240),
        "c_bot": (148, 163, 184),
        "text_col": (15, 23, 42, 255),
        "pill_bg": (248, 250, 252, 230),
        "pill_outline": (56, 189, 248, 220),
        "win_border": (255, 255, 255, 220),
        "motif": "y2k",
    },
    {
        "id": "pb_glossy_chinese_red",
        "title": "FORTUNE • 4CUT",
        "c_top": (153, 27, 27),
        "c_bot": (107, 15, 26),
        "text_col": (254, 240, 138, 255),
        "win_border": (250, 204, 21, 210),
        "motif": "red_gold",
    },
    {
        "id": "pb_matcha_cream_4cut",
        "title": "MATCHA • 4CUT",
        "c_top": (220, 245, 214),
        "c_bot": (187, 232, 182),
        "gingham": (34, 197, 94, 34),
        "text_col": (20, 83, 45, 255),
        "pill_bg": (240, 253, 244, 240),
        "pill_outline": (34, 197, 94, 200),
        "win_border": (255, 255, 255, 230),
        "motif": "matcha",
    },
]


def main():
    os.makedirs(FRAMES_DIR, exist_ok=True)
    os.makedirs(BINS_DIR, exist_ok=True)
    with open(MANIFEST_PATH, "r", encoding="utf-8") as mf:
        manifest = json.load(mf)
    for spec in SPECS:
        fid, bin_sz = build_frame(spec)
        manifest[fid] = {"is4Cut": True, "windows": WINDOWS_1X}
        print(f"Built {fid:28s} -> 4-CUT bin={bin_sz}B")
    with open(MANIFEST_PATH, "w", encoding="utf-8") as mf:
        json.dump(manifest, mf, separators=(",", ":"))
    print("Updated manifest total:", len(manifest))


if __name__ == "__main__":
    main()
