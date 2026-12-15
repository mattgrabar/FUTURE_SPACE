import { useState, type FormEvent } from 'react'
import { Paperclip, Check, X, Download } from 'lucide-react'
import { projects, services } from './data'
const endpoint = import.meta.env.VITE_FORM_ENDPOINT
export default function Order({ initial }: { initial?: string }) {
  const [files, update] = useState<File[]>([]),
    [error, report] = useState(''),
    [busy, wait] = useState(false),
    [result, save] = useState('')
  function select(list: FileList | null) {
    if (!list) return
    const next = files.concat(Array.from(list))
    if (next.some((f) => !/\.(jpe?g|png|heic|heif|webp|mov|mp4|webm|pdf|dwg|dxf|ifc)$/i.test(f.name)))
      return report('Выберите фото, видео, PDF, DWG, DXF или IFC.')
    if (next.length > 10 || next.reduce((s, f) => s + f.size, 0) > 100 * 1024 * 1024)
      return report('До 10 файлов общим размером не более 100 МБ.')
    update(next)
    report('')
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    report('')
    const data = new FormData(e.currentTarget)
    if (!String(data.get('Имя')).trim() || !String(data.get('Описание')).trim())
      return report('Укажите имя и опишите проект.')
    const summary =
      Array.from(data.entries())
        .map(([k, v]) => k + ' — ' + v)
        .join('\n') +
      '\nМатериалы — ' +
      (files.map((f) => f.name).join(', ') || 'не выбраны')
    files.forEach((f) => data.append('files', f))
    if (endpoint) {
      wait(true)
      try {
        const response = await fetch(endpoint, { method: 'POST', body: data })
        if (!response.ok) throw Error()
      } catch {
        report('Не удалось отправить заявку. Проверьте соединение и повторите попытку.')
        return
      } finally {
        wait(false)
      }
    }
    save(summary)
  }
  return (
    <div className="order">
      <div className="eyebrow">Future Space</div>
      <h2>{result ? (endpoint ? 'Заявка отправлена' : 'Черновик готов') : 'Обсудить проект'}</h2>
      {!endpoint && (
        <p className="notice">
          Демонстрационный режим. Данные и файлы остаются на вашем устройстве. В черновик войдут только
          названия файлов.
        </p>
      )}
      <form hidden={!!result} onSubmit={submit}>
        <label>
          Имя
          <input name="Имя" autoComplete="name" required maxLength={100} placeholder="Ваше имя" />
        </label>
        <label>
          Email
          <input
            name="Email"
            type="email"
            autoComplete="email"
            required
            maxLength={200}
            placeholder="mail@example.com"
          />
        </label>
        <label>
          Тип объекта
          <select name="Объект" required defaultValue="">
            <option disabled value="">
              Выберите тип
            </option>
            {projects.map(([type]) => (
              <option key={type}>{type}</option>
            ))}
            <option>Другой объект</option>
          </select>
        </label>
        <label>
          Площадь, м²
          <input name="Площадь, м²" type="number" step=".01" min=".01" required placeholder="120" />
        </label>
        <label className="full">
          Тип разработки
          <select name="Разработка" defaultValue={initial || ''} required>
            <option disabled value="">
              Выберите услугу
            </option>
            {services.map((s) => (
              <option key={s.title}>{s.title}</option>
            ))}
            <option>Комплексный проект</option>
          </select>
        </label>
        <label className="full">
          Описание проекта
          <textarea
            name="Описание"
            maxLength={4000}
            rows={3}
            required
            placeholder="Что важно показать посетителям?"
          />
        </label>
        <label className="attach full">
          <Paperclip />
          Фото, видео и чертежи · до 100 МБ
          <input
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.heic,.heif,.webp,.mov,.mp4,.webm,.pdf,.dwg,.dxf,.ifc"
            onChange={(e) => {
              select(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
        {files.map((f, i) => (
          <button
            type="button"
            className="file full"
            aria-label={'Удалить ' + f.name}
            key={i}
            onClick={() => {
              update(files.filter((_, k) => k !== i))
              report('')
            }}
          >
            {f.name} <X />
          </button>
        ))}
        {error && (
          <div className="error full" role="alert">
            {error}
          </div>
        )}
        <button className="primary full" disabled={busy}>
          {busy ? 'Отправка…' : endpoint ? 'Отправить заявку' : 'Подготовить черновик'}
          <Check />
        </button>
      </form>
      {result && (
        <div>
          <pre>{result}</pre>
          {!endpoint && (
            <div className="actions">
              <a
                className="primary"
                download="FUTURE-SPACE.txt"
                href={'data:text/plain;charset=utf-8,' + encodeURIComponent(result)}
              >
                Скачать <Download />
              </a>
              <button onClick={() => save('')}>Изменить</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
