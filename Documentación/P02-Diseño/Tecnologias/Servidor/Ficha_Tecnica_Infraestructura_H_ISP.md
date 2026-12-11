# Ficha técnica de infraestructura del servidor

## Proyecto H-ISP --- Corporación ISONET

**Fecha de levantamiento:** 7 de diciembre de 2026\
**Servidor:** `crm-isonet`\
**Estado:** Infraestructura base identificada; componentes de despliegue
y controles operativos pendientes.

## 1. Objetivo

Documentar las características técnicas verificadas de la máquina
virtual asignada para H-ISP, a partir de las salidas de terminal
proporcionadas. Este documento describe el estado observado y no
constituye una certificación de seguridad ni una aprobación de
producción.

## 2. Resumen ejecutivo

  Recurso             Característica detectada
  ------------------- ----------------------------------------------
  Tipo                Máquina virtual
  Virtualización      KVM
  CPU                 8 CPU virtuales (vCPU)
  RAM                 Aproximadamente 16 GB (Linux muestra 15 GiB)
  Disco virtual       100 GB
  Sistema operativo   Ubuntu 24.04.3 LTS
  Arquitectura        x86-64
  Kernel              Linux 6.8.0-155-generic
  Hostname            `crm-isonet`
  Interfaz            `ens18`
  IP privada          `10.10.0.11/24`
  Gateway             `10.10.0.1`
  Swap                4 GB

**Evaluación:** CPU, RAM y capacidad total del disco virtual coinciden
con los recursos comunicados. Son una base para iniciar la preparación y
el desarrollo de H-ISP. La aptitud para producción debe evaluarse con la
carga real y las condiciones de seguridad, respaldo y disponibilidad.

## 3. Identificación y virtualización

  Parámetro                    Valor
  ---------------------------- -------------------------------------
  Hostname                     `crm-isonet`
  Usuario de inspección        `isonet`
  Tipo de equipo               Máquina virtual
  Hipervisor detectado         KVM
  Hardware virtual reportado   QEMU / Standard PC
  Arquitectura                 x86-64
  Uptime observado             Aproximadamente 1 hora y 11 minutos

QEMU identifica el hardware virtual presentado al sistema operativo; no
identifica por sí solo el servidor físico anfitrión.

## 4. Sistema operativo

  Parámetro      Valor
  -------------- ----------------------------
  Distribución   Ubuntu
  Versión        24.04.3 LTS (Noble Numbat)
  Kernel         `6.8.0-155-generic`
  Arquitectura   x86-64

Durante el levantamiento apareció un aviso de una versión posterior de
Ubuntu. No se realizó una actualización de versión. Se mantiene Ubuntu
24.04 LTS como plataforma base.

## 5. CPU y memoria

### 5.1 CPU

  Parámetro                       Valor
  ------------------------------- -------------------------------
  CPU visibles                    8
  CPU en línea                    0--7
  Socket virtual                  1
  Núcleos por socket reportados   8
  Hilos por núcleo reportados     1
  Modelo virtual                  QEMU Virtual CPU version 2.5+
  Virtualización                  KVM

El sistema detecta 8 vCPU. La salida del sistema invitado no permite
determinar si son recursos dedicados o compartidos; debe confirmarlo
NOC.

### 5.2 Memoria RAM y swap

  Parámetro                               Valor observado
  ------------------------------ ------------------------
  RAM total visible                Aproximadamente 15 GiB
  RAM disponible en la captura     Aproximadamente 15 GiB
  RAM utilizada en la captura                476--481 MiB
  Swap configurada                                  4 GiB
  Swap utilizada                                      0 B

La diferencia entre 16 GB asignados y aproximadamente 15 GiB mostrados
por Linux se debe a la representación de unidades y a reservas del
sistema. Los valores de uso corresponden únicamente al momento de la
captura.

## 6. Almacenamiento

### 6.1 Disco y particiones

  Dispositivo               Capacidad Función
  --------------------- ------------- ----------------------------
  `/dev/sda`                   100 GB Disco virtual
  `/dev/sda1`                    1 MB Partición auxiliar
  `/dev/sda2`                    2 GB `/boot`
  `/dev/sda3`                   98 GB Partición miembro de LVM
  Volumen lógico raíz           49 GB Sistema de archivos `/`
  `/dev/sr0`              1 GB aprox. Dispositivo óptico virtual

### 6.2 Uso del volumen raíz

  Parámetro               Valor observado
  --------------------- -----------------
  Sistema de archivos                ext4
  Tamaño mostrado                   48 GB
  Espacio utilizado                6.7 GB
  Espacio disponible                39 GB
  Uso                                15 %

**Observación:** el disco virtual tiene 100 GB y la partición LVM
aproximadamente 98 GB, pero el volumen lógico raíz observado tiene
aproximadamente 49 GB. Por tanto, no debe afirmarse que los 100 GB están
asignados actualmente a `/`.

El espacio libre dentro del grupo de volúmenes LVM no pudo confirmarse
porque la cuenta de inspección no tiene permisos `sudo`. NOC debe
verificarlo antes de evaluar una ampliación.

## 7. Red

  Parámetro                 Valor detectado
  ------------------------- ----------------------------------
  Interfaz principal        `ens18`
  Estado                    UP
  IPv4                      `10.10.0.11/24`
  Red                       `10.10.0.0/24`
  Gateway                   `10.10.0.1`
  MTU                       1500
  Dominio DNS de búsqueda   `isonetperu.com`
  Servidores DNS            `200.3.195.10`, `192.141.98.110`

La IP pertenece a un rango privado. NOC debe confirmar que está
reservada de forma fija y definir cómo se publicarán los servicios que
requieran acceso desde otras redes o desde Internet.

## 8. Servicios y herramientas identificados

### 8.1 Servicios del sistema activos

En la captura se observaron, entre otros:

-   SSH (`ssh.service`).
-   Cron (`cron.service`).
-   D-Bus (`dbus.service`).
-   Registro del sistema (`rsyslog.service`).
-   Resolución DNS (`systemd-resolved.service`).
-   Sincronización horaria (`systemd-timesyncd.service`).
-   Red (`systemd-networkd.service`).
-   Actualizaciones desatendidas (`unattended-upgrades.service`).

Estos son servicios del sistema operativo; no acreditan que estén
instalados los componentes de aplicación de H-ISP.

### 8.2 Herramientas y componentes

  Componente                    Resultado
  ----------------------------- ----------------------
  Git                           Instalado --- 2.43.0
  cURL                          Instalado --- 8.5.0
  Wget                          Instalado --- 1.21.4
  Python 3                      Instalado --- 3.12.3
  Docker                        No detectado
  Nginx                         No detectado
  Node.js                       No detectado
  npm                           No detectado
  PHP                           No detectado
  Cliente PostgreSQL (`psql`)   No detectado
  Cliente Redis (`redis-cli`)   No detectado

La ausencia de `psql` y `redis-cli` indica que los clientes no fueron
encontrados en el PATH; por sí sola no demuestra el estado de servicios
remotos o externos.

## 9. Permisos administrativos

La inspección se realizó con el usuario `isonet`, UID 1001. Al ejecutar
comandos administrativos, el sistema respondió:

``` text
isonet is not in the sudoers file.
```

La cuenta no dispone de privilegios `sudo`. Esto impidió completar
verificaciones privilegiadas, entre ellas:

-   Estado detallado de UFW y reglas de firewall.
-   Puertos y procesos asociados que requieren privilegios.
-   Estado de grupos y volúmenes LVM.
-   Inventario de contenedores Docker mediante privilegios
    administrativos.

Se requiere que NOC habilite acceso administrativo controlado o ejecute
las verificaciones correspondientes. No se recomienda compartir
credenciales de `root` ni usar una cuenta administrativa compartida para
tareas cotidianas.

## 10. Actualizaciones pendientes

La consulta de paquetes mostró actualizaciones pendientes de distintos
componentes de Ubuntu 24.04, incluyendo paquetes de sistema, red,
seguridad y mantenimiento.

NOC debe revisar y aplicar las actualizaciones pertinentes en una
ventana de mantenimiento, considerando la necesidad de reinicio y el
procedimiento de recuperación. No se realizó ninguna actualización
durante el levantamiento.

## 11. Estado de preparación para H-ISP

  -----------------------------------------------------------------------
  Elemento                Estado                  Observación
  ----------------------- ----------------------- -----------------------
  8 vCPU                  Verificado              Detectados por el
                                                  sistema operativo

  16 GB RAM asignados     Verificado              Linux muestra
                                                  aproximadamente 15 GiB

  Disco virtual de 100 GB Verificado              No todo está asignado
                                                  al volumen raíz

  Ubuntu 24.04.3 LTS      Verificado              Instalado

  Red privada             Verificada              `10.10.0.11/24`

  IP fija/reservada       Por confirmar           Validar con NOC

  Docker / Docker Compose Pendiente               No detectados

  Node.js / npm           Pendiente               No detectados

  PostgreSQL              Pendiente               No detectado localmente

  Redis                   Pendiente               No detectado localmente

  Nginx                   Pendiente               No detectado

  Firewall                Pendiente de            Sin privilegios `sudo`
                          verificación            

  Puertos autorizados     Pendiente               Validar con NOC

  Backups y restauración  Pendiente               Solicitar política y
                                                  prueba

  Acceso administrativo   Pendiente               `isonet` no tiene sudo

  Espacio libre en LVM    Pendiente               Requiere consulta
                                                  administrativa
  -----------------------------------------------------------------------

## 12. Acciones siguientes

1.  Confirmar que la VM está destinada a H-ISP y si los 8 vCPU y 16 GB
    RAM son recursos garantizados o compartidos.
2.  Confirmar la reserva de la IP `10.10.0.11` y las reglas de
    conectividad entre redes.
3.  Solicitar acceso administrativo controlado al equipo responsable del
    despliegue.
4.  Consultar LVM y evaluar la ampliación del volumen raíz para
    aprovechar la capacidad disponible del disco.
5.  Revisar las actualizaciones pendientes de Ubuntu 24.04 LTS y
    programar su aplicación.
6.  Definir y validar firewall, puertos permitidos, acceso SSH y
    exposición HTTPS.
7.  Confirmar backups automáticos, retención, ubicación externa y
    pruebas de restauración.
8.  Instalar y configurar Docker, Docker Compose y los servicios
    requeridos por la arquitectura H-ISP una vez completadas las
    validaciones previas.

## 13. Conclusión técnica

La máquina virtual `crm-isonet` dispone de los recursos principales
comunicados para iniciar la preparación técnica de H-ISP: 8 vCPU,
aproximadamente 16 GB de RAM, un disco virtual de 100 GB y Ubuntu
24.04.3 LTS. La red privada también está configurada y el sistema se
encontraba operativo durante el levantamiento.

La documentación de CPU, RAM, sistema operativo, disco virtual y red
puede iniciarse con los datos actuales. La distribución de LVM, los
permisos administrativos, la seguridad de red, los respaldos y la
instalación de componentes de despliegue requieren validación adicional.

**Estado final:** infraestructura base identificada y apta para
continuar con la preparación del entorno de desarrollo. La puesta en
producción queda sujeta a completar las verificaciones operativas y de
seguridad indicadas.

## Anexo A. Fuentes del levantamiento

Información obtenida de las salidas de terminal compartidas el 7 de
diciembre de 2026:

-   Identificación y sistema operativo: `hostnamectl`,
    `/etc/os-release`, `uname`.
-   CPU: `lscpu`, `nproc`.
-   Memoria y swap: `free -h`, `/proc/meminfo`, `swapon --show`.
-   Almacenamiento: `lsblk`, `df -hT`, `findmnt`.
-   Red: `ip -br addr`, `ip link`, `ip route`, `resolvectl status`.
-   Servicios: `systemctl`.
-   Herramientas: detección de comandos y versiones.
-   Actualizaciones: `apt list --upgradable`.

**Limitación:** algunos comandos administrativos no pudieron ejecutarse
porque el usuario `isonet` no pertenece al grupo sudoers. Los apartados
correspondientes se mantienen como pendientes de verificación.
