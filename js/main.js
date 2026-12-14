/* --- Built-in soft music: starts on the tap that opens the garden --- */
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
    var hint=document.getElementById('entryHint');
    if(hint){ hint.textContent='♪ Music is on — tap anywhere to step into the garden'; hint.classList.add('playing'); }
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
              var hint = document.getElementById('entryHint');
              if(hint){ hint.textContent = '♪ Now playing — tap anywhere to step into the garden'; hint.classList.add('playing'); }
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
  /* Fallback: if the embed is slow to report back, stop showing the loading text */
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
  function openGarden(){
    if(opened) return;
    opened = true;
    startMusic();
    entry.classList.add('is-open');
    entry.setAttribute('aria-hidden','true');
    setTimeout(function(){ if(entry.parentNode) entry.parentNode.removeChild(entry); }, 750);
  }
  window.__openGarden = openGarden;
  entry.addEventListener('pointerdown', function(e){ e.preventDefault(); openGarden(); });
  entry.addEventListener('click', function(){ openGarden(); });
  entry.addEventListener('keydown', function(e){
    if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); openGarden(); }
  });
  try{ entry.focus({ preventScroll:true }); }catch(err){}
})();
/* --- Garden, modals, hearts, parallax --- */
(function(){
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var isMobile = window.matchMedia('(max-width: 767px)').matches;
  var garden = document.getElementById('garden');
  var scene = document.getElementById('islandScene');
  var island = document.getElementById('island');
  var countEl = document.getElementById('count');
  var toast = document.getElementById('toast');
  var STORE_KEY = 'missYouFlowersCount';
  var count = 5;
  try{
    var saved = parseInt(localStorage.getItem(STORE_KEY), 10);
    if(!isNaN(saved) && saved >= 5 && saved <= 60) count = saved;
  }catch(e){}
  countEl.textContent = count;

  var PALETTES = [
    ['#ffd3e6','#f9a8c9','#ff8fb8'],
    ['#ffe3c2','#ffc9a3','#ff9e7d'],
    ['#e6dcff','#c4b0f5','#9d83e8'],
    ['#fff3df','#ffe8c7','#ffd98a']
  ];
  var toastLines = ['this one is for you','thinking of you again','miss you, always','another one, because you','wish you were here','for your smile','you crossed my mind again','this bloom is yours'];

  function bloomSVG(w,h,palette,type){
    var head = '';
    if(type === 'tulip'){
      head = '<path d="M38 52 C34 34 38 20 44 12 C47 20 49 24 50 30 C51 24 53 20 56 12 C62 20 66 34 62 52 C58 62 42 62 38 52Z" fill="'+palette[1]+'"/>' +
             '<path d="M44 12 C47 20 49 24 50 30 C51 24 53 20 56 12 C59 17 61 24 61 32 C55 26 45 26 39 32 C39 24 41 17 44 12Z" fill="'+palette[0]+'"/>' +
             '<circle cx="50" cy="46" r="4" fill="'+palette[2]+'" opacity=".55"/>';
    } else if(type === 'daisy'){
      var petals = '';
      for(var i=0;i<8;i++){ petals += '<ellipse cx="50" cy="26" rx="6.4" ry="13" fill="#fffaf2" transform="rotate('+(i*45)+' 50 44)"/>'; }
      head = petals + '<circle cx="50" cy="44" r="9" fill="#ffd94d"/><circle cx="50" cy="44" r="4.6" fill="#f5a623"/>';
    } else if(type === 'puff'){
      var spokes = '';
      for(var j=0;j<12;j++){ var a=j*30*Math.PI/180, x2=50+Math.sin(a)*17, y2=40-Math.cos(a)*17; spokes += '<line x1="50" y1="40" x2="'+x2.toFixed(1)+'" y2="'+y2.toFixed(1)+'" stroke="#f3efff" stroke-width="1.6"/><circle cx="'+x2.toFixed(1)+'" cy="'+y2.toFixed(1)+'" r="2.1" fill="#ffffff"/>'; }
      head = spokes + '<circle cx="50" cy="40" r="5.4" fill="#e9e2ff"/>';
    } else {
      var p = '';
      for(var k=0;k<5;k++){ p += '<ellipse cx="50" cy="28" rx="12" ry="19" fill="'+palette[k%palette.length]+'" transform="rotate('+(k*72)+' 50 48)"/>'; }
      head = p + '<circle cx="50" cy="48" r="9" fill="#ffd98a"/><circle cx="50" cy="48" r="4.8" fill="#ffb703"/>';
    }
    return '<svg width="'+w+'" height="'+h+'" viewBox="0 0 100 190" fill="none" aria-hidden="true">' +
      '<path d="M50 188 C46 148 44 108 50 58" stroke="#2d6a4f" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M49 152 C31 147 21 136 19 121 C34 123 46 134 49 152Z" fill="#3f9e63"/>' +
      '<path d="M51 132 C67 126 75 115 77 100 C62 104 53 115 51 132Z" fill="#2f7d4e"/>' +
      '<g>'+head+'</g></svg>';
  }

  /* positions are % across the wide island's grassy dome */
  var spots = [
    {x:50,y:0},{x:40,y:3},{x:61,y:2},{x:30,y:8},{x:70,y:7},
    {x:45,y:8},{x:55,y:10},{x:22,y:13},{x:78,y:12},{x:35,y:13},
    {x:65,y:14},{x:50,y:13},{x:27,y:17},{x:73,y:17},{x:42,y:17},
    {x:58,y:18},{x:33,y:20},{x:67,y:20},{x:47,y:21},{x:53,y:22}
  ];
  var types = ['daisy','puff','tulip','round','puff','tulip','round','daisy','tulip','round','puff','daisy','round','tulip','round','daisy','puff','round','tulip','daisy'];
  var planted = 0;

  function addFlower(animate){
    if(planted >= spots.length) return null;
    var spot = spots[planted];
    var type = types[planted % types.length];
    planted++;
    var palette = PALETTES[Math.floor(Math.random()*PALETTES.length)];
    var h = 74 + Math.random()*36;
    if(type === 'puff') h += 20;
    var w = h * 0.52;
    var el = document.createElement('div');
    el.className = 'gflower' + (animate ? ' blooming' : '');
    if(type === 'puff') el.style.filter = 'drop-shadow(0 0 12px rgba(255,246,214,.75)) drop-shadow(0 6px 12px rgba(0,0,0,.25))';
    el.style.left = 'calc(' + spot.x + '% - ' + (w/2) + 'px)';
    el.style.top = spot.y + '%';
    el.style.setProperty('--dur', (3.6 + Math.random()*2.4).toFixed(2)+'s');
    el.style.zIndex = String(2 + planted);
    el.innerHTML = bloomSVG(w, h, palette, type);
    garden.appendChild(el);
    return el;
  }
  for(var s=0; s<5; s++) addFlower(false);
  /* restore extra saved flowers (visual only, capped) */
  var extra = Math.min(count - 5, spots.length - 5);
  for(var x2=0; x2<extra; x2++) addFlower(false);

  function saveCount(){ try{ localStorage.setItem(STORE_KEY, String(count)); }catch(e){} }

  function sparkleBurst(cx, cy){
    var burst = document.createElement('div');
    burst.className = 'sparkle-burst';
    burst.style.left = cx + 'px'; burst.style.top = cy + 'px';
    for(var i=0;i<10;i++){
      var dot = document.createElement('i');
      var ang = (i/10)*Math.PI*2 + Math.random()*.5;
      var dist = 30 + Math.random()*38;
      dot.style.setProperty('--sx', (Math.cos(ang)*dist)+'px');
      dot.style.setProperty('--sy', (Math.sin(ang)*dist - 12)+'px');
      burst.appendChild(dot);
    }
    scene.appendChild(burst);
    setTimeout(function(){ burst.remove(); }, 900);
  }

  var toastTimer = null;
  function showToast(){
    toast.textContent = toastLines[Math.floor(Math.random()*toastLines.length)];
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ toast.classList.remove('show'); }, 2200);
  }

  /* soft chime */
  var audioCtx = null;
  function chime(){
    try{
      if(!audioCtx) audioCtx = new (window.AudioContext||window.webkitAudioContext)();
      if(audioCtx.state === 'suspended') audioCtx.resume();
      [523.25,659.25,783.99].forEach(function(freq,i){
        var o=audioCtx.createOscillator(), g=audioCtx.createGain();
        o.type='sine'; o.frequency.value=freq;
        var t = audioCtx.currentTime + i*0.09;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.07, t+0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t+0.7);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t); o.stop(t+0.75);
      });
    }catch(e){}
  }

  function plant(){
    var el = addFlower(true);
    count++; countEl.textContent = count; saveCount();
    showToast(); chime();
    var r = scene.getBoundingClientRect();
    if(el){
      var gx = (parseFloat(el.style.left) || 0);
      sparkleBurst(r.width * (spots[planted-1].x/100), 60 + spots[planted-1].y * 2.4);
    } else {
      sparkleBurst(r.width/2, 120);
    }
  }
  document.getElementById('plantBtn').addEventListener('click', plant);
  island.addEventListener('click', plant);
  island.addEventListener('keydown', function(e){
    if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); plant(); }
  });

  /* fireflies on the island */
  var ffCount = isMobile ? 8 : 14;
  for(var f=0; f<ffCount; f++){
    var ff = document.createElement('span');
    ff.className = 'firefly-dot';
    ff.style.left = (8 + Math.random()*84) + '%';
    ff.style.top = (6 + Math.random()*46) + '%';
    ff.style.setProperty('--fx', (Math.random()*44-22)+'px');
    ff.style.setProperty('--fy', (Math.random()*-36-6)+'px');
    ff.style.setProperty('--fd', (5 + Math.random()*5)+'s');
    scene.appendChild(ff);
  }

  /* stars canvas */
  var canvas = document.getElementById('stars'), sctx = canvas.getContext('2d'), stars = [];
  function sizeStars(){
    var page = document.getElementById('pageRoot');
    canvas.width = page.clientWidth; canvas.height = page.clientHeight;
    stars = [];
    var n = isMobile ? 70 : 120;
    for(var i=0;i<n;i++) stars.push({x:Math.random()*canvas.width, y:Math.random()*canvas.height*.7, r:Math.random()*1.4+.3, p:Math.random()*Math.PI*2});
  }
  sizeStars(); window.addEventListener('resize', sizeStars);
  function drawStars(t){
    sctx.clearRect(0,0,canvas.width,canvas.height);
    stars.forEach(function(s){
      var tw = reduce ? .8 : .55 + .45*Math.sin(t/900 + s.p);
      sctx.globalAlpha = tw; sctx.fillStyle = '#efeaff';
      sctx.beginPath(); sctx.arc(s.x, s.y, s.r, 0, Math.PI*2); sctx.fill();
    });
    sctx.globalAlpha = 1;
    if(!reduce) requestAnimationFrame(drawStars);
  }
  requestAnimationFrame(drawStars);

  /* hearts fountain */
  function heartFloatEl(size, color){
    var s = document.createElement('div');
    s.className = 'heart-float';
    s.innerHTML = '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+color+'"><path d="M12 21C7 16.5 2 13 2 8.8 2 5.9 4.2 4 6.8 4c1.9 0 3.7 1 5.2 2.7C13.5 5 15.3 4 17.2 4 19.8 4 22 5.9 22 8.8c0 4.2-5 7.7-10 12.2z"/></svg>';
    return s;
  }
  function heartsFountain(n){
    var colors = ['#f9a8c9','#ffc9a3','#c4b0f5','#ffd3e6'];
    for(var i=0;i<n;i++){
      (function(i){
        setTimeout(function(){
          var h = heartFloatEl(15 + Math.random()*22, colors[Math.floor(Math.random()*colors.length)]);
          h.style.left = (6 + Math.random()*88) + 'vw';
          h.style.top = (window.innerHeight - 30) + 'px';
          h.style.setProperty('--hx', (Math.random()*80-40)+'px');
          h.style.setProperty('--hr', (Math.random()*26-13)+'deg');
          h.style.setProperty('--rd', (3.8 + Math.random()*1.8)+'s');
          document.body.appendChild(h);
          setTimeout(function(){ h.remove(); }, 5800);
        }, i*80);
      })(i);
    }
  }
  document.getElementById('heartsBtn').addEventListener('click', function(){ heartsFountain(isMobile ? 14 : 22); chime(); });

  /* modals */
  function openModal(id){
    var m = document.getElementById(id);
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
  function openLetter(){
    document.getElementById('envelopeOpen').scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block:'center'});
    setTimeout(function(){ openModal('letterModal'); }, reduce ? 60 : 420);
  }
  document.getElementById('letterBtn').addEventListener('click', openLetter);
  document.getElementById('envelopeOpen').addEventListener('click', function(){ openModal('letterModal'); });

  /* mouse parallax on decor + widgets */
  if(!reduce && !isMobile){
    var layers = document.querySelectorAll('[data-depth]');
    var tx = 0, ty = 0, cx = 0, cy = 0;
    document.addEventListener('mousemove', function(e){
      tx = (e.clientX / window.innerWidth - .5);
      ty = (e.clientY / window.innerHeight - .5);
    });
    (function loop(){
      cx += (tx - cx) * .05; cy += (ty - cy) * .05;
      layers.forEach(function(el){
        var d = parseFloat(el.getAttribute('data-depth')) || 10;
        el.style.translate = (cx * d) + 'px ' + (cy * d) + 'px';
      });
      requestAnimationFrame(loop);
    })();
  }
})();
