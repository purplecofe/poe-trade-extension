-- PoB2 driver for the trade try-on feature. Plain Lua 5.1 so it also runs on PoB's native LuaJIT.
-- pob_init()            load PoB (slow, once per Lua state)
-- pob_load(xml)         -> JSON { ok, stats, meta } | { ok = false, error, restart? }
-- pob_compare(json)     [{ id, text }] -> JSON [{ id, ok, slots, unparsed } | { id, ok = false, error, detail }]
-- pob_item_info(text)   -> JSON local stats PoB derives for one item (used by tests)
local json = require("dkjson")

local STAT_KEYS = {
	TotalDPS = "TotalDPS", TotalEHP = "TotalEHP", Life = "Life", EnergyShield = "EnergyShield",
	FireRes = "FireResist", ColdRes = "ColdResist", LightningRes = "LightningResist", ChaosRes = "ChaosResist",
	Str = "Str", Dex = "Dex", Int = "Int", ReqStr = "ReqStr", ReqDex = "ReqDex", ReqInt = "ReqInt",
	SpiritUnreserved = "SpiritUnreserved",
	-- Offence
	CombinedDPS = "CombinedDPS", TotalDotDPS = "TotalDotDPS", FullDPS = "FullDPS",
	AverageDamage = "AverageDamage", Speed = "Speed", CritChance = "CritChance",
	CritMultiplier = "CritMultiplier", HitChance = "HitChance",
	-- Survivability
	PhysMaxHit = "PhysicalMaximumHitTaken", FireMaxHit = "FireMaximumHitTaken",
	ColdMaxHit = "ColdMaximumHitTaken", LightningMaxHit = "LightningMaximumHitTaken",
	ChaosMaxHit = "ChaosMaximumHitTaken",
	-- Pools & Recovery
	LifeRegen = "LifeRegenRecovery", LifeLeech = "LifeLeechGainRate",
	ESRegen = "EnergyShieldRegenRecovery", Mana = "Mana", ManaRegen = "ManaRegenRecovery",
	Spirit = "Spirit", Ward = "Ward",
	-- Defences
	Armour = "Armour", PhysDR = "PhysicalDamageReduction", Evasion = "Evasion",
	EvadeChance = "EvadeChance", MeleeEvadeChance = "MeleeEvadeChance",
	BlockChance = "EffectiveBlockChance",
	-- Overcap Resists
	FireResOverCap = "FireResistOverCap", ColdResOverCap = "ColdResistOverCap",
	LightningResOverCap = "LightningResistOverCap", ChaosResOverCap = "ChaosResistOverCap",
	-- Mobility
	MoveSpeedMod = "EffectiveMovementSpeedMod",
}

local calcFunc, weaponSet

local function pickStats(output)
	local stats = {}
	for key, src in pairs(STAT_KEYS) do
		stats[key] = output[src] or 0
	end
	return stats
end

function pob_init()
	if __mainObject__ then return end
	dofile("HeadlessWrapper.lua")
	if __mainObject__.promptMsg then
		error("PoB failed to start: " .. tostring(__mainObject__.promptMsg))
	end
end

local function buildMeta()
	local group = build.skillsTab and build.skillsTab.socketGroupList and build.skillsTab.socketGroupList[build.mainSocketGroup]
	return {
		className = build.spec and build.spec.curClassName,
		ascendancy = build.spec and build.spec.curAscendClassName,
		level = build.characterLevel,
		mainSkill = group and group.displayLabel,
	}
end

function pob_load(xml)
	pob_init()
	-- A build PoB rejects leaves its build mode half-initialised, and every later load fails in
	-- OnFrame. So run PoB's own LoadDB checks first and never hand it XML it would reject.
	local parsed, parseErr = common.xml.ParseXML(xml)
	if parseErr or not parsed[1] or parsed[1].elem ~= "PathOfBuilding2" then
		return json.encode({ ok = false, error = parseErr or "root element is not PathOfBuilding2" })
	end
	local ok, result = pcall(function()
		__mainObject__.promptMsg = nil
		loadBuildFromXML(xml, "trade")
		-- PoB reports other failures through launch:ShowErrMsg (promptMsg) and returns normally.
		local promptMsg = __mainObject__.promptMsg
		if promptMsg then
			__mainObject__.promptMsg = nil
			error({ message = tostring(promptMsg):gsub("%^%d", ""):match("Error:%s*(.-)\n") or tostring(promptMsg) })
		end
		local base
		calcFunc, base = build.calcsTab:GetMiscCalculator()
		local mainEnv = build.calcsTab.mainEnv
		weaponSet = mainEnv and mainEnv.weaponSet or build.itemsTab.activeItemSet.weaponSet
		return { ok = true, stats = pickStats(base), meta = buildMeta() }
	end)
	if not ok then
		calcFunc = nil
		-- restart: this Lua state can no longer load builds; the caller must create a new runtime.
		result = { ok = false, error = type(result) == "table" and result.message or tostring(result), restart = true }
	end
	return json.encode(result)
end

local function unparsedLines(item)
	local out = {}
	for _, list in ipairs({ item.runeModLines, item.enchantModLines, item.implicitModLines, item.explicitModLines }) do
		for _, modLine in ipairs(list or {}) do
			if modLine.extra then out[#out + 1] = modLine.line end
		end
	end
	return out
end

-- Same slot rule as PoB's own item tooltip compare: valid, shown, and in the active weapon set.
local function compareSlotNames(item)
	local itemsTab = build.itemsTab
	local names = {}
	for slotName, slot in pairs(itemsTab.slots) do
		if itemsTab:IsItemValidForSlot(item, slotName) and not slot.inactive
			and (not slot.weaponSet or slot.weaponSet == weaponSet)
			and (slot.weaponSet or slot.shown()) then
			names[#names + 1] = slotName
		end
	end
	table.sort(names)
	return names
end

local function itemTraits(item)
	if not item then return json.null end
	if not item.armourData and item.BuildModList then item:BuildModList() end
	local armour = item.armourData
	local weapon = item.weaponData and item.weaponData[1]
	return {
		type = item.type or (item.base and item.base.type) or json.null,
		isWeapon = (item.base and item.base.weapon ~= nil) or (weapon ~= nil) or false,
		armour = armour and armour.Armour or 0,
		evasion = armour and armour.Evasion or 0,
		energyShield = armour and armour.EnergyShield or 0,
		ward = armour and armour.Ward or 0,
		blockChance = armour and armour.BlockChance or 0,
	}
end

local function compareOne(entry)
	local item = new("Item"):Item(entry.text)
	if not item.base then
		return { id = entry.id, ok = false, error = "UNKNOWN_BASE", detail = tostring(item.baseName) }
	end
	local slots = {}
	for _, slotName in ipairs(compareSlotNames(item)) do
		local current = build.itemsTab.items[build.itemsTab.slots[slotName].selItemId]
		local output = calcFunc({ repSlotName = slotName, repItem = item })
		local skillDisabled = (output.TotalDPS == nil and output.TotalDotDPS == nil and output.Speed == nil)
		slots[#slots + 1] = {
			slot = slotName,
			replacing = current and current.name or json.null,
			replacingTraits = itemTraits(current),
			skillDisabled = skillDisabled,
			stats = pickStats(output),
		}
	end
	return { id = entry.id, ok = true, traits = itemTraits(item), slots = slots, unparsed = unparsedLines(item) }
end

function pob_compare(entriesJson)
	if not calcFunc then error("pob_compare called before a build loaded") end
	local results = {}
	for i, entry in ipairs(json.decode(entriesJson)) do
		local ok, result = pcall(compareOne, entry)
		results[i] = ok and result or { id = entry.id, ok = false, error = "ENGINE_ERROR", detail = tostring(result) }
	end
	return json.encode(results)
end

function pob_item_info(text)
	local item = new("Item"):Item(text)
	if not item.armourData and item.BuildModList then item:BuildModList() end
	local armour, weapon = item.armourData, item.weaponData and item.weaponData[1]
	return json.encode({
		armour = armour and armour.Armour, evasion = armour and armour.Evasion, energyShield = armour and armour.EnergyShield,
		physMin = weapon and weapon.PhysicalMin, physMax = weapon and weapon.PhysicalMax,
		attackRate = weapon and weapon.AttackRate, critChance = weapon and weapon.CritChance,
	})
end
