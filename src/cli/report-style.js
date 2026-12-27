export const style = `
:root{color-scheme:light;--ink:#102d34;--mute:#47636a;--paper:#fbfcf9;--line:#d7e0db;--teal:#006d60;--red:#ab4025;--gold:#895111;--soft:#e6f4ee}
*{box-sizing:border-box}
html{font:16px/1.6 system-ui,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:var(--ink);background:var(--paper);overflow-wrap:anywhere}
body{margin:0}
.wrap{max-width:1200px;margin:auto;padding-inline:clamp(18px,5vw,60px)}
header,footer,.row,.brand{display:flex;align-items:center;justify-content:space-between;gap:14px}
header{min-height:76px;border-bottom:1px solid var(--line);flex-wrap:wrap;padding-block:14px}
.brand{font-size:21px;font-weight:770;letter-spacing:-.6px;gap:9px}
.brand svg{color:var(--teal)}
a{color:var(--teal);font-weight:650;text-decoration-thickness:1px;text-underline-offset:4px}
:focus-visible{outline:3px solid var(--teal);outline-offset:5px}
code,time,.eyebrow,.number,.tag,.ordinal{font-family:ui-monospace,Consolas,"Microsoft YaHei","PingFang SC",monospace;font-variant-numeric:tabular-nums}
.eyebrow,.tag{font-size:13px;letter-spacing:.045em;font-weight:700}
.eyebrow{color:var(--mute);text-transform:uppercase}
.jump{display:inline-flex;align-items:center;min-height:44px;gap:6px;text-decoration:none}
.jump svg{transform:rotate(90deg)}
.jump:hover{text-decoration:underline}
.hero{display:grid;grid-template-columns:minmax(0,2fr) minmax(240px,1fr);align-items:center;gap:24px;padding:clamp(26px,4vw,48px) 0}
.guide{border-inline-start:3px solid var(--teal);padding:4px 0 4px 22px}
.hero:has(.result .review) .guide{border-color:var(--gold)}
.guide h2{display:flex;align-items:center;font-size:17px;gap:8px;margin-bottom:6px}
.hero .guide p{font-size:16px;color:var(--ink)}
.guide small{display:block;margin-top:8px}
.hero .warn{grid-column:1/-1;margin:0}
h1,h2,h3,p,ol,dl,dd{margin:0}
h1{font-size:clamp(29px,4vw,46px);text-wrap:balance;letter-spacing:-.033em;line-height:1.17;margin:12px 0 18px}
.verified{color:var(--teal)}
.review{color:var(--gold)}
.fail{color:var(--red)}
.hero p{max-width:760px;font-size:17px;color:var(--mute)}
.hero .scope,.hero time{display:inline-block;margin:10px 9px 0 0}
.scope{font-weight:600}
h2{font-size:22px;letter-spacing:-.02em;margin-bottom:12px}
h3{font-size:16px;line-height:1.4}
small,time,dt,.sub{font-size:14px;color:var(--mute)}
.metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-block:1px solid var(--line);padding-block:19px;gap:18px}
dd{font-size:22px;color:var(--ink);font-weight:680;line-height:1.5}
section{padding:30px 0}
section+section{border-top:1px solid var(--line)}
.track{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));list-style:none;padding:0;margin-top:25px}
.track li{position:relative;padding-top:24px;padding-right:20px}
.track li:before{content:"";width:100%;position:absolute;top:6px;left:0;height:2px;background:var(--line)}
.track li:last-child:before{display:none}
.track li:after{content:"";position:absolute;top:0;left:0;width:14px;height:14px;border-radius:50%;background:currentColor;box-shadow:0 0 0 6px var(--paper)}
.track small{display:block;margin-top:4px}
.track .pending{color:var(--mute)}
.track .phase{display:block;margin-top:8px;font-weight:650}
.track .tag{font-size:12px}
.track .number{color:var(--ink)}
.track .pending:after{background:var(--paper);border:2px dashed var(--mute);box-sizing:border-box}
.track .review:after,.track .fail:after{border-radius:2px;transform:rotate(45deg)}
.track h3,.track .tag{color:var(--ink)}
.track .number{font-size:21px;font-weight:720;display:block;margin:3px 0}
.details{display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:22px}
.trials{margin-top:22px}
@media screen and (min-width:900px){
  .trials ol{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:32px}
}
.trials ol{list-style:none;padding:0;margin:10px 0}
.trials li{display:grid;grid-template-columns:44px 1fr 1fr auto;gap:12px;border-top:1px solid var(--line);align-items:center;padding:9px 0;font-size:14px}
.trials span{color:var(--mute)}
.trials code:last-child{text-align:right}
ol.bars{padding:0;list-style:none;margin-top:12px}
.bars li{display:grid;grid-template-columns:auto 1fr auto;align-items:center;column-gap:12px;margin-bottom:10px}
.bars small{grid-column:1/-1;font-size:13px;color:var(--mute)}
.bars small:empty{display:none}
.rail{background:var(--line);height:7px;border-radius:6px}
.rail b{display:block;background:var(--teal);height:100%;border-radius:6px}
.note{padding:14px 18px;background:var(--soft);margin-top:22px;border-radius:8px}
.commands span{white-space:nowrap}
.commands code{display:inline-block;max-width:100%;font-size:.93em}
.tallies{display:flex;flex-wrap:wrap;gap:4px 22px}
.warn{background:#fff2d9;color:#6e420c}
.only{display:inline-flex;align-items:center;min-height:44px;cursor:pointer;gap:12px;font-weight:600}
.only input{margin:0 0 0 5px;width:20px;height:20px;accent-color:var(--teal)}
.omission{margin-top:16px}
@media screen{
  .only:has(:checked)~#records .supported{display:none}
}
details{border-bottom:1px solid var(--line)}
summary{display:grid;grid-template-columns:24px minmax(176px,1fr) 1.4fr 1fr;align-items:center;gap:12px;cursor:pointer;min-height:65px;padding:12px 2px}
summary:hover{background:var(--soft)}
summary:before{content:"+";font:20px ui-monospace,monospace;color:var(--teal)}
details[open] summary:before{content:"−"}
summary::-webkit-details-marker{display:none}
summary time{font-size:13px}
.detail{padding:8px 10px 20px 38px}
.detail p+p,.details p{margin-top:7px}
footer{padding:26px 0 36px;align-items:start;font-size:13px;color:var(--mute);flex-wrap:wrap}
@media screen and (max-width:880px){
  .hero{grid-template-columns:minmax(0,1fr);gap:18px}
  .guide{padding:0 0 0 14px}
}
@media screen and (max-width:720px){
  .metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
  .trials li{grid-template-columns:32px minmax(0,1fr) minmax(65px,auto);gap:4px 8px}
  .trials span{grid-column:2/-1}
  .trials span:empty{display:none}
  .trials code:last-child{grid-column:3;grid-row:1}
  .track,.details{grid-template-columns:minmax(0,1fr)}
  .track li{padding:0 0 20px 29px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 10px;align-items:center}
  .track .number{grid-column:2;grid-row:1;font-size:18px;max-width:40vw;text-align:right}
  .track .phase{margin-top:0;grid-column:1;grid-row:2;font-size:14px}
  .track .tag{grid-row:3;grid-column:1/-1}
  .track li small{margin-top:0;grid-column:2;grid-row:2;text-align:right;max-width:34vw}
  .track li:before{width:2px;height:100%;top:6px;left:6px}
  .track li:after{top:5px}
  .track li:last-child{padding-bottom:0}
  .details{gap:22px}
  summary{grid-template-columns:18px minmax(0,1fr)}
  summary:before{grid-row:1/4}
  summary>*{grid-column:2}
  .detail{padding-left:31px}
  .row{align-items:start;flex-direction:column;gap:0}
  .hero p{font-size:16px}
  h2{font-size:20px}
}
@media screen and (prefers-color-scheme:dark){
  :root{color-scheme:dark;--paper:#111b1e;--ink:#f4f8f7;--line:#364b4f;--mute:#b5c9c8;--teal:#65debc;--red:#ff9f81;--gold:#ffca84;--soft:#183833}
  .warn{background:#3d2d1b;color:#ffdc94}
}
@media (forced-colors:active){
  .track li:after,.track li:before,.rail b{forced-color-adjust:none;background:CanvasText}
  .track li.pending:after{border-color:Canvas;background:GrayText}
  .only:has(:focus-visible),:focus-visible{outline-color:Highlight}
  .rail{outline:1px solid GrayText}
}
@media print{
  @page{margin:10mm}
  html{font-size:13px;line-height:1.4}
  header,summary{min-height:0;padding-block:4px}
  .brand{font-size:17px}
  .brand svg{height:23px;width:23px}
  .trials ol:not(:has(span:not(:empty))){display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 22px}
  .trials ol:not(:has(span:not(:empty))) li{grid-template-columns:auto 1fr auto;gap:5px}
  .trials span:empty{display:none}
  .guide{padding-left:12px}
  .guide h2,.hero .guide p{font-size:13px}
  .hero h1{font-size:28px;margin-block:5px 8px}
  h2{font-size:17px;margin-bottom:5px}
  h3,.hero p,small,dt,.sub{font-size:13px}
  .track .number,dd{font-size:18px}
  .metrics,footer{padding-block:6px}
  .track,.details,.note,.hero time{margin-top:10px}
  .track li{padding-top:18px}
  .note{padding:7px 10px}
  .detail{padding:4px 0 10px}
  .trials{margin-top:9px}
  .trials li{font-size:12px;padding:2px 0;break-inside:avoid}
  .trials ol{margin:3px 0}
  .trials h3,.row,h2{break-after:avoid}
  .track .phase,.hero time,.hero .scope{margin-top:3px}
  .track .number{margin:0}
  .bars small{font-size:11px}
  .bars li{margin-bottom:4px}
  body{border:0}
  header .jump,.only{display:none}
  .wrap{padding:0}
  .hero,section{padding:7px 0}
  footer{padding:4px 0;break-before:avoid}
  .detail p+p,.details p{margin-top:2px}
  details,.metrics,.track,.note,.bars{break-inside:avoid}
  details::details-content{content-visibility:visible;display:block}
  summary:before{content:"" !important}
  .detail{padding-left:0}
  *{print-color-adjust:exact}
}
`;
