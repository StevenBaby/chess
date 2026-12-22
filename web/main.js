'use strict';

/* ============================================================
 * 中国象棋 — 规则与界面（棋盘、棋子全部由 SVG 程序生成）
 * ============================================================ */

/* ---------------- 常量 ---------------- */

const COLS = 9;
const ROWS = 10;
const RED = 'r';
const BLACK = 'b';

const CELL = 64;
const MARGIN = 46;
const BW = (COLS - 1) * CELL + MARGIN * 2; // 604
const BH = (ROWS - 1) * CELL + MARGIN * 2; // 668
const R = 28.6;

const START_FEN =
  'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';

const PIECE_NAMES = {
  r: { k: '帥', a: '仕', b: '相', n: '傌', r: '俥', c: '炮', p: '兵' },
  b: { k: '將', a: '士', b: '象', n: '馬', r: '車', c: '砲', p: '卒' },
};
const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

const gx = (c) => MARGIN + c * CELL;
const gy = (r) => MARGIN + r * CELL;

/* ---------------- FEN ---------------- */

function parseFen(fen) {
  const placement = fen.split(' ')[0];
  const board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  placement.split('/').forEach((rowStr, r) => {
    let c = 0;
    for (const ch of rowStr) {
      if (ch >= '0' && ch <= '9') {
        c += +ch;
      } else {
        const side = ch === ch.toUpperCase() ? RED : BLACK;
        board[r][c] = { side, type: ch.toLowerCase() };
        c++;
      }
    }
  });
  return board;
}

function toFen(s) {
  const rows = s.board.map((row) => {
    let out = '';
    let empty = 0;
    for (const p of row) {
      if (!p) {
        empty++;
        continue;
      }
      if (empty) {
        out += empty;
        empty = 0;
      }
      out += p.side === RED ? p.type.toUpperCase() : p.type;
    }
    if (empty) out += empty;
    return out;
  });
  return `${rows.join('/')} ${s.turn === RED ? 'w' : 'b'} - - 0 1`;
}

/* ---------------- 规则 ---------------- */

const ORTHO = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];
const DIAG = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const HORSE = [
  [-2, -1, -1, 0],
  [-2, 1, -1, 0],
  [2, -1, 1, 0],
  [2, 1, 1, 0],
  [-1, -2, 0, -1],
  [1, -2, 0, -1],
  [-1, 2, 0, 1],
  [1, 2, 0, 1],
];

const inBoard = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS;
const inPalace = (c, r, side) =>
  c >= 3 && c <= 5 && (side === RED ? r >= 7 && r <= 9 : r >= 0 && r <= 2);

function pseudoMoves(board, c, r) {
  const p = board[r][c];
  if (!p) return [];
  const { side, type } = p;
  const out = [];

  const add = (tc, tr) => {
    if (!inBoard(tc, tr)) return;
    const t = board[tr][tc];
    if (t && t.side === side) return;
    out.push([tc, tr]);
  };

  if (type === 'k') {
    for (const [dc, dr] of ORTHO) {
      const tc = c + dc;
      const tr = r + dr;
      if (inPalace(tc, tr, side)) add(tc, tr);
    }
    // 将帅照面：同一直线上无子遮挡时可“飞将”吃对方将
    const dir = side === RED ? -1 : 1;
    for (let tr = r + dir; inBoard(c, tr); tr += dir) {
      const t = board[tr][c];
      if (!t) continue;
      if (t.type === 'k' && t.side !== side) out.push([c, tr]);
      break;
    }
  } else if (type === 'a') {
    for (const [dc, dr] of DIAG) {
      const tc = c + dc;
      const tr = r + dr;
      if (inPalace(tc, tr, side)) add(tc, tr);
    }
  } else if (type === 'b') {
    for (const [dc, dr] of DIAG) {
      const tc = c + 2 * dc;
      const tr = r + 2 * dr;
      if (!inBoard(tc, tr)) continue;
      if (side === RED ? tr < 5 : tr > 4) continue; // 象不过河
      if (board[r + dr][c + dc]) continue; // 塞象眼
      add(tc, tr);
    }
  } else if (type === 'n') {
    for (const [dc, dr, lc, lr] of HORSE) {
      if (board[r + lr] && board[r + lr][c + lc]) continue; // 蹩马腿
      add(c + dc, r + dr);
    }
  } else if (type === 'r') {
    for (const [dc, dr] of ORTHO) {
      let tc = c + dc;
      let tr = r + dr;
      while (inBoard(tc, tr)) {
        const t = board[tr][tc];
        if (!t) {
          out.push([tc, tr]);
        } else {
          if (t.side !== side) out.push([tc, tr]);
          break;
        }
        tc += dc;
        tr += dr;
      }
    }
  } else if (type === 'c') {
    for (const [dc, dr] of ORTHO) {
      let tc = c + dc;
      let tr = r + dr;
      let jumped = false;
      while (inBoard(tc, tr)) {
        const t = board[tr][tc];
        if (!jumped) {
          if (!t) out.push([tc, tr]);
          else jumped = true;
        } else if (t) {
          if (t.side !== side) out.push([tc, tr]);
          break;
        }
        tc += dc;
        tr += dr;
      }
    }
  } else if (type === 'p') {
    const fwd = side === RED ? -1 : 1;
    add(c, r + fwd);
    const crossed = side === RED ? r <= 4 : r >= 5;
    if (crossed) {
      add(c - 1, r);
      add(c + 1, r);
    }
  }

  return out;
}

function findKing(board, side) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p && p.type === 'k' && p.side === side) return [c, r];
    }
  }
  return null;
}

function kingsFacing(board) {
  const rk = findKing(board, RED);
  const bk = findKing(board, BLACK);
  if (!rk || !bk || rk[0] !== bk[0]) return false;
  const col = rk[0];
  const lo = Math.min(rk[1], bk[1]) + 1;
  const hi = Math.max(rk[1], bk[1]);
  for (let r = lo; r < hi; r++) {
    if (board[r][col]) return false;
  }
  return true;
}

function isInCheck(board, side) {
  const king = findKing(board, side);
  if (!king) return true;
  if (kingsFacing(board)) return true;
  const opp = side === RED ? BLACK : RED;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p || p.side !== opp) continue;
      if (pseudoMoves(board, c, r).some(([tc, tr]) => tc === king[0] && tr === king[1])) {
        return true;
      }
    }
  }
  return false;
}

function applyMove(board, from, to) {
  const nb = board.map((row) => row.slice());
  nb[to[1]][to[0]] = nb[from[1]][from[0]];
  nb[from[1]][from[0]] = null;
  return nb;
}

function legalMovesFor(board, c, r) {
  const p = board[r][c];
  if (!p) return [];
  return pseudoMoves(board, c, r).filter(([tc, tr]) => {
    const nb = applyMove(board, [c, r], [tc, tr]);
    return !isInCheck(nb, p.side);
  });
}

function allLegalMoves(board, side) {
  const res = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p || p.side !== side) continue;
      for (const [tc, tr] of pseudoMoves(board, c, r)) {
        const nb = applyMove(board, [c, r], [tc, tr]);
        if (!isInCheck(nb, side)) res.push({ from: [c, r], to: [tc, tr] });
      }
    }
  }
  return res;
}

/* ---------------- 中文记谱 ---------------- */

function fileNum(col, side) {
  return side === RED ? COLS - col : col + 1;
}

function chineseNotation(board, from, to) {
  const [fc, fr] = from;
  const [tc, tr] = to;
  const p = board[fr][fc];
  const side = p.side;
  const name = PIECE_NAMES[side][p.type];

  // 同一路有多个同类棋子时用 前/中/后 区分
  let prefix = '';
  const stack = [];
  for (let r = 0; r < ROWS; r++) {
    const q = board[r][fc];
    if (q && q.side === side && q.type === p.type) stack.push(r);
  }
  if (stack.length > 1) {
    stack.sort((a, b) => (side === RED ? a - b : b - a));
    const idx = stack.indexOf(fr);
    if (stack.length === 2) prefix = idx === 0 ? '前' : '后';
    else if (stack.length === 3) prefix = ['前', '中', '后'][idx];
    else prefix = idx === 0 ? '前' : idx === stack.length - 1 ? '后' : CN_NUM[idx + 1];
  }

  const fromFile = fileNum(fc, side);
  const toFile = fileNum(tc, side);
  let action;
  let dest;
  if (fr === tr) {
    action = '平';
    dest = CN_NUM[toFile];
  } else {
    const forward = side === RED ? tr < fr : tr > fr;
    action = forward ? '进' : '退';
    if (p.type === 'r' || p.type === 'c' || p.type === 'p' || p.type === 'k') {
      dest = CN_NUM[Math.abs(tr - fr)];
    } else {
      dest = CN_NUM[toFile];
    }
  }
  return (prefix ? prefix + name : name + CN_NUM[fromFile]) + action + dest;
}

/* ---------------- 状态 ---------------- */

function initialState() {
  return {
    board: parseFen(START_FEN),
    turn: RED,
    selected: null,
    legal: [],
    hint: null,
    moves: [],
    history: [],
    lastMove: null,
    gameOver: null,
    flipped: false,
  };
}

let state = initialState();
let viewPly = null;

/* ---------------- 变着树 ---------------- */

let nextNodeId = 1;
let loadingFen = false;
const nodeById = new Map();
let treeRoot = null;
let currentNode = null;

function makeNode(parent, move, board, turn, lastMove, gameOver) {
  const node = {
    id: nextNodeId++,
    parent,
    move,
    board,
    turn,
    lastMove,
    gameOver,
    children: [],
    preferred: null,
  };
  nodeById.set(node.id, node);
  return node;
}

function initTree() {
  nextNodeId = 1;
  nodeById.clear();
  treeRoot = makeNode(null, null, parseFen(START_FEN), RED, null, null);
  currentNode = treeRoot;
}

function pathNodes(node) {
  const arr = [];
  let n = node;
  while (n) {
    arr.push(n);
    n = n.parent;
  }
  arr.reverse();
  return arr;
}

function syncStateFromNode(node) {
  const path = pathNodes(node);
  state.board = node.board;
  state.turn = node.turn;
  state.lastMove = node.lastMove;
  state.gameOver = node.gameOver;
  state.moves = path.slice(1).map((n) => n.move);
  state.selected = null;
  state.legal = [];
  state.hint = null;
}

initTree();
syncStateFromNode(treeRoot);

/* ---------------- 走子 ---------------- */

function selectSquare(c, r) {
  state.selected = [c, r];
  state.legal = legalMovesFor(state.board, c, r);
  if (!loadingFen) playSound('pick');
  render();
}

function clearSelection() {
  state.selected = null;
  state.legal = [];
  render();
}

function playMove(from, to) {
  const s = state;
  const p = s.board[from[1]][from[0]];
  const captured = s.board[to[1]][to[0]];
  const notation = chineseNotation(s.board, from, to);
  const newBoard = applyMove(s.board, from, to);
  const newTurn = s.turn === RED ? BLACK : RED;
  let gameOver = null;
  if (allLegalMoves(newBoard, newTurn).length === 0) {
    const inCheck = isInCheck(newBoard, newTurn);
    gameOver = { winner: newTurn === RED ? BLACK : RED, reason: inCheck ? '将死' : '困毙' };
  }
  const move = { from, to, piece: p, captured, notation };
  let child = currentNode.children.find(
    (c) =>
      c.move.from[0] === from[0] &&
      c.move.from[1] === from[1] &&
      c.move.to[0] === to[0] &&
      c.move.to[1] === to[1]
  );
  if (!child) {
    child = makeNode(currentNode, move, newBoard, newTurn, { from, to }, gameOver);
    currentNode.children.push(child);
  }
  currentNode.preferred = child;
  currentNode = child;
  viewPly = null;
  syncStateFromNode(currentNode);
  if (state.gameOver) {
    toast(`${state.gameOver.winner === RED ? '红方' : '黑方'}胜 · ${state.gameOver.reason}`);
  }
  if (!loadingFen) {
    if (captured) playSound('capture');
    else playSound('move');
    if (state.gameOver || isInCheck(state.board, state.turn)) playSound('check');
  }
  render();
}

function handlePoint(c, r) {
  if (viewPly !== null) {
    // 从预览的历史步继续走：切到该节点作为当前局面
    const pnodes = pathNodes(currentNode);
    const node = pnodes[viewPly];
    viewPly = null;
    if (node) {
      currentNode = node;
      syncStateFromNode(currentNode);
    }
  }
  const s = state;
  if (s.gameOver) return;
  const p = s.board[r][c];

  if (s.selected) {
    if (s.legal.some(([lc, lr]) => lc === c && lr === r)) {
      playMove(s.selected, [c, r]);
      return;
    }
    if (p && p.side === s.turn) {
      selectSquare(c, r);
      return;
    }
    clearSelection();
    playSound('invalid');
    return;
  }

  if (p && p.side === s.turn) selectSquare(c, r);
}

function undo() {
  viewPly = null;
  if (!currentNode.parent) return;
  let target = currentNode.parent;
  if (target.parent) target = target.parent;
  currentNode = target;
  syncStateFromNode(currentNode);
  render();
}

function redo() {
  viewPly = null;
  if (!currentNode.children.length) return;
  let next = currentNode.preferred || currentNode.children[currentNode.children.length - 1];
  while (next.preferred) next = next.preferred;
  currentNode = next;
  syncStateFromNode(currentNode);
  render();
}

function newGame() {
  initTree();
  state = initialState();
  viewPly = null;
  syncStateFromNode(treeRoot);
  playSound('newgame');
  render();
}

/* ---------------- FEN 保存 / 加载 ---------------- */

function moveToIccs(m) {
  return String.fromCharCode(97 + m[0]) + String(9 - m[1]);
}

function computeGameOverFor(board, turn) {
  if (allLegalMoves(board, turn).length === 0) {
    const inCheck = isInCheck(board, turn);
    return { winner: turn === RED ? BLACK : RED, reason: inCheck ? '将死' : '困毙' };
  }
  return null;
}

function parseFenContent(content) {
  let text = String(content ?? '').trim();
  if (!text) return null;
  if (/^fen\s+/i.test(text)) text = text.replace(/^fen\s+/i, '').trim();
  if (!text) return null;
  const tokens = text.split(/\s+/);
  const first = tokens[0];
  let board;
  let turn = RED;
  if (first.toLowerCase() === 'startpos') {
    board = parseFen(START_FEN);
    turn = RED;
  } else {
    const rows = first.split('/');
    if (rows.length !== ROWS) return null;
    for (const row of rows) {
      let count = 0;
      for (const ch of row) {
        if (ch >= '1' && ch <= '9') count += Number(ch);
        else if ('rnbakcpRNBAKCP'.includes(ch)) count += 1;
        else return null;
      }
      if (count !== COLS) return null;
    }
    board = parseFen(first);
    if (tokens.length >= 2) {
      const side = tokens[1].toLowerCase();
      if (side !== 'w' && side !== 'b') return null;
      turn = side === 'w' ? RED : BLACK;
    }
  }
  let moves = [];
  const mi = tokens.findIndex((t) => t.toLowerCase() === 'moves');
  if (mi >= 0) moves = tokens.slice(mi + 1).filter(Boolean);
  return { board, turn, moves };
}

function applyLoadedPosition(parsed) {
  // 先在副本上验证走法序列
  let b = parsed.board;
  let turn = parsed.turn;
  for (const token of parsed.moves) {
    const mv = iccsToMove(token);
    if (!mv) return false;
    const piece = b[mv.from[1]][mv.from[0]];
    if (!piece || piece.side !== turn) return false;
    const legal = legalMovesFor(b, mv.from[0], mv.from[1]);
    if (!legal.some(([c, r]) => c === mv.to[0] && r === mv.to[1])) return false;
    b = applyMove(b, mv.from, mv.to);
    turn = turn === RED ? BLACK : RED;
  }

  nextNodeId = 1;
  nodeById.clear();
  treeRoot = makeNode(
    null,
    null,
    parsed.board,
    parsed.turn,
    null,
    computeGameOverFor(parsed.board, parsed.turn)
  );
  currentNode = treeRoot;
  state = initialState();
  viewPly = null;
  syncStateFromNode(currentNode);
  loadingFen = true;
  try {
    for (const token of parsed.moves) {
      const mv = iccsToMove(token);
      playMove(mv.from, mv.to);
    }
  } finally {
    loadingFen = false;
  }
  render();
  return true;
}

async function saveFenToFile() {
  const core = window.__TAURI__?.core;
  if (!core?.invoke) {
    toast('保存 FEN 只在桌面应用里可用');
    return;
  }
  const rootFen = toFen({ board: treeRoot.board, turn: treeRoot.turn });
  const pnodes = pathNodes(currentNode);
  const moves = pnodes
    .slice(1)
    .map((n) => moveToIccs(n.move.from) + moveToIccs(n.move.to))
    .join(' ');
  const content = moves ? `fen ${rootFen} moves ${moves}` : `fen ${rootFen}`;
  try {
    const saved = await core.invoke('save_fen_dialog', { content });
    if (saved) toast(`已保存：${saved}`);
  } catch (err) {
    toast(`保存失败：${err}`);
  }
}

async function loadFenFromFile() {
  const core = window.__TAURI__?.core;
  if (!core?.invoke) {
    toast('载入 FEN 只在桌面应用里可用');
    return;
  }
  try {
    const content = await core.invoke('open_fen_dialog');
    if (content === null || content === undefined) return;
    const parsed = parseFenContent(content);
    if (!parsed || !applyLoadedPosition(parsed)) {
      toast('加载棋谱失败');
      return;
    }
    toast('已加载 FEN');
  } catch (err) {
    toast(`加载失败：${err}`);
  }
}

/* ---------------- 粘贴（FEN / 中文棋谱） ---------------- */

const MANUAL_PIECES = '俥車车傌馬马相象仕士帥帅將将兵卒炮砲';
const MANUAL_FIRST = MANUAL_PIECES + '一二三四五12345１２３４５前中后';
const MANUAL_SECOND = '一二三四五六七八九123456789１２３４５６７８９' + MANUAL_PIECES;
const MANUAL_ACTION = '进退平';
const MANUAL_LAST = '一二三四五六七八九123456789１２３４５６７８９';
const MANUAL_TOKEN_RE = new RegExp(
  `[${MANUAL_FIRST}][${MANUAL_SECOND}][${MANUAL_ACTION}][${MANUAL_LAST}]`,
  'g'
);

function canonicalManual(text) {
  return String(text)
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[1-9]/g, (d) => CN_NUM[Number(d)])
    .replace(/[俥車]/g, '车')
    .replace(/[傌馬]/g, '马')
    .replace(/相/g, '象')
    .replace(/仕/g, '士')
    .replace(/[帥帅將将]/g, '将')
    .replace(/卒/g, '兵')
    .replace(/砲/g, '炮');
}

const RED_NOTATION_CHARS = '俥傌相仕帥兵';
const BLACK_NOTATION_CHARS = '車馬象士將卒';

function findManualMove(board, side, target) {
  for (const mv of allLegalMoves(board, side)) {
    if (canonicalManual(chineseNotation(board, mv.from, mv.to)) === target) return mv;
  }
  return null;
}

function parseManualContent(content) {
  const text = String(content ?? '');
  const lines = text.split(/\r?\n/);
  const tokens = [];
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li].trim();
    if (!line || line.startsWith('#')) continue;
    const matches = line.match(MANUAL_TOKEN_RE) || [];
    for (const tok of matches) tokens.push({ token: tok, line: li + 1 });
  }
  if (!tokens.length) return null;

  let board = parseFen(START_FEN);
  let turn = RED;
  const result = [];
  for (const item of tokens) {
    const target = canonicalManual(item.token);
    let side = turn;
    let found = findManualMove(board, turn, target);
    if (!found) {
      // 容错：像“兵五平六”这种用另一方专属棋子字（俥傌相仕帥兵 / 車馬象士將卒）的着法，
      // 若当前方没有匹配，则尝试另一方的着法（处理棋谱漏记/多记一步的情况）
      const other = turn === RED ? BLACK : RED;
      const chars = Array.from(item.token);
      const hasOtherOnly =
        (turn === BLACK && chars.some((ch) => RED_NOTATION_CHARS.includes(ch))) ||
        (turn === RED && chars.some((ch) => BLACK_NOTATION_CHARS.includes(ch)));
      if (hasOtherOnly) {
        found = findManualMove(board, other, target);
        if (found) side = other;
      }
    }
    if (!found) {
      throw new Error(`棋谱第 ${item.line} 行 ${item.token} 不合法`);
    }
    result.push(found);
    board = applyMove(board, found.from, found.to);
    turn = side === RED ? BLACK : RED;
  }
  return result;
}

function applyManualMoves(moves) {
  initTree();
  state = initialState();
  viewPly = null;
  syncStateFromNode(treeRoot);
  loadingFen = true;
  try {
    for (const mv of moves) playMove(mv.from, mv.to);
  } finally {
    loadingFen = false;
  }
  render();
}

function pasteContent(content) {
  const text = String(content ?? '');
  if (!text.trim()) {
    toast('剪贴板为空');
    return;
  }
  const parsed = parseFenContent(text);
  if (parsed) {
    if (applyLoadedPosition(parsed)) toast('已粘贴 FEN');
    else toast('加载棋谱失败');
    return;
  }
  try {
    const moves = parseManualContent(text);
    if (!moves || !moves.length) {
      toast('加载棋谱失败');
      return;
    }
    applyManualMoves(moves);
    toast('已粘贴棋谱');
  } catch (err) {
    toast(String(err && err.message ? err.message : err));
  }
}

async function pasteFromClipboard() {
  let content = null;
  const core = window.__TAURI__?.core;
  if (core?.invoke) {
    try {
      content = await core.invoke('read_clipboard');
    } catch {
      content = null;
    }
  }
  if ((content === null || content === undefined) && navigator.clipboard?.readText) {
    try {
      content = await navigator.clipboard.readText();
    } catch {
      content = null;
    }
  }
  if (content === null || content === undefined) {
    toast('读取剪贴板失败');
    return;
  }
  pasteContent(String(content));
}

/* ---------------- SVG 渲染 ---------------- */

const svg = document.getElementById('board');
svg.setAttribute('viewBox', `0 0 ${BW} ${BH}`);
svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

/* ---------------- 棋盘 / 棋子样式表 ---------------- */

const BOARD_STYLES = {
  paper: {
    label: '素纸',
    grad: ['#f7f1e2', '#f0e8d5', '#e6dbc2'],
    grain: null,
    line: '#212121',
    frame: '#212121',
    edge: '#a79a80',
    river: '#8d7c5c',
  },
  jade: {
    label: '青玉',
    grad: ['#bfdcc6', '#a3c9ae', '#86b494'],
    grain: null,
    line: '#21503c',
    frame: '#1d4735',
    edge: '#5f8a70',
    river: '#1f4a37',
  },
  ink: {
    label: '墨玉',
    grad: ['#3d434c', '#31363e', '#252930'],
    grain: null,
    line: '#c9c0a6',
    frame: '#d2c9ad',
    edge: '#8e887a',
    river: '#cfc6a8',
  },
};

const PIECE_STYLES = {
  flat: {
    label: '简约',
    face: ['#fffdf8', '#fffdf8', '#f4efe4'],
    edge: '#c9bda6',
    ring: 1.6,
    inner: 0,
    innerOpacity: 0,
    shadowOpacity: 0,
  },
  ivory: {
    label: '象牙',
    face: ['#fffdf6', '#fffcf2', '#f2e8d3'],
    edge: '#cebb95',
    ring: 1.6,
    inner: 0,
    innerOpacity: 0,
    shadowOpacity: 0,
  },
  jade: {
    label: '青玉',
    face: ['#f9fdfa', '#f6fbf7', '#e3f0e6'],
    edge: '#a9c6b1',
    ring: 1.6,
    inner: 0,
    innerOpacity: 0,
    shadowOpacity: 0,
  },
  boxwood: {
    label: '黄杨',
    face: ['#fdf5e5', '#fbf1dc', '#f0dfbf'],
    edge: '#ceb183',
    ring: 1.6,
    inner: 0,
    innerOpacity: 0,
    shadowOpacity: 0,
  },
  porcelain: {
    label: '白瓷',
    face: ['#ffffff', '#fcfdfe', '#eaf0f6'],
    edge: '#b9c7d5',
    ring: 1.6,
    inner: 0,
    innerOpacity: 0,
    shadowOpacity: 0,
  },
};

let boardStyle = 'paper';
let pieceStyle = 'flat';
let boardLineColor = null;

function defsMarkup() {
  const bs = BOARD_STYLES[boardStyle];
  const ps = PIECE_STYLES[pieceStyle];
  const grain = bs.grain
    ? `<filter id="woodGrain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.011 0.055" numOctaves="3" seed="9" result="noise"/>
      <feColorMatrix in="noise" type="matrix" values="0 0 0 0 ${bs.grain[0]}  0 0 0 0 ${bs.grain[1]}  0 0 0 0 ${bs.grain[2]}  0 0 0 ${bs.grain[3]} 0" result="grain"/>
      <feComposite in="grain" in2="SourceGraphic" operator="in"/>
    </filter>`
    : '';
  return `<defs>
    <linearGradient id="woodGrad" x1="0" y1="0" x2="0.85" y2="1">
      <stop offset="0" stop-color="${bs.grad[0]}"/>
      <stop offset="0.5" stop-color="${bs.grad[1]}"/>
      <stop offset="1" stop-color="${bs.grad[2]}"/>
    </linearGradient>
    ${grain}
    <radialGradient id="pieceFace" cx="0.38" cy="0.30" r="0.82">
      <stop offset="0" stop-color="${ps.face[0]}"/>
      <stop offset="0.55" stop-color="${ps.face[1]}"/>
      <stop offset="1" stop-color="${ps.face[2]}"/>
    </radialGradient>
  </defs>`;
}

function markerMarkup(c, r) {
  const x = gx(c);
  const y = gy(r);
  const d1 = 7;
  const d2 = 17;
  const color = boardLineColor || BOARD_STYLES[boardStyle].line;
  const out = [];
  for (const dx of [-1, 1]) {
    for (const dy of [-1, 1]) {
      const cc = c + dx;
      const rr = r + dy;
      if (cc < 0 || cc >= COLS || rr < 0 || rr >= ROWS) continue;
      out.push(
        `<path d="M${x + dx * d2} ${y + dy * d1}L${x + dx * d1} ${y + dy * d1}L${x + dx * d1} ${y + dy * d2}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`
      );
    }
  }
  return out.join('');
}

let baseCache = null;

function baseMarkup() {
  if (baseCache) return baseCache;
  const bs = BOARD_STYLES[boardStyle];
  const lineColor = boardLineColor || bs.line;
  const frameColor = boardLineColor || bs.frame;
  const p = [defsMarkup()];

  // 底板
  p.push(`<rect x="0" y="0" width="${BW}" height="${BH}" rx="16" fill="url(#woodGrad)"/>`);
  if (bs.grain) {
    p.push(`<rect x="0" y="0" width="${BW}" height="${BH}" rx="16" filter="url(#woodGrain)"/>`);
  }
  p.push(
    `<rect x="0.5" y="0.5" width="${BW - 1}" height="${BH - 1}" rx="16" fill="none" stroke="${bs.edge}" stroke-width="1" opacity="0.5"/>`
  );

  const x0 = gx(0);
  const x1 = gx(COLS - 1);
  const y0 = gy(0);
  const y1 = gy(ROWS - 1);

  // 边框
  p.push(
    `<rect x="${x0 - 10}" y="${y0 - 10}" width="${x1 - x0 + 20}" height="${y1 - y0 + 20}" fill="none" stroke="${frameColor}" stroke-width="2.4" rx="2"/>`
  );
  p.push(
    `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="none" stroke="${frameColor}" stroke-width="1.8"/>`
  );

  const line = (a, b, c2, d) =>
    `<line x1="${a}" y1="${b}" x2="${c2}" y2="${d}" stroke="${lineColor}" stroke-width="1.35"/>`;

  for (let r = 1; r < ROWS - 1; r++) p.push(line(x0, gy(r), x1, gy(r)));
  for (let c = 1; c < COLS - 1; c++) {
    p.push(line(gx(c), y0, gx(c), gy(4)));
    p.push(line(gx(c), gy(5), gx(c), y1));
  }

  // 九宫斜线
  p.push(line(gx(3), gy(0), gx(5), gy(2)));
  p.push(line(gx(5), gy(0), gx(3), gy(2)));
  p.push(line(gx(3), gy(7), gx(5), gy(9)));
  p.push(line(gx(5), gy(7), gx(3), gy(9)));

  // 炮位、兵位标记
  const marks = [
    [1, 2],
    [7, 2],
    [0, 3],
    [2, 3],
    [4, 3],
    [6, 3],
    [8, 3],
    [0, 6],
    [2, 6],
    [4, 6],
    [6, 6],
    [8, 6],
    [1, 7],
    [7, 7],
  ];
  for (const [c, r] of marks) p.push(markerMarkup(c, r));

  // 楚河汉界
  const riverY = gy(4) + CELL / 2;
  p.push(
    `<text x="${gx(2)}" y="${riverY}" text-anchor="middle" dominant-baseline="central" class="river-text" fill="${bs.river}">楚 河</text>`
  );
  p.push(
    `<text x="${gx(6)}" y="${riverY}" text-anchor="middle" dominant-baseline="central" class="river-text" fill="${bs.river}">漢 界</text>`
  );

  baseCache = p.join('');
  return baseCache;
}

const glyphOffsetCache = new Map();

// 用 canvas 量出每个字墨迹包围盒，换算成让墨迹在 (0,0) 居中的基线偏移
function glyphOffset(ch) {
  if (glyphOffsetCache.has(ch)) return glyphOffsetCache.get(ch);
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = `400 ${pieceFontSize}px ` + pieceFontStack;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText(ch);
  let off = { x: 0, y: 12 };
  if (m.actualBoundingBoxAscent != null) {
    off = {
      x: -(m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2,
      y: (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
    };
  }
  glyphOffsetCache.set(ch, off);
  return off;
}

function pieceMarkup(p, dc, dr) {
  const x = gx(dc);
  const y = gy(dr);
  const ink = p.side === RED ? '#c0392b' : '#20242b';
  const ch = PIECE_NAMES[p.side][p.type];
  const off = glyphOffset(ch);
  const ps = PIECE_STYLES[pieceStyle];
  const shadow = ps.shadowOpacity
    ? `<circle r="${R + 0.6}" cy="2.6" fill="#2b1c08" opacity="${ps.shadowOpacity}"/>`
    : '';
  const inner = ps.inner
    ? `<circle r="${R - 7.4}" fill="none" stroke="${ink}" stroke-width="${ps.inner}" opacity="${ps.innerOpacity}"/>`
    : '';
  return `<g class="piece" transform="translate(${x} ${y})">
    ${shadow}
    <circle r="${R}" fill="url(#pieceFace)" stroke="${ps.edge}" stroke-width="1.5"/>
    <circle r="${R - 4}" fill="none" stroke="${ink}" stroke-width="${ps.ring}"/>
    ${inner}
    <text class="piece-text" x="${off.x.toFixed(1)}" y="${off.y.toFixed(1)}" text-anchor="middle" fill="${ink}">${ch}</text>
  </g>`;
}

function frameMarkup(dc, dr, color, opacity) {
  const x = gx(dc);
  const y = gy(dr);
  const a = R - 7.5;
  const b = R + 1.5;
  let d = '';
  for (const dx of [-1, 1]) {
    for (const dy of [-1, 1]) {
      d += `M${x + dx * b} ${y + dy * a}L${x + dx * b} ${y + dy * b}L${x + dx * a} ${y + dy * b}`;
    }
  }
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"/>`;
}

function render() {
  const base = state;
  const viewing = viewPly !== null && viewPly < base.moves.length;
  let s = base;
  if (viewing) {
    const pnodes = pathNodes(currentNode);
    const node = pnodes[viewPly];
    if (node) {
      s = {
        board: node.board,
        turn: node.turn,
        lastMove: node.lastMove,
        gameOver: node.gameOver,
        selected: null,
        legal: [],
        hint: null,
        flipped: base.flipped,
      };
    }
  }
  const mapC = (c) => (s.flipped ? COLS - 1 - c : c);
  const mapR = (r) => (s.flipped ? ROWS - 1 - r : r);
  const ap = assistPalette();

  const parts = [baseMarkup()];

  // 上一步的起止框
  if (s.lastMove) {
    const { from, to } = s.lastMove;
    parts.push(frameMarkup(mapC(from[0]), mapR(from[1]), ap.lastFrom, 0.95));
    parts.push(frameMarkup(mapC(to[0]), mapR(to[1]), ap.lastTo, 1));
  }

  // 可走的空点
  if (s.selected && showMoveHints) {
    for (const [lc, lr] of s.legal) {
      if (s.board[lr][lc]) continue;
      const x = gx(mapC(lc));
      const y = gy(mapR(lr));
      parts.push(`<circle cx="${x}" cy="${y}" r="7.5" fill="${ap.move}" opacity="0.82"/>`);
      parts.push(`<circle cx="${x}" cy="${y}" r="3" fill="${ap.moveInner}" opacity="0.85"/>`);
    }
  }

  // 棋子
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = s.board[r][c];
      if (!p) continue;
      parts.push(pieceMarkup(p, mapC(c), mapR(r)));
    }
  }

  // 提示着法箭头（Ctrl+H）
  if (s.hint) {
    const h = s.hint;
    const x1 = gx(mapC(h.from[0]));
    const y1 = gy(mapR(h.from[1]));
    const x2 = gx(mapC(h.to[0]));
    const y2 = gy(mapR(h.to[1]));
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    const sx = x1 + ux * (R * 0.85);
    const sy = y1 + uy * (R * 0.85);
    const ex = x2 - ux * (R * 0.45);
    const ey = y2 - uy * (R * 0.45);
    const head = 16;
    const px = -uy;
    const py = ux;
    const bx = ex - ux * head;
    const by = ey - uy * head;
    parts.push(
      `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="${ap.select}" stroke-width="5" stroke-linecap="round" opacity="0.85"/>`
    );
    parts.push(
      `<polygon points="${ex.toFixed(1)},${ey.toFixed(1)} ${(bx + px * 9).toFixed(1)},${(by + py * 9).toFixed(1)} ${(bx - px * 9).toFixed(1)},${(by - py * 9).toFixed(1)}" fill="${ap.select}" opacity="0.9"/>`
    );
  }

  // 可吃的目标（虚线圈）
  if (s.selected && showCaptureHints) {
    for (const [lc, lr] of s.legal) {
      if (!s.board[lr][lc]) continue;
      const x = gx(mapC(lc));
      const y = gy(mapR(lr));
      parts.push(
        `<circle cx="${x}" cy="${y}" r="${R + 3}" fill="none" stroke="${ap.capture}" stroke-width="2.6" stroke-dasharray="6 5" opacity="0.9"/>`
      );
    }
  }

  // 选中的棋子
  if (s.selected) {
    const x = gx(mapC(s.selected[0]));
    const y = gy(mapR(s.selected[1]));
    parts.push(
      `<circle cx="${x}" cy="${y}" r="${R + 2.5}" fill="none" stroke="${ap.select}" stroke-width="2.8" opacity="0.95"/>`
    );
  }

  // 被将军的将帅
  if (!s.gameOver && isInCheck(s.board, s.turn)) {
    const k = findKing(s.board, s.turn);
    if (k) {
      const x = gx(mapC(k[0]));
      const y = gy(mapR(k[1]));
      parts.push(
        `<circle class="check-ring" cx="${x}" cy="${y}" r="${R + 4}" fill="none" stroke="${ap.check}" stroke-width="2.8"/>`
      );
    }
  }

  svg.innerHTML = parts.join('');
  updatePanel(s);
  maybeEngineMove();
  if (analysisState.lines.length) renderAnalysisChart();
  if (analysisState.enabled) scheduleAnalysisRefresh();
  maybeUpdateProbe();
}

/* ---------------- 侧边栏 ---------------- */

const redChip = document.getElementById('redChip');
const blackChip = document.getElementById('blackChip');
const fenText = document.getElementById('fenText');
const moveCount = document.getElementById('moveCount');
const moveList = document.getElementById('moveList');
const btnUndo = document.getElementById('btnUndo');
const btnNew = document.getElementById('btnNew');
const btnFlip = document.getElementById('btnFlip');
const btnCopy = document.getElementById('btnCopy');
const toastEl = document.getElementById('toast');

let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1500);
}

function updatePanel(viewS) {
  const s = viewS || state;
  const redTurn = s.turn === RED;

  redChip.classList.toggle('active', s.gameOver ? s.gameOver.winner === RED : redTurn);
  blackChip.classList.toggle('active', s.gameOver ? s.gameOver.winner === BLACK : !redTurn);

  fenText.textContent = toFen(s);
  const k = state.moves.length;
  moveCount.textContent = `${k} 步`;

  const pnodes = pathNodes(currentNode);
  const activeIdx = viewPly !== null && viewPly < k ? viewPly - 1 : k - 1;
  const hasNext = currentNode.children.length > 0;
  const totalSlots = hasNext ? k + 1 : k;

  let html = `<div class="move-row start-row"><span class="num">0</span><span class="mv start${
    viewPly === 0 ? ' current' : ''
  }" data-index="-1">开局</span><span></span></div>`;
  if (!totalSlots) {
    html += '<p class="muted empty">还没有走子</p>';
    moveList.innerHTML = html;
  } else {
    const cell = (j) => {
      const redMove = j % 2 === 0;
      const colorCls = redMove ? 'red' : 'black';
      const curCls = j === activeIdx ? ' current' : '';
      let siblings = null;
      let selectedNode = null;
      let asSelect = false;
      if (j < k) {
        const parent = pnodes[j];
        selectedNode = pnodes[j + 1];
        siblings = parent ? parent.children : [selectedNode];
        asSelect = siblings.length > 1;
      } else if (j === k && hasNext) {
        siblings = currentNode.children;
        asSelect = true;
      } else {
        return '<span></span>';
      }
      if (asSelect) {
        const opts = [];
        if (j === k) opts.push('<option value="" selected disabled>变着…</option>');
        for (const ch of siblings) {
          const sel = selectedNode === ch ? ' selected' : '';
          opts.push(`<option value="${ch.id}"${sel}>${ch.move.notation}</option>`);
        }
        return `<select class="mv-select ${colorCls}${curCls}" data-ply="${j}">${opts.join('')}</select>`;
      }
      const mv = selectedNode.move;
      return `<span class="mv ${colorCls}${curCls}" data-index="${j}" data-move="${mv.notation}">${mv.notation}</span>`;
    };
    for (let i = 0; i < totalSlots; i += 2) {
      const no = i / 2 + 1;
      html += `<div class="move-row"><span class="num">${no}</span>${cell(i)}${cell(i + 1)}</div>`;
    }
    moveList.innerHTML = html;
    if (viewPly === null) {
      const scroller = moveList.parentElement;
      scroller.scrollTop = scroller.scrollHeight;
    }
  }

  btnUndo.disabled = !currentNode.parent;
  updateDebugInfo();
}

/* ---------------- 交互 ---------------- */

function svgPoint(evt) {
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const pt = svg.createSVGPoint();
  pt.x = evt.clientX;
  pt.y = evt.clientY;
  return pt.matrixTransform(ctm.inverse());
}

svg.addEventListener('click', (evt) => {
  const pt = svgPoint(evt);
  if (!pt) return;
  const dc = Math.round((pt.x - MARGIN) / CELL);
  const dr = Math.round((pt.y - MARGIN) / CELL);
  if (!inBoard(dc, dr)) return;
  if (Math.hypot(pt.x - gx(dc), pt.y - gy(dr)) > CELL * 0.62) return;
  const c = state.flipped ? COLS - 1 - dc : dc;
  const r = state.flipped ? ROWS - 1 - dr : dr;
  handlePoint(c, r);
});

btnUndo.addEventListener('click', undo);
btnNew.addEventListener('click', newGame);
btnFlip.addEventListener('click', () => {
  state.flipped = !state.flipped;
  syncMenuCheck('flip', state.flipped ? 'flip_board' : '');
  render();
});

moveList.addEventListener('click', (evt) => {
  const el = evt.target.closest ? evt.target.closest('.mv[data-index]') : null;
  if (!el) return;
  const idx = Number(el.dataset.index);
  if (!Number.isInteger(idx)) return;
  const target = idx + 1;
  if (viewPly === target || target >= state.moves.length) viewPly = null;
  else viewPly = target;
  render();
});

moveList.addEventListener('change', (evt) => {
  const sel = evt.target.closest ? evt.target.closest('select.mv-select') : null;
  if (!sel || !sel.value) return;
  const node = nodeById.get(Number(sel.value));
  if (!node || !node.parent) return;
  node.parent.preferred = node;
  let cur = node;
  while (cur.preferred) cur = cur.preferred;
  currentNode = cur;
  viewPly = null;
  syncStateFromNode(currentNode);
  render();
});

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

btnCopy.addEventListener('click', async () => {
  await copyText(toFen(state));
  toast('已复制 FEN');
});

/* ---------------- 主题 / 棋盘 / 棋子 样式 ---------------- */

const THEME_KEY = 'chess.theme';
const BOARD_KEY = 'chess.board';
const PIECE_KEY = 'chess.pieces';

const THEMES = ['light', 'dark', 'jade', 'navy'];

const PIECE_MENU_IDS = {
  ivory: 'piece_ivory',
  jade: 'piece_jade',
  boxwood: 'piece_wood',
  porcelain: 'piece_porcelain',
  flat: 'piece_flat',
};

function syncMenuCheck(group, id) {
  const core = window.__TAURI__?.core;
  if (core?.invoke) core.invoke('sync_menu_checks', { group, id }).catch(() => {});
}

function applyTheme(theme) {
  const t = THEMES.includes(theme) ? theme : 'light';
  document.documentElement.dataset.theme = t;
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {}
  syncMenuCheck('theme', 'theme_' + t);
  render();
  syncSettingsUI();
}

function applyBoardStyle(id) {
  if (!BOARD_STYLES[id]) return;
  boardStyle = id;
  baseCache = null;
  try {
    localStorage.setItem(BOARD_KEY, id);
  } catch {}
  syncMenuCheck('board', 'board_' + id);
  render();
  syncSettingsUI();
}

function applyPieceStyle(id) {
  if (!PIECE_STYLES[id]) return;
  pieceStyle = id;
  baseCache = null;
  try {
    localStorage.setItem(PIECE_KEY, id);
  } catch {}
  syncMenuCheck('piece', PIECE_MENU_IDS[id] || '');
  render();
  syncSettingsUI();
}

function initAppearance() {
  let savedTheme = null;
  let savedBoard = null;
  let savedPiece = null;
  try {
    savedTheme = localStorage.getItem(THEME_KEY);
    savedBoard = localStorage.getItem(BOARD_KEY);
    savedPiece = localStorage.getItem(PIECE_KEY);
  } catch {}
  applyTheme(THEMES.includes(savedTheme) ? savedTheme : 'light');
  if (BOARD_STYLES[savedBoard]) boardStyle = savedBoard;
  if (PIECE_STYLES[savedPiece]) pieceStyle = savedPiece;
  syncMenuCheck('board', 'board_' + boardStyle);
  syncMenuCheck('piece', PIECE_MENU_IDS[pieceStyle] || '');
}

/* ---------------- 显示设置（字号 / 线条颜色 / 侧边栏） ---------------- */

let pieceFontSize = 34;
let boardFontSize = 40;
let showSidebar = false;
let showLeftSidebar = false;
let showMainMenu = true;
let sidebarWidth = 296;
let leftSidebarWidth = 280;

function applyLineColor(hex) {
  const v = hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex : null;
  boardLineColor = v;
  try {
    localStorage.setItem('chess.line', v || '');
  } catch {}
  baseCache = null;
  render();
  syncSettingsUI();
}

function applyPieceSize(v) {
  const n = Math.max(20, Math.min(48, Number(v) || 34));
  pieceFontSize = n;
  document.documentElement.style.setProperty('--piece-font-size', n + 'px');
  try {
    localStorage.setItem('chess.pieceSize', String(n));
  } catch {}
  glyphOffsetCache.clear();
  render();
  syncSettingsUI();
}

function applyBoardSize(v) {
  const n = Math.max(20, Math.min(44, Number(v) || 31));
  boardFontSize = n;
  document.documentElement.style.setProperty('--board-font-size', n + 'px');
  try {
    localStorage.setItem('chess.boardSize', String(n));
  } catch {}
  syncSettingsUI();
}

function applySidebar(show) {
  showSidebar = !!show;
  document.body.classList.toggle('no-sidebar', !showSidebar);
  try {
    localStorage.setItem('chess.showSidebar', showSidebar ? '1' : '0');
  } catch {}
  syncMenuCheck('sidebar', showSidebar ? 'sidebar_toggle' : '');
  if (typeof updateDebugInfo === 'function') updateDebugInfo();
  syncSettingsUI();
}

function applyLeftSidebar(show) {
  showLeftSidebar = !!show;
  document.body.classList.toggle('no-left-sidebar', !showLeftSidebar);
  try {
    localStorage.setItem('chess.showLeftSidebar', showLeftSidebar ? '1' : '0');
  } catch {}
  syncMenuCheck('left_sidebar', showLeftSidebar ? 'left_sidebar_toggle' : '');
  if (typeof updateDebugInfo === 'function') updateDebugInfo();
  syncSettingsUI();
}

function applyMainMenuVisible(show, save = true) {
  showMainMenu = !!show;
  if (save) {
    try {
      localStorage.setItem('chess.showMainMenu', showMainMenu ? '1' : '0');
    } catch {}
  }
  const core = window.__TAURI__?.core;
  if (core?.invoke) {
    core.invoke('set_main_menu_visible', { visible: showMainMenu }).catch(() => {});
  }
  syncMenuCheck('main_menu', showMainMenu ? 'main_menu_toggle' : '');
  const chk = document.getElementById('mainMenuToggle');
  if (chk) chk.checked = showMainMenu;
  if (typeof updateDebugInfo === 'function') updateDebugInfo();
}

function applyLeftSidebarWidth(w, save) {
  const maxW = Math.max(
    200,
    Math.min(Math.max(520, Math.round(window.innerWidth * 0.75)), window.innerWidth - 260)
  );
  const width = Math.max(180, Math.min(maxW, Math.round(Number(w) || 280)));
  leftSidebarWidth = width;
  document.documentElement.style.setProperty('--left-sidebar-width', width + 'px');
  if (save) {
    try {
      localStorage.setItem('chess.leftSidebarWidth', String(width));
    } catch {}
  }
  if (typeof updateDebugInfo === 'function') updateDebugInfo();
  if (typeof scheduleFitProbeBoard === 'function') scheduleFitProbeBoard();
}

function applySidebarWidth(w, save) {
  const width = Math.max(220, Math.min(560, Math.round(Number(w) || 296)));
  sidebarWidth = width;
  document.documentElement.style.setProperty('--sidebar-width', width + 'px');
  if (save) {
    try {
      localStorage.setItem('chess.sidebarWidth', String(width));
    } catch {}
  }
  if (typeof updateDebugInfo === 'function') updateDebugInfo();
}

function initDisplay() {
  let line = null;
  let ps = null;
  let bs = null;
  let sb = null;
  let sw = null;
  let lsb = null;
  let lsw = null;
  let mm = null;
  try {
    line = localStorage.getItem('chess.line');
    ps = localStorage.getItem('chess.pieceSize');
    bs = localStorage.getItem('chess.boardSize');
    sb = localStorage.getItem('chess.showSidebar');
    sw = localStorage.getItem('chess.sidebarWidth');
    lsb = localStorage.getItem('chess.showLeftSidebar');
    lsw = localStorage.getItem('chess.leftSidebarWidth');
    mm = localStorage.getItem('chess.showMainMenu');
  } catch {}
  if (line && /^#[0-9a-f]{6}$/i.test(line)) boardLineColor = line;
  pieceFontSize = Math.max(20, Math.min(48, Number(ps) || 34));
  boardFontSize = Math.max(20, Math.min(44, Number(bs) || 40));
  showSidebar = sb === '1';
  showLeftSidebar = lsb === '1';
  showMainMenu = mm !== '0';
  document.body.classList.toggle('no-left-sidebar', !showLeftSidebar);
  if (sw) applySidebarWidth(sw, false);
  if (lsw) applyLeftSidebarWidth(lsw, false);
  document.documentElement.style.setProperty('--piece-font-size', pieceFontSize + 'px');
  document.documentElement.style.setProperty('--board-font-size', boardFontSize + 'px');
  document.body.classList.toggle('no-sidebar', !showSidebar);
  baseCache = null;
  syncMenuCheck('sidebar', showSidebar ? 'sidebar_toggle' : '');
  syncMenuCheck('left_sidebar', showLeftSidebar ? 'left_sidebar_toggle' : '');
  syncMenuCheck('main_menu', showMainMenu ? 'main_menu_toggle' : '');
  syncMenuCheck('flip', state.flipped ? 'flip_board' : '');
  const core = window.__TAURI__?.core;
  if (core?.invoke) {
    core.invoke('set_main_menu_visible', { visible: showMainMenu }).catch(() => {});
  }
  syncSettingsUI();
}

/* ---------------- 侧边栏拖动调宽度 ---------------- */

const sidebarResizer = document.getElementById('sidebarResizer');
let sidebarDragging = false;
let sidebarDragStartX = 0;
let sidebarDragStartW = 296;

if (sidebarResizer) {
  sidebarResizer.addEventListener('pointerdown', (evt) => {
    evt.preventDefault();
    sidebarDragging = true;
    sidebarDragStartX = evt.clientX;
    sidebarDragStartW = sidebarWidth;
    try {
      sidebarResizer.setPointerCapture(evt.pointerId);
    } catch {}
    document.body.classList.add('resizing-sidebar');
  });
  sidebarResizer.addEventListener('pointermove', (evt) => {
    if (!sidebarDragging) return;
    applySidebarWidth(sidebarDragStartW + (sidebarDragStartX - evt.clientX), false);
  });
  const endSidebarDrag = (evt) => {
    if (!sidebarDragging) return;
    sidebarDragging = false;
    document.body.classList.remove('resizing-sidebar');
    try {
      sidebarResizer.releasePointerCapture(evt.pointerId);
    } catch {}
    applySidebarWidth(sidebarWidth, true);
  };
  sidebarResizer.addEventListener('pointerup', endSidebarDrag);
  sidebarResizer.addEventListener('pointercancel', endSidebarDrag);
  sidebarResizer.addEventListener('dblclick', () => applySidebarWidth(296, true));
}

/* ---------------- 引擎提示（Ctrl+H） ---------------- */

let hintThinking = false;

async function requestHint() {
  if (hintThinking) return;
  if (!engineSettings.hint) {
    toast('未选择提示引擎');
    return;
  }
  if (state.gameOver) {
    toast(`对局已结束（${state.gameOver.reason}），无法提示`);
    return;
  }
  if (typeof engineThinking !== 'undefined' && engineThinking) {
    toast('引擎思考中，请稍候');
    return;
  }
  const core = window.__TAURI__?.core;
  if (!core?.invoke) {
    toast('提示只在桌面应用里可用');
    return;
  }
  const path = enginePathFor('hint');
  if (!path) {
    toast('提示引擎未找到');
    return;
  }
  if (engineConnectedPath.hint !== path) {
    const ok = await connectEngineSlot('hint');
    if (!ok) {
      toast('提示引擎未连接');
      return;
    }
  }
  hintThinking = true;
  try {
    const fen = toFen(state);
    const ms = Math.max(100, Math.round(engineTimeFor('hint')));
    const mode = engineModeFor('hint');
    const depth = engineDepthFor('hint');
    const best = await core.invoke('engine_bestmove', {
      slot: 'hint',
      fen,
      movetime: ms,
      mode,
      depth,
    });
    if (toFen(state) !== fen) return;
    const mv = iccsToMove(best);
    if (!mv) {
      toast('提示失败：引擎返回无效着法');
      return;
    }
    const legal = legalMovesFor(state.board, mv.from[0], mv.from[1]);
    if (!legal.some(([c, r]) => c === mv.to[0] && r === mv.to[1])) {
      toast('提示失败：引擎着法不合法');
      return;
    }
    const notation = chineseNotation(state.board, mv.from, mv.to);
    state.hint = { from: mv.from, to: mv.to, notation };
    toast(`提示：${notation}`);
    render();
  } catch (err) {
    toast(`提示失败：${err}`);
  } finally {
    hintThinking = false;
  }
}

document.getElementById('btnHint')?.addEventListener('click', requestHint);

/* ---------------- 左侧栏 tabs（引擎输出，后续可加其他功能） ---------------- */

const leftTabs = document.querySelectorAll('.left-tab');
const leftPanels = document.querySelectorAll('.left-tab-panel');

function switchLeftTab(name) {
  leftTabs.forEach((tab) => tab.classList.toggle('active', tab.dataset.leftTab === name));
  leftPanels.forEach((panel) => {
    panel.hidden = panel.dataset.leftPanel !== name;
  });
}
if (name === 'analysis' && typeof scheduleFitProbeBoard === 'function') {
  scheduleFitProbeBoard();
}

leftTabs.forEach((tab) => {
  tab.addEventListener('click', () => switchLeftTab(tab.dataset.leftTab));
});

/* ---------------- 左侧引擎输出拖动调宽度 ---------------- */

const leftSidebarResizer = document.getElementById('leftSidebarResizer');
let leftSidebarDragging = false;
let leftSidebarDragStartX = 0;
let leftSidebarDragStartW = 280;

if (leftSidebarResizer) {
  leftSidebarResizer.addEventListener('pointerdown', (evt) => {
    evt.preventDefault();
    leftSidebarDragging = true;
    leftSidebarDragStartX = evt.clientX;
    leftSidebarDragStartW = leftSidebarWidth;
    try {
      leftSidebarResizer.setPointerCapture(evt.pointerId);
    } catch {}
    document.body.classList.add('resizing-sidebar');
  });
  leftSidebarResizer.addEventListener('pointermove', (evt) => {
    if (!leftSidebarDragging) return;
    applyLeftSidebarWidth(leftSidebarDragStartW + (evt.clientX - leftSidebarDragStartX), false);
  });
  const endLeftSidebarDrag = (evt) => {
    if (!leftSidebarDragging) return;
    leftSidebarDragging = false;
    document.body.classList.remove('resizing-sidebar');
    try {
      leftSidebarResizer.releasePointerCapture(evt.pointerId);
    } catch {}
    applyLeftSidebarWidth(leftSidebarWidth, true);
  };
  leftSidebarResizer.addEventListener('pointerup', endLeftSidebarDrag);
  leftSidebarResizer.addEventListener('pointercancel', endLeftSidebarDrag);
  leftSidebarResizer.addEventListener('dblclick', () => applyLeftSidebarWidth(280, true));
}

window.addEventListener('resize', () => applyLeftSidebarWidth(leftSidebarWidth, false));

/* ---------------- 辅助标记（落点 / 可吃 / 主题） ---------------- */

const ASSIST_THEMES = {
  paper: {
    label: '素纸',
    palette: {
      move: '#b3a182',
      moveInner: '#fffdf8',
      capture: '#c9836e',
      select: '#a08c68',
      lastFrom: '#a89676',
      lastTo: '#7a6a4f',
      check: '#c97764',
    },
  },
  ink: {
    label: '水墨',
    palette: {
      move: '#3d424b',
      moveInner: '#f7f2e7',
      capture: '#a83b2e',
      select: '#6b7280',
      lastFrom: '#8d9199',
      lastTo: '#3d424b',
      check: '#c0392b',
    },
  },
  jade: {
    label: '青玉',
    palette: {
      move: '#2f9463',
      moveInner: '#eafff2',
      capture: '#c9573f',
      select: '#c9923e',
      lastFrom: '#c9923e',
      lastTo: '#ffb347',
      check: '#e04b3a',
    },
  },
  amber: {
    label: '琥珀',
    palette: {
      move: '#c9923e',
      moveInner: '#fff6e3',
      capture: '#b3492f',
      select: '#a06a20',
      lastFrom: '#b98a45',
      lastTo: '#8a5a1c',
      check: '#d64530',
    },
  },
  azure: {
    label: '靛蓝',
    palette: {
      move: '#3d6fb4',
      moveInner: '#eef5ff',
      capture: '#c9573f',
      select: '#6a8fc7',
      lastFrom: '#7f9cc4',
      lastTo: '#3d6fb4',
      check: '#d64530',
    },
  },
  vermilion: {
    label: '朱砂',
    palette: {
      move: '#b8442f',
      moveInner: '#fff2ec',
      capture: '#8f2f22',
      select: '#c9923e',
      lastFrom: '#c9923e',
      lastTo: '#b8442f',
      check: '#c0392b',
    },
  },
};



let assistTheme = 'paper';
let showMoveHints = true;
let showCaptureHints = true;

const assistThemeSelect = document.getElementById('assistThemeSelect');
const showMovesToggle = document.getElementById('showMovesToggle');
const showCapturesToggle = document.getElementById('showCapturesToggle');

for (const [id, t] of Object.entries(ASSIST_THEMES)) {
  const opt = document.createElement('option');
  opt.value = id;
  opt.textContent = t.label;
  assistThemeSelect.appendChild(opt);
}

function assistPalette() {
  if (ASSIST_THEMES[assistTheme] && ASSIST_THEMES[assistTheme].palette) {
    return ASSIST_THEMES[assistTheme].palette;
  }
  return ASSIST_THEMES.paper.palette;
}

function applyAssistTheme(id) {
  assistTheme = ASSIST_THEMES[id] ? id : 'paper';
  try {
    localStorage.setItem('chess.assistTheme', assistTheme);
  } catch {}
  syncMenuCheck('assist_theme', 'assist_theme_' + assistTheme);
  render();
  syncSettingsUI();
}

function applyAssistHints(moves, captures) {
  showMoveHints = !!moves;
  showCaptureHints = !!captures;
  try {
    localStorage.setItem('chess.assistMoves', showMoveHints ? '1' : '0');
    localStorage.setItem('chess.assistCaptures', showCaptureHints ? '1' : '0');
  } catch {}
  syncMenuCheck('assist_moves', showMoveHints ? 'assist_moves' : '');
  syncMenuCheck('assist_captures', showCaptureHints ? 'assist_captures' : '');
  render();
  syncSettingsUI();
}

assistThemeSelect.addEventListener('change', () => applyAssistTheme(assistThemeSelect.value));
showMovesToggle.addEventListener('change', () =>
  applyAssistHints(showMovesToggle.checked, showCaptureHints)
);
showCapturesToggle.addEventListener('change', () =>
  applyAssistHints(showMoveHints, showCapturesToggle.checked)
);

function initAssist() {
  let at = null;
  let am = null;
  let ac = null;
  try {
    at = localStorage.getItem('chess.assistTheme');
    am = localStorage.getItem('chess.assistMoves');
    ac = localStorage.getItem('chess.assistCaptures');
  } catch {}
  if (at && ASSIST_THEMES[at]) assistTheme = at;
  showMoveHints = am !== '0';
  showCaptureHints = ac !== '0';
  assistThemeSelect.value = assistTheme;
  showMovesToggle.checked = showMoveHints;
  showCapturesToggle.checked = showCaptureHints;
  syncMenuCheck('assist_theme', 'assist_theme_' + assistTheme);
  syncMenuCheck('assist_moves', showMoveHints ? 'assist_moves' : '');
  syncMenuCheck('assist_captures', showCaptureHints ? 'assist_captures' : '');
  syncSettingsUI();
}

/* ---------------- 字体 ---------------- */

const FONTS_KEY = 'chess.fonts';

const FONT_PRESETS = [
  {
    id: 'system',
    label: '系统默认',
    stack: '"Segoe UI", "Microsoft YaHei", "PingFang SC", system-ui, -apple-system, sans-serif',
  },
  {
    id: 'kinghwa',
    label: '京华老宋体（内置）',
    stack: '"ChessPiece", "KingHwaOldSong-LT", "KaiTi", serif',
  },
  {
    id: 'kai',
    label: '楷体（KaiTi）',
    stack: '"KaiTi", "STKaiti", "Kaiti SC", "FangSong", serif',
  },
  {
    id: 'simsun',
    label: '宋体（SimSun）',
    stack: '"SimSun", "STSong", "Songti SC", serif',
  },
  {
    id: 'simhei',
    label: '黑体（SimHei）',
    stack: '"SimHei", "STHeiti", "Heiti SC", sans-serif',
  },
  {
    id: 'fangsong',
    label: '仿宋（FangSong）',
    stack: '"FangSong", "STFangsong", serif',
  },
  {
    id: 'yahei',
    label: '微软雅黑（Microsoft YaHei）',
    stack: '"Microsoft YaHei", "PingFang SC", sans-serif',
  },
  {
    id: 'deng',
    label: '等线（DengXian）',
    stack: '"DengXian", "Microsoft YaHei", sans-serif',
  },
];

const FONT_TARGETS = ['piece', 'board', 'ui'];
const FONT_DEFAULTS = { piece: 'kinghwa', board: 'kinghwa', ui: 'system' };
let systemFonts = [];

const fontState = {
  piece: { value: 'kinghwa', custom: '' },
  board: { value: 'kinghwa', custom: '' },
  ui: { value: 'system', custom: '' },
};

let pieceFontStack = FONT_PRESETS[1].stack;
let boardFontStack = FONT_PRESETS[1].stack;
let uiFontStack = FONT_PRESETS[0].stack;

const fontPickerHosts = {
  piece: document.getElementById('fontPicker-piece'),
  board: document.getElementById('fontPicker-board'),
  ui: document.getElementById('fontPicker-ui'),
};
const customInputs = {
  piece: document.getElementById('customFontInput'),
  board: document.getElementById('customBoardFontInput'),
  ui: document.getElementById('customUiFontInput'),
};
const customRows = {
  piece: document.getElementById('customFontRow'),
  board: document.getElementById('customBoardFontRow'),
  ui: document.getElementById('customUiFontRow'),
};
const fontPickers = {};

function fontStackForValue(target, value, custom) {
  const preset = FONT_PRESETS.find((f) => f.id === value);
  if (preset) return preset.stack;
  if (typeof value === 'string' && value.startsWith('sys:')) {
    const name = value.slice(4).replace(/["';<>]/g, '');
    return `"${name}", "KaiTi", "Microsoft YaHei", sans-serif`;
  }
  if (value === 'custom') {
    const clean = String(custom || '').trim().replace(/["';<>]/g, '');
    if (clean) return `"${clean}", "KaiTi", "Microsoft YaHei", sans-serif`;
  }
  return FONT_PRESETS.find((f) => f.id === FONT_DEFAULTS[target]).stack;
}

function fontLabelFor(value, custom) {
  const preset = FONT_PRESETS.find((f) => f.id === value);
  if (preset) return preset.label;
  if (typeof value === 'string' && value.startsWith('sys:')) return value.slice(4);
  if (value === 'custom') return custom ? `自定义：${custom}` : '自定义…';
  return value;
}

function buildFontOptions(target) {
  const opts = [];
  for (const f of FONT_PRESETS) {
    if (f.id === 'system' && target !== 'ui') continue;
    opts.push({ group: '内置 / 预设', value: f.id, label: f.label });
  }
  // 界面字体不列系统字体（名字多且中文字体少，默认用预设/自定义即可）
  if (target !== 'ui' && systemFonts.length) {
    const g = `系统字体（${systemFonts.length}）`;
    for (const name of systemFonts) opts.push({ group: g, value: 'sys:' + name, label: name });
  }
  opts.push({ group: '其他', value: 'custom', label: '自定义…' });
  return opts;
}

function setFontStackDom(target, stack, refreshGlyphs) {
  if (target === 'piece') {
    pieceFontStack = stack;
    document.documentElement.style.setProperty('--piece-font', stack);
    if (refreshGlyphs) {
      glyphOffsetCache.clear();
      render();
    }
  } else if (target === 'board') {
    boardFontStack = stack;
    document.documentElement.style.setProperty('--board-font', stack);
  } else {
    uiFontStack = stack;
    document.documentElement.style.setProperty('--ui-font', stack);
  }
}

function loadFontFor(target, stack) {
  if (!document.fonts?.load) return;
  document.fonts
    .load('400 34px ' + stack)
    .then(() => {
      if (target === 'piece') {
        glyphOffsetCache.clear();
        render();
      }
    })
    .catch(() => {});
}

function previewFontValue(target, value) {
  const stack = fontStackForValue(target, value, '');
  setFontStackDom(target, stack, true);
  loadFontFor(target, stack);
}

function applyCommittedFont(target) {
  const st = fontState[target];
  const stack = fontStackForValue(target, st.value, st.custom);
  setFontStackDom(target, stack, true);
  loadFontFor(target, stack);
}

function commitFont(target, value, custom) {
  fontState[target] = { value, custom: custom || '' };
  try {
    localStorage.setItem(FONTS_KEY, JSON.stringify(fontState));
  } catch {}
  applyCommittedFont(target);
  syncFontUI();
}

function syncFontUI() {
  for (const target of FONT_TARGETS) {
    const picker = fontPickers[target];
    const st = fontState[target];
    if (picker) picker.btn.textContent = fontLabelFor(st.value, st.custom);
    if (customRows[target]) customRows[target].hidden = st.value !== 'custom';
    if (st.value === 'custom' && document.activeElement !== customInputs[target]) {
      customInputs[target].value = st.custom;
    }
  }
}

function closeAllFontPickers(except) {
  for (const target of FONT_TARGETS) {
    const p = fontPickers[target];
    if (!p || p === except) continue;
    if (!p.panel.hidden) {
      p.panel.hidden = true;
      p.search.value = '';
      p.query = '';
      if (p.previewing) {
        p.previewing = false;
        applyCommittedFont(target);
      }
    }
  }
}

function setupFontPicker(target) {
  const host = fontPickerHosts[target];
  if (!host) return;
  host.innerHTML = '';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'font-picker-button';

  const panel = document.createElement('div');
  panel.className = 'font-picker-panel';
  panel.hidden = true;

  const search = document.createElement('input');
  search.type = 'search';
  search.className = 'font-picker-search';
  search.placeholder = '搜索字体…';

  const list = document.createElement('div');
  list.className = 'font-picker-list';

  panel.append(search, list);
  host.append(btn, panel);

  const picker = { target, btn, panel, search, list, previewing: false, query: '' };
  fontPickers[target] = picker;

  const renderList = () => {
    list.innerHTML = '';
    const q = picker.query.trim().toLowerCase();
    let lastGroup = null;
    let count = 0;
    for (const opt of buildFontOptions(target)) {
      if (q && !opt.label.toLowerCase().includes(q)) continue;
      count++;
      if (opt.group !== lastGroup) {
        lastGroup = opt.group;
        const g = document.createElement('div');
        g.className = 'font-picker-group';
        g.textContent = opt.group;
        list.appendChild(g);
      }
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'font-option' + (opt.value === fontState[target].value ? ' selected' : '');
      row.textContent = opt.label;
      row.addEventListener('mouseenter', () => {
        picker.previewing = true;
        previewFontValue(target, opt.value);
      });
      row.addEventListener('click', (evt) => {
        evt.stopPropagation();
        picker.previewing = false;
        panel.hidden = true;
        search.value = '';
        picker.query = '';
        if (opt.value === 'custom') {
          commitFont(target, 'custom', customInputs[target].value || fontState[target].custom);
          customInputs[target].focus();
        } else {
          commitFont(target, opt.value, '');
        }
      });
      list.appendChild(row);
    }
    if (!count) {
      const empty = document.createElement('div');
      empty.className = 'font-picker-group';
      empty.textContent = '没有匹配的字体';
      list.appendChild(empty);
    }
  };

  btn.addEventListener('click', (evt) => {
    evt.stopPropagation();
    const willOpen = panel.hidden;
    closeAllFontPickers(picker);
    panel.hidden = !willOpen;
    if (willOpen) {
      picker.query = '';
      search.value = '';
      renderList();
      search.focus();
    } else if (picker.previewing) {
      picker.previewing = false;
      applyCommittedFont(target);
    }
  });

  search.addEventListener('input', () => {
    picker.query = search.value;
    renderList();
  });
  panel.addEventListener('click', (evt) => evt.stopPropagation());
}

document.addEventListener('click', () => closeAllFontPickers(null));

function initFonts() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(FONTS_KEY) || 'null');
  } catch {}
  if (saved) {
    for (const target of FONT_TARGETS) {
      const s = saved[target];
      if (s && typeof s.value === 'string') {
        fontState[target] = { value: s.value, custom: s.custom || '' };
      }
    }
  }
  for (const target of FONT_TARGETS) setupFontPicker(target);
  for (const target of FONT_TARGETS) applyCommittedFont(target);
  syncFontUI();

  const core = window.__TAURI__?.core;
  if (core?.invoke) {
    core
      .invoke('list_system_fonts')
      .then((names) => {
        if (Array.isArray(names) && names.length) systemFonts = names;
      })
      .catch(() => {});
  }
}

for (const target of FONT_TARGETS) {
  customInputs[target].addEventListener('input', () => {
    if (fontState[target].value !== 'custom') return;
    commitFont(target, 'custom', customInputs[target].value);
  });
}

/* ---------------- 界面设置控件 ---------------- */

const themeSelect = document.getElementById('themeSelect');
const boardStyleSelect = document.getElementById('boardStyleSelect');
const pieceStyleSelect = document.getElementById('pieceStyleSelect');
const lineColorInput = document.getElementById('lineColorInput');
const lineColorReset = document.getElementById('lineColorReset');
const sidebarToggle = document.getElementById('sidebarToggle');
const leftSidebarToggle = document.getElementById('leftSidebarToggle');
const mainMenuToggle = document.getElementById('mainMenuToggle');
const pieceSizeRange = document.getElementById('pieceSizeRange');
const pieceSizeValue = document.getElementById('pieceSizeValue');
const boardSizeRange = document.getElementById('boardSizeRange');
const boardSizeValue = document.getElementById('boardSizeValue');

const THEME_LABELS = { light: '宣纸（亮色）', dark: '砚墨（暗色）', jade: '竹青', navy: '靛蓝' };

for (const t of THEMES) {
  const opt = document.createElement('option');
  opt.value = t;
  opt.textContent = THEME_LABELS[t] || t;
  themeSelect.appendChild(opt);
}
for (const [id, s] of Object.entries(BOARD_STYLES)) {
  const opt = document.createElement('option');
  opt.value = id;
  opt.textContent = s.label;
  boardStyleSelect.appendChild(opt);
}
for (const [id, s] of Object.entries(PIECE_STYLES)) {
  const opt = document.createElement('option');
  opt.value = id;
  opt.textContent = s.label;
  pieceStyleSelect.appendChild(opt);
}

function syncSettingsUI() {
  if (!themeSelect) return;
  themeSelect.value = document.documentElement.dataset.theme || 'light';
  boardStyleSelect.value = boardStyle;
  pieceStyleSelect.value = pieceStyle;
  lineColorInput.value = boardLineColor || BOARD_STYLES[boardStyle].line;
  sidebarToggle.checked = showSidebar;
  if (leftSidebarToggle) leftSidebarToggle.checked = showLeftSidebar;
  if (mainMenuToggle) mainMenuToggle.checked = showMainMenu;
  pieceSizeRange.value = String(pieceFontSize);
  pieceSizeValue.textContent = String(pieceFontSize);
  boardSizeRange.value = String(boardFontSize);
  boardSizeValue.textContent = String(boardFontSize);
  if (assistThemeSelect) assistThemeSelect.value = assistTheme;
  if (showMovesToggle) showMovesToggle.checked = showMoveHints;
  if (showCapturesToggle) showCapturesToggle.checked = showCaptureHints;
}

themeSelect.addEventListener('change', () => applyTheme(themeSelect.value));
boardStyleSelect.addEventListener('change', () => applyBoardStyle(boardStyleSelect.value));
pieceStyleSelect.addEventListener('change', () => applyPieceStyle(pieceStyleSelect.value));
lineColorInput.addEventListener('input', () => applyLineColor(lineColorInput.value));
lineColorReset.addEventListener('click', () => applyLineColor(null));
sidebarToggle.addEventListener('change', () => applySidebar(sidebarToggle.checked));
if (leftSidebarToggle) {
  leftSidebarToggle.addEventListener('change', () => applyLeftSidebar(leftSidebarToggle.checked));
}
if (mainMenuToggle) {
  mainMenuToggle.addEventListener('change', () => applyMainMenuVisible(mainMenuToggle.checked));
}
pieceSizeRange.addEventListener('input', () => applyPieceSize(pieceSizeRange.value));
boardSizeRange.addEventListener('input', () => applyBoardSize(boardSizeRange.value));

/* ---------------- 设置弹窗 ---------------- */

const settingsOverlay = document.getElementById('settingsOverlay');
const settingsClose = document.getElementById('settingsClose');

function showSettings() {
  if (!settingsOverlay.hidden) {
    settingsOverlay.hidden = true;
    return;
  }
  aboutOverlay.hidden = true;
  syncFontUI();
  syncSettingsUI();
  settingsOverlay.hidden = false;
  const modal = settingsOverlay.querySelector('.modal');
  if (modal) modal.scrollTop = 0;
}

settingsClose.addEventListener('click', () => {
  settingsOverlay.hidden = true;
});

/* ---------------- 重置所有设置 ---------------- */

const resetOverlay = document.getElementById('resetOverlay');
const resetAllBtn = document.getElementById('resetAllBtn');
const resetCancelBtn = document.getElementById('resetCancelBtn');
const resetConfirmBtn = document.getElementById('resetConfirmBtn');

if (resetAllBtn) {
  resetAllBtn.addEventListener('click', () => {
    if (resetOverlay) resetOverlay.hidden = false;
  });
}
if (resetCancelBtn) {
  resetCancelBtn.addEventListener('click', () => {
    if (resetOverlay) resetOverlay.hidden = true;
  });
}
if (resetOverlay) {
  resetOverlay.addEventListener('click', (evt) => {
    if (evt.target === resetOverlay) resetOverlay.hidden = true;
  });
}
if (resetConfirmBtn) {
  resetConfirmBtn.addEventListener('click', () => {
    try {
      localStorage.clear();
    } catch {}
    window.location.reload();
  });
}

// 设置对话框 tabs（目前只有“界面”，后续可加 tab）
const settingsTabs = document.querySelectorAll('.settings-tab');
const settingsPanels = document.querySelectorAll('.settings-tab-panel');

function switchSettingsTab(name) {
  settingsTabs.forEach((tab) => tab.classList.toggle('active', tab.dataset.tab === name));
  settingsPanels.forEach((panel) => {
    panel.hidden = panel.dataset.panel !== name;
  });
}

settingsTabs.forEach((tab) => {
  tab.addEventListener('click', () => switchSettingsTab(tab.dataset.tab));
});

settingsOverlay.addEventListener('click', (evt) => {
  if (evt.target === settingsOverlay) settingsOverlay.hidden = true;
});

/* ---------------- 关于弹窗 ---------------- */

const aboutOverlay = document.getElementById('aboutOverlay');
const aboutVersion = document.getElementById('aboutVersion');
const aboutClose = document.getElementById('aboutClose');

function showAbout() {
  if (!aboutOverlay.hidden) {
    aboutOverlay.hidden = true;
    return;
  }
  settingsOverlay.hidden = true;
  aboutOverlay.hidden = false;
  const app = window.__TAURI__?.app;
  if (app?.getVersion) {
    Promise.resolve(app.getVersion())
      .then((v) => {
        if (v) aboutVersion.textContent = `版本 ${v}`;
      })
      .catch(() => {});
  }
}

aboutClose.addEventListener('click', () => {
  aboutOverlay.hidden = true;
});

aboutOverlay.addEventListener('click', (evt) => {
  if (evt.target === aboutOverlay) aboutOverlay.hidden = true;
});

document.addEventListener('keydown', (evt) => {
  if (evt.key === 'Escape') {
    aboutOverlay.hidden = true;
    settingsOverlay.hidden = true;
    hideContextMenu();
    closeAllFontPickers(null);
    return;
  }
  const mod = evt.ctrlKey || evt.metaKey;
  if (!mod || evt.altKey) return;
  if (evt.key === ',' || evt.code === 'Comma') {
    evt.preventDefault();
    showSettings();
  } else if (evt.key.toLowerCase() === 'n') {
    evt.preventDefault();
    newGame();
  } else if (evt.key.toLowerCase() === 'h') {
    evt.preventDefault();
    requestHint();
  } else if (evt.key.toLowerCase() === 'z') {
    evt.preventDefault();
    if (evt.shiftKey) redo();
    else undo();
  } else if (evt.key.toLowerCase() === 'i') {
    evt.preventDefault();
    MENU_ACTIONS.flip_board();
  } else if (evt.key.toLowerCase() === 'm') {
    evt.preventDefault();
    MENU_ACTIONS.sidebar_toggle();
  } else if (evt.key.toLowerCase() === 't') {
    evt.preventDefault();
    MENU_ACTIONS.left_sidebar_toggle();
  } else if (evt.key.toLowerCase() === 's') {
    evt.preventDefault();
    saveFenToFile();
  } else if (evt.key.toLowerCase() === 'o') {
    evt.preventDefault();
    loadFenFromFile();
  } else if (evt.key.toLowerCase() === 'v') {
    const tag = (evt.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    evt.preventDefault();
    pasteFromClipboard();
  }
});

/* ---------------- 原生菜单事件 ---------------- */

const MENU_ACTIONS = {
  new_game: () => newGame(),
  flip_board: () => {
    state.flipped = !state.flipped;
    syncMenuCheck('flip', state.flipped ? 'flip_board' : '');
    render();
  },
  sidebar_toggle: () => applySidebar(!showSidebar),
  left_sidebar_toggle: () => applyLeftSidebar(!showLeftSidebar),
  main_menu_toggle: () => applyMainMenuVisible(!showMainMenu),
  theme_light: () => applyTheme('light'),
  theme_dark: () => applyTheme('dark'),
  theme_jade: () => applyTheme('jade'),
  theme_navy: () => applyTheme('navy'),
  board_paper: () => applyBoardStyle('paper'),
  board_jade: () => applyBoardStyle('jade'),
  board_ink: () => applyBoardStyle('ink'),
  piece_ivory: () => applyPieceStyle('ivory'),
  piece_jade: () => applyPieceStyle('jade'),
  piece_wood: () => applyPieceStyle('boxwood'),
  piece_porcelain: () => applyPieceStyle('porcelain'),
  piece_flat: () => applyPieceStyle('flat'),
  assist_theme_paper: () => applyAssistTheme('paper'),
  assist_theme_ink: () => applyAssistTheme('ink'),
  assist_theme_jade: () => applyAssistTheme('jade'),
  assist_theme_amber: () => applyAssistTheme('amber'),
  assist_theme_azure: () => applyAssistTheme('azure'),
  assist_theme_vermilion: () => applyAssistTheme('vermilion'),
  assist_moves: () => applyAssistHints(!showMoveHints, showCaptureHints),
  assist_captures: () => applyAssistHints(showMoveHints, !showCaptureHints),
  hint: () => requestHint(),
  undo: () => undo(),
  redo: () => redo(),
  save_fen: () => saveFenToFile(),
  load_fen: () => loadFenFromFile(),
  paste: () => pasteFromClipboard(),
  settings: () => showSettings(),
  about: () => showAbout(),
  sound_toggle: () => {
    applySound(!soundEnabled);
    if (soundEnabled) playSound('newgame');
  },
};

const tauri = window.__TAURI__;

if (tauri?.event?.listen) {
  tauri.event.listen('menu', (evt) => {
    const action = MENU_ACTIONS[evt.payload];
    if (action) action();
  });
}

/* ---------------- 右键菜单 ---------------- */

const contextMenu = document.getElementById('contextMenu');

function hideContextMenu() {
  if (contextMenu) contextMenu.hidden = true;
}

let contextMoveText = null;

window.addEventListener('contextmenu', (evt) => {
  const tag = (evt.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  evt.preventDefault();
  if (!contextMenu) return;

  const moveEl = evt.target.closest ? evt.target.closest('.mv') : null;
  contextMoveText = moveEl ? moveEl.dataset.move || moveEl.textContent.trim() : null;

  const copyBtn = contextMenu.querySelector('button[data-action="copy_move"]');
  const inspectBtn = contextMenu.querySelector('button[data-action="inspect"]');
  if (copyBtn) copyBtn.hidden = !contextMoveText;
  contextMenu.querySelectorAll('button[data-action]:not([data-action="copy_move"])').forEach((b) => {
    b.hidden = !!contextMoveText;
  });
  contextMenu.querySelectorAll('.menu-sep').forEach((sep) => {
    sep.hidden = !!contextMoveText;
  });
  if (inspectBtn) inspectBtn.hidden = !!contextMoveText || !debugMode;

  contextMenu.hidden = false;
  const mw = contextMenu.offsetWidth || 150;
  const mh = contextMenu.offsetHeight || 80;
  const x = Math.min(evt.clientX, window.innerWidth - mw - 6);
  const y = Math.min(evt.clientY, window.innerHeight - mh - 6);
  contextMenu.style.left = Math.max(4, x) + 'px';
  contextMenu.style.top = Math.max(4, y) + 'px';
});

if (contextMenu) {
  contextMenu.addEventListener('click', (evt) => {
    const btn = evt.target.closest('button[data-action]');
    if (!btn) return;
    hideContextMenu();
    const act = btn.dataset.action;
    if (act === 'copy_move') {
      if (contextMoveText) {
        copyText(contextMoveText);
        toast(`已复制：${contextMoveText}`);
      }
    } else if (act === 'inspect') {
      const core = window.__TAURI__?.core;
      if (core?.invoke) core.invoke('open_devtools').catch(() => {});
    } else {
      const fn = MENU_ACTIONS[act];
      if (fn) fn();
    }
  });
}

document.addEventListener('click', () => hideContextMenu());
window.addEventListener('blur', () => hideContextMenu());

/* ---------------- 调试选项 ---------------- */

const DEBUG_KEY = 'chess.debug';
let debugMode = false;
const debugToggle = document.getElementById('debugToggle');
const debugPanel = document.getElementById('debugPanel');

function updateDebugInfo() {
  if (!debugMode || !debugPanel) return;
  const s = state;
  let dx = '0';
  let dy = '0';
  let size = '';
  const svgEl = document.getElementById('board');
  if (svgEl) {
    const paper = svgEl.querySelector('rect') || svgEl;
    const r = paper.getBoundingClientRect();
    dx = ((r.left + r.right) / 2 - window.innerWidth / 2).toFixed(1);
    dy = ((r.top + r.bottom) / 2 - window.innerHeight / 2).toFixed(1);
    size = `${r.width.toFixed(0)}x${r.height.toFixed(0)} margins L${r.left.toFixed(0)} R${(window.innerWidth - r.right).toFixed(0)} T${r.top.toFixed(0)} B${(window.innerHeight - r.bottom).toFixed(0)}`;
  }
  debugPanel.textContent = [
    `theme=${document.documentElement.dataset.theme} board=${boardStyle} piece=${pieceStyle}`,
    `fonts piece=${fontState.piece.value} board=${fontState.board.value} ui=${fontState.ui.value}`,
    `sizes=${pieceFontSize}/${boardFontSize} line=${boardLineColor || 'auto'} sidebar=${showSidebar}`,
    `centerOffset=${dx},${dy} viewport=${window.innerWidth}x${window.innerHeight} board=${size}`,
    `flipped=${s.flipped} turn=${s.turn} moves=${s.moves.length}`,
    `fen=${toFen(s)}`,
  ].join('\n');
}

function applyDebug(on) {
  debugMode = !!on;
  try {
    localStorage.setItem(DEBUG_KEY, debugMode ? '1' : '0');
  } catch {}
  if (debugPanel) debugPanel.hidden = !debugMode;
  if (debugToggle) debugToggle.checked = debugMode;
  const inspectBtn = contextMenu?.querySelector('button[data-action="inspect"]');
  if (inspectBtn) inspectBtn.hidden = !debugMode;
  if (debugMode) updateDebugInfo();
}

if (debugToggle) {
  debugToggle.addEventListener('change', () => applyDebug(debugToggle.checked));
}

(function initDebug() {
  let d = null;
  try {
    d = localStorage.getItem(DEBUG_KEY);
  } catch {}
  applyDebug(d === '1');
})();

window.addEventListener('resize', () => {
  if (debugMode) updateDebugInfo();
});

/* ---------------- 引擎 ---------------- */

const ENGINE_KEY = 'chess.engine';
const CUSTOM_ENGINES_KEY = 'chess.customEngines';
const ENGINE_SLOTS = ['red', 'black', 'hint'];
const ENGINE_SLOT_LABELS = { red: '红方', black: '黑方', hint: '提示' };
const ENGINE_SLOT_CAP = { red: 'Red', black: 'Black', hint: 'Hint' };
const ENGINE_DEPTH_DEFAULT = 10;

const engineSettings = {
  red: null,
  redTime: 800,
  redMode: 'time',
  redDepth: ENGINE_DEPTH_DEFAULT,
  redOn: false,
  black: null,
  blackTime: 800,
  blackMode: 'time',
  blackDepth: ENGINE_DEPTH_DEFAULT,
  blackOn: true,
  hint: null,
  hintTime: 800,
  hintMode: 'time',
  hintDepth: ENGINE_DEPTH_DEFAULT,
  hintOn: true,
  movetime: 800,
};
let localEngines = [];
let customEngines = [];
let localEnginesHint = '';
const engineConnectedPath = { red: '', black: '', hint: '', analysis: '' };
const engineFailedPath = { red: '', black: '', hint: '', analysis: '' };
let engineThinking = false;

const engineEnabledToggles = {
  red: [
    document.getElementById('engineRedEnabled'),
    document.getElementById('dlgEngineRedEnabled'),
  ].filter(Boolean),
  black: [
    document.getElementById('engineBlackEnabled'),
    document.getElementById('dlgEngineBlackEnabled'),
  ].filter(Boolean),
  hint: [
    document.getElementById('engineHintEnabled'),
    document.getElementById('dlgEngineHintEnabled'),
  ].filter(Boolean),
};
const engineTimeSelects = {
  red: [document.getElementById('engineRedTime'), document.getElementById('dlgEngineRedTime')].filter(
    Boolean
  ),
  black: [
    document.getElementById('engineBlackTime'),
    document.getElementById('dlgEngineBlackTime'),
  ].filter(Boolean),
  hint: [document.getElementById('engineHintTime'), document.getElementById('dlgEngineHintTime')].filter(
    Boolean
  ),
};
const engineDepthSelects = {
  red: [
    document.getElementById('engineRedDepth'),
    document.getElementById('dlgEngineRedDepth'),
  ].filter(Boolean),
  black: [
    document.getElementById('engineBlackDepth'),
    document.getElementById('dlgEngineBlackDepth'),
  ].filter(Boolean),
  hint: [
    document.getElementById('engineHintDepth'),
    document.getElementById('dlgEngineHintDepth'),
  ].filter(Boolean),
};
const engineModeSelects = {
  red: [document.getElementById('engineRedMode'), document.getElementById('dlgEngineRedMode')].filter(
    Boolean
  ),
  black: [
    document.getElementById('engineBlackMode'),
    document.getElementById('dlgEngineBlackMode'),
  ].filter(Boolean),
  hint: [document.getElementById('engineHintMode'), document.getElementById('dlgEngineHintMode')].filter(
    Boolean
  ),
};
const engineStatusEls = [
  document.getElementById('engineStatus'),
  document.getElementById('dlgEngineStatus'),
].filter(Boolean);
const engineTestBtns = [
  document.getElementById('engineTestBtn'),
  document.getElementById('dlgEngineTestBtn'),
].filter(Boolean);

const engineOutputEl = document.getElementById('engineOutput');
const btnClearEngineOutput = document.getElementById('btnClearEngineOutput');
const ENGINE_LOG_MAX = 500;
let engineOutputSlot = 'red';
const engineOutputLines = { red: [], black: [], hint: [] };
const engineOutputTabs = document.querySelectorAll('.engine-output-tab');

function renderEngineOutput() {
  if (!engineOutputEl) return;
  const lines = engineOutputLines[engineOutputSlot] || [];
  engineOutputEl.textContent = lines.length ? lines.join('\n') : '暂无输出';
  engineOutputEl.scrollTop = engineOutputEl.scrollHeight;
}

function addEngineOutput(slot, line) {
  const key = engineOutputLines[slot] ? slot : engineOutputSlot;
  const t = String(line ?? '').trim();
  if (!t) return;
  engineOutputLines[key].push(t);
  if (engineOutputLines[key].length > ENGINE_LOG_MAX) {
    engineOutputLines[key] = engineOutputLines[key].slice(-ENGINE_LOG_MAX);
  }
  if (key === engineOutputSlot) renderEngineOutput();
}

function clearEngineOutput() {
  engineOutputLines[engineOutputSlot] = [];
  renderEngineOutput();
}

function switchEngineOutputSlot(slot) {
  if (!engineOutputLines[slot]) return;
  engineOutputSlot = slot;
  engineOutputTabs.forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.engineSlot === slot);
  });
  renderEngineOutput();
}

engineOutputTabs.forEach((tab) => {
  tab.addEventListener('click', () => switchEngineOutputSlot(tab.dataset.engineSlot));
});

if (btnClearEngineOutput) {
  btnClearEngineOutput.addEventListener('click', clearEngineOutput);
}

if (window.__TAURI__?.event?.listen) {
  window.__TAURI__.event.listen('engine_output', (evt) => {
    const p = evt.payload;
    if (p && typeof p === 'object') {
      addEngineOutput(p.slot, p.line);
    } else {
      addEngineOutput(engineOutputSlot, p);
    }
  });
}

function setEngineStatus(text) {
  for (const el of engineStatusEls) el.textContent = text;
}

function allEngines() {
  const list = [...localEngines];
  for (const c of customEngines) {
    if (list.some((e) => e.name === c.name || e.path === c.path)) continue;
    list.push({ name: c.name, rel: '', path: c.path, title: c.name, custom: true });
  }
  return list;
}

function engineDisplayLabel(name) {
  if (!name) return '未选择引擎';
  const e = allEngines().find((x) => x.name === name);
  if (!e) return `${name}（未找到）`;
  return e.title || e.rel || e.name;
}

function enginePathFor(slot) {
  const name = engineSettings[slot];
  if (!name) return '';
  const e = allEngines().find((x) => x.name === name);
  return e ? e.path : '';
}

function engineModeFor(slot) {
  return engineSettings[slot + 'Mode'] === 'depth' ? 'depth' : 'time';
}

function engineDepthFor(slot) {
  const d = Math.round(Number(engineSettings[slot + 'Depth']));
  return Number.isFinite(d) && d > 0 ? Math.min(60, d) : ENGINE_DEPTH_DEFAULT;
}

function engineTimeFor(slot) {
  const t = Math.round(Number(engineSettings[slot + 'Time']));
  return Number.isFinite(t) && t > 0 ? t : 800;
}

function engineModeText(slot) {
  if (engineModeFor(slot) === 'depth') return `深度 ${engineDepthFor(slot)}`;
  return `${engineTimeFor(slot)} ms`;
}

function updateEngineStatusSummary() {
  const parts = [];
  for (const slot of ENGINE_SLOTS) {
    const on = slot === 'hint' ? true : !!engineSettings[slot + 'On'];
    const name = engineSettings[slot];
    if (!on) {
      parts.push(`${ENGINE_SLOT_LABELS[slot]}：未启用`);
      continue;
    }
    if (!name) {
      parts.push(`${ENGINE_SLOT_LABELS[slot]}：未选择引擎`);
      continue;
    }
    const path = enginePathFor(slot);
    let st = '未找到';
    if (path) st = engineConnectedPath[slot] === path ? '已连接' : '未连接';
    parts.push(
      `${ENGINE_SLOT_LABELS[slot]}：${engineDisplayLabel(name)}（${st}，${engineModeText(slot)}）`
    );
  }
  setEngineStatus(parts.join('；'));
}

function saveEngine() {
  try {
    localStorage.setItem(
      ENGINE_KEY,
      JSON.stringify({
        red: engineSettings.red || '',
        redOn: !!engineSettings.redOn,
        redTime: engineSettings.redTime,
        redMode: engineModeFor('red'),
        redDepth: engineDepthFor('red'),
        black: engineSettings.black || '',
        blackOn: !!engineSettings.blackOn,
        blackTime: engineSettings.blackTime,
        blackMode: engineModeFor('black'),
        blackDepth: engineDepthFor('black'),
        hint: engineSettings.hint || '',
        hintOn: true,
        hintTime: engineSettings.hintTime,
        hintMode: engineModeFor('hint'),
        hintDepth: engineDepthFor('hint'),
      })
    );
  } catch {}
}

function loadCustomEngines() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(CUSTOM_ENGINES_KEY) || '[]');
  } catch {}
  customEngines = [];
  if (Array.isArray(saved)) {
    for (const item of saved) {
      if (!item || typeof item.path !== 'string' || !item.path) continue;
      const name =
        typeof item.name === 'string' && item.name
          ? item.name
          : String(item.path).split(/[\\/]/).pop().replace(/\.exe$/i, '');
      if (!customEngines.some((c) => c.path === item.path)) {
        customEngines.push({ name, path: item.path });
      }
    }
  }
}

function saveCustomEngines() {
  try {
    localStorage.setItem(CUSTOM_ENGINES_KEY, JSON.stringify(customEngines));
  } catch {}
}

/* ---- 引擎选择下拉（类似字体选择：分组 + 搜索 + 浏览） ---- */

const enginePickers = [];

function captureEnginePicker(picker) {
  const list = picker.list;
  list.innerHTML = '';
  const q = picker.query.trim().toLowerCase();
  let lastGroup = null;
  let count = 0;
  const opts = [];
  for (const e of localEngines) {
    opts.push({ group: '内置引擎', value: e.name, label: e.title || e.rel || e.name });
  }
  for (const c of customEngines) {
    if (localEngines.some((e) => e.name === c.name || e.path === c.path)) continue;
    opts.push({ group: '用户引擎', value: c.name, label: c.name });
  }
  const cur = engineSettings[picker.slot] || '';
  if (cur && !opts.some((o) => o.value === cur)) {
    opts.push({ group: '其他', value: cur, label: `${cur}（未找到）` });
  }
  for (const opt of opts) {
    if (q && !opt.label.toLowerCase().includes(q) && !opt.value.toLowerCase().includes(q)) continue;
    count++;
    if (opt.group !== lastGroup) {
      lastGroup = opt.group;
      const g = document.createElement('div');
      g.className = 'font-picker-group';
      g.textContent = opt.group;
      list.appendChild(g);
    }
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'font-option' + (opt.value === cur ? ' selected' : '');
    row.textContent = opt.label;
    row.addEventListener('click', () => {
      closeAllEnginePickers();
      selectEngineForSlot(picker.slot, opt.value);
    });
    list.appendChild(row);
  }
  if (!count) {
    const empty = document.createElement('div');
    empty.className = 'font-picker-group';
    empty.textContent = q ? '没有匹配的引擎' : '没有引擎';
    list.appendChild(empty);
  }
}

function renderEnginePicker(picker) {
  picker.btn.textContent = engineDisplayLabel(engineSettings[picker.slot] || '');
  captureEnginePicker(picker);
}

function renderEnginePickers() {
  for (const p of enginePickers) renderEnginePicker(p);
}

function syncEnginePickers() {
  for (const p of enginePickers) {
    p.btn.textContent = engineDisplayLabel(engineSettings[p.slot] || '');
  }
}

function closeAllEnginePickers(except) {
  for (const p of enginePickers) {
    if (p === except) continue;
    p.panel.hidden = true;
  }
}

function setupEnginePickers() {
  for (const slot of ENGINE_SLOTS) {
    const cap = ENGINE_SLOT_CAP[slot];
    const hosts = [
      document.getElementById(`engine${cap}Picker`),
      document.getElementById(`dlgEngine${cap}Picker`),
    ].filter(Boolean);
    for (const host of hosts) {
      host.innerHTML = '';
      host.classList.add('font-picker');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'font-picker-button';
      const panel = document.createElement('div');
      panel.className = 'font-picker-panel';
      panel.hidden = true;
      const search = document.createElement('input');
      search.type = 'search';
      search.className = 'font-picker-search';
      search.placeholder = '搜索引擎…';
      const list = document.createElement('div');
      list.className = 'font-picker-list';
      const browse = document.createElement('button');
      browse.type = 'button';
      browse.className = 'font-option engine-browse-option';
      browse.textContent = '浏览引擎…';
      panel.append(search, list, browse);
      host.append(btn, panel);

      const picker = { slot, host, btn, panel, search, list, browse, query: '' };
      enginePickers.push(picker);

      const toggle = (force) => {
        const show = force === undefined ? panel.hidden : force;
        if (show) {
          closeAllEnginePickers(picker);
          closeAllAnalysisPickers();
          picker.query = '';
          search.value = '';
          renderEnginePicker(picker);
          panel.hidden = false;
          search.focus();
        } else {
          panel.hidden = true;
        }
      };
      btn.addEventListener('click', (evt) => {
        evt.stopPropagation();
        toggle();
      });
      search.addEventListener('input', () => {
        picker.query = search.value;
        captureEnginePicker(picker);
      });
      search.addEventListener('click', (evt) => evt.stopPropagation());
      panel.addEventListener('click', (evt) => evt.stopPropagation());
      browse.addEventListener('click', () => {
        toggle(false);
        browseEngineForSlot(slot);
      });
    }
  }
  document.addEventListener('click', () => {
    closeAllEnginePickers();
    closeAllAnalysisPickers();
  });
}

/* ---- 分析引擎选择（可多选） ---- */

const ANALYSIS_ENGINES_KEY = 'chess.analysisEngines';
let analysisEngineNames = null; // null/空 = 跟随红/黑/提示引擎
const analysisPickers = [];

function loadAnalysisEngineNames() {
  try {
    const raw = localStorage.getItem(ANALYSIS_ENGINES_KEY);
    if (!raw) return null;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      const names = arr.filter((x) => typeof x === 'string' && x);
      return names.length ? names : null;
    }
  } catch {}
  return null;
}

function saveAnalysisEngineNames() {
  try {
    if (Array.isArray(analysisEngineNames) && analysisEngineNames.length) {
      localStorage.setItem(ANALYSIS_ENGINES_KEY, JSON.stringify(analysisEngineNames));
    } else {
      localStorage.removeItem(ANALYSIS_ENGINES_KEY);
    }
  } catch {}
}

function autoAnalysisEngineNames() {
  const seen = new Set();
  const out = [];
  for (const slot of ENGINE_SLOTS) {
    const n = engineSettings[slot];
    if (n && !seen.has(n)) {
      seen.add(n);
      out.push(n);
    }
  }
  return out;
}

function selectedAnalysisEngineNames() {
  if (Array.isArray(analysisEngineNames) && analysisEngineNames.length) {
    const available = new Set(allEngines().map((e) => e.name));
    return analysisEngineNames.filter((n) => available.has(n));
  }
  return autoAnalysisEngineNames();
}

function analysisPickerLabel() {
  if (!Array.isArray(analysisEngineNames) || !analysisEngineNames.length) {
    return '跟随红/黑/提示引擎';
  }
  const names = selectedAnalysisEngineNames();
  if (!names.length) return '未选择分析引擎';
  if (names.length === 1) return engineDisplayLabel(names[0]);
  return `${names.length} 个引擎：${names.map((n) => engineDisplayLabel(n)).join('、')}`;
}

function renderAnalysisPicker(picker) {
  picker.btn.textContent = analysisPickerLabel();
  const list = picker.list;
  list.innerHTML = '';
  const isAuto = !Array.isArray(analysisEngineNames) || !analysisEngineNames.length;
  const selected = new Set(isAuto ? autoAnalysisEngineNames() : analysisEngineNames);
  const addRow = (text, selectedRow, onClick) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'font-option' + (selectedRow ? ' selected' : '');
    row.textContent = text;
    row.addEventListener('click', (evt) => {
      evt.stopPropagation();
      onClick();
    });
    list.appendChild(row);
  };
  addRow((isAuto ? '✓ ' : '　') + '跟随红/黑/提示引擎', isAuto, () => {
    analysisEngineNames = null;
    saveAnalysisEngineNames();
    onAnalysisEnginesChanged();
  });
  const g = document.createElement('div');
  g.className = 'font-picker-group';
  g.textContent = '引擎（可多选）';
  list.appendChild(g);
  const engines = allEngines();
  for (const e of engines) {
    const checked = selected.has(e.name);
    addRow((checked ? '✓ ' : '　') + (e.title || e.rel || e.name), checked, () => {
      let cur =
        Array.isArray(analysisEngineNames) && analysisEngineNames.length
          ? [...analysisEngineNames]
          : autoAnalysisEngineNames();
      if (cur.includes(e.name)) cur = cur.filter((n) => n !== e.name);
      else cur.push(e.name);
      analysisEngineNames = cur.length ? cur : null;
      saveAnalysisEngineNames();
      onAnalysisEnginesChanged();
    });
  }
}

function renderAnalysisPickers() {
  for (const p of analysisPickers) renderAnalysisPicker(p);
}

function closeAllAnalysisPickers(except) {
  for (const p of analysisPickers) {
    if (p === except) continue;
    p.panel.hidden = true;
  }
}

function onAnalysisEnginesChanged() {
  renderAnalysisPickers();
  refreshAnalysisData();
  renderAnalysisLegend();
  renderAnalysisChart();
  if (analysisState.enabled) scheduleAnalysisRefresh();
  if (typeof probeLastKey !== 'undefined') {
    probeLastKey = '';
    if (typeof maybeUpdateProbe === 'function') maybeUpdateProbe();
  }
}

function setupAnalysisPickers() {
  analysisEngineNames = loadAnalysisEngineNames();
  const hosts = [
    document.getElementById('engineAnalysisPicker'),
    document.getElementById('dlgEngineAnalysisPicker'),
  ].filter(Boolean);
  for (const host of hosts) {
    host.innerHTML = '';
    host.classList.add('font-picker');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'font-picker-button';
    const panel = document.createElement('div');
    panel.className = 'font-picker-panel';
    panel.hidden = true;
    const list = document.createElement('div');
    list.className = 'font-picker-list';
    const browse = document.createElement('button');
    browse.type = 'button';
    browse.className = 'font-option engine-browse-option';
    browse.textContent = '浏览引擎…';
    panel.append(list, browse);
    host.append(btn, panel);
    const picker = { host, btn, panel, list, browse };
    analysisPickers.push(picker);
    btn.addEventListener('click', (evt) => {
      evt.stopPropagation();
      const show = panel.hidden;
      closeAllEnginePickers();
      closeAllAnalysisPickers();
      if (show) {
        renderAnalysisPicker(picker);
        panel.hidden = false;
      }
    });
    browse.addEventListener('click', (evt) => {
      evt.stopPropagation();
      browseAnalysisEngine();
    });
    panel.addEventListener('click', (evt) => evt.stopPropagation());
  }
}

function selectEngineForSlot(slot, value) {
  engineSettings[slot] = value;
  engineConnectedPath[slot] = '';
  engineFailedPath[slot] = '';
  saveEngine();
  syncEngineUI();
  const path = enginePathFor(slot);
  if (path && engineSettings[slot + 'On']) {
    connectEngineSlot(slot).then(() => {
      if (slot !== 'hint') maybeEngineMove();
    });
  } else if (slot !== 'hint') {
    maybeEngineMove();
  }
}

function ensureCustomEngineForPath(path) {
  const exist = customEngines.find((c) => c.path === path);
  if (exist) return exist.name;
  const file = String(path).split(/[\\/]/).pop().replace(/\.exe$/i, '');
  let name = file || '自定义引擎';
  let idx = 2;
  while (
    (localEngines.some((e) => e.name === name) ||
      customEngines.some((c) => c.name === name && c.path !== path)) &&
    idx < 100
  ) {
    name = `${file} (${idx++})`;
  }
  customEngines.push({ name, path });
  saveCustomEngines();
  return name;
}

async function pickEngineFile() {
  const core = window.__TAURI__?.core;
  if (!core?.invoke) {
    toast('浏览器加载引擎只在桌面应用里可用');
    return '';
  }
  try {
    return (await core.invoke('browse_engine_file')) || '';
  } catch (err) {
    toast(`选择引擎失败：${err}`);
    return '';
  }
}

async function browseEngineForSlot(slot) {
  const path = await pickEngineFile();
  if (!path) return;
  const name = ensureCustomEngineForPath(path);
  renderEnginePickers();
  selectEngineForSlot(slot, name);
  toast(`已加载引擎：${name}`);
}

async function browseAnalysisEngine() {
  const path = await pickEngineFile();
  if (!path) return;
  const name = ensureCustomEngineForPath(path);
  let cur =
    Array.isArray(analysisEngineNames) && analysisEngineNames.length
      ? [...analysisEngineNames]
      : autoAnalysisEngineNames();
  if (!cur.includes(name)) cur.push(name);
  analysisEngineNames = cur;
  saveAnalysisEngineNames();
  renderEnginePickers();
  renderAnalysisPickers();
  onAnalysisEnginesChanged();
  toast(`已加载引擎：${name}`);
}

function ensureSelectOption(sel, value, label) {
  if (![...sel.options].some((o) => o.value === String(value))) {
    const opt = document.createElement('option');
    opt.value = String(value);
    opt.textContent = label;
    sel.appendChild(opt);
  }
}

function syncEngineUI() {
  for (const slot of ENGINE_SLOTS) {
    for (const chk of engineEnabledToggles[slot]) chk.checked = !!engineSettings[slot + 'On'];
    const mode = engineModeFor(slot);
    for (const sel of engineModeSelects[slot]) sel.value = mode;
    for (const sel of engineTimeSelects[slot]) {
      sel.value = String(engineTimeFor(slot));
      sel.hidden = mode !== 'time';
    }
    for (const sel of engineDepthSelects[slot]) {
      sel.value = String(engineDepthFor(slot));
      sel.hidden = mode !== 'depth';
    }
  }
  syncEnginePickers();
  renderAnalysisPickers();
  updateEngineStatusSummary();
}

async function connectEngineSlot(slot, engineName) {
  const core = window.__TAURI__?.core;
  if (!core?.invoke) return false;
  const path = engineName
    ? (allEngines().find((e) => e.name === engineName) || {}).path || ''
    : enginePathFor(slot);
  if (!path) return false;
  engineFailedPath[slot] = '';
  try {
    const label = await core.invoke('engine_connect', { slot, path });
    engineConnectedPath[slot] = path;
    addEngineOutput(slot, label);
    updateEngineStatusSummary();
    return true;
  } catch (err) {
    engineConnectedPath[slot] = '';
    addEngineOutput(slot, `连接失败：${err}`);
    updateEngineStatusSummary();
    return false;
  }
}

function connectConfiguredEngines() {
  for (const slot of ENGINE_SLOTS) {
    if (!engineSettings[slot + 'On'] || !engineSettings[slot]) continue;
    const path = enginePathFor(slot);
    if (!path) continue;
    if (engineConnectedPath[slot] !== path) {
      connectEngineSlot(slot).then(() => {
        if (slot !== 'hint') maybeEngineMove();
      });
    }
  }
  updateEngineStatusSummary();
}

function reconnectAllEngines() {
  for (const slot of ENGINE_SLOTS) {
    engineConnectedPath[slot] = '';
    engineFailedPath[slot] = '';
  }
  connectConfiguredEngines();
}

async function refreshEngines() {
  const core = window.__TAURI__?.core;
  if (!core?.invoke) return;
  try {
    localEngines = (await core.invoke('list_local_engines')) || [];
    localEnginesHint = (await core.invoke('engines_hint')) || '';
    const available = new Set(allEngines().map((e) => e.name));
    const preferred = (localEngines.find((e) => /pika/i.test(e.name)) || localEngines[0] || {})
      .name;
    for (const slot of ENGINE_SLOTS) {
      if (engineSettings[slot] === null) {
        engineSettings[slot] = preferred || null;
      } else if (engineSettings[slot] && !available.has(engineSettings[slot])) {
        // 之前选中的引擎已不在列表里（比如不再内置的皮卡鱼）：回退到默认内置引擎
        engineSettings[slot] = preferred || null;
      }
    }
    saveEngine();
    renderEnginePickers();
    syncEngineUI();
    if (!localEngines.length && !customEngines.length) {
      setEngineStatus('未找到引擎');
      return;
    }
    connectConfiguredEngines();
  } catch (err) {
    setEngineStatus(`读取引擎列表失败：${err}`);
  }
}

function initEngine() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(ENGINE_KEY) || 'null');
  } catch {}
  if (saved && typeof saved === 'object') {
    const legacyName = typeof saved.engine === 'string' ? saved.engine : '';
    const legacySide = typeof saved.side === 'string' ? saved.side : '';
    const readSlot = (key, defaultOn) => {
      let name = null;
      let on = defaultOn;
      const v = saved[key];
      if (typeof v === 'string') {
        name = v || null;
        on = v !== '';
      } else if (typeof v === 'boolean') {
        on = v;
        name = legacyName || null;
      } else if (legacySide) {
        if (key === 'red') on = legacySide === 'red' || legacySide === 'both';
        else if (key === 'black') on = legacySide === 'black' || legacySide === 'both';
        else on = true;
        name = legacyName || null;
      }
      if (typeof saved[key + 'On'] === 'boolean') on = saved[key + 'On'];
      return { name, on };
    };
    const r = readSlot('red', false);
    const b = readSlot('black', true);
    const h = readSlot('hint', true);
    engineSettings.red = r.name;
    engineSettings.redOn = r.on;
    engineSettings.black = b.name;
    engineSettings.blackOn = b.on;
    engineSettings.hint = h.name;
    engineSettings.hintOn = true;
    for (const slot of ENGINE_SLOTS) {
      const t = Number(saved[slot + 'Time']);
      if (t > 0) engineSettings[slot + 'Time'] = t;
      else if (Number(saved.movetime) > 0) engineSettings[slot + 'Time'] = Number(saved.movetime);
      if (saved[slot + 'Mode'] === 'depth' || saved[slot + 'Mode'] === 'time') {
        engineSettings[slot + 'Mode'] = saved[slot + 'Mode'];
      }
      const d = Number(saved[slot + 'Depth']);
      if (d > 0) engineSettings[slot + 'Depth'] = Math.min(60, Math.round(d));
    }
  }
  for (const slot of ENGINE_SLOTS) {
    const t = engineTimeFor(slot);
    for (const sel of engineTimeSelects[slot]) {
      ensureSelectOption(sel, t, `${t} 毫秒`);
      sel.value = String(t);
    }
    const d = engineDepthFor(slot);
    for (const sel of engineDepthSelects[slot]) {
      ensureSelectOption(sel, d, `深度 ${d}`);
      sel.value = String(d);
    }
  }
  loadCustomEngines();
  syncEngineUI();
  refreshEngines();
}

function iccsToMove(text) {
  const t = String(text || '').trim();
  if (t.length < 4) return null;
  const fc = t.charCodeAt(0) - 97;
  const fr = 9 - Number(t[1]);
  const tc = t.charCodeAt(2) - 97;
  const tr = 9 - Number(t[3]);
  if (![fc, tc].every((c) => Number.isInteger(c) && c >= 0 && c < COLS)) return null;
  if (![fr, tr].every((r) => Number.isInteger(r) && r >= 0 && r < ROWS)) return null;
  return { from: [fc, fr], to: [tc, tr] };
}

async function maybeEngineMove() {
  if (engineThinking) return;
  if (loadingFen) return;
  if (viewPly !== null) return;
  if (typeof state === 'undefined' || !state || state.gameOver) return;
  const slot = state.turn === RED ? 'red' : 'black';
  if (!engineSettings[slot + 'On'] || !engineSettings[slot]) return;
  const path = enginePathFor(slot);
  if (!path) return;
  const core = window.__TAURI__?.core;
  if (!core?.invoke) return;

  if (engineConnectedPath[slot] !== path) {
    if (engineFailedPath[slot] === path) return;
    const ok = await connectEngineSlot(slot);
    if (!ok) {
      engineFailedPath[slot] = path;
      return;
    }
  }

  engineThinking = true;
  const fen = toFen(state);
  const ms = Math.max(100, Math.round(engineTimeFor(slot)));
  const mode = engineModeFor(slot);
  const depth = engineDepthFor(slot);
  setEngineStatus(
    `引擎思考中…（${ENGINE_SLOT_LABELS[slot]}，${mode === 'depth' ? `深度 ${depth}` : `${ms} ms`}）`
  );
  try {
    const best = await core.invoke('engine_bestmove', {
      slot,
      fen,
      movetime: ms,
      mode,
      depth,
    });
    if (toFen(state) !== fen) {
      engineThinking = false;
      updateEngineStatusSummary();
      return;
    }
    const mv = iccsToMove(best);
    if (!mv) {
      engineThinking = false;
      updateEngineStatusSummary();
      toast(`${ENGINE_SLOT_LABELS[slot]}引擎返回无效着法：${best}`);
      return;
    }
    const legal = legalMovesFor(state.board, mv.from[0], mv.from[1]);
    if (!legal.some(([c, r]) => c === mv.to[0] && r === mv.to[1])) {
      engineThinking = false;
      updateEngineStatusSummary();
      toast(`${ENGINE_SLOT_LABELS[slot]}引擎着法不合法：${best}`);
      return;
    }
    engineThinking = false;
    playMove(mv.from, mv.to);
    updateEngineStatusSummary();
  } catch (err) {
    engineThinking = false;
    updateEngineStatusSummary();
    toast(`${ENGINE_SLOT_LABELS[slot]}引擎出错：${err}`);
  }
}

for (const slot of ENGINE_SLOTS) {
  for (const chk of engineEnabledToggles[slot]) {
    chk.addEventListener('change', () => {
      engineSettings[slot + 'On'] = chk.checked;
      saveEngine();
      syncEngineUI();
      if (chk.checked) {
        const path = enginePathFor(slot);
        if (path && engineConnectedPath[slot] !== path) {
          connectEngineSlot(slot).then(() => {
            if (slot !== 'hint') maybeEngineMove();
          });
          return;
        }
      }
      if (slot !== 'hint') maybeEngineMove();
    });
  }
  for (const sel of engineTimeSelects[slot]) {
    sel.addEventListener('change', () => {
      const v = Number(sel.value);
      if (v > 0) engineSettings[slot + 'Time'] = v;
      saveEngine();
      syncEngineUI();
    });
  }
  for (const sel of engineDepthSelects[slot]) {
    sel.addEventListener('change', () => {
      const v = Number(sel.value);
      if (v > 0) engineSettings[slot + 'Depth'] = Math.round(v);
      saveEngine();
      syncEngineUI();
    });
  }
  for (const sel of engineModeSelects[slot]) {
    sel.addEventListener('change', () => {
      engineSettings[slot + 'Mode'] = sel.value === 'depth' ? 'depth' : 'time';
      saveEngine();
      syncEngineUI();
    });
  }
}

for (const btn of engineTestBtns) {
  btn.addEventListener('click', () => reconnectAllEngines());
}

setupEnginePickers();
setupAnalysisPickers();

/* ---------------- 图表高度拖动 ---------------- */

const ANALYSIS_HEIGHT_KEY = 'chess.analysisChartHeightV2';
// 旧键不再使用（默认高度重置为 160）
let analysisChartHeight = 160;

function applyAnalysisChartHeight(h, save) {
  const height = Math.max(80, Math.min(560, Math.round(Number(h) || 160)));
  analysisChartHeight = height;
  document.documentElement.style.setProperty('--analysis-chart-height', height + 'px');
  if (save) {
    try {
      localStorage.setItem(ANALYSIS_HEIGHT_KEY, String(height));
    } catch {}
  }
  if (typeof scheduleFitProbeBoard === 'function') scheduleFitProbeBoard();
}

(function initAnalysisHeight() {
  let saved = null;
  try {
    localStorage.removeItem('chess.analysisChartHeight');
    saved = localStorage.getItem(ANALYSIS_HEIGHT_KEY);
  } catch {}
  if (saved) applyAnalysisChartHeight(saved, false);
})();

const analysisResizer = document.getElementById('analysisResizer');
let analysisHeightDragging = false;
let analysisHeightStartY = 0;
let analysisHeightStartH = 160;

if (analysisResizer) {
  analysisResizer.addEventListener('pointerdown', (evt) => {
    evt.preventDefault();
    analysisHeightDragging = true;
    analysisHeightStartY = evt.clientY;
    analysisHeightStartH = analysisChartHeight;
    try {
      analysisResizer.setPointerCapture(evt.pointerId);
    } catch {}
    document.body.classList.add('resizing-height');
  });
  analysisResizer.addEventListener('pointermove', (evt) => {
    if (!analysisHeightDragging) return;
    applyAnalysisChartHeight(analysisHeightStartH + (evt.clientY - analysisHeightStartY), false);
  });
  const endAnalysisHeightDrag = (evt) => {
    if (!analysisHeightDragging) return;
    analysisHeightDragging = false;
    document.body.classList.remove('resizing-height');
    try {
      analysisResizer.releasePointerCapture(evt.pointerId);
    } catch {}
    applyAnalysisChartHeight(analysisChartHeight, true);
  };
  analysisResizer.addEventListener('pointerup', endAnalysisHeightDrag);
  analysisResizer.addEventListener('pointercancel', endAnalysisHeightDrag);
  analysisResizer.addEventListener('dblclick', () => applyAnalysisChartHeight(160, true));
}

/* ---------------- 引擎分析（实时分数曲线） ---------------- */

const ANALYSIS_COLORS = ['#c0392b', '#2f6f9f', '#c98a2e', '#2f9463', '#8a5cc7'];
const ANALYSIS_MOVETIME_KEY = 'chess.analysisMovetime';
let analysisMovetime = 300;
let analysisMode = 'time';
let analysisDepth = 10;
let probeDepth = 6;
let probeInterval = 1000;

const analysisState = {
  enabled: false,
  running: false,
  cache: new Map(), // `${engineName}|${fen}` -> red 视角分数
  plies: [],
  lines: [], // [{ name, color, slot, values }]
};

const btnAnalyze = document.getElementById('btnAnalyze');
const analysisTimeSelect = document.getElementById('analysisTimeSelect');
const analysisModeSelect = document.getElementById('analysisModeSelect');
const analysisDepthSelect = document.getElementById('analysisDepthSelect');
const probeDepthSelect = document.getElementById('probeDepthSelect');
const probeIntervalSelect = document.getElementById('probeIntervalSelect');
const analysisLegend = document.getElementById('analysisLegend');
const analysisChart = document.getElementById('analysisChart');
const analysisStatus = document.getElementById('analysisStatus');
for (const sel of [analysisDepthSelect, probeDepthSelect]) {
  if (!sel) continue;
  sel.innerHTML = '';
  for (let d = 1; d <= 24; d++) {
    const opt = document.createElement('option');
    opt.value = String(d);
    opt.textContent = String(d);
    sel.appendChild(opt);
  }
}


function analysisEngines() {
  const names = selectedAnalysisEngineNames();
  const engines = allEngines();
  const seen = new Set();
  const out = [];
  for (const name of names) {
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const slot = ENGINE_SLOTS.find((sl) => engineSettings[sl] === name) || 'analysis';
    const idx = engines.findIndex((e) => e.name === name);
    const color = ANALYSIS_COLORS[(idx >= 0 ? idx : out.length) % ANALYSIS_COLORS.length];
    out.push({ name, slot, color });
  }
  return out;
}

const ANALYSIS_MATE_BASE = 10000;

function scoreToRedValue(turn, res) {
  if (!res) return null;
  if (typeof res.mate === 'number' && res.mate !== null) {
    if (res.mate === 0) return turn === RED ? -ANALYSIS_MATE_BASE : ANALYSIS_MATE_BASE;
    const sign = (turn === RED ? 1 : -1) * (res.mate >= 0 ? 1 : -1);
    return sign * (ANALYSIS_MATE_BASE + Math.min(2000, Math.abs(res.mate) * 100));
  }
  if (typeof res.cp === 'number' && res.cp !== null) {
    return (turn === RED ? 1 : -1) * res.cp;
  }
  return null;
}

function renderAnalysisLegend() {
  if (!analysisLegend) return;
  analysisLegend.innerHTML = analysisState.lines
    .map(
      (l) =>
        `<span class="lg-item"><span class="lg-swatch" style="background:${l.color}"></span>${l.name}</span>`
    )
    .join('');
}

function renderAnalysisChart() {
  if (!analysisChart) return;
  const lines = analysisState.lines;
  const n = analysisState.plies.length - 1;
  const W = 600;
  const H = 320;
  const padL = 48;
  const padR = 10;
  const padT = 16;
  const padB = 24;
  analysisChart.setAttribute('viewBox', `0 0 ${W} ${H}`);
  if (!lines.length) {
    analysisChart.innerHTML = '';
    return;
  }
  let maxAbs = 100;
  let mateSeen = false;
  for (const line of lines) {
    for (const v of line.values) {
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      if (Math.abs(v) >= ANALYSIS_MATE_BASE) mateSeen = true;
      maxAbs = Math.max(maxAbs, Math.abs(v));
    }
  }
  if (mateSeen) maxAbs = Math.max(maxAbs, ANALYSIS_MATE_BASE);
  maxAbs = Math.min(ANALYSIS_MATE_BASE + 2000, Math.max(200, maxAbs));
  const topLabel = `+${(maxAbs / 100).toFixed(0)}`;
  const botLabel = `-${(maxAbs / 100).toFixed(0)}`;
  const denom = Math.max(1, n);
  const xOf = (k) => padL + (k / denom) * (W - padL - padR);
  const mid = padT + (H - padT - padB) / 2;
  const half = (H - padT - padB) / 2;
  const yOf = (v) => mid - (Math.max(-maxAbs, Math.min(maxAbs, v)) / maxAbs) * half;
  const midY = yOf(0);
  const parts = [];
  parts.push(
    `<line x1="${padL}" y1="${midY}" x2="${W - padR}" y2="${midY}" stroke="currentColor" stroke-opacity="0.25" stroke-width="1"/>`
  );
  parts.push(
    `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="currentColor" stroke-opacity="0.25" stroke-width="1"/>`
  );
  parts.push(
    `<text x="${padL - 4}" y="${padT + 12}" text-anchor="end" font-size="14" fill="currentColor" opacity="0.75">${topLabel}</text>`
  );
  parts.push(
    `<text x="${padL - 4}" y="${H - padB - 2}" text-anchor="end" font-size="14" fill="currentColor" opacity="0.75">${botLabel}</text>`
  );
  parts.push(
    `<text x="${padL - 4}" y="${midY + 5}" text-anchor="end" font-size="14" fill="currentColor" opacity="0.75">0</text>`
  );

  let currentPly = n;
  if (viewPly !== null && viewPly <= n) currentPly = viewPly;
  const curX = xOf(currentPly);
  parts.push(
    `<line class="analysis-current-line" x1="${curX.toFixed(1)}" y1="${padT}" x2="${curX.toFixed(1)}" y2="${H - padB}" stroke="currentColor" stroke-opacity="0.45" stroke-width="1" stroke-dasharray="4 3"/>`
  );

  for (const line of lines) {
    let d = '';
    let started = false;
    for (let k = 0; k < line.values.length; k++) {
      const v = line.values[k];
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      const x = xOf(k).toFixed(1);
      const y = yOf(v).toFixed(1);
      d += started ? `L${x} ${y}` : `M${x} ${y}`;
      started = true;
    }
    if (d) {
      parts.push(
        `<path d="${d}" fill="none" stroke="${line.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" opacity="0.95"/>`
      );
    }
    if (line.values.length === 1 && typeof line.values[0] === 'number') {
      parts.push(
        `<circle cx="${xOf(0)}" cy="${yOf(line.values[0])}" r="2.5" fill="${line.color}"/>`
      );
    }
  }
  analysisChart.innerHTML = parts.join('');
}

function setAnalysisStatus(text) {
  if (analysisStatus) analysisStatus.textContent = text;
}

function refreshAnalysisData() {
  const engines = analysisEngines();
  const pnodes = pathNodes(currentNode);
  analysisState.plies = pnodes.map((node) => ({
    fen: toFen({ board: node.board, turn: node.turn }),
    turn: node.turn,
    terminal: node.gameOver ? (node.gameOver.winner === RED ? ANALYSIS_MATE_BASE : -ANALYSIS_MATE_BASE) : null,
  }));
  const prev = new Map(analysisState.lines.map((l) => [l.name, l]));
  analysisState.lines = engines.map((e) => {
    const old = prev.get(e.name);
    return {
      name: e.name,
      color: old ? old.color : e.color,
      slot: e.slot,
      values: analysisState.plies.map((p) => {
        const key = `${e.name}|${p.fen}`;
        return analysisState.cache.has(key) ? analysisState.cache.get(key) : null;
      }),
    };
  });
}

let analysisRefreshTimer = null;
function scheduleAnalysisRefresh() {
  if (!analysisState.enabled) return;
  if (analysisRefreshTimer) return;
  analysisRefreshTimer = setTimeout(() => {
    analysisRefreshTimer = null;
    if (!analysisState.enabled) return;
    refreshAnalysisData();
    renderAnalysisLegend();
    renderAnalysisChart();
    startAnalysisWorker();
  }, 30);
}

function updateAnalyzeButton() {
  if (!btnAnalyze) return;
  btnAnalyze.textContent = analysisState.enabled ? '停止分析' : '启用分析';
  btnAnalyze.classList.toggle('active', analysisState.enabled);
  btnAnalyze.setAttribute('aria-pressed', analysisState.enabled ? 'true' : 'false');
}

async function startAnalysisWorker() {
  if (analysisState.running || !analysisState.enabled) return;
  const core = window.__TAURI__?.core;
  if (!core?.invoke) {
    setAnalysisStatus('分析只在桌面应用里可用');
    return;
  }
  if (!analysisEngines().length) {
    setAnalysisStatus('未配置引擎（在引擎设置里选择引擎）');
    return;
  }
  analysisState.running = true;
  try {
    while (analysisState.enabled) {
      refreshAnalysisData();
      renderAnalysisLegend();
      let task = null;
      for (let k = 0; k < analysisState.plies.length && !task; k++) {
        for (const line of analysisState.lines) {
          if (line.values[k] === null || line.values[k] === undefined) {
            task = { line, k };
            break;
          }
        }
      }
      if (!task) {
        setAnalysisStatus(
          `分析完成：${analysisState.lines.length} 个引擎 × ${analysisState.plies.length} 个局面`
        );
        break;
      }
      const { line, k } = task;
      const ply = analysisState.plies[k];
      if (ply.terminal !== null) {
        const val = ply.terminal;
        analysisState.cache.set(`${line.name}|${ply.fen}`, val);
        line.values[k] = val;
        renderAnalysisChart();
        continue;
      }
      const engine = analysisEngines().find((e) => e.name === line.name);
      if (!engine) continue;
      const engineEntry = allEngines().find((e) => e.name === engine.name);
      const path = engineEntry ? engineEntry.path : '';
      if (path && engineConnectedPath[engine.slot] !== path) {
        await connectEngineSlot(engine.slot, engine.name);
      }
      try {
        const res = await core.invoke('engine_eval', {
          slot: engine.slot,
          fen: ply.fen,
          movetime: analysisMovetime,
          mode: analysisMode,
          depth: analysisDepth,
        });
        const val = scoreToRedValue(ply.turn, res);
        analysisState.cache.set(`${line.name}|${ply.fen}`, val);
        line.values[k] = val;
        setAnalysisStatus(
          `分析中… ${line.name} 第 ${k} 步（${k + 1}/${analysisState.plies.length}）`
        );
        renderAnalysisChart();
      } catch (err) {
        setAnalysisStatus(`分析失败（${line.name}）：${err}`);
        analysisState.enabled = false;
        updateAnalyzeButton();
        break;
      }
    }
  } finally {
    analysisState.running = false;
  }
}

if (btnAnalyze) {
  btnAnalyze.addEventListener('click', () => {
    analysisState.enabled = !analysisState.enabled;
    updateAnalyzeButton();
    if (analysisState.enabled) {
      setAnalysisStatus('已启用实时分析');
      scheduleAnalysisRefresh();
    } else {
      setAnalysisStatus('已停止分析');
    }
    maybeUpdateProbe();
  });
}

function syncAnalysisControls() {
  if (analysisModeSelect) analysisModeSelect.value = analysisMode;
  if (analysisTimeSelect) {
    analysisTimeSelect.hidden = analysisMode === 'depth';
    analysisTimeSelect.value = String(analysisMovetime);
  }
  if (analysisDepthSelect) {
    analysisDepthSelect.hidden = analysisMode !== 'depth';
    analysisDepthSelect.value = String(analysisDepth);
  }
  if (probeDepthSelect) probeDepthSelect.value = String(probeDepth);
  if (probeIntervalSelect) {
    if (![...probeIntervalSelect.options].some((o) => Number(o.value) === probeInterval)) {
      const opt = document.createElement('option');
      opt.value = String(probeInterval);
      opt.textContent = `${(probeInterval / 1000).toFixed(1)} 秒`;
      probeIntervalSelect.appendChild(opt);
    }
    probeIntervalSelect.value = String(probeInterval);
  }
}

function refreshAnalysisAfterSettingChange() {
  analysisState.cache.clear();
  if (analysisState.plies.length) {
    refreshAnalysisData();
    renderAnalysisChart();
    if (analysisState.enabled) scheduleAnalysisRefresh();
  }
  if (typeof probeLastKey !== 'undefined') {
    probeLastKey = '';
    if (typeof maybeUpdateProbe === 'function') maybeUpdateProbe();
  }
}

function applyAnalysisMode(mode, save = true) {
  const m = mode === 'depth' ? 'depth' : 'time';
  if (m === analysisMode) {
    syncAnalysisControls();
    return;
  }
  analysisMode = m;
  if (save) {
    try {
      localStorage.setItem('chess.analysisMode', analysisMode);
    } catch {}
  }
  syncAnalysisControls();
  refreshAnalysisAfterSettingChange();
}

function applyAnalysisDepth(v, save = true) {
  const d = Math.max(1, Math.min(60, Math.round(Number(v) || 10)));
  const changed = d !== analysisDepth;
  analysisDepth = d;
  if (save) {
    try {
      localStorage.setItem('chess.analysisDepth', String(d));
    } catch {}
  }
  syncAnalysisControls();
  if (changed) refreshAnalysisAfterSettingChange();
}

function applyProbeDepth(v, save = true) {
  const d = Math.max(1, Math.min(60, Math.round(Number(v) || 6)));
  probeDepth = d;
  if (save) {
    try {
      localStorage.setItem('chess.probeDepth', String(d));
    } catch {}
  }
  syncAnalysisControls();
  if (typeof probeLastKey !== 'undefined') {
    probeLastKey = '';
    if (typeof maybeUpdateProbe === 'function') maybeUpdateProbe();
  }
}

function applyProbeInterval(v, save = true) {
  const ms = Math.max(100, Math.min(10000, Math.round(Number(v) || 1000)));
  probeInterval = ms;
  if (save) {
    try {
      localStorage.setItem('chess.probeInterval', String(ms));
    } catch {}
  }
  syncAnalysisControls();
  if (typeof probeLastKey !== 'undefined') {
    probeLastKey = '';
    if (typeof maybeUpdateProbe === 'function') maybeUpdateProbe();
  }
}

function applyAnalysisMovetime(v, save) {
  const t = Math.max(50, Math.min(30000, Math.round(Number(v) || 300)));
  if (analysisTimeSelect && ![...analysisTimeSelect.options].some((o) => Number(o.value) === t)) {
    const opt = document.createElement('option');
    opt.value = String(t);
    opt.textContent = `${(t / 1000).toFixed(2)} 秒`;
    analysisTimeSelect.appendChild(opt);
  }
  const changed = t !== analysisMovetime;
  analysisMovetime = t;
  if (analysisTimeSelect) analysisTimeSelect.value = String(t);
  if (save) {
    try {
      localStorage.setItem(ANALYSIS_MOVETIME_KEY, String(t));
    } catch {}
  }
  if (changed) {
    // 分析时间变化后清缓存重算（曲线按新时间更新）
    analysisState.cache.clear();
    if (analysisState.plies.length) {
      refreshAnalysisData();
      renderAnalysisChart();
      if (analysisState.enabled) scheduleAnalysisRefresh();
    }
    maybeUpdateProbe();
  }
}

(function initAnalysisMovetime() {
  let saved = null;
  let mode = null;
  let depthSaved = null;
  let probeSaved = null;
  let intervalSaved = null;
  try {
    saved = localStorage.getItem(ANALYSIS_MOVETIME_KEY);
    mode = localStorage.getItem('chess.analysisMode');
    depthSaved = localStorage.getItem('chess.analysisDepth');
    probeSaved = localStorage.getItem('chess.probeDepth');
    intervalSaved = localStorage.getItem('chess.probeInterval');
  } catch {}
  analysisMode = mode === 'depth' ? 'depth' : 'time';
  if (Number(depthSaved) > 0) analysisDepth = Math.max(1, Math.min(60, Math.round(Number(depthSaved))));
  if (Number(probeSaved) > 0) probeDepth = Math.max(1, Math.min(60, Math.round(Number(probeSaved))));
  if (Number(intervalSaved) > 0) probeInterval = Math.max(100, Math.min(10000, Math.round(Number(intervalSaved))));
  applyAnalysisMovetime(saved || 300, false);
  syncAnalysisControls();
})();

if (analysisTimeSelect) {
  analysisTimeSelect.addEventListener('change', () => {
    applyAnalysisMovetime(analysisTimeSelect.value, true);
  });
}
if (analysisModeSelect) {
  analysisModeSelect.addEventListener('change', () => {
    applyAnalysisMode(analysisModeSelect.value, true);
  });
}
if (analysisDepthSelect) {
  analysisDepthSelect.addEventListener('change', () => {
    applyAnalysisDepth(analysisDepthSelect.value, true);
  });
}
if (probeDepthSelect) {
  probeDepthSelect.addEventListener('change', () => {
    applyProbeDepth(probeDepthSelect.value, true);
  });
}
if (probeIntervalSelect) {
  probeIntervalSelect.addEventListener('change', () => {
    applyProbeInterval(probeIntervalSelect.value, true);
  });
}

updateAnalyzeButton();

/* ---------------- 向前探测演示（小棋盘动画） ---------------- */

const probeSvg = document.getElementById('probeBoard');
const probeStatusEl = document.getElementById('probeStatus');
let probeFitTimer = null;

function fitProbeBoard() {
  if (!probeSvg) return;
  const wrap = probeSvg.parentElement;
  const card = wrap ? wrap.closest('.analysis-card') : null;
  if (!wrap || !card) return;
  const wrapRect = wrap.getBoundingClientRect();
  if (wrapRect.width <= 0 || card.clientHeight <= 0) return;
  const style = getComputedStyle(card);
  const padTop = parseFloat(style.paddingTop) || 0;
  const padBottom = parseFloat(style.paddingBottom) || 0;
  const cardRect = card.getBoundingClientRect();
  const contentTop = cardRect.top + padTop;
  const usedAbove = wrapRect.top - contentTop;
  const statusH = probeStatusEl ? probeStatusEl.getBoundingClientRect().height : 0;
  const availH = Math.max(64, card.clientHeight - padTop - padBottom - usedAbove - statusH - 14);
  const ratio = 604 / 668;
  let w = Math.min(wrapRect.width, availH * ratio);
  w = Math.max(48, Math.floor(w));
  let h = Math.floor(w / ratio);
  if (h > availH) {
    h = Math.floor(availH);
    w = Math.floor(h * ratio);
  }
  probeSvg.style.width = w + 'px';
  probeSvg.style.height = h + 'px';
}

function scheduleFitProbeBoard() {
  if (probeFitTimer) return;
  probeFitTimer = setTimeout(() => {
    probeFitTimer = null;
    fitProbeBoard();
  }, 30);
}

const PROBE_DEFAULT_STATUS = '向前探测：启用分析后自动演示引擎向前推演';
let probeRunId = 0;
let probeTimer = null;
let probeLastKey = '';

function setProbeStatus(text) {
  if (probeStatusEl) probeStatusEl.textContent = text;
}

function probeGridMarkup() {
  const bs = BOARD_STYLES[boardStyle];
  const line = boardLineColor || bs.line;
  const frame = boardLineColor || bs.frame;
  const x0 = gx(0);
  const x1 = gx(COLS - 1);
  const y0 = gy(0);
  const y1 = gy(ROWS - 1);
  const p = [];
  p.push(
    `<rect x="0" y="0" width="${BW}" height="${BH}" rx="16" fill="${bs.grad[0]}" stroke="${bs.edge}" stroke-width="1.2"/>`
  );
  const ln = (a, b, c2, d, w = 1.4) =>
    `<line x1="${a}" y1="${b}" x2="${c2}" y2="${d}" stroke="${line}" stroke-width="${w}"/>`;
  for (let r = 0; r < ROWS; r++) p.push(ln(x0, gy(r), x1, gy(r)));
  for (let c = 0; c < COLS; c++) {
    if (c === 0 || c === COLS - 1) {
      p.push(ln(gx(c), y0, gx(c), y1));
    } else {
      p.push(ln(gx(c), y0, gx(c), gy(4)));
      p.push(ln(gx(c), gy(5), gx(c), y1));
    }
  }
  p.push(ln(gx(3), gy(0), gx(5), gy(2)));
  p.push(ln(gx(5), gy(0), gx(3), gy(2)));
  p.push(ln(gx(3), gy(7), gx(5), gy(9)));
  p.push(ln(gx(5), gy(7), gx(3), gy(9)));
  p.push(
    `<rect x="${x0 - 8}" y="${y0 - 8}" width="${x1 - x0 + 16}" height="${y1 - y0 + 16}" fill="none" stroke="${frame}" stroke-width="2" rx="2"/>`
  );
  return p.join('');
}

function probePieceShape(p) {
  const ink = p.side === RED ? '#c0392b' : '#20242b';
  const ch = PIECE_NAMES[p.side][p.type];
  const off = glyphOffset(ch);
  const ps = PIECE_STYLES[pieceStyle];
  return `<circle r="${R}" fill="${ps.face[0]}" stroke="${ps.edge}" stroke-width="1.5"/>
    <circle r="${R - 4}" fill="none" stroke="${ink}" stroke-width="${ps.ring}"/>
    <text class="piece-text" x="${off.x.toFixed(1)}" y="${off.y.toFixed(1)}" text-anchor="middle" fill="${ink}">${ch}</text>`;
}

function probeArrowMarkup(x1, y1, x2, y2, color, label) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const sx = x1 + ux * (R * 0.8);
  const sy = y1 + uy * (R * 0.8);
  const ex = x2 - ux * (R * 0.35);
  const ey = y2 - uy * (R * 0.35);
  const head = 16;
  const bx = ex - ux * head;
  const by = ey - uy * head;
  const px = -uy;
  const py = ux;
  let mark = `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="${color}" stroke-width="5" stroke-linecap="round" opacity="0.85"/>` +
    `<polygon points="${ex.toFixed(1)},${ey.toFixed(1)} ${(bx + px * 9).toFixed(1)},${(by + py * 9).toFixed(1)} ${(bx - px * 9).toFixed(1)},${(by - py * 9).toFixed(1)}" fill="${color}" opacity="0.9"/>`;
  if (label !== undefined && label !== null && label !== '') {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    let nx = -uy;
    let ny = ux;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    const lx = Math.max(34, Math.min(BW - 34, mx + nx * 36));
    const ly = Math.max(28, Math.min(BH - 14, my + ny * 36 + 8));
    mark += `<text id="probeArrowLabel" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-size="26" font-weight="600" fill="${color}" paint-order="stroke" stroke="#ffffff" stroke-opacity="0.72" stroke-width="5">${label}</text>`;
  }
  return mark;
}

function renderProbeBoard(board, mover) {
  if (!probeSvg || !board) return;
  probeSvg.setAttribute('viewBox', `0 0 ${BW} ${BH}`);
  const flipped = typeof state !== 'undefined' && state && state.flipped;
  const mapC = (c) => (flipped ? COLS - 1 - c : c);
  const mapR = (r) => (flipped ? ROWS - 1 - r : r);
  const parts = [probeGridMarkup()];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (mover && r === mover.from[1] && c === mover.from[0]) continue;
      parts.push(
        `<g transform="translate(${gx(mapC(c))} ${gy(mapR(r))})">${probePieceShape(p)}</g>`
      );
    }
  }
  if (mover && mover.arrowFrom && mover.arrowTo) {
    const ap = assistPalette();
    parts.push(
      `<g id="probeArrow">${probeArrowMarkup(mover.arrowFrom[0], mover.arrowFrom[1], mover.arrowTo[0], mover.arrowTo[1], ap.select, mover.arrowLabel)}</g>`
    );
  }
  if (mover) {
    parts.push(
      `<g id="probeMover" transform="translate(${mover.x} ${mover.y})">${probePieceShape(mover.piece)}</g>`
    );
  }
  probeSvg.innerHTML = parts.join('');
  scheduleFitProbeBoard();
}

function cancelProbeDemo() {
  probeRunId++;
  if (probeTimer) {
    clearTimeout(probeTimer);
    probeTimer = null;
  }
}

function formatProbeScore(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '';
  if (v >= ANALYSIS_MATE_BASE) return '红方胜势';
  if (v <= -ANALYSIS_MATE_BASE) return '黑方胜势';
  return `${v > 0 ? '+' : ''}${(v / 100).toFixed(2)}`;
}

function animateProbeMove(board, from, to, runId, arrowStep) {
  return new Promise((resolve) => {
    if (!probeSvg) {
      resolve();
      return;
    }
    const piece = board[from[1]][from[0]];
    const flipped = typeof state !== 'undefined' && state && state.flipped;
    const mc = (c) => (flipped ? COLS - 1 - c : c);
    const mr = (r) => (flipped ? ROWS - 1 - r : r);
    const x0 = gx(mc(from[0]));
    const y0 = gy(mr(from[1]));
    const x1 = gx(mc(to[0]));
    const y1 = gy(mr(to[1]));
    renderProbeBoard(board, {
      piece,
      from,
      x: x0,
      y: y0,
      arrowFrom: [x0, y0],
      arrowTo: [x1, y1],
      arrowLabel: arrowStep,
    });
    const moverEl = document.getElementById('probeMover');
    const dur = 700;
    const start = performance.now();
    let done = false;
    let fallbackTimer = null;
    const finish = () => {
      if (done) return;
      done = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      renderProbeBoard(applyMove(board, from, to), null);
      resolve();
    };
    // 页面被遮挡/后台时 rAF 可能暂停，用定时器兜底保证推演继续
    fallbackTimer = setTimeout(finish, dur + 300);
    function frame(now) {
      if (done) return;
      if (runId !== probeRunId) {
        done = true;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        resolve();
        return;
      }
      const t = Math.min(1, (now - start) / dur);
      const e = t * t * (3 - 2 * t);
      const x = x0 + (x1 - x0) * e;
      const y = y0 + (y1 - y0) * e;
      if (moverEl) {
        moverEl.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      }
      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        finish();
      }
    }
    requestAnimationFrame(frame);
  });
}

function probeGameOverText(over) {
  const winner = over.winner === RED ? '红方' : '黑方';
  return over.reason === '将死' ? `${winner}胜（已将死）` : `${winner}胜（困毙）`;
}

function scheduleProbeLoop(runId, delay = 1500) {
  if (runId !== probeRunId || !analysisState.enabled) return;
  probeTimer = setTimeout(() => {
    probeTimer = null;
    if (analysisState.enabled && runId === probeRunId) runProbeDemo();
  }, delay);
}

async function runProbeDemo() {
  const runId = ++probeRunId;
  const core = window.__TAURI__?.core;
  const startBoard = state.board;
  const startTurn = state.turn;
  renderProbeBoard(startBoard, null);
  const startOver = computeGameOverFor(startBoard, startTurn);
  if (startOver) {
    setProbeStatus(`向前探测：${probeGameOverText(startOver)}`);
    scheduleProbeLoop(runId, 1800);
    return;
  }
  if (!core?.invoke) {
    setProbeStatus('向前探测只在桌面应用里可用');
    return;
  }
  const engines = analysisEngines();
  if (!engines.length) {
    setProbeStatus('向前探测：未配置分析引擎');
    return;
  }
  const engine = engines[0];
  const entry = allEngines().find((e) => e.name === engine.name);
  const path = entry ? entry.path : '';
  if (!path) {
    setProbeStatus('向前探测：引擎文件未找到');
    return;
  }
  if (engineConnectedPath[engine.slot] !== path) {
    const ok = await connectEngineSlot(engine.slot, engine.name);
    if (runId !== probeRunId) return;
    if (!ok) {
      setProbeStatus('向前探测：引擎连接失败');
      return;
    }
  }
  let board = startBoard;
  let turn = startTurn;
  const label = engineDisplayLabel(engine.name);
  const maxSteps = Math.max(1, Math.min(24, Math.round(Number(probeDepth) || 6)));
  setProbeStatus(`向前探测：${label} 正在推演（步数 ${maxSteps}）…`);
  for (let step = 0; step < maxSteps; step++) {
    if (runId !== probeRunId || !analysisState.enabled) return;
    const preOver = computeGameOverFor(board, turn);
    if (preOver) {
      renderProbeBoard(board, null);
      setProbeStatus(`向前探测：${probeGameOverText(preOver)}，准备循环播放…`);
      scheduleProbeLoop(runId, 1600);
      return;
    }
    const fen = toFen({ board, turn });
    let res = null;
    try {
      res = await core.invoke('engine_eval', {
        slot: engine.slot,
        fen,
        movetime: analysisMovetime,
        mode: analysisMode,
        depth: analysisDepth,
      });
    } catch (err) {
      if (runId === probeRunId) setProbeStatus(`向前探测失败：${err}`);
      return;
    }
    if (runId !== probeRunId || !analysisState.enabled) return;
    const mv = iccsToMove(res && res.bestmove);
    if (!mv) {
      const nowOver = computeGameOverFor(board, turn);
      if (nowOver) {
        renderProbeBoard(board, null);
        setProbeStatus(`向前探测：${probeGameOverText(nowOver)}，准备循环播放…`);
        scheduleProbeLoop(runId, 1600);
      } else {
        setProbeStatus('向前探测：引擎没有给出着法');
      }
      return;
    }
    const legal = legalMovesFor(board, mv.from[0], mv.from[1]);
    if (!legal.some(([c, r]) => c === mv.to[0] && r === mv.to[1])) {
      const nowOver = computeGameOverFor(board, turn);
      if (nowOver) {
        renderProbeBoard(board, null);
        setProbeStatus(`向前探测：${probeGameOverText(nowOver)}，准备循环播放…`);
        scheduleProbeLoop(runId, 1600);
      } else {
        setProbeStatus('向前探测：引擎着法不合法');
      }
      return;
    }
    const notation = chineseNotation(board, mv.from, mv.to);
    const redVal = scoreToRedValue(turn, res);
    setProbeStatus(
      `向前探测 第 ${step + 1}/${maxSteps} 步：${notation}（${formatProbeScore(redVal)}）`
    );
    await animateProbeMove(board, mv.from, mv.to, runId, step + 1);
    if (runId !== probeRunId || !analysisState.enabled) return;
    board = applyMove(board, mv.from, mv.to);
    turn = turn === RED ? BLACK : RED;
    if (probeInterval > 0) {
      await new Promise((resolve) => setTimeout(resolve, probeInterval));
      if (runId !== probeRunId || !analysisState.enabled) return;
    }
    const over = computeGameOverFor(board, turn);
    if (over) {
      renderProbeBoard(board, null);
      setProbeStatus(`向前探测：${probeGameOverText(over)}，准备循环播放…`);
      scheduleProbeLoop(runId, 1600);
      return;
    }
  }
  if (runId === probeRunId && analysisState.enabled) {
    setProbeStatus(`向前探测完成（${label}，向前 ${maxSteps} 步），准备循环播放…`);
    scheduleProbeLoop(runId, 1400);
  }
}

function scheduleProbeDemo() {
  cancelProbeDemo();
  setProbeStatus('向前探测：准备中…');
  probeTimer = setTimeout(() => {
    probeTimer = null;
    if (!analysisState.enabled) return;
    runProbeDemo();
  }, 180);
}

const analysisCardForFit = document.querySelector('.analysis-card');
if (window.ResizeObserver && analysisCardForFit) {
  const probeRO = new ResizeObserver(() => {
    if (typeof scheduleFitProbeBoard === 'function') scheduleFitProbeBoard();
  });
  probeRO.observe(analysisCardForFit);
}

function maybeUpdateProbe() {
  if (typeof state === 'undefined' || !state) return;
  const key = `${toFen({ board: state.board, turn: state.turn })}|${state.flipped ? 1 : 0}|${
    analysisState.enabled ? 1 : 0
  }|${analysisMode}|${analysisMovetime}|${analysisDepth}|${probeDepth}|${probeInterval}|${selectedAnalysisEngineNames().join(',')}`;
  if (key === probeLastKey) return;
  probeLastKey = key;
  if (analysisState.enabled) {
    scheduleProbeDemo();
  } else {
    cancelProbeDemo();
    renderProbeBoard(state.board, null);
    setProbeStatus(PROBE_DEFAULT_STATUS);
  }
}

maybeUpdateProbe();

/* ---------------- 音效（Web Audio 合成，无需音频文件） ---------------- */

const SOUND_KEY = 'chess.sound';
let soundEnabled = true;
let audioCtx = null;

function getAudioCtx() {
  if (!soundEnabled) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) {
    try {
      audioCtx = new AC();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(ctx, { freq, freqEnd, dur = 0.08, type = 'sine', gain = 0.15, delay = 0 }) {
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function playNoise(ctx, { dur = 0.04, gain = 0.12, freq = 1200, q = 1, delay = 0 } = {}) {
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(bp).connect(g).connect(ctx.destination);
  src.start(t0);
}

function playSound(kind) {
  if (!soundEnabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  switch (kind) {
    case 'pick':
      // 提子：拿起棋子的轻“嗒”
      playTone(ctx, { freq: 620, freqEnd: 460, dur: 0.045, type: 'sine', gain: 0.26 });
      playNoise(ctx, { dur: 0.018, gain: 0.14, freq: 2200, q: 1 });
      break;
    case 'move':
      // 落子：木质“哒”
      playTone(ctx, { freq: 340, freqEnd: 170, dur: 0.07, type: 'triangle', gain: 0.34 });
      playNoise(ctx, { dur: 0.025, gain: 0.2, freq: 1400, q: 0.9 });
      break;
    case 'capture':
      // 吃子：更脆的单击 + 碎响
      playTone(ctx, { freq: 300, freqEnd: 140, dur: 0.09, type: 'triangle', gain: 0.4 });
      playNoise(ctx, { dur: 0.05, gain: 0.3, freq: 900, q: 0.8 });
      playNoise(ctx, { dur: 0.03, gain: 0.22, freq: 1700, q: 0.8, delay: 0.03 });
      break;
    case 'check':
      // 将军：两声高音提醒
      playTone(ctx, { freq: 880, dur: 0.12, type: 'sine', gain: 0.3 });
      playTone(ctx, { freq: 1175, dur: 0.16, type: 'sine', gain: 0.3, delay: 0.11 });
      break;
    case 'invalid':
      // 非法操作：低闷短音
      playTone(ctx, { freq: 220, freqEnd: 150, dur: 0.12, type: 'square', gain: 0.15 });
      break;
    case 'newgame':
      // 新局：上行两音
      playTone(ctx, { freq: 523, dur: 0.1, type: 'sine', gain: 0.26 });
      playTone(ctx, { freq: 659, dur: 0.12, type: 'sine', gain: 0.26, delay: 0.09 });
      break;
    default:
      break;
  }
}

function applySound(on) {
  soundEnabled = !!on;
  try {
    localStorage.setItem(SOUND_KEY, soundEnabled ? '1' : '0');
  } catch {}
  syncMenuCheck('sound', soundEnabled ? 'sound_toggle' : '');
}

(function initSound() {
  let saved = null;
  try {
    saved = localStorage.getItem(SOUND_KEY);
  } catch {}
  soundEnabled = saved !== '0';
  syncMenuCheck('sound', soundEnabled ? 'sound_toggle' : '');
})();

/* ---------------- 启动 ---------------- */

const tauriAppForVersion = window.__TAURI__?.app;
if (tauriAppForVersion?.getVersion) {
  Promise.resolve(tauriAppForVersion.getVersion())
    .then((v) => {
      if (v) {
        document.title = `中国象棋v${v}`;
        const aboutVer = document.getElementById('aboutVersion');
        if (aboutVer) aboutVer.textContent = `版本 ${v}`;
      }
    })
    .catch(() => {});
}

initAppearance();
initDisplay();
initAssist();
initEngine();
initFonts();
render();

// 棋子字体加载完成后重新测量字形并重绘（保证居中偏移正确）
if (document.fonts?.load) {
  document.fonts
    .load('400 34px ' + pieceFontStack)
    .then(() => {
      glyphOffsetCache.clear();
      render();
    })
    .catch(() => {});
}
