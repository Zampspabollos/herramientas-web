/*
 * PLANTILLAS DE CONVERSIÓN
 * ------------------------
 * Aquí se decide qué columnas salen en el Excel, en qué orden y con qué título.
 * Todo lo que no esté en la lista se elimina del resultado.
 *
 *   key    identificador interno (único dentro de la plantilla)
 *   title  título de la columna en el Excel
 *   from   nombres que puede tener esa columna en el CSV (sin importar mayúsculas, espacios ni tildes)
 *   type   text | num | bytes | time (fecha y hora juntas) | date (solo la fecha) | hour (solo la hora) | port | proto | action | list (varios objetos, uno por línea)
 *   width  ancho en caracteres
 *   version (de la plantilla) súbela al cambiar las columnas: descarta los ajustes guardados en el navegador
 *   off    true = disponible, pero desactivada de serie
 */
const PERFILES = {
  'forti-logs': {
    label: 'Logs de Forti', file: 'logs-forti', wrap: false, version: 2, color: '#1f3a4d',
    cols: [
      { key: 'date', title: 'Fecha', type: 'date', width: 12, from: ['date', 'fecha', 'Date/Time', 'datetime', 'Absolute Date/Time', 'Date and Time', 'Fecha/Hora', 'time'] },
      { key: 'time', title: 'Hora', type: 'hour', width: 11, from: ['time', 'hora', 'Date/Time', 'datetime', 'Absolute Date/Time', 'Date and Time', 'Fecha/Hora', 'date'] },
      { key: 'action', title: 'Acción', type: 'action', width: 13, from: ['action', 'Acción', 'Result'] },
      { key: 'dst', title: 'IP destino', type: 'text', width: 17, from: ['dstip', 'Destination IP', 'Destination', 'Destination Address', 'Destino'] },
      { key: 'dport', title: 'Puerto destino', type: 'num', width: 14, from: ['dstport', 'Destination Port'] },
      { key: 'pname', title: 'Nombre de la política', type: 'text', width: 26, from: ['policyname', 'Policy Name', 'Policy', 'Firewall Policy'] },
      { key: 'rpkt', title: 'Paquetes recibidos', type: 'bytes', width: 18, from: ['rcvdpkt', 'Received Packets', 'Packets Received', 'Rcvd Packets'] },
      { key: 'spkt', title: 'Paquetes enviados', type: 'bytes', width: 18, from: ['sentpkt', 'Sent Packets', 'Packets Sent'] },
      { key: 'src', title: 'IP origen', type: 'text', width: 17, from: ['srcip', 'Source IP', 'Source', 'Source Address', 'Origen'] },
      { key: 'sport', title: 'Puerto origen', type: 'num', width: 14, from: ['srcport', 'Source Port'] },
      // Disponibles, pero desactivadas de serie
      { key: 'dev', title: 'Firewall', type: 'text', width: 18, off: true, from: ['devname', 'Device Name', 'Device', 'devid', 'Device ID'] },
      { key: 'sintf', title: 'Interfaz origen', type: 'text', width: 17, off: true, from: ['srcintf', 'Source Interface'] },
      { key: 'user', title: 'Usuario', type: 'text', width: 18, off: true, from: ['user', 'unauthuser', 'User Name', 'Usuario'] },
      { key: 'dintf', title: 'Interfaz destino', type: 'text', width: 17, off: true, from: ['dstintf', 'Destination Interface'] },
      { key: 'host', title: 'Dominio', type: 'text', width: 26, off: true, from: ['hostname', 'Host Name', 'dstname', 'Destination Name'] },
      { key: 'proto', title: 'Protocolo', type: 'proto', width: 11, off: true, from: ['proto', 'Protocol', 'Protocolo'] },
      { key: 'service', title: 'Servicio', type: 'text', width: 14, off: true, from: ['service', 'Servicio'] },
      { key: 'app', title: 'Aplicación', type: 'text', width: 18, off: true, from: ['app', 'Application', 'Application Name', 'Aplicación'] },
      { key: 'pid', title: 'ID política', type: 'num', width: 11, off: true, from: ['policyid', 'Policy ID'] },
      { key: 'sent', title: 'Bytes enviados', type: 'bytes', width: 15, off: true, from: ['sentbyte', 'Sent Bytes', 'Bytes Sent'] },
      { key: 'rcvd', title: 'Bytes recibidos', type: 'bytes', width: 15, off: true, from: ['rcvdbyte', 'Received Bytes', 'Bytes Received'] },
      { key: 'dur', title: 'Duración (s)', type: 'num', width: 12, off: true, from: ['duration', 'Duración'] },
      { key: 'msg', title: 'Mensaje', type: 'text', width: 40, off: true, from: ['msg', 'Message', 'Mensaje'] },
    ],
  },
  'cp-logs': {
    label: 'Logs de Check Point', file: 'logs-checkpoint', wrap: false, version: 2, color: '#5a2346',
    cols: [
      { key: 'date', title: 'Fecha', type: 'date', width: 12, from: ['Date', 'Fecha', 'Time'] },
      { key: 'time', title: 'Hora', type: 'hour', width: 13, from: ['Time', 'Hora', 'Date'] },
      { key: 'action', title: 'Acción', type: 'action', width: 13, from: ['Action', 'Acción'] },
      { key: 'dst', title: 'IP destino', type: 'text', width: 20, from: ['dst', 'Destination IP', 'Destination', 'Destination Address'] },
      // Si no hay columna de puerto, se saca del servicio: «https (TCP/443)» → 443
      { key: 'dport', title: 'Puerto destino', type: 'port', width: 14, from: ['Destination Port', 'd_port', 'dport', 'Service', 'Service ID'] },
      { key: 'rname', title: 'Nombre de la regla', type: 'text', width: 28, from: ['Access Rule Name', 'rule_name', 'Rule Name'] },
      // Visto desde el cliente: lo que entra al firewall es lo que el origen envía
      { key: 'rpkt', title: 'Paquetes recibidos', type: 'bytes', width: 18, from: ['Client Outbound Packets', 'Server Inbound Packets', 'Received Packets', 'Packets Received'] },
      { key: 'spkt', title: 'Paquetes enviados', type: 'bytes', width: 18, from: ['Client Inbound Packets', 'Server Outbound Packets', 'Sent Packets', 'Packets Sent'] },
      { key: 'src', title: 'IP origen', type: 'text', width: 20, from: ['src', 'Source IP', 'Source', 'Source Address'] },
      { key: 'sport', title: 'Puerto origen', type: 'num', width: 14, from: ['Source Port', 's_port', 'sport'] },
      // Disponibles, pero desactivadas de serie
      { key: 'orig', title: 'Firewall', type: 'text', width: 18, off: true, from: ['Origin', 'orig', 'Security Gateway'] },
      { key: 'blade', title: 'Blade', type: 'text', width: 16, off: true, from: ['Blade', 'Product', 'Product Family'] },
      { key: 'user', title: 'Usuario', type: 'text', width: 20, off: true, from: ['Source User Name', 'src_user_name', 'User'] },
      { key: 'proto', title: 'Protocolo', type: 'proto', width: 11, off: true, from: ['IP Protocol', 'proto', 'Protocol'] },
      { key: 'service', title: 'Servicio', type: 'text', width: 20, off: true, from: ['Service', 'Service ID', 'service_id'] },
      { key: 'app', title: 'Aplicación', type: 'text', width: 20, off: true, from: ['Application Name', 'appi_name', 'Application / Site', 'Application'] },
      { key: 'rule', title: 'Nº regla', type: 'num', width: 10, off: true, from: ['Access Rule Number', 'Rule', 'Rule Number', 'Policy Rule Number'] },
      { key: 'intf', title: 'Interfaz', type: 'text', width: 14, off: true, from: ['Interface', 'Interface Name', 'ifname', 'i/f_name'] },
      { key: 'dir', title: 'Dirección', type: 'text', width: 12, off: true, from: ['Interface Direction', 'i/f_dir', 'Direction'] },
      { key: 'desc', title: 'Descripción', type: 'text', width: 44, off: true, from: ['Description', 'Message Information', 'Reason'] },
    ],
  },
  'forti-reglas': {
    label: 'Reglas de Forti', file: 'reglas-forti', wrap: true, commaList: true, color: '#1f3a4d',
    cols: [
      { key: 'num', title: 'Nº', type: 'num', width: 7, from: ['#', 'Seq.#', 'Seq', 'Sequence', 'No.'] },
      { key: 'id', title: 'ID', type: 'num', width: 8, from: ['ID', 'Policy ID', 'policyid'] },
      { key: 'name', title: 'Nombre', type: 'text', width: 26, from: ['Name', 'Policy', 'Policy Name', 'Nombre'] },
      { key: 'status', title: 'Estado', type: 'text', width: 12, from: ['Status', 'Estado', 'Enabled'] },
      { key: 'from', title: 'Interfaz origen', type: 'list', width: 18, from: ['From', 'srcintf', 'Source Interface', 'Incoming Interface', 'Desde'] },
      { key: 'to', title: 'Interfaz destino', type: 'list', width: 18, from: ['To', 'dstintf', 'Destination Interface', 'Outgoing Interface', 'Hasta'] },
      { key: 'src', title: 'Origen', type: 'list', width: 28, from: ['Source', 'srcaddr', 'Source Address', 'Origen'] },
      { key: 'users', title: 'Usuarios / grupos', type: 'list', width: 20, from: ['Users', 'User', 'Groups', 'Users/Groups', 'Source User'] },
      { key: 'dst', title: 'Destino', type: 'list', width: 28, from: ['Destination', 'dstaddr', 'Destination Address', 'Destino'] },
      { key: 'service', title: 'Servicio', type: 'list', width: 20, from: ['Service', 'Services', 'Servicio'] },
      { key: 'sched', title: 'Horario', type: 'text', width: 12, from: ['Schedule', 'Horario'] },
      { key: 'action', title: 'Acción', type: 'action', width: 12, from: ['Action', 'Acción'] },
      { key: 'nat', title: 'NAT', type: 'list', width: 14, from: ['NAT'] },
      { key: 'sec', title: 'Perfiles de seguridad', type: 'list', width: 24, from: ['Security Profiles', 'Profile', 'UTM', 'Perfiles de seguridad'] },
      { key: 'log', title: 'Log', type: 'text', width: 12, from: ['Log', 'Logging', 'logtraffic', 'Registro'] },
      { key: 'com', title: 'Comentarios', type: 'text', width: 36, from: ['Comments', 'Comment', 'Comentarios'] },
      { key: 'hits', title: 'Hits', type: 'bytes', width: 12, off: true, from: ['Hit Count', 'Hits'] },
    ],
  },
  'cp-reglas': {
    label: 'Reglas de Check Point', file: 'reglas-checkpoint', wrap: true, color: '#5a2346',
    cols: [
      { key: 'num', title: 'Nº', type: 'text', width: 8, from: ['No.', 'No', 'Number', 'Rule Number', 'Rule', '#'] },
      { key: 'name', title: 'Nombre', type: 'text', width: 28, from: ['Name', 'Rule Name', 'Nombre'] },
      { key: 'status', title: 'Estado', type: 'text', width: 12, from: ['Status', 'Enabled', 'Estado'] },
      { key: 'src', title: 'Origen', type: 'list', width: 28, from: ['Source', 'Origen'] },
      { key: 'dst', title: 'Destino', type: 'list', width: 28, from: ['Destination', 'Destino'] },
      { key: 'vpn', title: 'VPN', type: 'list', width: 12, from: ['VPN'] },
      { key: 'service', title: 'Servicios y aplicaciones', type: 'list', width: 24, from: ['Services & Applications', 'Service', 'Services', 'Services and Applications', 'Servicio'] },
      { key: 'content', title: 'Contenido', type: 'list', width: 14, off: true, from: ['Content', 'Data'] },
      { key: 'action', title: 'Acción', type: 'action', width: 12, from: ['Action', 'Acción'] },
      { key: 'track', title: 'Track', type: 'list', width: 12, from: ['Track'] },
      { key: 'install', title: 'Instalado en', type: 'list', width: 18, from: ['Install On'] },
      { key: 'when', title: 'Horario', type: 'text', width: 12, from: ['Time', 'Horario'] },
      { key: 'com', title: 'Comentarios', type: 'text', width: 36, from: ['Comments', 'Comment', 'Comentarios'] },
      { key: 'hits', title: 'Hits', type: 'text', width: 12, off: true, from: ['Hits', 'Hit Count'] },
    ],
  },
};
globalThis.PERFILES = PERFILES;
