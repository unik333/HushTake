// Runtime assets are loaded only on first use. Load the high-band generator only for narrow-band sources.
// Abort also tears down active ONNX inference, even in the middle of a block.
class HushRuntime {
  constructor() { this.busy = false; this.worker = null; this.extended = false; }
  close() {
    this.worker?.terminate();
    this.worker = null; this.extended = false;
    this.abort?.abort();
  }
  async process(input, notify) {
    if (this.busy) throw Error('Wait for the previous enhancement to stop.');

    this.busy = true;
    this.abort = new AbortController();
    const signal = this.abort.signal;
    const fail = () => new DOMException('Stopped','AbortError');
    async function load(key) {
      const [bytes, parts] = HushKit[key];
      const buffer = new Uint8Array(bytes);
      let pos = 0;
      for (let i = 0; i < parts; i++) {
        signal.throwIfAborted();
        const script = document.createElement('script');
        script.src = 'runtime/' + key + '.' + i + '.js';
        window.HushPart = text => {
          if (Uint8Array.fromBase64) {
            const part = Uint8Array.fromBase64(text);
            buffer.set(part, pos); pos += part.length;
          } else {
            const raw = atob(text);
            for (let j = 0; j < raw.length; j++) buffer[pos++] = raw.charCodeAt(j);
          }
        };
        try {
          await new Promise((resolve, reject) => {
            script.onload = resolve;
            script.onerror = () => reject(Error('Missing '+key+'. Extract the complete ZIP, then reopen index.html.'));
            document.head.append(script);
          });
        } finally {
          script.remove(); delete window.HushPart;
        }
        signal.throwIfAborted();
      }
      if (pos !== bytes) throw Error('Incomplete model file. Extract the ZIP again.');
      return buffer;
    }
    let partial = () => {};
    const dispatch = payload => new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const cancel = () => reject(fail());
      const clean = () => signal.removeEventListener('abort',cancel);
      signal.addEventListener('abort', cancel, {once:true});
      this.worker.onmessage = ({data}) => {
        if (data.fraction !== undefined) {
          partial(data.fraction,data.label);
          return;
        }
        clean();
        if (data.error) reject(Error(data.error));
        else resolve(data.output);
      };
      this.worker.onerror = e => { clean(); reject(Error(e.message || 'Model worker stopped. Try a shorter clip.')); };
      this.worker.postMessage(payload,Object.values(payload).filter(ArrayBuffer.isView).map(a => a.buffer));
    });
    try {
      if (!window.HushKit) {
        await new Promise(resolve => {
          const script = document.createElement('script');
          script.src = 'runtime/manifest.js';
          script.onload = script.onerror = () => { script.remove(); resolve(); };
          document.head.append(script);
        });
        signal.throwIfAborted();
        if (!window.HushKit) throw Error('The speech models are not built yet. Run "python tools/pack.py" once (needs internet), then reload. If you downloaded the ZIP, extract the whole folder first.');
      }
      if (!this.worker) {
        notify(.01,'Starting offline engine');
        const url = URL.createObjectURL(new Blob(['('+inferenceWorker.toString()+')()'], {type:'text/javascript'}));
        this.worker = new Worker(url);
        URL.revokeObjectURL(url);
        await dispatch({js:await load('ort'), loader:await load('loader'), wasm:await load('wasm')});
        await dispatch({model:await load('denoiser_core')});
      }
      // Copy small windows spread over the recording, never transfer the
      // whole source buffer or detach a playing AudioBuffer.
      const windows=Math.min(128,Math.floor(input.length/2048));
      const probe=new Float32Array(windows*2048);
      for(let i=0;i<windows;i++) {
        const at=Math.round(i*(input.length-2048)/Math.max(1,windows-1));
        probe.set(input.subarray(at,at+2048),i*2048);
      }
      notify(.025,'Checking the recording');
      const extendTop=await dispatch({probe});
      if(extendTop && !this.extended) {
        notify(.04,'Preparing detail restoration');
        await dispatch({model:await load('backbone')});
        await dispatch({model:await load('spec_head')});
        this.extended=true;
      }
      // One shared output AudioBuffer. Do not put a whole 5-minute recording
      // through structured clone, WASM memory or another full-sized JS result.
      const result = new AudioBuffer({length:input.length,numberOfChannels:1,sampleRate:48000});
      const y = result.getChannelData(0);
      const block=12*48000;
      const context = 6400, blend = 3840;
      const started = performance.now();
      for (let p=0; p<input.length; p+=block) {
        signal.throwIfAborted();
        const length=Math.min(block+blend,input.length-p);
        const a=Math.max(0,p-3*context-120);
        const b=Math.min(input.length,p+length+3*context+1200);
        const seconds = n=>Math.floor(n/48000/60)+':'+String(Math.floor((n/48000)%60)).padStart(2,'0');
        partial=(amount,label)=>{
          const fraction=Math.min(1,(p+Math.min(block,input.length-p)*amount)/input.length);
          let eta='';
          if (p>0) {
            const left=(performance.now()-started)/1000*(input.length-p)/p;
            eta=' · About '+(left<60?Math.ceil(left)+' s':Math.ceil(left/60)+' min')+' left';
          }
          notify(.07+.91*fraction, label+' · '+(1+p/block)+'/'+Math.ceil(input.length/block),
             seconds(p)+' of '+seconds(input.length)+' processed'+eta);
        };
        partial(0,'Cleaning speech');
        const out=await dispatch({extendTop,input:input.slice(a,b),skip:(p-a)/3,length,context});
        if(out.length!==length) throw Error('Incomplete output. No partial file was saved.');
        const overlap=p===0?0:Math.min(blend,length);
        for(let i=0;i<overlap;i++) {
          const f=.5-.5*Math.cos(Math.PI*i/blend);
          y[p+i]+=f*(out[i]-y[p+i]);
        }
        y.set(out.subarray(overlap),p+overlap);
      }
      notify(.99,'Finishing levels');
      finish(y);
      return result;
    } catch (error) {
      this.close();
      throw error;
    } finally { this.busy = false; }
  }
}

