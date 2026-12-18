// Kiểm tra thư mục data/: báo file lỗi kèm số dòng. Chạy: npm run check-data
import path from 'node:path';
import { DataStore } from '../server/dataStore.ts';

const data = new DataStore(path.resolve(import.meta.dirname, '../data')).load();
const cards = data.themes.reduce((n, t) => n + t.cards.length, 0);
console.log(`Bảng: ${data.tables.length} · Chủ đề: ${data.themes.length} (${cards} thẻ) · Thẻ của tôi: ${data.myCards.length} · Hệ luật: ${Object.keys(data.systems).join(', ')}`);
if (data.errors.length) {
  for (const e of data.errors) console.error(`✗ ${e.file}${e.line ? `, dòng ${e.line}` : ''}: ${e.message}`);
  process.exit(1);
}
console.log('✓ Dữ liệu hợp lệ.');
