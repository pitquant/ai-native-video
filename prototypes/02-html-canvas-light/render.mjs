import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';

const root=path.dirname(fileURLToPath(import.meta.url));
process.chdir(root);
fs.mkdirSync('.render',{recursive:true});
const readJson=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const cards=readJson(process.env.CARDS_JSON ?? '../../samples/cards.json');
const source=process.env.VOICE_DIR ?? './voice';
const wav=path.join(source,'minimax-48k.wav');
const voice=readJson(path.join(source,'minimax.words.json'));
const {words,script}=voice;
const fps=30, frameAt=time=>Math.ceil(time*fps-1e-8);
const duration=Number(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',wav]));
const frames=frameAt(duration+.7), end=frames/fps;
// 逐句对听写时间轴定位。30 秒边界有一段重复的 Ashare，字幕以口播原稿切句。
const spans=[[0,2],[3,16],[17,29],[30,38],[39,46],[47,54],[55,61],[62,73],[74,80],[81,88],
  [89,96],[97,102],[109,118],[119,126],[127,132],[133,136],[137,144],[145,147],[148,156]];
const phrases=script.match(/[^，。；、？]+[，。；、？]/gu);
if(phrases.length!==spans.length||phrases.join('')!==script)throw new Error('口播原稿与时间轴句数不一致');
const cues=spans.map(([first,last],i)=>({start:words[first].start,end:words[last].end,text:phrases[i]}));
const starts=[39,47,55,62,75,81,89,97].map(i=>words[i].start);
const samples=[0,8.6,10.9,13.6,16.3,19,21.5,24.1,26.3,28.6,31.2,33.4,35.1,36.4,38.2,42.3].map(frameAt);
const run=args=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{stdio:'inherit'});
const clock=performance.now();
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || undefined,headless:true,args:['--no-sandbox','--hide-scrollbars','--force-color-profile=srgb']});
try{
  const page=await browser.newPage({viewport:{width:1080,height:1440},deviceScaleFactor:1});
  await page.goto(pathToFileURL(path.join(root,'deck.html')).href);
  await page.evaluate(payload=>window.setup(payload),{cards,cues,starts});
  await page.evaluate(async()=>{window.renderFrame(0);await document.fonts.ready});
  const session=await page.context().newCDPSession(page);
  let previousKey, previousImage;
  async function capture(frame){
    const key=await page.evaluate(f=>window.renderFrame(f),frame);
    if(key!==previousKey){
      const shot=await session.send('Page.captureScreenshot',{format:'png',optimizeForSpeed:true,fromSurface:true});
      previousImage=Buffer.from(shot.data,'base64'); previousKey=key;
    }
    return previousImage;
  }
  if(process.argv[2]==='--still'){
    const frame=Number(process.argv[3]);
    if(!Number.isInteger(frame)||frame<0||frame>=frames)throw new Error(`帧号必须在 0–${frames-1} 之间`);
    fs.writeFileSync(process.argv[4]??`still-${frame}.png`,await capture(frame));
  }else if(process.argv[2]==='--proof'){
    const testFrames=new Set([...samples,...cues.map(c=>frameAt(c.start)),...starts.flatMap(t=>[frameAt(t)-1,frameAt(t)])]);
    for(const f of testFrames){
      await capture(f);
      const state=await page.evaluate(()=>{
        const errors=[];
        const labels=document.querySelectorAll('header span,header time,h1,h2,.total strong,.total p,.axis span,.name,.value,.basic-active .extra,.use,.combo b,.combo strong,.step h3,.step p,.warning,.caption span');
        for(const el of labels){
          if(!el.checkVisibility()||!el.textContent)continue;
          const range=new Range();range.selectNodeContents(el);
          const r=range.getBoundingClientRect();
          if(r.left<62||r.right>914||r.bottom>(el.closest('.caption')?1245:1128))errors.push(el.textContent);
        }
        for(const el of document.querySelectorAll('.name')){
          const nameRange=new Range();nameRange.selectNodeContents(el);
          if(nameRange.getBoundingClientRect().right+8>el.nextElementSibling.getBoundingClientRect().left)errors.push(`${el.textContent} 与下一列重叠`);
        }
        return {errors,caption:document.querySelector('.caption span').textContent,
          active:document.querySelector('.basic-active .name')?.textContent,
          widths:[...document.querySelectorAll('.track')].map(t=>t.firstElementChild.getBoundingClientRect().width/t.clientWidth)};
      });
      const t=f/fps, expected=cues.find(c=>t>=c.start&&t<c.end)?.text??'';
      if(state.errors.length||state.caption!==expected)throw new Error(`frame ${f}: ${JSON.stringify(state)}`);
      if(t>=starts[0]&&t<cues[12].start){
        const active=cards.items[starts.findLastIndex(s=>t>=s)].name;
        if(state.active!==active||state.widths.length!==cards.items.length||state.widths.some((r,i)=>Math.abs(r-cards.items[i].stars/80000)>.0001))throw new Error(`frame ${f}: 排名高亮或图表刻度有误`);
      }
    }
    console.log(`checked ${testFrames.size} frames / ${cues.length} script captions / ${starts.length} rank onsets`);
  }else{
    const tmp='.render/final.mp4';
    const encoder=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-c:v','png','-framerate',`${fps}`,'-i','pipe:0','-i',wav,'-map','0:v','-map','1:a','-vf','scale=out_color_matrix=bt709','-af','apad','-t',String(end),'-c:v','libx264','-threads','3','-crf','17','-preset','veryfast','-pix_fmt','yuv420p','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-c:a','aac','-b:a','160k','-movflags','+faststart',tmp],{stdio:['pipe','ignore','inherit']});
    const finished=once(encoder,'close');
    for(let f=0;f<frames;f++)if(!encoder.stdin.write(await capture(f)))await once(encoder.stdin,'drain');
    encoder.stdin.end();
    if((await finished)[0]!==0)throw new Error('FFmpeg 编码失败');
    fs.renameSync(tmp,'final.mp4');
    const keep=samples.map(f=>`eq(n,${f})`).join('+');
    const label="drawtext=fontfile=/usr/share/fonts/truetype/ubuntu/UbuntuMono-R.ttf:fontsize=20:fontcolor=white:x=8:y=361:text='%{pts\\:hms}'";
    run(['-i','final.mp4','-vf',`select='${keep}',scale=264:352,pad=276:386:6:4:color=0x233239,${label},tile=4x4`,'-frames:v','1','keyframes.png']);
    run(['-i','final.mp4','-vf',"select='eq(n,0)+eq(n,30)',scale=180:240,tile=2x1",'-frames:v','1','.render/cover-180.png']);
  }
}finally{await browser.close()}
console.log(`${frames} frames, ${end.toFixed(3)} s, elapsed ${((performance.now()-clock)/1000).toFixed(2)} s`);
