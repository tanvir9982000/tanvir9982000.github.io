// Copyright © 2026 Tanvir Rahman
"use strict";

(() => {
    const { Game, CELLS, NAMES, WIDTH, HEIGHT, WATERDROP, BLAST } = globalThis.TetrisGame;
    const CELL = 30;
    const BLAST_DURATION = 280;
    const CLEAR_DURATION = 900;
    const PALETTE = [
        ["#9af2ff", "#38dff6", "#08aecb", "#04566f"],
        ["#fff2ab", "#ffdf65", "#e7a90b", "#765301"],
        ["#edcaff", "#ca91ff", "#9b4de4", "#53258b"],
        ["#d1ffb2", "#9bef72", "#5fcf32", "#2f6919"],
        ["#ffc0df", "#ff7cba", "#dd3089", "#781c50"],
        ["#c6d8ff", "#83a2ff", "#406cf1", "#263f9c"],
        ["#ffddaf", "#ffad68", "#e56b20", "#82421b"],
        ["#a1f1ff", "#73e7ff", "#46bbd8", "#327189"],
        ["#ffc2bc", "#ff7c78", "#ee233a", "#88162a"]
    ];
    const DIM_BLAST = ["#b35d6b", "#ad394a", "#8e1d30", "#4a111c"];
    const ATTRACT = [
        "..........", "..........", "..........", "..........", "..........",
        "..........", "..........", "..........", "..........", "..........",
        "..........", "..........", "....3.....", "...333....", "..........",
        "..........", ".........6", "22..7...66", "22777...65", "111144.555"
    ];
    const KEYS = {
        ArrowLeft: "left", ArrowRight: "right", ArrowDown: "soft",
        ArrowUp: "cw", KeyX: "cw", KeyZ: "ccw", Space: "hard", KeyC: "hold",
        Enter: "main", Escape: "pause", KeyP: "pause", KeyM: "sound"
    };
    const held = new Map();
    const audio = new globalThis.GameAudio();
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const byId = id => document.getElementById(id);
    const stage = byId("stage"), overlay = byId("overlay");
    const start = byId("start"), pause = byId("pause"), sound = byId("sound");
    const status = byId("status"), summary = byId("summary");
    const score = byId("score"), level = byId("level"), lines = byId("lines"), pointsLabel = byId("points");
    const holdState = byId("hold-state");
    const board = surface(byId("board"));
    const previews = [...document.querySelectorAll(".preview")].map(surface);
    const heldPreview = surface(byId("held"));

    let direction = 0, repeatDelay = 0, blinkAge = 0;
    let blastAge = BLAST_DURATION, clearAge = CLEAR_DURATION;
    let blastCells = [], clearRows = [], clearPoints = 0;
    let previousTime = null, previousState = null, dirty = true;
    const game = new Game(onLock);

    function surface(canvas) {
        const { width, height } = canvas;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        const ctx = canvas.getContext("2d");
        ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
        return { canvas, ctx, width, height };
    }

    function onLock({ kind, rows, points, blast }) {
        if (kind === BLAST) {
            blastCells = blast;
            blastAge = 0;
            audio.play("detonation");
        } else if (rows.length) {
            clearRows = rows;
            clearPoints = points;
            clearAge = 0;
            audio.play("clear");
        } else {
            audio.play("drop");
        }
    }

    function tile(ctx, kind, x, y, size, ghost = false, settled = false) {
        const colors = kind === BLAST && !reducedMotion.matches && blinkAge >= 500 ? DIM_BLAST : PALETTE[kind];
        if (ghost) {
            ctx.strokeStyle = PALETTE[kind][2];
            ctx.globalAlpha = 0.58;
            ctx.strokeRect(x + 3.5, y + 3.5, size - 7, size - 7);
            ctx.globalAlpha = 1;
            return;
        }

        const inset = Math.max(1, Math.floor(size / 15));
        const edge = size - 2 * inset;
        x += inset;
        y += inset;
        const face = ctx.createLinearGradient(0, y, 0, y + edge);
        if (kind === WATERDROP) {
            face.addColorStop(0, settled ? "#ffffff" : "rgba(168, 245, 255, .57)");
            face.addColorStop(0.52, settled ? "#ffffff" : "rgba(72, 188, 228, .28)");
            face.addColorStop(1, settled ? "#dfeffc" : "rgba(57, 150, 200, .16)");
            ctx.strokeStyle = settled ? "#a7c1d8" : "#7ad9ed";
        } else {
            face.addColorStop(0, colors[0]);
            face.addColorStop(0.36, colors[1]);
            face.addColorStop(0.42, colors[2]);
            face.addColorStop(1, colors[3]);
            ctx.strokeStyle = colors[3];
        }
        ctx.fillStyle = face;
        ctx.fillRect(x, y, edge, edge);
        ctx.strokeRect(x + 0.5, y + 0.5, edge - 1, edge - 1);
        ctx.fillStyle = kind === WATERDROP ? "#ffffffb8" : "#ffffff8c";
        ctx.fillRect(x + 2, y + 1, edge - 4, 1);
    }

    function drawBoard() {
        const { ctx, width, height } = board;
        ctx.fillStyle = "#0a101b";
        ctx.fillRect(0, 0, width, height);
        ctx.strokeStyle = "#192437";
        ctx.beginPath();
        for (let x = CELL; x < width; x += CELL) {
            ctx.moveTo(x + 0.5, 0);
            ctx.lineTo(x + 0.5, height);
        }
        for (let y = CELL; y < height; y += CELL) {
            ctx.moveTo(0, y + 0.5);
            ctx.lineTo(width, y + 0.5);
        }
        ctx.stroke();

        if (game.state === "ready") {
            ATTRACT.forEach((row, y) => [...row].forEach((cell, x) => {
                if (cell !== ".") tile(ctx, Number(cell) - 1, x * CELL, y * CELL, CELL);
            }));
            return;
        }

        game.board.forEach((row, y) => row.forEach((cell, x) => {
            if (cell) tile(ctx, cell - 1, x * CELL, y * CELL, CELL, false, true);
        }));
        if (game.state === "playing" || game.state === "paused") {
            const ghost = game.ghostY();
            const shape = CELLS[game.kind][game.rotation];
            for (const [x, y] of shape) {
                if (ghost + y >= 0) tile(ctx, game.kind, (game.x + x) * CELL, (ghost + y) * CELL, CELL, true);
            }
            for (const [x, y] of shape) {
                if (game.y + y >= 0) tile(ctx, game.kind, (game.x + x) * CELL, (game.y + y) * CELL, CELL);
            }
        }

        if (clearAge < 200) {
            ctx.fillStyle = "#cdf978";
            ctx.globalAlpha = 0.6 * (1 - clearAge / 200);
            for (const y of clearRows) ctx.fillRect(0, y * CELL, width, CELL);
            ctx.globalAlpha = 1;
        }
        if (blastAge < BLAST_DURATION) {
            const progress = blastAge / BLAST_DURATION;
            const inset = 1 + progress * 8;
            const size = CELL - inset * 2;
            ctx.globalAlpha = 0.75 * (1 - progress);
            ctx.fillStyle = "#ff4439";
            ctx.strokeStyle = "#ffbc80";
            for (const [x, y] of blastCells) {
                ctx.fillRect(x * CELL + inset, y * CELL + inset, size, size);
                ctx.strokeRect(x * CELL + inset, y * CELL + inset, size, size);
            }
            ctx.globalAlpha = 1;
        }
    }

    function drawPreview(surface, kind, size, label) {
        const { ctx, width, height, canvas } = surface;
        ctx.clearRect(0, 0, width, height);
        const description = kind < 0 ? label : label + ": " + NAMES[kind];
        if (canvas.getAttribute("aria-label") !== description) canvas.setAttribute("aria-label", description);
        if (kind < 0) return;
        const cells = CELLS[kind][0];
        const xs = cells.map(([x]) => x), ys = cells.map(([, y]) => y);
        const left = Math.min(...xs), right = Math.max(...xs);
        const top = Math.min(...ys), bottom = Math.max(...ys);
        const columns = right - left + 1, rows = bottom - top + 1;
        const cellSize = Math.min(size, Math.floor((width - 6) / columns), Math.floor((height - 6) / rows));
        const offsetX = (width - columns * cellSize) / 2;
        const offsetY = (height - rows * cellSize) / 2;
        for (const [x, y] of cells) {
            tile(ctx, kind, offsetX + (x - left) * cellSize, offsetY + (y - top) * cellSize, cellSize);
        }
    }

    function setText(node, value) {
        if (node.textContent !== value) node.textContent = value;
    }

    function render() {
        drawBoard();
        drawPreview(previews[0], game.queue[0], 21, "Next");
        drawPreview(previews[1], game.queue[1], 12, "Second");
        drawPreview(previews[2], game.queue[2], 12, "Third");
        drawPreview(heldPreview, game.held, 17, game.held < 0 ? "Hold empty" : "Held");
        setText(holdState, game.held < 0 ? "Empty" : game.holdUsed ? "Used" : "Ready");
        setText(score, String(game.score).padStart(6, "0"));
        setText(level, String(game.level).padStart(2, "0"));
        setText(lines, String(game.lines).padStart(2, "0"));
        pointsLabel.hidden = clearAge >= CLEAR_DURATION;
        setText(pointsLabel, "+" + clearPoints);
        pointsLabel.style.opacity = Math.min(1, (CLEAR_DURATION - clearAge) / 550);
        if (game.state === previousState) return;
        previousState = game.state;
        overlay.hidden = game.state === "playing";
        pause.disabled = game.state === "ready" || game.state === "over";
        setText(pause, game.state === "paused" ? "Resume" : "Pause");
        setText(status, { ready: "Ready to play?", paused: "Paused", over: "Game over" }[game.state] || "");
        setText(start, { ready: "Start game", paused: "Resume", over: "Play again" }[game.state] || "");
        summary.hidden = game.state !== "over";
        setText(summary, game.state === "over" ? "Score " + game.score.toLocaleString() : "");
    }

    function updateSound() {
        setText(sound, audio.muted ? "Sound off" : "Sound on");
        sound.setAttribute("aria-pressed", String(audio.muted));
    }

    function resetInput() {
        held.clear();
        direction = 0;
        previousTime = null;
    }

    function togglePause() {
        if (game.state !== "paused" && game.state !== "playing") return;
        game.state = game.state === "playing" ? "paused" : "playing";
        resetInput();
        dirty = true;
        if (game.state === "playing") stage.focus({ preventScroll: true });
    }

    function mainAction() {
        audio.unlock();
        if (game.state === "playing" || game.state === "paused") {
            togglePause();
            return;
        }
        blastAge = BLAST_DURATION;
        clearAge = CLEAR_DURATION;
        blinkAge = 0;
        game.start();
        resetInput();
        stage.focus({ preventScroll: true });
        dirty = true;
    }

    function setDirection(next) {
        direction = next;
        repeatDelay = 155;
    }

    function act(action) {
        if (action === "sound") { audio.toggle(); updateSound(); return; }
        if (action === "main") { mainAction(); return; }
        if (action === "pause") { togglePause(); return; }
        if (game.state !== "playing") return;
        switch (action) {
            case "left": case "right":
                setDirection(action === "left" ? -1 : 1);
                game.move(direction);
                break;
            case "soft":
                if (game.softStep()) audio.play(game.kind === BLAST ? "blastDrop" : "drop");
                break;
            case "cw": case "ccw":
                if (game.rotate(action === "cw" ? 1 : -1)) audio.play("rotate");
                break;
            case "hard": game.drop(); break;
            case "hold": game.hold(); break;
        }
        dirty = true;
    }

    function repeatable(action) { return action === "left" || action === "right" || action === "soft"; }

    function press(action, source) {
        if (game.state === "playing" && repeatable(action)) held.set(source, action);
        act(action);
    }

    function release(source) {
        const released = held.get(source);
        held.delete(source);
        if (released !== "left" && released !== "right") return;
        const active = [...held.values()].filter(action => action === "left" || action === "right").pop();
        const next = active === "left" ? -1 : active === "right" ? 1 : 0;
        if (next !== direction) setDirection(next);
    }

    document.addEventListener("keydown", event => {
        const action = KEYS[event.code];
        if (!action || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.target instanceof HTMLButtonElement && (event.code === "Enter" || event.code === "Space")) return;
        if (action === "hard" && game.state !== "playing") return;
        event.preventDefault();
        if (!event.repeat) press(action, event.code);
    });
    document.addEventListener("keyup", event => release(event.code));

    start.addEventListener("click", mainAction);
    pause.addEventListener("click", event => {
        togglePause();
        if (event.detail) stage.focus({ preventScroll: true });
    });
    sound.addEventListener("click", event => {
        act("sound");
        if (event.detail && game.state === "playing") stage.focus({ preventScroll: true });
    });

    for (const button of document.querySelectorAll("[data-action]")) {
        const action = button.dataset.action;
        if (repeatable(action)) {
            button.addEventListener("pointerdown", event => {
                if (event.button !== 0) return;
                event.preventDefault();
                button.setPointerCapture(event.pointerId);
                press(action, event.pointerId);
            });
            for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
                button.addEventListener(type, event => release(event.pointerId));
            }
        }
        button.addEventListener("click", event => {
            if (repeatable(action) && event.detail) return;
            act(action);
            stage.focus({ preventScroll: true });
        });
    }

    function suspend() {
        if (game.state === "playing") togglePause();
        else resetInput();
    }

    window.addEventListener("blur", suspend);
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) suspend();
        previousTime = null;
    });

    function tick(now) {
        const elapsed = previousTime === null ? 0 : Math.min(100, now - previousTime);
        previousTime = now;
        if (game.state !== "paused" && (clearAge < CLEAR_DURATION || blastAge < BLAST_DURATION)) {
            clearAge = Math.min(CLEAR_DURATION, clearAge + elapsed);
            blastAge = Math.min(BLAST_DURATION, blastAge + elapsed);
            dirty = true;
        }
        if (game.state === "playing") {
            blinkAge = (blinkAge + elapsed) % 1000;
            if (direction) {
                repeatDelay -= elapsed;
                while (repeatDelay <= 0) {
                    game.move(direction);
                    repeatDelay += 48;
                }
            }
            game.tick(elapsed, [...held.values()].includes("soft"));
            dirty = true;
        }
        if (dirty) {
            render();
            dirty = false;
        }
        requestAnimationFrame(tick);
    }

    updateSound();
    render();
    requestAnimationFrame(tick);
})();
