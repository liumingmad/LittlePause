/* MediaPipe and its model are bundled locally. No photo leaves this worker. */
importScripts('vendor/mediapipe/vision_bundle.js');
let segmenterPromise,tail=Promise.resolve();
function getSegmenter() {
  if(!segmenterPromise)segmenterPromise=(async()=>{
    const base=new URL('vendor/mediapipe/',self.location.href).href;
    return Vision.ImageSegmenter.createFromOptions(await Vision.FilesetResolver.forVisionTasks(base+'wasm'),{
      baseOptions:{modelAssetPath:base+'selfie_multiclass_256x256.tflite',delegate:'CPU'},
      runningMode:'IMAGE',outputConfidenceMasks:true,outputCategoryMask:false
    });
  })().catch(error=>{segmenterPromise=null;throw error;});
  return segmenterPromise;
}
async function run({id,image}) {
  let result;
  try {
    self.postMessage({id,status:'loading'});
    const segmenter=await getSegmenter();
    self.postMessage({id,status:'processing'});
    result=segmenter.segment(image);
    const masks=result.confidenceMasks;
    if(masks?.length!==6)throw new Error('头像分割模型输出无效');
    const width=masks[0].width,height=masks[0].height;
    const hair=masks[1].getAsFloat32Array(),face=masks[3].getAsFloat32Array().slice(),accessories=masks[5].getAsFloat32Array();
    const probabilities=new Float32Array(face.length);
    for(let i=0;i<face.length;i++)probabilities[i]=Math.min(1,hair[i]+face[i]+accessories[i]);
    self.postMessage({id,width,height,probabilities,face},[probabilities.buffer,face.buffer]);
  }catch(error){self.postMessage({id,error:error.message||'本地抠图失败，请重试'});}
  finally{result?.close();image?.close();}
}
self.onmessage=event=>{tail=tail.then(()=>run(event.data)).catch(()=>{});};
