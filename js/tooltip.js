(() => {
  'use strict';
  if (window.SiteTooltip) return;
  let tip, active, timer;
  const clamp = (n,min,max) => Math.max(min,Math.min(n,max));
  function hide(){clearTimeout(timer);active=null;if(tip){tip.classList.remove('visible');tip.style.visibility='hidden';}}
  function target(node){return node instanceof Element ? node.closest('[data-tooltip]') : null;}
  function eligible(el){
    if(el?.matches('.tb-submenu-item[aria-expanded="true"]')) return false;
    if(!el?.isConnected || el.matches(':disabled') || !el.dataset.tooltip || el.closest('[inert],.show-labels') && el.matches('button')) return false;
    const rule=el.dataset.tooltipOverflow;
    if(rule){const field=rule==='true'?el:el.querySelector(rule);if(!field || (field.scrollWidth<=field.clientWidth+1 && field.scrollHeight<=field.clientHeight+1))return false;}
    return true;
  }
  function show(el){
    if(!eligible(el))return;
    el.removeAttribute('title');
    if(!tip){tip=document.createElement('div');tip.className='site-tooltip';tip.setAttribute('role','tooltip');document.body.append(tip);}
    const host=el.closest('dialog[open]') || document.body;
    if(tip.parentNode!==host)host.append(tip);
    tip.textContent=el.dataset.tooltip;
    const style=getComputedStyle(el), area=el.closest('[data-area]')?.dataset.area;
    const theme=document.documentElement.dataset.theme;
    const light=theme==='light'||(theme==='system'&&matchMedia('(prefers-color-scheme:light)').matches);
    let bg=style.getPropertyValue('--tb-hint-bg').trim();
    if(!light&&area==='B2C')bg='rgba(190,255,0,.4)';
    else if(!light&&area==='B2E')bg='rgba(0,220,255,.4)';
    else if(el.classList.contains('has-tooltip')&&!el.closest('.bm-grid'))bg=style.getPropertyValue('--hint-bg').trim();
    const colors={danger:'rgba(164,61,69,.96)',success:'rgba(50,123,82,.96)',warning:'rgba(133,92,24,.96)',info:'rgba(52,107,160,.96)'}; const custom=el.dataset.tooltipColor; const override=(custom&&CSS.supports('color',custom)?custom:null)||colors[el.dataset.tooltipType]; tip.style.setProperty('--tip-bg',override||bg);tip.style.color=override?'#fff':style.getPropertyValue('--hint-text');
    const r=el.getBoundingClientRect(), w=tip.offsetWidth,h=tip.offsetHeight,g=10,m=8;
    const toolbar=el.closest('#toolbar');
    let preferred=el.dataset.tooltipPlacement || (el.classList.contains('to-bottom')?'bottom':el.classList.contains('tb-submenu-item')?'left':toolbar?.classList.contains('tb-right')?'left':toolbar?.classList.contains('tb-left')?'right':toolbar?.classList.contains('tb-top')?'bottom':'top');
    const space={top:r.top-g-m,bottom:innerHeight-r.bottom-g-m,left:r.left-g-m,right:innerWidth-r.right-g-m};
    const opposite={top:'bottom',bottom:'top',left:'right',right:'left'};
    const fits=s=>space[s]>=(s==='top'||s==='bottom'?h:w);
    const bmBar=el.closest('.bm-viewbar');const lower=!!el.closest('.bm-viewbar.bm-double .bm-quick-search');if(bmBar&&!override){tip.style.setProperty('--tip-bg','rgba(49,94,112,.95)');tip.style.color='#fff';}const side=(lower?['bottom','left','right']: [preferred,opposite[preferred],'bottom','top','right','left']).find(fits)||Object.keys(space).sort((a,b)=>space[b]-space[a])[0];
    let x=r.left+(r.width-w)/2,y=r.top+(r.height-h)/2;
    if(side==='top')y=r.top-h-g;if(side==='bottom')y=r.bottom+g;if(side==='left')x=r.left-w-g;if(side==='right')x=r.right+g;
    x=clamp(x,m,innerWidth-w-m);y=clamp(y,m,innerHeight-h-m);
    tip.style.left=x+'px';tip.style.top=y+'px';tip.dataset.side=side;
    tip.style.setProperty('--tip-arrow', (side==='top'||side==='bottom'?clamp(r.left+r.width/2-x,10,w-10):clamp(r.top+r.height/2-y,10,h-10))+'px');
    tip.style.removeProperty('visibility');tip.classList.add('visible');
  }
  function enter(el){if(el===active)return;hide();if(!eligible(el))return;active=el;timer=setTimeout(()=>{if(active===el)show(el)},160);}
  document.addEventListener('pointerover',e=>{if(e.pointerType!=='touch')enter(target(e.target));});
  document.addEventListener('pointerout',e=>{if(active&&!active.contains(e.relatedTarget))hide();});
  document.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))enter(target(e.target));});
  document.addEventListener('focusout',e=>{if(!active?.dataset.tooltipSlide)hide();});document.addEventListener('pointerdown',e=>{if(!active?.dataset.tooltipSlide||!active.contains(e.target))hide();},true);document.addEventListener('dragstart',hide,true);document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
  window.addEventListener('scroll',hide,true);window.addEventListener('resize',hide);
  new MutationObserver(()=>{if(active&&!active.isConnected)hide();}).observe(document.body,{childList:true,subtree:true});
  new MutationObserver(records=>{if(!active?.dataset.tooltipSlide||!tip?.classList.contains('visible')||!records.some(r=>r.target===active))return;const old=tip.textContent,next=active.dataset.tooltip;if(old===next)return;show(active);const clip=document.createElement('span');clip.style.cssText='display:block;overflow:hidden;height:1.4em;line-height:1.4em';const stack=document.createElement('span');stack.style.display='block';for(const value of [old,next]){const row=document.createElement('span');row.style.display='block';row.textContent=value;stack.append(row);}clip.append(stack);tip.replaceChildren(clip);stack.animate([{transform:'translateY(0)'},{transform:'translateY(-50%)'}],{duration:250,fill:'forwards'}).onfinish=()=>{if(tip.contains(stack))tip.textContent=next;};}).observe(document.body,{subtree:true,attributes:true,attributeFilter:['data-tooltip']});
  window.SiteTooltip={hide};
  document.documentElement.classList.add('site-tooltip-ready');
})();
