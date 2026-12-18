#!/bin/sh
# Lua 5.4.7 + host API -> wasm32-wasi reactor. Needs PYTHONPATH pointing at the ziglang package.
SRCS=$(ls lua/*.c | grep -v -E 'lua\.c|luac\.c')
python -m ziglang cc -target wasm32-wasi -mexec-model=reactor -O2 -s -mexception-handling \
  -DLUA_NOFLOATMARK -DLUA_TMPNAMBUFSIZE=32 '-Dlua_tmpnam(b,e)=((e)=-1)' '-Dl_system(cmd)=((cmd)==NULL?0:-1)' \
  -D_WASI_EMULATED_SIGNAL -D_WASI_EMULATED_PROCESS_CLOCKS -mllvm -wasm-enable-sjlj -Ilua host.c cljtag.s $SRCS \
  -lwasi-emulated-signal -lwasi-emulated-process-clocks -lsetjmp -o lua-pob.wasm \
  -Wl,--export-dynamic -Wl,--initial-memory=33554432 -Wl,--max-memory=2147483648
