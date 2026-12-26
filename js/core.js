/* WH core engine — tree-agnostic, part-agnostic */
window.WH = (function(){
  const parts={}, trees={};
  const S={valves:{},esd:false,choke:0,speed:1,dens:1,glow:true,aAnn:0,bAnn:0,flowing:false,rate:0,thp:3000,flp:250,swabP:0,tree:null,svg:null,vb:null,home:null,mute:false};
  const $=id=>document.getElementById(id);
  const store={get(k,d){try{const v=localStorage.getItem('wh:'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('wh:'+k,JSON.stringify(v))}catch(e){}}};
  let AC=null,master=null,hum=null;
  function audio(){if(AC)return;try{AC=new (window.AudioContext||window.webkitAudioContext)();master=AC.createGain();master.gain.value=S.mute?0:0.5;master.connect(AC.destination);
    hum=AC.createOscillator();hum.type='sawtooth';hum.frequency.value=55;const hg=AC.createGain();hg.gain.value=0;hum.connect(hg);hg.connect(master);hum.start();hum._g=hg;}catch(e){}}
  function blip(f,d,t){if(!AC||S.mute)return;const o=AC.createOscillator(),g=AC.createGain();o.type=t||'square';o.frequency.value=f;g.gain.setValueAtTime(.25,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+d);o.connect(g);g.connect(master);o.start();o.stop(AC.currentTime+d);}
  function ratchet(){for(let i=0;i<6;i++)setTimeout(()=>blip(180+i*30,.05,'square'),i*55);}
  function alarm(){let n=0;const iv=setInterval(()=>{blip(n%2?620:880,.18,'triangle');if(++n>5)clearInterval(iv);},200);}

  function registerPart(id,o){parts[id]=Object.assign({id},o);}
  function registerTree(id,o){trees[id]=o;}

  async function init(treeId){
    const tree=trees[treeId];S.tree=tree;
    tree.valves.forEach(v=>S.valves[v]=false);
    S.mute=store.get('mute',false);
    try{
      const r=await fetch(tree.svg);if(!r.ok)throw 0;inject(await r.text());
    }catch(e){$('fallback').hidden=false;$('svgPick').addEventListener('change',ev=>{const f=ev.target.files[0];if(!f)return;const rd=new FileReader();rd.onload=()=>{inject(rd.result);$('fallback').hidden=true;};rd.readAsText(f);});return;}
  }
  function inject(txt){
    $('stage').innerHTML=txt;S.svg=$('stage').querySelector('svg');S.svg.id='w-svg';
    S.home=tree_home();S.vb={...S.home};applyVB();
    normalize();buildUI();bind();loop();update();
  }
  function tree_home(){const vb=S.svg.getAttribute('viewBox').split(/\s+/).map(Number);return{x:vb[0],y:vb[1],w:vb[2],h:vb[3]};}
  function normalize(){
    S.tree.valves.forEach(v=>{const g=S.svg.querySelector('#gt-'+v);if(g)g.setAttribute('transform','translate(0 0)');const h=S.svg.querySelector('#hw-'+v);if(h)h.setAttribute('transform',h.getAttribute('transform').replace(/rotate\([^)]*\)/,'rotate(0 '+h_center(v)+')'));});
    const ind=S.svg.querySelector('#ssv-ind');if(ind)ind.setAttribute('fill','#c0392b');
    const ck=S.svg.querySelector('#ck-n');if(ck)ck.setAttribute('transform','translate(0 -0.4)');
    const cp=S.svg.querySelector('#ck-ptr');if(cp)cp.setAttribute('transform','translate(0 -0.6)');
    const ct=S.svg.querySelector('#ck-txt');if(ct)ct.textContent='0/64';
    const sel=S.svg.querySelector('#sel');if(sel)sel.style.display='none';
    S.svg.querySelectorAll('#pt circle').forEach(c=>c.remove());
    spawnParticles();
  }
  function h_center(v){return (S.tree.wheels[v]||'0 0');}

  /* ---- particles with gate stopping ---- */
  let P=[];
  function pathLen(pts){let L=0;for(let i=1;i<pts.length;i++)L+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);return L;}
  function pointAt(pts,s){for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],d=Math.hypot(b[0]-a[0],b[1]-a[1]);if(s<=d)return[a[0]+(b[0]-a[0])*s/d,a[1]+(b[1]-a[1])*s/d];s-=d;}return pts[pts.length-1];}
  function spawnParticles(){
    P=[];const g=S.svg.querySelector('#pt');if(!g)return;
    S.tree.paths.forEach((p,pi)=>{
      p._len=pathLen(p.pts);p._gateD=(p.gates||[]).map(gt=>{let s=0;for(let i=1;i<=gt.at;i++)s+=Math.hypot(p.pts[i][0]-p.pts[i-1][0],p.pts[i][1]-p.pts[i-1][1]);return{d:s,when:gt.when};});
      const n=Math.round(p.count);
      for(let i=0;i<n;i++){const c=document.createElementNS('http://www.w3.org/2000/svg','circle');
        c.setAttribute('r',(0.35+Math.random()*0.25).toFixed(2));c.setAttribute('fill',i%3?'#ffe3a3':'#ffffff');g.appendChild(c);
        P.push({el:c,pi,s:Math.random()*p._len,a:0});}
    });
  }
  function gateOpen(p,s){for(const gt of p._gateD){if(s>=gt.d&&!gt.when())return false;}return true;}
  function firstOpen(p){return (p._gateD.length===0)||p._gateD[0].when()||p._gateD[0].d>0;}

  /* ---- animation loop ---- */
  let last=0,anim={};
  function loop(t){
    requestAnimationFrame(loop);if(!S.svg)return;
    const dt=Math.min(.05,(t-last)/1000||.016);last=t;
    // particles
    const base=(0.6+S.choke/64*2.2)*S.speed;
    P.forEach(pt=>{
      const p=S.tree.paths[pt.pi];
      const active=gateOpen(p,0.001)&& (p.gates? p.gates[0].when():true);
      if(!active){pt.a=Math.max(0,pt.a-dt*3);pt.el.setAttribute('opacity',pt.a.toFixed(2));return;}
      pt.s+=base*dt*14;
      if(!gateOpen(p,pt.s)){pt.a=Math.max(0,pt.a-dt*4);if(pt.a<=0){pt.s=0;pt.a=0;} }
      else pt.a=Math.min(.95,pt.a+dt*3);
      if(pt.s>=p._len){pt.s=0;}
      const [x,y]=pointAt(p.pts,pt.s);
      pt.el.setAttribute('cx',x.toFixed(2));pt.el.setAttribute('cy',y.toFixed(2));
      pt.el.setAttribute('opacity',(pt.a*(S.dens)).toFixed(2));
    });
    // smooth valve transforms
    S.tree.valves.forEach(v=>{
      const target=S.valves[v]?1:0;anim[v]=anim[v]==null?0:anim[v]+(target-anim[v])*Math.min(1,dt*4);
      const a=anim[v],g=S.svg.querySelector('#gt-'+v),h=S.svg.querySelector('#hw-'+v);
      if(g){const o=S.tree.gateOff[v];g.setAttribute('transform',`translate(${(o[0]*a).toFixed(2)} ${(o[1]*a).toFixed(2)})`);}
      if(h)h.setAttribute('transform',`rotate(${(a*720).toFixed(1)} ${h_center(v)})`);
      const sp=S.svg.querySelector('#sp-'+v);if(sp)sp.setAttribute('transform',`rotate(${(a*720).toFixed(1)} ${h_center(v)})`);
    });
    // gauges easing
    ease('nd-thp',S.thp,5000);ease('nd-cap',S.swabP,5000);ease('nd-kill',3000,5000);ease('nd-flp',S.flp,1500);ease('nd-a',S.aAnn,5000);ease('nd-b',S.bAnn,3000);ease('nd-hyd',S.esd?0:3000,5000);
    if(hum&&hum._g)hum._g.gain.value=S.mute?0:(S.flowing?0.05+S.choke/64*0.06:0);
  }
  const gaugeCur={};
  function ease(id,psi,max){const el=S.svg.querySelector('#'+id);if(!el)return;const m=(el.getAttribute('transform')||'').match(/rotate\([^)]*?([\d.-]+)\s+([\d.-]+)\)$/);if(!m)return;
    const target=-135+Math.min(psi/max,1)*270;gaugeCur[id]=gaugeCur[id]==null?target:gaugeCur[id]+(target-gaugeCur[id])*0.08;
    el.setAttribute('transform',`rotate(${gaugeCur[id].toFixed(2)} ${m[1]} ${m[2]})`);}

  /* ---- zoom / pan ---- */
  function applyVB(){S.svg.setAttribute('viewBox',`${S.vb.x} ${S.vb.y} ${S.vb.w} ${S.vb.h}`);const z=Math.round(S.home.w/S.vb.w*100);$('zlevel').textContent=z+'%';$('zoom').value=Math.min(600,Math.max(40,z));$('zoomV').textContent=z+'%';}
  function setVB(v){S.vb=v;applyVB();}
  function zoomAt(f,cx,cy){const w=Math.min(S.home.w*2.5,Math.max(S.home.w/6,S.vb.w*f));const h=w*S.home.h/S.home.w;
    const rx=cx==null?0.5:(cx-S.vb.x)/S.vb.w,ry=cy==null?0.5:(cy-S.vb.y)/S.vb.h;
    setVB({x:cx==null?S.vb.x+S.vb.w/2-w/2:cx-rx*w,y:cy==null?S.vb.y+S.vb.h/2-h/2:cy-ry*h,w,h});}
  function toSvg(e){const r=S.svg.getBoundingClientRect();const px=(e.clientX-r.left)/r.width,py=(e.clientY-r.top)/r.height;
    const scale=Math.min(r.width/S.vb.w,r.height/S.vb.h);const ox=(r.width-S.vb.w*scale)/2,oy=(r.height-S.vb.h*scale)/2;
    return[S.vb.x+((e.clientX-r.left)-ox)/scale,S.vb.y+((e.clientY-r.top)-oy)/scale];}
  function zoomTo(box){const w=box[2],h=w*S.home.h/S.home.w;setVB({x:box[0],y:box[1]-(h-box[3])/2,w,h});}

  /* ---- UI ---- */
  function buildUI(){
    $('valves').innerHTML=S.tree.valves.map(v=>`<button class="vbtn closed" data-v="${v}">${v.toUpperCase()}</button>`).join('');
    $('pressures').innerHTML=[['thp','THP'],['rate','Rate'],['flp','FLP'],['aann','A-Ann'],['bann','B-Ann'],['swab','Swab']].map(p=>`<div class="pbox"><div class="v" id="p-${p[0]}">0</div><div class="l">${p[1]}</div></div>`).join('');
    $('annun').innerHTML=[['flowing','FLOWING'],['shutin','SHUT-IN'],['ssvclosed','SSV CLOSED'],['esd','ESD'],['swabopen','SWAB OPEN'],['ascp','A-ANN HIGH'],['bscp','B-ANN HIGH'],['leak','SWAB LEAK']].map(a=>`<span class="ann" data-k="${a[0]}">${a[1]}</span>`).join('');
    $('valves').querySelectorAll('.vbtn').forEach(b=>b.addEventListener('click',()=>{audio();toggle(b.dataset.v);}));
  }
  function bind(){
    S.svg.querySelectorAll('[data-c]').forEach(el=>el.addEventListener('click',e=>{
      e.stopPropagation();audio();const id=el.getAttribute('data-c');
      if(e.target.id==='esd-hit'){esd();return;}
      if(e.target.id==='bl-av'){S.aAnn=0;update();return;}
      if(e.target.id==='bl-bv'){S.bAnn=0;update();return;}
      if(S.valves.hasOwnProperty(id))toggle(id);
      highlight(id);const p=parts[id];if(p&&p.zoom)zoomTo(p.zoom);
      popup(id,e);
    }));
    $('stage').addEventListener('click',e=>{if(!e.target.closest('[data-c]')&&!e.target.closest('#popup'))hidePop();});
    $('popX').onclick=hidePop;
    $('popMore').onclick=()=>openModal(cur);
    // wheel + pinch + drag
    const st=$('stage');let drag=null,pinch=null;
    st.addEventListener('wheel',e=>{e.preventDefault();const [x,y]=toSvg(e);zoomAt(e.deltaY<0?0.8:1.25,x,y);},{passive:false});
    st.addEventListener('pointerdown',e=>{if(e.target.closest('[data-c]'))return;drag={x:e.clientX,y:e.clientY,vb:{...S.vb}};st.setPointerCapture(e.pointerId);});
    st.addEventListener('pointermove',e=>{if(!drag)return;const r=S.svg.getBoundingClientRect();const sc=Math.min(r.width/S.vb.w,r.height/S.vb.h);
      setVB({...drag.vb,x:drag.vb.x-(e.clientX-drag.x)/sc,y:drag.vb.y-(e.clientY-drag.y)/sc});});
    st.addEventListener('pointerup',()=>drag=null);
    st.addEventListener('touchstart',e=>{if(e.touches.length===2){pinch={d:Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY),vb:{...S.vb}};}},{passive:true});
    st.addEventListener('touchmove',e=>{if(pinch&&e.touches.length===2){e.preventDefault();const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);const f=pinch.d/d;const w=Math.min(S.home.w*2.5,Math.max(S.home.w/6,pinch.vb.w*f));const h=w*S.home.h/S.home.w;setVB({x:pinch.vb.x+(pinch.vb.w-w)/2,y:pinch.vb.y+(pinch.vb.h-h)/2,w,h});}},{passive:false});
    st.addEventListener('touchend',()=>pinch=null);
    $('zin').onclick=()=>zoomAt(0.75);$('zout').onclick=()=>zoomAt(1.33);$('zhome').onclick=()=>setVB({...S.home});
    $('zoom').addEventListener('input',e=>{const z=+e.target.value/100;const w=S.home.w/z,h=S.home.h/z;setVB({x:S.vb.x+S.vb.w/2-w/2,y:S.vb.y+S.vb.h/2-h/2,w,h});});
    $('choke').addEventListener('input',e=>{S.choke=+e.target.value;$('chokeV').textContent=S.choke+'/64';const tr=S.choke/64*8;
      const ck=S.svg.querySelector('#ck-n');if(ck)ck.setAttribute('transform',`translate(0 ${-0.4-tr})`);
      const cp=S.svg.querySelector('#ck-ptr');if(cp)cp.setAttribute('transform',`translate(0 ${-0.6-tr})`);
      const ct=S.svg.querySelector('#ck-txt');if(ct)ct.textContent=S.choke+'/64';update();});
    $('speed').addEventListener('input',e=>{S.speed=+e.target.value;$('speedV').textContent=S.speed.toFixed(1)+'×';});
    $('dens').addEventListener('input',e=>{S.dens=+e.target.value/100;$('densV').textContent=e.target.value+'%';});
    $('tLabels').addEventListener('change',e=>S.svg.querySelectorAll('#lbl .lb').forEach(l=>l.style.display=e.target.checked?'':'none'));
    $('tSection').addEventListener('change',e=>S.svg.querySelectorAll('[data-z]').forEach(z=>z.style.opacity=e.target.checked?'1':'0.15'));
    $('tLub').addEventListener('change',e=>{const l=S.svg.querySelector('#lubG');if(l)l.style.display=e.target.checked?'':'none';});
    $('tGlow').addEventListener('change',e=>{S.glow=e.target.checked;S.svg.querySelectorAll('#bore .br').forEach(b=>b.style.filter=S.glow?'drop-shadow(0 0 1.2px rgba(224,73,43,.8))':'none');});
    $('mode').addEventListener('change',e=>{seq=0;msg(e.target.value==='free'?'':'سناریو فعال: '+e.target.options[e.target.selectedIndex].text);});
    $('fault').addEventListener('change',update);
    $('esd').onclick=()=>{audio();esd();};
    $('resetAll').onclick=reset;
    $('mute').onclick=()=>{S.mute=!S.mute;store.set('mute',S.mute);if(master)master.gain.value=S.mute?0:0.5;$('mute').textContent=S.mute?'🔇 بی‌صدا':'🔊 صدا';$('mute').classList.toggle('off',S.mute);};
    $('mute').textContent=S.mute?'🔇 بی‌صدا':'🔊 صدا';$('mute').classList.toggle('off',S.mute);
    $('exportSvg').onclick=()=>{const blob=new Blob([S.svg.outerHTML],{type:'image/svg+xml'});dl(blob,'wellhead-state.svg');};
    $('exportJson').onclick=()=>{dl(new Blob([JSON.stringify({valves:S.valves,choke:S.choke,esd:S.esd,thp:S.thp,rate:S.rate},null,2)],{type:'application/json'}),'wellhead-state.json');};
    $('mX').onclick=closeModal;$('modalBg').addEventListener('click',e=>{if(e.target.id==='modalBg')closeModal();});
  }
  function dl(b,n){const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);}
  function highlight(id){const sel=S.svg.querySelector('#sel');if(!sel)return;let b=null;
    S.svg.querySelectorAll(`[data-c="${id}"]`).forEach(g=>{try{const r=g.getBBox();if(!b)b={x:r.x,y:r.y,w:r.width,h:r.height};else{const x2=Math.max(b.x+b.w,r.x+r.width),y2=Math.max(b.y+b.h,r.y+r.height);b.x=Math.min(b.x,r.x);b.y=Math.min(b.y,r.y);b.w=x2-b.x;b.h=y2-b.y;}}catch(e){}});
    if(b){sel.style.display='';sel.setAttribute('x',b.x-1);sel.setAttribute('y',b.y-1);sel.setAttribute('width',b.w+2);sel.setAttribute('height',b.h+2);}}

  function toggle(v){
    if(S.esd&&v==='ssv'){msg('⚠ ابتدا ESD را ریست کنید');return;}
    S.valves[v]=!S.valves[v];ratchet();
    const ind=S.svg.querySelector('#ssv-ind');if(ind&&v==='ssv')ind.setAttribute('fill',S.valves.ssv?'#3fae5a':'#c0392b');
    scenario(v);update();
  }
  function esd(){S.esd=true;S.valves.ssv=false;alarm();msg('⚠ ESD فعال شد — SSV بسته شد');update();}
  function reset(){S.esd=false;Object.keys(S.valves).forEach(v=>S.valves[v]=false);S.choke=0;$('choke').value=0;$('chokeV').textContent='0/64';
    const ck=S.svg.querySelector('#ck-n');if(ck)ck.setAttribute('transform','translate(0 -0.4)');const cp=S.svg.querySelector('#ck-ptr');if(cp)cp.setAttribute('transform','translate(0 -0.6)');const ct=S.svg.querySelector('#ck-txt');if(ct)ct.textContent='0/64';
    const ind=S.svg.querySelector('#ssv-ind');if(ind)ind.setAttribute('fill','#c0392b');
    S.aAnn=S.bAnn=0;$('fault').value='none';msg('');update();}
  let seq=0;const SEQ=['lmv','ssv','pwv'];
  function scenario(v){const m=$('mode').value;if(m!=='startup')return;
    if(v===SEQ[seq]){seq++;msg(seq>=3?'✅ مسیر تولید باز شد — چوک را باز کنید':'✅ درست! اکنون '+SEQ[seq].toUpperCase());}
    else if(seq<3)msg('❌ ترتیب صحیح: '+SEQ[seq].toUpperCase());}
  function msg(t){$('msg').textContent=t;}

  function update(){
    const f=$('fault').value;
    S.flowing=S.valves.lmv&&S.valves.ssv&&S.valves.pwv&&S.choke>0&&!S.esd;
    S.rate=S.flowing?Math.round(S.choke*18):0;
    S.thp=S.flowing?Math.max(300,3000-S.choke*40):3000;
    S.aAnn=f==='a-scp'?450:S.aAnn;S.bAnn=f==='b-scp'?380:S.bAnn;S.swabP=f==='swab-leak'?120:(S.valves.swab&&S.valves.ssv&&S.valves.lmv?S.thp:0);
    const seg={n0:S.valves.lmv,n1:S.valves.lmv,n2:S.valves.ssv&&S.valves.lmv,n3:S.valves.pwv&&S.valves.ssv&&S.valves.lmv,n4:S.choke>0&&S.flowing,n5:S.valves.kwv,n6:S.valves.swab&&S.valves.ssv&&S.valves.lmv};
    S.svg.querySelectorAll('#bore .br').forEach(b=>{const n=b.getAttribute('data-n');
      b.style.opacity=n==='na'?(f==='a-scp'?1:.15):n==='nb'?(f==='b-scp'?1:.15):(seg[n]?1:.22);});
    set('p-thp',S.thp.toLocaleString());set('p-rate',S.rate.toLocaleString());set('p-flp',S.flp);set('p-aann',S.aAnn);set('p-bann',S.bAnn);set('p-swab',S.swabP);
    $('valves').querySelectorAll('.vbtn').forEach(b=>{const o=S.valves[b.dataset.v];b.classList.toggle('open',o);b.classList.toggle('closed',!o);b.textContent=b.dataset.v.toUpperCase()+(o?' ✓':' ✗');});
    const A={flowing:S.flowing,shutin:!S.flowing,ssvclosed:!S.valves.ssv,esd:S.esd,swabopen:S.valves.swab,ascp:S.aAnn>0,bscp:S.bAnn>0,leak:f==='swab-leak'};
    $('annun').querySelectorAll('.ann').forEach(a=>{const on=A[a.dataset.k];a.className='ann'+(on?(a.dataset.k==='esd'||a.dataset.k==='leak'?' danger':a.dataset.k==='ascp'||a.dataset.k==='bscp'?' warn':' on'):'');});
    const wt=S.svg.querySelector('#whcp-t');if(wt){wt.textContent=S.esd?'HYD 0':'HYD 3000';wt.setAttribute('fill',S.esd?'#f08a8a':'#8af0ae');}
  }
  function set(id,v){const e=$(id);if(e)e.textContent=v;}

  /* ---- popup & modal ---- */
  let cur=null;
  function popup(id,e){const p=parts[id];if(!p)return;cur=id;
    $('popT').textContent=p.name;$('popE').textContent=p.en+(p.local?'  |  '+p.local:'');
    const st=$('popS');if(S.valves.hasOwnProperty(id)){st.textContent=S.valves[id]?'باز':'بسته';st.className='st '+(S.valves[id]?'open':'closed');}else{st.textContent='ثابت';st.className='st na';}
    $('popB').textContent=p.brief;
    const r=$('stage-wrap').getBoundingClientRect();let x=e.clientX-r.left+14,y=e.clientY-r.top-20;
    x=Math.max(8,Math.min(x,r.width-300));y=Math.max(8,Math.min(y,r.height-230));
    const pop=$('popup');pop.style.left=x+'px';pop.style.top=y+'px';pop.hidden=false;}
  function hidePop(){$('popup').hidden=true;}

  const TABS=[['mech','⚙️ مکانیزم'],['gal','🏭 عکس‌ها'],['spec','📋 مشخصات'],['std','📐 استانداردها'],['vid','🎬 ویدیو'],['chk','✅ بازرسی']];
  function openModal(id){const p=parts[id];if(!p)return;cur=id;hidePop();
    $('mT').textContent=p.name;$('mE').textContent=p.en+'  |  '+(p.local||'—');
    $('tabs').innerHTML=TABS.map((t,i)=>`<button data-t="${t[0]}" class="${i===0?'active':''}">${t[1]}</button>`).join('');
    $('tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{$('tabs').querySelectorAll('button').forEach(x=>x.classList.remove('active'));b.classList.add('active');render(b.dataset.t,p);});
    render('mech',p);$('modalBg').hidden=false;}
  function closeModal(){$('modalBg').hidden=true;}
  function render(t,p){const b=$('mBody');
    if(t==='mech')b.innerHTML=mechHTML(p),bindMech(p);
    else if(t==='gal')b.innerHTML=galHTML(p),bindGal(p);
    else if(t==='spec')b.innerHTML=`<div class="kv"><b>کارکرد:</b><span>${p.function||'—'}</span><b>شرح:</b><span>${p.full||'—'}</span><b>خرابی‌های رایج:</b><span>${p.failures||'—'}</span><b>بازرسی:</b><span>${p.inspection||'—'}</span>${p.typeSpec?`<b>نوع شیر:</b><span>${p.typeSpec}</span>`:''}</div>`+(p.note?`<div class="note">${p.note}</div>`:'');
    else if(t==='std')b.innerHTML=`<p>استانداردهای مرتبط:</p><div>${(p.standard||[]).map(s=>`<span class="std">${s}</span>`).join('')||'—'}</div>`+(p.note?`<div class="note">${p.note}</div>`:'');
    else if(t==='vid')b.innerHTML=vidHTML(p),bindVid(p);
    else if(t==='chk')b.innerHTML=chkHTML(p),bindChk(p);}

  /* ---- generic animated gate-valve cutaway ---- */
  function mechHTML(p){return `<div class="mech"><svg id="mechSvg" viewBox="0 0 300 210">
    <defs><linearGradient id="mb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3f566b"/><stop offset=".5" stop-color="#b7c8d6"/><stop offset="1" stop-color="#41586c"/></linearGradient>
    <linearGradient id="ms" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4a4f55"/><stop offset=".5" stop-color="#d4d9dd"/><stop offset="1" stop-color="#474c52"/></linearGradient></defs>
    <rect x="0" y="0" width="300" height="210" fill="#141a21"/>
    <rect x="20" y="120" width="260" height="26" fill="url(#mb)" stroke="#0d1117"/>
    <rect id="mFlow" x="24" y="126" width="252" height="14" fill="#e0492b" opacity=".25"/>
    <g id="mFlowDots"></g>
    <rect x="110" y="60" width="80" height="90" rx="8" fill="url(#mb)" stroke="#0d1117"/>
    <rect x="128" y="70" width="44" height="70" fill="#0d1117"/>
    <rect x="128" y="118" width="10" height="24" fill="#f5a524"/><rect x="162" y="118" width="10" height="24" fill="#f5a524"/>
    <g id="mGate"><rect x="132" y="96" width="36" height="46" fill="url(#ms)" stroke="#0d1117"/></g>
    <rect x="146" y="30" width="8" height="70" fill="url(#ms)" stroke="#0d1117"/>
    <rect x="136" y="52" width="28" height="10" fill="#2a3542" stroke="#0d1117"/>
    <g id="mWheel"><circle cx="150" cy="26" r="16" fill="none" stroke="#1d2328" stroke-width="5"/><line x1="150" y1="10" x2="150" y2="42" stroke="#262d33" stroke-width="3"/><line x1="134" y1="26" x2="166" y2="26" stroke="#262d33" stroke-width="3"/><circle cx="150" cy="26" r="4" fill="#f5a524"/></g>
    <text x="60" y="112" font-size="9" fill="#93a3b3">جهت جریان →</text>
    <text x="196" y="80" font-size="9" fill="#f5a524">نشیمنگاه (Seat)</text>
    <text x="196" y="52" font-size="9" fill="#93a3b3">پکینگ ساقه</text>
    <text x="196" y="30" font-size="9" fill="#93a3b3">هندویل</text>
    <text x="60" y="80" font-size="9" fill="#b7c8d6">گیت (دروازه)</text>
    <text id="mState" x="150" y="196" font-size="11" text-anchor="middle" fill="#f08a8a" font-weight="bold">بسته — جریان قطع</text>
  </svg>
  <div class="mechbar"><button id="mPlay">▶ انیمیشن</button><input type="range" id="mPos" min="0" max="100" value="0"><b id="mPct" style="color:var(--steel2);font-size:11px">0%</b></div>
  <p style="margin-top:9px;font-size:11.5px;color:var(--mut)">${p.mechText||'با چرخاندن هندویل، ساقه رزوه‌دار گیت را بالا می‌برد و مسیر جریان باز می‌شود. در حالت بسته، گیت روی دو نشیمنگاه فلزی می‌نشیند و آب‌بندی می‌کند.'}</p></div>`;}
  let mechRAF=null;
  function bindMech(p){
    const gate=$('mGate'),wheel=$('mWheel'),flow=$('mFlow'),st=$('mState'),pos=$('mPos'),pct=$('mPct'),dots=$('mFlowDots');
    dots.innerHTML='';for(let i=0;i<8;i++){const c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('r','2.4');c.setAttribute('fill','#ffe3a3');c.setAttribute('cy','133');dots.appendChild(c);}
    let open=0,playing=false,dir=1,t=0;
    function draw(){gate.setAttribute('transform',`translate(0 ${-open*44})`);wheel.setAttribute('transform',`rotate(${open*720} 150 26)`);
      flow.setAttribute('opacity',(0.2+open*0.7).toFixed(2));
      st.textContent=open>0.95?'باز — جریان برقرار':open<0.05?'بسته — جریان قطع':'در حال حرکت…';
      st.setAttribute('fill',open>0.95?'#8af0ae':open<0.05?'#f08a8a':'#f5a524');
      pct.textContent=Math.round(open*100)+'%';pos.value=Math.round(open*100);
      [...dots.children].forEach((c,i)=>{const x=24+((t*60+i*32)%252);c.setAttribute('cx',x);c.setAttribute('opacity',open>0.5?0.9:0);});}
    function tick(){if(playing){open+=dir*0.012;if(open>=1){open=1;dir=-1;}if(open<=0){open=0;dir=1;}}t+=0.016;draw();mechRAF=requestAnimationFrame(tick);}
    cancelAnimationFrame(mechRAF);tick();
    $('mPlay').onclick=()=>{playing=!playing;$('mPlay').textContent=playing?'⏸ توقف':'▶ انیمیشن';};
    pos.addEventListener('input',()=>{playing=false;$('mPlay').textContent='▶ انیمیشن';open=+pos.value/100;draw();});
  }

  function galHTML(p){const imgs=(p.gallery||[]);const extra=store.get('gal:'+p.id,[]);
    return `<div class="gal">${imgs.map(g=>`<figure><img src="${g.src}" alt="${g.cap}" onerror="this.outerHTML=window.WH._fallbackSVG('${g.cap}')"><figcaption>${g.cap}<br><span class="path">${g.src}</span></figcaption></figure>`).join('')}
    ${extra.map(d=>`<figure><img src="${d}"><figcaption>عکس محلی (فقط این دستگاه)</figcaption></figure>`).join('')}</div>
    <div class="addimg"><label>📷 افزودن عکس از دستگاه<input type="file" id="galAdd" accept="image/*" multiple hidden></label><span style="font-size:10.5px;color:var(--mut)">برای نمایش دائمی، عکس‌ها را با همان نام در مسیر بالا commit کنید.</span></div>`;}
  function _fallbackSVG(cap){return `<svg viewBox="0 0 300 170" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="170" fill="#1a2129"/><rect x="120" y="40" width="60" height="90" rx="8" fill="#7f98ad"/><rect x="140" y="20" width="20" height="30" fill="#b7c8d6"/><circle cx="150" cy="18" r="14" fill="none" stroke="#f5a524" stroke-width="4"/><rect x="60" y="70" width="60" height="24" fill="#7f98ad"/><rect x="180" y="70" width="60" height="24" fill="#7f98ad"/><text x="150" y="155" font-size="11" text-anchor="middle" fill="#93a3b3">${cap} — عکس را در مسیر مشخص‌شده اضافه کنید</text></svg>`;}
  function bindGal(p){$('galAdd').addEventListener('change',e=>{const arr=store.get('gal:'+p.id,[]);let n=e.target.files.length;
    [...e.target.files].forEach(f=>{const rd=new FileReader();rd.onload=()=>{arr.push(rd.result);if(--n===0){store.set('gal:'+p.id,arr);render('gal',p);}};rd.readAsDataURL(f);});});}

  function vidHTML(p){const saved=store.get('vid:'+p.id,p.video||'');
    return `<div class="vid"><input id="vidUrl" placeholder="لینک یوتیوب (مثال: https://www.youtube.com/watch?v=…)" value="${saved}"><button id="vidGo">نمایش</button></div>
    <div id="vidBox">${saved?embed(saved):'<div class="note">هنوز ویدیویی ثبت نشده. لینک یوتیوبِ انیمیشن مکانیزم شیر را وارد کنید؛ ذخیره می‌شود و برای همه بازدیدکنندگان این دستگاه نمایش داده می‌شود.</div>'}</div>
    <p style="margin-top:9px;font-size:11px"><a href="https://www.youtube.com/results?search_query=API+6A+gate+valve+animation" target="_blank" style="color:var(--info)">🔎 جستجوی انیمیشن شیر دروازه‌ای در یوتیوب</a></p>`;}
  function embed(u){const m=u.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/);return m?`<iframe src="https://www.youtube.com/embed/${m[1]}" allowfullscreen loading="lazy"></iframe>`:'<div class="note">لینک معتبر نیست.</div>';}
  function bindVid(p){$('vidGo').onclick=()=>{const u=$('vidUrl').value.trim();store.set('vid:'+p.id,u);$('vidBox').innerHTML=embed(u);};}

  function chkHTML(p){const items=p.checklist||['بازرسی چشمی بدنه و فلنج‌ها','تست نشتی نشیمنگاه','کنترل روان‌کاری ساقه','تست عملکرد باز/بسته'];const done=store.get('chk:'+p.id,[]);
    const pct=Math.round(done.length/items.length*100);
    return `<div class="prog"><i style="width:${pct}%"></i></div><div class="check">${items.map((it,i)=>`<label class="${done.includes(i)?'done':''}"><input type="checkbox" data-i="${i}" ${done.includes(i)?'checked':''}> ${it}</label>`).join('')}</div>`;}
  function bindChk(p){const items=p.checklist||4;$('mBody').querySelectorAll('.check input').forEach(c=>c.addEventListener('change',()=>{
    let done=store.get('chk:'+p.id,[]);const i=+c.dataset.i;done=c.checked?[...new Set([...done,i])]:done.filter(x=>x!==i);store.set('chk:'+p.id,done);render('chk',p);}));}

  return {init,registerPart,registerTree,parts,trees,S,_fallbackSVG};
})();
