package ng.olad.phone;

import android.content.Context;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The small black pill at the top of the screen while Olad is on: the eye, a word about what goes on, and the microphone or a stop button. */
final class Pill extends LinearLayout {
  private final TextView word; private final Icon button; private final Skin skin; private int kind = -1;
  Pill(Context c, Runnable ask, Runnable off, Runnable press) {
    super(c); float dp = c.getResources().getDisplayMetrics().density; int w = Math.round(48 * dp), h = Math.round(40 * dp); setGravity(Gravity.CENTER_VERTICAL); setBackground(skin = new Skin(c, 20));
    View eye = new Eye(c); eye.setContentDescription("Olad is on. Tap to ask about this screen or to turn it off."); eye.setOnClickListener(v -> ask.run()); eye.setOnLongClickListener(v -> { v.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS); off.run(); return true; }); addView(eye, new LayoutParams(w, h));
    word = Bar.text(c, 14, Bar.TEXT, true); word.setMaxLines(1); word.setGravity(Gravity.CENTER_VERTICAL); word.setOnClickListener(v -> ask.run()); addView(word, new LayoutParams(LayoutParams.WRAP_CONTENT, h));
    button = new Icon(c, Icon.MIC, ""); button.setOnClickListener(v -> press.run()); addView(button, new LayoutParams(w, h));
  }
  /** icon: Icon.MIC, Icon.STOP, or -1 for none. */
  void set(String now, int icon, boolean thinks) {
    if (!now.contentEquals(word.getText())) word.setText(now); word.setVisibility(now.isEmpty() ? GONE : VISIBLE); word.setPadding(0, 0, icon < 0 ? Math.round(getResources().getDisplayMetrics().density * 16) : 0, 0);
    if (icon != kind) { kind = icon; button.setVisibility(icon < 0 ? GONE : VISIBLE); if (icon >= 0) button.set(icon, icon == Icon.STOP ? "Stop" : "Talk to Olad"); } skin.glow(thinks ? Long.MAX_VALUE : 0);
  }
}
