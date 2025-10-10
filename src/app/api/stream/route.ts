import { kv } from '@/lib/kv'
import { type GameState } from '@/lib/game'

export const runtime = 'edge'

function sseHeaders() {
  return new Headers({
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
  })
}

function sendEvent(controller: ReadableStreamDefaultController, event: string, data: any) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
  controller.enqueue(new TextEncoder().encode(payload))
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const waitFor = searchParams.get('waitFor')
  const playerId = searchParams.get('playerId')
  const gameId = searchParams.get('gameId')

  // Waiting stream for matchmaking result
  if (waitFor === 'match' && playerId) {
    const stream = new ReadableStream({
      async start(controller) {
        // Heartbeat to keep connection alive
        const heartbeat = setInterval(() => {
          controller.enqueue(new TextEncoder().encode(`: heartbeat\n\n`))
        }, 15000)

        try {
          for (;;) {
            const match = await kv.json.get<{ gameId: string; role: 'X' | 'O' }>(`caro:match:${playerId}`)
            if (match) {
              sendEvent(controller, 'matched', match)
              break
            }
            // small delay (reduced for lower latency)
            await new Promise((r) => setTimeout(r, 250))
          }
        } catch (e) {
          // ignore
        } finally {
          clearInterval(heartbeat)
          controller.close()
        }
      },
      cancel() {},
    })

    return new Response(stream, { headers: sseHeaders() })
  }

  // Game stream: emit initial state and subsequent updates based on version key
  if (gameId) {
    const versionKey = `caro:updates:${gameId}:version`
    const stream = new ReadableStream({
      async start(controller) {
        const heartbeat = setInterval(() => {
          controller.enqueue(new TextEncoder().encode(`: ping\n\n`))
        }, 15000)

        try {
          const state = await kv.json.get<GameState>(gameId)
          if (state) {
            sendEvent(controller, 'state', state)
          }

          let last = (await kv.get<number>(versionKey)) ?? 0

          for (;;) {
            const cur = (await kv.get<number>(versionKey)) ?? 0
            if (cur !== last) {
              last = cur
              const s = await kv.json.get<GameState>(gameId)
              if (s) sendEvent(controller, 'state', s)
            }
            await new Promise((r) => setTimeout(r, 250))
          }
        } catch (e) {
          // ignore
        } finally {
          clearInterval(heartbeat)
          controller.close()
        }
      },
      cancel() {},
    })

    return new Response(stream, { headers: sseHeaders() })
  }

  return new Response('Bad Request', { status: 400 })
}