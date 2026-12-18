/* Minimal WASI host API around Lua 5.4 for running PoB headless. */
#include <stdlib.h>
#include <string.h>
#include "lua.h"
#include "lauxlib.h"
#include "lualib.h"

static const char *result_ptr; static size_t result_len;
/* Size-class free-list allocator for Lua: Lua passes the old size on free/realloc,
   so blocks need no header. Small blocks come from 1 MiB bump chunks. */
#define GRAN 16
#define MAXSMALL 1024
#define NSMALL (MAXSMALL / GRAN)
#define MAXMID (1 << 16)
/* classes 1..64: 16-byte steps up to 1 KiB; classes 65..70: powers of two 2 KiB..64 KiB */
#define NCLASS (NSMALL + 7)
static void *freelist[NCLASS];
static char *chunk_cur, *chunk_end;
static inline size_t cls(size_t n) {
  if (n <= MAXSMALL) return (n + GRAN - 1) / GRAN;
  size_t c = NSMALL + 1, sz = 2048; while (sz < n) { sz <<= 1; c++; } return c;
}
static inline size_t clsize(size_t c) { return c <= NSMALL ? c * GRAN : (size_t)1024 << (c - NSMALL); }
static void *pool_alloc(size_t c) {
  void *p = freelist[c];
  if (p) { freelist[c] = *(void **)p; return p; }
  size_t sz = clsize(c);
  if (!chunk_cur || chunk_cur + sz > chunk_end) {
    chunk_cur = malloc(1 << 20); if (!chunk_cur) return NULL; chunk_end = chunk_cur + (1 << 20);
  }
  p = chunk_cur; chunk_cur += sz; return p;
}
static void pool_free(void *p, size_t c) { *(void **)p = freelist[c]; freelist[c] = p; }
static size_t cur_bytes, peak_bytes, big_cur, big_peak;
__attribute__((export_name("host_peak"))) size_t host_peak(void) { return peak_bytes; }
__attribute__((export_name("host_bigpeak"))) size_t host_bigpeak(void) { return big_peak; }
static void *l_alloc_inner(void *ud, void *ptr, size_t osize, size_t nsize);
static void *l_alloc(void *ud, void *ptr, size_t osize, size_t nsize) {
  size_t o = ptr ? osize : 0;
  void *r = l_alloc_inner(ud, ptr, osize, nsize);
  if (nsize == 0 || r) { cur_bytes += nsize; cur_bytes -= o; if (cur_bytes > peak_bytes) peak_bytes = cur_bytes;
    if (o > MAXMID) big_cur -= o; if (nsize > MAXMID) big_cur += nsize; if (big_cur > big_peak) big_peak = big_cur; }
  return r;
}
static void *l_alloc_inner(void *ud, void *ptr, size_t osize, size_t nsize) {
  (void)ud;
  if (ptr == NULL) osize = 0;
  int oldPooled = ptr && osize <= MAXMID;
  if (nsize == 0) {
    if (ptr) { if (oldPooled) pool_free(ptr, cls(osize)); else free(ptr); }
    return NULL;
  }
  if (nsize <= MAXMID) {
    size_t nc = cls(nsize);
    if (oldPooled && cls(osize) == nc) return ptr;
    void *np = pool_alloc(nc); if (!np) return NULL;
    if (ptr) { memcpy(np, ptr, osize < nsize ? osize : nsize); if (oldPooled) pool_free(ptr, cls(osize)); else free(ptr); }
    return np;
  }
  if (ptr && !oldPooled) return realloc(ptr, nsize);
  void *np = malloc(nsize); if (!np) return NULL;
  if (ptr) { memcpy(np, ptr, osize < nsize ? osize : nsize); pool_free(ptr, cls(osize)); }
  return np;
}
static int l_panic(lua_State *L) { (void)L; return 0; }


__attribute__((export_name("host_new"))) lua_State *host_new(void) {
  lua_State *L = getenv("POB_SYSMALLOC") ? luaL_newstate() : lua_newstate(l_alloc, NULL); lua_atpanic(L, l_panic); luaL_openlibs(L); return L;
}
__attribute__((export_name("host_alloc"))) void *host_alloc(size_t n) { return malloc(n); }
__attribute__((export_name("host_free"))) void host_free(void *p) { free(p); }
__attribute__((export_name("host_setstr"))) void host_setstr(lua_State *L, const char *name, const char *s, size_t len) {
  lua_pushlstring(L, s, len); lua_setglobal(L, name);
}
/* Runs code; leaves the result (or error) string in result_ptr/len, kept alive in the registry. */
__attribute__((export_name("host_run"))) int host_run(lua_State *L, const char *code, size_t len) {
  int st = luaL_loadbuffer(L, code, len, "=host");
  if (st == LUA_OK) st = lua_pcall(L, 0, 1, 0);
  const char *s = lua_tolstring(L, -1, &result_len);
  if (!s) { lua_pop(L, 1); lua_pushliteral(L, ""); s = lua_tolstring(L, -1, &result_len); }
  lua_setfield(L, LUA_REGISTRYINDEX, "__host_result");
  lua_getfield(L, LUA_REGISTRYINDEX, "__host_result");
  result_ptr = lua_tolstring(L, -1, &result_len); lua_pop(L, 1);
  return st;
}
__attribute__((export_name("host_result_ptr"))) const char *host_result_ptr(void) { return result_ptr; }
__attribute__((export_name("host_result_len"))) size_t host_result_len(void) { return result_len; }


#include <stdio.h>
FILE *tmpfile(void) { return NULL; }
