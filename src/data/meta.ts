import type { CategoryId, Level, Stage } from '../types';

export const CATEGORIES: { id: CategoryId; th: string; en: string; icon: string }[] = [
  { id: 'site', th: 'บริหารหน้างาน', en: 'Site Management', icon: '🏗️' },
  { id: 'civil', th: 'งานโยธา', en: 'Civil Engineering', icon: '🧱' },
  { id: 'procurement', th: 'จัดซื้อ', en: 'Procurement', icon: '📦' },
  { id: 'pm', th: 'บริหารโครงการ', en: 'Project Management', icon: '📋' },
  { id: 'meeting', th: 'ประชุมและสื่อสาร', en: 'Meetings & Communication', icon: '💬' },
];
export const catName = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)!;

export const LEVELS: { id: Level; th: string; en: string; desc: string; seconds: number }[] = [
  { id: 1, th: 'พื้นฐาน', en: 'Basic', desc: 'ประโยคสั้น คำศัพท์ง่าย', seconds: 20 },
  { id: 2, th: 'กลาง', en: 'Intermediate', desc: 'อธิบายเหตุผลและยกตัวอย่าง', seconds: 30 },
  { id: 3, th: 'มืออาชีพ', en: 'Professional', desc: 'คุยงานและประสานงานโครงการ', seconds: 45 },
  { id: 4, th: 'สูง', en: 'Advanced', desc: 'ประชุม เจรจา แก้ปัญหา ตัดสินใจ', seconds: 60 },
];

export const STAGE_META: Record<
  Stage,
  { letter: string; en: string; th: string; color: string; hint: string; starters: string[] }
> = {
  answer: {
    letter: 'A', en: 'Answer', th: 'ตอบตรงๆ', color: 'var(--a1)',
    hint: 'ตอบคำถามโดยตรงในประโยคแรก เช่น Yes / No / We can…',
    starters: ['Yes, we can…', 'No, we cannot…', 'It is…'],
  },
  reason: {
    letter: 'R', en: 'Reason', th: 'อธิบายเหตุผล', color: 'var(--r)',
    hint: 'บอกว่าทำไม ใช้ Because… / Since… / The reason is…',
    starters: ['Because…', 'The reason is that…', 'This is due to…'],
  },
  example: {
    letter: 'E', en: 'Example', th: 'ยกตัวอย่าง', color: 'var(--e)',
    hint: 'ให้รายละเอียดหรือตัวเลขสนับสนุน เช่น Currently… / For example…',
    starters: ['For example, …', 'Currently, we have…', 'Today we completed…'],
  },
  action: {
    letter: 'A', en: 'Action', th: 'ขั้นตอนต่อไป', color: 'var(--a2)',
    hint: 'บอกสิ่งที่จะทำต่อ ใช้ We will… / The next step is…',
    starters: ['We will…', 'The next step is to…', 'I will report…'],
  },
};
