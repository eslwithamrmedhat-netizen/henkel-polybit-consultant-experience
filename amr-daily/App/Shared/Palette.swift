import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

/// Colour tokens from the design brief. Light and dark values resolve automatically.
enum Palette {
    static func dynamic(_ light: UInt32, _ dark: UInt32) -> Color {
        #if canImport(UIKit)
        Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
        #else
        Color(hex: light)
        #endif
    }
    static let canvas = dynamic(0xFCFCF9, 0x101A1B)
    static let surface = dynamic(0xFFFFFF, 0x172426)
    static let surfaceMuted = dynamic(0xF1F4F1, 0x1B2B2D)
    static let text = dynamic(0x142B2E, 0xF0F6F3)
    static let secondary = dynamic(0x576B6A, 0xAFC1BD)
    static let separator = dynamic(0xDDE5E1, 0x34494A)
    static let nowPanel = dynamic(0x0B413E, 0x123F3A)
    static let nowPanelRaised = dynamic(0x2A5A57, 0x1E5550)
    static let nowText = Color(hex: 0xF0F6F3)
    static let nowSecondary = dynamic(0xC6DDD6, 0xAFCBC4)
    static let primary = dynamic(0x006859, 0x9DE9C8)
    static let onPrimary = dynamic(0xFFFFFF, 0x0B2A27)
    static let mint = dynamic(0xB4F1D2, 0x9DE9C8)
    static let onMint = Color(hex: 0x0B413E)
    static let progressFill = dynamic(0xB4F1D2, 0x20594B)
    static let progressText = dynamic(0x0B413E, 0xCBF9E1)
    static let progressSoft = dynamic(0xE3F4EC, 0x1A3B36)
    static let creative = dynamic(0xFFEDCB, 0x493616)
    static let onCreative = dynamic(0x74490B, 0xFFE1A7)
    static let appointment = dynamic(0xE2EDFB, 0x1B3352)
    static let onAppointment = dynamic(0x1F4F86, 0xCFE3FF)
    static let learning = dynamic(0xEEE8FF, 0x2F2652)
    static let onLearning = dynamic(0x5A45A8, 0xE1D8FF)
    static let warning = dynamic(0xB3261E, 0xFFB4AB)
}

extension Color {
    init(hex: UInt32) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255, opacity: 1)
    }
}

#if canImport(UIKit)
extension UIColor {
    convenience init(hex: UInt32) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }
}
#endif
