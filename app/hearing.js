// Better hearing for Listen for an order (app/fastscreen.js), when the store has it switched on. The iPad's and phone's
// own listening gets book titles and names wrong and can go silent (WebKit bug 321436); this sends each stretch of
// talk to the edge function "hear", which has it written down by a stronger speech-to-text service.
//   cutter()  finds where the talk pauses, so only talk is sent and the words come back a line per pause
//   wav()     that stretch as a small sound file
//   terms()   series names from our own shelves, so "after god" is not heard as "after Todd". Never a customer's name.
//   listen()  the microphone; same two callbacks as the built-in listening
// No sound is saved here: a stretch lives in memory until its words are back, then it is gone.
(function () {
  'use strict';
  const RATE = 16000,
    LONGEST = 20, // seconds in one piece: a cut mid-talk beats waiting for a pause that never comes
    PAUSE = 0.7,
    SHORTEST = 0.25; // less talk than this is a door or a cough

  // 16 bit, 16,000 a second, one channel: all a speech reader needs, and a quarter of the size
  function wav(x, rate) {
    const step = rate / RATE,
      n = Math.floor(x.length / step),
      v = new DataView(new ArrayBuffer(44 + n * 2)),
      word = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
    word(0, 'RIFF');
    v.setUint32(4, 36 + n * 2, true);
    word(8, 'WAVEfmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, RATE, true);
    v.setUint32(28, RATE * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    word(36, 'data');
    v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      // the average of the samples it stands for, so high sounds don't fold down into the speech
      const a = Math.floor(i * step),
        b = Math.max(a + 1, Math.floor((i + 1) * step));
      let sum = 0;
      for (let k = a; k < b; k++) sum += x[k];
      v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, sum / (b - a))) * 32767), true);
    }
    return new Uint8Array(v.buffer);
  }

  // push(samples) as they come; piece(samples) for each stretch of talk. end() hands over what is left.
  function cutter(rate, piece) {
    let kept = [],
      len = 0, // samples kept
      talk = 0, // seconds of talk in them
      quiet = 0, // seconds since the last talk
      floor = 0.01;
    const flush = () => {
      if (talk >= SHORTEST) {
        const out = new Float32Array(len);
        let at = 0;
        kept.forEach(x => {
          out.set(x, at);
          at += x.length;
        });
        piece(out);
      }
      kept = [];
      len = talk = quiet = 0;
    };
    return {
      push(x) {
        const secs = x.length / rate;
        let sum = 0;
        for (let i = 0; i < x.length; i++) sum += x[i] * x[i];
        const loud = Math.sqrt(sum / x.length),
          isTalk = loud > Math.max(0.006, floor * 2.5);
        // the room's own hum: follows down at once and up slowly, so a fan is learned and a voice is not
        floor = loud < floor ? loud * 0.5 + floor * 0.5 : Math.min(floor * (1 + secs * 0.15), 0.05);
        kept.push(x);
        len += x.length;
        if (isTalk) {
          talk += secs;
          quiet = 0;
        } else quiet += secs;
        // before anyone speaks keep only the last moment, so the first word is whole
        if (!talk) while (kept.length > 1 && len / rate > 0.4) len -= kept.shift().length;
        else if ((quiet >= PAUSE && len / rate > 1) || len / rate >= LONGEST) flush();
      },
      end: flush,
    };
  }

  // The series we have the most of: hints for the ear. Few, because a hint can also be heard when it wasn't said.
  function terms(inv, most) {
    const n = new Map();
    (inv || []).forEach(x => {
      const t = String(x.t || x.title || '')
        .replace(/[<>\r\n]/g, ' ')
        .replace(/\(.*?\)|\[.*?\]/g, ' ')
        .replace(/[,:]?\s*\b(?:vol(?:ume)?s?\.?|book|part|#)\s*\d.*$/i, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (t.length > 3 && t.length <= 50 && /[a-z]/i.test(t)) n.set(t, (n.get(t) || 0) + 1);
    });
    return [...n]
      .filter(x => x[1] > 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, most || 40)
      .map(x => x[0]);
  }

  const can = () =>
    typeof AudioWorkletNode === 'function' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  // onWords(all the words so far, line per pause). onState(why it stopped, true when the built-in listening should take
  // over). send(wav bytes) gives back the words. The wait for the last words is part of stopping, so none are lost.
  function listen(onWords, onState, send) {
    const said = [],
      waiting = new Set();
    let on = true,
      stream = null,
      ctx = null,
      bad = 0,
      heard = Date.now();
    const show = () => onWords(said.filter(Boolean).join('\n'), waiting.size ? 'writing it down' : '');
    const cut = { now: null };
    const piece = x => {
      const i = said.push('') - 1,
        job = send(wav(x, ctx.sampleRate))
          .catch(() => send(wav(x, ctx.sampleRate)))
          .then(
            t => {
              said[i] = String(t || '').trim();
              bad = 0;
            },
            () => {
              // these words are lost: say where, so nobody thinks all of it was heard
              said[i] = '[missed a bit here]';
              if (++bad >= 2) stop('The better listening isn’t answering, so this uses the built-in one.', true);
            },
          )
          .then(() => {
            waiting.delete(job);
            show();
          });
      heard = Date.now();
      waiting.add(job);
      show();
    };
    const off = () => {
      if (stream) stream.getTracks().forEach(t => t.stop());
      if (ctx) ctx.close().catch(() => {});
    };
    const stop = async (why, fallback) => {
      if (!on) return;
      on = false;
      if (cut.now) cut.now.end();
      off();
      // when it isn't answering there is no point waiting on it
      if (!fallback) await Promise.race([Promise.all([...waiting]), new Promise(z => setTimeout(z, 15000))]);
      onState(why || '', !!fallback);
    };
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true },
        });
      } catch (e) {
        return stop(
          e && e.name === 'NotAllowedError'
            ? 'The microphone is blocked. Allow it for this site, or use the 🎤 on the keyboard.'
            : 'The microphone would not start. Use the 🎤 on the keyboard instead.',
        );
      }
      // stopped while it was still asking for the microphone: let go of it at once
      if (!on) return off();
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        await ctx.audioWorklet.addModule('./hear-worklet.js');
        if (ctx.state === 'suspended') await ctx.resume();
        const node = new AudioWorkletNode(ctx, 'hear');
        cut.now = cutter(ctx.sampleRate, piece);
        node.port.onmessage = e => on && cut.now.push(e.data);
        ctx.createMediaStreamSource(stream).connect(node);
        // a phone call or another app took the microphone
        stream.getTracks()[0].addEventListener('ended', () => stop('Something else took the microphone.'));
        if (!on) off();
      } catch (e) {
        off();
        stop('', true);
      }
    })();
    return { stop, heardAt: () => heard };
  }

  const SSHearing = { wav, cutter, terms, can, listen, RATE };
  if (typeof module !== 'undefined' && module.exports) module.exports = SSHearing;
  if (typeof window !== 'undefined') window.SSHearing = SSHearing;
})();
