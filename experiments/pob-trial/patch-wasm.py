# Experiment-only: make wasmoon's Lua 5.4 print integral floats like LuaJIT ("10" not "10.0").
# Equivalent source fix: drop the '.0' append in lobject.c tostringbuff, then rebuild.
import sys
src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read()
assert d.count(b'-0123456789\x00') == 1
open(dst, 'wb').write(d.replace(b'-0123456789\x00', b'-----------\x00', 1))
