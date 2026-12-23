(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(typeof window !== "undefined" ? window.SoltiaBalance : null);
  } else {
    root.SoltiaDungeons = factory(root.SoltiaBalance);
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function (balanceApi) {
  "use strict";

  const ARCHETYPE_MULTIPLIERS = {
    balanced: { hp: 1.00, atk: 1.00, matk: 1.00, def: 1.00, mdef: 1.00, acc: 1.00, eva: 1.00, speed: 115, ranged: false, roleLabel: "Seimbang" },
    agile:    { hp: 0.75, atk: 1.05, matk: 1.00, def: 0.75, mdef: 0.85, acc: 1.15, eva: 1.65, speed: 165, ranged: false, roleLabel: "Gesit / EVA Tinggi" },
    armored:  { hp: 1.35, atk: 0.95, matk: 0.90, def: 1.85, mdef: 0.65, acc: 1.00, eva: 0.60, speed: 85,  ranged: false, roleLabel: "Armor / DEF Tinggi" },
    bruiser:  { hp: 1.10, atk: 1.35, matk: 0.90, def: 0.95, mdef: 0.80, acc: 1.05, eva: 1.00, speed: 130, ranged: false, roleLabel: "Brutal / ATK Tinggi" },
    caster:   { hp: 0.80, atk: 0.75, matk: 1.40, def: 0.65, mdef: 1.70, acc: 1.10, eva: 1.05, speed: 105, ranged: true,  roleLabel: "Sihir / M.ATK Jauh" },
    boss:     { hp: 6.50, atk: 1.45, matk: 1.45, def: 1.30, mdef: 1.30, acc: 1.25, eva: 1.05, speed: 118, isBoss: true, spriteScale: 1.65, roleLabel: "BOSS" }
  };

  function getBalance() {
    if (balanceApi) return balanceApi;
    if (typeof window !== "undefined" && window.SoltiaBalance) return window.SoltiaBalance;
    return null;
  }

  function buildMonsterStats(template, level, partySize = 1) {
    const bal = getBalance();
    const lv = Math.max(1, Math.min(30, Math.round(Number(level) || (template && template.level) || 1)));
    const archKey = (template && template.archetype) || "balanced";
    const arch = ARCHETYPE_MULTIPLIERS[archKey] || ARCHETYPE_MULTIPLIERS.balanced;
    const sc = bal && bal.getDungeonScaling
      ? bal.getDungeonScaling(partySize)
      : { partySize: 1, hpMult: 1, atkMult: 1, spawnMult: 1, dropBonus: 0 };

    const baseHp = Math.round(55 + lv * 28 + Math.pow(lv, 1.55) * 6);
    const baseAtk = Math.round(10 + lv * 3.2);
    const baseMAtk = Math.round(10 + lv * 3.4);
    const baseDef = Math.round(8 + lv * 2.8);
    const baseMDef = Math.round(8 + lv * 2.8);
    const baseAcc = Math.round(12 + lv * 2.2);
    const baseEva = Math.round(8 + lv * 2.0);

    const extraHp = (template && template.hpMultOverride) || 1;
    const extraAtk = (template && template.atkMultOverride) || 1;
    const extraDef = (template && template.defMultOverride) || 1;
    const extraMdef = (template && template.mdefMultOverride) || 1;

    const isBoss = Boolean((template && template.isBoss) || arch.isBoss);
    const hp = Math.max(10, Math.round(baseHp * arch.hp * extraHp * sc.hpMult));
    const atk = Math.max(3, Math.round(baseAtk * arch.atk * extraAtk * sc.atkMult));
    const matk = Math.max(3, Math.round(baseMAtk * arch.matk * extraAtk * sc.atkMult));
    const def = Math.max(1, Math.round(baseDef * arch.def * extraDef));
    const mdef = Math.max(1, Math.round(baseMDef * arch.mdef * extraMdef));
    const acc = Math.round(baseAcc * (arch.acc || 1.0));
    const eva = Math.round(baseEva * arch.eva);
    const speed = (template && template.speed) || arch.speed;

    const spriteScale = isBoss ? 1.65 : ((template && template.spriteScale) || 1.0);
    const baseRadius = (template && template.radius) || 17;
    const radius = isBoss ? Math.round(baseRadius * 1.65) : baseRadius;

    const xp = bal && bal.baseMonsterXp
      ? bal.baseMonsterXp(lv, isBoss)
      : Math.round((22 + 12 * lv) * (isBoss ? 10 : 1));
    const gold = Math.round((12 + lv * 10) * (isBoss ? 5 : 1));

    return {
      ...template,
      kind: template.kind,
      name: template.name,
      level: lv,
      archetype: archKey,
      roleLabel: (template && template.roleLabel) || arch.roleLabel,
      maxHp: hp,
      hp,
      atk,
      matk,
      def,
      mdef,
      acc,
      eva,
      speed,
      ranged: template.ranged !== undefined ? template.ranged : Boolean(arch.ranged),
      isBoss,
      spriteScale,
      radius,
      aggro: (template && template.aggro) || (isBoss ? 680 : 420),
      xp,
      gold
    };
  }

  const TIER_GEAR_TEMPLATES = {
    t1_crystal_edge: { tplId: "t1_crystal_edge", itemName: "Belati Kristal T1", itemType: 0, rarity: 1, element: 1, baseAtk: 10, baseDef: 2, tier: 1 },
    t1_crystal_guard: { tplId: "t1_crystal_guard", itemName: "Zirah Kristal Dangkal T1", itemType: 1, rarity: 1, element: 4, baseAtk: 1, baseDef: 9, tier: 1 },
    t2_venom_fang: { tplId: "t2_venom_fang", itemName: "Taring Akar Beracun T2", itemType: 0, rarity: 1, element: 1, baseAtk: 16, baseDef: 3, tier: 2 },
    t2_spore_mantle: { tplId: "t2_spore_mantle", itemName: "Jubah Spora Lumut T2", itemType: 1, rarity: 1, element: 4, baseAtk: 3, baseDef: 15, tier: 2 },
    t3_cursed_pick: { tplId: "t3_cursed_pick", itemName: "Kapak Besi Terkutuk T3", itemType: 0, rarity: 2, element: 4, baseAtk: 24, baseDef: 5, tier: 3 },
    t3_iron_bulwark: { tplId: "t3_iron_bulwark", itemName: "Pelat Tambang Besi T3", itemType: 1, rarity: 2, element: 4, baseAtk: 4, baseDef: 22, tier: 3 },
    t4_ignis_blade: { tplId: "t4_ignis_blade", itemName: "Pedang Naga Ignis T4", itemType: 0, rarity: 2, element: 2, baseAtk: 33, baseDef: 7, tier: 4 },
    t4_magma_plate: { tplId: "t4_magma_plate", itemName: "Zirah Vulkanik Kawah T4", itemType: 1, rarity: 2, element: 2, baseAtk: 6, baseDef: 29, tier: 4 },
    t5_frost_edge: { tplId: "t5_frost_edge", itemName: "Pedang Es Abadi T5", itemType: 0, rarity: 3, element: 3, baseAtk: 43, baseDef: 9, tier: 5 },
    t5_glacial_aegis: { tplId: "t5_glacial_aegis", itemName: "Aegis Glasial Abadi T5", itemType: 1, rarity: 3, element: 3, baseAtk: 8, baseDef: 38, tier: 5 },
    t6_abyss_reaver: { tplId: "t6_abyss_reaver", itemName: "Sabit Jurang Soltia T6", itemType: 0, rarity: 3, element: 3, baseAtk: 56, baseDef: 12, tier: 6 },
    t6_void_sovereign: { tplId: "t6_void_sovereign", itemName: "Zirah Penguasa Jurang T6", itemType: 1, rarity: 3, element: 3, baseAtk: 10, baseDef: 48, tier: 6 },
    t6_abyss_crown: { tplId: "t6_abyss_crown", itemName: "Relik Mahkota Jurang T6", itemType: 2, rarity: 3, element: 2, baseAtk: 24, baseDef: 24, tier: 6 }
  };

  const DUNGEON_TIERS = [
    {
      id: "crystal_cave",
      tier: 1,
      minLv: 1,
      maxLv: 5,
      name: "Goa Kristal Dangkal",
      subtitle: "Tier 1 • Lv. 1–5 • Gua Kristal Biru-Cyan",
      icon: "💎",
      theme: "cave",
      themeVisual: {
        bgStops: ["#18344c", "#0f2234", "#071019"],
        floorTop: "#24435f",
        floorMid: "#1a334a",
        floorBot: "#102130",
        wallTop: "#38bdf8",
        wallMid: "#1e3a5f",
        wallBot: "#0b1522",
        veinColor: "rgba(34, 211, 238, 0.55)",
        mossColor: "rgba(34, 211, 238, 0.16)",
        waterTop: "#0891b2",
        waterBot: "#0c4a6e",
        crystalColor: "#22d3ee",
        brazierColor: "#38bdf8",
        ambientTint: "rgba(34, 211, 238, 0.10)",
        moteColor: "rgba(103, 232, 249, 0.72)",
        moteType: "crystal"
      },
      monsters: [
        {
          kind: "t1_crystal_slime", name: "Slime Kristal", archetype: "balanced", level: 2,
          shape: "slime", color: "#22d3ee", accent: "#cffafe", radius: 16,
          drops: { matWind: 0.45, matStone: 0.25, potion: 0.25 }
        },
        {
          kind: "t1_cave_bat", name: "Kelelawar Gua", archetype: "agile", level: 3,
          shape: "bat", color: "#38bdf8", accent: "#e0f2fe", radius: 15,
          drops: { matWind: 0.55, matEssence: 0.25 }
        },
        {
          kind: "t1_pebble_golem", name: "Golem Kerikil", archetype: "armored", level: 4,
          shape: "golem", color: "#64748b", accent: "#67e8f9", radius: 19,
          drops: { matStone: 0.65, matSeal: 0.18 }
        }
      ],
      boss: {
        kind: "t1_boss_slime_king", name: "Raja Slime Kristal", archetype: "boss", level: 5,
        shape: "boss_slime", color: "#06b6d4", accent: "#fef08a", radius: 19,
        bossSkill: "leap_aoe",
        drops: { matWind: 1, matStone: 1, matSeal: 0.5, bookChance: 0.55 }
      },
      lootTiers: ["Gear Tier 1", "Batu & Kristal", "Kitab Skill"],
      gearDrops: ["t1_crystal_edge", "t1_crystal_guard", "wind_charm"],
      gearDropChance: 0.28,
      bookDrop: "book_tanker_5",
      spawnX: 28.5,
      spawnY: 10
    },
    {
      id: "venom_cavern",
      tier: 2,
      minLv: 6,
      maxLv: 10,
      name: "Goa Akar Beracun",
      subtitle: "Tier 2 • Lv. 6–10 • Gua Lumut Hijau & Spora",
      icon: "🕸️",
      theme: "cave",
      themeVisual: {
        bgStops: ["#153425", "#0e2419", "#07120c"],
        floorTop: "#204734",
        floorMid: "#183728",
        floorBot: "#0f241a",
        wallTop: "#4ade80",
        wallMid: "#166534",
        wallBot: "#071b10",
        veinColor: "rgba(163, 230, 53, 0.52)",
        mossColor: "rgba(74, 222, 128, 0.22)",
        waterTop: "#16a34a",
        waterBot: "#064e3b",
        crystalColor: "#4ade80",
        brazierColor: "#a3e635",
        ambientTint: "rgba(74, 222, 128, 0.11)",
        moteColor: "rgba(163, 230, 53, 0.72)",
        moteType: "spore"
      },
      monsters: [
        {
          kind: "t2_goblin_scout", name: "Goblin Pengintai", archetype: "agile", level: 7,
          shape: "goblin", color: "#84cc16", accent: "#ecfccb", radius: 16,
          drops: { matWind: 0.6, matEssence: 0.35, potion: 0.25 }
        },
        {
          kind: "t2_cave_spider", name: "Laba-Laba Gua", archetype: "bruiser", level: 8,
          shape: "spider", color: "#15803d", accent: "#bef264", radius: 18, onHitSlow: 1.8,
          drops: { matWind: 0.5, matStone: 0.45, matSeal: 0.22 }
        },
        {
          kind: "t2_spore_shroom", name: "Jamur Spora", archetype: "caster", level: 9,
          shape: "shroom", color: "#4ade80", accent: "#fef08a", radius: 17, projColor: "#a3e635",
          drops: { matEssence: 0.7, matWind: 0.4 }
        }
      ],
      boss: {
        kind: "t2_boss_spider_queen", name: "Ratu Laba-Laba Akar", archetype: "boss", level: 10,
        shape: "boss_spider", color: "#16a34a", accent: "#fde047", radius: 20,
        bossSkill: "web_summon", summonKind: "t2_cave_spider", summonName: "Anak Laba-Laba",
        drops: { matWind: 1, matStone: 1, matSeal: 0.7, matEssence: 1, bookChance: 0.65 }
      },
      lootTiers: ["Gear Tier 2", "Esensi & Segel", "Kitab Skill"],
      gearDrops: ["t2_venom_fang", "t2_spore_mantle", "wind_coat"],
      gearDropChance: 0.32,
      bookDrop: "book_archer_5",
      spawnX: 28.5,
      spawnY: 10
    },
    {
      id: "cursed_mine",
      tier: 3,
      minLv: 11,
      maxLv: 15,
      name: "Tambang Besi Terkutuk",
      subtitle: "Tier 3 • Lv. 11–15 • Batu Cokelat Gelap & Obor",
      icon: "⛏️",
      theme: "cave",
      themeVisual: {
        bgStops: ["#35251a", "#241911", "#110b07"],
        floorTop: "#4b3526",
        floorMid: "#39271c",
        floorBot: "#241810",
        wallTop: "#d97706",
        wallMid: "#5c3d28",
        wallBot: "#1c120b",
        veinColor: "rgba(245, 158, 11, 0.55)",
        mossColor: "rgba(180, 83, 9, 0.22)",
        waterTop: "#78350f",
        waterBot: "#291408",
        crystalColor: "#f59e0b",
        brazierColor: "#fb923c",
        ambientTint: "rgba(245, 158, 11, 0.12)",
        moteColor: "rgba(251, 191, 36, 0.68)",
        moteType: "ember"
      },
      monsters: [
        {
          kind: "t3_kobold_miner", name: "Kobold Penambang", archetype: "bruiser", level: 12,
          shape: "kobold", color: "#ea580c", accent: "#fed7aa", radius: 17,
          drops: { matStone: 0.75, matWind: 0.45, potion: 0.28 }
        },
        {
          kind: "t3_shield_skeleton", name: "Tengkorak Perisai", archetype: "armored", level: 13,
          shape: "skeleton", color: "#cbd5e1", accent: "#f59e0b", radius: 19,
          drops: { matStone: 0.8, matSeal: 0.35 }
        },
        {
          kind: "t3_bone_mage", name: "Penyihir Tulang", archetype: "caster", level: 14,
          shape: "mage", color: "#9333ea", accent: "#f3e8ff", radius: 17, projColor: "#c084fc",
          drops: { matEssence: 0.8, matSeal: 0.3, bookChance: 0.20 }
        }
      ],
      boss: {
        kind: "t3_boss_iron_foreman", name: "Mandor Golem Besi", archetype: "boss", level: 15,
        shape: "boss_golem", color: "#78716c", accent: "#f59e0b", radius: 21,
        bossSkill: "heavy_slam",
        drops: { matStone: 1, matSeal: 1, matEssence: 1, bookChance: 0.75 }
      },
      lootTiers: ["Gear Tier 3", "Batu & Segel", "Kitab Skill"],
      gearDrops: ["t3_cursed_pick", "t3_iron_bulwark", "sentinel_plate"],
      gearDropChance: 0.36,
      bookDrop: "book_warrior_5",
      spawnX: 28.5,
      spawnY: 10
    },
    {
      id: "magma_hollow",
      tier: 4,
      minLv: 16,
      maxLv: 20,
      name: "Kawah Magma Soltia",
      subtitle: "Tier 4 • Lv. 16–20 • Vulkanik Gelap & Bara Api",
      icon: "🌋",
      theme: "cave",
      themeVisual: {
        bgStops: ["#3c1614", "#270d0c", "#120605"],
        floorTop: "#4f211c",
        floorMid: "#391714",
        floorBot: "#220c0b",
        wallTop: "#f97316",
        wallMid: "#5b1f1a",
        wallBot: "#1c0908",
        veinColor: "rgba(249, 115, 22, 0.65)",
        mossColor: "rgba(239, 68, 68, 0.22)",
        waterTop: "#ea580c",
        waterBot: "#7f1d1d",
        crystalColor: "#f97316",
        brazierColor: "#ef4444",
        ambientTint: "rgba(239, 68, 68, 0.14)",
        moteColor: "rgba(251, 146, 60, 0.78)",
        moteType: "lava"
      },
      monsters: [
        {
          kind: "t4_fire_salamander", name: "Salamander Api", archetype: "agile", level: 17,
          shape: "salamander", color: "#f97316", accent: "#fef08a", radius: 17,
          drops: { matWind: 0.65, matEssence: 0.6, potion: 0.3 }
        },
        {
          kind: "t4_ash_knight", name: "Ksatria Abu", archetype: "armored", level: 18,
          shape: "knight", color: "#991b1b", accent: "#fb923c", radius: 20,
          drops: { matStone: 0.85, matSeal: 0.42 }
        },
        {
          kind: "t4_magma_imp", name: "Imp Magma", archetype: "caster", level: 19,
          shape: "imp", color: "#ef4444", accent: "#fde047", radius: 16, projColor: "#f97316",
          drops: { matEssence: 0.85, matSeal: 0.35, bookChance: 0.25 }
        }
      ],
      boss: {
        kind: "t4_boss_ignis_dragon", name: "Naga Tanah Ignis", archetype: "boss", level: 20,
        shape: "boss_dragon", color: "#dc2626", accent: "#fde047", radius: 21,
        bossSkill: "dragon_fire",
        drops: { matWind: 1, matStone: 1, matSeal: 1, matEssence: 1, bookChance: 0.85 }
      },
      lootTiers: ["Gear Tier 4", "Segel & Esensi", "Kitab Skill"],
      gearDrops: ["t4_ignis_blade", "t4_magma_plate"],
      gearDropChance: 0.40,
      bookDrop: "book_wizard_5",
      spawnX: 28.5,
      spawnY: 10
    },
    {
      id: "frost_ruins",
      tier: 5,
      minLv: 21,
      maxLv: 25,
      name: "Reruntuhan Es Abadi",
      subtitle: "Tier 5 • Lv. 21–25 • Es Biru Tua & Partikel Salju",
      icon: "❄️",
      theme: "cave",
      themeVisual: {
        bgStops: ["#122b4f", "#0d1f3a", "#061020"],
        floorTop: "#1f4273",
        floorMid: "#163157",
        floorBot: "#0d1f38",
        wallTop: "#93c5fd",
        wallMid: "#1e3a8a",
        wallBot: "#0a1630",
        veinColor: "rgba(186, 230, 253, 0.65)",
        mossColor: "rgba(96, 165, 250, 0.20)",
        waterTop: "#38bdf8",
        waterBot: "#1e3a8a",
        crystalColor: "#93c5fd",
        brazierColor: "#60a5fa",
        ambientTint: "rgba(96, 165, 250, 0.14)",
        moteColor: "rgba(224, 242, 254, 0.82)",
        moteType: "snow"
      },
      monsters: [
        {
          kind: "t5_frost_wolf", name: "Serigala Es", archetype: "agile", level: 22,
          shape: "wolf", color: "#38bdf8", accent: "#f0f9ff", radius: 17, speed: 175,
          drops: { matWind: 0.75, matEssence: 0.65, potion: 0.35 }
        },
        {
          kind: "t5_frost_guard", name: "Penjaga Es", archetype: "balanced", level: 23,
          hpMultOverride: 1.30, defMultOverride: 1.45, mdefMultOverride: 1.45, speed: 95,
          roleLabel: "Tanky DEF & M.DEF", shape: "knight", color: "#3b82f6", accent: "#e0f2fe", radius: 20,
          drops: { matStone: 0.9, matSeal: 0.5 }
        },
        {
          kind: "t5_snow_spirit", name: "Roh Salju", archetype: "caster", level: 24,
          shape: "spirit", color: "#bae6fd", accent: "#ffffff", radius: 17, onHitSlow: 2.0, projColor: "#60a5fa",
          drops: { matEssence: 0.9, matSeal: 0.45, bookChance: 0.3 }
        }
      ],
      boss: {
        kind: "t5_boss_frost_knight", name: "Ksatria Es Abadi", archetype: "boss", level: 25,
        shape: "boss_knight", color: "#0284c7", accent: "#e0f2fe", radius: 21,
        bossSkill: "frost_storm",
        drops: { matWind: 1, matStone: 1, matSeal: 1, matEssence: 1, bookChance: 0.95 }
      },
      lootTiers: ["Gear Tier 5", "Segel Tinggi", "Kitab Skill"],
      gearDrops: ["t5_frost_edge", "t5_glacial_aegis", "soltia_excalibur"],
      gearDropChance: 0.45,
      bookDrop: "book_priest_5",
      spawnX: 28.5,
      spawnY: 10
    },
    {
      id: "shadow_abyss",
      tier: 6,
      minLv: 26,
      maxLv: 30,
      name: "Jurang Bayangan Soltia",
      subtitle: "Tier 6 • Lv. 26–30 • Obsidian Ungu & Rune Menyala",
      icon: "🌑",
      theme: "cave",
      themeVisual: {
        bgStops: ["#211138", "#150a24", "#080410"],
        floorTop: "#311a52",
        floorMid: "#23123c",
        floorBot: "#140924",
        wallTop: "#c084fc",
        wallMid: "#3b1764",
        wallBot: "#0f061c",
        veinColor: "rgba(216, 180, 254, 0.7)",
        mossColor: "rgba(168, 85, 247, 0.24)",
        waterTop: "#7e22ce",
        waterBot: "#2e1065",
        crystalColor: "#c084fc",
        brazierColor: "#e879f9",
        ambientTint: "rgba(168, 85, 247, 0.16)",
        moteColor: "rgba(232, 121, 249, 0.78)",
        moteType: "rune"
      },
      monsters: [
        {
          kind: "t6_shadow_assassin", name: "Bayangan Pembunuh", archetype: "agile", level: 27,
          atkMultOverride: 1.25, shape: "assassin", color: "#9333ea", accent: "#f5d0fe", radius: 17, speed: 178,
          drops: { matWind: 0.85, matEssence: 0.8, potion: 0.4 }
        },
        {
          kind: "t6_dark_knight", name: "Ksatria Kegelapan", archetype: "armored", level: 28,
          hpMultOverride: 1.20, shape: "knight", color: "#4c1d95", accent: "#e879f9", radius: 21,
          drops: { matStone: 0.95, matSeal: 0.65 }
        },
        {
          kind: "t6_abyss_cultist", name: "Kultis Jurang", archetype: "caster", level: 29,
          shape: "mage", color: "#a855f7", accent: "#fde047", radius: 18, projColor: "#e879f9",
          drops: { matEssence: 0.95, matSeal: 0.6, bookChance: 0.45 }
        }
      ],
      boss: {
        kind: "t6_boss_abyss_lord", name: "Penguasa Jurang Soltia", archetype: "boss", level: 30,
        shape: "boss_abyss", color: "#6b21a8", accent: "#fde047", radius: 22,
        bossSkill: "abyss_lord", summonKind: "t6_shadow_assassin", summonName: "Bayangan Pengikut",
        drops: { matWind: 1, matStone: 1, matSeal: 1, matEssence: 1, bookChance: 1.0 }
      },
      lootTiers: ["Gear Tier 6 (Legendaris)", "Full Material", "Kitab Skill"],
      gearDrops: ["t6_abyss_reaver", "t6_void_sovereign", "t6_abyss_crown", "guardian_heart"],
      gearDropChance: 0.55,
      bookDrop: "book_tanker_5",
      spawnX: 28.5,
      spawnY: 10
    }
  ];

  function getDungeonById(id) {
    return DUNGEON_TIERS.find((d) => d.id === id) || null;
  }

  function getDungeonDifficultyBadge(playerLevel, dungeon) {
    const pLv = Math.max(1, Math.min(30, Math.round(Number(playerLevel) || 1)));
    const minLv = dungeon.minLv;
    const maxLv = dungeon.maxLv;
    if (pLv - maxLv > 5) {
      return {
        key: "low",
        label: "Level Terlalu Rendah — XP 25%",
        shortLabel: "XP 25%",
        color: "#94a3b8",
        bg: "rgba(148, 163, 184, 0.16)",
        border: "rgba(148, 163, 184, 0.42)"
      };
    }
    if (pLv < minLv) {
      const gap = minLv - pLv;
      if (gap >= 5) {
        return {
          key: "dangerous",
          label: "Berbahaya",
          shortLabel: "Berbahaya",
          color: "#f87171",
          bg: "rgba(239, 68, 68, 0.18)",
          border: "rgba(239, 68, 68, 0.5)"
        };
      }
      return {
        key: "challenging",
        label: "Menantang",
        shortLabel: "Menantang",
        color: "#facc15",
        bg: "rgba(234, 179, 8, 0.18)",
        border: "rgba(234, 179, 8, 0.5)"
      };
    }
    return {
      key: "ideal",
      label: "Ideal",
      shortLabel: "Ideal",
      color: "#4ade80",
      bg: "rgba(34, 197, 94, 0.18)",
      border: "rgba(34, 197, 94, 0.5)"
    };
  }

  return {
    ARCHETYPE_MULTIPLIERS,
    TIER_GEAR_TEMPLATES,
    DUNGEON_TIERS,
    buildMonsterStats,
    getDungeonById,
    getDungeonDifficultyBadge
  };
});
