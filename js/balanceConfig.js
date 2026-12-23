(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.SoltiaBalance = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const MAX_LEVEL = 30;
  const POINTS_PER_LEVEL = 3;
  const HP_SCALE = 1; // Set to 10 if scaling HP pools to hundreds/thousands
  const STAT_KEYS = ["str", "dex", "int", "con"];

  // Anti-desync online speed hard caps
  const SPEED_CAPS = {
    MOVE_SPEED_MAX_PCT: 0.28, // Max +28% move speed bonus
    ASPD_MAX_PCT: 0.65        // Max +65% attack/cast speed bonus
  };

  // Base combat rhythm, range & level-up auto-growth per class (+1 level)
  const CLASS_BASE_STATS = {
    tanker: {
      bestStat: "con",
      baseHp: 140, hpPerLv: 22,
      baseMp: 60,  mpPerLv: 4,
      baseAtk: 16, atkPerLv: 2.5,
      baseMatk: 8, matkPerLv: 0.5,
      baseDef: 16, defPerLv: 3.5,
      baseMdef: 12, mdefPerLv: 2.5,
      baseSpeed: 165, movePctPerLv: 0.005,
      baseAttackCd: 0.95, aspdPctPerLv: 0.004,
      range: 60,
      projectileSpeed: 0,
      basicDamageMultiplier: 1.0,
      baseAcc: 86,
      baseEva: 8,
      critChance: 0.06,
      blockChance: 0.10,
      mpRegen: 3.2,
      dmgReduction: 0.22
    },
    warrior: {
      bestStat: "str",
      baseHp: 120, hpPerLv: 18,
      baseMp: 55,  mpPerLv: 4,
      baseAtk: 20, atkPerLv: 4.0,
      baseMatk: 6, matkPerLv: 0.4,
      baseDef: 11, defPerLv: 2.5,
      baseMdef: 8, mdefPerLv: 1.5,
      baseSpeed: 215, movePctPerLv: 0.007,
      baseAttackCd: 0.45, aspdPctPerLv: 0.008,
      range: 65,
      projectileSpeed: 0,
      basicDamageMultiplier: 1.0,
      baseAcc: 90,
      baseEva: 12,
      critChance: 0.14,
      blockChance: 0.02,
      mpRegen: 3.0,
      dmgReduction: 0.08
    },
    archer: {
      bestStat: "dex",
      baseHp: 96,  hpPerLv: 14,
      baseMp: 65,  mpPerLv: 6,
      baseAtk: 21, atkPerLv: 3.5,
      baseMatk: 8, matkPerLv: 0.5,
      baseDef: 7,  defPerLv: 1.8,
      baseMdef: 9, mdefPerLv: 2.0,
      baseSpeed: 235, movePctPerLv: 0.010,
      baseAttackCd: 1.20, aspdPctPerLv: 0.012,
      range: 360,
      projectileSpeed: 680,
      basicDamageMultiplier: 1.0,
      baseAcc: 96,
      baseEva: 16,
      critChance: 0.20,
      blockChance: 0,
      mpRegen: 4.0,
      dmgReduction: 0
    },
    wizard: {
      bestStat: "int",
      baseHp: 82,  hpPerLv: 10,
      baseMp: 110, mpPerLv: 12,
      baseAtk: 9,  atkPerLv: 0.6,
      baseMatk: 24, matkPerLv: 4.5,
      baseDef: 6,  defPerLv: 1.2,
      baseMdef: 14, mdefPerLv: 3.5,
      baseSpeed: 195, movePctPerLv: 0.006,
      baseAttackCd: 1.35, aspdPctPerLv: 0.006,
      range: 280,
      projectileSpeed: 420,
      basicDamageMultiplier: 1.60,
      baseAcc: 92,
      baseEva: 10,
      critChance: 0.15,
      blockChance: 0,
      mpRegen: 6.5,
      dmgReduction: 0
    },
    priest: {
      bestStat: "int",
      baseHp: 102, hpPerLv: 13,
      baseMp: 115, mpPerLv: 14,
      baseAtk: 4.8, atkPerLv: 0.75,
      baseMatk: 19, matkPerLv: 3.5,
      baseDef: 10, defPerLv: 1.8,
      baseMdef: 15, mdefPerLv: 3.8,
      baseSpeed: 123.75, movePctPerLv: 0.005,
      baseAttackCd: 1.267, aspdPctPerLv: 0.004,
      range: 52,
      projectileSpeed: 0,
      basicDamageMultiplier: 1.0,
      baseAcc: 91,
      baseEva: 11,
      critChance: 0.06,
      blockChance: 0.03,
      mpRegen: 7.5,
      dmgReduction: 0.08
    }
  };

  // Class Stat Affinity Matrix: gain per +1 allocated stat point
  const STAT_AFFINITY = {
    tanker: {
      str: { atk: 2.0, hp: 2.0, def: 2.0 },
      dex: { aspd: 0.005, move: 0.002, acc: 1.5, eva: 0.8 },
      int: { mp: 4, mdef: 1.5, matk: 1.0, mpRegen: 0.3 },
      con: { hp: 3 * HP_SCALE, def: 5.0, mdef: 3.0 }
    },
    warrior: {
      str: { atk: 4.0, hp: 2.5, def: 1.5 },
      dex: { aspd: 0.009, move: 0.003, acc: 2.0, eva: 1.2 },
      int: { mp: 3, mdef: 1.0, matk: 0.8, mpRegen: 0.2 },
      con: { hp: 2.5 * HP_SCALE, def: 4.0, mdef: 2.0 }
    },
    archer: {
      str: { atk: 1.2, hp: 1.5, def: 1.0 },
      dex: { atk: 3.5, aspd: 0.013, move: 0.005, acc: 3.5, eva: 2.8 },
      int: { mp: 6, mdef: 1.5, matk: 1.2, mpRegen: 0.4 },
      con: { hp: 2.0 * HP_SCALE, def: 3.0, mdef: 3.0 }
    },
    wizard: {
      str: { atk: 0.8, hp: 1.0, def: 0.8 },
      dex: { aspd: 0.008, move: 0.003, acc: 2.2, eva: 1.5 },
      int: { mp: 14, mdef: 3.5, matk: 4.5, mpRegen: 1.2 },
      con: { hp: 1.0 * HP_SCALE, def: 2.0, mdef: 5.0 }
    },
    priest: {
      str: { atk: 0.6, hp: 1.2, def: 1.0 },
      dex: { aspd: 0.005, move: 0.002, acc: 2.0, eva: 1.3 },
      int: { mp: 16, mdef: 4.0, matk: 3.8, mpRegen: 1.5 },
      con: { hp: 1.5 * HP_SCALE, def: 2.5, mdef: 4.5 }
    }
  };

  const STAT_META = {
    str: { key: "str", name: "STR", icon: "💪", label: "Strength", color: "#fb923c" },
    dex: { key: "dex", name: "DEX", icon: "⚡", label: "Dexterity", color: "#38bdf8" },
    int: { key: "int", name: "INT", icon: "🔮", label: "Intelligence", color: "#c084fc" },
    con: { key: "con", name: "CON", icon: "❤️", label: "Constitution", color: "#4ade80" }
  };

  const DUNGEON_SCALING_TABLE = {
    1: { partySize: 1, hpMult: 1.00, atkMult: 1.00, spawnMult: 1.0, dropBonus: 0.00, label: "Solo (1 Pemain)" },
    2: { partySize: 2, hpMult: 1.75, atkMult: 1.08, spawnMult: 1.2, dropBonus: 0.10, label: "Party (2 Pemain)" },
    3: { partySize: 3, hpMult: 2.45, atkMult: 1.15, spawnMult: 1.4, dropBonus: 0.20, label: "Party (3 Pemain)" },
    4: { partySize: 4, hpMult: 3.10, atkMult: 1.25, spawnMult: 1.6, dropBonus: 0.35, label: "Party (4 Pemain)" }
  };

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function clampLevel(lv) {
    return Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(lv) || 1)));
  }

  function getNextXp(level) {
    const lv = clampLevel(level);
    return lv >= MAX_LEVEL ? 0 : Math.round(100 * Math.pow(1.26, lv - 1));
  }

  function getDungeonScaling(partySize) {
    const size = Math.max(1, Math.min(4, Math.round(Number(partySize) || 1)));
    return DUNGEON_SCALING_TABLE[size];
  }

  function computeHitChance(attackerAcc, targetEva) {
    const acc = Number(attackerAcc) || 0;
    const eva = Number(targetEva) || 0;
    return clamp(85 + (acc - eva) * 0.6, 35, 98);
  }

  function computeMitigatedDamage(rawDamage, defense, attackerLevel = 1) {
    const lv = Math.max(1, Number(attackerLevel) || 1);
    const def = Math.max(0, Number(defense) || 0);
    const K = 100 + 5 * lv;
    return Math.max(1, rawDamage * (K / (K + def)));
  }

  function round1(val) {
    return Math.round(val * 10) / 10;
  }

  function normalizeAllocStats(raw) {
    const src = raw || {};
    return {
      str: Math.max(0, Number(src.str) || 0),
      dex: Math.max(0, Number(src.dex) || 0),
      int: Math.max(0, Number(src.int !== undefined ? src.int : src.mag) || 0),
      con: Math.max(0, Number(src.con) || 0)
    };
  }

  function formatStatHint(gainObj) {
    if (!gainObj) return "";
    const parts = [];
    if (gainObj.atk) parts.push(`+${gainObj.atk} ATK`);
    if (gainObj.matk) parts.push(`+${gainObj.matk} M.ATK`);
    if (gainObj.hp) parts.push(`+${gainObj.hp} HP`);
    if (gainObj.mp) parts.push(`+${gainObj.mp} MP`);
    if (gainObj.def) parts.push(`+${gainObj.def} DEF`);
    if (gainObj.mdef) parts.push(`+${gainObj.mdef} M.DEF`);
    if (gainObj.mpRegen) parts.push(`+${gainObj.mpRegen} Regen MP`);
    if (gainObj.acc) parts.push(`+${gainObj.acc} ACC`);
    if (gainObj.eva) parts.push(`+${gainObj.eva} EVA`);
    if (gainObj.aspd) parts.push(`+${round1(gainObj.aspd * 100)}% ASPD`);
    if (gainObj.move) parts.push(`+${round1(gainObj.move * 100)}% Move`);
    return parts.join(", ");
  }

  function computeHeroAttributes(opts) {
    const {
      classId = "tanker",
      level = 1,
      allocStats = { str: 0, dex: 0, int: 0, con: 0 },
      equipped = {},
      guardianId = 1,
      warCry = false,
      aegis = false
    } = opts || {};

    const base = CLASS_BASE_STATS[classId] || CLASS_BASE_STATS.tanker;
    const aff = STAT_AFFINITY[classId] || STAT_AFFINITY.tanker;
    const lv = clampLevel(level);
    const lvUps = lv - 1;
    const norm = normalizeAllocStats(allocStats);

    const w = equipped.weapon || null;
    const a = equipped.armor || null;
    const r = equipped.relic || null;
    const isCaster = classId === "wizard" || classId === "priest";

    const rawGearAtk = (w ? w.baseAtk : 0) + (a ? a.baseAtk : 0) + (r ? r.baseAtk : 0);
    const rawGearDef = (w ? w.baseDef : 0) + (a ? a.baseDef : 0) + (r ? r.baseDef : 0);
    const armorHpBonus = a ? Math.round(a.baseDef * 2.2) : 0;
    const relicMpBonus = r ? r.baseAtk * 2 : 0;

    let addHp = 0, addMp = 0, addAtk = 0, addMatk = 0, addDef = 0, addMdef = 0;
    let addAspd = 0, addMove = 0, addAcc = 0, addEva = 0, addMpRegen = 0;
    for (const k of STAT_KEYS) {
      const pt = norm[k];
      const g = aff[k];
      if (!pt || !g) continue;
      if (g.hp) addHp += pt * g.hp;
      if (g.mp) addMp += pt * g.mp;
      if (g.atk) addAtk += pt * g.atk;
      if (g.matk) addMatk += pt * g.matk;
      if (g.def) addDef += pt * g.def;
      if (g.mdef) addMdef += pt * g.mdef;
      if (g.aspd) addAspd += pt * g.aspd;
      if (g.move) addMove += pt * g.move;
      if (g.acc) addAcc += pt * g.acc;
      if (g.eva) addEva += pt * g.eva;
      if (g.mpRegen) addMpRegen += pt * g.mpRegen;
    }

    const baseHp = base.baseHp + lvUps * base.hpPerLv;
    const baseMp = base.baseMp + lvUps * base.mpPerLv;
    const baseAtk = base.baseAtk + lvUps * base.atkPerLv;
    const baseMatk = base.baseMatk + lvUps * base.matkPerLv;
    const baseDef = base.baseDef + lvUps * base.defPerLv;
    const baseMdef = base.baseMdef + lvUps * base.mdefPerLv;

    const gearAtk = classId === "priest"
      ? Math.round(rawGearAtk * 0.30)
      : isCaster
        ? Math.round(rawGearAtk * 0.45)
        : rawGearAtk;
    const gearMatk = isCaster ? rawGearAtk : Math.round(rawGearAtk * 0.35);
    const gearDef = rawGearDef;
    const gearMdef = Math.round(rawGearDef * 0.75);

    const maxHp = Math.round(baseHp + addHp + armorHpBonus);
    const maxMp = Math.round(baseMp + addMp + relicMpBonus);
    let atk = baseAtk + addAtk + gearAtk;
    let matk = baseMatk + addMatk + gearMatk;
    let def = baseDef + addDef + gearDef;
    let mdef = baseMdef + addMdef + gearMdef;
    let critChance = base.critChance;
    const blockChance = base.blockChance;
    const acc = round1(base.baseAcc + addAcc);
    const eva = round1(base.baseEva + addEva);
    const mpRegen = round1(base.mpRegen + addMpRegen);
    let moveBonus = lvUps * (base.movePctPerLv || 0) + addMove;
    let aspdBonus = lvUps * (base.aspdPctPerLv || 0) + addAspd;

    // Guardian spirits
    if (guardianId === 1) moveBonus += 0.10;
    else if (guardianId === 2) { atk *= 1.12; matk *= 1.12; }
    else if (guardianId === 3) critChance += 0.10;
    else if (guardianId === 4) { def *= 1.15; mdef *= 1.15; }

    // Active skill buffs
    if (warCry) {
      atk *= 1.35;
      matk *= 1.35;
      moveBonus += 0.18;
      aspdBonus += 0.20;
    }
    if (aegis) {
      def *= 1.50;
      mdef *= 1.50;
    }

    // Apply hard anti-desync caps
    const cappedMoveBonus = Math.min(SPEED_CAPS.MOVE_SPEED_MAX_PCT, moveBonus);
    const cappedAspdBonus = Math.min(SPEED_CAPS.ASPD_MAX_PCT, aspdBonus);
    const speed = Math.round(base.baseSpeed * (1 + cappedMoveBonus));
    const attackCd = Math.max(0.12, base.baseAttackCd / (1 + cappedAspdBonus));

    return {
      classId,
      bestStat: base.bestStat,
      level: lv,
      maxHp,
      maxMp,
      mpRegen,
      atk: round1(atk),
      matk: round1(matk),
      def: round1(def),
      mdef: round1(mdef),
      baseAtk: round1(baseAtk),
      gearAtk,
      baseMatk: round1(baseMatk),
      gearMatk,
      baseDef: round1(baseDef),
      gearDef,
      baseMdef: round1(baseMdef),
      gearMdef,
      armorHpBonus,
      relicMpBonus,
      acc,
      eva,
      speed,
      range: base.range,
      projectileSpeed: base.projectileSpeed,
      basicDamageMultiplier: base.basicDamageMultiplier,
      moveBonusPct: round1(cappedMoveBonus * 100),
      moveCapped: moveBonus >= SPEED_CAPS.MOVE_SPEED_MAX_PCT - 0.0001,
      aspdBonusPct: round1(cappedAspdBonus * 100),
      aspdCapped: aspdBonus >= SPEED_CAPS.ASPD_MAX_PCT - 0.0001,
      attackCd: Math.round(attackCd * 1000) / 1000,
      critChance: Math.min(0.75, critChance),
      blockChance,
      dmgReduction: base.dmgReduction
    };
  }

  return {
    MAX_LEVEL,
    POINTS_PER_LEVEL,
    HP_SCALE,
    STAT_KEYS,
    STAT_META,
    SPEED_CAPS,
    CLASS_BASE_STATS,
    STAT_AFFINITY,
    DUNGEON_SCALING_TABLE,
    clamp,
    clampLevel,
    getNextXp,
    getDungeonScaling,
    computeHitChance,
    computeMitigatedDamage,
    computeHeroAttributes,
    normalizeAllocStats,
    formatStatHint,
    round1
  };
});
