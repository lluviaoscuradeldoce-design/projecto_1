# ============================================================
#  MANTENER EL ACCESO DE LOS PCs DE DISENO AL SERVIDOR
# ------------------------------------------------------------
#  El router nuevo (Claro / Newland NL-WR8103) quedo en cascada
#  detras del router principal. Por eso el servidor queda en
#  192.168.81.x y los PCs de diseno en 192.168.40.x.
#
#  Este script abre (o re-abre) el puerto 3000 en el router de
#  Claro usando UPnP, apuntando siempre a la IP actual del
#  servidor, y guarda el URL vigente en URL_ACTUAL.txt.
#
#  Se ejecuta solo: al iniciar sesion y cada 10 minutos.
#  Uso manual:
#     powershell -ExecutionPolicy Bypass -File mantener_acceso_red.ps1
# ============================================================

$ErrorActionPreference = 'SilentlyContinue'
$logFile = Join-Path $PSScriptRoot 'acceso_red.log'
$urlFile = Join-Path $PSScriptRoot 'URL_ACTUAL.txt'

function Write-Log([string]$msg) {
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $msg"
    Add-Content -Path $logFile -Value $line -Encoding UTF8
}

# 1) IP actual del servidor en la Wi-Fi
$ip = (Get-NetIPAddress -InterfaceAlias 'Wi-Fi' -AddressFamily IPv4 |
       Where-Object { $_.IPAddress -like '192.168.*' } |
       Select-Object -First 1).IPAddress
if (-not $ip) {
    Write-Log 'ERROR: no se encontro una IP en la interfaz Wi-Fi'
    exit 1
}

# 2) Gateway (el router de Claro)
$gw = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' | Select-Object -First 1).NextHop
if (-not $gw) {
    Write-Log 'ERROR: no se encontro la puerta de enlace'
    exit 1
}

# 3) Localizar el servicio UPnP del router
$base = "http://${gw}:5000"
$ctl = '/ctl/IPConn'
try {
    $desc = (Invoke-WebRequest -Uri "$base/rootDesc.xml" -UseBasicParsing -TimeoutSec 6).Content
    $m = [regex]::Match($desc, '<controlURL>([^<]*IPConn[^<]*)</controlURL>')
    if ($m.Success) { $ctl = $m.Groups[1].Value }
} catch {
    Write-Log "ERROR: el router $gw no responde por UPnP (desactivado o apagado)"
    exit 1
}

$svc = 'urn:schemas-upnp-org:service:WANIPConnection:1'
$url = "$base$ctl"

function Invoke-Upnp([string]$action, [string]$body) {
    $envelope = "<?xml version=""1.0""?><s:Envelope xmlns:s=""http://schemas.xmlsoap.org/soap/envelope/"" s:encodingStyle=""http://schemas.xmlsoap.org/soap/encoding/""><s:Body>$body</s:Body></s:Envelope>"
    return (Invoke-WebRequest -Uri $url -Method Post -Body $envelope `
        -ContentType 'text/xml; charset="utf-8"' `
        -Headers @{ SOAPAction = "`"$svc#$action`"" } `
        -UseBasicParsing -TimeoutSec 8).Content
}

# 4) Crear / actualizar la regla: puerto 3000 -> servidor
$mapping = "<u:AddPortMapping xmlns:u=""$svc""><NewRemoteHost></NewRemoteHost>" +
           "<NewExternalPort>3000</NewExternalPort><NewProtocol>TCP</NewProtocol>" +
           "<NewInternalPort>3000</NewInternalPort><NewInternalClient>$ip</NewInternalClient>" +
           "<NewEnabled>1</NewEnabled><NewPortMappingDescription>Gestor Diseno</NewPortMappingDescription>" +
           "<NewLeaseDuration>0</NewLeaseDuration></u:AddPortMapping>"
$r = Invoke-Upnp 'AddPortMapping' $mapping
if ($r -match 'AddPortMappingResponse') {
    Write-Log "OK: puerto 3000 del router -> ${ip}:3000"
} else {
    Write-Log "ERROR al crear la regla: $r"
}

# 5) Averiguar la IP del lado de los PCs de diseno (40.x) y guardar el URL
$ext = Invoke-Upnp 'GetExternalIPAddress' "<u:GetExternalIPAddress xmlns:u=""$svc""/>"
$m2 = [regex]::Match($ext, '<NewExternalIPAddress>([^<]+)</NewExternalIPAddress>')
if ($m2.Success -and $m2.Groups[1].Value -ne '0.0.0.0') {
    $lanIp = $m2.Groups[1].Value
    "http://${lanIp}:3000" | Out-File -FilePath $urlFile -Encoding UTF8 -Force
    Write-Log "URL para los equipos de diseno: http://${lanIp}:3000"
} else {
    Write-Log 'AVISO: no se pudo obtener la IP del lado de los PCs de diseno'
}
