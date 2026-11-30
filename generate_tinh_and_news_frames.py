# -*- coding: utf-8 -*-
"""
Generate:
  1) 6 Newspaper Photobooth frames (4 x 4-Cut + 2 x 1-Cut Front Page)
  2) All 34 Vietnamese Province/City Photobooth 4-Cut frames following the official
     2025 administrative merger (Nghị quyết 202/2025/QH15: 11 unchanged + 23 merged = 34),
     each featuring its authentic watercolor landmark Polaroid & panoramic postcard stamp.

Outputs:
  - assets/frames/<id>.png (512x512 RGBA)
  - assets/frames_bin/<id>.bin (zlib-compressed RGBA)
  - data/frames_manifest.json (merged cleanly, pruning obsolete pre-merger tinh_* ids)
"""
import json
import os
import random
import zlib
from PIL import Image, ImageDraw, ImageFont

ROOT = r"D:\Locket_Gold_Tommm"
OUT_PNG = os.path.join(ROOT, "assets", "frames")
OUT_BIN = os.path.join(ROOT, "assets", "frames_bin")
MANIFEST_PATH = os.path.join(ROOT, "data", "frames_manifest.json")

BRAIN_DIR = r"C:\Users\khoin\.gemini\antigravity\brain\d0194f46-5055-4c7d-9ec1-78a4855f4dae"
GRIDS = {
    "north1": os.path.join(BRAIN_DIR, "northern_vietnam_postcards_grid_1795926994272.jpg"),
    "north2": os.path.join(BRAIN_DIR, "vietnam_provinces_3x3_grid_1_1795926996247.jpg"),
    "central": os.path.join(BRAIN_DIR, "vietnam_central_highlands_grid_1795927004090.jpg"),
    "south": os.path.join(BRAIN_DIR, "southern_vietnam_3x3_postcards_notext_1795927032598.jpg"),
}

SIZE = 512

# Newspaper 4-cut windows
WIN_NEWS_4CUT = [
    [34, 72, 246, 250],
    [266, 72, 478, 250],
    [34, 266, 246, 444],
    [266, 266, 478, 444],
]

# Newspaper 1-cut front page hero window
WIN_NEWS_1CUT = [[34, 126, 478, 442]]

# Province 4-cut windows leaving crisp room for landmark Polaroid header (y=12..96) and panoramic ticket footer (y=432..498)
WIN_TINH_LANDMARK = [
    [30, 102, 248, 258],
    [264, 102, 482, 258],
    [30, 270, 248, 426],
    [264, 270, 482, 426],
]

OBSOLETE_PRE_MERGER_IDS = [
    "tinh_binh_duong",
    "tinh_vung_tau",
    "tinh_phu_quoc",
    "tinh_sa_pa",
    "tinh_hoi_an",
    "tinh_da_lat",
    "tinh_nam_dinh",
    "tinh_thai_binh",
]


def load_font(candidates, size):
    for path in candidates:
        full = os.path.join(r"C:\Windows\Fonts", path)
        if os.path.exists(full):
            try:
                return ImageFont.truetype(full, size)
            except Exception:
                pass
    return ImageFont.load_default()


FONT_SERIF_BOLD = ["timesbd.ttf", "cambriab.ttf"]
FONT_SERIF_ITALIC = ["timesi.ttf", "cambriai.ttf"]
FONT_SERIF = ["times.ttf", "cambria.ttf"]
FONT_SANS_BOLD = ["segoeuib.ttf", "arialbd.ttf", "tahomabd.ttf"]
FONT_SANS = ["segoeui.ttf", "arial.ttf", "tahoma.ttf"]
FONT_MONO_BOLD = ["consolab.ttf", "courbd.ttf", "segoeuib.ttf"]
FONT_MONO = ["consola.ttf", "cour.ttf", "segoeui.ttf"]


def mix_color(c1, c2, t):
    return tuple(int(round(c1[i] * (1.0 - t) + c2[i] * t)) for i in range(len(c1)))


def add_paper_grain(img, rng_seed=42, strength=4):
    rng = random.Random(rng_seed)
    px = img.load()
    w, h = img.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            d = rng.randint(-strength, strength)
            # Subtle warm paper vignette near outer edges
            dx = abs(x - w / 2.0) / (w / 2.0)
            dy = abs(y - h / 2.0) / (h / 2.0)
            edge = max(0.0, (dx * dx + dy * dy) * 0.5 - 0.35)
            v = int(edge * 10)
            px[x, y] = (
                max(0, min(255, r + d - v)),
                max(0, min(255, g + d - v)),
                max(0, min(255, b + d - int(v * 1.15))),
                a,
            )


def punch_windows(img, windows, radius=8, border_color=None, border_width=2):
    draw = ImageDraw.Draw(img)
    for x1, y1, x2, y2 in windows:
        if radius > 0:
            draw.rounded_rectangle([x1, y1, x2, y2], radius=radius, fill=(0, 0, 0, 0))
            if border_color and border_width > 0:
                draw.rounded_rectangle(
                    [x1 - border_width, y1 - border_width, x2 + border_width, y2 + border_width],
                    radius=radius + 1,
                    outline=border_color,
                    width=border_width,
                )
        else:
            draw.rectangle([x1, y1, x2, y2], fill=(0, 0, 0, 0))
            if border_color and border_width > 0:
                draw.rectangle(
                    [x1 - border_width, y1 - border_width, x2 + border_width, y2 + border_width],
                    outline=border_color,
                    width=border_width,
                )


def draw_centered_text(draw, center_x, y, text, font, fill):
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    draw.text((center_x - tw / 2 - bbox[0], y - bbox[1]), text, font=font, fill=fill)
    return th


def draw_left_text(draw, x, y, text, font, fill):
    bbox = draw.textbbox((0, 0), text, font=font)
    draw.text((x - bbox[0], y - bbox[1]), text, font=font, fill=fill)
    return bbox[2] - bbox[0]


def make_newspaper_4cut(
    paper_bg, ink, accent, title, subtitle, footer, header_dark=False, seed=10
):
    img = Image.new("RGBA", (SIZE, SIZE), paper_bg)
    add_paper_grain(img, rng_seed=seed, strength=3)
    draw = ImageDraw.Draw(img)

    soft_ink = (ink[0], ink[1], ink[2], 95)
    muted_ink = (ink[0], ink[1], ink[2], 170)
    m = 26

    if header_dark:
        draw.rectangle([m, 16, SIZE - m, 58], fill=ink)
        f_title = load_font(FONT_SERIF_BOLD, 23)
        f_sub = load_font(FONT_MONO, 9)
        draw_centered_text(draw, SIZE / 2, 20, title, f_title, paper_bg)
        draw_centered_text(draw, SIZE / 2, 45, subtitle, f_sub, (220, 220, 220, 230))
        draw.line([m, 64, SIZE - m, 64], fill=soft_ink, width=1)
    else:
        draw.line([m, 16, SIZE - m, 16], fill=ink, width=2)
        f_title = load_font(FONT_SERIF_BOLD, 25)
        f_sub = load_font(FONT_SERIF_ITALIC, 10)
        draw_centered_text(draw, SIZE / 2, 20, title, f_title, ink)
        draw.line([m, 49, SIZE - m, 49], fill=soft_ink, width=1)
        draw_centered_text(draw, SIZE / 2, 52, subtitle, f_sub, accent)
        draw.line([m, 66, SIZE - m, 66], fill=ink, width=1)

    # Hairline editorial grid & minimal frame index numbers
    draw.line([SIZE // 2, 74, SIZE // 2, 442], fill=soft_ink, width=1)
    draw.line([m, 258, SIZE - m, 258], fill=soft_ink, width=1)
    f_idx = load_font(FONT_MONO, 8)
    draw_left_text(draw, 14, 74, "01", f_idx, muted_ink)
    draw_left_text(draw, SIZE - 22, 74, "02", f_idx, muted_ink)
    draw_left_text(draw, 14, 268, "03", f_idx, muted_ink)
    draw_left_text(draw, SIZE - 22, 268, "04", f_idx, muted_ink)

    # Editorial footer: hairline rule, italic pull-quote, minimal typographic issue & barcode
    draw.line([m, 452, SIZE - m, 452], fill=ink, width=1)
    f_foot = load_font(FONT_SERIF_ITALIC, 12)
    f_micro = load_font(FONT_MONO, 8)
    draw_centered_text(draw, SIZE / 2, 459, footer, f_foot, ink)
    draw_centered_text(
        draw,
        SIZE / 2,
        478,
        "EDITION 2026  •  EDITORIAL PHOTOBOOTH ARCHIVE",
        f_micro,
        muted_ink,
    )

    draw_left_text(draw, m, 463, "VOL. 26", load_font(FONT_MONO_BOLD, 8), accent)
    draw_left_text(draw, m, 476, "NO. 01", f_micro, muted_ink)

    bx = SIZE - m - 38
    widths = [2, 1, 2, 1, 3, 1, 2, 1, 2, 2, 1, 3, 1, 2]
    cx = bx
    for idx, bw in enumerate(widths):
        if idx % 2 == 0:
            draw.rectangle([cx, 462, cx + bw, 486], fill=muted_ink)
        cx += bw + 1

    punch_windows(img, WIN_NEWS_4CUT, radius=2, border_color=soft_ink, border_width=1)
    return img


def make_newspaper_1cut(
    paper_bg, ink, accent, title, headline, footer, stamp_text="SPECIAL", seed=30
):
    img = Image.new("RGBA", (SIZE, SIZE), paper_bg)
    add_paper_grain(img, rng_seed=seed, strength=4)
    draw = ImageDraw.Draw(img)

    soft_ink = (ink[0], ink[1], ink[2], 95)
    muted_ink = (ink[0], ink[1], ink[2], 170)
    m = 28

    # Top micro editorial bar
    f_micro = load_font(FONT_MONO, 9)
    draw_left_text(draw, m, 16, "EDITION 2026  •  VIỆT NAM", f_micro, muted_ink)
    tw_tag = draw.textbbox((0, 0), stamp_text, font=load_font(FONT_MONO_BOLD, 9))[2]
    draw_left_text(draw, SIZE - m - tw_tag, 16, stamp_text, load_font(FONT_MONO_BOLD, 9), accent)
    draw.line([m, 30, SIZE - m, 30], fill=ink, width=2)

    # Masthead
    f_title = load_font(FONT_SERIF_BOLD, 28)
    draw_centered_text(draw, SIZE / 2, 36, title, f_title, ink)
    draw.line([m, 71, SIZE - m, 71], fill=soft_ink, width=1)

    # Italic editorial headline
    f_head = load_font(FONT_SERIF_ITALIC, 15)
    draw_centered_text(draw, SIZE / 2, 82, headline, f_head, accent)
    draw.line([m, 108, SIZE - m, 108], fill=ink, width=1)

    # Bottom editorial caption
    draw.line([m, 452, SIZE - m, 452], fill=ink, width=1)
    f_foot = load_font(FONT_SERIF_ITALIC, 13)
    draw_centered_text(draw, SIZE / 2, 460, footer, f_foot, ink)
    draw_centered_text(
        draw,
        SIZE / 2,
        481,
        "FIG. 01   •   DAILY EDITORIAL ARCHIVE",
        load_font(FONT_MONO, 8),
        muted_ink,
    )

    punch_windows(img, WIN_NEWS_1CUT, radius=2, border_color=soft_ink, border_width=1)
    return img


def crop_grid_tile(grid_img, row, col):
    """Extract clean artwork for cell (row, col) stripping any white grid separator lines."""
    gw, gh = grid_img.size
    cw, ch = gw / 3.0, gh / 3.0
    # Step comfortably inside cell margins (around 5.5% inset from each cell edge) to guarantee zero white gutters
    pad_x = cw * 0.055
    pad_y = ch * 0.055
    x1 = int(round(col * cw + pad_x))
    y1 = int(round(row * ch + pad_y))
    x2 = int(round((col + 1) * cw - pad_x))
    y2 = int(round((row + 1) * ch - pad_y))
    tile = grid_img.crop((x1, y1, x2, y2)).convert("RGBA")
    return tile


def make_tilted_stamp(art_img, out_w, out_h, angle_deg, border_col=(255, 252, 245, 255), frame_col=(180, 160, 130, 255)):
    """Place a cropped landmark image into a crisp white postcard/Polaroid card with soft shadow & rotation."""
    aw, ah = art_img.size
    target_ratio = out_w / float(out_h)
    src_ratio = aw / float(ah)
    if src_ratio > target_ratio:
        nw = int(ah * target_ratio)
        left = (aw - nw) // 2
        cropped = art_img.crop((left, 0, left + nw, ah))
    else:
        nh = int(aw / target_ratio)
        top = (ah - nh) // 2
        cropped = art_img.crop((0, top, aw, top + nh))

    resized = cropped.resize((out_w, out_h), Image.Resampling.LANCZOS)
    pad = 4
    card_w = out_w + pad * 2
    card_h = out_h + pad * 2

    # Soft shadow layer + crisp Polaroid border
    canvas = Image.new("RGBA", (card_w + 8, card_h + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(canvas)
    d.rounded_rectangle([5, 5, card_w + 3, card_h + 3], radius=5, fill=(20, 20, 20, 55))
    d.rounded_rectangle([2, 2, card_w + 1, card_h + 1], radius=5, fill=border_col, outline=frame_col, width=1)
    canvas.paste(resized, (2 + pad, 2 + pad))
    if abs(angle_deg) > 0.1:
        canvas = canvas.rotate(angle_deg, resample=Image.Resampling.BICUBIC, expand=True)
    return canvas


def draw_postmark_stamp(img, cx, cy, plate, accent_color):
    """Draw a subtle circular archival postal cancellation stamp in the bottom-right corner."""
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    stamp_col = (accent_color[0], accent_color[1], accent_color[2], 115)
    r_outer = 24
    r_inner = 18
    d.ellipse([cx - r_outer, cy - r_outer, cx + r_outer, cy + r_outer], outline=stamp_col, width=1)
    d.ellipse([cx - r_inner, cy - r_inner, cx + r_inner, cy + r_inner], outline=stamp_col, width=1)
    f_sm = load_font(FONT_MONO_BOLD, 7)
    f_md = load_font(FONT_MONO_BOLD, 9)
    draw_centered_text(d, cx, cy - 14, "VN POST", f_sm, stamp_col)
    draw_centered_text(d, cx, cy - 4, plate.split("-")[0], f_md, stamp_col)
    draw_centered_text(d, cx, cy + 7, "2025", f_sm, stamp_col)
    # Subtle cancellation wave lines to the left of the stamp
    for dy in (-6, 0, 6):
        d.line([cx - 56, cy + dy, cx - r_outer - 4, cy + dy], fill=(accent_color[0], accent_color[1], accent_color[2], 70), width=1)
    img.alpha_composite(layer)


def make_province_landmark_4cut(
    name,
    is_city,
    plate,
    landmark_label,
    merged_note,
    art_tile,
    bg_color,
    header_color,
    accent_color,
    ink_color,
    badge_bg,
    badge_fg,
    seed=300,
):
    # Soft archival postcard paper (muted blend toward warm ivory so every province feels editorial)
    paper_base = mix_color(bg_color, (248, 245, 238, 255), 0.65)
    muted_accent = mix_color(accent_color, (72, 62, 54, 255), 0.25)
    dark_ink = (32, 28, 24, 255)
    sub_ink = (96, 88, 80, 255)
    hairline = (muted_accent[0], muted_accent[1], muted_accent[2], 90)

    img = Image.new("RGBA", (SIZE, SIZE), paper_base)
    add_paper_grain(img, rng_seed=seed, strength=3)
    draw = ImageDraw.Draw(img)

    # Single delicate hairline border & clean crosshairs
    draw.rectangle([14, 14, SIZE - 15, SIZE - 15], outline=hairline, width=1)
    draw.line([SIZE // 2, 102, SIZE // 2, 426], fill=hairline, width=1)
    draw.line([30, 264, SIZE - 31, 264], fill=hairline, width=1)

    # Clean 1px photo windows (no chunky rounded borders)
    punch_windows(img, WIN_TINH_LANDMARK, radius=4, border_color=hairline, border_width=1)

    # Single crisp landmark Polaroid (top-left only — no duplicate bottom-right image)
    stamp_top = make_tilted_stamp(
        art_tile,
        108,
        66,
        angle_deg=-2.0,
        border_col=(255, 253, 249, 255),
        frame_col=(190, 180, 168, 255),
    )
    img.alpha_composite(stamp_top, (22, 16))

    # Minimalist postal cancellation stamp (bottom-right)
    draw_postmark_stamp(img, SIZE - 52, 466, plate, muted_accent)

    draw = ImageDraw.Draw(img)
    tx = 148
    right_margin = SIZE - 28

    # Top kicker: understated tracked uppercase + plate number (no loud pill)
    f_kicker = load_font(FONT_MONO, 9)
    kicker = "CITY POSTCARD  •  VIỆT NAM" if is_city else "TRAVEL POSTCARD  •  VIỆT NAM"
    draw_left_text(draw, tx, 24, kicker, f_kicker, muted_accent)
    plate_str = f"NO. {plate}"
    pw = draw.textbbox((0, 0), plate_str, font=f_kicker)[2]
    draw_left_text(draw, right_margin - pw, 24, plate_str, f_kicker, sub_ink)
    draw.line([tx, 38, right_margin, 38], fill=hairline, width=1)

    # Editorial serif province/city title
    display_name = name.upper()
    name_size = 22 if len(display_name) <= 13 else 19
    f_city = load_font(FONT_SERIF_BOLD, name_size)
    draw_left_text(draw, tx, 44, display_name, f_city, dark_ink)

    # Concise italic serif subtitle
    f_merge = load_font(FONT_SERIF_ITALIC, 11)
    draw_left_text(draw, tx, 72, merged_note, f_merge, sub_ink)

    # Clean editorial footer (bottom-left)
    draw.line([28, 438, SIZE - 29, 438], fill=hairline, width=1)
    f_land = load_font(FONT_SERIF_ITALIC, 13)
    f_arch = load_font(FONT_MONO, 9)
    draw_left_text(draw, 30, 449, landmark_label, f_land, dark_ink)
    draw_left_text(draw, 30, 471, f"VIỆT NAM  •  {name.upper()}  •  ARCHIVE", f_arch, sub_ink)

    return img


NEWSPAPER_SPECS = [
    {
        "id": "pb_bao_thoi_su_4cut",
        "is4Cut": True,
        "windows": WIN_NEWS_4CUT,
        "fn": lambda: make_newspaper_4cut(
            paper_bg=(240, 232, 212, 255),
            ink=(28, 25, 23, 255),
            accent=(168, 38, 34, 255),
            title="THE LOCKET TIMES",
            subtitle="SỐ ĐẶC BIỆT  •  HÀ NỘI — SÀI GÒN  •  BẢN TIN 4 ẢNH",
            footer="TIN NÓNG TRONG NGÀY  •  KHOẢNH KHẮC VÀNG",
            header_dark=False,
            seed=101,
        ),
    },
    {
        "id": "pb_nhat_bao_vn_4cut",
        "is4Cut": True,
        "windows": WIN_NEWS_4CUT,
        "fn": lambda: make_newspaper_4cut(
            paper_bg=(249, 244, 230, 255),
            ink=(24, 24, 27, 255),
            accent=(190, 32, 38, 255),
            title="NHẬT BÁO HÔM NAY",
            subtitle="ĐỘC QUYỀN CUỐI TUẦN  •  PHÁT HÀNH TOÀN QUỐC",
            footer="TRANG NHẤT NHẬT BÁO  •  LOCKET VIỆT NAM",
            header_dark=False,
            seed=102,
        ),
    },
    {
        "id": "pb_breaking_news_4cut",
        "is4Cut": True,
        "windows": WIN_NEWS_4CUT,
        "fn": lambda: make_newspaper_4cut(
            paper_bg=(235, 235, 235, 255),
            ink=(18, 18, 20, 255),
            accent=(225, 45, 45, 255),
            title="BREAKING NEWS",
            subtitle="LIVE EDITION  •  4-CUT PHOTO REPORT  •  2026",
            footer="MONOCHROME PRESS  •  LOCKET DAILY ARCHIVE",
            header_dark=True,
            seed=103,
        ),
    },
    {
        "id": "pb_vogue_news_4cut",
        "is4Cut": True,
        "windows": WIN_NEWS_4CUT,
        "fn": lambda: make_newspaper_4cut(
            paper_bg=(246, 239, 224, 255),
            ink=(34, 28, 24, 255),
            accent=(125, 92, 54, 255),
            title="DAILY VOGUE",
            subtitle="EDITORIAL PHOTOBOOTH  •  SPRING / WINTER",
            footer="VINTAGE PAPER EDITION  •  COLLECTOR SERIES",
            header_dark=False,
            seed=104,
        ),
    },
    {
        "id": "pb_bao_trang_nhat_1cut",
        "is4Cut": False,
        "windows": WIN_NEWS_1CUT,
        "fn": lambda: make_newspaper_1cut(
            paper_bg=(244, 237, 220, 255),
            ink=(24, 22, 20, 255),
            accent=(178, 34, 34, 255),
            title="THE LOCKET DAILY",
            headline="TIN ĐỘC QUYỀN: KHOẢNH KHẮC GÂY BÃO MẠNG",
            footer="“Bức ảnh đẹp nhất ngày hôm nay đã chính thức lên trang nhất!”",
            stamp_text="HOT",
            seed=105,
        ),
    },
    {
        "id": "pb_nhat_bao_retro_1cut",
        "is4Cut": False,
        "windows": WIN_NEWS_1CUT,
        "fn": lambda: make_newspaper_1cut(
            paper_bg=(234, 219, 188, 255),
            ink=(42, 32, 24, 255),
            accent=(138, 62, 28, 255),
            title="TIN NÓNG CUỐI TUẦN",
            headline="PHÓNG SỰ ẢNH CỔ ĐIỂN  •  SỐ LƯU NIỆM",
            footer="Báo Giấy Cổ Điển  •  Ký ức được in lại theo phong cách 1998",
            stamp_text="1998",
            seed=106,
        ),
    },
]


# Complete official 34 provincial administrative units (NQ 202/2025/QH15):
# Format: (id, name, is_city, plate, landmark_label, merged_note, grid_key, row, col, bg, hdr, acc, ink, bbg, bfg)
PROVINCE_34_SPECS = [
    # 6 Centrally-governed Cities (Thành phố trực thuộc TW) + remaining Northern/Central/Southern units in clean regional order:
    ("tinh_ha_noi", "Hà Nội", True, "29-30", "Tháp Rùa • Hồ Gươm • Phố Cổ", "Thủ Đô Ngàn Năm Văn Hiến", "north1", 0, 0, (246, 238, 220, 255), (255, 249, 236, 255), (168, 38, 34, 255), (65, 22, 22, 255), (255, 246, 225, 255), (168, 38, 34, 255)),
    ("tinh_tphcm", "TP. Hồ Chí Minh", True, "59-61-72", "Chợ Bến Thành • Bãi Sau • Đất Thủ", "Hợp nhất: TP.HCM + Bình Dương + BR-VT", "south", 0, 0, (245, 241, 232, 255), (255, 252, 244, 255), (217, 119, 6, 255), (110, 48, 12, 255), (254, 243, 199, 255), (180, 83, 9, 255)),
    ("tinh_hai_phong", "Hải Phòng", True, "15-34", "Nhà Hát Lớn • Hoa Phượng • Côn Sơn", "Hợp nhất: Hải Phòng + Hải Dương", "north1", 0, 1, (250, 241, 235, 255), (255, 249, 245, 255), (200, 35, 44, 255), (110, 24, 30, 255), (254, 226, 226, 255), (185, 28, 28, 255)),
    ("tinh_da_nang", "Đà Nẵng", True, "43-92", "Cầu Rồng • Phố Cổ Hội An • Bà Nà", "Hợp nhất: Đà Nẵng + Quảng Nam", "central", 0, 2, (232, 244, 250, 255), (244, 250, 255, 255), (2, 132, 199, 255), (12, 74, 110, 255), (224, 242, 254, 255), (3, 105, 161, 255)),
    ("tinh_hue", "TP. Huế", True, "75", "Ngọ Môn Kinh Thành • Sông Hương", "Thành Phố Di Sản Cố Đô", "central", 0, 1, (243, 236, 249, 255), (250, 245, 255, 255), (109, 40, 217, 255), (76, 29, 149, 255), (237, 233, 254, 255), (91, 33, 182, 255)),
    ("tinh_can_tho", "Cần Thơ", True, "65-83-95", "Chợ Nổi Cái Răng • Ninh Kiều • Chùa Dơi", "Hợp nhất: Cần Thơ + Sóc Trăng + Hậu Giang", "south", 2, 0, (233, 245, 238, 255), (245, 252, 248, 255), (21, 128, 61, 255), (20, 83, 45, 255), (220, 252, 231, 255), (21, 128, 61, 255)),

    # Bắc Bộ (remaining retained + merged):
    ("tinh_quang_ninh", "Quảng Ninh", False, "14", "Vịnh Hạ Long • Kỳ Quan Thế Giới", "Tỉnh Đất Mỏ Biển Đảo Đông Bắc", "north1", 0, 2, (232, 243, 249, 255), (243, 250, 254, 255), (15, 76, 129, 255), (12, 54, 92, 255), (219, 234, 254, 255), (15, 76, 129, 255)),
    ("tinh_cao_bang", "Cao Bằng", False, "11", "Thác Bản Giốc • Pác Bó Non Nước", "Phên Dậu Đông Bắc Tổ Quốc", "north1", 1, 0, (234, 246, 242, 255), (244, 252, 249, 255), (13, 148, 136, 255), (17, 94, 89, 255), (204, 251, 241, 255), (15, 118, 110, 255)),
    ("tinh_lang_son", "Lạng Sơn", False, "12", "Ải Chi Lăng • Nàng Tô Thị • Mẫu Sơn", "Xứ Lạng Cửa Ngõ Hữu Nghị", "north1", 1, 1, (238, 245, 235, 255), (248, 252, 245, 255), (63, 98, 18, 255), (42, 66, 12, 255), (236, 252, 203, 255), (63, 98, 18, 255)),
    ("tinh_tuyen_quang", "Tuyên Quang", False, "22-23", "Cột Cờ Lũng Cú • Cao Nguyên Đá", "Hợp nhất: Tuyên Quang + Hà Giang", "north1", 1, 2, (248, 238, 243, 255), (254, 247, 250, 255), (190, 24, 93, 255), (131, 24, 67, 255), (252, 231, 243, 255), (157, 23, 77, 255)),
    ("tinh_lao_cai", "Lào Cai", False, "24-21", "Fansipan Sa Pa • Mù Cang Chải", "Hợp nhất: Lào Cai + Yên Bái", "north1", 2, 0, (236, 243, 244, 255), (246, 251, 252, 255), (45, 106, 79, 255), (27, 67, 50, 255), (216, 243, 220, 255), (45, 106, 79, 255)),
    ("tinh_thai_nguyen", "Thái Nguyên", False, "20-97", "Đồi Chè Tân Cương • Hồ Ba Bể", "Hợp nhất: Thái Nguyên + Bắc Kạn", "north1", 2, 1, (233, 246, 236, 255), (245, 252, 247, 255), (22, 101, 52, 255), (20, 83, 45, 255), (220, 252, 231, 255), (21, 128, 61, 255)),
    ("tinh_phu_tho", "Phú Thọ", False, "19-88-28", "Đền Hùng • Tam Đảo • Hồ Hòa Bình", "Hợp nhất: Phú Thọ + Vĩnh Phúc + Hòa Bình", "north1", 2, 2, (248, 241, 228, 255), (254, 249, 238, 255), (154, 52, 18, 255), (102, 34, 14, 255), (255, 237, 213, 255), (154, 52, 18, 255)),
    ("tinh_bac_ninh", "Bắc Ninh", False, "99-98", "Đình Bảng • Quan Họ • Tây Yên Tử", "Hợp nhất: Bắc Ninh + Bắc Giang", "north2", 0, 0, (247, 240, 224, 255), (253, 248, 236, 255), (146, 64, 14, 255), (92, 42, 14, 255), (254, 243, 199, 255), (120, 53, 15, 255)),
    ("tinh_hung_yen", "Hưng Yên", False, "89-17", "Phố Hiến Chùa Chuông • Biển Đồng Châu", "Hợp nhất: Hưng Yên + Thái Bình", "north2", 0, 1, (250, 244, 226, 255), (255, 250, 238, 255), (161, 98, 7, 255), (113, 63, 18, 255), (254, 249, 195, 255), (133, 77, 14, 255)),
    ("tinh_ninh_binh", "Ninh Bình", False, "35-18-90", "Tràng An Tam Cốc • Tam Chúc • Thành Nam", "Hợp nhất: Ninh Bình + Nam Định + Hà Nam", "north2", 0, 2, (238, 243, 240, 255), (248, 251, 249, 255), (30, 86, 66, 255), (20, 55, 42, 255), (209, 250, 229, 255), (6, 95, 70, 255)),
    ("tinh_lai_chau", "Lai Châu", False, "25", "Đèo Ô Quy Hồ • Biển Mây Rồng Mây", "Cung Đường Đỉnh Đèo Tây Bắc", "north2", 1, 0, (234, 242, 250, 255), (245, 250, 255, 255), (37, 99, 235, 255), (30, 58, 138, 255), (219, 234, 254, 255), (29, 78, 216, 255)),
    ("tinh_dien_bien", "Điện Biên", False, "27", "Cánh Đồng Mường Thanh • Đồi A1", "Lừng Lẫy Năm Châu Chấn Động Địa Cầu", "north2", 1, 1, (249, 243, 225, 255), (255, 250, 236, 255), (180, 83, 9, 255), (120, 53, 15, 255), (254, 243, 199, 255), (146, 64, 14, 255)),
    ("tinh_son_la", "Sơn La", False, "26", "Cao Nguyên Mộc Châu • Hoa Ban Trắng", "Sắc Xuân Hoa Ban Tây Bắc", "north2", 1, 2, (236, 246, 240, 255), (246, 252, 248, 255), (21, 128, 61, 255), (20, 83, 45, 255), (220, 252, 231, 255), (21, 128, 61, 255)),

    # Trung Bộ & Tây Nguyên:
    ("tinh_thanh_hoa", "Thanh Hóa", False, "36", "Thành Nhà Hồ • Sầm Sơn • Pù Luông", "Xứ Thanh Đậm Đà Nghĩa Tình", "north2", 2, 0, (237, 244, 236, 255), (247, 251, 246, 255), (27, 67, 50, 255), (20, 50, 38, 255), (216, 243, 220, 255), (27, 67, 50, 255)),
    ("tinh_nghe_an", "Nghệ An", False, "37", "Làng Sen Quê Bác • Đồi Chè Thanh Chương", "Xứ Nghệ Non Nước Hữu Tình", "north2", 2, 1, (248, 240, 242, 255), (255, 248, 250, 255), (190, 24, 93, 255), (131, 24, 67, 255), (252, 231, 243, 255), (157, 23, 77, 255)),
    ("tinh_ha_tinh", "Hà Tĩnh", False, "38", "Biển Thiên Cầm • Núi Hồng Sông La", "Đất Hồng Lam Nghĩa Tình", "north2", 2, 2, (234, 243, 250, 255), (245, 250, 255, 255), (3, 105, 161, 255), (12, 74, 110, 255), (224, 242, 254, 255), (3, 105, 161, 255)),
    ("tinh_quang_tri", "Quảng Trị", False, "74-73", "Động Phong Nha • Thành Cổ • Cầu Hiền Lương", "Hợp nhất: Quảng Trị + Quảng Bình", "central", 0, 0, (232, 245, 244, 255), (243, 252, 251, 255), (15, 118, 110, 255), (17, 94, 89, 255), (204, 251, 241, 255), (13, 148, 136, 255)),
    ("tinh_quang_ngai", "Quảng Ngãi", False, "76-82", "Đảo Lý Sơn Cổng Tò Vò • Nhà Rông", "Hợp nhất: Quảng Ngãi + Kon Tum", "central", 1, 0, (252, 240, 228, 255), (255, 248, 240, 255), (234, 88, 12, 255), (124, 45, 18, 255), (255, 237, 213, 255), (194, 65, 12, 255)),
    ("tinh_gia_lai", "Gia Lai", False, "81-77", "Biển Hồ T'Nưng • Eo Gió Quy Nhơn", "Hợp nhất: Gia Lai + Bình Định", "central", 1, 1, (236, 245, 239, 255), (246, 252, 248, 255), (21, 128, 61, 255), (20, 83, 45, 255), (220, 252, 231, 255), (21, 128, 61, 255)),
    ("tinh_khanh_hoa", "Khánh Hòa", False, "79-85", "Tháp Bà Ponagar • Vịnh Nha Trang • Vĩnh Hy", "Hợp nhất: Khánh Hòa + Ninh Thuận", "central", 1, 2, (232, 244, 251, 255), (244, 250, 255, 255), (2, 132, 199, 255), (12, 74, 110, 255), (224, 242, 254, 255), (3, 105, 161, 255)),
    ("tinh_dak_lak", "Đắk Lắk", False, "47-78", "Thác Dray Nur • Ghềnh Đá Đĩa Tuy Hòa", "Hợp nhất: Đắk Lắk + Phú Yên", "central", 2, 0, (242, 240, 235, 255), (250, 248, 244, 255), (120, 53, 15, 255), (69, 26, 3, 255), (254, 243, 199, 255), (146, 64, 14, 255)),
    ("tinh_lam_dong", "Lâm Đồng", False, "49-86-48", "Đà Lạt Ngàn Hoa • Đồi Cát Mũi Né • Tà Đùng", "Hợp nhất: Lâm Đồng + Bình Thuận + Đắk Nông", "central", 2, 1, (250, 237, 242, 255), (255, 246, 249, 255), (190, 24, 93, 255), (131, 24, 67, 255), (252, 231, 243, 255), (157, 23, 77, 255)),

    # Nam Bộ (merged):
    ("tinh_dong_nai", "Đồng Nai", False, "60-93", "Văn Miếu Trấn Biên • Bà Rá Thác Mơ", "Hợp nhất: Đồng Nai + Bình Phước", "south", 0, 1, (238, 245, 235, 255), (248, 252, 246, 255), (77, 124, 15, 255), (54, 83, 20, 255), (236, 252, 203, 255), (63, 98, 18, 255)),
    ("tinh_tay_ninh", "Tây Ninh", False, "70-62", "Núi Bà Đen • Làng Nổi Tân Lập", "Hợp nhất: Tây Ninh + Long An", "south", 0, 2, (236, 244, 246, 255), (246, 251, 252, 255), (14, 116, 144, 255), (22, 78, 99, 255), (207, 250, 254, 255), (14, 116, 144, 255)),
    ("tinh_dong_thap", "Đồng Tháp", False, "66-63", "Sen Hồng Tháp Mười • Cù Lao Thới Sơn", "Hợp nhất: Đồng Tháp + Tiền Giang", "south", 1, 0, (250, 238, 243, 255), (255, 247, 250, 255), (219, 39, 119, 255), (131, 24, 67, 255), (252, 231, 243, 255), (190, 24, 93, 255)),
    ("tinh_vinh_long", "Vĩnh Long", False, "64-71-84", "Lò Gạch Mang Thít • Xứ Dừa • Ao Bà Om", "Hợp nhất: Vĩnh Long + Bến Tre + Trà Vinh", "south", 1, 1, (246, 240, 230, 255), (253, 249, 242, 255), (180, 83, 9, 255), (120, 53, 15, 255), (254, 243, 199, 255), (146, 64, 14, 255)),
    ("tinh_an_giang", "An Giang", False, "67-68", "Đảo Ngọc Phú Quốc • Rừng Tràm Trà Sư", "Hợp nhất: An Giang + Kiên Giang", "south", 1, 2, (252, 240, 228, 255), (255, 248, 240, 255), (234, 88, 12, 255), (124, 45, 18, 255), (255, 237, 213, 255), (194, 65, 12, 255)),
    ("tinh_ca_mau", "Cà Mau", False, "69-94", "Đất Mũi Tổ Quốc • Điện Gió Bạc Liêu", "Hợp nhất: Cà Mau + Bạc Liêu", "south", 2, 1, (232, 243, 248, 255), (243, 250, 253, 255), (3, 105, 161, 255), (12, 74, 110, 255), (224, 242, 254, 255), (3, 105, 161, 255)),
]


def save_frame(frame_id, img, is4cut, windows, manifest):
    png_path = os.path.join(OUT_PNG, f"{frame_id}.png")
    bin_path = os.path.join(OUT_BIN, f"{frame_id}.bin")
    img.save(png_path, "PNG")
    compressed = zlib.compress(img.tobytes(), level=9)
    with open(bin_path, "wb") as f:
        f.write(compressed)
    manifest[frame_id] = {
        "is4Cut": is4cut,
        "windows": windows,
    }
    print(f"Generated {frame_id}: png={os.path.getsize(png_path)}B bin={len(compressed)}B is4Cut={is4cut}")


def main():
    assert len(PROVINCE_34_SPECS) == 34, f"Expected 34 provinces, got {len(PROVINCE_34_SPECS)}"
    os.makedirs(OUT_PNG, exist_ok=True)
    os.makedirs(OUT_BIN, exist_ok=True)

    loaded_grids = {k: Image.open(p) for k, p in GRIDS.items()}

    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    # Remove obsolete pre-merger tinh_* ids so the 34-province list stays clean
    for old_id in OBSOLETE_PRE_MERGER_IDS:
        manifest.pop(old_id, None)
        for p in (os.path.join(OUT_PNG, f"{old_id}.png"), os.path.join(OUT_BIN, f"{old_id}.bin")):
            if os.path.exists(p):
                os.remove(p)
                print(f"Removed obsolete pre-merger file: {p}")

    for spec in NEWSPAPER_SPECS:
        img = spec["fn"]()
        save_frame(spec["id"], img, spec["is4Cut"], spec["windows"], manifest)

    for idx, row_spec in enumerate(PROVINCE_34_SPECS):
        (
            fid,
            name,
            is_city,
            plate,
            landmark_label,
            merged_note,
            grid_key,
            row,
            col,
            bg,
            hdr,
            acc,
            ink,
            bbg,
            bfg,
        ) = row_spec
        art_tile = crop_grid_tile(loaded_grids[grid_key], row, col)
        img = make_province_landmark_4cut(
            name=name,
            is_city=is_city,
            plate=plate,
            landmark_label=landmark_label,
            merged_note=merged_note,
            art_tile=art_tile,
            bg_color=bg,
            header_color=hdr,
            accent_color=acc,
            ink_color=ink,
            badge_bg=bbg,
            badge_fg=bfg,
            seed=300 + idx,
        )
        save_frame(fid, img, True, WIN_TINH_LANDMARK, manifest)

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, separators=(",", ":"), ensure_ascii=False)

    print(f"Done! 34 provinces + 6 newspapers generated. Total frames in manifest: {len(manifest)}")


if __name__ == "__main__":
    main()
