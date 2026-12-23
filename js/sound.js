(function () {
  class SoltiaAudio {
    constructor() {
      this.enabled = true;
      this.ctx = null;
      this._lastPlay = {};
    }

    unlock() {
      this._ensureCtx();
    }

    _ensureCtx() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx({ latencyHint: "interactive" });
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggle() {
      this.enabled = !this.enabled;
      return this.enabled;
    }

    _allow(key, minGapMs = 35) {
      const now = performance.now();
      const prev = this._lastPlay[key] || 0;
      if (now - prev < minGapMs) return false;
      this._lastPlay[key] = now;
      return true;
    }

    _tone(freq, dur, type = "square", vol = 0.06, slideTo = null, delay = 0) {
      const ctx = this._ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + dur);
      }
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.015);
    }

    playSlash(comboStep = 0, heavy = false) {
      if (!this._allow("slash", 45)) return;
      const base = heavy ? 220 : 340 + comboStep * 70;
      this._tone(base, heavy ? 0.14 : 0.085, "sawtooth", heavy ? 0.08 : 0.055, heavy ? 70 : 120);
    }

    playArrow() {
      if (!this._allow("arrow", 40)) return;
      this._tone(780, 0.075, "triangle", 0.055, 290);
      this._tone(1120, 0.04, "sine", 0.025, 480);
    }

    playShieldBash() {
      if (!this._allow("bash", 60)) return;
      this._tone(160, 0.16, "square", 0.09, 55);
      this._tone(420, 0.09, "triangle", 0.05, 160, 0.01);
    }

    playBlock() {
      if (!this._allow("block", 70)) return;
      this._tone(680, 0.09, "triangle", 0.06, 360);
    }

    playArcane() {
      if (!this._allow("arcane", 45)) return;
      this._tone(580, 0.1, "sine", 0.055, 920);
    }

    playFireball() {
      if (!this._allow("fire", 60)) return;
      this._tone(190, 0.24, "sawtooth", 0.085, 65);
      this._tone(340, 0.18, "triangle", 0.05, 110, 0.03);
    }

    playFrost() {
      if (!this._allow("frost", 60)) return;
      this._tone(1180, 0.14, "sine", 0.055, 620);
      this._tone(880, 0.18, "triangle", 0.045, 420, 0.04);
    }

    playLightning() {
      if (!this._allow("bolt", 60)) return;
      this._tone(960, 0.08, "sawtooth", 0.065, 220);
      this._tone(1320, 0.06, "square", 0.04, 340, 0.035);
    }

    playHoly() {
      if (!this._allow("holy", 55)) return;
      this._tone(523, 0.12, "sine", 0.055, 659);
      this._tone(784, 0.16, "triangle", 0.04, 1046, 0.04);
    }

    playBlink() {
      if (!this._allow("blink", 60)) return;
      this._tone(420, 0.09, "sine", 0.06, 1180);
    }

    playHit(isCrit = false) {
      if (!this._allow("hit", 35)) return;
      this._tone(isCrit ? 240 : 145, isCrit ? 0.11 : 0.075, "triangle", isCrit ? 0.085 : 0.055, 52);
      if (isCrit) {
        this._tone(640, 0.07, "square", 0.04, 920, 0.015);
      }
    }

    playPlayerHurt() {
      if (!this._allow("hurt", 90)) return;
      this._tone(160, 0.12, "sawtooth", 0.075, 68);
    }

    playDash() {
      if (!this._allow("dash", 60)) return;
      this._tone(260, 0.08, "sine", 0.05, 520);
    }

    playSkill(element = 1) {
      if (element === 1) {
        this._tone(420, 0.16, "sine", 0.065, 860);
      } else if (element === 2) {
        this.playFireball();
      } else if (element === 3) {
        this.playLightning();
      } else {
        this._tone(140, 0.2, "triangle", 0.08, 210);
      }
    }

    playPickup() {
      if (!this._allow("pickup", 50)) return;
      this._tone(523, 0.06, "sine", 0.055);
      this._tone(784, 0.09, "sine", 0.055, null, 0.05);
    }

    playHeal() {
      if (!this._allow("heal", 80)) return;
      this._tone(440, 0.08, "sine", 0.05);
      this._tone(554, 0.08, "sine", 0.05, null, 0.06);
      this._tone(659, 0.14, "sine", 0.06, null, 0.12);
    }

    playLevelUp() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((n, i) => this._tone(n, 0.13, "triangle", 0.07, null, i * 0.07));
    }

    playRefineSuccess() {
      this._tone(320, 0.07, "square", 0.06);
      this._tone(640, 0.09, "triangle", 0.07, null, 0.06);
      this._tone(960, 0.18, "sine", 0.075, null, 0.13);
    }

    playRefineFail(shattered = false) {
      if (shattered) {
        this._tone(260, 0.12, "sawtooth", 0.09, 85);
        this._tone(190, 0.2, "sawtooth", 0.09, 48, 0.08);
      } else {
        this._tone(260, 0.13, "triangle", 0.07, 140);
      }
    }

    playBossRoar() {
      this._tone(105, 0.32, "sawtooth", 0.09, 52);
      this._tone(146, 0.26, "square", 0.05, 66, 0.07);
    }

    playSwitchClass() {
      this._tone(392, 0.06, "triangle", 0.055);
      this._tone(587, 0.1, "sine", 0.06, null, 0.05);
    }
  }

  window.SoltiaSound = new SoltiaAudio();
})();
