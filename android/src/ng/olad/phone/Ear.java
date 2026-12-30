package ng.olad.phone;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;

/**
 * The microphone while voice is on. Android only lets an app listen behind other apps when it shows a notification for it, which this
 * service does. It waits for someone to speak, keeps that sentence in memory, and gives it to Voice. Nothing is saved.
 */
public class Ear extends Service {
  private static final String BUSY = "Another app has the microphone now."; static final int RATE = 16_000, FRAME = RATE * 30 / 1000, MOST = RATE * 10;
  static volatile Ear me; static volatile boolean talks; private volatile boolean run; private PowerManager.WakeLock awake;
  static void start(Context c) { try { c.startForegroundService(new Intent(c, Ear.class)); } catch (RuntimeException e) { android.util.Log.w("Olad", "The microphone could not start", e); Voice.wrong = "Android did not let the microphone start. Open this screen, and turn Olad off and on."; } }
  static void stop(Context c) { c.stopService(new Intent(c, Ear.class)); }

  @Override public IBinder onBind(Intent i) { return null; }
  @Override public int onStartCommand(Intent i, int flags, int id) {
    if (i != null && "off".equals(i.getAction())) { Hands h = Hands.me; if (h != null) h.off("Turned off"); stopSelf(); return START_NOT_STICKY; }
    NotificationManager m = getSystemService(NotificationManager.class); m.createNotificationChannel(new NotificationChannel("voice", "Voice", NotificationManager.IMPORTANCE_LOW)); boolean word = Code.word(this);
    PendingIntent off = PendingIntent.getService(this, 1, new Intent(this, Ear.class).setAction("off"), PendingIntent.FLAG_IMMUTABLE), open = PendingIntent.getActivity(this, 2, new Intent(this, Main.class), PendingIntent.FLAG_IMMUTABLE);
    Notification n = new Notification.Builder(this, "voice").setSmallIcon(R_MARK(this)).setContentTitle(word ? "Olad is listening for “Hey Olad”" : "You can talk to Olad").setContentText(word ? "The microphone is on." : "Tap the microphone at the top of the screen.").setContentIntent(open).setOngoing(true).addAction(new Notification.Action.Builder(null, "Turn off", off).build()).build();
    try { startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE); } catch (RuntimeException e) { android.util.Log.w("Olad", "The microphone is not allowed now", e); Voice.wrong = "Android did not let the microphone start. Open this screen, and turn Olad off and on."; stopSelf(); return START_NOT_STICKY; }
    if (Hands.me == null || !Hands.me.on()) { stopSelf(); return START_NOT_STICKY; }
    me = this; if (word && !run) { run = true; awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "olad:voice"); awake.acquire(); new Thread(this::hear, "ear").start(); } return START_NOT_STICKY;
  }
  private static int R_MARK(Context c) { return c.getResources().getIdentifier("mark", "drawable", c.getPackageName()); }
  @Override public void onDestroy() { run = false; if (me == this) me = null; if (awake != null && awake.isHeld()) awake.release(); super.onDestroy(); }

  // Someone speaks when it is clearly louder than the room was before. A sentence ends after a short silence.
  private void hear() {
    AudioRecord rec = null; short[] f = new short[FRAME], said = new short[MOST]; int n = 0, loud = 0, still = 0; double room = 200; boolean talking = false; long wait = 0;
    try {
      while (run) {
        Hands h = Hands.me; if (h == null || !h.on()) break;
        if (!h.voice.open()) { if (rec != null) { rec.release(); rec = null; } n = loud = still = 0; talking = talks = false; SystemClock.sleep(80); continue; } // Olad speaks, or the phone's own speech service has the microphone
        if (rec == null) {
          if (SystemClock.elapsedRealtime() < wait) { SystemClock.sleep(200); continue; }
          try { rec = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(RATE, AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT))); rec.startRecording(); if (rec.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) throw new IllegalStateException(); }
          catch (IllegalArgumentException | IllegalStateException | SecurityException e) { if (rec != null) rec.release(); rec = null; wait = SystemClock.elapsedRealtime() + 5000; Voice.wrong = BUSY; continue; }
        }
        if (Voice.wrong.equals(BUSY)) Voice.wrong = ""; int got = rec.read(f, 0, FRAME); if (got <= 0) { rec.release(); rec = null; wait = SystemClock.elapsedRealtime() + 2000; continue; }
        double sum = 0; for (int i = 0; i < got; i++) sum += (double) f[i] * f[i]; double level = Math.sqrt(sum / got); boolean is = level > Math.max(140, room * 2.4);
        if (!talking) {
          room = level < room ? room * .9 + level * .1 : Math.min(room * 1.004 + .1, 4000);
          int keep = RATE / 2; if (n + got > keep) { int drop = n + got - keep; System.arraycopy(said, drop, said, 0, n - drop); n -= drop; } // the half second before counts too
          System.arraycopy(f, 0, said, n, got); n += got; loud = is ? loud + 1 : Math.max(0, loud - 1); if (loud >= 4) { talking = talks = true; still = 0; } continue;
        }
        int fit = Math.min(got, MOST - n); System.arraycopy(f, 0, said, n, fit); n += fit; still = is ? 0 : still + 1;
        if (still * 30 >= 600 || n >= MOST) { if (n > RATE * 3 / 4) h.voice.clip(java.util.Arrays.copyOf(said, n)); n = loud = still = 0; talking = talks = false; }
      }
    } finally { talks = false; if (rec != null) rec.release(); }
  }
}
