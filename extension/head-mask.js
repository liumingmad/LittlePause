// Google Selfie Multiclass labels: background, hair, body-skin, face-skin, clothes, accessories.
// Keep the dominant face/hair/accessory component, so clothing and unrelated faces do not become a head.
export function headAlpha(probabilities,face,width,height) {
  const count=width*height;
  if(probabilities.length!==count||face.length!==count)throw new Error('头像分割结果无效');
  const visited=new Uint8Array(count),queue=new Int32Array(count);
  let best=[],bestScore=0,facePixels=0;
  for(let start=0;start<count;start++) {
    if(visited[start]||probabilities[start]<.2)continue;
    let read=0,write=1,score=0;
    queue[0]=start;visited[start]=1;
    while(read<write) {
      const i=queue[read++],x=i%width,y=Math.floor(i/width);
      score+=face[i]>.5?face[i]:0;
      for(const next of [x>0?i-1:-1,x+1<width?i+1:-1,y>0?i-width:-1,y+1<height?i+width:-1]) {
        if(next>=0&&!visited[next]&&probabilities[next]>=.2){visited[next]=1;queue[write++]=next;}
      }
    }
    if(score>bestScore){bestScore=score;best=queue.slice(0,write);}
  }
  const alpha=new Uint8ClampedArray(count);
  for(const i of best) {
    const p=Math.max(0,Math.min(1,(probabilities[i]-.2)/.6));
    alpha[i]=Math.round(255*p*p*(3-2*p));
    if(face[i]>.5)facePixels++;
  }
  if(facePixels<count*.003||bestScore<count*.002)throw new Error('没有识别到清晰的脸，请将头像放大、居中后重试');
  return alpha;
}
export function alphaBounds(alpha,width,height) {
  let left=width,top=height,right=-1,bottom=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(alpha[y*width+x]>20){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  if(right<left)return null;
  return {x:left,y:top,width:right-left+1,height:bottom-top+1};
}
