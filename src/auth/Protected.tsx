import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { Spinner } from '../components/ui'
import { ClinicProvider } from './ClinicContext'

/** Redirects to /login unless the user is the authorised doctor. (Real enforcement is RLS in the database.) */
export default function Protected() {
  const { loading, session, doctor } = useAuth()
  const loc = useLocation()
  if (loading) return <Spinner full />
  if (!session || !doctor) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  return <ClinicProvider><Outlet /></ClinicProvider>
}
