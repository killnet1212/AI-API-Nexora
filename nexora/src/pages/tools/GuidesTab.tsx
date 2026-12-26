import { useState } from 'react';
import { BookOpen, ChevronDown, KeyRound, MessageSquare, Code2, Bot, ShieldCheck, Server, Sparkles, Coins } from 'lucide-react';

const GUIDES = [
  {
    id: 'start',
    icon: KeyRound,
    title: 'Быстрый старт: подключение первого ключа',
    steps: [
      'Откройте раздел API Manager в боковом меню.',
      'Нажмите «Подключить» на карточке нужного провайдера (OpenAI, Claude, Gemini, DeepSeek и др.).',
      'Введите название ключа и вставьте секрет из личного кабинета провайдера.',
      'Нажмите «Проверить и сохранить» — Nexora выполнит реальный запрос GET /models и покажет результат.',
      'После успешной проверки модели провайдера появятся в выпадающих списках чата.',
    ],
  },
  {
    id: 'free-keys',
    icon: Coins,
    title: 'Бесплатные API-ключи: как получить и подключить',
    steps: [
      'Pollinations AI — полностью бесплатно, без ключа и без регистрации: https://pollinations.ai (уже включено в приложении как «openai-fast»).',
      'Google Gemini — бесплатный тариф в Google AI Studio: https://aistudio.google.com/app/apikey. Без привязки карты.',
      'Groq — бесплатный тариф (~1000 запросов в день): https://console.groq.com/keys. Ключ начинается с gsk_.',
      'Cerebras — бесплатный tier на cloud.cerebras.ai (быстрый inference): https://cloud.cerebras.ai/platform/keys.',
      'SambaNova — бесплатный Tier: https://cloud.sambanova.ai/api-key.',
      'SiliconFlow (Бесплатная квота): https://cloud.siliconflow.cn/me/apikey.',
      'OpenRouter — бесплатные модели :free (без оплаты и кредита): https://openrouter.ai/keys.',
      'Локальные провайдеры (Ollama, LM Studio, vLLM, LocalAI) — без ключа вообще, используют ваше железо.',
      'Подключение: API Manager → «Подключить» → вставьте ключ → «Проверить и сохранить». Сервер выполнит реальный запрос.',
    ],
  },
  {
    id: 'pricing',
    icon: Sparkles,
    title: 'Тарифы и цены на токены',
    steps: [
      'Откройте API Manager → вкладка «Тарифы» — ориентировочные цены за 1 млн токенов (USD, вход/выход) по всем провайдерам.',
      'Цены приблизительные и могут меняться — всегда сверяйте с официальными тарифами (ссылки на карточках).',
      'Бесплатные провайдеры помечены зелёной плашкай «Бесплатно» — им нужен только ключ, не оплата.',
      'В profile (личный кабинет) можно ввести свои цены за токены — счётчик стоимости будет рассчитываться по вашим цифрам.',
    ],
  },
  {
    id: 'chat',
    icon: MessageSquare,
    title: 'Работа с AI-чатом',
    steps: [
      'Раздел «AI Чат» → «Новый чат» в верхней панели (здесь же история и переименование).',
      'Выберите модель в правой части поля ввода — список группируется по подключённым провайдерам.',
      'Скрепка — прикрепление файла (до 2 МБ), сетка — промты из мастерская, шестерёнка — температура и токены, база — память.',
      'Кнопка отправки работает с Enter, Shift+Enter — новая строка.',
      'Ответ можно скопировать или повторить; ошибки показываются с подробностями.',
    ],
  },
  {
    id: 'code',
    icon: Code2,
    title: 'Code Studio и Live Server',
    steps: [
      'Слева — дерево файлов рабочей области: создание, переименование, удаление.',
      'Центр — редактор с подсветкой синтаксиса, вкладки открытых файлов, Ctrl+S — сохранение.',
      'Снизу — терминал: любые команды выполняются в рабочей области после вашего подтверждения.',
      'Live Server: укажите порт и нажмите «Запустить» — проект откроется в отдельной вкладке с автообновлением.',
      'AI-помощник справа объясняет и правит открытый код через вашу модель.',
    ],
  },
  {
    id: 'agent',
    icon: Bot,
    title: 'Универсальный агент и режим команды',
    steps: [
      'Обычный режим — обычный диалог с моделью и историей задач.',
      'Режим команды — модель получает реальные инструменты: файлы, терминал, память.',
      'Агент сам планирует шаги: читает файлы, пишет изменения, запускает команды — каждый шаг виден в ленте.',
      'Запуск команд агентом управляется разрешением «Команды агента» в Центре безопасности.',
      'Цикл ограничен 8 шагами на задачу для предсказуемости.',
    ],
  },
  {
    id: 'security',
    icon: ShieldCheck,
    title: 'Безопасность API-ключей',
    steps: [
      'Секреты хранятся в файле data/keys.json на сервере — не в localStorage, URL и логах.',
      'В интерфейсе ключи отображаются только в замаскированном виде (sk-1…abcd).',
      'Все запросы к провайдерам идут через сервер Nexora, а не из браузера.',
      'Экспорт данных содержит секреты — обращайтесь с файлом экспорта как с паролем.',
      'Разрешения на команды и запись файлов настраиваются в Центре безопасности.',
    ],
  },
  {
    id: 'mcp',
    icon: Server,
    title: 'MCP Servers: подключение инструментов',
    steps: [
      'Инструменты → MCP Servers → добавьте HTTP-сервер (URL) или stdio (команда).',
      'Нажмите «Проверить» — Nexora выполнит реальный запрос initialize (HTTP) или проверит команду в PATH (stdio).',
      'Статус «доступен» означает, что сервер отвечает на протокол MCP.',
      'Список хранится на сервере и доступен всем сессиям приложения.',
    ],
  },
];

export default function GuidesTab() {
  const [open, setOpen] = useState<string | null>('start');

  return (
    <div className="nx-fade-in max-w-[900px]">
      <div className="mb-4">
        <h2 className="text-[19px] font-bold flex items-center gap-2.5">
          <BookOpen size={19} className="text-[var(--accent)]" /> Гайды
        </h2>
        <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">Структурированные инструкции по платформе</p>
      </div>

      <div className="space-y-3">
        {GUIDES.map((g) => {
          const isOpen = open === g.id;
          return (
            <div key={g.id} className="nx-card overflow-hidden">
              <button
                className="w-full flex items-center gap-3.5 px-5 h-[60px] text-left hover:bg-[rgba(255,255,255,0.03)] transition-colors"
                onClick={() => setOpen(isOpen ? null : g.id)}
              >
                <span
                  className="w-9 h-9 rounded-lg grid place-items-center flex-none"
                  style={{ background: 'rgba(255,138,30,0.12)', border: '1px solid rgba(255,138,30,0.28)', color: 'var(--accent)' }}
                >
                  <g.icon size={17} />
                </span>
                <span className="flex-1 font-semibold text-[14.5px]">{g.title}</span>
                <ChevronDown
                  size={17}
                  className="text-[var(--color-ink-3)] transition-transform"
                  style={{ transform: isOpen ? 'rotate(180deg)' : 'none' }}
                />
              </button>
              {isOpen && (
                <div className="px-5 pb-5 pt-1 nx-fade-in">
                  <ol className="space-y-2.5">
                    {g.steps.map((s, i) => (
                      <li key={i} className="flex gap-3 text-[13.5px] leading-relaxed">
                        <span
                          className="w-5 h-5 rounded-full grid place-items-center text-[11px] font-bold flex-none mt-0.5"
                          style={{ background: 'rgba(255,138,30,0.16)', color: 'var(--accent)' }}
                        >
                          {i + 1}
                        </span>
                        <span className="text-[var(--color-ink-2)]">{s}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
