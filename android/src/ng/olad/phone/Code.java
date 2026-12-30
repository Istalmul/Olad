package ng.olad.phone;

import android.content.Context;
import android.content.SharedPreferences;
import java.security.SecureRandom;

/** The secret that joins this phone to one Olad account. It is made here and leaves the phone only when the user connects. */
final class Code {
  private Code() {}
  private static SharedPreferences at(Context c) { return c.getSharedPreferences("olad", Context.MODE_PRIVATE); }
  static synchronized String of(Context c) {
    String s = at(c).getString("code", ""); if (s.length() == 40) return s;
    SecureRandom r = new SecureRandom(); StringBuilder b = new StringBuilder(); for (int i = 0; i < 40; i++) b.append("abcdefghijkmnpqrstuvwxyz23456789".charAt(r.nextInt(32)));
    at(c).edit().putString("code", b.toString()).commit(); return b.toString();
  }
  /** When the phone asks: before each task and button that does something, only before paying, trading and deleting, or never. Only the user's own finger changes it, because Olad does not work in this app. */
  static final int ALL = 0, BIG = 1, NEVER = 2;
  static int level(Context c) { return at(c).getInt("level", ALL); }
  static void level(Context c, int n) { at(c).edit().putInt("level", n).apply(); }
  /** Writing help: none, while the user writes, or at every screen. Off until the user turns it on. */
  static final int OFF = 0, WRITING = 1, EVERYTHING = 2; private static final int KEEP = 40;
  static int help(Context c) { return at(c).getInt("help", OFF); }
  static void help(Context c, int n) { at(c).edit().putInt("help", n).apply(); }
  /** What Olad learned about how the user writes. It stays on this phone, and the newest go along with a question. Long numbers are left out. */
  static java.util.List<String> learned(Context c) { java.util.List<String> l = new java.util.ArrayList<>(); try { org.json.JSONArray a = new org.json.JSONArray(at(c).getString("learned", "[]")); for (int i = 0; i < a.length(); i++) l.add(a.getString(i)); } catch (org.json.JSONException ignored) {} return l; }
  static void learned(Context c, java.util.List<String> l) { at(c).edit().putString("learned", new org.json.JSONArray(l).toString()).apply(); }
  static void learn(Context c, String s) { s = Rules.quiet(s); if (s.length() > 200) s = s.substring(0, 200); java.util.List<String> l = learned(c); l.remove(s); l.add(s); while (l.size() > KEEP) l.remove(0); learned(c, l); }
  /** Voice: none, the user talks and Olad answers in text, or both talk. "word": the microphone also waits for "Hey Olad". */
  static final int TEXT = 1, ALOUD = 2;
  static int voice(Context c) { return at(c).getInt("voice", OFF); }
  static void voice(Context c, int n) { at(c).edit().putInt("voice", n).apply(); }
  static boolean word(Context c) { return voice(c) != OFF && at(c).getBoolean("word", false); }
  static void word(Context c, boolean yes) { at(c).edit().putBoolean("word", yes).apply(); }
  /** The user tapped Turn on, and something was still missing. Valid for ten minutes. */
  static void wish(Context c, boolean yes) { at(c).edit().putLong("wish", yes ? System.currentTimeMillis() : 0).commit(); }
  static boolean wished(Context c) { long ago = System.currentTimeMillis() - at(c).getLong("wish", 0); return ago >= 0 && ago < 600_000; }
  static void keep(Context c) { of(c); at(c).edit().putBoolean("kept", true).apply(); }
  static boolean kept(Context c) { return at(c).getBoolean("kept", false); }
  static void forget(Context c) { at(c).edit().clear().commit(); }
}
