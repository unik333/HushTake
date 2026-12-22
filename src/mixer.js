'use strict';
// Synchronized stems start at zero. Positive per-track delays shift later starts.
// Rebuild on commit, so we don't process 14.4 million samples per slider tick.
function mixTracks(items,wetKey) {
  if (items.length===1) return items[0][wetKey];
  if (!items.every(track=>track[wetKey])) return null;
  const total = Math.max(...items.map(t=>t.dry.length+Math.round(t.delay*RATE/1000)));
  const result=allocate(total), y=result.getChannelData(0);
  for (const t of items) {
    if (t.mute) continue;
    const data=t[wetKey].getChannelData(0);
    const amount=10**(t.db/20)*.86;
    const offset=Math.round(t.delay*RATE/1000);
    for(let j=0;j<data.length;j++) y[offset+j]+=amount*data[j];
  }
  // Transparent below the knee, with headroom for voices talking at once.
  for(let i=0;i<total;i++) if(Math.abs(y[i])>.80)
    y[i]=Math.sign(y[i])*(.8+.16*Math.tanh((Math.abs(y[i])-.8)/.16));
  return result;
}
function drawMixer() {
  $('mixer').hidden=tracks.length<2;
  const target=$('channels');
  target.replaceChildren();
  if(tracks.length<2) return;
  tracks.forEach((track,i)=>{
    const row=$('channel-template').content.firstElementChild.cloneNode(true);
    const sel = key=>row.querySelector('.'+key);
    sel('trackName').textContent=track.name;
    sel('trackName').title=track.name;
    sel('number').textContent=String(i+1).padStart(2,'0');
    const mute=sel('muteTrack'), level=sel('gain'), delay=sel('delay'), stem=sel('stem');
    mute.setAttribute('aria-label','Mute '+track.name);
    mute.setAttribute('aria-pressed',String(track.mute));
    mute.textContent=track.mute?'Unmute':'Mute';
    level.setAttribute('aria-label','Gain for '+track.name);
    delay.setAttribute('aria-label','Start delay in milliseconds for '+track.name);
    level.value=track.db; delay.value=track.delay;
    const update = ()=>{
      fill(level);
      sel('db').textContent=(+level.value>0?'+':'')+level.value+' dB';
    };
    update();
    level.oninput=update;
    level.onchange=()=>{ track.db=Number(level.value); remix(); };
    delay.onchange=()=>{track.delay=Math.max(0,Math.min(60000,Math.round(Number(delay.value)||0)));delay.value=track.delay;remix();};
    mute.onclick=()=>{
      track.mute=!track.mute;
      if(tracks.every(t=>t.mute)) {
        track.mute=false; message('Leave at least one microphone on.'); return;
      }
      mute.textContent=track.mute?'Unmute':'Mute';
      mute.setAttribute('aria-pressed',String(track.mute));
      remix();
    };
    stem.setAttribute('aria-label','Download cleaned track '+track.name);
    stem.onclick=async()=>{
      if(exporting||busy||!track.wet) return;
      exporting=true;sync();
      try {
        const blob=await renderWav(track.dry,track.wet,settings());
        download(blob,'Mic-'+(i+1)+'-enhanced.wav');
      } catch {message('Unable to export this microphone. Close other tabs and retry.');}
      finally {exporting=false;sync();}
    };
    target.append(row);
  });
}
function remix() {
  const resume=!!playback;
  pause(); message();
  dry=mixTracks(tracks,'dry'); wet=mixTracks(tracks,'wet');
  if (!wet) after=false;
  position=Math.min(position,dry.duration);
  resize();measurePeaks();sync();
  if(resume && position<dry.duration) play();
}
