import { useTranslation } from 'react-i18next'
import { NavLink, useLocation } from 'react-router-dom'

const TABS = [
  { to: '/conversations', label: 'tabs.home', icon: 'home', match: '/conversations' },
  { to: '/scenes', label: 'tabs.scenes', icon: 'scenes', match: '/scenes' },
  { to: '/listen', label: 'tabs.listen', icon: 'listen', match: '/listen' },
  { to: '/me', label: 'tabs.me', icon: 'me', match: '/me' },
]

export default function TabBar() {
  const { pathname } = useLocation()
  const { t } = useTranslation()

  return (
    <nav className="tab-bar" aria-label={t('tabs.main')}>
      {TABS.map((tab) => {
        const active = pathname === tab.match || pathname.startsWith(`${tab.match}/`)
        return (
          <NavLink key={tab.to} to={tab.to} className={active ? 'is-active' : ''} aria-current={active ? 'page' : undefined}>
            <TabIcon name={tab.icon} active={active} />
            {t(tab.label)}
          </NavLink>
        )
      })}
    </nav>
  )
}

function TabIcon({ name, active }) {
  const common = {
    viewBox: '0 0 24 24',
    'aria-hidden': true,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  }

  if (name === 'home') {
    return (
      <svg {...common}>
        <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" fill={active ? 'currentColor' : 'none'} />
      </svg>
    )
  }

  if (name === 'scenes') {
    return (
      <svg {...common}>
        <rect x="4" y="4" width="16" height="16" rx="4" fill={active ? 'currentColor' : 'none'} />
        <path d="M12 8.5v7M8.5 12h7" stroke={active ? 'var(--tab-plus, #fff)' : 'currentColor'} />
      </svg>
    )
  }

  if (name === 'listen') {
    return (
      <svg {...common}>
        <path d="M4 13a8 8 0 0 1 16 0" />
        <rect x="3.5" y="13" width="4" height="6.5" rx="1.4" />
        <rect x="16.5" y="13" width="4" height="6.5" rx="1.4" />
      </svg>
    )
  }

  return (
    <svg {...common}>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5.5 19.5c1.2-3 3.4-4.5 6.5-4.5s5.3 1.5 6.5 4.5" />
    </svg>
  )
}
