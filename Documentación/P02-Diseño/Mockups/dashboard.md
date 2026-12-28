<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>H-ISP | Dashboard ejecutivo comercial</title>
<style>
:root{--navy:#102b43;--blue:#17658e;--cyan:#3d91ad;--teal:#24978d;--green:#23836b;--amber:#bd8a43;--red:#b95e68;--violet:#7772a8;--ink:#1b3448;--muted:#738493;--line:#e5ecf1;--bg:#f4f7f9;--card:#fff;--shadow:0 3px 13px rgba(18,48,69,.045)}
*{box-sizing:border-box}body{margin:0;background:var(--bg);font:12px/1.45 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink)}
.app{display:grid;grid-template-columns:248px minmax(0,1fr);min-height:100vh}.side{height:100vh;position:sticky;top:0;overflow:auto;background:#0d263d;color:#dce7ef;padding:19px 13px}.brand{padding:2px 10px 20px;border-bottom:1px solid #ffffff19;font-size:18px;font-weight:800}.brand small{display:block;color:#a9bdcc;font-size:10px;font-weight:450;margin-top:4px}.group{margin-top:19px}.group label{display:block;color:#88a2b6;font-size:9px;font-weight:800;letter-spacing:1px;padding:0 10px 7px}.group a{display:flex;align-items:center;gap:10px;height:36px;padding:0 10px;margin:2px 0;border-radius:7px;color:#cad8e2;text-decoration:none;font-size:11px}.group a.active{background:#ffffff1c;color:white;box-shadow:inset 2px 0 #55a8c6}.group a:hover{background:#ffffff10}.ico{width:16px;text-align:center;color:#a6c0d2}
main{min-width:0}.top{height:62px;background:#fff;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;padding:0 29px;position:sticky;top:0;z-index:5}.crumb{font-size:10px;color:#8a99a5}.crumb b{display:block;color:var(--ink);font-size:13px}.profile{display:flex;align-items:center;gap:9px;font-size:10px}.avatar{width:33px;height:33px;border-radius:50%;display:grid;place-items:center;background:var(--blue);color:white;font-weight:800}.profile small{display:block;color:#8a99a5;font-size:9px}
.content{padding:24px 28px 38px;max-width:1900px;margin:auto}.heading{display:flex;justify-content:space-between;align-items:flex-end;gap:18px;margin-bottom:16px}.eyebrow{font-size:9px;letter-spacing:1.4px;text-transform:uppercase;color:var(--blue);font-weight:800}.heading h1{font-size:25px;letter-spacing:-.8px;margin:4px 0;font-weight:780}.heading p{font-size:11px;color:var(--muted);margin:0}.filters{display:flex;gap:7px;align-items:center}.filters select,.filters button{border:1px solid var(--line);background:#fff;color:#526a7b;padding:8px 10px;border-radius:7px;font-size:10px}.filters button{cursor:pointer}.filters button:hover{border-color:#a9c2d0;color:var(--blue)}
.status{display:flex;justify-content:space-between;align-items:center;background:#fff;border:1px solid var(--line);border-radius:9px;padding:10px 14px;margin-bottom:13px;box-shadow:var(--shadow)}.statusmain{display:flex;align-items:center;gap:9px}.dot{width:7px;height:7px;border-radius:50%;background:#20a17b;box-shadow:0 0 0 4px #20a17b17;animation:pulse 2s infinite}.status b{font-size:10px}.status small{font-size:9px;color:#8998a3}.statusmeta{display:flex;gap:18px;color:#8795a0;font-size:9px}.statusmeta strong{color:#40596c}
.kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:13px}.kpi{background:#fff;border:1px solid var(--line);border-radius:9px;padding:13px 15px;position:relative;overflow:hidden;box-shadow:var(--shadow);animation:rise .55s both;transition:.2s}.kpi:hover{transform:translateY(-3px);box-shadow:0 10px 22px #17364b10}.kpi:after{content:"";position:absolute;width:90px;height:90px;border:1px solid var(--c);border-radius:50%;right:-35px;top:-43px;opacity:.13}.kpihead{display:flex;justify-content:space-between;align-items:center;color:#718493;font-size:10px}.kpiicon{width:28px;height:28px;border-radius:7px;background:var(--t);color:var(--c);display:grid;place-items:center}.num{font-size:27px;line-height:1.1;font-weight:780;letter-spacing:-1px;margin:9px 0 4px}.kpifoot{display:flex;justify-content:space-between;color:#8b99a4;font-size:9px}.positive{color:var(--green);font-weight:700}.kpi:nth-child(1){animation-delay:.03s}.kpi:nth-child(2){animation-delay:.07s}.kpi:nth-child(3){animation-delay:.11s}.kpi:nth-child(4){animation-delay:.15s}.kpi:nth-child(5){animation-delay:.19s}.kpi:nth-child(6){animation-delay:.23s}.kpi:nth-child(7){animation-delay:.27s}.kpi:nth-child(8){animation-delay:.31s}
.grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(330px,1fr);gap:12px;margin-bottom:12px}.grid.equal{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.thirds{grid-template-columns:repeat(3,minmax(0,1fr))}
.panel{background:var(--card);border:1px solid var(--line);border-radius:9px;padding:15px 16px;box-shadow:var(--shadow);min-width:0;animation:rise .65s both}.panelhead{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:12px}.ptitle{font-size:12px;font-weight:760}.psub{font-size:9px;color:#8a99a4;margin-top:3px}.tag{border-radius:20px;background:#f2f6f8;color:#718493;padding:4px 8px;font-size:8px;white-space:nowrap}.tabs{display:flex;gap:3px;background:#f2f6f8;border-radius:6px;padding:3px}.tabs button{border:0;background:transparent;color:#81909c;font-size:8px;padding:5px 7px;border-radius:4px;cursor:pointer}.tabs button.active{background:white;color:var(--blue);box-shadow:0 1px 3px #102b4318}
.chart{width:100%;height:220px}.chart svg{width:100%;height:100%;overflow:visible}.gridline{stroke:#edf1f4;stroke-width:1}.axis{font-size:8px;fill:#96a3ad}.lineA,.lineB{fill:none;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1200;stroke-dashoffset:1200;animation:draw 2.4s .25s ease forwards}.lineA{stroke:#17658e}.lineB{stroke:#35a39a;stroke-width:2}.area{fill:url(#area);opacity:.9}.legend{display:flex;gap:15px;align-items:center;font-size:8px;color:#81909b;margin-top:3px}.legend i{display:inline-block;width:7px;height:7px;border-radius:50%;background:#17658e;margin-right:5px}.legend span+span i{background:#35a39a}
.donutwrap{display:flex;align-items:center;justify-content:space-evenly;gap:12px;min-height:195px}.donut{width:154px;height:154px;position:relative;flex:none}.donut svg{width:100%;height:100%;transform:rotate(-90deg)}.donut circle{fill:none;stroke-width:13}.track{stroke:#edf2f5}.arc1{stroke:#17658e;stroke-linecap:round;stroke-dasharray:280 327;animation:ring 1.8s .3s ease both}.arc2{stroke:#d2a051;stroke-dasharray:26 327;stroke-dashoffset:-285;animation:ring2 1.8s .4s ease both}.arc3{stroke:#cfd9e0;stroke-dasharray:12 327;stroke-dashoffset:-315}.donutcenter{position:absolute;inset:0;display:grid;place-content:center;text-align:center}.donutcenter strong{font-size:27px;letter-spacing:-1px}.donutcenter small{font-size:8px;color:#8997a2;letter-spacing:.8px}.key{display:grid;gap:11px;min-width:130px}.keyrow{display:flex;justify-content:space-between;gap:13px;align-items:center;font-size:9px;color:#718493}.keyrow b{font-size:11px;color:#294357}.sw{width:7px;height:7px;border-radius:2px;background:#17658e;display:inline-block;margin-right:6px}.sw.amber{background:#d2a051}.sw.gray{background:#cfd9e0}
.statrow{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}.statbox{background:#fafcfd;border:1px solid #edf1f4;border-radius:7px;padding:9px}.statbox span{font-size:8px;color:#8997a1}.statbox b{display:block;font-size:17px;margin:2px 0}.statbox small{font-size:8px;color:#9aa6ae}
.bars{display:grid;gap:11px}.barrow{display:grid;grid-template-columns:100px 1fr 28px;gap:9px;align-items:center;font-size:9px;color:#728493}.bartrack{height:7px;background:#eff3f6;border-radius:9px;overflow:hidden}.barfill{height:100%;width:0;background:linear-gradient(90deg,#17658e,#55a0b6);border-radius:9px;animation:grow 1.5s .2s ease forwards}.barrow b{text-align:right;font-size:10px;color:#40586b}
.donut-sm{display:flex;align-items:center;justify-content:space-around;gap:10px;min-height:160px}.donut.sm{width:128px;height:128px}.donut.sm .arc1{stroke:#24978d;stroke-dasharray:205 327}.donut.sm .arc2{stroke:#7772a8;stroke-dasharray:90 327;stroke-dashoffset:-210}.donut.sm .arc3{stroke:#d2a051;stroke-dasharray:32 327;stroke-dashoffset:-304}
.columns{height:174px;display:flex;align-items:flex-end;gap:13px;padding:8px 7px 21px;border-bottom:1px solid #e9eef2;position:relative;background:repeating-linear-gradient(to bottom,transparent 0,transparent 42px,#eef2f5 43px)}.col{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:5px;position:relative}.colstack{width:min(31px,72%);height:var(--h);min-height:2px;border-radius:4px 4px 0 0;background:linear-gradient(180deg,#4b9bb3,#17658e);transform-origin:bottom;animation:column .9s ease both}.col:nth-child(even) .colstack{background:linear-gradient(180deg,#56b2a6,#24978d)}.col label{position:absolute;bottom:-18px;font-size:8px;color:#8997a2}.col small{font-size:8px;color:#60798a}
.heatmap{display:grid;grid-template-columns:repeat(7,1fr);gap:5px;margin-top:12px}.heatcell{height:21px;border-radius:4px;background:#edf3f6;position:relative}.heatcell[data-v="1"]{background:#dcecf0}.heatcell[data-v="2"]{background:#a9d1d5}.heatcell[data-v="3"]{background:#5fa8b0}.heatcell[data-v="4"]{background:#17658e}.heatlabels{display:grid;grid-template-columns:repeat(7,1fr);gap:5px;margin-top:5px;color:#95a2ac;font-size:8px;text-align:center}
.funnel{display:grid;gap:8px;padding:5px 0}.funnelrow{display:grid;grid-template-columns:90px 1fr 30px;gap:9px;align-items:center;font-size:9px;color:#718493}.funnelbar{height:21px;background:#edf3f6;border-radius:4px;overflow:hidden}.funnelbar span{height:100%;display:block;background:linear-gradient(90deg,#17658e,#4c9bb1);border-radius:4px;animation:grow 1.1s ease both}
.events{display:grid}.event{display:grid;grid-template-columns:28px 1fr auto;gap:8px;align-items:center;padding:9px 0;border-top:1px solid #eff2f5}.event:first-child{border-top:0}.eventicon{width:27px;height:27px;border-radius:7px;background:#eef5f8;color:#276d8e;display:grid;place-items:center}.event b{display:block;font-size:9px}.event small{display:block;color:#8b99a4;font-size:8px;margin-top:2px}.event time{font-size:8px;color:#9ba7b0;white-space:nowrap}
.health{display:grid;gap:11px}.healthrow{display:flex;justify-content:space-between;align-items:center;font-size:9px;color:#6f8291}.healthname{display:flex;align-items:center;gap:8px}.healthdot{width:7px;height:7px;border-radius:50%;background:#20a17b}.healthdot.warn{background:#d2a051}.healthrow strong{color:#25836a;font-size:9px}.healthrow strong.warn{color:#b98538}
.empty{height:155px;display:grid;place-content:center;text-align:center;color:#8a99a4}.empty i{font-style:normal;margin:0 auto 8px;width:34px;height:34px;border:1px solid #e9eef2;border-radius:9px;display:grid;place-items:center;background:#f8fafb}.empty b{font-size:10px;color:#536b7d}.empty small{font-size:8px;margin-top:3px}
.note{font-size:8px;color:#9ba7af;margin:12px 2px}
@keyframes rise{from{opacity:0;transform:translateY(9px)}to{opacity:1;transform:translateY(0)}}@keyframes draw{to{stroke-dashoffset:0}}@keyframes ring{from{stroke-dasharray:0 327}to{stroke-dasharray:280 327}}@keyframes ring2{from{stroke-dasharray:0 327}to{stroke-dasharray:26 327}}@keyframes grow{to{width:var(--w)}}@keyframes column{from{transform:scaleY(.05)}to{transform:scaleY(1)}}@keyframes pulse{50%{box-shadow:0 0 0 7px #20a17b08;opacity:.65}}
@media(max-width:1250px){.grid.thirds{grid-template-columns:repeat(2,1fr)}.grid{grid-template-columns:1fr}.kpis{grid-template-columns:repeat(4,1fr)}}
@media(max-width:850px){.app{grid-template-columns:1fr}.side{display:none}.top{padding:0 15px}.content{padding:18px 14px}.heading{align-items:flex-start;flex-direction:column}.filters{flex-wrap:wrap}.kpis{grid-template-columns:repeat(2,1fr)}.grid.equal,.grid.thirds{grid-template-columns:1fr}.status{align-items:flex-start;flex-direction:column}.statusmeta{flex-wrap:wrap;gap:9px}}

.maplayout{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(190px,.8fr);gap:14px;align-items:center}
.citymap{height:300px;position:relative;border:1px solid #e4ebef;border-radius:8px;overflow:hidden;background-color:#f1f5f5;background-image:linear-gradient(28deg,transparent 47%,#fff 48%,#fff 51%,transparent 52%),linear-gradient(112deg,transparent 46%,#fff 47%,#fff 50%,transparent 51%),linear-gradient(0deg,#e5eceb 1px,transparent 1px),linear-gradient(90deg,#e5eceb 1px,transparent 1px);background-size:145px 105px,180px 135px,38px 38px,38px 38px}
.citymap:before,.citymap:after{content:"";position:absolute;background:#fff;border:1px solid #e4ebef;border-radius:50%;opacity:.9}
.citymap:before{width:360px;height:85px;left:18%;top:37%;transform:rotate(-23deg)}
.citymap:after{width:270px;height:60px;left:40%;top:10%;transform:rotate(54deg)}
.maplabel{position:absolute;font-size:8px;color:#748994;background:#ffffffc9;padding:3px 5px;border-radius:3px;z-index:2}
.pin{position:absolute;width:10px;height:10px;border:2px solid white;border-radius:50%;background:#17658e;box-shadow:0 1px 5px #16384a55;z-index:3;animation:pinpop .5s both;cursor:pointer}
.pin:after{content:"";position:absolute;inset:-5px;border:1px solid #17658e55;border-radius:50%;animation:ping 2.2s infinite}
.pin.corp{background:#d09a4c}.pin.corp:after{border-color:#d09a4c66}
.maplegend{display:flex;gap:13px;flex-wrap:wrap;font-size:8px;color:#7c8c97;margin-top:8px}.maplegend i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;background:#17658e}.maplegend .gold{background:#d09a4c}
.mapstats{display:grid;gap:9px}.mapstat{padding:10px 11px;border:1px solid #edf1f4;border-radius:7px;background:#fbfcfd}.mapstat small{display:block;color:#84939e;font-size:8px}.mapstat b{font-size:20px;display:block;margin:2px 0}.mapstat span{font-size:8px;color:#81909b}
.metricline{display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid #eff2f5;font-size:9px;color:#718493}.metricline:last-child{border-bottom:0}.metricline b{font-size:11px;color:#2c465a}
.stackbar{display:flex;height:13px;border-radius:5px;overflow:hidden;background:#edf2f5;margin:13px 0 9px}.stackbar span{height:100%}
.planrow{display:grid;grid-template-columns:95px 1fr 34px;gap:8px;align-items:center;margin:12px 0;font-size:9px;color:#718493}.planrow .bartrack{height:9px}
.aging{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}.aging div{padding:10px 8px;background:#fafcfd;border:1px solid #edf1f4;border-radius:7px}.aging small{font-size:8px;color:#84939e;display:block}.aging b{font-size:17px;display:block;margin:3px 0}.aging em{font-size:8px;color:#8b99a4;font-style:normal}
.geofoot{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-top:9px;color:#8a99a4;font-size:8px}
@keyframes pinpop{from{opacity:0;transform:scale(.2)}to{opacity:1;transform:scale(1)}}@keyframes ping{0%{transform:scale(.5);opacity:.8}100%{transform:scale(2.1);opacity:0}}
@media(max-width:1000px){.maplayout{grid-template-columns:1fr}.citymap{height:260px}.aging{grid-template-columns:repeat(2,1fr)}}


/* Executive filter system */
.executive-filters{background:#fff;border:1px solid #dfe8ee;border-radius:12px;padding:13px 15px 10px;margin:0 0 15px;box-shadow:0 5px 18px rgba(18,48,69,.045)}
.filter-topline,.filter-bottomline{display:flex;justify-content:space-between;align-items:center;gap:12px}
.filter-caption{font-size:8px;letter-spacing:1.25px;font-weight:850;color:#526e80;display:flex;align-items:center;gap:7px}
.filter-caption i{width:7px;height:7px;background:#19749a;border-radius:2px;display:inline-block;transform:rotate(45deg)}
.filter-context,.filter-bottomline{font-size:8px;color:#91a0aa}
.filter-controls{display:grid;grid-template-columns:1.15fr .8fr .8fr 1.15fr 1fr 1fr auto;gap:8px;align-items:end;margin-top:11px}
.filter-field{min-width:0;display:grid;gap:5px}
.filter-field>span{font-size:7px;letter-spacing:.75px;font-weight:800;color:#8495a1}
.filter-field select,.filter-field input{height:35px;min-width:0;width:100%;border:1px solid #e1e9ee;border-radius:7px;background:#fbfcfd;padding:0 9px;color:#344f62;font:500 9px Inter,system-ui;outline:none;transition:border-color .18s,box-shadow .18s,background .18s}
.filter-field select:focus,.filter-field input:focus{border-color:#6aa3bd;box-shadow:0 0 0 3px #17658e12;background:#fff}
.filter-field select{appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23778c9a' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 9px center;padding-right:26px}
.filter-field input:disabled{opacity:.45;background:#f3f6f8}
.filter-actions{display:flex;gap:6px;align-items:center}
.filter-actions button{height:35px;border-radius:7px;padding:0 11px;font-size:8px;font-weight:750;white-space:nowrap;cursor:pointer;transition:.18s}
.filter-reset{border:1px solid #e1e9ee;background:#fff;color:#687f8e}
.filter-reset:hover{border-color:#9eb8c7;background:#f8fbfc}
.filter-apply{border:1px solid #17658e;background:#17658e;color:#fff;box-shadow:0 3px 8px #17658e22}
.filter-apply:hover{background:#105575;transform:translateY(-1px)}
.filter-apply b{font-size:12px;margin-left:7px}
.filter-bottomline{border-top:1px solid #eff3f6;margin-top:10px;padding-top:8px}
.filter-live{display:inline-block;width:6px;height:6px;border-radius:50%;background:#23977d;margin-right:5px;box-shadow:0 0 0 3px #23977d16}
.custom-date{display:none}.custom-date.visible{display:grid}
.filter-applied{animation:filterFlash .5s ease}
@keyframes filterFlash{0%{box-shadow:0 0 0 0 #17658e22}100%{box-shadow:0 0 0 0 transparent}}
/* Chart detail hierarchy */
.chart-insight{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-top:12px}
.insight-cell{background:#fafcfd;border:1px solid #edf1f4;border-radius:7px;padding:8px 10px;min-width:0}
.insight-cell span{display:block;font-size:7px;letter-spacing:.35px;text-transform:uppercase;color:#8b9aa5;font-weight:750}
.insight-cell strong{display:block;font-size:13px;color:#29465a;margin-top:3px;font-weight:780}
.insight-cell small{display:block;font-size:7px;color:#98a5ae;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.panel-toolbar{display:flex;align-items:center;gap:7px}
.chart-menu{border:1px solid #e6edf1;border-radius:6px;background:#fff;color:#758895;padding:5px 7px;font-size:8px}
.chart-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;border-top:1px solid #eff3f5;margin-top:10px;padding-top:8px;color:#93a1aa;font-size:7px}
.chart-foot strong{color:#617989;font-weight:700}
.chart-foot .foot-action{color:#17658e;font-weight:750}
.panelhead .tag{border:1px solid #edf1f4;background:#f8fafb}
.panel{transition:box-shadow .2s,border-color .2s}
.panel:hover{border-color:#d9e4eb;box-shadow:0 7px 20px rgba(18,48,69,.065)}
.chart svg .lineA,.chart svg .lineB{filter:drop-shadow(0 2px 2px #17658e12)}
.chart svg circle.point{fill:#fff;stroke:#17658e;stroke-width:2}
.chart svg circle.point.secondary{stroke:#35a39a}
.barrow:hover .barfill{filter:brightness(1.08)}
.citymap{box-shadow:inset 0 0 35px #dce8e944}
.mapstat{transition:transform .18s,border-color .18s}.mapstat:hover{transform:translateY(-2px);border-color:#d7e4eb}
.aging div{transition:transform .18s,border-color .18s}.aging div:hover{transform:translateY(-2px);border-color:#d8e4eb}
@media(max-width:1250px){.filter-controls{grid-template-columns:repeat(4,minmax(0,1fr))}.filter-actions{grid-column:span 2}}
@media(max-width:700px){.executive-filters{padding:11px}.filter-topline{align-items:flex-start;flex-direction:column;gap:4px}.filter-controls{grid-template-columns:repeat(2,minmax(0,1fr))}.filter-actions{grid-column:span 2}.filter-actions button{flex:1}.filter-bottomline{align-items:flex-start;flex-direction:column}.chart-insight{grid-template-columns:1fr 1fr}.chart-foot{align-items:flex-start;flex-direction:column}}


.kpis-executive{display:grid;grid-template-columns:1.22fr repeat(5,minmax(0,1fr));grid-template-rows:repeat(2,minmax(91px,auto));grid-auto-flow:row;gap:10px;margin:0 0 14px}
.kpis-executive .kpi{min-width:0;padding:12px 13px;border-radius:10px;display:flex;flex-direction:column;justify-content:space-between}
.kpis-executive .kpi-main{grid-row:span 2;padding:16px 17px;background:linear-gradient(155deg,#fff 0%,#f8fbfd 100%);border-color:#dce7ee}
.kpis-executive .kpihead{font-size:10px;font-weight:700;gap:6px}
.kpis-executive .num{font-size:26px;margin:7px 0 2px;white-space:nowrap}
.kpis-executive .kpi-small .num{font-size:23px;margin:5px 0 2px}
.kpis-executive .kpi-small .kpifoot{font-size:8px;gap:5px;flex-wrap:wrap}
.kpis-executive .kpiicon{width:25px;height:25px;flex:none;font-style:normal;font-size:11px}
.kpi-main-caption{font-size:9px;color:#82919c;margin-top:1px}
.kpi-composition{display:grid;gap:9px;margin-top:15px;padding:11px 0;border-top:1px solid #e9eff3;border-bottom:1px solid #e9eff3}
.kpi-composition>div{display:grid;grid-template-columns:9px 1fr auto;align-items:center;gap:7px;font-size:9px;color:#6f8290}
.kpi-composition b{font-size:12px;color:#294357}
.kpi-dot{width:7px;height:7px;border-radius:50%;display:block}.kpi-dot.home{background:#17658e}.kpi-dot.business{background:#248c85}
.kpi-main-foot{font-size:8px;color:#96a3ad;margin-top:auto;padding-top:9px}
.kpis-executive .currency{font-size:19px!important;letter-spacing:-.5px}
@media(max-width:1350px){.kpis-executive{grid-template-columns:1.15fr repeat(4,minmax(0,1fr));grid-template-rows:repeat(3,minmax(88px,auto))}.kpis-executive .kpi-main{grid-row:span 2}}
@media(max-width:850px){.kpis-executive{grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:auto;grid-auto-flow:row}.kpis-executive .kpi-main{grid-row:span 2;grid-column:span 1}.kpis-executive .kpi-small{min-height:88px}}
@media(max-width:560px){.kpis-executive{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.kpis-executive .kpi-main{grid-row:span 2}.kpis-executive .kpi{padding:10px}.kpis-executive .kpihead{font-size:9px}.kpis-executive .num{font-size:21px}}
.panel .chart-insight{margin-top:13px}
.panel .chart-foot{font-size:8px}


.aging-five{grid-template-columns:repeat(5,minmax(0,1fr))}
.inventory-table{border:1px solid #edf1f4;border-radius:8px;overflow:hidden;margin-top:8px}
.inventory-head{display:grid;grid-template-columns:2fr 1fr .9fr .9fr .8fr;gap:8px;padding:9px 10px;background:#f7f9fa;color:#81919c;font-size:7px;letter-spacing:.55px;font-weight:800}
.inventory-empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:5px;padding:22px 16px;color:#8b99a3;font-size:9px}
.inventory-empty strong{font-size:10px;color:#526b7b}
.inventory-empty span{max-width:480px;line-height:1.6}
.quality-summary{display:grid;grid-template-columns:.9fr 1.1fr;gap:9px;margin-bottom:9px}
.quality-big,.quality-side{background:#f8fafb;border:1px solid #edf1f4;border-radius:8px;padding:10px}
.quality-big span,.quality-side span{display:block;color:#82919c;font-size:8px}
.quality-big strong{display:block;font-size:25px;color:#203c50;margin:4px 0}
.quality-big small{font-size:8px;color:#9aa6ae}
.quality-side{display:grid;gap:7px}
.quality-side div{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e9eef1;padding-bottom:5px}
.quality-side div:last-child{border:0;padding:0}
.quality-side b{font-size:10px;color:#344f62}
@media(max-width:900px){.aging-five{grid-template-columns:repeat(2,minmax(0,1fr))}.inventory-head{grid-template-columns:1.5fr 1fr 1fr}.inventory-head span:nth-child(4),.inventory-head span:nth-child(5){display:none}}
@media(max-width:560px){.quality-summary{grid-template-columns:1fr}.aging-five{grid-template-columns:1fr 1fr}}
</style></head>
<body><div class="app">
<aside class="side"><div class="brand">H-ISP<small>COTAS PERÚ S.A.C.</small></div><nav>
<div class="group"><label>GENERAL</label><a><span class="ico">⌂</span>Inicio</a><a class="active"><span class="ico">▦</span>Dashboard</a></div>
<div class="group"><label>GESTIÓN COMERCIAL</label><a><span class="ico">♙</span>Clientes</a><a><span class="ico">◇</span>Servicios y planes</a><a><span class="ico">▤</span>Contratos</a></div>
<div class="group"><label>GESTIÓN DE PERSONAL Y OPERACIONES</label><a><span class="ico">♟</span>Personal</a><a><span class="ico">▣</span>Tareas y órdenes de trabajo</a></div>
<div class="group"><label>GESTIÓN LOGÍSTICA</label><a><span class="ico">⌂</span>Almacén e inventario　›</a></div>
<div class="group"><label>GESTIÓN ADMINISTRATIVA Y FINANCIERA</label><a><span class="ico">♧</span>Proveedores</a><a><span class="ico">▤</span>Facturación</a><a><span class="ico">▱</span>Cobranza</a></div>
<div class="group"><label>CONSULTAS Y CONTROL</label><a><span class="ico">▥</span>Reportes</a><a><span class="ico">⌁</span>Centro de actividad</a></div>
<div class="group"><label>ADMINISTRACIÓN DEL SISTEMA</label><a><span class="ico">⚙</span>Configuración</a></div></nav></aside>
<main><header class="top"><div class="crumb">H-ISP<b>Dashboard</b></div><div class="profile"><span>♧</span><div class="avatar">AG</div><div><b>desarrolladorcotas</b><small>Administrador general</small></div></div></header>
<div class="content">
<div class="heading"><div><div class="eyebrow">Centro de inteligencia · Corporación ISONET</div><h1>Dashboard ejecutivo</h1><p>Visión consolidada del rendimiento comercial, operativo, financiero y administrativo.</p></div><div class="executive-filters">
  <div class="filter-topline"><span class="filter-caption"><i></i> FILTROS DEL INFORME</span><span class="filter-context">Los indicadores se actualizan con los criterios seleccionados</span></div>
  <div class="filter-controls">
    <label class="filter-field"><span>PERIODO</span><select id="periodFilter"><option value="30d">Últimos 30 días</option><option value="7d">Últimos 7 días</option><option value="today">Hoy</option><option value="month">Este mes</option><option value="quarter">Este trimestre</option><option value="year">Este año</option><option value="custom">Rango personalizado</option></select></label>
    <label class="filter-field custom-date" id="dateFromWrap"><span>DESDE</span><input type="date" id="dateFrom" disabled></label>
    <label class="filter-field custom-date" id="dateToWrap"><span>HASTA</span><input type="date" id="dateTo" disabled></label>
    <label class="filter-field"><span>EMPRESA</span><select id="companyFilter"><option value="all">Todas las empresas</option><option value="cotas">COTAS PERÚ S.A.C.</option></select></label>
    <label class="filter-field"><span>SEGMENTO</span><select id="segmentFilter"><option value="all">Todos los clientes</option><option value="home">Domésticos</option><option value="business">Corporativos</option></select></label>
    <label class="filter-field"><span>ZONA</span><select id="zoneFilter"><option value="all">Toda la cobertura</option><option>Huancayo</option><option>El Tambo</option><option>Chilca</option><option>Pilcomayo</option><option>Otros distritos</option></select></label>
    <div class="filter-actions"><button class="filter-reset" id="resetFilters" type="button">Restablecer</button><button class="filter-apply" id="applyFilters" type="button">Aplicar filtros <b>→</b></button></div>
  </div>
  <div class="filter-bottomline"><span id="filterSummary">Vista consolidada · Últimos 30 días · Todas las empresas</span><span><i class="filter-live"></i> Vista ejecutiva</span></div>
</div></div>
<div class="status"><div class="statusmain"><i class="dot"></i><div><b>Plataforma operativa</b> <small>· Servicios principales disponibles</small></div></div><div class="statusmeta"><span>Actualizado <strong id="time">hace unos segundos</strong></span><span>Zona <strong>America/Lima</strong></span><span>Entorno <strong>Producción</strong></span></div></div>
<section class="kpis kpis-executive" aria-label="Indicadores ejecutivos principales">
  <article class="kpi kpi-main" style="--c:#17658e;--t:#edf5f9">
    <div class="kpihead"><span>Clientes registrados</span><i class="kpiicon">◎</i></div>
    <div class="num" data-n="0">0</div>
    <div class="kpi-main-caption">Cartera total de clientes</div>
    <div class="kpi-composition">
      <div><span class="kpi-dot home"></span><span>Domésticos</span><b data-n="0">0</b></div>
      <div><span class="kpi-dot business"></span><span>Corporativos</span><b data-n="0">0</b></div>
    </div>
    <div class="kpi-main-foot">Distribución de la cartera registrada</div>
  </article>
  <article class="kpi kpi-small" style="--c:#17658e;--t:#edf5f9"><div class="kpihead">Clientes domésticos <i class="kpiicon">⌂</i></div><div class="num" data-n="0">0</div><div class="kpifoot"><span>Residenciales</span><span>Total</span></div></article>
  <article class="kpi kpi-small" style="--c:#248c85;--t:#edf7f5"><div class="kpihead">Clientes corporativos <i class="kpiicon">▥</i></div><div class="num" data-n="0">0</div><div class="kpifoot"><span>Empresas y organizaciones</span><span>Total</span></div></article>
  <article class="kpi kpi-small" style="--c:#23836b;--t:#edf7f2"><div class="kpihead">Clientes activos <i class="kpiicon">✓</i></div><div class="num" data-n="0">0</div><div class="kpifoot"><span>Servicio vigente</span><span>Clientes</span></div></article>
  <article class="kpi kpi-small" style="--c:#bd8a43;--t:#fbf6ed"><div class="kpihead">Clientes suspendidos <i class="kpiicon">Ⅱ</i></div><div class="num" data-n="0">0</div><div class="kpifoot"><span>Servicio suspendido</span><span>Clientes</span></div></article>
  <article class="kpi kpi-small" style="--c:#7772a8;--t:#f3f1fa"><div class="kpihead">Pendientes de instalación <i class="kpiicon">◷</i></div><div class="num" data-n="0">0</div><div class="kpifoot"><span>Por activar</span><span>Clientes</span></div></article>
  <article class="kpi kpi-small" style="--c:#a87a4b;--t:#f8f3ed"><div class="kpihead">Proveedores registrados <i class="kpiicon">▣</i></div><div class="num" data-n="0">0</div><div class="kpifoot"><span>Directorio de proveedores</span><span>Total</span></div></article>
  <article class="kpi kpi-small" style="--c:#17658e;--t:#edf5f9"><div class="kpihead">Servicios activos <i class="kpiicon">⌁</i></div><div class="num" data-n="0">0</div><div class="kpifoot"><span>Servicios contratados</span><span>Vigentes</span></div></article>
  <article class="kpi kpi-small" style="--c:#248c85;--t:#edf7f5"><div class="kpihead">Facturación del mes <i class="kpiicon">S/</i></div><div class="num currency">S/ 0.00</div><div class="kpifoot"><span>Comprobantes emitidos</span><span>Mes actual</span></div></article>
  <article class="kpi kpi-small" style="--c:#23836b;--t:#edf7f2"><div class="kpihead">Cobranza del mes <i class="kpiicon">↗</i></div><div class="num currency">S/ 0.00</div><div class="kpifoot"><span>Pagos aplicados</span><span>Mes actual</span></div></article>
  <article class="kpi kpi-small" style="--c:#bd8a43;--t:#fbf6ed"><div class="kpihead">Saldo por cobrar <i class="kpiicon">◷</i></div><div class="num currency">S/ 0.00</div><div class="kpifoot"><span>Deuda pendiente</span><span>Saldo actual</span></div></article>
</section>
<section class="grid">
<article class="panel"><div class="panelhead"><div><div class="ptitle">Crecimiento de clientes y servicios</div><div class="psub">Altas netas de clientes y evolución de servicios activos · agrupación diaria o mensual</div></div><div class="tabs"><button>7D</button><button class="active">30D</button><button>12M</button></div></div>
<div class="chart"><svg viewBox="0 0 720 230" preserveAspectRatio="none"><defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#17658e" stop-opacity=".18"/><stop offset="1" stop-color="#17658e" stop-opacity="0"/></linearGradient></defs>
<g><line class="gridline" x1="42" y1="22" x2="705" y2="22"/><line class="gridline" x1="42" y1="66" x2="705" y2="66"/><line class="gridline" x1="42" y1="110" x2="705" y2="110"/><line class="gridline" x1="42" y1="154" x2="705" y2="154"/><line class="gridline" x1="42" y1="198" x2="705" y2="198"/></g><g class="axis"><text x="8" y="25">20</text><text x="8" y="69">15</text><text x="8" y="113">10</text><text x="13" y="157">5</text><text x="17" y="201">0</text></g>
<path class="area" d="M42 154 C80 143 90 104 130 111 S180 160 220 128 S270 68 310 88 S360 145 400 91 S450 105 490 65 S540 92 580 48 S640 69 705 28 L705 198 L42 198Z"/>
<path class="lineA" d="M42 154 C80 143 90 104 130 111 S180 160 220 128 S270 68 310 88 S360 145 400 91 S450 105 490 65 S540 92 580 48 S640 69 705 28"/>
<path class="lineB" d="M42 180 C80 169 90 151 130 158 S180 178 220 162 S270 133 310 147 S360 171 400 139 S450 152 490 126 S540 146 580 113 S640 130 705 105"/>
<g class="axis" text-anchor="middle"><text x="42" y="220">01</text><text x="130" y="220">05</text><text x="220" y="220">10</text><text x="310" y="220">15</text><text x="400" y="220">20</text><text x="490" y="220">25</text><text x="580" y="220">30</text><text x="705" y="220">Hoy</text></g></svg></div><div class="legend"><span><i></i>Clientes nuevos en el periodo</span><span><i></i>Servicios activos acumulados</span></div>
<div class="psub" style="margin-top:7px">Lectura: las altas muestran nuevos registros por intervalo; los servicios activos representan el acumulado al cierre de cada intervalo. No comparar ambas series como si fueran la misma unidad.</div><div class="chart-insight"><div class="insight-cell"><span>Nuevos clientes</span><strong>—</strong><small>En el periodo seleccionado</small></div><div class="insight-cell"><span>Servicios activos</span><strong>—</strong><small>Al cierre del periodo</small></div><div class="insight-cell"><span>Variación neta</span><strong>—</strong><small>Altas menos bajas</small></div></div><div class="chart-foot"><span>Fuente: clientes y servicios · Agrupación diaria</span><strong class="foot-action">Ver detalle comercial →</strong></div></article>
<article class="panel"><div class="panelhead"><div><div class="ptitle">Estado de la cartera de clientes</div><div class="psub">Clientes activos, suspendidos, pendientes de instalación e inactivos</div></div><span class="tag">Cartera comercial</span></div>
<div class="donutwrap"><div class="donut"><svg viewBox="0 0 120 120"><circle class="track" cx="60" cy="60" r="52"/><circle class="arc1" cx="60" cy="60" r="52"/><circle class="arc2" cx="60" cy="60" r="52"/><circle class="arc3" cx="60" cy="60" r="52"/></svg><div class="donutcenter"><strong>0</strong><small>CLIENTES</small></div></div><div class="key"><div class="keyrow"><span><i class="sw"></i>Activos</span><b>0</b></div><div class="keyrow"><span><i class="sw amber"></i>Suspendidos</span><b>0</b></div><div class="keyrow"><span><i class="sw gray"></i>Pendientes de instalación</span><b>0</b></div><div class="keyrow"><span><i class="sw" style="background:#b95e68"></i>Inactivos / bajas</span><b>0</b></div></div></div>
<div class="chart-insight"><div class="insight-cell"><span>Tasa de actividad</span><strong>—%</strong><small>Activos / cartera total</small></div><div class="insight-cell"><span>Suspendidos</span><strong>0</strong><small>Clientes con servicio suspendido</small></div><div class="insight-cell"><span>Altas pendientes</span><strong>0</strong><small>En proceso de instalación</small></div></div>
<div class="chart-foot"><span>Fuente: estado del servicio y ficha del cliente · Definir catálogo de estados con backend</span><strong>Consultar cartera →</strong></div></article>
</section>
<section class="grid equal">
<article class="panel"><div class="panelhead"><div><div class="ptitle">Ingresos recurrentes por plan</div><div class="psub">Comparación de cartera, ingreso mensual y participación por plan contratado</div></div><span class="tag">Rendimiento comercial</span></div>
<div class="bars">
<div class="barrow"><span>Plan básico</span><div class="bartrack"><div class="barfill" style="--w:72%"></div></div><b>S/ —</b></div>
<div class="barrow"><span>Plan intermedio</span><div class="bartrack"><div class="barfill" style="--w:48%"></div></div><b>S/ —</b></div>
<div class="barrow"><span>Plan avanzado</span><div class="bartrack"><div class="barfill" style="--w:28%"></div></div><b>S/ —</b></div>
<div class="barrow"><span>Planes corporativos</span><div class="bartrack"><div class="barfill" style="--w:56%"></div></div><b>S/ —</b></div>
</div>
<div class="chart-insight"><div class="insight-cell"><span>Ingreso mensual recurrente</span><strong>S/ —</strong><small>MRR de servicios activos</small></div><div class="insight-cell"><span>Ingreso medio por cliente</span><strong>S/ —</strong><small>Ingreso recurrente / clientes activos</small></div><div class="insight-cell"><span>Plan con mayor aporte</span><strong>—</strong><small>Según ingreso real, no cantidad</small></div></div>
<div class="chart-foot"><span>Fuente: planes, contratos vigentes, precios y estado de servicios</span><strong>Analizar rentabilidad →</strong></div></article>
<article class="panel"><div class="panelhead"><div><div class="ptitle">Composición de clientes</div><div class="psub">Segmentación de cartera por tipo de cliente</div></div><span class="tag">Gestión comercial</span></div><div class="donut-sm"><div class="donut sm"><svg viewBox="0 0 120 120"><circle class="track" cx="60" cy="60" r="52"/><circle class="arc1" cx="60" cy="60" r="52"/><circle class="arc2" cx="60" cy="60" r="52"/><circle class="arc3" cx="60" cy="60" r="52"/></svg><div class="donutcenter"><strong>0</strong><small>CLIENTES</small></div></div><div class="key"><div class="keyrow"><span><i class="sw" style="background:#24978d"></i>Domésticos</span><b>0</b></div><div class="keyrow"><span><i class="sw" style="background:#7772a8"></i>Corporativos</span><b>0</b></div><div class="keyrow"><span><i class="sw amber"></i>Otros</span><b>0</b></div></div></div><div class="chart-insight"><div class="insight-cell"><span>Segmento principal</span><strong>—</strong><small>Se determina con cartera real</small></div><div class="insight-cell"><span>Participación corporativa</span><strong>—</strong><small>Porcentaje de la cartera</small></div><div class="insight-cell"><span>Clientes totales</span><strong>0</strong><small>Sin registros aún</small></div></div><div class="chart-foot"><span>Fuente: ficha de clientes · Tipo doméstico/corporativo</span><strong>Ver cartera →</strong></div></article>
</section>
<section class="grid thirds">
<article class="panel"><div class="panelhead"><div><div class="ptitle">Ritmo de actividad operativa</div><div class="psub">Actividad agrupada por día de la semana</div></div><span class="tag">Últimos 7 días</span></div><div class="columns"><div class="col"><small>12</small><div class="colstack" style="--h:72%"></div><label>Lun</label></div><div class="col"><small>18</small><div class="colstack" style="--h:94%"></div><label>Mar</label></div><div class="col"><small>9</small><div class="colstack" style="--h:53%"></div><label>Mié</label></div><div class="col"><small>14</small><div class="colstack" style="--h:78%"></div><label>Jue</label></div><div class="col"><small>20</small><div class="colstack" style="--h:100%"></div><label>Vie</label></div><div class="col"><small>6</small><div class="colstack" style="--h:38%"></div><label>Sáb</label></div><div class="col"><small>3</small><div class="colstack" style="--h:23%"></div><label>Dom</label></div></div><div class="chart-insight"><div class="insight-cell"><span>Actividad total</span><strong>—</strong><small>Eventos en 7 días</small></div><div class="insight-cell"><span>Día de mayor actividad</span><strong>—</strong><small>Según registros reales</small></div><div class="insight-cell"><span>Promedio diario</span><strong>—</strong><small>Eventos por día</small></div></div><div class="chart-foot"><span>Fuente: movimientos y operaciones · Datos ilustrativos en maqueta</span><strong>Analizar actividad →</strong></div></article>
<article class="panel"><div class="panelhead"><div><div class="ptitle">Mapa de intensidad operativa</div><div class="psub">Intensidad de eventos por día y franja horaria</div></div><span class="tag">Patrones de uso</span></div><div class="heatmap">
<div class="heatcell" data-v="1"></div><div class="heatcell" data-v="2"></div><div class="heatcell" data-v="3"></div><div class="heatcell" data-v="2"></div><div class="heatcell" data-v="4"></div><div class="heatcell" data-v="1"></div><div class="heatcell" data-v="1"></div>
<div class="heatcell" data-v="2"></div><div class="heatcell" data-v="3"></div><div class="heatcell" data-v="4"></div><div class="heatcell" data-v="3"></div><div class="heatcell" data-v="4"></div><div class="heatcell" data-v="2"></div><div class="heatcell" data-v="1"></div>
<div class="heatcell" data-v="1"></div><div class="heatcell" data-v="2"></div><div class="heatcell" data-v="3"></div><div class="heatcell" data-v="2"></div><div class="heatcell" data-v="3"></div><div class="heatcell" data-v="1"></div><div class="heatcell" data-v="0"></div>
<div class="heatcell" data-v="0"></div><div class="heatcell" data-v="1"></div><div class="heatcell" data-v="2"></div><div class="heatcell" data-v="1"></div><div class="heatcell" data-v="2"></div><div class="heatcell" data-v="0"></div><div class="heatcell" data-v="0"></div></div><div class="heatlabels"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div><div class="chart-insight"><div class="insight-cell"><span>Franja más activa</span><strong>—</strong><small>Por identificar</small></div><div class="insight-cell"><span>Día más activo</span><strong>—</strong><small>Por identificar</small></div><div class="insight-cell"><span>Eventos analizados</span><strong>—</strong><small>Últimos 7 días</small></div></div><div class="chart-foot"><span>Fuente: actividad agregada por día y hora</span><strong>Ver patrón horario →</strong></div></article>
<article class="panel"><div class="panelhead"><div><div class="ptitle">Calidad y continuidad del servicio</div><div class="psub">Indicadores de incidencias reportadas y continuidad de los servicios</div></div><span class="tag">Experiencia del cliente</span></div>
<div class="quality-summary"><div class="quality-big"><span>Incidencias registradas</span><strong>—</strong><small>En el periodo seleccionado</small></div><div class="quality-side"><div><span>Incidencias abiertas</span><b>—</b></div><div><span>Resueltas</span><b>—</b></div><div><span>Tiempo medio de atención</span><b>—</b></div></div></div>
<div class="chart" style="height:145px"><svg viewBox="0 0 520 150" preserveAspectRatio="none"><g><line class="gridline" x1="28" y1="20" x2="510" y2="20"/><line class="gridline" x1="28" y1="58" x2="510" y2="58"/><line class="gridline" x1="28" y1="96" x2="510" y2="96"/><line class="gridline" x1="28" y1="132" x2="510" y2="132"/></g><path class="lineA" d="M28 100 C75 88 90 112 130 82 S190 70 225 91 S285 55 320 69 S390 90 420 48 S475 60 510 34"/><g class="axis"><text x="28" y="147">Sem. 1</text><text x="180" y="147">Sem. 2</text><text x="340" y="147">Sem. 3</text><text x="510" y="147" text-anchor="end">Sem. 4</text></g></svg></div>
<div class="chart-foot"><span>Fuente prevista: tickets, órdenes de soporte y estados de atención. No equivale a monitoreo de red.</span><strong>Revisar incidencias →</strong></div></article>
</section>
<section class="grid equal">
<article class="panel"><div class="panelhead"><div><div class="ptitle">Facturación y cobranza</div><div class="psub">Comparativo de importes emitidos, cobrados y pendientes</div></div><span class="tag">Gestión financiera</span></div>
<div class="chart"><svg viewBox="0 0 620 205" preserveAspectRatio="none">
<g><line class="gridline" x1="40" y1="20" x2="610" y2="20"/><line class="gridline" x1="40" y1="62" x2="610" y2="62"/><line class="gridline" x1="40" y1="104" x2="610" y2="104"/><line class="gridline" x1="40" y1="146" x2="610" y2="146"/></g>
<g class="axis"><text x="3" y="23">S/ 8k</text><text x="3" y="65">S/ 6k</text><text x="3" y="107">S/ 4k</text><text x="3" y="149">S/ 2k</text></g>
<path class="lineA" d="M40 116 C85 105 105 72 150 82 S225 105 260 67 S335 75 375 51 S450 65 490 38 S560 50 610 25"/>
<path class="lineB" d="M40 145 C85 135 105 111 150 121 S225 131 260 100 S335 110 375 86 S450 100 490 73 S560 83 610 58"/>
<g class="axis" text-anchor="middle"><text x="40" y="174">Sem. 1</text><text x="150" y="174">Sem. 2</text><text x="260" y="174">Sem. 3</text><text x="375" y="174">Sem. 4</text><text x="490" y="174">Sem. 5</text><text x="610" y="174">Actual</text></g></svg></div>
<div class="legend"><span><i></i>Facturado</span><span><i></i>Cobrado</span></div>
<div class="statrow" style="margin-top:13px"><div class="statbox"><span>Total facturado</span><b>S/ 0.00</b><small>Periodo seleccionado</small></div><div class="statbox"><span>Total cobrado</span><b>S/ 0.00</b><small>Pagos aplicados</small></div><div class="statbox"><span>Por cobrar</span><b>S/ 0.00</b><small>Saldo pendiente</small></div></div></article>
<article class="panel"><div class="panelhead"><div><div class="ptitle">Antigüedad de deuda</div><div class="psub">Cartera pendiente segmentada por días de vencimiento</div></div><span class="tag">Riesgo de cobranza</span></div>
<div class="aging aging-five"><div><small>Por vencer</small><b>S/ —</b><em>Vence hoy o después</em></div><div><small>1–30 días</small><b>S/ —</b><em>Mora inicial</em></div><div><small>31–60 días</small><b>S/ —</b><em>Mora media</em></div><div><small>61–90 días</small><b>S/ —</b><em>Mora elevada</em></div><div><small>Más de 90 días</small><b>S/ —</b><em>Mora crítica</em></div></div>
<div class="ptitle" style="margin-top:17px">Participación de la deuda vencida</div><div class="stackbar"><span style="width:0%;background:#62a6b7"></span><span style="width:0%;background:#d2a051"></span><span style="width:0%;background:#c47d62"></span><span style="width:0%;background:#b95e68"></span></div>
<div class="legend"><span><i style="background:#62a6b7"></i>1–30 días</span><span><i style="background:#d2a051"></i>31–60 días</span><span><i style="background:#c47d62"></i>61–90 días</span><span><i style="background:#b95e68"></i>Más de 90 días</span></div>
<div class="psub" style="margin-top:8px">Cálculo por documento pendiente: fecha de vencimiento frente a la fecha de consulta. Excluir comprobantes anulados y pagos ya aplicados; considerar pagos parciales solo por el saldo restante.</div>
<div class="metricline"><span>Clientes con deuda pendiente</span><b>0</b></div><div class="metricline"><span>Deuda promedio por cliente</span><b>S/ 0.00</b></div><div class="metricline"><span>Índice de cobranza del periodo</span><b>—</b></div><div class="chart-foot"><span>Clasificación según fecha de vencimiento y saldo pendiente</span><strong>Gestionar cobranza →</strong></div></article>
</section>
<section class="grid">
<article class="panel"><div class="panelhead"><div><div class="ptitle">Concentración geográfica de clientes · Huancayo</div><div class="psub">Mapa de puntos de clientes para identificar zonas de mayor demanda y oportunidades de expansión</div></div><span class="tag">Vista referencial</span></div>
<div class="maplayout"><div><div class="citymap">
<span class="maplabel" style="left:43%;top:47%">Huancayo Centro</span><span class="maplabel" style="left:12%;top:22%">San Carlos</span><span class="maplabel" style="left:69%;top:18%">El Tambo</span><span class="maplabel" style="left:70%;top:76%">Pilcomayo</span><span class="maplabel" style="left:18%;top:78%">Chilca</span><span class="maplabel" style="left:48%;top:9%">Urb. La Ribera</span>
<i class="pin" style="left:46%;top:43%"></i><i class="pin" style="left:49%;top:48%"></i><i class="pin" style="left:43%;top:52%"></i><i class="pin corp" style="left:52%;top:39%"></i><i class="pin" style="left:58%;top:31%"></i><i class="pin" style="left:64%;top:26%"></i><i class="pin" style="left:70%;top:35%"></i><i class="pin" style="left:74%;top:44%"></i><i class="pin corp" style="left:78%;top:29%"></i><i class="pin" style="left:28%;top:61%"></i><i class="pin" style="left:22%;top:68%"></i><i class="pin" style="left:35%;top:70%"></i><i class="pin" style="left:40%;top:58%"></i><i class="pin" style="left:57%;top:58%"></i><i class="pin" style="left:63%;top:66%"></i><i class="pin corp" style="left:68%;top:73%"></i><i class="pin" style="left:82%;top:59%"></i><i class="pin" style="left:16%;top:38%"></i><i class="pin" style="left:31%;top:34%"></i><i class="pin" style="left:54%;top:19%"></i>
</div><div class="maplegend"><span><i></i>Cliente doméstico</span><span><i class="gold"></i>Cliente corporativo</span><span>● Cada punto representa un cliente</span></div></div>
<div class="mapstats"><div class="mapstat"><small>Clientes georreferenciados</small><b>0</b><span>Con coordenadas válidas</span></div><div class="mapstat"><small>Zona con mayor concentración</small><b>—</b><span>Se calcula según puntos registrados</span></div><div class="mapstat"><small>Clientes sin coordenadas</small><b>0</b><span>Requieren completar ubicación</span></div><div class="mapstat"><small>Cobertura geográfica</small><b>—</b><span>Distritos con clientes registrados</span></div></div></div>
<div class="chart-insight"><div class="insight-cell"><span>Concentración principal</span><strong>—</strong><small>Distrito con más clientes</small></div><div class="insight-cell"><span>Densidad de clientes</span><strong>—</strong><small>Clientes por km², si aplica</small></div><div class="insight-cell"><span>Oportunidad de expansión</span><strong>—</strong><small>Zonas con baja cobertura</small></div></div><div class="geofoot"><span>Maqueta ilustrativa. Producción: coordenadas reales del cliente.</span><span>Mapa interactivo · Zoom y filtros por segmento</span></div></article>
<article class="panel"><div class="panelhead"><div><div class="ptitle">Clientes por distrito</div><div class="psub">Ranking territorial para decisiones comerciales y despliegue de red</div></div><span class="tag">Huancayo y alrededores</span></div>
<div class="bars"><div class="barrow"><span>Huancayo</span><div class="bartrack"><div class="barfill" style="--w:0%"></div></div><b>0</b></div><div class="barrow"><span>El Tambo</span><div class="bartrack"><div class="barfill" style="--w:0%"></div></div><b>0</b></div><div class="barrow"><span>Chilca</span><div class="bartrack"><div class="barfill" style="--w:0%"></div></div><b>0</b></div><div class="barrow"><span>Pilcomayo</span><div class="bartrack"><div class="barfill" style="--w:0%"></div></div><b>0</b></div><div class="barrow"><span>Otros</span><div class="bartrack"><div class="barfill" style="--w:0%"></div></div><b>0</b></div></div>
<div class="metricline"><span>Distrito con mayor crecimiento</span><b>—</b></div><div class="metricline"><span>Zona potencial para expansión</span><b>Por analizar</b></div><div class="chart-foot"><span>Fuente: dirección, distrito y coordenadas de clientes</span><strong>Explorar cobertura →</strong></div></article>
</section>
<section class="grid equal">
<article class="panel"><div class="panelhead"><div><div class="ptitle">Clientes por tipo de servicio</div><div class="psub">Composición de la cartera según plan contratado</div></div><span class="tag">Productos comerciales</span></div>
<div class="donutwrap"><div class="donut"><svg viewBox="0 0 120 120"><circle class="track" cx="60" cy="60" r="52"/><circle class="arc1" cx="60" cy="60" r="52"/><circle class="arc2" cx="60" cy="60" r="52"/><circle class="arc3" cx="60" cy="60" r="52"/></svg><div class="donutcenter"><strong>0</strong><small>CLIENTES</small></div></div><div class="key"><div class="keyrow"><span><i class="sw"></i>Internet básico</span><b>0</b></div><div class="keyrow"><span><i class="sw amber"></i>Internet intermedio</span><b>0</b></div><div class="keyrow"><span><i class="sw gray"></i>Corporativo</span><b>0</b></div></div></div>
<div class="metricline"><span>Plan más contratado</span><b>—</b></div><div class="metricline"><span>Clientes por migrar de plan</span><b>0</b></div><div class="chart-foot"><span>Fuente: servicios contratados y catálogo de planes</span><strong>Ver planes →</strong></div></article>
<article class="panel"><div class="panelhead"><div><div class="ptitle">Altas y bajas de clientes</div><div class="psub">Evolución de crecimiento neto de la cartera</div></div><span class="tag">Tendencia mensual</span></div>
<div class="chart"><svg viewBox="0 0 620 205" preserveAspectRatio="none"><g><line class="gridline" x1="35" y1="25" x2="610" y2="25"/><line class="gridline" x1="35" y1="70" x2="610" y2="70"/><line class="gridline" x1="35" y1="115" x2="610" y2="115"/><line class="gridline" x1="35" y1="160" x2="610" y2="160"/></g><path class="lineA" d="M35 145 C90 130 110 105 150 112 S220 90 265 99 S330 62 380 75 S455 44 495 53 S560 31 610 35"/><path class="lineB" d="M35 168 C90 162 110 155 150 159 S220 147 265 153 S330 139 380 145 S455 130 495 137 S560 124 610 128"/><g class="axis" text-anchor="middle"><text x="35" y="185">Jul</text><text x="150" y="185">Ago</text><text x="265" y="185">Sep</text><text x="380" y="185">Oct</text><text x="495" y="185">Nov</text><text x="610" y="185">Dic</text></g></svg></div><div class="legend"><span><i></i>Nuevas altas</span><span><i></i>Bajas</span></div>
<div class="chart-insight"><div class="insight-cell"><span>Retención</span><strong>—%</strong><small>Clientes que permanecen activos</small></div><div class="insight-cell"><span>Tasa de baja</span><strong>—%</strong><small>Bajas / cartera inicial</small></div><div class="insight-cell"><span>Saldo de cartera</span><strong>—</strong><small>Altas menos bajas</small></div></div><div class="chart-foot"><span>Fuente: altas, bajas y estado del servicio</span><strong>Analizar crecimiento →</strong></div><div class="statrow" style="margin-top:12px"><div class="statbox"><span>Altas del periodo</span><b>0</b><small>nuevos clientes</small></div><div class="statbox"><span>Bajas del periodo</span><b>0</b><small>servicios cancelados</small></div><div class="statbox"><span>Crecimiento neto</span><b>0</b><small>variación</small></div></div></article>
</section>
<section class="grid equal">
<article class="panel"><div class="panelhead"><div><div class="ptitle">Instalaciones y órdenes de trabajo</div><div class="psub">Carga operativa, cumplimiento y trabajos pendientes</div></div><span class="tag">Operaciones</span></div>
<div class="statrow"><div class="statbox"><span>Programadas</span><b>0</b><small>por ejecutar</small></div><div class="statbox"><span>En proceso</span><b>0</b><small>asignadas</small></div><div class="statbox"><span>Completadas</span><b>0</b><small>con conformidad</small></div></div>
<div class="ptitle" style="margin-top:15px">Cumplimiento de órdenes</div><div class="stackbar"><span style="width:0%;background:#24978d"></span><span style="width:0%;background:#d2a051"></span><span style="width:0%;background:#b95e68"></span></div><div class="legend"><span><i style="background:#24978d"></i>Completadas</span><span><i style="background:#d2a051"></i>En proceso</span><span><i style="background:#b95e68"></i>Vencidas</span></div>
<div class="metricline"><span>Tiempo promedio de instalación</span><b>—</b></div><div class="metricline"><span>Órdenes fuera de plazo</span><b>0</b></div><div class="chart-foot"><span>Fuente: tareas, órdenes, asignaciones y actas de conformidad</span><strong>Ver órdenes →</strong></div></article>
<article class="panel"><div class="panelhead"><div><div class="ptitle">Inventario y abastecimiento</div><div class="psub">Disponibilidad, movimientos y productos que requieren reposición</div></div><span class="tag">Logística</span></div>
<div class="statrow"><div class="statbox"><span>Productos en catálogo</span><b>0</b><small>Referencias registradas</small></div><div class="statbox"><span>Productos con stock bajo</span><b>0</b><small>Stock actual ≤ stock mínimo</small></div><div class="statbox"><span>Movimientos confirmados</span><b>0</b><small>En el periodo seleccionado</small></div></div>
<div class="ptitle" style="margin-top:16px">Productos que requieren reposición</div>
<div class="inventory-table"><div class="inventory-head"><span>PRODUCTO</span><span>ALMACÉN</span><span>STOCK ACTUAL</span><span>STOCK MÍNIMO</span><span>ESTADO</span></div>
<div class="inventory-empty"><strong>No hay productos con stock bajo</strong><span>Cuando un producto alcance o quede por debajo de su stock mínimo, aparecerá aquí con su nombre, almacén y cantidades para gestionar la reposición.</span></div></div>
<div class="metricline"><span>Entradas confirmadas</span><b>0</b></div><div class="metricline"><span>Salidas confirmadas</span><b>0</b></div><div class="metricline"><span>Productos sin existencia</span><b>0</b></div>
<div class="chart-foot"><span>Fuente: productos y movimientos confirmados · Stock calculado por producto, almacén y condición</span><strong>Consultar inventario →</strong></div></article>
</section>
<p class="note">Prototipo visual de alta fidelidad. Las curvas, barras, puntos del mapa y distribuciones son ilustrativos; los indicadores numéricos se muestran en cero o sin dato para evitar presentar información ficticia como real. En producción, alimentar los gráficos desde el backend y georreferenciar clientes mediante sus coordenadas registradas.</p>
</div></main></div>
<script>
document.querySelectorAll('[data-n]').forEach(el=>{let n=+el.dataset.n,s=performance.now();function f(t){let p=Math.min((t-s)/900,1);el.textContent=Math.round(n*(1-Math.pow(1-p,3))).toLocaleString('es-PE');if(p<1)requestAnimationFrame(f)}requestAnimationFrame(f)});
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{b.parentElement.querySelectorAll('button').forEach(x=>x.classList.remove('active'));b.classList.add('active')});
document.getElementById('refresh').onclick=function(){this.textContent='Actualizando…';setTimeout(()=>{document.getElementById('time').textContent='ahora';this.textContent='↻ Actualizar datos'},650)};
</script>
<script>
(function(){
 const period=document.getElementById('periodFilter');
 const from=document.getElementById('dateFrom');
 const to=document.getElementById('dateTo');
 const fromWrap=document.getElementById('dateFromWrap');
 const toWrap=document.getElementById('dateToWrap');
 const summary=document.getElementById('filterSummary');
 const bar=document.querySelector('.executive-filters');
 const company=document.getElementById('companyFilter');
 const segment=document.getElementById('segmentFilter');
 const zone=document.getElementById('zoneFilter');
 const labels={today:'Hoy',7d:'Últimos 7 días',30d:'Últimos 30 días',month:'Este mes',quarter:'Este trimestre',year:'Este año',custom:'Rango personalizado'};
 function toggleDates(){const show=period.value==='custom';fromWrap.classList.toggle('visible',show);toWrap.classList.toggle('visible',show);from.disabled=!show;to.disabled=!show}
 period.addEventListener('change',toggleDates);
 function apply(){
   const p=labels[period.value]||'Periodo seleccionado';
   const c=company.options[company.selectedIndex].text;
   const s=segment.options[segment.selectedIndex].text;
   const z=zone.options[zone.selectedIndex].text;
   let range=p;
   if(period.value==='custom'&&from.value&&to.value) range=from.value+' — '+to.value;
   summary.textContent=range+' · '+c+' · '+s+' · '+z;
   bar.classList.remove('filter-applied');void bar.offsetWidth;bar.classList.add('filter-applied');
 }
 document.getElementById('applyFilters').addEventListener('click',apply);
 document.getElementById('resetFilters').addEventListener('click',()=>{
   period.value='30d';company.value='all';segment.value='all';zone.value='all';from.value='';to.value='';toggleDates();apply();
 });
 document.getElementById('refresh').addEventListener('click',function(){
   this.textContent='↻ Vista de maqueta';this.disabled=true;
   setTimeout(()=>{this.textContent='↻ Actualizar datos';this.disabled=false},900);
 });
 toggleDates();apply();
})();
</script>

</body></html>