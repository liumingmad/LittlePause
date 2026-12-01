export function uploadName(filename='') {
  return String(filename).replace(/\.[^.]+$/,'').trim().slice(0,60)||'本地伙伴';
}
export function validateUpload(file) {
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('请选择 JPG、PNG 或 WebP 图片');
  if(!file.size||file.size>10*1024*1024)throw new Error('图片须在 10 MB 以内，请换一张');
}
export async function decodeUpload(file) {
  validateUpload(file);
  let bitmap;
  try{bitmap=await createImageBitmap(file);}catch{throw new Error('图片无法读取，请换一张 JPG、PNG 或 WebP 图片');}
  if(bitmap.width*bitmap.height>40000000){bitmap.close();throw new Error('图片尺寸太大，请缩小到 4000 万像素以内');}
  return bitmap;
}
