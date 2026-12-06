import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {once} from 'node:events';
import {spawn,execFileSync} from 'node:child_process';
import {chromium} from 'playwright-core';

const root=path.dirname(fileURLToPath(import.meta.url));process.chdir(root);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const timeline=read('../v4-scriptA-cues.json'),cards=read('../../16-free-market-data-api-top8/cards.json');
const fps=30,duration=timeline.scenes.at(-1).end,frames=Math.round(duration*fps);
const frameAt=t=>Math.ceil(t*fps-1e-8), command=process.argv[2];
const times=[0,5.6,16.5,21.2,29.3,38,45.4,53.3,58.2,62.5,66.2,70.6,78.5,84.8,93.2,103.2];
const samples=times.map(frameAt),start=performance.now();fs.mkdirSync('.render',{recursive:true});
const ff=args=>execFileSync('ffmpeg',['-v','error','-y',...args],{stdio:'inherit'});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || undefined,headless:true,args:['--no-sandbox','--hide-scrollbars','--force-color-profile=srgb']});
let shots=0;
try{
 const page=await browser.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:1});
 await page.goto(pathToFileURL(path.join(root,'deck.html')).href);
 await page.evaluate(payload=>window.setup(payload),{cards,timeline});
 await page.evaluate(async()=>{window.renderFrame(0);await document.fonts.ready});
 const session=await page.context().newCDPSession(page);
 let key,image;
 async function capture(frame,format='jpeg'){
   const state=await page.evaluate(f=>window.renderFrame(f),frame);
   if(state!==key||format==='png'){
     const params=format==='jpeg'?{format,quality:95}:{format};
     const shot=await session.send('Page.captureScreenshot',{...params,optimizeForSpeed:true,fromSurface:true});
     image=Buffer.from(shot.data,'base64');key=state;shots++;
   }
   return image;
 }
 if(command==='--still'){
   const t=Number(process.argv[3]);if(!Number.isFinite(t)||t<0||t>=duration)throw new Error('请输入片内秒数');
   fs.writeFileSync(process.argv[4]??`still-${t}s.png`,await capture(Math.floor(t*fps+1e-8),'png'));
 }else if(command==='--proof'){
   for(const [i,f] of samples.entries())fs.writeFileSync(`.render/sample-${String(i).padStart(2,'0')}.jpg`,await capture(f));
   ff(['-framerate','1','-i','.render/sample-%02d.jpg','-vf','scale=225:400,tile=4x4:padding=5:color=0x567069','-frames:v','1','.render/proof.jpg']);
   const verify=new Set([...samples,...timeline.cues.flatMap(c=>[frameAt(c.start),frameAt(c.end)-1]),...timeline.scenes.slice(1).flatMap(s=>[frameAt(s.start)-1,frameAt(s.start)])]);
   for(const f of verify){
     const t=f/fps,scene=timeline.scenes.findLast(s=>t>=s.start),cue=timeline.cues.find(c=>c.start<=t&&t<c.end);
     const state=await page.evaluate(f=>{
       window.renderFrame(f);const overflow=[];
       const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
       while(walker.nextNode()){
         const n=walker.currentNode;if(!n.textContent.trim()||n.parentElement.closest('script,style'))continue;
         const range=new Range();range.selectNodeContents(n);const r=range.getBoundingClientRect();
         if(r.width&&(r.left<60||r.right>970||r.bottom>1640||(n.parentElement.closest('main')&&r.bottom>1412)))overflow.push(n.textContent);
       }
       for(const n of document.querySelectorAll('.name')){
         const range=new Range();range.selectNodeContents(n);
         if(range.getBoundingClientRect().right+5>n.nextElementSibling.getBoundingClientRect().left)overflow.push(n.textContent);
       }
       return {id:document.querySelector('#stage').className,repo:document.querySelector('.row.on .name')?.textContent,cue:document.querySelector('.caption span').textContent,overflow,bars:[...document.querySelectorAll('.fill')].map(n=>n.getBoundingClientRect().width/n.parentElement.clientWidth)};
     },f);
     const sorted=cards.items.toSorted((a,b)=>b.stars-a.stars);
     if(state.bars.some((n,i)=>Math.abs(n-sorted[i].stars/80000)>.0001)||state.overflow.length||state.id!==(scene.repo?'repo':scene.id)||state.repo!==scene.repo||state.cue!==(cue?.text??''))throw new Error(`frame ${f} ${JSON.stringify(state)}`);
   }
   console.log(`Checked ${verify.size} frames`);
 }else{
   const encoder=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-c:v','mjpeg','-threads','3','-framerate',String(fps),'-i','pipe:0','-i',timeline.audio_wav,'-map','0:v','-map','1:a','-af','apad','-t',String(duration),'-vf','scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709','-c:v','libx264','-threads','5','-crf','16','-preset','veryfast','-pix_fmt','yuv420p','-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-c:a','aac','-b:a','192k','-movflags','+faststart','.render/final.mp4'],{stdio:['pipe','ignore','inherit']});
   const finished=once(encoder,'close');
   for(let f=0;f<frames;f++)if(!encoder.stdin.write(await capture(f)))await once(encoder.stdin,'drain');
   encoder.stdin.end();if((await finished)[0]!==0)throw new Error('FFmpeg encoding failed');fs.renameSync('.render/final.mp4','final.mp4');
   const keep=samples.map(f=>`eq(n,${f})`).join('+');
   const label="drawtext=fontfile=/usr/share/fonts/truetype/ubuntu/UbuntuMono-R.ttf:fontsize=19:fontcolor=white:x=10:y=488:text='%{pts\\:hms}'";
   ff(['-i','final.mp4','-vf',`select='${keep}',scale=270:480,pad=282:514:6:4:color=0x263a37,${label},tile=4x4`,'-frames:v','1','keyframes.png']);
 }
}finally{await browser.close()}
console.log(`${command??'full'}: ${frames} frames, ${shots} captures, elapsed ${((performance.now()-start)/1000).toFixed(2)} s`);
