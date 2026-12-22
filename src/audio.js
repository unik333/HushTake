'use strict';
const RATE = 48000;
const LIMIT = 1800;
const monoBuffer = data => {
  const b = new AudioBuffer({length:data.length, numberOfChannels:1, sampleRate:RATE});
  b.copyToChannel(data,0);
  return b;
};
function sampleBuffer(encoded) {
  const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(encoded) : Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
  return monoBuffer(Float32Array.from(new Int16Array(bytes.buffer), n => n/32768));
}
// Smooth the two complementary gains together to avoid clicks during comparison.
function graph(ctx, dry, wet, destination, settings, startAt) {
  const sources = [];
  function feed(buffer) {
    const node=ctx.createBufferSource(), level=ctx.createGain();
    node.buffer=buffer;
    node.connect(level).connect(destination);
    sources.push(node);
    return level.gain;
  }
  const original=feed(dry), enhanced=wet && feed(wet);
  function update(s, first=false) {
    const t=ctx.currentTime;
    const w=s.after && wet ? s.mix/100 : 0;
    function set(param,v) {
      if (first) param.value=v;
      else param.setTargetAtTime(v,t,.009);
    }
    set(original,1-w);
    if (enhanced) set(enhanced,w);
  }
  update(settings,true);
  const when = ctx.currentTime;
  for (const node of sources) node.start(when,startAt);
  return {update,when,stop:()=>sources.forEach(node=>node.stop()),first:sources[0]};
}
// Encode the selected mix directly. Playback volume and comparison are monitor-only.
async function renderWav(dry,wet,settings) {
  if (!wet || wet.length!==dry.length) throw Error('Incomplete audio.');
  const x=dry.getChannelData(0), y=wet.getChannelData(0), w=settings.mix/100;
  const bytes = new ArrayBuffer(44+2*x.length), view = new DataView(bytes);
  const str = (at, s) => { for (let i=0;i<s.length;i++) view.setUint8(at+i,s.charCodeAt(i)); };
  const u32 = (at,n) => view.setUint32(at,n,true);
  const u16 = (at,n) => view.setUint16(at,n,true);
  str(0,'RIFF'); u32(4,36+2*x.length); str(8,'WAVEfmt '); u32(16,16);
  u16(20,1); u16(22,1); u32(24,RATE); u32(28,RATE*2); u16(32,2); u16(34,16);
  str(36,'data'); u32(40,2*x.length);
  for (let i=0;i<x.length;i++) {
    const v=x[i]*(1-w)+y[i]*w;
    view.setInt16(44+2*i,Math.max(-32768,Math.min(32767,Math.round(v*32768))),true);
  }
  return new Blob([bytes],{type:'audio/wav'});
}
