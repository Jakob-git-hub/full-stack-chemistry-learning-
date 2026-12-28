// Contact sheets from a reference video playing in a web page, without downloading it.
// Run it in the page (a browser tool's JavaScript runner, or the console) on the page with the video, then:
//
//   await __sheet([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5])        // those moments, 4 across, labelled with the time
//   await __sheet(__every(0, 8, 0.25), 8)                  // every 0.25 s from 0 to 8 s, 8 across
//
// The sheet covers the window; take a screenshot of it, read it, click it to close. Step through a fast passage at
// 0.1 s to read a transition frame by frame. Times are the video's own (its currentTime), so they line up with a
// song or a storyboard once you know where the film starts.
(() => {
  const vids = [...document.querySelectorAll('video')].filter((v) => v.readyState >= 1);
  const v = vids.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
  if (!v) return 'no playable <video> on this page yet; start it playing once, then run this again';
  window.__v = v;
  window.__every = (from, to, step) => {
    const out = [];
    for (let t = from; t <= to + 1e-9; t += step) out.push(Math.round(t * 1000) / 1000);
    return out;
  };
  window.__seek = (t) =>
    new Promise((res) => {
      const done = () => {
        v.removeEventListener('seeked', done);
        requestAnimationFrame(() => requestAnimationFrame(res));
      };
      v.addEventListener('seeked', done);
      v.currentTime = Math.min(Math.max(0, t), v.duration - 0.01);
    });
  window.__sheet = async (times, cols = 4, W = 3024, H = 1576) => {
    v.pause();
    const rows = Math.ceil(times.length / cols);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#111';
    g.fillRect(0, 0, W, H);
    const cw = W / cols;
    const ch = H / rows;
    const ar = v.videoWidth / v.videoHeight;
    for (let i = 0; i < times.length; i++) {
      await window.__seek(times[i]);
      const x = (i % cols) * cw;
      const y = Math.floor(i / cols) * ch;
      let w = cw - 10;
      let h = w / ar;
      if (h > ch - 10) {
        h = ch - 10;
        w = h * ar;
      }
      g.drawImage(v, x + (cw - w) / 2, y + (ch - h) / 2, w, h);
      g.fillStyle = 'rgba(0,0,0,.65)';
      g.fillRect(x + 8, y + 8, 120, 34);
      g.fillStyle = '#fff';
      g.font = '24px ui-monospace, Menlo, monospace';
      g.fillText(`${times[i].toFixed(2)}s`, x + 16, y + 33);
    }
    // show the canvas itself (reading pixels back would fail on a cross-origin video; showing it never does)
    document.getElementById('__sheet')?.remove();
    Object.assign(c.style, {position: 'fixed', inset: '0', width: '100vw', height: '100vh', objectFit: 'contain', zIndex: '2147483647', background: '#000'});
    c.id = '__sheet';
    c.onclick = () => c.remove();
    document.body.appendChild(c);
    return `${times.length} frames of ${v.duration.toFixed(2)} s, ${v.videoWidth}x${v.videoHeight}`;
  };
  return `video ${v.videoWidth}x${v.videoHeight}, ${v.duration.toFixed(2)} s: call __sheet(times, cols)`;
})();
