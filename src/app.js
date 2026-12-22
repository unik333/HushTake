'use strict';
const $ = id => document.getElementById(id);
const icon = (id,symbol) => $(id).querySelector('use').setAttribute('href','#i-'+symbol);
const pressed = (id,v) => $(id).setAttribute('aria-pressed',String(v));
const time = t => Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const runtime = new HushRuntime();
let micOriginal = null, tracks = [];
let dry, wet, after = true, demo = true, filename;
let position = 0, playback, ctx, volume, beforeMute = 85, animation;
let busy = false, exporting = false, stopped = false;
let comparison = null, exampleLoaded = true;
const settings = () => ({after,mix:Number($('mix').value)});

function message(text='') {
  $('message').hidden = !text;
  $('message').querySelector('span').textContent = text;
}
$('dismiss').onclick = () => message();
function sync() {
  const locked = busy || exporting;
  for (const id of ['choose','record','drop','demo','example','routingChoice','flat']) $(id).disabled = locked;
  for (const id of ['mix','save']) $(id).disabled = !wet || locked;
  for (const id of ['play','back','skip','seek','before']) $(id).disabled = !dry;
  for (const el of $('channels').querySelectorAll('button,input')) el.disabled=locked || (el.classList.contains('stem')&&!wet);
  $('retry').hidden = locked || !dry || !!wet;
  $('save').hidden = !$('retry').hidden;
  $('state').textContent = busy ? 'Working' : wet ? 'Ready' : 'Paused';
  $('state').classList.toggle('done',!busy && !!wet);
  $('after').disabled = !wet;
  $('inputtype').hidden = busy;
  $('save').querySelector('span').textContent = exporting ? 'Preparing WAV…' : busy ? 'Enhancing…' : 'Download WAV';
  $('status').hidden = !busy;
  $('drop').hidden = busy;
  $('listen').hidden = !window.HushDemo || !exampleLoaded || locked;
  $('example').hidden = !window.HushDemo;
  $('sample').hidden = !window.HushDemo || !demo;
  $('demo').hidden = !window.HushDemo || demo;
  $('raw').hidden = !micOriginal;
  $('name').textContent = $('name').title = filename || 'No recording';
  $('meta').textContent = dry ? (tracks.length>1?tracks.length+' mics · 48 kHz':'48 kHz · Mono') : 'Open your recording';
  $('length').textContent = dry ? time(dry.duration) : '0:00';
  updateMix(); draw();
}
function fill(el) { el.style.setProperty('--fill',((el.value-el.min)/(el.max-el.min)*100)+'%'); }
function updateMix() {
  pressed('before',!after); pressed('after',after);
  const {mix} = settings();
  $('amount').textContent = mix+'%';
  fill($('mix'));
  $('mix').setAttribute('aria-valuetext',mix+' percent');
  playback?.update(settings());
}
function monitor(enhanced) {
  stopComparison();
  after = enhanced && !!wet;
  updateMix(); draw();
}
$('before').onclick = () => monitor(false);
$('after').onclick = () => monitor(true);
$('mix').oninput = () => monitor(true);

// A single canvas displays measured audio peaks. Recompute envelopes only on resize
// or replacement, never rescan an entire recording during playback.
const wave = $('wave'), pen = wave.getContext('2d');
let columns = 0, dryPeaks = [], wetPeaks = [], peaksTimer = 0;
function analyze(buffer, count) {
  if (!buffer) return [];
  const x = buffer.getChannelData(0), result = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    let v = 0;
    const stop = Math.floor((k+1)*x.length/count);
    for (let j=Math.floor(k*x.length/count); j<stop; j++) v = Math.max(v,Math.abs(x[j]));
    result[k] = v;
  }
  return result;
}
// Measuring a ten-minute track costs about 33 ms and a window drag fires this
// dozens of times a second. Measure once the width settles, never mid-drag.
function measurePeaks() {
  clearTimeout(peaksTimer); peaksTimer = 0;
  dryPeaks = analyze(dry,columns); wetPeaks = analyze(wet,columns);
}
function resize() {
  const w = wave.clientWidth, h = wave.clientHeight;
  const scale = Math.min(devicePixelRatio,2);
  wave.width = w*scale; wave.height = h*scale;
  pen.setTransform(scale,0,0,scale,0,0);
  const next = Math.max(1,Math.floor(w/(w<430 ? 3.4 : 4)));
  if (next !== columns) { columns = next; if (!peaksTimer) peaksTimer = setTimeout(measurePeaks,150); }
  draw();
}
function current() {
  return playback ? Math.min(dry.duration,position + Math.max(0, ctx.currentTime - playback.when)) : position;
}
function draw() {
  const w = wave.clientWidth, h = wave.clientHeight;
  pen.clearRect(0,0,w,h);
  if (!dry || !w || !h) return;
  const t = current(), frac = t/dry.duration, x = Math.round(frac*(w-2))+1;
  $('now').textContent = time(t);
  $('seek').value = frac*1000;
  $('seek').setAttribute('aria-valuetext',time(t)+' of '+time(dry.duration));
  const top=9, bottom=h-25, mid=(top+bottom)/2;
  const n = Math.max(1,Math.min(Math.floor(dry.duration),w<450 ? 4 : 6));
  pen.font='10px ui-monospace, monospace';
  pen.textBaseline='bottom';
  for(let k=0;k<=n;k++) {
    const u = Math.round(k*(w-1)/n);
    pen.fillStyle='#ffffff12'; pen.fillRect(u,top,1,bottom-top);
    pen.fillStyle='#a0a3a5'; pen.textAlign=k===0?'left':k===n?'right':'center';
    pen.fillText(time(k*dry.duration/n),u,h-1);
    if (k<n) for(let i=1;i<5;i++) { pen.fillStyle='#ffffff30'; pen.fillRect(u+Math.round(w*i/(n*5)),bottom-4,1,4); }
  }
  const blend = after && wet ? Number($('mix').value)/100 : 0;
  const width = w/columns;
  pen.fillStyle = after ? '#ff8156' : '#b4c1ce';
  for (let i=0; i<columns; i++) {
    if (i===0 && t>0) pen.fillStyle=after?'#ffc5a9':'#f5f7f9';
    if (i===Math.ceil(columns*frac)) pen.fillStyle=after?'#ff8156':'#b4c1ce';
    const amplitude = (dryPeaks[i]||0)*(1-blend)+(wetPeaks[i]||0)*blend;
    const bar = Math.max(2.4,Math.min(1,(amplitude*1.17)**.69)*(bottom-top-12));
    pen.beginPath();pen.roundRect((i+.19)*width,mid-bar/2,width*.62,bar,2);pen.fill();
  }
  pen.fillStyle='#fffaf4';pen.fillRect(x-.75,top,1.5,bottom-top);
  pen.beginPath();pen.moveTo(x-4,top-2);pen.lineTo(x+4,top-2);pen.lineTo(x,top+5);pen.fill();
}
new ResizeObserver(resize).observe(wave);
function loop() {
  draw();
  if (playback) animation = requestAnimationFrame(loop);
}
function setVolume() {
  const v = Number($('vol').value);
  fill($('vol'));
  if (volume) volume.gain.setTargetAtTime(v/100,ctx.currentTime,.01);
  if (v) beforeMute = v;
  icon('mute',v?'vol':'mute');
  $('mute').setAttribute('aria-label',v?'Mute':'Unmute');
}
$('vol').oninput = setVolume;
$('mute').onclick = () => { $('vol').value = Number($('vol').value) ? 0 : beforeMute; setVolume(); };
function pause(reset=false) {
  stopComparison();
  if (playback) {
    position = current();
    playback.first.onended = null;
    playback.stop(); playback = null;
    cancelAnimationFrame(animation);
  }
  if (reset) position = 0;
  icon('play','play'); $('play').setAttribute('aria-label','Play');
  draw();
}
function play() {
  if (!dry) return;
  if (!ctx) {
    ctx = new AudioContext({sampleRate:RATE});
    volume = ctx.createGain(); volume.connect(ctx.destination); setVolume();
  }
  ctx.resume();
  if (position >= dry.duration-.001) position = 0;
  playback = graph(ctx,dry,wet,volume,settings(),position);
  playback.first.onended = () => pause(true);
  icon('play','pause'); $('play').setAttribute('aria-label','Pause');
  loop();
}
function jump(t) {
  const resume = !!playback;
  pause(); position = Math.max(0,Math.min(t,dry.duration)); draw();
  if (resume && position<dry.duration) play();
}
$('play').onclick = () => playback ? pause() : play();
$('back').onclick = () => jump(current()-5);
$('skip').onclick = () => jump(current()+5);
// One audio graph per animation frame, not one per pointer event: a drag fires
// dozens of input events a second and each rebuild stops and restarts playback.
let seekFrame = 0;
$('seek').oninput = e => {
  const t = dry.duration*Number(e.target.value)/1000;
  cancelAnimationFrame(seekFrame);
  seekFrame = requestAnimationFrame(()=>jump(t));
};
document.addEventListener('keydown',e=>{
  if (!dry || document.querySelector('dialog[open]') || e.altKey || e.metaKey || e.ctrlKey ||
      e.target.matches('input,textarea,select') || (e.target.matches('button:focus-visible') && e.code==='Space')) return;
  const id = {Space:'play',KeyA:after?'before':'after',ArrowLeft:'back',ArrowRight:'skip'}[e.code];
  if (id) { e.preventDefault(); $(id).click(); }
});

function swapWet(buffer) {
  const resume = !!playback;
  pause(); wet = buffer; after = !!buffer;
  measurePeaks();
  if (resume) play();
}
function showDemo() {
  exampleLoaded=true;
  pause(true); message();
  runtime.close(); micOriginal = null; tracks=[]; drawMixer();
  $('mix').value=100; demo = true; filename = 'Room noise.wav';
  dry = sampleBuffer(HushDemo.dry); wet = sampleBuffer(HushDemo.wet); after=true;
  resize(); measurePeaks(); sync();
}
$('demo').onclick = showDemo;
function stage(fraction,label,detail) {
  $('stage').textContent = label;
  $('progress').value = Math.min(100,Math.round(fraction*100));
  if(detail) $('wait').textContent=detail;
}
function useExample() {
  exampleLoaded=true;
  pause(true);runtime.close();message();micOriginal=null;demo=false;
  $('mix').value=100; filename='Roundtable · Demo';after=true;
  tracks=HushDemo.mics.map((m,i)=>({dry:sampleBuffer(m.dry),wet:sampleBuffer(m.wet),
    db:0,delay:0,mute:false,name:['Host','Guest 1','Guest 2'][i]}));
  drawMixer();remix();
}
$('example').onclick=useExample;

// Replay a short, identical passage. Editing or seeking immediately returns control.
const hint = $('cue').textContent;
function stopComparison() {
  if (!comparison) return;
  clearTimeout(comparison.timer);
  $(comparison.id).removeAttribute('data-active');
  icon(comparison.id,'play');
  comparison=null;
  $('cue').textContent=hint;
}
function compareExample(id) {
  if (busy || exporting || !exampleLoaded) return;
  if (comparison?.id === id) { pause(); return; }
  const group=id==='guest';
  if (group) useExample(); else showDemo();
  const start=group ? 5.25 : 0;
  const duration=group ? 6.5 : 4.75;
  function passage(clean) {
    pause(true);
    position=start;
    monitor(clean);
    const run=comparison={id};
    $(id).dataset.active='true';
    icon(id,'pause');
    $('cue').textContent=clean ? '2 / 2   Enhanced · 100% strength' : '1 / 2   Original · Listen for '+(group?'the quiet guest.':'the room noise.');
    play();
    // Time against the audio clock, including when a browser delays startup.
    function advance() {
      if (comparison!==run) return;
      const left=start+duration-current();
      if (left>0) run.timer=setTimeout(advance,Math.max(10,left*1000));
      else if (!clean) passage(true);
      else { pause(true); $('cue').textContent='Press Play for the full example. Switch with A as you listen.'; }
    }
    advance();
  }
  passage(false);
}
for (const id of ['room','guest']) $(id).onclick=()=>compareExample(id);
$('flat').onclick=()=>{
  for(const t of tracks) {t.db=0;t.delay=0;t.mute=false;}
  drawMixer();remix();
};
async function enhance(incoming=null, mic=false) {
  if (busy || exporting || (!incoming && (!tracks.length || wet))) return;
  busy=true; stopped=false; message();
  const started=performance.now();
  $('elapsed').textContent='0:00';
  const timer=setInterval(()=>{ $('elapsed').textContent=time((performance.now()-started)/1000); },500);
  stage(0,'Reading recording','You can listen to the original while you wait.');sync();
  try {
    if (incoming) {
      const files=Array.isArray(incoming)?incoming:[incoming];
      const split=!mic && $('routingChoice').value==='stereo';
      const input=await loadTracks(files,split,(p,label)=>{
        if(stopped) throw new DOMException('Cancelled','AbortError');
        stage(.03*p,label,'Reading audio locally');
      });
      if(stopped) return;
      const combined=mixTracks(input,'dry');
      pause(true);exampleLoaded=false;tracks=input;dry=combined;wet=null;
      $('mix').value=100;
      filename=tracks.length===1?files[0].name:split?files[0].name:'Microphone mix';
      demo=false;micOriginal=mic?files[0]:null;
      drawMixer();resize();measurePeaks();
    }
    swapWet(null); sync();
    // Commit the mix and all stems together, even when a job is retried.
    const completed=[];
    for(let j=0;j<tracks.length;j++) {
      const t=tracks[j];
      if(stopped) return;
      const update=(p,label,detail)=>{
        const prefix=tracks.length>1?'Mic '+(j+1)+'/'+tracks.length+' · ':'';
        stage(.03+.97*(j+p)/tracks.length,prefix+label,detail || 'Processing on this device.');
      };
      if(!nonSilent(t.dry)) { completed.push(t.dry); continue; }
      const output=await runtime.process(t.dry.getChannelData(0),update);
      if(stopped) return;
      completed.push(output);
    }
    const nextWet=mixTracks(tracks.map((t,i)=>({...t,wet:completed[i]})),'wet');
    tracks.forEach((t,i)=>{ t.wet=completed[i]; });
    swapWet(nextWet);
  } catch(e) {
    if(e.name!=='AbortError') {
      console.warn(e.message);
      message(e.message.length<220 ? e.message : 'Could not process this recording. Try desktop Chrome or Edge.');
    }
  } finally {
    if (stopped) message(!wet && dry ? 'Cleanup stopped. Your original is ready to play.' : 'Import stopped.');
    clearInterval(timer); busy=false; sync();
  }
}
$('cancel').onclick=()=>{ stopped=true; runtime.close(); };
$('retry').onclick=()=>enhance();
$('drop').onclick=$('choose').onclick=()=>$('file').click();
$('file').onchange=e=>{
  const files=Array.from(e.target.files);
  e.target.value='';
  if(files.length) enhance(files);
};
document.addEventListener('dragover',e=>{
  e.preventDefault();
  if (!busy && !exporting) document.body.classList.add('drag');
});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget) document.body.classList.remove('drag');});
document.addEventListener('drop',e=>{
  e.preventDefault(); document.body.classList.remove('drag');
  if (busy || exporting || document.querySelector('dialog[open]')) return;
  const files=Array.from(e.dataTransfer.files);
  if(files.length) enhance(files);
});
function download(blob, name) {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href=url; link.download=name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
$('raw').onclick = () => { if (micOriginal) download(micOriginal, micOriginal.name); };
$('save').onclick = async () => {
  exporting = true; sync(); message();
  try {
    const blob = await renderWav(dry,wet,settings());
    const stem = filename.replace(/\.[^.]+$/,'').replace(/[^\p{L}\p{N} ._()-]/gu,'_').slice(0,100) || 'recording';
    download(blob,stem+'-enhanced.wav');
  } catch { message('Could not prepare the WAV. Try a shorter clip or free up memory.'); }
  finally { exporting = false; sync(); }
};

$('help').onclick = () => $('guide').showModal();
$('about').onclick = () => $('info').showModal();
for (const btn of document.querySelectorAll('.close')) btn.onclick = () => btn.closest('dialog').close();
const clip = $('clip'), clipVideo = clip.querySelector('video');
// The button appears only when the clip is really there. The single-file demo
// build carries it inline; a page copied without docs/ stays without a button.
const probe = document.createElement('video');
probe.preload = 'metadata';
probe.setAttribute('aria-hidden','true');
probe.style.cssText = 'position:fixed;left:-10px;top:-10px;width:2px;height:2px;opacity:0;pointer-events:none';
probe.onloadedmetadata = () => { $('watch').hidden = false; probe.remove(); };
probe.onerror = () => probe.remove();
probe.src = clipVideo.getAttribute('src');
document.body.append(probe);
$('watch').onclick = () => { clip.showModal(); clipVideo.play().catch(()=>{}); };
clip.addEventListener('close', () => clipVideo.pause());
let capture;
function finishRecording(keep) {
  const session = capture;
  if (!session) return;
  capture = null;
  clearInterval(session.timer);
  session.keep = keep;
  if (session.rec && session.rec.state !== 'inactive') session.rec.stop();
  session.stream?.getTracks().forEach(t=>t.stop());
  $('recorder').close();
}
$('discard').onclick = $('recorder').oncancel = () => finishRecording(false);
$('stop').onclick = () => finishRecording(true);
$('record').onclick = async () => {
  pause(); message();
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    message('Microphone recording is unavailable here. Open a voice memo from your device instead.'); return;
  }
  const s = capture = {keep:false,chunks:[]};
  $('recText').textContent='Allow microphone access to start.';
  $('recTime').textContent='0:00'; $('stop').disabled=true;
  $('recorder').showModal();
  try {
    s.stream = await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,autoGainControl:false,echoCancellation:false,noiseSuppression:false}});
    if (capture!==s) { s.stream.getTracks().forEach(t=>t.stop()); return; }
    s.rec = new MediaRecorder(s.stream);
    s.rec.ondataavailable = e=>{ if (e.data.size) s.chunks.push(e.data); };
    s.rec.onstop = () => {
      if (capture===s) finishRecording(true);
      if (!s.keep) return;
      const type = s.chunks[0]?.type || s.rec.mimeType;
      const ext = type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm';
      const file = new File(s.chunks,'Mic recording.'+ext,{type});
      micOriginal = file;
      enhance(file,true);
    };
    s.rec.onerror = () => { if (capture===s) finishRecording(false); message('Could not record from that microphone.'); };
    s.rec.start(1000); s.started = performance.now();
    $('stop').disabled=false; $('recText').textContent='Microphone on · Stops automatically before 10 minutes';
    s.timer=setInterval(()=>{
      const t = (performance.now()-s.started)/1000;
      $('recTime').textContent = time(t);
      if(t>=LIMIT-1) finishRecording(true);
    },200);
  } catch {
    if (capture===s) {
      finishRecording(false);
      message('Microphone access failed. Check browser permission or open an existing voice memo.');
    }
  }
};
window.addEventListener('pagehide',()=>{finishRecording(false);runtime.close();pause();});
setVolume();
// A worker can catch a missing local script even when opened from file://.
async function loadDemo() {
  const source = new Blob([`
    self.window = self;
    self.onmessage = ({data:base}) => {
      try { importScripts(new URL('assets/demo.js', base).href); postMessage(self.HushDemo); }
      catch {
        // Distinguish a missing demo from a browser blocking all local worker imports.
        try { importScripts(new URL('src/audio.js', base).href); postMessage(null); }
        catch { postMessage(false); }
      }
    };
  `], {type:'text/javascript'});
  const url = URL.createObjectURL(source);
  let worker;
  try {
    worker = new Worker(url);
    const demo = await new Promise(resolve => {
      worker.onmessage = ({data}) => resolve(data);
      worker.onerror = e => { e.preventDefault(); resolve(false); };
      worker.postMessage(document.baseURI);
    });
    if (demo !== false) return demo;
  } catch {
    // Use a classic script when local workers are unavailable.
  } finally {
    worker?.terminate();
    URL.revokeObjectURL(url);
  }
  return new Promise(resolve => {
    const script = document.createElement('script');
    script.src = 'assets/demo.js';
    script.onload = script.onerror = () => { script.remove(); resolve(window.HushDemo || null); };
    document.head.append(script);
  });
}
if (window.HushDemo) showDemo();
else {
  sync();
  $('state').textContent = '';
  loadDemo().catch(()=>null).then(data => {
    window.HushDemo = data;
    if (dry || busy || !$('message').hidden) return sync();
    if (data) showDemo();
    else {
      sync();
      message('The demo assets are missing. Extract the complete ZIP before opening index.html.');
    }
  });
}
