(function () {
  const {
    HERO_CLASSES,
    CLASS_ORDER,
    ELEMENTS,
    RARITIES,
    ITEM_TYPES,
    GUARDIANS,
    GEAR_TEMPLATES,
    MIX_RECIPES,
    SKILL_BOOKS,
    QUESTS
  } = window.SoltiaWorld;

  const {
    MAX_LEVEL,
    POINTS_PER_LEVEL,
    STAT_KEYS,
    STAT_META,
    STAT_AFFINITY,
    CLASS_STAT_PRESETS,
    PARTY_XP_BONUS,
    baseMonsterXp,
    clampLevel,
    computePartyXp,
    getNextXp,
    getXpRequired,
    getDungeonScaling,
    formatStatHint,
    normalizeAllocStats,
    simulateLevelingProgression,
    round1
  } = window.SoltiaBalance;
  const {
    ARCHETYPE_MULTIPLIERS,
    DUNGEON_TIERS,
    getDungeonDifficultyBadge
  } = window.SoltiaDungeons || {};

  const SAVE_KEY = "shido_soltia_hd_save_v2";
  const $ = (id) => document.getElementById(id);

  function showToast(msg, type = "info") {
    const box = $("toastContainer");
    const el = document.createElement("div");
    el.className = `toast ${type === "warn" ? "warn" : type === "err" ? "err" : ""}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  function addLog(msg) {
    const log = $("adventureLog");
    if (!log) return;
    const row = document.createElement("div");
    row.className = "log-entry";
    const t = new Date().toLocaleTimeString("id-ID", { hour12: false });
    row.textContent = `[${t}] ${msg}`;
    log.prepend(row);
    while (log.children.length > 30) log.removeChild(log.lastChild);
  }

  const appState = {
    consumables: { hpPotion: 3, mpPotion: 2, elixir: 1 },
    materials: { matWind: 2, matStone: 2, matSeal: 1, matEssence: 1 },
    skillBooks: { book_tanker_5: 0, book_archer_5: 0, book_warrior_5: 0, book_wizard_5: 0, book_priest_5: 0 },
    localGear: [],
    equippedIds: { weapon: null, armor: null, relic: null },
    questIndex: 0,
    questKills: 0,
    questCompletedAll: false,
    bossVouchers: [],
    web3Data: {
      mode: "sim",
      address: null,
      shidoBalance: 0,
      hasStarter: false,
      materials: { matWind: 0, matStone: 0, matSeal: 0, matEssence: 0 },
      nfts: [],
      listings: []
    }
  };

  // Cache previous HUD strings to prevent DOM thrashing
  const hudCache = {};
  function setText(id, val) {
    if (hudCache[id] === val) return;
    hudCache[id] = val;
    const el = $(id);
    if (el) el.textContent = val;
  }
  function setWidth(id, pct) {
    const key = id + "_w";
    const s = pct.toFixed(1) + "%";
    if (hudCache[key] === s) return;
    hudCache[key] = s;
    const el = $(id);
    if (el) el.style.width = s;
  }

  let engine = null;

  function makeLocalGear(tplKey) {
    const tpl = GEAR_TEMPLATES[tplKey];
    if (!tpl) return null;
    return {
      id: "loc-" + Math.random().toString(36).slice(2, 9),
      isNft: false,
      itemType: tpl.itemType,
      rarity: tpl.rarity,
      element: tpl.element,
      refineLevel: 0,
      baseAtk: tpl.baseAtk,
      baseDef: tpl.baseDef,
      itemName: tpl.itemName
    };
  }

  function getAllGear() {
    return [...appState.web3Data.nfts, ...appState.localGear];
  }

  function findGearById(id) {
    if (!id) return null;
    return getAllGear().find((g) => g.id === id) || null;
  }

  function syncEngineEquipment(pruneMissing = true) {
    const w = findGearById(appState.equippedIds.weapon);
    const a = findGearById(appState.equippedIds.armor);
    const r = findGearById(appState.equippedIds.relic);
    if (pruneMissing) {
      if (appState.equippedIds.weapon && !w) appState.equippedIds.weapon = null;
      if (appState.equippedIds.armor && !a) appState.equippedIds.armor = null;
      if (appState.equippedIds.relic && !r) appState.equippedIds.relic = null;
    }
    engine.setEquipped({ weapon: w, armor: a, relic: r });
  }

  // -------------------------------------------------------------------------
  // Save / Load
  // -------------------------------------------------------------------------
  function saveGame(silent = false) {
    const p = engine.player;
    const openedChests = {};
    for (const [mid, m] of Object.entries(engine.maps)) {
      if (m.chests) openedChests[mid] = m.chests.filter((c) => c.opened).map((c) => c.id);
    }
    localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({
        player: {
          classId: p.classId,
          level: p.level,
          xp: p.xp,
          nextXp: p.nextXp,
          gold: p.gold,
          activeGuardian: p.activeGuardian,
          statPoints: p.statPoints || 0,
          allocStats: normalizeAllocStats(p.allocStats),
          unlockedSkill5: p.unlockedSkill5 || { tanker: false, archer: false, warrior: false, wizard: false, priest: false }
        },
        partyEnabled: engine.partyEnabled,
        partySizeOverride: engine.partySizeOverride,
        consumables: appState.consumables,
        materials: appState.materials,
        skillBooks: appState.skillBooks,
        localGear: appState.localGear,
        equippedIds: appState.equippedIds,
        questIndex: appState.questIndex,
        questKills: appState.questKills,
        questCompletedAll: appState.questCompletedAll,
        bossVouchers: appState.bossVouchers,
        openedChests
      })
    );
    if (!silent) {
      showToast("Progres disimpan!", "info");
      addLog("Progres disimpan ke penyimpanan lokal.");
    }
  }

  function loadGame() {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) {
      const w = makeLocalGear("iron_blade");
      const a = makeLocalGear("traveler_tunic");
      appState.localGear = [w, a];
      appState.equippedIds.weapon = w.id;
      appState.equippedIds.armor = a.id;
      return;
    }
    try {
      const data = JSON.parse(raw);
      if (data.consumables) appState.consumables = data.consumables;
      if (data.materials) appState.materials = data.materials;
      if (data.skillBooks) appState.skillBooks = { ...appState.skillBooks, ...data.skillBooks };
      if (data.player && data.player.unlockedSkill5) {
        engine.player.unlockedSkill5 = { tanker: false, archer: false, warrior: false, wizard: false, priest: false, ...data.player.unlockedSkill5 };
      }
      if (Array.isArray(data.localGear)) appState.localGear = data.localGear;
      if (data.equippedIds) appState.equippedIds = data.equippedIds;
      if (typeof data.questIndex === "number") appState.questIndex = data.questIndex;
      if (typeof data.questKills === "number") appState.questKills = data.questKills;
      if (typeof data.questCompletedAll === "boolean") appState.questCompletedAll = data.questCompletedAll;
      if (Array.isArray(data.bossVouchers)) appState.bossVouchers = data.bossVouchers;
      if (typeof data.partyEnabled === "boolean") engine.partyEnabled = data.partyEnabled;
      if (data.partySizeOverride === null || (Number(data.partySizeOverride) >= 1 && Number(data.partySizeOverride) <= 4)) {
        engine.partySizeOverride = data.partySizeOverride === null ? null : Number(data.partySizeOverride);
        engine.activeDungeonScaling = getDungeonScaling(engine.getEffectivePartySize());
      }
      if (data.player) {
        const clampedLv = clampLevel(data.player.level || 1);
        engine.player.level = clampedLv;
        engine.player.xp = clampedLv >= MAX_LEVEL ? 0 : (data.player.xp || 0);
        engine.player.nextXp = getXpRequired(clampedLv);
        if (clampedLv < MAX_LEVEL && engine.player.nextXp > 0 && engine.player.xp >= engine.player.nextXp) {
          engine.player.xp = engine.player.nextXp - 1;
        }
        engine.player.gold = data.player.gold ?? 120;
        engine.player.activeGuardian = data.player.activeGuardian || 1;
        if (data.player.allocStats && typeof data.player.allocStats === "object") {
          engine.player.allocStats = normalizeAllocStats(data.player.allocStats);
          engine.player.statPoints = Math.max(0, Number(data.player.statPoints) || 0);
        } else if (typeof data.player.statPoints === "number") {
          engine.player.statPoints = Math.max(0, data.player.statPoints);
          engine.player.allocStats = { str: 0, dex: 0, int: 0, con: 0 };
        } else {
          // Migration for saves created before stat allocation was added
          engine.player.allocStats = { str: 0, dex: 0, int: 0, con: 0 };
          engine.player.statPoints = Math.max(0, (clampedLv - 1) * POINTS_PER_LEVEL);
        }
        engine.setClass(data.player.classId || "tanker", true);
        engine._recalcStats();
      }
      if (data.openedChests) {
        for (const [mid, ids] of Object.entries(data.openedChests)) {
          const m = engine.maps[mid];
          if (m && m.chests) m.chests.forEach((c) => { if (ids.includes(c.id)) c.opened = true; });
        }
      }
    } catch (_) {}
  }

  // -------------------------------------------------------------------------
  // 5-Class Switcher & Overlay Builders
  // -------------------------------------------------------------------------
  function renderClassSwitcherAndSkills() {
    const curId = engine.player.classId;
    const cls = HERO_CLASSES[curId];
    const avatarSrc = (cls.visuals && cls.visuals.avatarPortrait) || cls.portrait;

    // Header (small avatar icon; full heroic proportion stays in Panel RPG & Status Modal!)
    const hdrIcoEl = $("hdrClassIcon");
    if (hdrIcoEl) {
      const icoKey = avatarSrc || cls.icon;
      if (hudCache.hdrClassIcon !== icoKey) {
        hudCache.hdrClassIcon = icoKey;
        hdrIcoEl.innerHTML = avatarSrc
          ? `<img class="portrait-img" src="${avatarSrc}" alt="${cls.name}" />`
          : cls.icon;
      }
    }
    setText("hdrClassSub", `${cls.name} • ${cls.sub}`);

    // Bottom Instant 5-Class Switcher
    const sw = $("classSwitcher");
    sw.innerHTML = "";
    for (const id of CLASS_ORDER) {
      const c = HERO_CLASSES[id];
      const av = (c.visuals && c.visuals.avatarPortrait) || c.portrait;
      const btn = document.createElement("button");
      btn.className = `cls-pill ${id === curId ? "active" : ""}`;
      btn.style.setProperty("--cls-color", c.color);
      btn.title = `${c.name} (${c.sub}) [${c.hotkey}]`;
      const iconHtml = av
        ? `<img class="pill-portrait" src="${av}" alt="${c.name}" />`
        : `<span>${c.icon}</span>`;
      btn.innerHTML = `<span class="hk">${c.hotkey}</span>${iconHtml}<span>${c.name}</span>`;
      btn.addEventListener("click", () => engine.setClass(id));
      sw.appendChild(btn);
    }

    // Dynamic 5 Class Skills (Skill 5 locked until Skill Book found/bought & learned!)
    const getSkillSvg = (clsId, slot, unlocked, color) => {
      if (!unlocked) {
        return `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
      }
      if (clsId === "tanker") {
        if (slot === 1 || slot === 2 || slot === 4) return `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2"><path d="M12 2l8 4v6c0 5-3.5 9-8 10-4.5-1-8-5-8-10V6l8-4z"/></svg>`;
        if (slot === 5) return `<svg class="svg-ico" viewBox="0 0 24 24" fill="${color}"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54z"/></svg>`;
        return `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2"><circle cx="12" cy="12" r="8"/><path d="M12 7v10M7 12h10"/></svg>`;
      }
      if (clsId === "archer") {
        return `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2"><path d="M4 20L20 4"/><path d="M14 4h6v6"/><path d="M4 9c0 6 5 11 11 11"/></svg>`;
      }
      if (clsId === "warrior") {
        return `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/></svg>`;
      }
      if (clsId === "wizard") {
        return `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2"><path d="M12 2l2.5 5.5L20 10l-5.5 2.5L12 18l-2.5-5.5L4 10l5.5-2.5z"/><circle cx="19" cy="5" r="1.5"/></svg>`;
      }
      // Priest: sacred cross / sanctuary / lotus
      return slot === 3
        ? `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2"><path d="M12 2l8 4v6c0 5-3.5 9-8 10-4.5-1-8-5-8-10V6l8-4z"/><path d="M12 7v6M9 10h6"/></svg>`
        : `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.4"><path d="M12 4v16M6 10h12"/><circle cx="12" cy="10" r="7" stroke-opacity="0.45"/></svg>`;
    };

    const skRow = $("skillHotbar");
    skRow.innerHTML = "";
    for (const sk of cls.skills) {
      const unlocked = engine.isSkillUnlocked(cls.id, sk.slot);
      const bookOwned = sk.bookId ? ((appState.skillBooks && appState.skillBooks[sk.bookId]) || 0) > 0 : false;
      const btn = document.createElement("button");
      btn.className = `skill-btn${!unlocked ? (bookOwned ? " locked has-book" : " locked") : ""}`;
      btn.style.setProperty("--sk-color", sk.color);
      btn.title = unlocked
        ? `[${sk.slot}] ${sk.name} — ${sk.desc}`
        : `[${sk.slot}] ${sk.name} (TERKUNCI — Cari di Peti/Boss atau Beli Book Skill 350G!)`;
      btn.innerHTML = `
        <span class="key-hint">${sk.slot}</span>
        <span class="sk-ico">${getSkillSvg(cls.id, sk.slot, unlocked, sk.color)}</span>
        <span class="sk-meta">
          <span class="sk-name">${sk.name}</span>
          <span class="sk-mp">${unlocked ? (typeof sk.mp === "string" ? sk.mp : `${sk.mp} MP`) : (bookOwned ? "📖 Pelajari" : "🔒 Book")}</span>
        </span>
        <span class="sk-cd hidden" id="cd-${sk.slot}"></span>
      `;
      btn.addEventListener("click", () => {
        if (!engine.isSkillUnlocked(cls.id, sk.slot)) {
          if (sk.bookId && ((appState.skillBooks[sk.bookId] || 0) > 0)) {
            learnSkillBook(sk.bookId);
          } else {
            openSkillBookShopModal(cls.id);
          }
          return;
        }
        engine.triggerSkill(sk.slot);
      });
      skRow.appendChild(btn);
    }

    // Refresh selection highlight inside overlay
    document.querySelectorAll(".cls-card").forEach((card) => {
      card.classList.toggle("selected", card.dataset.cls === curId);
    });
  }

  function renderClassOverlayCards() {
    const grid = $("classOverlayGrid");
    grid.innerHTML = "";
    for (const id of CLASS_ORDER) {
      const c = HERO_CLASSES[id];
      const card = document.createElement("div");
      card.className = `cls-card ${engine.player.classId === id ? "selected" : ""}`;
      card.dataset.cls = id;
      card.style.setProperty("--cls-color", c.color);

      const ratingBar = (lbl, val) => {
        const dots = Array.from({ length: 5 }, (_, i) => `<i class="${i < val ? "on" : ""}"></i>`).join("");
        return `<div class="cls-rating-row"><span>${lbl}</span><div class="rating-dots">${dots}</div></div>`;
      };

      const skHtml = c.skills.map((s) => `<div>${s.icon} <strong>${s.name}</strong></div>`).join("");
      const av = (c.visuals && c.visuals.avatarPortrait) || c.portrait;
      const icoHtml = av
        ? `<img class="portrait-img" src="${av}" alt="${c.name}" />`
        : c.icon;
      card.innerHTML = `
        <div class="cls-card-top">
          <div class="cls-card-ico">${icoHtml}</div>
          <div>
            <div class="cls-card-name" style="color:${c.color}">${c.name}</div>
            <div class="cls-card-sub">${c.weaponLabel}</div>
          </div>
        </div>
        <div style="font-size:0.7rem;color:#cbd5e1;">${c.passive}</div>
        <div style="display:flex;flex-direction:column;gap:3px;">
          ${ratingBar("HP", c.ratings.hp)}
          ${ratingBar("ATK", c.ratings.atk)}
          ${ratingBar("DEF", c.ratings.def)}
          ${ratingBar("SPD", c.ratings.spd)}
          ${ratingBar("RNG", c.ratings.rng)}
        </div>
        <div class="cls-skill-list">${skHtml}</div>
      `;
      card.addEventListener("click", () => {
        engine.setClass(id);
        renderClassSwitcherAndSkills();
      });
      grid.appendChild(card);
    }
  }

  // -------------------------------------------------------------------------
  // Dirty-Checked HUD & Panels
  // -------------------------------------------------------------------------
  function updateHud() {
    if (!engine) return;
    const p = engine.player;
    const stats = engine.getComputedStats();
    const map = engine.maps[engine.currentMapId];

    setText("hdrMapBadge", `📍 ${map.name}`);
    setText("hdrGoldBadge", `🪙 ${p.gold} G`);
    const freePts = p.statPoints || 0;
    const lvLabel = p.level >= MAX_LEVEL
      ? `Lv.${MAX_LEVEL} MAX`
      : freePts > 0 ? `Lv.${p.level} (+${freePts})` : `Lv.${p.level}/${MAX_LEVEL}`;
    setText("hdrLevelBadge", lvLabel);
    setText("btnToggleParty", `🤝 ${engine.partyEnabled ? "ON" : "OFF"}`);

    const btnStatus = $("btnOpenStatusModal");
    if (btnStatus) btnStatus.classList.toggle("btn-has-points", freePts > 0);
    if (hudCache._lastLv !== p.level || hudCache._lastPts !== freePts) {
      hudCache._lastLv = p.level;
      hudCache._lastPts = freePts;
      if ($("rpgStatusShowcase")) renderBagAndGear();
      if ($("statusModal") && !$("statusModal").classList.contains("hidden")) renderCharacterHub();
    }

    setWidth("hudHpFill", Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)));
    setText("hudHpText", `${Math.ceil(p.hp)}/${p.maxHp}`);
    setWidth("hudMpFill", Math.max(0, Math.min(100, (p.mp / p.maxMp) * 100)));
    setText("hudMpText", `${Math.floor(p.mp)}/${p.maxMp}`);
    const xpPct = p.level >= MAX_LEVEL || !p.nextXp ? 100 : Math.max(0, Math.min(100, (p.xp / p.nextXp) * 100));
    setWidth("hudXpFill", xpPct);
    setText("hudXpText", p.level >= MAX_LEVEL ? "MAX" : `${p.xp}/${p.nextXp}`);

    const mainAtk = p.classId === "wizard" ? stats.matk : stats.atk;
    setText("hudAtk", String(Math.round(mainAtk)));
    setText("hudDef", String(Math.round(stats.def)));

    const shChip = $("hudShieldChip");
    if (p.shieldHp > 0) {
      shChip.classList.remove("hidden");
      setText("hudShieldVal", String(Math.ceil(p.shieldHp)));
    } else {
      shChip.classList.add("hidden");
    }

    setText("cntHpPot", String(appState.consumables.hpPotion));
    setText("cntMpPot", String(appState.consumables.mpPotion));
    setText("cntElixir", String(appState.consumables.elixir));

    // Real-time derived stats sync inside Panel RPG / Status Karakter Modal
    const mapSafe = !!(map && map.safeZone);
    const inCombatNow = !mapSafe && (p.inCombatTimer || 0) > 0;
    const effMpRegen = Number(((stats.mpRegen || 0) * (inCombatNow ? 0.5 : 1.0)).toFixed(1));
    const liveStats = {
      hp: `${Math.ceil(p.hp)} / ${stats.maxHp}`,
      mp: `${Math.floor(p.mp)} / ${stats.maxMp}`,
      mpRegen: `+${effMpRegen.toFixed(1)}/dtk`,
      mpRegenMode: inCombatNow ? "50% Combat" : "100% Aman",
      atk: `${stats.atk}`,
      matk: `${stats.matk}`,
      def: `${stats.def}`,
      mdef: `${stats.mdef}`,
      acc: `${stats.acc}`,
      eva: `${stats.eva}`,
      speed: `${Math.round(stats.speed)}`,
      aspd: `${(1 / stats.attackCd).toFixed(2)}/dtk`,
      crit: `${round1(stats.critChance * 100)}%`,
      block: `${round1(stats.blockChance * 100)}% / ${Math.round((stats.cls.dmgReduction || 0) * 100)}%`
    };
    document.querySelectorAll("[data-live-stat]").forEach((el) => {
      const nextVal = liveStats[el.dataset.liveStat];
      if (nextVal !== undefined && el.textContent !== nextVal) {
        el.textContent = nextVal;
      }
    });

    syncViewWidget();

    for (const sk of [1, 2, 3, 4, 5]) {
      const cdEl = $(`cd-${sk}`);
      if (!cdEl) continue;
      const cd = p.skillCds[sk] || 0;
      if (p.classId === "tanker" && sk === 1 && p.shieldBashArmed) {
        cdEl.classList.remove("hidden");
        cdEl.style.color = "#38bdf8";
        setText("cd-1", "SIAGA");
      } else if (p.classId === "tanker" && sk === 1 && p.shieldBashBlockTimer > 0) {
        cdEl.classList.remove("hidden");
        cdEl.style.color = "#4ade80";
        setText("cd-1", `🛡️${p.shieldBashBlockTimer.toFixed(1)}`);
      } else if (cd > 0.05) {
        cdEl.classList.remove("hidden");
        cdEl.style.color = "#fde047";
        const cdStr = cd >= 60
          ? `${Math.floor(cd / 60)}:${String(Math.floor(cd % 60)).padStart(2, "0")}`
          : cd.toFixed(1);
        setText(`cd-${sk}`, cdStr);
      } else {
        cdEl.classList.add("hidden");
      }
    }
  }

  function renderQuestAndGuardians() {
    const q = QUESTS[appState.questIndex];
    const box = $("activeQuestBox");
    if (appState.questCompletedAll || !q) {
      $("questStageBadge").textContent = "Tamat";
      box.innerHTML = `<strong>🎉 Keseimbangan Soltia Pulih!</strong><p class="muted small" style="margin-top:4px;">Lanjutkan uji 5 class di Wave Arena atau lawan ulang Zephyros!</p>`;
    } else {
      $("questStageBadge").textContent = `Misi ${appState.questIndex + 1}/${QUESTS.length}`;
      const done = appState.questKills >= q.targetCount;
      box.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong>${q.title}</strong>
          <span class="tag ${done ? "tag-emerald" : "tag-gold"}">${Math.min(appState.questKills, q.targetCount)}/${q.targetCount}</span>
        </div>
        <p class="muted small" style="margin:5px 0;">${q.desc}</p>
        ${done ? `<button id="btnClaimQuest" class="btn btn-primary btn-sm">✅ Klaim Hadiah</button>` : ""}
      `;
      const btn = $("btnClaimQuest");
      if (btn) btn.addEventListener("click", claimCurrentQuest);
    }

    const gGrid = $("guardianCards");
    gGrid.innerHTML = "";
    for (const g of GUARDIANS) {
      const card = document.createElement("div");
      card.className = `guardian-card ${engine.player.activeGuardian === g.id ? "active" : ""}`;
      card.innerHTML = `<strong>${ELEMENTS[g.element].badge} ${g.name}</strong><div class="muted" style="font-size:0.69rem;">${g.passive}</div>`;
      card.addEventListener("click", () => {
        engine.player.activeGuardian = g.id;
        renderQuestAndGuardians();
        updateHud();
        saveGame(true);
      });
      gGrid.appendChild(card);
    }

    renderDungeonScalingBox();
  }

  function renderDungeonScalingBox() {
    const box = $("dungeonScalingBox");
    if (!box || !engine) return;
    const effSize = engine.getEffectivePartySize();
    const sc = getDungeonScaling(effSize);
    const curMode = engine.partySizeOverride;
    const mkBtn = (val, label) => {
      const active = (val === null && curMode === null) || (val !== null && curMode === val);
      return `<button class="scaling-btn ${active ? "active" : ""}" data-scale-party="${val === null ? "auto" : val}">${label}</button>`;
    };

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <strong style="font-size:0.75rem;">🕳️ Scaling Goa & Arena</strong>
        <span class="tag ${effSize > 1 ? "tag-emerald" : "tag-neutral"}">${effSize}P ${sc.label}${curMode ? "" : " (Auto)"}</span>
      </div>
      <div class="scaling-btn-row">
        ${mkBtn(null, "Auto")}
        ${mkBtn(1, "1P")}
        ${mkBtn(2, "2P")}
        ${mkBtn(3, "3P")}
        ${mkBtn(4, "4P")}
      </div>
      <div class="scaling-metrics">
        <div class="scaling-metric-pill"><span>❤️ HP Musuh</span><strong>${sc.hpMult.toFixed(2)}x</strong></div>
        <div class="scaling-metric-pill"><span>⚔️ ATK Musuh</span><strong>${sc.atkMult.toFixed(2)}x</strong></div>
        <div class="scaling-metric-pill"><span>👾 Spawn</span><strong>${sc.spawnMult.toFixed(1)}x</strong></div>
        <div class="scaling-metric-pill"><span>💎 Bonus Drop</span><strong style="color:#4ade80;">+${Math.round(sc.dropBonus * 100)}%</strong></div>
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
        <button id="btnEnterScaledCave" class="btn btn-secondary btn-sm" style="width:100%;">🦇 Masuk Goa Kristal</button>
        <button id="btnOpenDungeonPickerFromOverlay" class="btn btn-primary btn-sm" style="width:100%;">🕳️ Pilih Goa (Tier 1–6)</button>
      </div>
    `;

    box.querySelectorAll("[data-scale-party]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const raw = btn.dataset.scaleParty;
        engine.setDungeonPartySize(raw === "auto" ? null : Number(raw));
        renderDungeonScalingBox();
        saveGame(true);
        const curSc = engine.activeDungeonScaling || sc;
        showToast(`Scaling Goa: ${curSc.partySize}P (HP ${curSc.hpMult.toFixed(2)}x, Drop +${Math.round(curSc.dropBonus * 100)}%)`, "info");
      });
    });

    const caveBtn = $("btnEnterScaledCave");
    if (caveBtn) {
      caveBtn.addEventListener("click", () => {
        $("classSelectOverlay").classList.add("hidden");
        engine.setPaused(false);
        engine.loadMap("crystal_cave", 28, 10);
      });
    }
    const pickerBtn = $("btnOpenDungeonPickerFromOverlay");
    if (pickerBtn) {
      pickerBtn.addEventListener("click", () => openDungeonModal());
    }
  }

  let currentHubTab = "status";
  let currentInvFilter = "all";
  let hoveredStatKey = null;

  function equipOrUnequipGear(g) {
    const slotKey = g.itemType === 0 ? "weapon" : g.itemType === 1 ? "armor" : "relic";
    appState.equippedIds[slotKey] = appState.equippedIds[slotKey] === g.id ? null : g.id;
    syncEngineEquipment(false);
    renderBagAndGear();
    updateHud();
    if (!$("statusModal").classList.contains("hidden")) renderCharacterHub();
    saveGame(true);
  }

  function renderBagAndGear() {
    // 1. Compact Status Showcase inside Panel RPG Drawer (#tab-status)
    const showcase = $("rpgStatusShowcase");
    if (showcase && engine) {
      const p = engine.player;
      const stats = engine.getComputedStats();
      const cls = stats.cls;
      const alloc = normalizeAllocStats(p.allocStats);
      const freePts = p.statPoints || 0;
      const quickStatBtns = STAT_KEYS.map((k) => {
        const meta = STAT_META[k];
        const isBest = k === stats.bestStat;
        return `<button class="drawer-stat-btn" data-drawer-stat="${k}" ${freePts <= 0 ? "disabled" : ""} title="${formatStatHint(STAT_AFFINITY[cls.id][k])}">${meta.name}:${alloc[k] || 0} +</button>`;
      }).join("");

      showcase.innerHTML = `
        <div class="status-showcase">
          <div class="status-figure-box">
            <canvas id="drawerPreviewCanvas" width="90" height="136" style="width:90px;height:136px;"></canvas>
          </div>
          <div class="status-spec-meta">
            <strong style="color:${cls.color};font-size:0.88rem;">${cls.name} • Lv.${p.level}/${MAX_LEVEL}</strong>
            <span class="muted">${cls.sub} • Poin Stat: <strong style="color:${freePts > 0 ? "#4ade80" : "#94a3b8"}">${freePts}</strong></span>
            <div class="status-stat-grid">
              <div class="status-stat-pill"><span>HP</span><strong>${p.maxHp}</strong></div>
              <div class="status-stat-pill"><span>MP</span><strong>${p.maxMp}</strong></div>
              <div class="status-stat-pill"><span>ATK</span><strong>${stats.atk}</strong></div>
              <div class="status-stat-pill"><span>M.ATK</span><strong>${stats.matk}</strong></div>
              <div class="status-stat-pill"><span>DEF</span><strong>${stats.def}</strong></div>
              <div class="status-stat-pill"><span>M.DEF</span><strong>${stats.mdef}</strong></div>
            </div>
            <div class="drawer-stat-pills">${quickStatBtns}</div>
            <button id="btnOpenFullStatusFromBag" class="btn btn-secondary btn-sm" style="margin-top:4px;">🪪 Perbesar Panel & Preview [C]</button>
          </div>
        </div>
      `;
      if (engine.renderer && engine.renderer.drawHeroPreview) {
        engine.renderer.drawHeroPreview($("drawerPreviewCanvas"), engine);
      }
      showcase.querySelectorAll("[data-drawer-stat]").forEach((b) => {
        b.addEventListener("click", () => {
          if (engine.allocateStat(b.dataset.drawerStat)) {
            renderBagAndGear();
            updateHud();
            saveGame(true);
          }
        });
      });
      const btnDetail = $("btnOpenFullStatusFromBag");
      if (btnDetail) btnDetail.addEventListener("click", () => openCharacterHub("status"));
    }

    const slots = [
      { key: "weapon", label: "⚔️ Senjata" },
      { key: "armor", label: "🛡️ Zirah" },
      { key: "relic", label: "🔮 Relik" }
    ];
    const eqBox = $("equippedSlotsBox");
    eqBox.innerHTML = "";
    for (const s of slots) {
      const g = findGearById(appState.equippedIds[s.key]);
      const row = document.createElement("div");
      row.className = "equip-slot-row";
      if (!g) {
        row.innerHTML = `<span>${s.label}</span><span class="muted">Kosong</span>`;
      } else {
        const rar = RARITIES[g.rarity] || RARITIES[0];
        const elInfo = ELEMENTS[g.element] || ELEMENTS[0];
        row.innerHTML = `
          <div>
            <div style="font-size:0.68rem;color:var(--muted);">${s.label}</div>
            <strong style="color:${rar.color}">${g.itemName}${g.refineLevel ? ` +${g.refineLevel}` : ""}</strong>
            <div class="muted" style="font-size:0.68rem;">${elInfo.name} • ATK+${g.baseAtk} DEF+${g.baseDef}</div>
          </div>
          <button class="btn btn-secondary btn-sm">Lepas</button>
        `;
        row.querySelector("button").addEventListener("click", () => equipOrUnequipGear(g));
      }
      eqBox.appendChild(row);
    }

    const wm = appState.web3Data.materials;
    const lm = appState.materials;
    $("materialsBox").innerHTML = `
      <div class="mat-box"><span>🌪️ Kristal</span><strong>${lm.matWind} <span class="muted">(W:${wm.matWind})</span></strong></div>
      <div class="mat-box"><span>🪨 Batu</span><strong>${lm.matStone} <span class="muted">(W:${wm.matStone})</span></strong></div>
      <div class="mat-box"><span>🛡️ Segel</span><strong>${lm.matSeal} <span class="muted">(W:${wm.matSeal})</span></strong></div>
      <div class="mat-box"><span>✨ Esensi</span><strong>${lm.matEssence} <span class="muted">(W:${wm.matEssence})</span></strong></div>
    `;

    const allGear = getAllGear();
    $("gearCountBadge").textContent = `${allGear.length}`;
    const list = $("gearListBox");
    list.innerHTML = "";
    for (const b of Object.values(SKILL_BOOKS || {})) {
      const count = (appState.skillBooks && appState.skillBooks[b.id]) || 0;
      const unlocked = engine.isSkillUnlocked(b.classId, 5);
      if (count <= 0 && !unlocked) continue;
      const row = document.createElement("div");
      row.className = "item-row";
      row.innerHTML = `
        <div>
          <strong style="color:${b.color}">${b.icon} ${b.name}${count > 1 ? ` ×${count}` : ""}</strong>
          <div class="muted" style="font-size:0.69rem;">Skill Ke-5 ${(HERO_CLASSES[b.classId] || {}).name || b.classId} • ${unlocked ? "✅ Sudah Dipelajari" : "Siap dipelajari"}</div>
        </div>
        ${unlocked
          ? `<span class="tag tag-emerald">Aktif</span>`
          : `<button class="btn btn-gold btn-sm">📖 Pelajari</button>`}
      `;
      if (!unlocked) {
        row.querySelector("button").addEventListener("click", () => learnSkillBook(b.id));
      }
      list.appendChild(row);
    }
    for (const g of allGear) {
      const slotKey = g.itemType === 0 ? "weapon" : g.itemType === 1 ? "armor" : "relic";
      const isEq = appState.equippedIds[slotKey] === g.id;
      const rar = RARITIES[g.rarity] || RARITIES[0];
      const row = document.createElement("div");
      row.className = "item-row";
      row.innerHTML = `
        <div>
          <strong style="color:${rar.color}">${g.itemName}${g.refineLevel ? ` +${g.refineLevel}` : ""}</strong>
          <div class="muted" style="font-size:0.69rem;">${ITEM_TYPES[g.itemType] || "Gear"} • ATK+${g.baseAtk} DEF+${g.baseDef}</div>
        </div>
        <button class="btn ${isEq ? "btn-secondary" : "btn-primary"} btn-sm">${isEq ? "Dipakai" : "Pakai"}</button>
      `;
      row.querySelector("button").addEventListener("click", () => equipOrUnequipGear(g));
      list.appendChild(row);
    }
  }

  function renderForgeTab() {
    const sel = $("refineTargetSelect");
    const prev = sel.value;
    const all = getAllGear();
    sel.innerHTML = "";
    for (const g of all) {
      const opt = document.createElement("option");
      opt.value = g.id;
      opt.textContent = `${g.itemName} (+${g.refineLevel || 0}) [${g.isNft ? "NFT" : "Lokal"}]`;
      sel.appendChild(opt);
    }
    if (prev && all.some((g) => g.id === prev)) sel.value = prev;
    renderRefinePreview();

    const mixBox = $("mixListBox");
    mixBox.innerHTML = "";
    for (const rec of MIX_RECIPES) {
      const row = document.createElement("div");
      row.className = "item-row";
      row.innerHTML = `<div><strong>${rec.icon} ${rec.name}</strong><div class="muted" style="font-size:0.69rem;">${rec.cost.gold}G • ${rec.cost.matWind} Kr • ${rec.cost.matEssence} Es</div></div><button class="btn btn-secondary btn-sm">Racik</button>`;
      row.querySelector("button").addEventListener("click", () => craftMixRecipe(rec));
      mixBox.appendChild(row);
    }

    const shopBox = $("skillBookShopBox");
    if (shopBox) {
      shopBox.innerHTML = "";
      for (const b of Object.values(SKILL_BOOKS || {})) {
        const unlocked = engine.isSkillUnlocked(b.classId, 5);
        const owned = (appState.skillBooks[b.id] || 0) > 0;
        const cName = (HERO_CLASSES[b.classId] || {}).name || b.classId;
        const row = document.createElement("div");
        row.className = "item-row";
        row.innerHTML = `
          <div>
            <strong style="color:${b.color}">${b.icon} ${b.name}</strong>
            <div class="muted" style="font-size:0.67rem;">${cName} • Harga ${b.price}G • ${b.findHint}</div>
          </div>
          ${unlocked
            ? `<span class="tag tag-emerald">✅ Terbuka</span>`
            : owned
              ? `<button class="btn btn-gold btn-sm">📖 Pelajari</button>`
              : `<button class="btn btn-primary btn-sm">🛒 ${b.price}G</button>`}
        `;
        if (!unlocked) {
          row.querySelector("button").addEventListener("click", () => owned ? learnSkillBook(b.id) : buySkillBook(b.id));
        }
        shopBox.appendChild(row);
      }
    }
  }

  function renderRefinePreview() {
    const g = findGearById($("refineTargetSelect").value);
    const box = $("refinePreviewBox");
    if (!g) {
      box.innerHTML = `<span class="muted">Pilih gear.</span>`;
      return;
    }
    const lvl = g.refineLevel || 0;
    const chance = lvl >= 7 ? 0 : window.SoltiaRefineChance(lvl);
    const mat = g.isNft ? appState.web3Data.materials : appState.materials;
    box.innerHTML = `<strong>${g.itemName} +${lvl} → +${Math.min(7, lvl + 1)}</strong> • Sukses: <strong>${chance}%</strong><div class="muted">Batu: ${mat.matStone} • Segel: ${mat.matSeal}</div>`;
  }

  function renderShidoTab() {
    const w3 = window.ShidoSoltiaWeb3;
    const d = appState.web3Data;
    $("shidoExecMode").value = w3.execMode;
    $("shidoNetworkSelect").value = w3.networkKey;
    $("shidoContractAddr").value = w3.contractAddress;
    $("web3ModeBadge").textContent = w3.execMode === "sim" ? "Simulasi" : w3.getNetwork().name;
    $("walletDot").className = `dot ${w3.execMode === "sim" ? "warn" : w3.account && w3.isRightChain() ? "online" : "offline"}`;
    setText("walletHeaderLabel", w3.execMode === "sim" ? `Simulasi (${d.shidoBalance.toFixed(1)})` : w3.account ? w3.shortAddress(w3.account) : "Wallet");
    $("walletStatusBox").innerHTML = w3.execMode === "sim"
      ? `Simulasi: <strong>${d.shidoBalance.toFixed(2)} SHIDO</strong> • NFT: <strong>${d.nfts.length}</strong>`
      : `On-Chain: ${w3.account ? w3.shortAddress(w3.account) : "Belum terhubung"} • ${d.shidoBalance.toFixed(3)} SHIDO`;
    $("btnClaimStarterNft").disabled = d.hasStarter;

    $("pendingVoucherCount").textContent = `${appState.bossVouchers.length}`;
    const vBox = $("voucherListBox");
    vBox.innerHTML = appState.bossVouchers.length === 0 ? `<p class="muted small">Kalahkan Zephyros untuk Voucher Loot Shido.</p>` : "";
    for (const v of appState.bossVouchers) {
      const row = document.createElement("div");
      row.className = "item-row";
      row.innerHTML = `<div><strong>${v.itemName}</strong><div class="muted" style="font-size:0.69rem;">+${v.rewardShido} SHIDO</div></div><button class="btn btn-gold btn-sm">Klaim</button>`;
      row.querySelector("button").addEventListener("click", () => claimVoucher(v));
      vBox.appendChild(row);
    }

    const listSel = $("listGearSelect");
    listSel.innerHTML = "";
    for (const nft of d.nfts) {
      const opt = document.createElement("option");
      opt.value = nft.tokenId;
      opt.textContent = `#${nft.tokenId} ${nft.itemName}`;
      listSel.appendChild(opt);
    }

    const mBox = $("marketListBox");
    mBox.innerHTML = "";
    for (const l of d.listings) {
      const g = l.gear;
      const isMine = l.seller.toLowerCase() === (d.address || "").toLowerCase();
      const row = document.createElement("div");
      row.className = "item-row";
      row.innerHTML = `<div><strong>#${g.tokenId} ${g.itemName}</strong><div class="muted" style="font-size:0.69rem;">ATK+${g.baseAtk} DEF+${g.baseDef}</div></div><button class="btn ${isMine ? "btn-secondary" : "btn-primary"} btn-sm">${isMine ? "Tarik" : `${l.priceShido} SHIDO`}</button>`;
      row.querySelector("button").addEventListener("click", () => isMine ? cancelListing(l.tokenId) : buyListing(l.tokenId, l.priceShido));
      mBox.appendChild(row);
    }
  }

  async function refreshWeb3State() {
    try {
      const w3 = window.ShidoSoltiaWeb3;
      appState.web3Data = await w3.fetchAccountData();
      syncEngineEquipment(w3.execMode === "sim" || Boolean(w3.account && w3.contractAddress));
      renderBagAndGear();
      renderForgeTab();
      renderShidoTab();
      updateHud();
    } catch (_) {}
  }

  // -------------------------------------------------------------------------
  // Gameplay & RPG Handlers
  // -------------------------------------------------------------------------
  function usePotion(kind) {
    const p = engine.player;
    if (kind === "hp") {
      if (appState.consumables.hpPotion <= 0) return showToast("Ramuan HP habis!", "warn");
      appState.consumables.hpPotion -= 1;
      p.hp = Math.min(p.maxHp, p.hp + 90);
      window.SoltiaSound.playHeal();
      engine._spawnText(p.x, p.y - 26, "+90 HP", "#4ade80");
    } else if (kind === "mp") {
      if (appState.consumables.mpPotion <= 0) return showToast("Ramuan MP habis!", "warn");
      appState.consumables.mpPotion -= 1;
      p.mp = Math.min(p.maxMp, p.mp + 60);
      window.SoltiaSound.playHeal();
      engine._spawnText(p.x, p.y - 26, "+60 MP", "#38bdf8");
    } else {
      if (appState.consumables.elixir <= 0) return showToast("Eliksir habis!", "warn");
      appState.consumables.elixir -= 1;
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      window.SoltiaSound.playHeal();
      engine._spawnText(p.x, p.y - 26, "FULL!", "#fde047", true);
    }
    updateHud();
  }

  function claimCurrentQuest() {
    const q = QUESTS[appState.questIndex];
    if (!q || appState.questKills < q.targetCount) return;
    engine.player.gold += q.rewardGold;
    engine.gainXp(q.rewardXp);
    Object.entries(q.rewardItems || {}).forEach(([k, v]) => {
      if (k === "hpPotion") appState.consumables.hpPotion += v;
      else if (appState.materials[k] !== undefined) appState.materials[k] += v;
    });
    showToast(`Misi "${q.title}" Selesai!`, "info");
    appState.questIndex += 1;
    appState.questKills = 0;
    if (appState.questIndex >= QUESTS.length) appState.questCompletedAll = true;
    renderQuestAndGuardians();
    renderBagAndGear();
    saveGame(true);
  }

  function buySkillBook(bookId) {
    const b = SKILL_BOOKS && SKILL_BOOKS[bookId];
    if (!b) return false;
    if (engine.isSkillUnlocked(b.classId, 5)) {
      showToast(`${b.skillName} sudah dipelajari!`, "info");
      return false;
    }
    if ((appState.skillBooks[bookId] || 0) > 0) {
      showToast(`Sudah punya ${b.name} di Tas — klik Pelajari!`, "info");
      return false;
    }
    if (engine.player.gold < b.price) {
      showToast(`Gold tidak cukup! Butuh ${b.price}G`, "warn");
      return false;
    }
    engine.player.gold -= b.price;
    appState.skillBooks[bookId] = (appState.skillBooks[bookId] || 0) + 1;
    window.SoltiaSound.playPickup();
    showToast(`Membeli ${b.name}! Klik Pelajari untuk membuka skill ke-5.`, "info");
    addLog(`Membeli ${b.name} seharga ${b.price}G.`);
    updateHud();
    renderBagAndGear();
    renderForgeTab();
    renderClassSwitcherAndSkills();
    if (!$("statusModal").classList.contains("hidden")) renderCharacterHub();
    saveGame(true);
    return true;
  }

  function learnSkillBook(bookId) {
    const b = SKILL_BOOKS && SKILL_BOOKS[bookId];
    if (!b) return false;
    if (engine.isSkillUnlocked(b.classId, 5)) return false;
    if ((appState.skillBooks[bookId] || 0) <= 0) {
      showToast(`Belum memiliki ${b.name}!`, "warn");
      return false;
    }
    appState.skillBooks[bookId] -= 1;
    engine.unlockSkill5(b.classId);
    showToast(`📖 ${b.skillName} (${(HERO_CLASSES[b.classId] || {}).name || b.classId}) telah dibuka!`, "info");
    addLog(`Mempelajari ${b.name} — Skill ke-5 terbuka!`);
    renderClassSwitcherAndSkills();
    renderBagAndGear();
    renderForgeTab();
    updateHud();
    if (!$("statusModal").classList.contains("hidden")) renderCharacterHub();
    saveGame(true);
    return true;
  }

  function openSkillBookShopModal(focusClassId = null) {
    const rows = Object.values(SKILL_BOOKS || {}).map((b) => {
      const unlocked = engine.isSkillUnlocked(b.classId, 5);
      const owned = (appState.skillBooks[b.id] || 0) > 0;
      const cName = (HERO_CLASSES[b.classId] || {}).name || b.classId;
      const highlight = focusClassId === b.classId ? "border:1px solid #f59e0b;background:rgba(245,158,11,0.08);" : "";
      const actionBtn = unlocked
        ? `<span class="tag tag-emerald">✅ Terbuka</span>`
        : owned
          ? `<button class="btn btn-gold btn-sm" data-book-learn="${b.id}">📖 Pelajari</button>`
          : `<button class="btn btn-primary btn-sm" data-book-buy="${b.id}">🛒 Beli ${b.price}G</button>`;
      return `
        <div class="item-row" style="margin-bottom:6px;padding:7px;border-radius:8px;${highlight}">
          <div>
            <strong style="color:${b.color}">${b.icon} ${b.name}</strong> <span class="tag tag-neutral">${cName}</span>
            <div class="muted" style="font-size:0.7rem;">Cari: ${b.findHint}</div>
          </div>
          ${actionBtn}
        </div>
      `;
    }).join("");

    openModal(
      "📜 Toko & Pencarian Book Skill (Skill Ke-5)",
      `<p class="muted small" style="margin-bottom:8px;">Gold kamu: <strong>🪙 ${engine.player.gold} G</strong>. Kamu dapat menemukan Kitab Skill di Peti Dungeon / Boss Zephyros, atau membelinya langsung di sini:</p><div>${rows}</div>`,
      [{ label: "Tutup" }]
    );

    const modalBody = $("npcModalBody");
    if (modalBody) {
      modalBody.querySelectorAll("[data-book-buy]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (buySkillBook(btn.dataset.bookBuy)) openSkillBookShopModal(focusClassId);
        });
      });
      modalBody.querySelectorAll("[data-book-learn]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (learnSkillBook(btn.dataset.bookLearn)) openSkillBookShopModal(focusClassId);
        });
      });
    }
  }

  function craftMixRecipe(rec) {
    const p = engine.player;
    const m = appState.materials;
    if (p.gold < rec.cost.gold || m.matWind < rec.cost.matWind || m.matEssence < rec.cost.matEssence) {
      return showToast("Gold atau material kurang!", "warn");
    }
    p.gold -= rec.cost.gold;
    m.matWind -= rec.cost.matWind;
    m.matEssence -= rec.cost.matEssence;
    if (rec.id === "mix_hp_potion") appState.consumables.hpPotion += 2;
    else if (rec.id === "mix_mp_potion") appState.consumables.mpPotion += 2;
    else if (rec.id === "mix_elixir") appState.consumables.elixir += 1;
    else if (rec.id === "mix_seal") appState.materials.matSeal += 1;
    window.SoltiaSound.playPickup();
    showToast(`Meracik ${rec.name}!`, "info");
    updateHud();
    renderBagAndGear();
    saveGame(true);
  }

  async function handleRefineGear() {
    const g = findGearById($("refineTargetSelect").value);
    if (!g) return;
    const useSeal = $("chkUseGuardianSeal").checked;
    if (g.isNft) {
      try {
        const res = await window.ShidoSoltiaWeb3.refineNftGear(g.tokenId, useSeal);
        window.SoltiaSound[res.success ? "playRefineSuccess" : "playRefineFail"](res.shattered);
        showToast(res.success ? "Tempa NFT Sukses!" : res.shattered ? "NFT Hancur!" : "Gagal (Aman)", res.shattered ? "err" : "info");
        await refreshWeb3State();
      } catch (err) {
        showToast(err.message, "err");
      }
      return;
    }
    if (appState.materials.matStone < 1) return showToast("Butuh 1 Batu Tempa!", "warn");
    appState.materials.matStone -= 1;
    if (useSeal && appState.materials.matSeal > 0) appState.materials.matSeal -= 1;
    const chance = window.SoltiaRefineChance(g.refineLevel || 0);
    if (Math.random() * 100 < chance) {
      g.refineLevel = (g.refineLevel || 0) + 1;
      g.baseAtk += g.itemType === 1 ? 2 : 5;
      g.baseDef += g.itemType === 0 ? 2 : 4;
      window.SoltiaSound.playRefineSuccess();
      showToast(`Sukses! ${g.itemName} +${g.refineLevel}`, "info");
    } else if (!useSeal && (g.refineLevel || 0) >= 2) {
      appState.localGear = appState.localGear.filter((x) => x.id !== g.id);
      window.SoltiaSound.playRefineFail(true);
      showToast("Gagal & hancur!", "err");
    } else {
      window.SoltiaSound.playRefineFail(false);
      showToast("Gagal (aman).", "warn");
    }
    syncEngineEquipment();
    renderBagAndGear();
    renderForgeTab();
    updateHud();
    saveGame(true);
  }

  async function handleSynthesizeNft() {
    try {
      const res = await window.ShidoSoltiaWeb3.synthesizeNftGear(Number($("synthType").value), Number($("synthElement").value), ($("synthName").value || "Pusaka Soltia").trim());
      window.SoltiaSound.playRefineSuccess();
      showToast(res.gear ? `NFT #${res.gear.tokenId} tercipta!` : "Synthesis sukses!", "info");
      await refreshWeb3State();
    } catch (err) {
      showToast(err.message, "err");
    }
  }

  async function claimVoucher(v) {
    try {
      await window.ShidoSoltiaWeb3.claimBossVoucher(v);
      appState.bossVouchers = appState.bossVouchers.filter((x) => x.nonce !== v.nonce);
      window.SoltiaSound.playLevelUp();
      showToast(`Voucher "${v.itemName}" diklaim!`, "info");
      await refreshWeb3State();
      saveGame(true);
    } catch (err) {
      showToast(err.message, "err");
    }
  }

  async function listSelectedNft() {
    const tid = Number($("listGearSelect").value);
    const price = Number($("listGearPrice").value);
    if (!tid || price <= 0) return;
    try {
      await window.ShidoSoltiaWeb3.listGearForSale(tid, price);
      showToast(`NFT #${tid} dijual seharga ${price} SHIDO`, "info");
      await refreshWeb3State();
    } catch (err) {
      showToast(err.message, "err");
    }
  }

  async function cancelListing(tid) {
    try {
      await window.ShidoSoltiaWeb3.cancelGearListing(tid);
      await refreshWeb3State();
    } catch (err) {
      showToast(err.message, "err");
    }
  }

  async function buyListing(tid, price) {
    try {
      await window.ShidoSoltiaWeb3.buyGearListing(tid, price);
      window.SoltiaSound.playPickup();
      showToast(`Berhasil membeli NFT #${tid}!`, "info");
      await refreshWeb3State();
    } catch (err) {
      showToast(err.message, "err");
    }
  }

  function buildStatTransitions(curStats, nextStats) {
    const diffs = [];
    const pushDiff = (metric, short, curVal, nextVal, suffix = "") => {
      if (nextVal > curVal) {
        diffs.push({
          metric,
          short,
          curStr: `${curVal}${suffix}`,
          nextStr: `${nextVal}${suffix}`
        });
      }
    };
    pushDiff("atk", "ATK", curStats.atk, nextStats.atk);
    pushDiff("matk", "M.ATK", curStats.matk, nextStats.matk);
    pushDiff("maxHp", "HP", curStats.maxHp, nextStats.maxHp);
    pushDiff("maxMp", "MP", curStats.maxMp, nextStats.maxMp);
    pushDiff("mpRegen", "Regen MP", round1(curStats.mpRegen), round1(nextStats.mpRegen), "/dtk");
    pushDiff("def", "DEF", curStats.def, nextStats.def);
    pushDiff("mdef", "M.DEF", curStats.mdef, nextStats.mdef);
    pushDiff("acc", "ACC", curStats.acc, nextStats.acc);
    pushDiff("eva", "EVA", curStats.eva, nextStats.eva);
    const curAspd = Number((1 / curStats.attackCd).toFixed(2));
    const nextAspd = Number((1 / nextStats.attackCd).toFixed(2));
    pushDiff("aspd", "Hit/dtk", curAspd, nextAspd);
    pushDiff("speed", "Move", Math.round(curStats.speed), Math.round(nextStats.speed));
    pushDiff("crit", "Crit", round1(curStats.critChance * 100), round1(nextStats.critChance * 100), "%");
    pushDiff("block", "Block", round1(curStats.blockChance * 100), round1(nextStats.blockChance * 100), "%");
    return diffs;
  }

  function updateStatusGreenPreview(body, curStats, statKey) {
    if (!body) return;
    body.querySelectorAll("[data-alloc-row]").forEach((row) => {
      row.classList.toggle("previewing", row.dataset.allocRow === statKey);
    });
    body.querySelectorAll("[data-metric]").forEach((card) => {
      card.classList.remove("preview-up");
      const deltaEl = card.querySelector(".stat-metric-delta");
      if (deltaEl) deltaEl.innerHTML = "";
    });

    const banner = $("statusPreviewBanner");
    if (!statKey) {
      if (banner) {
        banner.className = "stat-preview-banner idle";
        banner.innerHTML = `Sorot atau fokus ke tombol <strong>+</strong> untuk melihat preview stat hijau secara lengkap.`;
      }
      return;
    }

    const nextStats = engine.getComputedStats({ [statKey]: 1 });
    const transitions = buildStatTransitions(curStats, nextStats);
    const meta = STAT_META[statKey];
    const mapByMetric = {};
    for (const t of transitions) mapByMetric[t.metric] = t;

    body.querySelectorAll("[data-metric]").forEach((card) => {
      const m = card.dataset.metric;
      const hit = mapByMetric[m];
      if (hit) {
        card.classList.add("preview-up");
        const deltaEl = card.querySelector(".stat-metric-delta");
        if (deltaEl) deltaEl.innerHTML = `<span class="preview-arrow-green"> → ${hit.nextStr}</span>`;
      }
    });

    if (banner) {
      banner.className = "stat-preview-banner";
      if (transitions.length === 0) {
        banner.innerHTML = `<strong>+1 ${meta.name} (${meta.label})</strong><span>Batas cap tercapai</span>`;
      } else {
        const listStr = transitions.map((t) => `${t.short} ${t.curStr} → <strong>${t.nextStr}</strong>`).join(" &nbsp;•&nbsp; ");
        banner.innerHTML = `<span style="color:#4ade80;font-weight:800;">Preview +1 ${meta.name} (${meta.label}):</span> <span>${listStr}</span>`;
      }
    }
  }

  function wireStatusAllocatorEvents(body, curStats) {
    body.querySelectorAll("[data-alloc-row]").forEach((row) => {
      const key = row.dataset.allocRow;
      row.addEventListener("mouseenter", () => {
        hoveredStatKey = key;
        updateStatusGreenPreview(body, curStats, key);
      });
      row.addEventListener("mouseleave", () => {
        hoveredStatKey = null;
        updateStatusGreenPreview(body, curStats, null);
      });
    });

    body.querySelectorAll("[data-add-stat]").forEach((btn) => {
      const key = btn.dataset.addStat;
      btn.addEventListener("focus", () => {
        hoveredStatKey = key;
        updateStatusGreenPreview(body, curStats, key);
      });
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        hoveredStatKey = key;
        if (engine.allocateStat(key)) {
          renderCharacterHub();
          renderBagAndGear();
          updateHud();
          saveGame(true);
        }
      });
    });

    const resetBtn = $("btnResetStats");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        hoveredStatKey = null;
        engine.resetStats();
        renderCharacterHub();
        renderBagAndGear();
        updateHud();
        saveGame(true);
        showToast("Semua poin stat dikembalikan!", "info");
      });
    }
  }

  function renderCharacterHub() {
    const p = engine.player;
    const stats = engine.getComputedStats();
    const cls = stats.cls;
    const body = $("statusModalBody");
    const xpPct = p.level >= MAX_LEVEL || !p.nextXp ? 100 : Math.min(100, Math.round((p.xp / p.nextXp) * 100));

    document.querySelectorAll(".hub-tab").forEach((b) => b.classList.toggle("active", b.dataset.hubTab === currentHubTab));

    if (currentHubTab === "status") {
      $("statusModalTitle").textContent = `🪪 Status Karakter: ${cls.name}`;
      const skHtml = cls.skills
        .map((s) => {
          const unlocked = engine.isSkillUnlocked(cls.id, s.slot);
          const ownedBook = s.bookId && ((appState.skillBooks[s.bookId] || 0) > 0);
          const badge = !s.requiresBook
            ? ""
            : unlocked
              ? `<span class="tag tag-emerald" style="margin-left:4px;">✅ Terbuka</span>`
              : ownedBook
                ? `<button class="btn btn-gold btn-sm" style="padding:2px 6px;font-size:0.65rem;margin-left:6px;" data-hub-learn="${s.bookId}">📖 Pelajari</button>`
                : `<span class="tag tag-gold" style="margin-left:4px;">🔒 Butuh Kitab</span>`;
          return `<div style="font-size:0.74rem;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.06);">${s.icon} <strong>${s.name}</strong> <span class="muted">(${typeof s.mp === "string" ? s.mp : `${s.mp} MP`} • CD ${s.cd >= 60 ? `${Math.round(s.cd / 60)} mnt` : `${s.cd}s`})</span>${badge} — ${s.desc}</div>`;
        })
        .join("");

      const alloc = normalizeAllocStats(p.allocStats);
      const freePts = p.statPoints || 0;
      const spentPts = alloc.str + alloc.dex + alloc.int + alloc.con;
      const classAff = STAT_AFFINITY[cls.id] || {};
      const curMap = engine.maps && engine.maps[engine.currentMapId];
      const inCombatNow = !(curMap && curMap.safeZone) && (p.inCombatTimer || 0) > 0;
      const effMpRegen = Number(((stats.mpRegen || 0) * (inCombatNow ? 0.5 : 1.0)).toFixed(1));

      const allocRowsHtml = STAT_KEYS.map((key) => {
        const meta = STAT_META[key];
        const isBest = key === stats.bestStat;
        const ptsVal = alloc[key] || 0;
        const oneMore = engine.getComputedStats({ [key]: 1 });
        const transitions = buildStatTransitions(stats, oneMore);
        const primaryLine = transitions.slice(0, 2).map((t) => `${t.short} ${t.curStr} → ${t.nextStr}`).join(" • ") || formatStatHint(classAff[key]);

        return `
          <div class="stat-alloc-row ${isBest ? "affinity" : ""} ${hoveredStatKey === key ? "previewing" : ""}" data-alloc-row="${key}">
            <div class="stat-alloc-meta">
              <div class="stat-alloc-top">
                <strong style="font-size:0.8rem;color:${meta.color};">${meta.icon} ${meta.name}: ${ptsVal}</strong>
                ${isBest ? `<span class="stat-affinity-tag">★ Cocok (${cls.name})</span>` : `<span class="muted" style="font-size:0.65rem;">${meta.label}</span>`}
              </div>
              <div class="stat-preview-inline">${primaryLine}</div>
            </div>
            <button class="stat-plus-btn" data-add-stat="${key}" ${freePts <= 0 ? "disabled" : ""} title="+1 ${meta.name} (${formatStatHint(classAff[key])})">+</button>
          </div>
        `;
      }).join("");

      body.innerHTML = `
        <div class="hub-split-2">
          <div class="preview-pedestal-box">
            <canvas id="hubPreviewCanvas" class="preview-canvas" width="170" height="215"></canvas>
            <strong style="color:${cls.color};font-size:1rem;">${cls.icon} ${cls.name} • Lv. ${p.level} / ${MAX_LEVEL}</strong>
            <span class="muted small">${cls.sub}</span>
            <div style="width:100%;margin-top:4px;">
              <div style="display:flex;justify-content:space-between;font-size:0.7rem;margin-bottom:3px;">
                <span style="color:#fbbf24;font-weight:700;">${p.level >= MAX_LEVEL ? "MAX" : `XP (${xpPct}%)`}</span>
                <span class="muted">${p.level >= MAX_LEVEL ? "MAX (Lv.30)" : `${p.xp} / ${p.nextXp}`}</span>
              </div>
              <div class="xp-mini-track"><div class="xp-mini-fill" style="width:${xpPct}%"></div></div>
            </div>
            <div class="stat-row-card" style="width:100%;margin-top:6px;">
              <span>✨ Guardian</span>
              <strong style="color:${stats.guardian.color}">${stats.guardian.name}</strong>
            </div>
            <div class="muted" style="font-size:0.7rem;text-align:center;">${stats.guardian.passive}</div>
            <div class="card" style="width:100%;padding:8px 9px;margin-top:4px;">
              <div style="font-size:0.72rem;color:#38bdf8;font-weight:700;margin-bottom:2px;">Pasif Class</div>
              <div style="font-size:0.71rem;color:#cbd5e1;">${cls.passive}</div>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:9px;">
            <div class="stat-alloc-card">
              <div class="stat-alloc-head">
                <div>
                  <strong style="font-size:0.84rem;">📈 Alokasi Poin Stat</strong>
                  <span class="muted" style="font-size:0.7rem;"> (+${POINTS_PER_LEVEL} poin / level, sorot + untuk preview hijau)</span>
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                  <span class="stat-pts-badge ${freePts > 0 ? "" : "empty"}" id="statusFreePointsBadge">Poin Bebas: ${freePts}</span>
                  ${spentPts > 0 ? `<button id="btnResetStats" class="btn btn-secondary btn-sm" title="Kembalikan semua ${spentPts} poin stat">↺ Reset</button>` : ""}
                </div>
              </div>
              <div class="stat-alloc-list">${allocRowsHtml}</div>
              <div class="stat-preview-banner idle" id="statusPreviewBanner">
                Sorot atau fokus ke tombol <strong>+</strong> untuk melihat preview stat hijau secara lengkap.
              </div>
            </div>

            <div class="stat-breakdown-grid">
              <div class="stat-row-card" data-metric="maxHp"><span>❤️ HP</span><span><strong data-live-stat="hp">${Math.ceil(p.hp)} / ${stats.maxHp}</strong><span class="stat-metric-delta"></span></span></div>
              <div class="stat-row-card" data-metric="maxMp"><span>💧 MP</span><span><strong data-live-stat="mp">${Math.floor(p.mp)} / ${stats.maxMp}</strong><span class="stat-metric-delta"></span></span></div>
              <div class="stat-row-card" data-metric="mpRegen"><span>✨ Regen MP</span><span><strong data-live-stat="mpRegen">+${effMpRegen.toFixed(1)}/dtk</strong> <span class="stat-cap-pill" data-live-stat="mpRegenMode">${inCombatNow ? "50% Combat" : "100% Aman"}</span><span class="stat-metric-delta"></span></span></div>
              <div class="stat-row-card" data-metric="atk"><span>⚔️ ATK (Fisik)</span><span><strong data-live-stat="atk">${stats.atk}</strong><span class="stat-metric-delta"></span></span></div>
              <div class="stat-row-card" data-metric="matk"><span>🔮 M.ATK (Sihir)</span><span><strong data-live-stat="matk">${stats.matk}</strong><span class="stat-metric-delta"></span></span></div>
              <div class="stat-row-card" data-metric="def"><span>🛡️ DEF (Fisik)</span><span><strong data-live-stat="def">${stats.def}</strong><span class="stat-metric-delta"></span></span></div>
              <div class="stat-row-card" data-metric="mdef"><span>🧿 M.DEF (Sihir)</span><span><strong data-live-stat="mdef">${stats.mdef}</strong><span class="stat-metric-delta"></span></span></div>
              <div class="stat-row-card" data-metric="acc"><span>🎯 ACC (Akurasi)</span><span><strong data-live-stat="acc">${stats.acc}</strong><span class="stat-metric-delta"></span></span></div>
              <div class="stat-row-card" data-metric="eva"><span>🪽 EVA (Hindaran)</span><span><strong data-live-stat="eva">${stats.eva}</strong><span class="stat-metric-delta"></span></span></div>
              <div class="stat-row-card" data-metric="speed"><span>💨 Move Speed</span><span><strong data-live-stat="speed">${Math.round(stats.speed)}</strong> ${stats.moveCapped ? `<span class="stat-cap-pill">CAP +${stats.moveBonusPct}%</span>` : ""}<span class="stat-metric-delta"></span></span></div>
              <div class="stat-row-card" data-metric="aspd"><span>⚡ Attack Speed</span><span><strong data-live-stat="aspd">${(1 / stats.attackCd).toFixed(2)}/dtk</strong> ${stats.aspdCapped ? `<span class="stat-cap-pill">CAP +${stats.aspdBonusPct}%</span>` : ""}<span class="stat-metric-delta"></span></span></div>
              <div class="stat-row-card" data-metric="crit"><span>💥 Critical</span><span><strong data-live-stat="crit">${round1(stats.critChance * 100)}%</strong><span class="stat-metric-delta"></span></span></div>
              <div class="stat-row-card" data-metric="block"><span>🧱 Blok / Reduksi</span><span><strong data-live-stat="block">${round1(stats.blockChance * 100)}% / ${Math.round((cls.dmgReduction || 0) * 100)}%</strong><span class="stat-metric-delta"></span></span></div>
            </div>

            <div class="card" style="padding:8px 10px;">
              <div class="card-header" style="margin-bottom:4px;"><h2>⚡ Jurus Aktif (1–${cls.skills.length})</h2></div>
              ${skHtml}
            </div>
          </div>
        </div>
      `;

      wireStatusAllocatorEvents(body, stats);
      body.querySelectorAll("[data-hub-learn]").forEach((b) => {
        b.addEventListener("click", () => learnSkillBook(b.dataset.hubLearn));
      });
      if (hoveredStatKey) updateStatusGreenPreview(body, stats, hoveredStatKey);
      if (engine.renderer && engine.renderer.drawHeroPreview) {
        engine.renderer.drawHeroPreview($("hubPreviewCanvas"), engine);
      }
      return;
    }

    if (currentHubTab === "equip") {
      $("statusModalTitle").textContent = `🛡️ Equipment Panel: ${cls.name}`;
      const slots = [
        { key: "weapon", label: "⚔️ Senjata Utama", type: 0 },
        { key: "armor", label: "🛡️ Zirah / Armor", type: 1 },
        { key: "relic", label: "🔮 Relik Pusaka", type: 2 }
      ];
      body.innerHTML = `
        <div class="hub-split-2">
          <div class="preview-pedestal-box">
            <canvas id="hubPreviewCanvas" class="preview-canvas" width="170" height="215"></canvas>
            <strong style="color:${cls.color};">Bonus Gear Aktif</strong>
            <div class="stat-breakdown-grid" style="width:100%;">
              <div class="stat-row-card"><span>+ATK</span><strong style="color:#4ade80">+${stats.gearAtk}</strong></div>
              <div class="stat-row-card"><span>+DEF</span><strong style="color:#38bdf8">+${stats.gearDef}</strong></div>
            </div>
            <div class="muted" style="font-size:0.71rem;text-align:center;">Klik Lepas pada slot atau pilih gear baru di sebelah kanan.</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px;">
            <div class="equip-slot-cards" id="hubEquipSlotsContainer"></div>
            <div class="card" style="padding:10px;">
              <div class="card-header" style="margin-bottom:6px;">
                <h2>🎒 Ganti Equipment dari Tas</h2>
                <button id="hubGoToForgeBtn" class="btn-mini">⚒️ Tempa +</button>
              </div>
              <div class="inv-gear-grid" id="hubQuickSwapGrid" style="max-height:200px;"></div>
            </div>
          </div>
        </div>
      `;
      if (engine.renderer && engine.renderer.drawHeroPreview) {
        engine.renderer.drawHeroPreview($("hubPreviewCanvas"), engine);
      }
      $("hubGoToForgeBtn").addEventListener("click", () => {
        $("statusModal").classList.add("hidden");
        engine.setPaused(false);
        switchTab("forge");
      });

      const slotsWrap = $("hubEquipSlotsContainer");
      for (const s of slots) {
        const g = findGearById(appState.equippedIds[s.key]);
        const card = document.createElement("div");
        card.className = "equip-slot-card";
        if (!g) {
          card.innerHTML = `<div><div class="muted small">${s.label}</div><strong>— Kosong —</strong></div><span class="tag tag-neutral">Belum dipasang</span>`;
        } else {
          const rar = RARITIES[g.rarity] || RARITIES[0];
          const elInfo = ELEMENTS[g.element] || ELEMENTS[0];
          card.style.borderColor = rar.color;
          card.innerHTML = `
            <div>
              <div class="muted" style="font-size:0.7rem;">${s.label} • <span style="color:${rar.color}">${rar.name}</span> • ${elInfo.name}</div>
              <strong style="color:${rar.color};font-size:0.9rem;">${g.itemName}${g.refineLevel ? ` +${g.refineLevel}` : ""}</strong>
              <div style="font-size:0.74rem;color:#cbd5e1;">ATK +${g.baseAtk} &nbsp;|&nbsp; DEF +${g.baseDef} ${g.isNft ? `• NFT #${g.tokenId}` : ""}</div>
            </div>
            <button class="btn btn-secondary btn-sm">Lepas</button>
          `;
          card.querySelector("button").addEventListener("click", () => equipOrUnequipGear(g));
        }
        slotsWrap.appendChild(card);
      }

      const swapGrid = $("hubQuickSwapGrid");
      const gearList = getAllGear();
      for (const g of gearList) {
        const slotKey = g.itemType === 0 ? "weapon" : g.itemType === 1 ? "armor" : "relic";
        const cur = findGearById(appState.equippedIds[slotKey]);
        const isEq = cur && cur.id === g.id;
        const rar = RARITIES[g.rarity] || RARITIES[0];
        const dAtk = g.baseAtk - (cur ? cur.baseAtk : 0);
        const dDef = g.baseDef - (cur ? cur.baseDef : 0);
        const card = document.createElement("div");
        card.className = `inv-gear-card ${isEq ? "equipped" : ""}`;
        card.innerHTML = `
          <div>
            <strong style="color:${rar.color};font-size:0.78rem;">${g.itemName}${g.refineLevel ? ` +${g.refineLevel}` : ""}</strong>
            <div class="muted" style="font-size:0.69rem;">
              ${ITEM_TYPES[g.itemType] || "Gear"} • ATK+${g.baseAtk} DEF+${g.baseDef}
              ${!isEq && dAtk !== 0 ? `<span class="${dAtk > 0 ? "delta-up" : "delta-down"}"> (${dAtk > 0 ? "+" : ""}${dAtk} ATK)</span>` : ""}
              ${!isEq && dDef !== 0 ? `<span class="${dDef > 0 ? "delta-up" : "delta-down"}"> (${dDef > 0 ? "+" : ""}${dDef} DEF)</span>` : ""}
            </div>
          </div>
          <button class="btn ${isEq ? "btn-secondary" : "btn-primary"} btn-sm">${isEq ? "Lepas" : "Pakai"}</button>
        `;
        card.querySelector("button").addEventListener("click", () => equipOrUnequipGear(g));
        swapGrid.appendChild(card);
      }
      return;
    }

    // INVENTORY PANEL
    $("statusModalTitle").textContent = `🎒 Inventory Panel (${getAllGear().length} Gear)`;
    const allGear = getAllGear();
    const filtered = allGear.filter((g) => {
      if (currentInvFilter === "weapon") return g.itemType === 0;
      if (currentInvFilter === "armor") return g.itemType === 1;
      if (currentInvFilter === "relic") return g.itemType >= 2;
      return true;
    });
    const wm = appState.web3Data.materials;
    const lm = appState.materials;

    body.innerHTML = `
      <div class="inv-toolbar">
        <div class="inv-filters">
          <button class="inv-filter-btn ${currentInvFilter === "all" ? "active" : ""}" data-inv-f="all">Semua (${allGear.length})</button>
          <button class="inv-filter-btn ${currentInvFilter === "weapon" ? "active" : ""}" data-inv-f="weapon">⚔️ Senjata</button>
          <button class="inv-filter-btn ${currentInvFilter === "armor" ? "active" : ""}" data-inv-f="armor">🛡️ Zirah</button>
          <button class="inv-filter-btn ${currentInvFilter === "relic" ? "active" : ""}" data-inv-f="relic">🔮 Relik</button>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <span class="pill-stat gold">🪙 ${p.gold} G</span>
          <span class="pill-stat">⛓️ ${appState.web3Data.shidoBalance.toFixed(2)} SHIDO</span>
        </div>
      </div>

      <div class="inv-consumables-bar">
        <div class="inv-consume-card">
          <div><strong>🧪 Ramuan HP</strong><div class="muted" style="font-size:0.68rem;">Pulihkan +90 HP • Stok: ${appState.consumables.hpPotion}</div></div>
          <button id="hubUseHp" class="btn btn-secondary btn-sm">Pakai</button>
        </div>
        <div class="inv-consume-card">
          <div><strong>💧 Ramuan MP</strong><div class="muted" style="font-size:0.68rem;">Pulihkan +60 MP • Stok: ${appState.consumables.mpPotion}</div></div>
          <button id="hubUseMp" class="btn btn-secondary btn-sm">Pakai</button>
        </div>
        <div class="inv-consume-card">
          <div><strong>✨ Eliksir Soltia</strong><div class="muted" style="font-size:0.68rem;">Full HP & MP • Stok: ${appState.consumables.elixir}</div></div>
          <button id="hubUseElixir" class="btn btn-gold btn-sm">Pakai</button>
        </div>
      </div>

      <div class="inv-materials-strip">
        <div class="mat-box"><span>🌪️ Kristal</span><strong>${lm.matWind} <span class="muted">(W:${wm.matWind})</span></strong></div>
        <div class="mat-box"><span>🪨 Batu</span><strong>${lm.matStone} <span class="muted">(W:${wm.matStone})</span></strong></div>
        <div class="mat-box"><span>🛡️ Segel</span><strong>${lm.matSeal} <span class="muted">(W:${wm.matSeal})</span></strong></div>
        <div class="mat-box"><span>✨ Esensi</span><strong>${lm.matEssence} <span class="muted">(W:${wm.matEssence})</span></strong></div>
      </div>

      <div class="inv-gear-grid" id="hubInvGrid"></div>
    `;

    body.querySelectorAll(".inv-filter-btn").forEach((b) => {
      b.addEventListener("click", () => {
        currentInvFilter = b.dataset.invF;
        renderCharacterHub();
      });
    });
    $("hubUseHp").addEventListener("click", () => { usePotion("hp"); renderCharacterHub(); });
    $("hubUseMp").addEventListener("click", () => { usePotion("mp"); renderCharacterHub(); });
    $("hubUseElixir").addEventListener("click", () => { usePotion("elixir"); renderCharacterHub(); });

    const grid = $("hubInvGrid");
    for (const b of Object.values(SKILL_BOOKS || {})) {
      const cnt = (appState.skillBooks && appState.skillBooks[b.id]) || 0;
      const unlocked = engine.isSkillUnlocked(b.classId, 5);
      if (cnt <= 0 && !unlocked) continue;
      const cName = (HERO_CLASSES[b.classId] || {}).name || b.classId;
      const card = document.createElement("div");
      card.className = `inv-gear-card ${unlocked ? "equipped" : ""}`;
      card.style.borderColor = b.color;
      card.innerHTML = `
        <div>
          <div style="font-size:0.68rem;color:${b.color};font-weight:700;">Kitab Skill Ke-5 • ${cName}</div>
          <strong style="color:${b.color};font-size:0.84rem;">${b.icon} ${b.name}${cnt > 1 ? ` ×${cnt}` : ""}</strong>
          <div class="muted" style="font-size:0.7rem;">Membuka skill ${b.skillName} • ${unlocked ? "✅ Aktif" : "Belum dipelajari"}</div>
        </div>
        ${unlocked
          ? `<span class="tag tag-emerald">Terbuka</span>`
          : `<button class="btn btn-gold btn-sm">📖 Pelajari</button>`}
      `;
      if (!unlocked) {
        card.querySelector("button").addEventListener("click", () => learnSkillBook(b.id));
      }
      grid.appendChild(card);
    }

    if (filtered.length === 0 && grid.children.length === 0) {
      grid.innerHTML = `<div class="muted small">Tidak ada item di kategori ini.</div>`;
    } else {
      for (const g of filtered) {
        const slotKey = g.itemType === 0 ? "weapon" : g.itemType === 1 ? "armor" : "relic";
        const cur = findGearById(appState.equippedIds[slotKey]);
        const isEq = cur && cur.id === g.id;
        const rar = RARITIES[g.rarity] || RARITIES[0];
        const elInfo = ELEMENTS[g.element] || ELEMENTS[0];
        const dAtk = g.baseAtk - (cur ? cur.baseAtk : 0);
        const dDef = g.baseDef - (cur ? cur.baseDef : 0);

        const card = document.createElement("div");
        card.className = `inv-gear-card ${isEq ? "equipped" : ""}`;
        card.style.borderColor = isEq ? "var(--primary)" : rar.color;
        card.innerHTML = `
          <div>
            <div style="font-size:0.68rem;color:${rar.color};font-weight:700;">${rar.name} • ${ITEM_TYPES[g.itemType] || "Gear"} • ${elInfo.name} ${g.isNft ? `• NFT #${g.tokenId}` : ""}</div>
            <strong style="color:${rar.color};font-size:0.84rem;">${g.itemName}${g.refineLevel ? ` +${g.refineLevel}` : ""}</strong>
            <div class="muted" style="font-size:0.7rem;">
              ATK +${g.baseAtk} &nbsp; DEF +${g.baseDef}
              ${!isEq && dAtk !== 0 ? `<span class="${dAtk > 0 ? "delta-up" : "delta-down"}"> (${dAtk > 0 ? "+" : ""}${dAtk} ATK)</span>` : ""}
              ${!isEq && dDef !== 0 ? `<span class="${dDef > 0 ? "delta-up" : "delta-down"}"> (${dDef > 0 ? "+" : ""}${dDef} DEF)</span>` : ""}
            </div>
          </div>
          <button class="btn ${isEq ? "btn-secondary" : "btn-primary"} btn-sm">${isEq ? "Dipakai" : "Pakai"}</button>
        `;
        card.querySelector("button").addEventListener("click", () => equipOrUnequipGear(g));
        grid.appendChild(card);
      }
    }
  }

  function openCharacterHub(tabName = "status") {
    const modal = $("statusModal");
    if (!modal) return;
    if (!modal.classList.contains("hidden") && currentHubTab === tabName) {
      modal.classList.add("hidden");
      engine.setPaused(false);
      return;
    }
    currentHubTab = tabName;
    renderCharacterHub();
    modal.classList.remove("hidden");
    engine.setPaused(true);
  }

  function toggleCharacterStatusModal() {
    openCharacterHub("status");
  }

  const simState = {
    partySize: 1,
    pointsPerLevel: 4,
    filterClass: "all"
  };

  function applyQuickLevelTest(lv) {
    if (!engine) return;
    const targetLv = engine.quickSetLevel(lv);
    renderBagAndGear();
    updateHud();
    if (!$("statusModal").classList.contains("hidden")) renderCharacterHub();
    if (!$("simLevelModal").classList.contains("hidden")) renderSimLevelModal();
    saveGame(true);
    const cls = HERO_CLASSES[engine.player.classId] || HERO_CLASSES.tanker;
    showToast(`Uji Cepat ${cls.name}: Lv.${targetLv}${targetLv >= MAX_LEVEL ? " (MAX)" : ""} + auto-stat preset!`, "info");
    addLog(`Uji cepat set ${cls.name} ke Lv.${targetLv}.`);
  }

  function openDungeonModal() {
    const m = $("dungeonModal");
    if (!m || !engine) return;
    renderDungeonModal();
    m.classList.remove("hidden");
    engine.setPaused(true);
  }

  function renderDungeonModal() {
    const body = $("dungeonModalBody");
    if (!body || !engine) return;
    const list = DUNGEON_TIERS || [];
    const pLv = engine.player.level;
    const curCls = HERO_CLASSES[engine.player.classId] || HERO_CLASSES.tanker;
    const pSize = engine.getEffectivePartySize();
    const sc = getDungeonScaling(pSize);

    const partyBtns = [
      { n: 1, label: "👤 Solo (1 Pemain)" },
      { n: 2, label: "👥 Party 2P" },
      { n: 3, label: "👥 Party 3P" },
      { n: 4, label: "🛡️ Party 4P" }
    ].map((opt) =>
      `<button class="sim-pill-btn ${pSize === opt.n ? "active" : ""}" data-dungeon-party="${opt.n}">${opt.label}</button>`
    ).join("");

    const cards = list.map((d) => {
      const badge = getDungeonDifficultyBadge
        ? getDungeonDifficultyBadge(pLv, d)
        : { label: "Ideal", color: "#4ade80", bg: "rgba(34,197,94,0.18)", border: "rgba(34,197,94,0.5)" };
      const borderCol = (d.themeVisual && d.themeVisual.wallTop) || "#38bdf8";
      const mobsHtml = (d.monsters || []).map((mob) => {
        const archRole = (ARCHETYPE_MULTIPLIERS && ARCHETYPE_MULTIPLIERS[mob.archetype]?.roleLabel) || mob.archetype;
        return `<div>• <strong>${mob.name}</strong> <span style="color:#94a3b8;">(Lv.${mob.level} • ${archRole})</span></div>`;
      }).join("");
      const lootHtml = (d.lootTiers || []).map((lt) => `<span class="dungeon-loot-chip">${lt}</span>`).join("");

      return `
        <div class="dungeon-card" style="border-color:${borderCol}66; background:linear-gradient(155deg, ${d.themeVisual?.bgStops?.[0] || "#131c2e"} 0%, #0b111c 100%);">
          <div class="dungeon-card-head">
            <div>
              <div style="font-size:0.9rem; font-weight:800; color:#f8fafc;">${d.icon || "🕳️"} ${d.name}</div>
              <div style="font-size:0.72rem; color:${borderCol}; font-weight:700;">Tier ${d.tier} • Lv. ${d.minLv}–${d.maxLv} • ${d.subtitle.split("•").pop().trim()}</div>
            </div>
            <span class="dungeon-diff-badge" style="color:${badge.color}; background:${badge.bg}; border:1px solid ${badge.border};">${badge.label}</span>
          </div>
          <div class="dungeon-mobs-box">
            ${mobsHtml}
            <div style="margin-top:3px; color:#fde047;">👑 <strong>Boss (Lv.${d.boss.level}): ${d.boss.name}</strong></div>
          </div>
          <div class="dungeon-loot-chips">${lootHtml}</div>
          <button class="btn btn-primary btn-sm" data-enter-dungeon="${d.id}" style="margin-top:auto; width:100%;">
            ⚔️ Masuk ${d.name} (${pSize === 1 ? "Solo 1P" : `Party ${pSize}P`})
          </button>
        </div>
      `;
    }).join("");

    body.innerHTML = `
      <div class="sim-controls-bar">
        <div style="font-size:0.8rem; color:#e2e8f0;">
          Hero Aktif: <strong>${curCls.icon} Lv.${pLv} ${curCls.name}</strong>
          <span style="color:#94a3b8; font-size:0.73rem;">(Lencana warna disesuaikan otomatis vs Lv.${pLv})</span>
        </div>
        <div class="sim-toggle-group">
          <span class="sub-lbl" style="margin-right:4px;">Mode Masuk:</span>
          ${partyBtns}
        </div>
      </div>
      <div class="sim-party-banner">
        <div>⚖️ <strong>Scaling Goa (${sc.label}):</strong> HP Monster <strong>${sc.hpMult.toFixed(2)}x</strong> • ATK Monster <strong>${sc.atkMult.toFixed(2)}x</strong></div>
        <div>Spawn <strong>${sc.spawnMult.toFixed(1)}x</strong> • Drop Rate <strong style="color:#4ade80;">+${Math.round(sc.dropBonus * 100)}%</strong></div>
      </div>
      <div class="dungeon-grid">${cards}</div>
    `;

    body.querySelectorAll("[data-dungeon-party]").forEach((b) => {
      b.addEventListener("click", () => {
        const n = Number(b.dataset.dungeonParty);
        engine.setDungeonPartySize(n);
        if (n > 1 && !engine.partyActive) engine.toggleParty();
        else if (n === 1 && engine.partyActive) engine.toggleParty();
        renderDungeonScalingBox();
        renderDungeonModal();
        saveGame(true);
      });
    });

    body.querySelectorAll("[data-enter-dungeon]").forEach((b) => {
      b.addEventListener("click", () => {
        const dId = b.dataset.enterDungeon;
        const d = list.find((x) => x.id === dId);
        if (!d) return;
        $("dungeonModal").classList.add("hidden");
        $("classSelectOverlay").classList.add("hidden");
        engine.setPaused(false);
        engine.loadMap(d.id, d.spawnX || 28.5, d.spawnY || 10);
        showToast(`${d.icon} Memasuki ${d.name} (${pSize === 1 ? "Solo" : `Party ${pSize}P`})!`, "info");
      });
    });
  }

  function openSimLevelModal() {
    const m = $("simLevelModal");
    if (!m) return;
    renderSimLevelModal();
    m.classList.remove("hidden");
    engine.setPaused(true);
  }

  function renderSimLevelModal() {
    const body = $("simLevelBody");
    if (!body || !engine) return;
    const curHero = engine.player;
    const curCls = HERO_CLASSES[curHero.classId] || HERO_CLASSES.tanker;
    const simClassList = simState.filterClass === "all"
      ? ["tanker", "warrior", "archer", "wizard", "priest"]
      : [simState.filterClass];

    const poolRows = [1, 2, 3, 4].map((n) => `<span><strong>${n}P</strong>: ${PARTY_XP_BONUS[n].poolMult.toFixed(2)}x (${Math.round(PARTY_XP_BONUS[n].sharePct * 100)}%/org)</span>`).join(" • ");
    const lvSampleXp = `Lv1: ${getXpRequired(1).toLocaleString("id-ID")} • Lv10: ${getXpRequired(10).toLocaleString("id-ID")} • Lv20: ${getXpRequired(20).toLocaleString("id-ID")} • Lv29: ${getXpRequired(29).toLocaleString("id-ID")} • Lv30: MAX`;

    const cardsHtml = simClassList.map((cid) => {
      const c = HERO_CLASSES[cid];
      const sim = simulateLevelingProgression({
        classId: cid,
        partySize: simState.partySize,
        pointsPerLevel: simState.pointsPerLevel
      });
      const altSize = simState.partySize === 1 ? 4 : 1;
      const altSim = simulateLevelingProgression({
        classId: cid,
        partySize: altSize,
        pointsPerLevel: simState.pointsPerLevel
      });
      const soloTime = simState.partySize === 1 ? sim.totalTimeFormatted : altSim.totalTimeFormatted;
      const party4Time = simState.partySize === 4 ? sim.totalTimeFormatted : altSim.totalTimeFormatted;

      const rowsHtml = sim.milestones.map((m) => {
        const atkStr = cid === "wizard"
          ? `<strong style="color:#c084fc">${m.matk}</strong> <span class="muted">M.ATK</span>`
          : `<strong>${m.atk}</strong> <span class="muted">ATK</span>${cid === "priest" ? ` / <span style="color:#fde047">${m.matk} M</span>` : ""}`;
        return `
          <tr>
            <td><strong>Lv. ${m.level}${m.level >= MAX_LEVEL ? " MAX" : ""}</strong></td>
            <td>${m.hp}</td>
            <td>${m.mp}</td>
            <td>${atkStr}</td>
            <td>${m.def}</td>
            <td>${m.mdef}</td>
            <td><strong>${m.avgTtkSec.toFixed(1)} dtk</strong> <span class="muted small">(${m.monsterHp} HP)</span></td>
            <td><strong>${m.hitsToDie}</strong> hit</td>
            <td>${m.xpPerKill} XP • ${m.level >= MAX_LEVEL ? '<strong style="color:#fbbf24">MAX</strong>' : `${m.killsToNext.toLocaleString("id-ID")} kill`}</td>
          </tr>
        `;
      }).join("");

      return `
        <div class="sim-class-card" style="border-color:${c.color}44;">
          <div class="sim-class-head">
            <div>
              <strong style="color:${c.color};font-size:0.9rem;">${c.icon} ${c.name}</strong>
              <span class="tag tag-neutral" style="margin-left:6px;">Preset: ${sim.presetLabel}</span>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:0.74rem;">
              <span class="tag ${simState.partySize === 1 ? "tag-emerald" : "tag-neutral"}">Solo Lv1→30: <strong>${soloTime}</strong></span>
              <span class="tag ${simState.partySize === 4 ? "tag-emerald" : "tag-neutral"}">Party 4P Lv1→30: <strong>${party4Time}</strong></span>
              <span class="muted">Total Kill (${simState.partySize === 1 ? "Solo" : "4P"}): ${sim.totalKills.toLocaleString("id-ID")}</span>
            </div>
          </div>
          <div style="overflow-x:auto;">
            <table class="sim-table">
              <thead>
                <tr>
                  <th>Level</th>
                  <th>HP</th>
                  <th>MP</th>
                  <th>ATK / M.ATK</th>
                  <th>DEF</th>
                  <th>M.DEF</th>
                  <th>Avg TTK Selevel</th>
                  <th>Ketahanan</th>
                  <th>XP/Kill &amp; Kill→Next</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </div>
      `;
    }).join("");

    body.innerHTML = `
      <div class="sim-quick-bar">
        <div>
          <strong style="font-size:0.82rem;color:#fbbf24;">⚡ Uji Cepat Level (${curCls.icon} ${curCls.name} • Saat ini Lv.${curHero.level}${curHero.level >= MAX_LEVEL ? " MAX" : ""})</strong>
          <div class="muted" style="font-size:0.7rem;">Langsung set level aktif + auto-alokasi stat preset kelas untuk dites di arena!</div>
        </div>
        <div class="sim-toggle-group">
          <button class="btn btn-secondary btn-sm" data-quick-lv="1">Lv 1</button>
          <button class="btn btn-primary btn-sm" data-quick-lv="10">Lv 10</button>
          <button class="btn btn-primary btn-sm" data-quick-lv="20">Lv 20</button>
          <button class="btn btn-gold btn-sm" data-quick-lv="30">Lv 30 (MAX)</button>
        </div>
      </div>

      <div class="sim-controls-bar">
        <div class="sim-toggle-group">
          <span class="muted small">Mode Tabel:</span>
          <button class="sim-pill-btn ${simState.partySize === 1 ? "active" : ""}" data-sim-party="1">🧑 Solo (1 Pemain)</button>
          <button class="sim-pill-btn ${simState.partySize === 4 ? "active" : ""}" data-sim-party="4">🤝 Party 4 Orang (Pool 2.00x)</button>
          <span class="muted small" style="margin-left:6px;">Poin/Lv:</span>
          <button class="sim-pill-btn ${simState.pointsPerLevel === 4 ? "active" : ""}" data-sim-pts="4">4 Poin (Sim Spec)</button>
          <button class="sim-pill-btn ${simState.pointsPerLevel === 3 ? "active" : ""}" data-sim-pts="3">3 Poin (Game Live)</button>
        </div>
        <div class="sim-toggle-group">
          <span class="muted small">Kelas:</span>
          <select id="simFilterClassSelect" class="input-select" style="width:auto;padding:4px 8px;font-size:0.74rem;">
            <option value="all" ${simState.filterClass === "all" ? "selected" : ""}>Semua 5 Kelas</option>
            <option value="tanker" ${simState.filterClass === "tanker" ? "selected" : ""}>🛡️ Tanker</option>
            <option value="warrior" ${simState.filterClass === "warrior" ? "selected" : ""}>⚔️ Warrior</option>
            <option value="archer" ${simState.filterClass === "archer" ? "selected" : ""}>🏹 Archer</option>
            <option value="wizard" ${simState.filterClass === "wizard" ? "selected" : ""}>🔮 Wizard</option>
            <option value="priest" ${simState.filterClass === "priest" ? "selected" : ""}>✨ Priest</option>
          </select>
        </div>
      </div>

      <div class="sim-party-banner">
        <div><strong>🎁 Party XP Pool Bonus:</strong> ${poolRows} • <span style="color:#f59e0b">Penalti Lv − Monster &gt; 5 → 25% XP</span></div>
        <div class="muted">${lvSampleXp}</div>
      </div>

      <div class="sim-class-grid">${cardsHtml}</div>
    `;

    body.querySelectorAll("[data-quick-lv]").forEach((btn) => {
      btn.addEventListener("click", () => applyQuickLevelTest(Number(btn.dataset.quickLv)));
    });
    body.querySelectorAll("[data-sim-party]").forEach((btn) => {
      btn.addEventListener("click", () => {
        simState.partySize = Number(btn.dataset.simParty);
        renderSimLevelModal();
      });
    });
    body.querySelectorAll("[data-sim-pts]").forEach((btn) => {
      btn.addEventListener("click", () => {
        simState.pointsPerLevel = Number(btn.dataset.simPts);
        renderSimLevelModal();
      });
    });
    const sel = $("simFilterClassSelect");
    if (sel) {
      sel.addEventListener("change", () => {
        simState.filterClass = sel.value;
        renderSimLevelModal();
      });
    }
  }

  function openModal(title, html, actions = []) {
    $("npcModalTitle").textContent = title;
    $("npcModalBody").innerHTML = html;
    const ab = $("npcModalActions");
    ab.innerHTML = "";
    for (const a of actions) {
      const btn = document.createElement("button");
      btn.className = `btn ${a.cls || "btn-secondary"} btn-sm`;
      btn.textContent = a.label;
      btn.addEventListener("click", () => {
        $("npcModal").classList.add("hidden");
        engine.setPaused(false);
        a.onClick && a.onClick();
      });
      ab.appendChild(btn);
    }
    $("npcModal").classList.remove("hidden");
    engine.setPaused(true);
  }

  function switchTab(name) {
    $("sideDrawer").classList.remove("hidden");
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("hidden", p.id !== `tab-${name}`));
    requestResize();
  }

  function syncViewWidget() {
    if (!engine) return;
    const eff = engine.getEffectiveView();
    const b25 = $("btnView25D");
    const bTop = $("btnViewTop");
    const bAuto = $("btnAutoCaveView");
    if (b25) b25.classList.toggle("active", eff === "2.5d");
    if (bTop) bTop.classList.toggle("active", eff === "top");
    if (bAuto) {
      bAuto.classList.toggle("active", engine.autoCaveTopView);
      setText("btnAutoCaveView", engine.autoCaveTopView ? "🔁 Auto Goa: ON" : "🔁 Auto Goa: OFF");
    }
  }

  function requestResize() {
    const stage = $("canvasStage");
    if (stage && engine) {
      engine.resizeViewport(stage.clientWidth, stage.clientHeight);
    }
  }

  // -------------------------------------------------------------------------
  // Init
  // -------------------------------------------------------------------------
  function init() {
    engine = new window.SoltiaRPGEngine($("gameCanvas"), {
      onHudUpdate: updateHud,
      onPerfUpdate: (fps, ms) => setText("hdrFpsBadge", `${fps} FPS • ${ms.toFixed(1)}ms`),
      onClassChanged: (cls) => {
        renderClassSwitcherAndSkills();
        renderBagAndGear();
        renderDungeonScalingBox();
        if (!$("statusModal").classList.contains("hidden")) renderCharacterHub();
        updateHud();
        showToast(`Class aktif: ${cls.icon} ${cls.name}`, "info");
        addLog(`Beralih ke class ${cls.name} (${cls.weaponLabel}).`);
        saveGame(true);
      },
      onOpenCharacterStatus: toggleCharacterStatusModal,
      onOpenCharacterPanel: (tabName) => openCharacterHub(tabName),
      onOpenDungeonPicker: () => openDungeonModal(),
      onEscapePressed: () => {
        if ($("dungeonModal") && !$("dungeonModal").classList.contains("hidden")) {
          $("dungeonModal").classList.add("hidden");
          const classOpen = $("classSelectOverlay") && !$("classSelectOverlay").classList.contains("hidden");
          engine.setPaused(Boolean(classOpen));
        } else if (!$("simLevelModal").classList.contains("hidden")) {
          $("simLevelModal").classList.add("hidden");
          engine.setPaused(false);
        } else if (!$("statusModal").classList.contains("hidden")) {
          $("statusModal").classList.add("hidden");
          engine.setPaused(false);
        } else if (!$("npcModal").classList.contains("hidden")) {
          $("npcModal").classList.add("hidden");
          engine.setPaused(false);
        } else if (!$("classSelectOverlay").classList.contains("hidden")) {
          $("classSelectOverlay").classList.add("hidden");
          engine.setPaused(false);
        }
      },
      onPartyToggled: (on) => {
        renderDungeonScalingBox();
        updateHud();
        showToast(on ? "Party AI Pendamping Aktif!" : "Mode Solo Aktif", "info");
      },
      onViewChanged: (eff) => {
        syncViewWidget();
        showToast(
          eff === "top"
            ? "Sudut pandang: 🦅 Top View"
            : "Sudut pandang: 📐 2.5D",
          "info"
        );
      },
      onMapChanged: (m) => {
        renderDungeonScalingBox();
        showToast(`Memasuki ${m.name}`, "info");
        addLog(`Pindah ke ${m.name}.`);
        updateHud();
      },
      onInteractNpc: (npc) => {
        if (npc.action === "heal") {
          engine.healFull();
          openModal(`${npc.icon} ${npc.name}`, `<p>HP & MP kamu serta seluruh party telah dipulihkan penuh!</p>`, [{ label: "Terima Kasih", cls: "btn-primary" }]);
        } else if (npc.action === "skillshop") {
          openSkillBookShopModal(engine.player.classId);
        } else if (npc.action === "forge") {
          openModal(`${npc.icon} ${npc.name}`, `<p>Gunakan Batu Tempa & Segel Penjaga untuk meningkatkan kekuatan senjatamu.</p>`, [
            { label: "Buka Panel Tempa", cls: "btn-gold", onClick: () => switchTab("forge") },
            { label: "Tutup" }
          ]);
        } else {
          const q = QUESTS[appState.questIndex];
          const btns = [{ label: "Siap!", cls: "btn-primary" }];
          if (q && appState.questKills >= q.targetCount) btns.unshift({ label: "Klaim Hadiah", cls: "btn-gold", onClick: claimCurrentQuest });
          openModal(`${npc.icon} ${npc.name}`, q ? `<p>${q.desc}</p><p style="margin-top:8px;">Progres: <strong>${appState.questKills}/${q.targetCount}</strong></p>` : `<p>Terima kasih telah menyelamatkan Soltia!</p>`, btns);
        }
      },
      onOpenChest: (ch) => {
        engine.player.gold += ch.gold || 0;
        appState.materials.matWind += ch.matWind || 0;
        appState.materials.matStone += ch.matStone || 0;
        appState.materials.matSeal += ch.matSeal || 0;
        appState.materials.matEssence += ch.matEssence || 0;
        appState.consumables.hpPotion += ch.potions || 0;
        if (ch.gearTpl) appState.localGear.push(makeLocalGear(ch.gearTpl));
        if (ch.bookDrop && SKILL_BOOKS[ch.bookDrop]) {
          appState.skillBooks[ch.bookDrop] = (appState.skillBooks[ch.bookDrop] || 0) + 1;
          const b = SKILL_BOOKS[ch.bookDrop];
          showToast(`📜 Dapat ${b.name}! Pelajari di Tas / Skillbar!`, "info");
          addLog(`Menemukan ${b.name} di dalam peti!`);
        } else {
          showToast(`Peti dibuka! +${ch.gold}G`, "info");
        }
        renderBagAndGear();
        renderForgeTab();
        renderClassSwitcherAndSkills();
        updateHud();
        saveGame(true);
      },
      onEnemyKilled: (e) => {
        const q = QUESTS[appState.questIndex];
        if (q && !appState.questCompletedAll) {
          const match = q.targetKind === e.kind || (q.targetKind === "crusader_any" && (e.kind === "crusader_scout" || e.kind === "crusader_knight"));
          if (match) {
            appState.questKills += 1;
            renderQuestAndGuardians();
          }
        }
        if (e.isBoss) {
          const isZeph = e.kind === "boss_zephyros";
          appState.bossVouchers.push({
            nonce: Date.now(),
            itemType: 0,
            rarity: isZeph || (e.tier || 1) >= 5 ? 3 : 2,
            element: 1,
            baseAtk: isZeph ? 34 : 10 + (e.tier || 1) * 7,
            baseDef: isZeph ? 8 : 2 + (e.tier || 1) * 2,
            itemName: isZeph ? "Pedang Badai Zephyros" : `Relik Boss ${e.name}`,
            matWind: 3,
            matStone: 3,
            matSeal: 1,
            matEssence: 3,
            rewardShido: isZeph ? 0.25 : Number((0.05 * (e.tier || 1)).toFixed(2))
          });
          showToast(`👑 ${e.name.toUpperCase()} DIKALAHKAN! Cek Panel Shido & Drop Boss!`, "info");
          renderShidoTab();
          saveGame(true);
        }
      },
      onPickupDrops: (items) => {
        items.forEach((k) => {
          if (typeof k === "string" && k.startsWith("book:")) {
            const bid = k.slice(5);
            if (SKILL_BOOKS && SKILL_BOOKS[bid]) {
              appState.skillBooks[bid] = (appState.skillBooks[bid] || 0) + 1;
              showToast(`📜 Dapat ${SKILL_BOOKS[bid].name}! Pelajari di Tas / Skillbar!`, "info");
              addLog(`Mendapatkan drop ${SKILL_BOOKS[bid].name}!`);
            }
          } else if (typeof k === "string" && k.startsWith("gear:")) {
            const tplKey = k.slice(5);
            const made = makeLocalGear(tplKey);
            if (made) {
              appState.localGear.push(made);
              showToast(`⚔️ Dapat Equipment: ${made.itemName}!`, "info");
              addLog(`Mendapatkan equipment drop ${made.itemName}!`);
            }
          } else if (k === "hpPotion") appState.consumables.hpPotion += 1;
          else if (appState.materials[k] !== undefined) appState.materials[k] += 1;
        });
        renderBagAndGear();
        renderForgeTab();
        renderClassSwitcherAndSkills();
        updateHud();
        saveGame(true);
      },
      onUsePotion: usePotion,
      onPlayerRespawn: () => showToast("Pulih di Desa Rania!", "warn")
    });

    loadGame();
    syncEngineEquipment(false);

    // ResizeObserver for crisp 1:1 DPR high-res scaling anytime window/drawer resizes!
    if (window.ResizeObserver) {
      new ResizeObserver(() => requestResize()).observe($("canvasStage"));
    }
    window.addEventListener("resize", requestResize);

    // Wire Header & Drawer Buttons
    $("btnToggleDrawer").addEventListener("click", () => {
      $("sideDrawer").classList.toggle("hidden");
      requestResize();
    });
    $("btnCloseDrawer").addEventListener("click", () => {
      $("sideDrawer").classList.add("hidden");
      requestResize();
    });
    $("btnToggleParty").addEventListener("click", () => engine.toggleParty());
    $("btnQuickArena").addEventListener("click", () => {
      $("classSelectOverlay").classList.add("hidden");
      engine.setPaused(false);
      engine.loadMap("wave_arena", 16, 17.2);
    });
    $("btnOpenClassModal").addEventListener("click", () => {
      renderClassOverlayCards();
      $("classSelectOverlay").classList.remove("hidden");
      engine.setPaused(true);
    });
    $("btnOpenStatusModal").addEventListener("click", () => openCharacterHub("status"));
    $("btnOpenEquipModal").addEventListener("click", () => openCharacterHub("equip"));
    $("btnOpenInventoryModal").addEventListener("click", () => openCharacterHub("inventory"));
    if ($("btnDrawerOpenEquipHub")) $("btnDrawerOpenEquipHub").addEventListener("click", () => openCharacterHub("equip"));
    if ($("btnDrawerOpenInvHub")) $("btnDrawerOpenInvHub").addEventListener("click", () => openCharacterHub("inventory"));
    document.querySelectorAll(".hub-tab").forEach((b) => {
      b.addEventListener("click", () => {
        currentHubTab = b.dataset.hubTab;
        renderCharacterHub();
      });
    });
    $("btnCloseStatusModal").addEventListener("click", () => {
      $("statusModal").classList.add("hidden");
      engine.setPaused(false);
    });
    $("btnCloseClassOverlay").addEventListener("click", () => {
      $("classSelectOverlay").classList.add("hidden");
      engine.setPaused(false);
    });
    $("btnStartVillage").addEventListener("click", () => {
      $("classSelectOverlay").classList.add("hidden");
      engine.setPaused(false);
      engine.loadMap("rania_village", 16, 12);
    });
    $("btnStartCave").addEventListener("click", () => {
      $("classSelectOverlay").classList.add("hidden");
      engine.setPaused(false);
      engine.loadMap("crystal_cave", 28, 10);
    });
    $("btnStartArena").addEventListener("click", () => {
      $("classSelectOverlay").classList.add("hidden");
      engine.setPaused(false);
      engine.loadMap("wave_arena", 16, 17.2);
    });
    $("btnView25D").addEventListener("click", () => engine.setViewMode("2.5d", true));
    $("btnViewTop").addEventListener("click", () => engine.setViewMode("top", true));
    $("btnAutoCaveView").addEventListener("click", () => engine.toggleAutoCaveTopView());
    $("btnSaveGame").addEventListener("click", () => saveGame(false));
    $("btnSoundToggle").addEventListener("click", () => {
      $("btnSoundToggle").textContent = window.SoltiaSound.toggle() ? "🔊" : "🔇";
    });
    $("btnWalletHeader").addEventListener("click", () => switchTab("shido"));
    if ($("btnOpenSimModal")) $("btnOpenSimModal").addEventListener("click", openSimLevelModal);
    if ($("btnDrawerOpenSimModal")) $("btnDrawerOpenSimModal").addEventListener("click", openSimLevelModal);
    if ($("btnOpenDungeonListDrawer")) {
      $("btnOpenDungeonListDrawer").addEventListener("click", () => {
        $("sideDrawer").classList.add("hidden");
        requestResize();
        openDungeonModal();
      });
    }
    if ($("btnCloseDungeonModal")) {
      $("btnCloseDungeonModal").addEventListener("click", () => {
        $("dungeonModal").classList.add("hidden");
        const classOpen = $("classSelectOverlay") && !$("classSelectOverlay").classList.contains("hidden");
        engine.setPaused(Boolean(classOpen));
      });
    }
    if ($("btnCloseSimModal")) {
      $("btnCloseSimModal").addEventListener("click", () => {
        $("simLevelModal").classList.add("hidden");
        engine.setPaused(false);
      });
    }
    document.querySelectorAll("[data-dev-quick-lv]").forEach((b) => {
      b.addEventListener("click", () => applyQuickLevelTest(Number(b.dataset.devQuickLv)));
    });

    // Bottom Dock Buttons
    $("btnUseHpPotion").addEventListener("click", () => usePotion("hp"));
    $("btnUseMpPotion").addEventListener("click", () => usePotion("mp"));
    $("btnUseElixir").addEventListener("click", () => usePotion("elixir"));
    $("btnTouchDash").addEventListener("click", () => engine.triggerDash());
    $("btnTouchAttack").addEventListener("click", () => engine.triggerAttack());

    // Tabs & Zone teleports
    document.querySelectorAll(".tab-btn").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
    document.querySelectorAll(".zone-btn").forEach((b) => {
      b.addEventListener("click", () => {
        const sp = { rania_village: [16, 12], crystal_cave: [28, 10], wave_arena: [16, 17.2], wind_forest: [2.2, 10], soltia_ruins: [2.2, 10], guardian_sanctum: [16, 17.2] }[b.dataset.zone] || [16, 12];
        engine.loadMap(b.dataset.zone, sp[0], sp[1]);
      });
    });

    // Forge & Shido
    $("refineTargetSelect").addEventListener("change", renderRefinePreview);
    $("btnRefineGear").addEventListener("click", handleRefineGear);
    $("btnSynthesizeNft").addEventListener("click", handleSynthesizeNft);
    $("btnCloseNpcModal").addEventListener("click", () => {
      $("npcModal").classList.add("hidden");
      engine.setPaused(false);
    });

    const w3 = window.ShidoSoltiaWeb3;
    w3.onStateChanged = () => refreshWeb3State();
    $("shidoExecMode").addEventListener("change", (e) => { w3.setExecMode(e.target.value); refreshWeb3State(); });
    $("shidoNetworkSelect").addEventListener("change", (e) => { w3.setNetwork(e.target.value); refreshWeb3State(); });
    $("btnSaveContract").addEventListener("click", () => { w3.setContractAddress($("shidoContractAddr").value); refreshWeb3State(); });
    $("btnConnectShido").addEventListener("click", async () => { try { await w3.connectWallet(); w3.setExecMode("onchain"); await refreshWeb3State(); } catch (err) { showToast(err.message, "err"); } });
    $("btnSwitchShido").addEventListener("click", async () => { try { await w3.switchToShido(); await refreshWeb3State(); } catch (err) { showToast(err.message, "err"); } });
    $("btnClaimStarterNft").addEventListener("click", async () => { try { await w3.claimStarterKit(); showToast("Starter NFT diklaim!", "info"); await refreshWeb3State(); } catch (err) { showToast(err.message, "err"); } });
    $("btnRefreshMarket").addEventListener("click", refreshWeb3State);
    $("btnListGearMarket").addEventListener("click", listSelectedNft);

    // Smooth cooldown text updater driven gently at 10Hz only for active cooldowns
    setInterval(() => updateHud(), 100);

    renderClassSwitcherAndSkills();
    renderClassOverlayCards();
    renderQuestAndGuardians();
    renderBagAndGear();
    renderForgeTab();
    renderShidoTab();
    requestResize();
    updateHud();
    refreshWeb3State();

    // Start live game paused behind class picker so canvas already renders crisp HD Desa Rania!
    engine.setPaused(true);
    engine.start();
    addLog("Selamat datang! Pilih 1 dari 5 Class (Tanker, Archer, Warrior, Wizard, Priest).");
  }

  window.addEventListener("DOMContentLoaded", init);
})();
