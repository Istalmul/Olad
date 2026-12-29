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
  static void keep(Context c) { of(c); at(c).edit().putBoolean("kept", true).apply(); }
  static boolean kept(Context c) { return at(c).getBoolean("kept", false); }
  static void forget(Context c) { at(c).edit().clear().commit(); }
}
