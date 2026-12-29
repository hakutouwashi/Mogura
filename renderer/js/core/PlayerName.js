export const UNREGISTERED_NAME = '未登録';

export function normalizePlayerName(value) {
  if (typeof value !== 'string') throw new Error('名前を入力してください');
  const name = value.trim();
  if (!name) throw new Error('名前を入力してください');
  if (Array.from(name).length > 20) throw new Error('名前は20文字以内で入力してください');
  return name;
}
