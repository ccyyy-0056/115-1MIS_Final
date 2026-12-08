import { Utensils } from 'lucide-react'

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark"><Utensils size={22} aria-hidden="true" /></span>
      <span>Campus<span className="brand-accent">Buy</span></span>
    </div>
  )
}
