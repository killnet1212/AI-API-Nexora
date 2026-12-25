import { Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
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
  return (
    <Routes>
      <Route element={<AppLayout />}>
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
