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
  var count = 10;
  try{
    var saved = parseInt(localStorage.getItem(STORE_KEY), 10);
    if(!isNaN(saved) && saved >= 10 && saved <= 60) count = saved;
  }catch(e){}
  countEl.textContent = count;

  var toastLines = ['this one is for you','thinking of you again','miss you, always','another one, because you','wish you were here','for your smile','you crossed my mind again','this bloom is yours'];

  /* --- Lilies, ASCII-art style: six pointed, slightly recurved petals,
         white with pale sky-blue shading (a few solid royal blue),
         bright orange dot stamens, emerald stems and leaves --- */
  var lilyUID = 0;
  var PETAL = 'M50 52 C42.5 40 41.5 24 45.5 9.5 C46.8 4.8 49 2 50 2 C51 2 53.2 4.8 54.5 9.5 C58.5 24 57.5 40 50 52 Z';
  var PETAL_ANGLES = [0,60,120,180,240,300];
  var ASCII_SPOTS = [
    {x:37,y:32,c:'+'},{x:61,y:27,c:'·'},{x:52,y:66,c:'*'},{x:33,y:53,c:'·'},{x:65,y:49,c:'+'},{x:47,y:20,c:'·'}
  ];

  function lilyDefs(u, variant){
    var stops = variant === 'blue'
      ? '<stop offset="0" stop-color="#1e40af"/><stop offset=".55" stop-color="#2563eb"/><stop offset="1" stop-color="#7db4ff"/>'
      : '<stop offset="0" stop-color="#a8d4f5"/><stop offset=".45" stop-color="#dff2ff"/><stop offset="1" stop-color="#ffffff"/>';
    return '<defs>' +
      '<linearGradient id="lilyPetal'+u+'" gradientUnits="userSpaceOnUse" x1="50" y1="52" x2="50" y2="2">'+stops+'</linearGradient>' +
      '<pattern id="lilyDots'+u+'" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.3" cy="1.3" r=".95" fill="#ffffff" opacity=".85"/><circle cx="3.9" cy="3.9" r=".7" fill="#7cc4ff" opacity=".9"/></pattern>' +
      '<linearGradient id="lilyBud'+u+'" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#7ed491"/><stop offset=".55" stop-color="#d9f6e3"/><stop offset="1" stop-color="#ffffff"/></linearGradient>' +
      '</defs>';
  }
  function lilyStem(){
    return '<g class="lily-stem">' +
      '<path d="M50 190 C47 152 46 108 50 58" stroke="#1faa59" stroke-width="5" stroke-linecap="round" fill="none"/>' +
      '<path d="M47.5 186 C45 150 44.5 110 48 62" stroke="#4ade80" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".55"/>' +
      '<path d="M49 168 C34 164 24 152 22 136 C38 140 47 152 49 168 Z" fill="#22b573"/>' +
      '<path d="M51 176 C66 172 76 160 78 144 C62 148 53 160 51 176 Z" fill="#159947"/>' +
      '<path d="M50 184 C42 178 40 168 42 158 C48 164 50 174 50 184 Z" fill="#2fbf71"/>' +
      '</g>';
  }
  function lilySVG(w,h,variant){
    lilyUID++;
    var u = lilyUID;
    var ridge = variant === 'blue' ? 'rgba(219,234,254,.65)' : 'rgba(125,196,255,.55)';
    var edge = variant === 'blue' ? '#1d4ed8' : '#9fd0f5';
    var base='', tex='', ridges='', bits='', stam='', i, a, ex, ey;
    for(i=0;i<6;i++){
      base   += '<g transform="rotate('+PETAL_ANGLES[i]+' 50 50)"><path d="'+PETAL+'" fill="url(#lilyPetal'+u+')" stroke="'+edge+'" stroke-width=".7"/></g>';
      tex    += '<g transform="rotate('+PETAL_ANGLES[i]+' 50 50)"><path d="'+PETAL+'" fill="url(#lilyDots'+u+')"/></g>';
      ridges += '<g transform="rotate('+PETAL_ANGLES[i]+' 50 50)"><path d="M50 49 C48.6 36 48.6 21 50 7" stroke="'+ridge+'" stroke-width="1.1" fill="none"/></g>';
    }
    for(i=0;i<ASCII_SPOTS.length;i++){
      var b = ASCII_SPOTS[i];
      bits += '<text class="ascii-bit" x="'+b.x+'" y="'+b.y+'" font-size="7" fill="'+(variant==='blue' ? '#dbeafe' : '#7cc4ff')+'" style="animation-delay:'+(i*0.43).toFixed(2)+'s">'+b.c+'</text>';
    }
    for(i=0;i<6;i++){
      a = (i*60+30)*Math.PI/180; ex = 50+Math.sin(a)*8.5; ey = 50-Math.cos(a)*8.5;
      stam += '<line x1="50" y1="50" x2="'+ex.toFixed(1)+'" y2="'+ey.toFixed(1)+'" stroke="#e07b00" stroke-width="1.1"/><circle cx="'+ex.toFixed(1)+'" cy="'+ey.toFixed(1)+'" r="2.1" fill="#ff8c1a"/>';
    }
    stam += '<circle cx="50" cy="50" r="2.6" fill="#ffb020"/><circle cx="46.5" cy="54" r="1.2" fill="#ffc21f"/><circle cx="54" cy="46" r="1.1" fill="#ff9d00"/><circle cx="53.5" cy="54.5" r="1" fill="#ffc21f"/>';
    return '<svg width="'+w+'" height="'+h+'" viewBox="0 0 100 190" fill="none" aria-hidden="true">' +
      lilyDefs(u, variant) +
      lilyStem() +
      '<g class="lily-bloom"><g class="lily-shimmer">' + base +
      '<g opacity=".38">' + tex + '</g>' + ridges + bits + stam +
      '</g>' +
      '<g class="lily-budmini"><path d="M50 60 C43.5 47 44.5 31 50 20 C55.5 31 56.5 47 50 60 Z" fill="url(#lilyBud'+u+')" stroke="#2f9e5f" stroke-width="1.2"/><path d="M50 58 C48 46 48 34 50 24" stroke="#2f9e5f" stroke-width="1.2" fill="none"/></g>' +
      '</g></svg>';
  }
  function budSVG(w,h){
    lilyUID++;
    var u = lilyUID;
    return '<svg width="'+w+'" height="'+h+'" viewBox="0 0 100 190" fill="none" aria-hidden="true">' +
      lilyDefs(u, 'white') +
      lilyStem() +
      '<g><path d="M50 62 C40.5 43 42.5 19 50 4 C57.5 19 59.5 43 50 62 Z" fill="url(#lilyBud'+u+')" stroke="#2f9e5f" stroke-width="1.4"/>' +
      '<path d="M50 60 C47.5 44 47.5 26 50 10 M43 52 C45 40 46 30 48 20 M57 52 C55 40 54 30 52 20" stroke="#2f9e5f" stroke-width="1.3" fill="none" opacity=".8"/></g></svg>';
  }

  /* positions are % across the island's grassy dome — LAYERED by depth:
     back row tiny & high, mid row medium, front row BIG & low so the bouquet feels deep and full.
     s = scale, layer = back|mid|front */
  var spots = [
    /* back row — small, behind everything */
    {x:50,y:-6,s:.58,layer:'back'},{x:40,y:-4,s:.54,layer:'back'},{x:60,y:-5,s:.56,layer:'back'},{x:32,y:-1,s:.52,layer:'back'},{x:68,y:-2,s:.53,layer:'back'},
    /* mid-back */
    {x:45,y:1,s:.78,layer:'back'},{x:55,y:0,s:.80,layer:'back'},{x:36,y:4,s:.76,layer:'back'},{x:64,y:3,s:.77,layer:'back'},
    /* mid row — the heart of the bouquet */
    {x:50,y:5,s:1.02,layer:'mid'},{x:42,y:7,s:.98,layer:'mid'},{x:58,y:6,s:1.0,layer:'mid'},{x:30,y:9,s:.92,layer:'mid'},{x:70,y:8,s:.94,layer:'mid'},
    /* front row — BIG hero lilies */
    {x:46,y:11,s:1.38,layer:'front'},{x:56,y:12,s:1.42,layer:'front'},{x:36,y:13,s:1.28,layer:'front'},{x:64,y:13,s:1.30,layer:'front'},{x:50,y:15,s:1.48,layer:'front'},
    /* extra planting spots when she taps */
    {x:26,y:12,s:1.12,layer:'mid'},{x:74,y:11,s:1.14,layer:'mid'},{x:40,y:16,s:1.34,layer:'front'},{x:60,y:17,s:1.36,layer:'front'},{x:48,y:19,s:1.44,layer:'front'},
    {x:33,y:18,s:1.22,layer:'front'},{x:67,y:18,s:1.24,layer:'front'},{x:52,y:20,s:1.40,layer:'front'},{x:44,y:21,s:1.32,layer:'front'}
  ];
  /* most lilies white, a few solid blue mixed in */
  var bouquetVariants = ['white','white','blue','white','white','white','blue','white','white','blue','white','white','blue','white','white','blue','white','white','blue','white'];
  var planted = 0;

  function addFlower(animate, spotOverride, variantOverride, isWild){
    var spot, idx;
    if(spotOverride){ spot = spotOverride; idx = planted; }
    else {
      if(planted >= spots.length) return null;
      spot = spots[planted]; idx = planted; planted++;
    }
    var variant = variantOverride || (idx < bouquetVariants.length ? bouquetVariants[idx] : (Math.random() < 0.3 ? 'blue' : 'white'));
    var baseH = 118;
    var h = baseH * (spot.s || 1) * (0.94 + Math.random()*0.12);
    var w = h * 0.52;
    var el = document.createElement('div');
    el.className = 'gflower ' + (spot.layer || 'mid') + (animate ? ' growing' : '');
    el.style.left = 'calc(' + spot.x + '% - ' + (w/2) + 'px)';
    el.style.top = spot.y + '%';
    el.style.zIndex = String(isWild ? 1 : (spot.layer === 'front' ? 12 + idx : spot.layer === 'back' ? 2 + idx : 6 + idx));
    el.innerHTML = lilySVG(w, h, variant);
    garden.appendChild(el);
    return el;
  }
  /* wild back-layer lilies: always there, small and soft behind the counted bouquet — makes it lush from the first second */
  var wildSpots = [
    {x:22,y:2,s:.48,layer:'back'},{x:78,y:1,s:.50,layer:'back'},{x:18,y:8,s:.55,layer:'back'},{x:82,y:7,s:.54,layer:'back'},
    {x:28,y:-3,s:.44,layer:'back'},{x:72,y:-4,s:.45,layer:'back'},{x:14,y:14,s:.60,layer:'back'},{x:86,y:13,s:.58,layer:'back'}
  ];
  function plantWild(){
    for(var wi=0; wi<wildSpots.length; wi++){
      addFlower(false, wildSpots[wi], wi % 3 === 1 ? 'blue' : 'white', true);
    }
  }

  /* When the garden opens: one small bud on a single stem first, then the
     bouquet shoots up and opens lily by lily over about 5 seconds. */
  var bouquetStarted = false;
  function startBouquet(){
    if(bouquetStarted) return;
    bouquetStarted = true;
    plantWild();
    var total = 10 + Math.min(Math.max(count - 10, 0), spots.length - 10);
    /* first open is fuller: show 19 layered lilies (counter still starts at 10 — the extra depth blooms in with the bouquet) */
    if(total < 19) total = 19;
    if(reduce){
      for(var i=0;i<total;i++) addFlower(false);
      return;
    }
    var budSpot = spots[9];
    var bh = 118, bw = bh * 0.52;
    var bud = document.createElement('div');
    bud.className = 'gflower bud-in';
    bud.style.left = 'calc(' + budSpot.x + '% - ' + (bw/2) + 'px)';
    bud.style.top = budSpot.y + '%';
    bud.style.zIndex = '3';
    bud.innerHTML = budSVG(bw, bh);
    garden.appendChild(bud);
    var step = Math.min(420, Math.max(260, (5000 - 1100) / Math.max(total, 1)));
    setTimeout(function(){
      if(bud.parentNode) bud.parentNode.removeChild(bud);
      for(var i=0;i<total;i++){
        (function(i){ setTimeout(function(){ addFlower(true); }, i * step); })(i);
      }
    }, 950);
  }
  var entryEl = document.getElementById('entryScreen');
  if(entryEl && !reduce){
    var entryWatcher = new MutationObserver(function(){
      if(entryEl.classList.contains('is-open')){ startBouquet(); entryWatcher.disconnect(); }
    });
    entryWatcher.observe(entryEl, {attributes:true, attributeFilter:['class']});
    setTimeout(function(){ if(!document.getElementById('entryScreen')) startBouquet(); }, 1500);
  } else {
    startBouquet();
  }

  /* tiny twinkling star dots and "+" sparkles around the garden */
  for(var sp=0; sp<26; sp++){
    var sk = document.createElement('span');
    var isPlus = sp % 3 === 0;
    sk.className = 'lily-spark' + (isPlus ? ' plus' : '');
    sk.style.left = (4 + Math.random()*92) + '%';
    sk.style.top = (-4 + Math.random()*44) + '%';
    sk.style.setProperty('--sd', (2.2 + Math.random()*2.6).toFixed(2) + 's');
    sk.style.animationDelay = (Math.random()*2.4).toFixed(2) + 's';
    var sz = isPlus ? 13 + Math.random()*8 : 3 + Math.random()*3;
    sk.style.width = sz + 'px'; sk.style.height = sz + 'px';
    island.appendChild(sk);
  }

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

  /* fireflies on the island — more, glowier, drifting wider */
  var ffCount = isMobile ? 14 : 24;
  for(var f=0; f<ffCount; f++){
    var ff = document.createElement('span');
    ff.className = 'firefly-dot' + (f % 5 === 3 ? ' warm' : f % 5 === 4 ? ' cool' : '');
    ff.style.left = (4 + Math.random()*92) + '%';
    ff.style.top = (2 + Math.random()*58) + '%';
    ff.style.setProperty('--fx', (Math.random()*72-36)+'px');
    ff.style.setProperty('--fy', (Math.random()*-52-8)+'px');
    ff.style.setProperty('--fd', (5 + Math.random()*6)+'s');
    ff.style.animationDelay = (Math.random()*3).toFixed(2) + 's, ' + (Math.random()*2).toFixed(2) + 's';
    var ffsz = 4 + Math.random()*4;
    ff.style.width = ffsz + 'px'; ff.style.height = ffsz + 'px';
    scene.appendChild(ff);
  }

  /* soft petals floating down slowly over the garden */
  (function petals(){
    if(reduce) return;
    var layer = document.getElementById('petalLayer');
    if(!layer) return;
    var n = isMobile ? 10 : 16;
    for(var p=0; p<n; p++){
      var pet = document.createElement('span');
      pet.className = 'fall-petal' + (p % 4 === 2 ? ' blue' : '');
      var sz = 10 + Math.random()*10;
      pet.style.width = sz + 'px'; pet.style.height = sz * 0.78 + 'px';
      pet.style.left = (6 + Math.random()*88) + '%';
      pet.style.setProperty('--pd', (10 + Math.random()*7).toFixed(1) + 's');
      pet.style.setProperty('--pdel', (-Math.random()*14).toFixed(1) + 's');
      pet.innerHTML = '<i></i>';
      layer.appendChild(pet);
    }
  })();

  /* stars canvas */
  var canvas = document.getElementById('stars'), sctx = canvas.getContext('2d'), stars = [];
  function sizeStars(){
    var page = document.getElementById('pageRoot');
    canvas.width = page.clientWidth; canvas.height = page.clientHeight;
    stars = [];
    var n = isMobile ? 100 : 170;
    for(var i=0;i<n;i++) stars.push({x:Math.random()*canvas.width, y:Math.random()*canvas.height*.78, r:Math.random()*1.7+.3, p:Math.random()*Math.PI*2, warm: Math.random() < .22});
  }
  sizeStars(); window.addEventListener('resize', sizeStars);
  function drawStars(t){
    sctx.clearRect(0,0,canvas.width,canvas.height);
    stars.forEach(function(s){
      var tw = reduce ? .85 : .45 + .55*Math.sin(t/800 + s.p);
      sctx.globalAlpha = tw; sctx.fillStyle = s.warm ? '#ffe9b8' : '#efeaff';
      sctx.beginPath(); sctx.arc(s.x, s.y, s.r, 0, Math.PI*2); sctx.fill();
      if(s.r > 1.55){ sctx.globalAlpha = tw * .5; sctx.fillRect(s.x - s.r*3.2, s.y - .6, s.r*6.4, 1.2); sctx.fillRect(s.x - .6, s.y - s.r*3.2, 1.2, s.r*6.4); }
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