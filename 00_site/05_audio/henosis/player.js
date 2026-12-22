(()=>{
'use strict';
const $=s=>document.querySelector(s),bar=$('.narration-player'),audio=$('#narration-audio'),start=$('.listen-book'),toggle=$('#narration-toggle'),status=$('.narration-status'),reader=$('.reader'),choice=$('#narration-chapter'),seek=$('#narration-seek'),elapsed=$('#narration-elapsed'),total=$('#narration-duration'),prev=$('#narration-previous'),next=$('#narration-next');
const reduced=matchMedia('(prefers-reduced-motion:reduce)'),key='henosis-audio-v1',wrapped=new Map(),manifests=new Map();
let book=null,bookPromise=null,manifest=null,index=-1,following=true,frame=0,last=-1,highlight=[],request=0,lastScroll=0,lastSave=0,ready=false,loadingTrack=false,scrubbing=false,rate=1,seekPointer=null,followAfter=0,navigationUntil=0,readerTouching=false;
const normalize=s=>s.replace(/\s+/g,' ').trim();
function clear(){highlight.forEach(e=>e.classList.remove('spoken-current'));highlight=[];last=-1}
function readSaved(){try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
function cueAt(t){let lo=0,hi=manifest.cues.length-1,idx=-1;while(lo<=hi){const m=(lo+hi)>>1;if(manifest.cues[m].start<=t){idx=m;lo=m+1}else hi=m-1}return idx}
function save(){if(!ready||!manifest)return;try{const cue=manifest.cues[Math.max(0,cueAt(audio.currentTime))],el=cue?.elements[0],v=reader.getBoundingClientRect(),r=el?.getBoundingClientRect(),offset=r&&v.height?(r.top-v.top)/v.height:null;localStorage.setItem(key,JSON.stringify({id:manifest.id,time:audio.currentTime,rate:audio.playbackRate,open:!bar.hidden,offset:offset>=0&&offset<=.85?offset:.35}))}catch{}}
function time(t){t=Math.max(0,Math.floor(Number(t)||0));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
function controls(){const duration=Number.isFinite(audio.duration)?audio.duration:manifest?.duration||0;elapsed.textContent=time(scrubbing?seek.value:audio.currentTime);total.textContent=time(duration);seek.max=duration||1;if(!scrubbing)seek.value=audio.currentTime;seek.disabled=!ready;seek.setAttribute('aria-valuetext',time(scrubbing?seek.value:audio.currentTime)+' of '+time(duration));toggle.disabled=loadingTrack;prev.disabled=!book||index<=0;next.disabled=!book||index>=book.tracks.length-1;toggle.dataset.playing=String(!audio.paused);toggle.setAttribute('aria-label',audio.paused?'Play narration':'Pause narration');}
function wrap(segment){
 if(segment.mode==='block')return [{start:0,end:Infinity,el:$(segment.selector)}].filter(r=>r.el&&!r.el.matches('#publisher-page'));
 if(wrapped.has(segment.selector))return wrapped.get(segment.selector);
 const element=$(segment.selector);if(!element)throw Error('Narration passage not found.');
 element.querySelectorAll('br').forEach(br=>{if(!br.previousSibling||!(/\s$/.test(br.previousSibling.textContent)))br.before(document.createTextNode(' '))});
 const records=[];let raw='';
 const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest('sup')||(!element.matches('cite')&&n.parentElement.closest('cite'))||(element.id.startsWith('note-')&&n.parentElement.closest('a'))?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
 while(walker.nextNode()){records.push({node:walker.currentNode,start:raw.length});raw+=walker.currentNode.textContent}
 if(normalize(raw)!==segment.text)throw Error('Narration text does not match this edition.');
 let compact='',space=false;const map=[];
 for(let i=0;i<raw.length;i++){if(/\s/.test(raw[i])){space=compact.length>0;map[i]=compact.length}else{if(space){compact+=' ';space=false}map[i]=compact.length;compact+=raw[i]}}
 const ranges=[];
 for(const record of records){const node=record.node,text=node.textContent,frag=document.createDocumentFragment();let cursor=0;for(const m of text.matchAll(/\S+/g)){frag.append(document.createTextNode(text.slice(cursor,m.index)));const span=document.createElement('span');span.className='narrated-word';span.textContent=m[0];frag.append(span);ranges.push({start:map[record.start+m.index],end:map[record.start+m.index+m[0].length-1]+1,el:span});cursor=m.index+m[0].length}frag.append(document.createTextNode(text.slice(cursor)));node.replaceWith(frag)}
 wrapped.set(segment.selector,ranges);return ranges;
}
function bind(data){const ranges=data.segments.map(wrap);data.cues.forEach(c=>c.elements=ranges[c.segment].filter(w=>w.start<c.offset+c.text.length&&w.end>c.offset).map(w=>w.el));return data}
function paint(){
 cancelAnimationFrame(frame);frame=0;
 if(!manifest||!ready)return;const t=audio.currentTime;let idx=cueAt(t);if(idx>=0&&!audio.paused&&t>=manifest.cues[idx].end)idx=-1;
 if(idx!==last){clear();last=idx;if(idx>=0){highlight=manifest.cues[idx].elements;highlight.forEach(e=>{e.classList.add('spoken-current');e.closest('.mpm-reveal-target')?.classList.add('narration-active-passage')})}}
 if(following&&!audio.paused&&!bar.hidden&&!scrubbing&&!readerTouching&&performance.now()>=followAfter&&highlight.length&&!document.querySelector('dialog[open]')&&performance.now()-lastScroll>900){const target=highlight[0],r=target.getBoundingClientRect(),v=reader.getBoundingClientRect();if(r.width&&r.height&&(r.top<v.top+v.height*.2||r.bottom>v.top+v.height*.65)){reader.scrollTo({top:reader.scrollTop+r.top-v.top-reader.clientHeight*.35,behavior:reduced.matches?'instant':'smooth'});lastScroll=performance.now()}}
 if(!audio.paused)frame=requestAnimationFrame(paint);
}
function setFollow(value){following=value;if(value){lastScroll=0;cancelAnimationFrame(frame);paint()}}
async function loadBook(){if(book)return book;if(!bookPromise)bookPromise=fetch('/05_audio/henosis/full/book.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Narration could not load. Please try again.');return r.json()}).then(data=>{book=data;choice.replaceChildren();let group=null,part='';data.tracks.forEach((t,i)=>{if(t.part&&t.part!==part){group=document.createElement('optgroup');group.label=t.part;choice.append(group);part=t.part}else if(!t.part){group=null;part=''}const o=document.createElement('option');o.value=i;o.textContent=t.title;(group||choice).append(o)});return data}).catch(e=>{bookPromise=null;throw e});return bookPromise}
async function play(){try{audio.preload='auto';await audio.play();status.textContent=''}catch(e){if(e.name!=='AbortError')status.textContent='Press play to continue.'}}
async function loadTrack(i,{autoplay=true,position=0,navigate=false}={}){
 save();const id=++request;audio.pause();cancelAnimationFrame(frame);clear();ready=false;loadingTrack=true;status.textContent='Loading…';controls();
 try{
  await loadBook();if(id!==request)return;if(i<0||i>=book.tracks.length)throw Error('Chapter unavailable.');
  const track=book.tracks[i];if(navigate){restoreAudioView=null;document.dispatchEvent(new CustomEvent('henosis-chapter-request',{detail:{anchor:track.anchor}}))}index=i;choice.value=String(i);controls();try{localStorage.setItem(key,JSON.stringify({id:track.id,time:position,rate,open:!bar.hidden,offset:.35}))}catch{}
  let data=manifests.get(track.id);if(!data){const response=await fetch('/05_audio/henosis/full/'+track.id+'.json?v='+book.version);if(!response.ok)throw Error('Chapter could not load. Please try again.');data=await response.json();if(id!==request)return;data=bind(data);manifests.set(track.id,data)}
  if(id!==request)return;manifest=data;controls();
  const onLoaded=()=>{if(id!==request)return;audio.playbackRate=rate;audio.currentTime=Math.max(0,Math.min(position,Math.max(0,data.duration-.1)));ready=true;loadingTrack=false;status.textContent='';controls();lastScroll=0;save();if('mediaSession' in navigator){navigator.mediaSession.metadata=new MediaMetadata({title:data.title,artist:'Alec Wisdom',album:'Henōsis'});}if(autoplay)play();else{paint();restoreNarrationView()}};
  audio.preload=autoplay?'auto':'metadata';
  audio.addEventListener('loadedmetadata',onLoaded,{once:true});
  audio.src=data.src;audio.playbackRate=rate;audio.load();
 }catch(e){if(id!==request)return;status.textContent=e.message;ready=false;loadingTrack=false;controls()}
}
start.addEventListener('click',async()=>{
 bar.hidden=false;document.body.classList.add('narration-open');
 try{await loadBook();if(manifest&&ready){await play();return}const saved=readSaved();const current=$('#reading-location')?.textContent.toLowerCase();let selected=book.tracks.findIndex(t=>t.title.toLowerCase()===current);let position=0;
 if(saved&&book.tracks.some(t=>t.id===saved.id)){selected=book.tracks.findIndex(t=>t.id===saved.id);position=Number(saved.time)||0;rate=[.75,1,1.15,1.25,1.5].includes(saved.rate)?saved.rate:1;$('#narration-speed').textContent=rate+'×'}
 setFollow(true);await loadTrack(Math.max(0,selected),{position});
 }catch(e){status.textContent=e.message}
});
toggle.addEventListener('click',()=>{if(!ready){loadTrack(Math.max(0,index));return}if(audio.paused)play();else audio.pause()});
$('#narration-back').addEventListener('click',()=>{if(ready){audio.currentTime=Math.max(0,audio.currentTime-15);lastScroll=0}});
choice.addEventListener('change',()=>loadTrack(Number(choice.value),{navigate:true}));
prev.addEventListener('click',()=>loadTrack(index-1,{navigate:true}));next.addEventListener('click',()=>loadTrack(index+1,{navigate:true}));
function previewSeek(value){scrubbing=true;seek.value=Math.max(0,Math.min(Number(seek.max),value));elapsed.textContent=time(seek.value);seek.setAttribute('aria-valuetext',time(seek.value)+' of '+time(seek.max))}
function commitSeek(){const position=Number(seek.value);scrubbing=false;if(ready){audio.currentTime=position;lastScroll=0;followAfter=0;save();paint()}controls()}
function pointerSeek(e){const rect=seek.getBoundingClientRect(),thumb=matchMedia('(pointer:coarse)').matches?18:12;previewSeek((e.clientX-rect.left-thumb/2)/Math.max(1,rect.width-thumb)*Number(seek.max))}
seek.addEventListener('pointerdown',e=>{if(!ready||e.isPrimary===false||(e.pointerType==='mouse'&&e.button!==0))return;e.preventDefault();seekPointer=e.pointerId;seek.setPointerCapture(e.pointerId);seek.focus({preventScroll:true});pointerSeek(e)});
seek.addEventListener('pointermove',e=>{if(e.pointerId===seekPointer){e.preventDefault();pointerSeek(e)}});
seek.addEventListener('pointerup',e=>{if(e.pointerId!==seekPointer)return;e.preventDefault();pointerSeek(e);seekPointer=null;commitSeek();if(seek.hasPointerCapture(e.pointerId))seek.releasePointerCapture(e.pointerId)});
function cancelSeek(e){if(e.pointerId!==seekPointer)return;seekPointer=null;scrubbing=false;controls()}
seek.addEventListener('pointercancel',cancelSeek);seek.addEventListener('lostpointercapture',cancelSeek);
seek.addEventListener('input',()=>previewSeek(Number(seek.value)));
seek.addEventListener('change',commitSeek);
$('#narration-speed').addEventListener('click',e=>{const speeds=[.75,1,1.15,1.25,1.5];rate=speeds[(speeds.indexOf(rate)+1)%speeds.length];audio.playbackRate=rate;e.currentTarget.textContent=rate+'×';e.currentTarget.setAttribute('aria-label','Playback speed, '+rate+' times');save()});
$('#narration-close').addEventListener('click',()=>{save();request++;loadingTrack=false;audio.pause();bar.hidden=true;save();try{const stored=readSaved();if(stored)localStorage.setItem(key,JSON.stringify({...stored,open:false}))}catch{}document.body.classList.remove('narration-open');clear();start.focus({preventScroll:true})});
audio.addEventListener('waiting',()=>{if(ready)status.textContent='Buffering…'});
audio.addEventListener('playing',()=>{status.textContent='';paint()});
audio.addEventListener('ratechange',()=>{lastScroll=0;paint();controls()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)save();else if(ready)paint()});
audio.addEventListener('play',()=>{following=true;followAfter=navigationUntil;lastScroll=0;cancelAnimationFrame(frame);controls();paint()});
audio.addEventListener('pause',()=>{cancelAnimationFrame(frame);paint();controls();save()});
audio.addEventListener('seeked',()=>{cancelAnimationFrame(frame);paint();controls()});
audio.addEventListener('timeupdate',()=>{paint();controls();if(performance.now()-lastSave>250){save();lastSave=performance.now()}});
audio.addEventListener('ended',()=>{cancelAnimationFrame(frame);clear();if(index<book.tracks.length-1&&book.tracks[index+1].id!=='notes'){loadTrack(index+1)}else{status.textContent=manifest.id==='notes'?'End of notes':'End of Henōsis';save();controls()}});
audio.addEventListener('error',()=>{status.textContent='Audio could not load. Press play to retry.';ready=false;loadingTrack=false;controls()});
// Manual browsing pauses follow briefly, then narration takes over hands-free.
function pauseFollow(){followAfter=performance.now()+4000;reader.scrollTo({top:reader.scrollTop,behavior:'instant'})}
reader.addEventListener('pointerdown',pauseFollow,{passive:true});
reader.addEventListener('touchstart',()=>{readerTouching=true;pauseFollow()},{passive:true});
reader.addEventListener('touchend',()=>{readerTouching=false;pauseFollow()},{passive:true});
reader.addEventListener('touchcancel',()=>{readerTouching=false;pauseFollow()},{passive:true});
window.addEventListener('wheel',()=>{if(!bar.hidden)pauseFollow()},{passive:true});
document.addEventListener('henosis-reader-navigation',()=>{readerTouching=false;pauseFollow();navigationUntil=followAfter});
document.addEventListener('keydown',e=>{if(['ArrowDown','ArrowUp','PageDown','PageUp','Home','End'].includes(e.key)&&!bar.hidden&&!e.target.closest('.narration-player'))pauseFollow()});
addEventListener('pagehide',save);
if('mediaSession' in navigator){for(const [action,handler] of Object.entries({play:()=>play(),pause:()=>audio.pause(),previoustrack:()=>{if(index>0)loadTrack(index-1)},nexttrack:()=>{if(book&&index<book.tracks.length-1)loadTrack(index+1)},seekbackward:()=>{audio.currentTime=Math.max(0,audio.currentTime-15)},seekforward:()=>{audio.currentTime=Math.min(audio.duration||0,audio.currentTime+15)},seekto:event=>{if(ready&&Number.isFinite(event.seekTime))audio.currentTime=event.seekTime}})){try{navigator.mediaSession.setActionHandler(action,handler)}catch{}}}
reader.addEventListener('click',async e=>{
 if(bar.hidden||!book||e.target.closest('a,button,input,select,sup')||!getSelection()?.isCollapsed)return;
 const clickedWord=e.target.closest('.narrated-word'),point=clickedWord?null:document.caretPositionFromPoint?.(e.clientX,e.clientY),range=clickedWord||point?null:document.caretRangeFromPoint?.(e.clientX,e.clientY),node=clickedWord?.firstChild||point?.offsetNode||range?.startContainer,offset=clickedWord?0:(point?.offset??range?.startOffset);
 if(!node||node.nodeType!==Node.TEXT_NODE)return;
 const chapter=e.target.closest('.chapter'),track=chapter?book.tracks.find(t=>t.id===chapter.id):book.tracks.find(t=>t.id===(e.target.closest('#closing-quotation')?'closing':'opening'));
 if(!track)return;
 try{
  let data=manifests.get(track.id);if(!data){const response=await fetch('/05_audio/henosis/full/'+track.id+'.json?v='+book.version);if(!response.ok)return;data=await response.json()}
  const si=data.segments.findIndex(s=>s.mode==='words'&&e.target.closest(s.selector));if(si<0)return;
  const segment=data.segments[si],el=$(segment.selector),walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest('sup')||(!el.matches('cite')&&n.parentElement.closest('cite'))?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});let prefix='',found=false;
  while(walker.nextNode()){if(walker.currentNode===node){prefix+=node.textContent.slice(0,offset);found=true;break}prefix+=walker.currentNode.textContent}if(!found)return;
  const at=normalize(prefix).length+(/\s$/.test(prefix)?1:0),cues=data.cues.filter(c=>c.segment===si),cue=(clickedWord&&cues.find(c=>c.elements?.includes(clickedWord)))||cues.find(c=>c.offset<=at&&at<c.offset+c.text.length)||cues.find(c=>c.offset>=at)||cues.at(-1);if(!cue)return;
  followAfter=0;lastScroll=0;following=true;
  if(manifest?.id===track.id&&ready){audio.currentTime=cue.start+.001;await play();save();paint()}else await loadTrack(book.tracks.findIndex(t=>t.id===track.id),{position:cue.start+.001});
 }catch(error){status.textContent='Could not seek to this word. Please try again.'}
});
controls();
let restoreAudioView=null;
function restoreNarrationView(){
 if(!restoreAudioView||!ready||audio.seeking||document.body.dataset.readerReady!=='true')return;
 const saved=restoreAudioView;restoreAudioView=null;paint();
 const cue=manifest.cues[Math.max(0,cueAt(audio.currentTime))],el=cue?.elements.find(e=>e.getBoundingClientRect().height);
 if(el){const r=el.getBoundingClientRect(),v=reader.getBoundingClientRect(),offset=Number.isFinite(saved.offset)?Math.max(.1,Math.min(.75,saved.offset)):.35;reader.scrollTo({top:reader.scrollTop+r.top-v.top-v.height*offset,behavior:'instant'});el.closest('.mpm-reveal-target')?.classList.add('narration-active-passage')}
 save();
}
audio.addEventListener('seeked',restoreNarrationView);audio.addEventListener('loadeddata',restoreNarrationView);document.addEventListener('henosis-reader-ready',restoreNarrationView);
const savedPlayer=readSaved();
if(savedPlayer&&savedPlayer.open!==false){
 bar.hidden=false;document.body.classList.add('narration-open');
 rate=[.75,1,1.15,1.25,1.5].includes(savedPlayer.rate)?savedPlayer.rate:1;
 $('#narration-speed').textContent=rate+'×';
 following=false;
 loadBook().then(()=>{const selected=book.tracks.findIndex(t=>t.id===savedPlayer.id);if(selected>=0){restoreAudioView=savedPlayer;return loadTrack(selected,{autoplay:false,position:Number(savedPlayer.time)||0})}}).catch(e=>{status.textContent=e.message});
}
})();
