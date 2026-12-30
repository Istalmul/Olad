package ng.olad.phone;

import java.util.regex.Pattern;

/** What Olad never touches, and what it asks about first. Plain Java, so that it can be tested without a phone. */
final class Rules {
  private Rules() {}
  // Money, passwords, installing apps and giving rights: the user does these alone.
  private static final Pattern NEVER = Pattern.compile("bank|wallet|opay|palmpay|moniepoint|kuda|paystack|flutterwave|paypal|venmo|cashapp|revolut|monzo|chime|coinbase|binance|bybit|luno|metamask|crypto|trustwallet|authenticator|authy|1password|onepassword|bitwarden|lastpass|dashlane|keepass|packageinstaller|permissioncontroller|credentialmanager|keyguard|firstbank|gtbank|gtworld|zenith|accessmobile|ubamobile|fcmb|fidelity|stanbic|sterling|wema|alat|carbon|piggyvest|cowrywise", Pattern.CASE_INSENSITIVE);
  // Buttons that send, pay, delete or agree to something.
  private static final Pattern ASK = Pattern.compile("\\b(send|sent?d|pay|buy|purchase|order|checkout|check out|place|book|reserve|transfer|withdraw|top ?up|subscribe|donate|bid|post|publish|share|tweet|reply|submit|confirm|accept|agree|allow|approve|authori[sz]e|delete|remove|clear|erase|discard|reset|format|uninstall|install|block|report|leave|unfollow|call|dial|video call|voice call|log ?out|sign ?out|deactivate|turn off|save password|continue|finish|done|yes|ok|envoyer|payer|supprimer|enviar|pagar|eliminar|senden|kaufen)\\b", Pattern.CASE_INSENSITIVE);
  // Of those, the ones that cost money or take something away. Someone who wants fewer questions is still asked about these.
  private static final Pattern BIG = Pattern.compile("\\b(pay|buy|purchase|order|checkout|check out|transfer|withdraw|top ?up|subscribe|donate|bid|delete|remove|clear|erase|reset|format|uninstall|install|deactivate|payer|supprimer|pagar|eliminar|kaufen)\\b", Pattern.CASE_INSENSITIVE);
  private static final Pattern LOOK = Pattern.compile("^https://[^/?#]+/([\\w-]+/){0,2}(search|results|maps|watch)\\b", Pattern.CASE_INSENSITIVE);
  private static final Pattern FIND = Pattern.compile("search|find|url|address|query|zoek|cherch|buscar", Pattern.CASE_INSENSITIVE);

  // Apps for trading, by their package or name, and the buttons there that open, change or close a trade.
  private static final Pattern MARKET = Pattern.compile("trad(e|ing)|forex|\\bfx|fxt|metaquotes|exness|deriv|octa|hfm|hotforex|etoro|iq ?option|pocket ?option|quotex|olymp|expert ?option|broker|invest|stocks?\\b|bamboo|risevest|trove|chaka", Pattern.CASE_INSENSITIVE);
  private static final Pattern DEAL = Pattern.compile("\\b(buy|sell|long|short|up|down|higher|lower|call|put|rise|fall|matches|differs|place|open position|close|order|execute|confirm|accept|modify|deposit|withdraw|one ?click)\\b", Pattern.CASE_INSENSITIVE), SELL = Pattern.compile("\\b(sell|go long|go short|close (all )?positions?)\\b", Pattern.CASE_INSENSITIVE);
  static boolean market(String app) { return app != null && MARKET.matcher(app).find(); }
  /** A tap that may trade. In a trading app, a button without a name could be one too. */
  static boolean deal(String app, String label) { String s = plain(label); return SELL.matcher(s).find() || market(app) && (s.isEmpty() || DEAL.matcher(s).find()); }

  // "Hey Olad" as speech recognition writes it. The name alone counts only as the first word.
  private static final Pattern NAME = Pattern.compile("^\\W*(?:(?:hey|hay|hi|hello|ok|okay|yo|ey|a)\\W+(?:o\\W?lad|oh? lad|olard|olat|olah?|ollad|allad|aulad|olap|ola[bd]s?|old lad|all ad|o'lad|olaide|oled|olud|allard|holad)|o\\W?lad|oh lad|ollad|o'lad)\\b[\\s,.!?:;-]*(.*)$", Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
  private static final Pattern HALT = Pattern.compile("^(please )?(stop|cancel|never ?mind|be quiet|shut up|stop (it|that|talking)|that'?s (all|enough|it)|no thanks?( you)?|thank(s| you)( so much| very much)?)[.! ]*$", Pattern.CASE_INSENSITIVE), SLEEP = Pattern.compile("^(please )?(go to sleep|good ?bye|(turn|switch) (yourself|olad) off|(turn|switch) off (olad|yourself))[.! ]*$", Pattern.CASE_INSENSITIVE);
  private static final Pattern WAKE = Pattern.compile("^(please |can you |could you )*(wake( up)?|(switch|turn|power|put) on|unlock|open|light up)( up)? ?((my|the|this) )?(phone|screen|display)( up| on)?( please)?[.! ]*$|^(please )?wake up[.! ]*$|^(switch|turn|put) (my|the) (phone|screen) on[.! ]*$", Pattern.CASE_INSENSITIVE);
  private static final Pattern HERE = Pattern.compile("\\b(this|that|these|those) (word|phrase|sentence|name|song|thing|person|man|woman|guy|girl|place|product|text|post|video|picture|photo|image|comment|message|page|app|chart|one)s?\\b|\\bthe (word|phrase|sentence|text|post|video|picture|photo|image|caption|comment)s?\\b|\\b(my|the|this) screen\\b"
    + "|\\b(what|who|where|which|how much)('?s| is| are| was| does| do| did)? (that|this|these|those|it|he|she|they)\\b|\\b(google|search|translate|read|explain|define|summari[sz]e|meaning|look up|about|answer|reply to|mean)( of| for| up| me| by)? (it|this|that|these|those)\\b|\\b(latest|last|newest|new|recent) (message|chat|reply|text|comment)s?\\b|\\b(am i|i am|i'm|can you) (seeing|see|looking at|watching|reading)\\b", Pattern.CASE_INSENSITIVE);
  private static final Pattern GO = Pattern.compile("^(please |can you |could you |just )*(open|launch|start|go to|google|search (google|youtube|the web|the internet|online) for|play|call|turn (on|off)|switch (on|off)|set)\\b", Pattern.CASE_INSENSITIVE);
  /** A question about what is on the screen now. Only then the screen goes along with the words. */
  static boolean here(String t) { return HERE.matcher(t.replace('\u2019', '\'')).find(); }
  /** Words that lead away from this screen, such as "open WhatsApp". */
  static boolean go(String t) { return GO.matcher(t).find() && !here(t); }
  /** What was said after Olad's name. Null when it was not called. */
  static String called(String t) { java.util.regex.Matcher m = NAME.matcher(t == null ? "" : t.replace('\u2019', '\'')); return m.matches() ? m.group(1).trim() : null; }
  static boolean halt(String t) { return HALT.matcher(t.replace('\u2019', '\'')).matches(); }
  static boolean sleep(String t) { return SLEEP.matcher(t).matches(); }
  static boolean wake(String t) { return WAKE.matcher(t).matches(); }

  static boolean never(String pkg, String own) { return pkg == null || pkg.isEmpty() || pkg.equals(own) || NEVER.matcher(pkg).find(); }
  /** Settings and the panel at the top of the phone can turn off its protections, so every tap there is asked. */
  static boolean everyTap(String pkg) { return pkg != null && (pkg.contains("settings") || pkg.equals("com.android.systemui")); }
  /** A button without a name could be anything, so it counts as one to ask about. */
  static boolean ask(String label) { String s = plain(label); return s.isEmpty() || ASK.matcher(s).find(); }
  static boolean big(String label) { return BIG.matcher(plain(label)).find(); }
  /** An address that only looks something up. */
  static boolean find(String url) { return LOOK.matcher(url).find(); }
  static boolean search(String label) { return FIND.matcher(plain(label)).find(); }
  /** Card, phone and code numbers are not kept. */
  static String quiet(String s) { return s.replaceAll("\\d[\\d .\\-]{2,}\\d", "…").trim(); }
  /** "com.whatsapp:id/send_btn" and "sendButton" become words. */
  static String plain(String s) { return s == null ? "" : s.replaceAll("^.*:id/", "").replaceAll("([a-z])([A-Z])", "$1 $2").replaceAll("[_\\-./]+", " ").trim(); }
}
