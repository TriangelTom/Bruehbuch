import { Navigate, Route, Routes } from 'react-router'
import { FormLayout, Layout } from './components/Layout'
import { BeanDetailPage } from './pages/BeanDetailPage'
import { BeanFormPage } from './pages/BeanFormPage'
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
        <Route path="bohnen/:id" element={<BeanDetailPage />} />
        <Route path="rezepte" element={<RecipesPage />} />
        <Route path="verlauf" element={<HistoryPage />} />
        <Route path="bezug/neu" element={<NewBrewPage />} />
        <Route path="einstellungen" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
      <Route element={<FormLayout />}>
        <Route path="bohnen/neu" element={<BeanFormPage />} />
        <Route path="bohnen/:id/bearbeiten" element={<BeanFormPage />} />
      </Route>
    </Routes>
  )
}
