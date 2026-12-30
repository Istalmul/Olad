package ng.olad.phone;

import android.app.Activity;
import android.app.KeyguardManager;
import android.os.Bundle;

/** Turns the screen on when the user asks by voice, and lets Android ask for the fingerprint or the PIN. Olad never sees or keeps those. */
public class Wake extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); setShowWhenLocked(true); setTurnScreenOn(true); KeyguardManager k = getSystemService(KeyguardManager.class); if (!k.isKeyguardLocked()) { done(true); return; }
    k.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() { @Override public void onDismissSucceeded() { done(true); } @Override public void onDismissCancelled() { done(false); } @Override public void onDismissError() { done(false); } });
  }
  private void done(boolean open) { Hands h = Hands.me; if (h != null) h.voice.unlocked(open); finish(); overridePendingTransition(0, 0); }
}
