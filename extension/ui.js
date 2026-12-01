export const paths={
 drop:'M12 3C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-12Z M8 15a4 4 0 0 0 4 4',
 meal:'M4 3v7a3 3 0 0 0 6 0V3 M7 3v18 M19 21V3c-4 2-5 7-2 10h2',
 stretch:'M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z M5 9l7 2 7-2 M12 11v5 M8 22l4-6 4 6',
 work:'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2 M3 7h18v13H3Z M3 12c6 3 12 3 18 0 M10 13h4',
 custom:'M12 3v3 M12 18v3 M3 12h3 M18 12h3 M6 6l2 2 M16 16l2 2 M6 18l2-2 M16 8l2-2',
 plus:'M12 5v14 M5 12h14', close:'M6 6l12 12 M18 6 6 18',chevron:'m9 5 7 7-7 7',
 clock:'M12 8v5l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 check:'m5 12 5 5L20 7', bell:'M18 8a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10 M9 21h6',
 edit:'m16 3 5 5-12 12-6 1 1-6Z M13 6l5 5', trash:'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
 play:'m9 5 11 7-11 7Z',arrow:'M5 12h14 m-5-5 5 5-5 5',leaf:'M20 3C8 1 2 7 5 15c7 9 17 1 15-12Z M5 20l9-12'
};
export function icon(name,size=22) {return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name==='water'?'drop':name] || paths.custom}"/></svg>`;}
export function el(tag,className,text) {const n=document.createElement(tag);if(className)n.className=className;if(text!==undefined)n.textContent=text;return n;}
export function button(label,className,handler) {const b=el('button',className,label);b.type='button';if(handler)b.addEventListener('click',handler);return b;}
export async function api(action,extra={}) {
  if(!globalThis.chrome?.runtime?.id) throw new Error('请在 Chrome 扩展中使用此页面');
  const response=await chrome.runtime.sendMessage({action,...extra});
  if(!response?.ok) throw new Error(response?.error || '后台连接失败，请在扩展管理中重新加载插件');
  return response.state;
}
let toastTimer;
export function toast(message) {const n=document.querySelector('#toast');n.textContent=message;n.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{n.hidden=true;},3200);}
