import { useEffect, useRef, useState } from 'react'
import { CancelOrder } from '../components/CancelOrder'
import { useI18n } from '../i18n'
import { useShop } from '../data/context'
import { go } from '../lib/route'
import { useUi, type MeTab } from '../store/ui'
import { useCart } from '../store/cart'
import { repos } from '../repos'
import { Frame, LoadState } from '../components/Frame'
import { Icon } from '../components/icons'
import { ItemArt } from '../art/ItemArt'
import { canTakeReward, coinsToNext, isAvailable, nextRewardCost, rewardCostOf, stockLeft } from '../lib/coins'
import { sizeKeyOf } from '../lib/pricing'
import { useAuth } from '../lib/auth'
import { Placed } from './Placed'
import type { Order } from '../types'

const STEPS: Record<Order['mode'], Order['status'][]> = {
  pickup: ['new', 'prep', 'ready', 'done'], table: ['new', 'prep', 'ready', 'done'], delivery: ['new', 'prep', 'ready', 'out', 'done'],
}

function Ring({ c, total, size = 210, sw = 15 }: { c: number; total: number; size?: number; sw?: number }) {
  const r = (size - sw) / 2, L = 2 * Math.PI * r, f = Math.max(0, Math.min(1, c / total))
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} style={{ maxWidth: '100%', height: 'auto' }} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ml-line)" strokeWidth={sw} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ml-gold)" strokeWidth={sw} strokeLinecap="round" strokeDasharray={`${(L * f).toFixed(1)} ${L.toFixed(1)}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  )
}

export function MePage() {
  const { t, n, price, lang } = useI18n()
  const { data, error, loading, reload } = useShop()
  const tab = useUi((s) => s.meTab)
  const setTab = useUi((s) => s.setMeTab)
  const favs = useUi((s) => s.favorites)
  const select = useUi((s) => s.select)
  const setAuthOpen = useUi((s) => s.setAuthOpen)
  const toast = useUi((s) => s.toast)
  const cart = useCart()
  const auth = useAuth()
  const [confirmingDelivery, setConfirmingDelivery] = useState<number | null>(null)
  const [placedN, setPlacedN] = useState<number | null>(null)
  const placedDialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (tab !== 'orders') setPlacedN(null)
  }, [tab])
  useEffect(() => {
    if (placedN !== null && data && !data.mine.some((o) => o.n === placedN)) setPlacedN(null)
  }, [data, placedN])
  useEffect(() => {
    const dialog = placedDialog.current
    if (!dialog) return
    if (placedN !== null && data?.mine.some((o) => o.n === placedN)) {
      if (!dialog.open) dialog.showModal()
    } else if (dialog.open) dialog.close()
  }, [data, placedN])
  const frame = (c: React.ReactNode) => <Frame title={t('me.title')} caps={t('me.sub')}>{c}</Frame>
  const accountPanel = auth.configured && (
    <section className="profile-panel" aria-label={t('me.customerProfile')}>
      <div className="profile-avatar"><Icon name="user" size={24} /></div>
      <div className="profile-summary">
        <div className="profile-heading">
          <div className="profile-name">
            <span className="profile-kicker">{t('me.customerProfile')}</span>
            <h2>{auth.email ? auth.profile?.fullName.trim() || auth.email : t('me.guestAccount')}</h2>
          </div>
          <span className={`profile-status${auth.email ? ' is-member' : ''}`}>
            {t(auth.email ? 'me.member' : 'me.guest')}
          </span>
        </div>
        {auth.email ? (
          <dl className="profile-details">
            <div><dt>{t('auth.email')}</dt><dd dir="ltr">{auth.email}</dd></div>
            {auth.profile?.phone && <div><dt>{t('auth.phone')}</dt><dd dir="ltr">{auth.profile.phone}</dd></div>}
            {auth.profile?.seat && <div><dt>{t('auth.seat')}</dt><dd>{auth.profile.seat}</dd></div>}
          </dl>
        ) : <p className="profile-hint">{t('me.guestHint')}</p>}
      </div>
      <div className="profile-actions">
        <button type="button" className="btn ghost sm profile-action" onClick={() => setAuthOpen(true)}>
          <Icon name="user" size={16} />{t(auth.email ? 'me.editProfile' : 'auth.customerSignIn')}
        </button>
        {auth.email && <button type="button" className="btn ghost sm profile-action" onClick={() => void auth.signOut()}>
          {t('auth.signOut')}
        </button>}
      </div>
    </section>
  )
  if (!data) return frame(<div className="body">{accountPanel}<LoadState error={error} onRetry={reload} /></div>)

  const tabs: [MeTab, string][] = [['orders', 'me.tabOrders'], ['coins', 'me.tabCoins'], ['favs', 'me.tabFavs']]
  let content: React.ReactNode
  const placed = placedN === null ? undefined : data.mine.find((o) => o.n === placedN)
  const placedLines = placed?.items.map((i) => {
    const syrup = i.syrupId ? data.syrups.find((s) => s.id === i.syrupId) : undefined
    return {
      name: t(`item.${i.itemId}.name`),
      size: syrup && i.syrupPumps ? t('menu.syrupSummary', { name: syrup.name[lang], n: n(i.syrupPumps) }) : '',
      qty: i.qty,
      free: i.free,
      mugQty: i.mugQty,
    }
  }) ?? []
  if (tab === 'orders') {
    content = (
      <div className="list">
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost sm" disabled={loading} onClick={reload}>
            <Icon name="refresh" size={16} />{t('common.refreshOrders')}
          </button>
        </div>
        {error && <p className="muted sm" role="alert">{t('err.loadFailed')}</p>}
        {data.mine.length === 0 ? <p className="muted">{t('me.ordersEmpty')}</p> : data.mine.map((o) => {
          const st = STEPS[o.mode], ci = st.indexOf(o.status)
          return (
            <div className="row" style={{ display: 'block' }} key={o.n}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b>{t('me.orderN', { n: n(o.n) })}</b><span className={`pillst${o.status === 'done' ? ' good' : ''}`}>{o.status === 'new' && !o.paid ? t('dep.awaiting') : t(`status.${o.status}`)}</span></div>
              <div className="muted sm">{t(`bag.mode${o.mode[0].toUpperCase()}${o.mode.slice(1)}`)}{o.table ? ` ${n(+o.table)}` : ''}{o.address ? ` · ${o.address}` : ''} · {price(o.total)}</div>
              {o.comment && <div className="muted sm"><b>{t('bag.staffComment')}:</b> {o.comment}</div>}
              <div className="order-items sm">{o.items.map((i, index) => {
                const syrup = i.syrupId ? data.syrups.find((s) => s.id === i.syrupId) : undefined
                return (
                  <div className="order-item" key={`${i.itemId}-${index}`}>
                    {n(i.qty)}× {t(`item.${i.itemId}.name`)}{syrup && i.syrupPumps ? ` (${t('menu.syrupSummary', { name: syrup.name[lang], n: n(i.syrupPumps) })})` : ''}{i.mugQty ? ` (${t('bag.mugCount', { n: n(i.mugQty) })})` : ''}{i.free ? ` (${t('bag.reward')})` : ''}
                  </div>
                )
              })}</div>
              <CancelOrder order={o} />
              {data.settings.requireDeposit && o.total > 0 && !o.paid && o.status !== 'cancelled' && (
                <button type="button" className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => setPlacedN(o.n)}>
                  {t('dep.track')}
                </button>
              )}
              {o.status !== 'cancelled' && <div className="stepper">{st.map((s, i) => <div key={s} className={`s${i < ci ? ' on' : ''}${i === ci ? ' cur' : ''}`}>{t(`status.${s}`)}</div>)}</div>}
              {o.mine && o.mode === 'delivery' && o.status === 'out' && <button type="button" className="btn sm" disabled={confirmingDelivery !== null}
                onClick={() => {
                  setConfirmingDelivery(o.n)
                  void repos.orders.confirmDelivery(o.n)
                    .then(() => toast(t('me.deliveryConfirmed')))
                    .catch(() => toast(t('err.generic')))
                    .finally(() => setConfirmingDelivery(null))
                }}>
                {t(confirmingDelivery === o.n ? 'loading' : 'me.confirmDelivery')}
              </button>}
            </div>)
        })}
      </div>)
  } else if (tab === 'coins') {
    const N = nextRewardCost(data.menu, data.settings.rewardEvery), ready = data.balance >= N, elig = data.menu.filter((m) => m.rewardEligible)
    const committed = rewardCostOf(cart.lines, data.menu)
    content = (
      <div className="two ltr coins-panel">
        <div className="ringbox">
          <div style={{ position: 'relative', width: 'min(100%,210px)' }}>
            <Ring c={Math.min(data.balance, N)} total={N} />
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', alignContent: 'center' }}>
              <b style={{ fontSize: 42, lineHeight: 1, fontFamily: 'var(--ml-font-script)' }}>{n(data.balance)}</b><span className="muted">{t('coins.ofN', { n: n(N) })}</span>
            </div>
          </div>
          <div className="dots" aria-hidden="true">{Array.from({ length: N }, (_, i) => <i key={i} className={i < data.balance ? 'on' : ''} />)}</div>
          <p className="muted" style={{ margin: 0 }}>{t('coins.explain')}<br />{ready ? t('coins.ready') : t('coins.left', { n: n(coinsToNext(data.balance, N)) })}</p>
        </div>
        <div className="list reward-panel">
          <b>{ready ? t('coins.pick') : t('coins.rewardItems')}</b>
          <div className="reward-grid">
            {elig.map((m) => {
              const name = t(`item.${m.id}.name`)
              const available = isAvailable(m) && stockLeft(m, cart.lines) >= 1
              const canClaim = canTakeReward(data.balance, m.rewardCost, committed) && available
              return (
                <div className="gc reward-card" key={m.id}>
                  <div className="im"><ItemArt item={m} uid={`r${m.id}`} /></div>
                  <div className="reward-info">
                    <b title={name}>{name}</b>
                  </div>
                  <div className="reward-actions">
                    <span className={`reward-cost${available ? '' : ' sold-out'}`}>{available ? t('coins.costs', { n: n(m.rewardCost) }) : t('menu.soldOut')}</span>
                    <button
                      type="button"
                      className="btn gold sm reward-add"
                      aria-label={`${t('coins.claim')}: ${name}`}
                      title={t('coins.claim')}
                      disabled={!canClaim}
                      onClick={() => {
                        cart.addReward(m.id, sizeKeyOf(m))
                        toast(t('menu.freeAddedToast', { name }), { gold: true, action: { label: t('menu.openBag'), run: () => go('bag') } })
                      }}
                    ><Icon name="plus" size={16} /></button>
                  </div>
                </div>
              )
            })}
          </div>
          <b>{t('coins.history')}</b>
          {data.ledger.slice(0, 5).map((l) => (
            <div className="row" key={l.id}>
              <span className={`pillst${l.delta > 0 ? ' good' : ''}`}>{l.delta > 0 ? '+' : '−'}{n(Math.abs(l.delta))}</span>
              <span className="grow">{l.orderN ? t('me.orderN', { n: n(l.orderN) }) : t('coins.rewardItems')}</span>
              <span className="muted sm">{new Date(l.at).toLocaleTimeString(lang === 'fa' ? 'fa-IR' : 'en-US', { hour: '2-digit', minute: '2-digit' })}</span>
            </div>))}
        </div>
      </div>)
  } else if (tab === 'favs') {
    const f = data.menu.filter((m) => favs.includes(m.id))
    content = f.length === 0 ? <p className="muted">{t('me.favsEmpty')}</p> : (
      <div className="grid">{f.map((m) => (
        <button key={m.id} type="button" className="gc" onClick={() => { select(m.id); go('menu') }}><div className="im"><ItemArt item={m} uid={`f${m.id}`} /></div><b>{t(`item.${m.id}.name`)}</b></button>))}
      </div>)
  }
  return frame(
    <div className="body">
      {accountPanel}
      <div className="tabsm" role="tablist">{tabs.map(([k, label]) => <button key={k} type="button" role="tab" className="pill" aria-selected={tab === k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t(label)}</button>)}</div>
      {content}
      {placed && <dialog ref={placedDialog} className="placed-modal" aria-label={t('dep.thanks')}
        onCancel={(e) => { e.preventDefault(); setPlacedN(null) }}
        onClick={(e) => { if (e.target === e.currentTarget) setPlacedN(null) }}>
        <Placed order={placed} lines={placedLines} settings={data.settings} onDone={() => setPlacedN(null)} onBack={() => setPlacedN(null)} />
      </dialog>}
    </div>,
  )
}
