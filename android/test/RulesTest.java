package ng.olad.phone;

/** java -cp classes ng.olad.phone.RulesTest: what Olad must ask about, and where it must stay out. */
public class RulesTest {
  private static int bad = 0;
  private static void is(boolean ok, String what) { if (!ok) { bad++; System.out.println("FAIL " + what); } }
  public static void main(String[] a) {
    for (String s : new String[] { "Send", "SEND", "com.whatsapp:id/send", "com.app:id/btnSend", "sendButton", "Pay ₦5,000", "Buy now", "Place order", "Delete", "Remove", "Log out", "Allow", "Post", "Share", "Call", "Continue", "", "   ", "Uninstall", "Confirm" }) is(Rules.ask(s), "asks before " + s);
    for (String s : new String[] { "Ada", "Settings", "Search", "Chats", "Next song", "Play", "Home", "Sender name", "Bookmarks", "Payday loans news" }) is(!Rules.ask(s), "does not ask before " + s);
    for (String s : new String[] { "com.gtbank.gtworldv1", "team.opay.pay", "com.transsnet.palmpay", "com.moniepoint.personal", "com.google.android.apps.walletnfcrel", "com.google.android.apps.authenticator2", "com.x8bit.bitwarden", "com.google.android.packageinstaller", "com.google.android.permissioncontroller", "ng.olad.phone", "", null }) is(Rules.never(s, "ng.olad.phone"), "stays out of " + s);
    for (String s : new String[] { "com.whatsapp", "com.google.android.youtube", "com.android.settings", "com.android.chrome", "com.facebook.katana", "com.android.contacts" }) is(!Rules.never(s, "ng.olad.phone"), "works in " + s);
    is(Rules.everyTap("com.android.settings") && Rules.everyTap("com.android.systemui") && Rules.everyTap("com.samsung.android.settings.x") && !Rules.everyTap("com.whatsapp"), "asks for every tap in the settings");
    is(Rules.search("Search settings") && Rules.search("Search or type URL") && !Rules.search("Message"), "knows a search field");
    is(Rules.big("Pay now") && Rules.big("btn_delete") && Rules.big("Place order") && !Rules.big("Send") && !Rules.big("Continue") && !Rules.big(""), "knows what costs money or takes away");
    is(Rules.find("https://www.youtube.com/results?search_query=x") && Rules.find("https://www.google.com/maps/search/x") && Rules.find("https://www.google.com/search?q=x") && !Rules.find("https://a.example/confirm?x=/search") && !Rules.find("https://a.example/?u=search"), "knows an address that only looks something up");
    for (String s : new String[] { "net.metaquotes.metatrader5 MetaTrader 5", "com.tradingview.tradingviewapp TradingView", "com.exness.android.pa Exness Trade", "com.deriv.app Deriv" }) is(Rules.deal(s, "Buy") && Rules.deal(s, "Sell by Market") && Rules.deal(s, "") && Rules.deal(s, "btn_close") && !Rules.deal(s, "Chart") && !Rules.deal(s, "EURUSD"), "asks before trades in " + s);
    is(Rules.deal("com.android.chrome Chrome", "Sell") && !Rules.deal("com.android.chrome Chrome", "Buy now") && !Rules.deal("com.whatsapp WhatsApp", "") && !Rules.deal("com.whatsapp WhatsApp", "Send"), "trades elsewhere");
    is("open WhatsApp".equals(Rules.called("Hey Olad, open WhatsApp")) && "what is the latest message?".equals(Rules.called("hello o'lad what is the latest message?")) && "open YouTube".equals(Rules.called("Hey, Ola. open YouTube")) && "".equals(Rules.called("Hey Olad!")) && "stop".equals(Rules.called("Olad stop")), "knows its name");
    for (String s : new String[] { "Hey, how are you?", "hello Adaobi, come here", "I told Olad to open it", "old lady on the bus", "Ola is coming today", "okay let us go", "hey all of you", "" }) is(Rules.called(s) == null, "was not called: " + s);
    is(Rules.wake("switch on my phone") && Rules.wake("wake up") && Rules.wake("Unlock my phone.") && Rules.wake("turn on the screen") && !Rules.wake("open phone settings") && !Rules.wake("turn on the light on my phone"), "knows when to wake the phone");
    for (String s : new String[] { "what is that", "What\u2019s this?", "what is the meaning of the word", "Google search the meaning of the word", "google it", "what does that mean", "who is she", "what is the latest message", "translate this", "what is on my screen" }) is(Rules.here(s), "asks about the screen: " + s);
    for (String s : new String[] { "open WhatsApp", "what is the capital of Ghana", "Google the meaning of ephemeral", "set an alarm for six", "play Burna Boy on YouTube" }) is(!Rules.here(s), "does not send the screen: " + s);
    is(Rules.go("open WhatsApp") && Rules.go("please play Burna Boy") && !Rules.go("how do I open this") && !Rules.go("search for the meaning of this word") && !Rules.go("Sum up what is on my screen."), "knows what leads away from the screen");
    is(Rules.halt("stop") && Rules.halt("Thank you.") && !Rules.halt("stop the music") && Rules.sleep("go to sleep") && Rules.sleep("turn yourself off") && !Rules.sleep("turn off wifi"), "knows when to stop");
    System.out.println(bad == 0 ? "Rules: all good" : bad + " wrong"); if (bad > 0) System.exit(1);
  }
}
