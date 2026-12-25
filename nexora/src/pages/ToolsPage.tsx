import { NavLink, Navigate, useParams } from 'react-router-dom';
import {
  Cpu, Boxes, Server, Newspaper, BookOpen, Activity, Gauge, Sparkles, Brain, Bug, Wrench,
} from 'lucide-react';
import ModelsTab from './tools/ModelsTab';
import ServicesTab from './tools/ServicesTab';
import McpTab from './tools/McpTab';
import NewsTab from './tools/NewsTab';
import GuidesTab from './tools/GuidesTab';
import MonitoringTab from './tools/MonitoringTab';
import BenchmarkTab from './tools/BenchmarkTab';
import PromptsTab from './tools/PromptsTab';
import MemoryTab from './tools/MemoryTab';
import DebugTab from './tools/DebugTab';

const TABS = [
  { id: 'models', label: 'Модели', icon: Cpu },
  { id: 'services', label: 'Сервисы', icon: Boxes },
  { id: 'mcp', label: 'MCP Servers', icon: Server },
  { id: 'news', label: 'Новости AI', icon: Newspaper },
  { id: 'guides', label: 'Гайды', icon: BookOpen },
  { id: 'monitoring', label: 'Мониторинг', icon: Activity },
  { id: 'benchmark', label: 'Бенчмарк', icon: Gauge },
  { id: 'prompts', label: 'Промты', icon: Sparkles },
  { id: 'memory', label: 'Память', icon: Brain },
  { id: 'debug', label: 'Отладка', icon: Bug },
];

export default function ToolsPage() {
  const { tab } = useParams();
  const active = TABS.some((t) => t.id === tab) ? tab! : 'models';

  return (
    <>
      <header className="px-7 pt-6 flex-none">
        <div className="flex items-center gap-3">
          <span
            className="w-11 h-11 rounded-xl grid place-items-center"
            style={{
              background: 'rgba(255,138,30,0.12)',
              border: '1px solid rgba(255,138,30,0.3)',
              color: 'var(--accent)',
            }}
          >
            <Wrench size={22} />
          </span>
          <div>
            <h1 className="text-[30px] font-extrabold tracking-tight leading-none">
              Инструменты
            </h1>
            <p className="text-[13.5px] text-[var(--color-ink-2)] mt-1.5">
              Каталоги, сервисы, мониторинг и мастерская — всё в одном разделе
            </p>
          </div>
        </div>

        <nav className="flex gap-2 mt-5 pb-1 overflow-x-auto">
          {TABS.map((t) => (
            <NavLink
              key={t.id}
              to={`/tools/${t.id}`}
              className={`nx-chip flex-none ${active === t.id ? 'active' : ''}`}
            >
              <t.icon size={14} /> {t.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <div className="flex-1 overflow-y-auto px-7 pb-8 pt-5">
        {active === 'models' && <ModelsTab />}
        {active === 'services' && <ServicesTab />}
        {active === 'mcp' && <McpTab />}
        {active === 'news' && <NewsTab />}
        {active === 'guides' && <GuidesTab />}
        {active === 'monitoring' && <MonitoringTab />}
        {active === 'benchmark' && <BenchmarkTab />}
        {active === 'prompts' && <PromptsTab />}
        {active === 'memory' && <MemoryTab />}
        {active === 'debug' && <DebugTab />}
        {tab && !TABS.some((t) => t.id === tab) && <Navigate to="/tools/models" replace />}
      </div>
    </>
  );
}
