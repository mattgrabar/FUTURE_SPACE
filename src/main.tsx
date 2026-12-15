import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, Play, Menu, X, Infinity as Loop } from 'lucide-react'
import { nav, projects, services, technology, modes, virtualHome } from './data'
import { Stage, Lab, type Demo } from './Scene'
import Order from './Order'
import './styles.css'
import './mobile.css'

function Brand() {
  return (
    <a className="brand" href="#top">
      <img src="./mark.svg" alt="" />
      FUTURE SPACE
    </a>
  )
}
function Modal({
  children,
  close,
  big = false,
}: {
  children: ReactNode
  close: () => void
  big?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      d.close()
      document.body.style.overflow = ''
    }
  }, [])
  return (
    <dialog
      className={big ? 'wide' : ''}
      ref={ref}
      aria-label={big ? 'Демонстрация технологий' : 'Подробности'}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal-body">
        <button className="close" aria-label="Закрыть" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  )
}
function Header({ order }: { order: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <header
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
      }}
    >
      <Brand />
      <nav className={open ? 'open' : ''}>
        {nav.map(([id, text]) => (
          <a key={id} href={'#' + id} onClick={() => setOpen(false)}>
            {text}
          </a>
        ))}
      </nav>
      <button
        className="discuss"
        onClick={() => {
          setOpen(false)
          order()
        }}
      >
        Обсудить проект <ArrowRight />
      </button>
      <button className="menu" aria-label="Меню" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <X /> : <Menu />}
      </button>
    </header>
  )
}
type Actions = { launch: (d: Demo) => void; order: () => void }
function Intro({
  launch,
  order,
  openService,
  paused,
}: Actions & { openService: (i: number) => void; paused: boolean }) {
  const [phase, setPhase] = useState(0),
    [floor, setFloor] = useState(0)
  const story = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = story.current!,
      canvas = el.querySelector('canvas')!,
      pin = el.firstElementChild as HTMLElement
    const update = () => {
      const range = el.offsetHeight - pin.offsetHeight
      const p = range < 1 ? 0 : Math.min(1, Math.max(0, -el.getBoundingClientRect().top / range))
      canvas.dataset.scroll = String(p)
      pin.style.setProperty('--progress', String(p))
      setPhase(p < 0.21 ? 0 : p < 0.6 ? 1 : 2)
    }
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    update()
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])
  const jump = (n: number) => {
    const el = story.current!
    window.scrollTo({
      top: el.offsetTop + (el.offsetHeight - el.firstElementChild!.clientHeight) * [0, 0.43, 0.98][n],
    })
  }
  return (
    <div id="top" className="story" ref={story}>
      <div className={'pin phase' + phase}>
        <div className="hero">
          <Header order={order} />
          <div className="landscape" />
          <div className="dust">
            {Array.from({ length: 22 }, (_, i) => (
              <i
                key={i}
                style={{
                  left: 39 + ((i * 37) % 60) + '%',
                  top: 18 + ((i * 47) % 70) + '%',
                  animationDelay: -i * 0.61 + 's',
                }}
              />
            ))}
          </div>
          <Stage hero paused={paused} floor={floor} setFloor={setFloor} launch={launch} />
          <div className="intro" key={phase}>
            <div className="eyebrow">{['Future space', 'Устройство виллы', 'Внутри виллы'][phase]}</div>
            <h1>
              {phase === 0 ? (
                <>
                  Пространства
                  <br />
                  будущего
                </>
              ) : phase === 1 ? (
                <>
                  Этажи
                  <br />и детали
                </>
              ) : (
                <>
                  Выберите
                  <br />
                  интерьер
                </>
              )}
            </h1>
            {phase === 2 ? (
              <div className="choose">
                {['Гостиная', 'Верхний салон'].map((f, i) => (
                  <button key={i} aria-pressed={i === floor} onClick={() => setFloor(i)}>
                    {f}
                  </button>
                ))}
              </div>
            ) : (
              <p>
                {phase === 0
                  ? 'Интерактивные 3D-экскурсии, цифровые двойники и презентации объектов в новом измерении'
                  : 'Рассмотрите этажи по отдельности. Прокрутите дальше, чтобы заглянуть за стеклянный фасад.'}
              </p>
            )}
            <div className="hero-actions">
              <button
                className="primary"
                onClick={() =>
                  phase === 0 ? order() : launch({ mode: phase === 1 ? 'floors' : 'walk', floor })
                }
              >
                {['Создать 3D-проект', 'Изучить этажи', 'Начать экскурсию'][phase]}
                <ArrowRight />
              </button>
              {phase === 0 ? (
                <button className="play" onClick={() => launch({ mode: 'view' })}>
                  <span>
                    <Play />
                  </span>
                  Смотреть
                  <br />
                  демонстрацию
                </button>
              ) : (
                <button className="back" onClick={() => jump(0)}>
                  В начало
                </button>
              )}
            </div>
          </div>
          <div className="progress">
            <button aria-label="Предыдущий ракурс" onClick={() => jump((phase + 2) % 3)}>
              0{phase + 1}
            </button>
            <button
              className="track"
              aria-label="Следующий ракурс"
              onClick={() => jump((phase + 1) % 3)}
            >
              <i style={{ transform: 'translateX(' + phase * 100 + '%)' }} />
            </button>
            <button aria-label="Перейти к интерьеру" onClick={() => jump(2)}>
              03
            </button>
          </div>
        </div>
        <div className="grid services" aria-label="Услуги">
          {services.map(({ icon: I, title, short }, i) => (
            <button key={title} className="service glass" onClick={() => openService(i)}>
              <I className="symbol" />
              <h3>{title}</h3>
              <p>{short}</p>
              <ArrowRight className="arrow" />
            </button>
          ))}
        </div>
      </div>
      <div id="services" className="service-anchor" />
    </div>
  )
}
function Technologies({ launch }: Pick<Actions, 'launch'>) {
  return (
    <section id="tech" className="reveal">
      <div className="tech-lead inset">
        <div>
          <div className="eyebrow">Технологии Future Space</div>
          <h2>Больше, чем визуализация</h2>
          <p>
            Объединяем 3D, интерактивные технологии и веб-решения, чтобы создавать живые цифровые
            пространства для бизнеса, девелопмента, архитектуры и индустрии.
          </p>
        </div>
        <div className="facts">
          <div>
            <strong>3D+</strong>полный цикл
            <br />
            визуализации
          </div>
          <div>
            <strong>VR / AR</strong>в планах
            <br />
            студии
          </div>
          <div>
            <strong>
              <Loop />
            </strong>
            масштабируемые
            <br />
            решения
          </div>
        </div>
      </div>
      <div className="grid tech-grid">
        {technology.map(({ icon: I, title, text, mode }, i) => (
          <button className="glass tech-card" key={title} onClick={() => launch({ mode })}>
            <img loading="lazy" src={'./images/t' + i + '.webp'} alt="" />
            <div>
              <I className="symbol" />
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          </button>
        ))}
      </div>
      <div className="switches technologies">
        {modes.map(({ id, title, icon: I }) => (
          <button key={id} onClick={() => launch({ mode: id })}>
            <I />
            {title}
          </button>
        ))}
      </div>
    </section>
  )
}
function Portfolio({ launch }: Pick<Actions, 'launch'>) {
  const [filter, set] = useState(-1)
  return (
    <section className="reveal" id="projects">
      <div className="inset">
        <div className="eyebrow">Проекты</div>
        <h2>Демонстрационные экскурсии</h2>
        <p>Шесть вариантов интерьера одной 3D-виллы. На обложках — концепции пространств.</p>
      </div>
      <div className="filters">
        {['Все', ...projects.map((p) => p[0])].map((s, i) => (
          <button key={s} onClick={() => set(i - 1)} aria-pressed={filter === i - 1}>
            {s}
          </button>
        ))}
      </div>
      <div className="projects">
        {projects.map(
          ([type, name, desc], i) =>
            (filter === -1 || filter === i) && (
              <button
                key={name}
                className="glass project"
                onClick={() => launch({ mode: 'walk', project: i })}
              >
                <img loading="lazy" src={'./images/p' + i + '.webp'} alt={type} />
                <div>
                  <h3>{name}</h3>
                  <p>{desc}</p>
                  <span>
                    <Play />
                    Начать экскурсию
                  </span>
                </div>
              </button>
            ),
        )}
        {virtualHome && (filter === -1 || filter === 0) && (
          <a className="glass project" href={virtualHome} target="_blank" rel="noreferrer">
            <img loading="lazy" src="./images/t1.webp" alt="" />
            <div>
              <h3>Virtual Home 3D</h3>
              <p>Интерактивная модель частного дома.</p>
              <span>
                <Play />
                Начать экскурсию
              </span>
            </div>
          </a>
        )}
      </div>
    </section>
  )
}
function App() {
  const [demo, launch] = useState<Demo | null>(null),
    [service, setService] = useState(-1),
    [form, setForm] = useState(false)
  const close = () => {
    launch(null)
    setForm(false)
    setService(-1)
  }
  const order = () => setForm(true),
    item = services[service]
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('in')
            io.unobserve(e.target)
          }
        }),
      { rootMargin: '90px' },
    )
    document.querySelectorAll('.reveal').forEach((e) => io.observe(e))
    const track = (e: PointerEvent) => {
      const el = (e.target as Element).closest<HTMLElement>('.glass')
      if (!el) return
      const r = el.getBoundingClientRect()
      el.style.setProperty('--x', e.clientX - r.left + 'px')
      el.style.setProperty('--y', e.clientY - r.top + 'px')
    }
    document.addEventListener('pointermove', track)
    return () => {
      io.disconnect()
      document.removeEventListener('pointermove', track)
    }
  }, [])
  return (
    <>
      <main>
        <Intro
          launch={launch}
          order={order}
          openService={setService}
          paused={!!demo || form || !!item}
        />
        <Technologies launch={launch} />
        <Portfolio launch={launch} />
        <section id="about" className="reveal inset">
          <div>
            <div className="eyebrow">О студии</div>
            <h2>FUTURE SPACE</h2>
          </div>
          <p>
            Проектируем виртуальные экскурсии и сайты для архитекторов, застройщиков и выставочных
            команд. Начинаем с планов, фото и обмеров. Собираем модель, продумываем маршрут посетителя и
            переносим его в браузер.
          </p>
        </section>
        <section className="reveal glass contact" id="contacts">
          <div>
            <h2>
              Воплотим ваш объект
              <br />в цифровом пространстве
            </h2>
            <p>От идеи до интерактивного 3D-опыта</p>
            <button className="primary" onClick={order}>
              Обсудить проект
              <ArrowRight />
            </button>
          </div>
        </section>
      </main>
      <footer>
        <Brand />
        <a href="#top">В начало</a>
      </footer>
      {form ? (
        <Modal close={close}>
          <Order initial={item?.title} />
        </Modal>
      ) : demo ? (
        <Modal close={close} big>
          <Lab data={demo} />
        </Modal>
      ) : item ? (
        <Modal close={close}>
          <div className="details">
            <item.icon className="symbol" />
            <h2>{item.title}</h2>
            <p>{item.detail}</p>
            <p>{item.start}</p>
            <div className="actions">
              <button className="primary" onClick={order}>
                Обсудить проект
                <ArrowRight />
              </button>
              <button
                onClick={() => {
                  setService(-1)
                  launch({ mode: item.mode })
                }}
              >
                Смотреть демо
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
      <div className="splash">
        <img src="./mark.svg" alt="" />
        FUTURE SPACE
      </div>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
