import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { getUser } from './api';
import './styles.css';
import Login from './pages/Login';
import Home from './pages/Home';
import Splash from './pages/Splash';
import Wishlist from './pages/Wishlist';
import ItemPage from './pages/ItemPage';
import Vouchers from './pages/Vouchers';
import Thanks from './pages/Thanks';
import GuestLink from './pages/GuestLink';
import AdminEvent from './pages/AdminEvent';
import ItemForm from './pages/ItemForm';

function Private({ children }: { children: ReactNode }) {
  const loc = useLocation();
  return getUser() ? <>{children}</> : <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/i/:code" element={<Login />} />
        <Route path="/g/:token" element={<GuestLink />} />
        <Route path="/" element={<Private><Home /></Private>} />
        <Route path="/admin" element={<Private><Home /></Private>} />
        <Route path="/e/:eventId" element={<Private><Wishlist /></Private>} />
        <Route path="/e/:eventId/welcome" element={<Private><Splash /></Private>} />
        <Route path="/e/:eventId/item/:itemId" element={<Private><ItemPage /></Private>} />
        <Route path="/e/:eventId/vouchers" element={<Private><Vouchers /></Private>} />
        <Route path="/e/:eventId/thanks" element={<Private><Thanks /></Private>} />
        <Route path="/admin/e/:eventId" element={<Private><AdminEvent /></Private>} />
        <Route path="/admin/e/:eventId/item/:itemId" element={<Private><ItemForm /></Private>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
