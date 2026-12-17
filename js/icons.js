'use strict';
// Inline SVG icon set (no emojis). I('name') returns markup; <span data-ic="name"> in the HTML is filled in automatically.
const ICONS={
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
 play:'<path d="M7 4l13 8-13 8z" fill="currentColor"/>',
 pause:'<path d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z" fill="currentColor"/>',
 trophy:'<path d="M7 4h10v5a5 5 0 01-10 0zM7 6H4v2a3 3 0 003 3M17 6h3v2a3 3 0 01-3 3M12 14v4M8 21h8M9 18h6"/>',
 flag:'<path d="M5 21V4M5 5h13l-2.5 4L18 13H5"/>',
 lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
 crown:'<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
 check:'<path d="M4 12.5l5 5L20 6.5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 refresh:'<path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
 close:'<path d="M5 5l14 14M19 5L5 19"/>',
 gamepad:'<rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7.5 10.5v4M5.5 12.5h4M15.5 11.5h.01M18 13.5h.01"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
 door:'<path d="M14 4H6v16h8M14 12h7M18 9l3 3-3 3"/>',
 coin:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/>',
 car:'<path d="M3 16v-3l2-5h14l2 5v3zM3 16v2h3v-2M18 16v2h3v-2M6 13h12"/>',
 arrowL:'<path d="M15 5l-7 7 7 7"/>',arrowR:'<path d="M9 5l7 7-7 7"/>',
 skip:'<path d="M5 5l8 7-8 7zM13 5l8 7-8 7z" fill="currentColor"/>',
 bolt:'<path d="M13 2L5 14h6l-1 8 8-12h-6z" fill="currentColor"/>',
 wing:'<path d="M3 15c6-1 10-5 18-9-1 6-5 11-12 13z"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
 shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'
};
function I(n,cls){return `<svg class="ic ${cls||''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]||''}</svg>`;}
// coloured status dot and medal badge (rank 1-3 gold/silver/bronze)
const dot=on=>`<span class="dot ${on?'on':''}"></span>`;
const medal=r=>r<=3?`<span class="medal m${r}">${r}</span>`:`<span class="medal">${r}</span>`;
function fillIcons(root){(root||document).querySelectorAll('[data-ic]').forEach(e=>{if(!e.firstChild||e.dataset.done!=='1'){e.insertAdjacentHTML('afterbegin',I(e.dataset.ic));e.dataset.done='1';}});}
document.addEventListener('DOMContentLoaded',()=>fillIcons());
