import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import AppLayout from './AppLayout'
import { useAuth } from './auth'
import ConversationCardsPage from './pages/ConversationCardsPage'
import ConversationsPage from './pages/ConversationsPage'
import ListenPage from './pages/ListenPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import LoginPage from './pages/LoginPage'
import MePage from './pages/MePage'
import ProPage from './pages/ProPage'
import SettingsPage from './pages/SettingsPage'
import DeleteAccountPage from './pages/DeleteAccountPage'
import OfflineLibraryPage from './pages/OfflineLibraryPage'
import OfflineListenPage from './pages/OfflineListenPage'
import OfflinePracticePage from './pages/OfflinePracticePage'
import OnboardingPage from './pages/OnboardingPage'
import LanguagesPage from './pages/LanguagesPage'
import FirstWordsPage from './pages/FirstWordsPage'
import StarterPage from './pages/StarterPage'
import StarterStudyPage from './pages/StarterStudyPage'
import PlaylistPage from './pages/PlaylistPage'
import PlaylistsPage from './pages/PlaylistsPage'
import PracticePage from './pages/PracticePage'
import RegisterPage from './pages/RegisterPage'
import ScenesPage from './pages/ScenesPage'
import VerifyPage from './pages/VerifyPage'
import WelcomePage from './pages/WelcomePage'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<WelcomePage />} />
      <Route path="/offline" element={<OfflineLibraryPage />} />
      <Route path="/offline/listen" element={<OfflineListenPage />} />
      <Route path="/offline/practice/:id" element={<OfflinePracticePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify" element={<VerifyPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/conversations" element={<ConversationsPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/languages" element={<LanguagesPage />} />
          <Route path="/words" element={<FirstWordsPage />} />
          <Route path="/words/study" element={<StarterStudyPage />} />
          <Route path="/starter" element={<StarterPage />} />
          <Route path="/starter/:deck" element={<StarterStudyPage />} />
          <Route path="/conversations/:id" element={<PracticePage />} />
          <Route path="/conversations/:id/cards" element={<ConversationCardsPage />} />
          <Route path="/conversations/:id/cards/study" element={<ConversationCardsPage />} />
          <Route path="/conversations/:id/cards/edit" element={<ConversationCardsPage />} />
          <Route path="/scenes" element={<ScenesPage />} />
          <Route path="/samples/:slug" element={<PracticePage />} />
          <Route path="/listen" element={<ListenPage />} />
          <Route path="/listen/samples" element={<ScenesPage listen />} />
          <Route path="/listen/sample/:slug" element={<ListenPage />} />
          <Route path="/listen/playlist/:playlistId" element={<ListenPage />} />
          <Route path="/listen/playlists" element={<PlaylistsPage />} />
          <Route path="/listen/playlists/new" element={<PlaylistPage />} />
          <Route path="/listen/playlists/:playlistId" element={<PlaylistPage />} />
          <Route path="/listen/:id" element={<ListenPage />} />
          <Route path="/pro" element={<ProPage />} />
          <Route path="/me" element={<MePage />} />
          <Route path="/me/settings" element={<SettingsPage />} />
          <Route path="/me/delete" element={<DeleteAccountPage />} />
        </Route>
      </Route>
    </Routes>
  )
}

function RequireAuth() {
  const { user, ready } = useAuth()
  if (!ready) {
    return <main className="welcome" />
  }
  if (!user) {
    return <Navigate to="/" replace />
  }
  if (!user.emailVerified) {
    return <Navigate to="/verify" replace />
  }
  return <Outlet />
}
