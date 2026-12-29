"""Moxley home: how big each screen of this computer really is, for home_serve.py.

Python standard library only. Runs on Windows and Mac, Python 3.8 or later. The post preview in
the home draws a phone at the size it has in the hand, so it needs every screen's width in
millimeters as well as in points. A web page cannot read that; this file can.

It runs as its own short program, so a screen that was just plugged in is seen, and nothing it
asks of the system can harm the server:

    python3 -I -B home_screens.py      prints {"screens": [...]}

One screen: {"id", "w", "h", "x", "y", "scale", "mm_w", "mm_h"}. w and h are the points a page
reads as screen.width and screen.height, x and y where the screen starts, scale the device pixels
per point. mm_w and mm_h are 0 when the screen does not say. The page checks the numbers again
(post-view.js phoneSize) and asks for a check with a bank card when they make no sense.

Reads only. Nothing is written, and nothing leaves this computer.
"""
import json
import subprocess
import sys

WAIT = 4.0   # seconds the program may take
MAX = 16     # screens


# ---------------------------------------------------------------- Mac

def mac():
    import ctypes
    import ctypes.util

    class Size(ctypes.Structure):
        _fields_ = [("w", ctypes.c_double), ("h", ctypes.c_double)]

    class Rect(ctypes.Structure):
        _fields_ = [("x", ctypes.c_double), ("y", ctypes.c_double), ("w", ctypes.c_double), ("h", ctypes.c_double)]

    cg = ctypes.CDLL(ctypes.util.find_library("CoreGraphics") or
                     "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics")
    u32, ref = ctypes.c_uint32, ctypes.c_void_p
    cg.CGDisplayScreenSize.argtypes, cg.CGDisplayScreenSize.restype = [u32], Size
    cg.CGDisplayBounds.argtypes, cg.CGDisplayBounds.restype = [u32], Rect
    cg.CGDisplayCopyDisplayMode.argtypes, cg.CGDisplayCopyDisplayMode.restype = [u32], ref
    for name in ("CGDisplayModeGetPixelWidth", "CGDisplayModeGetWidth"):
        getattr(cg, name).argtypes, getattr(cg, name).restype = [ref], ctypes.c_size_t
    cg.CGDisplayModeRelease.argtypes, cg.CGDisplayModeRelease.restype = [ref], None
    for name in ("CGDisplayVendorNumber", "CGDisplayModelNumber", "CGDisplaySerialNumber"):
        getattr(cg, name).argtypes, getattr(cg, name).restype = [u32], u32
    ids, n = (u32 * MAX)(), u32(0)
    if cg.CGGetActiveDisplayList(u32(MAX), ids, ctypes.byref(n)) != 0:
        return []
    out = []
    for i in range(n.value):
        d = ids[i]
        size, box, scale = cg.CGDisplayScreenSize(d), cg.CGDisplayBounds(d), 1.0
        mode = cg.CGDisplayCopyDisplayMode(d)
        if mode:
            points = cg.CGDisplayModeGetWidth(mode)
            if points:
                scale = cg.CGDisplayModeGetPixelWidth(mode) / float(points)
            cg.CGDisplayModeRelease(mode)
        out.append(one("%d-%d-%d" % (cg.CGDisplayVendorNumber(d), cg.CGDisplayModelNumber(d), cg.CGDisplaySerialNumber(d)),
                       box.w, box.h, box.x, box.y, scale, size.w, size.h))
    return out


# ---------------------------------------------------------------- Windows

def edid_mm(edid):
    """(width, height) in millimeters from a monitor's own data block, or (0, 0). The first
    detailed timing says millimeters; the basic block says whole centimeters."""
    if not isinstance(edid, (bytes, bytearray)) or len(edid) < 128 or bytes(edid[:8]) != b"\x00\xff\xff\xff\xff\xff\xff\x00":
        return 0, 0
    if edid[54] or edid[55]:   # a timing, not a text block
        w, h = edid[66] | (edid[68] >> 4) << 8, edid[67] | (edid[68] & 15) << 8
        if w and h:
            return w, h
    return edid[21] * 10, edid[22] * 10


def windows():
    import ctypes
    import winreg
    from ctypes import wintypes as wt

    class Info(ctypes.Structure):
        _fields_ = [("cbSize", wt.DWORD), ("rcMonitor", wt.RECT), ("rcWork", wt.RECT), ("dwFlags", wt.DWORD),
                    ("szDevice", wt.WCHAR * 32)]

    class Device(ctypes.Structure):
        _fields_ = [("cb", wt.DWORD), ("DeviceName", wt.WCHAR * 32), ("DeviceString", wt.WCHAR * 128),
                    ("StateFlags", wt.DWORD), ("DeviceID", wt.WCHAR * 128), ("DeviceKey", wt.WCHAR * 128)]

    user = ctypes.WinDLL("user32")
    try:
        user.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))   # real pixels, each screen's own scale
    except (AttributeError, OSError):
        user.SetProcessDPIAware()
    try:
        dpi_of = ctypes.WinDLL("shcore").GetDpiForMonitor
        dpi_of.argtypes = [wt.HMONITOR, ctypes.c_int, ctypes.POINTER(wt.UINT), ctypes.POINTER(wt.UINT)]
    except (AttributeError, OSError):
        dpi_of = None
    found = []
    proc = ctypes.WINFUNCTYPE(wt.BOOL, wt.HMONITOR, wt.HDC, ctypes.POINTER(wt.RECT), wt.LPARAM)
    user.EnumDisplayMonitors.argtypes = [wt.HDC, ctypes.POINTER(wt.RECT), proc, wt.LPARAM]
    user.GetMonitorInfoW.argtypes = [wt.HMONITOR, ctypes.POINTER(Info)]
    user.EnumDisplayDevicesW.argtypes = [wt.LPCWSTR, wt.DWORD, ctypes.POINTER(Device), wt.DWORD]

    def keep(handle, _dc, _rect, _data):
        found.append(handle)
        return True

    user.EnumDisplayMonitors(None, None, proc(keep), 0)
    out = []
    for handle in found[:MAX]:
        info = Info()
        info.cbSize = ctypes.sizeof(Info)
        if not user.GetMonitorInfoW(handle, ctypes.byref(info)):
            continue
        scale = 1.0
        if dpi_of:
            x, y = wt.UINT(0), wt.UINT(0)
            if dpi_of(handle, 0, ctypes.byref(x), ctypes.byref(y)) == 0 and x.value:
                scale = x.value / 96.0
        r = info.rcMonitor
        wide, high = r.right - r.left, r.bottom - r.top
        dev, name, mm = Device(), info.szDevice, (0, 0)
        dev.cb = ctypes.sizeof(Device)
        if user.EnumDisplayDevicesW(info.szDevice, 0, ctypes.byref(dev), 1):   # 1: the id as an address
            parts = dev.DeviceID.split("#")   # \\?\DISPLAY#<model>#<instance>#{...}
            if len(parts) >= 3:
                name = parts[1] + "-" + parts[2]
                try:
                    with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, "SYSTEM\\CurrentControlSet\\Enum\\DISPLAY\\%s\\%s"
                                        "\\Device Parameters" % (parts[1], parts[2])) as key:
                        mm = edid_mm(winreg.QueryValueEx(key, "EDID")[0])
                except OSError:
                    pass
        if (wide < high) != (mm[0] < mm[1]):   # a screen turned on its side
            mm = (mm[1], mm[0])
        out.append(one(name, wide / scale, high / scale, r.left / scale, r.top / scale, scale, mm[0], mm[1]))
    return out


# ---------------------------------------------------------------- both

def one(ident, w, h, x, y, scale, mm_w, mm_h):
    return {"id": str(ident)[:120], "w": round(w), "h": round(h), "x": round(x), "y": round(y),
            "scale": round(float(scale), 4), "mm_w": round(float(mm_w), 2), "mm_h": round(float(mm_h), 2)}


def clean(doc):
    """The screens of what the program printed, every field checked; [] for anything else."""
    rows = doc.get("screens") if isinstance(doc, dict) else None
    out = []
    for r in rows[:MAX] if isinstance(rows, list) else []:
        if not isinstance(r, dict) or not isinstance(r.get("id"), str):
            continue
        nums = [r.get(k) for k in ("w", "h", "x", "y", "scale", "mm_w", "mm_h")]
        if any(isinstance(v, bool) or not isinstance(v, (int, float)) or v != v or abs(v) > 1e6 for v in nums):
            continue
        out.append(one(r["id"], *nums))
    return out


def read(python=None, extra=None):
    """The screens now, from a fresh run of this file; [] when it fails or takes too long."""
    try:
        done = subprocess.run([python or sys.executable, "-I", "-B", __file__], stdin=subprocess.DEVNULL,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=WAIT, **(extra or {}))
        return clean(json.loads(done.stdout.decode("utf-8")))
    except (OSError, ValueError, subprocess.SubprocessError):
        return []


def main():
    rows = []
    try:
        if sys.platform == "darwin":
            rows = mac()
        elif sys.platform == "win32":
            rows = windows()
    except Exception:  # a screen that cannot be read is asked about on the page, never a failure
        rows = []
    print(json.dumps({"screens": rows}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
