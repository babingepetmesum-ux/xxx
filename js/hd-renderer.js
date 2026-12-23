(function () {
  const { TILE_SIZE, MAP_W, MAP_H, HERO_CLASSES, ELEMENTS } = window.SoltiaWorld;
  const WORLD_W = MAP_W * TILE_SIZE; // 1536
  const WORLD_H = MAP_H * TILE_SIZE; // 960

  class SoltiaHDRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
      this.terrainCache = new Map();
      this.classParts = {};
      this.propCache = {};
      this.ambientMotes = Array.from({ length: 28 }, (_, i) => ({
        x: ((i * 197 + 43) % WORLD_W),
        y: ((i * 313 + 71) % WORLD_H),
        r: 1.4 + (i % 3) * 0.85,
        phase: i * 1.17,
        speed: 9 + (i % 5) * 4
      }));
      this._preloadClassSprites();
      this._bakeClassProps();
      this.dpr = 1;
      this.viewW = 1280;
      this.viewH = 720;
      this.resize(1280, 720);
    }

    _preloadClassSprites() {
      // Modular semi-chibi 1:3.5 parts used strictly inside Canvas Arena
      const partDefs = {
        tanker:  { torso: "assets/tanker_part_torso.png",  headFront: "assets/tanker_part_head_front.png",  headSide: "assets/tanker_part_head_side.png",  headBack: "assets/tanker_part_head_back.png",  weapon: "assets/tanker_part_sword.png",  shield: "assets/tanker_part_shield.png", cape: "assets/tanker_part_cape.png" },
        archer:  { torso: "assets/archer_part_torso.png",  headFront: "assets/archer_part_head_front.png",  headSide: "assets/archer_part_head_side.png",  headBack: "assets/archer_part_head_back.png",  weapon: "assets/archer_part_bow.png" },
        warrior: { torso: "assets/warrior_part_torso.png", headFront: "assets/warrior_part_head_front.png", headSide: "assets/warrior_part_head_side.png", headBack: "assets/warrior_part_head_back.png", weapon: "assets/warrior_part_sword.png" },
        wizard:  { torso: "assets/wizard_part_torso.png",  headFront: "assets/wizard_part_head_front.png",  headSide: "assets/wizard_part_head_side.png",  headBack: "assets/wizard_part_head_back.png",  weapon: "assets/wizard_part_staff.png" },
        priest:  { torso: "assets/priest_part_torso.png",  headFront: "assets/priest_part_head_front.png",  headSide: "assets/priest_part_head_side.png",  headBack: "assets/priest_part_head_back.png",  weapon: "assets/priest_part_scepter.png" }
      };
      for (const [clsId, files] of Object.entries(partDefs)) {
        this.classParts[clsId] = {};
        for (const [k, src] of Object.entries(files)) {
          const im = new Image();
          im.decoding = "async";
          im.src = src;
          this.classParts[clsId][k] = im;
        }
      }

      // Normal-proportion 1:7 heroic illustrations used strictly inside Status / Panel RPG
      this.statusPortraits = {};
      for (const [clsId, cls] of Object.entries(HERO_CLASSES)) {
        const src = cls.visuals && cls.visuals.statusPortrait;
        if (!src) continue;
        const im = new Image();
        im.decoding = "async";
        im.src = src;
        this.statusPortraits[clsId] = im;
      }
    }

    _bakeClassProps() {
      // Pre-bake high-detail 2x resolution weapons once onto offscreen canvases (zero per-frame gradient cost!)
      const make = (w, h, drawFn) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const g = c.getContext("2d");
        drawFn(g, w, h);
        return c;
      };

      // Tanker Default Cel-Shaded Rune Broadsword (96x32)
      this.propCache.tankerSword = make(96, 32, (g) => {
        g.translate(10, 16);
        g.fillStyle = "#451a03";
        g.strokeStyle = "#0f172a";
        g.lineWidth = 2;
        g.fillRect(-8, -3, 12, 6);
        g.strokeRect(-8, -3, 12, 6);
        g.fillStyle = "#fbbf24";
        g.fillRect(2, -10, 5, 20);
        g.strokeRect(2, -10, 5, 20);
        const bg = g.createLinearGradient(7, -6, 7, 6);
        bg.addColorStop(0, "#f8fafc");
        bg.addColorStop(0.5, "#cbd5e1");
        bg.addColorStop(1, "#64748b");
        g.fillStyle = bg;
        g.beginPath();
        g.moveTo(7, -5.5);
        g.lineTo(66, -4.5);
        g.lineTo(80, 0);
        g.lineTo(66, 4.5);
        g.lineTo(7, 5.5);
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = "#38bdf8";
        g.fillRect(14, -1.3, 44, 2.6);
      });

      // Warrior Dragon-Slayer Greatsword (116x40)
      this.propCache.greatsword = make(116, 40, (g) => {
        const cy = 20;
        const bg = g.createLinearGradient(18, 10, 18, 30);
        bg.addColorStop(0, "#f8fafc");
        bg.addColorStop(0.45, "#cbd5e1");
        bg.addColorStop(0.55, "#64748b");
        bg.addColorStop(1, "#334155");
        g.fillStyle = bg;
        g.strokeStyle = "#0f172a";
        g.lineWidth = 2.4;
        g.beginPath();
        g.moveTo(22, cy - 8);
        g.lineTo(94, cy - 5);
        g.lineTo(112, cy);
        g.lineTo(94, cy + 5);
        g.lineTo(22, cy + 8);
        g.closePath();
        g.fill();
        g.stroke();
        // Glowing crimson fuller rune
        g.strokeStyle = "#ef4444";
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(28, cy);
        g.lineTo(86, cy);
        g.stroke();
        // Ornate gold crossguard & pommel
        g.fillStyle = "#f59e0b";
        g.strokeStyle = "#451a03";
        g.lineWidth = 2;
        g.fillRect(16, cy - 15, 8, 30);
        g.strokeRect(16, cy - 15, 8, 30);
        g.fillStyle = "#78350f";
        g.fillRect(4, cy - 3.5, 12, 7);
        g.fillStyle = "#fbbf24";
        g.beginPath();
        g.arc(4, cy, 4.5, 0, Math.PI * 2);
        g.fill();
      });

      // Wizard Crescent Arcane Staff (96x44)
      this.propCache.wizardStaff = make(96, 44, (g) => {
        const sg = g.createLinearGradient(0, 18, 80, 26);
        sg.addColorStop(0, "#78350f");
        sg.addColorStop(0.5, "#d97706");
        sg.addColorStop(1, "#fde047");
        g.strokeStyle = "#1e1b4b";
        g.lineWidth = 8;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(8, 26);
        g.lineTo(66, 20);
        g.stroke();
        g.strokeStyle = sg;
        g.lineWidth = 4.6;
        g.stroke();
        // Golden crescent moon cradle
        g.strokeStyle = "#facc15";
        g.lineWidth = 4;
        g.beginPath();
        g.arc(74, 20, 12, 0.75, 4.0);
        g.stroke();
        // Crystal mana orb
        const og = g.createRadialGradient(75, 18, 1, 76, 20, 9);
        og.addColorStop(0, "#ffffff");
        og.addColorStop(0.35, "#38bdf8");
        og.addColorStop(0.8, "#a855f7");
        og.addColorStop(1, "rgba(168,85,247,0)");
        g.fillStyle = og;
        g.beginPath();
        g.arc(76, 20, 10, 0, Math.PI * 2);
        g.fill();
      });

      // Priest Solar Sun-Cross Scepter (96x48)
      this.propCache.priestStaff = make(96, 48, (g) => {
        g.strokeStyle = "#78350f";
        g.lineWidth = 7.5;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(8, 28);
        g.lineTo(66, 22);
        g.stroke();
        g.strokeStyle = "#facc15";
        g.lineWidth = 4.5;
        g.stroke();
        // Golden angel wings on cross
        g.fillStyle = "#fef9c3";
        g.strokeStyle = "#ca8a04";
        g.lineWidth = 1.8;
        for (const dy of [-1, 1]) {
          g.beginPath();
          g.moveTo(64, 22);
          g.quadraticCurveTo(56, 22 + dy * 17, 74, 22 + dy * 14);
          g.quadraticCurveTo(68, 22 + dy * 7, 64, 22);
          g.fill();
          g.stroke();
        }
        // Sun-Cross & radiant sapphire core
        g.fillStyle = "#fde047";
        g.fillRect(68, 8, 6, 28);
        g.strokeRect(68, 8, 6, 28);
        g.fillRect(59, 19, 24, 6);
        g.strokeRect(59, 19, 24, 6);
        g.fillStyle = "#38bdf8";
        g.beginPath();
        g.arc(71, 22, 4.2, 0, Math.PI * 2);
        g.fill();
      });
    }

    resize(cssWidth, cssHeight) {
      // Clamp DPR to 2 for sharp Retina/4K visuals without blowing up GPU fill-rate
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(640, Math.round(cssWidth));
      const h = Math.max(360, Math.round(cssHeight));
      if (this.viewW === w && this.viewH === h && this.dpr === dpr) return;
      this.viewW = w;
      this.viewH = h;
      this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }

    _hash(tx, ty) {
      let n = (tx * 374761393 + ty * 668265263) ^ 0x5bf03635;
      n = (n ^ (n >> 13)) * 1274126177;
      return ((n ^ (n >> 16)) >>> 0) / 4294967295;
    }

    _getOrBakeTerrain(map) {
      if (this.terrainCache.has(map.id)) {
        return this.terrainCache.get(map.id);
      }

      const off = document.createElement("canvas");
      off.width = WORLD_W;
      off.height = WORLD_H;
      const g = off.getContext("2d", { alpha: false });
      const theme = map.theme;

      // 1. Seamless Ambient Base Gradient (eliminates flat checkerboard seams!)
      if (theme === "village" || theme === "forest") {
        const bg = g.createRadialGradient(WORLD_W * 0.5, WORLD_H * 0.45, 80, WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W * 0.72);
        bg.addColorStop(0, theme === "village" ? "#26684a" : "#1d523c");
        bg.addColorStop(0.6, theme === "village" ? "#1d543c" : "#153f2d");
        bg.addColorStop(1, theme === "village" ? "#133b2a" : "#0e2b1f");
        g.fillStyle = bg;
      } else if (theme === "arena") {
        const bg = g.createRadialGradient(WORLD_W * 0.5, WORLD_H * 0.5, 90, WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W * 0.65);
        bg.addColorStop(0, "#3b4254");
        bg.addColorStop(0.55, "#282e3d");
        bg.addColorStop(1, "#141822");
        g.fillStyle = bg;
      } else if (theme === "cave") {
        const bg = g.createRadialGradient(WORLD_W * 0.5, WORLD_H * 0.5, 100, WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W * 0.7);
        bg.addColorStop(0, "#232a3a");
        bg.addColorStop(0.65, "#161b26");
        bg.addColorStop(1, "#0b0e15");
        g.fillStyle = bg;
      } else {
        const bg = g.createRadialGradient(WORLD_W * 0.5, WORLD_H * 0.5, 90, WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W * 0.68);
        bg.addColorStop(0, "#2b3346");
        bg.addColorStop(0.6, "#1e2434");
        bg.addColorStop(1, "#111622");
        g.fillStyle = bg;
      }
      g.fillRect(0, 0, WORLD_W, WORLD_H);

      // Organic scattered sunlit glades, meadow moss, cavern veins & sandstone wear (world-space, ZERO 48px grid repeat!)
      if (theme === "village" || theme === "forest") {
        // Big sunlit dappled meadow pools & shadowy groves
        for (let i = 0; i < 42; i++) {
          const mx = this._hash(i, 101) * WORLD_W;
          const my = this._hash(i, 211) * WORLD_H;
          const mr = 46 + this._hash(i, 307) * 78;
          g.fillStyle = i % 3 === 0
            ? (theme === "village" ? "rgba(74, 222, 128, 0.09)" : "rgba(52, 211, 153, 0.08)")
            : "rgba(6, 55, 36, 0.16)";
          g.beginPath(); g.ellipse(mx, my, mr, mr * 0.72, this._hash(i, 17) * 3, 0, Math.PI * 2); g.fill();
        }
        // Varied sparse wild grass tufts & flowers on walkable terrain
        for (let i = 0; i < 150; i++) {
          const rx = 24 + this._hash(i, 401) * (WORLD_W - 48);
          const ry = 24 + this._hash(i, 503) * (WORLD_H - 48);
          const tx = Math.floor(rx / TILE_SIZE);
          const ty = Math.floor(ry / TILE_SIZE);
          const tile = map.grid[ty] && map.grid[ty][tx];
          if (tile !== "." && tile !== ",") continue;
          g.strokeStyle = tile === "," ? "rgba(52, 211, 153, 0.34)" : "rgba(134, 239, 172, 0.34)";
          g.lineWidth = 1.6; g.lineCap = "round";
          g.beginPath();
          g.moveTo(rx, ry); g.quadraticCurveTo(rx - 3, ry - 6, rx - 5, ry - 8);
          g.moveTo(rx, ry); g.quadraticCurveTo(rx + 1, ry - 8, rx + 2, ry - 10);
          g.moveTo(rx + 3, ry); g.quadraticCurveTo(rx + 6, ry - 5, rx + 8, ry - 7);
          g.stroke();
          if (i % 5 === 0) {
            g.fillStyle = i % 15 === 0 ? "#fde047" : i % 10 === 0 ? "#f9a8d4" : "#e0f2fe";
            g.beginPath(); g.arc(rx + 7, ry - 2, 2.4, 0, Math.PI * 2); g.fill();
            g.fillStyle = "#f59e0b";
            g.beginPath(); g.arc(rx + 7, ry - 2, 0.9, 0, Math.PI * 2); g.fill();
          }
        }
      } else {
        for (let ty = 0; ty < MAP_H; ty++) {
          for (let tx = 0; tx < MAP_W; tx++) {
            const ch = map.grid[ty][tx];
            const px = tx * TILE_SIZE;
            const py = ty * TILE_SIZE;
            if (theme === "cave" || theme === "arena" || theme === "ruins" || theme === "sanctum") {
              // Procedural Dungeon/Colosseum Stone Slabs (varied fractures, bevels & mossy cracks — ZERO grid lines!)
              if (ch === ".") {
                const subW = TILE_SIZE / 2;
                const subH = TILE_SIZE / 2;
                for (let sr = 0; sr < 2; sr++) {
                  for (let sc = 0; sc < 2; sc++) {
                    const sx = px + sc * subW + (sr % 2 === 1 && sc === 0 ? 3 : 1);
                    const sy = py + sr * subH + 1;
                    const sw = subW - 2.5;
                    const sh = subH - 2.5;
                    const st = this._hash(tx * 11 + sc * 5, ty * 17 + sr * 7);
                    const sg = g.createLinearGradient(sx, sy, sx + sw, sy + sh);
                    if (theme === "arena") {
                      sg.addColorStop(0, st > 0.6 ? "#434c60" : st > 0.25 ? "#384152" : "#2e3646");
                      sg.addColorStop(1, "#222836");
                    } else if (theme === "cave") {
                      sg.addColorStop(0, st > 0.5 ? "#283040" : "#1f2634");
                      sg.addColorStop(1, "#141923");
                    } else {
                      sg.addColorStop(0, st > 0.5 ? "#333c4e" : "#293141");
                      sg.addColorStop(1, "#1d2330");
                    }
                    g.fillStyle = sg;
                    g.beginPath(); g.roundRect(sx, sy, sw, sh, 2.5); g.fill();
                    // Bevel edge: top-left highlight & bottom-right recessed mortar
                    g.fillStyle = "rgba(255, 255, 255, 0.08)";
                    g.fillRect(sx + 1, sy + 1, sw - 2, 1.5);
                    g.fillStyle = "rgba(0, 0, 0, 0.28)";
                    g.fillRect(sx + 1, sy + sh - 1.5, sw - 2, 1.5);
                    // Procedural hairline stone fracture + sparse creeping moss
                    if (st > 0.72) {
                      g.strokeStyle = "rgba(10, 14, 22, 0.55)";
                      g.lineWidth = 1.1;
                      g.beginPath();
                      g.moveTo(sx + 4, sy + 4);
                      g.lineTo(sx + sw * 0.52, sy + sh * 0.55);
                      g.lineTo(sx + sw * 0.78, sy + sh - 4);
                      g.stroke();
                    } else if (st < 0.14) {
                      g.fillStyle = theme === "cave" ? "rgba(34, 211, 238, 0.12)" : "rgba(52, 211, 153, 0.14)";
                      g.beginPath(); g.arc(sx + sw * 0.7, sy + sh * 0.3, 3, 0, Math.PI * 2); g.fill();
                    }
                  }
                }
              }
            }
          }
        }
      }

      // 2. Cobblestone Plazas, Running-Bond Flagstones, Bridges & Basins (NO blocky checker squares!)
      for (let ty = 0; ty < MAP_H; ty++) {
        for (let tx = 0; tx < MAP_W; tx++) {
          const ch = map.grid[ty][tx];
          const px = tx * TILE_SIZE;
          const py = ty * TILE_SIZE;
          const r1 = this._hash(tx * 7, ty * 13);

          if (ch === "=" || ch === "F") {
            if (theme === "forest") {
              // Weathered Oak Timber Bridge Planks over river
              g.fillStyle = "rgba(0,0,0,0.35)";
              g.fillRect(px, py + TILE_SIZE - 4, TILE_SIZE, 6);
              for (let i = 0; i < 4; i++) {
                const plankY = py + i * 12 + 1;
                const pg = g.createLinearGradient(px, plankY, px + TILE_SIZE, plankY + 10);
                pg.addColorStop(0, i % 2 === 0 ? "#92400e" : "#78350f");
                pg.addColorStop(1, "#5c280a");
                g.fillStyle = pg;
                g.beginPath(); g.roundRect(px + 2, plankY, TILE_SIZE - 4, 10, 2); g.fill();
                g.strokeStyle = "#291205"; g.lineWidth = 1.2; g.stroke();
              }
              // Bridge rope & railing posts
              g.fillStyle = "#b45309";
              g.fillRect(px + 1, py, 4, TILE_SIZE);
              g.fillRect(px + TILE_SIZE - 5, py, 4, TILE_SIZE);
            } else if (theme === "cave") {
              // Chiseled cavern slate walkway with subtle blue rim sheen
              g.fillStyle = "rgba(51, 65, 85, 0.35)";
              g.beginPath(); g.roundRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4, 7); g.fill();
              g.strokeStyle = "rgba(148, 163, 184, 0.14)";
              g.lineWidth = 1.2;
              g.strokeRect(px + 5, py + 5, TILE_SIZE - 10, TILE_SIZE / 2 - 6);
            } else {
              // Staggered Hand-Laid Running-Bond Cobblestones / Imperial Flagstones
              const isArena = theme === "arena" || theme === "sanctum";
              const isVillage = theme === "village";
              // Base mortar bed
              g.fillStyle = isArena ? "#1e2432" : isVillage ? "#27303f" : "#222938";
              g.fillRect(px, py, TILE_SIZE, TILE_SIZE);

              // Draw 2 rows x 2 staggered beveled pavers per tile
              const rows = 2;
              const cols = 2;
              const bw = TILE_SIZE / cols;
              const bh = TILE_SIZE / rows;
              for (let r = 0; r < rows; r++) {
                const xShift = (r % 2) * (bw * 0.45);
                for (let c = -1; c <= cols; c++) {
                  const bx = px + c * bw + xShift;
                  const by = py + r * bh;
                  if (bx + bw <= px || bx >= px + TILE_SIZE) continue;
                  const sx = Math.max(px + 1.5, bx + 1.5);
                  const sw = Math.min(px + TILE_SIZE - 1.5, bx + bw - 1.5) - sx;
                  if (sw < 4) continue;
                  const tint = this._hash(tx * 5 + c, ty * 7 + r);
                  const sg = g.createLinearGradient(sx, by, sx, by + bh);
                  if (isArena) {
                    sg.addColorStop(0, tint > 0.5 ? "#576178" : "#4b556b");
                    sg.addColorStop(1, "#353d4f");
                  } else if (isVillage) {
                    sg.addColorStop(0, tint > 0.5 ? "#5c667a" : "#4c5669");
                    sg.addColorStop(1, "#374051");
                  } else {
                    sg.addColorStop(0, tint > 0.5 ? "#434e63" : "#384254");
                    sg.addColorStop(1, "#272f3d");
                  }
                  g.fillStyle = sg;
                  g.beginPath(); g.roundRect(sx, by + 1.5, sw, bh - 3, 3.5); g.fill();
                  // Specular upper bevel rim & lower mortar crease
                  g.fillStyle = "rgba(255, 255, 255, 0.13)";
                  g.fillRect(sx + 2, by + 2.5, Math.max(1, sw - 4), 2);
                  g.fillStyle = "rgba(0, 0, 0, 0.32)";
                  g.fillRect(sx + 2, by + bh - 3.5, Math.max(1, sw - 4), 1.8);
                  if (tint > 0.78 && sw > 12) {
                    g.strokeStyle = "rgba(10, 15, 24, 0.45)";
                    g.lineWidth = 1;
                    g.beginPath(); g.moveTo(sx + 4, by + 4); g.lineTo(sx + sw * 0.65, by + bh - 5); g.stroke();
                  }
                }
              }
              // Occasional moss tuft in mortar cracks
              if ((isVillage || theme === "ruins" || theme === "arena") && r1 > 0.74) {
                g.fillStyle = "rgba(34, 197, 94, 0.22)";
                g.beginPath(); g.arc(px + 10 + r1 * 24, py + 24, 3.2, 0, Math.PI * 2); g.fill();
              }
            }
          } else if (ch === "~") {
            // Deep cerulean water / glowing arcane pool with bank trim
            const wg = g.createLinearGradient(px, py, px, py + TILE_SIZE);
            if (theme === "cave") {
              wg.addColorStop(0, "#083344"); wg.addColorStop(1, "#0e7490");
            } else if (theme === "arena" || theme === "sanctum") {
              wg.addColorStop(0, "#0c1b36"); wg.addColorStop(1, "#0369a1");
            } else {
              wg.addColorStop(0, "#0369a1"); wg.addColorStop(1, "#075985");
            }
            g.fillStyle = wg;
            g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            // Shoreline stone rim on neighbors
            g.strokeStyle = theme === "arena" || theme === "sanctum" ? "rgba(251, 191, 36, 0.45)" : "rgba(186, 230, 253, 0.28)";
            g.lineWidth = 2.5;
            if (ty > 0 && map.grid[ty - 1][tx] !== "~") { g.beginPath(); g.moveTo(px, py + 1.5); g.lineTo(px + TILE_SIZE, py + 1.5); g.stroke(); }
            if (ty < MAP_H - 1 && map.grid[ty + 1][tx] !== "~") { g.beginPath(); g.moveTo(px, py + TILE_SIZE - 1.5); g.lineTo(px + TILE_SIZE, py + TILE_SIZE - 1.5); g.stroke(); }
            if (tx > 0 && map.grid[ty][tx - 1] !== "~") { g.beginPath(); g.moveTo(px + 1.5, py); g.lineTo(px + 1.5, py + TILE_SIZE); g.stroke(); }
            if (tx < MAP_W - 1 && map.grid[ty][tx + 1] !== "~") { g.beginPath(); g.moveTo(px + TILE_SIZE - 1.5, py); g.lineTo(px + TILE_SIZE - 1.5, py + TILE_SIZE); g.stroke(); }
          }
        }
      }

      // 3. Baked Epic Arena / Sanctum Mandala Floor Art (before foreground props!)
      if (map.id === "wave_arena" || map.id === "guardian_sanctum") {
        const cx = WORLD_W / 2;
        const cy = WORLD_H / 2;
        const isArena = map.id === "wave_arena";
        const ringCol = isArena ? "#f59e0b" : "#10b981";
        g.save();
        // Ornate carved stone plinth ring border around inner dais
        if (isArena) {
          g.strokeStyle = "rgba(245, 158, 11, 0.35)";
          g.lineWidth = 5;
          g.strokeRect(6 * TILE_SIZE + 3, 5 * TILE_SIZE + 3, 20 * TILE_SIZE - 6, 10 * TILE_SIZE - 6);
          g.strokeStyle = "rgba(254, 243, 199, 0.16)";
          g.lineWidth = 1.5;
          g.strokeRect(6 * TILE_SIZE + 10, 5 * TILE_SIZE + 10, 20 * TILE_SIZE - 20, 10 * TILE_SIZE - 20);
        }

        // Grand concentric solstice circles & inlaid brass radial compass
        g.globalAlpha = 0.24;
        g.strokeStyle = ringCol;
        g.lineWidth = 5;
        g.beginPath(); g.arc(cx, cy, 224, 0, Math.PI * 2); g.stroke();
        g.lineWidth = 2.5;
        g.beginPath(); g.arc(cx, cy, 202, 0, Math.PI * 2); g.stroke();
        g.lineWidth = 4;
        g.beginPath(); g.arc(cx, cy, 134, 0, Math.PI * 2); g.stroke();

        // 12 zodiac / Solstice radial spokes & diamond rune markers
        for (let i = 0; i < 12; i++) {
          const a = (Math.PI * 2 * i) / 12;
          g.beginPath();
          g.moveTo(cx + Math.cos(a) * 136, cy + Math.sin(a) * 136);
          g.lineTo(cx + Math.cos(a) * 202, cy + Math.sin(a) * 202);
          g.stroke();
          g.fillStyle = ringCol;
          const rx = cx + Math.cos(a) * 213;
          const ry = cy + Math.sin(a) * 213;
          g.beginPath();
          g.moveTo(rx, ry - 6); g.lineTo(rx + 6, ry); g.lineTo(rx, ry + 6); g.lineTo(rx - 6, ry);
          g.closePath();
          g.fill();
        }
        g.restore();
      }

      // 3b. Ambient Occlusion Shadows along ALL wall/obstacle-floor junctions (2.5D depth grounding!)
      const isSolidTile = (c) => c === "#" || c === "+" || c === "H";
      for (let ty = 0; ty < MAP_H; ty++) {
        for (let tx = 0; tx < MAP_W; tx++) {
          const ch = map.grid[ty][tx];
          if (isSolidTile(ch)) continue;
          const px = tx * TILE_SIZE;
          const py = ty * TILE_SIZE;
          // North solid casts deep 2.5D drop shadow southward
          if (ty > 0 && isSolidTile(map.grid[ty - 1][tx])) {
            const ao = g.createLinearGradient(px, py, px, py + 20);
            ao.addColorStop(0, "rgba(4, 7, 14, 0.56)");
            ao.addColorStop(1, "rgba(4, 7, 14, 0)");
            g.fillStyle = ao;
            g.fillRect(px, py, TILE_SIZE, 20);
          }
          // West solid casts soft AO eastward
          if (tx > 0 && isSolidTile(map.grid[ty][tx - 1])) {
            const ao = g.createLinearGradient(px, py, px + 14, py);
            ao.addColorStop(0, "rgba(4, 7, 14, 0.42)");
            ao.addColorStop(1, "rgba(4, 7, 14, 0)");
            g.fillStyle = ao;
            g.fillRect(px, py, 14, TILE_SIZE);
          }
          // East solid casts soft AO westward
          if (tx < MAP_W - 1 && isSolidTile(map.grid[ty][tx + 1])) {
            const ao = g.createLinearGradient(px + TILE_SIZE, py, px + TILE_SIZE - 14, py);
            ao.addColorStop(0, "rgba(4, 7, 14, 0.40)");
            ao.addColorStop(1, "rgba(4, 7, 14, 0)");
            g.fillStyle = ao;
            g.fillRect(px + TILE_SIZE - 14, py, 14, TILE_SIZE);
          }
          // South solid casts crisp base contact AO northward
          if (ty < MAP_H - 1 && isSolidTile(map.grid[ty + 1][tx])) {
            const ao = g.createLinearGradient(px, py + TILE_SIZE, px, py + TILE_SIZE - 10);
            ao.addColorStop(0, "rgba(4, 7, 14, 0.36)");
            ao.addColorStop(1, "rgba(4, 7, 14, 0)");
            g.fillStyle = ao;
            g.fillRect(px, py + TILE_SIZE - 10, TILE_SIZE, 10);
          }
        }
      }

      // 4. Cohesive Multi-Tile 2.5D Village Buildings ("H" merged clusters!)
      const visitedH = new Set();
      for (let ty = 0; ty < MAP_H; ty++) {
        for (let tx = 0; tx < MAP_W; tx++) {
          if (map.grid[ty][tx] !== "H" || visitedH.has(`${tx},${ty}`)) continue;
          // Find contiguous rectangle of "H"
          let bw = 0;
          while (tx + bw < MAP_W && map.grid[ty][tx + bw] === "H" && !visitedH.has(`${tx + bw},${ty}`)) bw++;
          let bh = 0;
          outer: while (ty + bh < MAP_H) {
            for (let dx = 0; dx < bw; dx++) {
              if (map.grid[ty + bh][tx + dx] !== "H") break outer;
            }
            bh++;
          }
          for (let dy = 0; dy < bh; dy++) {
            for (let dx = 0; dx < bw; dx++) visitedH.add(`${tx + dx},${ty + dy}`);
          }

          const bx = tx * TILE_SIZE;
          const by = ty * TILE_SIZE;
          const pw = bw * TILE_SIZE;
          const ph = bh * TILE_SIZE;
          const roofVariant = (tx + ty) % 3;
          const roofTop = roofVariant === 0 ? "#c2410c" : roofVariant === 1 ? "#1d4ed8" : "#991b1b";
          const roofBot = roofVariant === 0 ? "#7c2d12" : roofVariant === 1 ? "#1e3a8a" : "#450a0a";

          // Ground drop shadow
          g.fillStyle = "rgba(0, 0, 0, 0.42)";
          g.beginPath(); g.roundRect(bx + 10, by + 12, pw, ph, 8); g.fill();

          // Warm Stucco & Timber Front Facade (bottom 45%)
          const wallY = by + ph * 0.48;
          const wallH = ph * 0.52;
          g.fillStyle = "#e2e8f0";
          g.fillRect(bx + 4, wallY, pw - 8, wallH);
          // Stone foundation skirt
          g.fillStyle = "#475569";
          g.fillRect(bx + 4, by + ph - 16, pw - 8, 16);
          // Dark oak timber posts & horizontal lintel
          g.fillStyle = "#451a03";
          g.fillRect(bx + 4, wallY, pw - 8, 6);
          g.fillRect(bx + 4, wallY, 7, wallH);
          g.fillRect(bx + pw - 11, wallY, 7, wallH);
          g.fillRect(bx + pw * 0.5 - 3, wallY, 6, wallH);

          // Center Arched Wooden Double Door + Brass Lantern glow
          const doorX = bx + pw * 0.5 - 16;
          const doorY = by + ph - 36;
          g.fillStyle = "rgba(251, 191, 36, 0.18)";
          g.beginPath(); g.ellipse(bx + pw * 0.5, by + ph + 2, 34, 12, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#78350f";
          g.strokeStyle = "#1c1917"; g.lineWidth = 2;
          g.beginPath(); g.roundRect(doorX, doorY, 32, 36, [12, 12, 0, 0]); g.fill(); g.stroke();
          g.fillStyle = "#fbbf24";
          g.beginPath(); g.arc(doorX + 10, doorY + 20, 2, 0, Math.PI * 2); g.fill();
          g.beginPath(); g.arc(doorX + 22, doorY + 20, 2, 0, Math.PI * 2); g.fill();

          // Glowing Amber Paned Windows (left & right wings)
          for (const wx of [bx + pw * 0.22 - 12, bx + pw * 0.78 - 12]) {
            g.fillStyle = "#451a03";
            g.fillRect(wx - 2, wallY + 12, 28, 22);
            const wg = g.createRadialGradient(wx + 12, wallY + 23, 2, wx + 12, wallY + 23, 18);
            wg.addColorStop(0, "#fef9c3"); wg.addColorStop(1, "#f59e0b");
            g.fillStyle = wg;
            g.fillRect(wx + 1, wallY + 15, 22, 16);
            // Window panes
            g.strokeStyle = "#451a03"; g.lineWidth = 2;
            g.beginPath();
            g.moveTo(wx + 12, wallY + 15); g.lineTo(wx + 12, wallY + 31);
            g.moveTo(wx + 1, wallY + 23); g.lineTo(wx + 23, wallY + 23);
            g.stroke();
          }

          // Pitched Shingled 2.5D Roof (overhanging top 56%)
          const rg = g.createLinearGradient(bx, by - 12, bx, wallY + 8);
          rg.addColorStop(0, roofTop);
          rg.addColorStop(1, roofBot);
          g.fillStyle = rg;
          g.strokeStyle = "#0f172a"; g.lineWidth = 2.6;
          g.beginPath();
          g.moveTo(bx - 6, wallY + 6);
          g.lineTo(bx + 14, by - 10);
          g.lineTo(bx + pw - 14, by - 10);
          g.lineTo(bx + pw + 6, wallY + 6);
          g.closePath();
          g.fill(); g.stroke();

          // Roof Shingle Courses & Gold/Timber Ridge Beam
          g.strokeStyle = "rgba(0, 0, 0, 0.25)"; g.lineWidth = 1.6;
          for (let ry = by + 4; ry < wallY; ry += 14) {
            g.beginPath(); g.moveTo(bx + 6, ry); g.lineTo(bx + pw - 6, ry); g.stroke();
          }
          g.fillStyle = "#b45309";
          g.fillRect(bx + 12, by - 12, pw - 24, 6);
          // Stone Chimney
          g.fillStyle = "#64748b"; g.strokeStyle = "#0f172a"; g.lineWidth = 2;
          g.fillRect(bx + pw - 42, by - 22, 18, 26);
          g.strokeRect(bx + pw - 42, by - 22, 18, 26);
        }
      }

      // 5. Trees, Cave Rock Cliffs, Pillars (+), Braziers (T), Crystal Bases (C)
      for (let ty = 0; ty < MAP_H; ty++) {
        for (let tx = 0; tx < MAP_W; tx++) {
          const ch = map.grid[ty][tx];
          const px = tx * TILE_SIZE;
          const py = ty * TILE_SIZE;
          const r1 = this._hash(tx + 3, ty + 11);

          if (ch === "#") {
            if (theme === "cave") {
              // Jagged Multi-Faceted Basalt Cavern Wall + Mineral Veins
              g.fillStyle = "#090c12";
              g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
              const rockGrad = g.createLinearGradient(px, py, px + TILE_SIZE, py + TILE_SIZE);
              rockGrad.addColorStop(0, "#475569");
              rockGrad.addColorStop(0.5, "#2b3344");
              rockGrad.addColorStop(1, "#131722");
              g.fillStyle = rockGrad;
              g.beginPath();
              g.roundRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4, 8);
              g.fill();
              // Angular rocky crown facets
              g.fillStyle = "rgba(226, 232, 240, 0.14)";
              g.beginPath();
              g.moveTo(px + 6, py + 26); g.lineTo(px + 20, py + 6); g.lineTo(px + 38, py + 14); g.lineTo(px + 28, py + 32);
              g.closePath(); g.fill();
              // Subtle sapphire/gold ore vein sparkle on random cliff blocks
              if (r1 > 0.72) {
                g.strokeStyle = r1 > 0.86 ? "rgba(34, 211, 238, 0.45)" : "rgba(251, 191, 36, 0.35)";
                g.lineWidth = 1.6;
                g.beginPath(); g.moveTo(px + 12, py + 14); g.lineTo(px + 28, py + 26); g.stroke();
              }
              g.strokeStyle = "#090d14"; g.lineWidth = 2;
              g.strokeRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            } else {
              // Lush 2.5D Volumetric Multi-Lobe Tree Canopy + Cast Shadow + Gnarled Trunk
              g.fillStyle = "rgba(0, 0, 0, 0.36)";
              g.beginPath(); g.ellipse(px + 26, py + 37, 23, 12, 0, 0, Math.PI * 2); g.fill();

              // Textured trunk & root flare
              g.fillStyle = "#5c3317"; g.strokeStyle = "#291507"; g.lineWidth = 1.6;
              g.beginPath();
              g.moveTo(px + 19, py + 24); g.lineTo(px + 29, py + 24);
              g.lineTo(px + 31, py + 43); g.lineTo(px + 17, py + 43);
              g.closePath(); g.fill(); g.stroke();

              // Multi-lobed shadowed & sunlit canopy (3 overlapping organic crown puffs)
              const lobes = [
                [px + 16, py + 22, 14, "#064e3b", "#15803d"],
                [px + 32, py + 22, 14, "#064e3b", "#15803d"],
                [px + 24, py + 14, 17, "#14532d", "#22c55e"]
              ];
              for (const [lx, ly, lr, cDark, cBright] of lobes) {
                const lg = g.createRadialGradient(lx - 4, ly - 5, 2, lx, ly, lr);
                lg.addColorStop(0, cBright);
                lg.addColorStop(0.65, "#166534");
                lg.addColorStop(1, cDark);
                g.fillStyle = lg;
                g.strokeStyle = "#052e16"; g.lineWidth = 1.6;
                g.beginPath(); g.arc(lx, ly, lr, 0, Math.PI * 2); g.fill(); g.stroke();
              }
              // Top sunlit leaf cluster highlight
              g.fillStyle = "rgba(187, 247, 208, 0.28)";
              g.beginPath(); g.arc(px + 20, py + 8, 7, 0, Math.PI * 2); g.fill();
            }
          } else if (ch === "C") {
            g.fillStyle = "rgba(6, 182, 212, 0.2)";
            g.beginPath(); g.ellipse(px + 24, py + 28, 22, 14, 0, 0, Math.PI * 2); g.fill();
            g.fillStyle = "#1e293b";
            g.beginPath(); g.ellipse(px + 24, py + 30, 16, 10, 0, 0, Math.PI * 2); g.fill();
          } else if (ch === "T") {
            g.fillStyle = "rgba(0,0,0,0.48)";
            g.beginPath(); g.ellipse(px + 24, py + 30, 16, 10, 0, 0, Math.PI * 2); g.fill();
            g.fillStyle = "#334155"; g.strokeStyle = "#94a3b8"; g.lineWidth = 2;
            g.beginPath(); g.arc(px + 24, py + 24, 13, 0, Math.PI * 2); g.fill(); g.stroke();
          } else if (ch === "+") {
            // 2.5D Parapet / Colosseum Stone Wall with Deep Front Masonry + Beveled Coping Cap
            g.fillStyle = "rgba(0, 0, 0, 0.52)";
            g.fillRect(px + 2, py + 12, TILE_SIZE - 2, TILE_SIZE - 4);

            // Tall 2.5D Front Masonry Face
            const frontG = g.createLinearGradient(px, py + 14, px, py + TILE_SIZE);
            frontG.addColorStop(0, "#475569");
            frontG.addColorStop(1, "#1e293b");
            g.fillStyle = frontG;
            g.strokeStyle = "#090d14"; g.lineWidth = 2;
            g.fillRect(px + 1, py + 14, TILE_SIZE - 2, TILE_SIZE - 14);
            g.strokeRect(px + 1, py + 14, TILE_SIZE - 2, TILE_SIZE - 14);
            // Vertical fluted column ribs on front face
            g.fillStyle = "rgba(255, 255, 255, 0.08)";
            g.fillRect(px + 8, py + 17, 6, TILE_SIZE - 20);
            g.fillRect(px + 22, py + 17, 6, TILE_SIZE - 20);
            g.fillRect(px + 34, py + 17, 6, TILE_SIZE - 20);

            // Overhanging 2.5D Top Sunlit Coping Cap (protruding upward -5px for authentic depth!)
            const capG = g.createLinearGradient(px, py - 5, px, py + 18);
            capG.addColorStop(0, "#cbd5e1");
            capG.addColorStop(0.6, "#64748b");
            capG.addColorStop(1, "#475569");
            g.fillStyle = capG;
            g.beginPath(); g.roundRect(px + 1, py - 5, TILE_SIZE - 2, 22, 4); g.fill(); g.stroke();

            // Specular highlight & gold/arcane inlay on cap
            g.fillStyle = "rgba(255, 255, 255, 0.22)";
            g.fillRect(px + 4, py - 3, TILE_SIZE - 8, 3);
            g.strokeStyle = theme === "arena" ? "rgba(245, 158, 11, 0.72)" : "rgba(56, 189, 248, 0.55)";
            g.lineWidth = 1.6;
            g.strokeRect(px + 6, py, TILE_SIZE - 12, 12);
          }
        }
      }

      this.terrainCache.set(map.id, off);
      return off;
    }

    render(engine) {
      const ctx = this.ctx;
      const map = engine.maps[engine.currentMapId];
      const terrain = this._getOrBakeTerrain(map);
      const t = engine.time;

      const isTopView = engine.getEffectiveView() === "top";
      const zoom = isTopView ? 1.12 : 1.0;

      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Camera transform (supports crisp zoom around center in Top View!)
      const camX = engine.camX + engine.shakeX;
      const camY = engine.camY + engine.shakeY;

      ctx.fillStyle = map.isCave ? "#070a10" : "#090d14";
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      if (zoom !== 1.0) {
        ctx.translate(this.viewW / 2, this.viewH / 2);
        ctx.scale(zoom, zoom);
        ctx.translate(-this.viewW / 2, -this.viewH / 2);
      }
      ctx.translate(-Math.round(camX), -Math.round(camY));

      // 1. Blit pre-baked HD terrain (ultra-fast single drawImage call!)
      ctx.drawImage(terrain, 0, 0);

      // 2. Animated water shimmer & unified grand healing fountains
      const drawnFountain = new Set();
      for (let ty = 0; ty < MAP_H; ty++) {
        for (let tx = 0; tx < MAP_W; tx++) {
          const ch = map.grid[ty][tx];
          if (ch === "~") {
            const px = tx * TILE_SIZE;
            const py = ty * TILE_SIZE;
            const shift = Math.sin(t * 2.8 + tx * 0.9 + ty * 0.5) * 6;
            ctx.fillStyle = map.theme === "forest" ? "rgba(125,211,252,0.32)" : map.theme === "cave" ? "rgba(34,211,238,0.3)" : "rgba(52,211,153,0.18)";
            ctx.fillRect(px + 8 + shift * 0.5, py + 15, 24, 3);
            ctx.fillRect(px + 14 - shift * 0.4, py + 31, 18, 2.5);
          } else if (ch === "C") {
            // Glowing crystal cluster + additive radial bloom
            const cx = tx * TILE_SIZE + 24;
            const cy = ty * TILE_SIZE + 24;
            const pulse = 0.5 + 0.5 * Math.sin(t * 3.5 + tx + ty);
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 46 + pulse * 8);
            cg.addColorStop(0, `rgba(103, 232, 249, ${0.32 + pulse * 0.14})`);
            cg.addColorStop(1, "rgba(6, 182, 212, 0)");
            ctx.fillStyle = cg;
            ctx.beginPath(); ctx.arc(cx, cy, 46 + pulse * 8, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            ctx.fillStyle = "#06b6d4";
            ctx.beginPath();
            ctx.moveTo(cx, cy - 19); ctx.lineTo(cx + 8, cy + 4); ctx.lineTo(cx - 8, cy + 4);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = "#67e8f9";
            ctx.beginPath();
            ctx.moveTo(cx - 10, cy - 11); ctx.lineTo(cx - 2, cy + 6); ctx.lineTo(cx - 15, cy + 5);
            ctx.closePath(); ctx.fill();
            ctx.beginPath();
            ctx.moveTo(cx + 11, cy - 9); ctx.lineTo(cx + 15, cy + 6); ctx.lineTo(cx + 3, cy + 6);
            ctx.closePath(); ctx.fill();
          } else if (ch === "T") {
            // Flickering warm cave torch brazier + additive light pool
            const cx = tx * TILE_SIZE + 24;
            const cy = ty * TILE_SIZE + 24;
            const flick = 0.85 + 0.15 * Math.sin(t * 14 + tx * 3);
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            const tg = ctx.createRadialGradient(cx, cy, 3, cx, cy, 68 * flick);
            tg.addColorStop(0, `rgba(251, 146, 60, ${0.32 * flick})`);
            tg.addColorStop(0.55, `rgba(249, 115, 22, ${0.12 * flick})`);
            tg.addColorStop(1, "rgba(249, 115, 22, 0)");
            ctx.fillStyle = tg;
            ctx.beginPath(); ctx.arc(cx, cy, 68 * flick, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            ctx.fillStyle = "#f97316";
            ctx.beginPath(); ctx.arc(cx, cy - 1, 8.5 * flick, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#fef08a";
            ctx.beginPath(); ctx.arc(cx, cy - 2, 4.5 * flick, 0, Math.PI * 2); ctx.fill();
          } else if (ch === "F") {
            const key = `${tx},${ty}`;
            if (drawnFountain.has(key)) continue;
            // Detect 2x2 or 2x1 grand fountain clusters cleanly
            const hasR = tx + 1 < MAP_W && map.grid[ty][tx + 1] === "F";
            const hasD = ty + 1 < MAP_H && map.grid[ty + 1][tx] === "F";
            const hasRD = hasR && hasD && map.grid[ty + 1][tx + 1] === "F";
            drawnFountain.add(key);
            if (hasR) drawnFountain.add(`${tx + 1},${ty}`);
            if (hasD) drawnFountain.add(`${tx},${ty + 1}`);
            if (hasRD) drawnFountain.add(`${tx + 1},${ty + 1}`);

            const cx = (tx + (hasR ? 1 : 0.5)) * TILE_SIZE;
            const cy = (ty + (hasD ? 1 : 0.5)) * TILE_SIZE;
            const rx = hasR ? 38 : 20;
            const ry = hasD ? 36 : 19;
            const pulse = 0.5 + 0.5 * Math.sin(t * 4);

            // Soft healing additive glow pool
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            const fg = ctx.createRadialGradient(cx, cy, 6, cx, cy, rx + 30 + pulse * 6);
            fg.addColorStop(0, `rgba(56, 189, 248, ${0.38 + pulse * 0.14})`);
            fg.addColorStop(0.55, `rgba(14, 165, 233, ${0.14 + pulse * 0.06})`);
            fg.addColorStop(1, "rgba(14, 165, 233, 0)");
            ctx.fillStyle = fg;
            ctx.beginPath(); ctx.ellipse(cx, cy, rx + 30 + pulse * 6, ry + 24 + pulse * 4, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            // Stone rim
            ctx.fillStyle = "#64748b";
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx + 4, ry + 4, 0, 0, Math.PI * 2);
            ctx.fill();
            // Crystal water
            ctx.fillStyle = "#0284c7";
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx - 1, ry - 1, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#7dd3fc";
            ctx.lineWidth = 2.4;
            ctx.stroke();
            // Center ripple ring & sparkle
            ctx.strokeStyle = `rgba(224, 242, 254, ${0.55 - pulse * 0.3})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(cx, cy, (rx * 0.35) + pulse * (rx * 0.4), (ry * 0.35) + pulse * (ry * 0.4), 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = "#e0f2fe";
            ctx.beginPath();
            ctx.arc(cx, cy, 5 + pulse * 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 3. Ground Zones (Sanctuary circles, Arrow Rain / Meteor telegraphs, Vine Traps)
      for (const z of engine.zones) {
        this._drawZone(ctx, z, t);
      }

      // 4. Swirling Mystic Portals with additive bloom lighting
      if (map.portals) {
        for (const port of map.portals) {
          const cx = (port.x + port.w * 0.5) * TILE_SIZE;
          const cy = (port.y + port.h * 0.5) * TILE_SIZE;
          const r = Math.min(port.w, port.h) * TILE_SIZE * 0.48 + 8;
          const pulse = 0.5 + 0.5 * Math.sin(t * 4.5);

          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const pg = ctx.createRadialGradient(cx, cy, 4, cx, cy, r + 24);
          pg.addColorStop(0, `rgba(52, 211, 153, ${0.36 + pulse * 0.16})`);
          pg.addColorStop(0.6, `rgba(16, 185, 129, ${0.14 + pulse * 0.08})`);
          pg.addColorStop(1, "rgba(16, 185, 129, 0)");
          ctx.fillStyle = pg;
          ctx.beginPath(); ctx.ellipse(cx, cy, r + 24, r * 0.8 + 16, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();

          ctx.strokeStyle = "#34d399";
          ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.72, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = "#a7f3d0";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(cx, cy, r * 0.65, r * 0.46, 0, t * 2.5, t * 2.5 + Math.PI * 1.45);
          ctx.stroke();

          ctx.font = "700 12px Inter, Segoe UI, sans-serif";
          ctx.textAlign = port.x >= MAP_W - 2 ? "right" : port.x <= 1 ? "left" : "center";
          const lx = port.x >= MAP_W - 2
            ? Math.min(camX + this.viewW - 14, port.x * TILE_SIZE - 10)
            : port.x <= 1
            ? Math.max(camX + 14, (port.x + port.w) * TILE_SIZE + 10)
            : cx;
          const ly = port.y <= 1 ? (port.y + port.h) * TILE_SIZE + 18 : port.y * TILE_SIZE - 10;
          ctx.fillStyle = "#090d14";
          ctx.fillText(port.label, lx + 1, ly + 1);
          ctx.fillStyle = "#ecfdf5";
          ctx.fillText(port.label, lx, ly);
        }
      }

      // 4b. Additive Dynamic Brazier Torches & Pooled Drifting Dust/Ember Motes
      if (map.id === "wave_arena" || map.id === "guardian_sanctum") {
        const braziers = [[6, 5], [25, 5], [6, 14], [25, 14], [15.5, 4.5], [15.5, 14.5]];
        const isArena = map.id === "wave_arena";
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < braziers.length; i++) {
          const [bxTile, byTile] = braziers[i];
          const bx = bxTile * TILE_SIZE + 24;
          const by = byTile * TILE_SIZE + 14;
          const fl = 0.85 + 0.15 * Math.sin(t * 13 + i * 2.1);
          const bg = ctx.createRadialGradient(bx, by, 3, bx, by, 68 * fl);
          bg.addColorStop(0, isArena ? `rgba(251, 146, 60, ${0.34 * fl})` : `rgba(52, 211, 153, ${0.34 * fl})`);
          bg.addColorStop(0.5, isArena ? `rgba(245, 158, 11, ${0.12 * fl})` : `rgba(16, 185, 129, ${0.12 * fl})`);
          bg.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = bg;
          ctx.beginPath(); ctx.arc(bx, by, 68 * fl, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
        for (let i = 0; i < braziers.length; i++) {
          const [bxTile, byTile] = braziers[i];
          const bx = bxTile * TILE_SIZE + 24;
          const by = byTile * TILE_SIZE + 14;
          const fl = 0.85 + 0.15 * Math.sin(t * 13 + i * 2.1);
          ctx.fillStyle = "#475569"; ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.ellipse(bx, by + 5, 9, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = isArena ? "#fb923c" : "#34d399";
          ctx.beginPath(); ctx.arc(bx, by, 5.5 * fl, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#fef08a";
          ctx.beginPath(); ctx.arc(bx, by - 1, 2.8 * fl, 0, Math.PI * 2); ctx.fill();
        }
      }
      // Additive floating ambient dust/ember light motes (fixed 28-element pool!)
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = map.theme === "cave" ? "rgba(103, 232, 249, 0.55)" : map.theme === "village" || map.theme === "forest" ? "rgba(254, 240, 138, 0.52)" : "rgba(251, 191, 36, 0.44)";
      for (let i = 0; i < this.ambientMotes.length; i++) {
        const m = this.ambientMotes[i];
        const mx = (m.x + t * m.speed + Math.sin(t * 0.9 + m.phase) * 26) % WORLD_W;
        const my = (m.y + Math.cos(t * 0.65 + m.phase) * 20 + WORLD_H) % WORLD_H;
        const al = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2.2 + m.phase));
        ctx.globalAlpha = al;
        ctx.beginPath(); ctx.arc(mx, my, m.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      // 5. Chests
      if (map.chests) {
        for (const ch of map.chests) {
          const cx = ch.x * TILE_SIZE;
          const cy = ch.y * TILE_SIZE;
          ctx.fillStyle = "rgba(0,0,0,0.35)";
          ctx.beginPath();
          ctx.ellipse(cx, cy + 14, 18, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = ch.opened ? "#475569" : "#92400e";
          ctx.fillRect(cx - 15, cy - 11, 30, 22);
          ctx.strokeStyle = ch.opened ? "#94a3b8" : "#fbbf24";
          ctx.lineWidth = 2.5;
          ctx.strokeRect(cx - 15, cy - 11, 30, 22);
          if (!ch.opened) {
            ctx.fillStyle = "#fde047";
            ctx.fillRect(cx - 4, cy - 2, 8, 6);
          }
        }
      }

      // 6. Drops
      for (const dr of engine.drops) {
        const bob = Math.sin(t * 6 + dr.x) * 3.5;
        ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
        ctx.beginPath();
        ctx.arc(dr.x, dr.y + bob, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.arc(dr.x, dr.y + bob, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fef08a";
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // 7. Y-sorted entities (NPCs, Enemies, AI Allies, Player) for authentic depth!
      const renderables = [];
      if (map.npcs) {
        for (const npc of map.npcs) {
          renderables.push({ y: npc.y * TILE_SIZE, kind: "npc", data: npc });
        }
      }
      for (const e of engine.enemies) {
        if (!e.dead) renderables.push({ y: e.y, kind: "enemy", data: e });
      }
      for (const ally of engine.allies) {
        renderables.push({ y: ally.y, kind: "ally", data: ally });
      }
      renderables.push({ y: engine.player.y, kind: "player", data: engine.player });
      renderables.sort((a, b) => a.y - b.y);

      // Dash afterimages behind characters
      for (const af of engine.afterimages) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, af.life * 2.2);
        ctx.fillStyle = af.color || "#34d399";
        ctx.beginPath();
        ctx.arc(af.x, af.y, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const item of renderables) {
        if (item.kind === "npc") this._drawNpc(ctx, item.data, t);
        else if (item.kind === "enemy") this._drawEnemy(ctx, item.data, t);
        else if (item.kind === "ally") this._drawHeroSprite(ctx, item.data, false, engine, t);
        else this._drawHeroSprite(ctx, item.data, true, engine, t);
      }

      // 8. Expanding Skill Ripples, Curved Blue-White Motion Slash Arcs, Lightnings, Projectiles, Pooled Particles & Pop-Up Numbers
      if (engine.activeRippleCount > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < engine.activeRippleCount; i++) {
          const rp = engine.ripplePool[i];
          const prog = 1 - Math.max(0, rp.life / rp.maxLife);
          const alpha = 1 - prog;
          ctx.globalAlpha = alpha * 0.75;
          ctx.strokeStyle = rp.color;
          ctx.lineWidth = Math.max(1.2, rp.lineWidth * (1 - prog * 0.65));
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, 14 + prog * (rp.maxRadius - 14), 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = alpha * 0.4;
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, 10 + prog * (rp.maxRadius * 0.72), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      for (const arc of engine.slashArcs) {
        const alpha = Math.max(0, arc.life / arc.maxLife);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        if (arc.fullCircle) {
          const r = arc.radius * (1.14 - alpha * 0.32);
          ctx.globalAlpha = alpha * 0.85;
          ctx.strokeStyle = arc.color;
          ctx.lineWidth = arc.heavy ? 12 : 7.5;
          ctx.beginPath(); ctx.arc(arc.x, arc.y, r, 0, Math.PI * 2); ctx.stroke();
          ctx.globalAlpha = alpha * 0.9;
          ctx.strokeStyle = "#e0f2fe";
          ctx.lineWidth = arc.heavy ? 4 : 2.5;
          ctx.stroke();
        } else {
          // Crescent Motion Slash Arc with Luminous Blue-White or Crimson-Gold Finisher Gradient
          const sweep = arc.sweep || 1.05;
          const a0 = arc.angle - sweep;
          const a1 = arc.angle + sweep;
          const sg = ctx.createRadialGradient(arc.x, arc.y, arc.radius * 0.5, arc.x, arc.y, arc.radius + 10);
          sg.addColorStop(0, "rgba(56, 189, 248, 0)");
          sg.addColorStop(0.55, arc.color);
          sg.addColorStop(1, arc.finisher ? (arc.glowColor || "#fbbf24") : "#e0f2fe");
          ctx.globalAlpha = alpha * (arc.finisher ? 0.92 : 0.82);
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(arc.x, arc.y, arc.radius + (arc.finisher ? 8 : 4), a0, a1);
          ctx.arc(arc.x, arc.y, Math.max(12, arc.radius - (arc.finisher ? 30 : arc.heavy ? 24 : 16)), a1, a0, true);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = alpha * 0.96;
          ctx.strokeStyle = arc.finisher ? "#fef08a" : "#ffffff";
          ctx.lineCap = "round";
          ctx.lineWidth = arc.finisher ? 5.2 : arc.heavy ? 4.2 : 2.8;
          ctx.beginPath(); ctx.arc(arc.x, arc.y, arc.radius + (arc.finisher ? 5 : 2), a0 + 0.1, a1); ctx.stroke();
        }
        ctx.restore();
      }

      for (const lt of engine.lightnings) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = Math.max(0, lt.life / 0.24);
        ctx.strokeStyle = lt.color || "#38bdf8";
        ctx.lineWidth = 8;
        ctx.lineJoin = "round";
        ctx.beginPath();
        this._traceBolt(ctx, lt.x1, lt.y1, lt.x2, lt.y2);
        ctx.stroke();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.8;
        ctx.stroke();
        ctx.restore();
      }

      for (const pr of engine.projectiles) {
        this._drawProjectile(ctx, pr);
      }

      // Render Zero-GC Pooled Particles & Sparks
      if (engine.activeParticleCount > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < engine.activeParticleCount; i++) {
          const pt = engine.particlePool[i];
          const alpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
          ctx.globalAlpha = alpha;
          if (pt.spark) {
            ctx.strokeStyle = pt.color;
            ctx.lineWidth = pt.size;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(pt.x, pt.y);
            ctx.lineTo(pt.x - pt.vx * 0.045, pt.y - pt.vy * 0.045);
            ctx.stroke();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = Math.max(1, pt.size * 0.45);
            ctx.stroke();
          } else {
            ctx.fillStyle = pt.color;
            const s = pt.size * (0.6 + alpha * 0.4);
            ctx.fillRect(pt.x - s * 0.5, pt.y - s * 0.5, s, s);
          }
        }
        ctx.restore();
      }

      // Pop-Up Floating Damage Numbers with Smooth Bounce Scale & Outline
      for (const ft of engine.floatingTexts) {
        const ml = ft.maxLife || 0.8;
        const elapsed = 1 - ft.life / ml;
        const popScale = elapsed < 0.14
          ? 0.65 + (elapsed / 0.14) * 0.62
          : elapsed < 0.28
          ? 1.27 - ((elapsed - 0.14) / 0.14) * 0.27
          : 1.0;
        ctx.save();
        ctx.translate(ft.x, ft.y);
        ctx.scale(popScale, popScale);
        ctx.globalAlpha = Math.max(0, Math.min(1, ft.life * 2.1));
        ctx.font = ft.big ? "900 18px Inter, Segoe UI, sans-serif" : "800 14px Inter, Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.strokeStyle = "#090d14";
        ctx.lineWidth = ft.big ? 4 : 3;
        ctx.lineJoin = "round";
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
      }

      // 9. Aim reticle when mouse aiming is active
      if (engine.mouseActive && engine.mouseWorldX > 0) {
        const mx = engine.mouseWorldX;
        const my = engine.mouseWorldY;
        const cls = HERO_CLASSES[engine.player.classId] || HERO_CLASSES.warrior;
        ctx.save();
        ctx.strokeStyle = cls.color;
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(mx, my, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(mx - 15, my);
        ctx.lineTo(mx - 6, my);
        ctx.moveTo(mx + 6, my);
        ctx.lineTo(mx + 15, my);
        ctx.moveTo(mx, my - 15);
        ctx.lineTo(mx, my - 6);
        ctx.moveTo(mx, my + 6);
        ctx.lineTo(mx, my + 15);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();

      // Modern HD-2D Atmospheric Screen Edge Vignette (soft corner depth on ALL maps, deeper lantern radius in caves!)
      {
        const px = map.isCave ? (engine.player.x - camX - this.viewW / 2) * zoom + this.viewW / 2 : this.viewW / 2;
        const py = map.isCave ? (engine.player.y - camY - this.viewH / 2) * zoom + this.viewH / 2 : this.viewH / 2;
        const rIn = map.isCave ? 155 : Math.min(this.viewW, this.viewH) * 0.36;
        const vig = ctx.createRadialGradient(px, py, rIn, px, py, Math.max(this.viewW, this.viewH) * 0.74);
        vig.addColorStop(0, "rgba(0,0,0,0)");
        vig.addColorStop(0.62, map.isCave ? "rgba(5,10,18,0.22)" : "rgba(5,9,18,0.12)");
        vig.addColorStop(1, map.isCave ? "rgba(4,7,14,0.65)" : "rgba(4,7,14,0.36)");
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, this.viewW, this.viewH);
      }

      // 10. Screen-space overlays (Boss HP Bar, Wave Counter, Interact Prompt, Minimap)
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Boss HP Bar
      if (engine.currentMapId === "guardian_sanctum") {
        const boss = engine.enemies.find((e) => e.isBoss && !e.dead);
        if (boss) {
          const bw = Math.min(480, this.viewW - 180);
          const bx = (this.viewW - bw) / 2;
          ctx.fillStyle = "rgba(9, 13, 20, 0.85)";
          ctx.fillRect(bx - 14, 14, bw + 28, 44);
          ctx.strokeStyle = boss.phase2 ? "#ef4444" : "#10b981";
          ctx.lineWidth = 2;
          ctx.strokeRect(bx - 14, 14, bw + 28, 44);
          ctx.fillStyle = "#f8fafc";
          ctx.font = "800 13px Inter, Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(`${boss.name}  •  ${Math.ceil(boss.hp)} / ${boss.maxHp}`, this.viewW / 2, 32);
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(bx, 39, bw, 11);
          ctx.fillStyle = boss.phase2 ? "#ef4444" : "#10b981";
          ctx.fillRect(bx, 39, bw * (boss.hp / boss.maxHp), 11);
        }
      }

      // Wave Arena & Scaled Dungeon banner (safely centered between top-left HUD and top-right minimap)
      const sc = engine.activeDungeonScaling;
      const safeLeft = 288;
      const safeRight = Math.max(safeLeft + 220, this.viewW - 190);
      const safeCx = (safeLeft + safeRight) / 2;
      const safeMaxW = Math.max(220, safeRight - safeLeft - 14);
      if (map.isWaveArena) {
        const alive = engine.enemies.filter((e) => !e.dead).length;
        const bw = Math.min(safeMaxW, 290);
        const bx = safeCx - bw / 2;
        ctx.fillStyle = "rgba(9, 13, 20, 0.82)";
        ctx.fillRect(bx, 12, bw, sc && sc.partySize > 1 ? 46 : 34);
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 1.8;
        ctx.strokeRect(bx, 12, bw, sc && sc.partySize > 1 ? 46 : 34);
        ctx.fillStyle = "#fde68a";
        ctx.font = "800 13px Inter, Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`⚔️ GELOMBANG ${engine.waveNumber}  •  Musuh: ${alive}`, safeCx, 33, bw - 14);
        if (sc && sc.partySize > 1) {
          ctx.fillStyle = "#6ee7b7";
          ctx.font = "700 10.5px Inter, Segoe UI, sans-serif";
          ctx.fillText(
            `Scaling ${sc.partySize}P • HP ${sc.hpMult.toFixed(2)}x • Spawn ${sc.spawnMult.toFixed(1)}x • Drop +${Math.round(sc.dropBonus * 100)}%`,
            safeCx,
            49,
            bw - 14
          );
        }
      } else if (sc && (map.isCave || map.id === "soltia_ruins" || map.id === "guardian_sanctum")) {
        const titleLine = `🦇 ${map.name} • ${sc.partySize}P (${sc.label})`;
        const statLine = `HP ${sc.hpMult.toFixed(2)}x • ATK ${sc.atkMult.toFixed(2)}x • Spawn ${sc.spawnMult.toFixed(1)}x • Drop +${Math.round(sc.dropBonus * 100)}%`;
        ctx.font = "700 11.5px Inter, Segoe UI, sans-serif";
        const w1 = ctx.measureText(titleLine).width;
        ctx.font = "700 10.5px Inter, Segoe UI, sans-serif";
        const w2 = ctx.measureText(statLine).width;
        const bw = Math.min(safeMaxW, Math.max(w1, w2) + 26);
        const bx = safeCx - bw / 2;
        ctx.fillStyle = "rgba(9, 13, 20, 0.84)";
        ctx.fillRect(bx, 12, bw, 42);
        ctx.strokeStyle = sc.partySize > 1 ? "#10b981" : "#38bdf8";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, 12, bw, 42);
        ctx.textAlign = "center";
        ctx.fillStyle = sc.partySize > 1 ? "#6ee7b7" : "#bae6fd";
        ctx.font = "700 11.5px Inter, Segoe UI, sans-serif";
        ctx.fillText(titleLine, safeCx, 28, bw - 14);
        ctx.fillStyle = "#d1fae5";
        ctx.font = "700 10.5px Inter, Segoe UI, sans-serif";
        ctx.fillText(statLine, safeCx, 45, bw - 14);
      }

      // Interact prompt
      if (engine.nearbyInteract) {
        ctx.font = "700 13px Inter, Segoe UI, sans-serif";
        const tw = ctx.measureText(engine.nearbyInteract.label).width + 32;
        const bx = (this.viewW - tw) / 2;
        const by = this.viewH - 46;
        ctx.fillStyle = "rgba(9, 13, 20, 0.9)";
        ctx.fillRect(bx, by, tw, 30);
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 1.8;
        ctx.strokeRect(bx, by, tw, 30);
        ctx.fillStyle = "#fef3c7";
        ctx.textAlign = "center";
        ctx.fillText(engine.nearbyInteract.label, this.viewW / 2, by + 20);
      }

      // Compact HD Minimap (top-right inside canvas)
      this._drawMinimap(ctx, engine, map);

      ctx.restore();
    }

    _traceBolt(ctx, x1, y1, x2, y2) {
      const segs = 5;
      ctx.moveTo(x1, y1);
      for (let i = 1; i < segs; i++) {
        const p = i / segs;
        const jx = (Math.random() - 0.5) * 20;
        const jy = (Math.random() - 0.5) * 20;
        ctx.lineTo(x1 + (x2 - x1) * p + jx, y1 + (y2 - y1) * p + jy);
      }
      ctx.lineTo(x2, y2);
    }

    _drawSoftShadow(ctx, x, y, rx, ry) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
      ctx.beginPath(); ctx.ellipse(x, y, rx * 1.24, ry * 1.24, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
      ctx.beginPath(); ctx.ellipse(x, y, rx * 0.88, ry * 0.88, 0, 0, Math.PI * 2); ctx.fill();
    }

    _drawZone(ctx, z, t) {
      ctx.save();
      if (z.kind === "sanctuary") {
        const pulse = 0.85 + 0.15 * Math.sin(t * 5);
        ctx.fillStyle = "rgba(250, 204, 21, 0.14)";
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(250, 204, 21, 0.8)";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.strokeStyle = "rgba(74, 222, 128, 0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius * 0.65 * pulse, t * 0.8, t * 0.8 + Math.PI * 1.5);
        ctx.stroke();
      } else if (z.kind === "arrow_rain") {
        ctx.fillStyle = "rgba(16, 185, 129, 0.14)";
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(52, 211, 153, 0.7)";
        ctx.setLineDash([8, 6]);
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (z.kind === "trap") {
        ctx.fillStyle = "rgba(132, 204, 22, 0.18)";
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#84cc16";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (z.kind === "meteor_warn" || z.kind === "fire_warn") {
        const pct = Math.max(0, Math.min(1, 1 - z.life / z.maxLife));
        ctx.fillStyle = z.kind === "fire_warn"
          ? `rgba(239, 68, 68, ${0.15 + pct * 0.32})`
          : `rgba(192, 132, 252, ${0.12 + pct * 0.28})`;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#f97316";
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.strokeStyle = "#fef08a";
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius * pct, 0, Math.PI * 2);
        ctx.stroke();
      } else if (z.kind === "judgment") {
        const alpha = Math.max(0, z.life / z.maxLife);
        ctx.fillStyle = `rgba(254, 240, 138, ${alpha * 0.55})`;
        ctx.fillRect(z.x - z.radius * 0.45, z.y - 420, z.radius * 0.9, 420);
        ctx.beginPath();
        ctx.ellipse(z.x, z.y, z.radius, z.radius * 0.45, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(250, 204, 21, ${alpha * 0.6})`;
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawProjectile(ctx, pr) {
      ctx.save();
      const ang = Math.atan2(pr.vy, pr.vx);
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);

      if (pr.kind === "arrow" || pr.kind === "pierce_arrow") {
        const isPierce = pr.kind === "pierce_arrow";
        const len = isPierce ? 36 : 20;
        // Emerald-Gold Trail
        ctx.strokeStyle = isPierce ? "rgba(52,211,153,0.52)" : "rgba(167,243,208,0.3)";
        ctx.lineWidth = isPierce ? 9 : 3;
        ctx.beginPath();
        ctx.moveTo(-len * 1.55, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();
        if (isPierce) {
          ctx.strokeStyle = "rgba(251,191,36,0.75)";
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(-len * 1.2, 0);
          ctx.lineTo(8, 0);
          ctx.stroke();
        }
        // Shaft
        ctx.strokeStyle = "#fef3c7";
        ctx.lineWidth = isPierce ? 3.2 : 2.2;
        ctx.beginPath();
        ctx.moveTo(-len * 0.6, 0);
        ctx.lineTo(len * 0.6, 0);
        ctx.stroke();
        // Arrowhead
        ctx.fillStyle = isPierce ? "#fbbf24" : pr.color;
        ctx.beginPath();
        ctx.moveTo(len * 0.88, 0);
        ctx.lineTo(len * 0.2, -6);
        ctx.lineTo(len * 0.2, 6);
        ctx.closePath();
        ctx.fill();
        // Feathers
        ctx.strokeStyle = pr.glowColor || pr.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-len * 0.55, 0);
        ctx.lineTo(-len * 0.88, -4.5);
        ctx.moveTo(-len * 0.55, 0);
        ctx.lineTo(-len * 0.88, 4.5);
        ctx.stroke();
      } else if (pr.kind === "cleave_wave") {
        ctx.strokeStyle = pr.color;
        ctx.lineWidth = 9;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(-10, 0, pr.radius, -1.05, 1.05);
        ctx.stroke();
        ctx.strokeStyle = "#fef08a";
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (pr.kind === "arcane_heavy") {
        // Heavy Wizard Magic Burst Orb
        ctx.fillStyle = "#e879f9";
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius * 2.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(250, 204, 21, 0.72)";
        ctx.lineWidth = 2.2;
        ctx.globalAlpha = 0.82;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius * 1.45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#a855f7";
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f5d0fe";
        ctx.beginPath();
        ctx.arc(pr.radius * 0.16, -pr.radius * 0.16, pr.radius * 0.56, 0, Math.PI * 2);
        ctx.fill();
      } else if (pr.kind === "divine_heal_orb") {
        // Long-range Priest Divine Heal Fireball Orb (Emerald-Gold)
        ctx.fillStyle = "#4ade80";
        ctx.globalAlpha = 0.30;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(253, 224, 71, 0.85)";
        ctx.lineWidth = 2.2;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius * 1.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#22c55e";
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fef9c3";
        ctx.beginPath();
        ctx.arc(pr.radius * 0.18, -pr.radius * 0.18, pr.radius * 0.52, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Magic / Holy / Enemy orb with soft layered halo
        ctx.fillStyle = pr.color;
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius * 1.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(pr.radius * 0.2, -pr.radius * 0.2, pr.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    _drawNpc(ctx, npc, t) {
      const nx = npc.x * TILE_SIZE;
      const ny = npc.y * TILE_SIZE;
      const bob = Math.sin(t * 3 + nx) * 1.6;

      ctx.save();
      // Contact shadow
      ctx.fillStyle = "rgba(0,0,0,0.44)";
      ctx.beginPath(); ctx.ellipse(nx, ny + 18, 17, 7.5, 0, 0, Math.PI * 2); ctx.fill();

      // Robe/Tunic body
      ctx.fillStyle = npc.color;
      ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(nx - 12, ny - 4 + bob);
      ctx.lineTo(nx + 12, ny - 4 + bob);
      ctx.lineTo(nx + 15, ny + 15 + bob);
      ctx.quadraticCurveTo(nx, ny + 19 + bob, nx - 15, ny + 15 + bob);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // Trim Sash
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(nx - 11, ny + 4 + bob, 22, 4);

      // Head + Expressive Eyes
      ctx.fillStyle = "#fde68a";
      ctx.beginPath(); ctx.arc(nx, ny - 10 + bob, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(nx - 4.5, ny - 10 + bob, 2.2, 3);
      ctx.fillRect(nx + 2.3, ny - 10 + bob, 2.2, 3);

      // Distinct role accessory
      if (npc.action === "quest") {
        // Elder beard + wizard hat/cap + staff
        ctx.fillStyle = "#f8fafc";
        ctx.beginPath(); ctx.moveTo(nx - 6, ny - 3 + bob); ctx.lineTo(nx, ny + 7 + bob); ctx.lineTo(nx + 6, ny - 3 + bob); ctx.fill();
        ctx.strokeStyle = "#d97706"; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(nx + 15, ny - 16 + bob); ctx.lineTo(nx + 15, ny + 16 + bob); ctx.stroke();
        ctx.fillStyle = "#38bdf8"; ctx.beginPath(); ctx.arc(nx + 15, ny - 18 + bob, 4, 0, Math.PI * 2); ctx.fill();
      } else if (npc.action === "forge") {
        // Blacksmith leather apron & hammer
        ctx.fillStyle = "#78350f";
        ctx.fillRect(nx - 9, ny - 2 + bob, 18, 16);
        ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(nx + 14, ny - 8 + bob); ctx.lineTo(nx + 14, ny + 10 + bob); ctx.stroke();
        ctx.fillStyle = "#94a3b8"; ctx.fillRect(nx + 9, ny - 13 + bob, 10, 6);
      } else {
        // Priestess emerald hood & golden circlet
        ctx.fillStyle = "#059669";
        ctx.beginPath(); ctx.arc(nx, ny - 12 + bob, 11, Math.PI, 0); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "#fde047"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(nx, ny - 13 + bob, 8.5, Math.PI + 0.3, -0.3); ctx.stroke();
      }

      // Clean Nameplate & Role badge
      ctx.font = "700 11.5px Inter, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#090d14";
      ctx.fillText(npc.name, nx + 1, ny - 26);
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(npc.name, nx, ny - 27);
      ctx.restore();
    }

    _drawEnemy(ctx, e, t) {
      ctx.save();
      const r = e.radius;

      // Soft feathered contact shadow under enemy feet
      this._drawSoftShadow(ctx, e.x, e.y + r * 0.85, r * 0.92, 7);

      // Subtle squash on hit-flash so strikes feel impactful
      if (e.hitFlash > 0) {
        ctx.translate(e.x, e.y);
        ctx.scale(1.13, 0.88);
        ctx.translate(-e.x, -e.y);
      }

      // Telegraph windup ring
      if (e.windupTimer > 0) {
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, e.y, r + 9, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Freeze ring
      if (e.frozenTimer > 0) {
        ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
        ctx.beginPath();
        ctx.arc(e.x, e.y, r + 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stylized 2.5D Enemy Sprites (no plain flat circles!)
      const col = e.hitFlash > 0 ? "#ffffff" : e.color;
      if (e.kind === "slime") {
        const squish = Math.sin(t * 7 + e.homeX) * 2.2;
        const rw = r + squish;
        const rh = r - squish * 0.6;
        ctx.fillStyle = col;
        ctx.strokeStyle = "#064e3b";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(e.x - rw, e.y + rh * 0.4);
        ctx.quadraticCurveTo(e.x - rw, e.y - rh * 1.15, e.x, e.y - rh * 1.1);
        ctx.quadraticCurveTo(e.x + rw, e.y - rh * 1.15, e.x + rw, e.y + rh * 0.4);
        ctx.quadraticCurveTo(e.x, e.y + rh * 0.9, e.x - rw, e.y + rh * 0.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Gelatin inner rim & specular highlight droplet
        ctx.fillStyle = "rgba(255, 255, 255, 0.36)";
        ctx.beginPath(); ctx.ellipse(e.x - r * 0.32, e.y - rh * 0.42, 4.5, 2.8, -0.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
        ctx.beginPath(); ctx.ellipse(e.x, e.y + rh * 0.38, rw * 0.72, rh * 0.26, 0, 0, Math.PI * 2); ctx.fill();
      } else if (e.kind === "wind_wolf") {
        const runBob = Math.sin(t * 11 + e.homeX) * 2;
        // Beast torso + bushy tail
        ctx.fillStyle = col;
        ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(e.x - 10, e.y + 4, 8, 4.5, -0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(e.x, e.y + 2 + runBob * 0.4, r * 0.95, r * 0.72, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Pointed wolf ears + muzzle
        ctx.beginPath();
        ctx.moveTo(e.x - 9, e.y - 6); ctx.lineTo(e.x - 13, e.y - 18); ctx.lineTo(e.x - 3, e.y - 9);
        ctx.moveTo(e.x + 9, e.y - 6); ctx.lineTo(e.x + 13, e.y - 18); ctx.lineTo(e.x + 3, e.y - 9);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = e.accent || "#bae6fd";
        ctx.beginPath(); ctx.ellipse(e.x, e.y + 2, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
      } else if (e.kind === "stone_golem") {
        // Jagged 2.5D Granite Boulder Shoulder Blocks & Glowing Magma/Amber Core
        ctx.fillStyle = col;
        ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.roundRect(e.x - r * 1.15, e.y - r * 0.85, r * 2.3, r * 1.7, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#334155";
        ctx.beginPath(); ctx.roundRect(e.x - r * 0.7, e.y - r * 1.1, r * 1.4, r * 0.75, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath(); ctx.arc(e.x, e.y + 3, 4.5, 0, Math.PI * 2); ctx.fill();
      } else if (e.kind === "shadow_mage") {
        // Pointed Dark Robe & Hooded Cowl + Floating Void Shard
        ctx.fillStyle = col;
        ctx.strokeStyle = "#1e1b4b"; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(e.x - r, e.y + r * 0.9);
        ctx.lineTo(e.x + r, e.y + r * 0.9);
        ctx.lineTo(e.x + r * 0.7, e.y - r * 0.7);
        ctx.quadraticCurveTo(e.x, e.y - r * 1.35, e.x - r * 0.7, e.y - r * 0.7);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#c084fc";
        ctx.beginPath(); ctx.arc(e.x + r * 0.9, e.y - 4 + Math.sin(t * 6) * 3, 4, 0, Math.PI * 2); ctx.fill();
      } else if (e.isBoss) {
        // Boss wing aura
        ctx.fillStyle = e.phase2 ? "rgba(239, 68, 68, 0.22)" : "rgba(16, 185, 129, 0.24)";
        ctx.beginPath(); ctx.arc(e.x, e.y, r + 20 + Math.sin(t * 5) * 4, 0, Math.PI * 2); ctx.fill();
        // Storm Wings
        ctx.fillStyle = e.phase2 ? "#b91c1c" : "#047857";
        ctx.strokeStyle = "#090d14"; ctx.lineWidth = 2.2;
        for (const dir of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x + dir * 56, e.y - 28 + Math.sin(t * 6) * 8);
          ctx.lineTo(e.x + dir * 36, e.y + 18);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
        }
        // Core armored dragonlord body & golden crown
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#fde047"; ctx.lineWidth = 3.5; ctx.stroke();
        ctx.fillStyle = "#fbbf24";
        ctx.beginPath();
        ctx.moveTo(e.x - 14, e.y - r + 2);
        ctx.lineTo(e.x - 9, e.y - r - 12);
        ctx.lineTo(e.x, e.y - r - 4);
        ctx.lineTo(e.x + 9, e.y - r - 12);
        ctx.lineTo(e.x + 14, e.y - r + 2);
        ctx.closePath(); ctx.fill();
      } else {
        // Armored Crusader Scout / Knight (2.5D shoulder plates + plumed dark helm!)
        ctx.fillStyle = col;
        ctx.strokeStyle = "#090d14"; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.roundRect(e.x - r * 0.85, e.y - r * 0.35, r * 1.7, r * 1.2, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#334155";
        ctx.beginPath(); ctx.arc(e.x, e.y - r * 0.45, r * 0.65, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = e.accent || "#ef4444";
        ctx.beginPath(); ctx.arc(e.x, e.y - r * 1.05, 5, 0, Math.PI * 2); ctx.fill();
      }

      // Expressive glowing/sharp eyes
      ctx.fillStyle = e.stunTimer > 0 ? "#facc15" : e.kind === "shadow_mage" || e.isBoss ? "#fef08a" : "#090d14";
      ctx.fillRect(e.x - 6, e.y - 3, 3.8, 4.5);
      ctx.fillRect(e.x + 2.5, e.y - 3, 3.8, 4.5);

      // Crisp Additive White Hit-Flash Highlight when struck
      if (e.hitFlash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = Math.min(0.85, e.hitFlash * 8);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(e.x, e.y, r * 0.96, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Status indicators
      if (e.burnTimer > 0) {
        ctx.fillStyle = "#f97316";
        ctx.beginPath();
        ctx.arc(e.x + r * 0.65, e.y - r * 0.65, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp HP bar
      if (!e.isBoss && e.hp < e.maxHp) {
        const bw = Math.max(36, r * 2.2);
        ctx.fillStyle = "rgba(9, 13, 20, 0.85)";
        ctx.fillRect(e.x - bw / 2 - 1, e.y - r - 13, bw + 2, 7);
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(e.x - bw / 2, e.y - r - 12, bw * Math.max(0, e.hp / e.maxHp), 5);
      }

      ctx.restore();
    }

    _drawHeroSprite(ctx, h, isPlayer, engine, t) {
      const cls = HERO_CLASSES[h.classId] || HERO_CLASSES.warrior;
      const aimAng = Math.atan2(h.dirY, h.dirX);
      const bob = Math.sin(h.animWalk || 0) * 2.2;
      const eqW = isPlayer ? engine.equipped.weapon : null;
      const eqA = isPlayer ? engine.equipped.armor : null;
      const isTopView = engine.getEffectiveView() === "top";

      ctx.save();
      if (h.invulnTimer > 0 && Math.floor(t * 22) % 2 === 0 && isPlayer) {
        ctx.globalAlpha = 0.6;
      }

      // Dual-layer soft contact shadow directly under feet
      this._drawSoftShadow(ctx, h.x, h.y + 18, 17, 7.5);

      // Archer/Caster Laser Aim Line + Casting Progress Bar
      if (isPlayer && h.isCasting && h.castDuration > 0) {
        const prog = Math.max(0, Math.min(1, 1 - h.castTimer / h.castDuration));
        const castAng = h.castAngle !== undefined ? h.castAngle : aimAng;
        const aimLen = h.castRange || 1840;
        const tx = h.x + Math.cos(castAng) * aimLen;
        const ty = h.y + Math.sin(castAng) * aimLen;

        ctx.save();
        // Outer translucent emerald aim beam
        ctx.strokeStyle = `rgba(52, 211, 153, ${0.18 + prog * 0.24})`;
        ctx.lineWidth = 6 + prog * 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(h.x + Math.cos(castAng) * 18, h.y + Math.sin(castAng) * 18);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        // Crisp inner dashed sight line
        ctx.strokeStyle = `rgba(253, 224, 71, ${0.42 + prog * 0.45})`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([10, 6]);
        ctx.lineDashOffset = -t * 48;
        ctx.beginPath();
        ctx.moveTo(h.x + Math.cos(castAng) * 18, h.y + Math.sin(castAng) * 18);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.setLineDash([]);

        // Target reticle at end of beam
        ctx.strokeStyle = "rgba(163, 230, 53, 0.72)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(tx, ty, 12 - prog * 5, 0, Math.PI * 2);
        ctx.stroke();

        // Casting progress bar beneath hero
        const barW = 54;
        const barH = 7;
        const bx = h.x - barW / 2;
        const by = h.y + 25;
        ctx.fillStyle = "rgba(10, 15, 28, 0.88)";
        ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
        const cg = ctx.createLinearGradient(bx, by, bx + barW, by);
        cg.addColorStop(0, "#10b981");
        cg.addColorStop(1, "#fde047");
        ctx.fillStyle = cg;
        ctx.fillRect(bx, by, barW * prog, barH);
        ctx.strokeStyle = "rgba(255,255,255,0.45)";
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, barW, barH);
        ctx.fillStyle = "#ecfdf5";
        ctx.font = "bold 9px Inter, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`Cast ${h.castTimer.toFixed(1)}s`, h.x, by + 17);
        ctx.restore();
      }

      // Active class/buff auras
      if (isPlayer && h.shieldBashBlockTimer > 0) {
        ctx.fillStyle = "rgba(56, 189, 248, 0.18)";
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(h.x, h.y, 28 + Math.sin(t * 10) * 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (isPlayer && h.shieldBashArmed) {
        ctx.save();
        ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 5]);
        ctx.lineDashOffset = -t * 28;
        ctx.beginPath();
        ctx.arc(h.x, h.y, 27, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (h.shieldHp > 0 || h.aegisTimer > 0) {
        ctx.fillStyle = h.classId === "tanker" ? "rgba(251, 191, 36, 0.14)" : "rgba(56, 189, 248, 0.14)";
        ctx.strokeStyle = h.classId === "tanker" ? "#fbbf24" : "#38bdf8";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(h.x, h.y, 26 + Math.sin(t * 7) * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (h.warCryTimer > 0) {
        ctx.strokeStyle = "rgba(239, 68, 68, 0.65)";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(h.x, h.y, 29, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (h.classId === "priest") {
        // Soft Priest radiant aura
        ctx.strokeStyle = "rgba(250, 204, 21, 0.35)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(h.x, h.y, 28 + Math.sin(t * 3) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Translate to character center + Idle Breathing + Walk/Dash Squash-and-Stretch!
      const jumpY = h.jumpZ || 0;
      const moveBob = isTopView ? 0 : bob;
      const isMoving = Math.abs(h.vx || 0) + Math.abs(h.vy || 0) > 12;
      const breath = isMoving ? 0 : Math.sin(t * 3.4 + (h.x + h.y) * 0.02) * 0.024;
      const walkSquash = isMoving ? Math.sin((h.animWalk || 0) * 2) * 0.04 : 0;
      const dashStretch = h.dashTimer > 0 ? 0.11 : h.attackTimer > 0 ? 0.045 : 0;
      const sx = 1 + dashStretch - breath * 0.55 - walkSquash * 0.55;
      const sy = 1 - dashStretch * 0.78 + breath + walkSquash;
      ctx.translate(h.x, h.y + moveBob - jumpY);
      ctx.scale(sx, sy);

      // Stepping boots animation for ALL 5 classes!
      const stride = Math.sin(h.animWalk || 0) * 6.5;
      {
        ctx.save();
        ctx.rotate(aimAng);
        const bootColor =
          h.classId === "tanker" ? "#94a3b8" :
          h.classId === "archer" ? "#78350f" :
          h.classId === "warrior" ? "#475569" :
          h.classId === "wizard" ? "#3b0764" : "#fef08a";
        ctx.fillStyle = bootColor;
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.4;
        for (const [sx, sy] of [[stride, -7], [-stride, 7]]) {
          ctx.beginPath();
          ctx.ellipse(sx, sy, 6.2, 4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // Render modular semi-chibi 1:3.5 rig in 2.5D Arena vs overhead Top-View rig in Top View
      const cp = this.classParts[h.classId];
      const hasModularParts = !isTopView && cp && cp.torso && cp.torso.complete && cp.torso.naturalWidth > 0;
      const bodyColor = eqA && eqA.element > 0 ? ELEMENTS[eqA.element].color : cls.armorTint;
      const armBob = Math.sin(h.animWalk || 0) * 2.5;
      const weaponTint = eqW && eqW.element > 0 ? ELEMENTS[eqW.element].color : cls.color;
      const facingMode = h.dirY > 0.42 ? "front" : h.dirY < -0.42 ? "back" : "side";
      const facingSign = h.dirX >= 0 ? 1 : -1;
      const useSideHead = Math.abs(h.dirX) >= Math.abs(h.dirY) * 0.72;
      const swingOff = h.whirlwindTimer > 0
        ? t * 24
        : h.attackTimer > 0
        ? (h.comboStep % 2 === 0 ? 1 : -1) * (h.classId === "warrior" ? 1.38 : 1.05) * (1 - (h.attackTimer / 0.14) * 0.28)
        : 0;
      const wAng = aimAng + swingOff;
      const offArmCol =
        h.classId === "tanker" ? "#94a3b8" :
        h.classId === "archer" ? "#047857" :
        h.classId === "warrior" ? "#94a3b8" :
        h.classId === "wizard" ? "#6b21a8" : "#f8fafc";

      if (hasModularParts) {
        // Uniform semi-chibi 1:3.5 arena size & proportions across ALL 5 classes (Tanker differs only by holding a shield!)
        const RIG_METRICS = {
          tanker:  { tw: 35, headH: 23, headY: -16, headSideH: 23, headYOffset: 0 },
          warrior: { tw: 35, headH: 23, headY: -16, headSideH: 23, headYOffset: 0 },
          priest:  { tw: 31, headH: 23, headY: -16, headSideH: 23, headYOffset: 0 },
          archer:  { tw: 27, headH: 24.5, headY: -16, headSideH: 24.5, headYOffset: -0.5 },
          wizard:  { tw: 25, headH: 26.5, headY: -16.5, headSideH: 26.5, headYOffset: -0.5 }
        };
        const m = RIG_METRICS[h.classId] || RIG_METRICS.warrior;
        const backAng = aimAng + Math.PI;
        const isBlocking = h.classId === "tanker" && (h.aegisTimer > 0 || h.blockTimer > 0);

        // Identical lively 360° billowing cape animation across all 5 classes (including Tanker!)
        const drawCapeLayer = () => {
          const moveFactor = (h.vx || h.vy) ? 1.45 : 0.7;
          const flutter = Math.sin(t * 10 * moveFactor + (h.animWalk || 0)) * 0.22;
          const flutter2 = Math.cos(t * 8 * moveFactor + (h.animWalk || 0)) * 0.14;
          const capeLen = h.classId === "tanker" || h.classId === "warrior" ? 23 : 20;
          ctx.fillStyle = cls.cloakColor;
          ctx.beginPath();
          ctx.moveTo(0, -2);
          ctx.lineTo(Math.cos(backAng - 0.6 + flutter) * capeLen, Math.sin(backAng - 0.6 + flutter) * capeLen + 4);
          if (h.classId === "tanker" || h.classId === "warrior") {
            ctx.lineTo(Math.cos(backAng - 0.2 + flutter2) * (capeLen + 5), Math.sin(backAng - 0.2 + flutter2) * (capeLen + 5) + 5);
            ctx.lineTo(Math.cos(backAng + flutter * 0.6) * (capeLen + 2), Math.sin(backAng + flutter * 0.6) * (capeLen + 2) + 5);
            ctx.lineTo(Math.cos(backAng + 0.22 - flutter2) * (capeLen + 5), Math.sin(backAng + 0.22 - flutter2) * (capeLen + 5) + 5);
          } else {
            ctx.lineTo(Math.cos(backAng + flutter * 0.5) * (capeLen + 5), Math.sin(backAng + flutter * 0.5) * (capeLen + 5) + 5);
          }
          ctx.lineTo(Math.cos(backAng + 0.6 + flutter) * capeLen, Math.sin(backAng + 0.6 + flutter) * capeLen + 4);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = h.classId === "priest" ? "#eab308" : "#0f172a";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        };

        const drawTorsoLayer = () => {
          const tw = m.tw;
          const th = tw * (cp.torso.naturalHeight / cp.torso.naturalWidth);
          const tilt = h.attackTimer > 0 ? (h.dirX >= 0 ? 0.09 : -0.09) : Math.sin(h.animWalk || 0) * 0.04;
          ctx.save();
          ctx.rotate(tilt);
          if (facingMode === "side" && facingSign > 0) ctx.scale(-1, 1);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(cp.torso, -tw / 2, -th * 0.48, tw, th);
          ctx.restore();

          if (h.classId === "wizard") {
            const sigAng = t * 3.2;
            ctx.fillStyle = "#e9d5ff";
            ctx.beginPath();
            ctx.arc(Math.cos(sigAng) * 18, Math.sin(sigAng) * 18, 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        };

        const drawHeadLayer = () => {
          const headReady = cp.headFront && cp.headFront.complete && cp.headSide && cp.headSide.complete && cp.headBack && cp.headBack.complete;
          if (!headReady) return;
          ctx.save();
          ctx.translate(0, m.headY + m.headYOffset);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          if (useSideHead) {
            const hh = m.headSideH;
            const hw = hh * (cp.headSide.naturalWidth / cp.headSide.naturalHeight);
            if (facingSign > 0) ctx.scale(-1, 1);
            ctx.drawImage(cp.headSide, -hw / 2, -hh * 0.56, hw, hh);
          } else if (h.dirY < 0) {
            const hh = m.headH;
            const hw = hh * (cp.headBack.naturalWidth / cp.headBack.naturalHeight);
            ctx.drawImage(cp.headBack, -hw / 2, -hh * 0.56, hw, hh);
          } else {
            const hh = m.headH;
            const hw = hh * (cp.headFront.naturalWidth / cp.headFront.naturalHeight);
            ctx.drawImage(cp.headFront, -hw / 2, -hh * 0.56, hw, hh);
          }
          ctx.restore();

          // Priest slowly rotating solar halo above head
          if (h.classId === "priest") {
            ctx.save();
            ctx.translate(0, m.headY - 12);
            ctx.rotate(t * 1.4);
            ctx.strokeStyle = "#fde047";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(0, 0, 12, 4.4, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = "#fef9c3";
            for (let r = 0; r < 6; r++) {
              const ra = (r * Math.PI) / 3;
              ctx.beginPath();
              ctx.arc(Math.cos(ra) * 12, Math.sin(ra) * 4.4, 1.5, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
        };

        const drawWeaponLayer = () => {
          const wepImg = cp.weapon && cp.weapon.complete && cp.weapon.naturalWidth > 0 ? cp.weapon : null;

          // Warrior heavy cleave slash trail arc attached to sword swing
          if (h.classId === "warrior" && (h.attackTimer > 0 || h.whirlwindTimer > 0)) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            const trailDir = h.whirlwindTimer > 0 ? 1 : (h.comboStep % 2 === 0 ? -1 : 1);
            const grad = ctx.createRadialGradient(0, 0, 16, 0, 0, 52);
            grad.addColorStop(0, "rgba(239, 68, 68, 0)");
            grad.addColorStop(0.65, "rgba(249, 115, 22, 0.52)");
            grad.addColorStop(1, "rgba(254, 240, 138, 0.8)");
            ctx.strokeStyle = grad;
            ctx.lineWidth = h.whirlwindTimer > 0 ? 12 : 10;
            ctx.beginPath();
            ctx.arc(0, 0, 40, wAng - trailDir * 1.15, wAng);
            ctx.stroke();
            ctx.restore();
          }

          // Off-hand arms for non-Tanker classes
          if (h.classId === "archer") {
            ctx.save();
            ctx.rotate(aimAng);
            ctx.fillStyle = offArmCol;
            ctx.strokeStyle = "#0f172a";
            ctx.lineWidth = 1.4;
            ctx.fillRect(5, -11, 10, 4.5);
            ctx.strokeRect(5, -11, 10, 4.5);
            const pull = h.attackTimer > 0 ? -8 * Math.sin((h.attackTimer / 0.14) * Math.PI) - 1.5 : -1;
            ctx.fillRect(5 + pull, 6.5, 10, 4.5);
            ctx.strokeRect(5 + pull, 6.5, 10, 4.5);
            ctx.restore();
          } else if (h.classId === "wizard" || h.classId === "priest") {
            ctx.save();
            ctx.rotate(aimAng);
            ctx.fillStyle = offArmCol;
            ctx.strokeStyle = "#0f172a";
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.ellipse(9 + armBob * 0.4, -11, 5.5, 3.8, -0.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = h.classId === "wizard" ? "#c084fc" : "#fde047";
            ctx.beginPath();
            ctx.arc(14 + armBob * 0.4, -12, 2.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          ctx.save();
          ctx.rotate(wAng);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.fillStyle = offArmCol;
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 1.4;
          if (h.classId !== "archer") {
            ctx.fillRect(4, 6.5, 11, 5);
            ctx.strokeRect(4, 6.5, 11, 5);
          }

          let glowX = 36, glowY = 0;
          if (h.classId === "tanker" && wepImg) {
            const ww = 48;
            const wh = ww * (wepImg.naturalHeight / wepImg.naturalWidth);
            ctx.drawImage(wepImg, 8, -wh / 2 + 5, ww, wh);
            glowX = 34; glowY = 5;
          } else if (h.classId === "archer") {
            const bh = 41;
            const bw = wepImg ? bh * (wepImg.naturalWidth / wepImg.naturalHeight) : 12;
            const pull = h.attackTimer > 0 ? -9 * Math.sin((h.attackTimer / 0.14) * Math.PI) - 1.5 : -1.5;
            if (wepImg) ctx.drawImage(wepImg, 12, -bh / 2, bw, bh);
            // Animated bowstring flex + nocked emerald-gold arrow
            ctx.strokeStyle = "#fef3c7";
            ctx.lineWidth = 1.45;
            ctx.beginPath();
            ctx.moveTo(13, -18.5);
            ctx.lineTo(13 + pull, 0);
            ctx.lineTo(13, 18.5);
            ctx.stroke();
            ctx.strokeStyle = h.attackTimer > 0 ? "#fde047" : "#6ee7b7";
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(13 + pull, 0);
            ctx.lineTo(29 + pull * 0.35, 0);
            ctx.stroke();
            glowX = 27;
          } else if (h.classId === "warrior" && wepImg) {
            const ww = 56;
            const wh = ww * (wepImg.naturalHeight / wepImg.naturalWidth);
            ctx.drawImage(wepImg, 6, -wh / 2 + 3, ww, wh);
            glowX = 40; glowY = 3;
          } else if (h.classId === "wizard" && wepImg) {
            const ww = 47;
            const wh = ww * (wepImg.naturalHeight / wepImg.naturalWidth);
            ctx.drawImage(wepImg, 5, -wh / 2 + 2, ww, wh);
            glowX = 44; glowY = 2;
          } else if (h.classId === "priest" && wepImg) {
            const ww = 46;
            const wh = ww * (wepImg.naturalHeight / wepImg.naturalWidth);
            ctx.drawImage(wepImg, 5, -wh / 2 + 2, ww, wh);
            glowX = 39; glowY = 2;
          }

          // Additive Weapon Glow / Wizard Crescent Tip Bloom / Holy Radiance
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const pulse = 0.88 + 0.14 * Math.sin(t * 5.2);
          const glowR = (h.classId === "wizard" ? 16 : 12) * (h.attackTimer > 0 ? 1.45 : pulse);
          const rg = ctx.createRadialGradient(glowX, glowY, 1, glowX, glowY, glowR);
          rg.addColorStop(0, h.attackTimer > 0 ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.42)");
          rg.addColorStop(0.45, h.classId === "wizard" ? "#c084fc" : weaponTint);
          rg.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(glowX, glowY, glowR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          ctx.restore();
        };

        const drawShieldLayer = () => {
          if (h.classId !== "tanker") return;
          const shImg = cp.shield && cp.shield.complete && cp.shield.naturalWidth > 0 ? cp.shield : null;
          if (!shImg) return;

          // Proportional off-hand shield following the exact same 360° dynamic arm kinematics as other classes
          const baseW = 17.5;
          const baseH = baseW * (shImg.naturalHeight / shImg.naturalWidth);
          const shieldAng = aimAng - 1.1;
          const push = isBlocking ? 3.5 : 0;
          const posX = Math.cos(shieldAng) * 15 + Math.cos(aimAng) * push;
          const posY = Math.sin(shieldAng) * 11 + Math.sin(aimAng) * push + 1;

          ctx.save();
          // Articulated off-hand forearm holding the shield
          ctx.save();
          ctx.rotate(aimAng);
          ctx.fillStyle = "#94a3b8";
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 1.4;
          ctx.fillRect(3, -15, 11 + push, 5);
          ctx.strokeRect(3, -15, 11 + push, 5);
          ctx.restore();

          ctx.translate(posX, posY);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(shImg, -baseW / 2, -baseH / 2, baseW, baseH);

          if (isBlocking) {
            ctx.globalCompositeOperation = "lighter";
            ctx.strokeStyle = "rgba(125, 211, 252, 0.85)";
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(0, -baseH * 0.48);
            ctx.lineTo(baseW * 0.48, -baseH * 0.30);
            ctx.quadraticCurveTo(baseW * 0.48, baseH * 0.20, 0, baseH * 0.50);
            ctx.quadraticCurveTo(-baseW * 0.48, baseH * 0.20, -baseW * 0.48, -baseH * 0.30);
            ctx.closePath();
            ctx.stroke();
          }
          ctx.restore();
        };

        const layerMap = {
          cape: drawCapeLayer,
          torso: drawTorsoLayer,
          head: drawHeadLayer,
          weapon: drawWeaponLayer,
          shield: drawShieldLayer
        };

        // Shared 8-direction z-index stacking across all classes; Tanker adds off-hand shield layer
        const order = facingMode === "back"
          ? (h.classId === "tanker" ? ["weapon", "shield", "torso", "cape", "head"] : ["weapon", "torso", "cape", "head"])
          : (h.classId === "tanker" ? ["cape", "torso", "head", "weapon", "shield"] : ["cape", "torso", "head", "weapon"]);
        for (const key of order) {
          layerMap[key]();
        }
      } else {
        // Overhead Top-View Fallback / Cave Mode (compact tactical clarity)
        const backAng = aimAng + Math.PI;
        const moveSpeedFactor = (h.vx || h.vy) ? 1.45 : 0.7;
        const flutter = Math.sin(t * 10 * moveSpeedFactor + (h.animWalk || 0)) * 0.22;
        const capeLen = h.classId === "tanker" ? 26 : h.classId === "warrior" ? 24 : 21;
        ctx.fillStyle = cls.cloakColor;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(backAng - 0.62 + flutter) * capeLen, Math.sin(backAng - 0.62 + flutter) * capeLen);
        ctx.lineTo(Math.cos(backAng + flutter * 0.5) * (capeLen + 5), Math.sin(backAng + flutter * 0.5) * (capeLen + 5));
        ctx.lineTo(Math.cos(backAng + 0.62 + flutter) * capeLen, Math.sin(backAng + 0.62 + flutter) * capeLen);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = h.classId === "priest" ? "#eab308" : "#0f172a";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.save();
        ctx.rotate(aimAng);
        ctx.fillStyle = bodyColor;
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, h.classId === "tanker" ? 14 : 12, h.classId === "tanker" ? 18 : 15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = cls.color;
        ctx.beginPath();
        ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate(wAng);
        const wepImg = cp && cp.weapon && cp.weapon.complete && cp.weapon.naturalWidth > 0 ? cp.weapon : null;
        if (wepImg) {
          const wh = h.classId === "archer" ? 36 : 15;
          const ww = h.classId === "archer" ? wh * (wepImg.naturalWidth / wepImg.naturalHeight) : 44;
          ctx.drawImage(wepImg, 8, -wh / 2, ww, wh);
        }
        ctx.restore();
      }

      // Label above ally ONLY (HP, MP, XP live strictly in top-left HUD corner!)
      if (!isPlayer) {
        ctx.font = "700 10px Inter, Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#090d14";
        ctx.fillText(cls.name, 1, -31);
        ctx.fillStyle = cls.color;
        ctx.fillText(cls.name, 0, -32);
      }

      ctx.restore();
    }

    drawHeroPreview(targetCanvas, engine) {
      if (!targetCanvas || !engine) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = parseInt(targetCanvas.getAttribute("width"), 10) || 170;
      const ch = parseInt(targetCanvas.getAttribute("height"), 10) || 215;
      if (targetCanvas.width !== Math.round(cw * dpr)) {
        targetCanvas.width = Math.round(cw * dpr);
        targetCanvas.height = Math.round(ch * dpr);
      }
      const g = targetCanvas.getContext("2d");
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, cw, ch);
      const w = cw;
      const h = ch;

      const cls = HERO_CLASSES[engine.player.classId] || HERO_CLASSES.tanker;
      // Glowing showcase floor pedestal
      const pg = g.createRadialGradient(w / 2, h * 0.85, 6, w / 2, h * 0.85, w * 0.34);
      pg.addColorStop(0, "rgba(56, 189, 248, 0.38)");
      pg.addColorStop(0.6, "rgba(15, 23, 42, 0.5)");
      pg.addColorStop(1, "rgba(15, 23, 42, 0)");
      g.fillStyle = pg;
      g.beginPath(); g.ellipse(w / 2, h * 0.85, w * 0.32, 13, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = cls.color;
      g.lineWidth = 2;
      g.beginPath(); g.ellipse(w / 2, h * 0.85, w * 0.24, 9, 0, 0, Math.PI * 2); g.stroke();

      // Strictly render Normal-Proportion (1:7 heroic) statusPortrait separated from Arena semi-chibi sprites!
      const sp = this.statusPortraits && this.statusPortraits[cls.id];
      if (sp && sp.complete && sp.naturalWidth > 0) {
        const maxH = h * 0.82;
        const maxW = w * 0.88;
        const ratio = Math.min(maxW / sp.naturalWidth, maxH / sp.naturalHeight);
        const dw = sp.naturalWidth * ratio;
        const dh = sp.naturalHeight * ratio;
        const breathY = Math.sin((engine.time || 0) * 2.4) * 2;
        g.save();
        g.imageSmoothingEnabled = true;
        g.imageSmoothingQuality = "high";
        g.drawImage(sp, (w - dw) / 2, h * 0.86 - dh + breathY, dw, dh);
        g.restore();
        return;
      }

      if (sp && !sp.complete) {
        sp.addEventListener("load", () => this.drawHeroPreview(targetCanvas, engine), { once: true });
      }
    }

    _drawMinimap(ctx, engine, map) {
      const mw = 148;
      const mh = Math.round(mw * (MAP_H / MAP_W));
      const mx = this.viewW - mw - 12;
      const my = 12;

      ctx.fillStyle = "rgba(9, 13, 20, 0.72)";
      ctx.fillRect(mx - 2, my - 2, mw + 4, mh + 4);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(mx - 2, my - 2, mw + 4, mh + 4);

      const sx = mw / WORLD_W;
      const sy = mh / WORLD_H;

      // Portals
      if (map.portals) {
        ctx.fillStyle = "#10b981";
        for (const p of map.portals) {
          ctx.fillRect(mx + p.x * TILE_SIZE * sx, my + p.y * TILE_SIZE * sy, Math.max(4, p.w * TILE_SIZE * sx), Math.max(4, p.h * TILE_SIZE * sy));
        }
      }
      // Enemies
      for (const e of engine.enemies) {
        if (e.dead) continue;
        ctx.fillStyle = e.isBoss ? "#f59e0b" : "#ef4444";
        ctx.fillRect(mx + e.x * sx - 2, my + e.y * sy - 2, e.isBoss ? 5 : 3.5, e.isBoss ? 5 : 3.5);
      }
      // Allies
      ctx.fillStyle = "#38bdf8";
      for (const a of engine.allies) {
        ctx.fillRect(mx + a.x * sx - 2, my + a.y * sy - 2, 3.5, 3.5);
      }
      // Player dot
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(mx + engine.player.x * sx, my + engine.player.y * sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  window.SoltiaHDRenderer = SoltiaHDRenderer;
})();
