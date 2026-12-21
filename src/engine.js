/* HushTake | MIT. All audio maths and model execution run in a disposable worker.
   Deliberately self-contained so the same build runs on file:// and a static host. */
function inferenceWorker() {
  "use strict";
  const PI = Math.PI, TAU = PI * 2, F = Float32Array;
  const ramp = x => .5 - .5 * Math.cos(PI * Math.max(0, Math.min(1, x)));
  function progress(fraction, label) { postMessage({fraction, label}); }

  // Radix-2 complex FFT. All forward spectra use the unnormalised DFT convention.
  function fft(re, im, inverse = false) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      while (j & bit) { j ^= bit; bit >>= 1; }
      j |= bit;
      if (j > i) {
        const r = re[i], s = im[i];
        re[i] = re[j]; im[i] = im[j]; re[j] = r; im[j] = s;
      }
    }
    for (let w = 2; w <= n; w *= 2) {
      const theta = (inverse ? TAU : -TAU) / w;
      const c = Math.cos(theta), s = Math.sin(theta);
      for (let base = 0; base < n; base += w) {
        let wr = 1, wi = 0;
        for (let a = base; a < base + w / 2; a++) {
          const b = a + w / 2, x = re[b] * wr - im[b] * wi, y = re[b] * wi + im[b] * wr;
          re[b] = re[a] - x; im[b] = im[a] - y;
          re[a] += x; im[a] += y;
          const next = c * wr - s * wi;
          wi = c * wi + s * wr; wr = next;
        }
      }
    }
    if (inverse) for (let i = 0; i < n; i++) re[i] /= n;
  }
  function reflect(x, i) {
    if (i >= 0 && i < x.length) return x[i];
    const period = 2 * x.length - 2;
    i = Math.abs(i) % period;
    return x[i < x.length ? i : period - i];
  }
  // Blackman-windowed sinc, linear phase with the filter delay removed.
  function convert3(x, up) {
    const y = new F(up ? x.length * 3 : Math.ceil(x.length / 3));
    const kernel = new Float64Array(121);
    let sum = 0;
    for (let i = -60; i <= 60; i++) {
      const a = PI * i / 60;
      const k = (i ? Math.sin(PI * .304 * i) / (PI * i) : .304)
        * (.42 + .5 * Math.cos(a) + .08 * Math.cos(2 * a));
      kernel[i + 60] = k; sum += k;
    }
    if (up) {
      for (let i = 0; i < y.length; i++) {
        let v = 0;
        for (let j = i % 3; j <= 120; j += 3) v += kernel[j] * reflect(x, (i + 60 - j) / 3);
        y[i] = 3 * v / sum;
      }
    } else {
      for (let i = 0; i < y.length; i++) {
        let v = 0;
        for (let j = 0; j <= 120; j++) v += kernel[j] * reflect(x, i * 3 + j - 60);
        y[i] = v / sum;
      }
    }
    return y;
  }
  function newFrame(size) {
    const re = new F(size), im = new F(size);
    const win = F.from({length:size}, (_, i) => .5 - .5 * Math.cos(TAU * i / size));
    function read(x, start) {
      for (let i = 0; i < size; i++) re[i] = reflect(x, start + i) * win[i];
      im.fill(0); fft(re, im);
    }
    function add(y, weights, start, weight = 1) {
      im[0] = im[size / 2] = 0;
      for (let i = 1; i < size / 2; i++) { re[size - i] = re[i]; im[size - i] = -im[i]; }
      fft(re, im, true);
      for (let i = Math.max(0, -start); i < Math.min(size, y.length - start); i++) {
        y[start+i] += weight * win[i] * re[i];
        weights[start+i] += weight * win[i] * win[i];
      }
    }
    return {re, im, read, add};
  }
  function normalizeOLA(y, weights) {
    for (let i = 0; i < y.length; i++) y[i] /= Math.max(weights[i], 1e-7);
    return y;
  }

  // Slaney mel features used only for narrow-band recordings.
  function triangles(bins, edge, location, normalize) {
    const filters = [];
    for (let m = 0; m < 80; m++) {
      const a = edge(m), b = edge(m+1), c = edge(m+2), tap = [];
      for (let f = 0; f < bins; f++) {
        const z = location(f);
        const t = Math.min((z-a)/(b-a), (c-z)/(c-b));
        if (t > 0) tap.push([f, t * (normalize ? 2/(c-a) : 1)]);
      }
      filters.push(tap);
    }
    return (spectrum, dst, offset, stride, floor) => {
      for (let m = 0; m < 80; m++) {
        let energy = 0;
        for (const [k, w] of filters[m]) energy += spectrum[k] * w;
        dst[offset + m * stride] = Math.log(Math.max(energy, floor));
      }
    };
  }
  const tensor = (data, dims) => new ort.Tensor("float32", data, dims);
  // UL-UNAS has a fixed one-second context. Overlap masks at the frame level.
  // A second, speaker-independent estimate protects quieter voices. Sample a
  // lower percentile of power at each bin over this block, then smooth it in
  // frequency. A voice the neural mask misses can still clear this floor.
  function roomProfile(x) {
    const frame = newFrame(512);
    const frames = Math.floor(x.length / 512);
    const tracks = Array.from({length:257},()=>new F(frames));
    for (let t = 0; t < frames; t++) {
      frame.read(x,t*512);
      for (let k = 0; k < 257; k++) tracks[k][t] = frame.re[k]**2 + frame.im[k]**2;
    }
    const bins = tracks.map(a=>a.sort()[Math.floor(frames*.18)] * 5.04);
    return F.from(bins,(v,i)=>1e-10 + Math.max(v, (bins[i-1]||0)*.22+(bins[i+1]||0)*.22));
  }
  function protectVoices(spec,clean,noise) {
    const offset = 63*257;
    const floor = new F(offset);
    for(let t=0;t<63;t++) for(let k=0;k<257;k++) {
      const i=t*257+k;
      const power=spec[i]**2+spec[i+offset]**2;
      const excess = Math.max(0, 1-3.2*noise[k]/(power+1e-12));
      // Require some neural support before rescuing a loud bin. Without
      // this bound, sudden traffic and key clicks can be mistaken for speech.
      const evidence=Math.sqrt((clean[i]**2+clean[i+offset]**2)/(power+1e-12));
      floor[i]=Math.min(.052+.83*excess**1.5,.012+2.15*evidence);
    }
    // A smooth lower bound on gain, not a second waveform with a different phase.
    for(let t=0;t<63;t++) for(let k=0;k<257;k++) {
      const i=t*257+k;
      const min=Math.min(.018+1.5*floor[i],.56*floor[i]+.13*(floor[i-(t?257:0)]+floor[i+(t<62?257:0)])
                 +.09*(floor[i-(k?1:0)]+floor[i+(k<256?1:0)]));
      // Where both estimates agree that speech dominates, lean back toward
      // the recorded partial. Avoid imposing small phase and amplitude changes.
      const keep=.83*ramp((floor[i]-.66)/.21);
      clean[i]+=keep*(spec[i]-clean[i]);
      clean[i+offset]+=keep*(spec[i+offset]-clean[i+offset]);
      if (clean[i]**2+clean[i+offset]**2 < min*min*(spec[i]**2+spec[i+offset]**2)) {
        clean[i]=spec[i]*min; clean[i+offset]=spec[i+offset]*min;
      }
    }
  }
  async function denoise(x, net) {
    const noise = roomProfile(x);
    const frame = newFrame(512), y = new F(x.length), norm = new F(x.length);
    const spec = new F(2 * 63 * 257);
    for (let base = -12; base * 256 < x.length + 256; base += 47) {
      for (let t = 0; t < 63; t++) {
        frame.read(x, (base + t) * 256 - 256);
        spec.set(frame.re.subarray(0, 257), t * 257);
        spec.set(frame.im.subarray(0, 257), (t + 63) * 257);
      }
      if ((base+12)%188===0) progress(.05+.53*Math.max(0,base*256/x.length),'Reducing noise');
      const out = await net.run({spec_ri:tensor(spec, [1,2,63,257])});
      const clean = out[net.outputNames[0]].data;
      protectVoices(spec,clean,noise);
      for (let t = 0; t < 63; t++) {
        const start = (base + t) * 256 - 256;
        if (start + 512 <= 0 || start >= y.length) continue;
        frame.re.set(clean.subarray(t * 257, (t+1) * 257));
        frame.im.set(clean.subarray((t+63) * 257, (t+64) * 257));
        frame.add(y, norm, start, ramp(Math.min(t, 62-t) / 16));
      }
    }
    return normalizeOLA(y, norm);
  }
  const logstep = Math.log(6.4) / 27;
  const topMel = 15 + Math.log(8) / logstep;
  const vocosBank = triangles(1025, i => {
    const m = i * topMel / 81;
    return m < 15 ? m * 200 / 3 : 1000 * Math.exp(logstep * (m - 15));
  }, i => i * 44100 / 2048, true); // feature calibration in the v2 checkpoint
  async function extend(clean, sessions) {
    const [,body,head]=sessions;
    const frames = Math.ceil(clean.length / 512), mel = new F(80 * frames);
    const frame = newFrame(2048);
    for (let t = 0; t < frames; t++) {
      frame.read(clean, t * 512 - 768);
      for (let k = 0; k < 1025; k++) frame.re[k] = Math.hypot(frame.re[k], frame.im[k]);
      vocosBank(frame.re, mel, t, frames, 1e-5);
    }
    progress(.65, "Restoring detail");
    const {hidden} = await body.run({mel:tensor(mel, [1,80,frames])});
    const {real, imag} = await head.run({hidden});
    return {real:real.data,imag:imag.data,frames};
  }

  // Compare the energy in recorded treble with the central speech band.
  // Make the decision once per track, so the crossover cannot switch at a join.
  function needsExtension(x) {
    const frame=newFrame(2048);
    const count=x.length/2048;
    let voice=0,air=0;
    for(let j=0;j<count;j++) {
      const pos=j*2048;
      frame.read(x,pos);
      for(let i=5;i<290;i++) voice+=frame.re[i]**2+frame.im[i]**2;
      for(let i=350;i<640;i++) air+=frame.re[i]**2+frame.im[i]**2;
    }
    return voice>1e-7 && air<voice*.00036;
  }
  // Measure the denoised voice and residual sound in the same spectral pass.
  // Preserve the timing and phase of each recorded partial in the speech band.
  function polish(clean,source,bwe) {
    const n=2048, bins=1025, hop=512, count=Math.ceil(clean.length/hop);
    const re=new F(count*bins), im=new F(re.length);
    const full=newFrame(n), low=newFrame(n), power=new F(re.length);
    const energy=new F(count), high=new F(count), top=new F(count);
    const rows=Math.ceil(count/8);
    const averages=Array.from({length:bins},()=>new F(rows));
    const cross=F.from({length:bins},(_,k)=>ramp((k*48000/n-6250)/1000));
    const hp=F.from({length:bins},(_,k)=>1/Math.sqrt(1+(55/Math.max(1,k*48000/n))**6));
    for(let t=0;t<count;t++) {
      const start=t*hop-768, row=t>>3;
      low.read(clean,start);
      if(!bwe) full.read(source,start);
      const div=1/Math.min(8,count-8*row);
      let body=0, hiss=0;
      for(let k=0,j=t*bins;k<bins;k++,j++) {
        const a=low.re[k],b=low.im[k],w=cross[k];
        if(k>3 && k<263) body+=a*a+b*b;
        if(k>=145 && k<265) hiss+=a*a+b*b;
        if(w===0) { re[j]=a; im[j]=b; }
        else {
          const ix=k*count+t;
          const xr=bwe ? .78*bwe.real[ix] : full.re[k];
          const xi=bwe ? .78*bwe.imag[ix] : full.im[k];
          re[j]=a+w*(xr-a); im[j]=b+w*(xi-b);
        }
        power[j]=re[j]**2+im[j]**2;
        if(k>=310) top[t]+=power[j];
        averages[k][row]+=power[j]*div;
      }
      energy[t]=body; high[t]=hiss;
    }
    const ordered=energy.slice().sort();
    const ref=ordered[Math.floor(.92*count)] || ordered[count-1] || 1;
    const floor=new F(bins);
    for(let k=0;k<bins;k++) {
      const order=averages[k].sort();
      const p=order[Math.floor(.17*rows)],q=order[Math.floor(.83*rows)];
      const stationary=Math.min(1,p/Math.max(1e-14,q)*3.5);
      // For sustained speech do not learn a vowel as the noise floor.
      floor[k]=Math.min(p*(1+.75*stationary),q*.50)+1e-16;
    }
    const out=new F(clean.length),weights=new F(clean.length);
    const prev=new F(bins),raw=new F(bins);
    let open=0, treble=0;
    for(let t=0;t<count;t++) {
      const local=energy.slice(Math.max(0,t-14),Math.min(count,t+11)).sort();
      const sustained=Math.sqrt(local[Math.floor(.69*local.length)]/ref);
      // Retain quiet bursts next to speech. Attenuate residual room sound in pauses.
      const target=.11+.89*ramp((sustained-.023)/.112);
      open+= (target-open)*(t===0?1:target>open ? .60 : .18);
      const h=ramp(Math.sqrt(high[t]/ref)/.028);
      treble+=(h-treble)*(h>treble ? .84 : .34);
      // Upper band is keyed by the nearby denoised consonants. Bounded
      // generated detail can never replace the body of a voice.
      // Limit sharp upper-band bursts with little corresponding speech detail.
      const cap=Math.sqrt((3.1*high[t]+.000012*ref)/(top[t]+1e-12));
      const upper=bwe ? .34+.66*treble : (.035+.965*treble)*Math.min(1,cap);
      for(let k=0,j=t*bins;k<bins;k++,j++) {
        const smooth=.46*power[j]+.27*(power[t?j-bins:j]+power[t+1<count?j+bins:j]);
        const limit=cross[k], noise=floor[k];
        let g;
        if(limit>0 && !bwe) {
          // Wideband hiss has substantial energy above speech. Estimate its
          // power over a few adjacent bins without erasing voiced consonants.
          const left=k>1?k-2:k, right=k<bins-2?k+2:k;
          const p=.44*smooth+.14*(power[t*bins+left]+power[t*bins+right]+power[j-1]+power[k+1<bins?j+1:j]);
          g=.025+.975*Math.max(0,1-3.7*noise/(p+1e-15));
        } else {
          g=.22+.78*Math.max(0,1-1.38*noise/(smooth+1e-15));
        }
        raw[k]=g*(1-limit*(1-upper));
      }
      for(let k=0,j=t*bins;k<bins;k++,j++) {
        const g=.56*raw[k]+.22*(raw[k?k-1:k]+raw[k+1<bins?k+1:k]);
        prev[k]+= (g-prev[k])*(t===0?1:g>prev[k] ? .87 : .42);
        const gain=hp[k]*open*prev[k];
        low.re[k]=re[j]*gain; low.im[k]=im[j]*gain;
      }
      low.add(out,weights,t*hop-768);
    }
    return normalizeOLA(out,weights);
  }

  async function runPart({input,skip,length,context,extendTop}, sessions) {
    const low = convert3(input,false);
    const piece = new F(Math.ceil(length/960)*320 + 2*context);
    let peak=0;
    for(let i=0;i<piece.length;i++) {
      piece[i]=reflect(low,skip+i-context);
      peak=Math.max(peak,Math.abs(piece[i]));
    }
    if(peak<1e-6) return new F(length);
    const voice=convert3(await denoise(piece,sessions[0]),true);
    let bwe=null, native=null;
    if(extendTop) bwe=await extend(voice,sessions);
    else {
      native=new F(voice.length);
      const start=(skip-context)*3;
      for(let j=0;j<native.length;j++) native[j]=reflect(input,j+start);
    }
    progress(.84,'Finishing speech');
    const y=polish(voice,native,bwe);
    return y.slice(3*context,3*context+length);
  }
  const sessions = [];
  self.onmessage = async ({data}) => {
    try {
      if (data.probe) {
        postMessage({output:needsExtension(data.probe)});
      } else if (data.js) {
        const url = URL.createObjectURL(new Blob([data.js], {type:'text/javascript'}));
        importScripts(url); URL.revokeObjectURL(url);
        ort.env.wasm.numThreads = 1;
        const wasm = URL.createObjectURL(new Blob([data.wasm], {type:'application/wasm'}));
        ort.env.wasm.wasmPaths = {wasm, mjs:URL.createObjectURL(new Blob([data.loader],{type:'text/javascript'}))};
        ort.env.logLevel = 'error';
        postMessage({ready:true});
      } else if (data.model) {
        const net = await ort.InferenceSession.create(data.model, {
          executionProviders:['wasm'], graphOptimizationLevel:'all',
          enableCpuMemArena:false, enableMemPattern:false
        });
        sessions.push(net);
        postMessage({ready:true});
      } else {
        const output = await runPart(data, sessions);
        postMessage({output},[output.buffer]);
      }
    } catch (e) { console.error(e.stack); postMessage({error:e.message || String(e)}); }
  };
}


// Smooth gain over local turns. A low-energy pause cannot set a new gain target.
// No speaker identity, transcript or turn boundaries are inferred.
function balanceTurns(y,powers,level) {
  const sorted = [...powers].sort((a,b)=>a-b);
  const quiet = Math.sqrt(sorted[Math.floor(.13*sorted.length)]);
  const gate = Math.min(level*.39, Math.max(level*.05, quiet*2.2));
  const gains = new Float32Array(powers.length);
  // Measure sustained levels over one second. Avoid leveling individual syllables.
  for(let t=0;t<powers.length;t++) {
    const local = powers.slice(Math.max(0,t-10),t+11).sort((a,b)=>a-b);
    gains[t] = Math.sqrt(local[Math.floor(local.length*.8)]);
  }
  const turns=gains.filter(v=>v>=gate).sort();
  const p20=turns[Math.floor(.20*turns.length)], p85=turns[Math.floor(.85*turns.length)];
  // Let an even performance breathe. Use firmer leveling only when loudness
  // varies substantially between sustained passages on the same microphone.
  const spread=turns.length>20 ? p85/Math.max(1e-8,p20) : 1;
  const amount=Math.max(0,Math.min(1,(spread-1.9)/1.15));
  let prev=1;
  for(let t=0;t<gains.length;t++) {
    const strength=gains[t];
    const desired = strength<gate ? 1 :
      Math.min(3.8,Math.max(.50,(level*1.24/strength)**(.67+.13*amount)));
    const follow=.21+.79*Math.min(1,Math.abs(Math.log(desired))/.5);
    const target=1+(desired-1)*(follow+amount*(1-follow));
    prev += (target-prev)*(target<prev ? .54 : .26);
    gains[t]=prev;
  }
  let g=1;
  for(let t=gains.length-1;t>=0;t--) {
    g += (gains[t]-g)*(gains[t] < g ? .5 : .33);
    gains[t]=g;
  }
  for(let t=0;t<gains.length;t++) {
    const g0 = gains[Math.max(0,t-1)], step=(gains[t]-g0)/2400;
    for(let j=t*2400, i=0;i<2400 && j<y.length;i++,j++) y[j]*=g0+i*step;
  }
}
// Control peaks and level speech with gated frame RMS.
function finish(y) {
  const block = 2400;
  let maxPower=0;
  const powers = [];
  for (let start = 0; start < y.length; start += block) {
    let sum = 0;
    for (let i = start; i < Math.min(start + block, y.length); i++) {
      const v = y[i];
      if (!Number.isFinite(v)) throw Error('The model returned invalid audio.');
      sum += v*v;
    }
    powers.push(sum / block);
    maxPower = Math.max(maxPower, sum / block);
  }
  if (maxPower < 1e-10) throw Error('No speech came through. Check that the recording contains a clear voice.');
  const active = powers.filter(p => p > maxPower * .0032);
  const level = Math.sqrt(active.reduce((a,b) => a+b, 0) / active.length);
  const gain = Math.min(12, .135 / level);
  balanceTurns(y,powers,level);
  let env = 0;
  for (let i = 0; i < y.length; i++) {
    const v = y[i] * gain;
    env += (Math.abs(v) - env) * (Math.abs(v) > env ? .005 : .00018);
    const c = v / (Math.max(1, env / .30) ** .48);
    const a = Math.abs(c);
    y[i] = a < .68 ? c : Math.sign(c) * (.68 + .21 * Math.tanh((a-.68)/.21));
  }
  return y;
}
