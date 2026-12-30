package ng.olad.phone;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;

/** The microphone beside the eye. It is filled while Olad takes in what the user says. */
final class Mic extends View {
  private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); private final float dp; private final boolean live;
  Mic(Context c, boolean live) { super(c); dp = c.getResources().getDisplayMetrics().density; this.live = live; }
  @Override protected void onDraw(Canvas c) {
    float x = getWidth() / 2f, y = getHeight() / 2f - dp; if (live) { p.setStyle(Paint.Style.FILL); p.setColor(0xFF17835A); c.drawCircle(x, y + dp, 16 * dp, p); }
    p.setColor(0xFFFFFFFF); p.setStyle(Paint.Style.FILL); c.drawRoundRect(x - 3.2f * dp, y - 8 * dp, x + 3.2f * dp, y + 2.5f * dp, 3.2f * dp, 3.2f * dp, p);
    p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(1.7f * dp); p.setStrokeCap(Paint.Cap.ROUND); c.drawArc(x - 6 * dp, y - 6.5f * dp, x + 6 * dp, y + 5.5f * dp, 15, 150, false, p); c.drawLine(x, y + 5.5f * dp, x, y + 9 * dp, p);
  }
}
