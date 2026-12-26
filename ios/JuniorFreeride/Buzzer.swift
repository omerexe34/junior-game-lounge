import CoreHaptics

/// Titreşim. Oyunun süreleri (src/ui/titresim.js) Android'in motoruna göredir; iPhone'un motoru kısa vuruşu tek bir net darbe, uzunu süren bir titreşim olarak çalar. iPad'de motor yoktur, çağrılar boşa düşer.
@MainActor final class Buzzer {
    private static let longest = 400, mostParts = 40, tap = 30

    private let engine: CHHapticEngine?
    private var player: (any CHHapticPatternPlayer)?

    init() {
        engine = CHHapticEngine.capabilitiesForHardware().supportsHaptics ? try? CHHapticEngine() : nil
        engine?.playsHapticsOnly = true // ses oturumuna dokunmaz
        engine?.resetHandler = { [weak self] in Task { @MainActor in self?.start() } }
    }

    func start() { try? engine?.start() }

    func stop() { engine?.stop() }

    /// parts: titre, dur, titre, ... (ms). Boş dizi süren deseni keser; yeni çağrı da bir öncekini. strength 1...255.
    func play(_ parts: [Int], strength: Int) {
        try? player?.stop(atTime: CHHapticTimeImmediate)
        player = nil
        guard let engine, let pattern = try? CHHapticPattern(events: Self.events(parts, strength), parameters: []), !parts.isEmpty else { return }
        do {
            try engine.start() // çalışıyorsa bir şey yapmaz; sistem durdurduysa yeniden başlatır
            player = try engine.makePlayer(with: pattern)
            try player?.start(atTime: CHHapticTimeImmediate)
        } catch { player = nil }
    }

    private static func events(_ parts: [Int], _ strength: Int) -> [CHHapticEvent] {
        var at = 0.0, events: [CHHapticEvent] = []
        let power = Float(min(max(strength, 1), 255)) / 255
        for (i, part) in parts.prefix(mostParts).enumerated() {
            let ms = min(max(part, 0), longest)
            if i % 2 == 0 && ms > 0 {
                let short = ms <= tap, level = short ? power * (0.35 + 0.65 * Float(ms) / Float(tap)) : power
                let feel = [CHHapticEventParameter(parameterID: .hapticIntensity, value: level), CHHapticEventParameter(parameterID: .hapticSharpness, value: short ? 0.6 : 0.3)]
                events.append(short ? CHHapticEvent(eventType: .hapticTransient, parameters: feel, relativeTime: at) : CHHapticEvent(eventType: .hapticContinuous, parameters: feel, relativeTime: at, duration: Double(ms) / 1000))
            }
            at += Double(ms) / 1000
        }
        return events
    }
}
