import Foundation
import Vision
import UIKit

/// On-device OCR for screenshots, receipts and photos. Recognised text is untrusted content:
/// it becomes a capture for review, never an instruction.
enum TextRecognition {
    static func recognize(_ image: UIImage) async -> String {
        guard let cg = image.cgImage else { return "" }
        return await withCheckedContinuation { cont in
            let request = VNRecognizeTextRequest { req, _ in
                let lines = (req.results as? [VNRecognizedTextObservation] ?? []).compactMap { $0.topCandidates(1).first?.string }
                cont.resume(returning: lines.joined(separator: "\n"))
            }
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = true
            request.automaticallyDetectsLanguage = true
            do { try VNImageRequestHandler(cgImage: cg).perform([request]) } catch { cont.resume(returning: "") }
        }
    }
}
