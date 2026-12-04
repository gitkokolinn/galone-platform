import { useSyncExternalStore } from 'react';
import my from './locales/my.json';
import ch from './locales/ch.json';

export type AppLanguage = 'my' | 'ch';
const EVENT = 'galone:language';
let memoryLanguage: AppLanguage = 'my';
let memoryLanguageSelected = false;
export function hasSelectedLanguage(): boolean {
  try { const saved = localStorage.getItem('language'); return saved === 'ch' || saved === 'my' || memoryLanguageSelected; } catch { return memoryLanguageSelected; }
}
export function getLanguage(): AppLanguage {
  try { const saved = localStorage.getItem('language'); return saved === 'ch' || saved === 'my' ? saved : memoryLanguage; } catch { return memoryLanguage; }
}
export function setLanguage(language: AppLanguage) {
  if (language !== 'my' && language !== 'ch') return;
  memoryLanguage = language;
  memoryLanguageSelected = true;
  try { localStorage.setItem('language', language); } catch { /* Storage can be unavailable in private mode. */ }
  document.documentElement.lang = language === 'ch' ? 'zh-CN' : 'my';
  window.dispatchEvent(new Event(EVENT));
}
const subscribe = (notify: () => void) => {
  window.addEventListener(EVENT, notify);
  window.addEventListener('storage', notify);
  return () => { window.removeEventListener(EVENT, notify); window.removeEventListener('storage', notify); };
};
export function useLanguage(): [AppLanguage, typeof setLanguage] {
  return [useSyncExternalStore(subscribe, getLanguage, () => 'my'), setLanguage];
}
export function useHasSelectedLanguage() {
  return useSyncExternalStore(subscribe, hasSelectedLanguage, () => false);
}
export function translate(key: string, language: AppLanguage = getLanguage()): string {
  const dictionary = (language === 'ch' ? ch : my) as Record<string, string>;
  return dictionary[key] ?? (language === 'ch' ? '暂无信息' : 'မရရှိသေးပါ');
}
export function wholeKyat(amount:unknown) {
  const value=Number(amount||0);return Math.trunc(Number.isFinite(value)?value:0).toLocaleString('en-US');
}
export function formatMoney(amount: number, language: AppLanguage = getLanguage()) {
  return `${wholeKyat(amount)} ${translate('currency_short', language)}`;
}
export function formatDate(value: string | number | Date, mode: 'date' | 'time' | 'datetime' = 'datetime') {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return translate('no_record');
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Yangon', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23',numberingSystem:'latn'}).formatToParts(date);
  const part = (name: string) => parts.find(item => item.type === name)?.value ?? '';
  const time = `${part('hour')}:${part('minute')}`;
  const day = getLanguage() === 'ch' ? `${part('year')}年${part('month')}月${part('day')}日` : `${part('year')}/${part('month')}/${part('day')}`;
  const result = mode === 'time' ? time : mode === 'date' ? day : `${day} ${time}`;
  return result;
}

const animals = [
  ['tiger', 'ကျား', '虎'], ['elephant', 'ဆင်', '象'], ['fish', 'ငါး', '鱼'],
  ['tortoise', 'လိပ်', '龟'], ['chicken', 'ကြက်', '鸡'], ['shrimp', 'ပုဇွန်', '虾'],
];
export function animalLabel(value: string, language = getLanguage()) {
  const name = String(value ?? '');
  if (name.toLowerCase() === 'refund') return translate('refund', language);
  const normalized = name.toLowerCase() === 'turtle' ? 'tortoise' : name.toLowerCase();
  const animal = animals.find(values => values.includes(normalized));
  return animal ? animal[language === 'ch' ? 2 : 1] : name;
}
export function readableError(value: unknown, fallback: string, language = getLanguage()) {
  const text = typeof value === 'string' ? value : '';
  return (language === 'ch' ? /[\u4e00-\u9fff]/ : /[\u1000-\u109f]/).test(text) ? text : fallback;
}

export function englishDigits(text: string) { return text.replace(/[၀-၉]/g,char=>String(char.charCodeAt(0)-0x1040)); }

export function moneyWording(text: string) { return englishDigits(text).replaceAll('ငွေဖြည့်','ငွေသွင်း').replaceAll('ငွေဖြည့်','ငွေသွင်း'); }
