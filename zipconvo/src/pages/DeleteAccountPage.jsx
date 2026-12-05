import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import DeleteAccountSection from './DeleteAccountSection'

export default function DeleteAccountPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <main className="screen settings">
      <button className="back" type="button" onClick={() => navigate('/me')}>
        {t('back')}
      </button>
      <div className="screen-copy">
        <h1>{t('settings.deleteAccount')}</h1>
      </div>
      <DeleteAccountSection />
    </main>
  )
}
