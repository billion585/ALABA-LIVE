import sys, os, hashlib
from xml.sax.saxutils import escape
sys.path.insert(0,os.path.abspath('.goldx-notify'))
from winrt.windows.ui.notifications import ToastNotificationManager, ToastNotification, NotificationSetting
from winrt.windows.data.xml.dom import XmlDocument
if '--register' in sys.argv:
    import winreg
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER,r'Software\Classes\AppUserModelId\GOLDX') as key:
        winreg.SetValueEx(key,'DisplayName',0,winreg.REG_SZ,'GOLDX')
title=escape(os.environ['GOLDX_TITLE'][:120])
body=escape(os.environ['GOLDX_BODY'][:230])
doc=XmlDocument()
doc.load_xml(f'<toast><visual><binding template="ToastGeneric"><text>GOLDX / {title}</text><text>{body}</text></binding></visual></toast>')
toast=ToastNotification(doc)
toast.tag=hashlib.sha256(os.environ['GOLDX_EVENT'].encode()).hexdigest()[:16]
toast.group='GOLDX'
notifier=ToastNotificationManager.create_toast_notifier('GOLDX')
try:
    if notifier.setting!=NotificationSetting.ENABLED:raise RuntimeError('Windows notifications disabled')
except OSError as e:
    if e.winerror!=-2147023728:raise
notifier.show(toast)
