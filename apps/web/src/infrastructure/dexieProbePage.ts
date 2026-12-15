import { readSample, saveSample } from './dexieProbe';

const button = document.querySelector('button')!;
const status = document.querySelector('[role=status]')!;
const record = document.querySelector('pre')!;

button.addEventListener('click', async () => {
  button.disabled = true;
  try {
    record.textContent = JSON.stringify(await saveSample());
    status.textContent = '已保存';
  } catch {
    status.textContent = '保存失败';
  } finally {
    button.disabled = false;
  }
});

try {
  const saved = await readSample();
  record.textContent = saved ? JSON.stringify(saved) : '';
  status.textContent = saved ? '已读回存档' : '暂无存档';
} catch {
  status.textContent = '读取失败';
} finally {
  button.disabled = false;
}
