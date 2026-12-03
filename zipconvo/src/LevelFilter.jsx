import { useTranslation } from 'react-i18next'

export default function LevelFilter({ level, showAll, onChange }) {
  const { t } = useTranslation()
  return (
    <div className="level-switch" role="group" aria-label={t('conversations.levelFilter')}>
      <button type="button" aria-pressed={showAll} onClick={() => onChange(true)}>
        {t('conversations.levelAll')}
      </button>
      <button type="button" aria-pressed={!showAll} onClick={() => onChange(false)}>
        {level}
      </button>
    </div>
  )
}
