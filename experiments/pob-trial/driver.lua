-- Shared driver: runs inside any Lua runtime with cwd = PoE2 engine dir.
-- Globals in: BUILD_XML (string), ITEM_TEXTS (array of strings). Out: RESULT_JSON.
local clock = os.clock
local t0 = clock()
if not __mainObject__ then
	dofile("HeadlessWrapper.lua")
end
local tInit = clock()
loadBuildFromXML(BUILD_XML, "exp")
local tLoad = clock()

local function pick(o)
	return {
		CombinedDPS = o.CombinedDPS, FullDPS = o.FullDPS, TotalDPS = o.TotalDPS, TotalDot = o.TotalDot,
		TotalEHP = o.TotalEHP, Life = o.Life, EnergyShield = o.EnergyShield,
		FireRes = o.FireResist, ColdRes = o.ColdResist, LightningRes = o.LightningResist, ChaosRes = o.ChaosResist,
		Str = o.Str, Dex = o.Dex, Int = o.Int, ReqStr = o.ReqStr, ReqDex = o.ReqDex, ReqInt = o.ReqInt, SpiritUnreserved = o.SpiritUnreserved,
	}
end

local itemsTab = build.itemsTab
local calcFunc, calcBase = build.calcsTab:GetMiscCalculator()
local res = { base = pick(calcBase), mainSkill = build.mainSocketGroup, items = {} }
local weaponSet = build.calcsTab.mainEnv and build.calcsTab.mainEnv.weaponSet or itemsTab.activeItemSet.weaponSet

for idx, text in ipairs(ITEM_TEXTS or {}) do
	local r = { idx = idx }
	local ok, err = pcall(function()
		local item = new("Item"):Item(text)
		r.name = item.name; r.base = item.baseName; r.type = item.type
		r.validBase = item.base ~= nil
		local unparsed, total = {}, 0
		for _, list in ipairs({ item.runeModLines, item.enchantModLines, item.implicitModLines, item.explicitModLines }) do
			for _, ml in ipairs(list or {}) do
				total = total + 1
				if ml.extra then unparsed[#unparsed + 1] = ml.line end
			end
		end
		r.modLines = total; r.unparsed = unparsed
		r.req = item.requirements and { str = item.requirements.strMod, dex = item.requirements.dexMod, int = item.requirements.intMod, level = item.requirements.level }
		if not item.armourData and item.BuildModList then pcall(item.BuildModList, item) end
		local a, w = item.armourData, item.weaponData and item.weaponData[1]
		r.localStats = {
			armour = a and a.Armour, evasion = a and a.Evasion, es = a and a.EnergyShield, block = a and a.BlockChance,
			physMin = w and w.PhysicalMin, physMax = w and w.PhysicalMax, aps = w and w.AttackRate, crit = w and w.CritChance,
			quality = item.quality, runes = item.runes and #item.runes or 0, runeLines = #(item.runeModLines or {}),
		}
		r.compares = {}
		local tc = clock()
		for slotName, slot in pairs(itemsTab.slots) do
			if itemsTab:IsItemValidForSlot(item, slotName) and not slot.inactive and (not slot.weaponSet or slot.weaponSet == weaponSet) and (slot.weaponSet or slot.shown()) then
				local sel = itemsTab.items[slot.selItemId]
				local out = calcFunc({ repSlotName = slotName, repItem = item })
				r.compares[#r.compares + 1] = { slot = slotName, replacing = sel and sel.name, out = pick(out) }
			end
		end
		r.calcMs = (clock() - tc) * 1000
	end)
	if not ok then r.error = tostring(err) end
	res.items[idx] = r
end
collectgarbage("collect"); res.luaLiveMB = collectgarbage("count") / 1024
res.timing = { initMs = (tInit - t0) * 1000, loadMs = (tLoad - tInit) * 1000, totalMs = (clock() - t0) * 1000 }
RESULT_JSON = require("dkjson").encode(res)
return RESULT_JSON
