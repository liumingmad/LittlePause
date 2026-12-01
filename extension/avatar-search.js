import {validImageUrl,validSourceUrl} from './companion-settings.js';

// External metadata is always rendered as text, never inserted as HTML.
export function plainText(value='') {
  return String(value).replace(/<[^>]*>/g,' ').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Math.min(Number(n),0x10ffff))).replace(/&(amp|quot|apos|lt|gt|nbsp);/g,(_,n)=>({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '})[n]).replace(/\s+/g,' ').trim().slice(0,300);
}
export function parseSearchResults(data) {
  const pages=Array.isArray(data?.query?.pages)?data.query.pages:[];
  return pages.sort((a,b)=>(a.index||0)-(b.index||0)).flatMap(page=>{
    const info=page.imageinfo?.[0];
    const imageUrl=info?.thumburl||info?.url;
    if(!info||typeof page.title!=='string'||!['image/jpeg','image/png','image/webp'].includes(info.mime)||!validImageUrl(imageUrl)||!validSourceUrl(info.descriptionurl))return [];
    const meta=info.extmetadata||{};
    return [{id:String(page.pageid),title:plainText(page.title.replace(/^File:/,'')),imageUrl,sourceUrl:info.descriptionurl,author:plainText(meta.Artist?.value||'作者见来源页'),license:plainText(meta.LicenseShortName?.value||'许可见来源页')}];
  });
}
export async function searchAvatars(name,{signal,fetcher=fetch,offset=0}={}) {
  const query=String(name).trim();
  if(!query||query.length>60)throw new Error('请输入 1–60 个字的明星名字');
  const params=new URLSearchParams({action:'query',format:'json',formatversion:'2',generator:'search',gsrsearch:`"${query.replaceAll('"','')}" filetype:bitmap`,gsrnamespace:'6',gsrlimit:'12',gsroffset:String(offset),prop:'imageinfo',iiprop:'url|mime|extmetadata',iiurlwidth:'512',iiextmetadatafilter:'Artist|LicenseShortName',origin:'*'});
  const response=await fetcher(`https://commons.wikimedia.org/w/api.php?${params}`,{credentials:'omit',referrerPolicy:'no-referrer',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000)});
  if(!response.ok)throw new Error(response.status===429?'搜索较频繁，请稍后再试':'图片服务暂时不可用，请稍后再试');
  const data=await response.json();
  if(data.error)throw new Error('图片搜索暂时不可用，请稍后再试');
  return {photos:parseSearchResults(data),nextOffset:data.continue?.gsroffset??null};
}
export async function downloadAvatarImage(url,{signal}={}) {
  if(!validImageUrl(url))throw new Error('图片来源无效');
  const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000)});
  if(!response.ok)throw new Error('照片下载失败，请换一张或稍后重试');
  if(Number(response.headers.get('content-length'))>8*1024*1024)throw new Error('照片太大，请换一张');
  const blob=await response.blob();
  if(blob.size>8*1024*1024||!['image/jpeg','image/png','image/webp'].includes(blob.type))throw new Error('照片格式不支持，请换一张');
  return createImageBitmap(blob);
}
export function cropRect(width,height,{zoom=1,x=50,y=35}={}) {
  const size=Math.min(width,height)/Math.max(1,Math.min(4,zoom));
  return {sx:(width-size)*Math.max(0,Math.min(100,x))/100,sy:(height-size)*Math.max(0,Math.min(100,y))/100,size};
}
