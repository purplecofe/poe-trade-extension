-- LuaJIT compatibility for PoB2 on Lua 5.4 (wasmoon). Loaded once before HeadlessWrapper.lua.
arg = {}
unpack = table.unpack
loadstring = load
math.pow = function(a, b) return a ^ b end
math.atan2 = function(y, x) return math.atan(y, x) end
math.log10 = function(x) return math.log(x, 10) end
math.ldexp = function(m, e) return m * 2.0 ^ e end
math.cosh = function(x) return (math.exp(x) + math.exp(-x)) / 2 end
table.maxn = function(t) local n = 0 for k in pairs(t) do if type(k) == "number" and k > n then n = k end end return n end
table.getn = function(t) return #t end
local function u32(x) x = math.tointeger(x) or math.floor(x) return x & 0xFFFFFFFF end
local function s32(x) x = x & 0xFFFFFFFF if x >= 0x80000000 then x = x - 0x100000000 end return x + 0.0 end
bit = {
  band = function(a, ...) a = u32(a) for _, b in ipairs({...}) do a = a & u32(b) end return s32(a) end,
  bor = function(a, ...) a = u32(a) for _, b in ipairs({...}) do a = a | u32(b) end return s32(a) end,
  bxor = function(a, ...) a = u32(a) for _, b in ipairs({...}) do a = a ~ u32(b) end return s32(a) end,
  bnot = function(a) return s32(~u32(a)) end,
  lshift = function(a, n) return s32(u32(a) << (u32(n) & 31)) end,
  rshift = function(a, n) return s32(u32(a) >> (u32(n) & 31)) end,
  arshift = function(a, n) local v = u32(a) n = u32(n) & 31 if v >= 0x80000000 then return s32((v >> n) | ~(0xFFFFFFFF >> n)) end return s32(v >> n) end,
  rol = function(a, n) a = u32(a) n = u32(n) & 31 return s32((a << n) | (a >> (32 - n))) end,
  ror = function(a, n) a = u32(a) n = u32(n) & 31 return s32((a >> n) | (a << (32 - n))) end,
  tobit = function(a) return s32(u32(a)) end,
  tohex = function(a) return string.format("%08x", u32(a)) end,
  bswap = function(a) a = u32(a) return s32(((a & 0xff) << 24) | ((a & 0xff00) << 8) | ((a >> 8) & 0xff00) | (a >> 24)) end,
}
package.loaded.bit = bit
jit = { opt = { start = function() end }, version = "wasm" }
package.loaded.jit = jit
package.loaded["lua-utf8"] = setmetatable({ reverse = string.reverse, sub = string.sub, gsub = string.gsub, match = string.match, find = string.find,
  next = function(s, i) i = i or 0 if i >= #s then return nil end return i + 1 end }, { __index = utf8 })
-- LuaJIT's %d truncates floats; Lua 5.4 errors. Patch before any module captures string.format.
local fmt = string.format
string.format = function(f, ...)
  local args = table.pack(...)
  local i = 0
  for spec in f:gmatch("%%[-+ #0]*%d*%.?%d*([%a%%])") do
    if spec ~= "%" then
      i = i + 1
      if (spec == "d" or spec == "i" or spec == "x" or spec == "X" or spec == "c") and type(args[i]) == "number" and math.type(args[i]) == "float" then
        local v = args[i]
        args[i] = (v ~= v or v == math.huge or v == -math.huge) and 0 or math.tointeger(v >= 0 and math.floor(v) or math.ceil(v))
      end
    end
  end
  return fmt(f, table.unpack(args, 1, args.n))
end
package.path = "lua/?.lua;lua/?/init.lua;?.lua;" .. package.path
-- HeadlessWrapper reads stdin only after a startup error; in a browser that would open prompt().
io.read = function() return nil end
-- PoB logs thousands of lines while loading; keep the extension console clean.
print = function() end
