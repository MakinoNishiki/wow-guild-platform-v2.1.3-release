// REQ-233. Original scalable festival banners shared by the homepage and local review.
(() => {
  'use strict';
  const colors={
    winter:['#43101b','#8d1e2c','#ce3f41','#0c3432','#8ffaff'],
    lunar:['#530712','#a81b1e','#eb4430','#571929','#ffca52'],
    love:['#46142e','#9d3564','#d4618a','#4b1227','#ff9ac2'],
    spring:['#0c4138','#26735b','#79b674','#402759','#eab0ff'],
    children:['#182c51','#314e9a','#4485cc','#23296b','#ffcc62'],
    fire:['#62151a','#af3218','#ef6723','#263663','#ffac26'],
    brew:['#441d0c','#823812','#c27325','#3b1c12','#ffbe42'],
    hallow:['#271035','#562675','#904aba','#2c1439','#ff8b21']
  };
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const radial=(n,part)=>repeat(n,i=>`<g transform="rotate(${i*360/n})">${part}</g>`);
  const star='<path d="M0 -8 1.6 -1.6 7 0 1.6 1.6 0 8 -1.6 1.6 -7 0 -1.6 -1.6Z"/>';
  const motifs={
    winter:`<g stroke="#b5ebf4" stroke-linejoin="round" fill="none">
       ${radial(6,'<path d="M0 -4V-28 M-6 -24 0 -18 6 -24 M-7 -17 0 -11 7 -17" stroke-width="2.4"/><path d="M0 -27 -2 -30 0 -33 2 -30Z" fill="white"/><path d="M0 -10 -6 -11 -9 -5" stroke-width="1.5"/>')}
       <path d="M0 -9 8 -4 8 4 0 9 -8 4 -8 -4Z" fill="url(#gem)" stroke="url(#gold)" stroke-width="2"/></g>
       <g fill="white">${star}</g>`,
    hallow:`<path fill="url(#gold)" d="M-4 -14 Q-4 -29 11 -30L12 -26Q1 -24 3 -14"/>
       <g fill="url(#amber)" stroke="#b75116" stroke-width="1.5">
       <ellipse cx="-13" cy="2" rx="15" ry="19" transform="rotate(-16)"/>
       <ellipse cx="13" cy="2" rx="15" ry="19" transform="rotate(16)"/>
       <ellipse cy="4" rx="14" ry="20"/></g>
       <path d="M-21 -7 -5 0 Q-14 7 -21 -7M21 -7 5 0 Q14 7 21 -7M-20 6 -10 10 -8 7 -2 10 5 8 8 11 20 6 12 16 5 15 3 18 -4 18 -6 15 -12 16Z" fill="#481924" stroke="#ffdf66" stroke-width=".8"/>`,
    lunar:`<path d="M0 -32V22 M-3 22 -4 31M0 20V34 M3 22 4 31" stroke="#ffd07b" stroke-width="2.5"/>
      <ellipse rx="24" ry="18" fill="url(#red)" stroke="#f69d36" stroke-width="1.5"/>
      <g stroke="#ffbf4f" fill="none"><ellipse rx="15" ry="18"/><path d="M0 -17V17"/></g>
      <path fill="url(#gold)" d="M-11 -21H11V-16H-11ZM-11 16H11V21H-11Z"/>
      <path d="M0 -11 10 0 0 11 -10 0Z" fill="#f8ac2e" stroke="#fff7a1"/>
      <path d="M0 -7 6 0 0 7 -6 0Z" fill="#af1525"/>`,
    love:`<path d="M0 24Q-36 -1 -23 -15Q-12 -27 0 -11Q12 -27 23 -15Q36 -1 0 24Z" stroke="url(#gold)" stroke-width="3" fill="url(#red)"/>
       <path d="M-24 -9 -9 -16 0 -6 10 -16 24 -9 0 20Z" fill="#ff88ae"/><path d="M-24 -9 0 -6 0 20Z" fill="#a51c4d"/><path d="M0 -6 24 -9 0 20Z" fill="#e83d72"/>
       <path d="M-10 -15 0 -6 10 -15 0 20Z" fill="#fff" opacity=".28"/>
       <g fill="#fff7b8" transform="translate(-13 -10)">${star}</g>`,
    spring:`<path d="M0 -27C13 -27 22 -6 21 6C20 32 -20 32 -21 6C-22 -6 -13 -27 0 -27" fill="url(#gem)" stroke="url(#gold)" stroke-width="2"/>
      <path d="M-20 0 -10 -7 0 1 10 -7 20 0 M-20 8 -10 1 0 9 10 1 20 8" stroke="#fff3a5" stroke-width="3" fill="none"/>
      <g fill="#fff3c3"><circle cy="-14" r="3"/><circle cy="16" r="3"/></g>`,
    children:`<g transform="rotate(-18)">
       <path d="M0 12q-10 25 -30 8" stroke="#ffdc90" fill="none" stroke-width="2"/>
       <path d="M0 -29 23 -7 0 23 -23 -7Z" fill="#ffb839" stroke="#ffedb6" stroke-width="2"/>
       <path d="M0 -29 0 -7 -23 -7ZM0 -7V23L23 -7Z" fill="#f45343"/>
       <path d="M0 -29V23 M-23 -7H23" stroke="white" stroke-width="1.5"/></g>`,
    fire:`<path d="M-3 -31Q19 -15 13 -2Q19 -3 19 -10C36 28 -12 39 -21 11Q-25 1 -14 -12Q-14 -3 -9 -4Q0 -10 -3 -31" fill="url(#amber)" stroke="#ff9b38" stroke-width="2"/>
       <path d="M2 -8Q1 1 -7 6Q-12 19 1 23Q22 14 2 -8" fill="#fff9ad"/>`,
    brew:`<g transform="rotate(-12)"><rect x="11" y="-8" width="17" height="20" rx="8" stroke="url(#gold)" stroke-width="5" fill="none"/>
       <path d="M-20 -13H15V22H-20Z" fill="url(#amber)" stroke="#aa5418" stroke-width="2"/>
       <path d="M-13 -7V16 M-3 -7V16 M7 -7V16" stroke="#b95a17" stroke-width="3"/>
       <path d="M-22 15H17V22H-22ZM-22 -12H17V-7H-22Z" fill="url(#gold)"/>
       <path d="M-20 -9Q-30 -20 -16 -22Q-10 -32 0 -23Q18 -28 17 -12Q9 -7 2 -11C-8 -15 -2 4 -10 2Q-14 2 -15 -9Z" fill="#fff1c6"/></g>`
  };
  function standard(key,height){
    const [shadow,base,light,dark,accent]=colors[key];
    const sym=shape=>shape+'<g transform="translate(128 0) scale(-1 1)">'+shape+'</g>';
    const ring='<path d="M0 -42 5 -36 0 -31 -5 -36Z" fill="url(#gold)"/>';
    // Extend the cloth around the badge. Hardware and circular motifs stay at 1:1.
    const tail=height-208, drop=Math.round(tail*.32);
    const tuck=`M19 12H109L106 45 110 ${140+tail} 64 ${186+tail} 18 ${140+tail} 22 45Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 ${height}">
      <defs>
        <linearGradient id="folds">${[shadow,light,base,shadow,base,light,base,shadow,base,light,shadow].map((c,i)=>'<stop offset="'+[0,6,11,19,31,45,61,81,88,95,100][i]+'%" stop-color="'+c+'"/>').join('')}</linearGradient>
        <linearGradient id="shade" x2="0" y2="1"><stop stop-color="#080416" stop-opacity=".9"/><stop offset=".23" stop-color="#080416" stop-opacity=".05"/><stop offset=".76" stop-color="#140e20" stop-opacity=".35"/><stop offset="1" stop-color="#100e19" stop-opacity=".68"/></linearGradient>
        <linearGradient id="gold" x1=".18" x2=".76" y2=".9"><stop stop-color="#ac6021"/><stop offset=".18" stop-color="#fff0b0"/><stop offset=".39" stop-color="#ba722c"/><stop offset=".65" stop-color="#f9d27f"/><stop offset=".85" stop-color="#b57332"/><stop offset="1" stop-color="#ffdd93"/></linearGradient>
        <linearGradient id="rod" x2="0" y2="1"><stop stop-color="#64381d"/><stop offset=".3" stop-color="#ffe992"/><stop offset=".6" stop-color="#bf7b35"/><stop offset="1" stop-color="#3b1a0d"/></linearGradient>
        <radialGradient id="gem" cx=".38" cy=".26" r=".8"><stop stop-color="#fff"/><stop offset=".32" stop-color="${accent}"/><stop offset="1" stop-color="${dark}"/></radialGradient>
        <radialGradient id="field"><stop stop-color="${base}"/><stop offset="1" stop-color="${dark}"/></radialGradient>
        <radialGradient id="amber" cy=".23" r=".8"><stop stop-color="#ffef85"/><stop offset=".61" stop-color="#ff971c"/><stop offset="1" stop-color="#ce3408"/></radialGradient>
        <radialGradient id="red" cy=".32" r=".7"><stop stop-color="#ffa04a"/><stop offset=".62" stop-color="#eb3425"/><stop offset="1" stop-color="#960523"/></radialGradient>
        <pattern id="weave" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 0L4 4M0 4L4 0" stroke="#ffdc96" opacity=".11" stroke-width=".6"/></pattern>
      </defs>
      ${sym(`<path d="M21 13Q20 ${64+drop} 8 ${85+drop}L14 ${101+drop} 18 ${157+tail} 47 ${128+tail} 30 17" fill="url(#folds)" stroke="#794320"/>
      <path transform="translate(0 ${tail})" d="M20 135 13 150 17 143 15 169 27 157 29 142" fill="url(#gold)" stroke="#622d19"/>`)}
      <path d="${tuck}" fill="url(#folds)" stroke="#5d2e16" stroke-width="3"/>
      <path d="${tuck}" fill="url(#shade)" stroke="url(#gold)" stroke-width="1.8"/>
      <path d="${tuck}" fill="url(#weave)"/>
      <path d="M26 14 29 51 25 ${137+tail} 64 ${176+tail} 103 ${137+tail} 99 51 102 14 M32 14 35 51 31 ${135+tail} 64 ${168+tail} 97 ${135+tail} 93 51 96 14" fill="none" stroke="url(#gold)" stroke-width="1.8"/>
      ${sym(`<path d="M36 17 41 ${49+drop} 64 ${68+drop} 64 19" fill="${dark}"/>
        <path d="M36 17 41 ${47+drop} 64 ${66+drop} M21 ${132+tail}l12 -12 13 11 -7 5 -5 -4 3 -4 M33 ${120+tail}l31 31" fill="none" stroke="url(#gold)" stroke-width="2"/>
        <path d="M40 ${102+drop}l24 23V${147+tail}L41 ${124+tail}Z" fill="${dark}"/>
        <path d="M29 ${45+drop}q-21 19 -16 66" fill="none" stroke="url(#gold)" stroke-dasharray="2 1" stroke-width="2"/>
        <path transform="translate(0 ${drop})" d="M13 101 18 109 13 128 8 109Z" fill="url(#gem)" stroke="url(#gold)" stroke-width="1.7"/>
        <path d="M20 13Q28 ${32+drop} 63 ${38+drop}" stroke="url(#gold)" stroke-width="2.5" stroke-dasharray="2 1.2" fill="none"/>`)}
      ${tail>36?sym(`<path d="M64 22 54 ${21+drop} 64 ${38+drop} M40 ${108+drop}l1 ${16+tail-drop} 23 23 M46 ${112+drop}L51 ${118+tail}l13 19" fill="none" stroke="url(#gold)" stroke-width="1.6"/>
        <path d="M64 ${124+drop} 58 ${121+tail} 64 ${131+tail}" fill="url(#gold)"/>`):''}
      <g transform="translate(64 ${84+drop})">
        <path d="M0 -56 12 -38 41 -26 40 0 37 27 13 38 0 56 -13 38 -37 27 -40 0 -41 -26 -12 -38Z" fill="${dark}" stroke="url(#gold)" stroke-width="2.5"/>
        <circle r="39" fill="url(#field)" stroke="url(#gold)" stroke-width="2"/>
        <circle r="34" stroke="#ffdb8b" stroke-width=".9" stroke-dasharray="1.5 2" opacity=".7" fill="none"/>
        ${radial(4,ring)}
        ${motifs[key]}
      </g>
      <g transform="translate(0 ${tail})">
        <path d="M54 149 64 160 74 149 64 178ZM55 177 64 161 73 177 64 204Z" fill="url(#gold)" stroke="#613416" stroke-width="1.4"/>
        <path d="M58 177 64 167 70 177 64 196Z" fill="url(#gem)"/>
      </g>
      <path d="M8 7H120V16H8Z" fill="url(#rod)" stroke="#4a2717"/>
      ${sym(`<path d="M2 11 11 3 18 11 11 20Z" fill="url(#gold)" stroke="#5f361d"/>
        <path d="M7 11 11 7 14 11 11 15Z" fill="url(#gem)"/>
        <path d="M21 4H32V20L26 25 21 20Z M39 4H47V18L43 22 39 18Z" fill="url(#gold)" stroke="#61371b" stroke-width="1.2"/>`)}
      <path d="M49 12 64 1 79 12 64 30Z" fill="url(#gold)" stroke="#643717" stroke-width="1.3"/>
      <path d="M55 12 64 5 73 12 64 23Z" fill="url(#gem)" stroke="#5f3417"/>
      <g fill="#fff5d1"><g transform="translate(32 30) scale(.55)">${star}</g><g transform="translate(97 ${125+tail}) scale(.45)">${star}</g><g transform="translate(64 ${151+tail}) scale(.55)">${star}</g></g>
    </svg>`;
  }
  const flag=(key,height=208)=>Object.hasOwn(colors,key)
    ?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(standard(key,Math.max(208,Math.round(height)))):null;
  // Lengthen only the woven body when the hero wraps. The motif keeps its proportions.
  function fit(img){
    const {width,height}=img.getBoundingClientRect();
    if(!width||!height)return;
    const units=Math.max(208,Math.round(128*height/width));
    if(img.dataset.units===String(units))return;
    img.dataset.units=units;
    img.src=flag(img.dataset.holiday,units);
  }
  const observer=typeof ResizeObserver==='function'
    ?new ResizeObserver(entries=>entries.forEach(({target})=>fit(target))):null;
  flag.detach=img=>{
    observer?.unobserve(img);
    img.remove();
  };
  flag.mount=(hero,key)=>{
    if(!Object.hasOwn(colors,key))return;
    const img=document.createElement('img');
    img.className='hc-curtain hc-left hc-brand hc-long';
    img.alt='';
    img.setAttribute('aria-hidden','true');
    img.dataset.holiday=key;
    img.onerror=()=>flag.detach(img);
    hero.append(img);
    fit(img);
    observer?.observe(img);
    return img;
  };
  window.WBHolidayFlag=flag;
})();
