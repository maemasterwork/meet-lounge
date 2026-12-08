import { useRepo } from '../lib/useRepo'
import { repos } from '../repos'
import { useI18n } from '../i18n'
import { IMAGE_ACCEPT, Msg, useAct } from './common'

export function GalleryTab({ owner }: { owner: boolean }) {
  const { t } = useI18n()
  const images = useRepo(() => repos.gallery.list(), [repos.gallery])
  const act = useAct()

  return (
    <div className="apane gallery-admin">
      <div className="panel">
        <h3>{t('admin.galleryTitle')}</h3>
        <p className="muted sm" style={{ margin: 0 }}>{t('admin.galleryHelp')}</p>
        {!owner && <p className="muted sm" style={{ margin: 0 }}>{t('a2.ownerOnly')}</p>}
        <label className="field">{t('admin.galleryUpload')}
          <input type="file" accept={IMAGE_ACCEPT} disabled={!owner || act.busy} onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void act.run(async () => { await repos.admin.addGalleryImage(file); images.reload(); return true })
            e.target.value = ''
          }} />
        </label>
        <Msg msg={act.msg} />
        {images.error && <p className="err" role="alert">{t('err.loadFailed')} <button type="button" className="btn ghost sm" onClick={images.reload}>{t('common.refreshOrders')}</button></p>}
        {images.loading && !images.data ? <p className="muted" role="status">{t('loading')}</p> : (
          <div className="gallery-admin-grid">
            {images.data?.map((image) => (
              <div key={image.id} className="gallery-admin-image">
                <img src={image.url} alt={t('gallery.photoAlt')} />
                {owner && <button type="button" className="btn ghost sm" disabled={act.busy}
                  onClick={() => { if (window.confirm(t('admin.galleryDeleteConfirm'))) void act.run(async () => { await repos.admin.deleteGalleryImage(image.id); images.reload(); return true }) }}>
                  {t('common.delete')}
                </button>}
              </div>
            ))}
            {!images.loading && images.data?.length === 0 && <p className="muted sm">{t('gallery.empty')}</p>}
          </div>
        )}
      </div>
    </div>
  )
}
