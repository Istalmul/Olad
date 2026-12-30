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
  /** When the phone asks: before each task and button that does something, only before paying and deleting, or never. Only the user's own finger changes it, because Olad does not work in this app. */
  static final int ALL = 0, BIG = 1, NEVER = 2;
  static int level(Context c) { return at(c).getInt("level", ALL); }
  static void level(Context c, int n) { at(c).edit().putInt("level", n).apply(); }
  /** Asks before Buy and Sell in trading apps, whatever the level is, until the user turns that off. */
  static boolean trades(Context c) { return at(c).getBoolean("trades", true); }
  static void trades(Context c, boolean on) { at(c).edit().putBoolean("trades", on).apply(); }
  static void keep(Context c) { of(c); at(c).edit().putBoolean("kept", true).apply(); }
  static boolean kept(Context c) { return at(c).getBoolean("kept", false); }
  static void forget(Context c) { at(c).edit().clear().commit(); }
}
