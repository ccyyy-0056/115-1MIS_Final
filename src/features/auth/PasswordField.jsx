import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { translate as t } from '../../lib/i18n'

export function PasswordField({ name, label, autoComplete, minLength, disabled }) {
  const [visible, setVisible] = useState(false)
  const displayLabel = t(label)

  return (
    <div className="field">
      <label htmlFor={name}>{displayLabel}</label>
      <div className="password-control">
        <input
          id={name}
          name={name}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          minLength={minLength}
          required
          disabled={disabled}
        />
        <button
          className="icon-button"
          type="button"
          aria-label={t(visible ? `隱藏${label}` : `顯示${label}`)}
          aria-controls={name}
          onClick={() => setVisible(!visible)}
          disabled={disabled}
        >
          {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
        </button>
      </div>
    </div>
  )
}
