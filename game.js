const $ = id => document.getElementById(id);
const loginScreen=$('loginScreen'), gameScreen=$('gameScreen'), canvas=$('gameCanvas'), ctx=canvas.getContext('2d');
let playerName='RACER', level=1, running=false, paused=false, finished=false;
let car={x:450,y:470,a:-Math.PI/2,speed:0};
let elapsed=0,lastStamp=0,frames=[],ghost=[],checkpoints=0,bestTimes={1:null,2:null},keys={};
let hazards=[], stageShift=0, countdown=0, runStart=0;
const track={cx:450,cy:280,rx:330,ry:205,innerX:220,innerY:105};
const fmt=t=>{if(t==null)return '--:--.-';let m=Math.floor(t/60),s=(t%60).toFixed(1).padStart(4,'0');return `${String(m).padStart(2,'0')}:${s}`};
$('loginForm').addEventListener('submit',e=>{e.preventDefault();playerName=$('playerName').value.trim()||'RACER';$('racerLabel').textContent=playerName.toUpperCase();loginScreen.classList.add('hidden');gameScreen.classList.remove('hidden');draw();});
$('logoutBtn').onclick=()=>{running=false;gameScreen.classList.add('hidden');loginScreen.classList.remove('hidden');};
$('startBtn').onclick=()=>startRun();
$('restartBtn').onclick=()=>{if(finished||running||paused)startRun();else showReady();};
$('nextLevelBtn').onclick=()=>{level=2;ghost=[];bestTimes[2]=null;updateHud();showReady();};
function showReady(){running=false;finished=false;paused=false;$('overlay').classList.remove('hidden');$('overlayTitle').textContent=level===1?'Level 1: Warm-up':'Level 2: Shifting Circuit';$('overlayText').textContent=level===1?'Complete the circuit. Your driving line will be recorded as an echo for the next run.':'The track shifts and the countdown is shorter. Beat your recorded echo before time runs out.';$('startBtn').textContent='START RACE →';$('nextLevelBtn').classList.add('hidden');draw();}
function startRun(){car={x:450,y:470,a:-Math.PI/2,speed:0};elapsed=0;frames=[];checkpoints=0;finished=false;running=true;paused=false;countdown=level===2?38:75;lastStamp=performance.now();$('overlay').classList.add('hidden');$('echoStatus').textContent=ghost.length?'ECHO ACTIVE':'RECORDING RUN';$('echoHelp').textContent=ghost.length?'A translucent car shows your previous run.':'This run is being recorded.';updateHud();requestAnimationFrame(loop);}
window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys[e.key.toLowerCase()]=true;if(e.code==='Space'&&running){paused=!paused;if(!paused){lastStamp=performance.now();requestAnimationFrame(loop);}}});
window.addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
function onTrack(x,y){let dx=(x-track.cx)/track.rx,dy=(y-track.cy)/track.ry;let outer=dx*dx+dy*dy;let ix=(x-track.cx)/track.innerX,iy=(y-track.cy)/track.innerY;return outer<1 && ix*ix+iy*iy>1;}
function loop(stamp){if(!running||paused)return;let dt=Math.min((stamp-lastStamp)/1000,.035);lastStamp=stamp;elapsed+=dt;if(level===2)countdown-=dt;
 const accel=keys['w']||keys['arrowup'],brake=keys['s']||keys['arrowdown'],left=keys['a']||keys['arrowleft'],right=keys['d']||keys['arrowright'];
 if(accel)car.speed=Math.min(car.speed+190*dt,260);else car.speed*=Math.pow(.985,dt*60);
 if(brake)car.speed=Math.max(car.speed-300*dt,-70);
 if(left)car.a-=2.4*dt*(.35+Math.abs(car.speed)/180);if(right)car.a+=2.4*dt*(.35+Math.abs(car.speed)/180);
 let nx=car.x+Math.cos(car.a)*car.speed*dt,ny=car.y+Math.sin(car.a)*car.speed*dt;
 if(onTrack(nx,ny)){car.x=nx;car.y=ny;}else{car.speed*=.82;}
 if(level===2){stageShift+=dt; if(Math.sin(stageShift*1.2)>.92 && Math.abs(car.x-450)<85 && car.y<320 && car.y>210)car.speed*=.93;}
 if(Math.hypot(car.x-450,car.y-470)<45)checkpoints=Math.max(checkpoints,1);
 if(car.x>735&&car.y<300)checkpoints=Math.max(checkpoints,2);
 if(car.x<170&&car.y<300)checkpoints=Math.max(checkpoints,3);
 frames.push({x:car.x,y:car.y,a:car.a});
 updateHud();draw();
 if(checkpoints>=3 && elapsed>12){endRun(true);return;}
 if(elapsed>75 || (level===2&&countdown<=0)){endRun(false);return;}
 requestAnimationFrame(loop);
}
function endRun(win){running=false;finished=true;if(win){if(bestTimes[level]==null||elapsed<bestTimes[level])bestTimes[level]=elapsed;ghost=frames.slice();$('echoStatus').textContent='ECHO RECORDED';$('echoHelp').textContent='Your latest successful run is now your ghost.';$('overlayTitle').textContent='TRACK COMPLETE!';$('overlayText').textContent=`Finished in ${fmt(elapsed)}. Restart to race against your echo.`;$('startBtn').textContent='RACE THE ECHO →';$('nextLevelBtn').classList.toggle('hidden',level!==1);$('nextLevelBtn').textContent='UNLOCK LEVEL 2 →';}else{$('overlayTitle').textContent='TIME EXPIRED';$('overlayText').textContent='You ran out of time. Restart and try a cleaner racing line.';$('startBtn').textContent='TRY AGAIN →';} $('overlay').classList.remove('hidden');updateHud();}
function updateHud(){$('levelStat').textContent=String(level).padStart(2,'0');$('timeStat').textContent=fmt(elapsed);$('bestStat').textContent=fmt(bestTimes[level]);$('checkpointStat').textContent=`${checkpoints} / 3`;if(level===2)$('timeStat').textContent=fmt(countdown);}
function draw(){ctx.clearRect(0,0,900,560);ctx.fillStyle='#17251f';ctx.fillRect(0,0,900,560);
 // subtle grass grid
 ctx.strokeStyle='#24372c';ctx.lineWidth=1;for(let x=0;x<900;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,560);ctx.stroke()}for(let y=0;y<560;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(900,y);ctx.stroke()}
 ctx.fillStyle='#303b43';ctx.beginPath();ctx.ellipse(track.cx,track.cy,track.rx,track.ry,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#17251f';ctx.beginPath();ctx.ellipse(track.cx,track.cy,track.innerX,track.innerY,0,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#d8e0d8';ctx.lineWidth=4;ctx.setLineDash([15,13]);ctx.beginPath();ctx.ellipse(track.cx,track.cy,(track.rx+track.innerX)/2,(track.ry+track.innerY)/2,0,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
 // start / checkpoint markers
 ctx.fillStyle='#43e0d0';ctx.fillRect(424,455,52,7);ctx.fillStyle='#fff';ctx.font='11px Inter';ctx.fillText('START / FINISH',486,465);
 [[735,280],[450,75],[165,280]].forEach((p,i)=>{ctx.fillStyle=i<checkpoints?'#43e0d0':'#ff9c50';ctx.beginPath();ctx.arc(p[0],p[1],7,0,Math.PI*2);ctx.fill()});
 if(level===2){let gateX=450+Math.sin(stageShift*1.2)*65;ctx.fillStyle='#ff9c50';ctx.globalAlpha=.7;ctx.fillRect(gateX-8,215,16,125);ctx.globalAlpha=1;ctx.fillStyle='#fff';ctx.font='10px Inter';ctx.fillText('SHIFT GATE',gateX+15,210);}
 if(ghost.length){let idx=Math.min(Math.floor(elapsed*60),ghost.length-1),g=ghost[idx];if(g)drawCar(g.x,g.y,g.a,'#43e0d0',.38);}
 drawCar(car.x,car.y,car.a,'#ff9c50',1);
 ctx.fillStyle='#dce8e0';ctx.font='12px Inter';ctx.fillText(level===1?'LEVEL 01 · PRACTICE CIRCUIT':'LEVEL 02 · SHIFTING CIRCUIT',22,28);
}
function drawCar(x,y,a,color,alpha){ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.globalAlpha=alpha;ctx.fillStyle='#080c10';ctx.fillRect(-13,-9,8,5);ctx.fillRect(7,-9,8,5);ctx.fillRect(-13,5,8,5);ctx.fillRect(7,5,8,5);ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(-17,-8,34,16,5);ctx.fill();ctx.fillStyle='#d9f5f2';ctx.fillRect(3,-5,8,10);ctx.fillStyle='#fff';ctx.fillRect(13,-3,3,6);ctx.restore();}
showReady();