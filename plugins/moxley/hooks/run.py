"""run.py <script> [words]: starts one of the hook scripts beside this file, when this Python is 3.8 or later.

home-start.sh calls it so that one start of Python does for both the look at its version and the script: on a
small Windows computer each start takes about a second. An older Python ends with 9 and the next name is tried,
so this file keeps to words every Python reads. Once the script has begun, what it does decides nothing: the
end is always 0, and a hook never holds a chat up.
"""
import os
import sys

if sys.version_info < (3, 8):
    sys.exit(9)

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.argv = [os.path.join(HERE, os.path.basename(sys.argv[1]))] + sys.argv[2:]
try:
    import runpy
    runpy.run_path(sys.argv[0], run_name="__main__")
except BaseException:
    pass
try:
    sys.stdout.flush()
except Exception:
    pass
sys.exit(0)
