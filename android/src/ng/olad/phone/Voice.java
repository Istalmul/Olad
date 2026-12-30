package ng.olad.phone;

import android.app.KeyguardManager;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.os.PowerManager;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import android.view.Gravity;
import android.view.WindowManager;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Talking with Olad over any app: a tap on the eye opens a bar to write in, a tap on the microphone beside it or "Hey Olad, open WhatsApp" is for
 * speaking. Olad answers in the bar, and aloud if the user spoke and chose that. Runs only while Olad is on. Everything here is on the main thread, except the questions to Olad.
 */
final class Voice {
  static final int IDLE = 0, LISTENING = 1, THINKING = 2, SPEAKING = 3; private static final long LONG = 4 * 60_000L;
  private final Hands h; private final Handler ui = new Handler(Looper.getMainLooper()); private final ExecutorService out = Executors.newCachedThreadPool();
  private volatile int state = IDLE; private volatile boolean busy, next; private boolean noLive, noLang; // busy: the microphone belongs to the phone's speech service. next: the next sentence is meant for Olad
  private AudioFocusRequest focus; private TextToSpeech tts; private boolean speaks; private SpeechRecognizer ear, local; private Bar card; private boolean asks, typed; /* asks: the bar was opened from the eye, so everything asked in it is about the screen. typed: the last words were written, so the answer is not read aloud and stays */ private String id = "", asked = "", waiting = null; private int turn; private final List<JSONObject> past = new ArrayList<>(); private long lastSaid;
  private final Runnable late = () -> { if (state == THINKING) { id = ""; show("", "No answer came. Try again.", 6000); set(IDLE); } }, away = this::away, deaf = () -> { next = false; if (state == LISTENING) set(IDLE); };
  Voice(Hands h) { this.h = h; }

  /* ---- What is wrong, for the app's own screen. What was heard is kept only while that screen is open, and never saved. ---- */
  static volatile boolean watched; static volatile String wrong = "", last = ""; private boolean told;
  private static void note(String t) { if (watched) last = Hands.str(t); }
  static String report(Hands h) {
    if (h == null || !h.on()) return "Tap Turn on at the top. Then Olad can hear you."; if (!allowed(h)) return "Olad may not use the microphone. Allow it in the phone’s App info, under Permissions.";
    if (!wrong.isEmpty()) return "Problem: " + wrong; if (!Code.word(h)) return "Tap the microphone beside the eye and speak. For “Hey Olad”, turn it on above.";
    if (Ear.me == null) return "The microphone is off. Turn Olad off and on again."; if (Ear.talks) return "I hear you…"; if (last.isEmpty()) return "The microphone is on. Say “Hey Olad, open WhatsApp” to test it.";
    return "Last heard: “" + (last.length() > 120 ? last.substring(0, 120) + "…" : last) + "”" + (Rules.called(last) == null ? "\nThat did not start with “Hey Olad”." : "");
  }

  boolean on() { return h.on() && Code.voice(h) != Code.OFF; }
  int state() { return state; }
  boolean busyWith(String run) { return !run.isEmpty() && run.equals(id); }
  /** May the sentence catcher use the microphone now? */
  boolean open() { return on() && !busy && state != SPEAKING; }
  private void set(int s) { state = s; h.redraw(); if (card != null) card.pace(s); hold(s != IDLE); }
  // A video or music stops while the user and Olad talk, if its app follows Android's rules, and goes on after that.
  private void hold(boolean yes) {
    AudioManager m = h.getSystemService(AudioManager.class); if (yes && focus == null) { focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()).setOnAudioFocusChangeListener(c -> {}).build(); m.requestAudioFocus(focus); }
    else if (!yes && focus != null) { m.abandonAudioFocusRequest(focus); focus = null; }
  }

  /** Olad was turned on in its own screen, which is the moment when Android gives the microphone. */
  void start() {
    wrong = ""; told = false; if (!on() || !allowed(h)) return; Ear.stop(h); Ear.start(h);
    if (tts == null && Code.voice(h) == Code.ALOUD) tts = new TextToSpeech(h, ok -> ui.post(() -> { speaks = ok == TextToSpeech.SUCCESS && tts != null; if (!speaks) return;
      if (tts.setLanguage(Locale.getDefault()) < TextToSpeech.LANG_AVAILABLE) tts.setLanguage(Locale.US); tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
      tts.setOnUtteranceProgressListener(new UtteranceProgressListener() { @Override public void onStart(String u) {} @Override public void onDone(String u) { ui.postDelayed(() -> spoke(u), 350); } @Override public void onError(String u) { onDone(u); } @Override public void onStop(String u, boolean cut) {} }); }));
  }
  static boolean allowed(android.content.Context c) { return c.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED; }
  void stop() { asks = false; quiet(); if (!id.isEmpty()) hush(id); id = ""; waiting = null; past.clear(); drop(); state = IDLE; hold(false); Ear.stop(h); if (tts != null) { tts.shutdown(); tts = null; speaks = false; } if (local != null) { local.destroy(); local = null; } }
  /** The screen went dark. What was going on ends, and Olad waits for its name again. */
  void rest() { asks = false; waiting = null; quiet(); if (!id.isEmpty()) hush(id); id = ""; drop(); set(IDLE); }
  private void quiet() { turn++; ui.removeCallbacks(late); ui.removeCallbacks(deaf); next = false; busy = false; if (ear != null) { ear.destroy(); ear = null; } if (tts != null) tts.stop(); }

  /** A tap on the microphone: talk, or stop what is going on. */
  void tap() { if (state != IDLE) end(); else if (on()) { typed = false; if (card != null) card.type(false); listen(true); } }
  private void end() { quiet(); if (!id.isEmpty()) hush(id); id = ""; drop(); set(IDLE); }

  /* ---- Listening ---- */
  private void listen(boolean said) { // said: the card says so. After an answer, that stays on the card instead
    quiet(); set(LISTENING); if (said) show("", "I’m listening", 0); if (noLive || !SpeechRecognizer.isRecognitionAvailable(h)) { if (!Code.word(h) || Ear.me == null) { show("", "This phone has no speech service. Turn on “Hey Olad” in the Olad Phone app.", 7000); set(IDLE); return; } next = true; ui.postDelayed(deaf, 9000); return; }
    busy = true; int mine = turn; ui.postDelayed(() -> { if (mine != turn) return; ear = SpeechRecognizer.createSpeechRecognizer(h); Heard l = new Heard() {
      // Some speech services never say that they are finished. The microphone would stay taken, and Olad deaf.
      private final Runnable stuck = () -> onError(SpeechRecognizer.ERROR_SPEECH_TIMEOUT); void still() { ui.removeCallbacks(stuck); ui.postDelayed(stuck, 12_000); } { still(); }
      @Override public void onPartialResults(Bundle b) { still(); String t = best(b); if (mine == turn && !t.isEmpty()) show(t, "", 0); }
      @Override void end(String t, int error) {
        ui.removeCallbacks(stuck); if (mine != turn) return; if (ear != null) { ear.destroy(); ear = null; } busy = false; if (!t.isEmpty()) { wrong = ""; note(t); result(t); return; }
        if (error != 0 && error != SpeechRecognizer.ERROR_NO_MATCH && error != SpeechRecognizer.ERROR_SPEECH_TIMEOUT && !noLive && Code.word(h) && Ear.me != null) { noLive = true; listen(said); return; }
        if ((error == 12 || error == 13) && !noLang) { noLang = true; listen(said); return; } // the phone's language is not one that its speech service knows
        drop(); set(IDLE); String why = trouble(error); if (error != 0 && !why.isEmpty()) wrong = why; if (said) show("", why.isEmpty() ? "I did not hear anything. Tap the microphone and speak." : why, 6000);
      } }; ear.setRecognitionListener(l); ear.startListening(ask(noLang)); }, Code.word(h) ? 200 : 0); // the sentence catcher lets go of the microphone first
  }
  private static String trouble(int e) {
    switch (e) { case 0: case SpeechRecognizer.ERROR_NO_MATCH: case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: return ""; case SpeechRecognizer.ERROR_NETWORK: case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: case SpeechRecognizer.ERROR_SERVER: return "The phone’s speech service could not be reached. Check your internet connection.";
      case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: return "The phone’s speech service may not use the microphone. Allow it for Google in the phone’s settings, under Apps."; case SpeechRecognizer.ERROR_AUDIO: return "Another app has the microphone now."; case 12: case 13: return "The phone’s speech service does not know this language."; default: return "The phone’s speech service did not work (number " + e + ")."; }
  }
  private static Intent ask(boolean plain) { Intent i = ask(); if (plain) i.removeExtra(RecognizerIntent.EXTRA_LANGUAGE); return i; }
  private static Intent ask() { return new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag()).putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true).putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3); }
  private abstract static class Heard implements RecognitionListener {
    private boolean over; abstract void end(String t, int error); static String best(Bundle b) { ArrayList<String> l = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); return l == null || l.isEmpty() ? "" : Hands.str(l.get(0)); }
    private void once(String t, int e) { if (!over) { over = true; end(t, e); } }
    @Override public void onResults(Bundle b) { once(best(b), 0); } @Override public void onError(int e) { once("", e); }
    @Override public void onReadyForSpeech(Bundle b) {} @Override public void onBeginningOfSpeech() {} @Override public void onRmsChanged(float r) {} @Override public void onBufferReceived(byte[] b) {} @Override public void onEndOfSpeech() {} @Override public void onPartialResults(Bundle b) {} @Override public void onEvent(int t, Bundle b) {}
  }

  /* Three ways to turn a sentence into words: on the phone itself, the phone's usual speech service, and Olad's. The first that gives words
     is kept. Until then an empty answer counts for nothing, because some phones say that they can do it and then never do. */
  private int way = 0; private boolean sure;
  private boolean can(int w) { return w == 2 || Build.VERSION.SDK_INT >= 33 && (w == 0 ? SpeechRecognizer.isOnDeviceRecognitionAvailable(h) : SpeechRecognizer.isRecognitionAvailable(h)); }
  /** Someone near the phone said something (from Ear, on its own thread). */
  void clip(short[] pcm) { ui.post(() -> { if (open() && local == null) words(pcm, way); }); }
  private void words(short[] pcm, int w) { while (!can(w)) w++; if (w == 2) there(pcm); else here(pcm, w); }
  private void got(String t, int w) { way = w; sure = true; wrong = ""; note(t); overheard(t); }
  private void here(short[] pcm, int w) {
    if (local != null) return; ParcelFileDescriptor[] p; try { p = ParcelFileDescriptor.createPipe(); } catch (IOException e) { return; } boolean[] over = { false }; Intent i = ask(noLang).putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, w == 0).putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, p[0]).putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1).putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT).putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, Ear.RATE);
    Heard l = new Heard() { @Override void end(String t, int error) {
      if (over[0]) return; over[0] = true; if (local != null) { if (w == 0 && error == 13 && Build.VERSION.SDK_INT >= 33) try { local.triggerModelDownload(ask()); } catch (RuntimeException ignored) {} local.destroy(); local = null; } try { p[0].close(); } catch (IOException ignored) {}
      if (!on()) return; if (!t.isEmpty()) { got(t, w); return; } boolean broken = error != 0 && error != SpeechRecognizer.ERROR_NO_MATCH && error != SpeechRecognizer.ERROR_SPEECH_TIMEOUT;
      if (broken) { way = Math.max(way, w + 1); sure = false; } if (broken || !sure) words(pcm, w + 1);
    } };
    try { local = w == 0 ? SpeechRecognizer.createOnDeviceSpeechRecognizer(h) : SpeechRecognizer.createSpeechRecognizer(h); local.setRecognitionListener(l); local.startListening(i); } catch (RuntimeException e) { l.onError(-1); return; } ui.postDelayed(() -> l.onError(-1), 9000);
    out.execute(() -> { try (OutputStream o = new ParcelFileDescriptor.AutoCloseOutputStream(p[1])) { o.write(bytes(pcm, 0)); o.write(new byte[Ear.RATE]); } catch (IOException ignored) {} });
  }
  private void there(short[] pcm) {
    String code = Code.of(h); out.execute(() -> { JSONObject a; try { a = Help.ask(code, "hear", new JSONObject().put("wav", Base64.encodeToString(bytes(pcm, 44), Base64.NO_WRAP)).put("lang", Locale.getDefault().getLanguage()), 20_000); } catch (IOException | JSONException e) { a = null; } JSONObject r = a; ui.post(() -> {
      if (!on()) return; String t = r == null ? "" : Hands.str(r.optString("text")); if (!t.isEmpty()) { got(t, 2); return; }
      String why = r == null ? "Olad could not be reached. Check your internet connection." : r.optString("error"); if (why.isEmpty()) return; wrong = why;
      if (!told && r != null && state == IDLE && !dark()) { told = true; show("", why, 9000); } // once, and not for every sound in the room
    }); });
  }
  // The samples, with room for the head of a WAV file if it needs one.
  private static byte[] bytes(short[] pcm, int head) {
    ByteBuffer b = ByteBuffer.allocate(head + pcm.length * 2).order(ByteOrder.LITTLE_ENDIAN); if (head > 0) b.put("RIFF".getBytes()).putInt(36 + pcm.length * 2).put("WAVEfmt ".getBytes()).putInt(16).putShort((short) 1).putShort((short) 1).putInt(Ear.RATE).putInt(Ear.RATE * 2).putShort((short) 2).putShort((short) 16).put("data".getBytes()).putInt(pcm.length * 2);
    b.asShortBuffer().put(pcm); return b.array();
  }
  /** Only what starts with Olad's name counts, or what follows right after it was called. The rest is forgotten here. */
  void overheard(String t) {
    if (card != null && card.writing()) return; if (!on() || state == SPEAKING || busy) return; String rest = Rules.called(t); boolean mine = next && state == LISTENING; if (rest == null && !mine) return; if (rest == null) rest = t;
    if (rest.isEmpty()) { if (state == THINKING) return; if (dark()) { wake(""); return; } listen(true); return; } next = false; ui.removeCallbacks(deaf); if (state == THINKING && !Rules.halt(rest)) end(); typed = false; heard(rest);
  }

  /** Words said right to the microphone. The user may still have said Olad's name first. */
  private void result(String t) { typed = false; String rest = Rules.called(t); if (rest == null) heard(t); else if (rest.isEmpty()) listen(true); else heard(rest); }
  /** Only for the tests: words as if someone had spoken them, to whichever of the two has the microphone. */
  void spokenIn(String t) { if (busy) { quiet(); result(t); } else overheard(t); }

  /* ---- Doing it ---- */
  private boolean dark() { return h.getSystemService(KeyguardManager.class).isKeyguardLocked() || !h.getSystemService(PowerManager.class).isInteractive(); }
  void heard(String words) {
    h.stay(); if (Rules.halt(words)) { end(); return; } if (Rules.sleep(words)) { h.off("You turned it off by voice"); return; }
    if (dark()) { wake(Rules.wake(words) ? "" : words); return; } if (Rules.wake(words)) { say("", "Your phone is open.", true); return; }
    quiet(); if (!id.isEmpty()) hush(id); boolean wrote = typed, had = card != null; StringBuilder b = new StringBuilder(); java.security.SecureRandom r = new java.security.SecureRandom(); for (int i = 0; i < 24; i++) b.append("abcdefghijkmnpqrstuvwxyz23456789".charAt(r.nextInt(32)));
    String run = id = b.toString(), code = Code.of(h); asked = words; boolean here = Rules.here(words) || (asks || wrote) && !Rules.go(words); asks = false; if (here || wrote) drop(); else show(words, "", 2500); set(THINKING); ui.postDelayed(late, LONG); if (SystemClock.elapsedRealtime() - lastSaid > 10 * 60_000L) past.clear();
    JSONObject q = new JSONObject(); try { q.put("id", run).put("words", words).put("past", new JSONArray(past)).put("zone", TimeZone.getDefault().getID()).put("aloud", !wrote && Code.voice(h) == Code.ALOUD).put("typed", wrote); } catch (JSONException ignored) {}
    out.execute(() -> { if (here) { SystemClock.sleep(wrote ? 400 : had ? 220 : 0); /* the bar and its keyboard go away first */ JSONObject x = h.glance(); if (x != null) try { q.put("screen", x); } catch (JSONException ignored) {} if (!wrote) ui.post(() -> { if (run.equals(id) && state == THINKING) show(words, "", 2500); }); } // the card would hide a part of the screen
      // Olad takes the words within a second. An old connection can be dead without the phone knowing, such as after a change from Wi-Fi to mobile data, so the
      // same request then goes again on a new one. Its number keeps it from being done twice.
      JSONObject a = null; for (int wait : new int[] { 6000, 30_000 }) try { a = Help.ask(code, "say", q, wait); break; } catch (IOException | JSONException e) { android.util.Log.w("Olad", "The words did not arrive", e); } JSONObject got = a; ui.post(() -> {
      if (!run.equals(id)) return; if (got == null) answer(run, "Olad could not be reached. Check your internet connection."); else if (got.has("error")) answer(run, got.optString("error")); else if (got.has("page")) {
        id = ""; ui.removeCallbacks(late); drop(); set(IDLE); try { h.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Site.URL + "/#say=" + run)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (android.content.ActivityNotFoundException e) { show("", "This phone has no browser to open Olad in.", 6000); } }
    }); });
  }
  private void hush(String run) { String code = Code.of(h); out.execute(() -> { try { Help.ask(code, "hush", new JSONObject().put("id", run), 10_000); } catch (IOException | JSONException ignored) {} }); }
  /** The reply to a spoken task is finished. */
  void answer(String run, String text) {
    if (!run.equals(id)) return; id = ""; ui.removeCallbacks(late); lastSaid = SystemClock.elapsedRealtime(); try { past.add(new JSONObject().put("u", asked).put("a", text)); } catch (JSONException ignored) {} while (past.size() > 6) past.remove(0); say(asked, text, true);
  }
  /** Shows it, and says it aloud if the user wants both to talk. "more": then the user can go on without calling Olad again. */
  void say(String heard, String text, boolean more) {
    boolean aloud = !typed && Code.voice(h) == Code.ALOUD && speaks; show(heard, text, aloud || typed ? 0 : Math.min(30_000, 5000 + text.length() * 60L)); if (!aloud) { set(id.isEmpty() ? IDLE : THINKING); return; }
    int max = TextToSpeech.getMaxSpeechInputLength() - 1; set(SPEAKING); String u = (more ? "more " : "one ") + ++turn;
    if (tts.speak(text.length() > max ? text.substring(0, max) : text, TextToSpeech.QUEUE_FLUSH, null, u) != TextToSpeech.SUCCESS) spoke(u); else ui.postDelayed(() -> spoke(u), 7000 + text.length() * 120L); // a voice that never ends must not keep the microphone closed
  }
  private void spoke(String u) { if (!on() || state != SPEAKING || !u.endsWith(" " + turn)) return; if (!id.isEmpty()) { drop(); set(THINKING); return; } set(IDLE); ui.postDelayed(away, 6000); if (u.startsWith("more ") && !dark()) listen(false); }

  /* ---- A dark or locked phone ---- */
  private void wake(String words) { waiting = words; ui.removeCallbacks(forget); ui.postDelayed(forget, 90_000); set(IDLE); h.startActivity(new Intent(h, Wake.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION)); if (h.getSystemService(KeyguardManager.class).isKeyguardSecure() && h.getSystemService(KeyguardManager.class).isKeyguardLocked()) say("", "Unlock your phone, and I go on.", false); }
/** The phone is open. Android tells this in two ways, and on some phones only one of them works, so the words wait for the first and are done once. */
  void unlocked() { ui.postDelayed(() -> { String w = waiting; if (!on() || w == null || dark()) return; waiting = null; ui.removeCallbacks(forget); if (w.isEmpty()) listen(true); else heard(w); }, 700); }
  private final Runnable forget = () -> waiting = null; // someone who unlocks the phone much later wants something else

  /* ---- The bar ---- */
  /** A tap on the eye. sees: what the user reads about the screen below, before they ask. */
  void ask(String sees) {
    if (dark()) return; if (state == LISTENING || state == SPEAKING) end(); drop(); asks = true; make();
    String to = Locale.getDefault().getDisplayLanguage(Locale.ENGLISH); card.ask(sees, new String[][] { { "What is this?", "What is this on my screen?" }, { "Explain", "Explain what is on my screen in simple words." }, { "Sum up", "Sum up what is on my screen." }, { "Translate", "Translate what is on my screen into " + (to.isEmpty() ? "English" : to) + "." }, { "Write a reply", "Write a reply to the last message on my screen. Only show it to me, do not type or send it." } }, this::wrote, () -> h.off("You turned it off"));
  }
  private void wrote(String words) { typed = true; heard(words); }
  boolean writing() { return card != null && card.writing(); }
  // It closes by itself, but not while the user writes in it.
  private void away() { if (writing()) ui.postDelayed(away, 10_000); else drop(); }
  private void focus(Bar b, boolean yes) {
    if (card != b) return; ui.removeCallbacks(away); if (!yes && state == IDLE && !typed) ui.postDelayed(away, 30_000); WindowManager.LayoutParams l = (WindowManager.LayoutParams) b.getLayoutParams(); int f = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE; l.flags = yes ? l.flags & ~f : l.flags | f; h.getSystemService(WindowManager.class).updateViewLayout(b, l);
  }
  private void make() {
    Bar[] me = { null }; Bar b = me[0] = new Bar(h, () -> { if (state == SPEAKING || state == LISTENING) end(); else drop(); }); b.onTouch(() -> { ui.removeCallbacks(away); if (state == IDLE && !typed) ui.postDelayed(away, 30_000); });
    b.writes(this::wrote, on() ? this::tap : null, yes -> focus(me[0], yes), h::keys); b.onCopy(() -> { h.getSystemService(android.content.ClipboardManager.class).setPrimaryClip(android.content.ClipData.newPlainText("Olad", shown)); android.widget.Toast.makeText(h, "Copied", android.widget.Toast.LENGTH_SHORT).show(); });
    WindowManager.LayoutParams l = h.window(h.getResources().getDisplayMetrics().widthPixels - h.dp(16), Gravity.TOP | Gravity.CENTER_HORIZONTAL); l.flags |= WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH; l.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING; card = b; h.getSystemService(WindowManager.class).addView(b, l); b.enter(); h.redraw();
  }
  private String shown = "";
  private void show(String heard, String text, long ms) {
    ui.removeCallbacks(away); if (heard.isEmpty() && text.isEmpty()) { drop(); return; } if (card == null) make(); shown = text;
    boolean call = heard.isEmpty() && text.equals("I’m listening"); card.set(state, call ? text : heard.isEmpty() ? "Olad" : heard, call ? "" : text, "");
    WindowManager.LayoutParams l = (WindowManager.LayoutParams) card.getLayoutParams(); int f = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED; l.flags = dark() ? l.flags | f : l.flags & ~f; h.getSystemService(WindowManager.class).updateViewLayout(card, l); if (ms > 0) ui.postDelayed(away, ms);
  }
  private void drop() {
    ui.removeCallbacks(away); Bar b = card; if (b == null) return; b.type(false); card = null; h.leave(b); h.redraw();
  }
  android.view.View card() { return card; }
}
