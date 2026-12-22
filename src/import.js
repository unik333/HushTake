'use strict';
// Inspect a RIFF/WAVE file before decoding. A 5-minute 96 kHz stereo float
// recording exceeds 180 MiB, so never load a full PCM file into arrayBuffer().
async function waveInfo(file) {
  const read = async (at,n)=>new DataView(await file.slice(at,at+n).arrayBuffer());
  const tag = (d,p)=>String.fromCharCode(...new Uint8Array(d.buffer,p,4));
  if (file.size<44) return null;
  const head = await read(0,12);
  if (!['RIFF','RF64'].includes(tag(head,0)) || tag(head,8)!=='WAVE') return null;
  let format, dataAt, bytes;
  for(let at=12, count=0;at+8<=file.size && count<4096;count++) {
    const h=await read(at,8);
    const id=tag(h,0), n=h.getUint32(4,true);
    at+=8;
    if (id==='fmt ' && n>=16 && at+16<=file.size) {
      const v=await read(at,Math.min(40,n));
      let type=v.getUint16(0,true);
      if (type===65534 && v.byteLength>=40) type=v.getUint16(24,true);
      format={type,channels:v.getUint16(2,true),rate:v.getUint32(4,true),step:v.getUint16(12,true),bits:v.getUint16(14,true)};
    }
    if (id==='data') {
      dataAt=at;
      bytes=!n || n===4294967295?file.size-at:Math.min(n,file.size-at);
      break;
    }
    at+=n+(n%2);
  }
  if (!format || !dataAt || !bytes) return null;
  const {type,channels,rate,step,bits}=format;
  if (channels<1 || channels>32 || rate<8000 || rate>384000 ||
    step!==channels*bits/8 || !((type===1 && [8,16,24,32].includes(bits)) ||
    (type===3 && [32,64].includes(bits)))) return null;
  return {...format,dataAt,frames:Math.floor(bytes/step)};
}
// A compressed file is decoded in one piece, so its length has to be known
// before the bytes are buffered. A 14 MB two-hour MP3 expands to about 2 GB of
// PCM and takes the tab down with it; reading the container's duration from
// metadata costs one header parse and refuses it first.
const MAX_FILE_BYTES = 256*1024*1024;
// Each track is held twice, original and cleaned, at 48 kHz mono float32.
// That takes about 23 MB a minute across the two buffers.
const MAX_TOTAL_SECONDS = 30*60;
const MAX_UNKNOWN_BYTES = 32*1024*1024;
async function probeDuration(file) {
  const url = URL.createObjectURL(file), audio = document.createElement('audio');
  audio.preload = 'metadata';
  try {
    return await new Promise(resolve => {
      let timer;
      const done = value => { clearTimeout(timer); resolve(value); };
      timer = setTimeout(()=>done(NaN),6000);
      audio.onloadedmetadata = () => done(audio.duration);
      audio.ondurationchange = () => {
        if (Number.isFinite(audio.duration) && audio.duration>0) done(audio.duration);
      };
      audio.onerror = () => done(NaN);
      audio.src = url;
    });
  } finally {
    audio.removeAttribute('src'); audio.load();
    URL.revokeObjectURL(url);
  }
}
async function fileDuration(file) {
  const info=await waveInfo(file);
  return info ? info.frames/info.rate : probeDuration(file);
}
function checkDuration(seconds) {
  const LIMIT = 30*60;
  if (!Number.isFinite(seconds) || seconds < .35) throw Error('The clip is too short. Record at least a few words.');
  if (seconds > LIMIT+.001) throw Error('This track is '+time(seconds)+' long. The limit is 10 minutes per recording.');
}
function allocate(length) {
  return new AudioBuffer({length, numberOfChannels:1, sampleRate:RATE});
}
function nonSilent(buffer) {
  const x=buffer.getChannelData(0);
  let peak=0;
  for(let i=0;i<x.length;i++) peak=Math.max(peak,Math.abs(x[i]));
  if(!Number.isFinite(peak)) throw Error('This audio contains invalid samples. Try a PCM WAV.');
  return peak>=.00001;
}
async function readPCM(file,info,split,report) {
  const {channels,rate,frames,bits,dataAt,step,type}=info;
  checkDuration(frames/rate);
  if(split && channels!==2) throw Error('Split channels needs a stereo file. For a shared microphone choose Mixed audio.');
  const size=Math.round(frames*RATE/rate), count=split?2:1;
  const buffers=Array.from({length:count},()=>allocate(size));
  const width=bits>>3;
  // A whole number of seconds keeps the input/output grids aligned. Render
  // overlapping context, then crop it, so the resampler sees both neighbours.
  const seconds=Math.max(1,Math.min(8,Math.floor(12*1024*1024/step/rate)));
  const stride=seconds*rate;
  const margin=rate===RATE?0:Math.round(rate*.02);
  for(let start=0;start<frames;start+=stride) {
    report(start/frames);
    const a=Math.max(0,start-margin), b=Math.min(frames,start+stride+margin);
    const data=new DataView(await file.slice(dataAt+a*step,dataAt+b*step).arrayBuffer());
    const total=b-a;
    const scratch=new AudioBuffer({length:total,numberOfChannels:count,sampleRate:Math.min(rate,96000)});
    const output=Array.from({length:count},(_,c)=>scratch.getChannelData(c));
    for(let c=0;c<channels;c++) {
      const x=output[split?c:0];
      const factor=split?1:1/channels;
      for(let i=0,j=c*width;i<total;i++,j+=step) {
        let v;
        if(type===3) v=bits===32?data.getFloat32(j,true):data.getFloat64(j,true);
        else if(bits===8) v=(data.getUint8(j)-128)/128;
        else if(bits===16) v=data.getInt16(j,true)/32768;
        else if(bits===24) v=(data.getInt8(j+2)*65536+data.getUint16(j,true))/8388608;
        else v=data.getInt32(j,true)/2147483648;
        x[i]+=v*factor;
      }
    }
    let cooked=scratch;
    if(rate!==RATE) {
      const context=new OfflineAudioContext(count,Math.ceil(total*RATE/rate),RATE);
      const node=context.createBufferSource();
      node.buffer=scratch;
      node.playbackRate.value=rate/scratch.sampleRate;
      node.connect(context.destination); node.start();
      cooked=await context.startRendering();
    }
    const pos=Math.round(start*RATE/rate), from=Math.round((start-a)*RATE/rate);
    const n=Math.min(size-pos,seconds*RATE);
    for(let c=0;c<count;c++) buffers[c].copyToChannel(cooked.getChannelData(c).subarray(from,from+n),0,pos);
  }
  return buffers;
}
async function readAudio(file,split,report) {
  if(!file.size) throw Error('That file is empty. Choose a recording with speech.');
  const fmt=await waveInfo(file);
  let buffers;
  if(fmt) buffers=await readPCM(file,fmt,split,report);
  else {
    if(file.size>MAX_FILE_BYTES) throw Error('This file is '+Math.round(file.size/1048576)+' MB. Open a recording under 256 MB, or a clip of 10 minutes or less.');
    const known=await probeDuration(file);
    if(Number.isFinite(known) && known>0) checkDuration(known);
    else if(file.size>MAX_UNKNOWN_BYTES) throw Error('This file is '+Math.round(file.size/1048576)+' MB and its length could not be read. Convert it to WAV, or trim it to a clip of 30 minutes or less.');
    const ctx=new OfflineAudioContext(1,1,RATE);
    let decoded;
    try { decoded=await ctx.decodeAudioData(await file.arrayBuffer()); }
    catch { throw Error('Could not decode '+file.name+'. Try a PCM WAV or MP3. Supported codecs depend on this browser.'); }
    checkDuration(decoded.duration);
    if(split && decoded.numberOfChannels!==2) throw Error('Choose a stereo recording or switch to Mixed audio.');
    if(decoded.numberOfChannels===1) buffers=[decoded];
    else if(split) buffers=[0,1].map(c=>monoBuffer(decoded.getChannelData(c)));
    else {
      const mono=allocate(decoded.length), x=mono.getChannelData(0);
      for(let c=0;c<decoded.numberOfChannels;c++) {
        const ch=decoded.getChannelData(c);
        for(let i=0;i<x.length;i++) x[i]+=ch[i]/decoded.numberOfChannels;
      }
      buffers=[mono];
    }
  }
  if(!buffers.some(nonSilent)) throw Error('This recording is silent. Check the input, or split a stereo file with opposing channels.');
  return buffers.map((dry,i)=>({dry,name:split?(i?'Right channel':'Left channel'):file.name,db:0,mute:false,delay:0}));
}
async function loadTracks(files,split,report) {
  if (files.length>4 || (split && files.length!==1)) throw Error('Select up to four microphone files, or one stereo file to split.');
  let total=0;
  for(const file of files) {
    const seconds=await fileDuration(file);
    if(Number.isFinite(seconds) && seconds>0) {
      checkDuration(seconds);
      total+=seconds;
    }
  }
  if(total>MAX_TOTAL_SECONDS) throw Error('These recordings add up to '+time(total)+'. Clean up '+time(MAX_TOTAL_SECONDS)+' or less at a time, then work in passes.');
  const tracks=[];
  for(let i=0;i<files.length;i++) {
    const show=part=>report((i+part)/files.length,'Opening track '+(i+1)+' of '+files.length);
    show(0);
    tracks.push(...await readAudio(files[i],split,show));
  }
  return tracks;
}
