'use client'

import { useState, type FormEvent } from 'react'
import { copy } from '@/content'

type Errors = Partial<Record<'name' | 'date' | 'guests', string>>

/** Сегодняшняя дата по часам гостя, в виде ГГГГ-ММ-ДД. */
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)

/** Форма ничего не отправляет и не сохраняет: проверяет поля и честно говорит об этом. */
export function Booking() {
  const [errors, setErrors] = useState<Errors>({})
  const [done, setDone] = useState(false)
  const { hearth } = copy

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    const date = String(data.get('date'))
    const guests = Number(data.get('guests'))
    const next: Errors = {}
    if (!String(data.get('name')).trim()) next.name = 'Напишите имя'
    if (!date) next.date = 'Выберите дату заезда'
    else if (date < today()) next.date = 'Эта дата уже прошла'
    if (!Number.isInteger(guests) || guests < 1 || guests > 5) next.guests = 'Укажите от 1 до 5 гостей'
    setErrors(next)
    const first = Object.keys(next)[0]
    if (first) (form.elements.namedItem(first) as HTMLInputElement).focus()
    else setDone(true)
  }

  if (done)
    return (
      <p className="done" role="status" tabIndex={-1} ref={(el) => el?.focus({ preventScroll: true })}>
        {hearth.done.replace('Напишите автору.', '')}
        <a href={hearth.author} target="_blank" rel="noreferrer">
          Напишите автору.
        </a>
      </p>
    )

  const field = (name: keyof Errors, label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div className={`field ${name}`}>
      <label htmlFor={`f-${name}`}>{label}</label>
      <input id={`f-${name}`} name={name} aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `e-${name}` : undefined} onChange={() => errors[name] && setErrors({ ...errors, [name]: undefined })} {...props} />
      {errors[name] && (
        <p className="error" id={`e-${name}`} role="alert">
          {errors[name]}
        </p>
      )}
    </div>
  )

  return (
    <form onSubmit={submit} method="dialog" noValidate>
      {field('name', hearth.name, { type: 'text', autoComplete: 'given-name' })}
      {field('date', hearth.date, { type: 'date' })}
      {field('guests', hearth.guests, { type: 'number', min: 1, max: 5, inputMode: 'numeric', defaultValue: 2 })}
      <button type="submit">{copy.book}</button>
    </form>
  )
}
