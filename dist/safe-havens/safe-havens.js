(async () => {
  const get = id => document.getElementById(id);
  const embedded = get('safe-havens-data');
  const data = embedded ? JSON.parse(embedded.textContent) :
    await fetch('safe_havens_data.json').then(response => {
      if (!response.ok) throw new Error('Research data unavailable');
      return response.json();
    });
  const observed = data.observed_and_estimated;
  const number = (value, digits = 0) => new Intl.NumberFormat('en-GB', {
    minimumFractionDigits:digits, maximumFractionDigits:digits,
  }).format(value);
  const rupees = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
  const percent = value => number(value * 100,2) + '%';
  const signed = (value, digits = 1) => (value > 0 ? '+' : '') + number(value,digits);
  const labels = ['Jewellery fabrication','Central banks and other institutions','Investment including ETFs','Technology'];
  const colours = ['#f5b841','#b47b39','#14b8a6','#e9d8b3'];
  const demand = get('demand-period');
  const toggle = get('demand-view');
  observed.gold_demand.forEach((row,index) => demand.add(new Option(row.period,index)));

  function bars(rows, {symmetric = false, digits = 0} = {}) {
    const max = Math.max(1,...rows.map(row=>Math.abs(row[1])));
    return '<div class="chart">' + rows.map(([label,value]) => {
      const span = Math.abs(value)/max*(symmetric ? 50 : 100);
      const start = symmetric ? 50 - (value < 0 ? span : 0) : 0;
      return `<div class="bar-row"><span>${label}</span><span aria-hidden="true" class="bar-track ${symmetric?'signed':''}"><i class="bar ${value<0?'negative':''}" style="left:${start}%;width:${span}%"></i></span><strong>${symmetric?signed(value,digits):number(value,digits)}</strong></div>`;
    }).join('') + '</div>';
  }

  function demandChart() {
    const row = observed.gold_demand[Number(demand.value)];
    const values = Object.values(row.categories);
    const total = row.four_sector_total_tonnes;
    const table = toggle.getAttribute('aria-pressed') === 'true';
    const entries = values.map((value,index)=>[labels[index],number(value,1),percent(value/total)]);
    let offset = 0;
    const fill = values.map((value,index)=>{
      const from = offset;
      offset += value/total*100;
      return `${colours[index]} ${from}% ${index===3?100:offset}%`;
    }).join(',');
    get('demand-display').innerHTML = table
      ? `<div class="table-scroll"><table><thead><tr><th>Sector</th><th>Tonnes</th><th>Share</th></tr></thead><tbody>${entries.map(entry=>'<tr>'+entry.map(value=>'<td>'+value+'</td>').join('')+'</tr>').join('')}<tr><th>Four-sector total</th><td>${number(total,1)}</td><td>100%</td></tr></tbody></table></div>`
      : `<div class="donut-layout"><div class="donut" style="background:conic-gradient(${fill})"><span>${number(total,1)}t</span></div><ul class="legend">${entries.map(([label,value,share],index)=>`<li><i style="background:${colours[index]}"></i>${label} · ${value}t · ${share}</li>`).join('')}</ul></div>`;
    get('demand-etf').innerHTML = 'Net ETF and similar-product flows · tonnes' +
      bars(observed.gold_demand.map(item=>[item.period,item.investment_components.etfs_and_similar_tonnes]),{symmetric:true,digits:1}) +
      'ETF flows sit inside investment. OTC and other demand are excluded.';
  }
  demand.addEventListener('change',demandChart);
  toggle.addEventListener('click',()=>{
    const table = toggle.getAttribute('aria-pressed') !== 'true';
    toggle.setAttribute('aria-pressed',String(table));
    toggle.textContent = table ? 'Show demand donut' : 'Show data table';
    demandChart();
  });
  demandChart();
  get('price-chart').innerHTML = bars(observed.gold_quarterly_price.map(row=>[row.period,row.value]),{digits:1});
  get('credit-chart').innerHTML = [
    ['Banks','banks_retail_gold_jewellery'],['NBFCs','nbfc_advances_to_individuals_against_gold'],
  ].map(([label,sector])=>'<h4>'+label+'</h4>'+bars(observed.india_credit.filter(row=>row.sector===sector).map(row=>[row.date,row.value]))).join('');
  get('commodity-chart').innerHTML = bars(observed.commodity_prices.map(row=>[
    row.commodity.replaceAll('_',' '),(row.values[2]/row.values[0]-1)*100,
  ]),{symmetric:true,digits:2});

  const form = get('stress-form');
  const stressMode={open:false};
  const stressTable=get('stress-table');
  stressTable.addEventListener('click',()=>{
    stressMode.open=!stressMode.open;
    stressTable.setAttribute('aria-pressed',String(stressMode.open));
    stressTable.textContent=stressMode.open?'Show readout cards':'Show data table';
    calculate();
  });
  const fields = form.elements;
  const bands = data.regulatory_parameters.ltv_bands;
  const bandLabels = ['≤ ₹2.5 lakh','Over ₹2.5 lakh to ₹5 lakh','Over ₹5 lakh'];
  bands.forEach((band,index)=>fields.band.add(new Option(bandLabels[index]+' · '+number(band.maximum_ltv*100)+'%',index)));
  fields.band.value = '2';

  function calculate() {
    fields.shock.disabled = fields.preset.value !== 'custom';
    const status = get('stress-status');
    const output = get('stress-output');
    const gauge = get('stress-gauge');
    if (!form.checkValidity()) {
      status.textContent = 'Enter a valid value in each enabled field to model a scenario.';
      delete status.dataset.breach;
      delete output.dataset.valid;
      output.replaceChildren();
      gauge.hidden = true;
      return;
    }
    const value = fields.collateral.valueAsNumber;
    const ltv = fields.ltv.valueAsNumber / 100;
    const rate = fields.interest.valueAsNumber / 100;
    const shock = (fields.shock.disabled ? Number(fields.preset.value) : fields.shock.valueAsNumber)/100;
    const fx = fields.fx.valueAsNumber/100;
    const band = bands[Number(fields.band.value)];
    const cap = band.maximum_ltv;
    const recognised = value*(1+shock);
    const principal = value*ltv;
    const debt = principal*(1+rate);
    const stressed = debt/recognised;
    const cash = Math.max(0,debt-cap*recognised);
    const mismatched = principal <= (band.loan_inr_min_exclusive ?? -1) || principal > (band.loan_inr_max_inclusive ?? Infinity);
    status.dataset.breach = String(stressed>cap);
    status.textContent = (stressed>cap ? 'Above the selected LTV ceiling.' : 'Within the selected LTV ceiling.') +
      (mismatched ? ' The initial principal falls outside the selected loan band.' : '');
    gauge.hidden = false;
    output.dataset.valid = 'true';
    get('collateral-original').textContent=rupees.format(value);
    get('collateral-after').textContent=rupees.format(recognised);
    gauge.style.setProperty('--used',Math.min(100,stressed*100)+'%');
    gauge.style.setProperty('--cap',(cap*100)+'%');
    get('ceiling-label').textContent=number(cap*100)+'% ceiling';
    get('gauge-balance').textContent='Debt at maturity '+rupees.format(debt)+' · Recognised collateral '+rupees.format(recognised);
    const buffer=cap-stressed;
    const rows = [
      ['Post-shock LTV',percent(stressed)],
      ['Maximum immediate fall before breach',percent(Math.max(0,1-ltv/cap))],
      ['Prudent initial principal LTV',percent(cap*(1+shock)/(1+rate))],
      ['Cash cure required',rupees.format(cash)],
      ['Safe LTV buffer',signed(buffer*100,2)+' pp'],
      ['Additional collateral required',rupees.format(Math.max(0,debt/cap-recognised))],
      ['FX-only local-price sensitivity',percent(fx)],
    ];
    output.innerHTML = stressMode.open
      ? '<div class="table-scroll"><table><thead><tr><th>Scenario metric</th><th>Value</th></tr></thead><tbody>'+
        rows.map(([label,value])=>`<tr><th>${label}</th><td><strong>${value}</strong></td></tr>`).join('')+'</tbody></table></div>'
      : rows.map(([label,value])=>`<div>${label}<strong>${value}</strong></div>`).join('');
    const detail={ratio:stressed/cap,cap,stressed,recognised,debt,cash};
    if(typeof safeHavensScroll==='object')safeHavensScroll.stress=detail;
    document.dispatchEvent(new CustomEvent('safe-havens-stress',{detail}));
  }
  form.addEventListener('input',calculate);
  form.addEventListener('submit',event=>event.preventDefault());
  const scenarios={fall12:[75,-12,0],fall20:[75,-20,0],bullet:[60,-20,12]};
  form.querySelectorAll('[data-scenario]').forEach(button=>button.addEventListener('click',()=>{
    const [ltv,shock,interest]=scenarios[button.dataset.scenario];
    fields.collateral.value=1000000;
    fields.band.value='2';
    fields.ltv.value=ltv;
    fields.preset.value=shock;
    fields.interest.value=interest;
    fields.fx.value=0;
    form.dispatchEvent(new Event('input'));
  }));
  for(const [name,min,max,step] of [
    ['collateral',10000,5000000,10000],['ltv',0,100,.1],['shock',-80,80,.1],
    ['interest',0,100,.1],['fx',-50,50,.1],
  ]){
    const field=fields[name];
    const slider=document.createElement('input');
    slider.type='range';
    slider.min=min;slider.max=max;slider.step=step;
    slider.setAttribute('aria-label',field.parentElement.firstChild.textContent.trim()+' slider');
    field.after(slider);
    const sync=()=>{slider.value=field.value;slider.disabled=field.disabled;};
    slider.addEventListener('input',()=>{field.value=slider.value;});
    form.addEventListener('input',sync);
    sync();
  }
  const mount = () => {
    try { installResearchCharts(window.THREE,data,form); }
    finally { calculate(); }
  };
  if(window.THREE) mount();
  else {
    document.addEventListener('safe-havens-three-ready',mount,{once:true});
    calculate();
  }
})().catch(()=>{
  const status = document.getElementById('stress-status');
  status.textContent = 'Interactive figures are unavailable. The research tables remain available below.';
});

function installResearchCharts(T, data, form) {
  const surface = document.createElement('canvas');
  const context = surface.getContext('webgl2',{alpha:true,antialias:true});
  if (!context) return;
  const renderer = new T.WebGLRenderer({canvas:surface,context,alpha:true,antialias:true});
  renderer.outputColorSpace = T.SRGBColorSpace;
  const observed = data.observed_and_estimated;
  const colours = [0xf5b841,0xb78152,0x14b8a6,0xe5d2a3];
  const fmt = (n,d=1) => new Intl.NumberFormat('en-GB',{maximumFractionDigits:d,minimumFractionDigits:d}).format(n);
  const cash = n => '₹'+new Intl.NumberFormat('en-IN',{maximumFractionDigits:0}).format(n);
  const demandLabels = ['Jewellery fabrication','Central banks and other institutions','Investment including ETFs','Technology'];
  const charts=[];
  const cube=new T.BoxGeometry(1,1,1);
  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  const projectedPoint = new T.Vector3();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0, last=0;
  const source = id=>data.sources[id]?.author_date || id || '';
  // Invert the timing curve's x coordinate before computing its eased y.
  function rise(t){
    let low=0,high=1;
    for(let i=0;i<12;i++){
      const u=(low+high)/2,v=1-u;
      if(3*v*v*u*.16+3*v*u*u*.3+u*u*u<t)low=u;else high=u;
    }
    return 1-(1-(low+high)/2)**3;
  }

  // A small studio probe gives the metal columns real reflections and a rim to catch.
  const studio=new T.Scene();
  studio.background=new T.Color(0x3d3024);
  for(const [position,size,color] of [[[-3,3,3],[6,2],0xffe2b0],[[4,1,1],[1.2,5],0xeef5ff],[[0,3,-4],[6,1.4],0x5fd9cb],[[0,-3,2],[5,2],0x4a3420]]){
    const panel=new T.Mesh(new T.PlaneGeometry(...size),new T.MeshBasicMaterial({color,side:T.DoubleSide}));
    panel.position.set(...position);panel.lookAt(0,0,0);studio.add(panel);
  }
  const probe=new T.PMREMGenerator(renderer);
  const reflections=probe.fromScene(studio,.08).texture;
  probe.dispose();

  function material(color) {
    return new T.MeshPhysicalMaterial({color,metalness:.82,roughness:.27,clearcoat:.65,clearcoatRoughness:.18,envMapIntensity:1.15});
  }

  function bar(chart, x, z, width, depth, color, title) {
    const mesh=new T.Mesh(cube,material(color));
    mesh.scale.set(width,.005,depth);
    mesh.position.set(x,0,z);
    mesh.userData.title=title;
    mesh.userData.bar=true;
    mesh.userData.baseWidth=width;
    mesh.userData.baseDepth=depth;
    mesh.userData.baseX=x;
    chart.items.add(mesh);
    return mesh;
  }

  function setHeight(mesh,value) {
    mesh.userData.height=value;
    mesh.scale.y=Math.max(.003,Math.abs(value));
    mesh.position.y=value/2;
  }

  function chart(id, description, build, existingToggle, names=['Show 3D view','Show 2D precision table']) {
    const exact=document.getElementById(id);
    const fig=document.createElement('figure');
    fig.className='research-3d';
    fig.innerHTML='<div class="chart-scroll" tabindex="0" role="region" aria-label="Scrollable 3D chart"><div class="chart-frame"><canvas aria-hidden="true"></canvas><div class="chart-labels" aria-hidden="true"></div></div></div><figcaption></figcaption><output class="chart-hint" aria-hidden="true" hidden></output>';
    fig.querySelector('figcaption').textContent=description;
    const caption=fig.querySelector('figcaption');
    const canvas=fig.querySelector('canvas');
    const hint=fig.querySelector('output');
    const scene=new T.Scene();
    scene.environment=reflections;
    const camera=new T.PerspectiveCamera(36,1,.1,50);
    const items=new T.Group();
    scene.add(items,new T.HemisphereLight(0xffe4bb,0x3a2415,1.4));
    const lamp=new T.DirectionalLight(0xffd291,2.6);
    lamp.position.set(1,6,4);
    const rimLight=new T.DirectionalLight(0x7fe7da,1.6);
    rimLight.position.set(-3,2.5,-4);
    scene.add(lamp,rimLight);
    const entry={id,fig,canvas,hint,caption,scene,camera,items,lamp,rimLight,visible:false,angle:0,progress:0,target:0,dirty:true,labels:[]};
    const labelLayer=fig.querySelector('.chart-labels');
    const leaders=document.createElementNS('http://www.w3.org/2000/svg','svg');
    leaders.setAttribute('viewBox','0 0 100 100');
    leaders.setAttribute('preserveAspectRatio','none');
    leaders.setAttribute('aria-hidden','true');
    leaders.classList.add('chart-leaders');
    labelLayer.before(leaders);
    entry.label=(text,x,y,z,style='',lead=false)=>{
      const label=document.createElement('span');
      label.className='chart-label '+style;
      label.textContent=text;
      labelLayer.append(label);
      const item={label,point:new T.Vector3(x,y,z)};
      if(lead){
        item.line=document.createElementNS('http://www.w3.org/2000/svg','line');
        item.line.setAttribute('stroke','#d8a657');
        item.line.setAttribute('stroke-width','1');
        item.line.setAttribute('vector-effect','non-scaling-stroke');
        leaders.append(item.line);
        item.anchor=new T.Vector3();
      }
      item.baseX=x;
      entry.labels.push(item);
      return item;
    };
    charts.push(entry);
    build(entry);
    if(entry.plotWidth)fig.style.setProperty('--plot-width',entry.plotWidth+'px');
    const toggle=existingToggle||document.createElement('button');
    toggle.type='button';
    if(!existingToggle) exact.before(toggle);
    exact.before(fig);
    function syncMode() {
      const table=toggle.getAttribute('aria-pressed')==='true';
      toggle.textContent=table?names[0]:names[1];
      fig.hidden=table;
      exact.hidden=!table;
      hint.hidden=true;
      entry.hovered=undefined;
      entry.dirty=true;
      wake();
    }
    toggle.addEventListener('click',()=>{
      if(!existingToggle) toggle.setAttribute('aria-pressed',String(toggle.getAttribute('aria-pressed')!=='true'));
      syncMode();
    });
    syncMode();
    canvas.addEventListener('pointermove',event=>{
      const bounds=canvas.getBoundingClientRect();
      pointer.set((event.clientX-bounds.left)/bounds.width*2-1,1-(event.clientY-bounds.top)/bounds.height*2);
      ray.setFromCamera(pointer,camera);
      const hit=ray.intersectObjects(items.children).find(({object})=>object.userData.title&&!object.userData.baseline)?.object;
      entry.hovered=hit;
      hint.hidden=!hit;
      if(hit){
        hint.textContent=[hit.userData.title,hit.userData.source].filter(Boolean).join(' · ');
        const box=fig.getBoundingClientRect();
        hint.style.left=Math.max(8,Math.min(event.clientX-box.left+12,box.width-hint.offsetWidth-8))+'px';
        hint.style.top=Math.max(8,event.clientY-box.top-hint.offsetHeight-14)+'px';
      }
      entry.dirty=true;
      wake();
    },{passive:true});
    canvas.addEventListener('pointerleave',()=>{
      hint.hidden=true;
      entry.hovered=undefined;
      entry.dirty=true;
      wake();
    });
    resizeObserver.observe(canvas);
    observer.observe(fig);
    return entry;
  }

  function wake(){if(!frame&&!document.hidden)frame=requestAnimationFrame(draw);}
  let idleOnly=false,lastRender=0;
  function draw(now){
    frame=0;
    const viewport=innerHeight/2;
    const available=charts.filter(item=>item.visible&&!item.fig.hidden);
    if(!available.length)return;
    // At rest only the idle float runs, so it is painted at 30 fps.
    if(idleOnly&&now-lastRender<33&&!available.some(item=>item.dirty)){wake();return;}
    const delta=last?Math.min(50,now-last):16.67;
    last=now;
    lastRender=now;
    const ease=reduced.matches?1:1-.94**(delta/16.67);
    available.sort((a,b)=>Math.abs(a.fig.getBoundingClientRect().top-viewport)-Math.abs(b.fig.getBoundingClientRect().top-viewport));
    const current=available.find(item=>item.dirty)||available[0];

    const {canvas,camera,scene}=current;
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const target=safeHavensScroll.measure(current.fig,true).progress;
    current.progress+=(target-current.progress)*(reduced.matches?1:1-.92**(delta/16.67));
    const depth=reduced.matches?.5:current.progress;
    const axis=depth-.5;
    current.target=axis*1.4;
    current.angle+=(current.target-current.angle)*ease;
    const sequence=current.id==='price-chart'?90:0;
    const age=now-current.entered;
    const elapsed=reduced.matches?1:Math.min(1,Math.max(0,(age-sequence*11)/780));
    const reveal=elapsed>=1?1:rise(elapsed);
    const idle=reduced.matches?0:now/1000;
    current.items.position.y=Math.sin(idle*1.1)*.025;
    current.rimLight.intensity=1.4+.5*Math.sin(idle*1.7);
    const settling=current.update?.(ease,reveal,depth)||false;
    let hoverSettling=false;
    for(const mesh of current.items.children){
      const info=mesh.userData;
      if(info.baseline)continue;
      if(info.custom){
        const lit=mesh===current.hovered&&!reduced.matches?1:0;
        info.highlight=(info.highlight||0)+(lit-(info.highlight||0))*Math.max(.18,ease);
        hoverSettling ||= Math.abs(lit-info.highlight)>.005;
        if(info.glow!==undefined)mesh.material.emissiveIntensity=info.glow+info.highlight*.35;
        continue;
      }
      const target=mesh===current.hovered&&!reduced.matches?1:0;
      info.highlight=(info.highlight||0)+(target-(info.highlight||0))*Math.max(.18,ease);
      hoverSettling ||= Math.abs(target-info.highlight)>.005;
      const scale=1+info.highlight*.06;
      const quarter=current.id==='price-chart'&&info.quarter===Math.min(10,Math.floor(depth*11));
      mesh.material.emissive.setHex(target||quarter?0xffa229:(info.baseGlow||0));
      mesh.material.emissiveIntensity=target?.34:quarter?.22:1;
      if(info.bar){
        const own=info.quarter===undefined||reduced.matches?reveal:rise(Math.min(1,Math.max(0,(age-info.quarter*sequence)/780)));
        const value=info.height*own;
        mesh.scale.set(info.baseWidth*scale,Math.max(.003,Math.abs(value)*scale),info.baseDepth*scale);
        mesh.position.y=value/2+Math.sign(value)*info.highlight*.04;
        if(current.id==='credit-chart')mesh.position.x=info.baseX*(.84+.28*depth);
      }else{
        mesh.scale.setScalar(scale);
        mesh.position.z=info.highlight*.12;
      }
    }
    // Narrow screens pull the camera back until every labelled point sits inside the frame.
    if(current.fitWidth!==rect.width){
      current.fitWidth=rect.width;current.fit=1;
      const box=new T.Box3().setFromObject(current.items);
      const probe=[...current.labels.map(item=>item.point)];
      if(!box.isEmpty())for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])probe.push(new T.Vector3(x,y,0));
      camera.aspect=rect.width/rect.height;
      for(let pass=0;pass<12;pass++){
        camera.position.set(0,current.eye||2,(current.distance||6.7)*.995*current.fit);
        camera.lookAt(0,current.centreY||0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
        const reach=Math.max(...probe.map(point=>Math.abs(projectedPoint.copy(point).project(camera).x)));
        if(reach<(rect.width<560?.74:.86))break;
        current.fit*=1.08;
      }
    }
    const distance=(current.distance||6.7)*(1.06-.13*depth)*(current.fit||1);
    const lateral=Math.sin(current.angle)*(current.id==='price-chart'?2.0:1.1);
    camera.position.set(lateral,(current.eye||2)+axis*.6,distance);
    camera.aspect=rect.width/rect.height;
    camera.lookAt(lateral*.22,current.centreY||0,0);
    camera.updateProjectionMatrix();
    const ratio=Math.min(devicePixelRatio||1,innerWidth<=768?1.75:2.25);
    const cssWidth=canvas.clientWidth,cssHeight=canvas.clientHeight;
    const w=Math.floor(cssWidth*ratio),h=Math.floor(cssHeight*ratio);
    if(surface.width!==w||surface.height!==h){
      renderer.setPixelRatio(ratio);
      renderer.setSize(cssWidth,cssHeight,false);
    }
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    renderer.render(scene,camera);
    for(const {label,point,anchor,line,baseX} of current.labels){
      if(current.id==='credit-chart'&&label.classList.contains('period'))point.x=baseX*(.84+.28*depth);
      const projected=projectedPoint.copy(point).project(camera);
      label.style.left=((projected.x+1)*50)+'%';
      label.style.top=((1-projected.y)*50)+'%';
      if(line){
        const from=projectedPoint.copy(anchor).project(camera);
        line.setAttribute('x1',(from.x+1)*50);
        line.setAttribute('y1',(1-from.y)*50);
        line.setAttribute('x2',(projected.x+1)*50);
        line.setAttribute('y2',(1-projected.y)*50);
      }
    }
    // Any label that would collide with one already placed is faded out for this frame.
    const placed=[];
    for(const item of current.labels){
      const {label}=item;
      if(item.w===undefined){
        const own=label.getBoundingClientRect(),frameBox=label.offsetParent?.getBoundingClientRect();
        if(!frameBox||!own.width)continue;
        item.w=own.width;item.h=own.height;
        item.ox=own.left-frameBox.left-parseFloat(label.style.left)/100*frameBox.width;
        item.oy=own.top-frameBox.top-parseFloat(label.style.top)/100*frameBox.height;
      }
      const x=parseFloat(label.style.left)/100*cssWidth+item.ox,y=parseFloat(label.style.top)/100*cssHeight+item.oy;
      const clear=x>=-1&&x+item.w<=cssWidth+1&&!placed.some(b=>x<b.r+4&&x+item.w>b.l-4&&y<b.b&&y+item.h>b.t);
      label.classList.toggle('is-crowded',!clear);
      if(item.line)item.line.style.opacity=clear?'':'0';
      if(clear)placed.push({l:x,r:x+item.w,t:y,b:y+item.h});
    }
    const display=canvas.getContext('2d');
    display.clearRect(0,0,w,h);
    display.drawImage(surface,0,0);
    current.dirty=false;
    const busy=settling||elapsed<1||hoverSettling||Math.abs(target-current.progress)>.002||Math.abs(current.target-current.angle)>.002||available.some(item=>item.dirty);
    idleOnly=!busy;
    if(busy||!reduced.matches)wake();
  }
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const item=charts.find(item=>item.fig===entry.target);
      item.visible=entry.isIntersecting;
      if(item.visible){
        item.entered ??= performance.now();
        item.dirty=true;
      }else{
        item.hovered=undefined;
        item.hint.hidden=true;
      }
    }
    wake();
  });
  const resizeObserver=new ResizeObserver(entries=>{
    for(const {target} of entries){
      const chart=charts.find(item=>item.canvas===target);
      if(chart)chart.dirty=true;
    }
    wake();
  });
  addEventListener('scroll',wake,{passive:true,capture:true});
  addEventListener('resize',()=>{charts.forEach(item=>item.dirty=true);wake();},{passive:true});
  document.addEventListener('visibilitychange',wake);
  reduced.addEventListener('change',wake);

  const demand=document.getElementById('demand-period');
  const demandToggle=document.getElementById('demand-view');
  const demandChart=chart('demand-display','Clockwise from the top: jewellery, central banks, investment and technology. Signed ETF columns use a separate scale.',entry=>{
    entry.plotWidth=560;
    entry.distance=6.0;
    entry.eye=.7;
    const segments=colours.map((color,i)=>{
      const geometry=new T.TorusGeometry(1.05,.24,10,40);
      const mesh=new T.Mesh(geometry,material(color));
      mesh.position.set(-1.27,0,0);
      entry.items.add(mesh);
      return {mesh,start:0,end:0,callout:entry.label('',-1.27,0,.36,'demand-callout',true)};
    });
    const etfs=observed.gold_demand.map((row,i)=>{
      const value=row.investment_components.etfs_and_similar_tonnes;
      const mesh=bar(entry, .62+i*.72,.04,.43,.5,value<0?0x14b8a6:0xf5b841,row.period+' ETF flow: '+fmt(value)+'t');
      const height=value/Math.max(...observed.gold_demand.map(item=>Math.abs(item.investment_components.etfs_and_similar_tonnes)))*1.35;
      setHeight(mesh,height);
      mesh.userData.source=source(row.source_id);
      entry.label((value>0?'+':'')+fmt(value)+'t',mesh.position.x,Math.max(0,height)+.12,.3);
      entry.label(row.period,mesh.position.x,-.23,.3,'period');
      return mesh;
    });
    const baseline=bar(entry,1.34,.04,2.18,.024,0xd8a657,'ETF zero baseline');
    setHeight(baseline,.012);
    baseline.userData.baseline=true;
    entry.label('0t',.3,.01,.2,'axis');
    entry.update=(ease,reveal,depth)=>{
      const row=observed.gold_demand[Number(demand.value)];
      const tonnes=Object.values(row.categories);
      let start=Math.PI/2;
      let moving=false;
      segments.forEach((arc,index)=>{
        const end=start-tonnes[index]/row.four_sector_total_tonnes*Math.PI*2;
        arc.start+=(start-arc.start)*ease;arc.end+=(end-arc.end)*ease;
        moving ||= Math.abs(end-arc.end)>.003;
        const geometry=arc.mesh.geometry;
        for(let j=0;j<=10;j++){
          const v=j/10*Math.PI*2;
          for(let i=0;i<=40;i++){
            const u=Math.PI/2+(arc.start+(arc.end-arc.start)*i/40-Math.PI/2)*reveal;
            const n=j*41+i,r=1.05+.24*Math.cos(v);
            geometry.attributes.position.setXYZ(n,r*Math.cos(u),r*Math.sin(u),.24*Math.sin(v));
            geometry.attributes.normal.setXYZ(n,Math.cos(v)*Math.cos(u),Math.cos(v)*Math.sin(u),Math.sin(v));
          }
        }
        geometry.attributes.position.needsUpdate=true;
        geometry.attributes.normal.needsUpdate=true;
        geometry.computeBoundingSphere();
        arc.mesh.material.side=T.DoubleSide;
        const share=fmt(tonnes[index]/row.four_sector_total_tonnes*100,2)+'%';
        arc.mesh.userData.title=demandLabels[index]+': '+fmt(tonnes[index])+'t · '+share;
        arc.mesh.userData.source=source(row.source_id);
        const angle=Math.PI/2+((arc.start+arc.end)/2-Math.PI/2)*reveal;
        const separation=Math.sin(Math.PI*depth)*.23;
        arc.mesh.position.set(-1.27+Math.cos(angle)*separation,Math.sin(angle)*separation,0);
        arc.callout.label.textContent=share;
        arc.callout.point.set(-1.27+Math.cos(angle)*(1.53+separation),Math.sin(angle)*(1.53+separation),.37);
        arc.callout.anchor.set(-1.27+Math.cos(angle)*(1.2+separation),Math.sin(angle)*(1.2+separation),.22);
        start=end;
      });
      etfs.forEach((mesh,i)=>{mesh.userData.baseGlow=i===Number(demand.value)?0x62360b:0;});
      return moving;
    };
  },demandToggle);
  const total=document.createElement('p');
  total.className='chart-total';
  demandChart.fig.before(total);
  const demandLegend=document.createElement('ul');
  demandLegend.className='chart-values';
  demandChart.fig.append(demandLegend);
  function updateTotal(){
    const row=observed.gold_demand[Number(demand.value)];
    total.textContent=row.period+' · '+fmt(row.four_sector_total_tonnes)+'t excluding OTC and other demand';
    demandLegend.innerHTML=Object.values(row.categories).map((value,i)=>
      `<li style="--mark:#${colours[i].toString(16)}">${demandLabels[i]}<strong>${fmt(value/row.four_sector_total_tonnes*100,2)}% · ${fmt(value)}t</strong></li>`).join('');
    demandChart.dirty=true;
    wake();
  }
  demand.addEventListener('change',updateTotal);
  updateTotal();

  function columns(id,caption,series,format,signed=false){
    const host=document.getElementById(id);
    const rows=series.flatMap(group=>group.values.map(([label,value])=>({group:group.label,label,value})));
    const table=document.createElement('table');
    table.innerHTML='<thead><tr><th>Series</th><th>Observation</th><th>Value</th></tr></thead><tbody>'+
      rows.map(row=>`<tr><td>${row.group}</td><td>${row.label}</td><td>${format(row.value)}</td></tr>`).join('')+'</tbody>';
    const exact=document.createElement('div');
    exact.className='table-scroll';
    exact.append(table);
    host.replaceChildren(exact);
    const entry=chart(id,caption,entry=>{
      const max=Math.max(...rows.map(row=>Math.abs(row.value)),1);
      const count=Math.max(...series.map(group=>group.values.length));
      const span=5.75, magnitude=signed?1.23:2.05;
      entry.plotWidth=Math.max(605,count*75);
      entry.distance=6.5;
      entry.eye=1.6;
      series.forEach((group,index)=>{
        group.values.forEach(([label,value,sourceId],i)=>{
          const x=(i-(count-1)/2)*(span/count);
          const z=index*.48-.3;
          const height=value/max*magnitude;
          const mesh=bar(entry,x,z,Math.min(.38,4.2/count),.31,group.color??colours[index],
            group.label+' · '+label+': '+format(value)+(group.change?.(i)??''));
          setHeight(mesh,height);
          mesh.userData.source=source(sourceId);
          if(id==='price-chart')mesh.userData.quarter=i;
          if(series.length===1){
            const callout=entry.label(format(value).replace(/^US\$/,'$'),x,height+.13+(i%2)*.14,z+.14,'',true);
            callout.anchor.set(x,height,z+.14);
          }
          if(index===0) entry.label(label.replace(/(\d{4})-Q(\d)/,'Q$2 $1'),x,signed?-1.55:-.13,.45,'period');
        });
      });
      const zero=bar(entry,0,(series.length-2)*.24,span,Math.max(.62,series.length*.48),0x3f3426,'Zero baseline');
      setHeight(zero,.018);
      zero.userData.baseline=true;
      const ticks=signed?[-1,0,1]:[0,.5,1];
      for(const tick of ticks) {
        entry.label(format(max*tick),-span/2-.1,tick*magnitude,.32,'axis');
      }
      entry.centreY=signed?0:.82;
    });
    if(series.length>1){
      const values=document.createElement('ul');
      values.className='chart-values';
      values.innerHTML=rows.map(row=>`<li>${row.group} · ${row.label}<strong>${format(row.value)}</strong></li>`).join('');
      entry.fig.append(values);
    }
    return entry;
  }

  columns('price-chart','LBMA PM quarterly average · US$/troy ounce, Q1 2024 to Q3 2026.',[
    {label:'LBMA Gold Price PM',values:observed.gold_quarterly_price.map(row=>[row.period,row.value,row.source_id]),
      change:i=>i?' · '+fmt((observed.gold_quarterly_price[i].value/observed.gold_quarterly_price[i-1].value-1)*100,2)+'% QoQ':''},
  ],value=>'US$'+fmt(value));
  columns('credit-chart','Banks and NBFCs are separate series. Reporting dates differ; observations are ordered within each series.',[
    ...[['Banks','banks_retail_gold_jewellery'],['NBFCs','nbfc_advances_to_individuals_against_gold']].map(([label,sector])=>({
      label,values:observed.india_credit.filter(row=>row.sector===sector).map(row=>[row.date,row.value,row.source_id]),
    })),
  ],value=>cash(value)+' crore');
  columns('commodity-chart','Q2 and Q3 changes against Q1 2026. November FAO Food Price Index: '+fmt(observed.food_indices.find(row=>row.metric==='food_price_index').value)+' (2014–2016=100).',[
    ...[1,2].map(i=>({label:i===1?'Q2 vs Q1':'Q3 vs Q1',values:observed.commodity_prices.map(row=>[
      row.commodity.replaceAll('_',' '),(row.values[i]/row.values[0]-1)*100,row.source_id,
    ])})),
  ],value=>(value>0?'+':'')+fmt(value,2)+'%',true);

  // Live 3D stress gauge: the collateral column rises inside the 85% / 80% / 75% ceiling rings.
  const plot=document.querySelector('#stress-gauge .gauge-plot');
  if(plot){
    plot.id='stress-gauge-plot';
    const bandNames=['≤ ₹2.5 lakh','Over ₹2.5 lakh to ₹5 lakh','Over ₹5 lakh'];
    const H=2.4;
    const state={stressed:0,cap:.75,shown:0};
    let column,rings=[],reading;
    const gauge=chart('stress-gauge-plot','Debt at maturity as a share of recognised collateral, against the RBI consumption-loan ceilings. The selected band glows.',entry=>{
      entry.plotWidth=330;
      entry.distance=5.9;
      entry.eye=1.9;
      entry.centreY=1.05;
      const shell=new T.Mesh(new T.CylinderGeometry(.62,.62,H*1.06,64,1,true),
        new T.MeshPhysicalMaterial({color:0x9fe9df,transparent:true,opacity:.1,roughness:.05,side:T.DoubleSide,depthWrite:false}));
      shell.position.y=H*.53;shell.userData.custom=true;
      const plinth=new T.Mesh(new T.CylinderGeometry(.95,1.08,.14,64),material(0x3f3426));
      plinth.position.y=-.07;plinth.userData.custom=true;
      column=new T.Mesh(new T.CylinderGeometry(.42,.42,1,64),material(0xf5b841));
      column.userData={custom:true,glow:0,title:'Post-shock LTV'};
      entry.items.add(shell,plinth,column);
      rings=data.regulatory_parameters.ltv_bands.map((band,i)=>{
        const ring=new T.Mesh(new T.TorusGeometry(1.02+(2-i)*.08,.03,16,180),
          new T.MeshPhysicalMaterial({color:0xdce2ec,metalness:.9,roughness:.22,emissive:0x14b8a6,emissiveIntensity:0,envMapIntensity:1.2}));
        ring.rotation.x=Math.PI/2;
        ring.position.y=band.maximum_ltv*H;
        ring.userData={custom:true,glow:0,title:'RBI ceiling '+fmt(band.maximum_ltv*100,0)+'% · '+bandNames[i],
          source:source(data.regulatory_parameters.source_id)};
        entry.items.add(ring);
        entry.label(fmt(band.maximum_ltv*100,0)+'%',(i===1?-1:1)*(1.1+(2-i)*.08),band.maximum_ltv*H,0,i===1?'axis':'axis-right');
        return {ring,cap:band.maximum_ltv};
      });
      entry.label('0%',-.78,0,0,'axis');
      entry.label('100%',-.78,H,0,'axis');
      reading=entry.label('',.42,0,.45,'gauge-reading',true);
      entry.update=ease=>{
        state.shown+=(Math.min(1.25,state.stressed)-state.shown)*ease;
        const height=Math.max(.01,state.shown*H);
        column.scale.y=height;
        column.position.y=height/2;
        const breach=state.stressed>state.cap;
        column.material.emissive.setHex(breach?0xb5401c:0x62360b);
        column.userData.glow=breach?.32:0;
        rings.forEach(({ring,cap})=>{ring.userData.glow=Math.abs(cap-state.cap)<1e-6?1.5:0;});
        reading.point.set(0,height+.5,.45);
        reading.anchor.set(.3,height,.3);
        return Math.abs(Math.min(1.25,state.stressed)-state.shown)>.001;
      };
    },undefined,['Show 3D gauge','Show 2D gauge']);
    document.addEventListener('safe-havens-stress',({detail})=>{
      state.stressed=detail.stressed;
      state.cap=detail.cap;
      const summary=fmt(detail.stressed*100,2)+'% LTV · cash cure '+cash(detail.cash);
      reading.label.textContent=summary;
      column.userData.title='Post-shock LTV '+fmt(detail.stressed*100,2)+'% against a '+fmt(detail.cap*100,0)+'% ceiling · Cash cure '+cash(detail.cash);
      gauge.dirty=true;
      wake();
    });
  }
}

{
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const headings=document.querySelectorAll('.scene-copy h1,.scene-copy h1 + p,.scene-title,.chapter > h2');
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting)continue;
      entry.target.classList.add('chars-visible');
      observer.unobserve(entry.target);
    }
  },{threshold:.22});
  for(const heading of headings){
    const original=heading.innerText;
    const nodes=[];
    const walk=document.createTreeWalker(heading,NodeFilter.SHOW_TEXT);
    while(walk.nextNode())nodes.push(walk.currentNode);
    let index=0;
    for(const node of nodes){
      const fragment=document.createDocumentFragment();
      for(const part of node.data.split(/(\s+)/)){
        if(!part||/^\s+$/.test(part)){fragment.append(part);continue;}
        const word=document.createElement('span');
        word.className='kinetic-word';
        word.setAttribute('aria-hidden','true');
        for(const grapheme of Array.from(part)){
          const char=document.createElement('span');
          char.className='char'; char.textContent=grapheme;
          char.style.setProperty('--i',index++);
          word.append(char);
        }
        fragment.append(word);
      }
      node.replaceWith(fragment);
    }
    const readable=document.createElement('span');
    readable.className='accessible-copy';
    readable.textContent=original;
    heading.append(readable);
    heading.classList.add('kinetic-heading');
    heading.style.setProperty('--n',Math.max(1,index-1));
    observer.observe(heading);
  }

  const finePointer=matchMedia('(hover:hover) and (pointer:fine)');
  const pointer=document.createElement('div');
  pointer.className='molten-pointer';
  pointer.setAttribute('aria-hidden','true');
  const trail=Array.from({length:4},()=>pointer.appendChild(document.createElement('i')));
  const ring=pointer.appendChild(document.createElement('b'));
  document.body.append(pointer);
  let x=0,y=0,frame=0,active=false,card;
  const positions=Array.from({length:5},()=>({x:0,y:0}));
  function clear(){
    card?.style.removeProperty('--magnet-x');card?.style.removeProperty('--magnet-y');card=undefined;
    pointer.classList.remove('pointer-visible','pointer-magnetic');
    active=false;
  }
  function draw(){
    frame=0;
    if(!active||!finePointer.matches||reduced.matches)return;
    let followX=x,followY=y,settling=false;
    positions.forEach((point,i)=>{
      point.x+=(followX-point.x)*(i===0?.34:.28);
      point.y+=(followY-point.y)*(i===0?.34:.28);
      settling ||= Math.abs(followX-point.x)+Math.abs(followY-point.y)>.2;
      const node=i===0?ring:trail[i-1];
      node.style.translate=point.x+'px '+point.y+'px';
      followX=point.x;followY=point.y;
    });
    if(settling)frame=requestAnimationFrame(draw);
  }
  document.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse'||!finePointer.matches||reduced.matches){clear();return;}
    x=event.clientX;y=event.clientY;
    if(!active)positions.forEach(point=>{point.x=x;point.y=y;});
    active=true;
    pointer.classList.add('pointer-visible');
    pointer.classList.toggle('pointer-magnetic',Boolean(event.target.closest('.research-3d canvas,input[type="range"],nav a,button,select')));
    const next=event.target.closest('.readouts > div:not(.table-scroll),.chart-values li');
    if(card!==next){card?.style.removeProperty('--magnet-x');card?.style.removeProperty('--magnet-y');card=next;}
    if(card){
      const box=card.getBoundingClientRect();
      card.style.setProperty('--magnet-x',((.5-(y-box.top)/box.height)*5)+'deg');
      card.style.setProperty('--magnet-y',(((x-box.left)/box.width-.5)*5)+'deg');
    }
    if(!frame)frame=requestAnimationFrame(draw);
  },{passive:true});
  document.documentElement.addEventListener('pointerleave',clear);
  document.addEventListener('visibilitychange',clear);
  finePointer.addEventListener('change',clear);
  reduced.addEventListener('change',clear);
}

// Editorial plates: procedural multi-plane illustrations with zoom-parallax, paired with each analytical section.
(async () => {
  const embedded=document.getElementById('safe-havens-data');
  let data;
  try{data=embedded?JSON.parse(embedded.textContent):await fetch('safe_havens_data.json').then(r=>r.json());}catch{return;}
  const observed=data.observed_and_estimated;
  const fmt=(n,d=1)=>new Intl.NumberFormat('en-GB',{minimumFractionDigits:d,maximumFractionDigits:d}).format(n);
  const pct=(n,d=2)=>(n>0?'+':n<0?'−':'')+fmt(Math.abs(n),d)+'%';
  const quarter=p=>p.replace(/(\d{4})-Q(\d)/,'Q$2 $1');
  const cite=id=>data.sources[id]?.author_date||id;
  const mono='"IBM Plex Mono", ui-monospace, monospace';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const TAU=Math.PI*2;
  function seeded(seed){return()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
  const prices=observed.gold_quarterly_price;
  const peak=prices.reduce((a,b)=>b.value>a.value?b:a), latest=prices.at(-1);
  const change=name=>{const row=observed.commodity_prices.find(item=>item.commodity===name);return (row.values[2]/row.values[0]-1)*100;};
  const bands=data.regulatory_parameters.ltv_bands;
  const bandNames=['≤ ₹2.5 lakh','over ₹2.5 lakh to ₹5 lakh','over ₹5 lakh'];
  let ltv=null;

  function contours(g,cx,cy,levels,step,colour,seed){
    for(let l=0;l<levels;l++){
      const r=(l+1)*step;
      g.beginPath();
      for(let a=0;a<=TAU+.01;a+=.03){
        const rr=r*(1+.17*Math.sin(3*a+l*.31+seed)+.07*Math.sin(7*a-l*.52)+.04*Math.sin(11*a+l+seed));
        const x=cx+Math.cos(a)*rr,y=cy+Math.sin(a)*rr*.82;
        a?g.lineTo(x,y):g.moveTo(x,y);
      }
      g.strokeStyle=l%5===0?colour.replace('A','.3'):colour.replace('A','.1');
      g.lineWidth=l%5===0?1.2:.6;g.stroke();
    }
  }
  function quad(g,points,fill){g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=fill;g.fill();}
  function gradient(g,[x0,y0],[x1,y1],stops){const grad=g.createLinearGradient(x0,y0,x1,y1);stops.forEach(([o,c])=>grad.addColorStop(o,c));return grad;}
  // Labels stay inside the visible plate, shrink to fit narrow screens and step clear of labels already placed.
  function tag(g,text,x,y,colour,size=12,align='left'){
    const W=g.__w,H=g.__h;let s=size;
    g.letterSpacing='1.5px';
    const measure=()=>{g.font=`500 ${s}px ${mono}`;return g.measureText(text).width;};
    let width=measure();
    if(W)while(width>W*.86&&s>7){s-=.5;width=measure();}
    let left=align==='center'?x-width/2:align==='right'?x-width:x,top=y-s;
    const tall=s*1.3;
    if(W){left=Math.max(W*.08,Math.min(W*.92-width,left));top=Math.max(H*.08,Math.min(H*.92-tall,top));}
    if(g.__boxes){
      const placed=Object.values(g.__boxes).flat();
      const hitAt=t=>placed.find(b=>left<b.r+6&&left+width>b.l-6&&t<b.b+2&&t+tall>b.t-2);
      const start=top;
      for(let tries=0;tries<8;tries++){const hit=hitAt(top);if(!hit)break;top=hit.b+3;}
      if(H&&top+tall>H*.92){top=start;for(let tries=0;tries<8;tries++){const hit=hitAt(top);if(!hit)break;top=hit.t-tall-3;}}
      g.__boxes[g.__layer].push({l:left,r:left+width,t:top,b:top+s*1.3});
    }
    g.textAlign='left';g.fillStyle=colour;g.fillText(text,left,top+s);g.letterSpacing='0px';
  }

  const plates=[
    {
      after:'1-global-gold-demand-and-geopolitical-whipsaws',
      title:'Safe-Haven Bullion & Geopolitical Shockwave',
      caption:`LBMA PM quarterly average: US$${fmt(peak.value)}/oz in ${quarter(peak.period)}, then US$${fmt(latest.value)}/oz in ${quarter(latest.period)} (${pct((latest.value/peak.value-1)*100)} from the peak). Source: ${cite(peak.source_id)}; ${cite(latest.source_id)}.`,
      back(g,w,h){
        const sky=g.createRadialGradient(w*.62,h*.56,0,w*.62,h*.56,w*.8);
        sky.addColorStop(0,'#17120d');sky.addColorStop(1,'#050404');g.fillStyle=sky;g.fillRect(0,0,w,h);
        contours(g,w*.64,h*.58,34,Math.min(w,h)*.034,'rgba(216,166,87,A)',.4);
        contours(g,w*.16,h*.24,14,Math.min(w,h)*.03,'rgba(20,184,166,A)',2.1);
      },
      mid(g,w,h){
        const s=Math.min(w*.38,h*.66),cx=w*.56,cy=h*.54;
        const top=[[-.46,-.2],[.4,-.3],[.56,-.1],[-.3,0]].map(([x,y])=>[cx+x*s,cy+y*s]);
        const centre=top.reduce((a,p)=>[a[0]+p[0]/4,a[1]+p[1]/4],[0,0]);
        const bottom=top.map(([x,y])=>[centre[0]+(x-centre[0])*1.2,centre[1]+(y-centre[1])*1.2+s*.22]);
        const shadow=g.createRadialGradient(cx,cy+s*.34,0,cx,cy+s*.34,s*.7);
        shadow.addColorStop(0,'rgba(0,0,0,.75)');shadow.addColorStop(1,'rgba(0,0,0,0)');
        g.fillStyle=shadow;g.beginPath();g.ellipse(cx,cy+s*.34,s*.72,s*.16,-.1,0,TAU);g.fill();
        quad(g,[top[3],top[2],bottom[2],bottom[3]],gradient(g,top[3],bottom[3],[[0,'#e0a23d'],[1,'#7a4c14']]));
        quad(g,[top[2],top[1],bottom[1],bottom[2]],gradient(g,top[2],bottom[1],[[0,'#c48a30'],[1,'#5c3a10']]));
        quad(g,top,gradient(g,top[0],top[2],[[0,'#fff4c8'],[.45,'#f5b841'],[1,'#c4862a']]));
        g.strokeStyle='rgba(255,248,220,.85)';g.lineWidth=1.2;g.beginPath();g.moveTo(...top[3]);g.lineTo(...top[2]);g.lineTo(...top[1]);g.stroke();
        // Stamp on the top face through an affine map of the face.
        const [a,b,,d]=top;
        g.save();
        g.transform((b[0]-a[0])/100,(b[1]-a[1])/100,(d[0]-a[0])/40,(d[1]-a[1])/40,a[0],a[1]);
        g.strokeStyle='rgba(138,87,30,.8)';g.lineWidth=.6;g.strokeRect(12,5,76,30);
        g.textAlign='center';
        for(const [dy,colour] of [[.5,'rgba(255,240,200,.55)'],[0,'#8a571e']]){
          g.fillStyle=colour;g.font='600 10px Georgia, serif';g.fillText('999.9',50,16+dy);
          g.font='600 5.6px Georgia, serif';g.fillText('FINE GOLD',50,24+dy);
          g.font='500 4.6px Georgia, serif';g.fillText('24K · ONE KILOGRAM',50,31+dy);
        }
        g.restore();
      },
      front(g,w,h){
        const s=Math.min(w*.38,h*.66),cx=w*.57,cy=h*.59;
        for(let i=0;i<5;i++){
          g.setLineDash(i%2?[6,7]:[]);
          g.strokeStyle=i%2?`rgba(20,184,166,${.5-i*.07})`:`rgba(245,184,65,${.62-i*.08})`;
          g.lineWidth=i?1:1.6;g.beginPath();g.ellipse(cx,cy,s*(.86+i*.3),s*(.86+i*.3)*.3,-.08,0,TAU);g.stroke();
        }
        g.setLineDash([]);
        const label=(text,sub,x,y,colour)=>{g.fillStyle=colour;g.beginPath();g.arc(x,y,3,0,TAU);g.fill();tag(g,text,x+10,y-4,colour,13);tag(g,sub,x+10,y+13,'#d9c7ad',11);};
        label('US$'+fmt(peak.value)+'/oz',quarter(peak.period)+' · peak',w*.13,h*.2,'#f5b841');
        label('US$'+fmt(latest.value)+'/oz',quarter(latest.period)+' · '+pct((latest.value/peak.value-1)*100),w*.13,h*.82,'#5fe0cf');
        const random=seeded(3);
        for(let i=0;i<140;i++){g.fillStyle=`rgba(255,215,140,${random()*.6})`;g.beginPath();g.arc(random()*w,random()*h,random()*1.3+.2,0,TAU);g.fill();}
      },
    },
    {
      after:'2-india-gold-wealth-credit-expansion-and-collateral-risk',
      title:'Indian Household Gold Collateral & LTV Threshold',
      caption:`Household stock estimate: ${fmt(observed.household_gold.lower,0)}–${fmt(observed.household_gold.upper,0)} tonnes, a historical estimate rather than a census (${cite(observed.household_gold.source_id)}). RBI consumption-loan LTV ceilings: ${bands.map((band,i)=>fmt(band.maximum_ltv*100,0)+'% '+bandNames[i]).join('; ')} (${cite(data.regulatory_parameters.source_id)}). The caliper reads the simulator below.`,
      back(g,w,h){
        g.fillStyle='#0b0807';g.fillRect(0,0,w,h);
        const cell=Math.max(46,w/16);
        g.strokeStyle='rgba(216,166,87,.07)';g.lineWidth=.8;
        for(let y=0;y<h+cell;y+=cell)for(let x=(y/cell%2)*cell/2;x<w+cell;x+=cell){
          for(const r of [cell*.18,cell*.3])g.beginPath(),g.arc(x,y,r,0,TAU),g.stroke();
          for(let k=0;k<8;k++){const a=k/8*TAU;g.beginPath();g.ellipse(x+Math.cos(a)*cell*.38,y+Math.sin(a)*cell*.38,cell*.1,cell*.045,a,0,TAU);g.stroke();}
        }
      },
      mid(g,w,h){
        const x0=w*.11,x1=w*.5,top=h*.16,sag=h*.38;
        const at=t=>[x0+(x1-x0)*t,top+sag*Math.sin(Math.PI*t)**1.15];
        g.strokeStyle='rgba(210,150,60,.7)';g.lineWidth=1.2;g.beginPath();
        for(let t=0;t<=1.001;t+=.01){const [x,y]=at(t);t?g.lineTo(x,y):g.moveTo(x,y);}g.stroke();
        for(let i=1;i<34;i++){
          const t=i/34,[x,y]=at(t),r=(2.2+5*Math.sin(Math.PI*t)**2)*w/900;
          const bead=g.createRadialGradient(x-r*.35,y-r*.4,0,x,y,r);
          bead.addColorStop(0,'#fff3c6');bead.addColorStop(.5,'#e3a646');bead.addColorStop(1,'#7c4b14');
          g.fillStyle=bead;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();
        }
        const [px,py]=at(.5),size=w*.045;
        g.save();g.translate(px,py+size*1.25);
        const drop=new Path2D();drop.moveTo(0,-size*1.15);drop.bezierCurveTo(size,-size*.2,size*.8,size,0,size*1.1);drop.bezierCurveTo(-size*.8,size,-size,-size*.2,0,-size*1.15);
        g.fillStyle=gradient(g,[-size,-size],[size,size],[[0,'#fff0bd'],[.5,'#e0a13f'],[1,'#6e4210']]);g.fill(drop);
        g.fillStyle='#7c1622';g.beginPath();g.ellipse(0,size*.12,size*.36,size*.5,0,0,TAU);g.fill();
        g.fillStyle='rgba(255,210,210,.45)';g.beginPath();g.ellipse(-size*.1,-size*.08,size*.09,size*.15,-.4,0,TAU);g.fill();
        g.strokeStyle='rgba(255,236,190,.65)';g.lineWidth=1;
        for(let k=0;k<12;k++){const a=k/12*TAU;g.beginPath();g.arc(Math.cos(a)*size*.62,Math.sin(a)*size*.78+size*.1,size*.07,0,TAU);g.stroke();}
        g.restore();
        const bx=w*.29,by=h*.79,rx=w*.13,ry=w*.035;
        for(const [width,colour] of [[w*.024,'#6e4210'],[w*.017,'#e0a13f'],[w*.005,'#fff0bd']]){g.strokeStyle=colour;g.lineWidth=width;g.beginPath();g.ellipse(bx,by,rx,ry,0,0,TAU);g.stroke();}
        g.fillStyle='rgba(255,240,200,.8)';
        for(let k=0;k<48;k++){const a=k/48*TAU;g.beginPath();g.arc(bx+Math.cos(a)*(rx+w*.013),by+Math.sin(a)*(ry+w*.013),w*.0022,0,TAU);g.fill();}
      },
      front(g,w,h){
        // Phones get a wider gauge, fewer numerals and the readings laid out in rows rather than stacked on the pointer.
        const narrow=w<700,left=w*(narrow?.55:.56),right=w*(narrow?.85:.87),y=h*(narrow?.5:.56),beam=h*.05,span=right-left,at=v=>left+span*v;
        g.fillStyle=gradient(g,[0,y],[0,y+beam],[[0,'#e9edf1'],[.5,'#9aa3ab'],[1,'#4c5359']]);g.fillRect(left-w*.02,y,span+w*.04,beam);
        for(let v=0;v<=100;v++){
          const x=at(v/100),major=v%10===0,mid=v%5===0;
          g.strokeStyle='rgba(30,33,36,.9)';g.lineWidth=major?1.2:.6;g.beginPath();g.moveTo(x,y);g.lineTo(x,y+beam*(major?.62:mid?.45:.28));g.stroke();
          if(major&&(!narrow||v%50===0))tag(g,String(v),x,y-6,'#d9c7ad',10,'center');
        }
        const colours=['#14b8a6','#dce2ec','#c87d4b'];
        bands.forEach((band,i)=>{
          const x=at(band.maximum_ltv);
          g.fillStyle=colours[i];g.beginPath();g.moveTo(x,y+beam);g.lineTo(x-5,y+beam+9);g.lineTo(x+5,y+beam+9);g.fill();
          if(narrow)tag(g,fmt(band.maximum_ltv*100,0)+'%',left+i*span/3,y+beam+h*.17+12,colours[i],11);
          else tag(g,fmt(band.maximum_ltv*100,0)+'%',x,y+beam+24+i*13,colours[i],11,'center');
        });
        g.fillStyle=gradient(g,[left-w*.02,0],[left,0],[[0,'#c8ced3'],[1,'#7d858c']]);g.fillRect(left-w*.02,y+beam,w*.02,h*.16);
        if(ltv!==null){
          const x=at(Math.min(1,ltv.stressed));
          g.fillStyle='rgba(245,184,65,.92)';g.fillRect(x-w*.012,y-h*.035,w*.024,beam+h*.035+h*.16);
          g.fillStyle='#070605';g.fillRect(x-.6,y-h*.03,1.2,beam+h*.03);
          if(narrow)tag(g,'LTV '+fmt(ltv.stressed*100,2)+'%',left-w*.02,y-h*.15,ltv.stressed>ltv.cap?'#ffb08a':'#ffe2a0',12);
          else tag(g,'POST-SHOCK LTV '+fmt(ltv.stressed*100,2)+'%',Math.min(x,right-w*.12),y-h*.06,ltv.stressed>ltv.cap?'#ffb08a':'#ffe2a0',12,'center');
        }
        tag(g,w>700?'RBI CONSUMPTION-LOAN CEILINGS':'RBI LTV CEILINGS',left,y+h*(narrow?.35:.3),'#a9937a',10);
      },
    },
    {
      after:'3-industrial-transition-minerals-and-food-security-inputs',
      title:'Critical Electrification & Gulf Fertiliser Chokepoints',
      caption:`Q3 against Q1 2026: copper ${pct(change('copper'))}, silver ${pct(change('silver'))}, DAP ${pct(change('DAP'))}, phosphate rock ${pct(change('phosphate_rock'))}, urea ${pct(change('urea_eastern_europe'))} (${cite('WB2026a')}). Hormuz-related interruptions affect sulphur, ammonia and urea (${cite('WB2026c')}). Schematic illustration; not a navigational map.`,
      back(g,w,h){
        g.fillStyle='#0d0f12';g.fillRect(0,0,w/2,h);g.fillStyle='#06101a';g.fillRect(w/2,0,w/2,h);
        g.strokeStyle='rgba(200,125,75,.12)';g.lineWidth=.7;
        const step=w/26;
        for(let i=-30;i<40;i++){g.beginPath();g.moveTo(i*step,0);g.lineTo(i*step+h*.58,h);g.stroke();g.beginPath();g.moveTo(i*step,h);g.lineTo(i*step+h*.58,0);g.stroke();}
        g.fillStyle='#06101a';g.fillRect(w/2,0,w/2,h);
        g.strokeStyle='rgba(20,184,166,.11)';
        for(let l=0;l<22;l++){g.beginPath();for(let x=w/2;x<=w;x+=6){const y=h*(l/22)+Math.sin(x*.013+l*.7)*h*.02;x>w/2?g.lineTo(x,y):g.moveTo(x,y);}g.stroke();}
        g.strokeStyle='#f5b841';g.lineWidth=1.4;g.shadowBlur=14;g.shadowColor='#f5b841';g.beginPath();g.moveTo(w/2,0);g.lineTo(w/2,h);g.stroke();g.shadowBlur=0;
      },
      mid(g,w,h){
        const bars=[['#c87d4b','#7a4520'],['#dce2ec','#6b737a'],['#c87d4b','#7a4520'],['#dce2ec','#6b737a']];
        bars.forEach(([light,dark],i)=>{
          const y=h*(.2+i*.19),x0=w*.1,x1=w*.45,t=h*.035;
          g.fillStyle=gradient(g,[0,y],[0,y+t],[[0,light],[1,dark]]);
          g.beginPath();g.moveTo(x0,y+h*.06);g.lineTo(x1,y-h*.03);g.lineTo(x1,y-h*.03+t);g.lineTo(x0,y+h*.06+t);g.fill();
        });
        const random=seeded(9);
        const coast=(points,fill)=>{g.beginPath();points.forEach(([x,y],i)=>{const jx=x+(random()-.5)*w*.006,jy=y+(random()-.5)*h*.01;i?g.lineTo(jx,jy):g.moveTo(jx,jy);});g.closePath();g.fillStyle=fill;g.fill();g.strokeStyle='rgba(216,166,87,.45)';g.lineWidth=1;g.stroke();};
        const north=[[.5,0],[1,0],[1,.3],[.93,.34],[.86,.4],[.8,.45],[.76,.44],[.7,.36],[.62,.3],[.55,.24],[.5,.22]].map(([x,y])=>[x*w,y*h]);
        const south=[[.66,1],[.69,.72],[.74,.6],[.79,.52],[.84,.5],[.9,.55],[.96,.62],[1,.66],[1,1]].map(([x,y])=>[x*w,y*h]);
        coast(north,'#1b1712');coast(south,'#18140f');
        g.setLineDash([7,6]);g.lineWidth=1.6;
        for(const [colour,shift] of [['rgba(232,197,71,.9)',-.015],['rgba(20,184,166,.85)',.02]]){
          g.strokeStyle=colour;g.beginPath();g.moveTo(w*.55,h*(.55+shift));
          g.bezierCurveTo(w*.66,h*(.62+shift),w*.74,h*(.5+shift),w*.81,h*(.48+shift));
          g.bezierCurveTo(w*.88,h*(.46+shift),w*.94,h*(.4+shift),w*1.02,h*(.42+shift));g.stroke();
        }
        g.setLineDash([]);
      },
      front(g,w,h){
        const random=seeded(17);
        for(let i=0;i<4;i++)for(let k=0;k<7;k++){
          const t=random(),y=h*(.2+i*.19)+h*.06-(h*.09)*t+h*.017,x=w*(.1+.35*t);
          const glow=g.createRadialGradient(x,y,0,x,y,w*.012);glow.addColorStop(0,'rgba(255,236,190,.95)');glow.addColorStop(1,'rgba(255,200,120,0)');
          g.fillStyle=glow;g.beginPath();g.arc(x,y,w*.012,0,TAU);g.fill();
        }
        const crystal=(x,y,size,light,dark)=>{for(let k=0;k<5;k++){const a=-Math.PI/2+(k-2)*.32,len=size*(.7+random()*.6);
          g.save();g.translate(x,y);g.rotate(a+Math.PI/2);g.beginPath();g.moveTo(0,0);g.lineTo(-size*.14,-len*.7);g.lineTo(0,-len);g.lineTo(size*.14,-len*.7);g.closePath();
          g.fillStyle=gradient(g,[-size*.14,0],[size*.14,0],[[0,dark],[.5,light],[1,dark]]);g.fill();g.restore();}};
        crystal(w*.58,h*.78,w*.05,'#fff1a8','#a8861c');
        crystal(w*.68,h*.8,w*.04,'#f1ecd8','#8f8a74');
        tag(g,'SULPHUR',w*.58,h*.87,'#e8c547',11,'center');tag(g,'PHOSPHATE',w*.68,h*.87,'#d9d3b8',11,'center');
        g.strokeStyle='rgba(20,184,166,.8)';g.lineWidth=1;g.beginPath();g.moveTo(w*.8,h*.47);g.lineTo(w*.76,h*.26);g.lineTo(w*.7,h*.26);g.stroke();
        tag(g,'STRAIT OF HORMUZ',w*.69,h*.24,'#5fe0cf',12,'right');
        tag(g,'COPPER '+pct(change('copper')),w*.1,h*.12,'#e2a476',12);
        tag(g,'SILVER '+pct(change('silver')),w*.28,h*.12,'#dce2ec',12);
        tag(g,'DAP '+pct(change('DAP')),w*.53,h*.12,'#e8c547',12);tag(g,'UREA '+pct(change('urea_eastern_europe')),w*.53+(w>700?150:0),h*.12,'#e8c547',12);
      },
    },
  ];

  const mounted=[];
  for(const plate of plates){
    const anchor=document.getElementById(plate.after);
    if(!anchor)continue;
    const figure=document.createElement('figure');
    figure.className='editorial-plate';
    figure.innerHTML=`<div class="plate-stage" aria-hidden="true"><canvas data-layer="back"></canvas><canvas data-layer="mid"></canvas><canvas data-layer="front"></canvas><i class="plate-sheen"></i></div><figcaption class="plate-caption"><span class="plate-index">Plate ${String(mounted.length+1).padStart(2,'0')} · Procedural illustration</span><strong></strong><span></span></figcaption>`;
    figure.querySelector('strong').textContent=plate.title;
    figure.querySelector('figcaption span:last-child').textContent=plate.caption;
    anchor.after(figure);
    const layers=[...figure.querySelectorAll('canvas')];
    const item={figure,plate,layers,shown:.5,size:''};
    function paint(only){
      const box=figure.querySelector('.plate-stage').getBoundingClientRect();
      if(!box.width)return;
      const w=box.width*1.12,h=box.height*1.12;
      const ratio=Math.min(devicePixelRatio||1,innerWidth<=768?1.75:2.25)*1.12;
      layers.forEach((canvas,i)=>{
        const name=canvas.dataset.layer;
        if(only&&only!==name)return;
        canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
        const g=canvas.getContext('2d');
        g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h);
        const boxes=item.boxes||(item.boxes={});boxes[name]=[];
        Object.assign(g,{__w:w,__h:h,__boxes:boxes,__layer:name});
        plate[name](g,w,h);
      });
    }
    item.paint=paint;
    new ResizeObserver(()=>paint()).observe(figure.querySelector('.plate-stage'));
    document.fonts?.ready.then(()=>paint());
    mounted.push(item);
  }
  if(safeHavensScroll.stress)ltv={stressed:safeHavensScroll.stress.stressed,cap:safeHavensScroll.stress.cap};
  document.addEventListener('safe-havens-stress',({detail})=>{
    ltv={stressed:detail.stressed,cap:detail.cap};
    mounted.find(item=>item.plate.title.startsWith('Indian'))?.paint('front');
  });
  safeHavensScroll.add((now,dt)=>{
    let moving=false;
    const k=reduced.matches?1:1-Math.pow(1-.06,dt*60);
    for(const item of mounted){
      const box=item.figure.getBoundingClientRect();
      if(box.bottom<-innerHeight*.5||box.top>innerHeight*1.5)continue;
      const target=reduced.matches?.5:Math.min(1,Math.max(0,(innerHeight-box.top)/(innerHeight+box.height)));
      item.shown+=(target-item.shown)*k;
      if(Math.abs(target-item.shown)<.0005)item.shown=target;else moving=true;
      item.figure.style.setProperty('--plate-p',item.shown.toFixed(4));
    }
    return moving;
  });
})();
