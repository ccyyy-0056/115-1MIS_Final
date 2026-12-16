import { useState } from 'react'
import { ArrowLeft, Plus, Store } from 'lucide-react'
import { Link } from 'react-router'
import { useDialog } from '../../components/Dialog'
import { Feedback, Loading } from '../../components/Feedback'
import { useAction, useLiveQuery } from '../../components/useAsync'
import { translate as t } from '../../lib/i18n'
import { api } from '../../services/api'
import { useMyStatus } from '../status/StatusProvider'
import { RestaurantMap } from './RestaurantMap'

const emptyForm = { name: '', name_translations: {}, address: '', category: '', description: '', lat: '', lng: '' }
const nameFields = [['en', '英文店名'], ['ko', '韓文店名'], ['ja', '日文店名']]

function RestaurantManager() {
  const { data: restaurants, error: loadError, loading, reload } = useLiveQuery(() => api.listManagedRestaurants())
  const { pending, error, setError, run } = useAction()
  const { notify } = useDialog()
  const [form, setForm] = useState(emptyForm)
  const [notice, setNotice] = useState('')

  function field(name, value) {
    setForm((previous) => ({ ...previous, [name]: value }))
    setNotice('')
  }
  function translationField(code, value) {
    setForm((previous) => ({ ...previous, name_translations: { ...previous.name_translations, [code]: value } }))
    setNotice('')
  }
  function selectRestaurant(restaurant) {
    setForm({ ...restaurant, name_translations: restaurant.name_translations ?? {} })
    setNotice('')
    setError('')
  }
  function startNew() {
    setForm({ ...emptyForm })
    setNotice('')
    setError('')
  }
  async function save(event) {
    event.preventDefault()
    const isNew = !form.id
    const saved = await run(() => api.saveRestaurant(form))
    if (saved) {
      if (isNew) {
        startNew()
      } else {
        setForm({ ...saved, name_translations: saved.name_translations ?? {} })
        setNotice(saved.is_active ? '店家已儲存，Helper 可於開團地圖選擇。' : '店家已儲存；目前仍停用，可從下方名單重新啟用。')
      }
      await reload()
      if (isNew) notify(t('新增成功'))
    }
  }
  async function toggle(restaurant) {
    setNotice('')
    const saved = await run(() => api.setRestaurantActive(restaurant.id, !restaurant.is_active))
    if (saved) {
      if (form.id === saved.id) setForm({ ...saved, name_translations: saved.name_translations ?? {} })
      setNotice(saved.is_active ? '已啟用店家。' : '已停用店家，舊訂單資料會保留。')
      await reload()
    }
  }

  const location = form.lat !== '' && form.lng !== '' ? { lat: Number(form.lat), lng: Number(form.lng) } : null

  return (
    <div className="restaurant-manager stack">
      <p className="muted">{t('先按「新增店家」，再點選地圖位置並填寫店名與地址；橘點是已儲存店家，綠點是目前選定位置。只有啟用的店家會提供 Helper 選擇。')}</p>
      <Feedback>{loadError}</Feedback>
      {loading && <Loading>讀取店家名單中…</Loading>}
      <div className="button-row button-row--start">
        <button type="button" className="button button--secondary" onClick={startNew} disabled={pending}><Plus size={18} aria-hidden="true" />{t('新增店家')}</button>
      </div>
      <RestaurantMap restaurants={restaurants ?? []} selectedId={form.id}
        onSelect={pending ? () => {} : selectRestaurant} draftLocation={location}
        onLocationSelect={pending ? () => {} : ({ lat, lng }) => {
          setForm((previous) => ({ ...previous, lat: Number(lat.toFixed(7)), lng: Number(lng.toFixed(7)) }))
          setNotice('')
        }} />
      <form className="panel form-stack" onSubmit={save} aria-busy={pending}>
        <h2>{t(form.id ? '編輯店家' : '新增店家')}</h2>
        <p className="muted small">{t('地圖標示僅供定位，請自行核對完整地址。也可直接輸入已確認的經緯度。')}</p>
        <Feedback>{error}</Feedback>
        {notice && <p role="status">{t(notice)}</p>}
        <fieldset disabled={pending} className="restaurant-fields form-stack">
          <div className="field"><label htmlFor="restaurant-name">{t('店名')}</label>
            <input id="restaurant-name" value={form.name} onChange={(e) => field('name', e.target.value)} maxLength={60} required /></div>
          <fieldset className="name-translations form-stack">
            <legend>{t('外文店名（選填）')}</legend>
            <p className="muted small">{t('切換成英文、韓文、日文介面時會顯示「外文店名／中文店名」；沒填的語言只顯示中文店名。')}</p>
            <div className="form-stack">
              {nameFields.map(([code, label]) => (
                <div className="field" key={code}><label htmlFor={`restaurant-name-${code}`}>{t(label)}</label>
                  <input id={`restaurant-name-${code}`} value={form.name_translations?.[code] ?? ''} onChange={(e) => translationField(code, e.target.value)} maxLength={80} /></div>
              ))}
            </div>
          </fieldset>
          <div className="field"><label htmlFor="restaurant-address">{t('完整地址')}</label>
            <input id="restaurant-address" value={form.address} onChange={(e) => field('address', e.target.value)} maxLength={200} required /></div>
          <div className="field-row field-row--even">
            <div className="field"><label htmlFor="restaurant-lat">{t('緯度')}</label>
              <input id="restaurant-lat" type="number" step="any" min={-90} max={90} value={form.lat} onChange={(e) => field('lat', e.target.value)} required /></div>
            <div className="field"><label htmlFor="restaurant-lng">{t('經度')}</label>
              <input id="restaurant-lng" type="number" step="any" min={-180} max={180} value={form.lng} onChange={(e) => field('lng', e.target.value)} required /></div>
          </div>
          <div className="field"><label htmlFor="restaurant-category">{t('類別（選填）')}</label>
            <input id="restaurant-category" value={form.category} onChange={(e) => field('category', e.target.value)} maxLength={40} placeholder={t('例如：便當、麵食')} /></div>
          <div className="field"><label htmlFor="restaurant-description">{t('說明（選填）')}</label>
            <textarea id="restaurant-description" value={form.description} onChange={(e) => field('description', e.target.value)} maxLength={500} rows={2} /></div>
          <button className="button button--primary" type="submit">{t(pending ? '儲存中…' : '儲存店家')}</button>
        </fieldset>
      </form>
      <section className="stack" aria-label={t('店家管理名單')}>
        <h2>{t('店家名單（{count}）', { count: restaurants?.length ?? 0 })}</h2>
        {restaurants?.length === 0 && <p className="muted">{t('尚無店家，請從上方地圖新增。')}</p>}
        {restaurants?.map((restaurant) => (
          <article key={restaurant.id} className="panel stack">
            <div><strong>{restaurant.name}</strong>{Object.values(restaurant.name_translations ?? {}).length > 0 && <span className="muted small">（{Object.values(restaurant.name_translations).join('／')}）</span>} <span className="muted small">{t(restaurant.is_active ? '啟用中' : '已停用')}</span></div>
            <p className="muted small">{restaurant.address}</p>
            <div className="button-row button-row--start">
              <button type="button" className="button button--secondary" disabled={pending} onClick={() => selectRestaurant(restaurant)}>{t('編輯／定位')}</button>
              <button type="button" className="button button--secondary" disabled={pending} onClick={() => toggle(restaurant)}>{t(restaurant.is_active ? '停用' : '啟用')}</button>
            </div>
          </article>
        ))}
      </section>
    </div>
  )
}

export function AdminRestaurantsPage() {
  const { status, error } = useMyStatus()
  return (
    <>
      <Link to="/account" className="back-link"><ArrowLeft size={18} aria-hidden="true" />{t('返回帳號')}</Link>
      <h1 className="page-title"><Store size={26} aria-hidden="true" /> {t('店家管理')}</h1>
      <Feedback>{error}</Feedback>
      {!status && !error && <Loading>確認管理者身分中…</Loading>}
      {status && (status.is_admin ? <RestaurantManager /> : <Feedback>只有系統管理者可以管理店家。</Feedback>)}
    </>
  )
}
