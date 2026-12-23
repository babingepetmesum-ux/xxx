(function () {
  const {
    TILE_SIZE,
    MAP_W,
    MAP_H,
    HERO_CLASSES,
    CLASS_ORDER,
    GUARDIANS,
    ENEMY_TYPES,
    SKILL_BOOKS,
    buildMaps
  } = window.SoltiaWorld;
  const {
    buildMonsterStats,
    getDungeonById
  } = window.SoltiaDungeons || {};

  const {
    MAX_LEVEL,
    POINTS_PER_LEVEL,
    STAT_KEYS,
    allocatePresetStats,
    baseMonsterXp,
    computeHeroAttributes,
    computeHitChance,
    computeMitigatedDamage,
    computePartyXp,
    getDungeonScaling,
    getNextXp,
    getXpRequired,
    normalizeAllocStats
  } = window.SoltiaBalance;

  const WORLD_W = MAP_W * TILE_SIZE;
  const WORLD_H = MAP_H * TILE_SIZE;
  const MAX_PARTICLES = 240;

  class SoltiaRPGEngine {
    constructor(canvas, callbacks) {
      this.canvas = canvas;
      this.cb = callbacks || {};
      this.renderer = new window.SoltiaHDRenderer(canvas);

      this.maps = buildMaps();
      this.currentMapId = "rania_village";
      this.time = 0;
      this.lastFrame = 0;
      this.rafId = null;
      this.paused = false;

      // Smooth camera & juice
      this.camX = 0;
      this.camY = 0;
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      this.hitstopTimer = 0;

      // FPS Telemetry
      this.fps = 60;
      this.frameMs = 16.6;
      this._fpsFrames = 0;
      this._fpsAccum = 0;

      // View & Camera Modes
      this.viewMode = "2.5d"; // '2.5d' | 'top' (user selectable!)
      this.autoCaveTopView = true; // Auto-switch to Top View inside caves/dungeons!

      // Zero-delay input state + 150ms Input Buffering
      this.keys = {};
      this.touchMove = { x: 0, y: 0 };
      this.mouseDown = false;
      this.mouseActive = false;
      this.lastMouseMoveAt = 0;
      this.mouseScreenX = 0;
      this.mouseScreenY = 0;
      this.mouseWorldX = 0;
      this.mouseWorldY = 0;
      this.inputBuffer = { action: null, timer: 0 };

      // Core Player Entity
      this.player = {
        classId: "tanker",
        x: 16 * TILE_SIZE,
        y: 12 * TILE_SIZE,
        vx: 0,
        vy: 0,
        dirX: 1,
        dirY: 0,
        radius: 15,
        hp: 240,
        maxHp: 240,
        mp: 75,
        maxMp: 75,
        shieldHp: 0,
        level: 1,
        xp: 0,
        nextXp: getNextXp(1),
        statPoints: 0,
        allocStats: { str: 0, dex: 0, int: 0, con: 0 },
        baseAtk: 16,
        baseDef: 16,
        gold: 120,
        activeGuardian: 1,
        invulnTimer: 0,
        dashTimer: 0,
        dashCd: 0,
        dashDirX: 1,
        dashDirY: 0,
        attackTimer: 0,
        attackCd: 0,
        comboStep: 0,
        comboResetTimer: 0,
        aegisTimer: 0,
        blockTimer: 0,
        warCryTimer: 0,
        whirlwindTimer: 0,
        whirlwindTick: 0,
        jumpTimer: 0,
        jumpZ: 0,
        skillCds: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
        shieldBashArmed: false,
        shieldBashBlockTimer: 0,
        isCasting: false,
        castTimer: 0,
        castDuration: 0,
        castKind: null,
        castAngle: 0,
        castRange: 720,
        castMpCost: 0,
        castCooldown: 0,
        castSkillSlot: 0,
        isMovementLocked: false,
        stunTimer: 0,
        slowTimer: 0,
        inCombatTimer: 0,
        mpRegenAccum: 0,
        unlockedSkill5: { tanker: false, archer: false, warrior: false, wizard: false, priest: false },
        animWalk: 0
      };

      this.equipped = { weapon: null, armor: null, relic: null };

      // Optional AI Party Companions & Dungeon Scaling (1-4 Players)
      this.partyEnabled = true;
      this.allies = [];
      this.partySizeOverride = null; // null = auto (Solo 1P or Party count up to 4)
      this.activeDungeonScaling = getDungeonScaling(1);

      // Pre-allocated Zero-GC Object Pools (60 FPS locked under heavy combat)
      this.particlePool = Array.from({ length: MAX_PARTICLES }, () => ({
        x: 0, y: 0, vx: 0, vy: 0, color: "#fff", size: 3, life: 0, maxLife: 1, spark: false
      }));
      this.activeParticleCount = 0;
      this.ripplePool = Array.from({ length: 36 }, () => ({
        x: 0, y: 0, maxRadius: 80, color: "#38bdf8", lineWidth: 4, life: 0, maxLife: 0.4
      }));
      this.activeRippleCount = 0;

      // World Entities
      this.enemies = [];
      this.projectiles = [];
      this.zones = [];
      this.drops = [];
      this.floatingTexts = [];
      this.slashArcs = [];
      this.lightnings = [];
      this.afterimages = [];

      this.nearbyInteract = null;
      this.portalCooldown = 0;
      this.waveNumber = 0;
      this.waveClearTimer = 0;

      this._bindInput();
      this.setClass("tanker", true);
      this.loadMap("rania_village", 16, 12, true);
      this._snapCamera();
    }

    _bindInput() {
      window.addEventListener("keydown", (e) => {
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const k = e.key.toLowerCase();

        // Character Hub Panel hotkeys work even when modal pauses combat!
        if (k === "c") { this.cb.onOpenCharacterPanel && this.cb.onOpenCharacterPanel("status"); return; }
        if (k === "u") { this.cb.onOpenCharacterPanel && this.cb.onOpenCharacterPanel("equip"); return; }
        if (k === "i") { this.cb.onOpenCharacterPanel && this.cb.onOpenCharacterPanel("inventory"); return; }
        if (k === "escape") { this.cb.onEscapePressed && this.cb.onEscapePressed(); return; }

        if (this.paused) return;

        window.SoltiaSound.unlock();
        if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "f1", "f2", "f3", "f4", "f5"].includes(k)) {
          e.preventDefault();
        }
        this.keys[k] = true;

        if (k === " " || k === "j") this._queueOrRun("attack");
        else if (k === "shift" || k === "k") this.triggerDash(); // Dash cancels attack recovery immediately!
        else if (k === "e" || k === "enter") this.triggerInteract();
        else if (k === "1") this._queueOrRun("skill1");
        else if (k === "2") this._queueOrRun("skill2");
        else if (k === "3") this._queueOrRun("skill3");
        else if (k === "4") this._queueOrRun("skill4");
        else if (k === "5") this._queueOrRun("skill5");
        else if (k === "q") this.cb.onUsePotion && this.cb.onUsePotion("hp");
        else if (k === "r") this.cb.onUsePotion && this.cb.onUsePotion("mp");
        else if (k === "p") this.toggleParty();
        else if (k === "v") this.toggleViewMode();
        else if (k === "f1") this.setClass("tanker");
        else if (k === "f2") this.setClass("archer");
        else if (k === "f3") this.setClass("warrior");
        else if (k === "f4") this.setClass("wizard");
        else if (k === "f5") this.setClass("priest");
      });

      window.addEventListener("keyup", (e) => {
        this.keys[e.key.toLowerCase()] = false;
      });

      window.addEventListener("blur", () => {
        this.keys = {};
        this.mouseDown = false;
      });

      // Crisp mouse aiming + LMB attack + RMB dodge
      const updateMouse = (e) => {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        this.mouseScreenX = ((e.clientX - rect.left) / rect.width) * this.renderer.viewW;
        this.mouseScreenY = ((e.clientY - rect.top) / rect.height) * this.renderer.viewH;
        const zoom = this.getEffectiveView() === "top" ? 1.12 : 1.0;
        const hw = this.renderer.viewW / 2;
        const hh = this.renderer.viewH / 2;
        this.mouseWorldX = (this.mouseScreenX - hw) / zoom + hw + this.camX;
        this.mouseWorldY = (this.mouseScreenY - hh) / zoom + hh + this.camY;
        this.mouseActive = true;
        this.lastMouseMoveAt = this.time;
      };

      this.canvas.addEventListener("pointermove", updateMouse);
      this.canvas.addEventListener("pointerleave", () => {
        this.mouseActive = false;
      });
      this.canvas.addEventListener("pointerdown", (e) => {
        if (this.paused) return;
        window.SoltiaSound.unlock();
        updateMouse(e);
        if (e.button === 2) {
          this.triggerDash();
        } else {
          this.mouseDown = true;
          this._aimAtMouse();
          this._queueOrRun("attack");
        }
      });
      window.addEventListener("pointerup", () => {
        this.mouseDown = false;
      });
      this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    }

    _aimAtMouse() {
      if (!this.mouseActive) return;
      const dx = this.mouseWorldX - this.player.x;
      const dy = this.mouseWorldY - this.player.y;
      const d = Math.hypot(dx, dy);
      if (d > 6) {
        this.player.dirX = dx / d;
        this.player.dirY = dy / d;
      }
    }

    _queueOrRun(action) {
      if (action === "attack") {
        if (!this.triggerAttack()) {
          this.inputBuffer.action = "attack";
          this.inputBuffer.timer = 0.15;
        }
      } else if (action.startsWith("skill")) {
        const slot = Number(action.slice(5));
        if (!this.triggerSkill(slot)) {
          this.inputBuffer.action = action;
          this.inputBuffer.timer = 0.15;
        }
      }
    }

    // -----------------------------------------------------------------------
    // 2 Camera Views & Tanker Visual Toggle
    // -----------------------------------------------------------------------
    getEffectiveView() {
      const map = this.maps[this.currentMapId];
      if (this.autoCaveTopView && map && map.isCave) {
        return "top";
      }
      return this.viewMode;
    }

    setViewMode(mode, manual = true) {
      const next = mode === "top" ? "top" : "2.5d";
      // If user explicitly switches view while inside a cave with autoCaveTopView on, disable auto override so their choice always wins!
      if (manual && this.maps[this.currentMapId]?.isCave && this.autoCaveTopView) {
        this.autoCaveTopView = false;
      }
      this.viewMode = next;
      this._spawnText(
        this.player.x,
        this.player.y - 34,
        next === "top" ? "🦅 Top View" : "📐 View 2.5D",
        "#38bdf8"
      );
      this.cb.onViewChanged && this.cb.onViewChanged(this.getEffectiveView(), this.autoCaveTopView);
    }

    toggleViewMode() {
      const cur = this.getEffectiveView();
      this.setViewMode(cur === "top" ? "2.5d" : "top", true);
    }

    toggleAutoCaveTopView() {
      this.autoCaveTopView = !this.autoCaveTopView;
      this.cb.onViewChanged && this.cb.onViewChanged(this.getEffectiveView(), this.autoCaveTopView);
    }

    // -----------------------------------------------------------------------
    // 5 Classes & AI Party Companions
    // -----------------------------------------------------------------------
    setClass(classId, silent = false) {
      const cls = HERO_CLASSES[classId] || HERO_CLASSES.tanker;
      const p = this.player;
      p.classId = cls.id;
      p.whirlwindTimer = 0;
      p.aegisTimer = 0;
      p.blockTimer = 0;
      p.dashTimer = 0;
      p.jumpTimer = 0;
      p.jumpZ = 0;
      p.attackTimer = 0;
      p.attackCd = 0;
      p.dashCd = 0;
      p.comboStep = 0;
      p.comboResetTimer = 0;
      p.isCasting = false;
      p.castTimer = 0;
      p.castDuration = 0;
      p.castKind = null;
      p.castMpCost = 0;
      p.castCooldown = 0;
      p.castSkillSlot = 0;
      p.isMovementLocked = false;
      p.stunTimer = 0;
      p.inCombatTimer = 0;
      p.mpRegenAccum = 0;
      p.shieldBashArmed = false;
      p.shieldBashBlockTimer = 0;
      p.skillCds = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      this._recalcStats();
      p.hp = p.maxHp;
      p.mp = p.maxMp;

      this._rebuildAllies();
      this._burstParticles(p.x, p.y, cls.color, 20, 140);
      this._spawnText(p.x, p.y - 36, `${cls.icon} ${cls.name}!`, cls.color, true);

      if (!silent) {
        window.SoltiaSound.playSwitchClass();
        this.cb.onClassChanged && this.cb.onClassChanged(cls);
        this.cb.onHudUpdate && this.cb.onHudUpdate();
      }
    }

    toggleParty() {
      this.partyEnabled = !this.partyEnabled;
      this._rebuildAllies();
      this._spawnText(
        this.player.x,
        this.player.y - 34,
        this.partyEnabled ? "Party AI Aktif!" : "Mode Solo",
        this.partyEnabled ? "#38bdf8" : "#94a3b8"
      );
      this.cb.onPartyToggled && this.cb.onPartyToggled(this.partyEnabled);
    }

    _rebuildAllies() {
      this.allies = [];
      if (!this.partyEnabled) return;
      const cls = HERO_CLASSES[this.player.classId] || HERO_CLASSES.tanker;
      const allyIds = cls.allies || ["tanker", "priest"];
      allyIds.forEach((aid, idx) => {
        const ac = HERO_CLASSES[aid];
        const lv = Math.max(1, this.player.level);
        const maxHp = Math.round((ac.baseHp + (lv - 1) * ac.hpPerLv) * 0.9);
        this.allies.push({
          id: `ally-${aid}`,
          classId: aid,
          x: this.player.x + (idx === 0 ? -52 : 52),
          y: this.player.y + 24,
          dirX: 1,
          dirY: 0,
          radius: 14,
          hp: maxHp,
          maxHp,
          shieldHp: 0,
          attackCd: 0.4,
          skillCd: 2.5 + idx * 1.2,
          attackTimer: 0,
          aegisTimer: 0,
          blockTimer: 0,
          warCryTimer: 0,
          whirlwindTimer: 0,
          animWalk: 0
        });
      });
    }

    getEffectivePartySize() {
      const autoCount = this.partyEnabled ? 1 + (this.allies ? this.allies.length : 2) : 1;
      return Math.max(1, Math.min(4, this.partySizeOverride || autoCount));
    }

    setDungeonPartySize(sizeOrNull) {
      this.partySizeOverride = sizeOrNull === null ? null : Math.max(1, Math.min(4, Number(sizeOrNull) || 1));
      this.activeDungeonScaling = getDungeonScaling(this.getEffectivePartySize());
      // Re-instantiate active dungeon/cave enemies cleanly if already inside a dungeon/arena
      const m = this.maps[this.currentMapId];
      if (m && (m.isCave || m.isWaveArena || m.id === "soltia_ruins" || m.id === "guardian_sanctum")) {
        const px = this.player.x / TILE_SIZE;
        const py = this.player.y / TILE_SIZE;
        this.loadMap(this.currentMapId, px, py, true);
      }
      this.cb.onHudUpdate && this.cb.onHudUpdate();
    }

    getComputedStats(extraAlloc = null) {
      const p = this.player;
      const cls = HERO_CLASSES[p.classId] || HERO_CLASSES.warrior;
      const g = GUARDIANS.find((x) => x.id === p.activeGuardian) || GUARDIANS[0];
      const baseAlloc = normalizeAllocStats(p.allocStats);
      const extraNorm = extraAlloc ? normalizeAllocStats(extraAlloc) : null;
      const combined = extraNorm
        ? {
            str: baseAlloc.str + extraNorm.str,
            dex: baseAlloc.dex + extraNorm.dex,
            int: baseAlloc.int + extraNorm.int,
            con: baseAlloc.con + extraNorm.con
          }
        : baseAlloc;

      const calc = computeHeroAttributes({
        classId: p.classId,
        level: p.level,
        allocStats: combined,
        equipped: this.equipped,
        guardianId: p.activeGuardian,
        warCry: p.warCryTimer > 0,
        aegis: p.aegisTimer > 0
      });

      return { ...calc, cls, guardian: g };
    }

    allocateStat(statKey) {
      const p = this.player;
      const normKey = statKey === "mag" ? "int" : statKey;
      if (!STAT_KEYS.includes(normKey)) return false;
      if ((p.statPoints || 0) <= 0) return false;
      p.allocStats = normalizeAllocStats(p.allocStats);
      p.statPoints -= 1;
      p.allocStats[normKey] = (p.allocStats[normKey] || 0) + 1;
      this._recalcStats();
      window.SoltiaSound.playPickup();
      this.cb.onHudUpdate && this.cb.onHudUpdate();
      return true;
    }

    resetStats() {
      const p = this.player;
      const cur = normalizeAllocStats(p.allocStats);
      const spent = cur.str + cur.dex + cur.int + cur.con;
      p.allocStats = { str: 0, dex: 0, int: 0, con: 0 };
      p.statPoints = (p.statPoints || 0) + spent;
      this._recalcStats();
      this.cb.onHudUpdate && this.cb.onHudUpdate();
    }

    isSkillUnlocked(classId, slot) {
      if (slot < 5) return true;
      const u = this.player.unlockedSkill5 || {};
      return Boolean(u[classId]);
    }

    unlockSkill5(classId) {
      if (!this.player.unlockedSkill5) {
        this.player.unlockedSkill5 = { tanker: false, archer: false, warrior: false, wizard: false, priest: false };
      }
      if (this.player.unlockedSkill5[classId]) return false;
      this.player.unlockedSkill5[classId] = true;
      const cls = HERO_CLASSES[classId] || HERO_CLASSES.tanker;
      const sk5 = cls.skills && cls.skills[4];
      window.SoltiaSound.playLevelUp();
      this._spawnRipple(this.player.x, this.player.y, 140, cls.color || "#fbbf24", 4.5);
      this._burstParticles(this.player.x, this.player.y, "#fde047", 24, 160, true);
      this._spawnText(this.player.x, this.player.y - 40, `📖 ${sk5 ? sk5.name : "Jurus Ke-5"} Terbuka!`, "#fde047", true);
      this.cb.onClassChanged && this.cb.onClassChanged(HERO_CLASSES[this.player.classId] || cls);
      this.cb.onHudUpdate && this.cb.onHudUpdate();
      return true;
    }

    quickSetLevel(targetLevel) {
      const p = this.player;
      const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(targetLevel) || 1)));
      const totalPts = Math.max(0, (lv - 1) * POINTS_PER_LEVEL);
      p.level = lv;
      p.xp = 0;
      p.nextXp = getXpRequired(lv);
      p.allocStats = allocatePresetStats(p.classId, totalPts);
      p.statPoints = 0;
      this._recalcStats();
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      this._rebuildAllies();
      window.SoltiaSound.playLevelUp();
      this._spawnRipple(p.x, p.y, 130, "#fde047", 4.5);
      this._burstParticles(p.x, p.y, "#fde047", 24, 175, true);
      this._spawnText(p.x, p.y - 38, lv >= MAX_LEVEL ? `⚡ UJI CEPAT: MAX Lv.${MAX_LEVEL}!` : `⚡ UJI CEPAT: Lv.${lv}!`, "#fde047", true);
      this.cb.onHudUpdate && this.cb.onHudUpdate();
      return lv;
    }

    setEquipped(eq) {
      this.equipped = eq || { weapon: null, armor: null, relic: null };
      this._recalcStats();
    }

    _recalcStats() {
      const p = this.player;
      p.level = Math.max(1, Math.min(MAX_LEVEL, p.level));
      p.nextXp = getNextXp(p.level);
      const calc = this.getComputedStats();
      p.maxHp = calc.maxHp;
      p.maxMp = calc.maxMp;
      p.hp = Math.min(p.hp, p.maxHp);
      p.mp = Math.min(p.mp, p.maxMp);
    }

    // -----------------------------------------------------------------------
    // Viewport Resize & Main 60–144 FPS Loop
    // -----------------------------------------------------------------------
    resizeViewport(w, h) {
      this.renderer.resize(w, h);
      this._snapCamera();
    }

    start() {
      this.lastFrame = performance.now();
      const loop = (now) => {
        const rawDt = (now - this.lastFrame) / 1000;
        this.lastFrame = now;
        const dt = Math.min(0.05, Math.max(0.001, rawDt));

        // FPS & frame ms tracking (updated smoothly every 0.35s)
        this._fpsFrames += 1;
        this._fpsAccum += rawDt;
        if (this._fpsAccum >= 0.35) {
          this.fps = Math.round(this._fpsFrames / this._fpsAccum);
          this.frameMs = (this._fpsAccum / this._fpsFrames) * 1000;
          this._fpsFrames = 0;
          this._fpsAccum = 0;
          this.cb.onPerfUpdate && this.cb.onPerfUpdate(this.fps, this.frameMs);
        }

        if (!this.paused) {
          if (this.hitstopTimer > 0) {
            this.hitstopTimer -= dt;
          } else {
            this.update(dt);
          }
        }
        this.renderer.render(this);
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }

    setPaused(flag) {
      this.paused = !!flag;
      if (this.paused) {
        this.keys = {};
        this.mouseDown = false;
      }
    }

    // -----------------------------------------------------------------------
    // Maps & Wave Arena
    // -----------------------------------------------------------------------
    loadMap(mapId, spawnTileX, spawnTileY, silent = false) {
      const m = this.maps[mapId];
      if (!m) return;
      this.currentMapId = mapId;
      this.player.x = spawnTileX * TILE_SIZE;
      this.player.y = spawnTileY * TILE_SIZE;
      this.allies.forEach((a, i) => {
        a.x = this.player.x + (i === 0 ? -48 : 48);
        a.y = this.player.y + 20;
        a.hp = a.maxHp;
      });
      this.projectiles = [];
      this.zones = [];
      this.drops = [];
      this.slashArcs = [];
      this.lightnings = [];
      this.afterimages = [];
      this.activeParticleCount = 0;
      this.activeRippleCount = 0;
      this.enemies = [];
      this.portalCooldown = 0.6;
      this.waveNumber = 0;
      this.waveClearTimer = 0;
      this.dungeonWave = 1;
      this.dungeonBossSpawned = false;
      this.dungeonCleared = false;

      const isScaledZone = !!(m.isCave || m.isTieredDungeon || m.isWaveArena || mapId === "soltia_ruins" || mapId === "guardian_sanctum");
      const scaling = isScaledZone ? getDungeonScaling(this.getEffectivePartySize()) : getDungeonScaling(1);
      this.activeDungeonScaling = scaling;

      if (m.isWaveArena) {
        this.spawnNextWave();
      } else if (m.enemySpawns && m.enemySpawns.length > 0) {
        const baseCount = m.enemySpawns.length;
        const targetCount = m.isCave || m.isTieredDungeon || mapId === "soltia_ruins"
          ? Math.round(baseCount * scaling.spawnMult)
          : baseCount;
        for (let i = 0; i < targetCount; i++) {
          const sp = m.enemySpawns[i % baseCount];
          let sx = sp.x * TILE_SIZE;
          let sy = sp.y * TILE_SIZE;
          if (i >= baseCount) {
            const ang = (Math.PI * 2 * (i - baseCount)) / Math.max(1, targetCount - baseCount);
            const cx = sx + Math.cos(ang) * TILE_SIZE * 1.4;
            const cy = sy + Math.sin(ang) * TILE_SIZE * 1.4;
            if (!this.isBlocked(cx, cy, 18)) {
              sx = cx;
              sy = cy;
            }
          }
          this._spawnEnemy(sp.kind, sx, sy, scaling);
        }
        if (m.isTieredDungeon && m.dungeonTier) {
          const d = m.dungeonTier;
          this._spawnText(
            this.player.x,
            this.player.y - 44,
            `Tier ${d.tier}: ${d.name} (${scaling.label})`,
            d.themeVisual?.accent || d.themeVisual?.wallTop || "#38bdf8",
            true
          );
        } else if (m.isCave) {
          this._spawnText(
            this.player.x,
            this.player.y - 42,
            `${scaling.label} • HP ${scaling.hpMult.toFixed(2)}x`,
            "#38bdf8",
            true
          );
        }
      }

      this._snapCamera();
      if (!silent && this.cb.onMapChanged) this.cb.onMapChanged(m);
      this.cb.onViewChanged && this.cb.onViewChanged(this.getEffectiveView(), this.autoCaveTopView);
      if (mapId === "guardian_sanctum") window.SoltiaSound.playBossRoar();
    }

    spawnNextWave() {
      this.waveNumber += 1;
      this.waveClearTimer = 0;
      const w = this.waveNumber;
      const pool =
        w === 1 ? ["slime", "slime", "wind_wolf", "wind_wolf", "slime"]
        : w === 2 ? ["wind_wolf", "wind_wolf", "crusader_scout", "crusader_scout", "slime", "shadow_mage"]
        : w === 3 ? ["crusader_knight", "crusader_scout", "wind_wolf", "shadow_mage", "stone_golem", "crusader_scout"]
        : ["crusader_knight", "crusader_knight", "shadow_mage", "stone_golem", "wind_wolf", "crusader_scout", "boss_zephyros"];

      const scaling = this.activeDungeonScaling || getDungeonScaling(1);
      pool.forEach((kind, i) => {
        const ang = (Math.PI * 2 * i) / pool.length;
        const rx = WORLD_W / 2 + Math.cos(ang) * 410;
        const ry = WORLD_H / 2 + Math.sin(ang) * 260;
        this._spawnEnemy(kind, rx, ry, scaling);
      });
      this._spawnText(this.player.x, this.player.y - 42, `GELOMBANG ${w}!`, "#fde047", true);
      window.SoltiaSound.playBossRoar();
    }

    _pickWalkableCavePoint(prefTx, prefTy) {
      const candidates = [[prefTx, prefTy]];
      for (let r = 1; r <= 6; r++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) === r || Math.abs(dy) === r) {
              candidates.push([prefTx + dx, prefTy + dy]);
            }
          }
        }
      }
      for (const [tx, ty] of candidates) {
        const wx = tx * TILE_SIZE;
        const wy = ty * TILE_SIZE;
        if (!this.isBlocked(wx, wy, 20)) return { x: wx, y: wy };
      }
      return { x: 15 * TILE_SIZE, y: 10 * TILE_SIZE };
    }

    spawnNextDungeonWave() {
      const m = this.maps[this.currentMapId];
      if (!m || !m.isTieredDungeon || !m.dungeonTier) return;
      const d = m.dungeonTier;
      const sc = this.activeDungeonScaling || getDungeonScaling(this.getEffectivePartySize());
      this.waveClearTimer = 0;

      if (this.dungeonCleared) {
        this.dungeonWave = 1;
        this.dungeonBossSpawned = false;
        this.dungeonCleared = false;
        const baseCount = m.enemySpawns.length;
        const targetCount = Math.round(baseCount * sc.spawnMult);
        for (let i = 0; i < targetCount; i++) {
          const sp = m.enemySpawns[i % baseCount];
          const pt = this._pickWalkableCavePoint(Math.round(sp.x), Math.round(sp.y));
          this._spawnEnemy(sp.kind, pt.x, pt.y, sc);
        }
        this._spawnText(this.player.x, this.player.y - 42, `GELOMBANG 1/3 — ${d.name}`, d.themeVisual?.accent || "#38bdf8", true);
        return;
      }

      if (this.dungeonWave === 1) {
        this.dungeonWave = 2;
        const total = Math.max(4, Math.round(d.monsters.length * 2 * sc.spawnMult));
        const spots = [[10, 6], [18, 6], [10, 14], [18, 14], [14, 10], [8, 10], [21, 9], [15, 5]];
        for (let i = 0; i < total; i++) {
          const mob = d.monsters[i % d.monsters.length];
          const sp = spots[i % spots.length];
          const pt = this._pickWalkableCavePoint(sp[0], sp[1]);
          this._spawnEnemy(mob.kind || mob.id, pt.x, pt.y, sc, { template: mob });
        }
        this._spawnText(this.player.x, this.player.y - 42, `⚔️ GELOMBANG 2/3 — Pasukan Goa!`, "#fbbf24", true);
        window.SoltiaSound.playBossRoar();
      } else if (this.dungeonWave === 2) {
        this.dungeonWave = 3;
        this.dungeonBossSpawned = true;
        const bossPt = this._pickWalkableCavePoint(13, 10);
        this._spawnEnemy(d.boss.kind || d.boss.id, bossPt.x, bossPt.y, sc, { template: d.boss });
        const escortSpots = [[10, 6], [10, 14]];
        escortSpots.forEach((sp, idx) => {
          const mob = d.monsters[idx % d.monsters.length];
          const pt = this._pickWalkableCavePoint(sp[0], sp[1]);
          this._spawnEnemy(mob.kind || mob.id, pt.x, pt.y, sc, { template: mob });
        });
        window.SoltiaSound.playBossRoar();
        this._spawnText(this.player.x, this.player.y - 46, `⚠️ BOSS FINAL: ${d.boss.name.toUpperCase()}!`, "#f87171", true);
      } else {
        this.dungeonCleared = true;
        this.waveClearTimer = -4.5;
        const bonusGold = d.tier * 65;
        this.player.gold += bonusGold;
        window.SoltiaSound.playLevelUp();
        this._burstParticles(this.player.x, this.player.y, "#fde047", 30, 170, true);
        this._spawnText(this.player.x, this.player.y - 46, `🏆 GOA TIER ${d.tier} SELESAI! +${bonusGold}G`, "#fde047", true);
      }
    }

    _spawnEnemy(kind, x, y, scaling = null, dungeonOpts = null) {
      const m = this.maps[this.currentMapId];
      let dungeonTpl = dungeonOpts?.template || null;
      if (!dungeonTpl && m && m.isTieredDungeon && m.dungeonTier) {
        if (m.dungeonTier.boss && (m.dungeonTier.boss.kind || m.dungeonTier.boss.id) === kind) {
          dungeonTpl = m.dungeonTier.boss;
        } else {
          dungeonTpl = (m.dungeonTier.monsters || []).find((x) => (x.kind || x.id) === kind) || null;
        }
      }

      const sc = scaling || this.activeDungeonScaling || getDungeonScaling(1);

      if (dungeonTpl && buildMonsterStats) {
        const st = buildMonsterStats(dungeonTpl, dungeonTpl.level, sc.partySize);
        const isSummon = Boolean(dungeonOpts?.isSummon);
        const kId = dungeonTpl.kind || dungeonTpl.id;
        this.enemies.push({
          uid: Math.random().toString(36).slice(2, 9),
          kind: kId,
          id: kId,
          name: dungeonTpl.name,
          tier: dungeonTpl.tier || (m.dungeonTier ? m.dungeonTier.tier : 1),
          archetype: st.archetype,
          shape: dungeonTpl.shape || "slime",
          roleLabel: st.roleLabel || dungeonTpl.roleLabel || "",
          color: dungeonTpl.color || "#38bdf8",
          accent: dungeonTpl.accent || "#e0f2fe",
          level: st.level,
          isBoss: st.isBoss,
          ranged: st.ranged,
          radius: st.radius,
          speed: st.speed,
          aggro: st.isBoss ? 520 : st.ranged ? 420 : 350,
          bossSkill: dungeonTpl.bossSkill || null,
          projColor: dungeonTpl.projColor || dungeonTpl.color || "#c084fc",
          onHitSlow: dungeonTpl.onHitSlow || 0,
          xp: isSummon ? Math.round(st.xp * 0.25) : st.xp,
          gold: isSummon ? Math.round(st.gold * 0.25) : st.gold,
          maxHp: st.hp,
          hp: st.hp,
          atk: st.atk,
          matk: st.matk,
          def: st.def,
          mdef: st.mdef,
          acc: st.acc,
          eva: st.eva,
          drops: dungeonTpl.drops || {},
          isSummon,
          x,
          y,
          homeX: x,
          homeY: y,
          vx: 0,
          vy: 0,
          attackCd: 0.5 + Math.random() * 0.4,
          windupTimer: 0,
          pendingSkill: null,
          hitFlash: 0,
          stunTimer: 0,
          frozenTimer: 0,
          slowTimer: 0,
          burnTimer: 0,
          burnTick: 0,
          tauntTimer: 0,
          phase2: false,
          dead: false,
          respawnTimer: 0
        });
        return;
      }

      const tpl = ENEMY_TYPES[kind];
      if (!tpl) return;
      const scaledMaxHp = Math.round(tpl.maxHp * sc.hpMult);
      const scaledAtk = Math.round(tpl.atk * sc.atkMult);
      const mdef = tpl.mdef !== undefined ? tpl.mdef : (tpl.ranged ? Math.round(tpl.def * 1.35) : Math.round(tpl.def * 0.7));
      const acc = tpl.acc !== undefined ? tpl.acc : Math.round(78 + (tpl.level || 1) * 2.5);
      const eva = tpl.eva !== undefined ? tpl.eva : Math.round(4 + (tpl.level || 1) * 1.8);
      const xpVal = baseMonsterXp(tpl.level || 1, Boolean(tpl.isBoss));
      this.enemies.push({
        uid: Math.random().toString(36).slice(2, 9),
        ...tpl,
        xp: xpVal,
        maxHp: scaledMaxHp,
        atk: scaledAtk,
        mdef,
        acc,
        eva,
        x,
        y,
        homeX: x,
        homeY: y,
        hp: scaledMaxHp,
        vx: 0,
        vy: 0,
        attackCd: 0.5 + Math.random() * 0.4,
        windupTimer: 0,
        pendingSkill: null,
        hitFlash: 0,
        stunTimer: 0,
        frozenTimer: 0,
        slowTimer: 0,
        burnTimer: 0,
        burnTick: 0,
        tauntTimer: 0,
        phase2: false,
        dead: false,
        respawnTimer: 0
      });
    }

    isBlocked(px, py, radius = 12) {
      const map = this.maps[this.currentMapId];
      const checks = [
        [px - radius, py - radius],
        [px + radius, py - radius],
        [px - radius, py + radius],
        [px + radius, py + radius]
      ];
      for (const [cx, cy] of checks) {
        const tx = Math.floor(cx / TILE_SIZE);
        const ty = Math.floor(cy / TILE_SIZE);
        if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true;
        const tile = map.grid[ty][tx];
        if (tile === "#" || tile === "H" || tile === "~" || tile === "+" || tile === "C" || tile === "T") return true;
      }
      return false;
    }

    moveEntity(ent, dx, dy) {
      const r = (ent.radius || 14) * 0.72;
      if (dx !== 0 && !this.isBlocked(ent.x + dx, ent.y, r)) ent.x += dx;
      if (dy !== 0 && !this.isBlocked(ent.x, ent.y + dy, r)) ent.y += dy;
      ent.x = Math.max(TILE_SIZE * 0.8, Math.min(WORLD_W - TILE_SIZE * 0.8, ent.x));
      ent.y = Math.max(TILE_SIZE * 0.8, Math.min(WORLD_H - TILE_SIZE * 0.8, ent.y));
    }

    _snapCamera() {
      const maxX = Math.max(0, WORLD_W - this.renderer.viewW);
      const maxY = Math.max(0, WORLD_H - this.renderer.viewH);
      this.camX = Math.max(0, Math.min(maxX, this.player.x - this.renderer.viewW / 2));
      this.camY = Math.max(0, Math.min(maxY, this.player.y - this.renderer.viewH / 2));
    }

    _addShake(amount) {
      this.shakeMag = Math.min(10, Math.max(this.shakeMag, amount));
    }

    // -----------------------------------------------------------------------
    // Combat Actions (All 5 Classes!)
    // -----------------------------------------------------------------------
    triggerAttack() {
      const p = this.player;
      if (p.attackCd > 0 || p.dashTimer > 0 || p.isCasting || p.stunTimer > 0) return false;

      if (this.mouseActive) this._aimAtMouse();
      const stats = this.getComputedStats();
      const cls = stats.cls;
      const ang = Math.atan2(p.dirY, p.dirX);
      p.inCombatTimer = Math.max(p.inCombatTimer || 0, 5.0);

      const isWarrior = cls.id === "warrior";
      if (isWarrior) {
        p.comboStep = p.comboResetTimer > 0 ? (p.comboStep + 1) % 3 : 0;
        p.comboResetTimer = 1.2;
      } else {
        p.comboStep = 0;
        p.comboResetTimer = 0;
      }
      p.attackTimer = 0.14;

      if (isWarrior) {
        const cdScale = stats.attackCd / 0.45;
        const stepBaseCd = p.comboStep === 1 ? 0.40 : p.comboStep === 2 ? 0.55 : 0.45;
        p.attackCd = Math.max(0.18, stepBaseCd * cdScale);
      } else {
        p.attackCd = stats.attackCd;
      }

      if (cls.id === "tanker" || cls.id === "warrior") {
        const isFinisher = isWarrior && p.comboStep === 2;
        const isSecond = isWarrior && p.comboStep === 1;
        const baseRange = stats.range || (isWarrior ? 65 : 60);
        const reach = isFinisher ? baseRange + 28 : baseRange;
        window.SoltiaSound.playSlash(p.comboStep, isFinisher);
        this.slashArcs.push({
          x: p.x,
          y: p.y,
          angle: ang,
          radius: reach,
          sweep: isFinisher ? 1.85 : isWarrior ? 1.3 : 1.05,
          life: isFinisher ? 0.24 : 0.16,
          maxLife: isFinisher ? 0.24 : 0.16,
          color: isFinisher ? "#ef4444" : cls.color,
          glowColor: isFinisher ? "#fbbf24" : null,
          heavy: isFinisher,
          finisher: isFinisher
        });
        if (isSecond) {
          this.moveEntity(p, Math.cos(ang) * 12, Math.sin(ang) * 12);
        } else if (isFinisher) {
          this.moveEntity(p, Math.cos(ang) * 8, Math.sin(ang) * 8);
        }
        const cone = isFinisher ? 1.65 : isWarrior ? 1.35 : 1.2;
        const mult = isWarrior
          ? (isFinisher ? 1.55 : isSecond ? 1.15 : 1.0)
          : (stats.basicDamageMultiplier || 1.0);
        for (const e of this.enemies) {
          if (e.dead) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d <= reach + e.radius) {
            let diff = Math.atan2(dy, dx) - ang;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            if (Math.abs(diff) <= cone || d < e.radius + 18) {
              this._damageEnemy(e, stats.atk * mult, stats.critChance, ang, isFinisher ? 190 : 105, isFinisher);
            }
          }
        }
        if (isFinisher) {
          this._addShake(4.5);
          this._burstParticles(p.x + Math.cos(ang) * 32, p.y + Math.sin(ang) * 32, "#fbbf24", 12, 175);
        }
      } else if (cls.id === "archer") {
        window.SoltiaSound.playArrow();
        const projSpeed = stats.projectileSpeed || 680;
        const projRange = stats.range || 360;
        this.projectiles.push({
          fromPlayer: true,
          kind: "arrow",
          dmgKind: "phys",
          x: p.x + Math.cos(ang) * 18,
          y: p.y + Math.sin(ang) * 18,
          vx: Math.cos(ang) * projSpeed,
          vy: Math.sin(ang) * projSpeed,
          radius: 7,
          damage: stats.atk * (stats.basicDamageMultiplier || 1.0),
          color: "#34d399",
          life: projRange / projSpeed + 0.15,
          maxDist: projRange,
          distTraveled: 0,
          pierce: false,
          hitIds: new Set()
        });
      } else if (cls.id === "wizard") {
        window.SoltiaSound.playArcane();
        const projSpeed = stats.projectileSpeed || 520;
        const projRange = stats.range || 280;
        const mult = stats.basicDamageMultiplier || 1.60;
        this.projectiles.push({
          fromPlayer: true,
          kind: "arcane_heavy",
          dmgKind: "mag",
          x: p.x + Math.cos(ang) * 20,
          y: p.y + Math.sin(ang) * 20,
          vx: Math.cos(ang) * projSpeed,
          vy: Math.sin(ang) * projSpeed,
          radius: 11,
          damage: stats.matk * mult,
          explodeRadius: 70,
          color: "#c084fc",
          life: projRange / projSpeed + 0.15,
          maxDist: projRange,
          distTraveled: 0,
          homing: true,
          hitIds: new Set()
        });
        this._burstParticles(p.x + Math.cos(ang) * 20, p.y + Math.sin(ang) * 20, "#e879f9", 10, 110);
      } else if (cls.id === "priest") {
        window.SoltiaSound.playSlash(0, false);
        const reach = stats.range || 52;
        this.slashArcs.push({
          x: p.x,
          y: p.y,
          angle: ang,
          radius: reach,
          sweep: 0.85,
          life: 0.16,
          maxLife: 0.16,
          color: "#fef08a",
          heavy: false
        });
        for (const e of this.enemies) {
          if (e.dead) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d <= reach + e.radius) {
            let diff = Math.atan2(dy, dx) - ang;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            if (Math.abs(diff) <= 1.05 || d < e.radius + 14) {
              this._damageEnemy(e, stats.atk * (stats.basicDamageMultiplier || 1.0), stats.critChance, ang, 78, false, "phys");
            }
          }
        }
      }
      return true;
    }

    triggerDash() {
      const p = this.player;
      const cls = HERO_CLASSES[p.classId] || HERO_CLASSES.tanker;
      if (p.dashCd > 0 || p.stunTimer > 0) return false;

      if (p.isCasting) {
        p.isCasting = false;
        p.castTimer = 0;
        p.castDuration = 0;
        p.castKind = null;
        p.isMovementLocked = false;
        this._spawnText(p.x, p.y - 38, "⚡ BATAL CAST!", "#fbbf24");
      }

      // Immediate cancel of attack recovery!
      p.attackTimer = 0;
      p.attackCd = Math.min(p.attackCd, 0.04);

      const moveDir = this._getMoveVector();
      let dx = moveDir.x;
      let dy = moveDir.y;
      if (Math.hypot(dx, dy) < 0.1) {
        dx = p.dirX;
        dy = p.dirY;
      }
      const len = Math.hypot(dx, dy) || 1;
      p.dashDirX = dx / len;
      p.dashDirY = dy / len;
      p.dashCd = cls.dodgeCd;
      p.invulnTimer = Math.max(p.invulnTimer, 0.28);

      if (cls.id === "wizard") {
        // Instant Arcane Blink teleport!
        window.SoltiaSound.playBlink();
        this._spawnRipple(p.x, p.y, 74, "#c084fc", 3.5);
        this._burstParticles(p.x, p.y, "#c084fc", 18, 145, true);
        const oldX = p.x;
        const oldY = p.y;
        const step = 12;
        for (let i = 0; i < 14; i++) {
          this.moveEntity(p, p.dashDirX * step, p.dashDirY * step);
        }
        this.afterimages.push({ x: (oldX + p.x) * 0.5, y: (oldY + p.y) * 0.5, vx: p.dashDirX, vy: p.dashDirY, life: 0.24, maxLife: 0.24, color: "#c084fc" });
        this._spawnRipple(p.x, p.y, 82, "#e9d5ff", 3.8);
        this._burstParticles(p.x, p.y, "#e9d5ff", 20, 145, true);
      } else {
        p.dashTimer = 0.17;
        this._spawnRipple(p.x, p.y, 68, cls.color, 3.0);
        this._burstParticles(p.x, p.y, cls.color, 10, 130, true);
        window.SoltiaSound.playDash();
      }
      return true;
    }

    triggerSkill(slot) {
      const p = this.player;
      if (p.isCasting || p.stunTimer > 0) return false;
      const stats = this.getComputedStats();
      const cls = stats.cls;
      const sk = cls.skills[slot - 1];
      if (!sk) return false;
      if (sk.requiresBook && !this.isSkillUnlocked(cls.id, slot)) {
        this._spawnText(p.x, p.y - 30, `🔒 Cari/Beli Kitab ${sk.name}!`, "#f59e0b");
        return false;
      }
      if ((p.skillCds[slot] || 0) > 0) return false;

      if (cls.id === "tanker" && slot === 1 && (p.shieldBashArmed || p.shieldBashBlockTimer > 0)) {
        this._spawnText(p.x, p.y - 28, p.shieldBashArmed ? "Sudah Siaga Tangkis!" : "Tangkis Sedang Aktif!", "#38bdf8");
        return false;
      }
      if (cls.id === "tanker" && slot === 5) {
        if (p.hp >= p.maxHp * 0.10) {
          this._spawnText(p.x, p.y - 28, "Last Stand aktif saat HP < 10%!", "#ef4444");
          return false;
        }
        return this._triggerLastStand("manual");
      }

      const mpCost = (cls.id === "wizard" && slot === 4)
        ? Math.ceil(p.maxMp * 0.5)
        : (typeof sk.mp === "number" ? sk.mp : 0);

      if (p.mp < mpCost) {
        this._spawnText(p.x, p.y - 26, (cls.id === "wizard" && slot === 4) ? "Butuh 50% Max MP!" : "MP Kurang!", "#38bdf8");
        return true;
      }

      if (this.mouseActive) this._aimAtMouse();
      const ang = Math.atan2(p.dirY, p.dirX);
      const tx = this.mouseActive ? this.mouseWorldX : p.x + Math.cos(ang) * 190;
      const ty = this.mouseActive ? this.mouseWorldY : p.y + Math.sin(ang) * 190;
      p.inCombatTimer = Math.max(p.inCombatTimer || 0, 5.0);

      if (!((cls.id === "archer" && slot === 2) || (cls.id === "tanker" && slot === 1))) {
        p.mp = Math.max(0, p.mp - mpCost);
        p.skillCds[slot] = sk.cd;
      }

      // ---------- TANKER ----------
      if (cls.id === "tanker") {
        if (slot === 1) {
          // Shield Bash (Counter-Block Stance: triggers 5s full block upon first incoming enemy hit!)
          p.mp = Math.max(0, p.mp - mpCost);
          p.shieldBashArmed = true;
          p.blockTimer = 0.35;
          window.SoltiaSound.playBlock();
          this._spawnRipple(p.x, p.y, 76, "#38bdf8", 3.5);
          this._burstParticles(p.x, p.y, "#38bdf8", 12, 110, true);
          this._spawnText(p.x, p.y - 32, "🛡️ Siaga Tangkis!", "#38bdf8", true);
        } else if (slot === 2) {
          // Aegis Guard (+50% DEF & +50% M.DEF for 5s + shield barrier)
          window.SoltiaSound.playBlock();
          p.aegisTimer = 5.0;
          p.shieldHp = Math.max(p.shieldHp, Math.round(p.maxHp * 0.28));
          this._spawnRipple(p.x, p.y, 92, "#fbbf24", 4);
          this._burstParticles(p.x, p.y, "#fbbf24", 18, 120, true);
          this._spawnText(p.x, p.y - 30, "✨ Aegis (+50% DEF/MDEF)!", "#fbbf24");
        } else if (slot === 3) {
          // Taunt Slam
          window.SoltiaSound.playShieldBash();
          this._addShake(6);
          this._spawnRipple(p.x, p.y, 190, "#60a5fa", 5);
          this.slashArcs.push({ x: p.x, y: p.y, angle: 0, radius: 170, fullCircle: true, life: 0.28, maxLife: 0.28, color: "#60a5fa", heavy: true });
          for (const e of this.enemies) {
            if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) <= 185) {
              this._damageEnemy(e, stats.atk * 1.4, stats.critChance, Math.atan2(e.y - p.y, e.x - p.x), 80, false);
              e.tauntTimer = 4.5;
              e.slowTimer = 3.0;
            }
          }
          this._spawnText(p.x, p.y - 30, "Taunt Slam!", "#60a5fa");
        } else if (slot === 4) {
          // Divine Bastion
          window.SoltiaSound.playHoly();
          this._addShake(7);
          const heal = Math.round(p.maxHp * 0.28);
          p.hp = Math.min(p.maxHp, p.hp + heal);
          p.shieldHp = Math.round(p.maxHp * 0.5);
          p.aegisTimer = 4.5;
          this._spawnRipple(p.x, p.y, 215, "#f59e0b", 5.5);
          this.slashArcs.push({ x: p.x, y: p.y, angle: 0, radius: 195, fullCircle: true, life: 0.34, maxLife: 0.34, color: "#f59e0b", heavy: true });
          for (const e of this.enemies) {
            if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) <= 200) {
              this._damageEnemy(e, stats.atk * 2.1, stats.critChance, Math.atan2(e.y - p.y, e.x - p.x), 220, true);
              e.stunTimer = Math.max(e.stunTimer, 1.3);
            }
          }
          this._spawnText(p.x, p.y - 32, `Divine Bastion +${heal}`, "#fbbf24", true);
        }
      }

      // ---------- ARCHER ----------
      else if (cls.id === "archer") {
        if (slot === 1) {
          // Fan Volley (5 arrows)
          window.SoltiaSound.playArrow();
          for (const off of [-0.32, -0.16, 0, 0.16, 0.32]) {
            const a = ang + off;
            this.projectiles.push({
              fromPlayer: true,
              kind: "arrow",
              x: p.x + Math.cos(a) * 18,
              y: p.y + Math.sin(a) * 18,
              vx: Math.cos(a) * 820,
              vy: Math.sin(a) * 820,
              radius: 7,
              damage: stats.atk * 1.12,
              color: "#10b981",
              life: 0.72,
              pierce: true,
              hitIds: new Set()
            });
          }
        } else if (slot === 2) {
          // Piercing Shot (1.2s rooted cast + laser aim + piercing 2x basic range = 720px arrow)
          if (p.isCasting || p.stunTimer > 0) return false;
          p.isCasting = true;
          p.castKind = "piercing_shot";
          p.castDuration = 1.2;
          p.castTimer = 1.2;
          p.isMovementLocked = true;
          p.castAngle = ang;
          p.castRange = (stats.range || 360) * 2;
          p.castMpCost = sk.mp;
          p.castCooldown = sk.cd;
          p.castSkillSlot = 2;
          window.SoltiaSound.playArcane();
          this._spawnText(p.x, p.y - 36, "🎯 Bidik Piercing Shot...", "#34d399");
          return true;
        } else if (slot === 3) {
          // Arrow Rain (max cast distance = 2 x Archer basic attack range = 720px)
          window.SoltiaSound.playArrow();
          const maxRainDist = (stats.range || 360) * 2;
          let rtx = tx;
          let rty = ty;
          const rdx = rtx - p.x;
          const rdy = rty - p.y;
          const rdist = Math.hypot(rdx, rdy);
          if (rdist > maxRainDist && rdist > 0.01) {
            rtx = p.x + (rdx / rdist) * maxRainDist;
            rty = p.y + (rdy / rdist) * maxRainDist;
          }
          rtx = Math.max(TILE_SIZE, Math.min(WORLD_W - TILE_SIZE, rtx));
          rty = Math.max(TILE_SIZE, Math.min(WORLD_H - TILE_SIZE, rty));
          this.zones.push({ kind: "arrow_rain", x: rtx, y: rty, radius: 118, life: 1.4, maxLife: 1.4, tick: 0.08, damage: stats.atk * 0.9 });
          this._spawnText(rtx, rty - 28, "Arrow Rain!", "#2dd4bf");
        } else if (slot === 4) {
          // Vault Backstep + Vine Trap
          window.SoltiaSound.playDash();
          this.zones.push({ kind: "trap", x: p.x, y: p.y, radius: 92, life: 5.5, maxLife: 5.5, tick: 0.45, damage: stats.atk * 0.55 });
          p.dashTimer = 0.16;
          p.dashDirX = -Math.cos(ang);
          p.dashDirY = -Math.sin(ang);
          p.invulnTimer = Math.max(p.invulnTimer, 0.3);
        } else if (slot === 5) {
          // Tempest Arrows (Kitab Skill 5: 7 piercing storm arrows, 2x basic range = 720px)
          window.SoltiaSound.playArrow();
          this._addShake(5);
          this._spawnRipple(p.x, p.y, 115, "#10b981", 4);
          const maxDist = (stats.range || 360) * 2;
          const projSpeed = 860;
          for (const off of [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36]) {
            const a = ang + off;
            this.projectiles.push({
              fromPlayer: true,
              kind: "pierce_arrow",
              dmgKind: "phys",
              x: p.x + Math.cos(a) * 20,
              y: p.y + Math.sin(a) * 20,
              vx: Math.cos(a) * projSpeed,
              vy: Math.sin(a) * projSpeed,
              radius: 10,
              damage: stats.atk * 1.35,
              defPen: 0.20,
              color: "#34d399",
              glowColor: "#fbbf24",
              life: maxDist / projSpeed + 0.15,
              maxDist,
              distTraveled: 0,
              pierce: true,
              homing: true,
              hitTargets: new Set(),
              hitIds: new Set()
            });
          }
          this._spawnText(p.x, p.y - 34, "🌠 TEMPEST ARROWS!", "#34d399", true);
        }
      }

      // ---------- WARRIOR ----------
      else if (cls.id === "warrior") {
        if (slot === 1) {
          // Whirlwind 360° moving spin
          window.SoltiaSound.playSlash(2, true);
          p.whirlwindTimer = 1.35;
          p.whirlwindTick = 0.05;
          this._spawnText(p.x, p.y - 30, "Whirlwind!", "#ef4444");
        } else if (slot === 2) {
          // Power Cleave wave projectile
          window.SoltiaSound.playSlash(2, true);
          this._addShake(5);
          this.projectiles.push({
            fromPlayer: true,
            kind: "cleave_wave",
            x: p.x + Math.cos(ang) * 24,
            y: p.y + Math.sin(ang) * 24,
            vx: Math.cos(ang) * 480,
            vy: Math.sin(ang) * 480,
            radius: 44,
            damage: stats.atk * 2.15,
            color: "#f97316",
            life: 0.58,
            pierce: true,
            hitIds: new Set()
          });
        } else if (slot === 3) {
          // War Cry buff
          window.SoltiaSound.playBossRoar();
          this._addShake(4);
          p.warCryTimer = 5.5;
          this.slashArcs.push({ x: p.x, y: p.y, angle: 0, radius: 155, fullCircle: true, life: 0.25, maxLife: 0.25, color: "#fbbf24" });
          for (const e of this.enemies) {
            if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) <= 165) {
              e.vx += ((e.x - p.x) / Math.max(1, Math.hypot(e.x - p.x, e.y - p.y))) * 220;
              e.vy += ((e.y - p.y) / Math.max(1, Math.hypot(e.x - p.x, e.y - p.y))) * 220;
            }
          }
          this._spawnText(p.x, p.y - 32, "WAR CRY! +40% ATK", "#fbbf24", true);
        } else if (slot === 4) {
          // Heroic Leap toward aim
          window.SoltiaSound.playShieldBash();
          p.jumpTimer = 0.34;
          p.invulnTimer = Math.max(p.invulnTimer, 0.42);
          p.jumpDestX = Math.max(TILE_SIZE, Math.min(WORLD_W - TILE_SIZE, tx));
          p.jumpDestY = Math.max(TILE_SIZE, Math.min(WORLD_H - TILE_SIZE, ty));
          p.jumpStartX = p.x;
          p.jumpStartY = p.y;
          this._spawnText(p.x, p.y - 32, "Heroic Leap!", "#ef4444");
        } else if (slot === 5) {
          // Dragon Break (Kitab Skill 5: massive crimson-gold AoE slash + stun)
          window.SoltiaSound.playBossRoar();
          window.SoltiaSound.playSlash(2, true);
          this._addShake(8);
          this._spawnRipple(p.x, p.y, 195, "#ef4444", 5.5);
          this._burstParticles(p.x, p.y, "#fbbf24", 28, 210, true);
          this.slashArcs.push({
            x: p.x,
            y: p.y,
            angle: ang,
            radius: 175,
            sweep: 2.35,
            life: 0.32,
            maxLife: 0.32,
            color: "#ef4444",
            glowColor: "#fbbf24",
            heavy: true,
            finisher: true
          });
          for (const e of this.enemies) {
            if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) <= 185) {
              this._damageEnemy(e, stats.atk * 3.6, stats.critChance + 0.15, Math.atan2(e.y - p.y, e.x - p.x), 250, true);
              e.stunTimer = Math.max(e.stunTimer, 1.8);
            }
          }
          this._spawnText(p.x, p.y - 38, "🐉 DRAGON BREAK!", "#fbbf24", true);
        }
      }

      // ---------- WIZARD ----------
      else if (cls.id === "wizard") {
        if (slot === 1) {
          // Exploding Fireball (M.ATK)
          window.SoltiaSound.playFireball();
          this.projectiles.push({
            fromPlayer: true,
            kind: "fireball",
            dmgKind: "mag",
            x: p.x + Math.cos(ang) * 22,
            y: p.y + Math.sin(ang) * 22,
            vx: Math.cos(ang) * 520,
            vy: Math.sin(ang) * 520,
            radius: 13,
            damage: stats.matk * 2.25,
            explodeRadius: 112,
            color: "#f97316",
            life: 1.0,
            hitIds: new Set()
          });
        } else if (slot === 2) {
          // Frost Nova (Freeze, M.ATK)
          window.SoltiaSound.playFrost();
          this._addShake(4.5);
          this._spawnRipple(p.x, p.y, 195, "#38bdf8", 5);
          this.slashArcs.push({ x: p.x, y: p.y, angle: 0, radius: 175, fullCircle: true, life: 0.3, maxLife: 0.3, color: "#38bdf8", heavy: true });
          for (const e of this.enemies) {
            if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) <= 185) {
              this._damageEnemy(e, stats.matk * 1.6, stats.critChance, Math.atan2(e.y - p.y, e.x - p.x), 80, false, "mag");
              e.frozenTimer = Math.max(e.frozenTimer, 2.2);
              e.stunTimer = Math.max(e.stunTimer, 2.2);
            }
          }
          this._spawnText(p.x, p.y - 30, "Frost Nova!", "#38bdf8");
        } else if (slot === 3) {
          // Chain Bolt (up to 6 foes, M.ATK)
          window.SoltiaSound.playLightning();
          this._addShake(5);
          this._spawnRipple(p.x, p.y, 110, "#facc15", 4);
          const targets = this.enemies
            .filter((e) => !e.dead && Math.hypot(e.x - p.x, e.y - p.y) <= 380)
            .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
            .slice(0, 6);
          let px = p.x;
          let py = p.y;
          for (const t of targets) {
            this.lightnings.push({ x1: px, y1: py, x2: t.x, y2: t.y, color: "#facc15", life: 0.24 });
            this._damageEnemy(t, stats.matk * 1.85, stats.critChance + 0.12, Math.atan2(t.y - py, t.x - px), 60, false, "mag");
            t.stunTimer = Math.max(t.stunTimer, 0.9);
            px = t.x;
            py = t.y;
          }
          if (targets.length === 0) {
            this.lightnings.push({ x1: p.x, y1: p.y, x2: tx, y2: ty, color: "#facc15", life: 0.22 });
          }
          this._spawnText(p.x, p.y - 30, "Chain Bolt!", "#facc15");
        } else if (slot === 4) {
          // Fire Storm (max cast distance = 2 x Wizard basic attack range = 560px, drains 50% Max MP)
          window.SoltiaSound.playFireball();
          const maxStormDist = (stats.range || 280) * 2;
          let ftx = tx;
          let fty = ty;
          const fdx = ftx - p.x;
          const fdy = fty - p.y;
          const fdist = Math.hypot(fdx, fdy);
          if (fdist > maxStormDist && fdist > 0.01) {
            ftx = p.x + (fdx / fdist) * maxStormDist;
            fty = p.y + (fdy / fdist) * maxStormDist;
          }
          ftx = Math.max(TILE_SIZE, Math.min(WORLD_W - TILE_SIZE, ftx));
          fty = Math.max(TILE_SIZE, Math.min(WORLD_H - TILE_SIZE, fty));
          for (let i = 0; i < 5; i++) {
            const ox = (Math.random() - 0.5) * 165;
            const oy = (Math.random() - 0.5) * 125;
            const delay = 0.45 + i * 0.16;
            this.zones.push({
              kind: "fire_warn",
              x: Math.max(TILE_SIZE, Math.min(WORLD_W - TILE_SIZE, ftx + ox)),
              y: Math.max(TILE_SIZE, Math.min(WORLD_H - TILE_SIZE, fty + oy)),
              radius: 78,
              life: delay,
              maxLife: delay,
              damage: stats.matk * 2.55
            });
          }
          this._spawnText(ftx, fty - 34, "🔥 FIRE STORM!", "#f97316", true);
        } else if (slot === 5) {
          // Arcane Nova (Kitab Skill 5: massive cosmic AoE + freeze within 2x basic range = 560px)
          window.SoltiaSound.playFireball();
          window.SoltiaSound.playArcane();
          const maxNovaDist = (stats.range || 280) * 2;
          let ntx = tx;
          let nty = ty;
          const ndx = ntx - p.x;
          const ndy = nty - p.y;
          const ndist = Math.hypot(ndx, ndy);
          if (ndist > maxNovaDist && ndist > 0.01) {
            ntx = p.x + (ndx / ndist) * maxNovaDist;
            nty = p.y + (ndy / ndist) * maxNovaDist;
          }
          ntx = Math.max(TILE_SIZE, Math.min(WORLD_W - TILE_SIZE, ntx));
          nty = Math.max(TILE_SIZE, Math.min(WORLD_H - TILE_SIZE, nty));
          this._addShake(7.5);
          this._spawnRipple(ntx, nty, 210, "#a855f7", 6);
          this._spawnRipple(ntx, nty, 145, "#fde047", 4);
          this._burstParticles(ntx, nty, "#c084fc", 34, 230, true);
          this._burstParticles(ntx, nty, "#fde047", 14, 180, true);
          this.slashArcs.push({ x: ntx, y: nty, angle: 0, radius: 185, fullCircle: true, life: 0.34, maxLife: 0.34, color: "#a855f7", heavy: true });
          for (const e of this.enemies) {
            if (!e.dead && Math.hypot(e.x - ntx, e.y - nty) <= 195 + e.radius) {
              this._damageEnemy(e, stats.matk * 4.2, stats.critChance + 0.15, Math.atan2(e.y - nty, e.x - ntx), 190, true, "mag");
              e.frozenTimer = Math.max(e.frozenTimer, 2.5);
              e.stunTimer = Math.max(e.stunTimer, 2.5);
            }
          }
          this._spawnText(ntx, nty - 38, "🌌 ARCANE NOVA!", "#e879f9", true);
        }
      }

      // ---------- PRIEST ----------
      else if (cls.id === "priest") {
        if (slot === 1) {
          // Divine Heal: long-range healing fireball orb for teammates + self AoE
          window.SoltiaSound.playHeal();
          const maxHealRange = 520;
          let htx = this.mouseActive ? this.mouseWorldX : null;
          let hty = this.mouseActive ? this.mouseWorldY : null;
          let orbAng = ang;
          if (htx === null) {
            let bestAlly = null;
            let lowestPct = 1.01;
            for (const a of this.allies) {
              const d = Math.hypot(a.x - p.x, a.y - p.y);
              const pct = a.hp / Math.max(1, a.maxHp);
              if (d <= maxHealRange && pct < lowestPct) {
                lowestPct = pct;
                bestAlly = a;
              }
            }
            if (bestAlly) {
              htx = bestAlly.x;
              hty = bestAlly.y;
              orbAng = Math.atan2(hty - p.y, htx - p.x);
            } else {
              htx = p.x + Math.cos(ang) * 240;
              hty = p.y + Math.sin(ang) * 240;
            }
          } else {
            const hdx = htx - p.x;
            const hdy = hty - p.y;
            const hd = Math.hypot(hdx, hdy);
            if (hd > maxHealRange && hd > 0.01) {
              htx = p.x + (hdx / hd) * maxHealRange;
              hty = p.y + (hdy / hd) * maxHealRange;
            }
            if (hd > 6) orbAng = Math.atan2(hdy, hdx);
          }
          const speed = 520;
          const distToTarget = Math.max(24, Math.hypot(htx - p.x, hty - p.y));
          this.projectiles.push({
            fromPlayer: true,
            kind: "divine_heal_orb",
            isHealOrb: true,
            x: p.x + Math.cos(orbAng) * 20,
            y: p.y + Math.sin(orbAng) * 20,
            vx: Math.cos(orbAng) * speed,
            vy: Math.sin(orbAng) * speed,
            radius: 13,
            explodeRadius: 122,
            maxDist: Math.min(maxHealRange, distToTarget),
            distTraveled: 0,
            healSelf: Math.round(p.maxHp * 0.36 + stats.matk * 1.7),
            healAlly: Math.round(p.maxHp * 0.42 + stats.matk * 2.0),
            color: "#4ade80",
            life: 1.05,
            hitIds: new Set()
          });
          this._burstParticles(p.x + Math.cos(orbAng) * 18, p.y + Math.sin(orbAng) * 18, "#4ade80", 10, 110, true);
          this._spawnText(p.x, p.y - 30, "💚 Divine Heal Orb!", "#4ade80");
        } else if (slot === 2) {
          // Sanctuary circle (pure healing aura, NO enemy damage)
          window.SoltiaSound.playHoly();
          this._spawnRipple(p.x, p.y, 165, "#facc15", 5.0);
          this._spawnRipple(p.x, p.y, 125, "#4ade80", 3.5);
          this._burstParticles(p.x, p.y, "#fef08a", 16, 125, true);
          this.zones.push({
            kind: "sanctuary",
            x: p.x,
            y: p.y,
            radius: 155,
            life: 5.5,
            maxLife: 5.5,
            tick: 0.45,
            damage: 0,
            heal: Math.round(p.maxHp * 0.10 + stats.matk * 0.5)
          });
          this._spawnText(p.x, p.y - 30, "Sanctuary!", "#facc15");
        } else if (slot === 3) {
          // Holy Shield + buff to self & ALL allies (no enemy damage)
          window.SoltiaSound.playHoly();
          const sh = Math.round(p.maxHp * 0.35 + stats.matk * 1.8);
          p.shieldHp = Math.max(p.shieldHp, sh);
          p.warCryTimer = Math.max(p.warCryTimer, 4.5);
          this._spawnRipple(p.x, p.y, 128, "#38bdf8", 4.6);
          this._spawnRipple(p.x, p.y, 88, "#fde047", 3.2);
          this._burstParticles(p.x, p.y, "#38bdf8", 20, 135, true);
          this._spawnText(p.x, p.y - 32, "Holy Shield!", "#38bdf8", true);
          for (const a of this.allies) {
            a.shieldHp = Math.max(a.shieldHp, Math.round(a.maxHp * 0.4 + stats.matk * 1.5));
            a.warCryTimer = Math.max(a.warCryTimer, 4.5);
            this._spawnRipple(a.x, a.y, 68, "#38bdf8", 3.2);
            this._burstParticles(a.x, a.y, "#7dd3fc", 12, 95, true);
          }
        } else if (slot === 4) {
          // Sacred Grace (Pure mega heal + shield + cleanse, NO attack skill!)
          window.SoltiaSound.playHeal();
          p.stunTimer = 0;
          const healSelf = Math.round(p.maxHp * 0.65 + stats.matk * 2.2);
          p.hp = Math.min(p.maxHp, p.hp + healSelf);
          p.shieldHp = Math.max(p.shieldHp, Math.round(p.maxHp * 0.35 + stats.matk * 1.4));
          this.zones.push({ kind: "judgment", x: p.x, y: p.y, radius: 74, life: 0.46, maxLife: 0.46 });
          this._spawnRipple(p.x, p.y, 175, "#fbbf24", 5.2);
          this._spawnRipple(p.x, p.y, 130, "#4ade80", 4.0);
          this._burstParticles(p.x, p.y, "#4ade80", 24, 145, true);
          this._burstParticles(p.x, p.y, "#fef08a", 12, 115, true);
          this._spawnText(p.x, p.y - 36, `Sacred Grace +${healSelf} HP!`, "#fde047", true);
          for (const a of this.allies) {
            const ha = Math.round(a.maxHp * 0.65 + stats.matk * 1.8);
            a.hp = Math.min(a.maxHp, a.hp + ha);
            a.shieldHp = Math.max(a.shieldHp, Math.round(a.maxHp * 0.35));
            this.zones.push({ kind: "judgment", x: a.x, y: a.y, radius: 46, life: 0.38, maxLife: 0.38 });
            this._burstParticles(a.x, a.y, "#4ade80", 14, 105, true);
            this._spawnText(a.x, a.y - 26, `+${ha} HP`, "#4ade80");
          }
        } else if (slot === 5) {
          // Miracle Hymn (Kitab Skill 5: Pure Support Ultimate — 100% Full Party Heal + cleanse + invuln, 0 attack)
          window.SoltiaSound.playLevelUp();
          p.stunTimer = 0;
          p.hp = p.maxHp;
          p.invulnTimer = Math.max(p.invulnTimer, 2.5);
          p.shieldHp = Math.max(p.shieldHp, Math.round(p.maxHp * 0.45));
          this.zones.push({ kind: "judgment", x: p.x, y: p.y, radius: 130, life: 0.62, maxLife: 0.62 });
          this._spawnRipple(p.x, p.y, 210, "#fde047", 6.0);
          this._spawnRipple(p.x, p.y, 155, "#4ade80", 4.5);
          this._burstParticles(p.x, p.y, "#4ade80", 28, 185, true);
          this._burstParticles(p.x, p.y, "#fef08a", 18, 155, true);
          this._spawnText(p.x, p.y - 38, "🕊️ MIRACLE HYMN! FULL HEAL!", "#fde047", true);
          for (const a of this.allies) {
            a.hp = a.maxHp;
            a.shieldHp = Math.max(a.shieldHp, Math.round(a.maxHp * 0.45));
            this.zones.push({ kind: "judgment", x: a.x, y: a.y, radius: 58, life: 0.52, maxLife: 0.52 });
            this._spawnRipple(a.x, a.y, 84, "#fde047", 3.6);
            this._burstParticles(a.x, a.y, "#4ade80", 16, 130, true);
            this._spawnText(a.x, a.y - 26, "FULL HP!", "#4ade80", true);
          }
        }
      }

      this.cb.onHudUpdate && this.cb.onHudUpdate();
      return true;
    }

    triggerInteract() {
      if (!this.nearbyInteract) return;
      const item = this.nearbyInteract;
      if (item.kind === "npc") {
        this.cb.onInteractNpc && this.cb.onInteractNpc(item.data);
      } else if (item.kind === "chest") {
        item.data.opened = true;
        window.SoltiaSound.playPickup();
        this._burstParticles(item.data.x * TILE_SIZE, item.data.y * TILE_SIZE, "#fbbf24", 24, 130);
        this.cb.onOpenChest && this.cb.onOpenChest(item.data);
      } else if (item.kind === "fountain") {
        this.healFull();
      }
    }

    healFull() {
      this.player.hp = this.player.maxHp;
      this.player.mp = this.player.maxMp;
      this.allies.forEach((a) => (a.hp = a.maxHp));
      window.SoltiaSound.playHeal();
      this._burstParticles(this.player.x, this.player.y, "#34d399", 18, 100);
      this._spawnText(this.player.x, this.player.y - 28, "HP & MP Pulih!", "#34d399");
      this.cb.onHudUpdate && this.cb.onHudUpdate();
    }

    _damageEnemy(e, rawDmg, critChance, knockAng, knockForce, isHeavy = false, dmgKind = "phys", attackerAcc = null, defPen = 0) {
      if (e.dead) return false;
      this.player.inCombatTimer = Math.max(this.player.inCombatTimer || 0, 5.0);
      const stats = this.getComputedStats();
      const atkAcc = attackerAcc !== null ? attackerAcc : stats.acc;
      const hitChance = computeHitChance(atkAcc, e.eva !== undefined ? e.eva : 6);
      if (Math.random() * 100 >= hitChance) {
        this._spawnText(e.x, e.y - e.radius - 10, "MISS", "#cbd5e1");
        return false;
      }

      const isCrit = Math.random() < critChance;
      const variance = 0.92 + Math.random() * 0.16;
      const baseTargetDef = dmgKind === "mag" ? (e.mdef !== undefined ? e.mdef : Math.round(e.def * 0.7)) : e.def;
      const targetDef = Math.max(0, baseTargetDef * (1 - defPen));
      const preMit = rawDmg * (isCrit ? 1.65 : 1.0) * variance;
      const dmg = Math.max(2, Math.round(computeMitigatedDamage(preMit, targetDef, this.player.level)));

      e.hp = Math.max(0, e.hp - dmg);
      e.hitFlash = 0.11;
      e.vx += Math.cos(knockAng) * knockForce;
      e.vy += Math.sin(knockAng) * knockForce;

      // Warrior Battle Fervor lifesteal on crit!
      if (isCrit && this.player.classId === "warrior") {
        const ls = Math.max(3, Math.round(dmg * 0.08));
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + ls);
      }

      if (isCrit) {
        this.hitstopTimer = Math.max(this.hitstopTimer || 0, isHeavy ? 0.024 : 0.014);
        this._addShake(isHeavy ? 5.5 : 3.0);
      } else if (isHeavy) {
        this.hitstopTimer = Math.max(this.hitstopTimer || 0, 0.011);
        this._addShake(2.2);
      }

      window.SoltiaSound.playHit(isCrit);
      this._burstParticles(e.x, e.y, isCrit ? "#fde047" : e.color, isCrit ? 15 : 8, isCrit ? 190 : 140, true);
      this.slashArcs.push({
        kind: "impact_flash",
        x: e.x,
        y: e.y,
        angle: knockAng || 0,
        radius: isCrit ? 40 : isHeavy ? 30 : 22,
        life: 0.14,
        maxLife: 0.14,
        color: isCrit ? "#fef08a" : dmgKind === "mag" ? "#e879f9" : "#ffffff",
        heavy: isCrit || isHeavy
      });
      if (isCrit) this._spawnRipple(e.x, e.y, e.radius + 44, "#fde047", 3.6);
      else this._spawnRipple(e.x, e.y, e.radius + 26, dmgKind === "mag" ? "#c084fc" : "#bae6fd", 2.2);
      this._spawnText(e.x, e.y - e.radius - 10, isCrit ? `${dmg}!` : `${dmg}`, isCrit ? "#fde047" : dmgKind === "mag" ? "#e9d5ff" : "#f8fafc", isCrit);

      if (e.hp <= 0 && !e.dead) this._onEnemyDefeated(e);
      return true;
    }

    _onEnemyDefeated(e) {
      e.dead = true;
      const curMap = this.maps[this.currentMapId];
      e.respawnTimer = curMap.isWaveArena || curMap.isTieredDungeon ? 9999 : (e.isBoss ? 14 : 20);
      this._burstParticles(e.x, e.y, e.color, e.isBoss ? 44 : 18, e.isBoss ? 220 : 140);

      const pSize = this.getEffectivePartySize();
      const partyMembers = Array.from({ length: pSize }, () => ({ level: this.player.level }));
      const mLv = e.level || 1;
      const mXp = e.xp || baseMonsterXp(mLv, Boolean(e.isBoss));
      const xpRes = computePartyXp(mXp, mLv, partyMembers);
      const share = xpRes.shares[0] || { xp: mXp, penalized: false };
      const gainedXp = this.player.level >= MAX_LEVEL ? 0 : share.xp;

      this.gainXp(gainedXp);
      this.player.gold += e.gold;
      const xpTag = this.player.level >= MAX_LEVEL
        ? "MAX"
        : `+${gainedXp} XP${share.penalized ? " (25%)" : ""}`;
      this._spawnText(e.x, e.y - 30, `${xpTag} +${e.gold}G`, "#34d399");

      const sc = this.activeDungeonScaling || getDungeonScaling(1);
      const dropMul = 1 + (sc.dropBonus || 0);
      const drops = [];
      if (e.drops) {
        if (e.drops.matWind && Math.random() < e.drops.matWind * dropMul) drops.push("matWind");
        if (e.drops.matStone && Math.random() < e.drops.matStone * dropMul) drops.push("matStone");
        if (e.drops.matSeal && Math.random() < e.drops.matSeal * dropMul) drops.push("matSeal");
        if (e.drops.matEssence && Math.random() < e.drops.matEssence * dropMul) drops.push("matEssence");
        if (e.drops.potion && Math.random() < e.drops.potion * dropMul) drops.push("hpPotion");
        if (e.drops.bookChance && Math.random() < e.drops.bookChance * dropMul) {
          const bookIds = Object.keys(SKILL_BOOKS || {});
          const unlearned = bookIds.filter((bid) => !this.isSkillUnlocked(SKILL_BOOKS[bid].classId, 5));
          const pool = unlearned.length > 0 ? unlearned : bookIds;
          if (pool.length > 0) {
            const chosen = pool[Math.floor(Math.random() * pool.length)];
            drops.push(`book:${chosen}`);
          }
        }
      }
      if (curMap.isTieredDungeon && curMap.dungeonTier && !e.isSummon) {
        const d = curMap.dungeonTier;
        const gPool = d.gearDrops || [];
        const baseChance = e.isBoss ? 1.0 : (d.gearDropChance || 0.14);
        if (gPool.length > 0 && Math.random() < baseChance * dropMul) {
          const chosenGear = gPool[Math.floor(Math.random() * gPool.length)];
          drops.push(`gear:${chosenGear}`);
        }
        if (e.isBoss && !drops.includes("matSeal")) drops.push("matSeal");
        if (e.isBoss && !drops.includes("matEssence")) drops.push("matEssence");
        if (Math.random() < 0.22 * dropMul && !drops.includes("matStone")) drops.push("matStone");
      }
      if (drops.length > 0) {
        this.drops.push({ x: e.x, y: e.y, items: drops, life: 28 });
      }
      this.cb.onEnemyKilled && this.cb.onEnemyKilled(e);
    }

    gainXp(amount) {
      const p = this.player;
      if (p.level >= MAX_LEVEL) {
        p.level = MAX_LEVEL;
        p.xp = 0;
        p.nextXp = 0;
        return;
      }
      p.xp += amount;
      while (p.level < MAX_LEVEL && p.xp >= p.nextXp) {
        p.xp -= p.nextXp;
        p.level += 1;
        p.statPoints = (p.statPoints || 0) + POINTS_PER_LEVEL;
        p.nextXp = getNextXp(p.level);
        this._recalcStats();
        p.hp = p.maxHp;
        p.mp = p.maxMp;
        this._rebuildAllies();
        window.SoltiaSound.playLevelUp();
        this._spawnRipple(p.x, p.y, 120, "#fde047", 4.5);
        this._burstParticles(p.x, p.y, "#fde047", 28, 170, true);
        this._spawnText(
          p.x,
          p.y - 38,
          p.level >= MAX_LEVEL ? `MAX LEVEL Lv.${MAX_LEVEL}! (+${POINTS_PER_LEVEL} Poin)` : `LEVEL UP Lv.${p.level}! (+${POINTS_PER_LEVEL} Poin)`,
          "#fde047",
          true
        );
      }
      if (p.level >= MAX_LEVEL) {
        p.xp = 0;
        p.nextXp = 0;
      }
      this.cb.onHudUpdate && this.cb.onHudUpdate();
    }

    _damageUnit(target, rawAtk, isPlayer, attacker, dmgKind = "phys") {
      if (isPlayer && target.invulnTimer > 0) return;
      if (isPlayer) target.inCombatTimer = Math.max(target.inCombatTimer || 0, 5.0);
      const cls = HERO_CLASSES[target.classId] || HERO_CLASSES.tanker;
      const stats = isPlayer
        ? this.getComputedStats()
        : computeHeroAttributes({ classId: target.classId, level: this.player.level });
      const attackerLevel = attacker && attacker.level ? attacker.level : 1;
      const atkAcc = attacker && attacker.acc !== undefined ? attacker.acc : Math.round(78 + attackerLevel * 2.5);
      const hitChance = computeHitChance(atkAcc, stats.eva !== undefined ? stats.eva : 8);
      if (Math.random() * 100 >= hitChance) {
        this._spawnText(target.x, target.y - 24, "MISS", "#cbd5e1");
        return;
      }
      const targetDef = dmgKind === "mag" ? stats.mdef : stats.def;

      // Shield Bash Passive Counter-Block (starts 5s full block upon first incoming enemy hit!)
      if (isPlayer && target.shieldBashBlockTimer > 0) {
        target.blockTimer = 0.55;
        window.SoltiaSound.playBlock();
        this._spawnText(target.x, target.y - 26, "🛡️ TER-TANGKIS!", "#38bdf8");
        this._burstParticles(target.x, target.y, "#38bdf8", 10, 110, true);
        return;
      }
      if (isPlayer && target.shieldBashArmed) {
        target.shieldBashArmed = false;
        target.shieldBashBlockTimer = 5.0;
        target.skillCds[1] = 8.5;
        target.blockTimer = 0.65;
        window.SoltiaSound.playBlock();
        this._spawnRipple(target.x, target.y, 96, "#38bdf8", 4.5);
        this._burstParticles(target.x, target.y, "#38bdf8", 14, 130, true);
        this._spawnText(target.x, target.y - 30, "🛡️ TANGKIS AKTIF (5 dtk)!", "#38bdf8", true);
        this.cb.onHudUpdate && this.cb.onHudUpdate();
        return;
      }

      // DEX Block Parry check (Tanker specialty!)
      if (stats.blockChance > 0 && Math.random() < stats.blockChance) {
        target.blockTimer = 0.65;
        window.SoltiaSound.playBlock();
        this._spawnText(target.x, target.y - 24, "BLOCKED!", "#38bdf8");
        this._burstParticles(target.x, target.y, "#38bdf8", 8, 90, true);
        return;
      }

      let dmg = Math.max(1, Math.round(computeMitigatedDamage(rawAtk, targetDef, attackerLevel)));
      dmg = Math.round(dmg * (1 - (cls.dmgReduction || 0)));

      if (target.aegisTimer > 0) {
        target.blockTimer = Math.max(target.blockTimer || 0, 0.5);
        dmg = Math.round(dmg * 0.35);
        window.SoltiaSound.playBlock();
        // Tanker Aegis reflects damage back!
        if (attacker && !attacker.dead) {
          this._damageEnemy(attacker, rawAtk * 0.85, 0.1, Math.atan2(attacker.y - target.y, attacker.x - target.x), 80, false, "phys");
        }
      }

      if (target.shieldHp > 0) {
        const absorbed = Math.min(target.shieldHp, dmg);
        target.shieldHp -= absorbed;
        dmg -= absorbed;
        if (dmg <= 0) {
          this._spawnText(target.x, target.y - 24, "Blocked!", "#38bdf8");
          return;
        }
      }

      target.hp = Math.max(0, target.hp - dmg);
      if (isPlayer) {
        target.invulnTimer = 0.45;
        window.SoltiaSound.playPlayerHurt();
        this._addShake(3.5);
        if (target.classId === "tanker" && this.isSkillUnlocked("tanker", 5) && target.hp < target.maxHp * 0.10 && (target.skillCds[5] || 0) <= 0) {
          this._triggerLastStand("auto");
          return;
        }
      }
      this._burstParticles(target.x, target.y, "#ef4444", 8, 95);
      this._spawnText(target.x, target.y - 22, `-${dmg}`, "#f87171");

      if (target.hp <= 0) {
        if (isPlayer) {
          target.hp = target.maxHp;
          target.mp = target.maxMp;
          this.loadMap("rania_village", 16, 12);
          this.cb.onPlayerRespawn && this.cb.onPlayerRespawn();
        } else {
          // Ally revives softly at 50% near player after brief moment
          target.hp = Math.round(target.maxHp * 0.45);
          target.x = this.player.x - 44;
          target.y = this.player.y + 24;
          this._spawnText(target.x, target.y - 22, "Bangkit!", "#4ade80");
        }
      }
      if (isPlayer) this.cb.onHudUpdate && this.cb.onHudUpdate();
    }

    _getMoveVector() {
      let mx = this.touchMove.x;
      let my = this.touchMove.y;
      if (this.keys["w"] || this.keys["arrowup"]) my -= 1;
      if (this.keys["s"] || this.keys["arrowdown"]) my += 1;
      if (this.keys["a"] || this.keys["arrowleft"]) mx -= 1;
      if (this.keys["d"] || this.keys["arrowright"]) mx += 1;
      const m = Math.hypot(mx, my);
      if (m > 0.01) return { x: mx / m, y: my / m, active: true };
      return { x: 0, y: 0, active: false };
    }

    // -----------------------------------------------------------------------
    // Main Simulation Step
    // -----------------------------------------------------------------------
    _triggerLastStand(source = "auto") {
      const p = this.player;
      if (p.classId !== "tanker" || !this.isSkillUnlocked("tanker", 5) || (p.skillCds[5] || 0) > 0) return false;
      p.hp = p.maxHp;
      p.mp = 0;
      p.skillCds[5] = 300;
      p.invulnTimer = Math.max(p.invulnTimer, 1.2);
      window.SoltiaSound.playLevelUp();
      this._addShake(6);
      this._spawnRipple(p.x, p.y, 175, "#ef4444", 5.5);
      this._burstParticles(p.x, p.y, "#fde047", 28, 190, true);
      this._spawnText(p.x, p.y - 38, "❤️‍🔥 LAST STAND! FULL HEAL!", "#fde047", true);
      this.cb.onHudUpdate && this.cb.onHudUpdate();
      return true;
    }

    _finishCast(stats) {
      const p = this.player;
      const kind = p.castKind;
      const ang = p.castAngle || Math.atan2(p.dirY, p.dirX);
      const mpCost = p.castMpCost || 0;
      const cd = p.castCooldown || 0;
      const slot = p.castSkillSlot || 0;

      p.isCasting = false;
      p.castTimer = 0;
      p.castDuration = 0;
      p.castKind = null;
      p.isMovementLocked = false;
      p.castMpCost = 0;
      p.castCooldown = 0;
      p.castSkillSlot = 0;

      if (kind === "piercing_shot") {
        if (p.mp < mpCost) {
          this._spawnText(p.x, p.y - 26, "MP Kurang!", "#38bdf8");
          return;
        }
        p.mp = Math.max(0, p.mp - mpCost);
        if (slot > 0) p.skillCds[slot] = cd;
        p.attackCd = Math.max(p.attackCd, 0.22);
        p.inCombatTimer = Math.max(p.inCombatTimer || 0, 5.0);

        const maxDist = p.castRange || 720;
        const projSpeed = 1280;
        window.SoltiaSound.playArrow();
        this._addShake(4.2);
        this.projectiles.push({
          fromPlayer: true,
          kind: "pierce_arrow",
          dmgKind: "phys",
          x: p.x + Math.cos(ang) * 20,
          y: p.y + Math.sin(ang) * 20,
          vx: Math.cos(ang) * projSpeed,
          vy: Math.sin(ang) * projSpeed,
          radius: 13,
          damage: stats.atk * 2.6,
          defPen: 0.30,
          color: "#fbbf24",
          glowColor: "#34d399",
          life: maxDist / projSpeed + 0.25,
          maxDist,
          distTraveled: 0,
          pierce: true,
          hitTargets: new Set(),
          hitIds: new Set()
        });
        this._burstParticles(p.x + Math.cos(ang) * 22, p.y + Math.sin(ang) * 22, "#fbbf24", 16, 210, true);
        this._spawnText(p.x, p.y - 32, "Piercing Shot!", "#fbbf24", true);
        this.cb.onHudUpdate && this.cb.onHudUpdate();
      }
    }

    update(dt) {
      this.time += dt;
      const p = this.player;
      const stats = this.getComputedStats();
      const map = this.maps[this.currentMapId];

      // Decay screen shake smoothly
      if (this.shakeMag > 0.1) {
        this.shakeX = (Math.random() - 0.5) * 2 * this.shakeMag;
        this.shakeY = (Math.random() - 0.5) * 2 * this.shakeMag;
        this.shakeMag *= Math.pow(0.001, dt);
      } else {
        this.shakeMag = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      }

      // Timers
      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
      if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);
      if (p.attackCd > 0) p.attackCd = Math.max(0, p.attackCd - dt);
      if (p.inCombatTimer > 0) p.inCombatTimer = Math.max(0, p.inCombatTimer - dt);
      if (p.slowTimer > 0) p.slowTimer = Math.max(0, p.slowTimer - dt);
      if (p.stunTimer > 0) {
        p.stunTimer = Math.max(0, p.stunTimer - dt);
        if (p.classId === "warrior") {
          p.comboStep = 0;
          p.comboResetTimer = 0;
        }
      }
      if (p.comboResetTimer > 0) {
        p.comboResetTimer = Math.max(0, p.comboResetTimer - dt);
        if (p.comboResetTimer <= 0) p.comboStep = 0;
      }
      if (p.aegisTimer > 0) p.aegisTimer = Math.max(0, p.aegisTimer - dt);
      if (p.blockTimer > 0) p.blockTimer = Math.max(0, p.blockTimer - dt);
      if (p.shieldBashBlockTimer > 0) p.shieldBashBlockTimer = Math.max(0, p.shieldBashBlockTimer - dt);
      if (p.warCryTimer > 0) p.warCryTimer = Math.max(0, p.warCryTimer - dt);
      if (this.portalCooldown > 0) this.portalCooldown = Math.max(0, this.portalCooldown - dt);
      for (const k of [1, 2, 3, 4, 5]) {
        if (p.skillCds[k] > 0) p.skillCds[k] = Math.max(0, p.skillCds[k] - dt);
      }
      if (p.classId === "tanker" && this.isSkillUnlocked("tanker", 5) && p.hp > 0 && p.hp < p.maxHp * 0.10 && (p.skillCds[5] || 0) <= 0) {
        this._triggerLastStand("auto");
      }

      // Consume input buffer cleanly
      if (this.inputBuffer.timer > 0) {
        this.inputBuffer.timer -= dt;
        const act = this.inputBuffer.action;
        if (act === "attack" && this.triggerAttack()) this.inputBuffer.timer = 0;
        else if (act && act.startsWith("skill") && this.triggerSkill(Number(act.slice(5)))) this.inputBuffer.timer = 0;
      }

      // Hold-to-attack (ultra responsive continuous fire/combo!)
      if (this.mouseDown || this.keys[" "] || this.keys["j"]) {
        this.triggerAttack();
      }

      // Per-second MP regen loop (50% in-combat, 100% out-of-combat) & Priest Healing Aura
      const inCombat = (p.inCombatTimer || 0) > 0 && !map.safeZone;
      const regenRate = (stats.mpRegen || 0) * (inCombat ? 0.5 : 1.0);
      p.mpRegenAccum = (p.mpRegenAccum || 0) + dt;
      if (p.mpRegenAccum >= 1.0) {
        const secs = Math.floor(p.mpRegenAccum);
        p.mpRegenAccum -= secs;
        if (p.mp < p.maxMp) {
          p.mp = Math.min(p.maxMp, p.mp + regenRate * secs);
        }
      }
      if (p.classId === "priest") {
        p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.025 * dt);
        for (const a of this.allies) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.025 * dt);
      }

      // Warrior Whirlwind spin damage tick
      if (p.whirlwindTimer > 0) {
        p.whirlwindTimer -= dt;
        p.whirlwindTick -= dt;
        if (p.whirlwindTick <= 0) {
          p.whirlwindTick = 0.14;
          window.SoltiaSound.playSlash(1, false);
          this.slashArcs.push({ x: p.x, y: p.y, angle: this.time * 12, radius: 108, sweep: 2.3, life: 0.14, maxLife: 0.14, color: "#ef4444", heavy: true });
          for (const e of this.enemies) {
            if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) <= 116) {
              this._damageEnemy(e, stats.atk * 0.92, stats.critChance, Math.atan2(e.y - p.y, e.x - p.x), 85, false);
            }
          }
        }
      }

      // Player Movement (Casting lock, Stun, Heroic Leap arc, Dash, or WASD)
      if (p.isCasting) {
        p.vx = 0;
        p.vy = 0;
        p.isMovementLocked = true;
        if (this.mouseActive) {
          this._aimAtMouse();
          p.castAngle = Math.atan2(p.dirY, p.dirX);
        }
        p.castTimer = Math.max(0, p.castTimer - dt);
        if (p.castTimer <= 0) {
          this._finishCast(stats);
        }
      } else if (p.stunTimer > 0) {
        p.vx = 0;
        p.vy = 0;
      } else if (p.jumpTimer > 0) {
        p.jumpTimer = Math.max(0, p.jumpTimer - dt);
        const prog = 1 - p.jumpTimer / 0.34;
        p.x = p.jumpStartX + (p.jumpDestX - p.jumpStartX) * prog;
        p.y = p.jumpStartY + (p.jumpDestY - p.jumpStartY) * prog;
        p.jumpZ = Math.sin(prog * Math.PI) * 90;
        if (p.jumpTimer <= 0) {
          p.jumpZ = 0;
          this._addShake(8);
          window.SoltiaSound.playShieldBash();
          this.slashArcs.push({ x: p.x, y: p.y, angle: 0, radius: 165, fullCircle: true, life: 0.3, maxLife: 0.3, color: "#ef4444", heavy: true });
          for (const e of this.enemies) {
            if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) <= 175) {
              this._damageEnemy(e, stats.atk * 2.4, stats.critChance, Math.atan2(e.y - p.y, e.x - p.x), 200, true);
              e.stunTimer = Math.max(e.stunTimer, 1.5);
            }
          }
        }
      } else if (p.dashTimer > 0) {
        p.dashTimer = Math.max(0, p.dashTimer - dt);
        this.moveEntity(p, p.dashDirX * 620 * dt, p.dashDirY * 620 * dt);
        this.afterimages.push({ x: p.x, y: p.y, vx: p.dashDirX, vy: p.dashDirY, life: 0.22, maxLife: 0.22, color: stats.cls.color });
      } else if (!p.isMovementLocked) {
        const mv = this._getMoveVector();
        if (mv.active) {
          const moveSpd = p.slowTimer > 0 ? stats.speed * 0.65 : stats.speed;
          p.vx = mv.x * moveSpd;
          p.vy = mv.y * moveSpd;
          // Free, natural 360° WASD rotation whenever mouse isn't actively aiming/clicking!
          const mouseRecentlyUsed = this.mouseDown || (this.mouseActive && (this.time - this.lastMouseMoveAt) < 0.22);
          if (!mouseRecentlyUsed) {
            p.dirX = mv.x;
            p.dirY = mv.y;
          }
          p.animWalk += dt * 13;
          this.moveEntity(p, p.vx * dt, p.vy * dt);
        } else {
          p.vx = 0;
          p.vy = 0;
        }
      } else {
        p.vx = 0;
        p.vy = 0;
      }

      // Refresh mouseWorld coordinates cleanly as camera scrolls / zooms
      if (this.mouseActive) {
        const zoom = this.getEffectiveView() === "top" ? 1.12 : 1.0;
        const hw = this.renderer.viewW / 2;
        const hh = this.renderer.viewH / 2;
        this.mouseWorldX = (this.mouseScreenX - hw) / zoom + hw + this.camX;
        this.mouseWorldY = (this.mouseScreenY - hh) / zoom + hh + this.camY;
      }

      // Smooth Camera Follow
      const maxX = Math.max(0, WORLD_W - this.renderer.viewW);
      const maxY = Math.max(0, WORLD_H - this.renderer.viewH);
      const targetCamX = Math.max(0, Math.min(maxX, p.x - this.renderer.viewW / 2));
      const targetCamY = Math.max(0, Math.min(maxY, p.y - this.renderer.viewH / 2));
      const camLerp = 1 - Math.pow(0.0005, dt);
      this.camX += (targetCamX - this.camX) * camLerp;
      this.camY += (targetCamY - this.camY) * camLerp;

      // Portals
      if (this.portalCooldown <= 0 && map.portals) {
        for (const port of map.portals) {
          const px0 = port.x * TILE_SIZE;
          const py0 = port.y * TILE_SIZE;
          const px1 = (port.x + port.w) * TILE_SIZE;
          const py1 = (port.y + port.h) * TILE_SIZE;
          if (p.x >= px0 - 10 && p.x <= px1 + 10 && p.y >= py0 - 10 && p.y <= py1 + 10) {
            if (port.action === "dungeon_picker" && this.cb.onOpenDungeonPicker) {
              this.portalCooldown = 1.25;
              p.x = (port.x + port.w) * TILE_SIZE + 26;
              p.vx = 0;
              p.vy = 0;
              this.keys = {};
              this.cb.onOpenDungeonPicker();
              return;
            }
            this.loadMap(port.targetMap, port.spawnX, port.spawnY);
            return;
          }
        }
      }

      // Wave Arena & Tiered Dungeon progression
      if (map.isWaveArena) {
        const alive = this.enemies.filter((e) => !e.dead).length;
        if (alive === 0) {
          this.waveClearTimer += dt;
          if (this.waveClearTimer >= 1.5) this.spawnNextWave();
        }
      } else if (map.isTieredDungeon) {
        const alive = this.enemies.filter((e) => !e.dead).length;
        if (alive === 0) {
          this.waveClearTimer += dt;
          if (this.waveClearTimer >= 1.5) this.spawnNextDungeonWave();
        }
      }

      // Nearby Interactable
      this.nearbyInteract = null;
      let bestDist = 72;
      if (map.npcs) {
        for (const npc of map.npcs) {
          const d = Math.hypot(p.x - npc.x * TILE_SIZE, p.y - npc.y * TILE_SIZE);
          if (d < bestDist) {
            bestDist = d;
            this.nearbyInteract = { kind: "npc", label: `[E] Bicara: ${npc.name}`, data: npc };
          }
        }
      }
      if (map.chests) {
        for (const ch of map.chests) {
          if (ch.opened) continue;
          const d = Math.hypot(p.x - ch.x * TILE_SIZE, p.y - ch.y * TILE_SIZE);
          if (d < bestDist) {
            bestDist = d;
            this.nearbyInteract = { kind: "chest", label: "[E] Buka Peti Harta", data: ch };
          }
        }
      }
      const ptx = Math.floor(p.x / TILE_SIZE);
      const pty = Math.floor(p.y / TILE_SIZE);
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const tx = ptx + ox;
          const ty = pty + oy;
          if (ty >= 0 && ty < MAP_H && tx >= 0 && tx < MAP_W && map.grid[ty][tx] === "F" && !this.nearbyInteract) {
            this.nearbyInteract = { kind: "fountain", label: "[E] Pulihkan HP & MP di Air Mancur", data: null };
          }
        }
      }

      // Update AI Allies
      this._updateAllies(dt);

      // Update Enemies
      this._updateEnemies(dt, stats);

      // Update Zones (Sanctuary, Arrow Rain, Traps, Meteors)
      this._updateZones(dt, stats);

      // Update Projectiles
      this._updateProjectiles(dt, stats);

      // Drops pickup magnet
      for (let i = this.drops.length - 1; i >= 0; i--) {
        const dr = this.drops[i];
        dr.life -= dt;
        if (dr.life <= 0) {
          this.drops.splice(i, 1);
          continue;
        }
        const d = Math.hypot(p.x - dr.x, p.y - dr.y);
        if (d < 130) {
          dr.x += ((p.x - dr.x) / Math.max(1, d)) * 340 * dt;
          dr.y += ((p.y - dr.y) / Math.max(1, d)) * 340 * dt;
        }
        if (d < 28) {
          window.SoltiaSound.playPickup();
          this.cb.onPickupDrops && this.cb.onPickupDrops(dr.items);
          this.drops.splice(i, 1);
        }
      }

      // Update zero-GC pooled particles (O(1) swap-remove)
      for (let i = this.activeParticleCount - 1; i >= 0; i--) {
        const pt = this.particlePool[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          this.activeParticleCount--;
          const last = this.particlePool[this.activeParticleCount];
          this.particlePool[this.activeParticleCount] = pt;
          this.particlePool[i] = last;
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= Math.pow(0.22, dt);
        pt.vy *= Math.pow(0.22, dt);
      }
      // Update zero-GC pooled skill ripples
      for (let i = this.activeRippleCount - 1; i >= 0; i--) {
        const rp = this.ripplePool[i];
        rp.life -= dt;
        if (rp.life <= 0) {
          this.activeRippleCount--;
          const last = this.ripplePool[this.activeRippleCount];
          this.ripplePool[this.activeRippleCount] = rp;
          this.ripplePool[i] = last;
        }
      }
      this._decay(this.floatingTexts, dt, (ft) => {
        ft.x += (ft.vx || 0) * dt;
        ft.y -= 42 * dt;
      });
      this._decay(this.slashArcs, dt);
      this._decay(this.lightnings, dt);
      this._decay(this.afterimages, dt);
    }

    _updateAllies(dt) {
      const p = this.player;
      for (let i = 0; i < this.allies.length; i++) {
        const a = this.allies[i];
        const cls = HERO_CLASSES[a.classId];
        if (a.attackTimer > 0) a.attackTimer -= dt;
        if (a.attackCd > 0) a.attackCd -= dt;
        if (a.skillCd > 0) a.skillCd -= dt;
        if (a.aegisTimer > 0) a.aegisTimer -= dt;
        if (a.blockTimer > 0) a.blockTimer = Math.max(0, a.blockTimer - dt);
        if (a.warCryTimer > 0) a.warCryTimer -= dt;
        a.vx = 0;
        a.vy = 0;

        // Find nearest live enemy
        let target = null;
        let bestD = 420;
        for (const e of this.enemies) {
          if (e.dead) continue;
          const d = Math.hypot(e.x - a.x, e.y - a.y);
          if (d < bestD) {
            bestD = d;
            target = e;
          }
        }

        // Priest AI casts long-range Divine Heal orb when player or party needs healing!
        if (a.classId === "priest" && a.skillCd <= 0) {
          if (p.hp < p.maxHp * 0.72) {
            a.skillCd = 4.6;
            const ang = Math.atan2(p.y - a.y, p.x - a.x);
            const distP = Math.max(24, Math.hypot(p.x - a.x, p.y - a.y));
            window.SoltiaSound.playHeal();
            this.projectiles.push({
              fromPlayer: true,
              kind: "divine_heal_orb",
              isHealOrb: true,
              x: a.x + Math.cos(ang) * 16,
              y: a.y + Math.sin(ang) * 16,
              vx: Math.cos(ang) * 520,
              vy: Math.sin(ang) * 520,
              radius: 11,
              explodeRadius: 110,
              maxDist: Math.min(520, distP),
              distTraveled: 0,
              healSelf: Math.round(p.maxHp * 0.25),
              healAlly: Math.round(a.maxHp * 0.25),
              color: "#4ade80",
              life: 1.0,
              hitIds: new Set()
            });
          }
        }

        const atk = (cls.baseAtk + (this.player.level - 1) * cls.atkPerLv) * 0.65;
        if (target) {
          const dx = target.x - a.x;
          const dy = target.y - a.y;
          const d = Math.hypot(dx, dy) || 1;
          a.dirX = dx / d;
          a.dirY = dy / d;
          const desiredRange = a.classId === "tanker" || a.classId === "warrior" || a.classId === "priest" ? 52 : 220;
          if (d > desiredRange) {
            a.animWalk += dt * 11;
            a.vx = a.dirX * cls.speed * 0.9;
            a.vy = a.dirY * cls.speed * 0.9;
            this.moveEntity(a, a.vx * dt, a.vy * dt);
          }
          if (a.attackCd <= 0 && d <= desiredRange + (a.classId === "priest" ? 16 : 65)) {
            a.attackCd = cls.attackCd * 1.45;
            a.attackTimer = 0.14;
            const ang = Math.atan2(dy, dx);
            if (a.classId === "tanker" || a.classId === "warrior" || a.classId === "priest") {
              this.slashArcs.push({
                x: a.x,
                y: a.y,
                angle: ang,
                radius: a.classId === "priest" ? 46 : 56,
                life: 0.14,
                maxLife: 0.14,
                color: cls.color
              });
              this._damageEnemy(target, atk, 0.08, ang, a.classId === "priest" ? 30 : 70, false);
              if (a.classId === "tanker" && a.skillCd <= 0) {
                a.skillCd = 5.0;
                a.blockTimer = 1.6;
                target.tauntTimer = 3.5;
                target.stunTimer = Math.max(target.stunTimer, 1.0);
              }
            } else {
              this.projectiles.push({
                fromPlayer: true,
                kind: a.classId === "archer" ? "arrow" : a.classId === "wizard" ? "arcane" : "holy",
                x: a.x + Math.cos(ang) * 16,
                y: a.y + Math.sin(ang) * 16,
                vx: Math.cos(ang) * 560,
                vy: Math.sin(ang) * 560,
                radius: 7,
                damage: atk,
                color: cls.color,
                life: 0.72,
                hitIds: new Set()
              });
            }
          }
        } else {
          // Follow player in crisp formation
          const formX = p.x + (i === 0 ? -58 : 58);
          const formY = p.y + 32;
          const fx = formX - a.x;
          const fy = formY - a.y;
          const fd = Math.hypot(fx, fy);
          if (fd > 22) {
            a.dirX = fx / fd;
            a.dirY = fy / fd;
            a.animWalk += dt * 10;
            const baseFollow = fd > 220 ? Math.max(cls.speed * 1.15, 190) : cls.speed * 1.15;
            const spd = Math.min(baseFollow, fd * 4);
            this.moveEntity(a, a.dirX * spd * dt, a.dirY * spd * dt);
          }
        }
      }
    }

    _updateEnemies(dt, stats) {
      const p = this.player;
      for (const e of this.enemies) {
        if (e.dead) {
          e.respawnTimer -= dt;
          if (e.respawnTimer <= 0) {
            e.dead = false;
            e.hp = e.maxHp;
            e.x = e.homeX;
            e.y = e.homeY;
            e.phase2 = false;
            e.burnTimer = 0;
            e.stunTimer = 0;
          }
          continue;
        }
        if (e.hitFlash > 0) e.hitFlash -= dt;
        if (e.slowTimer > 0) e.slowTimer -= dt;
        if (e.frozenTimer > 0) e.frozenTimer -= dt;
        if (e.tauntTimer > 0) e.tauntTimer -= dt;

        if (e.burnTimer > 0) {
          e.burnTimer -= dt;
          e.burnTick -= dt;
          if (e.burnTick <= 0) {
            e.burnTick = 0.55;
            this._damageEnemy(e, stats.atk * 0.42, 0, 0, 0, false);
            if (e.dead) continue;
          }
        }

        if (Math.abs(e.vx) > 2 || Math.abs(e.vy) > 2) {
          this.moveEntity(e, e.vx * dt, e.vy * dt);
          e.vx *= Math.pow(0.03, dt);
          e.vy *= Math.pow(0.03, dt);
        }

        if (e.stunTimer > 0) {
          e.stunTimer -= dt;
          continue;
        }

        if (e.isBoss && !e.phase2 && e.hp <= e.maxHp * 0.5) {
          e.phase2 = true;
          e.speed *= 1.25;
          window.SoltiaSound.playBossRoar();
          this._spawnText(e.x, e.y - 44, `${(e.name || "BOSS").toUpperCase()} BERINGAS!`, "#ef4444", true);
        }

        // Target player (or Tanker ally if taunted / closer!)
        let target = p;
        let isPlayer = true;
        if (this.allies.length > 0 && e.tauntTimer <= 0) {
          let best = Math.hypot(p.x - e.x, p.y - e.y);
          for (const a of this.allies) {
            const ad = Math.hypot(a.x - e.x, a.y - e.y) - (a.classId === "tanker" ? 80 : 0);
            if (ad < best) {
              best = ad;
              target = a;
              isPlayer = false;
            }
          }
        }

        const dx = target.x - e.x;
        const dy = target.y - e.y;
        const dist = Math.hypot(dx, dy) || 1;
        const spd = e.slowTimer > 0 ? e.speed * 0.5 : e.speed;

        if (e.attackCd > 0) e.attackCd -= dt;
        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) this._execEnemyAttack(e, target, isPlayer, dx, dy, dist);
          continue;
        }

        if (dist <= e.aggro) {
          if (e.isBoss) {
            if (e.attackCd <= 0) {
              e.windupTimer = 0.42;
              e.bossTurn = ((e.bossTurn || 0) + 1) % 4;
              if (e.bossSkill === "leap_aoe") {
                e.pendingSkill = e.bossTurn % 2 === 0 ? "leap_aoe" : "melee";
              } else if (e.bossSkill === "web_summon") {
                e.pendingSkill = e.bossTurn === 0 ? "summon_spider" : e.bossTurn === 2 ? "web_aoe" : "triple_orb";
              } else if (e.bossSkill === "heavy_slam") {
                e.pendingSkill = e.bossTurn % 2 === 0 ? "heavy_slam" : "melee";
              } else if (e.bossSkill === "dragon_fire") {
                e.pendingSkill = e.bossTurn % 2 === 0 ? "lava_ring" : "dragon_breath";
              } else if (e.bossSkill === "frost_storm") {
                e.pendingSkill = e.bossTurn % 2 === 0 ? "frost_storm" : "triple_orb";
              } else if (e.bossSkill === "abyss_lord") {
                e.pendingSkill = e.bossTurn === 0 ? "summon_shadow" : e.bossTurn === 2 ? "abyss_nova" : "radial_gale";
              } else {
                e.pendingSkill = dist < 115 ? "whirlwind" : e.phase2 ? "radial_gale" : "triple_gale";
              }
              e.attackCd = e.phase2 ? 1.45 : 1.95;
            } else if (dist > 64) {
              this.moveEntity(e, (dx / dist) * spd * dt, (dy / dist) * spd * dt);
            }
          } else if (e.ranged) {
            if (dist < 140) this.moveEntity(e, (-dx / dist) * spd * 0.65 * dt, (-dy / dist) * spd * 0.65 * dt);
            else if (dist > 250) this.moveEntity(e, (dx / dist) * spd * dt, (dy / dist) * spd * dt);
            if (e.attackCd <= 0 && dist <= 380) {
              e.windupTimer = 0.34;
              e.pendingSkill = "orb";
              e.attackCd = 1.95;
            }
          } else if (dist <= e.radius + target.radius + 16) {
            if (e.attackCd <= 0) {
              e.windupTimer = 0.28;
              e.pendingSkill = "melee";
              e.attackCd = 1.15;
            }
          } else {
            this.moveEntity(e, (dx / dist) * spd * dt, (dy / dist) * spd * dt);
          }
        }
      }
    }

    _execEnemyAttack(e, target, isPlayer, dx, dy, dist) {
      const m = this.maps[this.currentMapId];
      if (e.pendingSkill === "melee" && dist <= e.radius + target.radius + 28) {
        this._damageUnit(target, e.atk, isPlayer, e, "phys");
        if (e.onHitSlow && isPlayer) {
          target.slowTimer = Math.max(target.slowTimer || 0, e.onHitSlow);
          this._spawnText(target.x, target.y - 20, "SLOW!", "#a3e635");
        }
      } else if (e.pendingSkill === "orb") {
        const ang = Math.atan2(dy, dx);
        this.projectiles.push({
          fromPlayer: false,
          dmgKind: "mag",
          attackerLv: e.level,
          attackerAcc: e.acc,
          slow: e.onHitSlow || 0,
          x: e.x,
          y: e.y,
          vx: Math.cos(ang) * 305,
          vy: Math.sin(ang) * 305,
          radius: 9,
          damage: e.matk || e.atk,
          color: e.projColor || "#c084fc",
          life: 2.0
        });
      } else if (e.pendingSkill === "triple_orb") {
        const baseAng = Math.atan2(dy, dx);
        for (const off of [-0.26, 0, 0.26]) {
          const a = baseAng + off;
          this.projectiles.push({
            fromPlayer: false,
            dmgKind: "mag",
            attackerLv: e.level,
            attackerAcc: e.acc,
            slow: e.onHitSlow || 0,
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 320,
            vy: Math.sin(a) * 320,
            radius: 10,
            damage: Math.round((e.matk || e.atk) * 0.9),
            color: e.projColor || e.color || "#84cc16",
            life: 2.1
          });
        }
      } else if (e.pendingSkill === "leap_aoe") {
        const lx = e.x + (dx / (dist || 1)) * Math.min(130, dist * 0.7);
        const ly = e.y + (dy / (dist || 1)) * Math.min(130, dist * 0.7);
        if (!this.isBlocked(lx, ly, e.radius * 0.7)) { e.x = lx; e.y = ly; }
        this.zones.push({
          kind: "enemy_aoe",
          x: target.x,
          y: target.y,
          radius: 105,
          life: 0.78,
          maxLife: 0.78,
          damage: Math.round(e.atk * 1.45),
          atkAcc: e.acc,
          attackerLv: e.level,
          dmgKind: "phys",
          color: "#22d3ee"
        });
        this._spawnText(e.x, e.y - 36, "LOMPATAN KRISTAL!", "#67e8f9", true);
      } else if (e.pendingSkill === "web_aoe") {
        this.zones.push({
          kind: "enemy_aoe",
          x: target.x,
          y: target.y,
          radius: 102,
          life: 0.80,
          maxLife: 0.80,
          damage: Math.round((e.matk || e.atk) * 1.25),
          atkAcc: e.acc,
          attackerLv: e.level,
          dmgKind: "mag",
          slow: 2.2,
          color: "#84cc16"
        });
      } else if (e.pendingSkill === "summon_spider" || e.pendingSkill === "summon_shadow") {
        const aliveSummons = this.enemies.filter((x) => !x.dead && x.isSummon).length;
        if (aliveSummons < 3 && m && m.isTieredDungeon && m.dungeonTier) {
          const tpl = e.pendingSkill === "summon_spider"
            ? m.dungeonTier.monsters[1] || m.dungeonTier.monsters[0]
            : m.dungeonTier.monsters[0];
          if (tpl) {
            for (const angOff of [-0.9, 0.9]) {
              const sx = e.x + Math.cos(angOff) * 68;
              const sy = e.y + Math.sin(angOff) * 68;
              if (!this.isBlocked(sx, sy, 18)) {
                this._spawnEnemy(tpl.kind || tpl.id, sx, sy, this.activeDungeonScaling, { isSummon: true, template: tpl });
              }
            }
          }
          this._spawnRipple(e.x, e.y, 120, e.color || "#a855f7", 3.5);
          this._spawnText(e.x, e.y - 36, "MEMANGGIL PASUKAN!", e.color || "#a855f7", true);
        }
      } else if (e.pendingSkill === "heavy_slam") {
        this.zones.push({
          kind: "enemy_aoe",
          x: e.x,
          y: e.y,
          radius: 145,
          life: 0.85,
          maxLife: 0.85,
          damage: Math.round(e.atk * 1.55),
          atkAcc: e.acc,
          attackerLv: e.level,
          dmgKind: "phys",
          stun: 0.65,
          color: "#f59e0b"
        });
        this._spawnText(e.x, e.y - 38, "BANTINGAN BESI!", "#fbbf24", true);
      } else if (e.pendingSkill === "dragon_breath") {
        const baseAng = Math.atan2(dy, dx);
        for (let k = -2; k <= 2; k++) {
          const a = baseAng + k * 0.14;
          this.projectiles.push({
            fromPlayer: false,
            dmgKind: "mag",
            attackerLv: e.level,
            attackerAcc: e.acc,
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 380,
            vy: Math.sin(a) * 380,
            radius: 11,
            damage: Math.round((e.matk || e.atk) * 1.1),
            color: "#f97316",
            life: 1.9
          });
        }
        this._spawnText(e.x, e.y - 38, "SEMBURAN IGNIS!", "#fb923c", true);
      } else if (e.pendingSkill === "lava_ring") {
        const targets = [target];
        if (this.allies.length > 0 && targets[0] !== this.player) targets.push(this.player);
        targets.slice(0, 2).forEach((tg) => {
          this.zones.push({
            kind: "enemy_aoe",
            x: tg.x,
            y: tg.y,
            radius: 90,
            life: 0.82,
            maxLife: 0.82,
            damage: Math.round((e.matk || e.atk) * 1.35),
            atkAcc: e.acc,
            attackerLv: e.level,
            dmgKind: "mag",
            color: "#ef4444"
          });
        });
      } else if (e.pendingSkill === "frost_storm") {
        this.zones.push({
          kind: "enemy_aoe",
          x: e.x,
          y: e.y,
          radius: 155,
          life: 0.86,
          maxLife: 0.86,
          damage: Math.round((e.matk || e.atk) * 1.35),
          atkAcc: e.acc,
          attackerLv: e.level,
          dmgKind: "mag",
          slow: 2.5,
          color: "#38bdf8"
        });
        this._spawnText(e.x, e.y - 40, "BADAI ES ABADI!", "#7dd3fc", true);
      } else if (e.pendingSkill === "abyss_nova") {
        [0, Math.PI * 0.65].forEach((off, idx) => {
          const zx = idx === 0 ? target.x : target.x + Math.cos(off) * 75;
          const zy = idx === 0 ? target.y : target.y + Math.sin(off) * 75;
          this.zones.push({
            kind: "enemy_aoe",
            x: zx,
            y: zy,
            radius: 105,
            life: 0.82,
            maxLife: 0.82,
            damage: Math.round((e.matk || e.atk) * 1.45),
            atkAcc: e.acc,
            attackerLv: e.level,
            dmgKind: "mag",
            color: "#a855f7"
          });
        });
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI * 2 * k) / 6;
          this.projectiles.push({
            fromPlayer: false,
            dmgKind: "mag",
            attackerLv: e.level,
            attackerAcc: e.acc,
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 320,
            vy: Math.sin(a) * 320,
            radius: 10,
            damage: Math.round((e.matk || e.atk) * 0.95),
            color: "#c084fc",
            life: 2.1
          });
        }
        this._spawnText(e.x, e.y - 42, "KEHANCURAN JURANG!", "#c084fc", true);
      } else if (e.pendingSkill === "whirlwind") {
        this.slashArcs.push({ x: e.x, y: e.y, angle: 0, radius: 120, fullCircle: true, life: 0.26, maxLife: 0.26, color: "#10b981", heavy: true });
        if (Math.hypot(this.player.x - e.x, this.player.y - e.y) <= 130) {
          this._damageUnit(this.player, e.atk * 1.2, true, e);
        }
      } else if (e.pendingSkill === "triple_gale" || e.pendingSkill === "radial_gale") {
        const baseAng = Math.atan2(dy, dx);
        const offs = e.pendingSkill === "radial_gale" ? [0, 0.52, -0.52, 1.04, -1.04, Math.PI] : [-0.26, 0, 0.26];
        for (const off of offs) {
          const a = baseAng + off;
          this.projectiles.push({
            fromPlayer: false,
            dmgKind: "mag",
            attackerLv: e.level,
            attackerAcc: e.acc,
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 330,
            vy: Math.sin(a) * 330,
            radius: 10,
            damage: e.matk || e.atk,
            color: e.projColor || "#34d399",
            life: 2.0
          });
        }
      }
      e.pendingSkill = null;
    }

    _updateZones(dt, stats) {
      const p = this.player;
      for (let i = this.zones.length - 1; i >= 0; i--) {
        const z = this.zones[i];
        z.life -= dt;
        if (z.kind === "enemy_aoe") {
          if (z.life <= 0) {
            this._addShake(4);
            this._burstParticles(z.x, z.y, z.color || "#ef4444", 18, 175, true);
            this.slashArcs.push({
              x: z.x,
              y: z.y,
              angle: 0,
              radius: z.radius,
              fullCircle: true,
              life: 0.24,
              maxLife: 0.24,
              color: z.color || "#ef4444",
              heavy: true
            });
            if (Math.hypot(p.x - z.x, p.y - z.y) <= z.radius + p.radius) {
              this._damageUnit(p, z.damage, true, { level: z.attackerLv || 1, acc: z.atkAcc }, z.dmgKind || "mag");
              if (z.slow) p.slowTimer = Math.max(p.slowTimer || 0, z.slow);
              if (z.stun) p.stunTimer = Math.max(p.stunTimer || 0, z.stun);
            }
            for (const a of this.allies) {
              if (Math.hypot(a.x - z.x, a.y - z.y) <= z.radius + a.radius) {
                this._damageUnit(a, z.damage, false, { level: z.attackerLv || 1, acc: z.atkAcc }, z.dmgKind || "mag");
              }
            }
            this.zones.splice(i, 1);
          }
          continue;
        }
        if (z.kind === "meteor_warn" || z.kind === "fire_warn") {
          if (z.life <= 0) {
            window.SoltiaSound.playFireball();
            this._addShake(5);
            this._burstParticles(z.x, z.y, "#f97316", 20, 180);
            this._burstParticles(z.x, z.y, "#fde047", 10, 145, true);
            this.slashArcs.push({
              x: z.x,
              y: z.y,
              angle: 0,
              radius: z.radius,
              fullCircle: true,
              life: 0.26,
              maxLife: 0.26,
              color: z.kind === "fire_warn" ? "#f97316" : "#c084fc",
              heavy: true
            });
            for (const e of this.enemies) {
              if (!e.dead && Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
                this._damageEnemy(e, z.damage, stats.critChance, Math.atan2(e.y - z.y, e.x - z.x), 140, true, "mag");
                e.burnTimer = 3.0;
                e.burnTick = 0.5;
              }
            }
            this.zones.splice(i, 1);
          }
          continue;
        }
        if (z.life <= 0) {
          this.zones.splice(i, 1);
          continue;
        }
        if (typeof z.tick === "number") {
          z.tick -= dt;
          if (z.tick <= 0) {
            if (z.kind === "sanctuary") {
              z.tick = 0.5;
              this._burstParticles(
                z.x + (Math.random() - 0.5) * z.radius * 1.1,
                z.y + (Math.random() - 0.5) * z.radius * 1.1,
                "#fde047",
                3,
                46,
                true
              );
              if (Math.hypot(p.x - z.x, p.y - z.y) <= z.radius) {
                p.hp = Math.min(p.maxHp, p.hp + z.heal);
                this._spawnText(p.x, p.y - 24, `+${z.heal}`, "#4ade80");
              }
              for (const a of this.allies) {
                if (Math.hypot(a.x - z.x, a.y - z.y) <= z.radius) {
                  a.hp = Math.min(a.maxHp, a.hp + z.heal);
                  this._spawnText(a.x, a.y - 20, `+${z.heal}`, "#4ade80");
                }
              }
            } else if (z.kind === "arrow_rain") {
              z.tick = 0.14;
              const rx = z.x + (Math.random() - 0.5) * z.radius * 1.4;
              const ry = z.y + (Math.random() - 0.5) * z.radius * 1.4;
              this._burstParticles(rx, ry, "#34d399", 6, 80);
              for (const e of this.enemies) {
                if (!e.dead && Math.hypot(e.x - z.x, e.y - z.y) <= z.radius) {
                  if (Math.random() < 0.45) this._damageEnemy(e, z.damage, stats.critChance, Math.PI / 2, 20, false);
                }
              }
            } else if (z.kind === "trap") {
              z.tick = 0.45;
              for (const e of this.enemies) {
                if (!e.dead && Math.hypot(e.x - z.x, e.y - z.y) <= z.radius) {
                  this._damageEnemy(e, z.damage, stats.critChance, 0, 10, false);
                  e.slowTimer = 1.8;
                }
              }
            }
          }
        }
      }
    }

    _updateProjectiles(dt, stats) {
      const p = this.player;
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.life -= dt;

        // Subtle homing assist for Wizard / Priest bolts!
        if (pr.homing && pr.fromPlayer) {
          let best = null;
          let bd = 190;
          for (const e of this.enemies) {
            if (e.dead) continue;
            const d = Math.hypot(e.x - pr.x, e.y - pr.y);
            if (d < bd) {
              bd = d;
              best = e;
            }
          }
          if (best) {
            const curSpd = Math.hypot(pr.vx, pr.vy);
            const desired = Math.atan2(best.y - pr.y, best.x - pr.x);
            pr.vx += (Math.cos(desired) * curSpd - pr.vx) * Math.min(1, dt * 8);
            pr.vy += (Math.sin(desired) * curSpd - pr.vy) * Math.min(1, dt * 8);
          }
        }

        const stepX = pr.vx * dt;
        const stepY = pr.vy * dt;
        pr.x += stepX;
        pr.y += stepY;
        pr.distTraveled = (pr.distTraveled || 0) + Math.hypot(stepX, stepY);

        const overRange = pr.maxDist && pr.distTraveled >= pr.maxDist;
        if (overRange || pr.life <= 0 || this.isBlocked(pr.x, pr.y, 4)) {
          if (pr.kind === "divine_heal_orb") this._explodeDivineHeal(pr);
          else if (pr.kind === "fireball") this._explodeFireball(pr, stats);
          else if (pr.kind === "arcane_heavy") this._explodeArcaneHeavy(pr, stats);
          this.projectiles.splice(i, 1);
          continue;
        }

        if (pr.isHealOrb) {
          if (Math.random() < 0.55) {
            this._burstParticles(pr.x, pr.y, Math.random() < 0.5 ? "#4ade80" : "#fde047", 1, 35, true);
          }
          let hitFriend = false;
          for (const a of this.allies) {
            if (Math.hypot(a.x - pr.x, a.y - pr.y) <= a.radius + pr.radius + 10) {
              hitFriend = true;
              break;
            }
          }
          if (!hitFriend && pr.distTraveled > 42 && Math.hypot(p.x - pr.x, p.y - pr.y) <= p.radius + pr.radius + 6) {
            hitFriend = true;
          }
          if (hitFriend) {
            this._explodeDivineHeal(pr);
            this.projectiles.splice(i, 1);
          }
          continue;
        }

        if (pr.fromPlayer) {
          let consumed = false;
          const seen = pr.hitTargets || pr.hitIds;
          for (const e of this.enemies) {
            if (e.dead || (seen && seen.has(e.uid))) continue;
            if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.radius + pr.radius + 4) {
              if (pr.hitTargets) pr.hitTargets.add(e.uid);
              if (pr.hitIds) pr.hitIds.add(e.uid);
              if (pr.kind === "fireball") {
                this._explodeFireball(pr, stats);
                consumed = true;
                break;
              }
              this._damageEnemy(
                e,
                pr.damage,
                stats.critChance,
                Math.atan2(pr.vy, pr.vx),
                pr.kind === "pierce_arrow" ? 160 : pr.kind === "arcane_heavy" ? 120 : 65,
                pr.kind === "pierce_arrow" || pr.kind === "cleave_wave" || pr.kind === "arcane_heavy",
                pr.dmgKind || "phys",
                null,
                pr.defPen || 0
              );
              if (pr.kind === "arcane_heavy") {
                this._explodeArcaneHeavy(pr, stats, e.uid);
                consumed = true;
                break;
              }
              if (pr.kind === "pierce_arrow") {
                this._burstParticles(e.x, e.y, "#34d399", 8, 130, true);
              }
              if (!pr.pierce) {
                consumed = true;
                break;
              }
            }
          }
          if (consumed) this.projectiles.splice(i, 1);
        } else {
          if (Math.hypot(p.x - pr.x, p.y - pr.y) <= p.radius + pr.radius) {
            this._damageUnit(p, pr.damage, true, { level: pr.attackerLv || 1, acc: pr.attackerAcc }, pr.dmgKind || "phys");
            if (pr.slow) {
              p.slowTimer = Math.max(p.slowTimer || 0, pr.slow);
              this._spawnText(p.x, p.y - 20, "SLOW!", "#a3e635");
            }
            this.projectiles.splice(i, 1);
            continue;
          }
          let hitAlly = false;
          for (const a of this.allies) {
            if (Math.hypot(a.x - pr.x, a.y - pr.y) <= a.radius + pr.radius) {
              this._damageUnit(a, pr.damage, false, { level: pr.attackerLv || 1, acc: pr.attackerAcc }, pr.dmgKind || "phys");
              hitAlly = true;
              break;
            }
          }
          if (hitAlly) this.projectiles.splice(i, 1);
        }
      }
    }

    _explodeArcaneHeavy(pr, stats, hitPrimaryUid = null) {
      const r = pr.explodeRadius || 70;
      window.SoltiaSound.playArcane();
      this._addShake(3.6);
      this._spawnRipple(pr.x, pr.y, r + 14, "#e879f9", 4.6);
      this._burstParticles(pr.x, pr.y, "#e879f9", 18, 195, true);
      this._burstParticles(pr.x, pr.y, "#fde047", 8, 145, true);
      this.slashArcs.push({ x: pr.x, y: pr.y, angle: 0, radius: r, fullCircle: true, life: 0.22, maxLife: 0.22, color: "#c084fc", heavy: true });
      for (const e of this.enemies) {
        if (e.dead || (hitPrimaryUid && e.uid === hitPrimaryUid)) continue;
        if (Math.hypot(e.x - pr.x, e.y - pr.y) <= r + e.radius) {
          this._damageEnemy(e, pr.damage * 0.72, stats.critChance, Math.atan2(e.y - pr.y, e.x - pr.x), 115, true, "mag");
        }
      }
    }

    _explodeDivineHeal(pr) {
      window.SoltiaSound.playHeal();
      const r = pr.explodeRadius || 120;
      const p = this.player;
      this._spawnRipple(pr.x, pr.y, r + 32, "#4ade80", 5.2);
      this._spawnRipple(pr.x, pr.y, r * 0.72, "#fde047", 3.6);
      this._burstParticles(pr.x, pr.y, "#4ade80", 24, 175, true);
      this._burstParticles(pr.x, pr.y, "#fde047", 14, 130, true);
      this.slashArcs.push({ x: pr.x, y: pr.y, angle: 0, radius: r, fullCircle: true, life: 0.30, maxLife: 0.30, color: "#4ade80", heavy: true });
      this.zones.push({ kind: "judgment", x: pr.x, y: pr.y, radius: r * 0.55, life: 0.36, maxLife: 0.36 });
      const healSelf = pr.healSelf || Math.round(p.maxHp * 0.35);
      const healAlly = pr.healAlly || healSelf;
      if (Math.hypot(p.x - pr.x, p.y - pr.y) <= r + p.radius) {
        p.hp = Math.min(p.maxHp, p.hp + healSelf);
        this._spawnText(p.x, p.y - 26, `+${healSelf} HP`, "#4ade80", true);
      }
      for (const a of this.allies) {
        if (Math.hypot(a.x - pr.x, a.y - pr.y) <= r + a.radius) {
          a.hp = Math.min(a.maxHp, a.hp + healAlly);
          this._burstParticles(a.x, a.y, "#4ade80", 12, 95);
          this._spawnText(a.x, a.y - 24, `+${healAlly} HP`, "#4ade80", true);
        }
      }
    }

    _explodeFireball(pr, stats) {
      window.SoltiaSound.playFireball();
      this._addShake(5);
      const r = pr.explodeRadius || 105;
      this._spawnRipple(pr.x, pr.y, r + 24, "#f97316", 5);
      this._burstParticles(pr.x, pr.y, "#f97316", 20, 175, true);
      this.slashArcs.push({ x: pr.x, y: pr.y, angle: 0, radius: r, fullCircle: true, life: 0.24, maxLife: 0.24, color: "#f97316", heavy: true });
      for (const e of this.enemies) {
        if (!e.dead && Math.hypot(e.x - pr.x, e.y - pr.y) <= r + e.radius) {
          this._damageEnemy(e, pr.damage, stats.critChance, Math.atan2(e.y - pr.y, e.x - pr.x), 140, true, "mag");
          e.burnTimer = 3.0;
          e.burnTick = 0.5;
        }
      }
    }

    _decay(arr, dt, fn) {
      for (let i = arr.length - 1; i >= 0; i--) {
        arr[i].life -= dt;
        if (arr[i].life <= 0) arr.splice(i, 1);
        else if (fn) fn(arr[i]);
      }
    }

    _spawnRipple(x, y, maxRadius, color, lineWidth = 4) {
      if (this.activeRippleCount >= 36) return;
      const rp = this.ripplePool[this.activeRippleCount++];
      rp.x = x;
      rp.y = y;
      rp.maxRadius = maxRadius;
      rp.color = color;
      rp.lineWidth = lineWidth;
      rp.life = 0.34;
      rp.maxLife = 0.34;
    }

    _burstParticles(x, y, color, count = 10, speed = 110, spark = false) {
      const avail = Math.max(0, MAX_PARTICLES - this.activeParticleCount);
      const n = Math.min(count, avail);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = speed * (0.35 + Math.random() * 0.75);
        const life = spark ? 0.18 + Math.random() * 0.18 : 0.24 + Math.random() * 0.24;
        const pt = this.particlePool[this.activeParticleCount++];
        pt.x = x;
        pt.y = y;
        pt.vx = Math.cos(a) * s;
        pt.vy = Math.sin(a) * s;
        pt.color = color;
        pt.size = spark ? 2.4 + Math.random() * 2.2 : 3 + Math.random() * 3.5;
        pt.life = life;
        pt.maxLife = life;
        pt.spark = spark;
      }
    }

    _spawnText(x, y, text, color, big = false) {
      if (this.floatingTexts.length > 48) this.floatingTexts.shift();
      const maxLife = big ? 0.95 : 0.74;
      this.floatingTexts.push({ x, y, vx: (Math.random() - 0.5) * 20, text, color, big, life: maxLife, maxLife });
    }
  }

  window.SoltiaRPGEngine = SoltiaRPGEngine;
})();
