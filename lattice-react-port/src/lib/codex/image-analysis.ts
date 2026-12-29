import { sha256Hex } from "./receipt";
import type { ImageAnalysis } from "./types";
export async function analyzeImage(file: File): Promise<ImageAnalysis> {
 try {
  if (!file.type.startsWith("image/")) throw new Error("Select an image file.");
  const url=URL.createObjectURL(file); const img=new Image();
  await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(new Error("Image could not be decoded."));img.src=url;});
  const canvas=document.createElement("canvas"); const w=Math.min(256,img.naturalWidth),h=Math.min(256,img.naturalHeight); canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d"); if(!ctx) throw new Error("Canvas unavailable."); ctx.drawImage(img,0,0,w,h); URL.revokeObjectURL(url);
  const data=ctx.getImageData(0,0,w,h).data; let lum=0,lum2=0,weight=0,sx=0,sy=0,edges=0;
  const grid=new Float64Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;const l=(.2126*data[i]!+.7152*data[i+1]!+.0722*data[i+2]!)/255;grid[y*w+x]=l;lum+=l;lum2+=l*l;const wt=Math.max(0,l-.35);weight+=wt;sx+=((x+.5)/w-.5)*wt;sy+=((y+.5)/h-.5)*wt;if(x&&y&&Math.abs(l-grid[y*w+x-1]!)+Math.abs(l-grid[(y-1)*w+x]!)>.22)edges++;}
  const mean=lum/(w*h),contrast=Math.sqrt(Math.max(0,lum2/(w*h)-mean*mean)); const scores=[];
  for(let order=3;order<=12;order++){let score=0,n=0;for(let y=0;y<h;y+=2)for(let x=0;x<w/2;x+=2){const a=grid[y*w+x]!,b=grid[y*w+(w-1-x)]!;score+=Math.abs(a-b);n++;}scores.push({order,score:1-score/Math.max(1,n)});}
  const best=scores.reduce((a,b)=>b.score>a.score?b:a).order;
  return {status:"OBSERVED",fileName:file.name,fileSize:file.size,mime:file.type,width:img.naturalWidth,height:img.naturalHeight,sha256:await sha256Hex(await file.arrayBuffer()),meanLuminance:Number(mean.toFixed(5)),contrast:Number(contrast.toFixed(5)),centroid:{x:Number((weight?sx/weight:0).toFixed(5)),y:Number((weight?sy/weight:0).toFixed(5))},edgeDensity:Number((edges/(w*h)).toFixed(5)),symmetryScores:scores,bestOrder:best};
 } catch(e) {return {status:"FAILED",error:e instanceof Error?e.message:String(e),fileName:file.name,fileSize:file.size,mime:file.type,width:0,height:0,sha256:null,meanLuminance:0,contrast:0,centroid:{x:0,y:0},edgeDensity:0,symmetryScores:[],bestOrder:0};}
}