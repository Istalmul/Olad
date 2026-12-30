---
name: gif-maker
description: Making a moving picture (animated GIF) from code, such as a sticker, a reaction, a loading sign, a bouncing logo or a moving greeting for WhatsApp, Slack or a website. Not for real videos.
license: Apache-2.0
---
# Make an animated GIF

Use draw_picture with language "python". Open the file `gif.py` of this skill, put it at the top of your code, then draw the frames and save. The GIF appears in the chat.

```python
# …the text of gif.py…
def frame(t, d, img):                 # t goes from 0 to 1 over the loop
    y = move(60, 330, t, 'bounce')
    d.ellipse([190, y, 290, y + 100], fill='#ff7a2f', outline='#7a2c00', width=6)
make(frame, seconds=1.6, back=('#16205c', '#3a57e8'))
```

## Sizes

| For | Size | Length |
|---|---|---|
| Slack or chat emoji | 128 by 128 | under 3 seconds, 48 colours |
| Message or sticker | 480 by 480 | 2 to 4 seconds |
| Website banner | 800 by 400 | 3 to 5 seconds |

15 frames a second is enough. If the file is too large, first use fewer frames, then fewer colours, then a smaller size.

## Make it look good

- Thick outlines (at least 4px at 480). Thin lines flicker.
- Give flat shapes depth: a lighter spot, a shadow below that shrinks when the thing jumps, a second shape inside.
- Two or three strong colours that differ in lightness, on a calm background.
- Draw it large and simple. An emoji must be understood at the size of a fingernail.
- Words: at most three, bold, and on the screen long enough to read twice.
- No emoji characters. The font does not have them.

## Movements

- **Bounce:** `move(top, floor, t, 'bounce')`, and squash the shape a little when it lands.
- **Pulse:** size times `1 + 0.12 * math.sin(t * 2 * math.pi)`.
- **Shake:** x plus `8 * math.sin(t * 12 * math.pi)`, fading out.
- **Spin:** draw on its own see-through image, `rotate(360 * t, resample=Image.BICUBIC)`, then paste it with itself as the mask.
- **Slide in:** `move(-200, 140, min(1, t * 2), 'back')`, then hold.
- **Burst:** 20 to 40 dots, each with its own angle and speed from `random.Random(7)`, falling a little and shrinking.

Let the last frame flow into the first, so that the loop has no jump: use whole turns of `math.sin`, or end where you began.

To move a picture from the user, open `picture1.png` with Pillow, make it smaller with `thumbnail`, and paste it in each frame.
