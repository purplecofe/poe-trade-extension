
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

local __cg = collectgarbage
collectgarbage = function(opt, ...) local ok, r = pcall(__cg, opt, ...) if ok then return r end return 0 end
-- fengari has no io.open: minimal read-only file object
if not io.open then
  local fileMT = {}
  fileMT.__index = fileMT
  function fileMT:read(fmt)
    fmt = fmt or "l"
    fmt = fmt:gsub("^%*", "")
    if fmt == "a" then local r = self.data:sub(self.pos) self.pos = #self.data + 1 return r end
    if self.pos > #self.data then return nil end
    if fmt == "l" or fmt == "L" then
      local e = self.data:find("\n", self.pos, true) or (#self.data + 1)
      local line = self.data:sub(self.pos, fmt == "L" and e or e - 1)
      self.pos = e + 1
      return (line:gsub("\r$", ""))
    end
    if type(fmt) == "number" then local r = self.data:sub(self.pos, self.pos + fmt - 1) self.pos = self.pos + fmt return r end
    return nil
  end
  function fileMT:lines() return function() return self:read("l") end end
  function fileMT:close() return true end
  function fileMT:write() return self end
  function fileMT:seek() return self.pos - 1 end
  io.open = function(path, mode)
    mode = mode or "r"
    if mode:find("[wa]") then return setmetatable({ data = "", pos = 1 }, fileMT) end
    local d = __readfile(path)
    if not d then return nil, path .. ": No such file or directory" end
    return setmetatable({ data = d, pos = 1 }, fileMT)
  end
  io.lines = function(path) local f = assert(io.open(path)) return f:lines() end
end

io.read = io.read or function() return "" end

if __jsbit then bit = __jsbit package.loaded.bit = bit end
