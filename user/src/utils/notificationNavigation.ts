export type NoticeTab = 'private' | 'bonus' | 'system';
export function openNotifications(tab: NoticeTab = 'private', id?: number, unread = false) {
  window.dispatchEvent(new CustomEvent('galone:open-notifications', {detail: {tab, id, unread}}));
}
export function noticeTab(value: string | null): NoticeTab {
  return value === 'bonus' || value === 'system' ? value : 'private';
}
