import { Navigate, Route, Routes } from 'react-router-dom'
import { isConfigured } from './lib/supabase'
import Protected from './auth/Protected'
import Layout from './components/Layout'
import Login from './pages/Login'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Dashboard from './pages/Dashboard'
import Settings from './pages/Settings'
import ConfigMissing from './pages/ConfigMissing'
import Patients from './pages/Patients'
import PatientForm from './pages/PatientForm'
import PatientProfile from './pages/PatientProfile'
import PatientCardPage from './pages/PatientCardPage'
import Consultations from './pages/Consultations'
import ConsultationEditor from './pages/ConsultationEditor'
import ConsultationView from './pages/ConsultationView'
import Medicines from './pages/Medicines'
import { PrescriptionsList, PrescriptionView } from './pages/Prescriptions'
import { BillingList, BillView } from './pages/Billing'
import FollowUps from './pages/FollowUps'
import Reports from './pages/Reports'
import Activity from './pages/Activity'

export default function App() {
  if (!isConfigured) return <ConfigMissing />
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<Protected />}>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="patients" element={<Patients />} />
          <Route path="patients/new" element={<PatientForm />} />
          <Route path="patients/:id" element={<PatientProfile />} />
          <Route path="patients/:id/edit" element={<PatientForm />} />
          <Route path="patients/:id/card" element={<PatientCardPage />} />
          <Route path="patient-history" element={<Patients history />} />
          <Route path="patient-history/:id" element={<PatientProfile />} />
          <Route path="consultations" element={<Consultations />} />
          <Route path="consultations/new" element={<ConsultationEditor />} />
          <Route path="consultations/:id" element={<ConsultationEditor />} />
          <Route path="consultations/:id/view" element={<ConsultationView />} />
          <Route path="medicines" element={<Medicines />} />
          <Route path="prescriptions" element={<PrescriptionsList />} />
          <Route path="prescriptions/:id" element={<PrescriptionView />} />
          <Route path="billing" element={<BillingList />} />
          <Route path="billing/:id" element={<BillView />} />
          <Route path="follow-ups" element={<FollowUps />} />
          <Route path="reports" element={<Reports />} />
          <Route path="activity" element={<Activity />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
