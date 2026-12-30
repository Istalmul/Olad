package ng.olad.phone;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.animation.PathInterpolator;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** The bar over other apps in which the user reads what Olad answers, asked by voice or in a chat. The look of Olad's other cards comes from here too. */
final class Bar extends LinearLayout {
  static final int TEXT = 0xFFF6F4EE, SOFT = 0xFFA9ADBB, BLUE = 0xFFA5B6FF; private static Typeface plain, medium;
  private final float dp; private final Wave wave; private final TextView said, body, foot; private final ScrollView scroll; private Runnable touched;

  Bar(Context c, Runnable close) {
    super(c); dp = c.getResources().getDisplayMetrics().density; setOrientation(VERTICAL); setBackground(skin(c, 28)); setPadding(px(20), px(8), px(8), px(18));
    LinearLayout top = new LinearLayout(c); top.setGravity(Gravity.CENTER_VERTICAL); wave = new Wave(c); top.addView(wave, new LayoutParams(px(22), px(22))); said = text(c, 15, SOFT, false); said.setMaxLines(2); said.setEllipsize(android.text.TextUtils.TruncateAt.END); said.setPadding(px(12), 0, px(4), 0); top.addView(said, new LayoutParams(0, LayoutParams.WRAP_CONTENT, 1));
    View x = new Close(c); x.setContentDescription("Close"); x.setOnClickListener(v -> close.run()); top.addView(x, new LayoutParams(px(48), px(48))); addView(top);
    body = text(c, 19, TEXT, false); body.setLineSpacing(0, 1.22f); body.setLetterSpacing(-.005f); int most = Math.round(c.getResources().getDisplayMetrics().heightPixels * .42f);
    scroll = new ScrollView(c) { @Override protected void onMeasure(int w, int h) { super.onMeasure(w, MeasureSpec.makeMeasureSpec(most, MeasureSpec.AT_MOST)); } @Override public boolean dispatchTouchEvent(MotionEvent e) { if (touched != null && e.getAction() == MotionEvent.ACTION_DOWN) touched.run(); return super.dispatchTouchEvent(e); } };
    scroll.setVerticalFadingEdgeEnabled(true); scroll.setFadingEdgeLength(px(28)); scroll.setVerticalScrollBarEnabled(false); scroll.addView(body); LayoutParams b = new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT); b.topMargin = px(4); b.rightMargin = px(12); addView(scroll, b);
    foot = text(c, 15, BLUE, true); LayoutParams f = new LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT); f.topMargin = px(12); addView(foot, f);
  }
  /** touch: runs when the user starts to read or scroll, so that the bar does not close under their finger. */
  void onTouch(Runnable r) { touched = r; }
  /** heard: the user's words, or what Olad does. answer: what to read. more: what a tap does. */
  void set(int state, String heard, String answer, String more) {
    boolean fresh = !answer.contentEquals(body.getText()); wave.set(state); said.setText(heard); body.setText(answer); foot.setText(more); scroll.setVisibility(answer.isEmpty() ? GONE : VISIBLE); foot.setVisibility(more.isEmpty() ? GONE : VISIBLE); setPadding(px(20), px(8), px(8), px(answer.isEmpty() && more.isEmpty() ? 8 : 18)); setContentDescription(null);
    if (fresh && !answer.isEmpty()) { scroll.scrollTo(0, 0); rise(scroll, 10); }
  }
  /** The words at the end of the bar are its button. */
  void onOpen(Runnable r) { foot.setPadding(px(18), px(11), px(18), px(12)); foot.setTextColor(0xFFFFFFFF); foot.setBackground(Hands.round(0xFF3E53F5, px(22))); foot.setOnClickListener(v -> r.run()); }
  void pace(int state) { wave.set(state); }
  void enter() { rise(this, -14); }
  private void rise(View v, int from) { v.setAlpha(0); v.setTranslationY(from * dp); v.animate().alpha(1).translationY(0).setDuration(280).setInterpolator(new PathInterpolator(.16f, 1, .3f, 1)).start(); }
  private int px(int n) { return Math.round(n * dp); }

  /* ---- The look ---- */
  static Drawable skin(Context c, int corner) {
    float d = c.getResources().getDisplayMetrics().density; GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[] { 0xFF1C1E29, 0xFF12131B }); g.setCornerRadius(corner * d); g.setStroke(Math.max(1, Math.round(d)), 0x26FFFFFF); return g;
  }
  /** Hanken Grotesk, as on Olad's page. Letters that it does not have come from the phone's own font. */
  static Typeface face(Context c, boolean strong) {
    if (plain == null) try { plain = c.getResources().getFont(c.getResources().getIdentifier("hanken", "font", c.getPackageName())); medium = c.getResources().getFont(c.getResources().getIdentifier("hanken_medium", "font", c.getPackageName())); } catch (RuntimeException e) { plain = Typeface.DEFAULT; medium = Typeface.create("sans-serif-medium", Typeface.NORMAL); }
    return strong ? medium : plain;
  }
  static TextView text(Context c, int size, int color, boolean strong) { TextView t = new TextView(c); t.setTextSize(size); t.setTextColor(color); t.setTypeface(face(c, strong)); return t; }

  /** Four strokes that move with what goes on: lively while Olad listens or speaks, slow while it thinks, still when it is done. */
  private static final class Wave extends View {
    private static final float[] REST = { .34f, .72f, 1f, .5f }; private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); private int state; private float move; private long last;
    Wave(Context c) { super(c); p.setStrokeCap(Paint.Cap.ROUND); setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); }
    void set(int s) { state = s; invalidate(); }
    @Override protected void onSizeChanged(int w, int h, int ow, int oh) { p.setStrokeWidth(w * .125f); p.setShader(new LinearGradient(0, 0, w, h, 0xFFDDE4FF, 0xFF6F86FF, Shader.TileMode.CLAMP)); }
    @Override protected void onDraw(Canvas c) {
      long now = SystemClock.uptimeMillis(); float to = state == Voice.IDLE ? 0 : 1, step = last == 0 ? 1 : Math.min(1, (now - last) / 180f); last = now; move += (to - move) * step; float w = getWidth(), h = getHeight(), t = now / (state == Voice.THINKING ? 420f : 150f);
      for (int i = 0; i < 4; i++) { float live = .28f + .72f * (float) Math.abs(Math.sin(t + i * .9f) * Math.cos(t * .37f + i * 1.7f)), k = (REST[i] + (live - REST[i]) * move) * h * .4f, x = w * (.125f + .25f * i); c.drawLine(x, h / 2 - k, x, h / 2 + k, p); }
      if (state != Voice.IDLE || move > .01f) postInvalidateDelayed(33);
    }
  }
  private static final class Close extends View {
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); Close(Context c) { super(c); p.setColor(SOFT); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeWidth(1.8f * c.getResources().getDisplayMetrics().density); }
    @Override protected void onDraw(Canvas c) { float x = getWidth() / 2f, y = getHeight() / 2f, k = getWidth() * .1f; c.drawLine(x - k, y - k, x + k, y + k, p); c.drawLine(x - k, y + k, x + k, y - k, p); }
  }
}
