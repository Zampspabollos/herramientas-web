/*
 * PLANTILLAS DE CONVERSIÓN
 * ------------------------
 * Aquí se decide qué columnas salen en el Excel, en qué orden y con qué título.
 * Todo lo que no esté en la lista se elimina del resultado.
 *
 *   key    identificador interno (único dentro de la plantilla)
 *   title  título de la columna en el Excel
 *   from   nombres que puede tener esa columna en el CSV (sin importar mayúsculas, espacios ni tildes)
 *   type   text | num | bytes | time (fecha y hora juntas) | date (solo la fecha) | hour (solo la hora) | port | proto | action | list (varios objetos: uno por línea, o separados por `join` si la plantilla lo define)
 *   width  ancho en caracteres
 *   version (de la plantilla) súbela al cambiar las columnas: descarta los ajustes guardados en el navegador
 * Las columnas activas salen siempre, aunque el CSV no las traiga (quedan vacías).
 *   off    true = disponible, pero desactivada de serie
 */
const PERFILES = {
  'forti-logs': {
    label: 'Logs de Forti', file: 'logs-forti', wrap: false, version: 3, color: '#1f3a4d',
    cols: [
      { key: 'date', title: 'Date', type: 'date', width: 12, from: ['date', 'fecha', 'Date/Time', 'datetime', 'Absolute Date/Time', 'Date and Time', 'Fecha/Hora', 'time'] },
      { key: 'time', title: 'Time', type: 'hour', width: 11, from: ['time', 'hora', 'Date/Time', 'datetime', 'Absolute Date/Time', 'Date and Time', 'Fecha/Hora', 'date'] },
      { key: 'action', title: 'Action', type: 'action', width: 13, from: ['action', 'Acción', 'Result'] },
      { key: 'dintf', title: 'dstintf', type: 'text', width: 17, from: ['dstintf', 'Destination Interface'] },
      { key: 'src', title: 'src IP', type: 'text', width: 17, from: ['srcip', 'Source IP', 'Source', 'Source Address', 'Origen'] },
      { key: 'dst', title: 'DstIP', type: 'text', width: 17, from: ['dstip', 'Destination IP', 'Destination', 'Destination Address', 'Destino'] },
      { key: 'dport', title: 'dstport', type: 'num', width: 10, from: ['dstport', 'Destination Port'] },
      { key: 'app', title: 'App', type: 'text', width: 20, from: ['app', 'Application', 'Application Name', 'Aplicación'] },
      { key: 'pid', title: 'PolicyID', type: 'num', width: 10, from: ['policyid', 'Policy ID'] },
      { key: 'pname', title: 'Policy Name', type: 'text', width: 26, from: ['policyname', 'Policy Name', 'Policy', 'Firewall Policy'] },
      { key: 'proto', title: 'proto', type: 'num', width: 8, from: ['proto', 'Protocol', 'Protocolo'] },
      { key: 'rcvd', title: 'rcvdbyte', type: 'num', width: 12, from: ['rcvdbyte', 'Received Bytes', 'Bytes Received'] },
      { key: 'rpkt', title: 'rcvdpkt', type: 'num', width: 10, from: ['rcvdpkt', 'Received Packets', 'Packets Received', 'Rcvd Packets'] },
      { key: 'sent', title: 'sentbyte', type: 'num', width: 12, from: ['sentbyte', 'Sent Bytes', 'Bytes Sent'] },
      { key: 'service', title: 'Service', type: 'text', width: 20, from: ['service', 'Servicio'] },
      { key: 'sid', title: 'sessionid', type: 'num', width: 14, from: ['sessionid', 'Session ID'] },
      { key: 'sintf', title: 'srcintf', type: 'text', width: 17, from: ['srcintf', 'Source Interface'] },
      { key: 'sport', title: 'srcport', type: 'num', width: 10, from: ['srcport', 'Source Port'] },
      // Disponibles, pero desactivadas de serie
      { key: 'spkt', title: 'sentpkt', type: 'num', width: 10, off: true, from: ['sentpkt', 'Sent Packets', 'Packets Sent'] },
      { key: 'dev', title: 'devname', type: 'text', width: 18, off: true, from: ['devname', 'Device Name', 'Device', 'devid', 'Device ID'] },
      { key: 'user', title: 'user', type: 'text', width: 18, off: true, from: ['user', 'unauthuser', 'User Name', 'Usuario'] },
      { key: 'host', title: 'hostname', type: 'text', width: 26, off: true, from: ['hostname', 'Host Name', 'dstname', 'Destination Name'] },
      { key: 'dur', title: 'duration', type: 'num', width: 12, off: true, from: ['duration', 'Duración'] },
      { key: 'msg', title: 'msg', type: 'text', width: 40, off: true, from: ['msg', 'Message', 'Mensaje'] },
    ],
  },
  'cp-logs': {
    label: 'Logs de Check Point', file: 'logs-checkpoint', wrap: false, version: 3, color: '#5a2346',
    cols: [
      { key: 'time', title: 'Time', type: 'time', width: 26, from: ['Time', 'Date', 'Fecha', 'Hora'] },
      { key: 'id', title: 'ID', type: 'text', width: 24, from: ['ID'] },
      { key: 'src', title: 'Source', type: 'text', width: 22, from: ['Source', 'src', 'Source IP', 'Source Address'] },
      { key: 'szone', title: 'Source Zone', type: 'text', width: 14, from: ['Source Zone', 'inzone'] },
      { key: 'dst', title: 'Destination', type: 'text', width: 22, from: ['Destination', 'dst', 'Destination IP', 'Destination Address'] },
      { key: 'dzone', title: 'Destination Zone', type: 'text', width: 14, from: ['Destination Zone', 'outzone'] },
      { key: 'dport', title: 'Destination Port', type: 'port', width: 14, from: ['Destination Port', 'd_port', 'dport', 'Service', 'Service ID'] },
      { key: 'service', title: 'Service ID', type: 'text', width: 18, from: ['Service ID', 'service_id', 'Service'] },
      { key: 'action', title: 'Action', type: 'action', width: 12, from: ['Action', 'Acción'] },
      { key: 'sport', title: 'Source Port', type: 'num', width: 12, from: ['Source Port', 's_port', 'sport'] },
      { key: 'blade', title: 'Blade', type: 'text', width: 14, from: ['Blade', 'Product'] },
      { key: 'seq', title: 'Sequence Number', type: 'num', width: 12, from: ['Sequence Number', 'sequencenum'] },
      { key: 'rname', title: 'Access Rule Name', type: 'text', width: 28, from: ['Access Rule Name', 'rule_name', 'Rule Name'] },
      { key: 'rule', title: 'Rule', type: 'num', width: 10, from: ['Rule', 'Access Rule Number', 'Rule Number', 'Policy Rule Number'] },
      { key: 'policy', title: 'Policy Name', type: 'text', width: 24, from: ['Policy Name', 'policy_name'] },
      { key: 'proto', title: 'Protocol', type: 'proto', width: 14, from: ['Protocol', 'IP Protocol', 'proto'] },
      { key: 'itype', title: 'icmp_type', type: 'num', width: 10, from: ['icmp_type', 'ICMP Type'] },
      { key: 'natuid', title: 'nat_rule_uid', type: 'text', width: 24, from: ['nat_rule_uid'] },
      { key: 'icmp', title: 'icmp', type: 'text', width: 14, from: ['icmp'] },
      { key: 'natnum', title: 'NAT Rule Number', type: 'num', width: 12, from: ['NAT Rule Number', 'nat_rulenum'] },
      { key: 'icode', title: 'icmp_code', type: 'num', width: 10, from: ['icmp_code', 'ICMP Code'] },
      { key: 'flags', title: 'tcp_flags', type: 'text', width: 14, from: ['tcp_flags', 'TCP Flags'] },
      { key: 'oos', title: 'tcp_packet_out_of_state', type: 'text', width: 24, from: ['tcp_packet_out_of_state', 'TCP packet out of state'] },
      { key: 'itime', title: 'Index Time', type: 'time', width: 26, from: ['Index Time', 'index_time'] },
      // Disponibles, pero desactivadas de serie
      { key: 'rpkt', title: 'Paquetes recibidos', type: 'bytes', width: 18, off: true, from: ['Client Outbound Packets', 'Server Inbound Packets', 'Received Packets', 'Packets Received'] },
      { key: 'spkt', title: 'Paquetes enviados', type: 'bytes', width: 18, off: true, from: ['Client Inbound Packets', 'Server Outbound Packets', 'Sent Packets', 'Packets Sent'] },
      { key: 'orig', title: 'Origin', type: 'text', width: 18, off: true, from: ['Origin', 'orig', 'Security Gateway'] },
      { key: 'user', title: 'Source User Name', type: 'text', width: 20, off: true, from: ['Source User Name', 'src_user_name', 'User'] },
      { key: 'app', title: 'Application Name', type: 'text', width: 20, off: true, from: ['Application Name', 'appi_name', 'Application / Site', 'Application'] },
      { key: 'intf', title: 'Interface', type: 'text', width: 14, off: true, from: ['Interface', 'Interface Name', 'ifname', 'i/f_name'] },
      { key: 'dir', title: 'Interface Direction', type: 'text', width: 12, off: true, from: ['Interface Direction', 'i/f_dir', 'Direction'] },
      { key: 'desc', title: 'Description', type: 'text', width: 44, off: true, from: ['Description', 'Message Information', 'Reason'] },
    ],
  },
  'forti-reglas': {
    label: 'Reglas de Forti', file: 'reglas-forti', wrap: true, commaList: true, version: 2, color: '#1f3a4d',
    cols: [
      { key: 'name', title: 'Policy', type: 'text', width: 28, from: ['Policy', 'Name', 'Policy Name', 'Nombre'] },
      { key: 'from', title: 'From', type: 'list', width: 16, from: ['From', 'srcintf', 'Source Interface', 'Incoming Interface', 'Desde'] },
      { key: 'to', title: 'To', type: 'list', width: 16, from: ['To', 'dstintf', 'Destination Interface', 'Outgoing Interface', 'Hasta'] },
      { key: 'src', title: 'Source', type: 'list', width: 28, from: ['Source', 'srcaddr', 'Source Address', 'Origen'] },
      { key: 'dst', title: 'Destination', type: 'list', width: 28, from: ['Destination', 'dstaddr', 'Destination Address', 'Destino'] },
      { key: 'sched', title: 'Schedule', type: 'text', width: 12, from: ['Schedule', 'Horario'] },
      { key: 'service', title: 'Service', type: 'list', width: 20, from: ['Service', 'Services', 'Servicio'] },
      { key: 'action', title: 'Action', type: 'action', width: 12, from: ['Action', 'Acción'] },
      { key: 'sec', title: 'Security Profiles', type: 'list', width: 24, from: ['Security Profiles', 'Profile', 'UTM', 'Perfiles de seguridad'] },
      { key: 'bytes', title: 'Bytes', type: 'text', width: 12, from: ['Bytes'] },
      // Disponibles, pero desactivadas de serie
      { key: 'num', title: '#', type: 'num', width: 7, off: true, from: ['#', 'Seq.#', 'Seq', 'Sequence', 'No.'] },
      { key: 'id', title: 'ID', type: 'num', width: 8, off: true, from: ['ID', 'Policy ID', 'policyid'] },
      { key: 'status', title: 'Status', type: 'text', width: 12, off: true, from: ['Status', 'Estado', 'Enabled'] },
      { key: 'users', title: 'Users', type: 'list', width: 20, off: true, from: ['Users', 'User', 'Groups', 'Users/Groups', 'Source User'] },
      { key: 'pool', title: 'IP Pool', type: 'list', width: 18, off: true, from: ['IP Pool', 'Pool Name'] },
      { key: 'nat', title: 'NAT', type: 'list', width: 14, off: true, from: ['NAT'] },
      { key: 'type', title: 'Type', type: 'text', width: 12, off: true, from: ['Type'] },
      { key: 'log', title: 'Log', type: 'text', width: 12, off: true, from: ['Log', 'Logging', 'logtraffic', 'Registro'] },
      { key: 'com', title: 'Comments', type: 'text', width: 36, off: true, from: ['Comments', 'Comment', 'Comentarios'] },
      { key: 'hits', title: 'Hit Count', type: 'bytes', width: 12, off: true, from: ['Hit Count', 'Hits'] },
    ],
  },
  'cp-reglas': {
    label: 'Reglas de Check Point', file: 'reglas-checkpoint', wrap: true, join: ';', version: 2, color: '#5a2346',
    cols: [
      { key: 'num', title: 'No.', type: 'num', width: 8, from: ['No.', 'No', 'Number', 'Rule Number', 'Rule', '#'] },
      { key: 'type', title: 'Type', type: 'text', width: 10, from: ['Type'] },
      { key: 'name', title: 'Name', type: 'text', width: 28, from: ['Name', 'Rule Name', 'Nombre'] },
      { key: 'src', title: 'Source', type: 'list', width: 30, from: ['Source', 'Origen'] },
      { key: 'dst', title: 'Destination', type: 'list', width: 30, from: ['Destination', 'Destino'] },
      { key: 'vpn', title: 'VPN', type: 'list', width: 12, from: ['VPN'] },
      { key: 'service', title: 'Services & Applications', type: 'list', width: 24, from: ['Services & Applications', 'Service', 'Services', 'Services and Applications', 'Servicio'] },
      { key: 'action', title: 'Action', type: 'action', width: 12, from: ['Action', 'Acción'] },
      { key: 'track', title: 'Track', type: 'list', width: 12, from: ['Track'] },
      { key: 'install', title: 'Install On', type: 'list', width: 18, from: ['Install On'] },
      { key: 'uid', title: 'Uid', type: 'text', width: 24, from: ['Uid', 'UUID', 'Rule UID'] },
      // Disponibles, pero desactivadas de serie
      { key: 'status', title: 'Status', type: 'text', width: 12, off: true, from: ['Status', 'Enabled', 'Estado'] },
      { key: 'content', title: 'Content', type: 'list', width: 14, off: true, from: ['Content', 'Data'] },
      { key: 'when', title: 'Time', type: 'text', width: 12, off: true, from: ['Time', 'Horario'] },
      { key: 'com', title: 'Comments', type: 'text', width: 36, off: true, from: ['Comments', 'Comment', 'Comentarios'] },
      { key: 'hits', title: 'Hits', type: 'text', width: 12, off: true, from: ['Hits', 'Hit Count'] },
    ],
  },
};
globalThis.PERFILES = PERFILES;
