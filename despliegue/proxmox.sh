#!/usr/bin/env bash
# Crea el contenedor LXC e instala la web. Se ejecuta en el NODO de Proxmox, como root.
#
#   bash proxmox.sh                                         IP por DHCP y siguiente ID libre
#   IP=192.168.1.50/24 GW=192.168.1.1 bash proxmox.sh       IP fija
#   CTID=120 bash proxmox.sh                                si el 120 ya es de esta web, la actualiza
#
# Otras opciones: PUENTE (vmbr0), VLAN, ALMACEN (donde va el disco), NOMBRE (herramientas), PUERTO (80)
set -euo pipefail
NOMBRE="${NOMBRE:-herramientas}"; PUENTE="${PUENTE:-vmbr0}"; IP="${IP:-dhcp}"; PUERTO="${PUERTO:-80}"
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
fallo() { echo "ERROR: $*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || fallo "ejecútalo como root."
command -v pct >/dev/null || fallo "esto no es un nodo de Proxmox. Dentro de un contenedor usa instalar.sh."
CTID="${CTID:-$(pvesh get /cluster/nextid)}"

if pct status "$CTID" >/dev/null 2>&1; then
  # Nunca tocar un contenedor que sea de otra cosa
  [ "$(pct config "$CTID" | awk '/^hostname:/{print $2}')" = "$NOMBRE" ] || fallo "el contenedor $CTID ya existe y no se llama «$NOMBRE»."
  echo "Actualizando el contenedor $CTID…"
  pct status "$CTID" | grep -q running || pct start "$CTID"
else
  ALMACEN="${ALMACEN:-$(pvesm status --content rootdir | awk 'NR>1 && $3=="active"{print $1; exit}')}"
  PLANTILLAS="$(pvesm status --content vztmpl | awk 'NR>1 && $3=="active"{print $1; exit}')"
  [ -n "$ALMACEN" ] || fallo "no hay ningún almacenamiento que admita contenedores."
  [ -n "$PLANTILLAS" ] || fallo "no hay ningún almacenamiento que admita plantillas de contenedor."
  pveam update >/dev/null || true
  DISPONIBLES="$(pveam available --section system)"
  T="$(awk '$2 ~ /^debian-12-standard/{print $2}' <<<"$DISPONIBLES" | sort -V | tail -1)"
  [ -n "$T" ] || T="$(awk '$2 ~ /^debian-13-standard/{print $2}' <<<"$DISPONIBLES" | sort -V | tail -1)"
  [ -n "$T" ] || fallo "no encuentro la plantilla de Debian."
  EN_DISCO="$(pveam list "$PLANTILLAS")"
  grep -qF "$T" <<<"$EN_DISCO" || pveam download "$PLANTILLAS" "$T"
  RED="name=eth0,bridge=$PUENTE,ip=$IP${GW:+,gw=$GW}${VLAN:+,tag=$VLAN}"
  echo "Creando el contenedor $CTID en $ALMACEN…"
  pct create "$CTID" "$PLANTILLAS:vztmpl/$T" --hostname "$NOMBRE" --unprivileged 1 --features nesting=1 \
    --cores 1 --memory 512 --swap 256 --rootfs "$ALMACEN:2" --net0 "$RED" --onboot 1 --start 1
fi

echo "Esperando a la red…"
for i in $(seq 60); do
  pct exec "$CTID" -- getent hosts deb.debian.org >/dev/null 2>&1 && break
  [ "$i" -lt 60 ] || fallo "el contenedor $CTID no tiene red o DNS. Revisa IP, GW, PUENTE y VLAN, y repite con CTID=$CTID."
  sleep 1
done

PAQUETE="$(mktemp)"; trap 'rm -f "$PAQUETE"' EXIT
tar -czf "$PAQUETE" -C "$RAIZ" index.html css js lib despliegue
pct push "$CTID" "$PAQUETE" /root/herramientas.tar.gz
pct exec "$CTID" -- bash -c "rm -rf /root/herramientas && mkdir /root/herramientas && tar -xzf /root/herramientas.tar.gz -C /root/herramientas && PUERTO=$PUERTO bash /root/herramientas/despliegue/instalar.sh"
echo "Contenedor: $CTID. Para actualizar la web más adelante: CTID=$CTID bash proxmox.sh"
