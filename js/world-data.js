(function () {
  const ELEMENTS = {
    0: { id: 0, name: "Netral", color: "#cbd5e1", badge: "⚔️" },
    1: { id: 1, name: "Angin (Sylph)", color: "#10b981", badge: "🌪️" },
    2: { id: 2, name: "Api (Ignis)", color: "#f97316", badge: "🔥" },
    3: { id: 3, name: "Petir (Volt)", color: "#eab308", badge: "⚡" },
    4: { id: 4, name: "Tanah (Terra)", color: "#a16207", badge: "🪨" }
  };

  const RARITIES = {
    0: { id: 0, name: "Common", color: "#94a3b8" },
    1: { id: 1, name: "Rare", color: "#38bdf8" },
    2: { id: 2, name: "Epic", color: "#c084fc" },
    3: { id: 3, name: "Mythic", color: "#f59e0b" }
  };

  const ITEM_TYPES = {
    0: "Senjata",
    1: "Zirah",
    2: "Relik",
    3: "Guardian Spirit"
  };

  // -------------------------------------------------------------------------
  // 5 Distinct Playable Classes
  // -------------------------------------------------------------------------
  const HERO_CLASSES = {
    tanker: {
      id: "tanker",
      hotkey: "F1",
      name: "Tanker",
      sub: "Guardian • Perisai & Pedang",
      weaponLabel: "Perisai & Pedang",
      icon: "🛡️",
      visuals: { inGameSprite: "assets/tanker_part_torso.png", statusPortrait: "assets/tanker_status_normal.png", avatarPortrait: "assets/tanker_part_head_front.png" },
      color: "#38bdf8",
      accent: "#dc2626",
      cloakColor: "#991b1b",
      armorTint: "#cbd5e1",
      baseHp: 140,
      hpPerLv: 22,
      baseMp: 60,
      mpPerLv: 4,
      baseAtk: 16,
      atkPerLv: 2.5,
      baseDef: 16,
      defPerLv: 3.5,
      speed: 165,
      critChance: 0.06,
      attackCd: 0.95,
      attackRange: 60,
      mpRegen: 3.2,
      dmgReduction: 0.22,
      dodgeName: "Shield Dash",
      dodgeCd: 0.72,
      passive: "Benteng Baja: -22% dmg diterima & kebal dorongan",
      ratings: { hp: 5, atk: 3, def: 5, spd: 3, rng: 1 },
      skills: [
        { slot: 1, name: "Shield Bash", icon: "🛡️", mp: 12, cd: 8.5, color: "#38bdf8", desc: "Siaga tangkis: aktif saat hit pertama musuh masuk, tangkis 5 dtk serangan berikutnya" },
        { slot: 2, name: "Aegis Guard", icon: "✨", mp: 16, cd: 5.5, color: "#fbbf24", desc: "Menaikkan +50% DEF & M.DEF selama 5 dtk + perisai energi" },
        { slot: 3, name: "Taunt Slam", icon: "💥", mp: 18, cd: 5.0, color: "#60a5fa", desc: "Hentak tanah AoE, tarik perhatian musuh & slow" },
        { slot: 4, name: "Divine Bastion", icon: "🏰", mp: 24, cd: 9.0, color: "#f59e0b", desc: "Perisai energi besar + pulihkan 28% HP & ledakan" },
        { slot: 5, name: "Last Stand", icon: "❤️‍🔥", mp: "ALL MP", cd: 300, color: "#ef4444", desc: "Aktif otomatis saat HP < 10% Max HP: Heal 100% HP, kuras seluruh MP (CD 5 menit)" }
      ],
      allies: ["wizard", "priest"]
    },

    archer: {
      id: "archer",
      hotkey: "F2",
      name: "Archer",
      sub: "Ranger • Panah Cepat",
      weaponLabel: "Busur & Panah",
      icon: "🏹",
      visuals: { inGameSprite: "assets/archer_part_torso.png", statusPortrait: "assets/archer_status_normal.png", avatarPortrait: "assets/archer_part_head_front.png" },
      color: "#10b981",
      accent: "#a7f3d0",
      cloakColor: "#047857",
      armorTint: "#065f46",
      baseHp: 96,
      hpPerLv: 14,
      baseMp: 65,
      mpPerLv: 6,
      baseAtk: 21,
      atkPerLv: 3.5,
      baseDef: 7,
      defPerLv: 1.8,
      speed: 235,
      critChance: 0.20,
      attackCd: 1.20,
      attackRange: 360,
      mpRegen: 4.0,
      dmgReduction: 0,
      dodgeName: "Quick Roll",
      dodgeCd: 0.56,
      passive: "Mata Elang: +24% Crit & panah super cepat",
      ratings: { hp: 2, atk: 4, def: 2, spd: 5, rng: 5 },
      skills: [
        { slot: 1, name: "Fan Volley", icon: "🏹", mp: 12, cd: 2.6, color: "#10b981", desc: "Tembak 5 panah menyebar berkecepatan tinggi" },
        { slot: 2, name: "Piercing Shot", icon: "💚", mp: 16, cd: 4.0, color: "#34d399", desc: "Cast 1.2 dtk (diam): panah emerald-emas 1840px (2.6x ATK, tembus 30% DEF)" },
        { slot: 3, name: "Arrow Rain", icon: "🌧️", mp: 20, cd: 6.2, color: "#2dd4bf", desc: "Hujan 14 panah mematikan di area bidikan (jarak maks 2x hit biasa / 720px)" },
        { slot: 4, name: "Vault Trap", icon: "🪤", mp: 14, cd: 5.0, color: "#84cc16", desc: "Lompat mundur cepat & pasang jebakan akar slow" }
      ],
      allies: ["tanker", "priest"]
    },

    warrior: {
      id: "warrior",
      hotkey: "F3",
      name: "Warrior",
      sub: "Berserker • Pedang Besar",
      weaponLabel: "Greatsword",
      icon: "⚔️",
      visuals: { inGameSprite: "assets/warrior_part_torso.png", statusPortrait: "assets/warrior_status_normal.png", avatarPortrait: "assets/warrior_part_head_front.png" },
      color: "#ef4444",
      accent: "#fca5a5",
      cloakColor: "#991b1b",
      armorTint: "#dc2626",
      baseHp: 120,
      hpPerLv: 18,
      baseMp: 55,
      mpPerLv: 4,
      baseAtk: 20,
      atkPerLv: 4.0,
      baseDef: 11,
      defPerLv: 2.5,
      speed: 215,
      critChance: 0.14,
      attackCd: 0.45,
      attackRange: 65,
      mpRegen: 3.0,
      dmgReduction: 0.08,
      dodgeName: "Battle Dash",
      dodgeCd: 0.62,
      passive: "Semangat Tempur: Lifesteal 6% pada Critical & atk spd tinggi",
      ratings: { hp: 4, atk: 5, def: 3, spd: 4, rng: 2 },
      skills: [
        { slot: 1, name: "Whirlwind", icon: "🌀", mp: 14, cd: 3.8, color: "#ef4444", desc: "Berputar 360° menebas semua musuh sambil bergerak" },
        { slot: 2, name: "Power Cleave", icon: "🔥", mp: 14, cd: 3.4, color: "#f97316", desc: "Tebasan sabit besar menembus musuh ke depan" },
        { slot: 3, name: "War Cry", icon: "📣", mp: 16, cd: 7.0, color: "#fbbf24", desc: "Auman perang: +40% ATK & +25% Speed selama 5 dtk" },
        { slot: 4, name: "Heroic Leap", icon: "☄️", mp: 20, cd: 6.5, color: "#dc2626", desc: "Melompat tinggi & menghantam tanah (AoE + Stun)" }
      ],
      allies: ["tanker", "priest"]
    },

    wizard: {
      id: "wizard",
      hotkey: "F4",
      name: "Wizard",
      sub: "Archmage • Sihir Elemen",
      weaponLabel: "Tongkat Sihir",
      icon: "🔮",
      visuals: { inGameSprite: "assets/wizard_part_torso.png", statusPortrait: "assets/wizard_status_normal.png", avatarPortrait: "assets/wizard_part_head_front.png" },
      color: "#a855f7",
      accent: "#e9d5ff",
      cloakColor: "#581c87",
      armorTint: "#7e22ce",
      baseHp: 82,
      hpPerLv: 10,
      baseMp: 110,
      mpPerLv: 12,
      baseAtk: 24,
      atkPerLv: 4.5,
      baseDef: 6,
      defPerLv: 1.2,
      speed: 195,
      critChance: 0.15,
      attackCd: 1.35,
      attackRange: 280,
      mpRegen: 6.5,
      dmgReduction: 0,
      dodgeName: "Arcane Blink",
      dodgeCd: 0.78,
      passive: "Arus Arcane: Regenerasi MP 2x cepat & jangkauan AoE luas",
      ratings: { hp: 2, atk: 5, def: 1, spd: 3, rng: 5 },
      skills: [
        { slot: 1, name: "Fireball", icon: "🔥", mp: 16, cd: 2.6, color: "#f97316", desc: "Bola api meledak AoE & membakar musuh" },
        { slot: 2, name: "Frost Nova", icon: "❄️", mp: 18, cd: 4.8, color: "#38bdf8", desc: "Gelombang es membekukan musuh di sekeliling (2 dtk)" },
        { slot: 3, name: "Chain Bolt", icon: "⚡", mp: 20, cd: 4.0, color: "#facc15", desc: "Petir berantai menyambar hingga 6 musuh sekaligus" },
        { slot: 4, name: "Fire Storm", icon: "🔥", mp: "50% MP", cd: 7.5, color: "#f97316", desc: "Hujan 5 pilar api dahsyat (jarak maks 2x hit biasa / 560px), menguras 50% Max MP" }
      ],
      allies: ["tanker", "priest"]
    },

    priest: {
      id: "priest",
      hotkey: "F5",
      name: "Priest",
      sub: "Cleric • Penyembuh Suci",
      weaponLabel: "Tongkat Cahaya",
      icon: "✨",
      visuals: { inGameSprite: "assets/priest_part_torso.png", statusPortrait: "assets/priest_status_normal.png", avatarPortrait: "assets/priest_part_head_front.png" },
      color: "#facc15",
      accent: "#fef9c3",
      cloakColor: "#f8fafc",
      armorTint: "#eab308",
      baseHp: 102,
      hpPerLv: 13,
      baseMp: 115,
      mpPerLv: 14,
      baseAtk: 4.8,
      atkPerLv: 0.75,
      baseDef: 10,
      defPerLv: 1.8,
      speed: 124,
      critChance: 0.06,
      attackCd: 1.27,
      attackRange: 52,
      mpRegen: 7.5,
      dmgReduction: 0.08,
      dodgeName: "Radiant Glide",
      dodgeCd: 0.68,
      passive: "Rahmat Murni: Tanpa skill serangan; hit 30% & kecepatan 75% dari Tanker",
      ratings: { hp: 3, atk: 1, def: 3, spd: 2, rng: 1 },
      skills: [
        { slot: 1, name: "Divine Heal", icon: "💚", mp: 16, cd: 3.2, color: "#4ade80", desc: "Tembakkan bola cahaya penyembuh jarak jauh (meledak AoE heal teman)" },
        { slot: 2, name: "Sanctuary", icon: "🌟", mp: 20, cd: 6.0, color: "#facc15", desc: "Lingkaran suci 5.5 dtk: memulihkan HP party di area" },
        { slot: 3, name: "Holy Shield", icon: "🛡️", mp: 20, cd: 6.8, color: "#38bdf8", desc: "Perisai suci + aura pelindung untuk diri & party" },
        { slot: 4, name: "Sacred Grace", icon: "👼", mp: 24, cd: 8.0, color: "#fbbf24", desc: "Pemulihan agung: +65% HP, perisai besar & hapus stun party" }
      ],
      allies: ["tanker", "archer"]
    }
  };

  const CLASS_ORDER = ["tanker", "archer", "warrior", "wizard", "priest"];

  const GUARDIANS = [
    {
      id: 1,
      key: "sylph",
      name: "Sylph",
      title: "Guardian Angin",
      element: 1,
      color: "#10b981",
      mpCost: 14,
      cooldown: 3.2,
      skillName: "Gale Slash",
      desc: "Bonus +10% Kecepatan Gerak.",
      passive: "+10% Kecepatan Gerak"
    },
    {
      id: 2,
      key: "ignis",
      name: "Ignis",
      title: "Guardian Api",
      element: 2,
      color: "#f97316",
      mpCost: 18,
      cooldown: 4.5,
      skillName: "Flame Nova",
      desc: "Bonus +12% ATK.",
      passive: "+12% Bonus ATK"
    },
    {
      id: 3,
      key: "volt",
      name: "Volt",
      title: "Guardian Petir",
      element: 3,
      color: "#facc15",
      mpCost: 16,
      cooldown: 4.0,
      skillName: "Chain Thunder",
      desc: "Bonus +10% Peluang Critical.",
      passive: "+10% Peluang Critical"
    },
    {
      id: 4,
      key: "terra",
      name: "Terra",
      title: "Guardian Tanah",
      element: 4,
      color: "#d97706",
      mpCost: 20,
      cooldown: 6.5,
      skillName: "Stone Aegis",
      desc: "Bonus +15% DEF.",
      passive: "+15% Bonus DEF"
    }
  ];

  const GEAR_TEMPLATES = {
    iron_blade: {
      tplId: "iron_blade",
      itemName: "Senjata Besi Rania",
      itemType: 0,
      rarity: 0,
      element: 0,
      baseAtk: 9,
      baseDef: 2
    },
    wind_saber: {
      tplId: "wind_saber",
      itemName: "Senjata Angin Soltia",
      itemType: 0,
      rarity: 1,
      element: 1,
      baseAtk: 15,
      baseDef: 3
    },
    crusader_greatsword: {
      tplId: "crusader_greatsword",
      itemName: "Relik Crusader",
      itemType: 0,
      rarity: 1,
      element: 2,
      baseAtk: 18,
      baseDef: 3
    },
    zephyr_fang: {
      tplId: "zephyr_fang",
      itemName: "Taring Zephyros",
      itemType: 0,
      rarity: 2,
      element: 1,
      baseAtk: 28,
      baseDef: 5
    },
    soltia_excalibur: {
      tplId: "soltia_excalibur",
      itemName: "Pusaka Suci Soltia",
      itemType: 0,
      rarity: 3,
      element: 3,
      baseAtk: 38,
      baseDef: 8
    },
    traveler_tunic: {
      tplId: "traveler_tunic",
      itemName: "Tunik Pengelana",
      itemType: 1,
      rarity: 0,
      element: 0,
      baseAtk: 0,
      baseDef: 6
    },
    wind_coat: {
      tplId: "wind_coat",
      itemName: "Jubah Angin Rania",
      itemType: 1,
      rarity: 1,
      element: 1,
      baseAtk: 2,
      baseDef: 12
    },
    sentinel_plate: {
      tplId: "sentinel_plate",
      itemName: "Zirah Penjaga Kuil",
      itemType: 1,
      rarity: 2,
      element: 4,
      baseAtk: 4,
      baseDef: 20
    },
    wind_charm: {
      tplId: "wind_charm",
      itemName: "Jimat Angin Kuno",
      itemType: 2,
      rarity: 1,
      element: 1,
      baseAtk: 6,
      baseDef: 6
    },
    guardian_heart: {
      tplId: "guardian_heart",
      itemName: "Inti Hati Guardian",
      itemType: 2,
      rarity: 3,
      element: 2,
      baseAtk: 12,
      baseDef: 12
    }
  };

  const MIX_RECIPES = [
    {
      id: "mix_hp_potion",
      name: "Ramuan Penyembuh (x2)",
      kind: "consumable",
      icon: "🧪",
      cost: { matWind: 1, matEssence: 0, gold: 25 },
      desc: "Meracik 2x Ramuan HP (+90 HP saat digunakan)."
    },
    {
      id: "mix_mp_potion",
      name: "Ramuan Mana (x2)",
      kind: "consumable",
      icon: "💧",
      cost: { matWind: 1, matEssence: 1, gold: 30 },
      desc: "Meracik 2x Ramuan MP (+60 MP untuk skill class)."
    },
    {
      id: "mix_elixir",
      name: "Eliksir Soltia",
      kind: "consumable",
      icon: "✨",
      cost: { matWind: 2, matEssence: 2, gold: 60 },
      desc: "Memulihkan penuh HP & MP dalam sekejap."
    },
    {
      id: "mix_seal",
      name: "Segel Penjaga (Guardian Seal)",
      kind: "material",
      icon: "🛡️",
      cost: { matWind: 2, matEssence: 2, gold: 90 },
      desc: "Melindungi senjata/zirah agar TIDAK hancur saat gagal ditempa (+2 ke atas)."
    }
  ];

  // High-resolution world grid: 32 x 20 tiles @ TILE_SIZE=48 (1536 x 960 logical, rendered in crisp DPR viewport)
  function buildMaps() {
    const W = 32;
    const H = 20;

    function createGrid(fill = ".") {
      return Array.from({ length: H }, () => Array(W).fill(fill));
    }

    function fillBorder(g, ch = "#") {
      for (let x = 0; x < W; x++) {
        g[0][x] = ch;
        g[H - 1][x] = ch;
      }
      for (let y = 0; y < H; y++) {
        g[y][0] = ch;
        g[y][W - 1] = ch;
      }
    }

    function rect(g, x0, y0, w, h, ch) {
      for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
          if (y >= 0 && y < H && x >= 0 && x < W) g[y][x] = ch;
        }
      }
    }

    // 1. DESA RANIA
    const rania = createGrid(".");
    fillBorder(rania, "#");
    rect(rania, 2, 9, 29, 2, "=");
    rect(rania, 14, 2, 4, 16, "=");
    rect(rania, 4, 3, 5, 3, "H");
    rect(rania, 22, 3, 5, 3, "H");
    rect(rania, 4, 14, 5, 3, "H");
    rania[9][15] = "F";
    rania[9][16] = "F";
    rect(rania, 23, 14, 2, 2, "#");
    rect(rania, 27, 15, 2, 2, "#");
    rania[9][31] = "=";
    rania[10][31] = "=";
    rania[9][0] = "=";
    rania[10][0] = "=";
    rania[0][15] = "=";
    rania[0][16] = "=";

    // 1b. GOA KRISTAL SOLTIA (Underground Cave — Auto Top-Down View!)
    const cave = createGrid(".");
    fillBorder(cave, "#");
    // Organic rocky cavern walls
    rect(cave, 1, 1, 5, 4, "#");
    rect(cave, 26, 1, 5, 4, "#");
    rect(cave, 1, 15, 5, 4, "#");
    rect(cave, 26, 15, 5, 4, "#");
    rect(cave, 10, 4, 2, 3, "#");
    rect(cave, 20, 4, 2, 3, "#");
    rect(cave, 10, 13, 2, 3, "#");
    rect(cave, 20, 13, 2, 3, "#");
    // Underground glowing crystal river + stone bridge
    rect(cave, 14, 1, 4, 18, "~");
    rect(cave, 14, 9, 4, 2, "=");
    // Walkable cavern stone paths
    rect(cave, 1, 9, 30, 2, "=");
    // Glowing cyan/emerald crystal clusters
    cave[3][7] = "C";
    cave[3][24] = "C";
    cave[7][12] = "C";
    cave[7][19] = "C";
    cave[12][12] = "C";
    cave[12][19] = "C";
    cave[16][7] = "C";
    cave[16][24] = "C";
    // Warm cave torches / braziers
    cave[8][4] = "T";
    cave[11][4] = "T";
    cave[8][27] = "T";
    cave[11][27] = "T";
    cave[5][13] = "T";
    cave[5][18] = "T";
    // Cave healing spring near entrance
    cave[9][29] = "F";
    // East portal back to Desa Rania
    cave[9][31] = "=";
    cave[10][31] = "=";

    // 2. HUTAN ANGIN
    const forest = createGrid(",");
    fillBorder(forest, "#");
    rect(forest, 0, 9, 32, 2, ".");
    rect(forest, 13, 2, 3, 16, ".");
    rect(forest, 20, 1, 2, 18, "~");
    rect(forest, 20, 9, 2, 2, "=");
    rect(forest, 4, 3, 6, 4, ".");
    rect(forest, 5, 13, 6, 4, ".");
    rect(forest, 24, 3, 6, 5, ".");
    rect(forest, 24, 12, 6, 5, ".");
    rect(forest, 10, 4, 2, 3, "#");
    rect(forest, 17, 5, 2, 3, "#");
    rect(forest, 16, 13, 2, 3, "#");
    forest[9][0] = ".";
    forest[10][0] = ".";
    forest[9][31] = ".";
    forest[10][31] = ".";

    // 3. RERUNTUHAN KUIL SOLTIA
    const ruins = createGrid("=");
    fillBorder(ruins, "+");
    rect(ruins, 4, 4, 2, 2, "+");
    rect(ruins, 11, 4, 2, 2, "+");
    rect(ruins, 19, 4, 2, 2, "+");
    rect(ruins, 26, 4, 2, 2, "+");
    rect(ruins, 4, 14, 2, 2, "+");
    rect(ruins, 11, 14, 2, 2, "+");
    rect(ruins, 19, 14, 2, 2, "+");
    rect(ruins, 26, 14, 2, 2, "+");
    rect(ruins, 15, 9, 2, 2, "F");
    ruins[9][0] = "=";
    ruins[10][0] = "=";
    ruins[0][15] = "=";
    ruins[0][16] = "=";

    // 4. ALTAR PUNCAK ANGIN (BOSS)
    const sanctum = createGrid("=");
    fillBorder(sanctum, "+");
    rect(sanctum, 2, 2, 3, 3, "~");
    rect(sanctum, 27, 2, 3, 3, "~");
    rect(sanctum, 2, 15, 3, 3, "~");
    rect(sanctum, 27, 15, 3, 3, "~");
    rect(sanctum, 8, 6, 1, 1, "+");
    rect(sanctum, 23, 6, 1, 1, "+");
    rect(sanctum, 8, 13, 1, 1, "+");
    rect(sanctum, 23, 13, 1, 1, "+");
    sanctum[19][15] = "=";
    sanctum[19][16] = "=";

    // 5. COLOSSEUM / WAVE ARENA (Instant High-Action Combat!)
    const arena = createGrid("=");
    fillBorder(arena, "+");
    rect(arena, 2, 2, 28, 16, ".");
    rect(arena, 6, 5, 20, 10, "=");
    rect(arena, 15, 9, 2, 2, "F");
    rect(arena, 2, 2, 2, 2, "~");
    rect(arena, 28, 2, 2, 2, "~");
    rect(arena, 2, 16, 2, 2, "~");
    rect(arena, 28, 16, 2, 2, "~");
    arena[19][15] = "=";
    arena[19][16] = "=";

    return {
      rania_village: {
        id: "rania_village",
        name: "Desa Rania",
        subtitle: "Zona Aman • NPC & Pelatihan",
        theme: "village",
        isCave: false,
        safeZone: true,
        grid: rania,
        portals: [
          { x: 0, y: 9, w: 1, h: 2, targetMap: "crystal_cave", spawnX: 29.2, spawnY: 10, label: "← Goa Kristal (Top View)" },
          { x: 31, y: 9, w: 1, h: 2, targetMap: "wind_forest", spawnX: 2.2, spawnY: 10, label: "Ke Hutan Angin →" },
          { x: 15, y: 0, w: 2, h: 1, targetMap: "wave_arena", spawnX: 16, spawnY: 17.2, label: "↑ Arena Gelombang (Test 5 Class)" }
        ],
        npcs: [
          { id: "elder_vance", name: "Tetua Vance", role: "Pemimpin Desa", x: 16, y: 6.2, color: "#38bdf8", icon: "👴", action: "quest" },
          { id: "smith_gareth", name: "Pandai Besi Gareth", role: "Refiner & Mix", x: 7.5, y: 7.4, color: "#f97316", icon: "⚒️", action: "forge" },
          { id: "priestess_lyra", name: "Pendeta Lyra", role: "Pemulihan", x: 23.5, y: 7.4, color: "#10b981", icon: "🌿", action: "heal" }
        ],
        chests: [
          { id: "rania_starter_chest", x: 26, y: 12.2, gold: 60, matWind: 1, matStone: 1, potions: 2, opened: false }
        ],
        enemySpawns: []
      },

      crystal_cave: {
        id: "crystal_cave",
        name: "Goa Kristal Soltia",
        subtitle: "Dungeon Goa • Top-Down View",
        theme: "cave",
        isCave: true,
        safeZone: false,
        grid: cave,
        portals: [
          { x: 31, y: 9, w: 1, h: 2, targetMap: "rania_village", spawnX: 2.4, spawnY: 10, label: "Desa Rania →" }
        ],
        npcs: [],
        chests: [
          { id: "cave_chest_1", x: 6.5, y: 6, gold: 180, matStone: 3, matSeal: 1, matEssence: 2, gearTpl: "sentinel_plate", opened: false }
        ],
        enemySpawns: [
          { kind: "slime", x: 24, y: 6 },
          { kind: "slime", x: 24, y: 14 },
          { kind: "wind_wolf", x: 22, y: 10 },
          { kind: "crusader_scout", x: 12, y: 10 },
          { kind: "shadow_mage", x: 7, y: 14 },
          { kind: "stone_golem", x: 6, y: 10 },
          { kind: "crusader_knight", x: 8, y: 7 }
        ]
      },

      wave_arena: {
        id: "wave_arena",
        name: "Arena Gelombang Soltia",
        subtitle: "Uji 5 Class • Gelombang Monster Tanpa Henti",
        theme: "arena",
        safeZone: false,
        isWaveArena: true,
        grid: arena,
        portals: [
          { x: 15, y: 19, w: 2, h: 1, targetMap: "rania_village", spawnX: 16, spawnY: 2.5, label: "↓ Kembali ke Desa Rania" }
        ],
        npcs: [],
        chests: [],
        enemySpawns: []
      },

      wind_forest: {
        id: "wind_forest",
        name: "Hutan Angin",
        subtitle: "Lv. 1–4 • Slime & Serigala Angin",
        theme: "forest",
        safeZone: false,
        grid: forest,
        portals: [
          { x: 0, y: 9, w: 1, h: 2, targetMap: "rania_village", spawnX: 29.5, spawnY: 10, label: "← Desa Rania" },
          { x: 31, y: 9, w: 1, h: 2, targetMap: "soltia_ruins", spawnX: 2.2, spawnY: 10, label: "Ke Kuil Soltia →" }
        ],
        npcs: [],
        chests: [
          { id: "forest_chest_1", x: 27, y: 4.5, gold: 95, matWind: 2, matEssence: 1, gearTpl: "wind_charm", opened: false }
        ],
        enemySpawns: [
          { kind: "slime", x: 8, y: 5 },
          { kind: "slime", x: 9, y: 15 },
          { kind: "wind_wolf", x: 14, y: 5 },
          { kind: "wind_wolf", x: 15, y: 15 },
          { kind: "wind_wolf", x: 26, y: 14 },
          { kind: "crusader_scout", x: 27, y: 6 },
          { kind: "slime", x: 11, y: 10 },
          { kind: "wind_wolf", x: 25, y: 10 }
        ]
      },

      soltia_ruins: {
        id: "soltia_ruins",
        name: "Reruntuhan Kuil Soltia",
        subtitle: "Lv. 4–8 • Pasukan Pemberontak Crusader",
        theme: "ruins",
        isCave: true,
        safeZone: false,
        grid: ruins,
        portals: [
          { x: 0, y: 9, w: 1, h: 2, targetMap: "wind_forest", spawnX: 29.5, spawnY: 10, label: "← Hutan Angin" },
          { x: 15, y: 0, w: 2, h: 1, targetMap: "guardian_sanctum", spawnX: 16, spawnY: 17.2, label: "↑ Altar Boss Zephyros" }
        ],
        npcs: [
          { id: "ruin_merchant", name: "Pengelana Kael", role: "Pemulihan", x: 8, y: 10.5, color: "#eab308", icon: "🎒", action: "heal" }
        ],
        chests: [
          { id: "ruins_chest_1", x: 28, y: 3, gold: 160, matStone: 2, matSeal: 1, matEssence: 2, gearTpl: "wind_coat", opened: false }
        ],
        enemySpawns: [
          { kind: "crusader_scout", x: 8, y: 6 },
          { kind: "crusader_knight", x: 16, y: 6 },
          { kind: "crusader_knight", x: 23, y: 13 },
          { kind: "shadow_mage", x: 26, y: 8 },
          { kind: "stone_golem", x: 16, y: 16 },
          { kind: "crusader_scout", x: 22, y: 5 }
        ]
      },

      guardian_sanctum: {
        id: "guardian_sanctum",
        name: "Altar Puncak Angin",
        subtitle: "Boss Arena • Zephyros, Rogue Wind Guardian",
        theme: "sanctum",
        isCave: true,
        safeZone: false,
        grid: sanctum,
        portals: [
          { x: 15, y: 19, w: 2, h: 1, targetMap: "soltia_ruins", spawnX: 16, spawnY: 2.5, label: "↓ Kembali ke Kuil" }
        ],
        npcs: [],
        chests: [],
        enemySpawns: [
          { kind: "boss_zephyros", x: 16, y: 6 }
        ]
      }
    };
  }

  const ENEMY_TYPES = {
    slime: {
      kind: "slime",
      name: "Slime Angin",
      level: 1,
      maxHp: 58,
      atk: 8,
      def: 1,
      speed: 78,
      xp: 20,
      gold: 12,
      color: "#34d399",
      accent: "#a7f3d0",
      radius: 15,
      aggro: 320,
      drops: { matWind: 0.45, matStone: 0.15, potion: 0.25 }
    },
    wind_wolf: {
      kind: "wind_wolf",
      name: "Serigala Angin",
      level: 3,
      maxHp: 96,
      atk: 14,
      def: 3,
      speed: 125,
      xp: 38,
      gold: 24,
      color: "#60a5fa",
      accent: "#dbeafe",
      radius: 17,
      aggro: 360,
      drops: { matWind: 0.6, matStone: 0.3, matEssence: 0.2 }
    },
    crusader_scout: {
      kind: "crusader_scout",
      name: "Pramuka Crusader",
      level: 4,
      maxHp: 125,
      atk: 18,
      def: 5,
      speed: 108,
      xp: 52,
      gold: 36,
      color: "#fb923c",
      accent: "#fed7aa",
      radius: 17,
      aggro: 380,
      drops: { matWind: 0.4, matStone: 0.45, matEssence: 0.35 }
    },
    crusader_knight: {
      kind: "crusader_knight",
      name: "Ksatria Crusader",
      level: 6,
      maxHp: 195,
      atk: 26,
      def: 9,
      speed: 96,
      xp: 80,
      gold: 58,
      color: "#ef4444",
      accent: "#fecaca",
      radius: 20,
      aggro: 390,
      drops: { matStone: 0.6, matEssence: 0.5, matSeal: 0.2 }
    },
    shadow_mage: {
      kind: "shadow_mage",
      name: "Penyihir Kegelapan",
      level: 7,
      maxHp: 150,
      atk: 28,
      def: 5,
      speed: 86,
      ranged: true,
      xp: 90,
      gold: 64,
      color: "#a855f7",
      accent: "#f3e8ff",
      radius: 17,
      aggro: 430,
      drops: { matEssence: 0.75, matWind: 0.5, matSeal: 0.22 }
    },
    stone_golem: {
      kind: "stone_golem",
      name: "Golem Penjaga",
      level: 8,
      maxHp: 285,
      atk: 34,
      def: 14,
      speed: 68,
      xp: 120,
      gold: 84,
      color: "#a8a29e",
      accent: "#e7e5e4",
      radius: 24,
      aggro: 340,
      drops: { matStone: 0.85, matSeal: 0.35, matEssence: 0.45 }
    },
    boss_zephyros: {
      kind: "boss_zephyros",
      name: "Zephyros, Rogue Guardian",
      level: 10,
      maxHp: 820,
      atk: 42,
      def: 12,
      speed: 118,
      isBoss: true,
      ranged: true,
      xp: 420,
      gold: 280,
      color: "#10b981",
      accent: "#fef08a",
      radius: 32,
      aggro: 650,
      drops: { matWind: 1, matStone: 1, matSeal: 1, matEssence: 1 }
    }
  };

  const QUESTS = [
    {
      id: "q1_forest_wolves",
      title: "Badai di Hutan Angin",
      giver: "Tetua Vance",
      desc: "Kalahkan 5 Serigala Angin di Hutan Angin atau Arena Gelombang!",
      targetKind: "wind_wolf",
      targetCount: 5,
      rewardGold: 120,
      rewardXp: 110,
      rewardItems: { matWind: 2, matStone: 2, hpPotion: 2 }
    },
    {
      id: "q2_crusader_ruins",
      title: "Jejak Pemberontak Crusader",
      giver: "Tetua Vance",
      desc: "Kalahkan 4 Pramuka atau Ksatria Crusader di Kuil Soltia atau Arena!",
      targetKind: "crusader_any",
      targetCount: 4,
      rewardGold: 200,
      rewardXp: 210,
      rewardItems: { matSeal: 1, matEssence: 3, matStone: 2 }
    },
    {
      id: "q3_zephyros_boss",
      title: "Menenangkan Guardian Angin",
      giver: "Tetua Vance",
      desc: "Masuki Altar Puncak Angin & kalahkan Boss Zephyros untuk Voucher Loot Shido!",
      targetKind: "boss_zephyros",
      targetCount: 1,
      rewardGold: 500,
      rewardXp: 500,
      rewardItems: { matWind: 3, matStone: 3, matSeal: 2, matEssence: 3 }
    }
  ];

  window.SoltiaWorld = {
    TILE_SIZE: 48,
    MAP_W: 32,
    MAP_H: 20,
    HERO_CLASSES,
    CLASS_ORDER,
    ELEMENTS,
    RARITIES,
    ITEM_TYPES,
    GUARDIANS,
    GEAR_TEMPLATES,
    MIX_RECIPES,
    ENEMY_TYPES,
    QUESTS,
    buildMaps
  };
})();
