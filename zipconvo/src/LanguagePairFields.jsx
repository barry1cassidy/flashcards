import { useTranslation } from 'react-i18next'
import ChoiceMenu from './ChoiceMenu'
import { LANGUAGES } from './languages'

export default function LanguagePairFields({ native, target, onNative, onTarget }) {
  const { t } = useTranslation()
  const options = LANGUAGES.map((language) => ({ value: language.code, label: language.name }))
  return (
    <>
      <ChoiceMenu
        id="i-speak"
        className="field"
        accent
        label={t('start.iSpeak')}
        value={native}
        options={options}
        onChange={onNative}
      />
      <ChoiceMenu
        id="im-learning"
        className="field"
        accent
        label={t('start.imLearning')}
        value={target}
        options={options}
        onChange={onTarget}
      />
    </>
  )
}
