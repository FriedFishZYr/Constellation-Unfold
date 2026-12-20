// Read only the star canvas in the next animation frame. The draw must be
// synchronous in the callback, before WebGL's back buffer may be discarded.
// Nothing is attached to the DOM, recorded, saved, or sent off the device.
export async function grabSky(canvas, signal) {
  signal?.throwIfAborted();
  if (!canvas?.width || !canvas.height) throw Error('No star canvas');
  return new Promise((resolve,reject)=>{
    let id, timer;
    function cleanup() {
      cancelAnimationFrame(id);
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
    function abort() {
      cleanup();
      reject(signal?.reason ?? new Error('Sky capture timed out'));
    }
    signal?.addEventListener('abort', abort, {once:true});
    timer = setTimeout(abort, 2500);
    id = requestAnimationFrame(()=>{
      cleanup();
      try {
        const {width, height}=canvas;
        const ctx = new OffscreenCanvas(width,height).getContext('2d', {willReadFrequently:true});
        ctx.drawImage(canvas,0,0);
        resolve(ctx.getImageData(0,0,width,height));
      } catch(err) { reject(err); }
    });
  });
}
