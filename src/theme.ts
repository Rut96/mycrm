export const THEMES = [
  { id: 'navy', name: 'Глубокий синий', desc: 'Тёмно-синий, шрифт Golos Text — сделан для русского интерфейса', sw: ['#0e1626', '#1b2943', '#7cb4ff'] },
  { id: 'graphite', name: 'Графит', desc: 'Нейтральный тёмно-серый без оттенка, IBM Plex Sans с родным ивритом', sw: ['#18191b', '#292a2e', '#8ab4f8'] },
  { id: 'petrol', name: 'Петроль', desc: 'Глубокий сине-зелёный, Manrope', sw: ['#0c1c21', '#173139', '#5fd0c5'] },
  { id: 'ink', name: 'Чернила', desc: 'Почти чёрный синий и тёплый белый текст, Onest + Unbounded', sw: ['#11131a', '#20242f', '#9db8ff'] },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

export function currentTheme(): ThemeId {
  const q = new URLSearchParams(location.search).get('theme');
  const v = q || localStorage.getItem('crm.theme') || 'ink';
  return (THEMES.some((t) => t.id === v) ? v : 'ink') as ThemeId;
}

export function applyTheme(id: ThemeId, persist = false) {
  document.documentElement.dataset.theme = id;
  if (persist) localStorage.setItem('crm.theme', id);
}
