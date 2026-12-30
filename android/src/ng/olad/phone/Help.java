package ng.olad.phone;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Suggests a reply or better words while the user writes, and with "Observe everything" also at other screens.
 * Runs only while Olad is on and the user chose it. It only shows words to copy, and never taps or types. All of this is on the main thread, except the question to Olad.
 */
final class Help {
  private static final int LEAST = 8;
  private final Hands h; private final Handler ui = new Handler(Looper.getMainLooper()); private final ExecutorService out = Executors.newSingleThreadExecutor(); private final Runnable now = this::look;
  private AccessibilityNodeInfo field; private String pkg = "", draft = "", asked = ""; private long last; private int turn; private boolean waiting; private View card;
  Help(Hands h) { this.h = h; }

  void event(AccessibilityEvent e) {
    int mode = Code.help(h); if (mode == Code.OFF || !h.on() || h.busy()) return; String p = String.valueOf(e.getPackageName()); int what = e.getEventType();
    if (Rules.never(p, h.getPackageName()) || Rules.everyTap(p) || p.contains("inputmethod")) { if (what == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && !p.contains("inputmethod") && !p.equals(h.getPackageName())) forget(); return; }
    if (what == AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED || what == AccessibilityEvent.TYPE_VIEW_FOCUSED) {
      AccessibilityNodeInfo n = e.getSource(); if (n == null || !n.isEditable() || n.isPassword() || Rules.search(h.meaning(n))) return; String t = n.isShowingHintText() ? "" : Hands.str(n.getText());
      if (what == AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED && t.isEmpty() && draft.length() > 11 && p.equals(pkg)) Code.learn(h, "Wrote: " + draft); // it was sent
      if (!t.equals(draft) || !p.equals(pkg)) hide(); field = n; draft = t; pkg = p; h.stay(); soon(t.isEmpty() ? 900 : 1300); return;
    }
    if (what == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && !p.equals(pkg)) { hide(); field = null; draft = ""; pkg = p; }
    if (mode == Code.EVERYTHING) { h.stay(); if (!ui.hasCallbacks(now)) soon(2500); }
  }
  private void soon(long ms) { ui.removeCallbacks(now); ui.postDelayed(now, ms); }
  /** Another app, Stop, or the choice changed: what was read so far is gone. */
  void forget() { ui.removeCallbacks(now); turn++; waiting = false; field = null; draft = ""; asked = ""; hide(); }

  private void look() {
    int mode = Code.help(h); if (mode == Code.OFF || !h.on() || h.busy()) return; long since = SystemClock.elapsedRealtime() - last; boolean typing = field != null && field.refresh() && field.isVisibleToUser() && field.isFocused();
    if (!typing) { field = null; draft = ""; if (mode != Code.EVERYTHING) return; } if (waiting || since < (typing ? 2500 : 20_000)) { soon(Math.max(700, (typing ? 2500 : 20_000) - since)); return; }
    AccessibilityNodeInfo r = h.getRootInActiveWindow(); String p = r == null ? "" : Hands.str(r.getPackageName()); if (r == null || Rules.everyTap(p) || !h.clean()) return;
    StringBuilder b = new StringBuilder(); if (!words(r, b, 0)) return; // a password field: nothing of this screen leaves the phone
    String screen = b.length() > 4000 ? b.substring(b.length() - 4000) : b.toString(), key = p + "\n" + draft + "\n" + (draft.length() < LEAST ? screen : ""); if (key.equals(asked) || draft.length() > 0 && draft.length() < LEAST || draft.isEmpty() && screen.length() < 20) return;
    asked = key; last = SystemClock.elapsedRealtime(); waiting = true; int mine = ++turn; String code = Code.of(h), had = draft; JSONObject q = new JSONObject();
    try { q.put("app", h.name(p)).put("draft", draft).put("screen", screen).put("learned", new JSONArray(Code.learned(h))); if (mode == Code.EVERYTHING) q.put("watch", typing ? "writing" : "screen"); } catch (JSONException e) { waiting = false; return; }
    out.execute(() -> { JSONObject a = null; try { a = ask(code, "write", q, 15_000); } catch (IOException | JSONException ignored) {} JSONObject got = a; ui.post(() -> { if (mine != turn) return; waiting = false; if (got != null && h.on() && !h.busy()) show(got, had, p); }); });
  }
  // The words on the screen. False when it has a password field.
  private boolean words(AccessibilityNodeInfo n, StringBuilder b, int deep) {
    if (n == null || !n.isVisibleToUser() || deep > 60 || b.length() > 20_000) return true; if (n.isPassword()) return false;
    if (!n.isEditable()) { String t = Hands.str(n.getText()); if (t.isEmpty() && n.getChildCount() == 0) t = Hands.str(n.getContentDescription()); if (!t.isEmpty()) b.append(t.length() > 600 ? t.substring(0, 600) : t).append('\n'); }
    for (int i = 0; i < n.getChildCount(); i++) if (!words(n.getChild(i), b, deep + 1)) return false; return true;
  }
  static JSONObject ask(String code, String what, JSONObject q, int wait) throws IOException, JSONException {
    HttpURLConnection c = (HttpURLConnection) new URL(Site.URL + "/api/bridge/" + what).openConnection();
    try {
      c.setRequestMethod("POST"); c.setConnectTimeout(8000); c.setReadTimeout(wait); c.setInstanceFollowRedirects(false); c.setDoOutput(true); c.setRequestProperty("Content-Type", "application/json"); c.setRequestProperty("X-Olad-Code", code);
      byte[] b = q.toString().getBytes(StandardCharsets.UTF_8); c.setFixedLengthStreamingMode(b.length); try (OutputStream o = c.getOutputStream()) { o.write(b); } if (c.getResponseCode() != 200) throw new IOException();
      ByteArrayOutputStream all = new ByteArrayOutputStream(); try (InputStream i = c.getInputStream()) { byte[] part = new byte[8192]; for (int n; (n = i.read(part)) > 0;) { all.write(part, 0, n); if (all.size() > 50_000) throw new IOException(); } } return new JSONObject(all.toString("UTF-8"));
    } finally { c.disconnect(); }
  }

  private void show(JSONObject a, String had, String p) {
    if (!a.optString("fact").isEmpty()) Code.learn(h, a.optString("fact")); if (!had.equals(draft)) return; // the user wrote on meanwhile
    String better = a.optString("better"), reply = a.optString("reply"), tip = a.optString("tip"), text = !better.isEmpty() ? better : !reply.isEmpty() ? reply : tip; if (text.isEmpty() || text.equals(had)) return; hide();
    LinearLayout b = new LinearLayout(h); b.setOrientation(LinearLayout.VERTICAL); b.setPadding(h.dp(16), h.dp(12), h.dp(12), h.dp(12)); b.setBackground(Bar.skin(h, 24)); b.setElevation(h.dp(10));
    LinearLayout top = new LinearLayout(h); top.setGravity(Gravity.CENTER_VERTICAL); TextView t = new TextView(h); t.setText(!better.isEmpty() ? "Better wording" : !reply.isEmpty() ? "You could reply" : "Olad noticed"); t.setTextColor(Bar.PALE); t.setTextSize(14); t.setTypeface(Bar.face(h, true)); top.addView(t, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
    top.addView(small("⧉  Copy", Bar.GO, v -> { h.getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Olad", text)); Toast.makeText(h, "Copied", Toast.LENGTH_SHORT).show(); hide(); })); View x = small("✕", Bar.CALM, v -> hide()); x.setContentDescription("Close"); top.addView(x); b.addView(top);
    TextView m = new TextView(h); m.setText(text); m.setTextColor(Bar.TEXT); m.setTextSize(18); m.setTypeface(Bar.face(h, false)); m.setLineSpacing(0, 1.18f); m.setMaxLines(6); m.setPadding(0, h.dp(6), h.dp(4), 0); b.addView(m);
    WindowManager.LayoutParams l = h.window(h.getResources().getDisplayMetrics().widthPixels - h.dp(24), Gravity.TOP | Gravity.CENTER_HORIZONTAL); l.y = h.dp(46); card = b; h.getSystemService(WindowManager.class).addView(b, l); ui.postDelayed(() -> { if (card == b) hide(); }, 25_000);
  }
  private Button small(String s, int color, View.OnClickListener l) { Button k = new Button(h); k.setText(s); k.setAllCaps(false); k.setTextSize(15); k.setTextColor(color == Bar.GO ? Bar.DARK : Color.WHITE); k.setBackground(Hands.round(color, h.dp(22))); k.setDefaultFocusHighlightEnabled(false); k.setMinWidth(0); k.setMinimumWidth(h.dp(48)); k.setMinHeight(0); k.setMinimumHeight(h.dp(44)); k.setPadding(h.dp(14), 0, h.dp(14), 0); k.setOnClickListener(l); LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT); p.leftMargin = h.dp(8); k.setLayoutParams(p); return k; }
  void hide() { if (card != null) { h.drop(card); card = null; } }
}
