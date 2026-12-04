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
    <clipPath id="pet-cup-clip"><path d="M-19-33-15-4Q0 3 15-4L19-33Z"/></clipPath>
    <clipPath id="pet-pitcher-clip"><path d="M7-23h27l-2 38q-11 8-22 0Z"/></clipPath>
    <filter id="pet-bubble-shadow" x="-12%" y="-15%" width="124%" height="145%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#3c6b82" flood-opacity=".12"/></filter>
  </defs>
  <circle cx="163" cy="115" r="102" fill="url(#pet-halo)"/>
  <ellipse cx="192" cy="196" rx="141" ry="11" fill="url(#pet-ground)"/>
  <g>
    <path d="M223 156h9l-5 37q-1 4-7 1Zm69 0h9l4 38q-6 3-7-1Z" fill="#87aaa8"/>
    <path d="M230 172h68v4h-68Z" fill="#9ab9b5"/>
    <rect x="209" y="151" width="106" height="10" rx="4" fill="#a6c9c1"/>
    <path d="M214 153h96" stroke="#d3e7e1" stroke-width="2" stroke-linecap="round"/>
    <ellipse class="pet-cup-shadow" cx="242" cy="151" rx="23" ry="3.5" fill="#527e82" opacity=".23"/>
  </g>
  <g class="pet-arrival">
    <ellipse cx="132" cy="195" rx="48" ry="7" fill="url(#pet-ground)"/>
    <g fill="none" stroke-width="14" stroke-linecap="round" stroke-linejoin="round">
      <path class="pet-leg-far" d="M143 151Q146 165 141 185" stroke="#526d8b"/>
      <path class="pet-shoe-far" d="M-6-1h11q10 1 10 9l-2 2H-6Z" fill="#3d5470"/>
      <path class="pet-leg-near" d="M123 151Q119 168 119 185" stroke="#6582a2"/>
      <path class="pet-shoe-near" d="M-6-1h11q10 1 10 9l-2 2H-7Z" fill="#314b68"/>
    </g>
    <g class="pet-pour-arm">
      <path class="pet-pour-sleeve" d="M151 115Q165 153 170 147" fill="none" stroke="#6d95b6" stroke-width="13" stroke-linecap="round"/>
      <g class="pet-pitcher">
        <g transform="translate(-42 25)">
          <path d="M8-15q-15-3-14 11 1 12 15 9" fill="none" stroke="#78a6b7" stroke-width="4"/>
          <path d="M7-23h27l-2 38q-11 8-22 0Z" fill="url(#pet-glass)"/>
          <g clip-path="url(#pet-pitcher-clip)">
            <path class="pet-pitcher-water" d="M-17-7Q0-10 19-7t36 0V45h-72Z" fill="url(#pet-water)" stroke="#9bddf2" stroke-width="1"/>
          </g>
          <path d="M7-23h27l-2 38q-11 8-22 0Z" fill="none" stroke="#72a3b8" stroke-width="1.4"/>
          <path d="M33-23l9-2-8 11" fill="#e0f3f8" stroke="#72a3b8" stroke-width="1.3" stroke-linejoin="round"/>
          <path d="m12-17 2 27" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".9"/>
          <ellipse rx="6.5" ry="5.5" fill="#ecc9b4"/>
        </g>
      </g>
    </g>
    <g class="pet-upper">
      <path d="M115 110q22-12 43 0l7 47q-29 12-57 0Z" fill="url(#pet-suit)" stroke="#6286aa" stroke-width="1.4"/>
      <path d="m127 107 9 34 10-34" fill="#f7fcff"/><path d="m134 113-3 7 5 16 5-16-4-7" fill="#6d90b5"/>
      <path d="m120 109-5 20 13 6-4 5 12 12 M153 109l4 20-13 6 4 5-12 12" fill="none" stroke="#dceef8" stroke-width="1.5"/>
      <path d="m145 130 7-2 1 4-7 2Z" fill="#f5fbff" opacity=".85"/>
      <circle cx="137" cy="153" r="1.7" fill="#f5faff"/>
      <g class="pet-head"><svg x="88" y="3" width="100" height="111" viewBox="${companion.viewBox}" preserveAspectRatio="xMidYMax meet"><defs><clipPath id="pet-head-outline"><path d="${companion.outline}"/></clipPath></defs><image class="pet-portrait" href="${companion.portrait}" x="0" y="0" width="${companion.width}" height="${companion.height}" clip-path="url(#pet-head-outline)"/></svg></g>
    </g>
    <g class="pet-serve-arm">
      <path class="pet-serve-sleeve" d="M151 119Q173 138 201 120" fill="none" stroke="#7ca6c8" stroke-width="13" stroke-linecap="round"/>
      <ellipse class="pet-serve-hand" cx="0" cy="0" rx="6.5" ry="5.5" fill="#eeccb7"/>
    </g>
  </g>
  <g class="pet-receive-cup">
    <path d="M-19-33-15-4Q0 3 15-4L19-33Z" fill="url(#pet-glass)"/>
    <g clip-path="url(#pet-cup-clip)">
      <g class="pet-scene-water">
        <path d="M-21 0h42v32h-42Z" fill="url(#pet-water)" fill-opacity=".8"/>
        <ellipse cx="0" cy="0" rx="21" ry="3.2" fill="#b9eafa"/>
        <ellipse class="pet-ripple" cx="2" cy="0" rx="9" ry="2.4" fill="none" stroke="#fff" stroke-width="1.1"/>
      </g>
    </g>
    <path d="M-19-33-15-4Q0 3 15-4L19-33" fill="none" stroke="#72a3bf" stroke-width="1.5"/>
    <ellipse cy="-33" rx="19" ry="4.5" fill="#f8fdff" fill-opacity=".6" stroke="#7baac2" stroke-width="1.2"/>
    <path d="m-13-26 2 16" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".92"/>
    <path class="pet-cup-grip" d="M-18-16q8-4 9 0.5 0 4-8 5.5" fill="#eeccb7" stroke="#e6bba4" stroke-width="1"/>
  </g>
  <g class="pet-stream" fill="none" stroke-linecap="round">
    <path class="pet-jet" d="M246 67C251 91 250 117 244 140" stroke="#68bfdf" stroke-width="3.5"/>
    <path class="pet-jet pet-jet-glints" d="M246 67C251 91 250 117 244 140" stroke="#e0f7ff" stroke-width="1.25"/>
  </g>
  <g class="pet-speech" filter="url(#pet-bubble-shadow)"><rect x="200" y="31" width="137" height="39" rx="14" fill="#fff" fill-opacity=".96" stroke="#cde4ef" stroke-width="1.2"/><path d="m210 69-10 12 24-11" fill="#fff"/><text x="268" y="55" text-anchor="middle" fill="#3e6680" font-size="13" font-weight="500" font-family="PingFang SC,Microsoft YaHei,sans-serif">主人，请喝水</text></g>
  </svg>`;
  setPetSpeech(stage,speech);
  if(id==='custom') {
    stage.querySelector('.pet-portrait').setAttribute('href',avatar.dataUrl);
    stage.querySelector('.pet-scene-heading strong').textContent=avatar.name;
    stage.querySelector('.pet-animation').setAttribute('aria-label',`${avatar.name}，自选照片头像与卡通身体，正在倒水并递来水杯`);
  }
}
