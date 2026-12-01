import {validImageUrl,validSourceUrl} from './companion-settings.js';

export const SEARCH_SOURCES=Object.freeze({commons:'Wikimedia Commons','360':'360 图片'});
const LIMIT=12,MAX_IMAGE_BYTES=8*1024*1024;
const imageCache=new Map();
const defaults={commons:3500,thumbnail:2500,domestic:8000,download:20000};
function requestOptions(signal,timeout){return {credentials:'omit',referrerPolicy:'no-referrer',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(timeout)]):AbortSignal.timeout(timeout)};}
function cancelled(signal){if(signal?.aborted)throw signal.reason||new DOMException('搜索已取消','AbortError');}
// External metadata is rendered as text, never inserted as HTML or executed as script.
export function plainText(value='') {
  return String(value).replace(/<[^>]*>/g,' ').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Math.min(Number(n),0x10ffff))).replace(/&(amp|quot|apos|lt|gt|nbsp);/g,(_,n)=>({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '})[n]).replace(/\s+/g,' ').trim().slice(0,300);
}
export function parseSearchResults(data) {
  const pages=Array.isArray(data?.query?.pages)?data.query.pages:[];
  return pages.sort((a,b)=>(a.index||0)-(b.index||0)).flatMap(page=>{
    const info=page.imageinfo?.[0],imageUrl=info?.thumburl||info?.url;
    if(!info||typeof page.title!=='string'||!['image/jpeg','image/png','image/webp'].includes(info.mime)||!validImageUrl(imageUrl)||!validSourceUrl(info.descriptionurl))return [];
    const meta=info.extmetadata||{};
    return [{id:String(page.pageid),title:plainText(page.title.replace(/^File:/,'')),imageUrl,sourceUrl:info.descriptionurl,author:plainText(meta.Artist?.value||'作者见来源页'),license:plainText(meta.LicenseShortName?.value||'许可见来源页')}];
  });
}
function domesticSource(link,query){
  try {const u=new URL(link);if(u.protocol==='http:')u.protocol='https:';if(validSourceUrl(u.href,'360'))return u.href;}catch{}
  return `https://image.so.com/i?q=${encodeURIComponent(query)}`;
}
export function parseDomesticResults(data,query='') {
  if(!Array.isArray(data?.list))throw new Error('国内图片服务暂时不可用，请稍后重试');
  const seen=new Set();
  return data.list.flatMap(item=>{
    const imageUrl=[item.thumb,item.thumb_bak,item._thumb].find(url=>validImageUrl(url)&&/\.qhimgs?\d?\.com\//.test(url));
    if(!imageUrl||seen.has(imageUrl))return [];seen.add(imageUrl);
    return [{id:`360:${String(item.id||imageUrl)}`,title:plainText(item.title||`${query}头像`),imageUrl,sourceUrl:domesticSource(item.link,query),sourceProvider:'360',author:plainText(item.site||item.dspurl||'作者见原网站'),license:'版权以原网站说明为准'}];
  }).slice(0,LIMIT);
}
function cacheImage(url,blob){imageCache.delete(url);imageCache.set(url,blob);if(imageCache.size>4)imageCache.delete(imageCache.keys().next().value);}
async function imageBlob(url,{signal,fetcher=fetch,timeout=defaults.download,preferCache=true}={}) {
  cancelled(signal);
  if(!validImageUrl(url))throw new Error('图片来源无效');
  if(preferCache&&imageCache.has(url))return imageCache.get(url);
  const response=await fetcher(url,requestOptions(signal,timeout));
  if(!response.ok)throw new Error('照片下载失败，请换一张或稍后重试');
  if(response.url&&!validImageUrl(response.url))throw new Error('图片来源无效');
  if(Number(response.headers.get('content-length'))>MAX_IMAGE_BYTES)throw new Error('照片太大，请换一张');
  const blob=await response.blob();cancelled(signal);
  if(blob.size>MAX_IMAGE_BYTES||!['image/jpeg','image/png','image/webp'].includes(blob.type))throw new Error('照片格式不支持，请换一张');
  cacheImage(url,blob);return blob;
}
async function checkThumbnail(photos,options) {
  // Also probe the image CDN: an accessible search API alone does not mean photos can load.
  for(const photo of photos.slice(0,2)){
    try {await imageBlob(photo.imageUrl,{...options,preferCache:false});return;}catch(error){cancelled(options.signal);}
  }
  if(photos.length)throw new Error('图片下载地址无法连接');
}
async function searchCommons(query,{signal,fetcher,offset,timeouts,onProgress}) {
  onProgress?.({stage:'checking',provider:'commons'});
  const params=new URLSearchParams({action:'query',format:'json',formatversion:'2',generator:'search',gsrsearch:`"${query.replaceAll('"','')}" filetype:bitmap`,gsrnamespace:'6',gsrlimit:String(LIMIT),gsroffset:String(offset),prop:'imageinfo',iiprop:'url|mime|extmetadata',iiurlwidth:'512',iiextmetadatafilter:'Artist|LicenseShortName',origin:'*'});
  // The real query doubles as the availability check; avoid a separate redundant request.
  const response=await fetcher(`https://commons.wikimedia.org/w/api.php?${params}`,requestOptions(signal,timeouts.commons));
  if(!response.ok)throw new Error('国际图库无法连接');
  const data=await response.json();cancelled(signal);
  if(data.error||!data.query&&!data.batchcomplete)throw new Error('国际图库响应异常');
  const photos=parseSearchResults(data);
  onProgress?.({stage:'checking-images',provider:'commons'});
  await checkThumbnail(photos,{signal,fetcher,timeout:timeouts.thumbnail});
  return {photos,nextOffset:data.continue?.gsroffset??null,provider:'commons',fallback:false};
}
async function searchDomestic(query,{signal,fetcher,offset,timeouts,onProgress,fallback=false}) {
  onProgress?.({stage:'domestic',provider:'360',fallback});
  const params=new URLSearchParams({q:`${query} 头像`,sn:String(offset),pn:String(LIMIT)});
  const response=await fetcher(`https://image.so.com/j?${params}`,requestOptions(signal,timeouts.domestic));
  if(!response.ok)throw new Error('国内图片服务暂时不可用，请稍后重试');
  const data=await response.json();cancelled(signal);
  const photos=parseDomesticResults(data,query);
  await checkThumbnail(photos,{signal,fetcher,timeout:timeouts.domestic});
  return {photos,nextOffset:photos.length&&!data.end?offset+LIMIT:null,provider:'360',fallback};
}
export async function searchAvatars(name,{signal,fetcher=fetch,offset=0,provider='auto',timeouts:overrides,onProgress}={}) {
  const query=String(name).trim();
  if(!query||query.length>60)throw new Error('请输入 1–60 个字的明星名字');
  if(!['auto','commons','360'].includes(provider)||!Number.isInteger(offset)||offset<0)throw new Error('搜索参数无效');
  cancelled(signal);
  const options={signal,fetcher,offset,timeouts:{...defaults,...overrides},onProgress};
  if(provider==='360')return searchDomestic(query,options);
  try{return await searchCommons(query,options);}catch(error){
    cancelled(signal);
    try{return await searchDomestic(query,{...options,offset:0,fallback:true});}
    catch(domesticError){cancelled(signal);throw new Error('国际图库无法连接，国内图片搜索也暂时不可用，请检查网络后重试');}
  }
}
export async function downloadAvatarImage(url,{signal,fetcher=fetch}={}) {
  return createImageBitmap(await imageBlob(url,{signal,fetcher}));
}
export function cropRect(width,height,{zoom=1,x=50,y=35}={}) {
  const size=Math.min(width,height)/Math.max(1,Math.min(4,zoom));
  return {sx:(width-size)*Math.max(0,Math.min(100,x))/100,sy:(height-size)*Math.max(0,Math.min(100,y))/100,size};
}
