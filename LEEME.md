# Herramientas

Web de utilidades. Todo se procesa en el navegador: no usa IA y los archivos no se envían a ningún servidor.

- **Conversiones CSV a Excel**: logs y reglas de Fortinet y Check Point. Una hoja por CSV.
- **Comprimir imágenes**: ZIP con nombre y contraseña.

## Instalar en Proxmox (contenedor LXC)

En la consola del nodo, como root:

    mkdir -p /root/herramientas-web
    curl -fL https://github.com/Zampspabollos/herramientas-web/archive/refs/heads/main.tar.gz | tar -xz --strip-components=1 -C /root/herramientas-web
    bash /root/herramientas-web/despliegue/proxmox.sh

Si el repositorio es privado, la descarga necesita un token de GitHub con permiso de lectura (Contents) sobre este repositorio:

    read -rsp 'Token: ' T; echo
    curl -fL -H "Authorization: Bearer $T" https://api.github.com/repos/Zampspabollos/herramientas-web/tarball/main | tar -xz --strip-components=1 -C /root/herramientas-web

Con IP fija: `IP=192.168.1.50/24 GW=192.168.1.1 bash .../proxmox.sh`. Más opciones al principio del script.

**Actualizar:** repite los pasos y lanza `CTID=<id del contenedor> bash .../proxmox.sh`.

**Contenedor ya creado (Debian o Ubuntu):** haz la misma descarga dentro del contenedor (si falta curl: `apt install curl`) y ejecuta `bash despliegue/instalar.sh`.
Con el puerto 80 quita la página por defecto de nginx; si hay otra web, usa `PUERTO=8080`.

No tiene usuarios ni contraseña: es para la red interna, no la publiques en Internet.

## Usar sin servidor

Abre `index.html` con doble clic.

## Cambiar cosas

Las columnas, títulos y colores de serie están en `js/perfiles.js`. Lo que se cambia desde la web se guarda solo en ese navegador.

Para añadir otro apartado: crea `js/mi-apartado.js` que haga `HERRAMIENTAS.push({ id, title, render, onFiles })` y cárgalo en `index.html` antes de `app.js`.

Pruebas: `node --test pruebas/motor.test.js`
