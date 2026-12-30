package ng.olad.phone;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.GradientDrawable;
import android.hardware.HardwareBuffer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Base64;
import android.view.Display;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.TreeMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Asks Olad for work while the user has it turned on, and does it on the screen, one step at a time.
 * The user allows each task here on the phone, so nothing that Olad or a website says can skip that.
 */
public class Hands extends AccessibilityService {
  static volatile Hands me;
  private static final long IDLE = 20 * 60_000L, TASK = 10 * 60_000L, ANSWER = 70_000L;
  private final Handler ui = new Handler(Looper.getMainLooper());
  private volatile boolean on; private volatile int turn; private volatile String note = "Connecting"; private volatile long last;
  private volatile HttpURLConnection line; private volatile CountDownLatch asking;
  private volatile String code = ""; private String task = ""; private long until; // the chat that the user allowed, and how long that counts
  private List<AccessibilityNodeInfo> items = new ArrayList<>(); private String itemsOf = "", seen = "", opening = ""; private boolean loading; // seen: the last screen that was read
  private Pill stop; private View card, cover, done; private TextView doing; private String asker = "", from = ""; // from: the app that the user was in when the task began
  private final Runnable late = () -> uncover(true);
  private final BroadcastReceiver dark = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { if (Code.word(Hands.this)) dark(); else off("The screen was locked"); } };
  private final BroadcastReceiver open = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { voice.unlocked(); } };
  /** With "Hey Olad" it stays on in the dark, but every task ends there. */
  private void dark() { task = ""; CountDownLatch a = asking; if (a != null) a.countDown(); drop(card); card = null; drop(done); done = null; uncover(false); help.forget(); voice.rest(); }

  @Override protected void onServiceConnected() { me = this; if (Code.wished(this) && Code.kept(this)) startActivity(new Intent(this, Main.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); /* back from Android's settings, where the user just gave the right */ registerReceiver(dark, new IntentFilter(Intent.ACTION_SCREEN_OFF)); registerReceiver(open, new IntentFilter(Intent.ACTION_USER_PRESENT)); if (Site.TEST) { BroadcastReceiver r = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { String w = str(i.getStringExtra("words")); if (!w.equals("#sound")) { voice.spokenIn(w); return; } short[] a = new short[Ear.RATE * 2]; for (int k = 0; k < a.length; k++) a[k] = (short) (4000 * Math.sin(k * .17) * Math.sin(k * .0007)); voice.clip(a); } }; if (Build.VERSION.SDK_INT >= 33) registerReceiver(r, new IntentFilter("ng.olad.phone.HEARD"), Context.RECEIVER_EXPORTED); else registerReceiver(r, new IntentFilter("ng.olad.phone.HEARD")); } }
  final Voice voice = new Voice(this);
  private final Help help = new Help(this); private volatile boolean working;
  private volatile String window = ""; // the last one that opened, to know Olad's own page from the rest of the browser
  @Override public void onAccessibilityEvent(AccessibilityEvent e) { if (e.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && String.valueOf(e.getClassName()).endsWith("Activity")) window = String.valueOf(e.getClassName()); help.event(e); }
  boolean busy() { return working || cover != null || card != null || voice.writing(); }
  void stay() { last = SystemClock.elapsedRealtime(); } // the user is there, so it does not turn off by itself
  /** The phone tells what the user types and sees only while the user wants help with it. */
  void helpChanged() { android.accessibilityservice.AccessibilityServiceInfo i = getServiceInfo(); if (i == null) return; int n = Code.help(this); i.eventTypes = AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED | (!on || n == Code.OFF ? 0 : AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED | AccessibilityEvent.TYPE_VIEW_FOCUSED) | (on && n == Code.EVERYTHING ? AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED : 0); setServiceInfo(i); help.forget(); redraw(); }
  @Override public void onInterrupt() {}
  @Override public boolean onUnbind(Intent i) { off(""); if (me == this) { me = null; try { unregisterReceiver(dark); unregisterReceiver(open); } catch (IllegalArgumentException ignored) {} } return super.onUnbind(i); }
  @Override public void onDestroy() { off(""); if (me == this) me = null; super.onDestroy(); }

  boolean on() { return on; }
  String note() { return note; }

  /* ---- On and off. Both run on the main thread. ---- */
  synchronized boolean turnOn() {
    if (on) return true; if (!Code.kept(this)) return false;
    on = true; code = Code.of(this); task = ""; tasked = 0; note = "Connecting"; last = SystemClock.elapsedRealtime(); int mine = ++turn; helpChanged(); redraw(); android.widget.Toast.makeText(this, "Olad is on. Tap the eye to ask about your screen.", android.widget.Toast.LENGTH_LONG).show(); new Thread(() -> listen(mine), "olad").start(); voice.start(); return true;
  }
  synchronized void off(String why) {
    if (!on) return; on = false; turn++; note = why; task = ""; CountDownLatch a = asking; if (a != null) a.countDown(); HttpURLConnection c = line;
    // Olad is told, so that a chat does not wait for a phone that is off.
    new Thread(() -> { if (c != null) c.disconnect(); if (on) return; try { post("poll", new JSONObject().put("off", true), 10_000); } catch (IOException | JSONException ignored) {} }).start(); ui.post(() -> { voice.stop(); drop(stop); stop = null; drop(card); card = null; drop(done); done = null; uncover(true); if (!on) helpChanged(); });
  }

  /* ---- Talking to Olad ---- */
  private JSONObject post(String what, JSONObject body, int wait) throws IOException, JSONException {
    HttpURLConnection c = (HttpURLConnection) new URL(Site.URL + "/api/bridge/" + what).openConnection(); line = c; boolean good = false;
    try {
      c.setRequestMethod("POST"); c.setConnectTimeout(15_000); c.setReadTimeout(wait); c.setInstanceFollowRedirects(false); c.setDoOutput(true); c.setRequestProperty("Content-Type", "application/json"); c.setRequestProperty("X-Olad-Code", code); c.setRequestProperty("User-Agent", "Olad-Phone/1.5");
      byte[] b = body.toString().getBytes(StandardCharsets.UTF_8); c.setFixedLengthStreamingMode(b.length); try (OutputStream o = c.getOutputStream()) { o.write(b); }
      if (c.getResponseCode() != 200) throw new IOException("Olad answered with error " + c.getResponseCode());
      ByteArrayOutputStream all = new ByteArrayOutputStream(); try (InputStream i = c.getInputStream()) { byte[] part = new byte[8192]; for (int n; (n = i.read(part)) > 0;) { all.write(part, 0, n); if (all.size() > 400_000) throw new IOException("Too long"); } }
      good = true; return new JSONObject(all.toString("UTF-8"));
    } finally { line = null; if (!good) c.disconnect(); } // a finished connection stays open for the next step, which saves the slow start
  }
  private boolean live(int mine) { return on && turn == mine; }
  private void listen(int mine) {
    int bad = 0; JSONObject hello = new JSONObject(); try { hello.put("about", Build.MANUFACTURER + " " + Build.MODEL + ", Android " + Build.VERSION.RELEASE).put("wait", true).put("v", 5); } catch (JSONException ignored) {}
    while (live(mine)) {
      try {
        JSONObject job = post("poll", hello, 40_000); bad = 0; if (!live(mine)) return; note = "Waiting for a task from your chats.";
        if (job.has("code")) {
          JSONObject said; try { working = true; ui.post(help::hide); said = work(new JSONObject(job.getString("code")), mine); } catch (Exception e) { said = new JSONObject().put("error", "This step did not work: " + e.getClass().getSimpleName()); } finally { working = false; }
          said.put("id", job.getString("id")); last = SystemClock.elapsedRealtime();
          if (!live(mine)) said = new JSONObject().put("id", job.getString("id")).put("error", OFF); // nothing more leaves the phone after Stop
          for (int i = 0; i < 3; i++) try { post("done", said, 30_000); break; } catch (IOException e) { if (i == 2) throw e; SystemClock.sleep(800); }
        }
      } catch (IOException | JSONException e) { if (!live(mine)) return; bad++; note = "Waiting for the internet."; SystemClock.sleep(Math.min(20_000, 1000L * bad)); }
      if (live(mine) && !Code.word(this) && SystemClock.elapsedRealtime() - last > IDLE) { ui.post(() -> off("Turned off after 20 minutes without work")); return; }
    }
  }

  private static final String OFF = "The user stopped it. Do not try again until they ask.", NO = "The user did not allow this. Do not try another way.";
  private JSONObject say(String t) throws JSONException { return new JSONObject().put("text", t); }

  /* ---- One step ---- */
  private JSONObject work(JSONObject j, int mine) throws Exception {
    String spoken = j.optString("voice"); if (j.optString("op").equals("end") && !spoken.isEmpty()) { String t = lines(j.optString("text")); ui.post(() -> { if (!live(mine) || !voice.busyWith(spoken)) return; if (cover != null) uncover(true); else if (behind) goBack(); voice.answer(spoken, t); }); return say(""); }
    if (!spoken.isEmpty() && !voice.busyWith(spoken)) return say(OFF); // the user already asked for something else
    if (!getSystemService(android.os.PowerManager.class).isInteractive() || getSystemService(KeyguardManager.class).isKeyguardLocked()) return say("The phone is locked. The user has to unlock it.");
    String chat = j.optString("chat"), op = j.optString("op"), goal = j.optString("goal"), words = str(j.optString("words"));
    long now = SystemClock.elapsedRealtime();
    if (op.equals("end")) { task = ""; task(false); finish(lines(j.optString("text")), mine); return say(""); }
    if (!chat.equals(asker)) { asker = chat; behind = false; ui.post(() -> { drop(done); done = null; redraw(); }); AccessibilityNodeInfo r = root(); from = r == null ? "" : str(r.getPackageName()); if (Home.front(this, from, window)) from = getPackageName(); }
    if (!spoken.isEmpty()) task = chat; // the user asked for it on this phone just now
    if (Code.level(this) == Code.ALL && (chat.isEmpty() || !chat.equals(task) || now > until)) { if (!ask("Olad wants to use your phone", words.isEmpty() ? "For what you asked in your chat." : "You asked: “" + words + "”", "Allow", mine)) return say(live(mine) ? NO : OFF); task = chat; }
    until = SystemClock.elapsedRealtime() + TASK; if (spoken.isEmpty()) task(true); note = "Working. " + goal;
    if (op.equals("apps")) return say(apps());
    if (j.optBoolean("behind")) cover(words, mine); else if (cover != null) ui.post(() -> { ui.removeCallbacks(late); ui.postDelayed(late, 90_000); }); if (cover != null) ui.post(() -> { if (doing != null) doing.setText(goal); });
    if (op.equals("do")) { String r = act(j, mine); if (!live(mine)) return say(OFF); if (r.startsWith("!")) return say(r.substring(1)); return screen(r, j.optBoolean("see"), rest(j.optString("action")), j.optString("action").equals("wait") ? Math.max(3, Math.min(30, j.optInt("seconds", 5))) * 1000 : 0, mine); }
    opening = ""; return screen("", j.optBoolean("see"), 0, 0, mine);
  }
  // How long a screen has to stay the same before it counts as finished. After these, new pages load.
  private static int rest(String action) { switch (action) { case "open_app": case "open_link": case "enter": return 900; case "tap": case "hold": case "back": return 450; case "wait": return 2500; default: return 250; } }
  /** What the phone shows at the moment when the user asks about it, or null. The limits of every other look count here too. Not on the main thread. */
  JSONObject glance() { try { if (!on || working || Rules.never(str(root() == null ? "" : root().getPackageName()), getPackageName())) return null; JSONObject x = screen("", true, 0, 0, turn); return x.optString("text").startsWith("App: ") ? x : null; } catch (JSONException | RuntimeException e) { return null; } }
  /** The app that the user is in, also while they write in Olad's own bar above it. */
  private AccessibilityNodeInfo app() {
    AccessibilityNodeInfo r = getRootInActiveWindow(); if (r != null && !getPackageName().contentEquals(str(r.getPackageName()))) return r;
    AccessibilityNodeInfo first = null; for (android.view.accessibility.AccessibilityWindowInfo w : getWindows()) if (w.getType() == android.view.accessibility.AccessibilityWindowInfo.TYPE_APPLICATION) { AccessibilityNodeInfo n = w.getRoot(); if (n != null && first == null) first = n; } return first != null ? first : r;
  }
  private AccessibilityNodeInfo root() { for (int i = 0; i < 12; i++) { AccessibilityNodeInfo r = app(); if (r != null) return r; SystemClock.sleep(150); } return null; }
  private static String lines(String s) { return s.replaceAll("[ \\t]+", " ").replaceAll("\\s*\\n\\s*", "\n").trim(); }
  static String str(CharSequence s) { return s == null ? "" : s.toString().replaceAll("\\s+", " ").trim(); }
  private static String cut(String s, int n) { return s.length() > n ? s.substring(0, n) + "…" : s; }
  String name(String pkg) { try { PackageManager p = getPackageManager(); return p.getApplicationLabel(p.getApplicationInfo(pkg, 0)).toString(); } catch (PackageManager.NameNotFoundException e) { return pkg; } }

  // The words of a button are often in the parts inside it.
  private String label(AccessibilityNodeInfo n, int deep) {
    if (n == null || n.isPassword()) return ""; String t = str(n.getContentDescription()); if (t.isEmpty()) t = str(n.getText()); if (t.isEmpty()) t = str(n.getHintText()); if (!t.isEmpty() || deep == 0) return t;
    StringBuilder b = new StringBuilder(); for (int i = 0; i < n.getChildCount() && b.length() < 120; i++) { String s = label(n.getChild(i), deep - 1); if (!s.isEmpty()) b.append(b.length() > 0 ? ", " : "").append(s); } return b.toString();
  }
  /** Everything that says what a button does: its words and the name its maker gave it. What is written in a field does not count. */
  String meaning(AccessibilityNodeInfo n) { String words = n.isEditable() ? str(n.getContentDescription()) + " " + str(n.getHintText()) : label(n, 3); return (words + " " + Rules.plain(n.getViewIdResourceName())).trim(); }

  private void walk(AccessibilityNodeInfo n, StringBuilder out, List<AccessibilityNodeInfo> list, int deep, boolean inside) {
    if (n != null && String.valueOf(n.getClassName()).contains("ProgressBar") && n.getRangeInfo() == null && n.isVisibleToUser()) loading = true; // a turning wheel
    if (n == null || !n.isVisibleToUser() || deep > 60 || list.size() > 160 || out.length() > 9000) return;
    boolean tap = n.isClickable() || n.isLongClickable(), type = n.isEditable(), use = tap || type || n.isScrollable() || n.isCheckable(); String t = use ? label(n, type ? 0 : 3) : label(n, 0);
    if (use || (!t.isEmpty() && !inside)) {
      list.add(n); Rect r = new Rect(); n.getBoundsInScreen(r); String kind = n.isPassword() ? "password field, for the user only" : type ? "field" : n.isCheckable() ? (n.isChecked() ? "switch, on" : "switch, off") : tap ? "button" : n.isScrollable() ? "list" : "text";
      String id = tap && t.isEmpty() ? Rules.plain(n.getViewIdResourceName()) : ""; if (type && !n.isPassword()) { String v = n.isShowingHintText() ? "" : str(n.getText()); t = (t.equals(v) ? str(n.getHintText()) : t) + (v.isEmpty() ? " (empty)" : ": " + v); }
      out.append('[').append(list.size()).append("] ").append(kind).append(' ').append(cut(t.isEmpty() ? id.isEmpty() ? n.isScrollable() ? "" : "without a name" : "without words, called " + id : "“" + t + "”", use ? 300 : 1500)).append(n.isFocused() ? ", chosen" : "").append(n.isEnabled() ? "" : ", not active").append(" at ").append(r.centerX()).append(',').append(r.centerY()).append('\n');
    }
    for (int i = 0; i < n.getChildCount(); i++) walk(n.getChild(i), out, list, deep + 1, inside || (tap && !n.isScrollable()));
  }
  /** Reads the screen once it is finished: it stayed the same for "rest" milliseconds, has words, and is not the old one any more. */
  private JSONObject screen(String did, boolean see, int rest, int most, int mine) throws JSONException {
    long start = SystemClock.elapsedRealtime(), since = start; String old = seen, before = null, pkg; StringBuilder out; List<AccessibilityNodeInfo> list; AccessibilityNodeInfo r;
    for (;;) {
      if (rest > 0 || before != null) SystemClock.sleep(before == null ? 150 : 200); if (!live(mine)) return say(OFF); if (Build.VERSION.SDK_INT >= 33) clearCache();
      r = root(); long now = SystemClock.elapsedRealtime(), all = now - start;
      if (r == null) { if (all < (rest == 0 ? 1500 : 4000)) { before = ""; continue; } items = new ArrayList<>(); itemsOf = ""; opening = ""; return say(did + "\nThe screen cannot be read now. The phone may show a question of its own, such as a right that an app wants, which only the user can answer."); } pkg = str(r.getPackageName()); // no window can be read while an app starts
      if (Rules.never(pkg, getPackageName()) && (rest == 0 || all > 1500)) { items = new ArrayList<>(); itemsOf = ""; return say(did + "\n" + name(pkg) + " is open. Olad does not look at or work in this app. The user has to do this part. You can open another app."); }
      out = new StringBuilder(); list = new ArrayList<>(); loading = false; if (!Rules.never(pkg, getPackageName())) walk(r, out, list, 0, false);
      String text = pkg + out; if (!text.equals(before)) since = now; before = text;
      boolean words = list.size() > 3 || most > 0, there = opening.isEmpty() || opening.equals(pkg) || all > 4000, moved = rest == 0 || !text.equals(old) || all > 1100;
      if (there && words && moved && !loading && now - since >= rest) break;
      if (most > 0 ? all > most : there && words && all > (loading ? 5000 : 2200 + rest)) break; // some screens never stand still, such as a video
      if (most == 0 && all > 6000 || there && list.size() > 0 && all > (opening.isEmpty() ? 1500 : 3000) && !loading && now - since >= 1000) break; // a screen with few words
    }
    seen = before; opening = "";
    items = list; itemsOf = pkg;
    Rect b = new Rect(); r.getBoundsInScreen(b); JSONObject x = say((did.isEmpty() ? "" : did + "\n") + "App: " + name(pkg) + ". Screen: " + b.right + " by " + b.bottom + ".\n" + (out.length() == 0 ? "No words or buttons can be read here." : out.toString()));
    boolean clean = clean();
    if (see && clean) { String p = picture(); AccessibilityNodeInfo after = app(); if (!p.isEmpty() && after != null && pkg.equals(str(after.getPackageName()))) x.put("picture", p); } return x;
  }
  /** Other windows, such as a bank's, can lie beside this one. */
  boolean clean() { boolean clean = true; for (android.view.accessibility.AccessibilityWindowInfo w : getWindows()) { AccessibilityNodeInfo n = w.getType() == android.view.accessibility.AccessibilityWindowInfo.TYPE_APPLICATION ? w.getRoot() : null; if (n != null && Rules.never(str(n.getPackageName()), getPackageName())) clean = false; } return clean; }
  private String picture() {
    CountDownLatch done = new CountDownLatch(1); String[] out = { "" }; boolean hid = cover != null; if (hid) { ui.post(() -> { if (cover != null) cover.setVisibility(View.INVISIBLE); }); SystemClock.sleep(250); }
    takeScreenshot(Display.DEFAULT_DISPLAY, r -> new Thread(r).start(), new TakeScreenshotCallback() {
      @Override public void onSuccess(ScreenshotResult s) {
        try (HardwareBuffer h = s.getHardwareBuffer()) {
          Bitmap b = Bitmap.wrapHardwareBuffer(h, s.getColorSpace()); if (b == null) return; Bitmap soft = b.copy(Bitmap.Config.ARGB_8888, false); double k = Math.min(1, 1200.0 / Math.max(b.getWidth(), b.getHeight()));
          Bitmap small = Bitmap.createScaledBitmap(soft, (int) (b.getWidth() * k), (int) (b.getHeight() * k), true); ByteArrayOutputStream o = new ByteArrayOutputStream(); small.compress(Bitmap.CompressFormat.JPEG, 65, o); out[0] = Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP);
        } catch (RuntimeException ignored) {} finally { done.countDown(); }
      }
      @Override public void onFailure(int e) { done.countDown(); }
    });
    try { done.await(5, TimeUnit.SECONDS); } catch (InterruptedException ignored) {} if (hid) ui.post(() -> { if (cover != null) cover.setVisibility(View.VISIBLE); }); return out[0];
  }
  private String apps() {
    PackageManager p = getPackageManager(); TreeMap<String, String> all = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
    for (ResolveInfo r : p.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) if (!Rules.never(r.activityInfo.packageName, getPackageName())) all.put(r.loadLabel(p).toString(), "");
    return "Apps on this phone: " + String.join(", ", all.keySet());
  }

  /** Does one thing. An answer that starts with "!" goes back without the screen. */
  private String act(JSONObject j, int mine) throws Exception {
    String a = j.optString("action"), said = j.optString("text"); AccessibilityNodeInfo r = root(); String pkg = r == null ? "" : str(r.getPackageName());
    switch (a) {
      case "home": performGlobalAction(GLOBAL_ACTION_HOME); return "Went to the home screen.";
      case "recent": performGlobalAction(GLOBAL_ACTION_RECENTS); return "Opened the recent apps.";
      case "notifications": performGlobalAction(GLOBAL_ACTION_NOTIFICATIONS); return "Opened the notifications.";
      case "wait": return "Waited.";
      case "open_app": return openApp(j.optString("app"));
      case "open_link": return openLink(j.optString("url"), mine);
      default:
    }
    if (r == null) return "!The screen cannot be read now. Wait and look again."; if (Rules.never(pkg, getPackageName())) return "!Olad does not work in " + name(pkg) + ". The user has to do this part.";
    int level = Code.level(this); if (a.equals("back")) { performGlobalAction(GLOBAL_ACTION_BACK); return "Went back."; }
    AccessibilityNodeInfo n = null; int item = j.optInt("item");
    if (item > 0) { if (item > items.size() || !pkg.equals(itemsOf)) return "!There is no item " + item + " on the screen now. Look again."; n = items.get(item - 1); if (!n.refresh() || !n.isVisibleToUser()) return "!The screen changed. Look again."; }
    if (a.equals("swipe")) return swipe(j.optString("direction"), n, r);
    if (a.equals("type")) {
      if (n == null) n = r.findFocus(AccessibilityNodeInfo.FOCUS_INPUT); if (n == null || !n.isEditable()) return "!Choose the field to type in, by its number."; if (n.isPassword()) return "!This is a password field. Only the user types there.";
      if (level < Code.NEVER && Rules.everyTap(pkg) && !Rules.search(meaning(n)) && !ask("Type this in " + name(pkg) + "?", said, "Allow", mine)) return "!" + NO; if (!live(mine)) return "!" + OFF;
      n.performAction(AccessibilityNodeInfo.ACTION_FOCUS); Bundle b = new Bundle(); b.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, said);
      if (n.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b)) return "Typed the text. It is not sent yet.";
      // Some search boxes only become a real field after a tap.
      n.performAction(AccessibilityNodeInfo.ACTION_CLICK); SystemClock.sleep(1000); if (!live(mine)) return "!" + OFF; AccessibilityNodeInfo now = root(), f = now == null || !pkg.equals(str(now.getPackageName())) ? null : now.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
      return f != null && f.isEditable() && !f.isPassword() && f.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b) ? "Typed the text. It is not sent yet." : "!This field does not take text this way.";
    }
    if (a.equals("enter")) {
      if (n == null) n = r.findFocus(AccessibilityNodeInfo.FOCUS_INPUT); if (n == null || !n.isEditable()) return "!Choose the field first, by its number."; String text = n.isPassword() ? "" : str(n.getText());
      if ((level == Code.ALL || level == Code.BIG && Rules.market(pkg + " " + name(pkg))) && !Rules.search(meaning(n)) && !ask("Press Enter in " + name(pkg) + "?", text, "Allow", mine)) return "!" + NO; if (!live(mine)) return "!" + OFF; if (gone(n, pkg)) return "!The screen changed. Look again.";
      return n.performAction(AccessibilityAction.ACTION_IME_ENTER.getId()) ? "Pressed Enter." : "!Enter does not work here. Tap the button for it.";
    }
    if (a.equals("drag") || a.equals("zoom")) return fingers(j, r, pkg, level, mine);
    if (!a.equals("tap") && !a.equals("hold")) return "!There is no such action."; boolean hold = a.equals("hold"); int x = j.optInt("x", -1), y = j.optInt("y", -1);
    if (n == null) { Rect b = new Rect(); r.getBoundsInScreen(b); if (!b.contains(x, y)) return "!Give the number of an item, or a place on the screen."; if (mineAt(x, y)) return "!Olad’s own buttons are only for the user."; n = at(r, x, y); }
    AccessibilityNodeInfo t = n; while (t != null && !(hold ? t.isLongClickable() : t.isClickable())) t = t.getParent(); String what = t != null ? meaning(t) : n == null ? "" : meaning(n);
    // Fields and switches of an app are safe to choose. Everything that sends, pays, deletes or has no name waits for the user.
    boolean field = n != null && n.isEditable(); boolean big = Rules.everyTap(pkg) || !field && (level == Code.ALL ? Rules.ask(what) : Rules.big(what));
    boolean deal = !field && level < Code.NEVER && deal(pkg, what); if (deal || level < Code.NEVER && big && !(Rules.search(what) && !Rules.ask(what))) {
      if (!ask((hold ? "Hold " : "Tap ") + (what.isEmpty() ? "a button without a name" : "“" + cut(label(t != null ? t : n, 3).isEmpty() ? what : label(t != null ? t : n, 3), 80) + "”") + " in " + name(pkg) + "?", j.optString("goal"), "Allow", mine)) return "!" + NO; if (!live(mine)) return "!" + OFF;
      if (n != null && gone(n, pkg) || n == null && !samePackage(pkg)) return "!The screen changed. Look again.";
      if (!what.equals(t != null ? meaning(t) : n == null ? "" : meaning(n))) return "!The button changed while the user was asked. Look again.";
    }
    if (item > 0 && t != null && t.performAction(hold ? AccessibilityNodeInfo.ACTION_LONG_CLICK : AccessibilityNodeInfo.ACTION_CLICK)) return "Tapped.";
    if (item > 0) { Rect b = new Rect(); n.getBoundsInScreen(b); x = b.centerX(); y = b.centerY(); if (mineAt(x, y)) return "!Olad’s own button covers this. Swipe first."; }
    Path p = new Path(); p.moveTo(x, y); return gesture(hold ? 700 : 60, p) ? "Tapped." : "!The tap did not work.";
  }
  /** One finger that moves from a place to another, or two that spread or close. A slider can also pay or confirm, so its words count as those of a button do. */
  private String fingers(JSONObject j, AccessibilityNodeInfo r, String pkg, int level, int mine) throws Exception {
    boolean zoom = j.optString("action").equals("zoom"); Rect b = new Rect(); r.getBoundsInScreen(b); int x = j.optInt("x", -1), y = j.optInt("y", -1), x2 = zoom ? x : j.optInt("x2", -1), y2 = zoom ? y : j.optInt("y2", -1);
    if (!b.contains(x, y) || !b.contains(x2, y2)) return "!Give places on the screen."; if (mineAt(x, y) || mineAt(x2, y2)) return "!Olad’s own buttons are only for the user.";
    if (zoom) {
      int far = Math.min(b.width() / 3, Math.min(Math.min(x - b.left, b.right - x), Math.max(b.width() / 6, 60)) - 2); if (far < 30) return "!This is too close to the edge."; int near = Math.max(12, far / 5), from = j.optBoolean("out") ? far : near, to = j.optBoolean("out") ? near : far;
      Path left = new Path(), right = new Path(); left.moveTo(x - from, y); left.lineTo(x - to, y); right.moveTo(x + from, y); right.lineTo(x + to, y); return gesture(400, left, right) ? "Zoomed." : "!The zoom did not work.";
    }
    AccessibilityNodeInfo n = at(r, x, y); String what = n == null ? "" : meaning(n);
    if (level < Code.NEVER && (!what.isEmpty() && deal(pkg, what) || Rules.everyTap(pkg) || (level == Code.ALL ? Rules.ask(what) : Rules.big(what)))) { if (!ask("Move " + (what.isEmpty() ? "something" : "“" + cut(what, 80) + "”") + " in " + name(pkg) + "?", j.optString("goal"), "Allow", mine)) return "!" + NO; if (!live(mine)) return "!" + OFF; if (!samePackage(pkg)) return "!The screen changed. Look again."; }
    Path p = new Path(); p.moveTo(x, y); p.lineTo(x2, y2); return gesture(600, p) ? "Moved it." : "!The move did not work.";
  }
  private boolean deal(String pkg, String what) { return Rules.deal(pkg + " " + name(pkg), what); }
  private boolean samePackage(String pkg) { AccessibilityNodeInfo r = root(); return r != null && pkg.equals(str(r.getPackageName())); }
  private boolean gone(AccessibilityNodeInfo n, String pkg) { return !samePackage(pkg) || !n.refresh() || !n.isVisibleToUser(); }
  private AccessibilityNodeInfo at(AccessibilityNodeInfo n, int x, int y) {
    if (n == null || !n.isVisibleToUser()) return null; Rect b = new Rect(); n.getBoundsInScreen(b); if (!b.contains(x, y)) return null;
    for (int i = n.getChildCount() - 1; i >= 0; i--) { AccessibilityNodeInfo c = at(n.getChild(i), x, y); if (c != null) return c; } return n;
  }
  private boolean mineAt(int x, int y) { for (View v : new View[] { stop, card, done, voice.card() }) if (v != null) { int[] p = new int[2]; v.getLocationOnScreen(p); if (new Rect(p[0], p[1], p[0] + v.getWidth(), p[1] + v.getHeight()).contains(x, y)) return true; } return false; }
  private String swipe(String to, AccessibilityNodeInfo n, AccessibilityNodeInfo r) {
    Rect b = new Rect(); (n != null ? n : r).getBoundsInScreen(b); int cx = b.centerX(), cy = b.centerY(), dx = b.width() * 3 / 10, dy = b.height() * 3 / 10; Path p = new Path();
    switch (to) { // "down" shows what is further down
      case "down": p.moveTo(cx, cy + dy); p.lineTo(cx, cy - dy); break; case "up": p.moveTo(cx, cy - dy); p.lineTo(cx, cy + dy); break;
      case "right": p.moveTo(cx + dx, cy); p.lineTo(cx - dx, cy); break; case "left": p.moveTo(cx - dx, cy); p.lineTo(cx + dx, cy); break; default: return "!Say up, down, left or right.";
    }
    return gesture(350, p) ? "Moved " + to + "." : "!The swipe did not work.";
  }
  private boolean gesture(long ms, Path... all) {
    CountDownLatch done = new CountDownLatch(1); boolean[] ok = { false }; boolean under = cover != null; if (under) { through(true); SystemClock.sleep(200); }
    GestureDescription.Builder g0 = new GestureDescription.Builder(); for (Path p : all) g0.addStroke(new GestureDescription.StrokeDescription(p, 0, ms));
    boolean sent = dispatchGesture(g0.build(), new GestureResultCallback() { @Override public void onCompleted(GestureDescription g) { ok[0] = true; done.countDown(); } @Override public void onCancelled(GestureDescription g) { done.countDown(); } }, ui);
    if (sent) try { done.await(4, TimeUnit.SECONDS); } catch (InterruptedException ignored) {} if (under) through(false); return ok[0];
  }
  private String openApp(String want) {
    PackageManager p = getPackageManager(); String q = want.toLowerCase(Locale.ROOT).trim(), best = null; int score = 0; if (q.isEmpty()) return "!Give the name of the app.";
    for (ResolveInfo r : p.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) { String l = r.loadLabel(p).toString().toLowerCase(Locale.ROOT); int s = l.equals(q) || r.activityInfo.packageName.equals(q) ? 3 : l.startsWith(q) ? 2 : l.contains(q) ? 1 : 0; if (s > score) { score = s; best = r.activityInfo.packageName; } }
    if (best == null) return "!There is no app called “" + want + "” on this phone. Use phone_apps to see them."; if (Rules.never(best, getPackageName())) return "!Olad does not open " + name(best) + ". The user has to do this part.";
    Intent i = p.getLaunchIntentForPackage(best); if (i == null) return "!This app cannot be opened."; startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK)); opening = best; return "Opened " + name(best) + ".";
  }
  // Opens a web address in the app that it belongs to, or in the browser.
  private String openLink(String url, int mine) {
    Uri u = Uri.parse(url.trim()); if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost() == null || u.getUserInfo() != null) return "!Give a web address that starts with https://.";
    Intent i = new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); ResolveInfo r = getPackageManager().resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY); String pkg = r == null ? "" : r.activityInfo.packageName;
    if (Rules.never(u.getHost(), "") || !pkg.isEmpty() && Rules.never(pkg, getPackageName())) return "!Olad does not open this. The user has to do this part.";
    if (Code.level(this) == Code.ALL && !Rules.find(url) && !ask("Open this address?", url, "Allow", mine)) return "!" + NO; if (!live(mine)) return "!" + OFF;
    try { startActivity(i); } catch (android.content.ActivityNotFoundException e) { return "!No app on this phone opens this address."; } return "Opened " + u.getHost() + ".";
  }

  /* ---- What the user sees over other apps ---- */
  int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
  void drop(View v) { if (v != null) try { getSystemService(WindowManager.class).removeView(v); } catch (IllegalArgumentException ignored) {} }
  static GradientDrawable round(int color, int r) { GradientDrawable g = new GradientDrawable(); g.setColor(color); g.setCornerRadius(r); return g; }
  WindowManager.LayoutParams window(int w, int gravity) { WindowManager.LayoutParams l = new WindowManager.LayoutParams(w, WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL, PixelFormat.TRANSLUCENT); l.gravity = gravity; return l; }
  private void showStop() {
    // The pill stands below the status bar, because many phones have the camera there.
    Pill p = new Pill(this, this::askHere, () -> stopped("Olad is off"), () -> { if (voice.state() == Voice.IDLE && tasked()) stopped("Olad is off"); else voice.tap(); });
    WindowManager.LayoutParams l = window(WindowManager.LayoutParams.WRAP_CONTENT, Gravity.TOP | Gravity.CENTER_HORIZONTAL); l.height = dp(40); stop = p; getSystemService(WindowManager.class).addView(p, l); redraw();
  }
  private void stopped(String say) { off("You stopped it"); android.widget.Toast.makeText(this, say, android.widget.Toast.LENGTH_SHORT).show(); }
  /** Shows what goes on now. Main thread. */
  void redraw() {
    if (!on) return; if (stop == null) { showStop(); return; } int s = voice.state(); boolean seen = Code.help(this) == Code.EVERYTHING, chat = tasked();
    stop.set(s == Voice.LISTENING ? "Listening" : s == Voice.SPEAKING ? "Speaking" : s == Voice.THINKING || chat ? "Working on it" : seen ? "Observing" : "", s != Voice.IDLE || chat ? Icon.STOP : voice.on() ? Icon.MIC : -1, s == Voice.THINKING || chat);
    stop.setVisibility(voice.card() != null || done != null ? View.INVISIBLE : View.VISIBLE); // the bar stands in its place, with the same eye
  }
  /** A task from a chat is going on. Between two steps the AI thinks, so it counts a while longer. */
  private boolean tasked() { return SystemClock.elapsedRealtime() < tasked; } private volatile long tasked; private final Runnable idle = this::redraw;
  private void task(boolean yes) { tasked = yes ? SystemClock.elapsedRealtime() + 75_000 : 0; ui.post(() -> { ui.removeCallbacks(idle); if (yes) ui.postDelayed(idle, 75_500); redraw(); }); }
  private void askHere() {
    AccessibilityNodeInfo r = app(); String p = r == null ? "" : str(r.getPackageName()); drop(done); done = null; help.hide(); stay();
    voice.ask(p.isEmpty() ? "Olad reads the screen when you ask." : Rules.never(p, getPackageName()) ? p.equals(getPackageName()) ? "Open another app to ask about it." : "Olad does not look at " + name(p) + "." : "Reads " + name(p) + " when you ask.");
  }
  /** Is there a keyboard on the screen? */
  boolean keys() { for (android.view.accessibility.AccessibilityWindowInfo w : getWindows()) if (w.getType() == android.view.accessibility.AccessibilityWindowInfo.TYPE_INPUT_METHOD) return true; return false; }
  // Takes a bar away. It gives back touches and the keyboard at once, and is gone a moment later.
  void leave(Bar b) { WindowManager.LayoutParams l = (WindowManager.LayoutParams) b.getLayoutParams(); l.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE; try { getSystemService(WindowManager.class).updateViewLayout(b, l); } catch (IllegalArgumentException e) { return; } b.leave(() -> ui.post(() -> drop(b))); }
  // Olad works in another app while the user stays with their question. The app is really open below, because Android does not let one app use another out of sight.
  private void cover(String words, int mine) {
    CountDownLatch up = new CountDownLatch(1);
    ui.post(() -> {
      ui.removeCallbacks(late); ui.postDelayed(late, 90_000); if (cover != null || !live(mine)) { up.countDown(); return; }
      LinearLayout b = new LinearLayout(this); b.setOrientation(LinearLayout.VERTICAL); b.setGravity(Gravity.CENTER); b.setPadding(dp(32), dp(48), dp(32), dp(48)); b.setBackgroundColor(0xFF0D0D0F); b.setClickable(true);
      android.widget.ProgressBar w = new android.widget.ProgressBar(this); w.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(Bar.TEXT)); b.addView(w, new LinearLayout.LayoutParams(dp(44), dp(44)));
      TextView h = line("Olad is working on it", 22, Color.WHITE), q = line(cut(words, 200), 16, 0xFFC9C9CF); doing = line("", 16, Bar.PALE); h.setTypeface(Bar.face(this, true)); b.addView(h); b.addView(q); b.addView(doing); b.addView(line("You come back to where you were when it is finished.", 14, 0xFFC9C9CF));
      Button k = new Button(this); k.setText("Show what it does"); k.setAllCaps(false); k.setTextSize(16); k.setTextColor(Color.WHITE); k.setTypeface(Bar.face(this, true)); k.setBackground(round(Bar.CALM, dp(26))); k.setPadding(dp(22), 0, dp(22), 0); k.setMinHeight(dp(52)); LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT); l.topMargin = dp(24); k.setOnClickListener(v -> uncover(false)); b.addView(k, l);
      Button x = new Button(this); x.setText("Stop"); x.setAllCaps(false); x.setTextSize(16); x.setTextColor(Bar.DARK); x.setTypeface(Bar.face(this, true)); x.setBackground(round(Bar.GO, dp(26))); x.setMinHeight(dp(52)); LinearLayout.LayoutParams e = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT); e.topMargin = dp(10); x.setOnClickListener(v -> off("You stopped it")); b.addView(x, e);
      WindowManager.LayoutParams p = window(WindowManager.LayoutParams.MATCH_PARENT, Gravity.TOP); p.height = WindowManager.LayoutParams.MATCH_PARENT; p.flags = (p.flags & ~WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL) | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS; if (Build.VERSION.SDK_INT >= 30) p.setFitInsetsTypes(0); p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
      cover = b; behind = true; getSystemService(WindowManager.class).addView(b, p); drop(stop); showStop(); up.countDown();
    });
    try { up.await(2, TimeUnit.SECONDS); } catch (InterruptedException ignored) {}
  }
  private TextView line(String s, int size, int color) { TextView t = new TextView(this); t.setText(s); t.setTextSize(size); t.setTextColor(color); t.setTypeface(Bar.face(this, false)); t.setGravity(Gravity.CENTER); t.setPadding(0, dp(14), 0, 0); return t; }
  // On the main thread. Takes the cover away, and brings back the app that the user was in.
  private void uncover(boolean back) { ui.removeCallbacks(late); if (cover == null) return; if (back) goBack(); View v = cover; cover = null; doing = null; ui.postDelayed(() -> drop(v), back ? 900 : 0); }
  private void through(boolean yes) {
    ui.post(() -> { if (cover == null) return; WindowManager.LayoutParams p = (WindowManager.LayoutParams) cover.getLayoutParams(); int f = WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE; p.flags = yes ? p.flags | f : p.flags & ~f; getSystemService(WindowManager.class).updateViewLayout(cover, p); });
  }
  private void goBack() {
    Intent i = from.isEmpty() ? null : getPackageManager().getLaunchIntentForPackage(from); behind = false;
    if (i == null) performGlobalAction(GLOBAL_ACTION_HOME); else startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
  }
  private boolean behind; // the task began under the cover, so the user wants to end where they were
  private void finish(String text, int mine) {
    ui.post(() -> {
      if (!live(mine)) return; if (cover != null) uncover(true); else if (behind) goBack(); boolean chat = from.isEmpty() || from.equals(getPackageName()) || getPackageManager().getLaunchIntentForPackage(from) == null; drop(done);
      Bar[] me = { null }; Runnable away = () -> { if (done != me[0]) return; done = null; leave(me[0]); redraw(); }; Bar b = me[0] = new Bar(this, away); b.set(Voice.IDLE, "Done", text, chat ? "Open Olad" : "Go back to " + name(from)); b.onTouch(() -> { ui.removeCallbacks(away); ui.postDelayed(away, 60_000); });
      b.onOpen(() -> { away.run(); if (chat) startActivity(getPackageManager().getLaunchIntentForPackage(getPackageName())); else goBack(); });
      WindowManager.LayoutParams l = window(getResources().getDisplayMetrics().widthPixels - dp(16), Gravity.TOP | Gravity.CENTER_HORIZONTAL); done = b; redraw(); getSystemService(WindowManager.class).addView(b, l); b.enter(); b.announceForAccessibility("Olad is done. " + cut(text, 240)); ui.postDelayed(away, Math.min(30_000, 8000 + text.length() * 50L));
    });
  }
  // Waits for the user's own finger. The AI does nothing meanwhile, because its steps come one at a time.
  private boolean ask(String what, String more, String yes, int mine) {
    CountDownLatch done = new CountDownLatch(1); boolean[] ok = { false }; asking = done; if (!live(mine)) return false; if (voice.state() == Voice.THINKING) ui.post(() -> { if (voice.state() == Voice.THINKING && Code.voice(this) == Code.ALOUD) voice.say("", "I need your tap. " + what, false); }); long shown = SystemClock.elapsedRealtime();
    ui.post(() -> {
      if (!live(mine)) { done.countDown(); return; }
      LinearLayout b = new LinearLayout(this); b.setOrientation(LinearLayout.VERTICAL); b.setPadding(dp(22), dp(20), dp(22), dp(18)); b.setBackground(Bar.skin(this, 28)); b.setFilterTouchesWhenObscured(true); b.setElevation(dp(12));
      TextView h = new TextView(this); h.setText(what); h.setTextColor(Color.WHITE); h.setTextSize(20); h.setTypeface(Bar.face(this, true)); b.addView(h);
      if (!more.isEmpty()) { TextView m = new TextView(this); m.setText(cut(more, 400)); m.setTextColor(0xFFC9C9CF); m.setTextSize(16); m.setTypeface(Bar.face(this, false)); m.setPadding(0, dp(8), 0, 0); b.addView(m); }
      LinearLayout row = new LinearLayout(this); row.setPadding(0, dp(16), 0, 0); Button n = new Button(this), y = new Button(this); int i = 0;
      for (Button k : new Button[] { n, y }) { boolean go = k == y; k.setText(go ? yes : "Don’t allow"); k.setAllCaps(false); k.setTextSize(17); k.setTypeface(Bar.face(this, true)); k.setTextColor(go ? Bar.DARK : Color.WHITE); k.setBackground(round(go ? Bar.GO : Bar.CALM, dp(27))); k.setMinHeight(dp(54)); LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1); if (i++ > 0) l.leftMargin = dp(10); row.addView(k, l); }
      y.setOnClickListener(v -> { if (SystemClock.elapsedRealtime() - shown < 500) return; ok[0] = true; done.countDown(); }); n.setOnClickListener(v -> done.countDown()); b.addView(row);
      WindowManager.LayoutParams l = window(getResources().getDisplayMetrics().widthPixels - dp(24), Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL); l.y = dp(36); drop(card); card = b; getSystemService(WindowManager.class).addView(b, l);
    });
    try { done.await(ANSWER, TimeUnit.MILLISECONDS); } catch (InterruptedException ignored) {} asking = null; CountDownLatch away = new CountDownLatch(1); ui.post(() -> { drop(card); card = null; away.countDown(); });
    try { away.await(2, TimeUnit.SECONDS); } catch (InterruptedException ignored) {} SystemClock.sleep(250); return ok[0] && live(mine);
  }
}
