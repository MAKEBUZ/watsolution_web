# Laboratorio integral de ciberseguridad en una EC2

Fecha de implementación: **10 de noviembre de 2026**. Este documento consolida la configuración aplicada, sus comprobaciones y los pendientes. Se contrastó con los archivos y resultados guardados en el servidor; su elaboración no volvió a ejecutar las prácticas ni modificó la infraestructura.

## 1. Resultado y alcance

El laboratorio se instaló en la EC2 existente **`3.142.23.99`**, en **`/opt/cybersecurity-lab`**, con acceso administrativo mediante `admin_watsolution`.

Se implementaron servicios aislados, ejercicios reproducibles, controles del host, pruebas automatizadas y evidencias. WatSolution permaneció operativo: sus contenedores de cliente, API, Caddy y PostgreSQL no se recrearon. No se crearon recursos AWS adicionales ni se modificaron Security Groups.

| Comprobación registrada | Resultado |
|---|---|
| Pruebas unitarias de criptografía, IAM y NAC | 13 aprobadas |
| Comprobaciones de infraestructura, red, TLS y disponibilidad | 21 de 21 aprobadas |
| Grupos de la suite funcional | 12 grupos con código de salida 0 |
| RADIUS | 4 casos positivos y negativos aprobados |
| Nginx y herramientas: escaneo final HIGH/CRITICAL | Sin hallazgos de esas severidades |
| Pipeline completo | `tests_exit=0`, `scan_exit=1` |
| Juice Shop al finalizar | Detenido; sin puertos publicados |
| Acceso administrativo posterior a los cambios | Nueva conexión SSH y HTTPS local comprobados |

**El bastionado completo del host sigue pendiente.** El pipeline bloquea la imagen vulnerable de enseñanza y los hallazgos del inventario Ubuntu. El kernel nuevo está instalado, pero no se reinició la instancia. Además, el escaneo incluye hallazgos en paquetes del kernel nuevo: no debe suponerse que reiniciar resolverá todo.

Las cifras describen la ejecución registrada, no una garantía permanente de seguridad. Las bases de vulnerabilidades y el estado del servidor pueden cambiar.

## 2. Entorno y arquitectura

| Elemento | Configuración observada |
|---|---|
| Sistema operativo | Ubuntu 24.04.5 LTS, x86_64 |
| CPU y memoria | 2 CPU; 3832 MiB de RAM |
| Disco raíz | Aproximadamente 77 GiB; 54 GiB libres al cierre |
| Aplicación productiva | `/opt/watsolution` |
| Proyecto Docker del laboratorio | `cybersecurity-lab` |
| Acceso web del laboratorio | `127.0.0.1:18443`, exclusivamente local |
| Puertos TCP públicos al cierre | Los preexistentes: 22, 80 y 443 |
| Kernel activo en la evidencia | `7.0.0-1012-aws` |
| Kernel preparado en disco | `7.0.0-1017-aws` |

```mermaid
flowchart TD
    Admin[Administrador] --> SSH[SSH a la EC2]
    SSH --> Local[Socket 127.0.0.1:18443]
    subgraph EC2[Una sola EC2]
        Local --> Proxy[systemd-socket-proxyd]
        Proxy --> Web[Nginx TLS 10.203.1.2:8443]
        subgraph DMZ[Red interna csl_dmz]
            Web
        end
        subgraph Offensive[Red interna csl_offense]
            Tools[Herramientas efímeras] --> Baseline[Nginx HTTP de referencia]
            Tools --> Juice[Juice Shop opcional]
        end
        Zones[Zonas users / internal / admin / security]
        WG[Dos namespaces WireGuard efímeros]
        Radius[FreeRADIUS en namespace con loopback]
        Controls[Fail2ban / auditd / métricas / Trivy]
        Production[WatSolution productivo conservado]
    end
```

### Redes y comunicación permitida

| Red Docker | Subred | Uso |
|---|---|---|
| `csl_dmz` | `10.203.1.0/24` | Nginx protegido |
| `csl_offense` | `10.203.2.0/24` | Referencia HTTP, herramientas y objetivo vulnerable |
| `csl_users` | `10.203.3.0/24` | Zona de usuarios para ejercicios |
| `csl_internal` | `10.203.4.0/24` | Zona interna para ejercicios |
| `csl_admin` | `10.203.5.0/24` | Zona administrativa para ejercicios |
| `csl_security` | `10.203.6.0/24` | Zona de seguridad para ejercicios |

Las seis redes tienen `internal: true`. Las últimas cuatro son zonas disponibles sin servicios permanentes. Se verificó comunicación dentro de una zona y bloqueo entre zonas. La red ofensiva no tiene ruta predeterminada hacia Internet.

El firewall añade reglas `INPUT` que rechazan conexiones nuevas procedentes de las interfaces `csl-*` hacia el host. No sustituye las reglas existentes de UFW o Docker. El acceso HTTPS pasa por un socket de systemd en loopback hacia la IP privada del contenedor; no depende de publicar un puerto Docker en Internet.

Esta segmentación es virtual: no constituye una VLAN física ni una red inalámbrica. Todos los contenedores comparten el kernel del host.

### Límites de recursos

| Componente | RAM máxima | CPU máxima | Otros límites |
|---|---:|---:|---|
| Nginx protegido | 96 MiB | 0,25 CPU | 64 procesos; raíz de solo lectura |
| Nginx de referencia | 96 MiB | 0,25 CPU | 64 procesos; raíz de solo lectura |
| Juice Shop | 512 MiB | 0,5 CPU | 96 procesos; inicio opcional |
| Cliente de pruebas de red y auditoría | 192 MiB | 0,3 CPU | 48 procesos; contenedor efímero |
| Escaneo Trivy mediante systemd | 1 GiB | 0,5 CPU | Ejecución secuencial y tiempo máximo |

Los contenedores eliminan todas las capacidades Linux y utilizan `no-new-privileges`. Nginx ejecuta como `101:101`; Juice Shop como `65532:65532`. Juice Shop necesita escritura para sus datos sintéticos. Los logs Docker se limitan a tres archivos de 5 MiB por contenedor.

## 3. Acceso y comprobación inicial

### Desde tu equipo

```bash
ssh admin_watsolution@3.142.23.99
```

La contraseña se introduce interactivamente; no se incluye en este documento ni en los scripts.

Para acceder al servidor web, abre otra terminal local y deja el túnel activo:

```bash
ssh -N -L 18443:127.0.0.1:18443 admin_watsolution@3.142.23.99
```

La dirección es **`https://localhost:18443`**. El certificado es autofirmado, de laboratorio y con vigencia inicial de 90 días. El navegador no lo reconocerá como un certificado público.

Para comprobarlo con validación explícita, descarga solamente el certificado público y consulta el túnel:

```bash
scp admin_watsolution@3.142.23.99:/opt/cybersecurity-lab/docs/lab-ca.crt ./lab-ca.crt
curl --cacert ./lab-ca.crt -i https://localhost:18443/
```

Resultado esperado: HTTP 200, marcador sintético y cabeceras defensivas. No es necesario copiar la clave privada ni usar `curl -k`.

### En el servidor

Los comandos de las siguientes secciones, salvo indicación contraria, se ejecutan en una sesión administrativa del servidor:

```bash
sudo -i
cd /opt/cybersecurity-lab
```

Primero consulta el estado y las evidencias existentes, sin repetir las pruebas:

```bash
scripts/labctl status
cat evidence/test-summary.log
cat evidence/scan-summary.log
cat evidence/pipeline.json
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
ss -lntup
```

Se espera encontrar `web` y `baseline` saludables. Juice Shop queda detenido después de la auditoría. En los listeners del host debe aparecer `127.0.0.1:18443`, sin publicaciones nuevas de laboratorio en `0.0.0.0` o `[::]`.

## 4. Estructura instalada

```text
/opt/cybersecurity-lab/
├── compose.yml                  Servicios, redes, límites y healthchecks
├── README.md                    Guía operativa del servidor
├── docker/                      Dockerfiles y registros de imágenes
├── crypto/                      Demostración OpenSSL
├── iam/                         Modelo de identidad y prueba RADIUS
├── nac/                         Motor de decisiones de acceso
├── network/                     WireGuard y comprobaciones DNS/TLS
├── web-hardening/               Nginx protegido y contenido sintético
├── defense/                     Nginx HTTP de referencia
├── pentesting/                  Auditoría aislada de Juice Shop
├── devsecops/                   Trivy, cobertura de escaneo y pipeline
├── monitoring/                  Métricas y plantillas de servicios
├── scripts/                     Inicio, parada, pruebas y recuperación
├── tests/                       Pruebas unitarias y de infraestructura
├── docs/                        Arquitectura, informes y certificado público
├── evidence/                    JSON, JUnit, logs, PCAP y hashes
└── secrets/                     Material TLS privado; excluido de Git
```

Las imágenes descargadas están fijadas por digest en `docker/images.lock`. Las construcciones locales `cybersecurity-lab-nginx:1` y `cybersecurity-lab-tools:1` tienen sus identificadores registrados en `docker/local-images.lock.json`.

## 5. Integraciones y cómo comprobar cada una

### 5.1. Host, SSH, firewall y mantenimiento

Se conservaron UFW y las políticas SSH existentes. La auditoría inicial encontró `PermitRootLogin no` y `MaxAuthTries 3`. La configuración efectiva puede variar por usuario mediante bloques `Match`; un `sshd -T` general no sustituye la comprobación de una conexión real. Se validaron conexiones SSH nuevas antes y después del trabajo.

Se instalaron Fail2ban y auditd. Se añadieron reglas de auditoría para modificaciones del laboratorio, reglas de firewall para sus bridges y servicios propios de monitoreo. Se preparó el kernel `7.0.0-1017-aws` y se actualizaron `libsqlite3-0` y herramientas del kernel, sin reiniciar producción.

```bash
ufw status verbose
sshd -t
sshd -T | grep -E '^(permitrootlogin|maxauthtries|pubkeyauthentication|passwordauthentication)'
systemctl is-active ssh docker fail2ban auditd
fail2ban-client status sshd
auditctl -l
iptables -S INPUT | grep 'csl-'
uname -r
cat evidence/installed-kernels.txt
cat evidence/dpkg-audit.txt
```

`sshd -t` debe terminar sin errores. Las reglas audit deben contener la clave `cybersecurity_lab`. `dpkg-audit.txt` quedó vacío tras instalar los parches. El kernel que muestra `uname -r` seguirá siendo el anterior mientras no se reinicie.

Para repetir la prueba de controles del host:

```bash
python3 scripts/host-checks.py
cat evidence/host-controls.json
```

Esta prueba añade y retira temporalmente una prohibición de Fail2ban para una IP reservada de documentación, crea y elimina un archivo sintético para comprobar auditd, revisa los servicios y comprueba que RADIUS no escuche en el host. No genera ataques de autenticación contra SSH.

### 5.2. Criptografía

Se implementaron AES-256-GCM con autenticación, Ed25519, SHA-256, firma RSA-3072 y encapsulado de una clave mediante RSA-OAEP con SHA-256. Los datos son sintéticos. Las claves de ejercicios viven en memoria o directorios temporales de `/run` y se eliminan al finalizar.

```bash
python3 -m pytest -v tests/test_crypto.py
bash crypto/openssl-demo.sh
cat evidence/openssl.log
```

Las pruebas comprueban descifrado correcto, rechazo de clave equivocada, detección de contenido alterado, firma legítima, rechazo de firma sobre contenido modificado y cambio del hash. OpenSSL también comprueba que la clave encapsulada y recuperada coincidan.

### 5.3. Segmentación, TCP, DNS y HTTP frente a HTTPS

```bash
docker network inspect csl_dmz csl_offense csl_users csl_internal csl_admin csl_security
python3 tests/infrastructure.py
python3 network/dns-tls.py
cat evidence/infrastructure.json
```

`tests/infrastructure.py` también genera la carga HTTP acotada descrita más adelante. No ejecutarlo en paralelo con escaneos. Comprueba identidad de imagen, límites, aislamiento, disponibilidad, cabeceras y TLS. `network/dns-tls.py` captura DNS interno y verifica el rechazo del certificado sin una CA confiable.

Para examinar las capturas ya generadas:

```bash
tcpdump -nn -r evidence/csl-offense.pcap
tcpdump -A -r evidence/csl-offense.pcap
tcpdump -A -r evidence/csl-dmz.pcap
tcpdump -nn -vv -T domain -r evidence/dns.pcap
```

En HTTP es visible `LAB_SYNTHETIC_HTTP_MARKER`; en TLS no aparece como texto claro. La captura TCP contiene el handshake. DNS muestra consultas y respuestas de nombres internos. Las capturas se realizan únicamente en interfaces del laboratorio o en el loopback de un namespace, no en la interfaz pública de AWS.

### 5.4. WireGuard

La práctica crea dos namespaces, `csl-wga` y `csl-wgb`, unidos por interfaces virtuales. El transporte usa `10.204.0.0/30` y el túnel `10.205.0.0/30`. Las claves se generan para cada ejecución. No existe un puerto VPN publicado en Internet.

```bash
bash network/wireguard.sh
cat evidence/wireguard.log
ip netns list
```

Se espera un handshake distinto de cero, ping correcto por el túnel y rechazo del ping en claro al transporte. El fallo de ese último ping es el resultado negativo esperado. Al terminar se eliminan los namespaces y las claves efímeras.

### 5.5. IAM, roles y atributos

`iam/access.py` implementa un modelo local con hashes scrypt, sesiones aleatorias en memoria y roles `reader`, `operator` y `admin`. La acción administrativa requiere además el atributo `managed`. Identidades, sesiones y acciones desconocidas se deniegan.

```bash
python3 -m pytest -v tests/test_iam.py
```

Se verifica autenticación válida, rechazo de contraseña o identidad inválida, permisos por rol, restricción por atributo y denegación por defecto. Es un modelo didáctico local; no configura AWS IAM ni publica un servicio de identidades.

### 5.6. FreeRADIUS y AAA

FreeRADIUS se ejecuta durante la prueba en un namespace con solo loopback. Sus usuarios y secretos se generan aleatoriamente. Se comprueba `Message-Authenticator`. El servicio general de FreeRADIUS queda deshabilitado.

```bash
python3 iam/radius-test.py
cat evidence/radius.json
systemctl is-active freeradius
ss -lunp
```

Los cuatro casos esperados son: usuario válido con `Access-Accept`; contraseña incorrecta, usuario inexistente y usuario expresamente denegado con `Access-Reject`. `systemctl is-active freeradius` debe indicar `inactive`; su código de salida no cero es esperado en este caso. No deben aparecer listeners RADIUS en el host.

Se utiliza PAP exclusivamente dentro del namespace. Esto no equivale a desplegar EAP-TLS ni autenticación de un switch físico.

### 5.7. Motor NAC

`nac/engine.py` implementa zonas, reglas TCP/UDP, jerarquía, herencia, prioridades y registro de decisiones. La mayor prioridad numérica prevalece; en empate prevalece la denegación. Sin regla aplicable, el acceso se deniega. También modela entrada y salida de una zona.

```bash
python3 -m pytest -v tests/test_nac.py
```

Las nueve pruebas cubren permiso, denegación por defecto, herencia, aislamiento, empate, prioridad, membresía, entradas inválidas y diferenciación de protocolos. El motor modela decisiones: no programa switches, no sustituye 802.1X y no es el responsable de las reglas reales de aislamiento Docker.

### 5.8. Nginx protegido

La configuración incluye TLS 1.2/1.3, ocultamiento de versión, restricciones de métodos, límites de cuerpo y tiempos, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, CSP y `Referrer-Policy`. No se habilitó HSTS con el certificado autofirmado.

```bash
docker compose config -q
docker compose exec -T web nginx -t
curl --cacert docs/lab-ca.crt -i https://localhost:18443/
curl --cacert docs/lab-ca.crt -X POST -i https://localhost:18443/
openssl s_client -connect 127.0.0.1:18443 -servername localhost \
  -CAfile docs/lab-ca.crt -verify_return_error -verify_hostname localhost </dev/null
```

GET debe devolver 200 y POST 403. OpenSSL debe verificar la cadena local y el nombre. El healthcheck interno usa `wget --no-check-certificate` solamente para disponibilidad; la validación de confianza y nombre se realiza por separado en las pruebas TLS anteriores.

El primer escaneo detectó `CVE-2026-87636` y `CVE-2026-9947` en `libxslt 1.1.43-r3`. Se construyó `docker/Nginx.Dockerfile` sobre el digest original, instalando `libxslt 1.1.43-r4`. El escaneo final de la imagen utilizada por ambos Nginx no detectó HIGH/CRITICAL.

Evidencias: `evidence/trivy-nginx-before.json`, `evidence/trivy-nginx.json`, `evidence/nginx.log` y `evidence/infrastructure.json`.

### 5.9. Disponibilidad y limitación de peticiones

La configuración protegida utiliza **5 solicitudes por segundo**, ráfaga de **10** y rechazo **HTTP 429**. Se compara contra Nginx sin ese límite.

La prueba utiliza 40 solicitudes por servidor, concurrencia máxima 4, timeout individual de 3 segundos y límite de 50 segundos para el cliente. Los contenedores tienen límites de recursos y se comprueba la reserva del host antes de iniciar. Todo el tráfico se dirige a redes privadas del laboratorio.

```bash
python3 tests/infrastructure.py
cat evidence/load-baseline.json
cat evidence/load-web.json
```

Resultados de la ejecución registrada:

| Servidor | HTTP 200 | HTTP 429 | Latencia media | CPU de un núcleo | RAM final | Petición legítima posterior |
|---|---:|---:|---:|---:|---:|---:|
| Referencia | 40 | 0 | 19,67 ms | 0,16 % | 2,14 MiB | 200 |
| Protegido | 13 | 27 | 58,14 ms | 5,03 % | 2,74 MiB | 200 |

Una respuesta 429 demuestra la aplicación del control, no un colapso. La latencia media incluye rechazos. Las cifras pueden variar al repetir la práctica y no constituyen un benchmark de capacidad de la EC2.

### 5.10. Pentesting aislado

`pentesting/audit.py` inicia Juice Shop, espera su disponibilidad, ejecuta Nmap TCP connect contra cuatro puertos de su IP privada y realiza pruebas HTTP. Usa detección ligera y un límite de 45 segundos para el objetivo Nmap. Detiene Juice Shop al terminar, incluso ante un error.

```bash
python3 pentesting/audit.py
cat evidence/nmap.txt
cat evidence/juice-audit.json
docker compose --profile offensive ps -a
```

Se registraron estos resultados:

| Caso | Resultado |
|---|---|
| Login inválido | HTTP 401 |
| Login mediante inyección SQL de laboratorio | HTTP 200 |
| Acceso anónimo a usuarios | HTTP 401 |
| Acceso con la identidad obtenida por inyección | HTTP 200 |
| CSP en el objetivo vulnerable | Ausente |
| Puertos publicados de Juice Shop | Ninguno |

No se guardaron tokens ni cuerpos con datos de usuarios. El acceso posterior al recurso restringido deriva del bypass de autenticación; no se afirma haber demostrado una vulnerabilidad independiente de IDOR.

Para una práctica manual se puede iniciar `scripts/labctl offensive-up`, consultar la IP con `docker inspect cybersecurity-lab-juice-1` y utilizar un túnel SSH hacia esa IP privada y puerto 3000. Al terminar, ejecutar `scripts/labctl offensive-down`. No se publica el objetivo en la IP pública.

Las mitigaciones documentadas incluyen consultas parametrizadas, autorización por recurso, privilegios mínimos de base de datos y protección de sesiones. Nginx no corrige por sí solo la inyección SQL de la aplicación.

### 5.11. DevSecOps y Trivy

Se instaló Trivy desde una release oficial y se comprobó su checksum SHA-256. No se verificó una firma independiente. El pipeline integra validación Compose/Nginx, pytest, Bandit, pruebas de comunicación, escaneo de Dockerfiles, búsqueda de secretos, imágenes y paquetes Ubuntu.

El inventario del host copia metadatos de paquetes y sistema operativo, no archivos de aplicaciones ni secretos. `devsecops/verify-coverage.py` verifica que los escaneos reconozcan las distribuciones esperadas; un análisis sin cobertura válida no se considera limpio.

Para ejecutar el escaneo con límites de recursos desde el servidor:

```bash
systemd-run --unit=csl-scan-manual --wait --pipe --collect \
  -p MemoryMax=1G -p CPUQuota=50% -p RuntimeMaxSec=1h \
  /opt/cybersecurity-lab/devsecops/scan.sh
```

Para ejecutar toda la suite y el escaneo, secuencialmente:

```bash
systemd-run --unit=csl-pipeline-manual --wait --pipe --collect \
  -p MemoryMax=1G -p CPUQuota=75% -p RuntimeMaxSec=30min \
  /opt/cybersecurity-lab/devsecops/pipeline.sh
```

Estos comandos generan nuevos resultados y pueden terminar con código no cero por la política de seguridad. Si ya existe una unidad con el mismo nombre en ejecución, esperar a que termine; no iniciar otra ejecución paralela.

```bash
cat evidence/scan-summary.log
cat evidence/pipeline.json
python3 devsecops/verify-coverage.py
```

| Grupo del último escaneo | Código | Interpretación |
|---|---:|---|
| Configuración | 0 | Sin hallazgos bloqueantes en el alcance analizado |
| Código y secretos | 0 | Sin hallazgos bloqueantes en el alcance analizado |
| Nginx corregido | 0 | Sin HIGH/CRITICAL detectadas |
| Herramientas | 0 | Sin HIGH/CRITICAL detectadas |
| Juice Shop | 1 | 24 HIGH y 7 CRITICAL; bloqueo didáctico esperado |
| Paquetes Ubuntu | 1 | Hallazgos del host pendientes de revisión y remediación |

El último inventario registró **6744 asociaciones HIGH y 370 CRITICAL**, correspondientes a **705 identificadores distintos**. Un mismo identificador puede repetirse entre headers, módulos y herramientas de varios kernels. No son 7114 vulnerabilidades independientes ni una demostración de explotación.

**También hay registros asociados a paquetes `7.0.0-1017` y a `linux-tools-common`.** La revisión debe distinguir versiones, avisos Ubuntu, paquetes activos y componentes aplicables; no limitarse a borrar kernels anteriores ni asumir que reiniciar elimina los hallazgos.

La política bloquea HIGH/CRITICAL y errores de análisis. No hay exclusiones generales aprobadas. Una excepción requiere justificación, evidencia, responsable y vencimiento. La plantilla `devsecops/github-actions.example.yml` está inactiva: no se creó una integración ni se instaló un runner.

### 5.12. Monitoreo, logs y auditoría

Se implementó un recolector liviano de CPU, memoria, disco, procesos, conexiones, contenedores y logs. Las métricas de contenedores se leen de cgroups. Un timer lo ejecuta cada cinco minutos.

```bash
scripts/labctl monitor
systemctl status cybersecurity-lab-monitor.timer --no-pager
systemctl list-timers --all 'cybersecurity-lab-*'
journalctl -u cybersecurity-lab-monitor.service --since '-1 hour' --no-pager
docker compose logs --tail 50 web
cat evidence/host-controls.json
```

Los registros incluyen respuestas HTTP, eventos 429, errores y eventos SSH. Las métricas `monitor-*.txt` se retienen 14 días. Los logs propios tienen rotación semanal o al alcanzar 5 MiB, con cuatro copias. Los logs Docker tienen un límite de 15 MiB por contenedor. Los resultados de pruebas y escaneos se sobrescriben al repetirlos.

## 6. Suite completa y operaciones cotidianas

| Acción | Comando en `/opt/cybersecurity-lab` | Efecto |
|---|---|---|
| Consultar estado | `scripts/labctl status` | Solo lectura |
| Iniciar laboratorio | `scripts/labctl up` | Inicia Nginx, redes necesarias, reglas propias y socket local |
| Detener servicios del laboratorio | `scripts/labctl down` | Detiene socket/proxy y retira servicios Compose; no elimina toda la configuración del host |
| Iniciar objetivo vulnerable | `scripts/labctl offensive-up` | Inicia Juice Shop privado |
| Detener objetivo vulnerable | `scripts/labctl offensive-down` | Detiene Juice Shop |
| Ejecutar suite funcional | `scripts/labctl test` | Pruebas, carga acotada, namespaces y auditoría temporal |
| Tomar métricas | `scripts/labctl monitor` | Genera un nuevo snapshot |

Para repetir las pruebas funcionales:

```bash
scripts/labctl up
scripts/labctl test
cat evidence/test-summary.log
```

Se espera código 0 en `compose`, `nginx`, `unit`, `static`, `openssl`, `web-network`, `wireguard`, `radius`, `pentest`, `dns-tls`, `host-controls` y `monitoring`.

Los runners de pruebas y escaneo usan `flock` para impedir ejecuciones simultáneas; el código 75 indica otra operación en curso. Las invocaciones individuales de cada módulo no pasan por ese bloqueo global: ejecutarlas una a una. No dirigir ninguna prueba de carga o escaneo a `3.142.23.99` ni a servicios productivos.

## 7. Cambios persistentes y recuperación

Además de `/opt/cybersecurity-lab`, se añadieron estos archivos del host:

| Ruta | Propósito |
|---|---|
| `/etc/systemd/system/cybersecurity-lab-web.socket` | Listener solo en loopback |
| `/etc/systemd/system/cybersecurity-lab-web.service` | Proxy hacia Nginx privado |
| `/etc/systemd/system/cybersecurity-lab-firewall.service` | Reglas exclusivas de interfaces del laboratorio |
| `/etc/systemd/system/cybersecurity-lab-monitor.service` | Ejecución del recolector |
| `/etc/systemd/system/cybersecurity-lab-monitor.timer` | Programación cada cinco minutos |
| `/etc/logrotate.d/cybersecurity-lab` | Rotación de logs propios |
| `/etc/audit/rules.d/cybersecurity-lab.rules` | Auditoría de modificaciones del proyecto |
| `/usr/local/bin/trivy` | Escáner instalado |

Las plantillas de servicios están en `monitoring/systemd/`. Se guardaron `evidence/firewall-before.rules`, `evidence/sshd_config.before` y `evidence/grub.cfg.before`. Son referencias de recuperación: no restaurar globalmente el firewall sobre un servidor que pueda haber recibido otros cambios.

Para retirar los componentes activos del laboratorio:

```bash
bash scripts/restore-lab.sh
```

El script detiene y deshabilita las unidades propias indicadas, retira los servicios Compose, elimina sus reglas `INPUT` y sus redes vacías. Conserva el código, las evidencias, las herramientas instaladas, Fail2ban, auditd y el archivo de reglas de auditoría. No es una desinstalación completa ni revierte los paquetes del kernel.

Para recrear el laboratorio sobre este host preparado:

```bash
bash scripts/recreate.sh
scripts/labctl test
```

La recreación usa los digests guardados, reconstruye las imágenes locales, configura redes y unidades propias y genera una clave TLS solo si falta. Revisar primero `docs/reproducir.md`, recursos disponibles y posibles conflictos de redes. `scripts/bootstrap-images.sh` corresponde a la preparación inicial y vuelve a resolver algunas etiquetas; para reproducir los digests registrados se utiliza `scripts/recreate.sh`.

No usar `docker system prune`, reinicios globales de Docker ni restauraciones completas de iptables para mantener este laboratorio compartido con producción.

## 8. Evidencias y entrega

Todas estas rutas son relativas a **`/opt/cybersecurity-lab` en el servidor**, no a este repositorio local:

| Archivo | Contenido |
|---|---|
| `docs/informe-final.md` | Resumen de implementación y resultados |
| `docs/matriz.md` | Correspondencia con las diez semanas |
| `docs/architecture.md` | Arquitectura y presupuesto |
| `docs/modulos.md` | Funcionamiento y límites por módulo |
| `docs/incidencias.md` | Problemas encontrados y correcciones |
| `evidence/unit.xml` | Resultados JUnit de 13 pruebas |
| `evidence/infrastructure.json` | 21 comprobaciones de infraestructura |
| `evidence/radius.json` | Casos de autenticación y autorización |
| `evidence/juice-audit.json` | Resultados web del objetivo vulnerable |
| `evidence/load-baseline.json`, `evidence/load-web.json` | Mediciones de la carga |
| `evidence/trivy-*.json` | Escaneos y hallazgos |
| `evidence/pipeline.json` | Códigos de salida de pruebas y escaneo |
| `evidence/host-controls.json` | Comprobaciones de controles del host |
| `evidence/*.pcap` | Capturas sintéticas |
| `evidence/host-patches.log` | Instalación de parches sin reinicio |
| `evidence/ssh-final.txt`, `evidence/listeners-final.txt` | Acceso y listeners al cierre |
| `evidence/source-snapshot.tar.gz` | Código y documentación empaquetados, sin secretos |
| `evidence/SHA256SUMS` | Hashes de 72 archivos de la entrega original |

Para verificar la entrega original antes de repetir pruebas:

```bash
cd /opt/cybersecurity-lab/evidence
sha256sum -c SHA256SUMS
```

Los hashes se verificaron al cierre. Una ejecución posterior puede reemplazar logs, JSON y capturas; el manifiesto original deja entonces de representar esos archivos. Conservar una copia de la evidencia original antes de generar nuevas mediciones.

Para descargar el paquete de código desde tu equipo:

```bash
scp admin_watsolution@3.142.23.99:/opt/cybersecurity-lab/evidence/source-snapshot.tar.gz .
```

El paquete fuente no incluye las evidencias completas ni las claves TLS privadas.

## 9. Matriz de cumplimiento

| Semana | Concepto | Implementación | Estado |
|---|---|---|---|
| 1 | Criptografía | AES-GCM, RSA-OAEP, Ed25519 y SHA-256 | IMPLEMENTADO Y VALIDADO |
| 2 | Redes y comunicaciones | TCP/DNS/HTTP/TLS, tcpdump y WireGuard local | IMPLEMENTADO Y VALIDADO |
| 3 | VLAN y segmentación | Seis redes privadas virtuales; sin VLAN física | SIMULADO Y VALIDADO |
| 4 | IAM, AAA y Zero Trust | FreeRADIUS real aislado y modelo local RBAC/ABAC | IMPLEMENTADO CON OBSERVACIONES |
| 5 | Bastionado web | Nginx, TLS, cabeceras, métodos y biblioteca corregida | IMPLEMENTADO Y VALIDADO |
| 6 | NAC | Motor Python jerárquico; sin enforcement 802.1X | SIMULADO Y VALIDADO |
| 7 | DevSecOps | Trivy, Bandit y pipeline; bloqueos pendientes visibles | IMPLEMENTADO CON OBSERVACIONES |
| 8 | Pentesting | Nmap e inyección SQL en Juice Shop aislado | IMPLEMENTADO Y VALIDADO |
| 9 | DoS/MITM | Carga acotada, visibilidad HTTP/TLS y rechazo de certificado | SIMULADO Y VALIDADO |
| 10 | Defensa y parches | Rate limiting, Fail2ban, auditd y métricas; mantenimiento pendiente | IMPLEMENTADO CON OBSERVACIONES |

| Control adicional | Estado | Motivo |
|---|---|---|
| Bastionado completo del host | PARCIALMENTE IMPLEMENTADO | Kernel activo anterior y hallazgos de paquetes por revisar |
| VLAN física, Wi-Fi y switch Cisco | NO IMPLEMENTABLE EN ESTA ARQUITECTURA | No hay hardware de conmutación o radio; se usa segmentación virtual |
| Correspondencia literal con las diapositivas | BLOQUEADO POR DEPENDENCIA O AUTORIZACIÓN | La carpeta Drive no fue accesible; se trabajó con el documento suministrado |

## 10. Pendientes y limitaciones

1. **Activar el kernel preparado en una ventana de mantenimiento.** Verificar después el arranque, SSH, WatSolution y el laboratorio. El reinicio no se ejecutó para preservar la aplicación productiva.
2. **Revisar los hallazgos restantes.** El inventario incluye paquetes antiguos y del kernel nuevo. Comparar avisos y versiones Ubuntu, analizar aplicabilidad y repetir el escaneo después de las correcciones. No eliminar el kernel activo ni el de recuperación indiscriminadamente.
3. **Revisar actualizaciones y reinicios de servicios pendientes**, incluidos los que informa `host-patches.log`; no se hizo una actualización completa de distribución.
4. **Gestionar la expiración del certificado.** El certificado actual es de laboratorio. Si se renueva, actualizar también `docs/lab-ca.crt` y las copias utilizadas por los clientes.
5. **Mantener las diferencias entre prácticas y producción.** IAM/NAC son modelos, las zonas adicionales están vacías, RADIUS no utiliza EAP-TLS y no se desplegó una VPN entre sedes físicas.
6. **MITM se cubrió mediante análisis de tráfico y confianza TLS.** No se realizó interceptación activa contra usuarios ni ARP spoofing.
7. **Juice Shop conserva vulnerabilidades por diseño.** Debe permanecer privado y detenido fuera de las prácticas. No representa un servicio aprobado por el pipeline.
8. **El material académico no pudo contrastarse directamente.** La correspondencia semanal se basa en los requisitos escritos entregados.

## 11. Referencias de configuración

La evidencia principal son los archivos del servidor indicados en este documento. Las referencias técnicas consultadas durante la implementación fueron:

- [Redes bridge de Docker](https://docs.docker.com/engine/network/drivers/bridge/).
- [WireGuard y namespaces](https://www.wireguard.com/netns/).
- [Limitación de solicitudes en Nginx](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html).
- [Documentación de Trivy](https://trivy.dev/docs/latest/guide/).
- [Publicador de OWASP Juice Shop](https://hub.docker.com/r/bkimminich/juice-shop).
