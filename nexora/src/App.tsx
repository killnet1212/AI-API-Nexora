import { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import ErrorBoundary from './components/ui/ErrorBoundary';
import { flushPersist } from './lib/store';
import HomePage from './pages/HomePage';
import ChatPage from './pages/ChatPage';
import ApiManagerPage from './pages/ApiManagerPage';
import ToolsPage from './pages/ToolsPage';
import CodeStudioPage from './pages/CodeStudioPage';
import AgentPage from './pages/AgentPage';
import SecurityPage from './pages/SecurityPage';
import AboutPage from './pages/AboutPage';
import FilesPage from './pages/FilesPage';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  // Explicit flush of persisted state right before the page dies (desktop app)
  useEffect(() => {
    const flush = () => flushPersist();
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
    };
  }, []);

  return (
    <Routes>
      <Route element={<ErrorBoundary label="Приложение временно недоступно"><AppLayout /></ErrorBoundary>}>
        <Route path="/" element={<HomePage />} />
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/api-manager" element={<ApiManagerPage />} />
        <Route path="/tools" element={<ToolsPage />} />
        <Route path="/tools/:tab" element={<ToolsPage />} />
        <Route path="/code" element={<CodeStudioPage />} />
        <Route path="/agent" element={<AgentPage />} />
        <Route path="/security" element={<SecurityPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/files" element={<FilesPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
