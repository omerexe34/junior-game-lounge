#!/usr/bin/env bash
# JUNIOR_FREERIDE_KURULUM
# Junior Freeride sunucusunu kurar, ikinci kez çalıştırılırsa yeniler. Ubuntu 22.04 ve üstü, Debian 12 ve üstü.
#   bash junior-kur.sh oyun.ornek.com [e-posta]   ilk kurulum (alan adı yoksa sunucunun IP adresi)
#   bash junior-kur.sh                            yenileme: eski ayarlarla, oyuncuların kayıtlarına dokunmadan
# Bu dosya şablondur; sunucunun kendisi derle.mjs ile içine konur (server/paket/junior-kur.sh). E-posta yalnız gizlilik sayfasında iletişim adresi olarak görünür.
# Klasörler değişmezdir ve silinen her şeyin yolu açık yazılır: yönetici yetkisiyle çalışan bir betikte boş kalmış bir değişken başka bir yeri silmesin.
set -Eeuo pipefail

ETC=/etc/junior-freeride OPT=/opt/junior-freeride VAR=/var/lib/junior-freeride BAK=/var/backups/junior-freeride T=/opt/junior-freeride/gecici LOG=/var/log/junior-kurulum.log NODE_SURUM=24 SEBEP=

son() { printf '\n%s\n' "$*" >&2; exit 1; }
hata() { # adımların çıktısı günlüğe gider; oyuncuya söylenecek söz ekrana (3)
  trap - ERR; { printf 'OLMADI\n\n%s\n\nSon satırlar (%s):\n' "${SEBEP:-Beklenmeyen bir şey oldu.}" "$LOG"; tail -n 12 "$LOG" | cut -c1-200; printf '\nBaştan başlamak zarar vermez: aynı komutu yeniden çalıştırabilirsin.\n'; } >&3; exit 1
}
ad() { printf '%s%*s' "$1" $((44 - ${#1})) ''; } # printf genişliği bayt sayar, Türkçe harflerde kayardı
adim() { ad "$1"; echo "=== $1" >>"$LOG"; shift; "$@" >>"$LOG" 2>&1 </dev/null; echo tamam; }
indir() { curl -fsSL --retry 4 --retry-delay 2 --retry-connrefused --connect-timeout 15 -m 300 "$1" -o "$2"; }
apt_kur() { apt-get -o DPkg::Lock::Timeout=600 -o Dpkg::Options::=--force-confold -y --no-install-recommends install "$@"; }

adres_oku() { # $1: yazılan adres; başındaki https:// ve sonundaki / atılır
  local a s; a=$(tr 'A-Z' 'a-z' <<<"$1" | sed -E 's#^[a-z]+://##; s#[/:].*$##; s/^[[:space:]]+|[[:space:]]+$//g'); ADRES=$a IP=
  if [[ $a =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
    IP=$a; for s in ${a//./ }; do ((10#$s <= 255)) || son "IP adresi yanlış yazılmış: $a"; done
    [[ -n ${JUNIOR_ACME:-} || ! $a =~ ^(10|127|0|169\.254|192\.168|172\.(1[6-9]|2[0-9]|3[01]))\. ]] || son "$a dışarıdan ulaşılan bir adres değil. VDS panelinde yazan IP adresini kullan."
  elif [[ ! $a =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]*[a-z0-9])?$ ]]; then son "Adres anlaşılmadı: '$1'. Örnek: bash $0 oyun.ornek.com (ç ğ ı ö ş ü olan adın xn-- ile başlayan yazılışı gerekir)"; fi
}

paketler() { SEBEP='Paketler inmedi. Sunucunun interneti var mı? Birkaç dakika sonra yeniden dene.'; apt-get -o DPkg::Lock::Timeout=600 update; apt_kur ca-certificates curl gnupg xz-utils ufw unattended-upgrades iproute2; }

node_kur() { # Node.js yalnız bu sunucu için, kendi klasörüne: sistemdekine karışmaz. Özeti nodejs.org'un listesiyle karşılaştırılır.
  SEBEP='Node.js inmedi (nodejs.org). Birkaç dakika sonra yeniden dene.'; local kaynak=https://nodejs.org/dist/latest-v$NODE_SURUM.x ozet dosya ad
  if ! indir "$kaynak/SHASUMS256.txt" "$T/ozetler"; then [ -x "$OPT/node/bin/node" ] && { echo 'nodejs.org yanıt vermedi, eldeki sürüm kalıyor'; return 0; }; return 1; fi
  read -r ozet dosya < <(grep -E " node-v[0-9.]+-linux-$MIMARI\.tar\.xz\$" "$T/ozetler"); ad=${dosya%.tar.xz}
  if [ ! -x "$OPT/$ad/bin/node" ]; then
    indir "$kaynak/$dosya" "$T/$dosya"; SEBEP='İnen Node.js bozuk çıktı. Yeniden dene.'; (cd "$T" && echo "$ozet  $dosya" | sha256sum -c -)
    mkdir -p "$T/$ad/bin"; tar -xJf "$T/$dosya" -C "$T" --no-same-owner "$ad/bin/node" "$ad/LICENSE"; SEBEP='Node.js bu sunucuda çalışmadı.'; "$T/$ad/bin/node" --version; cp -a "$T/$ad" "$OPT/"
  fi
  ln -sfn "$ad" "$OPT/node"; find /opt/junior-freeride -mindepth 1 -maxdepth 1 -type d -name 'node-v*' ! -name "$ad" -exec rm -r -- {} +
}

kullanici() {
  id junior >/dev/null 2>&1 || useradd --system --user-group --home-dir "$VAR" --no-create-home --shell /usr/sbin/nologin junior; install -d -m 0755 "$ETC"; install -d -m 0700 -o junior -g junior "$VAR" "$BAK"
  printf 'ADRES=%s\nJF_MAIL=%s\nJF_PORT=%s\nJF_DB=%s\nJF_CITY=%s\n' "$ADRES" "$EPOSTA" "$PORT" "$VAR/junior.db" "$SEHIR" >"$ETC/ayar.yeni"; chmod 0644 "$ETC/ayar.yeni"; mv "$ETC/ayar.yeni" "$ETC/ayar"
}

yuk() { base64 -d <<'YUK' | gzip -d
BURAYA_SUNUCU_GELIR
YUK
}

birimler() { # systemd: sunucu yalnız kendi klasörüne yazar, yalnız bu makineyle konuşur, sistemin geri kalanını görmez
  local kum='User=junior
Group=junior
EnvironmentFile=/etc/junior-freeride/ayar
WorkingDirectory=/var/lib/junior-freeride
StateDirectory=junior-freeride
StateDirectoryMode=0700
UMask=0077
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectKernelLogs=yes
ProtectControlGroups=yes
ProtectClock=yes
ProtectHostname=yes
ProtectProc=invisible
RestrictNamespaces=yes
RestrictRealtime=yes
RestrictSUIDSGID=yes
RemoveIPC=yes
LockPersonality=yes
CapabilityBoundingSet=
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
IPAddressDeny=any
IPAddressAllow=localhost
SystemCallArchitectures=native
SystemCallFilter=@system-service
SystemCallErrorNumber=EPERM' kos='/opt/junior-freeride/node/bin/node --disable-warning=ExperimentalWarning /opt/junior-freeride/sunucu.cjs'
  # Satış açıksa sunucu Google'a da sorar: anahtar ayrı ve yalnız root'un okuduğu dosyadadır (JF_PLAY_KEY=..., docs/ONLINE.md "Satış")
  local satis=''; [ ! -f "$ETC/satis" ] || { chmod 0600 "$ETC/satis"; satis='EnvironmentFile=/etc/junior-freeride/satis
IPAddressAllow=any'; }
  cat >/etc/systemd/system/junior-freeride.service <<EOF
[Unit]
Description=Junior Freeride sunucusu
After=network.target
StartLimitIntervalSec=0

[Service]
ExecStart=$kos
Restart=always
RestartSec=2
TimeoutStopSec=15
LimitNOFILE=65536
$kum
$satis

[Install]
WantedBy=multi-user.target
EOF
  cat >/etc/systemd/system/junior-yedek.service <<EOF
[Unit]
Description=Junior Freeride gece yedeği (14 gün saklanır)

[Service]
Type=oneshot
ExecStart=$kos yedek /var/backups/junior-freeride
ReadWritePaths=/var/backups/junior-freeride
Nice=15
IOSchedulingClass=idle
$kum
EOF
  cat >/etc/systemd/system/junior-yedek.timer <<'EOF'
[Unit]
Description=Junior Freeride gece yedeği

[Timer]
OnCalendar=*-*-* 03:20:00
RandomizedDelaySec=20m
Persistent=true

[Install]
WantedBy=timers.target
EOF
  cat >/etc/apt/apt.conf.d/52junior-freeride <<'EOF'
// Güvenlik güncellemeleri kendiliğinden kurulsun (Caddy de); gerekirse gece bir kez yeniden başlasın
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Origins-Pattern { "site=dl.cloudsmith.io"; };
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:10";
EOF
  chmod 0644 /etc/systemd/system/junior-*.service /etc/systemd/system/junior-yedek.timer /etc/apt/apt.conf.d/52junior-freeride; systemctl daemon-reload
}

saglik() { curl -fsS -m 3 "http://127.0.0.1:$PORT/health"; }
sunucu() { # yenisi açılmazsa eskisine dönülür; veritabanının yedeği önceden alınır
  SEBEP='Sunucu dosyası kurulum dosyasından çıkmadı: dosya yarım inmiş olabilir. Yeniden indir.'; yuk >"$T/sunucu.cjs"; "$OPT/node/bin/node" --check "$T/sunucu.cjs"; YENI=$(grep -oE "[0-9]{4}\.[0-9]{2}\.[0-9]{2}-[0-9a-f]{6}" "$T/sunucu.cjs" | head -n 1)
  [ ! -f "$VAR/junior.db" ] || [ ! -f "$OPT/sunucu.cjs" ] || { SEBEP='Yedek alınamadı, bu yüzden hiçbir şey değiştirilmedi. Disk dolu olabilir: df -h'; junior yedek; cp -f "$OPT/sunucu.cjs" "$OPT/sunucu.onceki.cjs"; }
  SEBEP='Sunucu açılmadı.'; install -m 0644 "$T/sunucu.cjs" "$OPT/sunucu.cjs"; systemctl enable junior-freeride junior-yedek.timer; systemctl start junior-yedek.timer; systemctl restart junior-freeride
  local i; for i in $(seq 60); do saglik | grep -qF "\"$YENI\"" && return 0; sleep 0.5; done
  journalctl -u junior-freeride -n 20 --no-pager || true; if [ -f "$OPT/sunucu.onceki.cjs" ]; then SEBEP='Yeni sürüm açılmadı, eskisine dönüldü: oyuncular oynamayı sürdürüyor.'; cp -f "$OPT/sunucu.onceki.cjs" "$OPT/sunucu.cjs"; systemctl restart junior-freeride; fi; return 1
}

caddy_kur() { # Caddy: dışarıya açılan tek program. TLS sertifikasını Let's Encrypt'ten kendi alır, kendi yeniler.
  SEBEP='Caddy inmedi. Birkaç dakika sonra yeniden dene.'; local depo=https://dl.cloudsmith.io/public/caddy/stable v
  if indir "$depo/gpg.key" "$T/caddy.key" && indir "$depo/debian.deb.txt" "$T/caddy.list"; then gpg --batch --yes --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg "$T/caddy.key"; install -m 0644 "$T/caddy.list" /etc/apt/sources.list.d/caddy-stable.list; chmod 0644 /usr/share/keyrings/caddy-stable-archive-keyring.gpg; apt-get -o DPkg::Lock::Timeout=600 update; fi
  apt_kur caddy; v=$(caddy version | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -n 1); echo "caddy $v"; [ -z "$IP" ] || { SEBEP="IP adresiyle güvenli bağlantı için Caddy 2.11 gerekir, kurulan $v. Birkaç dakika sonra yeniden dene ya da alan adı kullan."; dpkg --compare-versions "$v" ge 2.11; }
}
caddy_ayar() {
  local f=/etc/caddy/Caddyfile genel= sertifika=; [ ! -f $f ] || grep -q 'Junior Freeride' $f || cp $f $f.onceki
  # IP adresine verilen sertifika altı günlüktür (Caddy kendi yeniler); telefon IP'ye bağlanırken ad söylemez, hangi sertifikanın verileceği default_sni ile bilinir
  [ -z "$IP" ] || { genel=$'\tdefault_sni '$IP$'\n'; sertifika=$'\ttls {\n\t\tissuer acme {\n\t\t\tprofile shortlived\n\t\t}\n\t}\n'; }
  [ -z "${JUNIOR_ACME:-}" ] || genel+=$'\tacme_ca '$JUNIOR_ACME$'\n\tacme_ca_root '$JUNIOR_ACME_KOK$'\n' # yalnız denemede: Let's Encrypt yerine başka bir sunucu
  cat >"$T/Caddyfile" <<EOF
# Junior Freeride: kurulum dosyası yazar, yenilemede yeniden yazılır.
{
${genel}	servers {
		protocols h1 h2
		timeouts {
			read_header 10s
			idle 2m
		}
	}
	log {
		format filter {
			wrap console
			fields {
				request>remote_ip delete
				request>remote_port delete
				request>client_ip delete
				request>headers delete
				remote delete
			}
		}
	}
}

https://$ADRES {
${sertifika}	reverse_proxy 127.0.0.1:$PORT {
		lb_try_duration 10s
	}
}
EOF
  SEBEP='Caddy ayarı kabul etmedi.'; caddy validate --adapter caddyfile --config "$T/Caddyfile"; SEBEP='Caddy açılmadı.'; systemctl enable caddy
  if cmp -s "$T/Caddyfile" $f && systemctl is-active caddy; then return; fi; install -m 0644 "$T/Caddyfile" $f; systemctl restart caddy # değişen yoksa dokunulmaz: oyuncular bir kez daha kopmasın
}

duvar() { # SSH kapısı açılmadan duvar açılmaz: yoksa sunucuya bir daha girilemezdi
  local k; k=$({ sshd -T 2>/dev/null | awk '$1 == "port" { print $2 }'; awk '{ print $4 }' <<<"${SSH_CONNECTION:-}"; ss -Hltnp 2>/dev/null | awk '/"sshd"/ { sub(/.*:/, "", $4); print $4 }'; } | grep -E '^[0-9]+$' | sort -un || true)
  for k in ${k:-22} 80 443; do ufw allow "$k/tcp"; done; ufw --force enable
}

komut() { # "junior" komutu: durum, yedek, geri yükleme, kontrol, yenileme
  cat >"$T/junior" <<'KOMUT'
#!/usr/bin/env bash
# Junior Freeride sunucusunun komutları. "junior yardim" hepsini yazar.
set -euo pipefail
[ "$(id -u)" = 0 ] || exec sudo "$0" "$@"
. /etc/junior-freeride/ayar; OPT=/opt/junior-freeride VAR=/var/lib/junior-freeride BAK=/var/backups/junior-freeride
son() { echo "$*" >&2; exit 1; }
sunucu() { (cd "$VAR" && runuser -u junior -- env JF_DB="$JF_DB" JF_PORT="$JF_PORT" "$OPT/node/bin/node" --disable-warning=ExperimentalWarning "$OPT/sunucu.cjs" "$@"); }
dis() { curl -fsS -m 6 --connect-to "$ADRES:443:127.0.0.1:443" "https://$ADRES/health" >/dev/null 2>&1; } # sertifikaya da bakar
kontrol() { # $1: en çok kaç saniye beklensin
  local i bulunan kendi; for i in $(seq "$1"); do dis && { echo "Adres hazır: https://$ADRES"; return 0; }; sleep 1; done; echo "https://$ADRES henüz açılmıyor."; kendi=$(ip -4 -o addr show scope global | awk '{ sub(/\/.*/, "", $4); print $4 }')
  if [[ ! $ADRES =~ ^[0-9.]+$ ]]; then
    bulunan=$(getent ahostsv4 "$ADRES" | awk '{ print $1 }' | sort -u || true); [ -n "$bulunan" ] || { echo "Neden: alan adı hiçbir yeri göstermiyor. Alan adını aldığın yerde bir A kaydı aç: değeri $(head -n 1 <<<"$kendi"). Yayılması bir saat sürebilir."; return 1; }
    grep -qxF "$bulunan" <<<"$kendi" || { echo "Olası neden: alan adı $(tr '\n' ' ' <<<"$bulunan")adresini gösteriyor, bu sunucunun adresi $(head -n 1 <<<"$kendi"). A kaydını düzelt."; return 1; }
  fi
  echo 'Olası neden: VDS firmasının panelindeki güvenlik duvarı. Orada 80 ve 443 numaralı kapıları (TCP) aç.'; journalctl -u caddy -n 200 --no-pager -o cat 2>/dev/null | grep -oE '"(error|detail)": ?"[^"]{10,240}' | tail -n 1 | sed 's/^/Sertifika için son yanıt: /' || true; return 1
}
case "${1:-durum}" in
  durum) sunucu durum || true; kontrol 1 || true ;;
  kontrol) dis || systemctl restart caddy; kontrol 60 ;;
  yedek) sunucu yedek "$BAK" ;;
  yedekler) ls -lh --time-style=long-iso "$BAK" | awk 'NR > 1 { print $6, $7, $5, $8 }' ;;
  geri-yukle)
    [ $# = 2 ] || son 'Hangi yedek? Örnek: junior geri-yukle junior-20270101-0320.db.gz (liste: junior yedekler)'; install -d -m 0700 -o junior -g junior "$VAR/geri"; find /var/lib/junior-freeride/geri -type f -delete
    case "$2" in https://*) f=$VAR/geri/inen; case "${2%%\?*}" in *.gz) f=$f.gz ;; *) f=$f.kilit ;; esac; curl -fsSL --retry 3 -m 600 "$2" -o "$f" || son 'Dosya inmedi, hiçbir şey değişmedi.' ;; *) f=$2; [ -f "$f" ] || f=$BAK/$2; [ -f "$f" ] || son "Bu yedek yok: $2" ;; esac # bağlantıdan inen, adı ne olursa olsun parolalı yedek sayılır install -o junior -g junior -m 0600 /dev/null "$VAR/geri/junior.db"
    case "$f" in *.kilit) # bulutun yedeği: parolası sorulur
      read -rsp 'Yedeğin parolası: ' parola; echo; install -o junior -g junior -m 0600 -- "$f" "$VAR/geri/kilitli"; printf %s "$parola" | sunucu kilit-ac "$VAR/geri/kilitli" "$VAR/geri/acik.gz" || son 'Hiçbir şey değişmedi.'; f=$VAR/geri/acik.gz ;; esac
    { gzip -dc -- "$f" >"$VAR/geri/junior.db" && (JF_DB=$VAR/geri/junior.db; sunucu saglam); } || son 'Yedek okunamadı, hiçbir şey değişmedi.'
    systemctl stop junior-freeride; install -d -m 0700 -o junior -g junior "$VAR/onceki"; find /var/lib/junior-freeride/onceki -type f -delete; for u in '' -wal -shm; do [ ! -f "$JF_DB$u" ] || mv "$JF_DB$u" "$VAR/onceki/junior.db$u"; done
    mv "$VAR/geri/junior.db" "$JF_DB"; find /var/lib/junior-freeride/geri -type f -delete; systemctl start junior-freeride; echo "Yedeğe dönüldü. Bir önceki veritabanı saklandı: $VAR/onceki" ;;
  sehir) # açık şehrin yeri: oyun bunu sunucudan okur, yeni sürüm gerekmez
    [ $# = 2 ] || { echo "Açık şehir ${JF_CITY:-300} kişilik. Değiştirmek için: junior sehir 200 (0: 16 kişilik odalar)"; exit 0; }; [[ $2 =~ ^[0-9]{1,4}$ ]] && ((10#$2 <= 2000)) || son 'Sayı 0 ile 2000 arasında olmalı.'
    sed -i '/^JF_CITY=/d' /etc/junior-freeride/ayar; echo "JF_CITY=$((10#$2))" >>/etc/junior-freeride/ayar; systemctl restart junior-freeride; echo "Tamam: açık şehir $((10#$2)) kişilik. Oynayanlar birkaç saniyede kendiliğinden döner." ;;
  kayitlar) journalctl -u junior-freeride -n "${2:-60}" --no-pager -o short ;;
  guncelle)
    [ $# = 2 ] || son 'Yeni kurulum dosyasının yeri ya da bağlantısı gerekli. Örnek: junior guncelle /root/junior-kur.sh'; yeni=$OPT/junior-kur.sh; case "$2" in https://*) curl -fsSL --retry 3 -m 120 "$2" -o "$yeni" || son 'Dosya inmedi.' ;; *) cp -- "$2" "$yeni" ;; esac
    grep -q '^# JUNIOR_FREERIDE_KURULUM' "$yeni" || son 'Bu bir Junior Freeride kurulum dosyası değil.'; bash "$yeni" ;;
  *) sunucu "$@" ;;
esac
KOMUT
  install -m 0755 "$T/junior" /usr/local/bin/junior
}

main() {
  [ "$(id -u)" = 0 ] || son "Yönetici yetkisi gerekli. Başına sudo yaz: sudo bash $0 $*"; local ID= VERSION_ID= dolu; . /etc/os-release
  case "$ID" in ubuntu) ((${VERSION_ID%%.*} >= 22)) ;; debian) ((${VERSION_ID%%.*} >= 12)) ;; *) false ;; esac || son "Bu işletim sistemi desteklenmiyor: ${PRETTY_NAME:-?}. VDS panelinden Ubuntu 24.04 kur."
  case "$(uname -m)" in x86_64) MIMARI=x64 ;; aarch64) MIMARI=arm64 ;; *) son "Bu işlemci desteklenmiyor: $(uname -m)" ;; esac; [ -d /run/systemd/system ] || son 'Bu sunucuda systemd çalışmıyor; tam bir VDS gerekli.'
  ADRES= JF_MAIL= JF_PORT=8080 JF_DB= JF_CITY=300; [ ! -f "$ETC/ayar" ] || . "$ETC/ayar"; [ -n "${1:-}" ] || [ -n "$ADRES" ] || son "Alan adını da yaz: bash $0 oyun.ornek.com
Alan adın yoksa VDS panelinde yazan IP adresi de olur: bash $0 203.0.113.7"
  adres_oku "${1:-$ADRES}"; EPOSTA=${2:-$JF_MAIL} PORT=$JF_PORT SEHIR=$JF_CITY; [[ -z $EPOSTA || $EPOSTA =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$ ]] || son "E-posta anlaşılmadı: $EPOSTA"
  dolu=$(ss -Hltnp 'sport = :80 or sport = :443' 2>/dev/null | grep -oE '"[^"]+"' | tr -d '"' | grep -vx caddy | sort -u | head -n 1 || true); [ -z "$dolu" ] || son "80 ya da 443 numaralı kapıyı '$dolu' kullanıyor. Kullanmıyorsan kapat, sonra yeniden dene:
  systemctl disable --now $dolu"
  export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a LC_ALL=C.UTF-8; umask 022; exec 3>&1; trap hata ERR; : >"$LOG"; chmod 0600 "$LOG"; rm -rf /opt/junior-freeride/gecici; mkdir -p /opt/junior-freeride/gecici; trap 'rm -rf /opt/junior-freeride/gecici' EXIT; printf 'Junior Freeride sunucusu, adres: %s\n\n' "$ADRES"
  adim '1/7 Paketler' paketler; adim '2/7 Kullanıcı ve klasörler' kullanici; adim '3/7 Node.js' node_kur; adim '4/7 Oyun sunucusu' eval 'komut; birimler; sunucu'; adim '5/7 Güvenli bağlantı (Caddy)' eval 'caddy_kur; caddy_ayar'
  ad '6/7 Güvenlik duvarı'; if duvar >>"$LOG" 2>&1 </dev/null; then echo tamam; else echo 'kurulamadı (önemli değil: dışarıya yalnız Caddy açık)'; fi
  trap - ERR; ad '7/7 Sertifika (bir dakika sürebilir)'; if junior kontrol >"$T/kontrol"; then printf 'tamam\n\n'; dolu=; else printf 'bekliyor\n\n'; dolu=1; fi; tee -a "$LOG" <"$T/kontrol"
  if [ -z "$dolu" ]; then printf '\nSUNUCU HAZIR.\nOyuna yazılacak adres: wss://%s\nNasıl gittiğini görmek için: junior durum\n' "$ADRES"; else printf '\nSunucu kuruldu ve çalışıyor; yalnız dışarıdan ulaşılamıyor. Yukarıdaki nedeni düzelt, sonra şunu yaz: junior kontrol\n'; exit 2; fi
}
main "$@"
