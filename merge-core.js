// 소환·합성 디펜스 시제품 — 전투 규칙(화면 그리기와 문제 화면은 merge.html)
// 브라우저와 node(자동 시험) 둘 다에서 돌도록 DOM을 쓰지 않는다.
(function(root){
'use strict';

// 등급: 일반 → 희귀 → 영웅 → 전설 → 신화
const GR=[{n:'일반',c:'#c9ced6'},{n:'희귀',c:'#7ee081'},{n:'영웅',c:'#53d8fb'},{n:'전설',c:'#c48bff'},{n:'신화',c:'#ffb13d'}];
// 유닛: t=공격 방식(single 한 마리, multi 여러 마리, splash 범위), cd=공격 간격(초), rng=사거리
const UT={
  sword:   {g:0,n:'견습 검사',  img:'unit_sword',   dmg:14,  cd:0.8, rng:125, t:'single', fx:'slash', c:'#e8e8e8'},
  archer:  {g:0,n:'견습 궁수',  img:'unit_archer',  dmg:9,   cd:0.55,rng:200, t:'single', fx:'arrow', c:'#d9b56a'},
  mage:    {g:0,n:'견습 마법사',img:'unit_mage',    dmg:10,  cd:1.0, rng:165, t:'splash',sp:45, fx:'bolt', c:'#ffe066'},
  spear:   {g:1,n:'창술사',     img:'unit_spear',   dmg:30,  cd:0.8, rng:135, t:'multi', k:2, fx:'slash', c:'#ff8a6a'},
  crossbow:{g:1,n:'석궁수',     img:'unit_crossbow',dmg:22,  cd:0.45,rng:220, t:'single', fx:'arrow', c:'#9be27a'},
  frost:   {g:1,n:'얼음 마법사',img:'unit_frost',   dmg:18,  cd:1.0, rng:175, t:'splash',sp:50, slow:0.5, slowT:1.5, fx:'bolt', c:'#8fe3ff'},
  knight:  {g:2,n:'황금기사',   img:'hero_knight',  dmg:95,  cd:0.8, rng:135, t:'single', stun:0.25, fx:'slash', c:'#ffd54a'},
  hunter:  {g:2,n:'사냥꾼',     img:'hero_hunter',  dmg:42,  cd:0.6, rng:225, t:'multi', k:3, fx:'arrow', c:'#7ee081'},
  wizard:  {g:2,n:'마법사',     img:'hero_wizard',  dmg:62,  cd:1.1, rng:195, t:'splash',sp:65, fx:'bolt', c:'#f2913d'},
  sniper:  {g:3,n:'저격수',     img:'hero_sniper',  dmg:420, cd:1.4, rng:2000,t:'single', boss:2, fx:'beam', c:'#53d8fb'},
  time:    {g:3,n:'시간술사',   img:'hero_time',    dmg:115, cd:1.0, rng:205, t:'splash',sp:90, slow:0.35, slowT:2, fx:'bolt', c:'#c9b6ff'},
  dragon:  {g:4,n:'용기사',     img:'unit_dragon',  dmg:620, cd:1.0, rng:240, t:'splash',sp:115, fx:'fire', c:'#ff6a3d'}
};
const BY_G=[0,1,2,3,4].map(g=>Object.keys(UT).filter(k=>UT[k].g===g));

// 판: 바깥 사각형 길을 몬스터가 시계 방향으로 계속 돈다. 안쪽 7×3 칸에 유닛을 둔다.
const LW=960, LH=360;
const PR={x1:70,y1:40,x2:890,y2:330};
const PW=PR.x2-PR.x1, PH=PR.y2-PR.y1, PERIM=2*(PW+PH);
function posAt(d){ d=((d%PERIM)+PERIM)%PERIM;
  if(d<PW) return [PR.x1+d, PR.y1]; d-=PW;
  if(d<PH) return [PR.x2, PR.y1+d]; d-=PH;
  if(d<PW) return [PR.x2-d, PR.y2]; d-=PW;
  return [PR.x1, PR.y2-d]; }
const COLS=7, ROWS=3, CW=96, CH=80;
const GX=(LW-COLS*CW)/2, GY=PR.y1+(PH-ROWS*CH)/2;
const cellCenter=i=>[GX+(i%COLS)*CW+CW/2, GY+((i/COLS)|0)*CH+CH/2];

// 조절값 [Claude 결정, 검토 필요]
const CFG={
  limit:40,          // 몬스터가 이만큼 쌓이면 패배
  waves:15,          // 15웨이브 보스를 잡으면 승리
  waveLen:20,        // 웨이브 사이 간격(초)
  perWave:14,        // 보통 웨이브 몬스터 수
  bossTime:55,       // 보스 웨이브 제한시간(초)
  startGold:60,
  reward:15,         // 정답 골드
  comboBonus:5,      // 3연속 정답부터 추가 골드
  summonBase:20, summonStep:1,
  odds:[0.72,0.24,0.04], // 소환 등급 확률: 일반·희귀·영웅
  sell:[8,20,50,120,300]
};
const BOSS_W={5:'mini',10:'mini',15:'boss'};
const MOBK={normal:{hp:1,sp:70,h:34},fast:{hp:0.65,sp:105,h:30},tank:{hp:2.2,sp:48,h:44},mini:{hp:8,sp:46,h:60},boss:{hp:7,sp:42,h:84}};

function create(unit, rnd){
  rnd=rnd||Math.random;
  const S={unit, rnd, t:0, gold:CFG.startGold, wave:0, waveT:3, spawnQ:[], spawnT:0, mobs:[], cells:new Array(COLS*ROWS).fill(null),
    summons:0, over:false, win:false, bossT:0, boss:null, kills:0, fx:[], ev:[], nextId:1, msg:'' };
  return S;
}
const hpBase=w=>22*Math.pow(1.25,w-1);
const summonCost=S=>CFG.summonBase+S.summons*CFG.summonStep;
const aliveCount=S=>S.mobs.length;

function startWave(S){
  S.wave++; const w=S.wave, bk=BOSS_W[w];
  if(bk){ S.spawnQ=[bk]; S.bossT=CFG.bossTime; S.waveT=CFG.bossTime; }
  else { const q=[]; const n=CFG.perWave+Math.floor(w/3);
    for(let i=0;i<n;i++) q.push(w>=3&&i%5===4?'tank': w>=2&&i%3===1?'fast':'normal');
    S.spawnQ=q; S.waveT=CFG.waveLen; }
  S.spawnT=0; S.ev.push({e:'wave',w,boss:bk||null});
}
function mobKey(S,k){ const U=S.unit, DM=root.DOM_MOBS||{}, DMI=root.DOM_MINI||{};
  if(k==='boss') return 'boss_'+U.boss;
  if(k==='mini') return U.mini||('mini_'+(DMI[U.dom]||'turtle'));
  const pool=U.dom==='mix'? Object.values(DM).flat() : (DM[U.dom]||['slime','golem']);
  return 'mob_'+(U.dom==='mix'? pool[(S.rnd()*pool.length)|0] : pool[k==='fast'?1:0]); }
function spawn(S,k){
  const M=MOBK[k], hp=hpBase(S.wave)*M.hp;
  const m={id:S.nextId++, k, key:mobKey(S,k), h:M.h, d:0, hp, max:hp, sp:M.sp, slowT:0, slowF:1, stunT:0, hitT:0, boss:k==='mini'||k==='boss'};
  m.x=PR.x1; m.y=PR.y1; S.mobs.push(m);
  if(m.boss){ S.boss=m; S.ev.push({e:'boss',k}); }
}

function summon(S){
  const cost=summonCost(S); if(S.over||S.gold<cost) return null;
  const empty=S.cells.map((c,i)=>c?-1:i).filter(i=>i>=0); if(!empty.length) return null;
  S.gold-=cost; S.summons++;
  const r=S.rnd(); let g=0, acc=0; for(let i=0;i<CFG.odds.length;i++){ acc+=CFG.odds[i]; if(r<acc){ g=i; break; } }
  const i=empty[(S.rnd()*empty.length)|0]; const key=BY_G[g][(S.rnd()*BY_G[g].length)|0];
  S.cells[i]={key, cd:S.rnd()*0.5, born:S.t}; S.ev.push({e:'summon',i,key,g}); return i;
}
function sameCells(S,i){ const u=S.cells[i]; if(!u) return []; return S.cells.map((c,j)=>c&&c.key===u.key?j:-1).filter(j=>j>=0); }
function canMerge(S,i){ const u=S.cells[i]; return !!u && UT[u.key].g<4 && sameCells(S,i).length>=3; }
function merge(S,i){
  if(S.over||!canMerge(S,i)) return null;
  const g=UT[S.cells[i].key].g; const others=sameCells(S,i).filter(j=>j!==i).slice(0,2);
  for(const j of others){ S.cells[j]=null; S.ev.push({e:'mergeOut',i:j,to:i}); }
  const pool=BY_G[g+1]; const key=pool[(S.rnd()*pool.length)|0];
  S.cells[i]={key, cd:0.3, born:S.t}; S.ev.push({e:'merge',i,key,g:g+1}); return key;
}
function sell(S,i){ const u=S.cells[i]; if(S.over||!u) return 0; const v=CFG.sell[UT[u.key].g]; S.cells[i]=null; S.gold+=v; S.ev.push({e:'sell',i,v}); return v; }
// 정답 보상: 골드는 문제를 맞혀야만 들어온다
function reward(S,combo){ const v=CFG.reward+(combo>=3?CFG.comboBonus:0); S.gold+=v; return v; }

function damage(S,m,dmg,u){
  if(m.hp<=0) return; if(u.boss&&m.boss) dmg*=u.boss;
  m.hp-=dmg; m.hitT=0.12;
  if(u.slow){ m.slowT=u.slowT; m.slowF=Math.min(m.slowF<1&&m.slowT>0?m.slowF:1,u.slow); }
  if(u.stun&&!m.boss&&S.rnd()<u.stun) m.stunT=0.4;
  if(m.hp<=0){ S.kills++; S.ev.push({e:'kill',x:m.x,y:m.y,boss:m.boss,k:m.k}); }
}
function update(S,dt){
  if(S.over) return;
  S.t+=dt;
  // 웨이브
  S.waveT-=dt;
  if(S.wave===0){ if(S.waveT<=0) startWave(S); }
  else if(S.waveT<=0){
    if(S.boss&&S.boss.hp>0){ S.over=true; S.win=false; S.msg='보스를 시간 안에 잡지 못했어요'; S.ev.push({e:'over'}); return; }
    if(S.wave<CFG.waves) startWave(S);
  }
  if(S.spawnQ.length){ S.spawnT-=dt; if(S.spawnT<=0){ spawn(S,S.spawnQ.shift()); S.spawnT=0.9; } }
  // 몬스터 이동
  for(const m of S.mobs){
    m.hitT=Math.max(0,m.hitT-dt); m.stunT=Math.max(0,m.stunT-dt); if(m.slowT>0){ m.slowT-=dt; if(m.slowT<=0) m.slowF=1; }
    if(m.stunT<=0) m.d+=m.sp*m.slowF*dt; const p=posAt(m.d); m.x=p[0]; m.y=p[1];
  }
  // 유닛 공격
  for(let i=0;i<S.cells.length;i++){ const c=S.cells[i]; if(!c) continue; const u=UT[c.key];
    c.cd-=dt; if(c.cd>0) continue;
    const [cx,cy]=cellCenter(i); const r2=u.rng*u.rng;
    const inR=S.mobs.filter(m=>m.hp>0&&(m.x-cx)**2+(m.y-cy)**2<=r2);
    if(!inR.length){ c.cd=0.1; continue; }
    inR.sort((a,b)=>(b.boss-a.boss)||(b.d-a.d)); // 보스 먼저, 그다음 많이 간 몬스터
    c.cd=u.cd; c.atk=0.18;
    if(u.t==='single'){ damage(S,inR[0],u.dmg,u); S.fx.push({type:u.fx,x1:cx,y1:cy-18,x2:inR[0].x,y2:inR[0].y,c:u.c,t:0.18}); }
    else if(u.t==='multi'){ for(const m of inR.slice(0,u.k)){ damage(S,m,u.dmg,u); S.fx.push({type:u.fx,x1:cx,y1:cy-18,x2:m.x,y2:m.y,c:u.c,t:0.18}); } }
    else { const T=inR[0]; const sp2=u.sp*u.sp;
      for(const m of S.mobs) if(m.hp>0&&(m.x-T.x)**2+(m.y-T.y)**2<=sp2) damage(S,m,u.dmg,u);
      S.fx.push({type:u.fx,x1:cx,y1:cy-18,x2:T.x,y2:T.y,c:u.c,t:0.2}); S.fx.push({type:'boom',x:T.x,y:T.y,r:u.sp,c:u.c,t:0.3}); }
  }
  for(const c of S.cells) if(c&&c.atk) c.atk=Math.max(0,c.atk-dt);
  const bossDead=S.boss&&S.boss.hp<=0;
  S.mobs=S.mobs.filter(m=>m.hp>0);
  if(bossDead){ const k=S.boss.k; S.boss=null; S.ev.push({e:'bossKill',k});
    if(S.wave>=CFG.waves){ S.over=true; S.win=true; S.ev.push({e:'over'}); return; }
    S.waveT=Math.min(S.waveT,4); }
  if(aliveCount(S)>=CFG.limit){ S.over=true; S.win=false; S.msg='몬스터가 너무 많이 쌓였어요'; S.ev.push({e:'over'}); }
  for(const f of S.fx) f.t-=dt; S.fx=S.fx.filter(f=>f.t>0);
}

const MG={GR,UT,BY_G,CFG,LW,LH,PR,COLS,ROWS,CW,CH,GX,GY,cellCenter,posAt,BOSS_W,create,update,summon,summonCost,canMerge,merge,sameCells,sell,reward,aliveCount};
if(typeof module!=='undefined'&&module.exports) module.exports=MG; else root.MG=MG;
})(typeof window!=='undefined'?window:globalThis);
