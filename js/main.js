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
  /* Build every row up front (so the layout never shifts), then reveal
     them one by one, top to bottom — like the code printing the bouquet
     live. Each character also gets its own depth (--z): the middle of the
     bouquet sits closest to the viewer, the edges fall back. */
  var rowsHtml = [];
  var rowsText = [];
  for(var r=0; r<WIDTHS.length; r++){
    var w = WIDTHS[r];
    var t = r / (WIDTHS.length - 1);
    var pad = Math.round((MAXW - w) / 2);
    var rowHtml = ' '.repeat(pad);
    var rowText = ' '.repeat(pad);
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
      var ch = pick(CHARS);
      /* depth: center chars pop toward the viewer, edges recede */
      var depth = Math.round((1 - centerDist) * (1 - Math.abs(t - 0.42)) * 11);
      rowHtml += '<span class="ch" style="color:'+color+';--z:'+depth+'px;--td:'+dur+'s;--tdel:-'+del+'s">'+ch+'</span>';
      rowText += ch;
    }
    rowsHtml.push(rowHtml);
    rowsText.push(rowText);
  }
  /* the stem: short, thin, green, bottom center */
  var stemRows = ['|||','|||',' | ',' | '];
  for(var s=0; s<stemRows.length; s++){
    var row = stemRows[s];
    var spad = Math.round((MAXW - row.length) / 2);
    var sHtml = ' '.repeat(spad);
    var sText = ' '.repeat(spad);
    for(var sc=0; sc<row.length; sc++){
      sText += row[sc];
      if(row[sc] === ' '){ sHtml += ' '; continue; }
      var sdur = (2.6 + Math.random()*2).toFixed(2);
      var sdel = (Math.random()*3).toFixed(2);
      sHtml += '<span class="ch stem-ch" style="--z:3px;--td:'+sdur+'s;--tdel:-'+sdel+'s">'+row[sc]+'</span>';
    }
    rowsHtml.push(sHtml);
    rowsText.push(sText);
  }
  pre.innerHTML = rowsHtml.map(function(h){ return '<span class="b-row">'+h+'</span>'; }).join('');
  /* the extrusion ghosts get the same bouquet as plain dark text */
  var ghostText = rowsText.join('\n');
  document.querySelectorAll('.bouquet-ghost').forEach(function(g){ g.textContent = ghostText; });

  var side = document.getElementById('bouquetSide');
  var rowEls = pre.querySelectorAll('.b-row');
  var buildTimer = null;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function buildBouquet(){
    if(buildTimer){ clearInterval(buildTimer); buildTimer = null; }
    if(side) side.classList.remove('is-built');
    rowEls.forEach(function(el){ el.classList.remove('on'); });
    if(reduceMotion){
      rowEls.forEach(function(el){ el.classList.add('on'); });
      if(side) side.classList.add('is-built');
      return;
    }
    var i = 0;
    /* ~165ms per row x 32 rows: the print visibly takes over 5 seconds,
       one row appearing after another, like code printing live */
    buildTimer = setInterval(function(){
      if(i < rowEls.length){
        rowEls[i].classList.add('on');
        i++;
      } else {
        clearInterval(buildTimer); buildTimer = null;
        if(side) side.classList.add('is-built');
      }
    }, 165);
  }
  /* The build must NOT run behind the entry screen: rows stay hidden
     (opacity 0) until the tap calls window.__startScene, which is the
     only caller of __buildBouquet. */
  window.__buildBouquet = buildBouquet;
})();
/* --- Stars at three depths: far dots barely move, near sparkles are
       bigger, drift faster, and shift more with the scene parallax --- */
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
    var n = window.innerWidth < 768 ? 120 : 200;
    for(var i=0;i<n;i++){
      /* depth: 0.25 far, 0.55 mid, 1 near */
      var roll = Math.random();
      var d = roll < 0.5 ? 0.25 : (roll < 0.82 ? 0.55 : 1);
      stars.push({
        x:Math.random()*canvas.width, y:Math.random()*canvas.height,
        d:d,
        r:(Math.random()*1.1+.35) * (0.6 + d),
        p:Math.random()*Math.PI*2,
        plus: d > 0.5 && Math.random() < .22,
        pink: Math.random() < .12,
        vx:(Math.random()-.5) * 0.014 * d,
        vy:(0.008 + Math.random()*0.02) * d
      });
    }
  }
  size();
  window.addEventListener('resize', size);
  function draw(t){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    var par = window.__sceneParallax || {x:0, y:0};
    for(var i=0;i<stars.length;i++){
      var s = stars[i];
      if(!reduce){
        s.x += s.vx; s.y += s.vy;
        if(s.y > canvas.height + 4){ s.y = -4; s.x = Math.random()*canvas.width; }
        if(s.x > canvas.width + 4) s.x = -4;
        if(s.x < -4) s.x = canvas.width + 4;
      }
      var dx = s.x - par.x * 22 * s.d;
      var dy = s.y - par.y * 14 * s.d;
      var tw = reduce ? .8 : .35 + .6*Math.abs(Math.sin(t/900 + s.p));
      ctx.globalAlpha = tw * (0.45 + s.d * 0.55);
      ctx.fillStyle = s.pink ? '#f9a8c9' : '#ffffff';
      ctx.beginPath(); ctx.arc(dx, dy, s.r, 0, Math.PI*2); ctx.fill();
      if(s.plus){
        ctx.globalAlpha = tw * .55;
        ctx.fillRect(dx - s.r*3.4, dy - .55, s.r*6.8, 1.1);
        ctx.fillRect(dx - .55, dy - s.r*3.4, 1.1, s.r*6.8);
      }
    }
    ctx.globalAlpha = 1;
    if(!reduce) requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();
/* --- 3D scene camera: the whole monitor sits at a slight filmed tilt.
       On open, the camera pans slowly from the code panel (left) across
       to the bouquet (right), settles there, then keeps a very slow,
       gentle drift back and forth forever. Mouse / phone tilt nudges
       the angle a little; the bouquet itself never moves — only the
       camera and its shimmer do, like the video. --- */
(function(){
  var viewport = document.getElementById('sceneViewport');
  var camera = document.getElementById('sceneCamera');
  var tiltEl = document.getElementById('sceneTilt');
  var codePanel = document.getElementById('codePanel');
  var bouquetSide = document.getElementById('bouquetSide');
  if(!viewport || !camera || !tiltEl || !codePanel || !bouquetSide) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var PAD = 16, GAP = 14;
  var codeTx = 0, bouqTx = 0;
  function computeTargets(){
    var vw = viewport.clientWidth;
    var codeW = codePanel.offsetWidth, bouqW = bouquetSide.offsetWidth;
    var monitorW = PAD*2 + codeW + GAP + bouqW;
    if(monitorW <= vw){
      /* wide screen: the whole monitor fits, so center it as the base */
      var center = (vw - monitorW) / 2;
      codeTx = center + 30;
      bouqTx = center - 16;
    } else {
      /* narrow screen: pan truly travels — center the code first,
         then center the bouquet */
      codeTx = vw/2 - (PAD + codeW/2);
      bouqTx = vw/2 - (PAD + codeW + GAP + bouqW/2);
    }
    /* Guarantee an obvious pan: whatever the screen size, the sweep
       must cover at least 300px of real travel — the ends push the
       monitor partly past the viewport edge (it clips, like a camera
       moving across a desk), so the movement is impossible to miss. */
    if(Math.abs(bouqTx - codeTx) < 300){
      var midTx = (codeTx + bouqTx) / 2;
      codeTx = midTx + 150;
      bouqTx = midTx - 150;
    }
  }
  computeTargets();
  window.addEventListener('resize', computeTargets);
  setTimeout(computeTargets, 900);
  setTimeout(computeTargets, 2600);

  /* The pan must NOT run behind the entry screen: until the tap calls
     __startScene, sceneStart stays null and the camera holds frozen
     on the code panel. The sweep starts at the tap. */
  var sceneStart = null;
  window.__startScene = function(){
    sceneStart = performance.now();
    computeTargets();
    if(window.__buildBouquet) window.__buildBouquet();
  };

  /* pointer / device tilt targets, lerped for smoothness */
  var targetX = 0, targetY = 0, curX = 0, curY = 0;
  window.addEventListener('pointermove', function(e){
    targetX = (e.clientX / Math.max(window.innerWidth,1) - .5) * 2;
    targetY = (e.clientY / Math.max(window.innerHeight,1) - .5) * 2;
  }, {passive:true});
  window.addEventListener('deviceorientation', function(e){
    if(e.gamma === null || e.gamma === undefined) return;
    targetX = Math.max(-1, Math.min(1, e.gamma / 22));
    targetY = Math.max(-1, Math.min(1, (e.beta - 45) / 26));
  }, {passive:true});

  var sparkles = viewport.querySelectorAll('.scene-sparkle');
  function smoothstep(p){ return p*p*(3-2*p); }
  function frame(now){
    var t = now / 1000;
    var elapsed = sceneStart === null ? 0 : (now - sceneStart) / 1000;
    curX += (targetX - curX) * 0.045;
    curY += (targetY - curY) * 0.045;
    window.__sceneParallax = {x:curX, y:curY};
    var tx, ty;
    if(reduce){
      tx = bouqTx; ty = 0;
      tiltEl.style.transform = 'perspective(1300px) rotateY(-4deg) rotateX(1.6deg)';
    } else {
      /* camera pan: code -> bouquet over the first ~7.5s, then a slow drift */
      if(elapsed < 7.5){
        tx = codeTx + (bouqTx - codeTx) * smoothstep(Math.max(0, elapsed) / 7.5);
      } else {
        var range = Math.min(30, Math.abs(bouqTx - codeTx) * 0.10 + 10);
        tx = bouqTx + Math.sin((elapsed - 7.5) * 0.16) * range;
      }
      ty = Math.sin(t * 0.22) * 3;
      /* the filmed-at-an-angle tilt: a steady base tilt, a very slow
         automatic sway, plus a gentle nudge from mouse / phone tilt */
      var ry = -5.2 + Math.sin(t * 0.15) * 1.15 + curX * 3.1;
      var rx = 2.1 + Math.cos(t * 0.12) * 0.7 - curY * 2.2;
      tiltEl.style.transform = 'perspective(1300px) rotateY(' + ry.toFixed(2) + 'deg) rotateX(' + rx.toFixed(2) + 'deg)';
    }
    camera.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0)';
    /* sparkles shift by their own depth — near ones travel furthest */
    for(var i=0;i<sparkles.length;i++){
      var d = parseFloat(sparkles[i].getAttribute('data-depth') || '0.5');
      var sx = -curX * 20 * d;
      var sy = -curY * 12 * d + (reduce ? 0 : Math.sin(t * 0.4 + i * 1.7) * 3 * d);
      sparkles[i].style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0)';
    }
    if(!reduce) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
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
    if(window.__startScene) window.__startScene();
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