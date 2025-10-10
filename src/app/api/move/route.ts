import { kv } from '@/lib/kv'
import { BOARD_SIZE, checkWin, indexOf, type GameState } from '@/lib/game'

export const runtime = 'edge'

export async function POST(request: Request) {
  type MoveBody = { gameId: string; playerId: string; x: number; y: number }
  const body: unknown = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return new Response('Invalid JSON', { status: 400 })
  const { gameId, playerId, x, y } = body as MoveBody

  if (!gameId || !playerId || typeof x !== 'number' || typeof y !== 'number') {
    return new Response('Missing fields', { status: 400 })
  }
  if (x < 0 || y < 0 || x >= BOARD_SIZE || y >= BOARD_SIZE) {
    return new Response('Out of bounds', { status: 400 })
  }

  const game = await kv.json.get<GameState>(gameId)
  if (!game) return new Response('Game not found', { status: 404 })
  if (game.status !== 'playing') return new Response('Game finished', { status: 400 })

  let role: 'X' | 'O' | null = null
  if (game.players.X === playerId) role = 'X'
  if (game.players.O === playerId) role = role ? role : 'O'
  if (!role) return new Response('Not a player in this game', { status: 403 })

  if (game.nextTurn !== role) return new Response('Not your turn', { status: 403 })

  const idx = indexOf(x, y)
  if (game.board[idx] !== 0) return new Response('Cell occupied', { status: 400 })

  game.board[idx] = role === 'X' ? 1 : 2
  game.movesCount += 1

  const winner = checkWin(game.board, x, y)
  if (winner) {
    game.status = winner === 'X' ? 'X_won' : 'O_won'
  } else if (game.movesCount >= BOARD_SIZE * BOARD_SIZE) {
    game.status = 'draw'
  } else {
    game.nextTurn = role === 'X' ? 'O' : 'X'
  }

  game.lastMove = { x, y, role }

  await kv.json.set(gameId, '$', game as unknown as Record<string, unknown>)
  await kv.incr(`caro:updates:${gameId}:version`)

  return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json' } })
}