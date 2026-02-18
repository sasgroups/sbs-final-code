import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import AdminDashboard from './pages/AdminDashboard';
import AdPlayer from './pages/AdPlayerPage';
import HomePage from './pages/HomePage';
import BaggageCheckPage from './pages/BaggageCheckPage';
import Maintenance from './pages/MaintenancePage';
import LoginPage from './pages/LoginPage';

function App() {
  return (
    <Router>
      {/* AutoKioskSender runs in background on all pages */}
      

      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/ad_player" element={<AdPlayer />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
        <Route path="/baggageCheckPage" element={<BaggageCheckPage />} />
        <Route path="/maintenance" element={<Maintenance />} />
      </Routes>
    </Router>
  );
}

export default App;
