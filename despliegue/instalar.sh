#!/usr/bin/env bash
# Instala o actualiza la web. Se ejecuta DENTRO de un contenedor Debian o Ubuntu, como root.
# Uso: bash instalar.sh            (puerto 80)
#      PUERTO=8080 bash instalar.sh
set -euo pipefail
PUERTO="${PUERTO:-80}"
ORIGEN="$(cd "$(dirname "$0")/.." && pwd)"
DESTINO=/var/www/herramientas
SITIO=/etc/nginx/sites-available/herramientas

[ "$(id -u)" -eq 0 ] || { echo "Ejecútalo como root." >&2; exit 1; }
[[ "$PUERTO" =~ ^[0-9]+$ ]] || { echo "Puerto no válido: $PUERTO" >&2; exit 1; }
[ -f "$ORIGEN/index.html" ] || { echo "No encuentro index.html en $ORIGEN" >&2; exit 1; }
command -v apt-get >/dev/null || { echo "Este script es para Debian o Ubuntu." >&2; exit 1; }

if ! command -v nginx >/dev/null || ! command -v curl >/dev/null; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq nginx curl >/dev/null
fi

# Copia la versión nueva aparte y la cambia de golpe
rm -rf "$DESTINO.nuevo"
mkdir -p "$DESTINO.nuevo"
cp -r "$ORIGEN"/{index.html,css,js,lib} "$DESTINO.nuevo/"
chown -R root:root "$DESTINO.nuevo"
chmod -R u=rwX,go=rX "$DESTINO.nuevo"
rm -rf "$DESTINO.anterior"
if [ -d "$DESTINO" ]; then mv "$DESTINO" "$DESTINO.anterior"; fi
mv "$DESTINO.nuevo" "$DESTINO"

sed "s/__PUERTO__/$PUERTO/g" "$ORIGEN/despliegue/nginx.conf" > "$SITIO"
ln -sf "$SITIO" /etc/nginx/sites-enabled/herramientas
# La página de bienvenida de nginx ocupa el puerto 80
if [ "$PUERTO" = 80 ]; then rm -f /etc/nginx/sites-enabled/default; fi

nginx -t -q
systemctl enable -q nginx
systemctl restart nginx
curl -fsS "http://127.0.0.1:$PUERTO/" | grep -q '<title>Herramientas' || { echo "nginx no está sirviendo la web." >&2; exit 1; }

IP="$(hostname -I | awk '{print $1}')"
[ "$PUERTO" = 80 ] && echo "Listo: http://$IP/" || echo "Listo: http://$IP:$PUERTO/"
