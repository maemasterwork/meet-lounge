import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { useShop } from '../data/context'
import { go } from '../lib/route'
import { useUi } from '../store/ui'
import { useCart } from '../store/cart'
import { Frame, LoadState } from '../components/Frame'
import { ItemArt } from '../art/ItemArt'
import { sizeKeyOf, unitPrice } from '../lib/pricing'
import { isAvailable, stockLeft } from '../lib/coins'
import { repos } from '../repos'
import { useRepo } from '../lib/useRepo'
import type { GalleryImage } from '../repos/types'
import { Icon } from '../components/icons'

export function ShopPage() {
  const { t, price } = useI18n()
  const { data, error, reload } = useShop()
  const add = useCart((s) => s.add)
  const lines = useCart((s) => s.lines)
  const toast = useUi((s) => s.toast)
  const goods = data?.menu.filter((m) => m.cat === 'goods') ?? []
  return (
    <Frame title={t('shop.title')} caps={t('shop.sub')}>
      {!data ? <LoadState error={error} onRetry={reload} /> : (
        <div className="body"><h2>{t('shop.heading')}</h2>
          {goods.length === 0 ? <p className="muted">{t('shop.empty')}</p> : (
            <div className="grid">
              {goods.map((g) => (
                <div key={g.id} className="gc">
                  <div className="im"><ItemArt item={g} uid={`s${g.id}`} /></div>
                  <b>{t(`item.${g.id}.name`)}</b>
                  <span className="muted sm">{t(`item.${g.id}.desc`)}</span>
                  <span>{price(unitPrice(g, { size: sizeKeyOf(g), milk: 0 }, data.offers))}</span>
                  <button type="button" className="btn sm" disabled={!isAvailable(g) || stockLeft(g, lines) < 1} onClick={() => {
                    add({ itemId: g.id, size: sizeKeyOf(g), milk: 0, syrupId: null, syrupPumps: 0, qty: 1, free: false })
                    toast(t('menu.addedToast', { name: t(`item.${g.id}.name`) }), { action: { label: t('menu.openBag'), run: () => go('bag') } })
                  }}>{t(!isAvailable(g) ? 'menu.soldOut' : stockLeft(g, lines) < 1 ? 'menu.maxInBag' : 'menu.add')}</button>
                </div>
              ))}
            </div>)}
        </div>)}
    </Frame>
  )
}

export function StoryPage() {
  const { t } = useI18n()
  return (
    <Frame title={t('story.title')} caps={t('story.sub')}>
      <div className="body story"><h2>{t('brand.name')}</h2><p>{t('story.p1')}</p><p>{t('story.p2')}</p><p className="muted sm">{t('story.placeholder')}</p></div>
    </Frame>
  )
}

export function GalleryPage() {
  const { t } = useI18n()
  const images = useRepo(() => repos.gallery.list(), [repos.gallery])
  const [selected, setSelected] = useState<GalleryImage | null>(null)
  const preview = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = preview.current
    if (!dialog) return
    if (selected && !dialog.open) dialog.showModal()
    if (!selected && dialog.open) dialog.close()
  }, [selected])
  return (
    <Frame title={t('gallery.title')} caps={t('gallery.sub')}>
      <div className="body gallery-body">
        <h2>{t('gallery.heading')}</h2>
        {images.error && <p className="err" role="alert">{t('err.loadFailed')} <button type="button" className="btn ghost sm" onClick={images.reload}>{t('common.refreshOrders')}</button></p>}
        {images.loading && !images.data ? <p className="muted" role="status">{t('loading')}</p> : images.data?.length ? (
          <div className="gallery-grid">
            {images.data.map((image) => (
              <button key={image.id} type="button" className="gallery-photo" onClick={() => setSelected(image)} aria-label={t('gallery.openPhoto')}>
                <img src={image.url} alt={t('gallery.photoAlt')} loading="lazy" />
              </button>
            ))}
          </div>
        ) : !images.error && <p className="muted">{t('gallery.empty')}</p>}
      </div>
      <dialog ref={preview} className="gallery-lightbox" aria-label={t('gallery.title')}
        onCancel={(e) => { e.preventDefault(); setSelected(null) }}
        onClick={(e) => { if (e.target === e.currentTarget) setSelected(null) }}>
        <button type="button" className="gallery-lightbox-close" aria-label={t('common.close')} onClick={() => setSelected(null)}><Icon name="x" /></button>
        {selected && <img src={selected.url} alt={t('gallery.photoAlt')} />}
      </dialog>
    </Frame>
  )
}

