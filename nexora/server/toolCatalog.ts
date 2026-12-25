/* Fixed official API catalog. No endpoint in this file accepts a user URL. */

export type ToolCategory = 'weather' | 'finance' | 'geo' | 'time' | 'info' | 'dev' | 'media' | 'text' | 'extra';
export type ToolAuth = 'none' | 'bearer' | 'header' | 'query';

export interface ToolParameter {
  type: 'string' | 'number' | 'integer' | 'boolean';
  description?: string;
  enum?: string[];
  min?: number;
  max?: number;
  maxLength?: number;
  pattern?: string;
  format?: string;
}
export interface ToolParameters {
  type: 'object';
  properties: Record<string, ToolParameter>;
  required?: string[];
  additionalProperties?: false;
}
export interface ToolPlan {
  url: string;
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: unknown;
}
export interface ToolDefinition {
  id: string;
  name: string;
  category: ToolCategory;
  description: string;
  site: string;
  docs: string;
  origin: string;
  origins: string[];
  pathPrefix: string;
  auth: ToolAuth;
  requiresKey: boolean;
  optionalKey?: boolean;
  implemented: boolean;
  parameters: ToolParameters;
  testArgs: Record<string, unknown>;
  cacheMs: number;
  plan?: (args: any, key?: string) => ToolPlan | Promise<ToolPlan>;
}

const schema = (properties: Record<string, ToolParameter>, required: string[] = []): ToolParameters => ({
  type: 'object', properties, required, additionalProperties: false,
});
const str = (description: string, extra: Partial<ToolParameter> = {}): ToolParameter => ({ type: 'string', description, ...extra });
const num = (description: string, extra: Partial<ToolParameter> = {}): ToolParameter => ({ type: 'number', description, ...extra });
const int = (description: string, extra: Partial<ToolParameter> = {}): ToolParameter => ({ type: 'integer', description, ...extra });

function url(origin: string, pathname: string, params: Record<string, string | number | undefined> = {}): string {
  const u = new URL(origin + pathname);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') u.searchParams.set(k, String(v));
  return u.toString();
}
function plan(origin: string, pathname: string, build: (args: any, key?: string) => { path: string; params?: Record<string, string | number | undefined>; method?: 'GET' | 'POST'; body?: unknown; headers?: Record<string, string> }) {
  return (args: any, key?: string): ToolPlan => {
    const p = build(args, key);
    return { url: url(origin, p.path, p.params), method: p.method || 'GET', headers: p.headers, body: p.body };
  };
}
function make(
  id: string, name: string, category: ToolCategory, origin: string, pathPrefix: string,
  description: string, site: string, docs: string, parameters: ToolParameters,
  testArgs: Record<string, unknown>, build: Parameters<typeof plan>[2],
  opts: Partial<ToolDefinition> = {},
): ToolDefinition {
  return {
    id, name, category, description, site, docs, origin, origins: [origin], pathPrefix,
    auth: 'none', requiresKey: false, implemented: true, parameters, testArgs, cacheMs: 60000,
    ...opts, plan: opts.plan || plan(origin, pathPrefix, build),
  };
}
function pending(
  id: string, name: string, category: ToolCategory, description: string, site: string, docs: string,
  origin: string, requiresKey = true, auth: ToolAuth = 'header',
): ToolDefinition {
  return {
    id, name, category, description, site, docs, origin, origins: [origin], pathPrefix: '/',
    auth, requiresKey, implemented: false, parameters: schema({}), testArgs: {}, cacheMs: 0,
  };
}

async function geocode(city: string): Promise<{ latitude: number; longitude: number }> {
  const u = url('https://geocoding-api.open-meteo.com', '/v1/search', { name: city, count: 1, language: 'en', format: 'json' });
  const r = await fetch(u, { signal: AbortSignal.timeout(10000), redirect: 'manual' });
  if (!r.ok) throw new Error(`Geocoding Open-Meteo: HTTP ${r.status}`);
  const j: any = await r.json();
  const place = j.results?.[0];
  if (!place) throw new Error('Город не найден');
  return { latitude: Number(place.latitude), longitude: Number(place.longitude) };
}
function weatherPlan(air = false) {
  return async (args: any): Promise<ToolPlan> => {
    const point = args.city ? await geocode(String(args.city)) : { latitude: args.latitude, longitude: args.longitude };
    if (air) return {
      url: url('https://air-quality-api.open-meteo.com', '/v1/air-quality', {
        latitude: point.latitude, longitude: point.longitude,
        current: 'european_aqi,pm2_5,pm10,ozone', timezone: 'auto',
      }),
    };
    return {
      url: url('https://api.open-meteo.com', '/v1/forecast', {
        latitude: point.latitude, longitude: point.longitude,
        current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
        daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
        timezone: 'auto', forecast_days: 3,
      }),
    };
  };
}

const weatherArgs = schema({
  city: str('Город; если указан, координаты не нужны', { maxLength: 80 }),
  latitude: num('Широта, если город не указан', { min: -90, max: 90 }),
  longitude: num('Долгота, если город не указан', { min: -180, max: 180 }),
});

export const TOOL_CATALOG: ToolDefinition[] = [
  // Weather / environment (4)
  make('open-meteo', 'Open-Meteo', 'weather', 'https://api.open-meteo.com', '/v1/forecast',
    'Погода по городу или координатам: температура, влажность, ветер и осадки.',
    'https://open-meteo.com/', 'https://open-meteo.com/en/docs', weatherArgs,
    { city: 'Amsterdam' }, () => ({ path: '/v1/forecast' }), { plan: weatherPlan() }),
  make('openweather', 'OpenWeather', 'weather', 'https://api.openweathermap.org', '/data/2.5/weather',
    'Текущая погода OpenWeather по городу. Для запуска нужен API-ключ.',
    'https://openweathermap.org/', 'https://openweathermap.org/api',
    schema({ q: str('Название города', { maxLength: 120 }) }, ['q']), { q: 'London' },
    (a, key) => ({ path: '/data/2.5/weather', params: { q: a.q, appid: key || '', units: 'metric' } }),
    { auth: 'query', requiresKey: true, cacheMs: 300000 }),
  make('air-quality', 'Air Quality API', 'weather', 'https://air-quality-api.open-meteo.com', '/v1/air-quality',
    'Качество воздуха Open-Meteo: European AQI, PM2.5, PM10 и озон.',
    'https://open-meteo.com/', 'https://open-meteo.com/en/docs/air-quality-api', weatherArgs,
    { city: 'Amsterdam' }, () => ({ path: '/v1/air-quality' }), { plan: weatherPlan(true) }),
  make('usgs', 'USGS Earthquakes', 'weather', 'https://earthquake.usgs.gov', '/fdsnws/event/1/query',
    'Последние землетрясения в GeoJSON от USGS.',
    'https://earthquake.usgs.gov/', 'https://earthquake.usgs.gov/fdsnws/event/1/',
    schema({ limit: int('Количество событий', { min: 1, max: 10 }) }), { limit: 3 },
    (a) => ({ path: '/fdsnws/event/1/query', params: { format: 'geojson', limit: a.limit || 3, orderby: 'time' } })),

  // Finance (3)
  make('frankfurter', 'Frankfurter', 'finance', 'https://api.frankfurter.dev', '/v2/rate',
    'Курсы валют по официальным источникам Frankfurter.',
    'https://frankfurter.dev/', 'https://frankfurter.dev/docs',
    schema({ base: str('Базовая валюта', { enum: ['USD', 'EUR', 'GBP', 'RUB', 'CNY'], maxLength: 3 }), quote: str('Валюта котировки', { enum: ['USD', 'EUR', 'GBP', 'RUB', 'CNY'], maxLength: 3 }) }, ['base', 'quote']),
    { base: 'USD', quote: 'EUR' },
    (a) => ({ path: `/v2/rate/${String(a.base).toUpperCase()}/${String(a.quote).toUpperCase()}` })),
  pending('exchangerate', 'ExchangeRate-API', 'finance', 'Курсы валют ExchangeRate-API. Требуется личный API-ключ.', 'https://www.exchangerate-api.com/', 'https://www.exchangerate-api.com/docs', 'https://v6.exchangerate-api.com'),
  make('coingecko', 'CoinGecko', 'finance', 'https://api.coingecko.com', '/api/v3/simple/price',
    'Цена криптовалют в выбранной фиатной валюте.',
    'https://www.coingecko.com/', 'https://www.coingecko.com/en/api',
    schema({ id: str('Идентификатор монеты', { enum: ['bitcoin', 'ethereum', 'solana'], maxLength: 40 }), vs: str('Фиатная валюта', { enum: ['usd', 'eur', 'rub'], maxLength: 3 }) }, ['id', 'vs']),
    { id: 'bitcoin', vs: 'usd' }, (a, key) => ({
      path: '/api/v3/simple/price', params: { ids: a.id, vs_currencies: a.vs },
      headers: key ? { 'x-cg-demo-api-key': key } : undefined,
    }), { auth: 'header', optionalKey: true, cacheMs: 30000 }),

  // Geography / maps (4)
  pending('restcountries', 'REST Countries', 'geo', 'Старый открытый endpoint REST Countries устарел; для актуального API нужен ключ.', 'https://restcountries.com/', 'https://restcountries.com/docs', 'https://restcountries.com'),
  make('nominatim', 'Nominatim', 'geo', 'https://nominatim.openstreetmap.org', '/search',
    'Геокодинг OpenStreetMap: поиск места по названию.',
    'https://nominatim.openstreetmap.org/', 'https://nominatim.org/release-docs/latest/api/Search/',
    schema({ q: str('Название места', { maxLength: 120 }), limit: int('Количество результатов', { min: 1, max: 5 }) }, ['q']),
    { q: 'Amsterdam', limit: 3 }, (a) => ({ path: '/search', params: { q: a.q, format: 'jsonv2', limit: a.limit || 3 } }), { cacheMs: 300000 }),
  pending('openstreetmap', 'OpenStreetMap', 'geo', 'Прямой API OpenStreetMap ещё не подключён; Nominatim уже доступен.', 'https://www.openstreetmap.org/', 'https://wiki.openstreetmap.org/wiki/API_v0.6', 'https://api.openstreetmap.org', false, 'none'),
  pending('geodb', 'GeoDB Cities', 'geo', 'Поиск городов GeoDB Cities. Требуется API-ключ.', 'https://www.geo-db.com/', 'https://www.geo-db.com/api', 'https://www.geo-db.com'),

  // Date / time (4)
  pending('timeapi', 'TimeAPI', 'time', 'TimeAPI временно недоступен (проверка вернула HTTP 502); карточка не имитирует подключение.', 'https://timeapi.io/', 'https://timeapi.io/swagger', 'https://timeapi.io', false, 'none'),
  pending('worldtimeapi', 'WorldTimeAPI', 'time', 'WorldTimeAPI не прошёл проверку TLS; интеграция отключена до исправления endpoint.', 'https://worldtimeapi.org/', 'https://worldtimeapi.org/pages/timezone', 'https://worldtimeapi.org', false, 'none'),
  make('nager', 'Nager.Date', 'time', 'https://nagerholidays.com', '/api/v4/Holidays',
    'Публичные праздники по стране и году.',
    'https://nagerholidays.com/', 'https://nagerholidays.com/api',
    schema({ country: str('Код страны ISO 3166-1 alpha-2', { enum: ['NL', 'FI', 'RU', 'US', 'DE'], maxLength: 2 }), year: int('Год', { min: 2020, max: 2030 }) }, ['country', 'year']),
    { country: 'NL', year: 2026 }, (a) => ({ path: `/api/v4/Holidays/${String(a.country).toUpperCase()}/${a.year}` }), { cacheMs: 86400000 }),
  make('sunrise-sunset', 'Sunrise-Sunset', 'time', 'https://api.sunrise-sunset.org', '/json',
    'Восход и закат солнца для координат.',
    'https://sunrise-sunset.org/', 'https://sunrise-sunset.org/api',
    schema({ latitude: num('Широта', { min: -90, max: 90 }), longitude: num('Долгота', { min: -180, max: 180 }) }, ['latitude', 'longitude']),
    { latitude: 52.37, longitude: 4.9 }, (a) => ({ path: '/json', params: { lat: a.latitude, lng: a.longitude, formatted: 0 } }), { cacheMs: 3600000 }),

  // Information / search (5)
  make('wikipedia', 'Wikipedia', 'info', 'https://en.wikipedia.org', '/w/api.php',
    'Поиск статей Википедии через официальный MediaWiki API.',
    'https://www.wikipedia.org/', 'https://www.mediawiki.org/wiki/API:Main_page',
    schema({ q: str('Поисковый запрос', { maxLength: 120 }), limit: int('Количество результатов', { min: 1, max: 5 }) }, ['q']),
    { q: 'Paris', limit: 3 }, (a) => ({ path: '/w/api.php', params: { action: 'query', list: 'search', srsearch: a.q, format: 'json', utf8: 1, srlimit: a.limit || 3 } }), { cacheMs: 300000 }),
  make('wikidata', 'Wikidata', 'info', 'https://www.wikidata.org', '/w/api.php',
    'Поиск сущностей Wikidata по названию.',
    'https://www.wikidata.org/', 'https://www.mediawiki.org/wiki/API:Main_page',
    schema({ q: str('Название сущности', { maxLength: 120 }), limit: int('Количество результатов', { min: 1, max: 5 }) }, ['q']),
    { q: 'Paris', limit: 3 }, (a) => ({ path: '/w/api.php', params: { action: 'wbsearchentities', search: a.q, language: 'en', format: 'json', limit: a.limit || 3 } }), { cacheMs: 300000 }),
  pending('hackernews', 'Hacker News', 'info', 'Поиск Hacker News ещё не подключён; используется только официальный API, без подмены данными.', 'https://news.ycombinator.com/', 'https://github.com/HackerNews/API', 'https://hacker-news.firebaseio.com', false, 'none'),
  make('openlibrary', 'Open Library', 'info', 'https://openlibrary.org', '/search.json',
    'Поиск книг и авторов в Open Library.',
    'https://openlibrary.org/', 'https://openlibrary.org/dev/docs/api/search',
    schema({ q: str('Название, автор или запрос', { maxLength: 120 }), limit: int('Количество книг', { min: 1, max: 5 }) }, ['q']),
    { q: 'harry potter', limit: 3 }, (a) => ({ path: '/search.json', params: { q: a.q, limit: a.limit || 3, fields: 'key,title,author_name,first_publish_year' } }), { cacheMs: 300000 }),
  pending('gnews', 'GNews', 'info', 'Поиск новостей GNews. Требуется API-ключ.', 'https://gnews.io/', 'https://gnews.io/docs', 'https://gnews.io'),

  // Development (4)
  make('github', 'GitHub', 'dev', 'https://api.github.com', '/repos',
    'Публичная информация о репозитории GitHub. Ключ повышает лимит.',
    'https://github.com/', 'https://docs.github.com/en/rest/repos/repos',
    schema({ owner: str('Владелец репозитория', { pattern: '^[A-Za-z0-9_.-]+$', maxLength: 100 }), repo: str('Название репозитория', { pattern: '^[A-Za-z0-9_.-]+$', maxLength: 100 }) }, ['owner', 'repo']),
    { owner: 'octocat', repo: 'Hello-World' }, (a, key) => ({
      path: `/repos/${encodeURIComponent(a.owner)}/${encodeURIComponent(a.repo)}`,
      headers: { Accept: 'application/vnd.github+json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    }), { auth: 'bearer', optionalKey: true, cacheMs: 300000 }),
  make('npm', 'NPM', 'dev', 'https://registry.npmjs.org', '/',
    'Метаданные и версии пакета npm.',
    'https://www.npmjs.com/', 'https://github.com/npm/registry/blob/master/doc/registries/NPM Registry API.md',
    schema({ package: str('Имя пакета npm', { pattern: '^[a-zA-Z0-9@._/-]+$', maxLength: 214 }) }, ['package']),
    { package: 'react' }, (a) => ({ path: `/${encodeURIComponent(a.package)}/latest` }), { cacheMs: 300000 }),
  make('pypi', 'PyPI', 'dev', 'https://pypi.org', '/pypi',
    'Метаданные пакета Python PyPI.',
    'https://pypi.org/', 'https://warehouse.pypa.io/api-reference/json.html',
    schema({ package: str('Имя пакета Python', { pattern: '^[A-Za-z0-9_.-]+$', maxLength: 214 }) }, ['package']),
    { package: 'requests' }, (a) => ({ path: `/pypi/${encodeURIComponent(a.package)}/json` }), { cacheMs: 300000 }),
  make('stackexchange', 'Stack Exchange', 'dev', 'https://api.stackexchange.com', '/2.3/search/advanced',
    'Поиск вопросов Stack Overflow.',
    'https://stackexchange.com/', 'https://api.stackexchange.com/docs/search',
    schema({ q: str('Поисковый запрос', { maxLength: 120 }), limit: int('Количество вопросов', { min: 1, max: 5 }) }, ['q']),
    { q: 'react', limit: 3 }, (a) => ({ path: '/2.3/search/advanced', params: { order: 'desc', sort: 'relevance', q: a.q, site: 'stackoverflow', pagesize: a.limit || 3 } }), { cacheMs: 300000 }),

  // Media (5)
  pending('pexels', 'Pexels', 'media', 'Поиск фотографий Pexels. Требуется API-ключ.', 'https://www.pexels.com/', 'https://www.pexels.com/api/', 'https://api.pexels.com'),
  pending('pixabay', 'Pixabay', 'media', 'Поиск изображений Pixabay. Требуется API-ключ.', 'https://pixabay.com/', 'https://pixabay.com/api/docs/', 'https://pixabay.com'),
  pending('unsplash', 'Unsplash', 'media', 'Поиск фотографий Unsplash. Требуется API-ключ.', 'https://unsplash.com/', 'https://unsplash.com/developers', 'https://api.unsplash.com'),
  pending('tmdb', 'TMDB', 'media', 'Каталог фильмов TMDB. Требуется API-ключ.', 'https://www.themoviedb.org/', 'https://developer.themoviedb.org/', 'https://api.themoviedb.org'),
  make('itunes', 'iTunes', 'media', 'https://itunes.apple.com', '/search',
    'Поиск музыки, фильмов и подкастов в iTunes Search API.',
    'https://www.apple.com/itunes/', 'https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/',
    schema({ term: str('Поисковый запрос', { maxLength: 120 }), limit: int('Количество результатов', { min: 1, max: 5 }) }, ['term']),
    { term: 'daft punk', limit: 3 }, (a) => ({ path: '/search', params: { term: a.term, entity: 'song', limit: a.limit || 3 } }), { cacheMs: 300000 }),

  // Text / languages (3)
  pending('libretranslate', 'LibreTranslate', 'text', 'Перевод LibreTranslate. Требуется ключ или self-hosted endpoint; произвольные адреса не принимаются.', 'https://libretranslate.com/', 'https://libretranslate.com/docs', 'https://libretranslate.com'),
  make('languagetool', 'LanguageTool', 'text', 'https://api.languagetool.org', '/v2/check',
    'Проверка грамматики и стиля через публичный LanguageTool API.',
    'https://languagetool.org/', 'https://dev.languagetool.org/http-api',
    schema({ text: str('Текст для проверки', { maxLength: 2000 }), language: str('Код языка', { enum: ['en-US', 'ru-RU', 'de-DE', 'fr-FR'], maxLength: 10 }) }, ['text', 'language']),
    { text: 'This is test', language: 'en-US' }, (a) => ({ path: '/v2/check', params: { text: a.text, language: a.language } }), { cacheMs: 0 }),
  make('dictionary', 'Dictionary API', 'text', 'https://api.dictionaryapi.dev', '/api/v2/entries/en',
    'Словарь английских слов: определения и примеры.',
    'https://dictionaryapi.dev/', 'https://dictionaryapi.dev/',
    schema({ word: str('Английское слово', { pattern: '^[A-Za-z -]+$', maxLength: 80 }) }, ['word']),
    { word: 'hello' }, (a) => ({ path: `/api/v2/entries/en/${encodeURIComponent(a.word)}` }), { cacheMs: 300000 }),

  // Additional (5)
  make('openfood', 'Open Food Facts', 'extra', 'https://world.openfoodfacts.org', '/api/v2/product',
    'Информация о продукте по штрихкоду Open Food Facts.',
    'https://world.openfoodfacts.org/', 'https://openfoodfacts.github.io/openfoodfacts-server-api/',
    schema({ barcode: str('Штрихкод продукта', { pattern: '^[0-9]{8,14}$', maxLength: 14 }) }, ['barcode']),
    { barcode: '3017620422003' }, (a) => ({ path: `/api/v2/product/${encodeURIComponent(a.barcode)}.json` }), { cacheMs: 300000 }),
  make('pokeapi', 'PokeAPI', 'extra', 'https://pokeapi.co', '/api/v2/pokemon',
    'Информация о покемоне по имени или номеру.',
    'https://pokeapi.co/', 'https://pokeapi.co/docs/v2',
    schema({ pokemon: str('Имя или номер покемона', { pattern: '^[a-zA-Z0-9-]+$', maxLength: 40 }) }, ['pokemon']),
    { pokemon: 'pikachu' }, (a) => ({ path: `/api/v2/pokemon/${encodeURIComponent(String(a.pokemon).toLowerCase())}` }), { cacheMs: 300000 }),
  make('dog', 'Dog CEO', 'extra', 'https://dog.ceo', '/api/breeds/image/random',
    'Случайное фото собаки.',
    'https://dog.ceo/dog-api/', 'https://dog.ceo/dog-api/', schema({}), {},
    () => ({ path: '/api/breeds/image/random' }), { cacheMs: 0 }),
  make('cat', 'Cat API', 'extra', 'https://api.thecatapi.com', '/v1/images/search',
    'Случайное изображение кошки.',
    'https://thecatapi.com/', 'https://thecatapi.com/', schema({}), {},
    () => ({ path: '/v1/images/search', params: { limit: 1 } }), { cacheMs: 0 }),
  make('randomuser', 'RandomUser', 'extra', 'https://randomuser.me', '/api/',
    'Случайный тестовый профиль RandomUser; не используйте как реальные данные людей.',
    'https://randomuser.me/', 'https://randomuser.me/documentation', schema({}), {},
    () => ({ path: '/api/', params: { results: 1 } }), { cacheMs: 0 }),
];

export const TOOL_BY_ID = new Map(TOOL_CATALOG.map((t) => [t.id, t]));
export const TOOL_CATEGORIES: { id: ToolCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'Все' }, { id: 'weather', label: 'Погода' }, { id: 'finance', label: 'Финансы' },
  { id: 'geo', label: 'География' }, { id: 'time', label: 'Время' }, { id: 'info', label: 'Информация' },
  { id: 'dev', label: 'Разработка' }, { id: 'media', label: 'Медиа' }, { id: 'text', label: 'Языки' },
  { id: 'extra', label: 'Дополнительно' },
];
