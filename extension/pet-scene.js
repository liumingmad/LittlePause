// Character visual composition: CC BY-SA 4.0; see credits.html.
import {COMPANIONS,isCompanion} from './companions.js';
export function speechLines(text) {
  const lines=[];let line='',width=0;
  for(const character of String(text)){
    const advance=/^[\x00-\xff]$/.test(character)?.6:1;
    if(width+advance>10.5&&line){lines.push(line);line='';width=0;}
    line+=character;width+=advance;
  }
  if(line)lines.push(line);
  return lines;
}
export function setPetSpeech(stage,speech) {
  const group=stage.querySelector('.pet-speech'),label=group.querySelector('text'),rect=group.querySelector('rect'),tail=group.querySelector('path');
  const lines=speechLines(speech),height=Math.max(39,lines.length*13+12),top=Math.max(8,70-height);
  rect.setAttribute('y',String(top));rect.setAttribute('height',String(height));
  tail.setAttribute('d',`m210 ${top+height-1}-10 12 24-11`);
  label.setAttribute('font-size',lines.length===1&&speech.length<=9?'13':'11');label.replaceChildren();
  const first=top+(height-(lines.length-1)*13)/2+4;
  for(const [i,line] of lines.entries()){
    const span=document.createElementNS('http://www.w3.org/2000/svg','tspan');span.setAttribute('x','268');span.setAttribute('y',String(first+i*13));span.textContent=line;label.append(span);
  }
}
export function mountPet(stage,id,avatar=null,speech='主人，请喝水') {
  if(!isCompanion(id)&&!(id==='custom'&&avatar?.dataUrl)) throw new Error('无效的喝水伙伴');
  // User-controlled text and image data are assigned through DOM APIs below.
  const companion=id==='custom'?{name:'我的伙伴',portrait:'',width:512,height:512,viewBox:'0 0 512 512',outline:avatar.backgroundRemoved?'M0 0H512V512H0Z':'M256 0C399 0 502 107 502 256S399 512 256 512 10 405 10 256 113 0 256 0Z'}:COMPANIONS[id];
  stage.dataset.companion=id;
  // All interpolated values come from the bundled, fixed companion registry.
  stage.innerHTML=`<div class="pet-scene-heading"><span><i></i><strong>${companion.name}</strong> · 本轮喝水搭子</span><span>随机登场</span></div>
  <svg class="pet-animation" viewBox="0 0 360 210" role="img" aria-label="${companion.name}，写实头像与卡通西装身体，正在倒水并递来水杯">
  <defs>
    <radialGradient id="pet-halo" cx="50%" cy="50%" r="50%"><stop stop-color="#ffffff" stop-opacity=".95"/><stop offset=".65" stop-color="#e3f4f8" stop-opacity=".45"/><stop offset="1" stop-color="#e3f4f8" stop-opacity="0"/></radialGradient>
    <radialGradient id="pet-ground" cx="50%" cy="50%" r="50%"><stop stop-color="#7fa8bc" stop-opacity=".24"/><stop offset="1" stop-color="#7fa8bc" stop-opacity="0"/></radialGradient>
    <linearGradient id="pet-suit" x2="1" y2="1"><stop stop-color="#b4d5ec"/><stop offset=".55" stop-color="#8bb5d6"/><stop offset="1" stop-color="#5d86b0"/></linearGradient>
    <linearGradient id="pet-glass" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".92"/><stop offset=".65" stop-color="#dcf6ff" stop-opacity=".42"/><stop offset="1" stop-color="#8dc0d8" stop-opacity=".72"/></linearGradient>
    <linearGradient id="pet-water" x2="0" y2="1"><stop stop-color="#b6ebfc"/><stop offset="1" stop-color="#58b4d8"/></linearGradient>
    <clipPath id="pet-cup-clip"><path d="m244 147 6 43q15 6 30 0l6-43Z"/></clipPath>
    <filter id="pet-bubble-shadow" x="-12%" y="-15%" width="124%" height="145%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#3c6b82" flood-opacity=".12"/></filter>
  </defs>
  <circle cx="148" cy="116" r="88" fill="url(#pet-halo)"/>
  <ellipse cx="183" cy="199" rx="134" ry="9" fill="url(#pet-ground)"/>
  <g class="pet-speech" filter="url(#pet-bubble-shadow)"><rect x="200" y="31" width="137" height="39" rx="14" fill="#fff" fill-opacity=".96" stroke="#cde4ef" stroke-width="1.2"/><path d="m210 69-10 12 24-11" fill="#fff"/><text x="268" y="55" text-anchor="middle" fill="#3e6680" font-size="13" font-weight="500" font-family="PingFang SC,Microsoft YaHei,sans-serif">主人，请喝水</text></g>
  <g class="pet-arrival">
    <path d="m110 156-4 31 M135 156l9 31" stroke="#456386" stroke-width="17" stroke-linecap="round"/>
    <path d="M99 186h16v9H92q-1-7 7-9Z M137 186h15q9 4 7 9h-23Z" fill="#324b6b"/>
    <path d="M101 111q22-12 43 0l6 51q-28 11-55 0Z" fill="url(#pet-suit)" stroke="#6286aa" stroke-width="1.4"/>
    <path d="m113 108 9 35 10-35" fill="#f7fcff"/><path d="m120 115-3 7 5 16 5-16-4-7" fill="#6d90b5"/>
    <path d="m106 110-5 21 13 6-4 5 12 13 M139 110l4 21-13 6 4 5-12 13" fill="none" stroke="#dceef8" stroke-width="1.5"/>
    <path d="m131 132 7-2 1 4-7 2Z" fill="#f5fbff" opacity=".85"/>
    <path d="m102 120-9 24 6 13" stroke="#7ca6c8" stroke-width="12" stroke-linecap="round" fill="none"/><circle cx="100" cy="158" r="6" fill="#ecc9b4"/>
    <circle cx="123" cy="154" r="1.7" fill="#f5faff"/>
    <g class="pet-pour-arm">
      <path d="m143 121 24 11 20-8" fill="none" stroke="#6f9bc3" stroke-width="13" stroke-linecap="round"/>
      <path d="m178 128 7-3" stroke="#ecf6fd" stroke-width="10"/><ellipse cx="190" cy="124" rx="8" ry="6" fill="#ecc9b4"/>
      <g class="pet-pitcher"><path d="M182 96h33l-2 37q-13 10-26 0Z" fill="url(#pet-glass)" stroke="#75a6c2" stroke-width="1.5"/><path d="M182 103q-16-3-14 12 0 13 17 8" fill="none" stroke="#85b0c9" stroke-width="4"/><path d="M214 97h9l-9 11" fill="#d8f0fa" stroke="#75a6c2"/><path d="m187 112 3 19q10 6 19 0l2-19Z" fill="url(#pet-water)" fill-opacity=".75"/><path d="M188 112q12-4 23 0" stroke="#fff" fill="none" opacity=".9"/></g>
    </g>
    <g class="pet-serve-arm"><path d="m144 123 28 31 39 11" stroke="#759ec2" stroke-width="13" fill="none" stroke-linecap="round"/><path d="m204 163 10 3" stroke="#eef8ff" stroke-width="10"/><ellipse cx="220" cy="167" rx="10" ry="6" fill="#eeccb7"/></g>
    <g class="pet-head"><svg x="74" y="4" width="104" height="112" viewBox="${companion.viewBox}" preserveAspectRatio="xMidYMax meet"><defs><clipPath id="pet-head-outline"><path d="${companion.outline}"/></clipPath></defs><image class="pet-portrait" href="${companion.portrait}" x="0" y="0" width="${companion.width}" height="${companion.height}" clip-path="url(#pet-head-outline)"/></svg></g>
  </g>
  <path class="pet-stream" d="M220 116q20 7 41 44" fill="none" stroke="#74cae8" stroke-width="3.2" stroke-linecap="round"/>
  <g class="pet-receive-cup"><g class="pet-cup-bob">
    <ellipse cx="265" cy="194" rx="30" ry="5" fill="#8bb7cb" opacity=".2"/>
    <path d="m244 147 6 43q15 6 30 0l6-43Z" fill="url(#pet-glass)" stroke="#72a3bf" stroke-width="1.5"/>
    <g clip-path="url(#pet-cup-clip)"><g class="pet-scene-water"><path d="M243 161h46v34h-46Z" fill="url(#pet-water)" fill-opacity=".7"/><ellipse cx="265" cy="162" rx="22" ry="4" fill="#d9f5fe"/><circle cx="258" cy="176" r="1.4" fill="#fff" opacity=".75"/><circle cx="272" cy="182" r="1.1" fill="#fff" opacity=".65"/></g></g>
    <ellipse cx="265" cy="147" rx="21" ry="5" fill="#f8fdff" fill-opacity=".68" stroke="#7baac2" stroke-width="1.2"/>
    <path d="m249 154 4 29" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".92"/>
  </g></g>
  <g fill="#fff" class="pet-sparkles"><path d="m304 114 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/><circle cx="68" cy="118" r="2.5"/><circle cx="319" cy="157" r="2"/><circle cx="292" cy="96" r="1.6" opacity=".7"/></g>
  </svg>`;
  setPetSpeech(stage,speech);
  if(id==='custom') {
    stage.querySelector('.pet-portrait').setAttribute('href',avatar.dataUrl);
    stage.querySelector('.pet-scene-heading strong').textContent=avatar.name;
    stage.querySelector('.pet-animation').setAttribute('aria-label',`${avatar.name}，自选照片头像与卡通身体，正在倒水并递来水杯`);
  }
}
