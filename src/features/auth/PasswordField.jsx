import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export function PasswordField({ name, label, autoComplete, minLength, disabled }) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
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
          aria-label={visible ? `隱藏${label}` : `顯示${label}`}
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
