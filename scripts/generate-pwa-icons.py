import os
from PIL import Image, ImageDraw

def create_pin_icon(size, is_maskable=False):
    # RGBA image
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    if is_maskable:
        # Full bleed background for maskable (safe zone is inner 80% circle)
        # Background: Rich modern dark gradient / slate #0f172a with subtle amber glow
        draw.rectangle([0, 0, size, size], fill=(15, 23, 42, 255))
        # Inner safe-zone circle highlight
        safe_r = int(size * 0.40)
        center = (size // 2, size // 2)
        draw.ellipse([center[0] - safe_r, center[1] - safe_r, center[0] + safe_r, center[1] + safe_r],
                     fill=(30, 41, 59, 255))
        scale = size / 512.0 * 0.72
    else:
        # Rounded squircle for standard icons
        corner_r = int(size * 0.22)
        draw.rounded_rectangle([0, 0, size, size], radius=corner_r, fill=(15, 23, 42, 255))
        scale = size / 512.0 * 0.85

    cx, cy = size // 2, int(size * 0.46)

    # Pin head radius and dimensions
    r = int(120 * scale)
    pin_tip_y = int(cy + 175 * scale)

    # Outer pin shape: circle at top + triangle tapering to bottom tip
    draw.polygon([
        (cx - int(r * 0.95), cy + int(r * 0.25)),
        (cx + int(r * 0.95), cy + int(r * 0.25)),
        (cx, pin_tip_y)
    ], fill=(245, 158, 11, 255)) # Amber #f59e0b

    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(245, 158, 11, 255))

    # Inner white circle
    inner_r = int(72 * scale)
    draw.ellipse([cx - inner_r, cy - inner_r, cx + inner_r, cy + inner_r], fill=(255, 255, 255, 255))

    # Briefcase icon inside inner circle (Slate color #0f172a)
    bw = int(70 * scale)
    bh = int(48 * scale)
    bx = cx - bw // 2
    by = cy - int(16 * scale)

    # Briefcase body
    draw.rounded_rectangle([bx, by, bx + bw, by + bh], radius=max(2, int(6 * scale)), fill=(15, 23, 42, 255))

    # Briefcase handle
    hw = int(32 * scale)
    hh = int(16 * scale)
    hx = cx - hw // 2
    hy = by - hh + int(4 * scale)
    draw.rounded_rectangle([hx, hy, hx + hw, hy + hh], radius=max(2, int(4 * scale)), outline=(15, 23, 42, 255), width=max(2, int(4 * scale)))

    # Briefcase strap line
    draw.line([bx, by + int(bh * 0.45), bx + bw, by + int(bh * 0.45)], fill=(245, 158, 11, 255), width=max(1, int(3 * scale)))

    return img

def main():
    out_dir = os.path.abspath("apps/client/public")
    os.makedirs(out_dir, exist_ok=True)

    # 1. 192x192 standard icon
    icon_192 = create_pin_icon(192, is_maskable=False)
    icon_192.save(os.path.join(out_dir, "pwa-192x192.png"))

    # 2. 512x512 standard icon
    icon_512 = create_pin_icon(512, is_maskable=False)
    icon_512.save(os.path.join(out_dir, "pwa-512x512.png"))

    # 3. 512x512 maskable icon (full-bleed background, 80% safe zone)
    maskable_512 = create_pin_icon(512, is_maskable=True)
    maskable_512.save(os.path.join(out_dir, "maskable-icon-512x512.png"))

    # 4. 180x180 apple touch icon
    apple_icon = create_pin_icon(180, is_maskable=False)
    apple_icon.save(os.path.join(out_dir, "apple-touch-icon.png"))

    print("Successfully generated PWA icons:")
    print(" - pwa-192x192.png")
    print(" - pwa-512x512.png")
    print(" - maskable-icon-512x512.png")
    print(" - apple-touch-icon.png")

if __name__ == "__main__":
    main()
