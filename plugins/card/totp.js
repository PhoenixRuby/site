registerPlugin('card-totp', {
  icon: null,     // no toolbar button
  label: 'TOTP',
  mode: 'card',
  order: 999,
  open: null,     // no modal to open
  load() {
	this.init(); 
  },
  
  init(){
    // 2. Inject countdown circle HTML into document.body
    const countdownHTML = `<div class="countdown-container">
  <div class="countdown-circle">
    <div class="ripple-circle" id="rippleCircle"></div>
    <svg>
      <circle class="background-circle" cx="40" cy="40" r="36"></circle>
      <circle class="progress-circle" cx="40" cy="40" r="36"></circle>
    </svg>
    <div class="time-left" id="timeLeft">
      <div class="digit-slot" id="digitTens">
        <div class="digit-wrapper">
          <span class="digit-current">3</span>
          <span class="digit-next">3</span>
        </div>
      </div>
      <div class="digit-slot" id="digitOnes">
        <div class="digit-wrapper">
          <span class="digit-current">0</span>
          <span class="digit-next">9</span>
        </div>
      </div>
    </div>
  </div>
</div>`;
    const wrapper = document.createElement('div');
    wrapper.innerHTML = countdownHTML;
    const countdownEl = wrapper.firstElementChild;
    countdownEl.style.display = 'none';
    document.body.insertBefore(countdownEl, document.body.firstChild);

    // 3. Set up all TOTP functions

    // TOTP globals
    const secretKeys = [];
    let countdownInterval = null;
    let countdownRunning = false;
    let updateCount = 0;
    let totpCounter = 0;

    function setHomeFavicon() {
      setModeFavicon('card');
    }

    if (window.viewMode === 'card') setHomeFavicon();

    // Favicon Refresh
    const refreshFaviconWithNumber = (progress, text, color = '#ffd100') => {
      const canvas = document.createElement('canvas');
      canvas.width = 32;
      canvas.height = 32;
      const ctx = canvas.getContext('2d');

      let link = document.querySelector('link[rel*="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'shortcut icon';
        document.head.appendChild(link);
      }

      ctx.clearRect(0, 0, 32, 32);

      // 1. Draw background circle
      ctx.beginPath();
      ctx.arc(16, 16, 14, 0, Math.PI * 2);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      ctx.stroke();

      // 2. Draw progress arc
      ctx.beginPath();
      const startAngle = -Math.PI / 2;
      const endAngle = startAngle + (Math.PI * 2 * progress);
      ctx.arc(16, 16, 14, startAngle, endAngle);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.stroke();

      // 3. Draw number
      const displayText = String(text);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (displayText.length > 1) {
        ctx.font = '900 16px "Arial", sans-serif';
      } else {
        ctx.font = '900 20px "Arial", sans-serif';
      }

      ctx.fillText(displayText, 16, 17);

      // 4. Update favicon
      link.href = canvas.toDataURL('image/png');
    };

    // Base32 decode
    function base32Decode(base32) {
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
      let bits = '';
      let hex = '';

      base32 = base32.toUpperCase().replace(/=+$/, '');

      for (let i = 0; i < base32.length; i++) {
        const val = alphabet.indexOf(base32.charAt(i));
        if (val === -1) throw new Error('Invalid Base32 character');
        bits += val.toString(2).padStart(5, '0');
      }

      for (let i = 0; i + 8 <= bits.length; i += 8) {
        const chunk = bits.substr(i, 8);
        hex += parseInt(chunk, 2).toString(16).padStart(2, '0');
      }

      return new Uint8Array(hex.match(/.{2}/g).map(byte => parseInt(byte, 16)));
    }

    // HMAC-SHA1
    async function hmacSHA1(key, message) {
      const cryptoKey = await crypto.subtle.importKey(
        'raw',
        key,
        { name: 'HMAC', hash: 'SHA-1' },
        false,
        ['sign']
      );

      const signature = await crypto.subtle.sign('HMAC', cryptoKey, message);
      return new Uint8Array(signature);
    }

    // TOTP code generation
    async function generateTOTPCode(secret, timeStep = 30, digits = 6) {
      try {
        const key = base32Decode(secret);
        const epoch = Math.floor(Date.now() / 1000);
        const counter = Math.floor(epoch / timeStep);

        const counterBuffer = new ArrayBuffer(8);
        const counterView = new DataView(counterBuffer);
        counterView.setUint32(4, counter, false);

        const hmac = await hmacSHA1(key, new Uint8Array(counterBuffer));

        const offset = hmac[hmac.length - 1] & 0xf;
        const code = (
          ((hmac[offset] & 0x7f) << 24) |
          ((hmac[offset + 1] & 0xff) << 16) |
          ((hmac[offset + 2] & 0xff) << 8) |
          (hmac[offset + 3] & 0xff)
        ) % Math.pow(10, digits);

        return code.toString().padStart(digits, '0');
      } catch (error) {
        throw new Error('TOTP generation failed: ' + error.message);
      }
    }

    this.generateCode = generateTOTPCode;

    // Generate and display TOTP for a specific secret
    async function generateTOTP(secret, index) {
      try {
        await updateTOTP(secret, index);
      } catch (error) {
        const totpResult = document.getElementById(`totpResult-${index}`);
        if (totpResult) {
            totpResult.innerHTML = `<div class="error">${error.message}</div>`;
        }
      }
    }

    // Mechanical flip: independent half-plates, no additional recurring timer.
    function flipHalf(tile, n, side, z) {
      const h = document.createElement('div');
      h.className = 'totp-flip-half ' + side;
      h.style.zIndex = z;
      const text = document.createElement('div');
      text.className = 'totp-flip-number'; text.textContent = n;
      const shade = document.createElement('div'); shade.className = 'totp-flip-shade';
      h.append(text, shade); tile.append(h); return h;
    }
    function settleFlip(tile, n) {
      tile.replaceChildren(); flipHalf(tile,n,'top',1); flipHalf(tile,n,'bottom',1);
    }
    function normalizeFlipMs(speed) { const n=Number(speed); return speed == null ? 480 : n>=50 ? Math.min(1500,n) : Math.round(1300*Math.pow(.72,(n>=1&&n<=10?n:5)-1)/10)*10; }
    const curveDefaults = {single:[69,10,100,22,75],extra:[18,9,100,10,85]};
    function normalizeCurve(value, extra=false) {
      const d=curveDefaults[extra?'extra':'single'];
      const p=d.map((v,i)=>Number.isFinite(value?.[i])?Math.max(5,Math.min(i>=3?95:100,value[i])):v);
      p[3]=Math.min(90,p[3]); p[4]=Math.max(p[3]+5,p[4]); return p;
    }
    function curveRatio(x,p) {const smooth=t=>t*t*(3-2*t);return x<p[3]?p[0]+(p[1]-p[0])*smooth(x/p[3]):x>p[4]?p[1]+(p[2]-p[1])*smooth((x-p[4])/(100-p[4])):p[1];}
    function flipDurations(speed,count,extra=false,curves) {
      const base=normalizeFlipMs(speed),p=normalizeCurve(curves?.[extra?'extra':'single'],extra);
      return Array.from({length:count},(_,i)=>Math.max(16,Math.round(base*(count<=2?1:curveRatio(i*100/(count-1),p)/100))));
    }
    window.SiteTotpCurve={normalize:normalizeCurve,ratio:curveRatio,durations:flipDurations};
    async function stepFlip(tile, old, next, up, duration, first, last) {
      tile.replaceChildren();
      const a = up ? 'bottom' : 'top', b = up ? 'top' : 'bottom', sign = up ? 1 : -1;
      const ms = duration / 2;
      const accelerate = 'cubic-bezier(.37,.01,.94,.35)';
      const brake = 'cubic-bezier(.15,.45,.28,1)';
      const outEase = first ? (up ? 'cubic-bezier(.25,.1,.65,.8)' : accelerate) : 'linear';
      const inEase = last ? (up ? 'cubic-bezier(.15,.65,.35,1)' : brake) : 'linear';
      flipHalf(tile,next,a,1); flipHalf(tile,old,b,1);
      const o = flipHalf(tile,old,a,3), f = flipHalf(tile,next,b,4);
      o.classList.add('totp-flip-outgoing');
      const outgoing = o.animate([{transform:'rotateX(0deg)'},{transform:`rotateX(${sign*90}deg)`}],{duration:ms,fill:'forwards',easing:outEase});
      o.lastChild.animate([{opacity:0},{opacity:1}],{duration:ms,fill:'forwards'});
      f.classList.add('totp-flip-incoming');
      f.style.visibility='hidden';
      await outgoing.finished; o.remove(); f.style.visibility='visible';
      const incomingFrames = last ? [
        {transform:`rotateX(${-sign*90}deg)`,offset:0,easing:inEase},
        {transform:'rotateX(0deg)',offset:.88,easing:'ease-out'},
        {transform:`rotateX(${-sign*1.2}deg)`,offset:.94,easing:'ease-in'},
        {transform:'rotateX(0deg)',offset:1}
      ] : [{transform:`rotateX(${-sign*90}deg)`},{transform:'rotateX(0deg)'}];
      const anim = f.animate(incomingFrames,{duration:ms,fill:'both',easing:last?'linear':inEase});
      f.lastChild.animate([{opacity:1},{opacity:0}],{duration:ms,fill:'both'});
      await anim.finished; settleFlip(tile,next);
    }
    function renderMechanical(result, code, index, direction, speed, preview=false, stagger=150, extra=false, curves) {
      const previous = result.dataset.flipCode;
      if (previous === code) return;
      result.dataset.flipCode = code;
      const token = Symbol(); result.flipToken = token;
      result.innerHTML = `<div class="totp-result" onclick="copyToClipboard('${code}', ${index})"><div class="totp-code totp-mechanical" aria-label="${code}"></div><div class="copy-tick" id="copyTick-${index}"><svg viewBox="0 0 24 24"><path d="M20.285 2l-11.285 11.567-5.286-5.011-3.714 3.716 9 8.728 15-15.285z"/></svg></div></div>`;
      const board = result.querySelector('.totp-code');
      const up = direction === 'up';
      const valid = () => result.isConnected && result.flipToken === token;
      [...code].forEach((target,i) => {
        const tile = document.createElement('div'); tile.className = 'digit totp-flip-tile';
        tile.setAttribute('aria-hidden','true'); board.append(tile);
        let n = Number(previous?.[i] ?? 0), end = Number(target);
        settleFlip(tile,n);
        if ((!extra && n === end) || document.hidden || (!preview && document.querySelector('.site-flipbook')) || !tile.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { settleFlip(tile,end); return; }
        setTimeout(async () => {
          try {
            const count = (up ? n - end + 10 : end - n + 10) % 10 + (extra ? 10 : 0);
            const durations = flipDurations(speed, count, extra, curves);
            let step = 0;
            while (step < count && valid() && !document.hidden && (preview || !document.querySelector('.site-flipbook'))) {
              const next = (n + (up ? 9 : 1)) % 10;
              await stepFlip(tile,n,next,up,durations[step],step === 0,step === count - 1); step++; n = next;
            }
          } catch (_) { /* settle safely if animation is interrupted */ }
          if (valid()) settleFlip(tile,end);
        }, i*Math.max(0,Math.min(1500,Number(stagger)||0)));
      });
    }

    function settleLiveFlips(){document.querySelectorAll('[id^="totpResult-"][data-flip-code]').forEach(host=>{host.flipToken=Symbol();host.querySelectorAll('.totp-flip-tile').forEach((tile,i)=>{tile.getAnimations({subtree:true}).forEach(a=>a.cancel());settleFlip(tile,Number(host.dataset.flipCode[i]));});});}
    document.addEventListener('visibilitychange',()=>{if(document.hidden)settleLiveFlips();});
    document.addEventListener('site-flipbook-open',settleLiveFlips);
    window.totpPreviewMotion = (host,direction,speed,effect='slide',stagger=150,extra=false,curves) => {
      if (host.previewBusyUntil > performance.now()) return;
      const previous=host.dataset.previewCode||'123456';
      const target=previous==='123456'?'654321':'123456';
      host.dataset.previewCode=target;
      host.flipToken = Symbol();
      if (effect === 'flip') {
        host.previewBusyUntil=performance.now()+Math.max(...[...target].map((n,i)=>{const steps=(Number(n)-Number(previous[i])+10)%10;return flipDurations(speed,(direction==='up'?(10-steps)%10:steps)+(extra?10:0),extra,curves).reduce((sum,ms)=>sum+ms,0)+i*stagger;}));
        host.dataset.flipCode=previous; renderMechanical(host,target,-1,direction,speed,true,stagger,extra,curves);
        host.querySelector('.totp-result')?.removeAttribute('onclick');
        return;
      }
      host.previewBusyUntil=performance.now()+750;
      host.dataset.slideCode=target; delete host.dataset.flipCode;
      host.innerHTML = '<div class="totp-result"><div class="totp-code">'+[...previous].map(n=>`<span class="digit"><span>${n}</span></span>`).join('')+'</div></div>';
      host.querySelectorAll('.digit').forEach((tile,i)=>{
        const face=tile.firstElementChild;
        const next=target[i];
        if(face.textContent===next) return;
        setTimeout(()=>{
          if(!host.contains(tile)) return;
          tile.classList.add('flip');
          setTimeout(()=>{if(host.contains(tile)) face.textContent=next;},250);
          setTimeout(()=>tile.classList.remove('flip'),500);
        },i*50);
      });
    };
    // Update TOTP display with flip animation
    async function updateTOTP(secret, index) {
      try {
        const code = await generateTOTPCode(secret);
        const totpResult = document.getElementById(`totpResult-${index}`);

        if (!totpResult) return;
        if (secretKeys[index]?.effect === 'flip') {
          renderMechanical(totpResult, code, index, secretKeys[index].direction, secretKeys[index].speed,false,secretKeys[index].stagger??150,secretKeys[index].extra,secretKeys[index].curves);
          return;
        }
        const currentCodeElement = totpResult.querySelector('.totp-code');
        if (currentCodeElement) {
          const currentCode = currentCodeElement.innerText.replace(/[\n\r]/g, '').trim();
          if (currentCode === code) {
            return;
          }
        }

        const currentUpdate = Date.now();

        const digits = code.split('');

        const digitElements = digits.map((digit, i) => {
          return `<span class="digit" data-update="${currentUpdate}" data-index="${i}"><span>${digit}</span></span>`;
        }).join('');

        totpResult.innerHTML = `
				<div class="totp-result" onclick="copyToClipboard('${code}', ${index})">
					<div class="totp-code" >${digitElements}</div>
					<div class="copy-tick" id="copyTick-${index}">
						<svg viewBox="0 0 24 24">
							<path d="M20.285 2l-11.285 11.567-5.286-5.011-3.714 3.716 9 8.728 15-15.285z"/>
						</svg>
					</div>
				</div>
			`;

        const digitSpans = totpResult.querySelectorAll('.digit');
        digitSpans.forEach((digitSpan, i) => {
          setTimeout(() => {
            if (digitSpan.getAttribute('data-update') == currentUpdate) {
              digitSpan.classList.add('flip');
            }
          }, i * 50);
        });

        setTimeout(() => {
          const flipElements = totpResult.querySelectorAll('.digit.flip');
          flipElements.forEach(el => {
            if (el.getAttribute('data-update') == currentUpdate) {
              el.classList.remove('flip');
            }
          });
        }, 500 + (digits.length - 1) * 50);

      } catch (error) {
        const totpResult = document.getElementById(`totpResult-${index}`);
        totpResult.innerHTML = `<div class="error">${error.message}</div>`;
      }
    }

    // Web Worker for timing
    const workerScript = `
let duration = 30;
function loop() {
    let timeLeft = duration - (Math.floor(Date.now() / 1000) % duration);
    postMessage(timeLeft);
    setTimeout(loop, 200);
}
loop();
`;

    const blob = new Blob([workerScript], { type: "application/javascript" });
    const worker = new Worker(URL.createObjectURL(blob));

    // Keep the favicon independent of requestAnimationFrame (paused in background tabs).
    let lastFaviconSecond = -1;
    function updateCountdownFavicon() {
      if (!countdownRunning || !secretKeys.length || window.viewMode !== 'card') return;
      const now = Math.floor(Date.now() / 1000);
      if (now === lastFaviconSecond) return;
      lastFaviconSecond = now;
      const remaining = 30 - now % 30;
      refreshFaviconWithNumber(remaining / 30, remaining);
    }
    worker.onmessage = updateCountdownFavicon;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { lastFaviconSecond = -1; updateCountdownFavicon(); }
    });

    // initTOTP
    function initTOTP() {
      secretKeys.forEach((secret, index) => {
        setTimeout(() => {
          generateTOTP(secret.key, index);
        }, index * 100);
      });
      startCountdown();
    }

    // Countdown timer
    function startCountdown() {
      const PERIOD = 30;
      const circle = document.querySelector('.progress-circle');
      const radius = parseFloat(circle.getAttribute('r'));
      const circumference = 2 * Math.PI * radius;
      circle.style.strokeDasharray = circumference;

      let periodStartTime = Math.floor(Date.now() / 1000 / PERIOD) * PERIOD;
      let lastPeriod = Math.floor(Date.now() / 1000 / PERIOD);
      let isResetting = false;
      let lastTimeLeft = -1;

      const resetCircle = () => {
        if (isResetting) return;
        isResetting = true;

        const ripple = document.getElementById('rippleCircle');
        ripple.classList.remove('animate');
        void ripple.offsetWidth;
        ripple.classList.add('animate');

        circle.style.transition = 'none';
        circle.style.strokeDashoffset = 0;
        circle.style.opacity = '0';

        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            circle.style.transition = 'opacity 0.4s ease-in';
            circle.style.opacity = '1';

            setTimeout(() => {
              circle.style.transition = 'stroke-dashoffset 1s linear';
              isResetting = false;
            }, 450);
          });
        });
      };

      if (countdownRunning) return;
      countdownRunning = true;
      lastFaviconSecond = -1;
      updateCountdownFavicon();
      const update = () => {
        if (!countdownRunning) return;
        const now = Math.floor(Date.now() / 1000);
        const currentPeriod = Math.floor(now / PERIOD);
        let timeLeft = PERIOD - (now - periodStartTime);

        if (timeLeft <= 0 || timeLeft > PERIOD) {
          periodStartTime = Math.floor(now / PERIOD) * PERIOD;
          timeLeft = PERIOD - (now - periodStartTime);
        }

        const progress = timeLeft / PERIOD;

        if (timeLeft !== lastTimeLeft) {
          updateDigit(timeLeft);
          lastTimeLeft = timeLeft;
        }

        if (currentPeriod !== lastPeriod) {
          resetCircle();
          secretKeys.forEach((secret, index) => {
            setTimeout(() => generateTOTP(secret.key, index), index * 50);
          });
          lastPeriod = currentPeriod;
          periodStartTime = currentPeriod * PERIOD;
        }

        if (!isResetting) {
          circle.style.strokeDashoffset = circumference * (1 - progress);
          updateCountdownFavicon();
        }

        requestAnimationFrame(update);
      };

      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          const now = Math.floor(Date.now() / 1000);
          circle.style.transition = 'none';
          periodStartTime = Math.floor(now / PERIOD) * PERIOD;
          lastPeriod = Math.floor(now / PERIOD);
          isResetting = false;

          lastTens = -1;
          lastOnes = -1;
          isAnimatingTens = false;
          isAnimatingOnes = false;

          const timeLeft = PERIOD - (now - periodStartTime);
          const progress = timeLeft / PERIOD;

          updateDigit(Math.max(1, timeLeft));

          circle.style.strokeDashoffset = circumference * (1 - progress);

          setTimeout(() => {
            circle.style.transition = 'stroke-dashoffset 0.8s linear';
          }, 40);

          secretKeys.forEach((secret, index) => {
            setTimeout(() => generateTOTP(secret.key, index), index * 50);
          });
        } else {
          circle.style.transition = 'none';
        }
      });

      update();
    }

    let lastTens = -1;
    let lastOnes = -1;
    let isAnimatingTens = false;
    let isAnimatingOnes = false;

    function updateDigitSlot(slotId, newChar, isAnimatingFlag, setFlag) {
      const slot = document.getElementById(slotId);
      const wrapper = slot.querySelector('.digit-wrapper');
      const current = wrapper.querySelector('.digit-current');
      const next = wrapper.querySelector('.digit-next');

      if (isAnimatingFlag) return;
      setFlag(true);

      next.textContent = newChar;
      next.style.transform = 'translateY(100%)';

      wrapper.classList.remove('animating');
      void wrapper.offsetWidth;
      wrapper.classList.add('animating');

      setTimeout(() => {
        current.textContent = newChar;
        current.style.transform = 'translateY(0)';
        next.style.transform = 'translateY(100%)';
        wrapper.classList.remove('animating');
        setFlag(false);
      }, 260);
    }

    function updateDigit(timeLeft) {
      const str = String(timeLeft).padStart(2, '0');
      const tens = str[0];
      const ones = str[1];

      if (tens !== lastTens) {
        updateDigitSlot('digitTens', tens, isAnimatingTens, v => isAnimatingTens = v);
        lastTens = tens;
      }
      if (ones !== lastOnes) {
        updateDigitSlot('digitOnes', ones, isAnimatingOnes, v => isAnimatingOnes = v);
        lastOnes = ones;
      }
    }

    // Copy to clipboard (TOTP)
    async function copyToClipboard(text, index) {
      try {
        await navigator.clipboard.writeText(text);

        const tick = document.getElementById(`copyTick-${index}`);
        if (tick) {
          tick.style.display = 'block';
          setTimeout(() => {
            tick.style.display = 'none';
          }, 2000);
        }
      } catch (err) {
        showToast('複製失敗，請手動複製驗證碼');
      }
    }

    // 4. Expose hooks for renderGrid
    window.totpSkipItem = function(it) {
      return !!it.totp;
    };

    window.totpRenderCard = function(container, block) {
      block.itemlist.forEach(group => {
        group.item.forEach(it => {
          if (it.totp && !it._hidden) {
            secretKeys.push({
              title: group.name ?? "未命名",
              key: it.totp,
              effect: it._totpEffect,
              direction: it._totpDirection, speed: it._totpSpeed, stagger: it._totpStagger, extra: it._totpExtra === true, curves: it._totpCurves
            });

            const totpDiv = document.createElement("div");
            totpDiv.className = "list-totp";

            const id = `totpResult-${totpCounter++}`;
            totpDiv.innerHTML = `<div id="${id}"></div>`;

            container.appendChild(totpDiv);
          }
        });
      });
    };

    function updateCountdownPosition() {
      var tb = document.getElementById('toolbar');
      if (tb) {
        var tbRect = tb.getBoundingClientRect();
        var tbPos = document.body.classList.contains('tb-right') ? 'right'
                  : document.body.classList.contains('tb-left') ? 'left' : '';
        if (tbPos === 'right') countdownEl.style.right = (tbRect.width + 12) + 'px';
        else countdownEl.style.right = '12px';
      } else {
        countdownEl.style.right = '60px';
      }
    }

    window.totpAfterRender = function() {
      if (secretKeys.length > 0) {
        countdownEl.style.display = '';
        updateCountdownPosition();
        initTOTP();
      } else {
        countdownEl.style.display = 'none';
        countdownRunning = false;
        if (window.viewMode === 'card') setHomeFavicon();
      }
    };

    // Expose a pre-render hook to clear secretKeys before each renderGrid cycle
    window.totpBeforeRender = function() {
      secretKeys.length = 0;
      totpCounter = 0;
    };

    // 5. Expose window.copyToClipboard for onclick in generated HTML
    window.copyToClipboard = copyToClipboard;

    // 6. Expose window.refreshFaviconWithNumber for favicon updates
    window.refreshFaviconWithNumber = refreshFaviconWithNumber;
  }
});
