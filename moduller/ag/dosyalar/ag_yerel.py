#!/usr/bin/env python3
# Alpaybora Oyun Ağı: yerel (native) ayarlar. Bütün oyunlarda aynıdır; kullanım: python3 tools/ag_yerel.py <oyun-id> [kök]
#  Android: bu oyunun adres şeması (alpaybora-<id>://) için intent-filter; öteki oyunların kurulu olup olmadığını sorabilmek için <queries>.
#  iOS: CFBundleURLTypes (bu oyunun şeması) ve LSApplicationQueriesSchemes (öteki oyunların şemaları).
# Bu dosya ortak depodan gelir (github.com/Alpaybora/masalar, modül: ag); oyunun içinde düzenlenmez.
# Tekrar çalıştırılırsa bir şey değiştirmez. Katalog kit/alpaybora-network.js içindeki OYUNLAR ile aynı olmalı.
import os, re, sys
OYUNLAR = {'tintema': 'com.cintemani.cintemani', 'izkapan': 'com.izkapan.izkapan', 'gulbaha': 'com.alpaybora.gulbaha', 'terstavla': 'com.alpaybora.terstavla', 'hapis': 'com.alpaybora.hapis', 'bizingo': 'com.bizingo.bizingo', 'komikan': 'com.alpaybora.komikan'}
GIZLI = {'bizingo', 'komikan'}   # katalogda kayıtlı ama öteki oyunların sorgu listesine girmeyen oyunlar (alpaybora-network.js içindeki gizli: true ile aynı olmalı)
BU = sys.argv[1]; R = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
assert BU in OYUNLAR, BU
DIGER = [k for k in OYUNLAR if k != BU and k not in GIZLI]

def android():
    p = os.path.join(R, 'android/app/src/main/AndroidManifest.xml')
    if not os.path.exists(p): print('ag_yerel: Android projesi yok, atlandı'); return
    s = open(p, encoding='utf-8').read()
    if 'alpaybora-' + BU not in s:
        filt = ('\n            <!-- Alpaybora Oyun Ağı: öteki oyunlarımız bu oyunu alpaybora-%s://ag adresiyle açar -->\n'
                '            <intent-filter>\n                <action android:name="android.intent.action.VIEW" />\n'
                '                <category android:name="android.intent.category.DEFAULT" />\n                <category android:name="android.intent.category.BROWSABLE" />\n'
                '                <data android:scheme="alpaybora-%s" />\n            </intent-filter>\n' % (BU, BU))
        i = s.index('</activity>'); s = s[:i] + filt + '\n        ' + s[i:]
    s = re.sub(r'    <!-- AG-QUERIES -->.*?</queries>\n\n?    ', '', s, flags=re.S)   # katalog değişmiş olabilir: blok yeniden yazılır
    if True:
        q = '    <!-- AG-QUERIES --><!-- Alpaybora Oyun Ağı: öteki oyunlarımız kurulu mu -->\n    <queries>\n' + ''.join('        <package android:name="%s" />\n' % OYUNLAR[k] for k in DIGER) + '    </queries>\n'
        i = s.index('<application'); s = s[:i] + q + '\n    ' + s[i:]
    open(p, 'w', encoding='utf-8').write(s); print('ag_yerel: AndroidManifest hazır (alpaybora-%s, %d oyun sorgusu)' % (BU, len(DIGER)))

def ios():
    p = os.path.join(R, 'ios/App/App/Info.plist')
    if not os.path.exists(p): print('ag_yerel: iOS projesi yok, atlandı'); return
    s = open(p, encoding='utf-8').read()
    ek = ''
    if 'alpaybora-' + BU + '</string>' not in s:
        if '<key>CFBundleURLTypes</key>' in s:
            s = re.sub(r'(<key>CFBundleURLTypes</key>\s*<array>)', r'\1\n\t\t<dict><key>CFBundleURLName</key><string>alpaybora.%s</string><key>CFBundleURLSchemes</key><array><string>alpaybora-%s</string></array></dict>' % (BU, BU), s, 1)
        else:
            ek += '\t<key>CFBundleURLTypes</key>\n\t<array>\n\t\t<dict><key>CFBundleURLName</key><string>alpaybora.%s</string><key>CFBundleURLSchemes</key><array><string>alpaybora-%s</string></array></dict>\n\t</array>\n' % (BU, BU)
    s = re.sub(r'\t<key>LSApplicationQueriesSchemes</key>\n\t<array>\n(?:\t\t<string>alpaybora-[a-z]+</string>\n)*\t</array>\n', '', s)   # katalog değişmiş olabilir
    if '<key>LSApplicationQueriesSchemes</key>' not in s:
        ek += '\t<key>LSApplicationQueriesSchemes</key>\n\t<array>\n' + ''.join('\t\t<string>alpaybora-%s</string>\n' % k for k in DIGER) + '\t</array>\n'
    if ek:
        i = s.rindex('</dict>'); s = s[:i] + ek + s[i:]
    open(p, 'w', encoding='utf-8').write(s); print('ag_yerel: Info.plist hazır (alpaybora-%s)' % BU)

android(); ios()
