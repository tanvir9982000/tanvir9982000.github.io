// Copyright © 2026 Tanvir Rahman
"use strict";

(() => {
    const WIDTH = 10, HEIGHT = 20;
    const WATERDROP = 7, BLAST = 8, LINES_PER_LEVEL = 10;
    const SHAPES = [
        "....XXXX........", ".XX..XX.........", ".X..XXX.........",
        ".XX.XX..........", "XX...XX.........", "X...XXX.........", "..X.XXX.........",
        ".X..............", ".X..XXX..X......"
    ];
    const NAMES = ["I", "O", "T", "S", "Z", "J", "L", "Waterdrop", "Blast"];
    const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [0, -2]];
    const EDGES = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const LINE_SCORES = [0, 100, 300, 500, 800];

    function canRotate(kind) {
        return kind !== 1 && kind !== WATERDROP && kind !== BLAST;
    }

    const CELLS = SHAPES.map((shape, kind) => {
        let cells = [];
        for (let index = 0; index < shape.length; index++) {
            if (shape[index] === "X") cells.push([index % 4, Math.floor(index / 4)]);
        }
        const rotations = [];
        for (let turn = 0; turn < 4; turn++) {
            rotations.push(cells);
            if (canRotate(kind)) cells = cells.map(([x, y]) => [(kind === 0 ? 3 : 2) - y, x]);
        }
        return rotations;
    });

    class Game {
        constructor(onLock = () => {}) {
            this.onLock = onLock;
            this.board = Array.from({ length: HEIGHT }, () => new Uint8Array(WIDTH));
            this.queue = [];
            this.start();
            this.state = "ready";
        }

        get level() { return 1 + Math.floor(this.lines / LINES_PER_LEVEL); }

        start() {
            this.board.forEach(row => row.fill(0));
            this.score = this.lines = 0;
            this.held = -1;
            this.holdUsed = false;
            this.state = "playing";
            this.queue.length = 0;
            this.nextSpecial = Math.random() < 0.5 ? WATERDROP : BLAST;
            this.spawn(this.draw());
        }

        draw() {
            if (this.queue.length < 4) {
                const bag = [0, 1, 2, 3, 4, 5, 6, this.nextSpecial];
                this.nextSpecial = this.nextSpecial === WATERDROP ? BLAST : WATERDROP;
                for (let i = bag.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [bag[i], bag[j]] = [bag[j], bag[i]];
                }
                this.queue.push(...bag);
            }
            return this.queue.shift();
        }

        spawn(kind) {
            this.kind = kind;
            this.x = 3;
            this.y = this.rotation = 0;
            this.fallTime = this.lockTime = this.resets = 0;
            if (!this.fits(this.x, this.y)) this.state = "over";
        }

        fits(x, y, rotation = this.rotation) {
            return CELLS[this.kind][rotation].every(([dx, dy]) => {
                const col = x + dx, row = y + dy;
                return col >= 0 && col < WIDTH && row < HEIGHT && (row < 0 || !this.board[row][col]);
            });
        }

        landingY() {
            let row = this.y;
            while (this.fits(this.x, row + 1)) row++;
            return row;
        }

        restingY(row) {
            if (this.kind === WATERDROP) {
                const [[dx]] = CELLS[WATERDROP][0];
                const col = this.x + dx;
                for (let gap = HEIGHT - 1; gap > row; gap--) {
                    if (!this.board[gap][col]) return gap;
                }
            }
            return row;
        }

        ghostY() { return this.restingY(this.landingY()); }

        reposition(x, y, rotation = this.rotation) {
            if (!this.fits(this.x, this.y + 1) && this.resets < 15) {
                this.lockTime = 0;
                this.resets++;
            }
            this.x = x;
            this.y = y;
            this.rotation = rotation;
        }

        move(dx) {
            const x = this.x + dx;
            if (this.state === "playing" && this.fits(x, this.y)) this.reposition(x, this.y);
        }

        rotate(direction) {
            if (this.state !== "playing" || !canRotate(this.kind)) return false;
            const target = (this.rotation + direction + 4) % 4;
            for (const [dx, dy] of KICKS) {
                if (!this.fits(this.x + dx, this.y + dy, target)) continue;
                this.reposition(this.x + dx, this.y + dy, target);
                return true;
            }
            return false;
        }

        hold() {
            if (this.state !== "playing" || this.holdUsed) return;
            const old = this.held;
            this.held = this.kind;
            this.holdUsed = true;
            this.spawn(old < 0 ? this.draw() : old);
        }

        softStep() {
            if (this.state !== "playing" || !this.fits(this.x, this.y + 1)) return false;
            this.y++;
            this.score++;
            this.fallTime = 0;
            return true;
        }

        drop() {
            if (this.state !== "playing") return;
            const row = this.landingY();
            this.score += 2 * (row - this.y);
            this.y = row;
            this.lock();
        }

        detonate(row) {
            const affected = [];
            for (const [dx, dy] of CELLS[BLAST][0]) {
                const x = this.x + dx, y = row + dy;
                affected.push([x, y]);
                for (const [ex, ey] of EDGES) {
                    const col = x + ex, neighbor = y + ey;
                    if (!this.board[neighbor]?.[col]) continue;
                    this.board[neighbor][col] = 0;
                    affected.push([col, neighbor]);
                }
            }
            return affected;
        }

        lock() {
            const { kind } = this;
            const row = this.restingY(this.y);
            const cells = CELLS[kind][this.rotation];
            if (cells.some(([, dy]) => row + dy < 0)) {
                this.state = "over";
                return;
            }
            let blast = [];
            if (kind === BLAST) blast = this.detonate(row);
            else for (const [dx, dy] of cells) this.board[row + dy][this.x + dx] = kind + 1;

            const rows = [];
            let dest = HEIGHT - 1;
            for (let src = HEIGHT - 1; src >= 0; src--) {
                if (this.board[src].every(cell => cell !== 0)) rows.push(src);
                else {
                    if (dest !== src) this.board[dest].set(this.board[src]);
                    dest--;
                }
            }
            for (; dest >= 0; dest--) this.board[dest].fill(0);
            const points = LINE_SCORES[rows.length] * this.level;
            this.score += points;
            this.lines += rows.length;
            this.holdUsed = false;
            this.spawn(this.draw());
            this.onLock({ kind, rows, points, blast });
        }

        tick(elapsed, soft) {
            if (this.state !== "playing") return;
            let interval = Math.max(30, 425 * Math.pow(0.82, this.lines / LINES_PER_LEVEL));
            if (soft) interval = Math.min(40, interval * (2 / 3));
            this.fallTime += elapsed;
            while (this.fallTime >= interval) {
                this.fallTime -= interval;
                if (this.fits(this.x, this.y + 1)) {
                    this.y++;
                    if (soft) this.score++;
                }
            }
            if (!this.fits(this.x, this.y + 1)) {
                this.lockTime += elapsed;
                if (this.lockTime >= 500) this.lock();
            }
        }
    }

    globalThis.TetrisGame = { Game, CELLS, NAMES, WIDTH, HEIGHT, WATERDROP, BLAST };
})();
