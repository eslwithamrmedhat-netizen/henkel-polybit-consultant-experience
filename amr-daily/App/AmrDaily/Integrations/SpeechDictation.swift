import Foundation
import AVFoundation
import Speech
import Observation
import AmrDailyCore

/// On-device dictation. If speech is unavailable or declined, typing always still works.
@MainActor
@Observable
final class SpeechDictation {
    enum State: Equatable { case idle, listening, unavailable(String) }
    var state: State = .idle
    var transcript = ""
    var useArabic = false

    private let engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?

    static func authorizationStatus() -> ConnectionStatus {
        switch SFSpeechRecognizer.authorizationStatus() {
        case .authorized: return .connected
        case .denied: return .denied
        case .restricted: return .restricted
        default: return .notConnected
        }
    }

    static func requestAuthorization() async -> ConnectionStatus {
        let status: SFSpeechRecognizerAuthorizationStatus = await withCheckedContinuation { c in
            SFSpeechRecognizer.requestAuthorization { c.resume(returning: $0) }
        }
        guard status == .authorized else { return status == .restricted ? .restricted : .denied }
        let mic = await AVAudioApplication.requestRecordPermission()
        return mic ? .connected : .denied
    }

    func start() async {
        guard state != .listening else { return }
        if Self.authorizationStatus() != .connected {
            let s = await Self.requestAuthorization()
            guard s == .connected else { state = .unavailable("Voice isn't allowed. Typing still works."); return }
        }
        let locale = Locale(identifier: useArabic ? "ar-AE" : "en-US")
        guard let recognizer = SFSpeechRecognizer(locale: locale), recognizer.isAvailable else {
            state = .unavailable("Voice isn't available right now. Typing still works."); return
        }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.record, mode: .measurement, options: .duckOthers)
            try session.setActive(true, options: .notifyOthersOnDeactivation)
            let req = SFSpeechAudioBufferRecognitionRequest()
            req.shouldReportPartialResults = true
            if recognizer.supportsOnDeviceRecognition { req.requiresOnDeviceRecognition = true }
            request = req
            let input = engine.inputNode
            input.removeTap(onBus: 0)
            input.installTap(onBus: 0, bufferSize: 1024, format: input.outputFormat(forBus: 0)) { buffer, _ in req.append(buffer) }
            engine.prepare()
            try engine.start()
            state = .listening
            let base = transcript.isEmpty ? "" : transcript + " "
            task = recognizer.recognitionTask(with: req) { [weak self] result, error in
                let text = result?.bestTranscription.formattedString
                let final = result?.isFinal ?? false
                Task { @MainActor in
                    guard let self else { return }
                    if let text { self.transcript = base + text }
                    if error != nil || final { self.stop() }
                }
            }
        } catch {
            state = .unavailable("Couldn't start the microphone. Typing still works.")
            stop()
        }
    }

    func stop() {
        if engine.isRunning { engine.stop(); engine.inputNode.removeTap(onBus: 0) }
        request?.endAudio()
        task?.cancel()
        request = nil; task = nil
        if state == .listening { state = .idle }
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}
