import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import ActionIcon from './ActionIcon'
import ConversationCover from './ConversationCover'
import { customCover } from './covers'
import { gradeClass, gradeLabel, placeLabel, sceneImage } from './studio'

function Picture({ item, className }) {
  const image = sceneImage(item.scenario)
  if (image) {
    return <img className={className} src={image} alt="" loading="lazy" />
  }
  const cover = customCover(item.id)
  return (
    <span className={`${className} is-cover`}>
      <ConversationCover motif={cover.motif} palette={cover.palette} />
    </span>
  )
}

export function ConversationCard({ item, to, state, action, grade = false, extra = '' }) {
  const { t } = useTranslation()
  const image = sceneImage(item.scenario)
  const cover = image ? null : customCover(item.id)
  return (
    <Link className="conversation-card has-scene" to={to} state={state}>
      {image ? <img className="conversation-scene" src={image} alt="" loading="lazy" /> : (
        <ConversationCover motif={cover.motif} palette={cover.palette} />
      )}
      <div className="card-copy">
        <div className="card-title">
          <h2>{item.title}</h2>
          <span className="pill">{item.level}</span>
        </div>
        {grade ? (
          <p className={`grade grade-${gradeClass(item.status, item.ratedAt)}`}>{gradeLabel(item.status, item.ratedAt)}</p>
        ) : null}
        <p className="card-meta">
          {placeLabel(item.scenario)} · {t('conversations.turns', { count: item.turnCount })}
          {extra}
        </p>
        <span className="card-action"><ActionIcon name={action.icon} />{action.label}</span>
      </div>
    </Link>
  )
}

export function ConversationRow({ item, to, state, listen = false, extra = '', showLearned = false }) {
  const { t } = useTranslation()
  return (
    <Link className="convo-row" to={to} state={state}>
      <Picture item={item} className="convo-row-picture" />
      <span className="convo-row-copy">
        <span className="convo-row-title">
          <strong>{item.title}</strong>
          <span className="pill">{item.level}</span>
        </span>
        <span className="convo-row-meta">
          {placeLabel(item.scenario)} · {t('conversations.turns', { count: item.turnCount })}
          {showLearned && item.status === 'LEARNED' ? ` · ${t('conversations.fullyLearned')}` : ''}
          {extra}
        </span>
      </span>
      {listen ? (
        <span className="convo-row-play" aria-hidden="true">
          <ActionIcon name="headphones" />
        </span>
      ) : (
        <svg className="convo-row-chevron" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 6l6 6-6 6" />
        </svg>
      )}
    </Link>
  )
}

export function RowSkeleton() {
  return (
    <div className="convo-row is-skeleton" aria-hidden="true">
      <span className="convo-row-picture" />
      <span className="convo-row-copy">
        <span className="skeleton-line" />
        <span className="skeleton-line is-short" />
      </span>
    </div>
  )
}

export function NewShelf({ items, linkFor, state, count }) {
  const { t } = useTranslation()
  if (items.length === 0) {
    return null
  }
  const total = count ?? items.length
  return (
    <section className="shelf" aria-labelledby="new-shelf-title">
      <div className="shelf-head">
        <h2 id="new-shelf-title">
          {t('conversations.newestToPractice')} <span className="count">({total})</span>
        </h2>
      </div>
      <div className="shelf-track">
        {items.map((item) => (
          <Link key={item.id} className="shelf-card" to={linkFor(item)} state={state}>
            <Picture item={item} className="shelf-card-picture" />
            <span className="shelf-card-copy">
              <span className="convo-row-title">
                <strong>{item.title}</strong>
                <span className="pill">{item.level}</span>
              </span>
              <span className="convo-row-meta">
                {placeLabel(item.scenario)} · {t('conversations.turns', { count: item.turnCount })}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

export function LoadMore({ hasMore, loading, onMore }) {
  const ref = useRef(null)
  useEffect(() => {
    const node = ref.current
    if (!node || !hasMore || typeof IntersectionObserver === 'undefined') {
      return undefined
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        onMore()
      }
    }, { rootMargin: '480px 0px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, onMore])
  if (!hasMore && !loading) {
    return null
  }
  return (
    <div ref={ref} className="load-more">
      {loading ? (
        <>
          <RowSkeleton />
          <RowSkeleton />
        </>
      ) : null}
    </div>
  )
}

export function SearchButton({ open, onToggle }) {
  const { t } = useTranslation()
  return (
    <button className={`icon-btn${open ? ' is-on' : ''}`} type="button" aria-expanded={open} aria-label={open ? t('conversations.searchClose') : t('conversations.search')} onClick={onToggle}>
      {open ? (
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>
      )}
    </button>
  )
}

export function SearchField({ value, onChange, count, matches, loading = false, autoFocus = false }) {
  const { t } = useTranslation()
  const query = value.trim()
  return (
    <div className="search-panel">
      <label className="search-field">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>
        <input
          type="search"
          value={value}
          autoFocus={autoFocus}
          enterKeyHint="search"
          placeholder={t('conversations.searchPlaceholder', { count })}
          aria-label={t('conversations.search')}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              event.currentTarget.blur()
            }
          }}
        />
      </label>
      {query ? (
        <p className="search-hits" aria-live="polite">
          {loading ? t('loading') : t('conversations.searchHits', { count: matches })}
        </p>
      ) : null}
    </div>
  )
}

export function ListTabs({ tabs, value, onChange }) {
  const { t } = useTranslation()
  return (
    <div
      className="list-tabs"
      role="tablist"
      aria-label={t('conversations.filters')}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
          return
        }
        event.preventDefault()
        const index = tabs.findIndex((tab) => tab.value === value)
        const next = tabs[(index + 1) % tabs.length].value
        onChange(next)
        const target = event.currentTarget.querySelector(`[data-group="${next}"]`)
        if (target instanceof HTMLElement) {
          target.focus()
        }
      }}
    >
      {tabs.map((tab) => {
        const selected = tab.value === value
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            data-group={tab.value}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.value)}
          >
            {tab.label} <span className="count">({tab.count})</span>
          </button>
        )
      })}
    </div>
  )
}
