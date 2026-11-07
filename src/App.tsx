import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { AppLayout } from '@/components/layout/AppLayout'
import { ProtectedRoute, PublicOnlyRoute, RoleRoute } from '@/components/layout/ProtectedRoute'
import { AuthProvider } from '@/context/AuthContext'
import { PreferencesProvider } from '@/context/PreferencesContext'
import { ToastProvider } from '@/context/ToastContext'
import { ApiError } from '@/lib/api-client'
import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { LandingPage } from '@/pages/landing/LandingPage'

// Route-level code splitting keeps the initial bundle small.
const AlertsPage = lazy(() => import('@/pages/alerts/AlertsPage').then((m) => ({ default: m.AlertsPage })))
const DashboardPage = lazy(() => import('@/pages/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const DecisionsPage = lazy(() => import('@/pages/decisions/DecisionsPage').then((m) => ({ default: m.DecisionsPage })))
const FieldDetailPage = lazy(() => import('@/pages/fields/FieldDetailPage').then((m) => ({ default: m.FieldDetailPage })))
const FieldsPage = lazy(() => import('@/pages/fields/FieldsPage').then((m) => ({ default: m.FieldsPage })))
const SeasonDeviationDetailPage = lazy(() => import('@/pages/fields/SeasonDeviationDetailPage').then((m) => ({ default: m.SeasonDeviationDetailPage })))
const YieldForecastDetailPage = lazy(() => import('@/pages/fields/YieldForecastDetailPage').then((m) => ({ default: m.YieldForecastDetailPage })))
const InvestigationsIndexPage = lazy(() => import('@/pages/investigations/InvestigationsIndexPage').then((m) => ({ default: m.InvestigationsIndexPage })))
const InvestigationWorkspacePage = lazy(() => import('@/pages/investigations/InvestigationWorkspacePage').then((m) => ({ default: m.InvestigationWorkspacePage })))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })))
const ReviewDetailPage = lazy(() => import('@/pages/reviews/ReviewDetailPage').then((m) => ({ default: m.ReviewDetailPage })))
const ReviewsPage = lazy(() => import('@/pages/reviews/ReviewsPage').then((m) => ({ default: m.ReviewsPage })))
const UsersPage = lazy(() => import('@/pages/users/UsersPage').then((m) => ({ default: m.UsersPage })))
const DataSyncPage = lazy(() => import('@/pages/sync/DataSyncPage').then((m) => ({ default: m.DataSyncPage })))
const SettingsPage = lazy(() => import('@/pages/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Don't retry client errors (auth, validation, not found).
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
    },
  },
})

// Deployed under a sub-path (VITE_CONTEXT → Vite `base`); BASE_URL is "/" locally.
const routerBasename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter basename={routerBasename}>
          <AuthProvider>
            <PreferencesProvider>
              <Routes>
                <Route element={<PublicOnlyRoute />}>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                </Route>
                <Route element={<ProtectedRoute landing={<LandingPage />} />}>
                  <Route element={<AppLayout />}>
                    <Route index element={<DashboardPage />} />
                    <Route path="fields" element={<FieldsPage />} />
                    <Route path="fields/:fieldCode" element={<FieldDetailPage />} />
                    <Route path="fields/:fieldCode/season-deviation" element={<SeasonDeviationDetailPage />} />
                    <Route path="fields/:fieldCode/yield-forecast" element={<YieldForecastDetailPage />} />
                    <Route path="alerts" element={<AlertsPage />} />
                    <Route path="investigations" element={<InvestigationsIndexPage />} />
                    <Route path="investigations/:fieldCode" element={<InvestigationWorkspacePage />} />
                    <Route path="reviews" element={<ReviewsPage />} />
                    <Route path="reviews/:reviewId" element={<ReviewDetailPage />} />
                    <Route path="decisions" element={<DecisionsPage />} />
                    <Route path="decisions/:decisionId" element={<DecisionsPage />} />
                    <Route element={<RoleRoute roles={['admin']} />}>
                      <Route path="users" element={<UsersPage />} />
                      <Route path="data-sync" element={<DataSyncPage />} />
                    </Route>
                    <Route path="settings" element={<SettingsPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Route>
                </Route>
              </Routes>
            </PreferencesProvider>
          </AuthProvider>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  )
}
