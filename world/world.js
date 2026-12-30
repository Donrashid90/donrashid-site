/* Coastlines: Natural Earth. Relief: GEBCO 08 via NASA Earth Observatory.
   The illuminated cities, ocean and raised edges are an artistic treatment. */
'use strict';
if(document.documentElement.classList.contains('opening')){
const embedded = parent!==window && location.hash==='#entry';
function tellHost(message){if(embedded)parent.postMessage(message,location.origin)}
let firstPaint=false;
const $ = id => document.getElementById(id);
const stage=$('stage'),surface=$('surface'),light=$('illume'),ctx=surface.getContext('2d',{alpha:false}),fx=light.getContext('2d');
const movie=$('film'),intro=$('intro'),page=$('experience'),menu=$('drawer');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b)), ease=u=>1-(1-clamp(u,0,1))**3;
const interp=(a,b,f)=>a+(b-a)*f, tau=2*Math.PI;
const rects={"AN":[291,1287,2936,197],"OC":[2808,735,670,490],"SA":[862,624,584,676],"AF":[1573,401,740,713],"AS":[1974,10,1443,885],"NA":[163,0,1514,739],"EU":[1532,7,807,485]};
const regions=[
 ['EU','Europe','Main site','Enter main site','/#top',1822,166,1822,315],
 ['NA','North America','YouTube','Watch on YouTube','https://www.youtube.com/@donrashidofficial',840,233,834,353],
 ['AF','Africa','DR Social','Join DR Social','https://social.donrashid.com/',1812,681,1900,759],
 ['AS','Asia','DR Studio','Open DR Studio','https://drstudio.donrashid.com/',2715,335,2750,395],
 ['SA','South America','DR Games','Open DR Games','https://games.donrashid.com/',1240,854,1201,898],
 ['OC','Oceania','Merch','Shop the collection','https://shop.donrashid.com/',3023,995,3033,987],
 ['AN','Antarctica','DR Phoenix','Explore DR Phoenix','https://trade.donrashid.com/',1810,1393,1800,1376]
].map(([id,area,name,action,url,x,y,cx,cy])=>({id,area,name,action,url,x,y,cx,cy,box:rects[id],lift:id==='EU'?1:0}));
const byId=Object.fromEntries(regions.map(r=>[r.id,r]));
const cities=[['NA',649.3,466.3,'Los Angeles'],['EU',1822.34,351.2,'Bern'],['AF',2136.4,798.7,'Malindi']];
let w,h,dpr,mid,topBand,bottomBand,unit,mobile,tiny,initialZ,cap;
let current=regions[0],locked=false,observed=null,handle=0,dirty=true,frameTime=0,lastGlow=0;
let mode='loading',ready=false,pending=false,touring=false,tourLast=0,timer=0,serial=0;
let cam={z:1,x:1800,y:754},target={...cam},reveal=0,flare=0,stars=[],hoverTask;
let mapZoom=0,pan=null,hold=null,overview=false,flight=null;
const points=new Map();
function picture(url,priority='high'){
 const img=new Image();img.fetchPriority=priority;img.src=url+'.webp';return img;
}
// Keep decorations off the critical path. Never synchronously decode an
// unfinished image on a frame that is animating the camera.
const loading=[];
let sea=null;
function decoration(url,assign){
 const img=picture(url,'low');
 img.decode().then(()=>{assign(img);dirty=true;run()},()=>{});
}
const symbol=s=>'<svg aria-hidden="true"><use href="#'+s+'"/></svg>';
function build(r){
 r.plate=picture(r.id);
 loading.push(r.plate.decode().then(()=>{
  const [,,width,height]=r.box;
  const tmp=document.createElement('canvas');
  tmp.width=Math.ceil(width/3);tmp.height=Math.ceil(height/3);
  const p=tmp.getContext('2d',{willReadFrequently:true});p.drawImage(r.plate,0,0,tmp.width,tmp.height);
  r.stride=tmp.width;
  const pixels=p.getImageData(0,0,tmp.width,tmp.height).data;
  r.hit=new Uint8Array(tmp.width*tmp.height);
  for(let i=0;i<r.hit.length;i++)r.hit[i]=pixels[4*i+3];
  tmp.width=0;
 }));
 const insert=(id,markup)=>{
  const b=document.createElement('button');
  b.innerHTML=markup;b.title=r.name+' · '+r.area;
  b.setAttribute('aria-label',r.area+', '+r.name);b.dataset.id=r.id;
  $(id).append(b);return b;
 };
 r.pin=insert('places',symbol(r.id)+'<span>'+r.name+'</span>');r.pin.className='pin';r.pin.removeAttribute('title');r.pin.tabIndex=-1;
 function choose(e){
  if(menu.open)menu.close();
  focusOn(r);
  if(!e.detail)$('go').focus({preventScroll:true});
 }
 r.pin.addEventListener('click',e=>{if(!e.detail)choose(e)});
 r.short=insert('shortcuts',symbol(r.id));r.short.onclick=choose;
 r.item=insert('items',symbol(r.id)+r.name+'<small>'+r.area+'</small>');r.item.onclick=choose;
}
regions.forEach(build);
decoration('sea',image=>{sea=image});
for(const r of regions)decoration(r.id+'-light',image=>{r.glow=image});
function select(r,force){
 if(r===current&&!force)return;
 current=r;
 for(const a of regions){
   a.pin.classList.toggle('selected',a===r);
   a.short.classList.toggle('active',a===r);
   a.short.setAttribute('aria-pressed',String(a===r));
   a.item.setAttribute('aria-pressed',String(a===r));
 }
 $('region').textContent=r.area;
 $('go').firstElementChild.textContent=r.action;
 $('go').href=r.url;
 const sameTab=r.url.startsWith('/') || r.id==='SA' || r.id==='AN';
 $('go').target=sameTab?'_top':'_blank';
 $('go').setAttribute('aria-label',r.action+', '+r.area+(sameTab?'':' (opens in a new tab)'));
 dirty=true;run();
}
function layout(){
 w=stage.clientWidth;h=stage.clientHeight;
 mobile=matchMedia('(max-width:760px) and (min-height:541px), (max-aspect-ratio:4/5) and (min-height:541px)').matches;
 tiny=h<=540;
 topBand=Math.round(document.querySelector('h1').getBoundingClientRect().bottom)+(tiny?9:mobile?20:clamp(h*.03,19,50));
 bottomBand=Math.round(h-$(mobile?'tools':'action').getBoundingClientRect().top)+(tiny?4:mobile?11:18);
 mid=(topBand+h-bottomBand)/2;
 unit=Math.min(w/3520,Math.max(115,h-bottomBand-topBand)/1520);
 initialZ=mobile?clamp((h-bottomBand-topBand)/1520/unit,1,2.55):1;
 cap=Math.max(initialZ*1.65,3.25);
 dpr=Math.min(devicePixelRatio||1,2.4,Math.sqrt(4200000/w/h));
 for(const c of [surface,light]){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr)}
 let s=256;
 function random(){s=(s*16807)%2147483647;return s/2147483647}
 stars=Array.from({length:Math.min(620,w*h*.00043)},()=>[random()*w,random()*h,random(),random()]);
 mapZoom=0;dirty=true;
}
function home(deep=false){
 return {x:1800,y:754,z:deep?initialZ:1};
}
function updateControls(){
 $('minus').disabled=target.z<=1.001;
 $('plus').disabled=target.z>=cap-.001;
}
function zoomTo(c,instant=false){
 flight=null;
 const z=clamp(c.z,1,cap);
 if(mobile&&z===1)c=home();
 const rimX=Math.min(1800,.36*w/unit/z),rimY=Math.min(754,.27*(h-topBand-bottomBand)/unit/z);
 target={x:clamp(c.x,rimX,3600-rimX),y:clamp(c.y,rimY,1508-rimY),z};
 if(instant || reduce.matches)cam={...target};
 updateControls();dirty=true;run();
}
function reset(normal=false){
 locked=false;select(regions[0]);zoomTo(home(normal));observed=null;
}
function focusOn(r,automatic=false){
 if(!automatic)stopTour();
 if(document.activeElement?.classList.contains("pin"))document.activeElement.blur();
 clearTimeout(hoverTask);select(r);locked=true;observed=r;
 const z=mobile?Math.min(cap,Math.max(2.8,initialZ*1.29)):tiny?1.53:1.66;
 zoomTo({x:r.cx,y:r.cy-20,z});
 if(!reduce.matches){
  const travel=Math.hypot(cam.x-target.x,cam.y-target.y)*unit*cam.z/w;
  flight={start:performance.now(),from:{...cam},duration:(automatic?1150:750)+Math.min(350,travel*260),sweep:clamp(travel,0,1)}
 }
}
function changeZoom(f,x=w/2,y=mid){
 const z=clamp(target.z*f,1,cap);
 if(z<=1.001){zoomTo(home());locked=false;return}
 zoomTo({x:target.x+(x-w/2)*(1/target.z-1/z)/unit,y:target.y+(y-mid)*(1/target.z-1/z)/unit,z});
}
function xAt(x){return w/2+(x-cam.x)*cam.z*unit}
function yAt(y){return mid+(y-cam.y)*cam.z*unit}
function proj(r,x,y){
 const L=cam.z*unit, a=r.lift;
 return [xAt(x)+(x-r.cx)*L*a*.018,yAt(y)+(y-r.cy)*L*a*.018-rise(r)];
}
function rise(r){return clamp(70*unit*cam.z,tiny?9:13,tiny?19:mobile?28:47)*r.lift}
function circle(g,x,y,rad,paint,outline){
 if(rad<.01)return;
 g.beginPath();g.arc(x,y,rad,0,tau);
 if(paint){g.fillStyle=paint;g.fill()}
 if(outline){g.strokeStyle=outline;g.stroke()}
}
function glow(g,x,y,rad,strength){
 if(rad<1)return;
 const grad=g.createRadialGradient(x,y,0,x,y,rad);
 for(const [p,k] of [[0,1],[.13,.53],[.34,.18],[.7,.044],[1,0]])
   grad.addColorStop(p,'rgba(255,163,59,'+strength*k+')');
 g.fillStyle=grad;g.fillRect(x-rad,y-rad,rad*2,rad*2);
}
function ocean(s){
 ctx.fillStyle='#08090b';ctx.fillRect(0,0,w,h);
 if(sea)ctx.drawImage(sea,xAt(0),yAt(0),3600*s,1520*s);
 ctx.lineWidth=.75;ctx.strokeStyle='rgba(181,166,137,.094)';
 ctx.beginPath();
 for(let i=-11;i<=11;i++){
  const a=(i*15-5)*9.58;
  for(let t=90;t>=-84;t-=4){
   const x=xAt(1800+a*(1-.177*(t/90)**2)),y=yAt(770-8.92*t);
   t===90?ctx.moveTo(x,y):ctx.lineTo(x,y)
  }
 }
 for(let i=-5;i<=5;i++){let y=yAt(770-8.92*i*15);ctx.moveTo(xAt(24),y);ctx.lineTo(xAt(3576),y)}
 ctx.stroke();
 for(const [x,y,a,b] of stars){
   const px=x+(1800-cam.x)*s*b*.29,py=y+(754-cam.y)*s*b*.29;
   ctx.fillStyle='rgba(238,193,126,'+(.045+.36*b*b)+')';ctx.fillRect(px,py,.5+a*1.3,.5+a*1.3);
 }
 const vignette=ctx.createRadialGradient(w/2,mid,0,w/2,mid,Math.max(w*.57,h*.5));
 vignette.addColorStop(0,'#05070900');vignette.addColorStop(.74,'#05070908');vignette.addColorStop(1,'#08090be8');
 ctx.fillStyle=vignette;ctx.fillRect(0,0,w,h);
}
function compass(s){
 if(s<.18)return;
 const x=xAt(490),y=yAt(990),a=clamp(s*130,27,72);
 if(x<-80||x>w+80||y<topBand||y>h-bottomBand)return;
 ctx.save();ctx.translate(x,y);ctx.strokeStyle='#e5c38e';ctx.globalAlpha=.4;ctx.lineWidth=.75;
 circle(ctx,0,0,a*.76,null,'#bf9762');circle(ctx,0,0,a*.88,null,'#b69869');
 for(let n=0;n<48;n++){
  ctx.beginPath();ctx.moveTo(0,a*.81);ctx.lineTo(0,a*(n%3?.87:.93));ctx.stroke();ctx.rotate(tau/48)
 }
 for(let n=0;n<8;n++){
  const b=n%2?a*.56:a;
  ctx.beginPath();ctx.moveTo(-a*.108,0);ctx.lineTo(0,-b);ctx.lineTo(a*.108,0);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-a*.108,0);ctx.lineTo(0,-b);ctx.lineTo(0,0);ctx.fillStyle='#ddbd8b';ctx.fill();
  ctx.rotate(tau/8);
 }
 circle(ctx,0,0,a*.105,'#101113','#dab578');
 ctx.font='bold 12px Space, sans-serif';ctx.textAlign='center';ctx.fillStyle='#ffdea5';ctx.fillText('N',0,-a-8);
 ctx.restore()
}
function paintMap(){
 const s=unit*cam.z;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.imageSmoothingQuality='medium';
 ocean(s);compass(s);
 let compact=s<.238 ||(tiny&&s<.255);
 const all=mobile && cam.z<1.055 && Math.abs(cam.x-1800)<100 && Math.abs(cam.y-754)<70;
 if(all!==overview){overview=all;page.classList.toggle('overview',all);mapZoom=0}
 if(compact!==stage.classList.contains('compact')){stage.classList.toggle('compact',compact);mapZoom=0}
 if(!mapZoom){
  for(const r of regions){r.pw=r.pin.offsetWidth;r.ph=r.pin.offsetHeight}
  mapZoom=s;
 }
 const order=regions.slice().sort((a,b)=>a.lift-b.lift);
 for(const r of order){
  const [x,y,bw,bh]=r.box;
  const [px,py]=proj(r,x,y),scale=s*(1+r.lift*.018);
  if(px+bw*scale<0 || px>w || py+bh*scale<0 || py>h)continue;
  ctx.save();
  if(r.glow&&r.lift>.002){
   ctx.globalAlpha=Math.min(1,r.lift*.99);
   ctx.drawImage(r.glow,xAt(x-90),yAt(y-90),(bw+180)*s,(bh+180)*s);
   ctx.globalAlpha=r.lift*.57;ctx.drawImage(r.glow,px-90*scale,py-90*scale,(bw+180)*scale,(bh+180)*scale);
  }
  ctx.globalAlpha=.93+.07*r.lift;
  if(r.plate.naturalWidth){
    ctx.drawImage(r.plate,px,py,bw*scale,bh*scale);
    if(r.lift>.01){
      ctx.globalCompositeOperation='lighter';ctx.globalAlpha=r.lift*.38;ctx.drawImage(r.plate,px,py,bw*scale,bh*scale)
    }
  }
  ctx.restore()
 }
 for(const r of regions){
  let [x,y]=proj(r,r.x,r.y);
  if(overview){
    const gap=h-topBand-bottomBand,tight=gap<315;
    const rowTop=mid-Math.min(gap*.39,s*800+58);
    const rowBottom=mid+Math.min(gap*.227,s*552+24);
    const limits={
      NA:[.195,rowTop],EU:[.505,rowTop],AS:[.813,rowTop],
      SA:[.176,rowBottom],AF:[.50,mid+(tight?31:39)],OC:[.835,rowBottom],
      AN:[.50,mid+Math.min(gap*.406,s*715+54)]
    };
    x=w*limits[r.id][0];y=limits[r.id][1]
  }
  const py=Math.max(topBand-5+r.ph/2,Math.min(y,h-bottomBand-r.ph/2+6));
  const inRange=overview||x>=r.pw/2+4&&x<=w-r.pw/2-4 && y>=topBand-16&&y<h-bottomBand+14;
  r.pin.style.transform='translate3d('+Math.round(x-r.pw/2)+'px,'+Math.round(py-r.ph/2)+'px,0)';
  r.pin.setAttribute('aria-hidden',String(!inRange));r.bx=x;r.by=py;
 }
}
function drawLight(now){
 const t=reduce.matches?0:now/1000,s=unit*cam.z;
 fx.setTransform(dpr,0,0,dpr,0,0);fx.clearRect(0,0,w,h);
 const loc=cities.map(c=>proj(byId[c[0]],c[1],c[2]));
 const arc=(a,b,offsetX,offsetY,progress)=>{
  const c=[(a[0]+b[0])/2+offsetX,(a[1]+b[1])/2+offsetY];
  fx.save();fx.beginPath();fx.moveTo(...a);fx.quadraticCurveTo(...c,...b);
  fx.shadowColor='#ffac39';fx.shadowBlur=5*dpr;
  fx.strokeStyle='rgba(255,182,92,.27)';fx.lineWidth=3;fx.stroke();
  fx.strokeStyle='#f8cf88dc';fx.lineWidth=1;fx.stroke();fx.shadowBlur=0;
  for(let n=19;n>=0;n--){
    const u=(progress-n*.002+1)%1,d=1-u;
    const x=d*d*a[0]+u*u*b[0]+2*u*d*c[0],y=d*d*a[1]+u*u*b[1]+2*u*d*c[1];
    if(!n){glow(fx,x,y,15,.97);circle(fx,x,y,2.1,'#fffce5')}
    else circle(fx,x,y,1.5,'rgba(255,236,194,'+(.69-n*.034)+')')
  }
  fx.restore()
 };
 arc(loc[0],loc[1],-20*s,-350*s,(t/5+.38)%1);
 arc(loc[1],loc[2],230*s,-129*s,(t/3.9+.65)%1);
 for(let i=0;i<3;i++){
  const [x,y]=loc[i],cycle=(t/2.7+.24*i)%1;
  const r=byId[cities[i][0]],mini=stage.classList.contains('compact');
  if(x<-100||x>w+100||y<0||y>h)continue;
  const radius=(mini?4:6)+r.lift*2;
  glow(fx,x,y,27+r.lift*21,.9);fx.lineWidth=1;
  circle(fx,x,y,radius+cycle*16,null,'rgba(255,205,118,'+(.78*(1-cycle))+')');
  circle(fx,x,y,radius,'#ffa32877','#ffde91');circle(fx,x,y,radius*.45,'#fffbe9');
  if(!mini&&y>topBand*.83&&y<h-bottomBand*.61){
   const text=cities[i][3].toUpperCase();
   fx.font='700 '+clamp(s*32,12,15)+'px Space, sans-serif';
   fx.textBaseline='middle';fx.textAlign=i===1?'center':i===0?'right':'left';
   if('letterSpacing' in fx) fx.letterSpacing='1.5px';
   let dx=[-16,0,18][i],dy=[20,23,6][i];
   let cx=x+dx,cy=y+dy,tw=fx.measureText(text).width;
   if((i===0&&cx<tw+6)||(i===2&&cx+tw>w-6)){fx.textAlign='center';cx=x;cy=y+23}
   const start=cx-(fx.textAlign==='center'?tw/2:fx.textAlign==='right'?tw:0);
   if(start<5||start+tw>w-5)continue;
   if(regions.some(a=>a.pin.getAttribute('aria-hidden')!=='true'&&Math.abs(a.by-cy)<a.ph/2+9&&start+tw>a.bx-a.pw/2&&start<a.bx+a.pw/2))continue;
   fx.shadowColor='#000';fx.shadowBlur=6*dpr;fx.strokeStyle='rgba(9,9,9,.64)';fx.lineWidth=3;
   fx.strokeText(text,cx,cy);
   fx.fillStyle='#ffe4b3';fx.fillText(text,cx,cy);fx.shadowBlur=0;
  }
 }
 if(overview){
   for(const r of regions){
     
     const [x,y]=proj(r,r.id==='AF'?1950:r.x,r.id==='AF'?735:r.y),up=r.by<y;
     const sy=r.by+(up?1:-1)*(r.ph/2-2);
     if(Math.abs(sy-y)<7)continue;
     fx.beginPath();fx.moveTo(r.bx,sy);fx.lineTo(r.bx,interp(sy,y,.4));fx.lineTo(x,y);
     fx.strokeStyle='#efca82a3';fx.lineWidth=1;fx.stroke();circle(fx,x,y,2.6,'#ffe2a4');
   }
 }
 if(flare>.001){
   const [x,y]=loc[0];
   fx.save();fx.globalCompositeOperation='lighter';fx.globalAlpha=Math.min(1,flare);
   glow(fx,x,y,Math.max(w,h)*.82*flare,.91);
   fx.translate(x,y);fx.scale(1,.033);glow(fx,0,0,w*.79,1);fx.restore()
 }
}
function run(){if(!handle&&ready&&!document.hidden)handle=requestAnimationFrame(frame)}
function frame(now){
 handle=0;
 let dt=Math.min(.07,Math.max(.001,(now-frameTime)*.001));frameTime=now;
 if(mode==='film' || mode==='loading')return;
 let changed=dirty;
 if(mode==='reveal'){
   const t=clamp((now-reveal)/1810,0,1),e=ease((t-.10)/.90),finish=home();
   let factor=Math.exp((1-e)*Math.log(9.2));
   cam.z=finish.z*factor;
   cam.x=interp(649.3,finish.x,e/factor);cam.y=interp(466.3,finish.y,e/factor);
   intro.style.opacity=Math.max(0,1-t/.34);
   if(t>.34)intro.hidden=true;
   flare=Math.exp(-(((t-.17)/.16)**2));
   if(t>.76)page.classList.add('ready');
   if(t===1){finishIntro();return}
   changed=true
 }else if(flight && !reduce.matches){
   const {start,from,duration,sweep}=flight;
   const u=clamp((now-start)/duration,0,1), f = u*u*u*(10+u*(-15+6*u));
   const pull=Math.min(from.z-1,target.z-1)*sweep*.68*Math.sin(Math.PI*f);
   cam={x:interp(from.x,target.x,f),y:interp(from.y,target.y,f),z:interp(from.z,target.z,f)-pull};
   if(u>=1){cam={...target};flight=null}
   changed=true;
 }else{
   const f=reduce.matches?1:1-Math.exp(-dt*7.5);
   for(const attr of ['x','y','z']){
     if(cam[attr]===target[attr])continue;
     cam[attr]=Math.abs(cam[attr]-target[attr])<(attr==='z'?.00015:.06)?target[attr]:interp(cam[attr],target[attr],f);
     changed=true
   }
 }
 for(const r of regions){
  const value=r===current?1:0;
  if(r.lift===value)continue;
  r.lift=Math.abs(r.lift-value)<.002||reduce.matches?value:interp(r.lift,value,1-Math.exp(-dt*8.6));changed=true
 }
 if(changed)paintMap();
 if(changed || now-lastGlow>32){drawLight(now);lastGlow=now}
 dirty=false;
 if(mode==='map'&&!firstPaint){
   firstPaint=true;tellHost('dr:painted');
 }
 if(!reduce.matches||changed)run();
}
function findRegion(x,y,el){
 const tag=el?.closest('.pin');
 if(tag)return byId[tag.dataset.id];
 const px=cam.x+(x-w/2)/(cam.z*unit),py=cam.y+(y-mid)/(cam.z*unit);
 function inMask(r,xx,yy){
   const [bx,by,bw,bh]=r.box;
   if(!r.hit||xx<bx||xx>=bx+bw||yy<by||yy>=by+bh)return false;
   return r.hit[Math.floor((yy-by)/3)*r.stride+Math.floor((xx-bx)/3)]>45
 }
 if(inMask(current,current.cx+(px-current.cx)/1.018,current.cy+(py-current.cy+rise(current)/(unit*cam.z))/1.018))return current;
 return regions.find(r=>inMask(r,px,py))||null
}
function hover(e){
 if(e.pointerType!=='mouse'||mode!=='map'||touring||points.size)return;
 const r=findRegion(e.clientX,e.clientY,e.target);
 stage.style.cursor=r?'pointer':'grab';
 if(!r){observed=null;clearTimeout(hoverTask);return}
 if(r===observed)return;
 observed=r;clearTimeout(hoverTask);
 if(!locked)hoverTask=setTimeout(()=>{if(observed===r&&!locked)select(r)},80)
}
function pair(){
 const [[x1,y1],[x2,y2]]=Array.from(points.values());
 return {x:(x1+x2)/2,y:(y1+y2)/2,d:Math.max(2,Math.hypot(x1-x2,y1-y2))}
}
function pinchBase(){
 let p=pair();return {...p,z:cam.z,u:cam.x+(p.x-w/2)/unit/cam.z,v:cam.y+(p.y-mid)/unit/cam.z}
}
stage.addEventListener('pointerdown',e=>{
 if(e.button!==0||mode!=='map')return;
 stopTour();clearTimeout(hoverTask);observed=null;
 const x=e.clientX,y=e.clientY;
 points.set(e.pointerId,[x,y]);stage.setPointerCapture(e.pointerId);
 if(points.size===1){
  pan={x,y,start:{...cam},r:findRegion(x,y,e.target),drag:false};
 }else{pan.drag=true;hold=pinchBase()}
});
stage.addEventListener('pointermove',e=>{
 if(!points.has(e.pointerId)||!pan){hover(e);return}
 const x=e.clientX,y=e.clientY;points.set(e.pointerId,[x,y]);
 if(points.size>1){
  const p=pair(),z=clamp(hold.z*p.d/hold.d,1,cap);
  zoomTo({x:hold.u-(p.x-w/2)/unit/z,y:hold.v-(p.y-mid)/unit/z,z},true);return
 }
 const dx=x-pan.x,dy=y-pan.y;
 if(!pan.drag&&Math.hypot(dx,dy)<6)return;
 pan.drag=true;locked=false;stage.classList.add('panning');
 const a=pan.start;
 if(mobile&&a.z<=1.01){
   const z=Math.max(1.38,initialZ*.87),L=1-ease(Math.hypot(dx,dy)/90);
   const zz=interp(z,1,L);
   zoomTo({x:1800-dx/(unit*zz),y:754-dy/(unit*zz),z:zz},true);return;
 }
 zoomTo({x:a.x-dx/(unit*a.z),y:a.y-dy/(unit*a.z),z:a.z},true)
});
function release(e){
 if(!points.has(e.pointerId))return;
 points.delete(e.pointerId);
 if(points.size===1){const [[x,y]]=points.values();pan={x,y,start:{...cam},r:null,drag:true};return}
 if(points.size>1){hold=pinchBase();return}
 stage.classList.remove('panning');
 if(pan&&!pan.drag&&e.type==='pointerup'&&Math.hypot(e.clientX-pan.x,e.clientY-pan.y)<7){
  if(pan.r)focusOn(pan.r);else reset(false)
 }
 pan=hold=null;
}
for(const n of ['pointercancel','pointerup','lostpointercapture'])stage.addEventListener(n,release);
stage.addEventListener('pointerleave',()=>{clearTimeout(hoverTask);observed=null});
stage.addEventListener('wheel',e=>{
 if(mode!=='map')return;
 e.preventDefault();stopTour();clearTimeout(hoverTask);
 changeZoom(Math.exp(clamp(-e.deltaY*(e.deltaMode?.036:.00175),-.42,.42)),e.clientX,e.clientY);
},{passive:false});
function stopTour(){
 if(!touring)return;
 touring=false;clearTimeout(tourLast);$('stopTour').hidden=true
}
function tour(){
 stopTour();touring=true;$('stopTour').hidden=false;
 const seq=['NA','EU','AF','AS','OC','SA','AN','EU'];
 let i=0;
 function step(){
  if(!touring)return;
  if(i===seq.length){
    reset(false);
    if(!reduce.matches)flight={start:performance.now(),from:{...cam},duration:1220,sweep:0};
    stopTour();return;
  }
  const r=byId[seq[i++]];
  focusOn(r,true);
  tourLast=setTimeout(step,2950)
 }
 tourLast=setTimeout(step,1750)
}
function showMap(){
 page.inert=false;page.classList.add('ready');
 cam=home();target={...cam};updateControls();dirty=true;run();
 if(pending){pending=false;tour()}
}
function finishIntro(){
 clearTimeout(timer);flight=null;mode='map';flare=0;movie.pause();intro.hidden=true;intro.style.opacity=0;
 if(ready)showMap();
}
function transition(immediate=false){
 if(mode==='map')return;
 clearTimeout(timer);movie.pause();
 if(immediate || reduce.matches){finishIntro();return}
 if(mode==='reveal')return;
 mode='reveal';reveal=performance.now();
 run()
}
function startIntro(withTour=false){
 stopTour();clearTimeout(hoverTask);select(regions[0]);locked=false;
 pending=withTour;const token=++serial;
 if(reduce.matches&&mode==='loading'){pending=false;finishIntro();return}
 mode='film';page.classList.remove('ready');page.inert=true;intro.hidden=false;intro.style.opacity=1;
 $('progress').style.transform='scaleX(0)';
 const src=w/h<.91?'/assets/intro/portrait.mp4':'/assets/intro/landscape.mp4';
 if(movie.getAttribute('src')!==src)movie.src=src;
 movie.currentTime=0;movie.muted=true;
 movie.onended=()=>transition();
 movie.onerror=()=>transition(true);
 movie.ontimeupdate=()=>{
   $('progress').style.transform='scaleX('+clamp(movie.currentTime/(movie.duration||3),0,1)+')';
 };
 movie.onplaying=()=>{clearTimeout(timer);if(mode==='film')timer=setTimeout(()=>transition(),4300)};
 timer=setTimeout(()=>transition(true),5500);
 movie.play().catch(()=>{if(token===serial&&mode==='film')transition(true)})
}
$('replayBtn').onclick=()=>startIntro();
$('openMenu').onclick=()=>{stopTour();menu.showModal()};
$('dismiss').onclick=()=>menu.close();
menu.onclick=e=>{if(e.target===menu){const b=menu.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)menu.close()}};
$('tour').onclick=()=>{menu.close();startIntro(true)};
$('stopTour').onclick=()=>stopTour();
$('skip').onclick=()=>transition(true);
$('fit').onclick=()=>{stopTour();reset(false)};
$('plus').onclick=()=>{stopTour();changeZoom(1.33)};
$('minus').onclick=()=>{stopTour();changeZoom(1/1.33)};
$('go').addEventListener('click',e=>{
 stopTour();
 // Keep the original external URL for copying, shortcut clicks and repeat visits.
 if(current.id!=='OC'||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.button>0)return;
 const net=navigator.connection;
 if(reduce.matches||net?.saveData||['slow-2g','2g','3g'].includes(net?.effectiveType))return;
 try{
   if(sessionStorage.getItem('dr.merch.film.v1'))return;
   sessionStorage.setItem('dr.merch.film.v1','1');
 }catch{}
 const link=e.currentTarget;
 // A native target=_blank navigation stays tied to this user gesture, also on iOS.
 link.href='/merch/';
 setTimeout(()=>{if(current.id==='OC')link.href=current.url;},0);
});
document.addEventListener('keydown',e=>{
 if(menu.open || e.ctrlKey||e.altKey||e.metaKey||page.hidden||e.isComposing)return;
 if(mode!=='map'){
   if(['Escape',' '].includes(e.key)){e.preventDefault();transition(true)}return
 }
 if(!ready)return;
 const key=e.key;
 if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(key)){
  e.preventDefault();const dir=['ArrowRight','ArrowDown'].includes(key)?1:-1;
  focusOn(regions[(regions.indexOf(current)+dir+regions.length)%regions.length]);
  $('go').focus({preventScroll:true});
 }else if(key==='Escape'||key==='Home'){
   e.preventDefault();
   const leave=key==='Escape'&&embedded&&!touring&&!locked&&target.z===1;
   stopTour();if(leave)tellHost('dr:exit');else reset(false)
 }
 else if(key==='+'||key==='='){stopTour();changeZoom(1.3)}
 else if(key==='-'){stopTour();changeZoom(1/1.3)}
 else if(key==='Enter'&&!e.target.closest('a,button'))$('go').click()
});
function resize(){
 if(page.hidden)return;
 layout();
 if(mode==='map'){
  if(locked)focusOn(current,touring);
  else if(target.z<=1.05)zoomTo(home(),true);
  else zoomTo(target,true)
 }
 run()
}
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){dirty=true;run()}else stopTour()});
reduce.addEventListener('change',()=>{dirty=true;run()});
function goHome(e){
 if(!embedded || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button>0)return;
 if(e.currentTarget===$('go') && current.id!=='EU')return;
 e.preventDefault();
 tellHost('dr:exit');
}
$('brand').addEventListener('click',goHome);
$('go').addEventListener('click',goHome);
if(embedded){
 window.addEventListener('message',e=>{
   if(e.source!==parent || e.origin!==location.origin || mode!=='loading')return;
   if(e.data==='dr:reveal'||e.data==='dr:skip')transition(e.data==='dr:skip')
 });
}
function unavailable(){
 if(page.hidden)return;
 document.documentElement.classList.remove('opening');
 ready=false;mode='unavailable';pending=false;serial++;
 stopTour();clearTimeout(timer);cancelAnimationFrame(handle);
 movie.pause();intro.hidden=true;page.hidden=true;
 if(menu.open)menu.close();
 tellHost('dr:unavailable');
 $('fallback').hidden=false;
}
document.addEventListener('dr:map-timeout',unavailable,{once:true});
page.hidden=false;
layout();select(current,true);
document.fonts?.ready.then(()=>{if(ready)resize()});
Promise.all(loading).then(()=>{
 if(page.hidden)return;
 if(!ctx || !fx || regions.some(r=>!r.hit || !r.plate.naturalWidth))return unavailable();
 layout();ready=true;
 $('fallback').hidden=true;
 if(embedded){
   paintMap();drawLight(performance.now());
   document.documentElement.classList.remove('opening');
   tellHost('dr:ready');
   return;
 }
 document.documentElement.classList.remove('opening');
 if(mode==='map')showMap();
 if(mode==='reveal')reveal=performance.now();
 run();
}).catch(unavailable);
if(!embedded){
 if(location.hash==='#map')finishIntro();
 else startIntro(location.hash==='#tour');
}
}
