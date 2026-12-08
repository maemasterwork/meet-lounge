import { useCallback, useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { OrderError } from '../repos'

export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif'

/** Runs a dashboard action with a busy flag and a short saved / error message. */
export function useAct() {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const run = useCallback(async <T,>(fn: () => Promise<T>, okText?: string): Promise<T | undefined> => {
    setBusy(true); setMsg(null)
    try {
      const r = await fn()
      setMsg({ ok: true, text: okText ?? t('a2.saved') })
      return r
    } catch (e) {
      const m = e instanceof OrderError && e.code === 'not-allowed' ? 'a2.ownerOnly'
        : e instanceof Error && e.message === 'image-type' ? 'a2.imageType'
        : e instanceof Error && e.message === 'image-too-big' ? 'err.imageTooBig'
        : e instanceof Error && e.message === 'gallery-cleanup' ? 'admin.galleryCleanupFailed'
        : 'a2.saveFailed'
      setMsg({ ok: false, text: t(m) })
      return undefined
    } finally { setBusy(false) }
  }, [t])
  return { busy, msg, run }
}

export function Msg({ msg }: { msg: { ok: boolean; text: string } | null }) {
  return msg ? <p className={msg.ok ? 'muted sm' : 'err'} role="status" style={{ margin: 0 }}>{msg.text}</p> : null
}

export function Switch({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <button type="button" className="sw" aria-pressed={on} aria-label={label} title={label} disabled={disabled} onClick={() => onChange(!on)} />
}

/** WCAG contrast ratio of two #rrggbb colors. */
export function contrast(a: string, b: string): number {
  const lum = (h: string) => {
    const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
  }
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** Whole-number input that saves on blur/Enter. With `nullable`, an empty box means "no limit" (null). */
export function NumInput({ value, min, max, nullable, onSave, disabled, label, placeholder }: { value: number | null; min: number; max: number; nullable?: boolean; onSave: (v: number | null) => void; disabled: boolean; label: string; placeholder?: string }) {
  const show = (v: number | null) => (v === null ? '' : String(v))
  const [v, setV] = useState(show(value))
  useEffect(() => setV(show(value)), [value])
  const commit = () => {
    if (v.trim() === '') { if (nullable) { if (value !== null) onSave(null) } else setV(show(value)); return }
    const x = Math.round(Number(v))
    if (Number.isFinite(x) && x >= min && x <= max) { if (x !== value) onSave(x); setV(String(x)) } else setV(show(value))
  }
  return <input className="num" type="number" inputMode="numeric" min={min} max={max} dir="ltr" value={v} placeholder={placeholder} disabled={disabled} aria-label={label} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}

