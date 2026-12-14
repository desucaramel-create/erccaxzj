/* --- The ASCII bouquet: dense rows of tiny colored terminal characters,
       wide and rounded at the top, narrowing down to one thin green stem.
       Green + purple on top, warm orange-yellow in the middle,
       pink + magenta taking over the lower half. --- */
(function(){
  var pre = document.getElementById('bouquet');
  if(!pre) return;
  var CHARS = ['*','@','#','%','+','=','*','#','*','+'];
  var ZONES = [
    ['#4ade80','#22c55e','#86efac','#a78bfa','#c084fc','#7c3aed','#ffffff'],
    ['#fbbf24','#f59e0b','#f97316','#fb923c','#ef4444','#facc15','#ffffff'],
    ['#f472b6','#ec4899','#e879f9','#f9a8c9','#ff2d95','#f43f5e','#ffffff','#db2777']
  ];
  var WIDTHS = [18,26,32,38,42,45,47,48,48,47,46,44,42,40,38,36,33,30,27,24,21,18,15,12,10,8,6,4];
  var MAXW = 48;
  function pick(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
  function zoneFor(t){
    if(t < 0.28) return 0;
    if(t < 0.58) return 1;
    return 2;
  }
  var html = '';
  for(var r=0; r<WIDTHS.length; r++){
    var w = WIDTHS[r];
    var t = r / (WIDTHS.length - 1);
    var pad = Math.round((MAXW - w) / 2);
    html += ' '.repeat(pad);
    for(var c=0; c<w; c++){
      var z = zoneFor(t);
      /* soften the zone borders: sometimes borrow a color from the zone next door */
      if(Math.random() < 0.16){
        if(z === 0 && Math.random() < 0.5) z = 1;
        else if(z === 1) z = Math.random() < 0.5 ? 0 : 2;
        else if(z === 2 && Math.random() < 0.4) z = 1;
      }
      /* a little radial warmth: the very center glows warmer */
      var centerDist = Math.abs(c - w/2) / Math.max(w/2, 1);
      if(centerDist < 0.35 && t > 0.2 && t < 0.62 && Math.random() < 0.3) z = 1;
      var color = pick(ZONES[z]);
      var dur = (2.2 + Math.random()*2.4).toFixed(2);
      var del = (Math.random()*3).toFixed(2);
      html += '<span class="ch" style="color:'+color+';--td:'+dur+'s;--tdel:-'+del+'s">'+pick(CHARS)+'</span>';
    }
    html += '\n';
  }
  /* the stem: short, thin, green, bottom center */
  var stemRows = ['|||','|||',' | ',' | '];
  for(var s=0; s<stemRows.length; s++){
    var row = stemRows[s];
    var spad = Math.round((MAXW - row.length) / 2);
    html += ' '.repeat(spad);
    for(var sc=0; sc<row.length; sc++){
      if(row[sc] === ' '){ html += ' '; continue; }
      var sdur = (2.6 + Math.random()*2).toFixed(2);
      var sdel = (Math.random()*3).toFixed(2);
      html += '<span class="ch stem-ch" style="--td:'+sdur+'s;--tdel:-'+sdel+'s">'+row[sc]+'</span>';
    }
    if(s < stemRows.length - 1) html += '\n';
  }
  pre.innerHTML = html;
})();
/* --- Stars: tiny white dots scattered over the dark, gently twinkling --- */
(function(){
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canvas = document.getElementById('stars');
  if(!canvas) return;
  var ctx = canvas.getContext('2d');
  var stars = [];
  function size(){
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    stars = [];
    var n = window.innerWidth < 768 ? 110 : 190;
    for(var i=0;i<n;i++){
      stars.push({x:Math.random()*canvas.width, y:Math.random()*canvas.height, r:Math.random()*1.5+.3, p:Math.random()*Math.PI*2, plus:Math.random()<.14});
    }
  }
  size();
  window.addEventListener('resize', size);
  function draw(t){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for(var i=0;i<stars.length;i++){
      var s = stars[i];
      var tw = reduce ? .8 : .35 + .6*Math.abs(Math.sin(t/900 + s.p));
      ctx.globalAlpha = tw;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI*2); ctx.fill();
      if(s.plus){
        ctx.globalAlpha = tw * .55;
        ctx.fillRect(s.x - s.r*3.4, s.y - .55, s.r*6.8, 1.1);
        ctx.fillRect(s.x - .55, s.y - s.r*3.4, 1.1, s.r*6.8);
      }
    }
    ctx.globalAlpha = 1;
    if(!reduce) requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();
/* --- Built-in soft music: starts on the tap that opens the page --- */
(function(){
  var ctx=null, master=null, started=false, stopped=false;
  var chordTimer=null, timers=[];
  var CHORDS=[[110.00,164.81,261.63,246.94],[87.31,130.81,220.00,329.63],[130.81,196.00,329.63,246.94],[98.00,146.83,246.94,220.00]];
  var PLUCK_NOTES=[440.00,523.25,587.33,659.25,783.99,880.00];
  var CHORD_MS=6000, chordIdx=0;
  function later(fn,ms){ var id=setTimeout(fn,ms); timers.push(id); return id; }
  function build(){
    var AC=window.AudioContext||window.webkitAudioContext;
    if(!AC) return false;
    ctx=new AC();
    master=ctx.createGain(); master.gain.value=0;
    var delay=ctx.createDelay(1); delay.delayTime.value=0.34;
    var fb=ctx.createGain(); fb.gain.value=0.3;
    var wet=ctx.createGain(); wet.gain.value=0.32;
    master.connect(ctx.destination);
    master.connect(delay); delay.connect(fb); fb.connect(delay);
    delay.connect(wet); wet.connect(ctx.destination);
    return true;
  }
  function pad(freq, t0){
    var o=ctx.createOscillator(), g=ctx.createGain();
    o.type='triangle'; o.frequency.value=freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.05, t0+2.0);
    g.gain.setValueAtTime(0.05, t0+CHORD_MS/1000-2.0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0+CHORD_MS/1000);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0+CHORD_MS/1000+0.1);
  }
  function pluck(){
    if(stopped||!ctx) return;
    var o=ctx.createOscillator(), g=ctx.createGain();
    o.type='sine';
    o.frequency.value=PLUCK_NOTES[Math.floor(Math.random()*PLUCK_NOTES.length)];
    var t=ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11, t+0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t+1.4);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t+1.5);
  }
  function playChord(){
    if(stopped||!ctx) return;
    var notes=CHORDS[chordIdx%CHORDS.length]; chordIdx++;
    var t0=ctx.currentTime+0.05;
    for(var i=0;i<notes.length;i++) pad(notes[i], t0);
    var n=2+Math.floor(Math.random()*3);
    for(var p=0;p<n;p++) later(pluck, 500+Math.random()*(CHORD_MS-1200));
    chordTimer=setTimeout(playChord, CHORD_MS);
  }
  function announce(){
    if(window.__spotifyPlaying) return;
    var st=document.getElementById('musicStatusText');
    if(st) st.textContent='Playing your song';
  }
  function start(){
    if(started||stopped) return;
    if(!ctx && !build()) return;
    if(ctx.state==='suspended'){ ctx.resume(); }
    started=true;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0.55, ctx.currentTime+2.5);
    playChord(); announce();
  }
  function stop(){
    if(!started||stopped) return;
    stopped=true;
    if(chordTimer) clearTimeout(chordTimer);
    timers.forEach(clearTimeout); timers=[];
    if(ctx&&master){
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0, ctx.currentTime+1.2);
      setTimeout(function(){ if(ctx) ctx.suspend(); }, 1400);
    }
  }
  window.__startAmbientMusic=start;
  window.__stopAmbientMusic=stop;
  window.__ambientPlaying=function(){ return started&&!stopped; };
  ['pointerdown','touchstart','keydown'].forEach(function(evt){
    document.addEventListener(evt, function(){ start(); }, {passive:true});
  });
  if(build()){
    var p=ctx.resume();
    function check(){ if(ctx.state==='running') start(); }
    if(p&&p.then) p.then(check);
    setTimeout(check, 400);
    var tries=0;
    var retryTimer=setInterval(function(){
      tries++;
      if(started||stopped||tries>12){ clearInterval(retryTimer); return; }
      var rp=ctx.resume();
      if(rp&&rp.then) rp.then(check); else check();
    }, 800);
    document.addEventListener('visibilitychange', function(){
      if(!document.hidden && !started && !stopped){
        var vp=ctx.resume();
        if(vp&&vp.then) vp.then(check); else check();
      }
    });
  }
})();
/* --- Spotify: autoplay attempt + tap-to-open --- */
(function(){
  var controller = null;
  var playing = false;
  function setStatus(text){
    var el = document.getElementById('musicStatusText');
    if(el) el.textContent = text;
  }
  function tryPlay(){ if(controller && !playing){ try{ controller.play(); }catch(e){} } }
  window.__trySpotifyPlay = tryPlay;
  window.onSpotifyIframeApiReady = function(iFrameAPI){
    var host = document.getElementById('spotifyEmbed');
    if(!host) return;
    host.innerHTML = '';
    var options = { uri: 'spotify:track:7mDTvYD2ieE4Q28XFziMfJ', width: '100%', height: 80 };
    iFrameAPI.createController(host, options, function(ctrl){
      controller = ctrl;
      window.__spotifyController = ctrl;
      setStatus('Playing your song');
      try{
        ctrl.addListener('playback_update', function(e){
          if(e && e.data){
            playing = !e.data.isPaused;
            window.__spotifyPlaying = playing;
            if(playing){
              if(window.__stopAmbientMusic) window.__stopAmbientMusic();
              setStatus('Playing your song');
            }
          }
        });
      }catch(err){}
      tryPlay();
      setTimeout(tryPlay, 600);
      setTimeout(tryPlay, 1600);
    });
  };
  ['pointerdown','touchstart','click','keydown'].forEach(function(evt){
    document.addEventListener(evt, function(){ tryPlay(); }, { passive:true });
  });
  document.addEventListener('visibilitychange', function(){ if(!document.hidden) tryPlay(); });
  setTimeout(function(){ setStatus('Playing your song'); }, 3000);
})();
/* --- Tap-to-open entry --- */
(function(){
  var entry = document.getElementById('entryScreen');
  if(!entry) return;
  var opened = false;
  function startMusic(){
    if(window.__startAmbientMusic) window.__startAmbientMusic();
    if(window.__trySpotifyPlay) window.__trySpotifyPlay();
    [250, 700, 1400, 2400].forEach(function(delay){
      setTimeout(function(){ if(window.__trySpotifyPlay) window.__trySpotifyPlay(); }, delay);
    });
  }
  function openPage(){
    if(opened) return;
    opened = true;
    startMusic();
    entry.classList.add('is-open');
    entry.setAttribute('aria-hidden','true');
    entry.style.display = 'none';
    if(entry.parentNode) entry.parentNode.removeChild(entry);
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    if(document.body) document.body.scrollTop = 0;
    var page = document.getElementById('pageRoot');
    if(page) page.scrollIntoView({ block:'start' });
    window.scrollTo(0, 0);
  }
  entry.addEventListener('pointerdown', function(e){ e.preventDefault(); openPage(); });
  entry.addEventListener('click', function(){ openPage(); });
  entry.addEventListener('keydown', function(e){
    if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); openPage(); }
  });
  try{ entry.focus({ preventScroll:true }); }catch(err){}
})();
/* --- Modals: photo, letter, code --- */
(function(){
  function openModal(id){
    var m = document.getElementById(id);
    if(!m) return;
    m.classList.add('open'); m.setAttribute('aria-hidden','false');
  }
  function closeModal(m){ m.classList.remove('open'); m.setAttribute('aria-hidden','true'); }
  document.querySelectorAll('.modal').forEach(function(m){
    m.addEventListener('click', function(e){ if(e.target === m) closeModal(m); });
    m.querySelectorAll('[data-close]').forEach(function(b){ b.addEventListener('click', function(){ closeModal(m); }); });
  });
  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape') document.querySelectorAll('.modal.open').forEach(closeModal);
  });
  var polaroid = document.getElementById('polaroidOpen');
  polaroid.addEventListener('click', function(){ openModal('lightbox'); });
  polaroid.addEventListener('keydown', function(e){
    if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); openModal('lightbox'); }
  });
  document.getElementById('letterBtn').addEventListener('click', function(){ openModal('letterModal'); });
  document.getElementById('codeBtn').addEventListener('click', function(){ openModal('codeModal'); });
})();