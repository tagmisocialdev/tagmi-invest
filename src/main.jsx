import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import './styles/base.css'
import './styles/landing.css'
import './styles/controls.css'
import './styles/portal.css'
import './styles/document.css'
import { InvestorDocProvider } from './components/InvestorDocument.jsx'
import { PortalLayout, RequireUser } from './components/Portal.jsx'
import RouteEffects from './components/RouteEffects.jsx'
import WhatsAppButton from './components/WhatsAppButton.jsx'
import AuthProvider from './lib/AuthProvider.jsx'
import { rememberReferral } from './lib/referral.js'
import Admin from './pages/Admin.jsx'
import { ForgotPassword, Login, Register, ResetPassword } from './pages/Account.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Invest from './pages/Invest.jsx'
import Landing from './pages/Landing.jsx'
import PaymentCallback from './pages/PaymentCallback.jsx'
import Referrals from './pages/Referrals.jsx'
import Security from './pages/Security.jsx'

rememberReferral()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <InvestorDocProvider>
          <RouteEffects />
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route element={<PortalLayout />}>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/referrals" element={<Referrals />} />
              <Route element={<RequireUser />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/invest" element={<Invest />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="/admin/equity" element={<Admin page="equity" />} />
                <Route path="/security" element={<Security />} />
                <Route path="/payment/callback" element={<PaymentCallback />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <WhatsAppButton />
        </InvestorDocProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
