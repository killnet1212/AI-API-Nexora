/**
 * Тарифы провайдеров — ориентировочные цены за 1 млн токенов (USD).
 * Источник: официальная документация провайдеров (проверено 25.12.2026).
 * Цены приблизительные и могут измениться — перед оплатой смотрите
 * официальные тарифы. Отмеченные «бесплатно» провайдеры имеют
 * бесплатный тариф / без ключа / локальный режим.
 */
export interface ProviderPrice {
  pricingModel: 'free' | 'paid' | 'local';
  input?: number; // USD за 1M токенов входных
  output?: number; // USD за 1M токенов выходных
  note?: string;
  freeKeyUrl?: string; // ссылка для получения бесплатного ключа
}

export const PROVIDER_PRICES: Record<string, ProviderPrice> = {
  pollinations: { pricingModel: 'free', note: 'Без ключа — полностью бесплатно' },
  openai: { pricingModel: 'paid', input: 2.5, output: 10, note: 'По текущим ценам OpenAI; актуальные — на сайте' },
  anthropic: { pricingModel: 'paid', input: 3, output: 15, note: 'Claude Sonnet 4 — ориентировочно' },
  gemini: { pricingModel: 'free', input: 0, output: 0, note: 'Бесплатный тариф до лимита квоты (Google AI Studio)', freeKeyUrl: 'https://aistudio.google.com/app/apikey' },
  deepseek: { pricingModel: 'paid', input: 0.27, output: 1.1, note: 'Ориентировочно по официальной таблице' },
  xai: { pricingModel: 'paid', input: 5, output: 25, note: 'Ориентировочно; актуальные — на docs.x.ai' },
  mistral: { pricingModel: 'paid', input: 2, output: 6, note: 'Mistral Large; Small — дешевле' },
  'mistral-hosted': { pricingModel: 'paid', input: 2, output: 6, note: 'Le Platforme (Mistral)' },
  qwen: { pricingModel: 'paid', input: 1.5, output: 3, note: 'Qwen-Max ориентировочно; бесплатный квота — на DashScope' },
  cohere: { pricingModel: 'paid', input: 3, output: 15, note: 'Command R+ ориентировочно' },
  perplexity: { pricingModel: 'paid', input: 1, output: 5, note: 'Ориентировочно' },
  groq: {
    pricingModel: 'free',
    input: 0,
    output: 0,
    note: 'Бесплатный тариф (до ~1000 запросов/день). Ключ: console.groq.com',
    freeKeyUrl: 'https://console.groq.com/keys',
  },
  together: { pricingModel: 'paid', input: 1.5, output: 3, note: 'Ориентировочно' },
  fireworks: { pricingModel: 'paid', input: 1.1, output: 4.5, note: 'Ориентировочно' },
  cerebras: {
    pricingModel: 'free',
    input: 0,
    output: 0,
    note: 'Бесплатный Tier API с высокими лимитами',
    freeKeyUrl: 'https://cloud.cerebras.ai/platform/keys',
  },
  huggingface: { pricingModel: 'paid', note: 'Ориентировочно; Inf. API зависит от модели' },
  openrouter: {
    pricingModel: 'free',
    input: 0,
    output: 0,
    note: 'Бесплатные модели (:free) без ключа-списка',
    freeKeyUrl: 'https://openrouter.ai/keys',
  },
  nvidia: { pricingModel: 'paid', note: 'По тарифам NVIDIA NIM' },
  azure: { pricingModel: 'paid', note: 'По тарифам Azure OpenAI — с учётом region' },
  bedrock: { pricingModel: 'paid', note: 'По тарифам AWS Bedrock — по моделям' },
  moonshot: { pricingModel: 'paid', input: 1, output: 2, note: 'Moonshot / Kimi ориентировочно' },
  zhipu: { pricingModel: 'paid', note: 'По тарифам Z.ai (GLM)' },
  yandex: { pricingModel: 'paid', note: 'По тарифам YandexGPT' },
  sambanova: {
    pricingModel: 'free',
    input: 0,
    output: 0,
    note: 'Бесплатный Tier',
    freeKeyUrl: 'https://cloud.sambanova.ai/api-key',
  },
  deepinfra: { pricingModel: 'paid', note: 'По тарифам DeepInfra' },
  nebius: { pricingModel: 'paid', note: 'По тарифам Nebius' },
  replicate: { pricingModel: 'paid', note: 'По тарифам Replicate' },
  venice: { pricingModel: 'paid', note: 'По тарифам Venice AI' },
  minimax: { pricingModel: 'paid', note: 'По тарифам MiniMax' },
  qianfan: { pricingModel: 'paid', note: 'По тарифам Baidu Qianfan' },
  hyperbolic: { pricingModel: 'paid', note: 'По тарифам Hyperbolic' },
  siliconflow: {
    pricingModel: 'free',
    input: 0,
    output: 0,
    note: 'Бесплатная квота на SiliconFlow',
    freeKeyUrl: 'https://cloud.siliconflow.cn/me/apikey',
  },
  volcengine: { pricingModel: 'paid', note: 'По тарифам Volcengine' },
  lmstudio: { pricingModel: 'local', note: 'Локально — без оплаты' },
  vllm: { pricingModel: 'local', note: 'Локально — без оплаты' },
  localai: { pricingModel: 'local', note: 'Локально — без оплаты' },
  local: { pricingModel: 'local', note: 'Локально (Ollama и др.) — без оплаты' },
};

/** Некоторые ключи Pollinations/lmstudio и т.п. не требуют ключа. */
export function isKeyless(providerId: string): boolean {
  const p = PROVIDER_PRICES[providerId];
  return p?.pricingModel === 'free' || p?.pricingModel === 'local';
}
