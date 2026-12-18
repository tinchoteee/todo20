# Reels de prueba (copia gratis de Gump)

1. Claude mira el video (cuadros + transcripción con faster-whisper), corrige la transcripción a mano y escribe `plan.json` con las versiones: gancho, tramos del video, velocidad, teaser, cierre y caption.
2. `python3 reels/variantes.py VIDEO plan.json SALIDA` arma cada versión (1080×1920, gancho y cierre con la tipografía de la marca, subtítulos .ass).
3. Las versiones van a `reels/lotes/<tag>/` en una rama `claude/...` y se dispara el workflow `reels` (repository_dispatch `reels-publicar` con `{tag, rama}`). El workflow las guarda en una release con ese tag y `reels/instagram.py publicar` las sube como reels de prueba (`trial_params.graduation_strategy` = MANUAL).
4. Todos los días a las 13 UTC `instagram.py medir` arma `ranking.md` en cada release de los últimos 14 días y manda el email (Resend).

Instalar para transcribir: `pip install faster-whisper` y `HF_HUB_DISABLE_XET=1`. Pasos del dueño: CONFIGURACION.md → "Reels de prueba automáticos".
