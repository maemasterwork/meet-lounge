import { useState } from 'react'
import { useI18n } from '../i18n'
import { ItemArt } from '../art/ItemArt'
import { MILKS, MAX_SYRUP_PUMPS, isDrinkCategory } from '../data/catalog'
import { lineTotal, orderTotals } from '../lib/pricing'
import { earnFor, stockLeft } from '../lib/coins'
import { useRepo } from '../lib/useRepo'
import { repos, OrderError, type AdminItem, type Settings } from '../repos'
import type { CartLine, Syrup } from '../types'

const ERRORS: Record<string, string> = {
  'shop-closed': 'err.shopClosed',
  empty: 'err.generic',
  'item-unavailable': 'err.itemUnavailable',
  'out-of-stock': 'err.outOfStock',
  'table-required': 'err.generic',
  'bad-option': 'err.generic',
  'not-allowed': 'err.notAllowed',
  'not-authenticated': 'err.network',
}

export function InPersonTab({ menu, syrups, settings }: { menu: AdminItem[]; syrups: Syrup[]; settings: Settings }) {
  const { t, n, price, lang } = useI18n()
  const offers = useRepo(() => repos.offers.listActive(), [repos.offers])
  const [lines, setLines] = useState<CartLine[]>([])
  const [mode, setMode] = useState<'pickup' | 'table'>('pickup')
  const [table, setTable] = useState('1')
  const [itemId, setItemId] = useState(menu.find((item) => !item.archived && item.available)?.id ?? '')
  const [size, setSize] = useState('')
  const [milk, setMilk] = useState(0)
  const [syrupId, setSyrupId] = useState('')
  const [syrupPumps, setSyrupPumps] = useState(0)
  const [quantity, setQuantity] = useState(1)
  const [mugQty, setMugQty] = useState(0)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const availableMenu = menu.filter((item) => !item.archived)
  const selectedItem = availableMenu.find((item) => item.id === itemId)
  const activeSyrups = syrups.filter((syrup) => syrup.active)
  const totals = orderTotals(lines, availableMenu, offers.data ?? [], mode, 0, syrups, settings.reusableMugDiscount, settings.milkSurcharges)
  const rewardCoins = earnFor(lines, availableMenu)
  const mugSavings = lines.reduce((sum, line) => sum + lineTotal({ ...line, mugQty: 0 }, availableMenu, offers.data ?? [], syrups, settings.reusableMugDiscount, settings.milkSurcharges) -
    lineTotal(line, availableMenu, offers.data ?? [], syrups, settings.reusableMugDiscount, settings.milkSurcharges), 0)

  const selectItem = (next: AdminItem) => {
    setItemId(next.id)
    setSize(next.sizes[0]?.key ?? '')
    setMilk(0)
    setSyrupId('')
    setSyrupPumps(0)
    setMugQty(0)
  }

  const addItem = () => {
    if (!selectedItem || !selectedItem.available || stockLeft(selectedItem, lines) < quantity || lines.length >= 30) return
    const selectedSize = selectedItem.sizes.find((option) => option.key === size)?.key ?? selectedItem.sizes[0]?.key ?? ''
    setLines((current) => [...current, {
      itemId: selectedItem.id, size: selectedSize, milk: selectedItem.milk ? milk : 0,
      syrupId: selectedItem.syrupOptions && syrupPumps > 0 ? syrupId || null : null,
      syrupPumps: selectedItem.syrupOptions && syrupId ? syrupPumps : 0,
      qty: quantity, mugQty: isDrinkCategory(selectedItem.cat) ? mugQty : 0, free: false,
    }])
    setMugQty(0)
    setError('')
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!lines.length) return
    setBusy(true)
    setError('')
    setSaved('')
    try {
      const order = await repos.orders.placeInPerson({
        lines, mode, table: mode === 'table' ? table : undefined,
        name: name.trim(), phone: phone.trim(), comment: comment.trim(),
      })
      setLines([])
      setName('')
      setPhone('')
      setComment('')
      setSaved(t('admin.inPersonOrderCreated', { n: n(order.n), price: price(order.total) }))
    } catch (e) {
      setError(t(e instanceof OrderError ? ERRORS[e.code] ?? 'err.generic' : 'err.network'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="apane walkin-pane">
      <div className="walkin-layout">
        <section className="panel walkin-menu" aria-label={t('admin.inPersonItem')}>
          <h3>{t('admin.inPersonItem')}</h3>
          <div className="walkin-menu-grid" role="group" aria-label={t('admin.inPersonItem')}>
            {availableMenu.map((item) => {
              const left = stockLeft(item, lines)
              const disabled = !item.available || left < 1
              return (
                <button key={item.id} type="button" className={`walkin-menu-item${itemId === item.id ? ' selected' : ''}`}
                  aria-pressed={itemId === item.id} disabled={disabled} onClick={() => selectItem(item)}>
                  <span className="walkin-menu-art"><ItemArt item={item} uid={`walkin-${item.id}`} /></span>
                  <b>{item.name[lang]}</b>
                  <span className="muted sm">{price(item.price)}</span>
                  {disabled && <span className="pillst">{t('menu.soldOut')}</span>}
                </button>
              )
            })}
          </div>
        </section>
        <form className="panel walkin-form" onSubmit={(event) => void submit(event)}>
        <div>
          <h3>{t('admin.inPersonTitle')}</h3>
          <p className="muted sm">{t('admin.inPersonHint')}</p>
        </div>
        <div className="walkin-fields">
          <label className="field">{t('admin.inPersonType')}
            <select value={mode} onChange={(event) => setMode(event.target.value as 'pickup' | 'table')}>
              <option value="pickup">{t('bag.modePickup')}</option>
              <option value="table">{t('bag.modeTable')}</option>
            </select>
          </label>
          {mode === 'table' && <label className="field">{t('bag.tableLabel')}
            <select value={table} onChange={(event) => setTable(event.target.value)}>
              {Array.from({ length: settings.tableCount }, (_, index) => String(index + 1)).map((tableNo) => (
                <option key={tableNo} value={tableNo}>{n(Number(tableNo))}</option>
              ))}
            </select>
          </label>}
          <label className="field">{t('admin.inPersonName')}
            <input value={name} onChange={(event) => setName(event.target.value)} maxLength={60} />
          </label>
          <label className="field">{t('admin.inPersonPhone')}
            <input type="tel" dir="ltr" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={20} />
          </label>
        </div>

        <div className="walkin-add">
          {selectedItem?.sizes.length ? <label className="field">{t('admin.inPersonSize')}
            <select value={size || selectedItem.sizes[0].key} onChange={(event) => setSize(event.target.value)}>
              {selectedItem.sizes.map((option) => <option key={option.key} value={option.key}>{t(`size.${option.key}`)}</option>)}
            </select>
          </label> : null}
          {selectedItem?.milk && <label className="field">{t('menu.optMilk')}
            <select value={milk} onChange={(event) => setMilk(Number(event.target.value))}>
              {MILKS.map((option, index) => <option key={option.key} value={index}>{t(option.key)}</option>)}
            </select>
          </label>}
          {selectedItem?.syrupOptions && activeSyrups.length > 0 && <>
            <label className="field">{t('menu.optSyrup')}
              <select value={syrupId} onChange={(event) => { setSyrupId(event.target.value); if (!event.target.value) setSyrupPumps(0); else if (!syrupPumps) setSyrupPumps(1) }}>
                <option value="">{t('menu.noSyrup')}</option>
                {activeSyrups.map((syrup) => <option key={syrup.id} value={syrup.id}>{syrup.name[lang]}</option>)}
              </select>
            </label>
            {syrupId && <label className="field">{t('menu.optSyrupPumps')}
              <select value={syrupPumps} onChange={(event) => setSyrupPumps(Number(event.target.value))}>
                {Array.from({ length: MAX_SYRUP_PUMPS }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{n(count)}</option>)}
              </select>
            </label>}
          </>}
          <label className="field">{t('menu.optQty')}
            <input type="number" dir="ltr" min={1} max={20} value={quantity} onChange={(event) => {
              const nextQuantity = Math.max(1, Math.min(20, Number(event.target.value) || 1))
              setQuantity(nextQuantity)
              setMugQty((current) => Math.min(current, nextQuantity))
            }} />
          </label>
          {selectedItem && isDrinkCategory(selectedItem.cat) && <label className="field">{t('bag.mugCountLabel', { name: selectedItem.name[lang] })}
            <select value={mugQty} onChange={(event) => setMugQty(Number(event.target.value))}>
              <option value={0}>{t('bag.noMug')}</option>
              {Array.from({ length: quantity }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{n(count)}</option>)}
            </select>
          </label>}
          <button type="button" className="btn sm" onClick={addItem} disabled={!selectedItem || !selectedItem.available || stockLeft(selectedItem, lines) < quantity || lines.length >= 30}>
            {t('admin.inPersonAdd')}
          </button>
        </div>

        <div className="walkin-cart">
          {lines.length === 0 ? <p className="muted sm">{t('admin.inPersonEmpty')}</p> : lines.map((line, index) => {
            const item = availableMenu.find((candidate) => candidate.id === line.itemId)
            if (!item) return null
            const syrup = line.syrupId ? syrups.find((candidate) => candidate.id === line.syrupId) : undefined
            const details = [
              line.size ? t(`size.${line.size}`) : '',
              item.milk ? t(MILKS[line.milk]?.key ?? MILKS[0].key) : '',
              syrup && line.syrupPumps ? t('menu.syrupSummary', { name: syrup.name[lang], n: n(line.syrupPumps) }) : '',
              line.mugQty ? t('bag.mugCount', { n: n(line.mugQty) }) : '',
            ].filter(Boolean)
            return (
              <div className="walkin-line" key={`${line.itemId}-${index}`}>
                <span className="grow"><b>{item.name[lang]}</b>{details.length > 0 && <small className="muted">{details.join(' · ')}</small>}</span>
                <input type="number" dir="ltr" min={1} max={20} aria-label={`${t('menu.optQty')} — ${item.name[lang]}`} value={line.qty}
                  onChange={(event) => {
                    const qty = Math.max(1, Math.min(20, Number(event.target.value) || 1))
                    setLines((current) => current.map((entry, i) => i === index ? { ...entry, qty, mugQty: Math.min(entry.mugQty ?? 0, qty) } : entry))
                  }} />
                {isDrinkCategory(item.cat) && <label className="walkin-mug">
                  <select aria-label={t('bag.mugCountLabel', { name: item.name[lang] })} value={line.mugQty ?? 0}
                    onChange={(event) => {
                      const mugQty = Number(event.target.value)
                      setLines((current) => current.map((entry, i) => i === index ? { ...entry, mugQty } : entry))
                    }}>
                    <option value={0}>{t('bag.noMug')}</option>
                    {Array.from({ length: line.qty }, (_, mugIndex) => mugIndex + 1).map((count) => <option key={count} value={count}>{n(count)}</option>)}
                  </select>
                </label>}
                <b>{price(orderTotals([line], availableMenu, offers.data ?? [], mode, 0, syrups, settings.reusableMugDiscount, settings.milkSurcharges).total)}</b>
                <button type="button" className="btn ghost sm" aria-label={`${t('common.delete')} — ${item.name[lang]}`} onClick={() => setLines((current) => current.filter((_, i) => i !== index))}>{t('common.delete')}</button>
              </div>
            )
          })}
        </div>
        <label className="field">{t('bag.staffComment')}
          <textarea rows={2} value={comment} onChange={(event) => setComment(event.target.value)} maxLength={500} />
        </label>
        {error && <p className="err" role="alert">{error}</p>}
        {saved && <p className="muted sm" role="status">{saved}</p>}
        <div className="walkin-submit">
          {mugSavings > 0 && <span className="muted sm">{t('bag.mugSaving', { price: price(mugSavings) })}</span>}
          <span className="muted sm">{t('admin.inPersonCoinsEstimate', { n: n(rewardCoins) })}</span>
          <b>{t('bag.total')}: {price(totals.total)}</b>
          {offers.error && <p className="err" role="alert">{t('err.loadFailed')} <button type="button" className="btn ghost sm" onClick={offers.reload}>{t('common.refreshOrders')}</button></p>}
          <button type="submit" className="btn" disabled={busy || lines.length === 0 || offers.loading || offers.error}>
            {busy ? t('loading') : t('admin.inPersonSubmit')}
          </button>
        </div>
        </form>
      </div>
    </div>
  )
}
