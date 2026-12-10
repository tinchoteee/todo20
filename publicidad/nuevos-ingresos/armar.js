// Historias "Nuevos ingresos" (1080x1920) — Nací Reina — v2 contundente
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = __dirname, R = '/home/user/todo20/';
const b64 = (f, t = 'jpeg') => `data:image/${t};base64,` + fs.readFileSync(R + f).toString('base64');
const logo = b64('img/logo.jpg');
const fotos = ['zapato-slingback-hebillas-negro', 'sandalia-franciscana-vibora-violeta', 'sueco-vibora-hebilla-blanco', 'sandalia-carla-chocolate'].map(n => b64('fotos/' + n + '.jpg'));
const corona = (c = 'currentColor') => `<svg viewBox="0 0 64 50" width="1em" height="0.78em" style="vertical-align:-.05em"><path fill="${c}" d="M4 14l14 12L32 4l14 22 14-12-6 28H10z"/><circle cx="4" cy="12" r="4" fill="${c}"/><circle cx="32" cy="4" r="4" fill="${c}"/><circle cx="60" cy="12" r="4" fill="${c}"/><rect x="10" y="44" width="44" height="6" rx="3" fill="${c}"/></svg>`;
const base = (fondo = true) => `<link rel="stylesheet" href="file://${OUT}/fonts.css"><style>
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1920px;overflow:hidden;position:relative;font-family:Figtree,sans-serif;color:#fff;
 background:${fondo ? 'radial-gradient(90% 60% at 50% 45%,#FF3FA4 0%,#E0157F 45%,#9E0A57 100%)' : 'transparent'}}
.serif{font-family:'DM Serif Display',serif;font-weight:400}
.cinta{position:absolute;left:-200px;width:1500px;white-space:nowrap;overflow:hidden;font-weight:900;text-transform:uppercase;letter-spacing:.04em;padding:18px 0;box-shadow:0 20px 50px rgba(0,0,0,.3)}
.cinta.n{background:#1F0A16;color:#fff}.cinta.b{background:#fff;color:#1F0A16}
.cinta i{font-style:normal;color:#E0157F;margin:0 26px}
.estrella{position:absolute;display:grid;place-items:center;text-align:center;color:#1F0A16;font-weight:900;text-transform:uppercase;line-height:.9;
 background:linear-gradient(160deg,#FBE08A,#E2B24A 60%,#B8862A);
 clip-path:polygon(50% 0%,61% 12%,75% 4%,79% 20%,95% 21%,89% 36%,100% 50%,89% 64%,95% 79%,79% 80%,75% 96%,61% 88%,50% 100%,39% 88%,25% 96%,21% 80%,5% 79%,11% 64%,0% 50%,11% 36%,5% 21%,21% 20%,25% 4%,39% 12%)}
.polaroid{position:absolute;background:#fff;padding:16px;border-radius:22px;box-shadow:0 30px 60px rgba(60,0,30,.45)}
.polaroid img{display:block;width:100%;height:100%;object-fit:cover;border-radius:12px}
.logopill{position:absolute;background:#fff;border-radius:34px;padding:14px 26px;box-shadow:0 16px 40px rgba(0,0,0,.25)}
.logopill img{display:block}
.fondoletras{position:absolute;inset:0;font-family:'DM Serif Display',serif;font-size:300px;line-height:.82;color:transparent;-webkit-text-stroke:3px rgba(255,255,255,.13);white-space:nowrap;transform:rotate(-12deg) translate(-200px,-160px)}
</style>`;
const cinta = (cls, top, rot, txt, fs = 54) => `<div class="cinta ${cls}" style="top:${top}px;transform:rotate(${rot}deg);font-size:${fs}px">${(txt + '<i>✦</i>').repeat(8)}</div>`;
const letrasFondo = `<div class="fondoletras">${'NUEVO NUEVO NUEVO<br>'.repeat(9)}</div>`;

const paginas = {
'1-nuevos-ingresos': `${base()}${letrasFondo}
<div class="logopill" style="top:150px;left:50%;transform:translateX(-50%)"><img src="${logo}" style="width:250px"></div>
${cinta('n', 430, -8, 'Nuevos ingresos', 50)}
<div style="position:absolute;top:560px;left:0;right:0;text-align:center">
 <div style="font-size:150px;color:#FBE08A;filter:drop-shadow(0 10px 20px rgba(0,0,0,.3))">${corona()}</div>
 <div class="serif" style="font-size:252px;line-height:.82;letter-spacing:-4px;text-shadow:0 14px 0 #9E0A57,0 24px 50px rgba(0,0,0,.35)">NUEVOS</div>
 <div class="serif" style="font-size:212px;line-height:.82;letter-spacing:-4px;color:#1F0A16;margin-top:6px;text-shadow:0 12px 40px rgba(0,0,0,.25)">INGRESOS</div>
</div>
<div class="estrella" style="width:290px;height:290px;right:30px;top:420px;transform:rotate(14deg);font-size:64px">¡LLE-<br>GÓ!</div>
<div class="polaroid" style="width:330px;height:330px;left:20px;top:1240px;transform:rotate(-12deg)"><img src="${fotos[0]}"></div>
<div class="polaroid" style="width:330px;height:330px;left:375px;top:1300px;transform:rotate(4deg)"><img src="${fotos[1]}"></div>
<div class="polaroid" style="width:330px;height:330px;left:730px;top:1230px;transform:rotate(13deg)"><img src="${fotos[2]}"></div>
${cinta('b', 1650, 6, 'Recién llegados al local', 46)}`,

'2-fondo-producto': `${base()}${letrasFondo}
${cinta('n', 175, -5, 'Nuevo ingreso', 50)}
<div class="polaroid" style="left:80px;right:80px;top:390px;height:1200px;transform:rotate(-2.5deg);padding:22px">
 <div style="width:100%;height:100%;border-radius:14px;border:5px dashed #F3C6DD;display:grid;place-items:center;color:#E9B9D2;font-size:44px;font-weight:900;letter-spacing:.1em">TU FOTO ACÁ</div></div>
<div class="estrella" style="width:270px;height:270px;right:10px;top:290px;transform:rotate(14deg);font-size:58px">NUE-<br>VO</div>
<div class="logopill" style="left:60px;top:1530px;transform:rotate(-4deg)"><img src="${logo}" style="width:230px"></div>`,

'3-marco-transparente': `${base(false)}
${cinta('n', 175, -5, 'Nuevo ingreso', 50)}
<div class="estrella" style="width:270px;height:270px;right:10px;top:290px;transform:rotate(14deg);font-size:58px">NUE-<br>VO</div>
<div class="logopill" style="left:60px;top:1530px;transform:rotate(-4deg)"><img src="${logo}" style="width:230px"></div>`,

'4-cierre': `${base()}${letrasFondo}
<div class="logopill" style="top:150px;left:50%;transform:translateX(-50%)"><img src="${logo}" style="width:250px"></div>
${cinta('n', 470, -8, 'Vení a probártelo', 50)}
<div style="position:absolute;top:640px;left:0;right:0;text-align:center">
 <div class="serif" style="font-size:250px;line-height:.85;letter-spacing:-5px;text-shadow:0 14px 0 #9E0A57,0 24px 50px rgba(0,0,0,.35)">¿TE<br>GUSTÓ?</div>
 <div style="display:inline-block;margin-top:70px;background:#1F0A16;border-radius:40px;padding:34px 54px;font-size:68px;font-weight:900;transform:rotate(-3deg);box-shadow:0 20px 50px rgba(0,0,0,.35)">📍 AV. DE MAYO 1614</div>
 <div style="margin-top:36px;font-size:54px;font-weight:900;letter-spacing:.02em">RAMOS MEJÍA</div>
</div>
<div class="estrella" style="width:260px;height:260px;right:30px;top:1380px;transform:rotate(-12deg);font-size:52px">TE<br>ESPE-<br>RAMOS</div>
${cinta('b', 1650, 6, 'nacireinacalzados.com', 46)}`
};

(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  for (const [n, html] of Object.entries(paginas)) {
    await p.setContent(html, { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: `${OUT}/nacireina-historia-${n}.png`, omitBackground: n.includes('transparente') });
  }
  await b.close();
})();
