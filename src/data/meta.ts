import type { CategoryId, Framework, Level, Stage } from '../types';

export const FRAMEWORKS: Record<Framework, { name: string; th: string; words: string[]; desc: string }> = {
  area: { name: 'AREA', th: 'AREA', words: ['Answer', 'Reason', 'Example', 'Action'], desc: 'ตอบสั้น กระชับ ตรงประเด็น — เหมาะกับตอบคำถามหัวหน้าหรือในที่ประชุม' },
  scqa: { name: 'SCQA', th: 'SCQA', words: ['Situation', 'Complication', 'Question', 'Answer'], desc: 'เน้นสื่อสาร ได้คำตอบสั้นเร็ว — ใช้รายงานผู้บริหารและนำเสนอแนวคิด' },
  scqr: { name: 'SCQR', th: 'SCQR', words: ['Situation', 'Complication', 'Question', 'Resolution'], desc: 'เน้นแก้ปัญหา ได้แผนหลายขั้น — ใช้ประชุมแก้ไขปัญหาและ Recovery Plan' },
};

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
  situation: {
    letter: 'S', en: 'Situation', th: 'บริบท / สถานการณ์', color: '#0891b2',
    hint: 'เล่าบริบทหรือข้อเท็จจริงปัจจุบันที่ทุกคนเห็นตรงกัน เช่น Currently we are…',
    starters: ['Currently, we are…', 'At the moment, …', 'Last week, we…'],
  },
  complication: {
    letter: 'C', en: 'Complication', th: 'ปัญหา / สิ่งที่เปลี่ยนไป', color: '#e11d48',
    hint: 'บอกปัญหาหรือสิ่งที่เปลี่ยนไป ใช้ But… / However… / Unfortunately…',
    starters: ['However, …', 'But there is a problem…', 'Unfortunately, …'],
  },
  question: {
    letter: 'Q', en: 'Question', th: 'คำถามสำคัญ', color: '#d97706',
    hint: 'ตั้งคำถามหลักที่ต้องหาคำตอบ เช่น So how can we…? / What should we do?',
    starters: ['So, how can we…?', 'What should we do…?', 'The question is whether…'],
  },
  finalAnswer: {
    letter: 'A', en: 'Answer', th: 'คำตอบ / ข้อเสนอ', color: '#16a34a',
    hint: 'ตอบคำถามสั้นๆ ตรงๆ พร้อมข้อเสนอ ใช้ I recommend… / We will…',
    starters: ['I recommend that we…', 'Yes, we can if we…', 'My proposal is to…'],
  },
  solution: {
    letter: 'R', en: 'Resolution', th: 'แนวทางแก้ไข (แผนหลายขั้น)', color: '#7c3aed',
    hint: 'เสนอแผนแก้ไขเป็นลำดับขั้น ใช้ First… Then… Finally… และบอกว่าใครทำอะไร',
    starters: ['First, we will…', 'Then, we will…', 'Finally, we will…'],
  },
};
