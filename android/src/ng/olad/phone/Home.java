package ng.olad.phone;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Binder;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Parcel;
import android.os.RemoteException;
import android.view.Gravity;
import android.widget.FrameLayout;

/**
 * What opens from the Olad icon: the chat, on the whole screen. The page runs in the phone's own browser as a "trusted web activity", so the login,
 * "Continue with Google", uploads, downloads and notifications work as they do there. The browser hides its address bar because Olad's site names this app
 * and its key in /.well-known/assetlinks.json. A browser that cannot do this opens the page as usual.
 */
public class Home extends Activity {
  private static final String TABS = "android.support.customtabs.", SERVICE = TABS + "ICustomTabsService", CALLBACK = TABS + "ICustomTabsCallback";
  private final Handler ui = new Handler(Looper.getMainLooper()); private boolean gone, asked; private ServiceConnection line;

  static Intent at(Context c, String more) { return new Intent(c, Home.class).setData(Uri.parse(Site.URL + "/" + more)); }
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); FrameLayout f = new FrameLayout(this); f.setBackgroundColor(0xFF0D0D0D); Eye e = new Eye(this); e.setScaleX(2.4f); e.setScaleY(2.4f); int s = Math.round(48 * getResources().getDisplayMetrics().density); f.addView(e, new FrameLayout.LayoutParams(s, s, Gravity.CENTER)); f.setClipChildren(false); setContentView(f);
    if (b != null && b.getBoolean("gone")) { gone = true; return; } open();
  }
  @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); b.putBoolean("gone", gone); }
  // Back from the chat ends the app, as in any other.
  @Override protected void onRestart() { super.onRestart(); if (gone) finish(); }
  @Override protected void onResume() { super.onResume(); if (gone && asked) finish(); asked = gone; }
  @Override protected void onDestroy() { ui.removeCallbacksAndMessages(null); if (line != null) try { unbindService(line); } catch (IllegalArgumentException ignored) {} super.onDestroy(); }

  /** The browser that can show Olad on the whole screen: the user's own if it can, or else another one. */
  static String browser(Context c) {
    String first = null, mine = null; ResolveInfo r = c.getPackageManager().resolveActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com")).addCategory(Intent.CATEGORY_BROWSABLE), 0); if (r != null) mine = r.activityInfo.packageName;
    for (ResolveInfo s : c.getPackageManager().queryIntentServices(new Intent(TABS + "action.CustomTabsService").addCategory("androidx.browser.trusted.category.TrustedWebActivities"), 0)) { String p = s.serviceInfo.packageName; if (p.equals(mine)) return p; if (first == null || p.equals("com.android.chrome")) first = p; } return first;
  }
  private Uri page() { Uri u = getIntent().getData(); String s = u == null ? "" : u.toString(); if (!s.startsWith(Site.URL + "/")) s = Site.URL + "/"; if (s.indexOf('#') < 0 && !Code.kept(this)) s += "#eye=" + Code.of(this); /* until this phone is joined, so that one tap in the page can do it */ int cut = s.indexOf('#'); return Uri.parse((cut < 0 ? s : s.substring(0, cut)) + "?app=" + version() + (cut < 0 ? "" : s.substring(cut))); }
  private long version() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode(); } catch (android.content.pm.PackageManager.NameNotFoundException e) { return 1; } }

  private void open() {
    String b = browser(this); if (b == null) { plain(); return; }
    line = new ServiceConnection() { @Override public void onServiceConnected(ComponentName n, IBinder s) { go(b, s); } @Override public void onServiceDisconnected(ComponentName n) {} };
    if (!bindService(new Intent(TABS + "action.CustomTabsService").setPackage(b), line, Context.BIND_AUTO_CREATE | Context.BIND_IMPORTANT)) { plain(); return; } ui.postDelayed(() -> go(b, null), 4000);
  }
  // The browser wants a session first, to know which app is asking.
  private void go(String b, IBinder s) {
    if (gone || isFinishing()) return; Binder me = new Quiet(); boolean ok = s != null && call(s, 1, p -> p.writeLong(0)) && call(s, 2, p -> p.writeStrongBinder(me)); boolean dark = (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES;
    Bundle x = new Bundle(); x.putBinder(TABS + "extra.SESSION", ok ? me : null); Intent i = new Intent(Intent.ACTION_VIEW, page()).setPackage(b).putExtras(x).putExtra(TABS + "extra.LAUNCH_AS_TRUSTED_WEB_ACTIVITY", ok).putExtra(TABS + "extra.TOOLBAR_COLOR", dark ? 0xFF0D0D0D : 0xFFFCFCFC);
    try { startActivity(i); gone = true; overridePendingTransition(0, 0); } catch (android.content.ActivityNotFoundException e) { plain(); }
  }
  private void plain() { if (gone) return; try { startActivity(new Intent(Intent.ACTION_VIEW, page())); gone = true; } catch (android.content.ActivityNotFoundException e) { android.widget.Toast.makeText(this, "Olad needs a browser, such as Chrome.", android.widget.Toast.LENGTH_LONG).show(); finish(); } }

  private interface Fill { void in(Parcel p); }
  private static boolean call(IBinder s, int what, Fill f) {
    Parcel p = Parcel.obtain(), r = Parcel.obtain(); try { p.writeInterfaceToken(SERVICE); f.in(p); return s.transact(IBinder.FIRST_CALL_TRANSACTION + what, p, r, 0) && good(r); } catch (RemoteException | RuntimeException e) { return false; } finally { p.recycle(); r.recycle(); }
  }
  private static boolean good(Parcel r) { r.readException(); return r.readInt() != 0; }
  /** The browser tells the app what happens in the page. Olad does not need it. */
  private static final class Quiet extends Binder {
    Quiet() { attachInterface(null, CALLBACK); }
    @Override protected boolean onTransact(int code, Parcel d, Parcel r, int flags) throws RemoteException { if (code == INTERFACE_TRANSACTION || code > LAST_CALL_TRANSACTION) return super.onTransact(code, d, r, flags); if (r != null) { r.writeNoException(); r.writeInt(0); } return true; }
  }

  /** Is the browser window in front Olad's own? activity: the one that the phone told about last. */
  static boolean front(Context c, String pkg, String activity) {
    if (activity.isEmpty()) return false; for (ActivityManager.AppTask t : c.getSystemService(ActivityManager.class).getAppTasks()) try { ComponentName top = t.getTaskInfo().topActivity; if (top != null && top.getPackageName().equals(pkg) && top.getClassName().equals(activity)) return true; } catch (RuntimeException ignored) {} return false;
  }
}
