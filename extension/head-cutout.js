import {headAlpha,alphaBounds} from './head-mask.js';
let worker=null,sequence=0;
const pending=new Map();
function getWorker() {
  if(worker)return worker;
  worker=new Worker(new URL('./head-cutout-worker.js',import.meta.url));
  worker.onmessage=({data})=>{
    const job=pending.get(data.id);if(!job)return;
    if(data.status){job.onProgress?.(data.status);return;}
    clearTimeout(job.timeout);pending.delete(data.id);
    if(data.error)job.reject(new Error(data.error));else job.resolve(data);
  };
  worker.onerror=()=>closeCutoutWorker(new Error('本地抠图组件加载失败，请重新加载扩展后重试'));
  return worker;
}
export function closeCutoutWorker(error=new Error('抠图已取消')) {
  worker?.terminate();worker=null;
  for(const job of pending.values()){clearTimeout(job.timeout);job.reject(error);}
  pending.clear();
}
export async function removeHeadBackground(source,{onProgress}={}) {
  const instance=getWorker(),image=await createImageBitmap(source),id=++sequence;
  const result=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>closeCutoutWorker(new Error('本地抠图耗时较长，请重试')),30000);
    pending.set(id,{resolve,reject,timeout,onProgress});
    try{instance.postMessage({id,image},[image]);}catch(error){image.close();clearTimeout(timeout);pending.delete(id);reject(error);}
  });
  const {width,height}=result;
  const alpha=headAlpha(result.probabilities,result.face,width,height);
  const mask=document.createElement('canvas');mask.width=width;mask.height=height;
  const maskCtx=mask.getContext('2d'),pixels=maskCtx.createImageData(width,height);
  for(let i=0;i<alpha.length;i++)pixels.data[i*4+3]=alpha[i];
  maskCtx.putImageData(pixels,0,0);
  const layer=document.createElement('canvas');layer.width=source.width;layer.height=source.height;
  const ctx=layer.getContext('2d');ctx.drawImage(source,0,0);
  ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0,layer.width,layer.height);
  const bounds=alphaBounds(alpha,width,height);
  if(!bounds)throw new Error('未识别到头像，请调整范围后重试');
  // Fit the natural head silhouette to the animation, with room for hair and soft edges.
  const sx=bounds.x/width*layer.width,sy=bounds.y/height*layer.height,sw=bounds.width/width*layer.width,sh=bounds.height/height*layer.height;
  const output=document.createElement('canvas');output.width=512;output.height=512;
  const scale=Math.min(488/sw,500/sh),dw=sw*scale,dh=sh*scale;
  output.getContext('2d').drawImage(layer,sx,sy,sw,sh,(512-dw)/2,506-dh,dw,dh);
  return output;
}
