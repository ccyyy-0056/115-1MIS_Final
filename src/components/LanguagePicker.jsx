import { languages, translate as t, useLanguage } from '../lib/i18n'

export function LanguagePicker() {
  const { language, setLanguage } = useLanguage()

  return (
    <label className="language-picker">
      <span className="sr-only">{t('語言')}</span>
      <select value={language} onChange={(event) => setLanguage(event.target.value)}>
        {languages.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
      </select>
    </label>
  )
}
