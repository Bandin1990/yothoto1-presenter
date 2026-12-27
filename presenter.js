
/* Single continuous playback controller. One click plays through all remaining slides. */
const Presenter=(()=>{
 let audio,dock,toggle,playBtn,status,avatar,serial=0,raf=0,active=-1,pausedSlide=-1,loadedSlide=-1,finished=false,advanceTimer=null,started=false,fallbackUtter=null,drag=null,smoothMouth=0,lastMouthAt=0,lastMouthFrame=-1;
 const data=()=>window.PRESENTER_DATA||[];
 function mark(s){status.textContent=s}
 function setMouth(frame){
   if(frame===lastMouthFrame)return;
   lastMouthFrame=frame;
   const mouth=document.getElementById('presenterLipSprite');
   const lower=Math.floor(frame), upper=Math.min(8,lower+1);
   mouth.style.backgroundPosition=(lower*12.5)+'% 0%';
   mouth.firstElementChild.style.backgroundPosition=(upper*12.5)+'% 0%';
   mouth.firstElementChild.style.opacity=String(frame-lower);
 }
 function animate(on){dock.classList.toggle('speaking',on);if(!on){smoothMouth=0;lastMouthAt=0;setMouth(0)}}
 function ui(){const on=voiceEnabled&&autoplayActive;playBtn.textContent=on?'Ⅱ':'▶';playBtn.title=on?'พักการบรรยาย':'เล่นบรรยายต่อเนื่อง';playBtn.setAttribute('aria-label',playBtn.title);updateVoiceBtnUI();autoplayBtn.innerHTML=on?'<i data-lucide="pause" class="w-4 h-4"></i><span class="hidden sm:inline">พักบรรยาย</span>':'<i data-lucide="play" class="w-4 h-4"></i><span class="hidden sm:inline">เล่นต่อเนื่อง</span>';autoplayBtn.classList.toggle('bg-[#0F1E36]',on);autoplayBtn.classList.toggle('text-white',on);autoplayBtn.setAttribute('aria-pressed',String(on));if(window.lucide)lucide.createIcons();}
 function flags(on){voiceEnabled=on;autoplayActive=on;if(!on)animate(false);ui()}
 function clear(){if(advanceTimer)clearTimeout(advanceTimer);advanceTimer=null;if(autoplayTimer)clearTimeout(autoplayTimer);autoplayTimer=null;cancelAnimationFrame(raf);serial++;if(fallbackUtter){try{window.speechSynthesis.cancel()}catch(e){}fallbackUtter=null}}
 const slideDelay = 650;
 let countdown;
 function updateCountdown(){
   const tracks = data();
   if(!countdown || !tracks[active]) return;
   const remaining = tracks.slice(active);
   const position = loadedSlide === active ? audio.currentTime : 0;
   const duration = remaining.reduce((sum, track) => sum + track.duration, 0);
   const gaps = (remaining.length - 1) * slideDelay / 1000;
   const seconds = finished ? 0 : Math.max(0, Math.ceil((duration-position)/VOICE_RATES[voiceRateIdx]+gaps));
   const display = Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
   if(countdown.textContent !== display){
     countdown.textContent = display;
     countdown.dateTime = 'PT'+seconds+'S';
   }
 }
 function refresh(i){active=i;finished=false;updateCountdown();mark('สไลด์ '+(i+1)+' จาก '+totalSlides)}
 function stop(){clear();if(audio){audio.pause();if(loadedSlide!==currentSlide){loadedSlide=-1;pausedSlide=-1;try{audio.currentTime=0}catch(e){}}}animate(false)}
 function end(i,id){if(id!==serial)return;document.querySelector('.narrated')?.classList.remove('narrated');animate(false);if(voiceEnabled&&autoplayActive&&currentSlide===i){if(i<totalSlides-1){advanceTimer=setTimeout(()=>{if(serial===id&&voiceEnabled&&autoplayActive)goToSlide(i+1)},slideDelay)}else{finished=true;updateCountdown();pausedSlide=-1;flags(false);mark('จบการบรรยายทั้ง 12 สไลด์')}}}
 const highlights = {
   cover: 'h1, .grid, p.delay-3',
   stats: '.grid > div',
   goals: '.grid.delay-2 > div',
   parts: '.flex.flex-wrap > span',
   topics: '.grid .card-elevated',
   lessons: '.card-elevated',
   mechanisms: '#brightArchPane .grid > div',
   summary: '.space-y-4 > div'
 };
 let nextCue = 0;
 function followNarration(track, time){
   const cues = track.cues || [];
   if(nextCue >= cues.length || time < cues[nextCue][0]) return;
   const panel = document.querySelector('.slide-panel.active');
   while(nextCue < cues.length && cues[nextCue][0] <= time){
     const [, target, index] = cues[nextCue++];
     panel.querySelector('.narrated')?.classList.remove('narrated');
     if(index === undefined){
       document.getElementById(target).click();
       if(target.startsWith('brightTab')) panel.scrollTop = 0;
       continue;
     }
     if(target === '#visitTabs' && visitCardsView.classList.contains('hidden')) visitViewCardsBtn.click();
     if(target === '#groupTabs' && groupExplorerWrap.classList.contains('hidden')) groupViewExplorerBtn.click();
     const item = panel.querySelectorAll(highlights[target] || target+' > *')[index];
     if(!item) continue;
     if(item.matches('button')) item.click();
     else item.classList.add('narrated');
     const detail = panel.querySelector({
       '#pillarList':'#pillarDetailCard', '#visitTabs':'#visitDetailBox',
       '#groupTabs':'#groupDetailPanel', '#roadmapStepsBar':'#roadmapStepDetail'
     }[target] || '.narrated');
     if(detail){
       const viewport = panel.getBoundingClientRect();
       const box = detail.getBoundingClientRect();
       if(box.bottom > viewport.bottom || box.top < viewport.top){
         panel.scrollTo({top:panel.scrollTop+box.top-viewport.top-20,behavior:'smooth'});
       }
     }
   }
 }
 function tick(id){
   if(id!==serial||audio.paused||audio.ended)return;
   const track=data()[loadedSlide];
   if(!track)return;
   updateCountdown();
   followNarration(track,audio.currentTime);
   const sample=audio.currentTime*(track.mouthHz||20);
   const index=Math.floor(sample), mix=sample-index;
   const target=(track.mouth[index]||0)*(1-mix)+(track.mouth[index+1]||0)*mix;
   const now=performance.now();
   const elapsed=lastMouthAt?Math.min(100,now-lastMouthAt):16;
   lastMouthAt=now;
   const response=target>smoothMouth?25:38;
   smoothMouth+=(target-smoothMouth)*(1-Math.exp(-elapsed*audio.playbackRate/response));
   setMouth(smoothMouth<.012?0:Math.min(8,smoothMouth*8));
   raf=requestAnimationFrame(()=>tick(id));
 }
 function fail(i,id){if(id!==serial)return;animate(false);flags(false);mark('ไม่สามารถเล่นเสียงได้ โปรดแตกไฟล์ ZIP ให้ครบและกดเล่นอีกครั้ง')}
 function playSlide(i,resume=false){if(!voiceEnabled||!autoplayActive)return;clear();active=i;audio.pause();animate(false);const d=data()[i],id=serial;if(!d){flags(false);return}const reuse=resume&&loadedSlide===i&&!audio.ended&&audio.src;
 if(!reuse){nextCue=0;document.querySelector('.narrated')?.classList.remove('narrated');audio.src='narration/'+d.file+'?v=4';loadedSlide=i;pausedSlide=-1;try{audio.currentTime=0}catch(e){}}
 updateCountdown();
 audio.preservesPitch=true;audio.playbackRate=VOICE_RATES[voiceRateIdx];audio.onplaying=()=>{if(id!==serial)return;started=true;animate(true);mark('กำลังบรรยายสไลด์ '+(i+1));cancelAnimationFrame(raf);tick(id)};audio.onended=()=>end(i,id);audio.onerror=()=>fail(i,id);
 audio.play().catch(()=>fail(i,id));}
 function pause(){if(!voiceEnabled&&!autoplayActive)return;pausedSlide=loadedSlide;clear();audio.pause();updateCountdown();flags(false);mark('พักการบรรยาย')}
 function start(){if(finished){restart();return}flags(true);playSlide(currentSlide,pausedSlide===currentSlide)}
 function togglePlayback(){if(voiceEnabled&&autoplayActive)pause();else start()}
 function restart(){clear();audio.pause();loadedSlide=-1;pausedSlide=-1;finished=false;flags(true);goToSlide(0)}
 function rate(){audio.playbackRate=VOICE_RATES[voiceRateIdx];updateCountdown()}
 function sync(){if(playBtn)ui()}
 function setHidden(){dock.hidden=!dock.hidden;toggle.setAttribute('aria-pressed',String(!dock.hidden))}
 function init(){countdown=document.getElementById('presenterCountdown');audio=document.getElementById('presenterAudio');dock=document.getElementById('presenterDock');toggle=document.getElementById('presenterToggle');playBtn=document.getElementById('presenterPlay');status=document.getElementById('presenterStatus');avatar=document.getElementById('presenterAvatar');
 playBtn.addEventListener('click',togglePlayback);document.getElementById('presenterReplay').addEventListener('click',restart);document.getElementById('presenterHide').addEventListener('click',setHidden);toggle.addEventListener('click',setHidden);
 avatar.addEventListener('pointerdown',e=>{if(e.button!==0||dock.offsetParent.clientWidth<=940)return;const parent=dock.offsetParent.getBoundingClientRect(),r=dock.getBoundingClientRect();drag={x:e.clientX,y:e.clientY,left:r.left-parent.left,top:r.top-parent.top};avatar.setPointerCapture(e.pointerId)});
 avatar.addEventListener('pointermove',e=>{if(!drag)return;const p=dock.offsetParent.getBoundingClientRect();const left=Math.min(Math.max(0,drag.left+e.clientX-drag.x),Math.max(0,p.width-dock.offsetWidth));const top=Math.min(Math.max(0,drag.top+e.clientY-drag.y),Math.max(0,p.height-dock.offsetHeight));dock.style.left=left+'px';dock.style.top=top+'px';dock.style.right='auto';dock.style.bottom='auto'});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])avatar.addEventListener(ev,()=>drag=null);
 window.addEventListener('resize',()=>{if(!drag){dock.style.left='';dock.style.top='';dock.style.right='';dock.style.bottom=''}});
 ui();}
 return{init,refresh,stop,playSlide,pause,start,togglePlayback,restart,rate,sync};
})();