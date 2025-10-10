"use client"

import { useEffect, useMemo, useRef, useState } from 'react'

type JoinWaiting = { status: 'waiting'; playerId: string }
type JoinMatched = { status: 'matched'; gameId: string; playerId: string; role: 'X' | 'O' }

type GameStatus = 'playing' | 'X_won' | 'O_won' | 'draw'

type GameState = {
  id: string
  board: number[]
  nextTurn: 'X' | 'O'
  players: { X: string; O: string }
  status: GameStatus
  movesCount: number
  lastMove?: { x: number; y: number; role: 'X' | 'O' }
}

const SIZE = 30
const CELL_MIN = 18 // px
const CELL_MAX = 34 // px
const CELL_VW = 2.4 // vw for responsiveness

export default function Home() {
  const [phase, setPhase] = useState<'joining' | 'waiting' | 'playing'>('joining')
  const [playerId, setPlayerId] = useState<string>('')
  const [role, setRole] = useState<'X' | 'O' | ''>('')
  const [gameId, setGameId] = useState<string>('')
  const [state, setState] = useState<GameState | null>(null)
  const esRef = useRef<EventSource | null>(null)

  const grid = useMemo(() => {
    if (!state) return Array.from({ length: SIZE * SIZE }, () => 0)
    return state.board
  }, [state])

  useEffect(() => {
    const join = async () => {
      const res = await fetch('/api/join', { method: 'POST' })
      const data = (await res.json()) as JoinWaiting | JoinMatched
      if (data.status === 'matched') {
        setPlayerId(data.playerId)
        setRole(data.role)
        setGameId(data.gameId)
        setPhase('playing')
        startGameStream(data.gameId)
      } else {
        setPlayerId(data.playerId)
        setPhase('waiting')
        startMatchStream(data.playerId)
      }
    }
    join()

    return () => {
      esRef.current?.close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function startMatchStream(pid: string) {
    const es = new EventSource(`/api/stream?waitFor=match&playerId=${pid}`)
    esRef.current = es
    es.addEventListener('matched', (ev) => {
      const payload = JSON.parse((ev as MessageEvent).data) as { gameId: string; role: 'X' | 'O' }
      setRole(payload.role)
      setGameId(payload.gameId)
      setPhase('playing')
      es.close()
      startGameStream(payload.gameId)
    })
  }

  function startGameStream(gid: string) {
    const es = new EventSource(`/api/stream?gameId=${gid}`)
    esRef.current = es
    es.addEventListener('state', (ev) => {
      const s = JSON.parse((ev as MessageEvent).data) as GameState
      setState(s)
    })
  }

  const statusText = useMemo(() => {
    if (!state) return 'Đang tải...'
    if (state.status === 'playing') {
      const turn = state.nextTurn === 'X' ? 'X' : 'O'
      return `Lượt: ${turn}`
    }
    if (state.status === 'X_won') return 'X thắng!'
    if (state.status === 'O_won') return 'O thắng!'
    return 'Hòa!'
  }, [state])

  async function onCellClick(i: number) {
    if (!state || state.status !== 'playing' || !role) return
    const x = i % SIZE
    const y = Math.floor(i / SIZE)
    if (state.board[i] !== 0) return
    if (state.nextTurn !== role) return
    // Optimistic UI update
    setState(prev => {
      if (!prev) return prev
      const nb = prev.board.slice()
      nb[i] = role === 'X' ? 1 : 2
      return {
        ...prev,
        board: nb,
        lastMove: { x, y, role },
        nextTurn: role === 'X' ? 'O' : 'X',
        movesCount: prev.movesCount + 1,
      }
    })

    await fetch('/api/move', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ gameId, playerId, x, y }),
    })
  }

  // CSS size formula to fill screen while keeping 30x30 square grid
  const CELL_SIZE = `calc(98vmin / ${SIZE})`
  const gridBg = `repeating-linear-gradient(0deg,
    rgba(148,163,184,0.35) 0px,
    rgba(148,163,184,0.35) 1px,
    transparent 1px,
    transparent calc(var(--cell))
  ),
  repeating-linear-gradient(90deg,
    rgba(148,163,184,0.35) 0px,
    rgba(148,163,184,0.35) 1px,
    transparent 1px,
    transparent calc(var(--cell))
  ),
  repeating-linear-gradient(0deg,
    rgba(100,116,139,0.55) 0px,
    rgba(100,116,139,0.55) 2px,
    transparent 2px,
    transparent calc(var(--cell) * 5)
  ),
  repeating-linear-gradient(90deg,
    rgba(100,116,139,0.55) 0px,
    rgba(100,116,139,0.55) 2px,
    transparent 2px,
    transparent calc(var(--cell) * 5)
  )`

  return (
    <main className="h-svh w-screen p-0 flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-900">
      <h1 className="text-lg font-semibold opacity-70 absolute top-2">Cờ Caro Online (30x30)</h1>
      {phase !== 'playing' && (
        <p className="text-sm opacity-80">
          {phase === 'joining' && 'Đang vào phòng...'}
          {phase === 'waiting' && 'Đang chờ người chơi khác vào...'}
        </p>
      )}

      {state && (
        <div className="flex items-center gap-2 absolute top-10">
          <div className="px-2 py-0.5 rounded-full text-xs font-medium shadow-sm border bg-white/80 dark:bg-slate-800/60">
            Bạn là: <span className={role === 'X' ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'}>{role || '?'}</span>
          </div>
          <div className="px-2 py-0.5 rounded-full text-xs font-medium shadow-sm border bg-white/80 dark:bg-slate-800/60">
            {statusText}
          </div>
        </div>
      )}

      <div className="w-screen h-svh flex items-center justify-center">
        <div className="overflow-hidden rounded-none shadow-none border-0 bg-transparent p-0">
          <div
            className="grid"
            style={{
              ['--cell' as any]: CELL_SIZE,
              gridTemplateColumns: `repeat(${SIZE}, var(--cell))`,
              width: `calc(var(--cell) * ${SIZE})`,
              height: `calc(var(--cell) * ${SIZE})`,
              backgroundImage: gridBg,
              backgroundClip: 'padding-box',
              backgroundOrigin: 'padding-box',
            }}
          >
            {grid.map((cell, i) => {
              const x = i % SIZE
              const y = Math.floor(i / SIZE)
              const isLast = state?.lastMove && state.lastMove.x === x && state.lastMove.y === y
              return (
                <button
                  key={i}
                  onClick={() => onCellClick(i)}
                  className={[
                    'flex items-center justify-center select-none',
                    isLast ? 'ring-2 ring-yellow-400' : '',
                  ].join(' ')}
                  style={{
                    width: 'var(--cell)',
                    height: 'var(--cell)',
                  }}
                  disabled={!state || state.status !== 'playing'}
                  title={`${y},${x}`}
                >
                  <span
                    className={[
                      'font-extrabold select-none leading-none',
                      cell === 1 ? 'text-red-600 drop-shadow-[0_1px_0_rgba(0,0,0,.1)]' : cell === 2 ? 'text-blue-600 drop-shadow-[0_1px_0_rgba(0,0,0,.1)]' : 'text-transparent',
                    ].join(' ')}
                    style={{ fontSize: 'calc(var(--cell) * 0.7)' }}
                  >
                    {cell === 1 ? 'X' : cell === 2 ? 'O' : ''}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </main>
  )
}
