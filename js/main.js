/* --- The bouquet: a faithful browser port of bouqet.py v2 by
       Red Ivan Clay (github.com/snappytappyy/probable-waffle).
       The same software renderer as the program: a 3D point scene —
       27 flowers on a dome (8 roses, 5 daisies/asters, 5 sakura,
       4 tulips, 3 lilies, 2 sunflowers) plus 3 round hydrangea
       clusters, leaves, lavender, eucalyptus and baby's breath,
       over a paper wrap cone with printed hearts, tissue paper, a
       ribbon with a bow, swaying tails and a swinging tag — projected
       with perspective into a character grid with a z-buffer and
       per-cell lighting, painted on canvas. Flowers bloom one by one
       (ease-out-back, staggered like the program), then the whole
       bouquet spins continuously at a slight tilt. Tapping the
       bouquet pauses/resumes the spin, like the space key.
       Messages type letter by letter at a readable pace, like the
       program: her quote, then the sunshine quote, then her quote
       again, held. Falling hearts, drifting petals, twinkling
       stars and circling fireflies included, same counts.
       ALL motion is derived from wall-clock time and driven by
       plain timers in addition to animation frames, so nothing
       freezes when animation frames stall. --- */
(function(){
  var canvas = document.getElementById('bouquetCanvas');
  var stage = document.getElementById('bouquetStage');
  var typedEl = document.getElementById('typedQuote');
  var hintEl = document.getElementById('spinHint');
  if(!canvas || !stage) return;
  var ctx = canvas.getContext('2d');
  /* Deliberately NOT read from matchMedia: this page's motion — spin,
     bloom, typing, falling hearts, drifting petals, fireflies — must
     run even when the browser reports prefers-reduced-motion. When
     this flag followed that setting, every browser reporting it got
     exactly one painted frame and a pre-printed message: the loop
     never started, so nothing ever moved. It stays false, always. */
  var reduceMotion = false;

  /* ---------- xterm 256-colour palette -> css rgb ---------- */
  var RGB = [];
  (function(){
    var base = [[0,0,0],[128,0,0],[0,128,0],[128,128,0],[0,0,128],[128,0,128],[0,128,128],[192,192,192],
                [128,128,128],[255,0,0],[0,255,0],[255,255,0],[0,0,255],[255,0,255],[0,255,255],[255,255,255]];
    var lv = [0,95,135,175,215,255], i, r, g, b;
    for(i=0;i<16;i++) RGB.push(base[i]);
    for(r=0;r<6;r++) for(g=0;g<6;g++) for(b=0;b<6;b++) RGB.push([lv[r],lv[g],lv[b]]);
    for(i=0;i<24;i++){ var v = 8 + 10*i; RGB.push([v,v,v]); }
    for(i=0;i<256;i++) RGB[i] = 'rgb(' + RGB[i][0] + ',' + RGB[i][1] + ',' + RGB[i][2] + ')';
  })();

  /* ---------- seeded rng (the program seeds random.Random(21)) ---------- */
  function makeRng(seed){
    var a = seed >>> 0;
    function next(){
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      random: next,
      uniform: function(lo, hi){ return lo + (hi - lo) * next(); },
      gauss: function(){
        var u = 0, v = 0;
        while(u === 0) u = next();
        while(v === 0) v = next();
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
      },
      choice: function(arr){ return arr[Math.floor(next() * arr.length)]; }
    };
  }

  /* ---------- constants, straight from bouqet.py ---------- */
  var SPIN_SPEED = 0.55, TILT = 0.15, CAM_DIST = 4.0, TYPE_CPS = 18.0;
  var NUM_HEARTS = 22, NUM_PETALS = 30;
  var HEART_CH = '♥';
  var SHADE = '.:-=+*%@', PETAL_SHADE = '.:+*#%', CORE_SHADE = '.:-=+*';
  var PETAL_CHARS = [',', "'", '`', '.'];
  var PIVOT_Y = 0.22, TOP_Y = 1.06, INV_2PI = 1 / (2 * Math.PI), AMBIENT = 0.34;
  var LX = -0.45, LY = 0.6, LZ = 0.66;
  (function(){ var n = Math.sqrt(LX*LX + LY*LY + LZ*LZ); LX /= n; LY /= n; LZ /= n; })();
  var CEN = [0, 0.14, 0], DOME = 0.68, CORE_R = 0.50, NECK = [0, -0.10, 0], STEM_CUT = 0.24;
  var Y0 = -0.80, Y1 = 0.34, R0 = 0.04, R1 = 0.52, KC = (R1 - R0) / (Y1 - Y0), BY = -0.30;
  var ROSE = 0, SUN = 1, DAISY = 2, SAKURA = 3, LILY = 4, TULIP = 5, HYDRA = 6;
  var RADIAL = [1.0, 0.99, 0.98, 1.0, 1.04, 1.10, 0.96];
  var NTAB = 96;

  var DAISY_WHITE = [244,248,251,254,255,231], ASTER = [54,97,103,140,183,189];
  var ROSE_RED = [52,88,125,161,197,204,211], ROSE_BLUSH = [95,132,175,181,217,224,231];
  var ROSE_PEACH = [130,166,172,209,215,216,223], ROSE_LAV = [54,97,103,140,147,183,189];
  var ROSE_CORAL = [88,124,160,166,203,209,216], SUN_PETAL = [130,172,178,214,220,227];
  var SUN_CENTER = [52,58,94,94,130,136], GOLD_CENTER = [94,136,178,214,220];
  var SAKURA_PAL = [132,168,175,211,218,224,231], SAKURA_CENTER = [89,125,162,198,223];
  var LILY_PINK = [89,125,161,205,211,218,225], LILY_WHITE = [138,181,187,224,230,231];
  var LILY_CENTER = [100,136,172,214,220], TULIP_RED = [52,88,124,160,196,203];
  var TULIP_PINK = [132,168,205,211,218,225], TULIP_YELLOW = [136,178,214,220,226,229];
  var TULIP_PURPLE = [54,91,97,134,140,183], BLUE = [61,68,69,75,111,117,153];
  var LAVENDER = [54,55,97,98,134,140,183], GREENS = [22,28,28,34,35,71,77,114];
  var EUCALYPTUS = [22,28,29,35,65,72,107,108,114], CORE_GREEN = [22,22,23,28,29,34];
  var PAPER_PINK = [168,174,211,211,217,217,224], PAPER_LAV = [168,174,183,211,217,224];
  var PAPER_CREAM = [211,217,218,224,225,230], TISSUE = [138,175,181,218,224,225,231];
  var TISSUE_LAV = [97,103,140,147,183,189,225], RIBBON = [124,160,167,197,203,210,217];
  var HEART_PRINT = [197,204,211,218], TWINE = [94,137,180,223], TAG_PAL = [137,180,187,223,230,231];
  var CUT_END = [151,187,230], HEART_COLORS = [161,197,204,205,211,218], PETAL_COLORS = [175,211,217,218,224,225];

  var SPEC = [];
  SPEC[ROSE]   = [0.0, 0.50, 0.0, 0.45, 0, null];
  SPEC[SUN]    = [0.46, 0.50, 0.20, 0.10, 18, SUN_CENTER];
  SPEC[DAISY]  = [0.30, 0.62, 0.15, 0.10, 13, GOLD_CENTER];
  SPEC[SAKURA] = [0.13, 0.56, 0.35, 0.05, 5, SAKURA_CENTER];
  SPEC[LILY]   = [0.15, 0.50, 0.50, 0.10, 6, LILY_CENTER];

  var LEAF_OFFS = [[-0.7,0],[-0.3,-0.45],[-0.3,0],[-0.3,0.45],[0.1,-0.5],[0.1,0],[0.1,0.5],[0.5,0]];

  function fmod1(x){ return x - Math.floor(x); }
  function clamp(x, lo, hi){ return x < lo ? lo : (x > hi ? hi : x); }
  function norm(v){
    var m = Math.sqrt(v[0]*v[0] + v[1]*v[1] + v[2]*v[2]) || 1.0;
    return [v[0]/m, v[1]/m, v[2]/m];
  }
  function cross(a, b){ return [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]]; }
  function basis(axis){
    var helper = Math.abs(axis[1]) < 0.9 ? [0,1,0] : [1,0,0];
    var u = norm(cross(helper, axis));
    return [u, cross(axis, u)];
  }
  function vadd(p, d, k){ return [p[0] + d[0]*k, p[1] + d[1]*k, p[2] + d[2]*k]; }
  function vdist(a, b){
    var dx = a[0]-b[0], dy = a[1]-b[1], dz = a[2]-b[2];
    return Math.sqrt(dx*dx + dy*dy + dz*dz);
  }
  function easeOutBack(x){
    x = clamp(x, 0, 1);
    var c1 = 1.70158, c3 = c1 + 1.0, u = x - 1;
    return 1 + c3*u*u*u + c1*u*u;
  }
  function coneR(y){ return Math.max(R0, R0 + KC * (y - Y0)); }
  function onCone(xo, y, lift){
    var rad = coneR(y);
    var phi = clamp(xo / rad, -1.5, 1.5);
    var sp = Math.sin(phi), cp = Math.cos(phi);
    return [rad * sp, rad * cp + lift, norm([sp, -KC, cp])];
  }
  function palAt(b, pal){ return pal[clamp(Math.floor(b * pal.length), 0, pal.length - 1)]; }
  function rot(v, ca, sa, ct, st){
    var xr = v[0]*ca - v[2]*sa;
    var zr = v[0]*sa + v[2]*ca;
    return [xr, v[1]*ct - zr*st, v[1]*st + zr*ct];
  }

  /* petal outline (reach) and shading (tone) around a flower */
  function makeTables(kind, petals){
    var reach = [], tone = [];
    for(var i=0;i<NTAB;i++){
      var ph = (i + 0.5) / NTAB * 2 * Math.PI;
      var r = 1.0, tn = 0.0;
      if(kind === ROSE){
        r = 0.90 + 0.10 * Math.cos(5 * ph);
      } else if(kind === DAISY || kind === SUN){
        var c = Math.abs(Math.cos(petals * ph / 2));
        r = kind === DAISY ? 0.34 + 0.66 * Math.pow(c, 1.2) : 0.52 + 0.48 * Math.pow(c, 0.7);
        tn = 0.14 * (c - 0.5);
      } else if(kind === SAKURA){
        var pa = fmod1(ph * 5 / (2 * Math.PI));
        r = 0.64 + 0.36 * Math.pow(Math.max(0, Math.sin(Math.PI * pa)), 0.6);
        var dn = Math.abs(pa - 0.5);
        if(dn < 0.07) r -= 0.18 * (1 - dn / 0.07);
        tn = -0.20 * Math.exp(-Math.pow((pa - 0.5) / 0.09, 2));
      } else if(kind === LILY){
        r = 0.28 + 0.72 * Math.pow(Math.abs(Math.cos(3 * ph)), 1.6);
        tn = -0.22 * Math.exp(-Math.pow(Math.sin(3 * ph) / 0.22, 2));
      }
      reach.push(r); tone.push(tn);
    }
    return [reach, tone];
  }

  function Flower(kind, pos, axis, pal, R, seed, delay){
    this.kind = kind; this.pos = pos; this.axis = axis; this.pal = pal; this.R = R;
    this.seed = seed; this.delay = delay;
    var bs = basis(axis);
    this.u = bs[0]; this.v = bs[1];
    var spec = SPEC[kind] || [0.0, 0.5, 0.0, 0.0, 0, null];
    this.cr = spec[0]; this.base = spec[1]; this.slope = spec[2]; this.cup = spec[3]; this.cpal = spec[5];
    var tables = makeTables(kind, spec[4]);
    this.reach = tables[0]; this.tone = tables[1];
  }

  /* ================= build_scene ================= */
  function buildScene(K){
    var rnd = makeRng(21);
    function n1(n){ return Math.max(3, Math.floor(n * K)); }
    var pts = [];
    function P(x, y, z, nx, ny, nz, pal, tone, two, ov, zb){
      pts.push({x:x, y:y, z:z, nx:nx, ny:ny, nz:nz, pal:pal,
                tone: tone || 0, two: two !== false, ov: ov || null, zb: zb || 0});
    }
    /* the bow lives in its own list: it is drawn facing the viewer on
       the front of the cone (see renderFrame), not spun with the rest */
    var bowPts = [];
    function BP(x, y, z, nx, ny, nz, pal, tone, two, ov, zb){
      bowPts.push({x:x, y:y, z:z, nx:nx, ny:ny, nz:nz, pal:pal,
                tone: tone || 0, two: two !== false, ov: ov || null, zb: zb || 0});
    }
    var twoPi = 2 * Math.PI;
    var i, j, k;

    /* the wish list: 8 roses, 2 sunflowers, 3 lilies, 5 sakura,
       5 daisies/asters, 4 tulips, 3 hydrangea */
    var wish = [];
    [ROSE_RED, ROSE_BLUSH, ROSE_PEACH, ROSE_LAV, ROSE_CORAL, ROSE_BLUSH, ROSE_RED, ROSE_PEACH].forEach(function(p){ wish.push([ROSE, p, 0.175]); });
    wish.push([SUN, SUN_PETAL, 0.21]); wish.push([SUN, SUN_PETAL, 0.20]);
    [LILY_PINK, LILY_WHITE, LILY_PINK].forEach(function(p){ wish.push([LILY, p, 0.185]); });
    for(i=0;i<5;i++) wish.push([SAKURA, SAKURA_PAL, 0.135]);
    for(i=0;i<4;i++) wish.push([DAISY, DAISY_WHITE, 0.125]);
    wish.push([DAISY, ASTER, 0.125]);
    [TULIP_RED, TULIP_PINK, TULIP_YELLOW, TULIP_PURPLE].forEach(function(p){ wish.push([TULIP, p, 0.13]); });
    for(i=0;i<3;i++) wish.push([HYDRA, BLUE, 0.11]);

    /* place the flowers on the dome, biggest first, no overlaps */
    var order = wish.map(function(_, idx){ return idx; }).sort(function(a, b){ return wish[b][2] - wish[a][2]; });
    var placed = [], slots = [];
    var shi = Math.sin(86 * Math.PI / 180);
    order.forEach(function(idx){
      var kind = wish[idx][0], pal = wish[idx][1], R = wish[idx][2];
      var slo = Math.sin((kind === TULIP ? 40 : 12) * Math.PI / 180);
      var factor = 0.82, pos = null, d = null;
      for(var attempt=0; attempt<480; attempt++){
        if(attempt && attempt % 80 === 0) factor *= 0.92;
        var s = rnd.uniform(slo, shi);
        var c = Math.sqrt(1 - s*s);
        var az = rnd.uniform(0, twoPi);
        d = [c * Math.cos(az), s, c * Math.sin(az)];
        pos = vadd(CEN, d, DOME * RADIAL[kind] * rnd.uniform(0.97, 1.04));
        var ok = true;
        for(var q=0;q<placed.length;q++){
          if(vdist(pos, placed[q][0]) < factor * (R + placed[q][1])){ ok = false; break; }
        }
        if(ok) break;
      }
      placed.push([pos, R]);
      slots.push([kind, pal, R, pos, d]);
    });
    slots.sort(function(a, b){ return a[4][1] - b[4][1]; });

    /* stems down to the neck, hydrangea clusters, flower objects */
    var flowers = [];
    slots.forEach(function(slot, rank){
      var kind = slot[0], pal = slot[1], R = slot[2], pos = slot[3], d = slot[4];
      var axis = norm([d[0] + rnd.uniform(-0.18, 0.18), d[1] + rnd.uniform(-0.08, 0.20), d[2] + rnd.uniform(-0.18, 0.18)]);
      var base = vadd(pos, axis, -0.03);
      if(base[1] > STEM_CUT){
        var tcut = (base[1] - STEM_CUT) / (base[1] - NECK[1]);
        var ns = n1(22);
        for(j=0;j<ns;j++){
          var tt = tcut * j / (ns - 1);
          P(base[0] + (NECK[0]-base[0])*tt, base[1] + (NECK[1]-base[1])*tt, base[2] + (NECK[2]-base[2])*tt,
            axis[0], 0, axis[2], GREENS, -0.25, true, null, 0);
        }
      }
      if(kind === HYDRA){
        var nh = n1(70);
        for(j=0;j<nh;j++){
          var v = norm([rnd.gauss(), rnd.gauss(), rnd.gauss()]);
          var q = vadd(pos, v, R * rnd.uniform(0.78, 1.0));
          P(q[0], q[1], q[2], v[0], v[1], v[2], BLUE, rnd.uniform(-0.1, 0.12), false, rnd.choice(['*','o','+','*']), 0);
        }
        return;
      }
      /* the stagger is kept tight on purpose: the whole dome is
         fully bloomed in about a second and a half, so the bouquet
         never sits half-formed — on a phone the old wide stagger
         left the top flowers missing for seconds, and the dome
         read as a lopsided blob with the lavender poking above it */
      flowers.push(new Flower(kind, pos, axis, pal, R, rnd.uniform(0, 6.28),
                              0.12 + rank * 0.028 + rnd.uniform(0, 0.05)));
    });

    /* crown cap: a dense shell of extra flower points over the
       dome's top, where the flower discs are thinnest. The discs
       sit on a 0.68 sphere, so their tops curve away from the
       silhouette's crown and the top rows held only a few disc
       edges — a sparse dotted crown over the dense middle, at
       every density. These points sit on a 0.845 sphere (inside
       the 0.88 silhouette ellipse at every spin angle), sampled
       on a golden spiral over the cap (elevation above ~60
       degrees), each in a flower palette, so the crown is packed
       flower texture all the way to its top arc. */
    var CAP_PALS = [ROSE_RED, ROSE_BLUSH, SAKURA_PAL, ROSE_PEACH, DAISY_WHITE, ROSE_CORAL, LILY_PINK, ROSE_LAV];
    var nCap = n1(340);
    for(i=0;i<nCap;i++){
      var yyC = 1.0 - 0.5 * (i + 0.5) / nCap;
      var rrC = Math.sqrt(Math.max(0, 1.0 - yyC * yyC));
      var thC = i * 2.399963 + rnd.uniform(0, 0.35);
      var dC = [rrC * Math.cos(thC), yyC, rrC * Math.sin(thC)];
      var qC = vadd(CEN, dC, 0.845 * rnd.uniform(0.97, 1.0));
      P(qC[0], qC[1], qC[2], dC[0], dC[1], dC[2], CAP_PALS[i % CAP_PALS.length],
        rnd.uniform(-0.06, 0.10), true, null, 0);
    }

    /* eucalyptus sprays with little leaves */
    function leaf(q, e, f, ln, wd, tone){
      var n = norm(cross(e, f));
      for(var li=0; li<LEAF_OFFS.length; li++){
        var a = LEAF_OFFS[li][0], b = LEAF_OFFS[li][1];
        P(q[0] + e[0]*a*ln + f[0]*b*wd, q[1] + e[1]*a*ln + f[1]*b*wd, q[2] + e[2]*a*ln + f[2]*b*wd,
          n[0], n[1], n[2], EUCALYPTUS, tone - 0.10 + 0.10*a - 0.05*Math.abs(b), true, null, 0);
      }
    }
    for(i=0;i<10;i++){
      var az2 = (i + rnd.uniform(0, 0.8)) / 10 * twoPi;
      var c2 = Math.cos(az2), s2 = Math.sin(az2);
      var dd = norm([c2, rnd.uniform(0.15, 0.7), s2]);
      var side = [-s2, 0, c2];
      var bs = [0.30 * c2, 0.27, 0.30 * s2];
      var Ls = rnd.uniform(0.42, 0.58), droop = rnd.uniform(0.10, 0.22);
      var sp = (function(bs, dd, Ls, droop){
        return function(u){ return [bs[0] + dd[0]*Ls*u, bs[1] + dd[1]*Ls*u - droop*u*u, bs[2] + dd[2]*Ls*u]; };
      })(bs, dd, Ls, droop);
      var nst = n1(12);
      for(j=0;j<nst;j++){
        var p = sp(j / (nst - 1));
        P(p[0], p[1], p[2], c2, 0.3, s2, EUCALYPTUS, -0.2, true, null, 0);
      }
      for(k=0;k<6;k++){
        var u = 0.28 + 0.12 * k;
        var pA = sp(u), pB = sp(Math.min(1, u + 0.05));
        var tang = norm([pB[0]-pA[0], pB[1]-pA[1], pB[2]-pA[2]]);
        [-1, 1].forEach(function(sgn){
          var e = norm([tang[0] + side[0]*sgn*0.9, tang[1], tang[2] + side[2]*sgn*0.9]);
          var f = norm(cross(e, [0,1,0]));
          if(f[0] === 0 && f[1] === 0 && f[2] === 0) f = basis(e)[0];
          leaf(vadd(pA, e, 0.03), e, f, 0.062 - 0.012 * k / 5, 0.034, rnd.uniform(-0.08, 0.08));
        });
      }
    }

    /* big leaves */
    for(i=0;i<8;i++){
      var a3 = (i + 0.5) / 8 * twoPi + rnd.uniform(-0.1, 0.1);
      var c3 = Math.cos(a3), s3 = Math.sin(a3);
      var base3 = [0.30 * c3, 0.27, 0.30 * s3];
      var d3 = norm([c3, 0.30 + rnd.uniform(-0.1, 0.15), s3]);
      var side3 = [-s3, 0, c3];
      var n3 = norm(cross(side3, d3));
      var Ll = rnd.uniform(0.30, 0.40), W = 0.075;
      var nu = n1(24), nv = n1(9) | 1;
      for(var ti=0; ti<nu; ti++){
        var tl = ti / (nu - 1);
        var wid = W * Math.sin(Math.PI * Math.pow(tl, 0.85)) * (1 + 0.10 * Math.sin(26 * tl));
        for(var wi=0; wi<nv; wi++){
          var w = wi / (nv - 1) * 2 - 1;
          var rib = wi === Math.floor(nv / 2) ? 0.22 : 0.0;
          P(base3[0] + d3[0]*Ll*tl + side3[0]*wid*w + n3[0]*0.03*w*w,
            base3[1] + d3[1]*Ll*tl - 0.16*tl*tl + n3[1]*0.03*w*w,
            base3[2] + d3[2]*Ll*tl + side3[2]*wid*w + n3[2]*0.03*w*w,
            n3[0], n3[1], n3[2], GREENS, rib - 0.28 - 0.15 * Math.abs(w), true, null, 0);
        }
      }
    }

    /* lavender sprigs — kept tucked into the dome: the tips end at
       or below the dome's own silhouette, so no thin dotted sprig
       streaks float above the flowers the way they did when the
       sprigs reached past the top of the dome */
    for(i=0;i<7;i++){
      var azL = i / 7 * twoPi + rnd.uniform(-0.3, 0.3);
      var el = (42 + rnd.uniform(0, 26)) * Math.PI / 180;
      var dL = [Math.cos(el) * Math.cos(azL), Math.sin(el), Math.cos(el) * Math.sin(azL)];
      var bL = basis(dL), bu = bL[0], bv = bL[1];
      var rEnd = rnd.uniform(0.76, 0.85);
      var nStem = n1(14);
      for(j=0;j<nStem;j++){
        var qL = vadd(CEN, dL, 0.45 + (rEnd * 0.78 - 0.45) * j / (nStem - 1));
        P(qL[0], qL[1], qL[2], dL[0], 0, dL[2], GREENS, -0.1, true, null, 0);
      }
      var nb = n1(16);
      for(j=0;j<nb;j++){
        var rr = rEnd * 0.76 + (rEnd - rEnd * 0.76) * j / (nb - 1);
        for(k=0;k<3;k++){
          var angK = k / 3 * twoPi + j * 1.7;
          var off = 0.013 * (1 - 0.5 * j / nb);
          var q2 = vadd(vadd(vadd(CEN, dL, rr), bu, off * Math.cos(angK)), bv, off * Math.sin(angK));
          P(q2[0], q2[1], q2[2], dL[0], dL[1], dL[2], LAVENDER, rnd.uniform(-0.1, 0.12), false, k ? ';' : ':', 0.01);
        }
      }
    }

    /* the paper wrap cone — dense and bright, so its cone shape
       reads clearly against the dark stage */
    var rings = n1(64);
    for(i=0;i<rings;i++){
      var tw = i / (rings - 1);
      var rw = R0 + (R1 - R0) * tw;
      var cnt = Math.max(10, Math.floor(230 * rw * K));
      for(j=0;j<cnt;j++){
        var ph = (j + rnd.random() * 0.9) / cnt * twoPi;
        var cw = Math.cos(ph), sw = Math.sin(ph);
        var cuff = tw > 0.9;
        var rrw = rw * (1.0 + 0.05 * (0.3 + 0.7 * tw) * Math.sin(7 * ph + 1.3 * tw));
        if(cuff) rrw *= 1.0 + 0.08 * (tw - 0.9) / 0.1;
        var yw = Y0 + (Y1 - Y0) * tw + 0.045 * (Math.abs(Math.sin(5 * ph + 0.3)) - 0.55) * Math.pow(tw, 4);
        var dw = fmod1(ph - (0.7 + 2.1 * tw) + Math.PI + twoPi) - Math.PI;
        var toneW = 0.30 + 0.17 * Math.cos(7 * ph + 1.3 * tw) - 0.06 * (1 - tw);
        var palW;
        if(cuff){ palW = PAPER_PINK; toneW += 0.10; }
        else if(Math.abs(dw) < 0.38){
          palW = PAPER_LAV;
          if(Math.abs(Math.abs(dw) - 0.38) < 0.05) toneW += 0.30;
        } else palW = PAPER_PINK;
        var nw = norm([cw, -KC, sw]);
        P(rrw * cw, yw, rrw * sw, nw[0], nw[1], nw[2], palW, toneW, true, null, 0);
      }
    }

    /* little hearts printed on the wrap */
    for(k=0;k<7;k++){
      var th2 = 0.14 + 0.11 * k;
      var rh = R0 + (R1 - R0) * th2;
      var cntH = Math.max(5, Math.floor(rh * 22 * K));
      for(j=0;j<cntH;j++){
        var phH = (j + 0.5 * (k % 2)) / cntH * twoPi;
        var dH = fmod1(phH - (0.7 + 2.1 * th2) + Math.PI + twoPi) - Math.PI;
        if(Math.abs(dH) < 0.68) continue;
        var cH = Math.cos(phH), sH = Math.sin(phH);
        var rrH = rh * (1.0 + 0.05 * (0.3 + 0.7 * th2) * Math.sin(7 * phH + 1.3 * th2)) * 1.012;
        var nH = norm([cH, -KC, sH]);
        P(rrH * cH, Y0 + (Y1 - Y0) * th2, rrH * sH, nH[0], nH[1], nH[2], HEART_PRINT, 0.55, false, HEART_CH, 0.03);
      }
    }

    /* tissue paper collars sticking out of the top */
    function collar(ya, yb, ra, rb, nrings, kCnt, pal, crink, rimAmp, phase){
      var nr = n1(nrings);
      var slope = (rb - ra) / (yb - ya);
      for(var ci=0; ci<nr; ci++){
        var tc = ci / (nr - 1);
        var rc = ra + (rb - ra) * Math.pow(tc, 0.8);
        var cntC = Math.max(10, Math.floor(kCnt * rc * K));
        for(var cj=0; cj<cntC; cj++){
          var phC = (cj + rnd.random()) / cntC * twoPi;
          var cC = Math.cos(phC), sC = Math.sin(phC);
          var rrC = rc * (1.0 + crink * tc * (Math.sin(9 * phC + 3 * tc + phase) + 0.5 * Math.sin(23 * phC + phase)));
          var yC = ya + (yb - ya) * tc + rimAmp * Math.pow(tc, 3) * (Math.abs(Math.sin(6.5 * phC + phase)) - 0.5);
          var toneC = 0.18 + 0.22 * Math.cos(9 * phC + 3 * tc + phase) + 0.10 * Math.sin(23 * phC) - 0.10 * (1 - tc);
          var nC = norm([cC, -slope * 0.8, sC]);
          P(rrC * cC, yC, rrC * sC, nC[0], nC[1], nC[2], pal, toneC, true, null, 0);
        }
      }
    }
    collar(0.24, 0.45, 0.34, 0.66, 18, 120, TISSUE, 0.07, 0.07, 0.4);
    collar(0.24, 0.56, 0.32, 0.50, 14, 100, TISSUE_LAV, 0.06, 0.06, 2.0);

    /* ribbon band around the cone */
    var br = coneR(BY) + 0.012;
    var nbBand = n1(110);
    for(j=0;j<nbBand;j++){
      var phB = j / nbBand * twoPi;
      var cB = Math.cos(phB), sB = Math.sin(phB);
      [-0.048, -0.024, 0.0, 0.024, 0.048].forEach(function(dy){
        var rrB = br + KC * dy;
        P(rrB * cB, BY + dy, rrB * sB, cB, -0.1, sB, RIBBON,
          0.48 + 0.12 * Math.sin(3 * phB) + (dy === 0.0 ? 0.12 : 0), true, null, 0);
      });
    }

    /* the bow: two big loops and a knot, on the front of the cone —
       collected into bowPts so it is always drawn facing the viewer */
    var k0y = BY, k0z = coneR(BY) + 0.05;
    var e1 = [1, 0, 0], e2 = norm([0, 1, KC]), nB = norm([0, -KC, 1]);
    function bowPt(xx, yy, h){
      return [xx * e1[0] + yy * e2[0] + nB[0] * h,
              k0y + xx * e1[1] + yy * e2[1] + nB[1] * h,
              k0z + xx * e1[2] + yy * e2[2] + nB[2] * h];
    }
    var BL = 0.33, BW = 0.13;
    var nuB = n1(40), nvB = n1(13);
    [-1, 1].forEach(function(sideS){
      var alpha = 0.42;
      var dx2 = sideS * Math.cos(alpha), dy2 = Math.sin(alpha);
      var px2 = -dy2, py2 = dx2;
      for(var iu=0; iu<nuB; iu++){
        var uu = 0.06 + 0.94 * iu / (nuB - 1);
        var wv = BW * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(uu, 0.8))), 0.8) * Math.min(1, 0.35 + uu * 1.2);
        for(var iv=0; iv<nvB; iv++){
          var vv = iv / (nvB - 1) * 2 - 1;
          var xx = dx2 * BL * uu + px2 * wv * vv;
          var yy = dy2 * BL * uu + py2 * wv * vv;
          var toneB = 0.48 - 0.30 * (1 - Math.abs(vv)) * Math.sin(Math.PI * uu) + (Math.abs(vv) > 0.8 ? 0.10 : 0);
          var pb = bowPt(xx, yy, 0.010);
          BP(pb[0], pb[1], pb[2], nB[0], nB[1], nB[2], RIBBON, toneB, true, null, 0.06);
        }
      }
    });
    for(i=0;i<6;i++) for(j=0;j<6;j++){
      var pk = bowPt((i / 5 * 2 - 1) * 0.046, (j / 5 * 2 - 1) * 0.040, 0.020);
      BP(pk[0], pk[1], pk[2], nB[0], nB[1], nB[2], RIBBON, 0.58 - 0.08 * j / 5, true, null, 0.08);
    }

    /* cut stem ends fanning out below the wrap, and the twine rings */
    for(i=0;i<9;i++){
      var aS = i / 9 * twoPi + rnd.uniform(-0.2, 0.2);
      var caS = Math.cos(aS), saS = Math.sin(aS);
      var spread = rnd.uniform(0.02, 0.07);
      var ey = -0.87 - rnd.uniform(0, 0.03);
      var nsS = n1(26);
      for(j=0;j<nsS;j++){
        var tS = j / (nsS - 1);
        var rad = 0.02 + (spread - 0.02) * tS;
        P(rad * caS, (Y0 + 0.04) + (ey - Y0 - 0.04) * tS, rad * saS, caS, 0, saS, GREENS, 0.0, true, null, 0);
      }
      P(spread * caS, ey, spread * saS, caS, -1, saS, CUT_END, 0.2, true, 'o', 0.01);
    }
    [-0.825, -0.84].forEach(function(yy){
      for(j=0;j<24;j++){
        var phT = j / 24 * twoPi;
        P(0.055 * Math.cos(phT), yy, 0.055 * Math.sin(phT), Math.cos(phT), 0, Math.sin(phT), TWINE, 0.25, true, null, 0.02);
      }
    });

    /* baby's breath, sparkles, fireflies, stars */
    var babies = [];
    var nBab = n1(130);
    for(i=0;i<nBab;i++){
      var aB = rnd.random() * twoPi;
      var elB = rnd.uniform(0.15, 1.45);
      var rrBab = rnd.uniform(0.62, 0.88);
      babies.push([rrBab * Math.cos(aB) * Math.cos(elB), CEN[1] + rrBab * Math.sin(elB),
                   rrBab * Math.sin(aB) * Math.cos(elB), rnd.uniform(0, 6.28)]);
    }
    var sparkles = [];
    for(i=0;i<40;i++){
      var aSp = rnd.random() * twoPi;
      var rrSp = rnd.uniform(0.80, 1.05);
      sparkles.push([rrSp * Math.cos(aSp), rnd.uniform(-0.3, 1.0), rrSp * Math.sin(aSp),
                     rnd.uniform(0, 6.28), rnd.uniform(1.5, 4.0)]);
    }
    var flies = [];
    for(i=0;i<12;i++){
      flies.push([rnd.uniform(0.85, 1.15), rnd.uniform(-0.2, 0.9),
                  rnd.uniform(0.6, 1.15) * rnd.choice([-1, 1]), rnd.uniform(0, 6.28)]);
    }
    var stars = [];
    for(i=0;i<70;i++) stars.push([rnd.random(), rnd.random(), rnd.uniform(0, 6.28), rnd.uniform(0.6, 2.2)]);

    return { pts: pts, bowPts: bowPts, flowers: flowers, babies: babies, sparkles: sparkles, flies: flies, stars: stars, K: K };
  }

  /* ================= dynamic_points: swaying ribbon tails + cords,
       and the little tag swinging on its string ================= */
  /* the dynamic points (ribbon tails, cords, swinging tag) are
     rebuilt every frame; they write into a reused object pool
     instead of allocating hundreds of fresh objects per frame,
     which was a steady source of GC jank on phones */
  var dynPool = [], dynLen = 0;
  function dynamicPoints(t, K){
    dynLen = 0;
    function P(x, y, z, nx, ny, nz, pal, tone, two, ov, zb){
      var o = dynPool[dynLen];
      if(!o){ o = {}; dynPool[dynLen] = o; }
      dynLen++;
      o.x = x; o.y = y; o.z = z; o.nx = nx; o.ny = ny; o.nz = nz; o.pal = pal;
      o.tone = tone || 0; o.two = two !== false; o.ov = ov || null; o.zb = zb || 0;
    }
    var i, j;
    var nu = Math.max(8, Math.floor(24 * K)), nv = Math.max(3, Math.floor(5 * K));
    [-1, 1].forEach(function(sideS){
      for(i=0;i<nu;i++){
        var u = i / (nu - 1);
        var sway = 0.035 * Math.sin(t * 1.7 + sideS * 0.9 + u * 2.0) * u;
        var xo = sideS * (0.040 + 0.065 * u) + sway;
        var y = BY - 0.045 - 0.30 * u;
        for(j=0;j<nv;j++){
          var v = j / (nv - 1) * 2 - 1;
          if(u > 1 - 0.14 * (1 - Math.abs(v))) continue;
          var oc = onCone(xo + 0.020 * v, y, 0.016);
          P(oc[0], y, oc[1], oc[2][0], oc[2][1], oc[2][2], RIBBON,
            0.28 + 0.2 * Math.sin(5 * u + sideS) + 0.08 * (1 - Math.abs(v)), true, null, 0.015);
        }
      }
    });
    var nc = Math.max(14, Math.floor(28 * K));
    for(k=0;k<4;k++){
      var sideC = k % 2 === 0 ? -1 : 1;
      var ph0 = k * 1.3;
      for(i=0;i<nc;i++){
        var uc = i / (nc - 1);
        var swayC = 0.03 * Math.sin(t * 1.9 + k) * uc;
        var xoC = sideC * (0.050 + 0.05 * uc + 0.012 * k) + 0.016 * Math.sin(uc * Math.PI * 7 + ph0) * (0.3 + uc) + swayC;
        var yC = BY - 0.05 - (0.20 + 0.03 * k) * uc;
        var ocC = onCone(xoC, yC, 0.018 + 0.018 * Math.cos(uc * Math.PI * 7 + ph0) * uc);
        P(ocC[0], yC, ocC[1], ocC[2][0], ocC[2][1], ocC[2][2], RIBBON, 0.32 + 0.2 * Math.cos(uc * 20 + k), true, null, 0.02);
      }
    }
    var th = 0.16 * Math.sin(t * 1.25);
    var ax = Math.sin(th), ay = -Math.cos(th);
    var px = Math.cos(th), py = Math.sin(th);
    var p0x = 0.0, p0y = BY - 0.02, ls = 0.07;
    var tx = p0x + ax * ls, ty = p0y + ay * ls;
    for(var ks=0; ks<6; ks++){
      var us = ks / 5;
      var ocS = onCone(p0x + ax * ls * us, p0y + ay * ls * us, 0.040);
      P(ocS[0], p0y + ay * ls * us, ocS[1], ocS[2][0], ocS[2][1], ocS[2][2], TWINE, 0.0, true, null, 0.01);
    }
    var hw = 0.050, hh = 0.068;
    var gx = Math.max(5, Math.floor(6 * K)), gy = Math.max(7, Math.floor(8 * K));
    for(i=0;i<gx;i++) for(j=0;j<gy;j++){
      var qx = (i / (gx - 1) * 2 - 1) * hw;
      var qy = j / (gy - 1) * 2 * hh;
      var edge = i === 0 || i === gx - 1 || j === 0 || j === gy - 1;
      var ocT = onCone(tx + px * qx + ax * qy, ty + py * qx + ay * qy, 0.046);
      P(ocT[0], ty + py * qx + ay * qy, ocT[1], ocT[2][0], ocT[2][1], ocT[2][2], TAG_PAL, edge ? 0.0 : 0.26, true, null, 0.02);
    }
    var ocH = onCone(tx + ax * hh, ty + ay * hh, 0.046);
    P(ocH[0], ty + ay * hh, ocH[1], ocH[2][0], ocH[2][1], ocH[2][2], HEART_PRINT, 0.5, false, HEART_CH, 0.06);
    return dynLen;
  }
  var k; /* (loop var shared with dynamicPoints above) */

  /* ================= the renderer ================= */
  var cols = 0, rows = 0, scale = 1, cellW = 8, cellH = 16, fontPx = 13, cssW = 0, cssH = 0;
  var chars = null, colors = null, zbuf = null;
  var scene = null;
  var cam = {ca:1, sa:0, ct:1, st:0, cx:0, cy:0, sxs:1};

  function plot(col, row, z, chCode, color){
    if(row < 0 || row >= rows || col < 0 || col >= cols) return;
    var idx = row * cols + col;
    if(z > zbuf[idx]){ zbuf[idx] = z; chars[idx] = chCode; colors[idx] = color; }
  }
  function project(x, y, z){
    var xr = x * cam.ca - z * cam.sa;
    var zr = x * cam.sa + z * cam.ca;
    var yp = y - PIVOT_Y;
    var yt = yp * cam.ct - zr * cam.st;
    var zt = yp * cam.st + zr * cam.ct;
    var f = CAM_DIST / (CAM_DIST - zt);
    return [Math.floor(cam.cx + xr * f * cam.sxs), Math.floor(cam.cy - yt * f * scale), zt];
  }

  function drawCore(){
    var p = project(CEN[0], CEN[1], CEN[2]);
    var ztC = p[2];
    var f = CAM_DIST / (CAM_DIST - ztC);
    var fx = cam.cx + (CEN[0] * cam.ca - CEN[2] * cam.sa) * f * cam.sxs;
    var fy = cam.cy - ((CEN[1] - PIVOT_Y) * cam.ct - (CEN[0] * cam.sa + CEN[2] * cam.ca) * cam.st) * f * scale;
    var rx = CORE_R * f * cam.sxs, ry = CORE_R * f * scale;
    var r0 = Math.max(0, Math.floor(fy - ry) - 1), r1 = Math.min(rows, Math.floor(fy + ry) + 2);
    var c0 = Math.max(0, Math.floor(fx - rx) - 1), c1 = Math.min(cols, Math.floor(fx + rx) + 2);
    for(var row=r0; row<r1; row++){
      var dy = (row + 0.5 - fy) / ry;
      for(var col=c0; col<c1; col++){
        var dx = (col + 0.5 - fx) / rx;
        var q = dx*dx + dy*dy;
        if(q >= 1.0) continue;
        var nzv = Math.sqrt(1.0 - q);
        var zz = ztC + CORE_R * nzv;
        var idx = row * cols + col;
        if(zz <= zbuf[idx]) continue;
        var oy = -dy * CORE_R, oz = nzv * CORE_R;
        var yw = CEN[1] + oy * cam.ct + oz * cam.st;
        if(yw < 0.27) continue;
        var ox = dx * CORE_R;
        var zr2 = -oy * cam.st + oz * cam.ct;
        var xo = ox * cam.ca + zr2 * cam.sa;
        var zo = -ox * cam.sa + zr2 * cam.ca;
        var h = ((Math.floor((xo + 4) * 20) * 73856093) ^ (Math.floor((yw + 4) * 20) * 19349663) ^ (Math.floor((zo + 4) * 20) * 83492791)) & 7;
        var dot = dx * LX - dy * LY + nzv * LZ;
        var b = clamp(0.30 + 0.35 * Math.max(0, dot) + (h - 3.5) * 0.035, 0, 0.999);
        zbuf[idx] = zz;
        chars[idx] = CORE_SHADE.charCodeAt(Math.floor(b * CORE_SHADE.length));
        colors[idx] = palAt(b, CORE_GREEN);
      }
    }
  }

  function drawPoints(list, n){
    if(n === undefined) n = list.length;
    for(var i=0;i<n;i++){
      var pt = list[i];
      var xr = pt.x * cam.ca - pt.z * cam.sa;
      var zr = pt.x * cam.sa + pt.z * cam.ca;
      var yp = pt.y - PIVOT_Y;
      var yt = yp * cam.ct - zr * cam.st;
      var zt = yp * cam.st + zr * cam.ct;
      var f = CAM_DIST / (CAM_DIST - zt);
      var col = Math.floor(cam.cx + xr * f * cam.sxs);
      var row = Math.floor(cam.cy - yt * f * scale);
      if(row < 0 || row >= rows || col < 0 || col >= cols) continue;
      var zz = zt + pt.zb;
      var idx = row * cols + col;
      if(zz <= zbuf[idx]) continue;
      var nxr = pt.nx * cam.ca - pt.nz * cam.sa;
      var nzr = pt.nx * cam.sa + pt.nz * cam.ca;
      var nyt = pt.ny * cam.ct - nzr * cam.st;
      var nzt = pt.ny * cam.st + nzr * cam.ct;
      var dot = nxr * LX + nyt * LY + nzt * LZ;
      if(pt.two && dot < 0) dot = -dot * 0.55;
      var b = clamp(AMBIENT + 0.70 * (dot > 0 ? dot : 0) + pt.tone, 0, 0.999);
      zbuf[idx] = zz;
      chars[idx] = pt.ov ? pt.ov.charCodeAt(0) : SHADE.charCodeAt(Math.floor(b * SHADE.length));
      colors[idx] = palAt(b, pt.pal);
    }
  }

  function rasterFlower(fl, g, t){
    var pos = fl.pos;
    var xr = pos[0] * cam.ca - pos[2] * cam.sa;
    var zr = pos[0] * cam.sa + pos[2] * cam.ca;
    var yp = pos[1] - PIVOT_Y;
    var yt = yp * cam.ct - zr * cam.st;
    var zt = yp * cam.st + zr * cam.ct;
    var f = CAM_DIST / (CAM_DIST - zt);
    var fx = cam.cx + xr * f * cam.sxs;
    var fy = cam.cy - yt * f * scale;
    var R = fl.R * g * (1.0 + 0.03 * Math.sin(t * 1.6 + fl.seed));
    var dim = -0.4 * (1.0 - clamp((zt + 0.6) / 1.2, 0, 1));
    var pal = fl.pal, npal = pal.length;
    var Rx = R * f * cam.sxs, Ry = R * f * scale;
    var PS = PETAL_SHADE, NP = PS.length;
    var row, col, idx;

    if(fl.kind === TULIP){
      var rxT = Rx * 0.8, ryT = Ry * 1.35;
      if(ryT < 0.5) return;
      var r0 = Math.max(0, Math.floor(fy - ryT) - 1), r1 = Math.min(rows, Math.floor(fy + ryT) + 2);
      var c0 = Math.max(0, Math.floor(fx - rxT) - 1), c1 = Math.min(cols, Math.floor(fx + rxT) + 2);
      for(row=r0; row<r1; row++){
        var dy = (row + 0.5 - fy) / ryT;
        var v = (1 - dy) / 2;
        if(v < 0 || v > 1) continue;
        var hw = 0.62 * Math.sin(Math.PI * 0.5 * Math.min(1, v * 1.5 + 0.05));
        if(hw <= 0) continue;
        for(col=c0; col<c1; col++){
          var dx = (col + 0.5 - fx) / rxT;
          if(Math.abs(dx) > hw) continue;
          var xn = dx / hw;
          if(v > 0.72 + 0.28 * Math.pow(Math.cos(1.5 * Math.PI * xn), 2)) continue;
          idx = row * cols + col;
          if(zt + 0.03 <= zbuf[idx]) continue;
          var seam = (Math.abs(Math.abs(xn) - 0.33) < 0.12 && v > 0.3) ? -0.25 : 0.0;
          var rim = (Math.abs(xn) > 0.84 || v < 0.06) ? -0.25 : 0.0;
          var bT = clamp(0.52 - 0.3 * xn + 0.1 * v + seam + rim + dim, 0, 0.999);
          zbuf[idx] = zt + 0.03;
          chars[idx] = PS.charCodeAt(Math.floor(bT * NP));
          colors[idx] = palAt(bT, pal);
        }
      }
      return;
    }

    var ur = rot(fl.u, cam.ca, cam.sa, cam.ct, cam.st);
    var vr = rot(fl.v, cam.ca, cam.sa, cam.ct, cam.st);
    var ar = rot(fl.axis, cam.ca, cam.sa, cam.ct, cam.st);
    var m11 = ur[0] * Rx, m12 = vr[0] * Rx, m21 = -ur[1] * Ry, m22 = -vr[1] * Ry;
    var big = Math.max(Math.abs(m11), Math.abs(m12), Math.abs(m21), Math.abs(m22));
    if(big < 0.55){
      var cc = Math.floor(fx), cr0 = Math.floor(fy);
      if(cr0 >= 0 && cr0 < rows && cc >= 0 && cc < cols){
        idx = cr0 * cols + cc;
        if(zt > zbuf[idx] && big > 0.05){
          zbuf[idx] = zt;
          chars[idx] = 111; /* 'o' */
          colors[idx] = GREENS[GREENS.length - 1];
        }
      }
      return;
    }
    var det = m11 * m22 - m12 * m21;
    var thr = 0.55 * big;
    if(Math.abs(det) < thr) det = det >= 0 ? thr : -thr;
    var inv = 1.0 / det;
    var ex = Math.hypot(m11, m12), ey = Math.hypot(m21, m22);
    var back = ar[2] < -0.08;
    var bl = 0.20 * (ar[0] * LX + ar[1] * LY + ar[2] * LZ);
    var kz = R * fl.cup * ar[2];
    var off = (fl.seed + t * 0.3 + (1.0 - Math.min(g, 1.0)) * 2.5) * INV_2PI;
    var cr = fl.cr, base = fl.base, slope = fl.slope;
    var reach = fl.reach, ftone = fl.tone, cpal = fl.cpal;
    var ncp = cpal ? cpal.length : 1;
    var rr0 = Math.max(0, Math.floor(fy - ey) - 1), rr1 = Math.min(rows, Math.floor(fy + ey) + 2);
    var cc0 = Math.max(0, Math.floor(fx - ex) - 1), cc1 = Math.min(cols, Math.floor(fx + ex) + 2);
    for(row=rr0; row<rr1; row++){
      var sy = row + 0.5 - fy;
      var shy = -0.26 * sy / ey;
      for(col=cc0; col<cc1; col++){
        var sx = col + 0.5 - fx;
        var a = (m22 * sx - m12 * sy) * inv;
        var b2 = (m11 * sy - m21 * sx) * inv;
        var s2 = a * a + b2 * b2;
        if(s2 > 1.0) continue;
        var zc = zt + R * (a * ur[2] + b2 * vr[2]) + kz * (1.0 - s2);
        idx = row * cols + col;
        if(zc <= zbuf[idx]) continue;
        var s = Math.sqrt(s2);
        var u01 = Math.atan2(b2, a) * INV_2PI + off;
        var ti = Math.floor(fmod1(u01) * NTAB);
        if(ti >= NTAB) ti = NTAB - 1;
        var rch = reach[ti];
        if(s > rch) continue;
        var sh = shy - 0.20 * sx / ex;
        var b, ch, color;
        if(back){
          if(s < 0.5){
            b = clamp(0.30 + sh + dim * 0.5, 0, 0.999);
            ch = 37; /* '%' */
            color = palAt(b, GREENS);
          } else {
            b = clamp(0.30 + sh + dim - (s > rch - 0.10 ? 0.2 : 0.0), 0, 0.999);
            ch = PS.charCodeAt(Math.floor(b * NP));
            color = palAt(b, pal);
          }
        } else if(fl.kind === ROSE){
          var sw = fmod1(s * 2.4 - u01);
          b = base + sh + bl + dim;
          if(sw < 0.22) b -= 0.30;
          else if(sw > 0.82) b += 0.16;
          if(s < 0.14) b -= 0.22;
          else if(s > rch - 0.10) b -= 0.28;
          b = clamp(b, 0, 0.999);
          ch = PS.charCodeAt(Math.floor(b * NP));
          color = palAt(b, pal);
        } else if(s < cr){
          if(fl.kind === SUN){
            var chk = (Math.floor(s * 9.0) + Math.floor(fmod1(u01) * 23.0)) & 1;
            b = clamp(0.30 + 0.38 * chk + 0.5 * sh + 0.5 * bl + 0.5 * dim, 0, 0.999);
            ch = chk ? 64 : 111; /* '@' / 'o' */
          } else {
            b = clamp(0.55 + 1.5 * sh + dim, 0, 0.999);
            ch = s < cr * 0.55 ? 64 : 111;
          }
          color = cpal[Math.floor(b * ncp)];
        } else {
          b = base + sh + ftone[ti] + bl + dim + slope * (s - 0.5);
          if(s > rch - 0.10) b -= 0.25;
          b = clamp(b, 0, 0.999);
          ch = PS.charCodeAt(Math.floor(b * NP));
          color = palAt(b, pal);
        }
        zbuf[idx] = zc;
        chars[idx] = ch;
        colors[idx] = color;
      }
    }
  }

  /* ================= dome silhouette enforcement =================
     The dome's outline is guaranteed BY CONSTRUCTION, not filtered
     out of the 3D scatter afterwards:
       1. paintDomeBase (below) lays a SOLID silhouette first, every
          frame after the bloom: every cell inside the bouquet
          silhouette (dome arc on top, tucked underside, then the
          wrap cone to its tip — see silHalfW) is filled with a
          dense character and colour from a deterministic per-cell
          pattern, at a z below every real scene point. The top
          edge of that fill IS the dome's arc, so the crown is one
          solid rounded arc at HD, 4K and 8K alike, and the cone
          is guaranteed by the matching paper fill beside it.
       2. The 3D scene is drawn over the base — real points always
          win the z-test against it, so the bouquet keeps its real
          texture, and the flowers rotate INSIDE the silhouette.
       3. enforceSilhouette then ERASES every bouquet cell outside
          that silhouette: lavender tips, eucalyptus and leaf
          points, edge-on flower discs, baby's breath, sparkles —
          whatever the spin swings past the bouquet's edge is
          clipped.
       4. guaranteeDome re-checks every cell inside the ellipse and
          rewrites any cell the scatter left empty, showing a sky
          star, or carrying a faint glyph from the same pattern, so
          no gap, dotted row or '=' streak can survive in the dome.
     The ellipse is the projection of the dome's centre, which sits
     on the spin axis, so the silhouette is identical at every spin
     angle: no flat sides, no flat bottom, no lopsided outline.
     Background stars (z far below zero) are exempt from the erase:
     they are sky, not bouquet. After the falling hearts and petals
     are plotted (in front of everything, at z = 1e6), repairCrown
     restamps any crown cell they overwrote, and a final pass,
     cleanSky, erases anything that is not a sky star from the rows
     above the dome's top edge, over the dome's span. */
  /* the bouquet silhouette, in world units: the half-width of the
     whole bouquet at a normalised height dyN (0 = dome centre,
     -1 = dome top, +1 = the old ellipse's bottom). Above the
     shoulder (dyN <= 0.10) it is the dome ellipse's own arc. Below
     the shoulder the outline TUCKS IN along a smooth underside
     curve and lands on the paper wrap cone, then follows the cone
     down to its tip; below the tip a narrow corridor remains for
     the cut stem ends, the twine and the ribbon-tail tips. The
     full ellipse this replaces ran flower texture down both sides
     of the cone to below the cone's own tip, so the settled
     bouquet read as a round ball with a V notch where the cone
     should have been: the cone (radius <= 0.52, tip at Y0) is
     narrower than the 0.88 ball at every height and could never
     emerge from inside it. This profile is a pure function of
     height — the dome centre sits on the spin axis and the cone
     is a surface of revolution — so the outline is identical at
     every spin angle, spinning or paused. */
  var TIP_DYN = (CEN[1] - Y0) / 0.88; /* dyN of the cone tip: 1.068 */
  function silHalfW(dyN){
    if(dyN <= 0.10){
      var q = 1 - dyN * dyN;
      return q > 0 ? 0.88 * Math.sqrt(q) : 0;
    }
    var yw = CEN[1] - 0.88 * dyN;
    if(yw >= Y0){
      /* the underside tucks in FAST — the blend from the dome's
         shoulder to the cone's own width completes by dyN 0.34,
         not at the tip. The old blend spread the tuck over the
         cone's whole length, so the silhouette stayed wide and
         flower-filled almost to the tip and the paper cone never
         emerged: the settled bouquet read as a ball over a thin
         stem column. Now the outline lands on the cone early and
         then follows coneR down the cone's full length, so the
         long pink paper cone — tapering to its tip — IS the
         outline for most of its length, at every spin angle. */
      var t = clamp((dyN - 0.10) / 0.24, 0, 1);
      var coneW = coneR(yw) + 0.05;
      var shoulderW = 0.88 * Math.sqrt(1 - 0.10 * 0.10);
      var u = 1 - t;
      return coneW + (shoulderW - coneW) * u * u;
    }
    return 0.16;
  }
    function domeGeom(){
    var xrC = CEN[0] * cam.ca - CEN[2] * cam.sa;
    var zrC = CEN[0] * cam.sa + CEN[2] * cam.ca;
    var ypC = CEN[1] - PIVOT_Y;
    var ytC = ypC * cam.ct - zrC * cam.st;
    var ztC = ypC * cam.st + zrC * cam.ct;
    var fC = CAM_DIST / (CAM_DIST - ztC);
    return { fx: cam.cx + xrC * fC * cam.sxs, fy: cam.cy - ytC * fC * scale,
             rx: 0.88 * fC * cam.sxs, ry: 0.88 * fC * scale };
  }
  function enforceSilhouette(t){
    var g = domeGeom();
    for(var row = 0; row < rows; row++){
      var dyN = (row + 0.5 - g.fy) / g.ry;
      var half = silHalfW(dyN) * (g.rx / 0.88);
      /* the crown gets almost no slack: a stray lavender tip or
         sparkle sitting a cell past the arc is exactly the dotted
         fringe that used to stand above the dome's top edge */
      var slack = dyN < -0.55 ? 0.15 : 0.6;
      for(var col = 0; col < cols; col++){
        var idx = row * cols + col;
        if(chars[idx] === 32) continue;
        if(zbuf[idx] < -10) continue; /* a background star: not bouquet */
        if(Math.abs(col + 0.5 - g.fx) > half + slack){
          chars[idx] = 32; colors[idx] = 0; zbuf[idx] = -1e9;
        }
      }
    }
  }
  /* ================= the dome silhouette, by construction =================
     DOME_PALS / domePattern: a deterministic per-cell flower
     texture — solid glyphs only ('%', '*', '#', '+', '@'; never
     '.', ':', '-', '=' or the petal specks, whose faintness is
     exactly what read as dotted scatter on the crown), each cell
     coloured from a real flower palette at a healthy brightness.
     The same (row, col) always yields the same glyph and colour,
     so the fill is stable from frame to frame — no shimmer.
     inDomeFill is the flower fill region: the dome ellipse down
     to its shoulder, then the tucked underside shoulders down to
     the cone tip — never the cone's own core, which the paper
     fill (inConeFill) guarantees instead, so the dome sits ON
     the wrap cone instead of swallowing it. */
  var DOME_PALS = [ROSE_RED, ROSE_BLUSH, SAKURA_PAL, ROSE_PEACH, DAISY_WHITE, ROSE_CORAL, LILY_PINK, ROSE_LAV, ASTER, SUN_PETAL, TULIP_PINK];
  function domePattern(row, col){
    var h = Math.imul(row + 101, 374761393) + Math.imul(col + 57, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    var u = (h >>> 0) / 4294967296;
    var u2 = ((h >>> 8) & 1023) / 1024;
    var u3 = ((h >>> 20) & 255) / 256;
    var ch = u < 0.42 ? 37 : (u < 0.66 ? 42 : (u < 0.82 ? 35 : (u < 0.93 ? 43 : 64)));
    var pal = DOME_PALS[Math.floor(u2 * DOME_PALS.length) % DOME_PALS.length];
    return [ch, palAt(0.50 + 0.44 * u3, pal)];
  }
  function inDomeFill(dxN, dyN){
    if(dyN <= 0.10) return dxN * dxN + dyN * dyN <= 0.999;
    if(dyN > TIP_DYN) return false;
    var dxW = dxN * 0.88;
    if(Math.abs(dxW) > silHalfW(dyN)) return false;
    /* the underside shoulders take the flower fill; the core,
       where the wrap cone runs, is left to the paper fill */
    return Math.abs(dxW) > coneR(CEN[1] - 0.88 * dyN) + 0.02;
  }
  /* the paper wrap's guaranteed region: the cone's own trapezoid,
     from just below the dome's equator to just past its tip.
     paintConeBase lays a paper-pattern base here and
     guaranteeCone re-fills any gap, so the cone — with the ribbon
     band and bow the scene draws on its front — is solid in the
     settled state every frame, not only mid-bloom. */
  function inConeFill(dxN, dyN){
    var yw = CEN[1] - 0.88 * dyN;
    if(yw > 0.10 || yw < Y0 - 0.02) return false;
    return Math.abs(dxN * 0.88) <= coneR(Math.max(yw, Y0)) + 0.055;
  }
  /* the paper pattern: same deterministic per-cell hash as the
     dome pattern, coloured from the wrap's own palettes (mostly
     the pink, some cream and lavender), so a filled cell is
     indistinguishable from the cone's real paper points */
  var CONE_PALS = [PAPER_PINK, PAPER_PINK, PAPER_PINK, PAPER_PINK, PAPER_PINK, PAPER_PINK, PAPER_LAV, PAPER_PINK];
  function conePattern(row, col){
    var h = Math.imul(row + 313, 374761393) + Math.imul(col + 149, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    var u = (h >>> 0) / 4294967296;
    var u2 = ((h >>> 8) & 1023) / 1024;
    var u3 = ((h >>> 20) & 255) / 256;
    var ch = u < 0.42 ? 37 : (u < 0.66 ? 42 : (u < 0.82 ? 35 : (u < 0.93 ? 43 : 64)));
    var pal = CONE_PALS[Math.floor(u2 * CONE_PALS.length) % CONE_PALS.length];
    return [ch, palAt(0.55 + 0.42 * u3, pal)];
  }
  /* the crown pattern: the dome pattern restricted to its
     densest glyphs and brightest flower colours, used for the
     top band of the dome, where even a solid glyph in a dark
     colour (a deep green, a sunflower centre) reads as a gap
     against the black sky */
  var CROWN_PALS = [ROSE_RED, ROSE_BLUSH, SAKURA_PAL, ROSE_PEACH, DAISY_WHITE, ROSE_CORAL, LILY_PINK];
  function crownPattern(row, col){
    var h = Math.imul(row + 101, 374761393) + Math.imul(col + 57, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    var u = (h >>> 0) / 4294967296;
    var u2 = ((h >>> 8) & 1023) / 1024;
    var u3 = ((h >>> 20) & 255) / 256;
    var ch = u < 0.45 ? 64 : (u < 0.75 ? 37 : (u < 0.92 ? 35 : 42));
    var pal = CROWN_PALS[Math.floor(u2 * CROWN_PALS.length) % CROWN_PALS.length];
    return [ch, palAt(0.62 + 0.36 * u3, pal)];
  }
  /* perceived brightness of a palette colour, from the engine's
     own RGB table, computed once and cached */
  var LUMTAB = null;
  function lumOf(idx){
    if(!LUMTAB){
      LUMTAB = [];
      for(var j = 0; j < RGB.length; j++){
        var m = /(\d+),(\d+),(\d+)/.exec(RGB[j]);
        LUMTAB.push(m ? (0.299 * (+m[1]) + 0.587 * (+m[2]) + 0.114 * (+m[3])) : 255);
      }
    }
    return LUMTAB[idx] || 0;
  }
  /* step 1: the solid silhouette, painted before anything else in
     the bouquet. Its z (-5) sits above the sky stars (-80) and
     below every real scene point (zt is within about +/-1.2), so
     the whole 3D scene draws over it and only the cells the
     scatter cannot reach keep the pattern — above all the crown
     rows, where the flower discs curve away from the silhouette
     and used to leave a sparse dotted arc. */
  function paintDomeBase(){
    var g = domeGeom();
    var r0 = Math.max(0, Math.floor(g.fy - g.ry) - 1), r1 = Math.min(rows, Math.ceil(g.fy + g.ry) + 1);
    var c0 = Math.max(0, Math.floor(g.fx - g.rx) - 1), c1 = Math.min(cols, Math.ceil(g.fx + g.rx) + 1);
    for(var row = r0; row < r1; row++){
      var dyN = (row + 0.5 - g.fy) / g.ry;
      for(var col = c0; col < c1; col++){
        var dxN = (col + 0.5 - g.fx) / g.rx;
        if(!inDomeFill(dxN, dyN)) continue;
        var idx = row * cols + col;
        var pat = dyN < -0.5 ? crownPattern(row, col) : domePattern(row, col);
        chars[idx] = pat[0];
        colors[idx] = pat[1];
        zbuf[idx] = -5;
      }
    }
  }
  /* the same solid base for the paper wrap, painted right after
     the dome base (so the paper wins the thin rim where the two
     regions overlap): every cell of the cone's trapezoid gets a
     paper character at the same z, under every real cone point,
     so the cone reads solid even where its own points thin out
     toward the tip */
  function paintConeBase(){
    var g = domeGeom();
    /* the long cone's tip sits at fy + TIP_DYN * ry, BELOW the old
       ellipse's bottom (fy + ry), so the row range extends past it */
    var r0 = Math.max(0, Math.floor(g.fy - g.ry) - 1), r1 = Math.min(rows, Math.ceil(g.fy + g.ry * (TIP_DYN + 0.08)) + 1);
    var c0 = Math.max(0, Math.floor(g.fx - g.rx) - 1), c1 = Math.min(cols, Math.ceil(g.fx + g.rx) + 1);
    for(var row = r0; row < r1; row++){
      var dyN = (row + 0.5 - g.fy) / g.ry;
      for(var col = c0; col < c1; col++){
        var dxN = (col + 0.5 - g.fx) / g.rx;
        if(!inConeFill(dxN, dyN)) continue;
        var idx = row * cols + col;
        var pat = conePattern(row, col);
        chars[idx] = pat[0];
        colors[idx] = pat[1];
        zbuf[idx] = -5;
      }
    }
  }
  /* step 4: the guarantee. Every cell in the fill region must end
     the frame as a solid flower cell: a real solid bouquet glyph
     stays exactly as drawn; a faint glyph ('.', ':', ';', '-',
     '=', ',', quotes, specks — the characters that made even a
     gap-free row read as dotted scatter, and whose horizontal
     runs were the '=====' streaks) is upgraded to a solid glyph
     in its OWN colour; an empty cell or a sky star showing
     through takes the pattern's glyph and colour. After this
     pass the dome's top edge is the ellipse's own arc, solid
     across, at every spin angle. */
  function guaranteeDome(){
    var g = domeGeom();
    for(var row = 0; row < rows; row++){
      var dyN = (row + 0.5 - g.fy) / g.ry;
      if(dyN < -1.02 || dyN > TIP_DYN + 0.02) continue;
      for(var col = 0; col < cols; col++){
        var dxN = (col + 0.5 - g.fx) / g.rx;
        if(!inDomeFill(dxN, dyN)) continue;
        var idx = row * cols + col;
        var ch = chars[idx];
        var faint = (ch === 46 || ch === 58 || ch === 59 || ch === 45 || ch === 61 ||
                     ch === 44 || ch === 39 || ch === 96 || ch === 183);
        var crown = dyN < -0.5;
        /* in the crown band a cell only counts as solid if it is
           bright as well as dense: a '%' in a near-black green or
           a dark flower centre is a hole to the eye, and the peak
           rows are only a few cells wide, so one dark cell there
           breaks the arc. Dark crown cells are rewritten with
           the bright crown pattern, glyph and colour alike. */
        if(ch !== 32 && zbuf[idx] > -10 && !faint && !(crown && lumOf(colors[idx]) < 120)) continue;
        var pat = crown ? crownPattern(row, col) : domePattern(row, col);
        chars[idx] = pat[0];
        if(crown || ch === 32 || zbuf[idx] <= -10) colors[idx] = pat[1];
        if(zbuf[idx] <= -10) zbuf[idx] = -5;
      }
    }
  }
  /* the cone's guarantee, mirroring guaranteeDome: every cell in
     the wrap's trapezoid must end the frame as a solid paper
     cell. A real solid point (a cone point, the ribbon band, a
     stem crossing in front) stays exactly as drawn; a faint
     glyph is upgraded to a solid one in its own colour; an
     empty cell, a sky star, or a cell still owned by the dome's
     pattern base takes the paper pattern. Runs after
     guaranteeDome, so the paper claims the overlap rim. */
  function guaranteeCone(){
    var g = domeGeom();
    for(var row = 0; row < rows; row++){
      var dyN = (row + 0.5 - g.fy) / g.ry;
      if(dyN < -0.1 || dyN > TIP_DYN + 0.05) continue;
      for(var col = 0; col < cols; col++){
        var dxN = (col + 0.5 - g.fx) / g.rx;
        if(!inConeFill(dxN, dyN)) continue;
        var idx = row * cols + col;
        var ch = chars[idx];
        var faint = (ch === 46 || ch === 58 || ch === 59 || ch === 45 || ch === 61 ||
                     ch === 44 || ch === 39 || ch === 96 || ch === 183);
        var real = ch !== 32 && zbuf[idx] > -10 && zbuf[idx] !== -5;
        if(real && !faint) continue;
        var pat = conePattern(row, col);
        chars[idx] = pat[0];
        if(!real) colors[idx] = pat[1];
        if(zbuf[idx] <= -10) zbuf[idx] = -5;
      }
    }
  }
  /* the ribbon guarantee: the band and the bow, painted LAST among
     the guarantees, in the cone's own front-view coordinates — the
     same (dxW, yw) space inConeFill uses, which is spin-independent
     because the cone is a surface of revolution and the bow is
     pinned to its front. The scene's own ribbon points are only
     ~2 rows tall for the band and are the same pink as the paper
     around them, so in the rendered frame the band vanished into
     the cone and the bow into the noise. This pass stamps the band
     (a wide solid deep-red strip across the full cone at BY), the
     bow (two big solid loops resting on the band, their centres
     shaded deep where the ribbon folds, and a bright knot sitting
     clearly above the band between them) and two tails hanging
     below the band down the cone front, all in ribbon reds that
     contrast strongly with the pink paper, over whatever the
     scatter left there — big enough to read as band, bow and
     tails at the rendered size, in the settled state every frame,
     spinning or paused. */
  function ribbonPattern(row, col, kind){
    var h = Math.imul(row + 719, 374761393) + Math.imul(col + 271, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    var u = (h >>> 0) / 4294967296;
    var u2 = ((h >>> 8) & 1023) / 1024;
    /* Ribbon reds taken straight from the ribbon palette as raw
       indices — NOT palAt at paper brightness. The first stamp
       used the palette's bright end, the same light pinks and
       peaches as the paper itself, and in the rendered capture
       the band and bow blended straight into the cone. So the
       parts are shaded like a real ribbon against the wrap's
       pink paper (palette indices 211-224, clear-to-light
       pinks): the BAND is the deepest red (88 / 124 / 160), the
       bow's LOOPS and TAILS a mid red (160 / 167) — kept clear of
       the knot's reds, or the knot drowns in the loops — the KNOT
       the brightest (197 / 203 / 204), and each loop's centre a
       deep shadow red (88 / 124) where the ribbon folds in. Four
       distinct values, so band, loops, knot and tails can all be
       told apart at rendered size. (Palette indices are cube
       coordinates, not shades of one hue: 166 here would be
       (215,95,0), an orange, and 209 a salmon — both avoided.) */
    var sets = [[88, 124, 124, 160], [160, 167, 167, 160], [197, 203, 204, 203], [160, 167, 160, 167], [88, 124, 160, 124]];
    var set = sets[kind] || sets[0];
    var ch = kind === 2 ? 64 : (u < 0.62 ? 64 : 37);
    return [ch, set[Math.floor(u2 * set.length) % set.length]];
  }
  /* which ribbon part, if any, owns the front-view cell (dxW, yw):
     0 band, 1 loop, 2 knot, 3 tail, 4 loop fold. The parts are laid
     out so each one reads on its own at rendered size: the band is
     a WIDE solid strip across the full cone at BY (0.28 tall, a
     touch wider than the cone itself, the way a wrapped ribbon
     overlaps the paper); the bow's two loops are big solid ellipses
     resting on the band's top edge (centred at BY + 0.32, 0.44 wide
     and 0.32 tall each — WIDER than the band, so the bow's outline
     steps out past it instead of merging into one red rectangle),
     their centres shaded deep red where the ribbon folds in — NOT
     left as paper holes, which at this scale broke the loops into
     unreadable rings; the knot is a bright block sitting clearly
     ABOVE the band, in the gap between the loops; and the two tails
     hang below the band down the cone front as NARROW strips close
     to the centre, so the pink paper still frames them on the
     narrowing cone — the first wide tails covered the whole lower
     cone and it read red, not pink, below the band. Earlier stamps
     also failed by size, not by presence: a ~3-row band and ~2-row
     ring loops rendered as one red smudge of flower characters. */
  function ribbonKind(dxW, yw){
    var kind = -1;
    if(Math.abs(yw - BY) <= 0.14 && Math.abs(dxW) <= coneR(Math.max(yw, Y0)) + 0.06) kind = 0;
    if(yw < BY - 0.14 && yw >= BY - 0.50){
      var dropT = (BY - 0.14) - yw;
      var tc = 0.045 + dropT * 0.13;
      if(Math.abs(Math.abs(dxW) - tc) <= 0.045 && Math.abs(dxW) <= coneR(Math.max(yw, Y0)) + 0.06) kind = 3;
    }
    var exL = (dxW + 0.230) / 0.220, exR = (dxW - 0.230) / 0.220;
    var eyL = (yw - (BY + 0.320)) / 0.160;
    var qLoop = Math.min(exL * exL + eyL * eyL, exR * exR + eyL * eyL);
    if(qLoop <= 1.0) kind = qLoop < 0.28 ? 4 : 1;
    if(Math.abs(dxW) <= 0.085 && Math.abs(yw - (BY + 0.320)) <= 0.100) kind = 2;
    return kind;
  }
  function guaranteeRibbon(){
    var g = domeGeom();
    for(var row = 0; row < rows; row++){
      var dyN = (row + 0.5 - g.fy) / g.ry;
      var yw = CEN[1] - 0.88 * dyN;
      if(yw > BY + 0.50 || yw < BY - 0.52) continue;
      for(var col = 0; col < cols; col++){
        var dxW = (col + 0.5 - g.fx) / g.rx * 0.88;
        var kind = ribbonKind(dxW, yw);
        if(kind < 0) continue;
        var idx = row * cols + col;
        var pat = ribbonPattern(row, col, kind);
        chars[idx] = pat[0];
        colors[idx] = pat[1];
        if(zbuf[idx] < -4) zbuf[idx] = -4;
      }
    }
  }
  /* the ribbon's own repair, run with repairCrown after the
     particles: a falling petal speck ('.', ',', a quote) plotted at
     z = 1e6 punched a visible hole in the band or a loop. Any
     ribbon cell carrying a petal glyph is restamped. (Hearts are
     left alone — a heart resting on the ribbon reads as one of the
     page's falling hearts, not as damage.) */
  function repairRibbon(){
    var g = domeGeom();
    for(var row = 0; row < rows; row++){
      var dyN = (row + 0.5 - g.fy) / g.ry;
      var yw = CEN[1] - 0.88 * dyN;
      if(yw > BY + 0.50 || yw < BY - 0.52) continue;
      for(var col = 0; col < cols; col++){
        var idx = row * cols + col;
        var ch = chars[idx];
        if(ch !== 46 && ch !== 44 && ch !== 39 && ch !== 96) continue;
        var kind = ribbonKind((col + 0.5 - g.fx) / g.rx * 0.88, yw);
        if(kind < 0) continue;
        var pat = ribbonPattern(row, col, kind);
        chars[idx] = pat[0];
        colors[idx] = pat[1];
      }
    }
  }
  /* final crown repair, run AFTER the falling hearts and petals
     are plotted: those particles are drawn at z = 1e6, in front of
     everything, so a petal speck or a heart landing on the crown
     overwrote a solid bright cell at the very end of the frame and
     the peak still rendered as broken strings even though every
     earlier pass had left it solid. Any cell in the crown band
     that is not already a solid bright glyph — empty, a sky star
     showing through, a faint glyph, a petal speck, a heart, or a
     dark solid — is restamped with the bright crown pattern, so
     the peak ends every frame as one solid rounded arc. */
  function repairCrown(){
    var g = domeGeom();
    for(var row = 0; row < rows; row++){
      var dyN = (row + 0.5 - g.fy) / g.ry;
      if(dyN < -1.03 || dyN > -0.50) continue;
      for(var col = 0; col < cols; col++){
        var dxN = (col + 0.5 - g.fx) / g.rx;
        if(dxN * dxN + dyN * dyN > 0.999) continue;
        var idx = row * cols + col;
        var ch = chars[idx];
        var faint = (ch === 46 || ch === 58 || ch === 59 || ch === 45 || ch === 61 ||
                     ch === 44 || ch === 39 || ch === 96 || ch === 183 || ch === 9829);
        if(ch !== 32 && zbuf[idx] > -10 && !faint && lumOf(colors[idx]) >= 120) continue;
        var pat = crownPattern(row, col);
        chars[idx] = pat[0];
        colors[idx] = pat[1];
        if(zbuf[idx] <= -10) zbuf[idx] = -5;
      }
    }
  }
  /* last pass of the frame: above the dome's top edge there may be
     sky stars, and nothing else over the dome's span — no petals,
     no sparkles, no falling hearts, no stray bouquet cell, whatever
     drew it or whenever in the frame it was drawn. Level with the
     crown, a heart or petal speck that landed just past the arc's
     edge is erased too: the real scene there was already clipped
     to the silhouette, so a particle at the arc's shoulder reads
     as a fragment broken off the peak, not as sky. */
  function cleanSky(){
    var g = domeGeom();
    var topRow = Math.floor(g.fy - g.ry);
    for(var row = 0; row < rows; row++){
      var dyN = (row + 0.5 - g.fy) / g.ry;
      if(dyN >= -0.50) break;
      var half = silHalfW(dyN) * (g.rx / 0.88);
      for(var col = 0; col < cols; col++){
        var idx = row * cols + col;
        var ch = chars[idx];
        if(ch === 32) continue;
        if(zbuf[idx] < -10) continue; /* a sky star */
        if(row < topRow){
          /* above the peak: within the dome's span, sky stars
             only — a falling heart here floats over the arc;
             outside the span it is open sky and stays */
          if(ch === 9829 && Math.abs((col + 0.5 - g.fx) / g.rx) > 1.05) continue;
          chars[idx] = 32; colors[idx] = 0; zbuf[idx] = -1e9;
        } else if(Math.abs(col + 0.5 - g.fx) > half + 0.15 &&
                   (ch === 9829 || ch === 44 || ch === 39 || ch === 96 || ch === 46)){
          chars[idx] = 32; colors[idx] = 0; zbuf[idx] = -1e9;
        }
      }
    }
  }

  /* falling hearts and drifting petals (screen space, like the
     program). Each one is a pure function of the wall-clock scene
     time t — phase + speed * t — so its position is always right
     for "now", however few frames actually got painted. */
  var hearts = [], petals = [];
  (function initParticles(){
    var i;
    for(i=0;i<NUM_HEARTS;i++)
      hearts.push([Math.random(), Math.random(), 0.24 + Math.random() * 0.12, Math.random() * 6.28, HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)]]);
    for(i=0;i<NUM_PETALS;i++)
      petals.push([Math.random(), Math.random(), 0.28 + Math.random() * 0.14, Math.random() * 6.28, PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)]]);
  })();

  function renderFrame(t, ang){
    chars.fill(32); colors.fill(0); zbuf.fill(-1e9);
    var tilt = TILT + 0.015 * Math.sin(t * 0.5);
    cam.ca = Math.cos(ang); cam.sa = Math.sin(ang);
    cam.ct = Math.cos(tilt); cam.st = Math.sin(tilt);
    cam.sxs = scale * 2.0;
    cam.cx = cols / 2;
    cam.cy = 2 + (1.30 - PIVOT_Y) * scale;
    var i, p;

    for(i=0;i<scene.stars.length;i++){
      var st4 = scene.stars[i];
      var tw = Math.sin(t * st4[3] + st4[2]);
      if(tw > 0.93) plot(Math.floor(st4[0] * cols), Math.floor(st4[1] * rows), -80, 183, 252);
      else if(tw > 0.5) plot(Math.floor(st4[0] * cols), Math.floor(st4[1] * rows), -80, 183, 247);
      else if(tw > 0.0) plot(Math.floor(st4[0] * cols), Math.floor(st4[1] * rows), -80, 183, 240);
    }
    /* the dome silhouette, by construction: a solid patterned
       fill inside the bouquet silhouette goes down FIRST (once the
       bloom has finished), and the whole 3D scene is drawn
       over it, clipped to the same ellipse below */
    if(t > 1.25){ paintDomeBase(); paintConeBase(); }
    drawCore();
    for(i=0;i<scene.flowers.length;i++){
      var fl = scene.flowers[i];
      var g = easeOutBack((t - fl.delay) / 0.65);
      if(g > 0.02) rasterFlower(fl, g, t);
    }
    drawPoints(scene.pts);
    drawPoints(dynPool, dynamicPoints(t, scene.K));

    /* the bow, drawn facing the viewer on the front of the cone.
       The cone is round, so the bow stays pinned to its front while
       the bouquet spins behind it: rendered with the spin rotation
       switched off, so it can never rotate to the back and vanish
       the way it did when it was part of the spinning scene. */
    if(scene.bowPts && scene.bowPts.length){
      var saveCa = cam.ca, saveSa = cam.sa;
      cam.ca = 1; cam.sa = 0;
      drawPoints(scene.bowPts);
      cam.ca = saveCa; cam.sa = saveSa;
    }

    /* baby's breath, sparkles and fireflies are drawn now, BEFORE
       the silhouette pass, so any of them the spin swings past the
       dome's edge is clipped along with everything else */
    var show = clamp((t - 1.0) / 1.2, 0, 1);
    if(show > 0){
      for(i=0;i<scene.babies.length;i++){
        if(i / scene.babies.length > show) break;
        var bb = scene.babies[i];
        p = project(bb[0], bb[1], bb[2]);
        var star = Math.sin(t * 2 + bb[3]) > 0.6;
        plot(p[0], p[1], p[2] + 0.02, star ? 42 : 183, star ? 231 : 255);
      }
      for(i=0;i<scene.sparkles.length;i++){
        var sk = scene.sparkles[i];
        p = project(sk[0], sk[1], sk[2]);
        var twk = Math.sin(t * sk[4] + sk[3]);
        if(twk > 0.85) plot(p[0], p[1], p[2], 42, 231);
        else if(twk > 0.4) plot(p[0], p[1], p[2], 43, 225);
        else if(twk > 0.0) plot(p[0], p[1], p[2], 183, 218);
      }
      var flyChars = [[42, 229], [43, 223], [183, 218], [183, 175]];
      for(i=0;i<scene.flies.length;i++){
        var fy2 = scene.flies[i];
        for(var fk=0; fk<4; fk++){
          var fa = fy2[3] + t * fy2[2] * 2.1 - fk * 0.10 * (fy2[2] > 0 ? 1 : -1);
          var fyy = fy2[1] + 0.14 * Math.sin(t * 1.7 + fy2[3]);
          p = project(fy2[0] * Math.cos(fa), fyy, fy2[0] * Math.sin(fa));
          plot(p[0], p[1], p[2] + 0.1, flyChars[fk][0], flyChars[fk][1]);
        }
      }
    }

    /* the dome silhouette: clip everything outside it, then fill
       the interior solid (once the bloom has finished), so the
       dome's edge stays clean and round at every spin angle and
       no sparse trail can stand above the dense flowers */
    enforceSilhouette(t);
    if(t > 1.25){ guaranteeDome(); guaranteeCone(); guaranteeRibbon(); }

    /* falling hearts and drifting petals, drawn in screen space
       (z forced to the front) so they travel visibly down across the
       bouquet instead of hiding behind it: at these speeds each one
       crosses the whole grid in about 3-4 seconds, swaying as it
       falls, so the motion is obvious within a couple of seconds. */
    for(i=0;i<hearts.length;i++){
      var hh2 = hearts[i];
      var hcol2 = Math.floor((hh2[0] + 0.06 * Math.sin(t * 1.6 + hh2[3])) * cols) % cols;
      if(hcol2 < 0) hcol2 += cols;
      plot(hcol2, Math.floor(fmod1(hh2[1] + t * hh2[2]) * rows), 1e6, 9829, hh2[4]);
    }
    for(i=0;i<petals.length;i++){
      var pp = petals[i];
      var pcol2 = Math.floor((pp[0] + 0.10 * Math.sin(t * 1.3 + pp[3])) * cols) % cols;
      if(pcol2 < 0) pcol2 += cols;
      plot(pcol2, Math.floor(fmod1(pp[1] + t * pp[2]) * rows), 1e6, PETAL_CHARS[Math.floor(t * 3 + pp[3] * 3) % 4].charCodeAt(0), pp[4]);
    }

    /* the particles above were plotted last and win every z-test,
       so the crown is repaired after them, and the sky above the
       dome is cleaned LAST of all: only sky stars may remain over
       the dome's span in the rows above its top edge */
    if(t > 1.25){ repairCrown(); repairRibbon(); }
    cleanSky();

    paint();
  }

  function paint(){
    ctx.clearRect(0, 0, cssW, cssH);
    var fs = '700 ' + fontPx.toFixed(1) + 'px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    /* the font is set on EVERY frame, unconditionally — never
       cached. fit() assigns canvas.width/height on every refit
       (resize, fonts.ready, fullscreen, perf step), and assigning
       a canvas's size RESETS its 2d context state, font included,
       back to the default "10px sans-serif". The old code cached
       the font string and only re-set it when the size changed,
       so the first refit after the first paint left the canvas
       drawing in a tiny PROPORTIONAL font forever: every run of
       glyphs compressed to its natural width instead of tiling
       its cells, and the dome — above all its crown, where runs
       are one or two cells long — rendered as sparse, widely
       gapped dots while the underlying grid was solid all along.
       Simulators that stub the context never saw it; every real
       browser did. Setting the same string each frame is cheap
       and makes the reset harmless. */
    paint._fs = fs;
    ctx.font = fs;
    ctx.textBaseline = 'top';
    var yOff = (cellH - fontPx) / 2;
    for(var r=0;r<rows;r++){
      var baseI = r * cols;
      var c = 0;
      while(c < cols){
        var idx = baseI + c;
        if(chars[idx] === 32){ c++; continue; }
        var colr = colors[idx];
        var start = c;
        var s = '';
        while(c < cols && chars[baseI + c] !== 32 && colors[baseI + c] === colr){
          var chc = chars[baseI + c];
          if(chc === 61) chc = 43; /* '=' -> '+': no horizontal streak glyphs */
          s += String.fromCharCode(chc);
          c++;
        }
        ctx.fillStyle = RGB[colr] || '#ffffff';
        ctx.fillText(s, start * cellW, r * cellH + yOff);
      }
    }
  }

  /* ================= messages: type, hold, erase, next =================
     Her quote first, then the sunshine quote, then her quote again —
     and there it stays. No joke lines. The typewriter runs on its
     OWN wall-clock timer, completely separate from the render loop:
     it starts empty the moment the page opens and types letter by
     letter at TYPE_CPS, so the typing is visibly in progress for
     seconds even in a browser whose frames stall. */
  var MESSAGES = [
    'If I had a single flower for every time I think about you, I could walk forever in my garden.',
    'A flower cannot blossom without sunshine, and a man cannot live without love.'
  ];
  var lastShown = null;
  function setQuote(s){
    if(s !== lastShown){ lastShown = s; if(typedEl) typedEl.textContent = s; }
  }
  function messageAt(e){
    var n1 = MESSAGES[0].length, n2 = MESSAGES[1].length;
    var segs = [
      ['type',  MESSAGES[0], n1 / TYPE_CPS],
      ['hold',  MESSAGES[0], 2.6 + 0.03 * n1],
      ['erase', MESSAGES[0], 0.9],
      ['gap',   '',          0.5],
      ['type',  MESSAGES[1], n2 / TYPE_CPS],
      ['hold',  MESSAGES[1], 2.6 + 0.03 * n2],
      ['erase', MESSAGES[1], 0.9],
      ['gap',   '',          0.5],
      ['type',  MESSAGES[0], n1 / TYPE_CPS]
    ];
    var acc = 0;
    var blink = Math.floor(performance.now() / 300) % 2 === 0;
    for(var i=0;i<segs.length;i++){
      var kind = segs[i][0], text = segs[i][1], dur = segs[i][2];
      if(e < acc + dur){
        var lt = e - acc, out = '';
        if(kind === 'type'){
          var shown = Math.min(text.length, Math.floor(lt * TYPE_CPS));
          out = text.substring(0, shown) + (shown < text.length && blink ? '_' : '');
        } else if(kind === 'hold'){
          out = text;
        } else if(kind === 'erase'){
          var left = text.length - Math.floor(lt / dur * text.length);
          out = text.substring(0, Math.max(0, left));
        }
        return {text: out, done: false};
      }
      acc += dur;
    }
    return {text: MESSAGES[0], done: true};
  }
  var typeStart = null, typeDone = false;
  function tickType(){
    if(typeStart === null || typeDone || !typedEl) return;
    var r = messageAt((performance.now() - typeStart) / 1000);
    setQuote(r.text);
    if(r.done) typeDone = true;
  }
  setInterval(tickType, 50);

  /* ================= sizing =================
     Detail levels (set from the control bar): HD is the original
     grid; 4K and 8K use smaller character cells — more columns and
     rows — and rebuild the scene with a higher point density, so
     the bouquet reads denser and sharper. Cell counts stay modest
     on a phone because the grid follows the canvas width. */
  var DETAIL_LEVELS = [
    { div: 7.6, maxCols: 110, kBoost: 1.0  },
    { div: 6.4, maxCols: 132, kBoost: 1.35 },
    { div: 4.9, maxCols: 176, kBoost: 1.7  }
  ];
  var detailLevel = 0;
  /* Character cells are derived from the ACTUAL advance width of
     the monospace font that ends up rendering (measured, not
     assumed): if the webfont is still loading, or a fallback mono
     with different metrics renders instead, an assumed cell width
     makes every run of characters drift, overlap or spread — the
     bouquet literally draws squished on a phone while looking fine
     on a desktop whose font was already cached. Measuring keeps
     the grid tiling exact, and hence the bouquet's shape, size and
     colours identical, on every device. */
  var fontAdvance = 0.6;
  function measureFont(){
    try{
      var mc = document.createElement('canvas').getContext('2d');
      mc.font = '700 100px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      var adv = mc.measureText('MMMMMMMMMMMMMMMM').width / 16;
      if(adv > 30 && adv < 90) fontAdvance = adv / 100;
    }catch(e){}
  }
  measureFont();
  /* adaptive performance: a frame-cost EMA steps the render cost
     down (device-pixel-ratio cap first, then scene point density)
     when a device cannot hold the frame, so the frame RATE stays
     stable at the display's rate instead of the animation
     stuttering along at full cost */
  var perfLevel = 0;
  var PERF_DPR = [2, 1.5, 1.5, 1.25];
  var PERF_K = [1, 1, 0.82, 0.72];
  /* the grid for a given canvas width: no oversized minimum
     column clamp — the grid follows the width proportionally on
     phones exactly as on desktop, so the bouquet takes the same
     share of the screen everywhere. The grid is sized to the
     bouquet itself, tilt included: the lavender tips reach ~1.06
     scale-rows above the camera centre and the cut stem ends
     ~1.09 below it (the long cone's tip is at -0.80 and the stems
     end just under it), so the box ends about two rows under the
     stems — no tall empty space. */
  function sizeFor(w){
    var dp = DETAIL_LEVELS[detailLevel];
    var nCols = clamp(Math.round(w / dp.div), 40, dp.maxCols);
    var cW = w / nCols;
    var fPx = cW / fontAdvance;
    var cH = fPx * 1.222;
    var sc = Math.max(1, (nCols - 2) / 3.5);
    var nRows = Math.ceil(2.26 * sc) + 4;
    return { cols: nCols, rows: nRows, scale: sc, cellW: cW, cellH: cH,
             fontPx: fPx, cssH: Math.round(nRows * cH) };
  }
  var lastFitSig = '';
  var lastNormalFit = null;
  function fitSig(fsFb){
    return (window.innerWidth || 0) + '|' + (window.innerHeight || 0) + '|' +
           detailLevel + '|' + (fsFb ? 1 : 0) + '|' + perfLevel;
  }
  function fit(){
    /* start from the full stage width every time: a width cap set
       by an earlier fit must not feed back into the next one and
       shrink the bouquet a little more on every resize */
    canvas.style.width = '';
    var wAvail = canvas.clientWidth || (stage.clientWidth - 12);
    if(!wAvail || wAvail < 40) return;
    var fsFb = false;
    try{ fsFb = document.documentElement.classList.contains('fs-fallback'); }catch(e){}
    /* in the fullscreen fallback the stage spans the whole screen:
       size the bouquet from its NORMAL stage width (780 at most)
       and centre it, so fullscreen shows the same dome as normal
       view instead of a grid stretched across the full width */
    var w = fsFb ? Math.min(wAvail, 780) : wAvail;
    var s = sizeFor(w);
    /* keep the WHOLE bouquet in view at every detail level: the
       room for the canvas is MEASURED, not guessed — the canvas's
       own distance from the top of the page (page padding, the
       headline at its real wrapped height, the stage's margin and
       padding), plus everything that must stay visible under it
       (stage padding, the spin hint, the control bar). The old
       fixed "viewport minus 300px" guess overflowed at 4K and 8K
       whenever the headline wrapped taller, or the viewport was
       shorter, than the guess assumed: the canvas fit its budget
       on paper while the cone tip still landed below the fold. */
    var topY = 30;
    if(!fsFb){
      topY = 0;
      var elY = canvas;
      while(elY){ topY += elY.offsetTop || 0; elY = elY.offsetParent; }
      /* before the tap that opens the page, the full-screen entry
         sits above the page in the flow: discount it, so the first
         fits already size for the opened page */
      var entryEl = document.getElementById('entryScreen');
      if(entryEl) topY -= entryEl.offsetHeight || 0;
      if(topY < 0) topY = 0;
    }
    var bottomRoom = 30;
    if(hintEl) bottomRoom += (hintEl.offsetHeight || 14) + 10;
    var barEl = stage.nextElementSibling;
    if(barEl) bottomRoom += (barEl.offsetHeight || 46) + 18;
    var maxH = Math.max(240, (window.innerHeight || 800) - topY - bottomRoom - 8);
    if(s.cssH > maxH){
      /* shrink in steps: the column count is discrete, so one
         proportional step can land a few percent over the cap */
      var w2 = w;
      for(var tries = 0; tries < 6 && s.cssH > maxH && w2 > 160; tries++){
        w2 = Math.max(160, Math.floor(w2 * maxH / s.cssH * 0.97));
        s = sizeFor(w2);
      }
      w = w2;
    }
    /* in the fullscreen fallback the stage fills the whole screen,
       and sizing the bouquet from that full screen grew it into a
       bigger, wider grid than the normal view's dome. Fullscreen
       must show the SAME dome, centred: reuse the last normal
       view's fit verbatim whenever one exists. */
    if(fsFb && lastNormalFit){
      s = lastNormalFit.s;
      w = lastNormalFit.w;
    }
    if(w < wAvail) canvas.style.width = w + 'px';
    cols = s.cols; rows = s.rows; scale = s.scale;
    cellW = s.cellW; cellH = s.cellH; fontPx = s.fontPx;
    cssW = w; cssH = s.cssH;
    var dp = DETAIL_LEVELS[detailLevel];
    var dpr = Math.min(window.devicePixelRatio || 1, PERF_DPR[perfLevel]);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.height = cssH + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    chars = new Uint16Array(cols * rows);
    colors = new Uint16Array(cols * rows);
    zbuf = new Float32Array(cols * rows);
    var K = Math.round(clamp(clamp(scale / 24.0, 0.6, 1.6) * dp.kBoost * PERF_K[perfLevel], 0.45, 2.25) * 4) / 4;
    if(!scene || scene.K !== K) scene = buildScene(K);
    if(!fsFb) lastNormalFit = { s: s, w: w };
    lastFitSig = fitSig(fsFb);
    /* assigning the canvas size above cleared everything that was
       painted on it. Repaint SYNCHRONOUSLY, right here, whenever
       the loop is already running: a refit whose repaint waits
       for the next animation frame leaves a blank stage whenever
       frames deliver late — after a rotation, a fullscreen change,
       or a capture-style viewport resize, the bouquet could sit
       empty until some later event happened to repaint it. */
    if(started && startAt !== null && scene && !reduceMotion){
      try{ renderFrame((performance.now() - startAt) / 1000, currentAng(performance.now())); }catch(e){}
    }
  }
  /* never let an early sizing hiccup kill the whole engine: if this
     first fit fails, __startScene is still defined below and the run
     loop keeps retrying fit() until the scene exists */
  try{ fit(); }catch(e){}
  var resizeQueued = false;
  var lastInnerH = window.innerHeight || 0;
  window.addEventListener('resize', function(){
    /* a fullscreen enter/exit changes the viewport height in one
       jump: refit NOW, synchronously. A fit deferred to an
       animation frame that a throttled (or screenshot) browser
       delivers late — or never — left the pre-fullscreen grid
       stretched by CSS across the new screen, dome shape gone,
       until some later event happened to refit. */
    var ih = window.innerHeight || 0;
    if(Math.abs(ih - lastInnerH) > 40){ lastInnerH = ih; try{ fit(); }catch(e){} }
    if(resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(function(){ resizeQueued = false; fit(); });
  }, {passive:true});
  /* phones change their layout size without a classic resize far
     more often than desktops do (URL bar collapsing, rotation):
     watch the stage itself and refit whenever its box changes, so
     the grid always matches the real on-screen width and nothing
     is left squished or cut off after the chrome moves */
  if(window.ResizeObserver){
    var stageRO = new ResizeObserver(function(){
      if(resizeQueued) return;
      resizeQueued = true;
      requestAnimationFrame(function(){ resizeQueued = false; try{ fit(); }catch(e){} });
    });
    stageRO.observe(stage);
  }
  window.addEventListener('orientationchange', function(){
    setTimeout(function(){ try{ fit(); }catch(e){} }, 120);
  }, {passive:true});

  /* ================= run: the scene starts on its own at load, so the
       bouquet is painted even before the tap. EVERYTHING is computed
       from wall-clock time (performance.now): the spin angle is the
       spin speed times the real seconds spent spinning, the bloom,
       hearts, petals and fireflies are functions of the scene clock.
       The loop is driven by requestAnimationFrame AND by a plain
       setInterval timer, and it never pauses for a hidden/occluded
       document — so frames keep flowing, with the angle correct for
       "now", even when animation frames stall (background tabs,
       battery saver, screenshot-style browsers). The tap replays
       the bloom from the top and starts the typewriter. ======== */
  var startAt = null, spinOn = true, started = false, opened = false;
  var lastHint = null, lastFrameAt = 0, lastStepAt = 0;
  var spinAccum = 0, spinStamp = 0;
  function currentAng(now){
    var secs = spinAccum + (spinOn ? (now - spinStamp) / 1000 : 0);
    return SPIN_SPEED * secs;
  }
  function toggleSpin(){
    var now = performance.now();
    if(spinOn) spinAccum += (now - spinStamp) / 1000;
    spinOn = !spinOn;
    spinStamp = now;
  }
  var frameCost = 16, lastHintA = -1, stepCount = 0;
  function step(now){
    stepCount++;
    if(now - lastStepAt < 4) return; /* rAF and the watchdog both call in; don't double-paint */
    lastStepAt = now;
    lastFrameAt = now;
    if(!scene){ try{ fit(); }catch(e){} if(!scene) return; }
    var t = (now - startAt) / 1000;
    var cost0 = performance.now();
    try{ renderFrame(t, currentAng(now)); }catch(e){}
    /* adaptive quality: if the average frame cost stays high, step
       the render cost down (see PERF_DPR / PERF_K in fit) so the
       frame rate holds at the display's rate on weaker phones
       instead of dropping frames at full cost */
    frameCost = frameCost * 0.92 + (performance.now() - cost0) * 0.08;
    if(stepCount > 90 && frameCost > 19 && perfLevel < 3){
      perfLevel++;
      frameCost = 16;
      try{ fit(); }catch(e){}
    }
    if(hintEl){
      var hintA = clamp((11.0 - t) / 2.0, 0, 1);
      if(!spinOn) hintA = Math.max(hintA, 0.9);
      var hintTxt = spinOn ? 'tap the bouquet to pause the spin' : 'spin paused — tap the bouquet to spin again';
      if(hintTxt !== lastHint){ lastHint = hintTxt; hintEl.textContent = hintTxt; }
      if(Math.abs(hintA - lastHintA) > 0.02){ lastHintA = hintA; hintEl.style.opacity = hintA.toFixed(2); }
    }
  }
  function frame(now){
    requestAnimationFrame(frame);
    step(now);
  }
  function poster(){
    /* one fully-bloomed frame, painted synchronously, so the stage is
       never an empty rectangle even before the loop's first frame */
    if(scene && !lastFrameAt){ try{ renderFrame(6.0, 0.8); }catch(e){} }
  }
  function startLoop(){
    if(started) return;
    try{ fit(); }catch(e){}
    if(reduceMotion){ poster(); return; }
    poster();
    started = true;
    startAt = performance.now();
    spinStamp = startAt;
    requestAnimationFrame(frame);
  }
  window.__startScene = function(){
    /* the tap that opens the page: replay the bloom and start the
       typing now — the typewriter never runs before this moment */
    startLoop();
    if(reduceMotion){
      if(scene){ try{ renderFrame(6.0, 0.8); }catch(e){} }
      setQuote(MESSAGES[0]);
      typeDone = true;
      if(hintEl) hintEl.style.opacity = '0';
      opened = true;
      return;
    }
    if(opened) return;
    opened = true;
    if(typedEl) typedEl.textContent = '';
    lastShown = '';
    startAt = performance.now();
    spinAccum = 0; spinStamp = startAt;
    typeStart = startAt; typeDone = false;
    tickType();
  };
  /* control-bar hooks: detail re-fits the grid at the new density
     (rebuilding the scene only when the density factor changes);
     replay restarts the bloom and the typewriter from empty,
     whether or not the page was already opened */
  window.__setDetail = function(level){
    detailLevel = clamp(level | 0, 0, DETAIL_LEVELS.length - 1);
    try{ fit(); }catch(e){}
    if(started && !reduceMotion) step(performance.now());
  };
  /* synchronous refit, for callers that change the layout in ways
     no resize event reports promptly (the fullscreen fallback
     class, the entry screen being removed) */
  window.__refit = function(){
    try{ fit(); }catch(e){}
    if(started && !reduceMotion) step(performance.now());
  };
  window.__replayScene = function(){
    var now = performance.now();
    if(!started) startLoop();
    startAt = now;
    spinAccum = 0; spinStamp = now;
    if(!spinOn) spinOn = true;
    if(typedEl) typedEl.textContent = '';
    lastShown = '';
    typeStart = now; typeDone = false;
    tickType();
    if(started && !reduceMotion) step(now);
  };
  startLoop();
  window.addEventListener('load', function(){ startLoop(); poster(); });
  /* the wall-clock watchdog: requestAnimationFrame is the only
     per-frame driver, so the page paints at the display's own rate
     (60, 90 or 120 Hz) with every position — spin, bloom, hearts,
     petals, fireflies — computed from wall-clock delta time. This
     timer no longer competes with rAF every 50 ms (that double
     driving capped the rate and jittered it); it only steps in
     when animation frames have stalled for over ~120 ms
     (background tabs, battery saver, screenshot-style browsers)
     and paints one frame at the correct current angle. */
  setInterval(function(){
    if(!started || reduceMotion) return;
    var now = performance.now();
    /* if the viewport or the fullscreen-fallback state changed
       without a fit ever landing (every refit path above rides on
       animation frames or observers a stalled browser may not
       deliver), refit from this plain timer instead */
    var fsFbNow = false;
    try{ fsFbNow = document.documentElement.classList.contains('fs-fallback'); }catch(e){}
    if(fitSig(fsFbNow) !== lastFitSig){ try{ fit(); }catch(e){} }
    if(now - lastFrameAt > 120) step(now);
  }, 200);
  /* coming back to the tab: repaint at once with the current
     wall-clock angle instead of waiting for the next tick */
  document.addEventListener('visibilitychange', function(){
    if(!document.hidden && started && !reduceMotion) step(performance.now());
  });
  canvas.addEventListener('pointerdown', function(){ toggleSpin(); });
  canvas.addEventListener('keydown', function(e){
    if(e.key === ' ' || e.key === 'Enter'){ e.preventDefault(); toggleSpin(); }
  });
  if(document.fonts && document.fonts.ready){
    document.fonts.ready.then(function(){
      /* the webfont has arrived: re-measure its real advance width
         and refit, so the characters tile exactly in the font that
         is actually rendering — on a phone whose font loaded late,
         this is what stops the bouquet drawing squished */
      measureFont();
      try{ fit(); }catch(e){}
      if(started && !reduceMotion) step(performance.now());
      else if(scene){ try{ renderFrame(6.0, 0.8); }catch(e){} }
    });
  }
})();
/* --- Control bar: detail / snow / replay / fullscreen ---
       This block sits FIRST among the page's helper scripts, right
       after the bouquet engine, on purpose: when this page is split
       into index.html + css/style.css + js/main.js for GitHub, every
       script is concatenated into ONE file, and a load-time error in
       any later block (music, Spotify, modals) would abort the rest
       of that file and leave these buttons dead — while in the
       single-file build the same error is contained in its own
       <script> tag. Wired up here, the buttons keep working either
       way. Every handler updates its label FIRST, before touching
       the engine, and every engine hook runs inside try/catch, so a
       hook can never eat a label update. A delegated click listener
       backs up the direct ones (a tap handled directly is marked,
       so it is never handled twice).
       detail cycles HD -> 4K -> 8K through the renderer's
       __setDetail and never touches the typewriter, so the message
       keeps typing across detail changes; snow is a white-flake
       overlay on its own fixed canvas, off by default; replay
       restarts the bloom and the typing through __replayScene;
       fullscreen updates its label immediately on tap, tries the
       real Fullscreen API, and where that API is missing or refuses
       (iPhone Safari, a frame without fullscreen permission), it
       falls back at once to filling the viewport with the stage
       itself, so the button always fills the screen and the label
       tracks the real state in every case. --- */
(function(){
  var detailBtn = document.getElementById('detailBtn');
  var snowBtn = document.getElementById('snowBtn');
  var replayBtn = document.getElementById('replayBtn');
  var fsBtn = document.getElementById('fsBtn');
  var snowCanvas = document.getElementById('snowCanvas');

  /* ---------- detail ---------- */
  var DETAIL_NAMES = ['HD', '4K', '8K'];
  var detailIdx = 0;
  function cycleDetail(){
    detailIdx = (detailIdx + 1) % DETAIL_NAMES.length;
    if(detailBtn) detailBtn.textContent = 'detail: ' + DETAIL_NAMES[detailIdx];
    try{ if(window.__setDetail) window.__setDetail(detailIdx); }catch(e){}
  }

  /* ---------- replay ---------- */
  function doReplay(){
    try{ if(window.__replayScene) window.__replayScene(); }catch(e){}
  }

  /* ---------- fullscreen (real API, in-page fallback) ----------
     The label NEVER waits for fullscreenchange alone. Every tap
     updates the label immediately (optimistic), then the real
     state reconciles it:
       - real fullscreen succeeds  -> label stays "on", fallback off
       - requestFullscreen rejects, throws, returns no promise and
         never enters fullscreen, or fires fullscreenerror (the
         common case inside a frame without fullscreen permission,
         or when the call is not counted as a user gesture)
         -> the viewport-fill fallback turns on at once: the stage
         fills the screen (html.fs-fallback) and the label is "on"
         because the screen really is filled
       - exiting, from the button or Esc, in either mode
         -> label "off" immediately, fallback class removed, and
         exitFullscreen called when a real element is active.
     fullscreenchange still syncs the label, so browser-driven
     exits (Esc in real fullscreen, OS gestures) track correctly. */
  var fsFallback = false;
  var fsPending = false;
  function fsElement(){
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }
  function setFsLabel(on){
    if(!fsBtn) return;
    fsBtn.textContent = on ? 'fullscreen: on' : 'fullscreen: off';
    fsBtn.classList.toggle('is-on', on);
    fsBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function syncFs(){
    var real = !!fsElement();
    if(real && fsFallback){
      fsFallback = false;
      document.documentElement.classList.remove('fs-fallback');
    }
    setFsLabel(real || fsFallback);
  }
  /* after any fullscreen change, refit the bouquet grid for the
     new viewport — immediately, and again as the transition
     settles. The engine's own resize handling defers to animation
     frames, which a throttled browser may deliver late; without a
     synchronous refit the canvas keeps its old grid while CSS
     stretches it across the new screen and the dome smears into a
     sparse field. __refit is the engine's synchronous hook. */
  function refitSoon(){
    try{ if(window.__refit) window.__refit(); }catch(e){}
    setTimeout(function(){ try{ if(window.__refit) window.__refit(); }catch(e){} }, 150);
    setTimeout(function(){ try{ if(window.__refit) window.__refit(); }catch(e){} }, 450);
  }
  function setFsFallback(on){
    fsFallback = on;
    fsPending = false;
    document.documentElement.classList.toggle('fs-fallback', on);
    try{ window.dispatchEvent(new Event('resize')); }catch(e){}
    refitSoon();
    if(on) setFsLabel(true);
    else setFsLabel(!!fsElement());
  }
  function enterFsFallback(){
    /* Only enter if we are not already in real fullscreen. */
    if(fsElement()){ fsPending = false; syncFs(); return; }
    setFsFallback(true);
  }
  function exitFs(){
    /* Immediate visible feedback first, then the async exit. */
    setFsLabel(false);
    fsPending = false;
    if(fsFallback) setFsFallback(false);
    if(fsElement()){
      try{
        var exitFn = document.exitFullscreen || document.webkitExitFullscreen;
        var xp = exitFn ? exitFn.call(document) : null;
        if(xp && xp.catch) xp.catch(function(){ syncFs(); });
        if(xp && xp.then) xp.then(function(){ syncFs(); });
      }catch(e){}
    }
    setFsLabel(false);
    setTimeout(syncFs, 80);
  }
  function toggleFs(){
    var currentlyOn = !!fsElement() || fsFallback;
    if(currentlyOn){ exitFs(); return; }
    /* Entering: update the label IMMEDIATELY on tap, before any
       async fullscreen work, so the button always visibly reacts
       even when the browser is about to reject the request. */
    setFsLabel(true);
    fsPending = true;
    var el = document.documentElement;
    var req = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen || el.msRequestFullscreen;
    if(!req){ enterFsFallback(); return; }
    var rp;
    try{
      rp = req.call(el);
    }catch(e){ enterFsFallback(); return; }
    if(rp && typeof rp.then === 'function'){
      rp.then(function(){
        fsPending = false;
        if(!fsElement() && !fsFallback) enterFsFallback();
        else syncFs();
      }).catch(function(){ enterFsFallback(); });
      /* Safety net: a promise that never settles and never enters
         fullscreen (some embedded browsers) still falls back. */
      setTimeout(function(){
        if(fsPending && !fsElement() && !fsFallback) enterFsFallback();
      }, 450);
    } else {
      /* No promise (webkit / older APIs): if fullscreenchange has
         not put us in real fullscreen shortly after the tap, the
         request was refused silently — fall back. */
      setTimeout(function(){
        if(!fsElement() && !fsFallback) enterFsFallback();
        else { fsPending = false; syncFs(); }
      }, 350);
    }
  }
  document.addEventListener('fullscreenchange', function(){ fsPending = false; syncFs(); refitSoon(); });
  document.addEventListener('webkitfullscreenchange', function(){ fsPending = false; syncFs(); refitSoon(); });
  document.addEventListener('mozfullscreenchange', function(){ fsPending = false; syncFs(); refitSoon(); });
  document.addEventListener('MSFullscreenChange', function(){ fsPending = false; syncFs(); refitSoon(); });
  document.addEventListener('fullscreenerror', function(){ enterFsFallback(); });
  document.addEventListener('webkitfullscreenerror', function(){ enterFsFallback(); });
  document.addEventListener('mozfullscreenerror', function(){ enterFsFallback(); });
  document.addEventListener('keydown', function(e){
    if(e.key !== 'Escape' && e.key !== 'Esc') return;
    if(fsFallback){ exitFs(); return; }
    if(fsElement()) exitFs();
  });
  syncFs();

  /* ---------- snow: soft white flakes falling over the whole page,
       drawn on a fixed canvas from wall-clock time (rAF plus a
       timer fallback, like the rest of the page, so it keeps
       falling even when frames are throttled). Off by default;
       nothing is drawn while off. ---------- */
  var snowOn = false;
  var sctx = null, SW = 0, SH = 0, flakes = [], snowLast = 0;
  if(snowCanvas){
    sctx = snowCanvas.getContext('2d');
    var snowResizeQueued = false;
    window.addEventListener('resize', function(){
      if(snowResizeQueued) return; snowResizeQueued = true;
      requestAnimationFrame(function(){ snowResizeQueued = false; snowSize(); });
    }, {passive:true});
    snowSize();
  }
  function snowSize(){
    if(!snowCanvas || !sctx) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    SW = window.innerWidth; SH = window.innerHeight;
    snowCanvas.width = Math.round(SW * dpr);
    snowCanvas.height = Math.round(SH * dpr);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var n = SW < 768 ? 70 : 120;
    flakes = [];
    for(var i=0;i<n;i++){
      flakes.push({
        x: Math.random(), y: Math.random(),
        r: 1 + Math.random() * 2.3,
        sp: 0.018 + Math.random() * 0.035,
        ph: Math.random() * 6.28,
        sw: 0.008 + Math.random() * 0.02,
        a: 0.35 + Math.random() * 0.55
      });
    }
  }
  function drawSnow(now){
    if(!sctx) return;
    if(now - snowLast < 8) return; /* 8 ms floor: snow can run at up to 120 fps too */
    snowLast = now;
    var t = now / 1000;
    sctx.clearRect(0, 0, SW, SH);
    sctx.fillStyle = '#ffffff';
    for(var i=0;i<flakes.length;i++){
      var f = flakes[i];
      var y = ((f.y + t * f.sp) % 1) * (SH + 12) - 6;
      var x = ((f.x + Math.sin(t * 0.9 + f.ph) * f.sw) % 1) * SW;
      if(x < -6) x += SW + 6;
      sctx.globalAlpha = f.a * (0.75 + 0.25 * Math.sin(t * 2 + f.ph));
      sctx.beginPath();
      sctx.arc(x, y, f.r, 0, Math.PI * 2);
      sctx.fill();
    }
    sctx.globalAlpha = 1;
  }
  function snowFrame(now){
    if(!snowOn) return;
    requestAnimationFrame(snowFrame);
    drawSnow(now);
  }
  /* watchdog: if animation frames stall while snow is on, keep the
     flakes falling from the wall clock instead of freezing */
  setInterval(function(){
    if(snowOn && !document.hidden && performance.now() - snowLast > 200) drawSnow(performance.now());
  }, 250);
  function toggleSnow(){
    snowOn = !snowOn;
    if(snowBtn){
      snowBtn.textContent = snowOn ? 'snow: on' : 'snow: off';
      snowBtn.classList.toggle('is-on', snowOn);
      snowBtn.setAttribute('aria-pressed', snowOn ? 'true' : 'false');
    }
    if(snowCanvas) snowCanvas.classList.toggle('on', snowOn);
    if(snowOn){
      snowSize();
      snowLast = 0;
      drawSnow(performance.now());
      requestAnimationFrame(snowFrame);
    } else if(sctx){
      sctx.clearRect(0, 0, SW, SH);
    }
  }

  /* ---------- wiring: direct listeners, plus a delegated backup.
       A directly handled tap is marked on the event so the backup
       never double-fires a toggle. ---------- */
  /* tapping a control must never move the page. The earlier fix —
     note scrollY on press, scroll back once ~90 ms after the
     click — lost live, for three reasons: the page scrolls
     SMOOTHLY, so the browser's focus-scroll was still animating
     when the restore checked (within 2px of the start, it did
     nothing) and only finished after the restore window closed;
     a detail refit landing a frame later could shift the page
     again, after the restore was done; and one animated scrollTo
     cannot win against another in-flight animation. So now a
     GUARD runs from the press until ~900 ms after the click
     (3 seconds for replay, whose guard also restores the
     reader's tracked stable position — see below):
     every 40 ms it puts scrollY back where it was, instantly,
     with smooth scrolling suspended for that one jump, so any
     focus-scroll, refit shift or fullscreen layout change that
     lands inside the window is undone within a frame or two and
     the bouquet never leaves the viewport. A real scroll gesture
     (wheel or touch drag) ends the guard at once, so the page is
     never fought when the reader actually wants to move. */
  var guardY = null, guardUntil = 0, guardTimer = null;
  function guardTick(){
    if(guardY === null || performance.now() > guardUntil){
      if(guardTimer){ clearInterval(guardTimer); guardTimer = null; }
      return;
    }
    if(Math.abs(window.scrollY - guardY) > 1){
      var de = document.documentElement;
      var prev = de.style.scrollBehavior;
      de.style.scrollBehavior = 'auto';
      window.scrollTo(0, guardY);
      de.style.scrollBehavior = prev;
    }
  }
  function startGuard(fromPress, targetY, durMs){
    var now = performance.now();
    if(targetY !== undefined && targetY !== null) guardY = targetY;
    else if(fromPress || guardY === null || now > guardUntil) guardY = window.scrollY;
    guardUntil = now + (durMs || 900);
    if(!guardTimer) guardTimer = setInterval(guardTick, 40);
    guardTick();
  }
  function endGuard(){ guardUntil = 0; }
  document.addEventListener('wheel', endGuard, {passive:true});
  document.addEventListener('touchmove', endGuard, {passive:true});
  /* ---------- stable scroll position ----------
     The replay guard above still lost live, and the reason is
     what it captured: it recorded scrollY at press time, but a
     browser (or a tap harness) that scrolls the button into view
     or focus-scrolls it does so BEFORE the press lands, so the
     guard faithfully restored the already-drifted position and
     the drift survived. So the reader's real position is tracked
     separately: stableY follows scrolls that a person makes
     (wheel, touch drag, scroll keys — adopted at once) and
     scrolls that simply persist unchanged for a few seconds
     (scrollbar drags), but an unexplained instant jump with no
     gesture behind it — focus scroll, scroll-into-view — is
     never adopted. Replay's guard restores stableY, so a replay
     tap puts the page back where the reader actually was, and
     holds it there for a full 3 seconds. */
  var stableY = window.scrollY, lastGestureAt = 0, jumpY = null, jumpSince = 0;
  function noteGesture(){ lastGestureAt = performance.now(); }
  document.addEventListener('wheel', noteGesture, {passive:true});
  document.addEventListener('touchmove', noteGesture, {passive:true});
  document.addEventListener('keydown', function(e){
    if(e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'PageDown' ||
       e.key === 'PageUp' || e.key === 'Home' || e.key === 'End' || e.key === ' ') noteGesture();
  }, {passive:true});
  setInterval(function(){
    if(guardY !== null && performance.now() <= guardUntil) return;
    var y = window.scrollY, now = performance.now();
    if(Math.abs(y - stableY) < 1){ jumpY = null; return; }
    if(now - lastGestureAt < 2600){ stableY = y; jumpY = null; return; }
    if(jumpY === null || Math.abs(y - jumpY) > 1){ jumpY = y; jumpSince = now; return; }
    if(now - jumpSince > 2600){ stableY = y; jumpY = null; }
  }, 120);
  document.addEventListener('pointerdown', function(e){
    var t = e.target;
    while(t && t !== document){
      if(t.id === 'replayBtn'){ startGuard(true, stableY, 3000); return; }
      if(t.id === 'detailBtn' || t.id === 'snowBtn' || t.id === 'fsBtn'){
        startGuard(true);
        return;
      }
      t = t.parentNode;
    }
  }, {passive:true, capture:true});
  function wire(btn, fn){
    if(!btn) return;
    btn.addEventListener('click', function(e){
      if(e) e.__ctlHandled = true;
      if(btn === replayBtn){
        startGuard(false, stableY, 3000);
        fn();
        startGuard(false, stableY, 3000);
        /* a focused replay button is a standing invitation for
           the browser to scroll it into view (and for the space
           bar to scroll the page): drop the focus once it fired */
        try{ btn.blur(); }catch(err){}
        return;
      }
      startGuard(false);
      fn();
      startGuard(false);
    });
  }
  wire(detailBtn, cycleDetail);
  wire(snowBtn, toggleSnow);
  wire(replayBtn, doReplay);
  wire(fsBtn, toggleFs);
  document.addEventListener('click', function(e){
    if(e.__ctlHandled) return;
    var t = e.target;
    while(t && t !== document){
      if(t.id === 'detailBtn'){ startGuard(false); cycleDetail(); startGuard(false); return; }
      if(t.id === 'snowBtn'){ startGuard(false); toggleSnow(); startGuard(false); return; }
      if(t.id === 'replayBtn'){ startGuard(false, stableY, 3000); doReplay(); startGuard(false, stableY, 3000); try{ replayBtn.blur(); }catch(err){} return; }
      if(t.id === 'fsBtn'){ startGuard(false); toggleFs(); startGuard(false); return; }
      t = t.parentNode;
    }
  });
})();
/* --- Entry love emojis: the rise is the CSS emojiRise keyframe
       animation (see the stylesheet), compositor-driven so it cannot
       be stalled by timer or animation-frame throttling, and it does
       not switch off when the browser reports prefers-reduced-motion
       (see the bouquet script: honoring it froze the emojis in
       place). This timer only re-asserts that the animation is
       running, in case anything paused it. --- */
(function(){
  var entry = document.getElementById('entryScreen');
  if(!entry) return;
  var spans = entry.querySelectorAll('.entry-emojis span');
  function keepRising(){
    if(!document.body.contains(entry)) return;
    for(var i=0;i<spans.length;i++){
      spans[i].style.animationPlayState = 'running';
    }
  }
  keepRising();
  setInterval(keepRising, 1000);
})();
/* --- Stars at three depths, drawn with delta timing so they drift at
       the same real-world speed at 60 Hz and 120 Hz. Work per frame is
       kept tiny: plain rects for far stars, arcs only for the few near
       sparkles, DPR capped, and the loop pauses while the tab is hidden
       or the canvas is scrolled out of view. --- */
(function(){
  /* Always animates — the star drift does not switch off when the
     browser reports prefers-reduced-motion (see the bouquet script). */
  var reduce = false;
  var canvas = document.getElementById('stars');
  if(!canvas) return;
  var ctx = canvas.getContext('2d');
  var stars = [];
  var W = 0, H = 0;
  function size(){
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars = [];
    var n = W < 768 ? 90 : 150;
    for(var i=0;i<n;i++){
      var roll = Math.random();
      var d = roll < 0.5 ? 0.25 : (roll < 0.82 ? 0.55 : 1);
      stars.push({
        x:Math.random()*W, y:Math.random()*H, d:d,
        r:(Math.random()*1.1+.35) * (0.6 + d),
        p:Math.random()*Math.PI*2,
        plus: d > 0.5 && Math.random() < .22,
        pink: Math.random() < .12,
        vx:(Math.random()-.5) * 1.6 * d,
        vy:(1.0 + Math.random()*2.2) * d
      });
    }
  }
  size();
  var resizeQueued = false;
  window.addEventListener('resize', function(){
    if(resizeQueued) return; resizeQueued = true;
    requestAnimationFrame(function(){ resizeQueued = false; size(); });
  }, {passive:true});
  var last = 0, lastPaint = 0;
  function tickStars(now){
    lastPaint = now;
    var dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    var t = now / 1000;
    ctx.clearRect(0, 0, W, H);
    var par = window.__sceneParallax || {x:0, y:0};
    var parX = par.x * 22, parY = par.y * 14;
    for(var i=0;i<stars.length;i++){
      var s = stars[i];
      if(!reduce){
        s.x += s.vx * dt; s.y += s.vy * dt;
        if(s.y > H + 4){ s.y = -4; s.x = Math.random()*W; }
        if(s.x > W + 4) s.x = -4;
        if(s.x < -4) s.x = W + 4;
      }
      var dx = s.x - parX * s.d;
      var dy = s.y - parY * s.d;
      var tw = reduce ? .8 : .35 + .6*Math.abs(Math.sin(t*1.1 + s.p));
      ctx.globalAlpha = tw * (0.45 + s.d * 0.55);
      ctx.fillStyle = s.pink ? '#f9a8c9' : '#ffffff';
      if(s.d < 0.9){
        ctx.fillRect(dx - s.r, dy - s.r, s.r*2, s.r*2);
      } else {
        ctx.beginPath(); ctx.arc(dx, dy, s.r, 0, Math.PI*2); ctx.fill();
      }
      if(s.plus){
        ctx.globalAlpha = tw * .55;
        ctx.fillRect(dx - s.r*3.4, dy - .55, s.r*6.8, 1.1);
        ctx.fillRect(dx - .55, dy - s.r*3.4, 1.1, s.r*6.8);
      }
    }
    ctx.globalAlpha = 1;
  }
  function draw(now){
    requestAnimationFrame(draw);
    tickStars(now);
  }
  requestAnimationFrame(draw);
  /* watchdog only, same trick as the bouquet loop: when animation
     frames stall, paint one frame from the wall clock — but never
     compete with the live rAF loop, which used to double-paint
     (and double-drift) the stars and waste the frame budget */
  setInterval(function(){
    if(document.hidden) return;
    if(performance.now() - lastPaint > 200) tickStars(performance.now());
  }, 250);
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
    /* the bouquet's fit measures its distance from the top of the
       page, which just dropped by the entry's full screen height:
       refit now so the grid is sized for the opened page */
    try{ if(window.__refit) window.__refit(); }catch(err){}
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
/* --- Modals: photo, letter --- */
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
})();