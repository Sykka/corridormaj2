// Mini Corridor — remake navigateur du jeu Flash (SWF 6 / ActionScript 2)
// Rendu : formes, police « Alba » et positions extraites du SWF (src/assets.js).
// Logique : traduction directe des fonctions AS2 d'origine (init, main, general, moveShip,
// checkCol, getY, scrollTunnel, timer, control, receiveScore) — voir README.md.
(function(){
'use strict';
const A=window.CORRIDOR_ASSETS;
// Points d'intégration (voir README) : à définir avant de charger ce script
const CFG=Object.assign({seed:null,getSeed:null,submitScore:null,canPlay:null,onCannotPlay:null,onGameStart:null,onGameEnd:null},window.MiniCorridorConfig||{});
const DEFAULT_SEED='mini-corridor'; // graine commune à tous les joueurs si l'intégration n'en fournit pas
const W=400,SH=200,cv=document.getElementById('cv'),ctx=cv.getContext('2d');
const VERD='Verdana,"DejaVu Sans","Bitstream Vera Sans",Geneva,sans-serif';

// ---------- rendu des formes / textes extraits du SWF ----------
const P={};const path=d=>P[d]||(P[d]=new Path2D(d));
const mat=(m)=>ctx.transform(m[0],m[1],m[2],m[3],m[4],m[5]);
function cxc(hex,cx){ // color transform Flash
  if(!cx)return hex;
  let r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);
  const [mr,mg,mb]=cx[0],[ar,ag,ab]=cx[1],cl=v=>Math.max(0,Math.min(255,Math.round(v)));
  return `rgb(${cl(r*mr+ar)},${cl(g*mg+ag)},${cl(b*mb+ab)})`;
}
function shape(id){
  for(const p of A.shapes[id]){
    if(p.length===3){ctx.globalAlpha=p[2];ctx.fillStyle=p[1]}
    else{
      const [d,t,m,st]=p,k=819.2;let g;
      if(t==='linear'){
        const x0=m[0]*-k+m[4],y0=m[1]*-k+m[5],x1=m[0]*k+m[4],y1=m[1]*k+m[5];
        // gradient orienté par la matrice (axes a/b et c/d)
        const ax=m[0]*k,ay=m[1]*k,bx=m[2]*k,by=m[3]*k;
        g=ctx.createLinearGradient(m[4]-ax,m[5]-ay,m[4]+ax,m[5]+ay);
        if(Math.abs(ax)+Math.abs(ay)<1e-6)g=ctx.createLinearGradient(m[4]-bx,m[5]-by,m[4]+bx,m[5]+by);
      }else g=ctx.createRadialGradient(m[4],m[5],0,m[4],m[5],Math.abs(m[0])*k);
      for(const [o,c] of st)g.addColorStop(o,c);
      ctx.fillStyle=g;ctx.globalAlpha=1;
    }
    ctx.fill(path(p[0]),'evenodd');
  }
  ctx.globalAlpha=1;
}
const F=A.font,FI={};F.c.forEach((c,i)=>FI[String.fromCharCode(c)]=i);
function glyph(i,x,y,size,color){
  const s=size/51.2;ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.fillStyle=color;ctx.fill(path(F.g[i]),'evenodd');ctx.restore();
}
function stext(id,cx){ // DefineText
  const t=A.texts[id];ctx.save();mat(t.m);
  for(const [col,x0,y,size,gl] of t.recs){let x=x0;for(const [g,adv] of gl){glyph(g,x,y,size,cxc(col,cx));x+=adv}}
  ctx.restore();
}
function edit(id,txt,cx){ // DefineEditText
  const e=A.edits[id],[x0,x1,y0]=e.b;
  if(e.f===7){ // police Alba embarquée
    const s=e.s/51.2;let x=x0+2;const y=y0+2+F.asc*s;
    for(const ch of String(txt)){const i=FI[ch];if(i===undefined){x+=e.s*.3;continue}glyph(i,x,y,e.s,cxc(e.c,cx));x+=F.adv[i]*s}
    return;
  }
  // Verdana (police système dans l'original)
  const bold=/<B>/.test(e.t),lines=[];
  for(const para of e.t.split(/<\/P>/)){if(!/<P/.test(para))continue;
    const s=para.replace(/<SBR\/>/g,'\n').replace(/<[^>]+>/g,'').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
    lines.push(...s.split('\n'))}
  ctx.font=`${bold?'bold ':''}${e.s}px ${VERD}`;ctx.fillStyle=cxc(e.c,cx);
  ctx.textAlign=e.a===2?'center':'left';
  const x=e.a===2?(x0+x1)/2:x0+2;
  lines.forEach((l,i)=>ctx.fillText(l.trim(),x,y0+2+e.s*1.005+i*e.s*1.415));
  ctx.textAlign='left';
}
const at=(x,y,f,sx=1,sy=sx)=>{ctx.save();ctx.translate(x,y);ctx.scale(sx,sy);f();ctx.restore()};

// ---------- boutons (DefineButton2 15/38/41/44) ----------
const BTN={retour:[12,14],jouer:[36,37]};
let hover=null,pressed=null;
const buttons=[]; // reconstruit à chaque image : {x,y,w,act}
// Bouton du SWF (DefineButton2) : x,y = bord droit / milieu, comme dans l'original.
// label = 'retour' | 'jouer' (textes d'origine) ou un texte libre dessiné dans le même style.
function button(x,y,label,act,w=90,force){
  const id=x+','+y;
  buttons.push({x,y,w,act,id,inv:ctx.getTransform().invertSelf()});
  const over=force||(hover&&hover.id===id);
  ctx.save();ctx.translate(x,y);ctx.scale(w/90,1);shape(9);shape(over?13:10);ctx.restore();
  if(BTN[label])at(x-w/2-50,y-6,()=>edit(BTN[label][over?1:0],''));
  else{ctx.font=`bold 10px ${VERD}`;ctx.textAlign='center';ctx.fillStyle=over?'#ffc7c6':'#e3756a';
    ctx.fillText(label,x-w/2,y+4.05);ctx.textAlign='left'}
}
const hitBtn=(px,py)=>buttons.find(b=>{const q=b.inv.transformPoint({x:px,y:py});return q.x>=b.x-b.w&&q.x<=b.x&&q.y>=b.y-10&&q.y<=b.y+10});
function vtext(txt,x,y,{bold=false,align='left',color='#000'}={}){
  ctx.font=`${bold?'bold ':''}10px ${VERD}`;ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(txt,x,y);ctx.textAlign='left';
}

// ---------- touches paramétrables ----------
const DEFAULT_KEYS={up:'ArrowUp',down:'ArrowDown',boost:' ',validate:'Enter'};
let BIND={...DEFAULT_KEYS},waiting=null;
try{Object.assign(BIND,JSON.parse(localStorage.getItem('mini-corridor-keys')||'{}'))}catch(e){}
delete BIND.pause; // ancienne touche de pause (mode retiré) éventuellement mémorisée
const saveKeys=()=>{try{localStorage.setItem('mini-corridor-keys',JSON.stringify(BIND))}catch(e){}};

// ---------- réglages d'affichage (purement visuels : sans effet sur la partie ni sur le replay) ----------
// [nom, fond, tunnel, sombre] — « Vert » = couleurs d'origine du SWF
// En clair le tunnel est plus foncé que le fond ; en sombre, il est plus clair que le fond.
const PALETTES=[['Vert','#8ed64e','#73b134'],['Bleu','#86cdf2','#4fa3dc'],['Violet','#bfa6ec','#8f6fd4'],
  ['Orange','#ffbd70','#f08c2e'],['Rose','#ffb0cb','#e6789f'],['Gris','#c9c9c9','#9b9b9b'],
  ['Vert sombre','#1c3311','#3e6b21',1],['Bleu sombre','#10223a','#25507c',1],['Violet sombre','#221838','#4a3479',1],
  ['Orange sombre','#3a2210','#7c4816',1],['Rose sombre','#3a1324','#7c2b4e',1],['Gris sombre','#1b1b1b','#3c3c3c',1]];
// score : 'entier' (1234) ou 'reduit' (1.2K) ; taille : hauteur du score derrière le vaisseau
const SIZES=[['Petite',9],['Moyenne',12],['Grande',16]];
const DEFAULT_SET={pal:'Vert',score:'reduit',taille:12};
let SET={...DEFAULT_SET};
try{Object.assign(SET,JSON.parse(localStorage.getItem('mini-corridor-settings')||'{}'))}catch(e){}
const saveSet=()=>{try{localStorage.setItem('mini-corridor-settings',JSON.stringify(SET))}catch(e){}};
const pal=()=>PALETTES.find(p=>p[0]===SET.pal)||PALETTES[0];
let optPage='controles';
const normKey=k=>k.length===1?k.toLowerCase():k;
const KEYNAME={' ':'Espace',Enter:'Entrée',ArrowUp:'Flèche haut',ArrowDown:'Flèche bas',ArrowLeft:'Flèche gauche',
  ArrowRight:'Flèche droite',Shift:'Maj',Control:'Ctrl',Alt:'Alt',AltGraph:'Alt Gr',Backspace:'Retour arrière',
  CapsLock:'Verr. maj',Delete:'Suppr',Insert:'Inser',Home:'Début',End:'Fin',PageUp:'Page haut',PageDown:'Page bas'};
const keyName=k=>KEYNAME[k]||(k.length===1?k.toUpperCase():k);
const ACTIONS=[['up','Monter :'],['down','Descendre :'],['boost','Accélérer :'],['validate','Valider la partie :']];

// ---------- graine commune : même tunnel pour tous les joueurs ----------
function hashSeed(s){s=String(s);let h=1779033703^s.length;
  for(let i=0;i<s.length;i++){h=Math.imul(h^s.charCodeAt(i),3432918353);h=h<<13|h>>>19}return h>>>0}
function makeRandom(seed){let a=hashSeed(seed); // mulberry32
  return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

// ---------- état (timeline du clip "main", sprite 60) ----------
let scene='menu',G=null,panel=null,keys={};
let scores=[];try{scores=JSON.parse(localStorage.getItem('mini-corridor-scores')||'[]')}catch(e){}
const PANEL_Y=[-106.7,-52.6,-10.7,19.4,37.4,43.4];

let frameMs=1000/60;
function goMenu(){scene='menu';G=null;panel=null}
async function start(){ // bouton « Jouer ! »
  if(CFG.canPlay){let ok=true;try{ok=await CFG.canPlay()}catch(e){ok=false}
    if(!ok){CFG.onCannotPlay&&CFG.onCannotPlay();return}}
  let seed=CFG.seed!=null?CFG.seed:DEFAULT_SEED;
  if(CFG.getSeed){try{const s2=await CFG.getSeed();if(s2!=null)seed=s2}catch(e){console.error('[MiniCorridor] getSeed',e)}}
  init(seed);CFG.onGameStart&&CFG.onGameStart({seed});
}
// Statistiques de partie envoyées avec le score (contrôle de vitesse + replay, voir README)
function stats(){
  const r=G.rec;let sum=0;for(const t of r.tm)sum+=t;
  return{seed:r.seed,frames:r.tm.length,simTime:+(sum/1e4/24).toFixed(3),clientTime:+(r.clientMs/1000).toFixed(3),
    maxDt:Math.round(r.maxDt),
    replay:{tm:r.tm.slice(),inp:r.inp.join('')}};
}
function init(seed){ // init() d'origine
  const mch=200,h=mch/2;
  G={ship:{x:5,y:h,rot:0,alive:true,flamme:false},tunnelList:[h,h,h,h,h,h],ecartement:120,largeur:mch/2,
     scrollSpeed:10,level:30,bord:5,vitesse:0,accelx:1,accely:1,friction:.95,score:0,scMod:0,vitx:0,vity:0,
     validate:false,gameover:false,oldTimer:performance.now(),lag:frameMs,tmod:1,affScore:0,flash:0,
     random:makeRandom(seed),rec:{seed,tm:[],inp:[],clientMs:0,maxDt:0}};
  scene='jeu';panel=null;
}
function getY(x){
  const t=G.tunnelList,p=(x-G.scMod)/G.ecartement,a=t[Math.floor(p)],b=t[Math.ceil(p)],c=p-Math.floor(p);
  return (a===undefined?NaN:a)*(1-c)+(b===undefined?NaN:b)*c;
}
// receiveScore() d'origine : affichait le panneau « Felicitation ! » avec la position renvoyée par le serveur.
// Ici : CFG.submitScore(score) si fourni par l'intégration, sinon classement local (localStorage).
const fmtPos=p=>typeof p==='number'?p+(p===1?'er':'ème'):String(p);
function localRank(sc){
  scores.push(sc);scores.sort((a,b)=>b-a);scores=scores.slice(0,50);
  try{localStorage.setItem('mini-corridor-scores',JSON.stringify(scores))}catch(e){}
  return scores.indexOf(sc)+1;
}
async function receiveScore(){
  const sc=Math.round(G.score),game=G;let pos;
  const st=stats();
  if(CFG.submitScore){try{pos=await CFG.submitScore(sc,st)}catch(e){console.error('[MiniCorridor] submitScore',e)}}
  if(pos===undefined||pos===null)pos=localRank(sc);
  if(G!==game)return; // le joueur a quitté entre-temps
  panel={kind:'score',f:0,pos:fmtPos(pos),score:sc,first:pos===1};
  CFG.onGameEnd&&CFG.onGameEnd({result:'valide',score:sc,position:pos,stats:st});
}
function main(now){
  // timer()
  const clag=now-G.oldTimer;G.oldTimer=now;G.lag=G.lag*.95+clag*.05;
  // pas de plafond : un lag est rattrapé sur les images suivantes, le temps de jeu suit le temps réel.
  // tmod arrondi à 1e-4 pour que le replay rejoue exactement la même partie.
  G.tmod=Math.round(G.lag*24/1000*1e4)/1e4;
  const tm=G.tmod,sh=G.ship;
  // entrées de l'image (bits : 1 haut, 2 bas, 4 accélérer, 8 partie validée) — enregistrées pour le replay
  const inp=(keys[BIND.up]?1:0)|(keys[BIND.down]?2:0)|(keys[BIND.boost]?4:0)|(G.validate?8:0);
  const rec=G.rec;rec.tm.push(Math.round(tm*1e4));rec.inp.push(inp.toString(16));rec.clientMs+=clag;
  if(clag>rec.maxDt)rec.maxDt=clag;
  // general()
  G.largeur-=.01*tm;G.scrollSpeed+=.001*tm;
  if(!G.validate&&!G.gameover){G.score+=G.vitx/10*tm;G.affScore=Math.round(G.score);
}
  else if(G.validate){
    if(sh.alive){sh.x*=Math.pow(1.03,tm);const k=Math.pow(.7,tm);sh.y=sh.y*k+getY(sh.x)*(1-k);sh.rot=0;
      if(sh.x>W+5){sh.alive=false;receiveScore()}}
  }else if(sh.alive){
    sh.x-=(G.scrollSpeed+G.vitx)*tm;if(sh.x<0)sh.alive=false;
  }
  // scrollTunnel()
  G.scMod-=(G.scrollSpeed+G.vitx)*tm;
  while(G.scMod<-G.ecartement){
    G.scMod+=G.ecartement;const oldY=G.tunnelList[G.tunnelList.length-1],m=G.largeur/2+G.bord;
    const newY=Math.min(200-m,Math.max(m,oldY+Math.floor(G.random()*(G.level*2+1))-G.level));
    G.tunnelList.push(newY);G.tunnelList.shift();
  }
  if(!G.validate&&!G.gameover){
    // control()
    if(inp&4){G.vitx+=G.accelx*tm;sh.flamme=true}else sh.flamme=false;
    if(inp&1)G.vity-=G.accelx*tm;
    if(inp&2)G.vity+=G.accelx*tm;
    // (valider : pris en compte dès l'appui, voir keydown → bit 8 à l'image suivante)
    // moveShip()
    const f=Math.pow(G.friction,tm);G.vitx*=f;G.vity*=f;
    sh.x=G.scrollSpeed+G.vitx*4;sh.y+=G.vity*tm;sh.rot=G.vity*2;
    // checkCol() — hauteur du clip ship : 12 px
    const dif=sh.y-getY(sh.x);
    if(Math.abs(dif)+6>G.largeur/2){
      G.vity=-dif/8;G.score-=100;G.flash=1;
      if(!(G.score>0)){G.gameover=true;G.affScore='';panel={kind:'perdu',f:0};
        CFG.onGameEnd&&CFG.onGameEnd({result:'perdu',score:Math.round(G.score),stats:stats()})}
    }
  }
}
function tick(now,dt){
  const fr=dt*24/1000; // fraction d'image Flash écoulée
  if(scene==='jeu'&&G){
    main(now);
    if(G.flash){G.flash+=fr;if(G.flash>=5)G.flash=0}
  }
  if(panel&&panel.f<5)panel.f=Math.min(5,panel.f+fr);
}
// Pas de pause : si la fenêtre perd le focus, les touches sont relâchées et la partie continue (comme l'original).
addEventListener('blur',()=>{keys={}});

const lerp=(a,b,t)=>a+(b-a)*t;
function panelY(f){const i=Math.floor(f);return i>=5?PANEL_Y[5]:lerp(PANEL_Y[i],PANEL_Y[i+1],f-i)}

// Titre en police Alba centré, avec l'ombre grise des panneaux d'origine (« Perdu ! »)
function albaTitle(str,cx,y,size){
  const s=size/51.2;let wd=0;for(const ch of str){const i=FI[ch];wd+=i===undefined?size*.3:F.adv[i]*s}
  const line=(dy,col)=>{let x=cx-wd/2;for(const ch of str){const i=FI[ch];if(i!==undefined){glyph(i,x,y+dy,size,col);x+=F.adv[i]*s}else x+=size*.3}};
  line(0,'#cccccc');line(-2.4,'#666666');
}
function drawOptions(){
  const ctl=optPage==='controles';
  button(392.7,184.5,'retour',()=>{waiting=null;goMenu()});
  button(292.6,184.5,'Par défaut',()=>{waiting=null;if(ctl){BIND={...DEFAULT_KEYS};saveKeys()}else{SET={...DEFAULT_SET};saveSet()}});
  button(192.5,184.5,ctl?'Affichage':'Contrôles',()=>{waiting=null;optPage=ctl?'affichage':'controles'});
  if(ctl){
    at(18,7,()=>edit(45,'')); // « BUT DU JEU : » d'origine
    ['Guidez le vaisseau dans le tunnel sans toucher les parois.',
     'Accélérez pour marquer des points (un contact en fait perdre).',
     'Validez la partie avant que le tunnel ne se referme !'].forEach((l,i)=>vtext(l,200,32+i*13,{align:'center'}));
    at(-3,72,()=>edit(48,'')); // « CONTROLES : » d'origine
    // deux colonnes : direction à gauche, accélérer / valider à droite
    const COLS=[[['up',0],['down',1]],[['boost',0],['validate',1]]],XL=[82,294];
    COLS.forEach((col,c)=>col.forEach(([a,i])=>{
      const y=106+i*30,lx=XL[c],label=ACTIONS.find(x=>x[0]===a)[1];
      vtext(label,lx,y+4,{bold:true,align:'right'});
      const w=waiting===a;
      button(lx+96,y,w?'Appuyez…':keyName(BIND[a]),()=>{waiting=w?null:a},90,w);
    }));
    return;
  }
  vtext('AFFICHAGE :',200,14,{bold:true,align:'center'});
  // affichage du score
  const after=(label,hint,y)=>{vtext(label,40,y,{bold:true});const lw=ctx.measureText(label).width;vtext(hint,46+lw,y,{color:'#666666'})};
  vtext('Score :',40,38,{bold:true});
  [['entier','Entier'],['reduit','Réduit (1.2K)']].forEach(([v,l],i)=>button([226,330][i],34,l,()=>{SET.score=v;saveSet()},[76,100][i],SET.score===v));
  vtext('Taille du score :',40,62,{bold:true});
  SIZES.forEach(([l,v],i)=>button(226+i*80,58,l,()=>{SET.taille=v;saveSet()},76,SET.taille===v));
  // couleur du tunnel : pastilles
  after('Couleur du tunnel :',pal()[0],86);
  vtext('Clair',40,104,{color:'#666666'});vtext('Sombre',40,124,{color:'#666666'});
  PALETTES.forEach(([n,f,t,dk],i)=>{
    const x=86+(i%6)*52,y=dk?113:93,sel=SET.pal===n;
    buttons.push({x:x+48,y:y+8,w:48,act:()=>{SET.pal=n;saveSet()},id:'pal'+n,inv:ctx.getTransform().invertSelf()});
    if(sel){ctx.fillStyle='#e3756a';ctx.beginPath();ctx.roundRect(x-2,y-2,52,20,6);ctx.fill()}
    ctx.fillStyle=f;ctx.beginPath();ctx.roundRect(x,y,48,16,4);ctx.fill();
    ctx.fillStyle=t;ctx.fillRect(x,y+5,48,6);
  });
  // aperçu
  const [,f,t,dk]=pal(),X=40,Y=136,PW=320,PH=32;
  ctx.save();ctx.beginPath();ctx.roundRect(X,Y,PW,PH,4);ctx.clip();
  ctx.fillStyle=f;ctx.fillRect(X,Y,PW,PH);
  ctx.strokeStyle=t;ctx.lineWidth=18;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
  [[X-10,Y+19],[X+70,Y+14],[X+150,Y+21],[X+230,Y+13],[X+PW+10,Y+18]].forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
  albaRight(fmtScore(1234),X+58,Y+14+SET.taille*.36,SET.taille,'rgba(255,255,255,.7)');
  ctx.save();ctx.translate(X+70,Y+14);shape(1);ctx.restore();
  ctx.restore();
}
// Texte Alba aligné à droite
// La police Alba du SWF n'a ni « K » ni « V » : dessinés dans son style (traits arrondis, même épaisseur et hauteur)
const XGLYPH={
  K:{adv:33,d:[[[6.2,-32.65],[6.2,-3.45]],[[27,-32.65],[9.5,-18],[27,-3.45]]]},
  V:{adv:36,d:[[[5,-32.65],[17.2,-3.45],[29.4,-32.65]]]},
};
const albaAdv=(ch,size)=>XGLYPH[ch]?XGLYPH[ch].adv*size/51.2:FI[ch]===undefined?size*.3:F.adv[FI[ch]]*size/51.2;
function albaChar(ch,x,y,size,color){
  const g=XGLYPH[ch];
  if(g){const s=size/51.2;ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.strokeStyle=color;ctx.lineWidth=6.9;ctx.lineCap='round';ctx.lineJoin='round';
    ctx.beginPath();for(const line of g.d)line.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.stroke();ctx.restore()}
  else if(FI[ch]!==undefined)glyph(FI[ch],x,y,size,color);
}
function albaRight(str,right,y,size,color){
  let x=right-albaWidth(str,size);for(const ch of str){albaChar(ch,x,y,size,color);x+=albaAdv(ch,size)}
}
// La police Alba du SWF n'a pas de « K » : dessiné dans son style (traits arrondis, même épaisseur et hauteur)
// Score affiché derrière le vaisseau : entier (1234) ou résumé par centaines (0.1K… 1.2K), au choix du joueur
const fmtScore=v=>SET.score==='entier'?String(v):(Math.floor(Math.max(v,0)/100)/10).toFixed(1)+'K';
const albaWidth=(str,size)=>{let w=0;for(const ch of str)w+=albaAdv(ch,size);return w};

// ---------- écran d'accueil ----------
// Texte Alba aligné à gauche
function albaLeft(str,x,y,size,color){
  for(const ch of str){albaChar(ch,x,y,size,color);x+=albaAdv(ch,size)}
}
function drawHome(){
  const [,fond,tun,dk]=pal();
  // illustration : carte arrondie aux couleurs choisies, tunnel en courbe, vaisseau lancé à pleine vitesse
  const CX=226,CY=14,CW=160,CH=172;
  ctx.save();ctx.beginPath();ctx.roundRect(CX,CY,CW,CH,16);ctx.clip();
  ctx.fillStyle=fond;ctx.fillRect(CX,CY,CW,CH);
  ctx.strokeStyle=tun;ctx.lineCap='round';ctx.lineWidth=58;
  ctx.beginPath();ctx.moveTo(CX-20,CY+CH-10);ctx.bezierCurveTo(CX+50,CY+CH-30,CX+70,CY+70,CX+CW+20,CY+30);ctx.stroke();
  // vaisseau posé au milieu de la courbe (t = 0,5), dans l'axe du tunnel
  const P=[[CX-20,CY+CH-10],[CX+50,CY+CH-30],[CX+70,CY+70],[CX+CW+20,CY+30]],t=.5,u=1-t;
  const bz=i=>u*u*u*P[0][i]+3*u*u*t*P[1][i]+3*u*t*t*P[2][i]+t*t*t*P[3][i];
  const dz=i=>3*u*u*(P[1][i]-P[0][i])+6*u*t*(P[2][i]-P[1][i])+3*t*t*(P[3][i]-P[2][i]);
  ctx.save();ctx.translate(bz(0),bz(1));ctx.rotate(Math.atan2(dz(1),dz(0)));ctx.scale(1.6,1.6);ctx.translate(-5,0);
  shape(1);at(-4,0,()=>shape(2));ctx.restore();
  ctx.restore();
  // titre (police Alba d'origine : vert avec l'ombre grise du SWF), accroche
  albaLeft('Mini',22,62,44,'#cccccc');albaLeft('Mini',22,57,44,'#73b134');
  albaLeft('Corridor',22,108,44,'#cccccc');albaLeft('Corridor',22,103,44,'#73b134');
  vtext('Pilotez. Accélérez.',24,127,{color:'#666666'});vtext('Ne touchez pas les parois.',24,140,{color:'#666666'});
  // boutons d'origine
  button(114,163,'jouer',start);
  button(210,163,'Options',()=>{scene='options';waiting=null;optPage='controles'});
}

// ---------- panneaux de fin : carte centrée sur le jeu assombri ----------
function albaCenter(str,cx,y,size,color,shadow='#cccccc'){
  const w=albaWidth(str,size);
  if(shadow)albaLeft(str,cx-w/2,y+size*.08,size,shadow);
  albaLeft(str,cx-w/2,y,size,color);
}
// apparition : fondu + légère montée (k de 0 à 1)
function card(k,content){
  const e=1-Math.pow(1-k,3);
  ctx.save();ctx.fillStyle=`rgba(0,0,0,${(.28*e).toFixed(3)})`;ctx.fillRect(0,0,400,200);
  ctx.globalAlpha=e;ctx.translate(0,(1-e)*14);
  ctx.save();ctx.shadowColor='rgba(0,0,0,.25)';ctx.shadowBlur=18;ctx.shadowOffsetY=4;
  ctx.fillStyle='#fff';ctx.beginPath();ctx.roundRect(88,26,224,148,16);ctx.fill();ctx.restore();
  content();ctx.restore();
}
function endCard(p){
  card(Math.min(p.f/4,1),()=>{
    if(p.kind==='perdu'){
      albaCenter('Perdu !',200,70,32,'#e3756a');
      vtext('Le vaisseau est détruit.',200,96,{align:'center',color:'#666666'});
      vtext('Votre score est tombé à zéro.',200,110,{align:'center',color:'#999999'});
      button(196,148,'Rejouer',start);button(296,148,'Menu',goMenu);
    }else{
      albaCenter('Victoire !',200,70,30,'#73b134');
      // score en grand suivi de « points », centrés ensemble sur la même ligne
      const num=String(p.score),nw=albaWidth(num,30);ctx.font=`11px ${VERD}`;const uw=ctx.measureText('points').width;
      const x0=200-(nw+5+uw)/2;albaLeft(num,x0,106,30,'#555555');
      ctx.font=`11px ${VERD}`;ctx.fillStyle='#888888';ctx.textAlign='left';ctx.fillText('points',x0+nw+5,106);
      vtext(`Classement : ${p.pos}`,200,124,{align:'center',color:'#888888'});
      if(p.first){ctx.fillStyle='#ffc7c6';ctx.beginPath();ctx.roundRect(152,33,96,13,6.5);ctx.fill();
        vtext('Nouveau record !',200,43,{bold:true,align:'center',color:'#e3756a'})}
      button(196,148,'Rejouer',start);button(296,148,'Menu',goMenu);
    }
  });
}

// ---------- dessin ----------
function draw(){
  const r=cv.getBoundingClientRect(),dpr=devicePixelRatio||1,w=Math.round(r.width*dpr),h=Math.round(r.height*dpr);
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
  const s=w/W;ctx.setTransform(s,0,0,s,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,W,SH);
  buttons.length=0;
  if(scene==='menu')drawHome();else if(scene==='options')drawOptions();
  else if(scene==='jeu'&&G){
    const [,fond,tun]=pal();
    ctx.fillStyle=fond;ctx.fillRect(0,0,400,200); // fond (clip "mask" d'origine)
    ctx.save();ctx.beginPath();ctx.rect(0,0,400,200);ctx.clip();
    const t=G.tunnelList;
    ctx.strokeStyle=tun;ctx.lineWidth=Math.max(G.largeur,0);ctx.lineCap='round';ctx.lineJoin='round';
    ctx.beginPath();ctx.moveTo(G.scMod,t[0]);for(let i=1;i<t.length;i++)ctx.lineTo(G.scMod+G.ecartement*i,t[i]);ctx.stroke();
    ctx.restore();
    const sh=G.ship;
    // score derrière le vaisseau, à la taille choisie (rougit au contact) ;
    // au-dessous du vaisseau s'il n'y a pas la place derrière (tout début de partie)
    if(G.affScore!==''&&sh.alive){const fl=G.flash?1-G.flash/5:0,sz=SET.taille,txt=fmtScore(G.affScore),wd=albaWidth(txt,sz);
      const col=fl?`rgba(214,44,26,${(.7+.3*fl).toFixed(3)})`:'rgba(255,255,255,.7)';
      let x=sh.x-12,y=sh.y+sz*.36;if(x-wd<2){x=Math.max(sh.x+6,wd+2);y=sh.y+8+sz*.75}
      albaRight(txt,x,y,sz,col)}
    if(sh.alive){
      ctx.save();ctx.translate(sh.x,sh.y);ctx.rotate(sh.rot*Math.PI/180);shape(1);if(sh.flamme)at(-4,0,()=>shape(2));ctx.restore()}
    if(panel)endCard(panel);
  }
  cv.style.cursor=hover?'pointer':'default';
}

// ---------- boucle à la fréquence de l'écran ; tmod garde la vitesse du SWF (24 i/s) ----------
let last=performance.now();
function loop(now){
  const dt=Math.min(now-last,250);last=now;frameMs=frameMs*.9+dt*.1;
  tick(now,dt);draw();
  requestAnimationFrame(loop);
}
draw();requestAnimationFrame(loop);

// ---------- entrées ----------
const toPx=e=>{const r=cv.getBoundingClientRect(),d=devicePixelRatio||1;return{x:(e.clientX-r.left)*d,y:(e.clientY-r.top)*d}};
cv.addEventListener('pointermove',e=>{const p=toPx(e);hover=hitBtn(p.x,p.y)||null});
cv.addEventListener('pointerleave',()=>{hover=null});
cv.addEventListener('pointerdown',e=>{const p=toPx(e);pressed=hitBtn(p.x,p.y);cv.focus()});
cv.addEventListener('pointerup',e=>{const p=toPx(e),b=hitBtn(p.x,p.y);if(b&&pressed&&b.id===pressed.id){hover=null;b.act()}pressed=null});
const NOBIND=['Escape','Tab','Meta','Dead','Unidentified','OS','ContextMenu'];
addEventListener('keydown',e=>{
  const k=normKey(e.key);
  if(waiting&&scene==='options'){ // capture d'une nouvelle touche
    e.preventDefault();
    if(k!=='Escape'&&!NOBIND.includes(k)){
      const other=Object.keys(BIND).find(a=>a!==waiting&&BIND[a]===k);
      if(other)BIND[other]=BIND[waiting]; // échange si la touche était déjà utilisée
      BIND[waiting]=k;saveKeys();
    }
    waiting=null;return;
  }
  if(scene==='jeu'&&Object.values(BIND).includes(k)){
    e.preventDefault();
    keys[k]=true;
    if(k===BIND.validate&&G&&!G.gameover)G.validate=true;
  }
});
addEventListener('keyup',e=>{keys[normKey(e.key)]=false});
window.MiniCorridor={start,menu:goMenu};
})();
