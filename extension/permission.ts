const msg = document.getElementById('msg')!;
document.getElementById('ask')!.addEventListener('click', async () => {
  msg.textContent = 'กำลังขอสิทธิ์… (กด "อนุญาต" ที่แถบบนของเบราว์เซอร์)';
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    msg.textContent = '✅ อนุญาตแล้ว — ปิดแท็บนี้แล้วเปิดป๊อปอัปใหม่ กด 🎤 ได้เลย';
  } catch (e) {
    const name = (e as Error).name;
    msg.textContent = name === 'NotAllowedError'
      ? '❌ ถูกปฏิเสธ — กดไอคอนแม่กุญแจข้างแถบที่อยู่ › ไมโครโฟน › อนุญาต แล้วลองใหม่'
      : name === 'NotFoundError' ? '❌ ไม่พบไมโครโฟนในเครื่องนี้' : `❌ ขอสิทธิ์ไม่สำเร็จ (${name})`;
  }
});
