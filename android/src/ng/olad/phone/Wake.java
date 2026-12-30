package ng.olad.phone;

import android.app.Activity;
import android.app.KeyguardManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;

/** Turns the screen on when the user asks by voice, and lets Android ask for the fingerprint or the PIN. Olad never sees or keeps those. */
public class Wake extends Activity {
  private final Handler ui = new Handler(Looper.getMainLooper());
  @Override protected void onCreate(Bundle b) { super.onCreate(b); setShowWhenLocked(true); setTurnScreenOn(true); lit(30); }
  @Override protected void onDestroy() { ui.removeCallbacksAndMessages(null); super.onDestroy(); }
  /** The screen only turns on once this is really showing, so it must not close before that, even when nothing is locked. */
  private void lit(int tries) { if (getSystemService(PowerManager.class).isInteractive()) ui.postDelayed(this::open, 200); else if (tries > 0) ui.postDelayed(() -> lit(tries - 1), 100); else done(false); }
  private void open() {
    KeyguardManager k = getSystemService(KeyguardManager.class); if (!k.isKeyguardLocked()) { done(true); return; }
    k.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() { @Override public void onDismissSucceeded() { done(true); } @Override public void onDismissCancelled() { done(false); } @Override public void onDismissError() { done(false); } });
  }
  private void done(boolean open) { Hands h = Hands.me; if (h != null && open) h.voice.unlocked(); finish(); overridePendingTransition(0, 0); }
}
