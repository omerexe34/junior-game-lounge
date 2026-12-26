# iOS kabuğunda konuşma

Oyunun yanı hazırdır (`src/net/voice.js`): motorda `AudioEncoder`, `AudioDecoder`, `AudioWorklet` ve `getUserMedia` varsa kendiliğinden çalışır, yoksa hiçbir şey görünmez. WebKit'te AudioEncoder Safari 26 (iOS 26) iledir. Kabuğun yapacakları:

1. `Info.plist`: `NSMicrophoneUsageDescription` = "Talk with your friends while you ride." (Türkçesi: "Sürerken arkadaşlarınla konuş.")
2. `WKUIDelegate` `webView(_:requestMediaCapturePermissionFor:initiatedByFrame:type:decisionHandler:)`: `type == .microphone` ve köken bizimse `.grant`, gerisi `.deny`. Grant olunca iOS kendi sorusunu yine bir kez sorar.
3. Sayfa güvenli kökenden açılmalıdır (özel şema `WKURLSchemeHandler` ile güvenli sayılmazsa `mediaDevices` yoktur); worklet `blob:` adresinden yüklenir.
4. `JFNative.mic(true)` gelince ses oturumu: `.playAndRecord`, kip `.default` (`.voiceChat` müziği inceltir), seçenekler `.defaultToSpeaker, .allowBluetoothA2DP, .mixWithOthers`; `mic(false)`: `.ambient`.
5. Gerçek telefonda bakılacak: arka plana geçince turuncu nokta söner mi, kulaklıkta oyunun sesi bozulur mu.
