import 'leaflet/dist/leaflet.css'
import { Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, TileLayer, Tooltip, ZoomControl, useMap, useMapEvents } from 'react-leaflet'
import { restaurantName, translate as t } from '../../lib/i18n'
import { NCCU_CENTER } from '../../services/api/seedData'

// 組員 B：政大周邊餐廳地圖。橘色圓點＝可選餐廳；深色小點＝校內取餐地點。
// OpenStreetMap 標準圖磚，以 CSS 濾鏡（.map-tiles）適度提高彩度。正式上線若流量大，請改用有 API Key 的圖磚服務。
const tiles = {
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 貢獻者',
}

function FlyTo({ target }) {
  const map = useMap()
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 17), { duration: 0.6 })
  }, [map, target])
  return null
}

function LocationPicker({ onLocationSelect }) {
  useMapEvents({ click: (event) => onLocationSelect({ lat: event.latlng.lat, lng: event.latlng.lng }) })
  return null
}

export function RestaurantMap({ restaurants, pickupLocations = [], selectedId, onSelect, onLocationSelect, draftLocation }) {
  const [query, setQuery] = useState('')
  const selected = restaurants.find((r) => r.id === selectedId)
  const matches = useMemo(() => {
    const q = query.trim()
    if (!q) return []
    return restaurants.filter((r) => `${restaurantName(r)}${r.category}${t(r.category)}${r.description}${r.address}`.includes(q)).slice(0, 6)
  }, [query, restaurants])

  return (
    <div className="map-shell">
      <div className="map-search">
        <Search size={18} aria-hidden="true" />
        <input type="search" placeholder={t('搜尋餐廳、類別或地址')} value={query}
          onChange={(e) => setQuery(e.target.value)} aria-label={t('搜尋餐廳')} />
        {matches.length > 0 && (
          <ul className="map-search-results">
            {matches.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => { onSelect(r); setQuery('') }}>
                  <strong>{restaurantName(r)}</strong><span className="muted">{r.address}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <MapContainer center={NCCU_CENTER} zoom={16} minZoom={14} maxZoom={19} className="map" zoomControl={false} attributionControl>
        <ZoomControl position="bottomright" />
        <TileLayer url={tiles.url} attribution={tiles.attribution.replace('貢獻者', t('貢獻者'))} maxZoom={19} className="map-tiles" />
        {pickupLocations.map((l) => (
          <CircleMarker key={l.id} center={[l.lat, l.lng]} radius={5}
            pathOptions={{ color: '#fff', weight: 2, fillColor: '#5b4a3e', fillOpacity: 1 }}>
            <Tooltip direction="top" offset={[0, -4]}>{t('取餐點：{name}', { name: t(l.name) })}</Tooltip>
          </CircleMarker>
        ))}
        {restaurants.map((r) => {
          const active = r.id === selectedId
          return (
            <CircleMarker key={r.id} center={[r.lat, r.lng]} radius={active ? 13 : 10}
              bubblingMouseEvents={false}
              pathOptions={{ color: '#fff', weight: 3, fillColor: active ? '#9b2b08' : '#e8692c', fillOpacity: 1 }}
              eventHandlers={{ click: () => onSelect(r) }}>
              <Tooltip direction="top" offset={[0, -8]} permanent={active}>
                <strong>{restaurantName(r)}</strong><br />{r.address}
              </Tooltip>
            </CircleMarker>
          )
        })}
        {onLocationSelect && <LocationPicker onLocationSelect={onLocationSelect} />}
        {draftLocation && Number.isFinite(draftLocation.lat) && Number.isFinite(draftLocation.lng) && (
          <CircleMarker center={[draftLocation.lat, draftLocation.lng]} radius={14}
            interactive={false} pathOptions={{ color: '#174c3c', weight: 3, fillColor: '#34846b', fillOpacity: 0.8 }}>
            <Tooltip permanent direction="top">{t('待儲存的店家位置')}</Tooltip>
          </CircleMarker>
        )}
        <FlyTo target={selected} />
      </MapContainer>
    </div>
  )
}
