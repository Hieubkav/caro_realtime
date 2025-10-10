export type PlayerRole = 'X' | 'O'
export type Cell = 0 | 1 | 2 // 0 empty, 1 = X, 2 = O

export const BOARD_SIZE = 30
export const WIN_LENGTH = 5

export interface Players {
  X: string
  O: string
}

export type GameStatus = 'playing' | 'X_won' | 'O_won' | 'draw'

export interface LastMove {
  x: number
  y: number
  role: PlayerRole
}

export interface GameState {
  id: string
  board: Cell[] // length = BOARD_SIZE * BOARD_SIZE
  nextTurn: PlayerRole
  players: Players
  status: GameStatus
  movesCount: number
  lastMove?: LastMove
}

export function newGame(id: string, X: string, O: string): GameState {
  return {
    id,
    board: new Array<Cell>(BOARD_SIZE * BOARD_SIZE).fill(0),
    nextTurn: 'X',
    players: { X, O },
    status: 'playing',
    movesCount: 0,
  }
}

function inBounds(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < BOARD_SIZE && y < BOARD_SIZE
}

export function indexOf(x: number, y: number): number {
  return y * BOARD_SIZE + x
}

export function coordsOf(index: number): { x: number; y: number } {
  const y = Math.floor(index / BOARD_SIZE)
  const x = index % BOARD_SIZE
  return { x, y }
}

// Check win starting from the latest move position
export function checkWin(board: Cell[], x: number, y: number): PlayerRole | null {
  const startCell = board[indexOf(x, y)]
  if (startCell === 0) return null
  const needed = WIN_LENGTH

  const dirs = [
    [1, 0], // horizontal
    [0, 1], // vertical
    [1, 1], // diag down-right
    [1, -1], // diag up-right
  ] as const

  for (const [dx, dy] of dirs) {
    let count = 1

    // forward
    let nx = x + dx
    let ny = y + dy
    while (inBounds(nx, ny) && board[indexOf(nx, ny)] === startCell) {
      count++
      nx += dx
      ny += dy
    }
    // backward
    nx = x - dx
    ny = y - dy
    while (inBounds(nx, ny) && board[indexOf(nx, ny)] === startCell) {
      count++
      nx -= dx
      ny -= dy
    }

    if (count >= needed) {
      return startCell === 1 ? 'X' : 'O'
    }
  }

  return null
}