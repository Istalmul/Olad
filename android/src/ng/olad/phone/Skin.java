package ng.olad.phone;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Outline;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.SweepGradient;
import android.graphics.drawable.Drawable;
import android.os.SystemClock;

/** The black glass of everything that Olad shows over other apps. A light runs along its edge while Olad thinks, and once when the bar opens. */
final class Skin extends Drawable {
  private static final int ROUND = 2400, FADE = 500; private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG), edge = new Paint(Paint.ANTI_ALIAS_FLAG), light = new Paint(Paint.ANTI_ALIAS_FLAG); private final Matrix turn = new Matrix(); private final RectF box = new RectF();
  private final float dp, corner; private float open = 1; private long until, from; private SweepGradient sweep; private final Runnable again = this::invalidateSelf;
  Skin(Context c, int corner) { dp = c.getResources().getDisplayMetrics().density; this.corner = corner * dp; edge.setStyle(Paint.Style.STROKE); edge.setStrokeWidth(Math.max(1, dp)); edge.setColor(0x2EFFFFFF); light.setStyle(Paint.Style.STROKE); light.setStrokeWidth(2 * dp); }
  /** How long the light runs. 0 ends it softly. */
  void glow(long ms) { long now = SystemClock.uptimeMillis(); if (now >= until) from = now; until = ms == 0 ? Math.min(until, now + FADE) : ms == Long.MAX_VALUE ? ms : now + ms; invalidateSelf(); }
  /** 0: as small as the pill. 1: the whole bar. */
  void open(float k) { open = k; invalidateSelf(); }
  static float place(RectF r, float w, float h, float k, float dp, float corner) { float pw = Math.min(w, 96 * dp), ph = Math.min(h, 40 * dp), side = (w - pw) / 2 * (1 - k); r.set(side, 0, w - side, ph + (h - ph) * k); return Math.min(r.height() / 2, 20 * dp + (corner - 20 * dp) * k); }
  @Override protected void onBoundsChange(android.graphics.Rect b) { fill.setShader(new LinearGradient(0, 0, 0, Math.max(b.height(), 1), 0xFF1E1E20, 0xFF0D0D0E, Shader.TileMode.CLAMP)); sweep = new SweepGradient(b.width() / 2f, b.height() / 2f, new int[] { 0, 0, 0xFF77777B, 0xFFFFFFFF, 0 }, new float[] { 0, .45f, .74f, .9f, 1 }); light.setShader(sweep); }
  @Override public void draw(Canvas c) {
    float r = place(box, getBounds().width(), getBounds().height(), open, dp, corner); c.drawRoundRect(box, r, r, fill); float in = edge.getStrokeWidth() / 2; box.inset(in, in); c.drawRoundRect(box, r - in, r - in, edge);
    long now = SystemClock.uptimeMillis(); if (now >= until || sweep == null) return; float a = Math.min(1, (now - from) / 200f) * Math.min(1, (until - now) / (float) FADE); boolean moves = ValueAnimator.areAnimatorsEnabled();
    turn.setRotate(moves ? (now - from) % ROUND * 360f / ROUND : 0, getBounds().width() / 2f, getBounds().height() / 2f); sweep.setLocalMatrix(turn); light.setAlpha(Math.round(255 * a)); box.inset(dp / 2, dp / 2); c.drawRoundRect(box, r - dp, r - dp, light); scheduleSelf(again, now + (moves ? 16 : 250));
  }
  @Override public void getOutline(Outline o) { o.setRoundRect(getBounds(), Math.min(corner, getBounds().height() / 2f)); }
  @Override public void setAlpha(int a) {} @Override public void setColorFilter(ColorFilter f) {} @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
}
