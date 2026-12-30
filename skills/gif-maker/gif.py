# Helpers for animated GIFs. Needs only Pillow.
import math, random
from PIL import Image, ImageDraw, ImageFont

def ease(t, how='inout'):
    t = max(0.0, min(1.0, t))
    if how == 'in': return t * t
    if how == 'out': return 1 - (1 - t) ** 2
    if how == 'inout': return 2 * t * t if t < .5 else 1 - (2 - 2 * t) ** 2 / 2
    if how == 'back': return 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2
    if how == 'elastic': return t if t in (0, 1) else 2 ** (-10 * t) * math.sin((t * 10 - .75) * 2 * math.pi / 3) + 1
    if how == 'bounce':
        for a, b, c in ((1 / 2.75, 0, 0), (2 / 2.75, 1.5, .75), (2.5 / 2.75, 2.25, .9375), (9, 2.625, .984375)):
            if t < a: t -= b / 2.75; return 7.5625 * t * t + c
    return t

def move(a, b, t, how='inout'):
    return a + (b - a) * ease(t, how)

def backdrop(w, h, back):
    if isinstance(back, str): return Image.new('RGB', (w, h), back)
    strip = Image.new('RGB', (1, 2)); strip.putpixel((0, 0), Image.new('RGB', (1, 1), back[0]).getpixel((0, 0))); strip.putpixel((0, 1), Image.new('RGB', (1, 1), back[1]).getpixel((0, 0)))
    top, low = strip.getpixel((0, 0)), strip.getpixel((0, 1)); out = Image.new('RGB', (w, h)); d = ImageDraw.Draw(out)
    for y in range(h): d.line([(0, y), (w, y)], fill=tuple(round(p + (q - p) * y / max(1, h - 1)) for p, q in zip(top, low)))
    return out

def words(d, text, x, y, size, fill='white', outline=None):
    d.text((x, y), text, font=ImageFont.load_default(size), fill=fill, anchor='mm', stroke_width=max(1, size // 14) if outline else 0, stroke_fill=outline)

def make(frame, w=480, h=480, seconds=2, fps=15, back='white', colours=96, name='picture.gif'):
    n = max(2, round(seconds * fps)); base = backdrop(w, h, back); shots = []
    for i in range(n):
        img = base.copy(); frame(i / n, ImageDraw.Draw(img), img); shots.append(img)
    look = Image.new('RGB', (w, h * min(n, 6)))   # one palette for all frames, so that colours do not flicker
    for i in range(min(n, 6)): look.paste(shots[i * n // min(n, 6)], (0, i * h))
    palette = look.quantize(colours); shots = [s.quantize(palette=palette, dither=Image.Dither.NONE) for s in shots]
    shots[0].save(name, save_all=True, append_images=shots[1:], duration=round(1000 / fps / 10) * 10, loop=0, optimize=True)
