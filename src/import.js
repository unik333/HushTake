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
// A file that carries no length of its own has to be decoded whole before its
// length can be checked, so it is charged at the lowest bitrate a speech codec
// runs at: 750 bytes a second, which is 1.35 MB for the 30 minutes allowed.
const MIN_BYTES_PER_SECOND = 750;
const MAX_UNKNOWN_BYTES = MIN_BYTES_PER_SECOND*MAX_TOTAL_SECONDS;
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
// Chrome records WebM with no duration in it, and a compressed file is decoded
// whole before its length can be checked, so the length has to come out of the
// container itself: the block timecodes in Matroska, the last granule in Ogg.
// Reads run in windows, so a long file is never held in memory.
function cursor(file) {
  let at=0, base=0, buf=new Uint8Array(0);
  const load=async n=>{
    base=at;
    buf=new Uint8Array(await file.slice(base,Math.min(file.size,base+Math.min(Math.max(n,65536),1<<20))).arrayBuffer());
    return at+n<=base+buf.byteLength;
  };
  return {
    get at() { return at; },
    async peek(n) {
      if(at<base || at+n>base+buf.byteLength) { if(!await load(n)) return null; }
      return buf.subarray(at-base,at-base+n);
    },
    take(n) { at+=n; },
    jump(to) { at=to; }
  };
}
function vint(bytes,at,keep) {
  const first=bytes[at];
  if(first===undefined) return null;
  let length=1, mask=0x80;
  while(length<8 && !(first&mask)) { mask>>=1; length++; }
  if(at+length>bytes.length) return null;
  let value=keep?first:first&(mask-1);
  for(let i=1;i<length;i++) value=value*256+bytes[at+i];
  return {value,length,unknown:!keep && value===Math.pow(2,7*length)-1};
}
function uint(bytes) {
  let value=0;
  for(const b of bytes) value=value*256+b;
  return value;
}
async function matroskaSeconds(file) {
  const c=cursor(file);
  let scale=1e6, cluster=0, ticks=0, seen=0;
  async function walk(stop,depth) {
    while(c.at<stop && depth<8 && seen++<400000 && ticks*scale/1e9<=MAX_TOTAL_SECONDS+1) {
      const head=await c.peek(12);
      if(!head) return;
      const id=vint(head,0,true), size=vint(head,id.length,false);
      if(!id || !size) return;
      const next=size.unknown?stop:c.at+id.length+size.length+size.value;
      c.take(id.length+size.length);
      const body=async()=>uint(await c.peek(size.value)||[]);
      if(id.value===0x18538067 || id.value===0x1549a966 || id.value===0x1f43b675 || id.value===0xa0) {
        await walk(next,depth+1);
      } else if(id.value===0x2ad7b1) {
        scale=(await body())||scale;
      } else if(id.value===0xe7) {
        cluster=await body();
      } else if(id.value===0xa3 || id.value===0xa1) {
        const block=await c.peek(Math.min(size.value,12));
        const track=block && vint(block,0,false);
        if(track && track.length+2<=block.length) {
          ticks=Math.max(ticks,cluster+((block[track.length]<<8|block[track.length+1])<<16>>16));
        }
      }
      c.jump(next);
    }
  }
  await walk(file.size,0);
  return ticks*scale/1e9;
}
async function oggSeconds(file) {
  const head=new Uint8Array(await file.slice(0,4096).arrayBuffer());
  const opus=indexOf(head,'OpusHead'), vorbis=indexOf(head,'\x01vorbis');
  const rate=opus>=0?48000:vorbis>=0?new DataView(head.buffer,head.byteOffset).getUint32(vorbis+12,true):0;
  if(!rate) return 0;
  const tail=new Uint8Array(await file.slice(Math.max(0,file.size-65536)).arrayBuffer());
  const view=new DataView(tail.buffer,tail.byteOffset);
  let granule=0;
  for(let i=0;i+27<=tail.length;i++) {
    if(tail[i]!==0x4f || tail[i+1]!==0x67 || tail[i+2]!==0x67 || tail[i+3]!==0x53) continue;
    const value=Number(view.getBigUint64(i+6,true));
    if(value<1e15) granule=Math.max(granule,value);
  }
  return granule/rate;
}
function indexOf(bytes,text) {
  const pat=Array.from(text,c=>c.charCodeAt(0));
  outer: for(let i=0;i+pat.length<=bytes.length;i++) {
    for(let j=0;j<pat.length;j++) if(bytes[i+j]!==pat[j]) continue outer;
    return i;
  }
  return -1;
}
async function containerSeconds(file) {
  const tag=await magic(file);
  if(tag[0]===0x1a && tag[1]===0x45 && tag[2]===0xdf && tag[3]===0xa3) return matroskaSeconds(file);
  if(tag[0]===0x4f && tag[1]===0x67 && tag[2]===0x67 && tag[3]===0x53) return oggSeconds(file);
  return 0;
}
async function magic(file) {
  return new Uint8Array(await file.slice(0,4).arrayBuffer());
}
// Decoding a compressed file expands every channel it carries, so the channel
// count has to be known before the bytes are buffered: a 30-minute 7.1 file
// stays inside the length limit and still needs gigabytes of float audio. Read
// it from the container, and report 0 when the file does not say.
async function matroskaChannels(file) {
  const c=cursor(file), stop=Math.min(file.size,1<<20);
  let channels=0, seen=0;
  async function walk(end,depth) {
    while(c.at<end && depth<8 && seen++<20000 && !channels) {
      const head=await c.peek(12);
      if(!head) return;
      const id=vint(head,0,true), size=vint(head,id.length,false);
      if(!id || !size) return;
      const next=size.unknown?end:c.at+id.length+size.length+size.value;
      c.take(id.length+size.length);
      if(id.value===0x18538067 || id.value===0x1654ae6b || id.value===0xae || id.value===0xe1) {
        await walk(next,depth+1);
      } else if(id.value===0x9f) {
        channels=uint(await c.peek(size.value)||[]);
      }
      c.jump(next);
    }
  }
  await walk(stop,0);
  return channels;
}
async function oggChannels(file) {
  const head=new Uint8Array(await file.slice(0,4096).arrayBuffer());
  const opus=indexOf(head,'OpusHead'), vorbis=indexOf(head,'\x01vorbis');
  return opus>=0?head[opus+9]||0:vorbis>=0?head[vorbis+11]||0:0;
}
async function mp4Channels(file) {
  const head=new Uint8Array(await file.slice(0,Math.min(file.size,262144)).arrayBuffer());
  const at=indexOf(head,'stsd');
  if(at<0 || at+38>head.length) return 0;
  return new DataView(head.buffer,head.byteOffset).getUint16(at+36,false);
}
async function mp3Channels(file) {
  const head=new Uint8Array(await file.slice(0,8192).arrayBuffer());
  for(let i=0;i+4<=head.length;i++) {
    if(head[i]!==0xff || (head[i+1]&0xe0)!==0xe0) continue;
    if(((head[i+1]>>3)&3)===1 || ((head[i+1]>>1)&3)!==1) continue;
    return ((head[i+3]>>6)&3)===3?1:2;
  }
  return 0;
}
async function containerChannels(file) {
  const tag=new Uint8Array(await file.slice(0,12).arrayBuffer());
  if(tag[0]===0x1a && tag[1]===0x45 && tag[2]===0xdf && tag[3]===0xa3) return matroskaChannels(file);
  if(tag[0]===0x4f && tag[1]===0x67 && tag[2]===0x67 && tag[3]===0x53) return oggChannels(file);
  if(tag[4]===0x66 && tag[5]===0x74 && tag[6]===0x79 && tag[7]===0x70) return mp4Channels(file);
  // MPEG audio carries at most two channels, so an unreadable header here can
  // only ever report 1 or 2 and never refuses a file on its own.
  return mp3Channels(file);
}
async function fileDuration(file) {
  const info=await waveInfo(file);
  if(info) return info.frames/info.rate;
  const known=await probeDuration(file);
  if(Number.isFinite(known) && known>0) return known;
  const read=await containerSeconds(file);
  if(read>0) return read;
  if(file.size>MAX_UNKNOWN_BYTES) throw Error('This file is '+Math.round(file.size/1048576)+' MB and its length could not be read. Convert it to WAV, or trim it to a clip of 30 minutes or less.');
  return file.size/MIN_BYTES_PER_SECOND;
}
function checkDuration(seconds) {
  const LIMIT = 30*60;
  if (!Number.isFinite(seconds) || seconds < .35) throw Error('The clip is too short. Record at least a few words.');
  if (seconds > LIMIT+.001) throw Error('This track is '+time(seconds)+' long. The limit is 30 minutes per recording.');
}
// A length that came from the worst case is only an upper bound, so it can
// refuse a file for being too long but never for being too short; that message
// belongs to a length the file really has, checked once it is decoded.
function checkLimit(seconds) {
  if (seconds > MAX_TOTAL_SECONDS) checkDuration(seconds);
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
async function readAudio(file,split,report,seconds) {
  if(!file.size) throw Error('That file is empty. Choose a recording with speech.');
  const fmt=await waveInfo(file);
  let buffers;
  if(fmt) buffers=await readPCM(file,fmt,split,report);
  else {
    if(file.size>MAX_FILE_BYTES) throw Error('This file is '+Math.round(file.size/1048576)+' MB. Open a recording under 256 MB, or a clip of 30 minutes or less.');
    // The length was settled before this point; both checks sit here so the
    // decode below cannot run on a file that is longer or wider than allowed.
    checkLimit(seconds);
    const channels=await containerChannels(file);
    if(channels>2) throw Error('This recording has '+channels+' channels. Open a mono or stereo recording, or split a stereo file into channels.');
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
  const lengths=[];
  for(const file of files) {
    // Every file is charged against the total, including one whose length came
    // from the worst case above rather than from the file itself.
    const seconds=await fileDuration(file);
    checkLimit(seconds);
    lengths.push(seconds);
    total+=seconds;
  }
  if(total>MAX_TOTAL_SECONDS) throw Error('These recordings add up to '+time(total)+'. Clean up '+time(MAX_TOTAL_SECONDS)+' or less at a time, then work in passes.');
  const tracks=[];
  for(let i=0;i<files.length;i++) {
    const show=part=>report((i+part)/files.length,'Opening track '+(i+1)+' of '+files.length);
    show(0);
    tracks.push(...await readAudio(files[i],split,show,lengths[i]));
  }
  return tracks;
}
