export const TYPES = {
  water: { label: '喝水', title: '该喝水啦', message: '放下手边的事，喝一杯温水。', action: '喝好了 · +250 ml', art: 'water' },
  meal: { label: '吃饭', title: '好好吃一顿饭', message: '让工作暂停一下，按时用餐。', action: '好好吃饭去', art: 'meal' },
  stretch: { label: '久坐', title: '起来，舒展一下', message: '站起来伸展两分钟，让身体透透气。', action: '已经活动过了', art: 'stretch' },
  work: { label: '上下班打卡', title: '别忘了打卡', message: '记得打卡，也记得给自己留一点时间。', action: '已经打卡', art: 'work' },
  custom: { label: '自定义', title: '留一点时间给自己', message: '你为自己安排的小事，现在就开始吧。', action: '完成这件小事', art: 'water' }
};
export function dayKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
const clockValid = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const minuteOf = value => Number(value.slice(0,2))*60 + Number(value.slice(3));
export function validateReminder(input) {
  if (!input || !TYPES[input.type]) throw new Error('请选择提醒类型');
  const title = String(input.title || '').trim();
  const message = String(input.message || '').trim();
  if (!title || title.length > 40) throw new Error('提醒名称请填写 1–40 个字');
  if (message.length > 160) throw new Error('提醒文案最多 160 个字');
  if (!['interval','daily','once'].includes(input.mode)) throw new Error('请选择提醒方式');
  const days = [...new Set(input.days || [])].sort();
  if (input.mode !== 'once' && (!days.length || days.some(d => !Number.isInteger(d) || d<0 || d>6))) throw new Error('请至少选择一天');
  const result = { type: input.type, title, message, mode: input.mode, days, enabled: input.enabled !== false };
  if (input.mode === 'interval') {
    const interval = Number(input.interval);
    if (!Number.isInteger(interval) || interval<1 || interval>1440) throw new Error('提醒间隔为 1–1440 分钟');
    if (!clockValid(input.start) || !clockValid(input.end) || minuteOf(input.start)>=minuteOf(input.end)) throw new Error('提醒时段结束时间须晚于开始时间');
    Object.assign(result,{interval,start:input.start,end:input.end});
  } else if (input.mode === 'daily') {
    const times = [...new Set(input.times || [])].sort();
    if (!times.length || times.length>8 || times.some(t=>!clockValid(t))) throw new Error('请填写有效时间，例如 09:00, 18:00（最多 8 个）');
    result.times=times;
  } else {
    const at = Number(input.at);
    if (!Number.isFinite(at) || at<=Date.now()) throw new Error('请选择未来的提醒时间');
    result.at=at;
  }
  return result;
}
export function nextTime(r, after = Date.now()) {
  if (!r.enabled) return null;
  if (r.mode === 'once') return r.at > after ? r.at : null;
  if (r.mode === 'interval') {
    const candidate = new Date(after + r.interval*60000);
    for (let i=0; i<9; i++) {
      const d = new Date(candidate); d.setDate(candidate.getDate()+i);
      if (!r.days.includes(d.getDay())) continue;
      const start = new Date(d); start.setHours(...r.start.split(':').map(Number),0,0);
      const end = new Date(d); end.setHours(...r.end.split(':').map(Number),0,0);
      const when = i===0 ? Math.max(candidate.getTime(),start.getTime()) : start.getTime();
      if (when<=end.getTime()) return when;
    }
  } else {
    for (let i=0; i<9; i++) {
      const d = new Date(after); d.setDate(d.getDate()+i);
      if (!r.days.includes(d.getDay())) continue;
      for (const time of r.times) {
        const t = new Date(d); t.setHours(...time.split(':').map(Number),0,0);
        if (t.getTime()>after) return t.getTime();
      }
    }
  }
  return null;
}
export function defaults(now = Date.now()) {
  const all=[0,1,2,3,4,5,6];
  const rows=[
    {id:'water',type:'water',title:'提醒喝水',message:TYPES.water.message,mode:'interval',interval:60,start:'09:00',end:'18:00',days:all},
    {id:'meal',type:'meal',title:'提醒吃饭',message:TYPES.meal.message,mode:'daily',times:['11:40'],days:all},
    {id:'stretch',type:'stretch',title:'提醒久坐',message:TYPES.stretch.message,mode:'interval',interval:45,start:'09:00',end:'18:00',days:all},
    {id:'work',type:'work',title:'上 / 下班打卡',message:TYPES.work.message,mode:'daily',times:['09:00','18:00'],days:[1,2,3,4,5]}
  ].map(r=>({...r,enabled:true,createdAt:now,nextAt:nextTime({...r,enabled:true},now)}));
  return {version:1,reminders:rows,pending:[],history:[],snoozes:[],water:{date:dayKey(now),ml:0}};
}
export function scheduleLabel(r) {
  if (r.mode==='interval') return `每 ${r.interval} 分钟 · ${r.start}–${r.end}`;
  if (r.mode==='daily') return `${r.days.length===7?'每天':r.days.join(',')==='1,2,3,4,5'?'工作日':'每周 '+r.days.map(d=>'日一二三四五六'[d]).join('、')} ${r.times.join(' / ')}`;
  return new Date(r.at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
}
export function formatNext(value, now = Date.now()) {
  if (!value) return '已暂停';
  const d=new Date(value), time=d.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
  if(value<=now) return '即将提醒';
  if(dayKey(value)===dayKey(now)) return `今天 ${time}`;
  const tomorrow=new Date(now);tomorrow.setDate(tomorrow.getDate()+1);
  return dayKey(value)===dayKey(tomorrow.getTime())?`明天 ${time}`:`${d.getMonth()+1}月${d.getDate()}日 ${time}`;
}
export function appearance(r) {
  if(r.type==='work') {
    const morning = new Date(r.scheduledAt || Date.now()).getHours()<12;
    return {...TYPES.work,title:morning?'新的一天，记得打卡':'今天也辛苦啦',message:r.message || (morning?'从容开始今天的工作。':'保存好工作，打卡后好好休息。')};
  }
  return {...TYPES[r.type],title:r.type==='custom'?r.title:TYPES[r.type].title,message:r.message || TYPES[r.type].message};
}
