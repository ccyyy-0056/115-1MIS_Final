import { ApiError } from './errors'

export const nameLanguages = ['en', 'ko', 'ja']

export function cleanNameTranslations(value) {
  const result = {}
  for (const code of nameLanguages) {
    const text = String(value?.[code] ?? '').trim().slice(0, 80)
    if (text) result[code] = text
  }
  return result
}

export function restaurantFields(input) {
  const fields = {
    name: String(input.name ?? '').trim(),
    address: String(input.address ?? '').trim(),
    category: String(input.category ?? '').trim(),
    description: String(input.description ?? '').trim(),
    lat: Number(input.lat),
    lng: Number(input.lng),
    name_translations: cleanNameTranslations(input.name_translations),
  }
  if (!fields.name || fields.name.length > 60 || !fields.address || fields.address.length > 200 ||
      fields.category.length > 40 || fields.description.length > 500 ||
      input.lat === '' || input.lat == null || input.lng === '' || input.lng == null ||
      !Number.isFinite(fields.lat) || Math.abs(fields.lat) > 90 ||
      !Number.isFinite(fields.lng) || Math.abs(fields.lng) > 180) {
    throw new ApiError('RESTAURANT_INVALID')
  }
  return fields
}
