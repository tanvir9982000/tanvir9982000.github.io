// Copyright © 2026 Tanvir Rahman
"use strict";

(() => {
    const RATE = 22050;
    const SETTINGS_KEY = "tanvir-tetris-muted";

    function tone(milliseconds, ...notes) {
        const length = Math.floor(RATE * milliseconds / 1000);
        const samples = new Float32Array(length * notes.length);
        notes.forEach((pitch, note) => {
            for (let i = 0; i < length; i++) {
                const phase = 2 * Math.PI * i * pitch / RATE;
                const attack = Math.min(1, i / (RATE * 0.005));
                const release = 1 - i / (length - 1);
                samples[note * length + i] = (Math.sin(phase) + 0.22 * Math.sin(2 * phase)) * attack * release * 0.2;
            }
        });
        return samples;
    }

    function sharpDrop() {
        const samples = new Float32Array(Math.floor(RATE * 0.038));
        for (let i = 0; i < samples.length; i++) {
            const time = i / RATE;
            const phase = 2 * Math.PI * time * (1750 - 8500 * time);
            const release = 1 - i / (samples.length - 1);
            const wave = Math.sin(phase) + 0.38 * Math.sin(2 * phase);
            samples[i] = wave * Math.min(1, time * 1000) * release ** 2 * 0.26;
        }
        return samples;
    }

    function withBlast(drop) {
        const count = Math.floor(RATE * 0.18);
        const samples = new Float32Array(drop.length + count);
        samples.set(drop);
        let noise = 0;
        for (let i = 0; i < count; i++) {
            noise += (2 * Math.random() - 1 - noise) * 0.42;
            const time = i / RATE;
            const phase = 2 * Math.PI * time * (112 - 160 * time);
            const release = 1 - i / (count - 1);
            const wave = noise * 0.37 + Math.sin(phase) * 0.14;
            samples[drop.length + i] = wave * Math.min(1, time * 450) * release ** 2;
        }
        return samples;
    }

    class GameAudio {
        constructor() {
            this.muted = false;
            try { this.muted = localStorage.getItem(SETTINGS_KEY) === "1"; }
            catch { /* Some browsers block storage for local files. */ }
        }

        unlock() {
            if (this.muted) return;
            if (!this.context) {
                const Audio = window.AudioContext || window.webkitAudioContext;
                if (!Audio) return;
                this.context = new Audio();
                const drop = sharpDrop();
                const samples = {
                    drop: tone(36, 185, 98),
                    rotate: tone(24, 660, 880),
                    clear: tone(80, 523, 659, 784),
                    blastDrop: drop,
                    detonation: withBlast(drop)
                };
                this.cues = {};
                for (const [name, clip] of Object.entries(samples)) {
                    const buffer = this.context.createBuffer(1, clip.length, RATE);
                    buffer.getChannelData(0).set(clip);
                    this.cues[name] = buffer;
                }
            }
            if (this.context.state !== "running") this.context.resume().catch(() => {});
        }

        play(name) {
            if (this.muted || !this.context) return;
            this.current?.stop();
            const source = this.context.createBufferSource();
            source.buffer = this.cues[name];
            source.connect(this.context.destination);
            source.onended = () => {
                if (this.current === source) this.current = null;
                source.disconnect();
            };
            this.current = source;
            source.start();
        }

        toggle() {
            this.muted = !this.muted;
            if (this.muted) {
                this.current?.stop();
                this.current = null;
            } else {
                this.unlock();
            }
            try { localStorage.setItem(SETTINGS_KEY, this.muted ? "1" : "0"); }
            catch { /* The current session can still be muted. */ }
        }
    }

    globalThis.GameAudio = GameAudio;
})();
