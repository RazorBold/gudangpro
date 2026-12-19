import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { ArrowDownToLine, BarChart3, Boxes, History, House, LogOut, Menu, Settings, Truck, X } from 'lucide-react';
import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import { api } from './api.js';
import { ToastProvider } from './ui.jsx';
import { PERAN, UserCtx, useUser } from './user.js';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import NotaList from './pages/NotaList.jsx';
import NotaForm from './pages/NotaForm.jsx';
import NotaDetail from './pages/NotaDetail.jsx';
import Tugas from './pages/Tugas.jsx';
import { BarangMasuk, Stok } from './pages/Stok.jsx';
import Riwayat from './pages/Riwayat.jsx';
import Laporan from './pages/Laporan.jsx';
import Pengaturan from './pages/Pengaturan.jsx';


const MENU = [
  ['/', 'Dashboard', House],
  ['/nota', 'Nota & Pengiriman', Truck],
  ['/stok', 'Stok Barang', Boxes],
  ['/barang-masuk', 'Barang Masuk', ArrowDownToLine],
  ['/riwayat', 'Riwayat Barang', History],
  ['/laporan', 'Laporan', BarChart3, ['pemilik', 'admin']],
  ['/pengaturan', 'Pengaturan', Settings, ['pemilik']],
];

function Shell({ onLogout }) {
  const user = useUser(), [open, setOpen] = useState(false), loc = useLocation();
  const driverOnly = user.roles.every((r) => r === 'supir');
  const menu = driverOnly ? [['/', 'Tugas Saya', Truck]] : [...MENU, ...(user.roles.includes('supir') ? [['/tugas', 'Tugas Saya', Truck]] : [])].filter((m) => !m[3] || m[3].some((r) => user.roles.includes(r)));
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  return (
    <div className="shell">
      <a className="skip" href="#isi">Langsung ke isi</a>
      <aside className={open ? 'side open' : 'side'}>
        <div className="brand">
          <img src="/icon.svg" alt="" width="38" height="38" /><span>GudangPro</span>
          <button type="button" className="icon-btn menu-btn" aria-expanded={open} aria-controls="menu" aria-label={open ? 'Tutup menu' : 'Buka menu'} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
        </div>
        <div className="side-body" id="menu">
          <nav aria-label="Menu utama">
            {menu.map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === '/'}><Icon size={21} aria-hidden="true" />{label}</NavLink>)}
          </nav>
          <div className="who">
            <div><strong>{user.name}</strong><span>{user.roles.map((r) => PERAN[r]).join(', ')}</span></div>
            <button type="button" className="icon-btn" aria-label="Keluar" title="Keluar" onClick={onLogout}><LogOut size={19} /></button>
          </div>
        </div>
      </aside>
      <main id="isi" tabIndex={-1}><Outlet /></main>
    </div>
  );
}

function Guard({ roles, children }) {
  const user = useUser();
  return roles.some((r) => user.roles.includes(r)) ? children : <Navigate to="/" replace />;
}
const KANTOR = ['pemilik', 'admin', 'kepala'];

function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    api('/me').then(setUser, () => setUser(null));
    const out = () => setUser(null);
    window.addEventListener('sesi-habis', out);
    return () => window.removeEventListener('sesi-habis', out);
  }, []);
  if (user === undefined) return <div className="boot" aria-busy="true"><img src="/icon.svg" alt="Memuat GudangPro" width="56" /></div>;
  if (!user) return <Login onLogin={setUser} />;
  const logout = () => api('/logout', { method: 'POST' }).catch(() => {}).finally(() => setUser(null));
  const office = (el, roles = KANTOR) => <Guard roles={roles}>{el}</Guard>;
  return (
    <UserCtx.Provider value={user}>
      <Routes>
        <Route element={<Shell onLogout={logout} />}>
          <Route index element={user.roles.every((r) => r === 'supir') ? <Tugas /> : <Dashboard />} />
          <Route path="tugas" element={<Tugas />} />
          <Route path="nota" element={office(<NotaList />)} />
          <Route path="nota/baru" element={office(<NotaForm />)} />
          <Route path="nota/:id" element={<NotaDetail />} />
          <Route path="nota/:id/ubah" element={office(<NotaForm />)} />
          <Route path="stok" element={office(<Stok />)} />
          <Route path="barang-masuk" element={office(<BarangMasuk />)} />
          <Route path="riwayat" element={office(<Riwayat />)} />
          <Route path="laporan" element={office(<Laporan />, ['pemilik', 'admin'])} />
          <Route path="pengaturan" element={office(<Pengaturan />, ['pemilik'])} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </UserCtx.Provider>
  );
}

createRoot(document.getElementById('root')).render(
  <MotionConfig reducedMotion="user"><ToastProvider><BrowserRouter><App /></BrowserRouter></ToastProvider></MotionConfig>,
);
