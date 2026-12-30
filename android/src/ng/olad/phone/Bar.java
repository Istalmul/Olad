package ng.olad.phone;

import android.animation.ValueAnimator;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Outline;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.os.SystemClock;
import android.text.Editable;
import android.text.InputFilter;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewOutlineProvider;
import android.view.animation.PathInterpolator;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;

/**
 * The bar that opens from the eye over any app. The user asks in it about what is on the screen, and reads there what Olad answers, also to spoken words.
 * The look of Olad's other cards comes from here too.
 */
final class Bar extends FrameLayout {
  static final int TEXT = 0xFFF6F6F6, SOFT = 0xFFABABAF, PALE = 0xFFCDCDD0, GO = 0xFFECEDEA, DARK = 0xFF0D0D0F, CALM = 0xFF2C2C2F, CHIP = 0xFF232325, LEAVE = 0xFF343437; private static Typeface plain, medium, title;
  private final float dp; private final Skin skin; private final LinearLayout in, top, write, end; private final HorizontalScrollView chips; private final View eye; private final Wave wave; private final TextView said, body, foot, reads; private final EditText field; private final Icon copy, go, mic; private final ScrollView scroll;
  private final Runnable close; private Runnable touched; private Consumer<Boolean> focus; private BooleanSupplier keys; private float open = 1; private boolean wants, small, talks, fresh; private Object back;

  Bar(Context c, Runnable close) {
    super(c); this.close = close; dp = c.getResources().getDisplayMetrics().density; setBackground(skin = new Skin(c, 28)); setClipToOutline(true);
    setOutlineProvider(new ViewOutlineProvider() { private final RectF r = new RectF(); @Override public void getOutline(View v, Outline o) { float k = Skin.place(r, v.getWidth(), v.getHeight(), open, dp, 28 * dp); o.setRoundRect(Math.round(r.left), 0, Math.round(r.right), Math.round(r.bottom), k); } });
    in = new LinearLayout(c); in.setOrientation(LinearLayout.VERTICAL); addView(in, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT));
    top = row(c); top.setPadding(px(10), px(6), px(4), 0); FrameLayout sign = new FrameLayout(c); eye = new Eye(c); eye.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); sign.addView(eye, new LayoutParams(px(44), px(44))); wave = new Wave(c); sign.addView(wave, new LayoutParams(px(22), px(22), Gravity.CENTER)); top.addView(sign, new LinearLayout.LayoutParams(px(44), px(44)));
    said = text(c, 15, SOFT, false); said.setMaxLines(2); said.setEllipsize(android.text.TextUtils.TruncateAt.END); said.setPadding(px(8), 0, px(4), 0); top.addView(said, new LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1));
    copy = new Icon(c, Icon.COPY, "Copy the answer"); top.addView(copy, new LinearLayout.LayoutParams(px(48), px(48))); Icon x = new Icon(c, Icon.CLOSE, "Close"); x.setOnClickListener(v -> close.run()); top.addView(x, new LinearLayout.LayoutParams(px(48), px(48))); in.addView(top);
    body = text(c, 18, TEXT, false); body.setLineSpacing(0, 1.3f); int high = c.getResources().getDisplayMetrics().heightPixels;
    scroll = new ScrollView(c) { @Override protected void onMeasure(int w, int h) { super.onMeasure(w, MeasureSpec.makeMeasureSpec(Math.round(high * (small ? .22f : .44f)), MeasureSpec.AT_MOST)); } };
    scroll.setVerticalFadingEdgeEnabled(true); scroll.setFadingEdgeLength(px(28)); scroll.setVerticalScrollBarEnabled(false); scroll.addView(body); in.addView(scroll, at(20, 4, 20, 0));
    foot = text(c, 16, 0xFF0D0D0F, true); foot.setPadding(px(20), px(12), px(20), px(13)); foot.setBackground(press(TEXT, 24, 0x33000000)); in.addView(foot, at(20, 14, 20, 0)); ((LinearLayout.LayoutParams) foot.getLayoutParams()).width = LayoutParams.WRAP_CONTENT;

    // Where the user writes. The eye stands in this row while there is no answer yet.
    write = row(c); field = new EditText(c); field.setBackground(null); field.setTextColor(TEXT); field.setHintTextColor(SOFT); field.setTextSize(18); field.setTypeface(face(c, false)); field.setPadding(px(8), px(12), px(4), px(12)); field.setFilters(new InputFilter[] { new InputFilter.LengthFilter(1500) });
    field.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES | InputType.TYPE_TEXT_FLAG_AUTO_CORRECT); field.setImeOptions(EditorInfo.IME_ACTION_SEND | EditorInfo.IME_FLAG_NO_EXTRACT_UI); field.setHorizontallyScrolling(false); field.setMaxLines(4); if (Build.VERSION.SDK_INT >= 29) { GradientDrawable k = Hands.round(TEXT, px(1)); k.setSize(px(2), 0); field.setTextCursorDrawable(k); } field.setHighlightColor(0x55FFFFFF);
    write.addView(new Eye(c), new LinearLayout.LayoutParams(px(48), px(44))); write.addView(field, new LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1)); mic = new Icon(c, Icon.MIC, "Talk to Olad"); write.addView(mic, new LinearLayout.LayoutParams(px(48), px(48))); go = new Icon(c, Icon.SEND, "Ask"); write.addView(go, new LinearLayout.LayoutParams(px(48), px(48))); in.addView(write);
    chips = new HorizontalScrollView(c); chips.setHorizontalScrollBarEnabled(false); chips.setHorizontalFadingEdgeEnabled(true); chips.setFadingEdgeLength(px(24)); chips.setPadding(0, px(2), 0, 0); in.addView(chips);
    end = row(c); end.setPadding(px(20), px(6), px(6), px(6)); reads = text(c, 14, SOFT, false); reads.setMaxLines(2); end.addView(reads, new LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1)); in.addView(end);
    write.setVisibility(GONE); chips.setVisibility(GONE); end.setVisibility(GONE);
  }

  /* ---- Asking ---- */
  /** Lets the user write in the bar. ask: gets the words. talk: null when voice is off. focus: gives the bar the keyboard, or takes it back. keys: whether a keyboard shows. */
  void writes(Consumer<String> ask, Runnable talk, Consumer<Boolean> focus, BooleanSupplier keys) {
    this.focus = focus; this.keys = keys; talks = talk != null; if (talks) mic.setOnClickListener(v -> talk.run()); Runnable send = () -> { String t = Hands.str(field.getText()); if (!t.isEmpty()) { field.setText(""); ask.accept(t); } }; go.setOnClickListener(v -> send.run());
    field.setOnEditorActionListener((v, a, e) -> { if (e == null || e.getAction() == KeyEvent.ACTION_DOWN) send.run(); return true; });
    field.addTextChangedListener(new TextWatcher() { @Override public void beforeTextChanged(CharSequence s, int a, int b, int n) {} @Override public void onTextChanged(CharSequence s, int a, int b, int n) {} @Override public void afterTextChanged(Editable s) { buttons(); } });
    field.setOnTouchListener((v, e) -> { if (e.getAction() == MotionEvent.ACTION_UP && !small) type(true); return false; }); write.setVisibility(VISIBLE); buttons();
  }
  private void buttons() { boolean words = field.length() > 0; go.setVisibility(words || !talks ? VISIBLE : GONE); go.setAlpha(words ? 1 : .35f); mic.setVisibility(words || !talks ? GONE : VISIBLE); }
  /** The empty bar: a field, a few ready questions, what Olad can see, and the button that turns it off. */
  void ask(String sees, String[][] ready, Consumer<String> tap, Runnable off) {
    fresh = true; reads.setText(sees); LinearLayout l = row(getContext()); for (String[] q : ready) { TextView t = chip(q[0], CHIP, v -> tap.accept(q[1])); LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT); p.rightMargin = px(8); l.addView(t, p); } l.setPadding(px(14), 0, px(6), 0); chips.removeAllViews(); chips.addView(l);
    if (end.getChildCount() == 1) { TextView t = chip("Turn off", LEAVE, v -> off.run()); t.setContentDescription("Turn Olad off"); end.addView(t); Icon x = new Icon(getContext(), Icon.CLOSE, "Close"); x.setOnClickListener(v -> close.run()); end.addView(x, new LinearLayout.LayoutParams(px(48), px(48))); }
    layout("", "", ""); type(true);
  }
  private TextView chip(String s, int color, OnClickListener l) { TextView t = text(getContext(), 15, TEXT, true); t.setText(s); t.setGravity(Gravity.CENTER); t.setMinHeight(px(44)); t.setPadding(px(16), 0, px(16), 0); t.setBackground(press(color, 22, 0x33FFFFFF)); t.setOnClickListener(l); return t; }
  boolean writing() { return small || field.length() > 0; }
  /** The keyboard belongs to the bar, or to the app below. */
  void type(boolean yes) {
    if (focus == null || yes == small) return; small = yes; if (!yes) { getContext().getSystemService(InputMethodManager.class).hideSoftInputFromWindow(getWindowToken(), 0); field.clearFocus(); } wants = yes; focus.accept(yes); scroll.requestLayout(); if (yes) { field.requestFocus(); if (hasWindowFocus()) keyboard(); }
  }
  private void keyboard() { if (!wants) return; field.post(() -> { if (wants && field.requestFocus()) { getContext().getSystemService(InputMethodManager.class).showSoftInput(field, 0); wants = false; } }); }
  @Override public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); if (has) keyboard(); }
  @Override public boolean dispatchTouchEvent(MotionEvent e) {
    if (e.getAction() == MotionEvent.ACTION_OUTSIDE) { if (keys != null && !keys.getAsBoolean()) { if (fresh && field.length() == 0) close.run(); else type(false); } return true; } // the tap itself goes to the app below. While a keyboard shows, it may be a tap on a key
    if (touched != null && e.getAction() == MotionEvent.ACTION_DOWN) touched.run(); return super.dispatchTouchEvent(e);
  }
  @Override public boolean dispatchKeyEvent(KeyEvent e) { if (e.getKeyCode() == KeyEvent.KEYCODE_BACK) { if (e.getAction() == KeyEvent.ACTION_UP) close.run(); return true; } return super.dispatchKeyEvent(e); }
  @Override protected void onAttachedToWindow() { super.onAttachedToWindow(); if (Build.VERSION.SDK_INT >= 33) { android.window.OnBackInvokedDispatcher d = findOnBackInvokedDispatcher(); if (d != null) { android.window.OnBackInvokedCallback b = close::run; back = b; d.registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, b); } } }
  @Override protected void onDetachedFromWindow() { if (Build.VERSION.SDK_INT >= 33 && back != null) { android.window.OnBackInvokedDispatcher d = findOnBackInvokedDispatcher(); if (d != null) d.unregisterOnBackInvokedCallback((android.window.OnBackInvokedCallback) back); back = null; } super.onDetachedFromWindow(); }

  /* ---- Answers ---- */
  /** touch: runs when the user starts to read or scroll, so that the bar does not close under their finger. */
  void onTouch(Runnable r) { touched = r; }
  void onCopy(Runnable r) { copy.setOnClickListener(v -> r.run()); }
  /** heard: the user's words, or what Olad does. answer: what to read. more: what a tap does. */
  void set(int state, String heard, String answer, String more) {
    boolean other = !answer.contentEquals(body.getText()); fresh = false; pace(state); layout(heard, answer, more); if (other && !answer.isEmpty()) { scroll.scrollTo(0, 0); rise(scroll); }
  }
  private void layout(String heard, String answer, String more) {
    said.setText(heard); body.setText(answer); foot.setText(more); show(top, !fresh); show(scroll, !answer.isEmpty()); show(foot, !more.isEmpty()); show(copy, !answer.isEmpty() && copy.hasOnClickListeners()); show(write.getChildAt(0), fresh); show(chips, fresh); show(end, fresh); boolean asks = focus != null && (fresh || !answer.isEmpty()); show(write, asks);
    field.setHint(fresh ? "Ask about this screen" : "Ask something else"); write.setPadding(px(fresh ? 8 : 10), px(fresh ? 8 : 0), px(fresh ? 8 : 0), px(fresh ? 6 : 0)); write.setBackground(fresh ? null : Hands.round(CHIP, px(24))); int m = px(fresh ? 0 : 12); ((LinearLayout.LayoutParams) write.getLayoutParams()).setMargins(m, m, m, m); in.setPadding(0, 0, 0, px(asks ? 0 : answer.isEmpty() && more.isEmpty() ? 6 : 20));
  }
  private static void show(View v, boolean yes) { v.setVisibility(yes ? VISIBLE : GONE); }
  /** The words at the end of the bar are its button. */
  void onOpen(Runnable r) { foot.setOnClickListener(v -> r.run()); }
  void pace(int state) { boolean sound = state == Voice.LISTENING || state == Voice.SPEAKING; show(wave, sound); eye.setVisibility(sound ? INVISIBLE : VISIBLE); wave.set(state); skin.glow(state == Voice.THINKING ? Long.MAX_VALUE : 0); }

  /* ---- It grows out of the pill, and goes back into it ---- */
  void enter() { skin.glow(1500); move(0, 1, 320, null); }
  void leave(Runnable then) { move(open, 0, 150, then); }
  private void move(float a, float b, int ms, Runnable then) {
    ValueAnimator m = ValueAnimator.ofFloat(a, b); size(a); m.setDuration(ms); m.setInterpolator(new PathInterpolator(.16f, 1, .3f, 1)); m.addUpdateListener(v -> size((float) v.getAnimatedValue())); if (then != null) m.addListener(new android.animation.AnimatorListenerAdapter() { @Override public void onAnimationEnd(android.animation.Animator x) { then.run(); } }); m.start();
  }
  private void size(float k) { open = k; skin.open(k); in.setAlpha(Math.max(0, (k - .3f) / .7f)); invalidateOutline(); }
  private void rise(View v) { v.setAlpha(0); v.setTranslationY(10 * dp); v.animate().alpha(1).translationY(0).setDuration(280).setInterpolator(new PathInterpolator(.16f, 1, .3f, 1)).start(); }
  private int px(int n) { return Math.round(n * dp); }
  private static LinearLayout row(Context c) { LinearLayout l = new LinearLayout(c); l.setGravity(Gravity.CENTER_VERTICAL); return l; }
  private LinearLayout.LayoutParams at(int l, int t, int r, int b) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT); p.setMargins(px(l), px(t), px(r), px(b)); return p; }
  private Drawable press(int color, int corner, int ripple) { return new RippleDrawable(ColorStateList.valueOf(ripple), Hands.round(color, px(corner)), null); }

  /* ---- The look ---- */
  static Drawable skin(Context c, int corner) { return new Skin(c, corner); }
  /** Bodoni, for the titles of the app's own screen. */
  static Typeface serif(Context c) { if (title == null) try { title = c.getResources().getFont(c.getResources().getIdentifier("bodoni", "font", c.getPackageName())); } catch (RuntimeException e) { title = Typeface.SERIF; } return title; }
  /** Hanken Grotesk, as on Olad's page. Letters that it does not have come from the phone's own font. */
  static Typeface face(Context c, boolean strong) {
    if (plain == null) try { plain = c.getResources().getFont(c.getResources().getIdentifier("hanken", "font", c.getPackageName())); medium = c.getResources().getFont(c.getResources().getIdentifier("hanken_medium", "font", c.getPackageName())); } catch (RuntimeException e) { plain = Typeface.DEFAULT; medium = Typeface.create("sans-serif-medium", Typeface.NORMAL); }
    return strong ? medium : plain;
  }
  static TextView text(Context c, int size, int color, boolean strong) { TextView t = new TextView(c); t.setTextSize(size); t.setTextColor(color); t.setTypeface(face(c, strong)); return t; }

  /** Four strokes that move while Olad listens or speaks. */
  private static final class Wave extends View {
    private static final float[] REST = { .34f, .72f, 1f, .5f }; private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); private int state; private float move; private long last;
    Wave(Context c) { super(c); p.setStrokeCap(Paint.Cap.ROUND); setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); }
    void set(int s) { state = s; invalidate(); }
    @Override protected void onSizeChanged(int w, int h, int ow, int oh) { p.setStrokeWidth(w * .125f); p.setShader(new LinearGradient(0, 0, w, h, 0xFFFFFFFF, 0xFF8E8E92, Shader.TileMode.CLAMP)); }
    @Override protected void onDraw(Canvas c) {
      long now = SystemClock.uptimeMillis(); float to = state == Voice.IDLE ? 0 : 1, step = last == 0 ? 1 : Math.min(1, (now - last) / 180f); last = now; move += (to - move) * step; float w = getWidth(), h = getHeight(), t = now / 150f;
      for (int i = 0; i < 4; i++) { float live = .28f + .72f * (float) Math.abs(Math.sin(t + i * .9f) * Math.cos(t * .37f + i * 1.7f)), k = (REST[i] + (live - REST[i]) * move) * h * .4f, x = w * (.125f + .25f * i); c.drawLine(x, h / 2 - k, x, h / 2 + k, p); }
      if (state != Voice.IDLE || move > .01f) postInvalidateDelayed(33);
    }
  }
}
