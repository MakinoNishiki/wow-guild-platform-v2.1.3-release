/* Render the edited map itself, including its chosen floor and local portraits. */
const FormationImage = (() => {
  const asDataURL = blob => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  async function rasterize(board, viewBox = '0 0 960 740', images = new Map()) {
    const svg = board.cloneNode(true);
    svg.setAttribute('viewBox',viewBox);
    svg.setAttribute('width','960');
    svg.setAttribute('height','740');
    svg.removeAttribute('id');
    // Inline the screen's typography before detaching from the site stylesheet.
    // Mechanic labels can have distinct alignment, sizes and alert colours.
    const styles = ['font-family','font-size','font-weight','text-anchor','dominant-baseline',
      'fill','stroke','stroke-width','stroke-linejoin','paint-order','letter-spacing','visibility'];
    const originals = board.querySelectorAll('text'), labels = svg.querySelectorAll('text');
    for (let i=0; i<labels.length; i++) {
      const computed = getComputedStyle(originals[i]);
      for (const key of styles) labels[i].style.setProperty(key,computed.getPropertyValue(key));
    }
    for (const node of svg.querySelectorAll('[style*="display: none"],.fm-hit,title,[data-log-overlay]')) node.remove();
    for (const node of svg.querySelectorAll('image')) {
      const url = node.getAttribute('href');
      if (!images.has(url)) images.set(url,fetch(url).then(async response => {
        if (!response.ok) throw Error('地图或图标读取失败，请重新载入后导出。');
        return asDataURL(await response.blob());
      }));
    }
    await Promise.all(Array.from(svg.querySelectorAll('image'), async node => {
      node.setAttribute('href',await images.get(node.getAttribute('href')));
    }));
    const data = new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'});
    const src = URL.createObjectURL(data);
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    } finally { URL.revokeObjectURL(src); }
  }
  async function capture(board, title, phase, instruction) {
    const img = await rasterize(board);
    const canvas = document.createElement('canvas');
    canvas.width=1920;
    canvas.height=1672;
    const ctx=canvas.getContext('2d');
    ctx.scale(2,2);
    ctx.fillStyle='#131e22'; ctx.fillRect(0,0,960,836);
    ctx.fillStyle='#edcc85'; ctx.font="bold 21px 'Microsoft YaHei',sans-serif";
    ctx.fillText(title+' · '+phase,18,33,925);
    ctx.drawImage(img,0,51,960,740);
    ctx.fillStyle='#d9e2df'; ctx.font="16px 'Microsoft YaHei',sans-serif";
    ctx.fillText(instruction,18,819,925);
    return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob ? resolve(blob) : reject(Error('图片导出失败。')),'image/png'));
  }
  return {capture,rasterize};
})();
