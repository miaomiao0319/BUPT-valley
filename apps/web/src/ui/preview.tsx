import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CampusUI, type CampusData } from './CampusUI';

// Development-only mock: no real business state or persistence.
const mock: CampusData = {
  semester: '第一学期',
  day: 1,
  weekday: '星期一',
  time: '08:00',
  location: '教学实验综合楼',
  energy: 80,
  hunger: 70,
  coins: 50,
  experience: 0,
  saveStatus: '预览数据（未保存）',
  nextCourse: '高等数学 09:00',
  courses: [
    {
      id: 'mock-1',
      day: 1,
      name: '高等数学',
      time: '09:00',
      place: '教学楼',
      attendance: '未签到',
    },
    { id: 'mock-2', day: 2, name: '体育', time: '10:00', place: '操场', attendance: '已签到' },
  ],
  progress: ['高等数学', '体育', '计算机基础', '英语'].map((name) => ({
    name,
    knowledge: 30,
    mastered: false,
  })),
};
function Preview() {
  const [data, setData] = useState(mock);
  const [notice, setNotice] = useState('');
  return (
    <div style={{ position: 'relative', minHeight: '100vh', background: '#c9d9c6' }}>
      <div style={{ position: 'absolute', bottom: 20, left: 20 }}>
        <button
          onClick={() =>
            setData({
              ...data,
              time: '10:00',
              energy: 65,
              day: 2,
              weekday: '星期二',
              location: '操场',
              nextCourse: '体育 10:00',
            })
          }
        >
          模拟数据更新
        </button>
        <span>{notice}</span>
      </div>
      <CampusUI
        data={data}
        onPanelChange={(open) => setNotice(open ? '预览：课程面板打开' : '预览：课程面板关闭')}
        onAction={(action) => setNotice(`预览：${action} 尚未接入`)}
      />
    </div>
  );
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing root');
createRoot(root).render(<Preview />);
