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
    document.dispatchEvent(new CustomEvent('safe-havens-stress',{detail:{ratio:stressed/cap,cap,stressed,recognised,debt}}));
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

  function material(color) {
    return new T.MeshStandardMaterial({color,metalness:.48,roughness:.36});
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

  function chart(id, description, build, existingToggle) {
    const exact=document.getElementById(id);
    const fig=document.createElement('figure');
    fig.className='research-3d';
    fig.innerHTML='<div class="chart-scroll" tabindex="0" role="region" aria-label="Scrollable 3D chart"><div class="chart-frame"><canvas aria-hidden="true"></canvas><div class="chart-labels" aria-hidden="true"></div></div></div><figcaption></figcaption><output class="chart-hint" aria-hidden="true" hidden></output>';
    fig.querySelector('figcaption').textContent=description;
    const caption=fig.querySelector('figcaption');
    const canvas=fig.querySelector('canvas');
    const hint=fig.querySelector('output');
    const scene=new T.Scene();
    const camera=new T.PerspectiveCamera(36,1,.1,50);
    const items=new T.Group();
    scene.add(items,new T.HemisphereLight(0xffe4bb,0x3a2415,2));
    const lamp=new T.DirectionalLight(0xffd291,3);
    lamp.position.set(1,6,4);
    scene.add(lamp);
    const entry={id,fig,canvas,hint,caption,scene,camera,items,visible:false,angle:0,progress:0,target:0,dirty:true,labels:[]};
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
      toggle.textContent=table?'Show 3D view':'Show 2D precision table';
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
  function draw(now){
    frame=0;
    const viewport=innerHeight/2;
    const available=charts.filter(item=>item.visible&&!item.fig.hidden);
    if(!available.length)return;
    const delta=last?Math.min(60,now-last):16.67;
    last=now;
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
    const elapsed=reduced.matches?1:Math.min(1,Math.max(0,(now-current.entered)/780));
    const reveal=elapsed>=1?1:rise(elapsed);
    const settling=current.update?.(ease,reveal,depth)||false;
    let hoverSettling=false;
    for(const mesh of current.items.children){
      const info=mesh.userData;
      if(info.baseline)continue;
      const target=mesh===current.hovered&&!reduced.matches?1:0;
      info.highlight=(info.highlight||0)+(target-(info.highlight||0))*Math.max(.18,ease);
      hoverSettling ||= Math.abs(target-info.highlight)>.005;
      const scale=1+info.highlight*.06;
      const quarter=current.id==='price-chart'&&info.quarter===Math.min(10,Math.floor(depth*11));
      mesh.material.emissive.setHex(target||quarter?0xffa229:(info.baseGlow||0));
      mesh.material.emissiveIntensity=target?.34:quarter?.22:1;
      if(info.bar){
        const value=info.height*reveal;
        mesh.scale.set(info.baseWidth*scale,Math.max(.003,Math.abs(value)*scale),info.baseDepth*scale);
        mesh.position.y=value/2+Math.sign(value)*info.highlight*.04;
        if(current.id==='credit-chart')mesh.position.x=info.baseX*(.84+.28*depth);
      }else{
        mesh.scale.setScalar(scale);
        mesh.position.z=info.highlight*.12;
      }
    }
    const distance=(current.distance||6.7)*(1.06-.13*depth);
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
    const display=canvas.getContext('2d');
    display.clearRect(0,0,w,h);
    display.drawImage(surface,0,0);
    current.dirty=false;
    if(settling||elapsed<1||hoverSettling||Math.abs(target-current.progress)>.002||Math.abs(current.target-current.angle)>.002||available.some(item=>item.dirty))wake();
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

  // The reading section uses the full-width collateral gauge and exact outputs.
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
