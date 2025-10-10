import { kv } from '@/lib/kv'
import { newGame, type GameState } from '@/lib/game'

export const runtime = 'edge'

export async function POST() {
  const playerId = crypto.randomUUID()
  const queueKey = 'caro:queue'

  // Try to find an opponent
  const opponentId = await kv.lpop<string>(queueKey)

  if (!opponentId) {
    // No opponent, enqueue and wait on client side via SSE
    await kv.rpush(queueKey, playerId)
    return new Response(
      JSON.stringify({ status: 'waiting', playerId }),
      { headers: { 'content-type': 'application/json' } }
    )
  }

  // Create a game with opponent (opponent gets X, you get O)
  const gameId = `game:${crypto.randomUUID()}`
  const game: GameState = newGame(gameId, opponentId, playerId)

  // Persist game
  await kv.json.set(gameId, '$', game as unknown as Record<string, unknown>)
  await kv.set(`caro:updates:${gameId}:version`, 0)

  // Notify opponent via their match key so their waiting SSE can resolve
  await kv.json.set(`caro:match:${opponentId}`, '$', {
    gameId,
    role: 'X',
  })

  return new Response(
    JSON.stringify({ status: 'matched', gameId, playerId, role: 'O' }),
    { headers: { 'content-type': 'application/json' } }
  )
}