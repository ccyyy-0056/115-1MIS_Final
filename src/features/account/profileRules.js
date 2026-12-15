export const gradeOptions = ['大一', '大二', '大三', '大四', '碩士', '博士', '其他']

const requiredFields = ['full_name', 'department', 'grade']

export function readProfileForm(form) {
  const values = new FormData(form)
  return Object.fromEntries(requiredFields.map((name) => [name, (values.get(name) ?? '').trim()]))
}

export function isProfileComplete(profile) {
  return requiredFields.every((name) => Boolean(profile?.[name]?.trim()))
}
