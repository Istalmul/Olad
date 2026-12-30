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
  private TextView state; private Button go, link, right; private final Button[] asks = new Button[3], helps = new Button[3]; private Button known, word; private TextView ears; private final Button[] talks = new Button[3]; private int wanted; private boolean call;
  private static final String[] TALKS = { "Off", "I talk, Olad answers in text", "We both talk" };
  private static final String[] HELPS = { "Off", "When I am writing", "Observe everything" };
  private static final String[] ASKS = { "Before each task, and before Send, Pay or Delete", "Only before paying, trading, deleting or changing settings", "Never. Just do what I ask" }; private final Handler clock = new Handler(Looper.getMainLooper());
  private final Runnable tick = new Runnable() { public void run() { show(); clock.postDelayed(this, 1000); } };

  private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
  private boolean dark() { return (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES; }
  private static android.graphics.drawable.GradientDrawable shape(int color, int r) { android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable(); g.setColor(color); g.setCornerRadius(r); return g; }
  private TextView text(String s, int size, boolean bold) {
    TextView t = new TextView(this); t.setTextColor(dark() ? (bold ? 0xFFF4F4F4 : 0xFFBDBDBD) : bold ? 0xFF0D0D0D : 0xFF4A4A4A); t.setText(s); t.setTextSize(size); t.setLineSpacing(0, 1.2f); t.setTypeface(Bar.face(this, bold)); t.setPadding(0, dp(8), 0, dp(8)); return t;
  }
  private void paint(Button b, boolean main) { b.setTextColor(main != dark() ? 0xFFFFFFFF : 0xFF0D0D0D); b.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(0x33808AC0), shape(main ? dark() ? 0xFFF4F4F4 : 0xFF0D0D0D : dark() ? 0xFF242424 : 0xFFF0F0F0, dp(18)), null)); }
  private Button button(String s, View.OnClickListener l) { Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setTextSize(17); b.setTypeface(Bar.face(this, true)); b.setMinHeight(dp(56)); b.setOnClickListener(l); b.setStateListAnimator(null); paint(b, false);
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT); p.topMargin = p.bottomMargin = dp(5); b.setLayoutParams(p); return b; }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); box.setPadding(dp(24), dp(24), dp(24), dp(24));
    box.addView(text("Olad Phone", 30, true));
    box.addView(state = text("", 17, false));
    box.addView(go = button("Turn on", v -> { if (Hands.me == null) rights(); else if (Hands.me.on()) Hands.me.off("Turned off"); else if (!Hands.me.turnOn()) Toast.makeText(this, "Connect your Olad account first.", Toast.LENGTH_LONG).show(); show(); }));
    box.addView(text("Tap the eye at the top of your screen to ask about what you see, in any app.", 16, false)); box.addView(text("1. Connect your Olad account", 19, true));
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
    box.addView(text("3. When should it ask you?", 19, true));
    for (int i = 0; i < 3; i++) { int n = i; box.addView(asks[i] = button(ASKS[i], v -> choose(n))); }
    box.addView(text("4. Help you write", 19, true));
    box.addView(text("While Olad is on, it can suggest a reply or better words for your sentence, with a button to copy them.", 16, false));
    for (int i = 0; i < 3; i++) { int n = i; box.addView(helps[i] = button(HELPS[i], v -> help(n))); }
    box.addView(known = button("What Olad learned", v -> known()));
    box.addView(text("5. Talk to Olad", 19, true));
    box.addView(text("Tell Olad what to do while you are in any app, such as “open WhatsApp” or “what is the latest message?”. Tap the microphone beside the eye, or say “Hey Olad”. You can also tap the eye and write.", 16, false));
    for (int i = 0; i < 3; i++) { int n = i; box.addView(talks[i] = button(TALKS[i], v -> talk(n))); }
    box.addView(word = button("Listen for “Hey Olad”", v -> word()));
    box.addView(ears = text("", 16, false));
    box.addView(text("What it does", 19, true));
    box.addView(text("While it is on, Olad can see the screen, tap, type and open apps for what you ask in your chats. The screen is sent to Olad and to the AI service that writes the replies.\n\nYou choose above when it asks you first.\n\nIt never reads password fields, and it does not work in bank, money and password apps that it knows. Close other private apps first.\n\nA small eye shows at the top while it is on. Tap it to ask about what is on your screen, or to turn Olad off. Holding your finger on the eye turns it off at once. It also turns off when the screen locks, and after 20 minutes without work. With “Hey Olad” it stays on until you turn it off.", 16, false));
    box.addView(button("Disconnect: make a new code", v -> { if (Hands.me != null) Hands.me.off("Disconnected"); Code.forget(this); Toast.makeText(this, "The old code no longer works.", Toast.LENGTH_LONG).show(); show(); }));
    paint(go, true); ScrollView s = new ScrollView(this); s.setBackgroundColor(dark() ? 0xFF0D0D0D : 0xFFFCFCFC); s.addView(box); s.setFitsSystemWindows(true);
    s.setOnApplyWindowInsetsListener((v, i) -> { android.graphics.Insets n = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()); v.setPadding(n.left, n.top, n.right, n.bottom); return i; });
    setContentView(s);
  }
  private void choose(int n) {
    if (n == Code.level(this)) return; if (n != Code.NEVER) { Code.level(this, n); show(); return; }
    new android.app.AlertDialog.Builder(this).setTitle("Work without asking?").setMessage("While Olad Phone is on, Olad does what you ask in your chats without asking you on the phone. It can then also send messages, buy things, delete things and change settings. It can also buy and sell in trading apps, and you can lose money if it misreads a chart or a button.\n\nThe AI can make mistakes, and a message or website on the screen can try to mislead it. Anyone who can open your Olad account can use this phone while it is on.\n\nA small eye stays at the top of the screen, with a stop button beside it while Olad works. Hold your finger on the eye to turn Olad off. Olad still stays out of the bank, money and password apps that it knows.")
      .setPositiveButton("Work without asking", (d, w) -> { Code.level(this, n); show(); }).setNegativeButton("Keep asking", null).show();
  }
  private void set(int n) { Code.help(this, n); if (Hands.me != null) Hands.me.helpChanged(); show(); }
  private void help(int n) {
    if (n == Code.help(this)) return; if (n == Code.OFF) { set(n); return; } boolean all = n == Code.EVERYTHING;
    new android.app.AlertDialog.Builder(this).setTitle(all ? "Observe everything?" : "Help while you write?").setMessage((all ? "While Olad is on, it reads the words on the screen in every app, also when you are not writing, and suggests something when it can help. The sign “Observing” stays at the top." : "When you are writing in an app, Olad reads what you write and the words on that screen, and suggests a reply or better words.")
      + "\n\nThese words are sent to Olad and to the AI service that writes the suggestions. They can include messages that other people sent you.\n\nOlad leaves out screens with a password field, the phone’s settings, and the bank, money and password apps that it knows. It can miss a private app that it does not know.\n\nWhat it learns about how you write is kept only on this phone, and goes along when it asks for a suggestion. You can see and delete it here.")
      .setPositiveButton("Turn on", (d, w) -> set(n)).setNegativeButton("Cancel", null).show();
  }
  private void talk(int n) { if (n == Code.voice(this)) return; if (n != Code.OFF && !Voice.allowed(this)) { wanted = n; call = false; mic(); return; } voice(n, Code.word(this)); }
  private void mic() { requestPermissions(android.os.Build.VERSION.SDK_INT >= 33 ? new String[] { android.Manifest.permission.RECORD_AUDIO, android.Manifest.permission.POST_NOTIFICATIONS } : new String[] { android.Manifest.permission.RECORD_AUDIO }, 5); }
  @Override public void onRequestPermissionsResult(int code, String[] all, int[] got) {
    super.onRequestPermissionsResult(code, all, got); if (code != 5) return; if (!Voice.allowed(this)) { Toast.makeText(this, "Olad needs the microphone for this. Allow it in App info, under Permissions.", Toast.LENGTH_LONG).show(); return; } voice(wanted, call || Code.word(this));
  }
  // This screen is open now, which is when Android lets the microphone start.
  private void voice(int n, boolean w) { Code.voice(this, n); Code.word(this, n != Code.OFF && w); Hands h = Hands.me; if (h != null && h.on()) { h.voice.stop(); h.voice.start(); h.redraw(); } show(); }
  private void word() {
    if (Code.word(this)) { voice(Code.voice(this), false); return; }
    new android.app.AlertDialog.Builder(this).setTitle("Listen for “Hey Olad”?").setMessage("While Olad is on, the microphone stays on, also when the screen is dark, so that you can call it from any app. Android shows a green dot or a sign for this, and a notification stays with a button to turn it off. It uses more battery.\n\nWhen someone speaks near the phone, the sentence is turned into text to find “Hey Olad”. Newer phones do that by themselves or with their own speech service, such as Google’s. On other phones the recording of that sentence goes to Olad and its speech service. What does not start with “Hey Olad” is not kept.\n\nOlad does not turn off by itself then, also not when the screen locks. While the phone is locked, it only wakes the screen. You unlock it yourself, and Olad never asks for your PIN.\n\nAnyone near your unlocked phone can give it a task.")
      .setPositiveButton("Listen", (d, w) -> { int n = Code.voice(this) == Code.OFF ? Code.ALOUD : Code.voice(this); if (Voice.allowed(this)) voice(n, true); else { wanted = n; call = true; mic(); } }).setNegativeButton("Cancel", null).show();
  }
  private void known() {
    java.util.List<String> l = Code.learned(this); android.app.AlertDialog.Builder b = new android.app.AlertDialog.Builder(this).setTitle(l.isEmpty() ? "Nothing learned yet" : "Tap one to delete it").setPositiveButton("Close", null);
    if (!l.isEmpty()) b.setItems(l.toArray(new String[0]), (d, i) -> { l.remove(i); Code.learned(this, l); show(); known(); }).setNegativeButton("Delete all", (d, w) -> { Code.learned(this, new java.util.ArrayList<>()); show(); }); b.show();
  }
  private void rights() {
    Toast.makeText(this, "Choose Olad Phone and turn it on.", Toast.LENGTH_LONG).show(); startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
  }
  private static void put(TextView t, String s) { if (!s.contentEquals(t.getText())) t.setText(s); } // only when it changes, or screen readers never come to rest
  private void show() {
    boolean ready = Hands.me != null, linked = Code.kept(this), on = ready && Hands.me.on();
    put(state, on ? "On. " + Hands.me.note() : !linked ? "Off. Connect your Olad account first." : !ready ? "Off. Give the right in step 2." : "Off. Olad can’t see or do anything on this phone.");
    for (int i = 0; i < 3; i++) { boolean me = i == Code.level(this); if (!Boolean.valueOf(me).equals(asks[i].getTag())) { asks[i].setTag(me); asks[i].setSelected(me); paint(asks[i], me); asks[i].setText((me ? "✓  " : "") + ASKS[i]); } }
    for (int i = 0; i < 3; i++) { boolean me = i == Code.help(this); if (!Boolean.valueOf(me).equals(helps[i].getTag())) { helps[i].setTag(me); helps[i].setSelected(me); paint(helps[i], me); helps[i].setText((me ? "✓  " : "") + HELPS[i]); } }
    for (int i = 0; i < 3; i++) { boolean me = i == Code.voice(this); if (!Boolean.valueOf(me).equals(talks[i].getTag())) { talks[i].setTag(me); talks[i].setSelected(me); paint(talks[i], me); talks[i].setText((me ? "✓  " : "") + TALKS[i]); } }
    { boolean me = Code.word(this); if (!Boolean.valueOf(me).equals(word.getTag())) { word.setTag(me); word.setSelected(me); paint(word, me); word.setText((me ? "✓  " : "") + "Listen for “Hey Olad”"); } }
    put(ears, Code.voice(this) == Code.OFF ? "" : Voice.report(Hands.me)); ears.setVisibility(Code.voice(this) == Code.OFF ? View.GONE : View.VISIBLE);
    int many = Code.learned(this).size(); put(known, many == 0 ? "What Olad learned" : "What Olad learned (" + many + ")");
    put(go, on ? "Turn off" : "Turn on"); go.setEnabled(on || (ready && linked)); go.setAlpha(go.isEnabled() ? 1 : .45f); put(link, linked ? "Connect again" : "Connect"); put(right, ready ? "Right given. Open Accessibility" : "Open Accessibility");
  }
  @Override protected void onResume() { super.onResume(); Voice.watched = true; Hands h = Hands.me; if (h != null && h.on() && Code.word(this) && Voice.allowed(this) && Ear.me == null) h.voice.start(); /* Android ended it, and only lets it start again while this screen is open */ tick.run(); }
  @Override protected void onPause() { super.onPause(); Voice.watched = false; Voice.last = ""; clock.removeCallbacks(tick); }
}
