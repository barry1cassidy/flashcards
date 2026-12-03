import { useTranslation } from 'react-i18next'
import { LEVELS } from './studio'

const HINTS = {
  A1: 'start.levelA1',
  A2: 'start.levelA2',
  B1: 'start.levelB1',
  B2: 'start.levelB2',
  C1: 'start.levelC1',
}

export default function LevelChoices({ level, onChange }) {
  const { t } = useTranslation()
  return (
    <div className="level-choices" role="listbox" aria-label={t('scenes.level')}>
      {LEVELS.map((item) => {
        const selected = item === level
        return (
          <button
            key={item}
            type="button"
            role="option"
            aria-selected={selected}
            className={selected ? 'is-on' : ''}
            onClick={() => onChange(item)}
          >
            {item}
            <span>{t(HINTS[item])}</span>
          </button>
        )
      })}
    </div>
  )
}
