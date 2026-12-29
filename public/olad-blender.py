# Olad for Blender. Lets your Olad chats build and change things in this Blender.
# It asks olad every few seconds if there is a script to run. Nothing else on this computer can connect through it.
bl_info = {"name": "Olad", "author": "Olad", "version": (1, 0, 0), "blender": (4, 2, 0), "location": "3D View > Sidebar > Olad", "category": "3D View", "description": "Build and change 3D models by chatting with Olad"}

import base64
import contextlib
import io
import json
import os
import queue
import tempfile
import threading
import time
import traceback
import urllib.error
import urllib.request

import bpy

SITE = "https://"  # the page fills in its own address when it gives you this file
IDLE = 45 * 60  # stops by itself after this many seconds without work


class State:
    on = False
    note = "Not connected"
    job = None  # waits for the user to allow it
    last = 0.0
    run = 0
    inbox = queue.Queue()


def post(site, code, what, body, wait=30):
    r = urllib.request.Request(site.rstrip("/") + "/api/bridge/" + what, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", "X-Olad-Code": code, "User-Agent": "Olad-Blender/1.0"})
    with urllib.request.urlopen(r, timeout=wait) as a:
        return json.loads(a.read() or b"{}")


# Asks for work in the background, so that Blender never waits for the internet. bpy is not touched here.
def listen(site, code, about, run):
    bad = 0
    while State.on and State.run == run:
        try:
            job = post(site, code, "poll", {"about": about})
            bad = 0
            State.note = "Connected"
            if job.get("code"):
                State.last = time.time()
                State.inbox.put(job)
        except urllib.error.HTTPError as e:
            bad += 1
            State.note = "Olad did not accept the code" if e.code == 400 else "Olad answered with error %d" % e.code
        except Exception:
            bad += 1
            State.note = "Waiting for the internet"
        if time.time() - State.last > IDLE:
            State.on = False
            State.note = "Stopped after 45 minutes without work"
            break
        time.sleep(min(30, 2.5 * (1 + bad)) if time.time() - State.last < 600 else 6)


def answer(body):
    p = prefs()
    site, code = p.site, p.code.strip()

    def send():
        for i in range(3):
            try:
                return post(site, code, "done", body, 60)
            except Exception:
                time.sleep(2)
    threading.Thread(target=send, daemon=True).start()


def picture():
    """What the 3D view shows now, as a small PNG. Empty when Blender has no window."""
    path = os.path.join(tempfile.gettempdir(), "olad-view.png")
    try:
        for win in bpy.context.window_manager.windows:
            for area in win.screen.areas:
                if area.type != "VIEW_3D":
                    continue
                region = next(r for r in area.regions if r.type == "WINDOW")
                space = area.spaces.active
                r = bpy.context.scene.render
                was = (r.filepath, r.resolution_x, r.resolution_y, r.resolution_percentage, r.image_settings.file_format, space.shading.type, space.overlay.show_overlays)
                try:
                    r.filepath, r.resolution_x, r.resolution_y, r.resolution_percentage = path, 960, 720, 100
                    r.image_settings.file_format = "PNG"
                    if space.shading.type in {"WIREFRAME", "SOLID"}:
                        space.shading.type = "MATERIAL"
                    space.overlay.show_overlays = False
                    with bpy.context.temp_override(window=win, area=area, region=region):
                        bpy.ops.render.opengl(write_still=True)
                finally:
                    r.filepath, r.resolution_x, r.resolution_y, r.resolution_percentage, r.image_settings.file_format, space.shading.type, space.overlay.show_overlays = was
                with open(path, "rb") as f:
                    return base64.b64encode(f.read()).decode()
    except Exception as e:
        print("Olad: no picture:", e)
    finally:
        if os.path.exists(path):
            os.remove(path)
    return ""


def work(job):
    out = io.StringIO()
    error = ""
    State.note = "Running a script"
    try:
        bpy.ops.ed.undo_push(message="Before Olad")
    except Exception:
        pass
    try:
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            exec(compile(job["code"], "olad", "exec"), {"__name__": "__main__", "bpy": bpy})
    except BaseException as e:  # a script may also call exit()
        error = "".join(traceback.format_exception(type(e), e, e.__traceback__.tb_next if e.__traceback__ else None))[-3000:]
    try:
        bpy.context.view_layer.update()
        bpy.ops.ed.undo_push(message="Olad")
    except Exception:
        pass
    State.note = "Connected"
    State.last = time.time()
    return {"id": job["id"], "text": out.getvalue()[-12000:], "error": error, "picture": picture()}


# Runs in Blender itself, twice a second, because only there may a script change the scene.
def tick():
    if not State.on and State.inbox.empty():
        return None
    if State.job is None and not State.inbox.empty():
        job = State.inbox.get()
        if prefs().ask:
            State.job = job
            State.note = "Olad wants to run a script"
        else:
            answer(work(job))
    for win in bpy.context.window_manager.windows:
        for area in win.screen.areas:
            if area.type == "VIEW_3D":
                area.tag_redraw()
    return 0.5


def prefs():
    return bpy.context.preferences.addons[__name__].preferences


class OladPreferences(bpy.types.AddonPreferences):
    bl_idname = __name__
    code: bpy.props.StringProperty(name="Code", description="From Olad: Settings, Connections, Blender", subtype="PASSWORD")
    site: bpy.props.StringProperty(name="Address", default=SITE)
    ask: bpy.props.BoolProperty(name="Ask before each script", description="Show each script here first, and run it only after you allow it", default=True)

    def draw(self, context):
        for k in ("site", "code", "ask"):
            self.layout.prop(self, k)


class OLAD_OT_connect(bpy.types.Operator):
    bl_idname = "olad.connect"
    bl_label = "Connect"
    bl_description = "Connect this Blender to your Olad chats"

    def execute(self, context):
        p = prefs()
        if not bpy.app.online_access:
            self.report({"ERROR"}, "Turn on Allow Online Access in Preferences, System")
            return {"CANCELLED"}
        if len(p.code.strip()) < 24 or not p.site.startswith("https://"):
            self.report({"ERROR"}, "Paste the code from Olad first")
            return {"CANCELLED"}
        State.on, State.note, State.last, State.job = True, "Connecting", time.time(), None
        State.run += 1
        State.inbox = queue.Queue()
        threading.Thread(target=listen, args=(p.site, p.code.strip(), "Blender " + bpy.app.version_string, State.run), daemon=True).start()
        if not bpy.app.timers.is_registered(tick):
            bpy.app.timers.register(tick)
        return {"FINISHED"}


class OLAD_OT_stop(bpy.types.Operator):
    bl_idname = "olad.stop"
    bl_label = "Disconnect"

    def execute(self, context):
        State.on, State.note, State.job = False, "Not connected", None
        return {"FINISHED"}


class OLAD_OT_allow(bpy.types.Operator):
    bl_idname = "olad.allow"
    bl_label = "Run"

    def execute(self, context):
        job, State.job = State.job, None
        if job:
            answer(work(job))
        return {"FINISHED"}


class OLAD_OT_deny(bpy.types.Operator):
    bl_idname = "olad.deny"
    bl_label = "Don't run"

    def execute(self, context):
        job, State.job = State.job, None
        State.note = "Connected"
        if job:
            answer({"id": job["id"], "error": "The user did not allow this script in Blender."})
        return {"FINISHED"}


class OLAD_OT_read(bpy.types.Operator):
    bl_idname = "olad.read"
    bl_label = "Read the script"
    bl_description = "Open the script in the text editor as Olad script"

    def execute(self, context):
        if State.job:
            t = bpy.data.texts.get("Olad script") or bpy.data.texts.new("Olad script")
            t.clear()
            t.write(State.job["code"])
            self.report({"INFO"}, "Open the text editor and choose Olad script")
        return {"FINISHED"}


class OLAD_PT_panel(bpy.types.Panel):
    bl_label = "Olad"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Olad"

    def draw(self, context):
        col, p = self.layout.column(), prefs()
        col.label(text=State.note)
        if State.job:
            lines = [s for s in State.job["code"].splitlines() if s.strip()]
            box = col.box()
            for s in lines[:12]:
                box.label(text=s[:80])
            if len(lines) > 12:
                box.label(text="and %d more lines" % (len(lines) - 12))
            col.operator("olad.read")
            row = col.row()
            row.operator("olad.allow")
            row.operator("olad.deny")
        if State.on:
            col.operator("olad.stop")
        else:
            col.prop(p, "code")
            col.operator("olad.connect")
        col.prop(p, "ask")


CLASSES = (OladPreferences, OLAD_OT_connect, OLAD_OT_stop, OLAD_OT_allow, OLAD_OT_deny, OLAD_OT_read, OLAD_PT_panel)


def register():
    for c in CLASSES:
        bpy.utils.register_class(c)


def unregister():
    State.on = False
    if bpy.app.timers.is_registered(tick):
        bpy.app.timers.unregister(tick)
    for c in reversed(CLASSES):
        bpy.utils.unregister_class(c)


if __name__ == "__main__":
    register()
