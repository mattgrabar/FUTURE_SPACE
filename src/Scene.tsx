import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowLeft,
  ArrowRight,
  Plus,
  Minus,
  RotateCcw,
  Expand,
  Moon,
  Sun,
  Palette,
} from 'lucide-react'
import type { Control, Mode, Settings } from './scene/runtime'
import { modes, projects } from './data'

export type Demo = { mode: Mode; project?: number; floor?: number }
type StageProps = {
  hero?: boolean
  paused?: boolean
  project?: number
  floor: number
  launch?: (d: Demo) => void
  mode?: Mode
  setFloor: (f: number) => void
}
export function Stage({
  hero = false,
  paused = false,
  project = 0,
  floor,
  setFloor,
  launch,
  mode = 'view',
}: StageProps) {
  const canvas = useRef<HTMLCanvasElement>(null),
    control = useRef<Control | null>(null)
  const [night, setNight] = useState(false),
    [changed, setChanged] = useState(false)
  const [state, setState] = useState<'wait' | 'ready' | 'fallback'>('wait')
  const [size, setSize] = useState(1)
  const settings = useRef<Settings>({ mode, night, changed, floor, project, hero, paused })
  settings.current = { mode, night, changed, floor, project, hero, paused }
  const toggle = () => setChanged((x) => !x)
  useEffect(() => {
    setNight(mode === 'light')
    setChanged(false)
    setSize(1)
  }, [mode])
  useEffect(() => {
    let closed = false
    const fail = () => {
      if (!closed) setState('fallback')
    }
    const c = canvas.current!
    import('./scene/runtime')
      .then(({ start }) => {
        if (!closed)
          control.current = start(
            c,
            () => settings.current,
            (show) => setState(show ? 'ready' : 'wait'),
            fail,
            toggle,
          )
      })
      .catch((err) => {
        console.error(err)
        fail()
      })
    return () => {
      closed = true
      control.current?.dispose()
      control.current = null
    }
  }, [project])
  const fallback = state === 'fallback',
    walk = mode === 'walk'
  const scale = (v: number) => {
    control.current?.scale(v)
    setSize((x) => Math.max(0.7, Math.min(2, x * v)))
  }
  return (
    <div
      className={
        'stage ' +
        (hero ? 'hero-stage' : 'lab-stage') +
        (night ? ' night' : '') +
        (walk ? ' walk' : '') +
        ' ' +
        state
      }
    >
      <div className="halo">
        <i />
        <i />
      </div>
      <div className="orbit">
        <i />
        <b />
      </div>
      {state !== 'ready' && (
        <img
          className="poster"
          alt="Визуализация парящей виллы"
          src={walk ? './images/p' + project + '.webp' : './images/villa.webp'}
          style={{ transform: 'scale(' + size + ')' }}
        />
      )}
      <canvas ref={canvas} aria-label="Интерактивная 3D-модель виллы" />
      {fallback && !hero && (
        <p className="fallback-note">WebGL 2 недоступен. Показаны иллюстрации объекта.</p>
      )}
      {(!hero || !fallback) && (
        <div className="tools">
          <button aria-label="Уменьшить" title="Уменьшить" onClick={() => scale(0.87)}>
            <Minus />
          </button>
          <button aria-label="Увеличить" title="Увеличить" onClick={() => scale(1.15)}>
            <Plus />
          </button>
          <button
            aria-label="Сбросить вид"
            title="Сбросить вид"
            onClick={() => {
              control.current?.reset()
              setSize(1)
            }}
          >
            <RotateCcw />
          </button>
          {hero && (
            <button
              aria-label="Открыть 3D-демонстрацию"
              title="На весь экран"
              onClick={() =>
                launch?.({
                  mode: Number(canvas.current?.dataset.scroll) > 0.85 ? 'walk' : 'view',
                  floor,
                })
              }
            >
              <Expand />
            </button>
          )}
        </div>
      )}
      {!hero && walk && !fallback && (
        <>
          <div className="floor-switch">
            {['1 этаж', '2 этаж'].map((f, i) => (
              <button key={i} aria-pressed={floor === i} onClick={() => setFloor(i)}>
                {f}
              </button>
            ))}
          </div>
          <div className="pad">
            {(
              [
                ['KeyW', ArrowUp, 'Вперёд'],
                ['KeyA', ArrowLeft, 'Влево'],
                ['KeyS', ArrowDown, 'Назад'],
                ['KeyD', ArrowRight, 'Вправо'],
              ] as const
            ).map(([key, I, label]) => (
              <button
                key={key}
                aria-label={label}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  control.current?.step(key, true)
                }}
                onLostPointerCapture={() => control.current?.step(key, false)}
                onKeyDown={(e) => {
                  if (e.key === ' ') control.current?.step(key, true)
                }}
                onKeyUp={() => control.current?.step(key, false)}
              >
                <I />
              </button>
            ))}
          </div>
        </>
      )}
      {!hero && mode === 'light' && (
        <button className="float-action" onClick={() => setNight(!night)}>
          {night ? <Sun /> : <Moon />}
          {night ? 'Включить день' : 'Включить вечер'}
        </button>
      )}
      {!hero && mode === 'items' && !fallback && (
        <button className="float-action" onClick={toggle}>
          <Palette />
          {changed ? 'Вернуть отделку' : 'Сменить отделку'}
        </button>
      )}
    </div>
  )
}
export function Lab({ data }: { data: Demo }) {
  const [mode, setMode] = useState<Mode>(data.mode),
    [floor, setFloor] = useState(data.floor || 0)
  const current = modes.find((m) => m.id === mode)!
  return (
    <div className="lab">
      <div className="lab-head">
        <div className="eyebrow">Интерактивное демо</div>
        <h2>{projects[data.project || 0][1]}</h2>
      </div>
      <Stage mode={mode} project={data.project} floor={floor} setFloor={setFloor} />
      <p className="hint" aria-live="polite">
        {current.hint}
      </p>
      <div className="switches">
        {modes.map(({ id, title, icon: I }) => (
          <button key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>
            <I />
            {title}
          </button>
        ))}
      </div>
    </div>
  )
}
