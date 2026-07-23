import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { DnevnikRadaStroja } from './pages/DnevnikRadaStroja';
import { ManageStrojevi } from './pages/ManageStrojevi';
import { ManageGradilista } from './pages/ManageGradilista';
import { ManageKorisnici } from './pages/ManageKorisnici';
import { DnevniciRada } from './pages/DnevniciRada';
import { OvjereTankiranja } from './pages/OvjereTankiranja';
import { PotvrdeRada } from './pages/PotvrdeRada';
import { MojiDnevnici } from './pages/MojiDnevnici';
import { Izvjestaji } from './pages/Izvjestaji';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dnevnik-rada-stroja"
            element={
              // Admins file logs too; only fuel verifiers are kept out.
              <ProtectedRoute roles={['user', 'admin', 'superadmin']} allow={(u) => !u.gorivo}>
                <DnevnikRadaStroja />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dnevnik-rada-stroja/:id"
            element={
              // Admins file logs too; only fuel verifiers are kept out.
              <ProtectedRoute roles={['user', 'admin', 'superadmin']} allow={(u) => !u.gorivo}>
                <DnevnikRadaStroja />
              </ProtectedRoute>
            }
          />
          <Route
            path="/moji-dnevnici"
            element={
              <ProtectedRoute allow={(u) => !u.gorivo}>
                <MojiDnevnici />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ovjere"
            element={
              <ProtectedRoute>
                <OvjereTankiranja />
              </ProtectedRoute>
            }
          />
          <Route
            path="/potvrde"
            element={
              <ProtectedRoute>
                <PotvrdeRada />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/strojevi"
            element={
              <ProtectedRoute roles={['admin', 'superadmin']}>
                <ManageStrojevi />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/gradilista"
            element={
              <ProtectedRoute roles={['admin', 'superadmin']}>
                <ManageGradilista />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/dnevnici"
            element={
              <ProtectedRoute roles={['admin', 'superadmin']}>
                <DnevniciRada />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/izvjestaji"
            element={
              <ProtectedRoute roles={['admin', 'superadmin']}>
                <Izvjestaji />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/korisnici"
            element={
              <ProtectedRoute roles={['admin', 'superadmin']}>
                <ManageKorisnici />
              </ProtectedRoute>
            }
          />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
