/**
 * script.js  —  2048 Game
 * Pure Vanilla JS — no build step, no framework.
 * Compatible with GitHub Pages (static hosting).
 */

'use strict';

/* ════════════════════════════════════════════
   CONSTANTS
   ════════════════════════════════════════════ */
const GRID_SIZE       = 4;
const LS_BEST_KEY     = '2048_best_score';
const LS_THEME_KEY    = '2048_theme';
const VALID_THEMES    = ['classic', 'dark', 'pastel', 'neon'];
const WIN_VALUE       = 2048;
const ANIMATION_DELAY = 130; // ms — wait for CSS move transition before placing new tile

/* ════════════════════════════════════════════
   STATE
   ════════════════════════════════════════════ */
let board          = [];   // 4×4 array of tile objects or null
let score          = 0;
let bestScore      = 0;
let gameOver       = false;
let won            = false;
let keepPlaying    = false; // true after user clicks "Keep Playing" on win modal
let animating      = false; // block input during move animation

/* ════════════════════════════════════════════
   DOM REFS
   ════════════════════════════════════════════ */
const tileContainer    = document.getElementById('tile-container');
const currentScoreEl   = document.getElementById('current-score');
const bestScoreEl      = document.getElementById('best-score');
const scoreBoxEl       = document.getElementById('score-box');
const btnNewGame       = document.getElementById('btn-new-game');
const modalOverlay     = document.getElementById('modal-overlay');
const modalHeading     = document.getElementById('modal-heading');
const modalBody        = document.getElementById('modal-body');
const btnModalPrimary  = document.getElementById('btn-modal-primary');
const btnModalSecondary = document.getElementById('btn-modal-secondary');
const scorePop         = document.getElementById('score-pop');
const themeBtns        = document.querySelectorAll('.theme-btn');

/* ════════════════════════════════════════════
   TILE OBJECT
   A lightweight plain object representing one tile.
   ════════════════════════════════════════════ */
function createTile(row, col, value) {
  return { id: crypto.randomUUID(), row, col, value, isNew: true, isMerged: false };
}

/* ════════════════════════════════════════════
   BOARD HELPERS
   ════════════════════════════════════════════ */
function createEmptyBoard() {
  return Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
}

function getEmptyCells(b) {
  const cells = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (!b[r][c]) cells.push({ row: r, col: c });
    }
  }
  return cells;
}

function addRandomTile(b) {
  const empty = getEmptyCells(b);
  if (!empty.length) return;
  const { row, col } = empty[Math.floor(Math.random() * empty.length)];
  const value = Math.random() < 0.9 ? 2 : 4;
  b[row][col] = createTile(row, col, value);
}

/* ════════════════════════════════════════════
   MOVE LOGIC
   All moves are implemented as "move left on a
   transposed / reversed copy", then restored.
   ════════════════════════════════════════════ */

/** Slide one row left. Returns { newRow, gained } */
function slideRowLeft(row) {
  // Filter non-null
  const tiles = row.filter(Boolean);
  const newRow = Array(GRID_SIZE).fill(null);
  let gained = 0;
  let writeIdx = 0;
  let i = 0;

  while (i < tiles.length) {
    if (i + 1 < tiles.length && tiles[i].value === tiles[i + 1].value) {
      // Merge
      const mergedValue = tiles[i].value * 2;
      gained += mergedValue;
      const mergedTile = createTile(0, writeIdx, mergedValue);
      mergedTile.isNew = false;
      mergedTile.isMerged = true;
      newRow[writeIdx] = mergedTile;
      writeIdx++;
      i += 2;
    } else {
      const movedTile = { ...tiles[i], col: writeIdx, isMerged: false, isNew: false };
      newRow[writeIdx] = movedTile;
      writeIdx++;
      i++;
    }
  }

  return { newRow, gained };
}

/** Rotate board 90° clockwise */
function rotateClockwise(b) {
  const n = b.length;
  const rotated = createEmptyBoard();
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      rotated[c][n - 1 - r] = b[r][c] ? { ...b[r][c], row: c, col: n - 1 - r } : null;
    }
  }
  return rotated;
}

/** Rotate board 90° counter-clockwise */
function rotateCounterClockwise(b) {
  const n = b.length;
  const rotated = createEmptyBoard();
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      rotated[n - 1 - c][r] = b[r][c] ? { ...b[r][c], row: n - 1 - c, col: r } : null;
    }
  }
  return rotated;
}

/** Mirror a board horizontally (for move-right) */
function mirrorHorizontal(b) {
  return b.map((row, r) =>
    [...row].reverse().map((tile, c) => tile ? { ...tile, row: r, col: c } : null)
  );
}

/**
 * Attempt a move in direction.
 * Returns { newBoard, gained, moved }
 */
function applyMove(b, direction) {
  let working = b.map(row => row.map(t => t ? { ...t } : null));
  let totalGained = 0;
  let moved = false;

  // Transform so that the desired direction becomes "left"
  if (direction === 'right') {
    working = mirrorHorizontal(working);
  } else if (direction === 'up') {
    working = rotateClockwise(working);
  } else if (direction === 'down') {
    working = rotateCounterClockwise(working);
  }

  // Slide each row left
  const resultBoard = createEmptyBoard();
  for (let r = 0; r < GRID_SIZE; r++) {
    const { newRow, gained } = slideRowLeft(working[r]);
    totalGained += gained;
    for (let c = 0; c < GRID_SIZE; c++) {
      resultBoard[r][c] = newRow[c];
      if (newRow[c]) resultBoard[r][c].row = r;
    }
  }

  // Check if anything actually moved
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const before = working[r][c];
      const after  = resultBoard[r][c];
      if (Boolean(before) !== Boolean(after)) { moved = true; break; }
      if (before && after && (before.id !== after.id || before.value !== after.value)) {
        moved = true; break;
      }
    }
    if (moved) break;
  }

  // Un-transform
  let finalBoard = resultBoard;
  if (direction === 'right') {
    finalBoard = mirrorHorizontal(resultBoard);
  } else if (direction === 'up') {
    finalBoard = rotateCounterClockwise(resultBoard);
  } else if (direction === 'down') {
    finalBoard = rotateClockwise(resultBoard);
  }

  // Fix row/col coords after un-transform
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (finalBoard[r][c]) {
        finalBoard[r][c].row = r;
        finalBoard[r][c].col = c;
      }
    }
  }

  return { newBoard: finalBoard, gained: totalGained, moved };
}

/* ════════════════════════════════════════════
   GAME STATE CHECKS
   ════════════════════════════════════════════ */
function hasWon(b) {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (b[r][c] && b[r][c].value >= WIN_VALUE) return true;
    }
  }
  return false;
}

function canMove(b) {
  // Any empty cell?
  if (getEmptyCells(b).length > 0) return true;
  // Any adjacent equal cells?
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const val = b[r][c]?.value;
      if (!val) continue;
      if (c + 1 < GRID_SIZE && b[r][c + 1]?.value === val) return true;
      if (r + 1 < GRID_SIZE && b[r + 1][c]?.value === val) return true;
    }
  }
  return false;
}

/* ════════════════════════════════════════════
   RENDERING
   ════════════════════════════════════════════ */

/** Full re-render: clear container, create DOM for every tile */
function render(b, animate = false) {
  tileContainer.innerHTML = '';

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const tile = b[r][c];
      if (!tile) continue;

      const el = document.createElement('div');
      el.classList.add('tile');
      el.dataset.value = tile.value;
      el.dataset.id    = tile.id;
      el.textContent   = tile.value;
      el.style.setProperty('--tile-row', r + 1);
      el.style.setProperty('--tile-col', c + 1);

      if (animate) {
        if (tile.isNew)    el.classList.add('tile-new');
        if (tile.isMerged) el.classList.add('tile-merge');
      }

      tileContainer.appendChild(el);
    }
  }
}

/** Update score display */
function updateScoreDisplay(gained) {
  currentScoreEl.textContent = score;
  bestScoreEl.textContent    = bestScore;

  if (gained > 0) {
    // Bump animation
    scoreBoxEl.classList.remove('bumped');
    void scoreBoxEl.offsetWidth; // reflow
    scoreBoxEl.classList.add('bumped');

    // Floating +N
    scorePop.textContent = `+${gained}`;
    scorePop.classList.remove('popping');
    void scorePop.offsetWidth;
    scorePop.classList.add('popping');
  }
}

/* ════════════════════════════════════════════
   MODAL
   ════════════════════════════════════════════ */
function showModal(heading, body, primaryLabel, secondaryLabel = null, onPrimary, onSecondary = null) {
  modalHeading.textContent = heading;
  modalBody.textContent    = body;
  btnModalPrimary.textContent = primaryLabel;
  btnModalPrimary.onclick  = onPrimary;

  if (secondaryLabel) {
    btnModalSecondary.textContent = secondaryLabel;
    btnModalSecondary.removeAttribute('hidden');
    btnModalSecondary.onclick = onSecondary;
  } else {
    btnModalSecondary.setAttribute('hidden', '');
  }

  modalOverlay.removeAttribute('hidden');
}

function hideModal() {
  modalOverlay.setAttribute('hidden', '');
}

/* ════════════════════════════════════════════
   GAME LIFECYCLE
   ════════════════════════════════════════════ */
function initGame() {
  score       = 0;
  gameOver    = false;
  won         = false;
  keepPlaying = false;
  board       = createEmptyBoard();

  addRandomTile(board);
  addRandomTile(board);

  updateScoreDisplay(0);
  hideModal();
  render(board, true);
}

function handleMove(direction) {
  if (animating || gameOver) return;

  const { newBoard, gained, moved } = applyMove(board, direction);
  if (!moved) return;

  animating = true;
  board = newBoard;

  // Update score
  score += gained;
  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem(LS_BEST_KEY, bestScore);
  }
  updateScoreDisplay(gained);

  // Render with move animations; add new tile after CSS transition
  render(board, true);

  setTimeout(() => {
    // Add new random tile (mark it as new for appear animation)
    addRandomTile(board);
    render(board, true);
    animating = false;

    // Check win
    if (!keepPlaying && !won && hasWon(board)) {
      won = true;
      setTimeout(() => {
        showModal(
          'You Win! 🎉',
          `You reached ${WIN_VALUE}! Score: ${score}`,
          'Keep Playing',
          'New Game',
          () => { keepPlaying = true; hideModal(); },
          () => { hideModal(); initGame(); }
        );
      }, 200);
      return;
    }

    // Check game over
    if (!canMove(board)) {
      gameOver = true;
      setTimeout(() => {
        showModal(
          'Game Over',
          `No more moves! Final score: ${score}`,
          'Try Again',
          null,
          () => { hideModal(); initGame(); }
        );
      }, 200);
    }
  }, ANIMATION_DELAY);
}

/* ════════════════════════════════════════════
   THEME
   ════════════════════════════════════════════ */
function applyTheme(theme) {
  if (!VALID_THEMES.includes(theme)) theme = 'classic';
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(LS_THEME_KEY, theme);

  themeBtns.forEach(btn => {
    const isActive = btn.dataset.theme === theme;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  });
}

function loadSavedTheme() {
  const saved = localStorage.getItem(LS_THEME_KEY);
  applyTheme(saved || 'classic');
}

/* ════════════════════════════════════════════
   EVENT LISTENERS
   ════════════════════════════════════════════ */

// New Game button
btnNewGame.addEventListener('click', () => {
  hideModal();
  initGame();
});

// Theme buttons
themeBtns.forEach(btn => {
  btn.addEventListener('click', () => applyTheme(btn.dataset.theme));
});

// Keyboard
const KEY_MAP = {
  ArrowUp:    'up',
  ArrowDown:  'down',
  ArrowLeft:  'left',
  ArrowRight: 'right',
  // WASD fallback
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
};

document.addEventListener('keydown', (e) => {
  const dir = KEY_MAP[e.code];
  if (!dir) return;
  e.preventDefault();
  handleMove(dir);
});

// Touch / Swipe
(function setupSwipe() {
  let startX = 0;
  let startY = 0;
  const MIN_SWIPE = 30; // px

  const board = document.querySelector('.board-wrapper');

  board.addEventListener('touchstart', (e) => {
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });

  board.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (Math.max(absDx, absDy) < MIN_SWIPE) return;

    if (absDx > absDy) {
      handleMove(dx > 0 ? 'right' : 'left');
    } else {
      handleMove(dy > 0 ? 'down' : 'up');
    }
  }, { passive: true });
})();

/* ════════════════════════════════════════════
   INIT
   ════════════════════════════════════════════ */
(function bootstrap() {
  // Load best score
  bestScore = parseInt(localStorage.getItem(LS_BEST_KEY), 10) || 0;
  bestScoreEl.textContent = bestScore;

  // Load saved theme
  loadSavedTheme();

  // Start game
  initGame();
})();
