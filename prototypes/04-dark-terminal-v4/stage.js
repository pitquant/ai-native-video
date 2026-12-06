const $=s=>document.querySelector(s), main=$('main'), stage=$('#stage');
const fmt=n=>n.toLocaleString('en-US'), clamp=x=>Math.max(0,Math.min(1,x)), ease=x=>1-(1-clamp(x))**3;
const features={
  yfinance:['美股 / ETF','免申请 API Key','日线、ETF 与期权行情'],
  OpenBB:['全球 AI 投研','多资产数据底座','股票、债券和宏观指标接入投研流程'],
  ccxt:['加密货币','标准化交易所接口','100 多家交易所的盘口与 K 线'],
  AKShare:['A 股主力','国内多市场行情','股票、期货与宏观数据'],
  TuShare:['财报基本面','财务数据查询','国内行情、历史财报与基础财务指标'],
  easyquotation:['轻量三件套 · 实时盘口','A 股盘口快照','轻量抓取新浪、腾讯的实时行情'],
  efinance:['轻量三件套 · 基金转债','补足基金与转债','ETF、公募基金与可转债历史行情'],
  Ashare:['轻量三件套 · 单文件','5 KB 双源接口','一个文件读取 A 股日线与分钟线']
};
let items,combos,scenes,cues,total,current;
window.setup=({cards,timeline})=>{
  items=cards.items.toSorted((a,b)=>b.stars-a.stars);combos=cards.slide2.combos;
  total=items.reduce((n,v)=>n+v.stars,0);({scenes,cues}=timeline);
  $('time').textContent=cards.slide1.footnote.match(/\d{4}-\d{2}-\d{2}/)[0].replaceAll('-','.');
};
function glyph(repo){
  // 每种线图对应工具所处理的数据形状，所有图形均无价格或收益刻度。
  const paths={
    yfinance:'M5 56H122 M16 47V24 M32 55V34 M48 44V17 M64 40V12 M80 48V29 M96 37V8 M112 32V4',
    OpenBB:'M8 10H32L62 33H118 M8 33H62 M8 56H32L62 33 M88 24L100 33L88 42',
    ccxt:'M9 14H86 M9 25H70 M9 36H52 M45 47H117 M59 58H117',
    AKShare:'M5 52H120 M12 46V31H26V46 M38 46V19H52V46 M65 46V25H79V46 M92 46V9H106V46',
    TuShare:'M10 7H113V58H10Z M10 22H113 M10 39H113 M41 22V58 M77 22V58',
    easyquotation:'M8 17H53 M8 33H64 M8 49H43 M74 17H115 M74 33H105 M74 49H119',
    efinance:'M10 44L62 60L115 44 M10 32L62 48L115 32 M10 21L62 5L115 21L62 37Z',
    Ashare:'M34 5H76L97 25V60H34Z M76 5V25H97 M45 36H83 M45 47H72'};
  if(!repo)return '';
  return `<svg class="glyph" viewBox="0 0 128 66" fill="none" stroke-linecap="round" aria-hidden="true"><path stroke="#467467" stroke-width="4" d="${paths[repo]}"/><path class="trace" stroke="#84ecc4" stroke-width="3" pathLength="100" stroke-dasharray="100" d="${paths[repo]}"/></svg>`;
}
function mount(scene){
  const {id,repo}=scene;current=id;
  stage.className=repo?'repo':id;
  $('.fine').textContent=id==='outro_combos'?'仅作开源技术与工程学习分享，不涉及个股与投资建议':'';
  if(id==='hook_pain'){
    main.innerHTML='<div class="kicker">个人量化 · 数据成本</div><h1>行情接口<br><em>一开始就要买？</em></h1><div class="ticket"><div class="ticket-head"><b>收费行情接口</b><div class="barcode"></div></div><div class="amount">几千到上万<small> / 年</small></div><div class="ticket-foot"><span>计费周期</span><b>按年订阅</b></div></div><p class="runner"><i></i>第一个回测 <b>尚未跑通</b></p>';
  }else if(id==='hook_reveal'){
    main.innerHTML=`<div class="kicker">个人量化 · 开源方案</div><h1 class="reveal-title"><em>${items.length} 个免费</em><br>开源行情库</h1><div class="total-panel"><label>GitHub 星数合计<span class="mono">${(total/10000).toFixed(1)} 万★</span></label><div class="counter mono"><b></b><small> ★</small></div><div class="breakdown">${items.map((v,i)=>`<i style="flex:${v.stars};background:hsl(${158+i*3} ${42-i*2}% ${69-i*4}%)"></i>`).join('')}</div><div class="small-note">按各库 Star 数占比分布</div></div><div class="reveal-foot">个人策略验证<b>零成本起步</b></div>`;
  }else if(repo||id==='market_intro'){
    const [market,feature,detail]=features[repo]??['按市场选库','先选市场，再看用途','美股、加密、A 股与轻量数据工具'];
    const rows=items.map((v,i)=>`<div class="row ${v.name===repo?'on':''}"><span class="index mono">${String(i+1).padStart(2,'0')}</span><b class="name">${v.name}</b><div class="track"><div class="fill" style="width:${100*v.stars/80000}%"></div></div><span class="value mono">${fmt(v.stars)}</span></div>`).join('');
    main.innerHTML=`<div class="kicker">${market}</div><h2>${repo??'行情库怎么选'}</h2><div class="focus-card"><h3>${feature}</h3><p>${detail}</p>${glyph(repo)}<i></i></div><div class="axis"><span>GitHub 星数排行</span><span class="mono">0 — 80,000 ★</span></div><div class="rows">${rows}</div>`;
  }else if(id==='twist_warning'){
    main.innerHTML='<div class="kicker">回测数据 · 风险检查</div><h2>当心虚高回测</h2><p class="sub">同一套策略，数据口径会改变结果。</p><div class="chart-box"><div class="chart-head"><b>回测曲线对照</b><span>走势示意 · 非实测收益</span></div><canvas width="836" height="380"></canvas></div><div class="legend"><i></i><div><strong>幸存者偏差假曲线</strong><p>缺退市股 ＋ 复权错位</p></div></div><div class="legend"><i></i><div><strong>真实口径曲线</strong><p>补齐退市股 ＋ 正确复权</p></div></div>';
  }else{
    main.innerHTML=`<div class="kicker">行情库 · 市场搭配</div><h2>四组行情工具</h2><p class="sub">按你的市场，选一组开始。</p><div class="combos">${combos.map(v=>`<div class="combo"><strong>${v.scene}</strong><b>${v.stack}</b></div>`).join('')}</div><div class="question"><small>聊聊使用体验</small>你拉行情时，踩过哪个接口的坑？</div>`;
  }
}
// 不使用价格或收益率数据。两条路径只演示数据偏差如何改变回测形状。
function drawWarning(progress,highlight){
  const c=$('canvas').getContext('2d'),w=836,h=380;
  c.clearRect(0,0,w,h);
  c.lineWidth=1;c.strokeStyle='#59383a';
  for(let x=16;x<w;x+=80){c.beginPath();c.moveTo(x,12);c.lineTo(x,h-20);c.stroke()}
  for(let y=25;y<h;y+=62){c.beginPath();c.moveTo(16,y);c.lineTo(w-16,y);c.stroke()}
  for(const bias of [false,true]){
    const pts=[];
    for(let i=0;i<=Math.floor(270*progress);i++){
      const t=i/270, noise=(Math.sin(t*33)*13+Math.sin(t*79)*8+Math.sin(t*131)*4)*Math.min(1,t*7);
      const y=282+noise*(bias?.68:1.5)-(bias?235*t**1.45:24*t+20*Math.sin(t*7));
      pts.push([18+799*t,y]);
    }
    const color=bias?'#ff877d':'#9de5d4';
    c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    c.strokeStyle=color;c.lineWidth=highlight===(bias?'bad':'good')?8:5;c.lineJoin='round';c.setLineDash(bias?[16,10]:[]);c.stroke();c.setLineDash([]);
    const [x,y]=pts.at(-1);c.beginPath();c.arc(x,y,7,0,2*Math.PI);c.fillStyle=color;c.fill();
  }
}
window.renderFrame=function(frame){
  const t=frame/30,scene=scenes.findLast(s=>s.start<=t),cue=cues.find(c=>c.start<=t&&t<c.end),local=t-scene.start;
  if(scene.id!==current)mount(scene);
  $('.caption span').textContent=cue?.text??'';
  let phase=0;
  if(scene.id==='hook_pain'){
    phase=Math.round(18*ease(local/.85));$('.ticket').style.transform=`translateY(${18-phase}px)`;
    const sweep=ease((t-4.78)/1.25);$('.ticket').style.setProperty('--scan',`${-180+1280*sweep}px`);
    const emphasis=t>=7.66;const status=ease((t-7.66)/.65);$('.runner').style.transform=`translateX(${18*status}px)`;
    phase+=`/${Math.round(1280*sweep)}/${Math.round(status*100)}`;$('.runner').style.color=emphasis?'#ffcd95':'';$('.ticket').style.filter=t>=4.78&&t<7.66?'brightness(1.07)':'';
  }else if(scene.id==='hook_reveal'){
    const progress=ease((local-.1)/2.1);
    phase=Math.round(total*progress);$('.counter b').textContent=fmt(phase);
    $('.breakdown').style.clipPath=`inset(0 ${100*(1-progress)}% 0 0)`;
  }else if(scene.repo||scene.id==='market_intro'){
    phase=Math.round(100*ease(local/.8));$('.focus-card i').style.transform=`scaleX(${phase/100})`;
    $('.focus-card').style.transform=`translateX(${(phase/100-1)*16}px)`;
    const trace=$('.trace');if(trace){const draw=ease(local/1.45);trace.style.strokeDashoffset=100*(1-draw);phase+=`/${Math.round(100*draw)}`;}
  }else if(scene.id==='twist_warning'){
    phase=Math.min(270,Math.floor(270*(.08+.92*clamp(local/18.2))));
    const highlight=t>=86.12?'bad':t>=82.44?'good':'';
    const [bad,good]=document.querySelectorAll('.legend');bad.classList.toggle('hot',highlight==='bad');good.classList.toggle('good',highlight==='good');drawWarning(phase/270,highlight);
  }else{
    phase=Math.round(100*ease(local/.8));$('.combos').style.transform=`translateY(${(1-phase/100)*19}px)`;
    $('.question').style.opacity=t>=98.98?'1':'.68';
  }
  // 章节进度用已校定的语句推进，片尾截图区保持完全静止。
  const last=cues.findLast(c=>c.start<=t);$('.sectionline i').style.width=`${100*(last.id+1)/cues.length}%`;
  return `${current}/${cue?.id}/${last.id}/${phase}`;
};
