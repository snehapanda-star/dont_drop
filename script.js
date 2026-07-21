"use strict";

const BOARD_SIZE = 4;
const STORAGE_KEY = "2048-save-state-v1";
const BEST_SCORE_KEY = "2048-best-score";
const SOUND_ENABLED_KEY = "2048-sound-enabled";
const DARK_MODE_KEY = "2048-dark-mode";
const MOVE_DIRECTIONS = {
  ArrowUp: { row: -1, col: 0 },
  ArrowDown: { row: 1, col: 0 },
  ArrowLeft: { row: 0, col: -1 },
  ArrowRight: { row: 0, col: 1 },
  w: { row: 0, col: -1 },
  W: { row: 0, col: -1 },
  a: { row: 0, col: -1 },
  A: { row: 0, col: -1 },
  s: { row: 0, col: 1 },
  S: { row: 0, col: 1 },
  d: { row: 0, col: 1 },
  D: { row: 0, col: 1 },
};

class Game2048 {
  constructor() {
    this.board = createEmptyBoard();
    this.score = 0;
    this.bestScore = 0;
    this.hasWon = false;
    this.isOver = false;
    this.soundEnabled = true;
    this.darkMode = false;
    this.undoState = null;
    this.audioContext = null;
    this.tileElements = [];
    this.touchStart = null;
    this.boardElement = document.getElementById("game-board");
    this.scoreElement = document.getElementById("score");
    this.bestScoreElement = document.getElementById("best-score");
    this.statusMessage = document.getElementById("status-message");
    this.overlay = document.getElementById("overlay");
    this.overlayTitle = document.getElementById("overlay-title");
    this.overlayMessage = document.getElementById("overlay-message");
    this.themeToggleButton = document.getElementById("theme-toggle");
    this.soundToggleButton = document.getElementById("sound-toggle");
    this.newGameButton = document.getElementById("new-game-button");
    this.undoButton = document.getElementById("undo-button");
    this.continueButton = document.getElementById("continue-button");
    this.overlayNewGameButton = document.getElementById("overlay-new-game-button");
    this.restartModal = document.getElementById("restart-modal");
    this.confirmRestartButton = document.getElementById("confirm-restart");
    this.cancelRestartButton = document.getElementById("cancel-restart");

    this.initialize();
  }

  initialize() {
    this.loadPreferences();
    this.loadBestScore();
    this.restoreGame();
    this.bindEvents();
    this.render();
  }

  bindEvents() {
    document.addEventListener("keydown", (event) => this.handleKeydown(event));
    window.addEventListener("resize", () => this.render());

    this.newGameButton.addEventListener("click", () => this.openRestartModal());
    this.undoButton.addEventListener("click", () => this.undo());
    this.continueButton.addEventListener("click", () => this.hideOverlay());
    this.overlayNewGameButton.addEventListener("click", () => this.startNewGame());
    this.confirmRestartButton.addEventListener("click", () => this.confirmRestart());
    this.cancelRestartButton.addEventListener("click", () => this.closeRestartModal());
    this.themeToggleButton.addEventListener("click", () => this.toggleDarkMode());
    this.soundToggleButton.addEventListener("click", () => this.toggleSound());

    this.boardElement.addEventListener("touchstart", (event) => this.handleTouchStart(event), { passive: true });
    this.boardElement.addEventListener("touchend", (event) => this.handleTouchEnd(event), { passive: true });
  }

  loadPreferences() {
    this.soundEnabled = localStorage.getItem(SOUND_ENABLED_KEY) !== "false";
    this.darkMode = localStorage.getItem(DARK_MODE_KEY) === "true";
    document.body.classList.toggle("dark", this.darkMode);
    this.updateToggleButtons();
  }

  loadBestScore() {
    const saved = Number(localStorage.getItem(BEST_SCORE_KEY) || 0);
    this.bestScore = Number.isFinite(saved) ? saved : 0;
  }

  saveBestScore() {
    localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
  }

  restoreGame() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        this.startNewGame(false);
        return;
      }

      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed.board) && parsed.board.length === BOARD_SIZE) {
        this.board = parsed.board.map((row) => row.slice());
        this.score = Number(parsed.score || 0);
        this.bestScore = Math.max(this.bestScore, this.score);
        this.hasWon = Boolean(parsed.hasWon);
        this.isOver = Boolean(parsed.isOver);
        this.updateStatus();
        this.render();
        return;
      }
    } catch (error) {
      console.warn("Could not restore game state:", error);
    }

    this.startNewGame(false);
  }

  startNewGame(showConfirmation = true) {
    if (showConfirmation && this.score > 0) {
      this.openRestartModal();
      return;
    }

    this.board = createEmptyBoard();
    this.score = 0;
    this.hasWon = false;
    this.isOver = false;
    this.undoState = null;
    this.hideOverlay();
    this.addRandomTile();
    this.addRandomTile();
    this.saveGame();
    this.updateStatus();
    this.render();
  }

  confirmRestart() {
    this.closeRestartModal();
    this.startNewGame(false);
  }

  openRestartModal() {
    this.restartModal.classList.remove("hidden");
  }

  closeRestartModal() {
    this.restartModal.classList.add("hidden");
  }

  hideOverlay() {
    this.overlay.classList.add("hidden");
  }

  showOverlay(title, message) {
    this.overlayTitle.textContent = title;
    this.overlayMessage.textContent = message;
    this.overlay.classList.remove("hidden");
  }

  toggleDarkMode() {
    this.darkMode = !this.darkMode;
    document.body.classList.toggle("dark", this.darkMode);
    localStorage.setItem(DARK_MODE_KEY, String(this.darkMode));
    this.updateToggleButtons();
  }

  toggleSound() {
    this.soundEnabled = !this.soundEnabled;
    localStorage.setItem(SOUND_ENABLED_KEY, String(this.soundEnabled));
    this.updateToggleButtons();
  }

  updateToggleButtons() {
    this.themeToggleButton.textContent = this.darkMode ? "☀️" : "🌙";
    this.soundToggleButton.textContent = this.soundEnabled ? "🔊" : "🔈";
  }

  handleKeydown(event) {
    if (event.key === "Escape") {
      this.closeRestartModal();
      this.hideOverlay();
      return;
    }

    const direction = MOVE_DIRECTIONS[event.key];
    if (!direction) {
      return;
    }

    event.preventDefault();
    this.performMove(direction);
  }

  handleTouchStart(event) {
    const touch = event.touches[0];
    this.touchStart = { x: touch.clientX, y: touch.clientY };
  }

  handleTouchEnd(event) {
    if (!this.touchStart) {
      return;
    }

    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - this.touchStart.x;
    const deltaY = touch.clientY - this.touchStart.y;
    const threshold = 30;

    if (Math.abs(deltaX) < threshold && Math.abs(deltaY) < threshold) {
      this.touchStart = null;
      return;
    }

    if (Math.abs(deltaX) > Math.abs(deltaY)) {
      this.performMove(deltaX > 0 ? { row: 0, col: 1 } : { row: 0, col: -1 });
    } else {
      this.performMove(deltaY > 0 ? { row: 1, col: 0 } : { row: -1, col: 0 });
    }

    this.touchStart = null;
  }

  performMove(direction) {
    if (this.isOver) {
      return;
    }

    const previousState = {
      board: this.board.map((row) => row.slice()),
      score: this.score,
      hasWon: this.hasWon,
      isOver: this.isOver,
    };

    const nextState = this.moveBoard(direction);
    if (!nextState.moved) {
      return;
    }

    this.undoState = previousState;
    this.board = nextState.board;
    this.score += nextState.scoreGain;
    this.bestScore = Math.max(this.bestScore, this.score);
    this.saveBestScore();

    if (this.hasEmptyCell()) {
      this.addRandomTile();
    }

    this.updateGameStatus();
    this.saveGame();
    this.render();
    this.playSound();
  }

  moveBoard(direction) {
    const newBoard = createEmptyBoard();
    let moved = false;
    let scoreGain = 0;

    const moveLine = (line) => {
      const values = line.filter((value) => value !== 0);
      const merged = [];
      let index = 0;

      while (index < values.length) {
        const current = values[index];
        const next = values[index + 1];

        if (next !== undefined && current === next) {
          const combined = current * 2;
          merged.push(combined);
          scoreGain += combined;
          index += 2;
        } else {
          merged.push(current);
          index += 1;
        }
      }

      while (merged.length < BOARD_SIZE) {
        merged.push(0);
      }
      return merged;
    };

    if (direction.row === 0) {
      for (let row = 0; row < BOARD_SIZE; row += 1) {
        const line = direction.col === -1 ? this.board[row].slice() : this.board[row].slice().reverse();
        const collapsed = moveLine(line);
        const finalLine = direction.col === -1 ? collapsed : collapsed.reverse();
        if (!arraysEqual(this.board[row], finalLine)) {
          moved = true;
        }
        newBoard[row] = finalLine;
      }
    } else {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const line = [];
        for (let row = 0; row < BOARD_SIZE; row += 1) {
          line.push(this.board[row][col]);
        }
        const prepared = direction.row === -1 ? line : line.reverse();
        const collapsed = moveLine(prepared);
        const finalLine = direction.row === -1 ? collapsed : collapsed.reverse();
        for (let row = 0; row < BOARD_SIZE; row += 1) {
          if (this.board[row][col] !== finalLine[row]) {
            moved = true;
          }
          newBoard[row][col] = finalLine[row];
        }
      }
    }

    return { board: newBoard, moved, scoreGain };
  }

  updateGameStatus() {
    if (this.board.some((row) => row.includes(2048))) {
      this.hasWon = true;
    }

    if (this.hasWon && !this.isOver) {
      this.showOverlay("You Win!", "You reached 2048. Keep playing or start a fresh run.");
    }

    if (!this.hasEmptyCell() && !this.hasAvailableMerge()) {
      this.isOver = true;
      this.showOverlay("Game Over", "No more moves are possible. Start a new game and try again.");
    } else {
      this.isOver = false;
      if (!this.hasWon) {
        this.hideOverlay();
      }
    }

    this.updateStatus();
  }

  hasEmptyCell() {
    return this.board.some((row) => row.some((value) => value === 0));
  }

  hasAvailableMerge() {
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const value = this.board[row][col];
        if (value === 0) {
          return true;
        }
        const neighbors = [
          this.board[row][col + 1],
          this.board[row + 1] && this.board[row + 1][col],
        ];
        if (neighbors.some((neighbor) => neighbor === value)) {
          return true;
        }
      }
    }
    return false;
  }

  addRandomTile() {
    const emptyCells = [];
    this.board.forEach((row, rowIndex) => {
      row.forEach((value, colIndex) => {
        if (value === 0) {
          emptyCells.push([rowIndex, colIndex]);
        }
      });
    });

    if (emptyCells.length === 0) {
      return;
    }

    const [row, col] = emptyCells[Math.floor(Math.random() * emptyCells.length)];
    this.board[row][col] = Math.random() < 0.9 ? 2 : 4;
  }

  undo() {
    if (!this.undoState) {
      return;
    }

    this.board = this.undoState.board.map((row) => row.slice());
    this.score = this.undoState.score;
    this.hasWon = this.undoState.hasWon;
    this.isOver = this.undoState.isOver;
    this.undoState = null;
    this.updateStatus();
    this.render();
  }

  saveGame() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          board: this.board,
          score: this.score,
          hasWon: this.hasWon,
          isOver: this.isOver,
        })
      );
    } catch (error) {
      console.warn("Unable to save game state:", error);
    }
  }

  updateStatus() {
    if (this.hasWon && !this.isOver) {
      this.statusMessage.textContent = "You reached 2048 — keep pushing forward.";
    } else if (this.isOver) {
      this.statusMessage.textContent = "No moves left. Start a new game.";
    } else {
      this.statusMessage.textContent = "Use arrow keys or WASD to play.";
    }
    this.scoreElement.textContent = String(this.score);
    this.bestScoreElement.textContent = String(this.bestScore);
  }

  playSound() {
    if (!this.soundEnabled) {
      return;
    }

    try {
      if (!this.audioContext) {
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (this.audioContext.state === "suspended") {
        this.audioContext.resume();
      }

      const oscillator = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(540, this.audioContext.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(880, this.audioContext.currentTime + 0.08);
      gainNode.gain.setValueAtTime(0.02, this.audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, this.audioContext.currentTime + 0.1);
      oscillator.connect(gainNode);
      gainNode.connect(this.audioContext.destination);
      oscillator.start();
      oscillator.stop(this.audioContext.currentTime + 0.1);
    } catch (error) {
      console.warn("Sound playback unavailable:", error);
    }
  }

  render() {
    this.boardElement.innerHTML = "";
    this.tileElements = [];

    const boardRect = this.boardElement.getBoundingClientRect();
    const gap = 12;
    const cellSize = (boardRect.width - gap * (BOARD_SIZE - 1)) / BOARD_SIZE;

    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const cell = document.createElement("div");
        cell.className = "board-cell";
        cell.style.width = `${cellSize}px`;
        cell.style.height = `${cellSize}px`;
        cell.style.left = `${col * (cellSize + gap)}px`;
        cell.style.top = `${row * (cellSize + gap)}px`;
        this.boardElement.appendChild(cell);
      }
    }

    this.board.forEach((row, rowIndex) => {
      row.forEach((value, colIndex) => {
        if (value === 0) {
          return;
        }

        const tile = document.createElement("div");
        tile.className = `tile tile--new ${value >= 8 ? "tile--light" : ""}`;
        tile.textContent = value;
        tile.style.width = `${cellSize}px`;
        tile.style.height = `${cellSize}px`;
        tile.style.left = `${colIndex * (cellSize + gap)}px`;
        tile.style.top = `${rowIndex * (cellSize + gap)}px`;
        tile.style.background = getTileColor(value);
        this.boardElement.appendChild(tile);
        this.tileElements.push(tile);
      });
    });
  }
}

function createEmptyBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(0));
}

function arraysEqual(left, right) {
  return left.every((value, index) => value === right[index]);
}

function getTileColor(value) {
  const palette = {
    2: "var(--tile-2)",
    4: "var(--tile-4)",
    8: "var(--tile-8)",
    16: "var(--tile-16)",
    32: "var(--tile-32)",
    64: "var(--tile-64)",
    128: "var(--tile-128)",
    256: "var(--tile-256)",
    512: "var(--tile-512)",
    1024: "var(--tile-1024)",
    2048: "var(--tile-2048)",
  };
  return palette[value] || "var(--tile-2048)";
}

const game = new Game2048();
