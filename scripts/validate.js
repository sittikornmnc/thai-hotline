// ตรวจไฟล์ data.json อัตโนมัติ (รันโดย GitHub Actions ทุกครั้งที่มีการแก้ไข)
const fs = require('fs');
const errors = [];
const warns = [];
let data;
try {
  data = JSON.parse(fs.readFileSync('data.json', 'utf8'));
} catch (e) {
  console.error('❌ data.json อ่านไม่ได้ (รูปแบบ JSON ผิด): ' + e.message);
  process.exit(1);
}
if (!Array.isArray(data.categories)) errors.push('ไม่มีรายการ categories');
if (!Array.isArray(data.contacts)) errors.push('ไม่มีรายการ contacts');
const catIds = new Set((data.categories || []).map((c) => c.id));
const ids = new Set();
const phones = new Map();
(data.contacts || []).forEach((c, i) => {
  const where = `รายการที่ ${i + 1} (${c.name || 'ไม่มีชื่อ'})`;
  if (!c.id) errors.push(`${where}: ไม่มี id`);
  else if (ids.has(c.id)) errors.push(`${where}: id ซ้ำ "${c.id}"`);
  ids.add(c.id);
  if (!c.name || !c.name.trim()) errors.push(`${where}: ไม่มีชื่อหน่วยงาน`);
  if (!c.phone || !/^[\d+\-\s()#,]+$/.test(c.phone)) errors.push(`${where}: เบอร์ไม่ถูกต้อง "${c.phone}"`);
  if (!catIds.has(c.category)) errors.push(`${where}: ไม่พบหมวดหมู่ "${c.category}"`);
  const d = String(c.phone || '').replace(/\D/g, '');
  if (phones.has(d)) warns.push(`${where}: เบอร์ ${c.phone} ซ้ำกับ ${phones.get(d)}`);
  else phones.set(d, c.name);
});
warns.forEach((w) => console.log('⚠️  ' + w));
if (errors.length) {
  errors.forEach((e) => console.error('❌ ' + e));
  process.exit(1);
}
console.log(`✅ data.json ถูกต้อง: ${data.contacts.length} เบอร์, ${data.categories.length} หมวดหมู่`);
