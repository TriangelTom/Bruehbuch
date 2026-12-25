import { Navigate, Route, Routes } from 'react-router'
import { FormLayout, Layout } from './components/Layout'
import { BeanDetailPage } from './pages/BeanDetailPage'
import { BeanFormPage } from './pages/BeanFormPage'
import { BeansPage } from './pages/BeansPage'
import { BrewDetailPage } from './pages/BrewDetailPage'
import { BrewFormPage } from './pages/BrewFormPage'
import { HistoryPage } from './pages/HistoryPage'
import { HomePage } from './pages/HomePage'
import { RecipeDetailPage } from './pages/RecipeDetailPage'
import { RecipeFormPage } from './pages/RecipeFormPage'
import { RecipesPage } from './pages/RecipesPage'
import { SettingsPage } from './pages/SettingsPage'
import { SharedPage } from './pages/SharedPage'

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="bohnen" element={<BeansPage />} />
        <Route path="bohnen/:id" element={<BeanDetailPage />} />
        <Route path="rezepte" element={<RecipesPage />} />
        <Route path="rezepte/:id" element={<RecipeDetailPage />} />
        <Route path="geteilt/:code?" element={<SharedPage />} />
        <Route path="verlauf" element={<HistoryPage />} />
        <Route path="verlauf/:id" element={<BrewDetailPage />} />
        <Route path="einstellungen" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
      <Route element={<FormLayout />}>
        <Route path="bezug/neu" element={<BrewFormPage />} />
        <Route path="bezug/:id/bearbeiten" element={<BrewFormPage />} />
        <Route path="bohnen/neu" element={<BeanFormPage />} />
        <Route path="bohnen/:id/bearbeiten" element={<BeanFormPage />} />
        <Route path="rezepte/neu" element={<RecipeFormPage />} />
        <Route path="rezepte/:id/bearbeiten" element={<RecipeFormPage />} />
      </Route>
    </Routes>
  )
}
