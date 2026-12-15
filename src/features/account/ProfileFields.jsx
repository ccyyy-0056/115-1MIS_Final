import { translate as t } from '../../lib/i18n'
import { gradeOptions } from './profileRules'

// 首次登入與帳號頁共用的個人資料欄位
export function ProfileFields({ profile, disabled }) {
  // 保留改成選單前自行輸入的年級，避免編輯其他欄位時被清掉
  const grades = profile.grade && !gradeOptions.includes(profile.grade) ? [profile.grade, ...gradeOptions] : gradeOptions

  return (
    <>
      <div className="field">
        <label htmlFor="full_name">{t('姓名或暱稱')}</label>
        <input id="full_name" name="full_name" defaultValue={profile.full_name} maxLength={60}
          autoComplete="name" aria-describedby="full_name-hint" required disabled={disabled} />
        <span id="full_name-hint" className="muted small">{t('其他使用者會在代買團和聊天室看到這個名字。')}</span>
      </div>
      <div className="field">
        <label htmlFor="department">{t('系所')}</label>
        <input id="department" name="department" defaultValue={profile.department} maxLength={80}
          autoComplete="off" required disabled={disabled} />
      </div>
      <div className="field">
        <label htmlFor="grade">{t('年級')}</label>
        <select id="grade" name="grade" defaultValue={profile.grade} required disabled={disabled}>
          <option value="" disabled>{t('請選擇年級')}</option>
          {grades.map((grade) => <option key={grade} value={grade}>{t(grade)}</option>)}
        </select>
      </div>
    </>
  )
}
