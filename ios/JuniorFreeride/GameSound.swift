import AVFoundation

/// Ses kuralları: başka uygulamanın müziği kesilmez (oyununki susar), telefon çalınca oyun susar, bitince açılır. Oyunun sesini WebKit kendi oturumunda çalar ve türünü kopru.js seçer;
/// buradaki oturum yalnız olan biteni duymak içindir. Android'deki karşılığı GameSound.java.
@MainActor final class GameSound {
    /// on: oyunun sesi açık mı? interrupted: ses sürüşün ortasında elimizden alındı (telefon çaldı), oyun molaya da geçmeli.
    var onSound: (_ on: Bool, _ interrupted: Bool) -> Void = { _, _ in }
    private(set) var silenced = false, otherMusic = false
    private var talking = false
    private let session = AVAudioSession.sharedInstance()

    init() {
        hear(AVAudioSession.interruptionNotification) { sound, note in
            let began = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) == AVAudioSession.InterruptionType.began.rawValue
            if began == sound.silenced { return }
            sound.silenced = began
            if !began { sound.listen() }
            sound.onSound(!began, began)
        }
        hear(AVAudioSession.silenceSecondaryAudioHintNotification) { sound, _ in
            if sound.talking || sound.otherMusic == sound.session.secondaryAudioShouldBeSilencedHint { return }
            sound.otherMusic.toggle()
            if !sound.silenced { sound.onSound(true, false) } // oyun, sesi açılınca müziği yeniden sorar
        }
        listen()
    }

    private func hear(_ name: Notification.Name, _ then: @escaping @MainActor (GameSound, Notification) -> Void) {
        NotificationCenter.default.addObserver(forName: name, object: session, queue: .main) { [weak self] note in
            MainActor.assumeIsolated { if let self { then(self, note) } }
        }
    }

    private func listen() {
        try? session.setCategory(.ambient)
        try? session.setAllowHapticsAndSystemSoundsDuringRecording(true) // konuşurken de titreşim sürsün
        try? session.setActive(true)
        if !talking { otherMusic = session.secondaryAudioShouldBeSilencedHint } // mikrofon açıkken WebKit'in kendi oturumu da "başkası" görünebilir
    }

    /// Uygulama öne geldi. Durum her seferinde yeniden bildirilir: sayfa bu arada yeniden açılmış olabilir.
    func start() {
        silenced = false
        listen()
        onSound(true, false)
    }

    /// Oyuncu sürüşe döndü: kesinti bittiği hâlde haber gelmediyse ses yeniden açılır.
    func wake() { if silenced { start() } }

    func mic(_ on: Bool) { talking = on }
}
