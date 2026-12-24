import { Navigate, Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import { BeansPage } from './pages/BeansPage'
import { HistoryPage } from './pages/HistoryPage'
import { HomePage } from './pages/HomePage'
import { NewBrewPage } from './pages/NewBrewPage'
import { RecipesPage } from './pages/RecipesPage'
import { SettingsPage } from './pages/SettingsPage'

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="bohnen" element={<BeansPage />} />
        <Route path="rezepte" element={<RecipesPage />} />
        <Route path="verlauf" element={<HistoryPage />} />
        <Route path="bezug/neu" element={<NewBrewPage />} />
        <Route path="einstellungen" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
