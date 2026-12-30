package ng.olad.phone;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.LayerDrawable;
import android.graphics.drawable.RippleDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

/** "Eye and voice", the phone's part of the app: one button turns the eye on and asks for what is still missing, and below it stand the choices. */
public class Main extends Activity {
  private static final String[] TALKS = { "Off", "I talk, Olad answers in text", "We both talk" };
  private static final String[] HELPS = { "Off", "When I am writing", "Observe everything" };
  private static final String[] ASKS = { "Before each task, and before Send, Pay or Delete", "Only before paying, trading, deleting or changing settings", "Never. Just do what I ask" };
  private TextView state, go, ears; private View blocked; private Row known, word; private final Row[] asks = new Row[3], helps = new Row[3], talks = new Row[3]; private int wanted; private boolean call, tried;
  private final Handler clock = new Handler(Looper.getMainLooper()); private final Runnable tick = new Runnable() { public void run() { show(); clock.postDelayed(this, 1000); } };

  private int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }
  private boolean dark() { return (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES; }
  private int ink() { return dark() ? 0xFFF4F4F4 : 0xFF0D0D0D; }
  private int soft() { return dark() ? 0xFFA2A2A2 : 0xFF6A6A6A; }
  private int line() { return dark() ? 0xFF2C2C2C : 0xFFE6E6E6; }
  private static GradientDrawable shape(int color, int r) { GradientDrawable g = new GradientDrawable(); g.setColor(color); g.setCornerRadius(r); return g; }
  private static LinearLayout.LayoutParams wide(int top) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT); p.topMargin = top; return p; }
  private TextView text(String s, int size, int color, Typeface f) { TextView t = new TextView(this); t.setText(s); t.setTextSize(size); t.setTextColor(color); t.setTypeface(f); t.setLineSpacing(0, 1.15f); return t; }
  private TextView small(String s) { return text(s, 14, soft(), Bar.face(this, false)); }
  private TextView title(String s, int size, int color) { TextView t = text(s, size, color, Bar.serif(this)); t.setIncludeFontPadding(false); t.setLineSpacing(0, .9f); t.setAccessibilityHeading(true); return t; }

  /** One line of a card: words, and at its end a ring to choose one of a few, or a switch, or nothing. */
  private final class Row extends LinearLayout {
    static final int PLAIN = 0, ONE = 1, SWITCH = 2; private final View mark; private final int kind; private Boolean was; final TextView name;
    Row(String s, String more, int kind, Runnable tap) {
      super(Main.this); this.kind = kind; setGravity(Gravity.CENTER_VERTICAL); setMinimumHeight(dp(58)); setPadding(dp(20), dp(12), dp(18), dp(12)); setOnClickListener(v -> tap.run());
      setBackground(new RippleDrawable(ColorStateList.valueOf(0x22808080), null, new ColorDrawable(0xFFFFFFFF)));
      LinearLayout w = new LinearLayout(Main.this); w.setOrientation(VERTICAL); w.addView(name = text(s, 16, ink(), Bar.face(Main.this, true))); if (more != null) w.addView(small(more), wide(dp(2))); addView(w, new LayoutParams(0, LayoutParams.WRAP_CONTENT, 1));
      if (kind == PLAIN) { mark = null; return; } LayoutParams p = kind == ONE ? new LayoutParams(dp(22), dp(22)) : new LayoutParams(dp(48), dp(28)); p.leftMargin = dp(14); addView(mark = new View(Main.this), p); mark(false);
    }
    void mark(boolean yes) {
      if (was != null && was == yes) return; was = yes; setSelected(yes); setStateDescription(kind == ONE ? yes ? "Chosen" : "Not chosen" : yes ? "On" : "Off");
      GradientDrawable g = shape(kind == ONE ? 0 : yes ? ink() : dark() ? 0xFF3A3A3A : 0xFFD9D9D9, dp(14)); if (kind == ONE) { g.setStroke(yes ? dp(7) : dp(1.5f), yes ? ink() : dark() ? 0xFF5A5A5A : 0xFFB8B8B8); mark.setBackground(g); return; }
      LayerDrawable l = new LayerDrawable(new android.graphics.drawable.Drawable[] { g, shape(yes ? dark() ? 0xFF0D0D0D : 0xFFFFFFFF : 0xFFFFFFFF, dp(11)) }); l.setLayerSize(1, dp(22), dp(22)); l.setLayerGravity(1, Gravity.CENTER_VERTICAL | (yes ? Gravity.RIGHT : Gravity.LEFT)); l.setLayerInset(1, dp(3), 0, dp(3), 0); mark.setBackground(l);
    }
  }
  private LinearLayout card(View... all) {
    LinearLayout c = new LinearLayout(this); c.setOrientation(LinearLayout.VERTICAL); GradientDrawable g = shape(dark() ? 0xFF1A1A1A : 0xFFFFFFFF, dp(26)); g.setStroke(dp(1), line()); c.setBackground(g); c.setClipToOutline(true);
    for (int i = 0; i < all.length; i++) { if (i > 0) { View l = new View(this); l.setBackgroundColor(line()); LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(1)); p.leftMargin = dp(20); c.addView(l, p); } c.addView(all[i]); } return c;
  }
  private void part(LinearLayout box, String name, String about, View... all) { box.addView(title(name, 24, ink()), wide(dp(34))); if (about != null) box.addView(small(about), wide(dp(4))); box.addView(card(all), wide(dp(14))); }
  private TextView pill(String s, int back, int color, Runnable tap) { TextView t = text(s, 17, color, Bar.face(this, true)); t.setGravity(Gravity.CENTER); t.setMinHeight(dp(56)); t.setPadding(dp(18), 0, dp(18), 0); t.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33808080), shape(back, dp(28)), null)); t.setOnClickListener(v -> tap.run());
    t.setAccessibilityDelegate(new View.AccessibilityDelegate() { @Override public void onInitializeAccessibilityNodeInfo(View v, android.view.accessibility.AccessibilityNodeInfo i) { super.onInitializeAccessibilityNodeInfo(v, i); i.setClassName("android.widget.Button"); } }); return t; }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); box.setPadding(dp(18), dp(8), dp(18), dp(36));
    LinearLayout head = new LinearLayout(this); head.setGravity(Gravity.CENTER_VERTICAL); Icon back = new Icon(this, Icon.BACK, "Back to your chats"); back.ink = ink(); back.setOnClickListener(v -> leave()); head.addView(back, new LinearLayout.LayoutParams(dp(48), dp(48)));
    TextView name = title("Eye and voice", 26, ink()); name.setGravity(Gravity.CENTER); LinearLayout.LayoutParams mid = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1); mid.rightMargin = dp(48); head.addView(name, mid); box.addView(head);

    LinearLayout hero = new LinearLayout(this); hero.setOrientation(LinearLayout.VERTICAL); hero.setGravity(Gravity.CENTER_HORIZONTAL); hero.setPadding(dp(22), dp(30), dp(22), dp(22)); hero.setBackground(new Skin(this, 34)); hero.setClipToOutline(true); hero.setClipChildren(false);
    Eye eye = new Eye(this); eye.setScaleX(2.7f); eye.setScaleY(2.7f); LinearLayout.LayoutParams e = new LinearLayout.LayoutParams(dp(48), dp(48)); e.topMargin = e.bottomMargin = dp(28); hero.addView(eye, e);
    TextView say = title("Ask about anything on your screen", 28, 0xFFF6F6F6); say.setGravity(Gravity.CENTER); hero.addView(say, wide(0)); state = text("", 15, 0xFFABABAF, Bar.face(this, false)); state.setGravity(Gravity.CENTER); hero.addView(state, wide(dp(10)));
    hero.addView(go = pill("Turn on", 0xFFF6F6F6, 0xFF0D0D0F, this::turn), wide(dp(22))); box.addView(hero, wide(dp(14)));

    LinearLayout help = card(new Row("Is it blocked?", "If Android says “Restricted setting”, tap here. Then tap the three dots at the top, choose Allow restricted settings, come back and tap Turn on again.", Row.PLAIN, () -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())))));
    box.addView(blocked = help, wide(dp(14))); blocked.setVisibility(View.GONE);

    for (int i = 0; i < 3; i++) { int n = i; asks[i] = new Row(ASKS[i], null, Row.ONE, () -> choose(n)); helps[i] = new Row(HELPS[i], null, Row.ONE, () -> help(n)); talks[i] = new Row(TALKS[i], null, Row.ONE, () -> talk(n)); }
    part(box, "When it asks you first", "When Olad works in your other apps for you.", asks);
    part(box, "Help you write", "Olad can suggest a reply or better words for your sentence, with a button to copy them.", helps[0], helps[1], helps[2], known = new Row("What Olad learned", null, Row.PLAIN, this::known));
    part(box, "Talk to Olad", "Say “open WhatsApp” or “what is the latest message?” in any app. Tap the microphone beside the eye, or say “Hey Olad”.", talks[0], talks[1], talks[2], word = new Row("Listen for “Hey Olad”", null, Row.SWITCH, this::word));
    box.addView(ears = small(""), wide(dp(10)));
    part(box, "This phone", null,
      new Row("Connect", "Join this phone to the account that you use in your chats.", Row.PLAIN, this::connect),
      new Row("Copy the code", "For Olad on another device: Settings, Connections, Android phone. Whoever has the code can ask to use this phone while it is on, so don’t share it.", Row.PLAIN, this::copy),
      new Row("Disconnect", "Makes a new code, so the old one no longer works.", Row.PLAIN, this::cut));
    box.addView(title("What it does", 24, ink()), wide(dp(34)));
    box.addView(small("While it is on, Olad can see the screen, tap, type and open apps for what you ask. The screen is sent to Olad and to the AI service that writes the replies.\n\nIt never reads password fields, and it does not work in bank, money and password apps that it knows. Close other private apps first.\n\nA small eye shows at the top while it is on. Tap it to ask about what is on your screen, or to turn Olad off. Holding your finger on the eye turns it off at once. It also turns off when the screen locks, and after 20 minutes without work. With “Hey Olad” it stays on until you turn it off."), wide(dp(8)));

    ScrollView s = new ScrollView(this); s.setBackgroundColor(dark() ? 0xFF0D0D0D : 0xFFFCFCFC); s.setVerticalScrollBarEnabled(false); s.addView(box); s.setFitsSystemWindows(true);
    s.setOnApplyWindowInsetsListener((v, i) -> { android.graphics.Insets n = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()); v.setPadding(n.left, n.top, n.right, n.bottom); return i; });
    setContentView(s); came(getIntent());
  }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); came(i); }
  // Olad's page says that this phone is connected now, or that it still has to be. Any website could say so, therefore nothing is turned on by it.
  private void came(Intent i) { Uri u = i.getData(); if (u == null) return; if ("1".equals(u.getQueryParameter("linked"))) Code.keep(this); else if ("1".equals(u.getQueryParameter("link"))) { i.setData(null); connect(); } }
  private void leave() { if (isTaskRoot()) startActivity(new Intent(this, Home.class)); finish(); }

  /** The one button. A tap stays valid while the user connects and gives the right, so that the eye comes on by itself after that. */
  private void turn() { if (Hands.me != null && Hands.me.on()) { Code.wish(this, false); Hands.me.off("Turned off"); show(); return; } Code.wish(this, true); next(true); }
  private void next(boolean tapped) {
    if (!Code.wished(this)) return; if (Hands.me != null && Hands.me.on()) { Code.wish(this, false); return; }
    if (!Code.kept(this)) { if (tapped) connect(); return; }
    if (Hands.me == null) { if (tapped) rights(); return; }
    Code.wish(this, false); Hands.me.turnOn(); show();
  }
  private void connect() { Code.keep(this); startActivity(Home.at(this, "#phone=" + Code.of(this))); }
  private void copy() {
    Code.keep(this); ClipData c = ClipData.newPlainText("Olad code", Code.of(this)); PersistableBundle x = new PersistableBundle(); x.putBoolean("android.content.extra.IS_SENSITIVE", true); c.getDescription().setExtras(x);
    getSystemService(ClipboardManager.class).setPrimaryClip(c); Toast.makeText(this, "Copied. In Olad: Settings, Connections, Android phone.", Toast.LENGTH_LONG).show();
  }
  private void cut() {
    new android.app.AlertDialog.Builder(this).setTitle("Disconnect this phone?").setMessage("Your chats can’t use this phone any more until you connect it again. Your choices here are set back too.")
      .setPositiveButton("Disconnect", (d, w) -> { if (Hands.me != null) Hands.me.off("Disconnected"); Code.forget(this); show(); }).setNegativeButton("Cancel", null).show();
  }
  private void choose(int n) {
    if (n == Code.level(this)) return; if (n != Code.NEVER) { Code.level(this, n); show(); return; }
    new android.app.AlertDialog.Builder(this).setTitle("Work without asking?").setMessage("While Olad is on, it does what you ask in your chats without asking you on the phone. It can then also send messages, buy things, delete things and change settings. It can also buy and sell in trading apps, and you can lose money if it misreads a chart or a button.\n\nThe AI can make mistakes, and a message or website on the screen can try to mislead it. Anyone who can open your Olad account can use this phone while it is on.\n\nA small eye stays at the top of the screen, with a stop button beside it while Olad works. Hold your finger on the eye to turn Olad off. Olad still stays out of the bank, money and password apps that it knows.")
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
    new android.app.AlertDialog.Builder(this).setTitle("One right from Android").setMessage("To see your screen, Olad needs the right that Android calls Accessibility. On the next page, choose Olad and turn it on. The eye then comes on by itself.")
      .setPositiveButton("Continue", (d, w) -> { tried = true; startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)); }).setNegativeButton("Not now", (d, w) -> Code.wish(this, false)).show();
  }
  private static void put(TextView t, String s) { if (!s.contentEquals(t.getText())) t.setText(s); } // only when it changes, or screen readers never come to rest
  private void show() {
    boolean ready = Hands.me != null, on = ready && Hands.me.on(); int gone = View.GONE, seen = View.VISIBLE;
    put(state, on ? "On. " + Hands.me.note() : "The eye stays at the top of your screen, in every app. Tap it and ask.");
    for (int i = 0; i < 3; i++) { asks[i].mark(i == Code.level(this)); helps[i].mark(i == Code.help(this)); talks[i].mark(i == Code.voice(this)); }
    word.mark(Code.word(this)); boolean mute = Code.voice(this) == Code.OFF; put(ears, mute ? "" : Voice.report(Hands.me)); ears.setVisibility(mute ? gone : seen);
    int many = Code.learned(this).size(); put(known.name, many == 0 ? "What Olad learned" : "What Olad learned (" + many + ")");
    put(go, on ? "Turn off" : "Turn on"); blocked.setVisibility(tried && !ready ? seen : gone);
  }
  @Override protected void onResume() { super.onResume(); Voice.watched = true; Hands h = Hands.me; if (h != null && h.on() && Code.word(this) && Voice.allowed(this) && Ear.me == null) h.voice.start(); /* Android ended it, and only lets it start again while this screen is open */ next(false); tick.run(); }
  @Override protected void onPause() { super.onPause(); Voice.watched = false; Voice.last = ""; clock.removeCallbacks(tick); }
}
