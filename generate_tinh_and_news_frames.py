# -*- coding: utf-8 -*-
"""
Generate Newspaper Photobooth (Báo Giấy 4-Cut & 1-Cut) and Vietnamese Province
4-Cut Photobooth frames (Tỉnh Thành VN) matching NMS visual style, plus merge into
data/frames_manifest.json and export zlib-compressed RGBA bins in assets/frames_bin/.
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

SIZE = 512

# 4-cut windows with space for editorial masthead / province badge at top & tagline at bottom
WIN_4CUT_HEADER = [
    [34, 72, 246, 250],
    [266, 72, 478, 250],
    [34, 266, 246, 444],
    [266, 266, 478, 444],
]

# 1-cut newspaper front page hero window
WIN_NEWS_1CUT = [[34, 126, 478, 442]]


def load_font(candidates, size):
    for path in candidates:
        full = os.path.join(r"C:\Windows\Fonts", path)
        if os.path.exists(full):
            try:
                return ImageFont.truetype(full, size)
            except Exception:
                pass
    return ImageFont.load_default()


FONT_SERIF_BOLD = ["timesbd.ttf", "georgiab.ttf", "cambriab.ttf"]
FONT_SERIF = ["times.ttf", "georgia.ttf", "cambria.ttf"]
FONT_SANS_BOLD = ["segoeuib.ttf", "arialbd.ttf", "tahomabd.ttf"]
FONT_SANS = ["segoeui.ttf", "arial.ttf", "tahoma.ttf"]
FONT_MONO_BOLD = ["consolab.ttf", "courbd.ttf", "segoeuib.ttf"]


def add_paper_grain(img, rng_seed=42, strength=7):
    """Apply subtle warm organic paper texture onto opaque pixels."""
    rng = random.Random(rng_seed)
    px = img.load()
    w, h = img.size
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            d = rng.randint(-strength, strength)
            nr = max(0, min(255, r + d))
            ng = max(0, min(255, g + d))
            nb = max(0, min(255, b + d))
            for dx in range(2):
                for dy in range(2):
                    if x + dx < w and y + dy < h:
                        px[x + dx, y + dy] = (nr, ng, nb, a)


def punch_windows(img, windows, radius=10, border_color=None, border_width=2):
    """Clear transparent photo windows cleanly and optionally draw crisp inner borders."""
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


def make_newspaper_4cut(
    paper_bg,
    ink,
    accent,
    title,
    subtitle,
    footer,
    header_dark=False,
    seed=10,
):
    img = Image.new("RGBA", (SIZE, SIZE), paper_bg)
    add_paper_grain(img, rng_seed=seed, strength=6)
    draw = ImageDraw.Draw(img)

    # Outer editorial hairline frame
    draw.rectangle([10, 10, SIZE - 11, SIZE - 11], outline=ink, width=2)
    draw.rectangle([15, 15, SIZE - 16, SIZE - 16], outline=ink, width=1)

    if header_dark:
        draw.rectangle([18, 18, SIZE - 19, 64], fill=ink)
        f_title = load_font(FONT_SERIF_BOLD, 25)
        f_sub = load_font(FONT_MONO_BOLD, 10)
        draw_centered_text(draw, SIZE / 2, 22, title, f_title, paper_bg)
        draw_centered_text(draw, SIZE / 2, 49, subtitle, f_sub, accent)
    else:
        f_title = load_font(FONT_SERIF_BOLD, 27)
        f_sub = load_font(FONT_SANS_BOLD, 10)
        draw_centered_text(draw, SIZE / 2, 21, title, f_title, ink)
        draw.line([24, 49, SIZE - 25, 49], fill=ink, width=1)
        draw_centered_text(draw, SIZE / 2, 52, subtitle, f_sub, accent)
        draw.line([24, 65, SIZE - 25, 65], fill=ink, width=2)

    # Center newspaper column divider hairlines between 2x2 windows
    draw.line([SIZE // 2, 72, SIZE // 2, 444], fill=ink, width=1)
    draw.line([28, 258, SIZE - 29, 258], fill=ink, width=1)

    # Footer micro-newspaper columns & barcode motif
    draw.line([24, 452, SIZE - 25, 452], fill=ink, width=2)
    f_foot = load_font(FONT_SERIF_BOLD, 12)
    f_micro = load_font(FONT_SANS, 9)
    draw_centered_text(draw, SIZE / 2, 460, footer, f_foot, ink)
    draw_centered_text(
        draw,
        SIZE / 2,
        478,
        "PHÁT HÀNH SÁNG NAY  •  BẢN TIN ẢNH ĐỘC QUYỀN  •  GIÁ 5.000Đ",
        f_micro,
        accent,
    )

    # Corner subtle stamp mark
    draw.rounded_rectangle([24, 458, 72, 490], radius=3, outline=accent, width=1)
    f_st = load_font(FONT_MONO_BOLD, 9)
    draw_centered_text(draw, 48, 465, "VOL.26", f_st, accent)
    draw_centered_text(draw, 48, 476, "NO.01", f_st, ink)

    # Mini barcode right bottom
    bx = SIZE - 70
    widths = [2, 1, 3, 1, 2, 2, 1, 3, 1, 2, 1, 2, 3, 1, 2]
    cx = bx
    for idx, bw in enumerate(widths):
        if idx % 2 == 0:
            draw.rectangle([cx, 458, cx + bw, 488], fill=ink)
        cx += bw + 1

    punch_windows(img, WIN_4CUT_HEADER, radius=4, border_color=ink, border_width=2)
    return img


def make_newspaper_1cut(
    paper_bg,
    ink,
    accent,
    title,
    headline,
    footer,
    stamp_text="EXTRA!",
    seed=30,
):
    img = Image.new("RGBA", (SIZE, SIZE), paper_bg)
    add_paper_grain(img, rng_seed=seed, strength=7)
    draw = ImageDraw.Draw(img)

    # Classic double newspaper border
    draw.rectangle([10, 10, SIZE - 11, SIZE - 11], outline=ink, width=2)
    draw.rectangle([15, 15, SIZE - 16, SIZE - 16], outline=ink, width=1)

    f_title = load_font(FONT_SERIF_BOLD, 27)
    f_meta = load_font(FONT_MONO_BOLD, 10)
    f_head = load_font(FONT_SERIF_BOLD, 18)

    draw_centered_text(draw, (SIZE - 68) / 2, 23, title, f_title, ink)
    draw.line([24, 57, SIZE - 25, 57], fill=ink, width=2)
    draw_centered_text(
        draw,
        SIZE / 2,
        61,
        "THỨ BẢY, NĂM 2026   •   PHIÊN BẢN ĐẶC BIỆT   •   VIỆT NAM",
        f_meta,
        ink,
    )
    draw.line([24, 76, SIZE - 25, 76], fill=ink, width=1)
    draw_centered_text(draw, SIZE / 2, 84, headline, f_head, accent)
    draw.line([24, 112, SIZE - 25, 112], fill=ink, width=2)

    # Stamp seal top-right
    draw.rounded_rectangle([SIZE - 88, 22, SIZE - 24, 48], radius=4, fill=accent)
    draw_centered_text(draw, SIZE - 56, 29, stamp_text, load_font(FONT_SANS_BOLD, 12), paper_bg)

    # Footer front-page article preview lines
    draw.line([24, 450, SIZE - 25, 450], fill=ink, width=2)
    f_foot = load_font(FONT_SERIF_BOLD, 14)
    f_sub = load_font(FONT_SANS, 10)
    draw_centered_text(draw, SIZE / 2, 458, footer, f_foot, ink)
    draw_centered_text(
        draw,
        SIZE / 2,
        479,
        "Khoảnh khắc lên trang nhất toàn quốc  •  Locket Daily Editorial Archive",
        f_sub,
        ink,
    )

    punch_windows(img, WIN_NEWS_1CUT, radius=4, border_color=ink, border_width=2)
    return img


def make_province_4cut(
    name,
    plate,
    tagline,
    bg_color,
    header_color,
    accent_color,
    ink_color,
    badge_bg,
    badge_fg,
    seed=50,
):
    img = Image.new("RGBA", (SIZE, SIZE), bg_color)
    add_paper_grain(img, rng_seed=seed, strength=5)
    draw = ImageDraw.Draw(img)

    # Subtle outer heritage double border
    draw.rounded_rectangle([8, 8, SIZE - 9, SIZE - 9], radius=18, outline=accent_color, width=3)
    draw.rounded_rectangle([14, 14, SIZE - 15, SIZE - 15], radius=14, outline=header_color, width=1)

    # Decorative top banner strip
    draw.rounded_rectangle([24, 20, SIZE - 25, 62], radius=12, fill=header_color)

    # License plate pill inside left/right balance
    f_plate = load_font(FONT_MONO_BOLD, 16)
    f_city = load_font(FONT_SANS_BOLD, 22)
    f_sub = load_font(FONT_SANS_BOLD, 12)

    # Plate pill on left
    draw.rounded_rectangle([32, 26, 94, 56], radius=7, fill=badge_bg, outline=accent_color, width=2)
    draw_centered_text(draw, 63, 33, plate, f_plate, badge_fg)

    # VN pill badge on right
    draw.rounded_rectangle([SIZE - 94, 26, SIZE - 32, 56], radius=7, fill=accent_color)
    draw_centered_text(draw, SIZE - 63, 33, "VN 26", f_plate, (255, 255, 255, 255))

    # City name centered in header
    draw_centered_text(draw, SIZE / 2, 28, name.upper(), f_city, ink_color)

    # Center subtle decorative divider cross between 2x2 windows
    draw.line([SIZE // 2, 74, SIZE // 2, 442], fill=accent_color, width=1)
    draw.line([34, 258, SIZE - 35, 258], fill=accent_color, width=1)
    # Center tiny diamond emblem
    cx, cy = SIZE // 2, 258
    draw.polygon([(cx, cy - 8), (cx + 8, cy), (cx, cy + 8), (cx - 8, cy)], fill=accent_color)

    # Bottom heritage strip
    draw.rounded_rectangle([24, 454, SIZE - 25, 494], radius=10, fill=header_color, outline=accent_color, width=1)
    draw_centered_text(draw, SIZE / 2, 461, f"•  {tagline}  •", f_sub, ink_color)
    f_micro = load_font(FONT_MONO_BOLD, 9)
    draw_centered_text(draw, SIZE / 2, 479, f"TỈNH THÀNH VIỆT NAM  •  BIỂN SỐ {plate}  •  LOCKET STUDIO", f_micro, accent_color)

    punch_windows(img, WIN_4CUT_HEADER, radius=10, border_color=accent_color, border_width=2)
    return img


NEWSPAPER_SPECS = [
    {
        "id": "pb_bao_thoi_su_4cut",
        "is4Cut": True,
        "windows": WIN_4CUT_HEADER,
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
        "windows": WIN_4CUT_HEADER,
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
        "windows": WIN_4CUT_HEADER,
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
        "windows": WIN_4CUT_HEADER,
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


PROVINCE_SPECS = [
    ("tinh_ha_noi", "Hà Nội", "29", "Thủ Đô Ngàn Năm Văn Hiến", (246, 238, 220, 255), (255, 248, 234, 255), (168, 38, 34, 255), (65, 22, 22, 255), (255, 246, 225, 255), (168, 38, 34, 255)),
    ("tinh_tphcm", "TP.HCM", "59", "Sài Gòn Hoa Lệ Không Ngủ", (245, 242, 234, 255), (255, 252, 244, 255), (217, 119, 6, 255), (120, 53, 15, 255), (254, 243, 199, 255), (180, 83, 9, 255)),
    ("tinh_hai_phong", "Hải Phòng", "15", "Thành Phố Hoa Phượng Đỏ", (250, 241, 235, 255), (255, 248, 244, 255), (200, 35, 44, 255), (110, 24, 30, 255), (254, 226, 226, 255), (185, 28, 28, 255)),
    ("tinh_da_nang", "Đà Nẵng", "43", "Thành Phố Đáng Sống • Cầu Rồng", (232, 244, 250, 255), (242, 250, 255, 255), (2, 132, 199, 255), (12, 74, 110, 255), (224, 242, 254, 255), (3, 105, 161, 255)),
    ("tinh_can_tho", "Cần Thơ", "65", "Tây Đô Gạo Trắng Nước Trong", (233, 245, 238, 255), (244, 252, 247, 255), (21, 128, 61, 255), (20, 83, 45, 255), (220, 252, 231, 255), (21, 128, 61, 255)),
    ("tinh_hue", "Huế", "75", "Cố Đô Mộng Mơ Sông Hương", (243, 236, 249, 255), (250, 245, 255, 255), (109, 40, 217, 255), (76, 29, 149, 255), (237, 233, 254, 255), (91, 33, 182, 255)),
    ("tinh_vung_tau", "Vũng Tàu", "72", "Biển Xanh Cát Trắng Nắng Vàng", (234, 244, 250, 255), (245, 250, 255, 255), (3, 105, 161, 255), (15, 65, 102, 255), (224, 242, 254, 255), (3, 105, 161, 255)),
    ("tinh_phu_quoc", "Phú Quốc", "68", "Đảo Ngọc Hoàng Hôn Rực Rỡ", (252, 240, 228, 255), (255, 248, 240, 255), (234, 88, 12, 255), (124, 45, 18, 255), (255, 237, 213, 255), (194, 65, 12, 255)),
    ("tinh_sa_pa", "Sa Pa", "24", "Thành Phố Trong Sương Núi Rừng", (236, 242, 244, 255), (246, 250, 251, 255), (45, 106, 79, 255), (27, 67, 50, 255), (216, 243, 220, 255), (45, 106, 79, 255)),
    ("tinh_hoi_an", "Hội An", "92", "Phố Cổ Đèn Lồng Hoài Niệm", (252, 242, 208, 255), (255, 249, 228, 255), (180, 83, 9, 255), (120, 53, 15, 255), (254, 243, 199, 255), (146, 64, 14, 255)),
    ("tinh_da_lat", "Đà Lạt", "49", "Thành Phố Ngàn Hoa Sương Mù", (249, 236, 240, 255), (255, 246, 249, 255), (190, 24, 93, 255), (131, 24, 67, 255), (252, 231, 243, 255), (157, 23, 77, 255)),
    ("tinh_binh_duong", "Bình Dương", "61", "Đất Thủ Trẻ Trung Năng Động", (238, 240, 246, 255), (247, 248, 252, 255), (67, 56, 202, 255), (49, 46, 129, 255), (224, 231, 255, 255), (67, 56, 202, 255)),
    ("tinh_dong_nai", "Đồng Nai", "60", "Biên Hòa Xanh Mát Hiền Hòa", (238, 245, 235, 255), (248, 252, 246, 255), (77, 124, 15, 255), (54, 83, 20, 255), (236, 252, 203, 255), (63, 98, 18, 255)),
    ("tinh_bac_ninh", "Bắc Ninh", "99", "Kinh Bắc Dân Ca Quan Họ", (247, 240, 224, 255), (253, 248, 236, 255), (146, 64, 14, 255), (92, 42, 14, 255), (254, 243, 199, 255), (120, 53, 15, 255)),
    ("tinh_nam_dinh", "Nam Định", "18", "Đất Học Thành Nam Cổ Kính", (242, 239, 232, 255), (250, 248, 242, 255), (51, 65, 85, 255), (30, 41, 59, 255), (226, 232, 240, 255), (51, 65, 85, 255)),
    ("tinh_thai_binh", "Thái Bình", "17", "Quê Hương Chị Hai Năm Tấn", (250, 245, 228, 255), (255, 251, 238, 255), (161, 98, 7, 255), (113, 63, 18, 255), (254, 249, 195, 255), (133, 77, 14, 255)),
    ("tinh_thanh_hoa", "Thanh Hóa", "36", "Xứ Thanh Quê Mình Nghĩa Tình", (237, 244, 236, 255), (247, 251, 246, 255), (27, 67, 50, 255), (20, 50, 38, 255), (216, 243, 220, 255), (27, 67, 50, 255)),
    ("tinh_quang_ninh", "Quảng Ninh", "14", "Vịnh Hạ Long Kỳ Quan Thế Giới", (232, 243, 249, 255), (243, 250, 254, 255), (15, 76, 129, 255), (12, 54, 92, 255), (219, 234, 254, 255), (15, 76, 129, 255)),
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
    os.makedirs(OUT_PNG, exist_ok=True)
    os.makedirs(OUT_BIN, exist_ok=True)

    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    for spec in NEWSPAPER_SPECS:
        img = spec["fn"]()
        save_frame(spec["id"], img, spec["is4Cut"], spec["windows"], manifest)

    for idx, (fid, name, plate, tagline, bg, hdr, acc, ink, bbg, bfg) in enumerate(PROVINCE_SPECS):
        img = make_province_4cut(
            name=name,
            plate=plate,
            tagline=tagline,
            bg_color=bg,
            header_color=hdr,
            accent_color=acc,
            ink_color=ink,
            badge_bg=bbg,
            badge_fg=bfg,
            seed=200 + idx,
        )
        save_frame(fid, img, True, WIN_4CUT_HEADER, manifest)

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, separators=(",", ":"), ensure_ascii=False)

    print(f"Total frames in manifest: {len(manifest)}")


if __name__ == "__main__":
    main()
