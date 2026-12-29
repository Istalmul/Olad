package ng.olad.phone;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.os.SystemClock;
import android.view.View;
import java.util.Random;

/** The small eye that shows while Olad is on. It looks around by itself and blinks now and then. */
final class Eye extends View {
  private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); private final Path lid = new Path(); private final Random any = new Random(); private final float dp;
  private float x, y, toX, toY; private long look, blink, last; // x and y: where it looks, from -1 to 1
  Eye(Context c) { super(c); dp = c.getResources().getDisplayMetrics().density; }

  @Override protected void onDraw(Canvas c) {
    long now = SystemClock.uptimeMillis();
    if (now > look) { double a = any.nextDouble() * 2 * Math.PI, far = any.nextInt(4) == 0 ? 0 : .5 + any.nextDouble() * .5; toX = (float) (Math.cos(a) * far); toY = (float) (Math.sin(a) * far); look = now + 500 + any.nextInt(1500); }
    if (now > blink + 180) { if (blink > 0 || last == 0) blink = now + 2000 + any.nextInt(3500); }
    float step = last == 0 ? 1 : 1 - (float) Math.exp(-(now - last) / 70.0); last = now; x += (toX - x) * step; y += (toY - y) * step;
    float open = now < blink ? 1 : Math.max(.08f, Math.abs(now - blink - 90) / 90f), w = 17 * dp, h = 15 * dp * Math.min(1, open), cx = getWidth() / 2f, cy = getHeight() / 2f;
    lid.reset(); lid.moveTo(cx - w, cy); lid.quadTo(cx, cy - h * 1.35f, cx + w, cy); lid.quadTo(cx, cy + h * 1.35f, cx - w, cy); lid.close();
    p.setStyle(Paint.Style.FILL); p.setColor(0xFFFFFFFF); c.drawPath(lid, p);
    c.save(); c.clipPath(lid); float ix = cx + x * 6.5f * dp, iy = cy + y * 2.5f * dp;
    p.setColor(0xFF1F6BFF); c.drawCircle(ix, iy, 7 * dp, p); p.setColor(0xFF0B1430); c.drawCircle(ix + x * dp, iy + y * dp * .6f, 3.2f * dp, p); p.setColor(0xFFFFFFFF); c.drawCircle(ix - 2 * dp, iy - 2.4f * dp, 1.4f * dp, p); c.restore();
    p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(1.6f * dp); p.setColor(0xFF12307A); c.drawPath(lid, p);
    boolean busy = Math.abs(toX - x) + Math.abs(toY - y) > .02f || now >= blink; if (busy) postInvalidateOnAnimation(); else postInvalidateDelayed(Math.max(16, Math.min(look, blink) - now + 1)); // draws only when it moves, to save the battery
  }
}
