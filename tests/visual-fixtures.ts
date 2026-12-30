import { expect } from "@playwright/test";
import type { FrameLocator } from "@playwright/test";

// Deliberately handwritten, synthetic examples. These do not test model authorship.
const style = `<style>
*{box-sizing:border-box}body{margin:0;padding:16px;color:#17233b;background:#f6f8fc;font:14px system-ui,sans-serif}
main{background:white;border:1px solid #dce3ed;border-radius:12px;padding:18px;min-height:320px}
h1{font-size:21px;margin:0 0 4px;letter-spacing:-.4px}p{margin:0 0 14px;color:#506178}
button,select,input{font:inherit}button,select{background:white;color:#23436d;border:1px solid #b7c8dd;border-radius:6px;padding:7px 12px;cursor:pointer}
button:hover{background:#e8f0fc}button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
.controls{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}.metric{font-size:25px;font-weight:700;color:#1d5ca7}.small{font-size:12px;color:#506178}
svg{display:block;width:100%;height:auto;max-height:180px}svg text{font:12px system-ui,sans-serif;fill:#41516a}table{width:100%;border-collapse:collapse;text-align:left}th,td{padding:9px 10px;border-bottom:1px solid #e4e9f1}th{color:#506178;font-size:12px;background:#f0f4fa}tr[hidden]{display:none}
</style>`;

function widget(markup: string): string {
  return `${style}<main>${markup}</main>`;
}

interface VisualFixture {
  id: string;
  title: string;
  html: string;
  height?: number;
  exercise(frame: FrameLocator): Promise<void>;
}

export const visualFixtures: readonly VisualFixture[] = [
  {
    id: "01-chart",
    title: "Interactive chart",
    html: widget(`<h1>Weekly throughput</h1><p>Synthetic completed tasks · compare teams</p>
      <div class="controls"><label for="team">Team</label><select id="team"><option>North</option><option>South</option></select><output id="total" class="metric">42 tasks</output></div>
      <svg viewBox="0 0 600 180" role="img" aria-label="Tasks completed Monday to Friday"><path d="M35 10V146H580" fill="none" stroke="#c5d1e1"/>
      ${[8, 12, 6, 10, 6].map((n, i) => `<rect class="bar" x="${String(55 + i * 105)}" y="${String(146 - n * 9)}" width="61" height="${String(n * 9)}" rx="4" fill="#3976c8"/><text class="value" x="${String(85 + i * 105)}" y="${String(140 - n * 9)}" text-anchor="middle">${String(n)}</text><text x="${String(85 + i * 105)}" y="165" text-anchor="middle">${["Mon", "Tue", "Wed", "Thu", "Fri"][i] ?? ""}</text>`).join("")}</svg>
      <script>const team=document.getElementById('team');team.onchange=()=>{const v=team.value==='South'?[4,6,9,7,5]:[8,12,6,10,6];document.querySelectorAll('.bar').forEach((b,i)=>{b.setAttribute('y',146-v[i]*9);b.setAttribute('height',v[i]*9)});document.querySelectorAll('.value').forEach((label,i)=>{label.setAttribute('y',140-v[i]*9);label.textContent=v[i]});document.getElementById('total').textContent=v.reduce((a,b)=>a+b,0)+' tasks'}</script>`),
    async exercise(frame) {
      await expect(frame.locator("#total")).toHaveText("42 tasks");
      await frame.getByLabel("Team").selectOption("South");
      await expect(frame.locator("#total")).toHaveText("31 tasks");
      await expect(frame.locator(".bar").first()).toHaveAttribute(
        "height",
        "36",
      );
    },
  },
  {
    id: "02-calculator",
    title: "Editable calculator",
    html: widget(`<h1>Project effort estimator</h1><p>Estimate delivery time from a synthetic task list.</p>
      <div class="controls"><label for="tasks">Tasks</label><input id="tasks" type="number" min="1" max="100" value="12" style="width:75px"><label for="hours">Hours per task</label><input id="hours" type="number" min="1" max="24" value="3" style="width:75px"></div>
      <div class="controls"><label for="people">People</label><input id="people" type="range" min="1" max="6" value="2"><output id="count">2</output></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div style="background:#edf4ff;padding:16px;border-radius:8px"><span class="small">Total work</span><div id="effort" class="metric">36 hours</div></div><div style="background:#e8f6f0;padding:16px;border-radius:8px"><span class="small">Time per person</span><div id="duration" class="metric">18 hours</div></div></div>
      <p class="small" style="margin-top:12px">Assumes equal workload and no coordination overhead.</p>
      <script>const get=id=>document.getElementById(id);function update(){const e=Number(get('tasks').value)*Number(get('hours').value),n=Number(get('people').value);get('count').textContent=n;get('effort').textContent=e+' hours';get('duration').textContent=(e/n).toFixed(1).replace(/\\.0$/,'')+' hours'}for(const id of ['tasks','hours','people'])get(id).oninput=update</script>`),
    async exercise(frame) {
      await expect(frame.locator("#duration")).toHaveText("18 hours");
      await frame.getByLabel("Tasks").fill("20");
      await frame.getByLabel("People").fill("4");
      await expect(frame.locator("#effort")).toHaveText("60 hours");
      await expect(frame.locator("#duration")).toHaveText("15 hours");
    },
  },
  {
    id: "03-diagram",
    title: "Architecture impact explorer",
    html: widget(`<style>
      main{min-height:0;padding:10px}body{padding:8px}p{margin-bottom:6px;font-size:13px;line-height:1.3}.controls{gap:8px;margin-bottom:4px}
      #diagram{max-height:136px}#diagram text{font-size:16px;pointer-events:none}
      #diagram [role=button]{cursor:pointer;outline:none}#diagram [role=button]:focus-visible rect{stroke:#17233b;stroke-width:3}
      #diagram rect{fill:#fff;stroke:#9db6d3;stroke-width:1.5}#diagram [data-state=selected] rect{fill:#dcecff;stroke:#2468c0}
      #diagram [data-state=dependency] rect{fill:#e2f5ee;stroke:#398469}#diagram [data-state=affected] rect{fill:#fff1d9;stroke:#b87513}
      #diagram [data-state=failed] rect{fill:#fee6e6;stroke:#b52f3b;stroke-width:2.5}
      #diagram .edge{fill:none;stroke:#a8b7ca;stroke-width:2}#diagram .edge[data-state=affected]{stroke:#b87513;stroke-width:2.5}
      #diagram .edge[data-state=dependency]{stroke:#398469;stroke-width:2.5}
      #summary{display:grid;grid-template-columns:1fr 1fr;gap:8px;background:#f0f4fa;border-radius:8px;padding:8px;font-size:13px}
      #summary strong{display:block;color:#17233b;font-size:14px}#summary span{color:#526278}
      .legend{display:flex;flex-wrap:wrap;gap:5px 12px;font-size:12px;color:#41516a;margin:5px 0}
      .legend b{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:baseline}
      @media(max-width:480px){h1{font-size:18px}#summary{font-size:12px}#summary strong{font-size:13px}}
      </style><h1>Architecture impact explorer</h1><p>Select a service to see its dependencies and failure blast radius.</p>
      <div class="controls"><label for="service">Service</label><select id="service"><option>Web</option><option selected>API</option><option>Cache</option><option>Database</option><option>Worker</option></select><label><input id="outage" type="checkbox"> Simulate outage</label></div>
      <svg id="diagram" viewBox="0 0 600 190" role="group" aria-label="Service dependency graph">
        <defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5 0 10z" fill="#7186a4"/></marker></defs>
        <g marker-end="url(#arrow)"><path class="edge" data-from="Web" data-to="API" d="M127 86H169"/><path class="edge" data-from="API" data-to="Cache" d="M285 76H340V32H414"/><path class="edge" data-from="API" data-to="Database" d="M285 96H350V118H414"/><path class="edge" data-from="Worker" data-to="Database" d="M285 157H385V133H414"/></g>
        <g role="button" tabindex="0" aria-label="Inspect Web" data-service="Web"><rect x="12" y="64" width="115" height="44" rx="8"/><text x="69" y="91" text-anchor="middle">Web</text></g>
        <g role="button" tabindex="0" aria-label="Inspect API" data-service="API"><rect x="170" y="64" width="115" height="44" rx="8"/><text x="227" y="91" text-anchor="middle">API</text></g>
        <g role="button" tabindex="0" aria-label="Inspect Worker" data-service="Worker"><rect x="170" y="135" width="115" height="44" rx="8"/><text x="227" y="162" text-anchor="middle">Worker</text></g>
        <g role="button" tabindex="0" aria-label="Inspect Cache" data-service="Cache"><rect x="415" y="10" width="160" height="44" rx="8"/><text x="495" y="37" text-anchor="middle">Cache</text></g>
        <g role="button" tabindex="0" aria-label="Inspect Database" data-service="Database"><rect x="415" y="100" width="160" height="44" rx="8"/><text x="495" y="127" text-anchor="middle">Database</text></g>
      </svg>
      <div class="legend"><span><b style="background:#dcecff"></b>Selected</span><span><b style="background:#e2f5ee"></b>Requires</span><span><b style="background:#fff1d9"></b>Dependent</span><span><b style="background:#fee6e6"></b>Outage</span></div>
      <div id="summary" aria-live="polite"><div><span>Direct requirements</span><strong id="requires"></strong></div><div><span id="impact-label">Dependent services</span><strong id="impact"></strong></div></div>
      <script>
      const deps={Web:['API'],API:['Cache','Database'],Cache:[],Database:[],Worker:['Database']};
      const services=Object.keys(deps),select=document.getElementById('service'),outage=document.getElementById('outage');
      function render(){
        const selected=select.value,requirements=deps[selected],seen=new Set([selected]);
        for(let changed=true;changed;){changed=false;for(const name of services)if(!seen.has(name)&&deps[name].some(dep=>seen.has(dep))){seen.add(name);changed=true}}
        const affected=services.filter(name=>name!==selected&&seen.has(name));
        for(const node of document.querySelectorAll('[data-service]')){
          const name=node.dataset.service;node.dataset.state=name===selected?(outage.checked?'failed':'selected'):affected.includes(name)?'affected':requirements.includes(name)?'dependency':'normal';
          node.setAttribute('aria-pressed',String(name===selected));
        }
        for(const edge of document.querySelectorAll('.edge')){
          const {from,to}=edge.dataset;edge.dataset.state=affected.includes(from)&&seen.has(to)?'affected':from===selected?'dependency':'normal';
        }
        document.getElementById('requires').textContent=requirements.join(', ')||'None';
        document.getElementById('impact-label').textContent=outage.checked?'Affected by outage':'Dependent services';
        document.getElementById('impact').textContent=affected.length?affected.length+' · '+affected.join(', '):'0 · None';
      }
      select.onchange=outage.onchange=render;
      for(const node of document.querySelectorAll('[data-service]')){
        const inspect=()=>{select.value=node.dataset.service;render()};node.onclick=inspect;node.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inspect()}};
      }
      render();
      </script>`),
    async exercise(frame) {
      await expect(frame.locator("#requires")).toHaveText("Cache, Database");
      await expect(frame.locator("#impact")).toHaveText("1 · Web");
      await frame.getByRole("button", { name: "Inspect Database" }).click();
      await expect(frame.getByLabel("Service", { exact: true })).toHaveValue(
        "Database",
      );
      await expect(frame.locator("#requires")).toHaveText("None");
      await expect(frame.locator("#impact")).toHaveText("3 · Web, API, Worker");
      await frame.getByLabel("Simulate outage").check();
      await expect(frame.locator("#impact-label")).toHaveText(
        "Affected by outage",
      );
      await expect(frame.locator('[data-service="Database"]')).toHaveAttribute(
        "data-state",
        "failed",
      );
      await expect(
        frame.locator('[data-service][data-state="affected"]'),
      ).toHaveCount(3);
      await expect(frame.locator('[data-service="Cache"]')).toHaveAttribute(
        "data-state",
        "normal",
      );
      await expect(frame.locator('.edge[data-state="affected"]')).toHaveCount(
        3,
      );
      await frame.getByRole("button", { name: "Inspect Cache" }).press("Enter");
      await expect(frame.locator("#impact")).toHaveText("2 · Web, API");
      await frame
        .getByLabel("Service", { exact: true })
        .selectOption("Database");
      await expect(frame.locator("#impact")).toHaveText("3 · Web, API, Worker");
      await frame.getByRole("button", { name: "Inspect Database" }).click();
    },
  },
  {
    id: "04-table",
    title: "Filterable data table",
    html: widget(`<h1>Inventory overview</h1><p>Synthetic stock list · filter by availability</p>
      <div class="controls"><label for="filter">Availability</label><select id="filter"><option>All</option><option>Low stock</option><option>In stock</option></select><output id="rows">4 items</output></div>
      <table><thead><tr><th>Item</th><th>Units</th><th>Status</th></tr></thead><tbody><tr data-status="In stock"><td>Notebook</td><td>32</td><td>In stock</td></tr><tr data-status="Low stock"><td>Marker</td><td>3</td><td>Low stock</td></tr><tr data-status="In stock"><td>Folder</td><td>18</td><td>In stock</td></tr><tr data-status="Low stock"><td>Binder</td><td>2</td><td>Low stock</td></tr></tbody></table>
      <script>const f=document.getElementById('filter');f.onchange=()=>{let n=0;for(const row of document.querySelectorAll('tbody tr')){row.hidden=f.value!=='All'&&row.dataset.status!==f.value;if(!row.hidden)n++}document.getElementById('rows').textContent=n+' items'}</script>`),
    async exercise(frame) {
      await expect(frame.locator("tbody tr:visible")).toHaveCount(4);
      await frame.getByLabel("Availability").selectOption("Low stock");
      await expect(frame.locator("tbody tr:visible")).toHaveCount(2);
      await expect(frame.locator("#rows")).toHaveText("2 items");
    },
  },
  {
    id: "05-simulation",
    title: "Queue capacity simulator",
    height: 480,
    html: widget(`<style>
      main{min-height:0;padding:10px}body{padding:8px}p{margin-bottom:6px;font-size:13px;line-height:1.3}
      .rates{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:6px}
      .rates label{display:flex;align-items:center;justify-content:space-between;font-size:13px}
      .rates input{width:100%;margin:2px 0;accent-color:#3976c8}
      #queue{display:block;width:100%;height:225px}
      .metrics{display:grid;grid-template-columns:1fr 1fr 1.2fr;gap:5px;margin-top:8px}
      .metrics>div{background:#edf4ff;padding:7px;border-radius:6px}
      .metrics strong{display:block;font-size:19px;color:#1d5ca7}
      .metrics #trend{font-size:14px;color:#23436d}.metrics #trend[data-growing=true]{color:#a34810}
      .legend{display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:#41516a;margin-bottom:2px}
      .legend i{display:inline-block;width:15px;border-top:2px solid #3976c8;vertical-align:middle;margin-right:4px}
      .legend .baseline{border-top:2px dashed #7b8ba0}
      @media(max-width:480px){h1{font-size:18px}#queue{height:190px}.metrics strong{font-size:17px}.metrics #trend{font-size:12px}}
      </style><h1>Queue capacity simulator</h1><p>Start with 4 waiting jobs. Adjust rates to predict the backlog after 8 steps.</p>
      <div class="rates"><div><label for="arrival">Arrivals / step <output id="arrivals-value">2</output></label><input id="arrival" type="range" min="0" max="6" value="2"></div><div><label for="capacity">Capacity / step <output id="capacity-value">3</output></label><input id="capacity" type="range" min="0" max="6" value="3"></div></div>
      <div class="legend"><span><i></i>Current backlog</span><span><i class="baseline"></i>Baseline (2 in / 3 out)</span></div>
      <canvas id="queue" role="img" aria-label="Backlog over eight steps"></canvas>
      <div class="metrics" aria-live="polite"><div><span class="small">Final backlog</span><strong id="remaining">0</strong></div><div><span class="small">Completed jobs</span><strong id="completed">20</strong></div><div><span class="small">Queue trend</span><strong id="trend">Draining</strong></div></div>
      <script>
      const get=id=>document.getElementById(id),canvas=get('queue'),ctx=canvas.getContext('2d');
      function simulate(arrivals,capacity){
        let n=4,completed=0;const series=[n];
        for(let step=0;step<8;step++){const available=n+arrivals,done=Math.min(available,capacity);n=available-done;completed+=done;series.push(n)}
        return {series,remaining:n,completed};
      }
      const baseline=simulate(2,3);
      function render(){
        const a=Number(get('arrival').value),c=Number(get('capacity').value),result=simulate(a,c);
        get('arrivals-value').textContent=a;get('capacity-value').textContent=c;
        get('remaining').textContent=result.remaining;get('completed').textContent=result.completed;
        get('trend').textContent=a>c?'Growing +'+(a-c)+'/step':a===c?'Balanced':'Draining';get('trend').dataset.growing=String(a>c);
        canvas.setAttribute('aria-label','Backlog by step: '+result.series.join(', '));
        const w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio||1;
        if(!w||!h)return;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.scale(dpr,dpr);
        const max=Math.max(4,Math.ceil(Math.max(...result.series,...baseline.series)/4)*4),left=29,right=w-12,top=10,bottom=h-20;
        const x=i=>left+(right-left)*i/8,y=n=>bottom-(bottom-top)*n/max;
        ctx.font='11px system-ui';ctx.textAlign='right';ctx.textBaseline='middle';
        for(const value of [0,max/2,max]){ctx.strokeStyle='#e2e8f0';ctx.beginPath();ctx.moveTo(left,y(value));ctx.lineTo(right,y(value));ctx.stroke();ctx.fillStyle='#526278';ctx.fillText(String(value),left-5,y(value))}
        ctx.textAlign='center';ctx.textBaseline='top';for(const i of [0,2,4,6,8])ctx.fillText(String(i),x(i),bottom+5);
        function line(values,color,dash){ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash(dash);ctx.beginPath();values.forEach((value,i)=>i===0?ctx.moveTo(x(i),y(value)):ctx.lineTo(x(i),y(value)));ctx.stroke();ctx.setLineDash([])}
        line(baseline.series,'#7b8ba0',[5,4]);line(result.series,'#3976c8',[]);
        ctx.fillStyle='#3976c8';for(const [i,value] of result.series.entries()){ctx.beginPath();ctx.arc(x(i),y(value),3,0,Math.PI*2);ctx.fill()}
      }
      get('arrival').oninput=get('capacity').oninput=render;new ResizeObserver(render).observe(canvas);render();
      </script>`),
    async exercise(frame) {
      await expect(frame.locator("#remaining")).toHaveText("0");
      await expect(frame.locator("#completed")).toHaveText("20");
      const canvas = frame.locator("#queue");
      const pixels = await canvas.evaluate((element) => {
        if (!(element instanceof HTMLCanvasElement))
          throw new Error("Missing canvas");
        return element.toDataURL();
      });
      await frame.getByLabel("Arrivals / step").fill("5");
      await expect(frame.locator("#remaining")).toHaveText("20");
      await expect(frame.locator("#completed")).toHaveText("24");
      await expect(frame.locator("#trend")).toHaveText("Growing +2/step");
      await frame.getByLabel("Capacity / step").fill("6");
      await expect(frame.locator("#remaining")).toHaveText("0");
      await expect(frame.locator("#completed")).toHaveText("44");
      await expect(frame.locator("#trend")).toHaveText("Draining");
      await frame.getByLabel("Capacity / step").fill("4");
      await expect(frame.locator("#remaining")).toHaveText("12");
      await expect(frame.locator("#completed")).toHaveText("32");
      await expect(frame.locator("#trend")).toHaveText("Growing +1/step");
      await expect(canvas).toHaveAttribute(
        "aria-label",
        "Backlog by step: 4, 5, 6, 7, 8, 9, 10, 11, 12",
      );
      expect(
        await canvas.evaluate((element) => {
          if (!(element instanceof HTMLCanvasElement))
            throw new Error("Missing canvas");
          return element.toDataURL();
        }),
      ).not.toBe(pixels);
    },
  },
];
