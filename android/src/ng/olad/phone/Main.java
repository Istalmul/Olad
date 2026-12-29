package ng.olad.phone;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

/** The only screen: connect this phone to an Olad account, give the right, and turn it on or off. */
public class Main extends Activity {
  private TextView state; private Button go, link, right; private final Handler clock = new Handler(Looper.getMainLooper());
  private final Runnable tick = new Runnable() { public void run() { show(); clock.postDelayed(this, 1000); } };

  private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
  private boolean dark() { return (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES; }
  private static android.graphics.drawable.GradientDrawable shape(int color, int r) { android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable(); g.setColor(color); g.setCornerRadius(r); return g; }
  private TextView text(String s, int size, boolean bold) {
    TextView t = new TextView(this); t.setTextColor(dark() ? (bold ? 0xFFF3F4FB : 0xFFC6CAE0) : bold ? 0xFF12152B : 0xFF454B68); t.setText(s); t.setTextSize(size); t.setLineSpacing(0, 1.2f); if (bold) t.setTypeface(null, android.graphics.Typeface.BOLD); t.setPadding(0, dp(8), 0, dp(8)); return t;
  }
  private void paint(Button b, boolean main) { b.setTextColor(main ? 0xFFFFFFFF : dark() ? 0xFFDDE1FF : 0xFF2A3FE0); b.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(0x33808AC0), shape(main ? 0xFF2A3FE0 : dark() ? 0xFF262B45 : 0xFFECEEFC, dp(16)), null)); }
  private Button button(String s, View.OnClickListener l) { Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setTextSize(17); b.setMinHeight(dp(56)); b.setOnClickListener(l); b.setStateListAnimator(null); paint(b, false);
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT); p.topMargin = p.bottomMargin = dp(5); b.setLayoutParams(p); return b; }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); box.setPadding(dp(24), dp(24), dp(24), dp(24));
    box.addView(text("Olad Phone", 30, true));
    box.addView(state = text("", 17, false));
    box.addView(go = button("Turn on", v -> { if (Hands.me == null) rights(); else if (Hands.me.on()) Hands.me.off("Turned off"); else if (!Hands.me.turnOn()) Toast.makeText(this, "Connect your Olad account first.", Toast.LENGTH_LONG).show(); show(); }));
    box.addView(text("1. Connect your Olad account", 19, true));
    box.addView(text("This opens Olad, where you confirm that this phone is yours.", 16, false));
    box.addView(link = button("Connect", v -> { Code.keep(this); try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Site.URL + "/#phone=" + Code.of(this)))); } catch (android.content.ActivityNotFoundException e) { Toast.makeText(this, "This phone has no browser. Copy the code instead.", Toast.LENGTH_LONG).show(); } }));
    box.addView(button("Copy the code for another device", v -> {
      Code.keep(this); ClipData c = ClipData.newPlainText("Olad code", Code.of(this)); PersistableBundle x = new PersistableBundle(); x.putBoolean("android.content.extra.IS_SENSITIVE", true); c.getDescription().setExtras(x);
      getSystemService(ClipboardManager.class).setPrimaryClip(c); Toast.makeText(this, "Copied. In Olad: Settings, Connections, Android phone.", Toast.LENGTH_LONG).show(); }));
    box.addView(text("Whoever has the code can ask to use this phone while it is on. Don’t share it.", 14, false));
    box.addView(text("2. Give the right", 19, true));
    box.addView(text("Android calls it Accessibility. Choose Olad Phone and turn it on. If Android says “Restricted setting”, open App info below, tap the three dots, choose Allow restricted settings, and try again.", 16, false));
    box.addView(right = button("Open Accessibility", v -> rights()));
    box.addView(button("App info", v -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())))));
    box.addView(text("What it does", 19, true));
    box.addView(text("While it is on, Olad can see the screen, tap, type and open apps for what you ask in your chats. The screen is sent to Olad and to the AI service that writes the replies.\n\nYou allow each task first. It asks again before it taps things like Send, Pay or Delete.\n\nIt never reads password fields, and it does not work in bank, money and password apps that it knows. Close other private apps first.\n\nIt turns off when you tap Stop, when the screen locks, and after 20 minutes without work.", 16, false));
    box.addView(button("Disconnect: make a new code", v -> { if (Hands.me != null) Hands.me.off("Disconnected"); Code.forget(this); Toast.makeText(this, "The old code no longer works.", Toast.LENGTH_LONG).show(); show(); }));
    paint(go, true); ScrollView s = new ScrollView(this); s.setBackgroundColor(dark() ? 0xFF0F1120 : 0xFFFFFFFF); s.addView(box); s.setFitsSystemWindows(true);
    s.setOnApplyWindowInsetsListener((v, i) -> { android.graphics.Insets n = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()); v.setPadding(n.left, n.top, n.right, n.bottom); return i; });
    setContentView(s);
  }
  private void rights() {
    Toast.makeText(this, "Choose Olad Phone and turn it on.", Toast.LENGTH_LONG).show(); startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
  }
  private static void put(TextView t, String s) { if (!s.contentEquals(t.getText())) t.setText(s); } // only when it changes, or screen readers never come to rest
  private void show() {
    boolean ready = Hands.me != null, linked = Code.kept(this), on = ready && Hands.me.on();
    put(state, on ? "On. " + Hands.me.note() : !linked ? "Off. Connect your Olad account first." : !ready ? "Off. Give the right in step 2." : "Off. Olad can’t see or do anything on this phone.");
    put(go, on ? "Turn off" : "Turn on"); go.setEnabled(on || (ready && linked)); go.setAlpha(go.isEnabled() ? 1 : .45f); put(link, linked ? "Connect again" : "Connect"); put(right, ready ? "Right given. Open Accessibility" : "Open Accessibility");
  }
  @Override protected void onResume() { super.onResume(); tick.run(); }
  @Override protected void onPause() { super.onPause(); clock.removeCallbacks(tick); }
}
