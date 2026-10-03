"""Generate the iOS App Store icon (1024x1024, opaque) and launch images from the app's dumbbell mark.

iOS masks the icon into its own rounded shape, so unlike public/icon-512.png (which draws its own
rounded tile) this one is full-bleed. Drawn at 4x and downsampled for clean edges. No alpha channel:
App Store Connect rejects icons with transparency.

    python app/scripts/generate-ios-icon.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

BACKGROUND = '#231F1C'   # the icon tile colour from icon-512.png
PLATE = '#E85D00'        # brand orange
BAR = '#86B0FF'          # accent blue
HUB = '#F2EDE8'          # ink
SIZE, SCALE = 1024, 4

LAUNCH_BACKGROUND = '#1A1614'  # page background, matches capacitor.config.ts
LAUNCH_SIZE = 2732             # Capacitor's universal splash canvas (aspect-fill on every device)


def draw_mark(size: int, background: str, k: float) -> Image.Image:
    s = size * SCALE
    img = Image.new('RGB', (s, s), background)
    d = ImageDraw.Draw(img)
    u = s / 512  # coordinates below are in icon-512.png space, scaled by k about the centre

    def box(x0, y0, x1, y1):
        c = 256
        return [(c + (x0 - c) * k) * u, (c + (y0 - c) * k) * u, (c + (x1 - c) * k) * u, (c + (y1 - c) * k) * u]

    d.rectangle(box(145, 240, 368, 272), fill=BAR)
    for x0, x1, y0, y1 in [(66, 99, 184, 329), (112, 145, 158, 355), (368, 401, 158, 355), (414, 447, 184, 329)]:
        b = box(x0, y0, x1, y1)
        d.rounded_rectangle(b, radius=(b[2] - b[0]) / 2, fill=PLATE)
    hub = box(243, 243, 270, 270)
    d.ellipse(hub, fill=HUB)
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    assets = Path(__file__).resolve().parents[1] / 'ios/App/App/Assets.xcassets'
    # k=1.0 keeps icon-512 proportions: ~13% margin for the iOS corner mask.
    icon = assets / 'AppIcon.appiconset/AppIcon-512@2x.png'
    draw_mark(SIZE, BACKGROUND, 1.0).save(icon, 'PNG')
    print(f'wrote {icon}')
    # Launch: the page background with a small centred mark, so launch blends into the app.
    launch = draw_mark(LAUNCH_SIZE, LAUNCH_BACKGROUND, 0.22)
    for name in ('splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'):
        launch.save(assets / 'Splash.imageset' / name, 'PNG')
    print('wrote 3 launch images')

if __name__ == '__main__':
    main()
