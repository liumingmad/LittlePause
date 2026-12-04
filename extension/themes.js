export const SKINS = Object.freeze({
  forest: {name:'森林纸笺',description:'暖纸与墨绿，熟悉的日常'},
  ocean: {name:'晴空海盐',description:'清透海蓝，留一点呼吸'},
  sakura: {name:'樱花手札',description:'柔和豆沙，收好小确幸'},
  sunset: {name:'暖杏日落',description:'杏色微光，温暖每一刻'},
  midnight: {name:'静谧夜色',description:'深蓝与月光，安静地陪伴'}
});

export function normalizeSkin(value) {
  return typeof value==='string'&&Object.hasOwn(SKINS,value)?value:'forest';
}

async function initThemes() {
  const root=document.documentElement;
  const choices=document.querySelector('#skin-options');
  const status=document.querySelector('#skin-status');
  let current='forest',busy=true,revision=0;
  function apply(value) {
    current=normalizeSkin(value);
    root.dataset.skin=current;
    choices?.querySelectorAll('button').forEach(button=>{
      const selected=button.dataset.skinOption===current;
      button.setAttribute('aria-pressed',String(selected));
      button.querySelector('.skin-check').textContent=selected?'✓':'选择';
    });
  }
  function setBusy(value) {
    busy=value;
    choices?.querySelectorAll('button').forEach(button=>{button.disabled=value;});
  }
  if(choices) {
    for(const [id,skin]of Object.entries(SKINS)) {
      const button=document.createElement('button');
      button.type='button';button.className='skin-choice';button.dataset.skinOption=id;
      button.setAttribute('aria-label',skin.name);button.setAttribute('aria-pressed','false');
      const sample=document.createElement('span');sample.className='skin-sample';sample.setAttribute('aria-hidden','true');
      for(const className of ['skin-sample-dots','skin-sample-hero','skin-sample-row','skin-sample-row']) {
        const part=document.createElement('span');part.className=className;sample.append(part);
      }
      const copy=document.createElement('span');copy.className='skin-copy';
      const name=document.createElement('strong');name.textContent=skin.name;
      const check=document.createElement('span');check.className='skin-check';check.setAttribute('aria-hidden','true');
      copy.append(name,check);
      const description=document.createElement('small');description.textContent=skin.description;
      button.append(sample,copy,description);choices.append(button);
      button.addEventListener('click',async()=>{
        if(busy||id===current)return;
        const previous=current;
        setBusy(true);apply(id);status.textContent='正在保存皮肤…';
        try {
          await chrome.storage.local.set({skin:id});
          status.textContent=`已切换为「${skin.name}」· 已自动保存`;
        } catch {
          apply(previous);status.textContent='皮肤保存失败，请重试。';
        } finally {setBusy(false);}
      });
    }
  }
  apply('forest');setBusy(true);
  if(!globalThis.chrome?.storage?.local) {
    if(status)status.textContent='请在 Chrome 扩展中选择皮肤。';
    return;
  }
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local'||!Object.hasOwn(changes,'skin'))return;
    revision++;apply(changes.skin.newValue);
    if(status)status.textContent=`当前皮肤：${SKINS[current].name} · 已自动保存`;
  });
  try {
    const started=revision;
    const {skin}=await chrome.storage.local.get('skin');
    if(started===revision)apply(skin);
    if(status)status.textContent='点击即生效并自动保存，主面板与所有提醒窗口同步换装。';
    setBusy(false);
  } catch {
    if(status)status.textContent='皮肤读取失败，请重新打开设置页后重试。';
  }
}

if(typeof document!=='undefined')void initThemes();
