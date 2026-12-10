// Historias "Nuevos ingresos" (1080x1920) — Nací Reina
const { chromium } = require('playwright');
const OUT = __dirname, R = '/home/user/todo20/';
const fs = require('fs'); const logo = 'data:image/jpeg;base64,' + fs.readFileSync(R + 'img/logo.jpg').toString('base64');
const base = (fondo = true) => `<link rel="stylesheet" href="file://${OUT}/fonts.css"><style>
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1920px;overflow:hidden;position:relative;font-family:Figtree,sans-serif;color:#1F0A16;
 background:${fondo ? 'radial-gradient(120% 70% at 85% 18%,#FFC9E3 0%,#FFEAF4 45%,#FFF8FB 100%)' : 'transparent'}}
.serif{font-family:'DM Serif Display',serif;font-weight:400}
.it{font-style:italic;color:#E0157F}
.calado{position:absolute;font-family:'DM Serif Display',serif;font-style:italic;color:transparent;-webkit-text-stroke:3px rgba(224,21,127,.11);white-space:nowrap;line-height:1}
.logo{display:block;mix-blend-mode:multiply}
.kicker{font-weight:700;letter-spacing:.32em;color:#E0157F;font-size:30px;text-transform:uppercase}
.sello{position:absolute;border-radius:50%;background:#E0157F;color:#fff;display:grid;place-items:center;box-shadow:0 18px 40px rgba(224,21,127,.35)}
.sello svg.aro{position:absolute;inset:0;width:100%;height:100%}
.sello text{fill:#fff;font-weight:700;letter-spacing:.22em;font-family:Figtree}
.banda{position:absolute;left:0;right:0;background:#1F0A16;color:#fff;display:flex;justify-content:center;align-items:center;gap:26px;font-size:32px;font-weight:500}
.banda b{color:#FF7DBE;font-weight:700}
.chispa{position:absolute;color:#E2B24A;font-size:60px}
.pill{display:inline-flex;align-items:center;gap:14px;background:#E0157F;color:#fff;font-weight:700;letter-spacing:.18em;border-radius:99px;text-transform:uppercase}
</style>`;
const sello = (d, txt, centro) => `<div class="sello" style="width:${d}px;height:${d}px;$POS">
<svg class="aro" viewBox="0 0 100 100"><defs><path id="c" d="M50,50 m-37,0 a37,37 0 1,1 74,0 a37,37 0 1,1 -74,0"/></defs>
<text font-size="8.6"><textPath href="#c">${txt}</textPath></text></svg><span style="font-size:${d * .26}px;line-height:1;margin-top:-4px">${centro}</span></div>`;
const corona = `<svg viewBox="0 0 64 48" width="1em" height="0.75em" style="vertical-align:-.05em"><path fill="currentColor" d="M4 14l14 12L32 4l14 22 14-12-6 28H10z"/><rect x="10" y="44" width="44" height="4" rx="2" fill="currentColor"/></svg>`;

const paginas = {
// 1. Apertura
'1-nuevos-ingresos': `${base()}
<div class="calado" style="font-size:520px;left:-60px;top:1180px;transform:rotate(-6deg)">Reina</div>
<div style="position:absolute;top:210px;left:0;right:0;text-align:center"><img class="logo" src="${logo}" style="width:400px;margin:0 auto"></div>
<div style="position:absolute;top:640px;left:80px;right:60px">
 <div class="kicker">${corona} Recién llegados</div>
 <h1 class="serif" style="font-size:250px;line-height:.86;margin-top:26px;letter-spacing:-4px">Nuevos<br><span class="it">ingresos.</span></h1>
 <p style="font-size:44px;margin-top:44px;line-height:1.3;color:#6E4A5E;max-width:760px">Entró mercadería nueva al local.<br><b style="color:#1F0A16">Mirá todo lo que llegó</b> en las próximas historias.</p>
</div>
${sello(300, 'LO NUEVO · LO NUEVO · LO NUEVO · ', corona).replace('$POS', 'right:70px;top:1270px;transform:rotate(12deg)')}
<div style="position:absolute;left:80px;top:1390px;display:flex;align-items:center;gap:22px;font-size:40px;font-weight:700">
 <span style="display:inline-grid;place-items:center;width:96px;height:96px;border-radius:50%;background:#1F0A16;color:#fff;font-size:52px">→</span> Tocá para ver</div>
<span class="chispa" style="left:880px;top:560px">✦</span>
<div class="banda" style="bottom:150px;height:120px"><span>${corona} <b>Av. de Mayo 1614</b> · Ramos Mejía</span><span>nacireinacalzados.com</span></div>`,

// 2. Fondo para cada producto (se pega la foto encima en Instagram)
'2-fondo-producto': `${base()}
<div class="calado" style="font-size:520px;left:-40px;top:1150px;transform:rotate(-6deg)">Reina</div>
<div style="position:absolute;top:200px;left:70px;right:70px;display:flex;justify-content:space-between;align-items:center">
 <img class="logo" src="${logo}" style="width:230px">
 <span class="pill" style="font-size:32px;padding:20px 34px">${corona} Nuevo ingreso</span></div>
<div style="position:absolute;left:90px;right:90px;top:470px;height:1080px;background:#fff;border-radius:44px;transform:rotate(-2deg);box-shadow:0 30px 70px rgba(31,10,22,.18);display:grid;place-items:center;border:14px solid #fff">
 <div style="position:absolute;inset:0;border-radius:30px;border:4px dashed #F3C6DD"></div>
 <span style="color:#E9B9D2;font-size:40px;font-weight:700;letter-spacing:.1em">TU FOTO ACÁ</span></div>
${sello(210, 'NACÍ REINA · CALZADOS · ', corona).replace('$POS', 'right:40px;top:1420px;transform:rotate(14deg)')}
<div class="banda" style="bottom:150px;height:110px;font-size:30px"><span>Pedilo por <b>WhatsApp</b> o en <b>nacireinacalzados.com</b></span></div>`,

// 3. Marco transparente (para poner encima de una foto en Canva / CapCut / editor del celu)
'3-marco-transparente': `${base(false)}
<div style="position:absolute;top:200px;left:70px;right:70px;display:flex;justify-content:space-between;align-items:center">
 <span style="background:#fff;border-radius:30px;padding:14px 22px;box-shadow:0 10px 30px rgba(0,0,0,.15)"><img src="${logo}" style="width:210px;display:block"></span>
 <span class="pill" style="font-size:32px;padding:20px 34px;box-shadow:0 10px 30px rgba(0,0,0,.2)">${corona} Nuevo ingreso</span></div>
${sello(210, 'NACÍ REINA · CALZADOS · ', corona).replace('$POS', 'right:40px;top:1420px;transform:rotate(14deg)')}
<div class="banda" style="bottom:150px;height:110px;font-size:30px"><span>Pedilo por <b>WhatsApp</b> o en <b>nacireinacalzados.com</b></span></div>`,

// 4. Cierre
'4-cierre': `${base()}
<div class="calado" style="font-size:560px;left:-60px;top:1100px;transform:rotate(-6deg)">Reina</div>
<div style="position:absolute;top:210px;left:0;right:0;text-align:center"><img class="logo" src="${logo}" style="width:340px;margin:0 auto"></div>
<div style="position:absolute;top:640px;left:80px;right:60px">
 <div class="kicker">${corona} ¿Te gustó algo?</div>
 <h1 class="serif" style="font-size:200px;line-height:.9;margin-top:26px;letter-spacing:-3px">Vení a<br><span class="it">probártelo.</span></h1>
 <div style="margin-top:60px;display:grid;gap:26px;font-size:42px">
  <div style="background:#fff;border-radius:28px;padding:30px 36px;box-shadow:0 14px 40px rgba(224,21,127,.12)"><b>📍 Av. de Mayo 1614</b><br><span style="color:#6E4A5E">Ramos Mejía</span></div>
  <div style="background:#fff;border-radius:28px;padding:30px 36px;box-shadow:0 14px 40px rgba(224,21,127,.12)"><b>🛒 nacireinacalzados.com</b><br><span style="color:#6E4A5E">Envíos a todo el país</span></div>
  <div style="background:#E0157F;color:#fff;border-radius:28px;padding:30px 36px"><b>💬 WhatsApp 11 6949 0396</b><br><span style="opacity:.9">Consultá talles y stock</span></div>
 </div></div>
<span class="chispa" style="left:880px;top:560px">✦</span>`
};

(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  for (const [n, html] of Object.entries(paginas)) {
    await p.setContent(html, { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: `${OUT}/nacireina-historia-${n}.png`, omitBackground: n.includes('transparente') });
  }
  await b.close();
})();
