package ng.olad.phone;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.RippleDrawable;
import android.content.res.ColorStateList;
import android.view.View;

/** The small drawn buttons of the pill and the bar. The part that takes the tap is as large as the view, the sign in it stays small. */
final class Icon extends View {
  static final int CLOSE = 0, COPY = 1, SEND = 2, STOP = 3, MIC = 4, BACK = 5; int ink = Bar.TEXT;
  private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); private final Path path = new Path(); private final float dp; private int kind;
  Icon(Context c, int kind, String says) {
    super(c); dp = c.getResources().getDisplayMetrics().density; set(kind, says); setDefaultFocusHighlightEnabled(false);
    RippleDrawable r = new RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), null, new ColorDrawable(Color.WHITE)); r.setRadius(Math.round(20 * dp)); setBackground(r);
  }
  void set(int k, String says) { kind = k; setContentDescription(says); invalidate(); }
  private void line(int color, float w) { p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeJoin(Paint.Join.ROUND); p.setStrokeWidth(w); p.setColor(color); }
  private void fill(int color) { p.setStyle(Paint.Style.FILL); p.setColor(color); }
  @Override protected void onDraw(Canvas c) {
    c.save(); c.translate(getWidth() / 2f, getHeight() / 2f); c.scale(dp, dp);
    switch (kind) {
      case BACK: line(ink, 2); c.drawLine(-7, 0, 7, 0, p); path.reset(); path.moveTo(-1.5f, -5.5f); path.lineTo(-7, 0); path.lineTo(-1.5f, 5.5f); c.drawPath(path, p); break;
      case CLOSE: line(Bar.SOFT, 1.8f); c.drawLine(-5, -5, 5, 5, p); c.drawLine(-5, 5, 5, -5, p); break;
      case COPY: line(Bar.SOFT, 1.7f); c.drawRoundRect(-3, -3, 7, 7, 2.6f, 2.6f, p); path.reset(); path.moveTo(-6, 3); path.lineTo(-6, -4); path.quadTo(-6, -6.5f, -3.5f, -6.5f); path.lineTo(3.5f, -6.5f); c.drawPath(path, p); break;
      case SEND: fill(Bar.TEXT); c.drawCircle(0, 0, 18, p); line(0xFF0D0D0F, 2.2f); c.drawLine(0, 6.5f, 0, -6, p); path.reset(); path.moveTo(-5.5f, -1); path.lineTo(0, -6.5f); path.lineTo(5.5f, -1); c.drawPath(path, p); break;
      case STOP: fill(0x26FFFFFF); c.drawCircle(0, 0, 15, p); fill(Bar.TEXT); c.drawRoundRect(-5, -5, 5, 5, 2, 2, p); break;
      default: fill(Bar.TEXT); c.drawRoundRect(-3.2f, -9, 3.2f, 1.5f, 3.2f, 3.2f, p); line(Bar.TEXT, 1.7f); c.drawArc(-6, -7.5f, 6, 4.5f, 15, 150, false, p); c.drawLine(0, 4.5f, 0, 8, p);
    } c.restore();
  }
}
