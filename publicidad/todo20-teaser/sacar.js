const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();
for(const [n,h,t,bb] of [['historia',1920,'200px','150px'],['post',1350,'170px','60px']]){
const p=await b.newPage({viewport:{width:1080,height:h}});
const fs=require('fs');const html=fs.readFileSync('pieza.html','utf8').replace('FONDO','fondo-'+n+'.jpg').replace('<body>',`<body style="--h:${h}px;--t:${t};--b:${bb}">`);
fs.writeFileSync('_'+n+'.html',html);
await p.goto('file://'+process.cwd()+'/_'+n+'.html');await p.waitForTimeout(2500);
await p.screenshot({path:'todo20-se-viene-'+n+'.jpg',type:'jpeg',quality:93});}
await b.close();})();
