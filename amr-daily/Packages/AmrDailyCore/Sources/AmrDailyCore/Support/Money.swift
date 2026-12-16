import Foundation

/// Money in integer minor units (fils for AED). The original currency is always kept and never
/// converted without a recorded rate.
public struct Money: Codable, Hashable, Sendable, Comparable {
    public var minorUnits: Int64
    public var currency: String

    public init(minorUnits: Int64, currency: String = "AED") {
        self.minorUnits = minorUnits
        self.currency = currency.uppercased()
    }

    public init(major: Int, currency: String = "AED") {
        self.init(minorUnits: Int64(major) * Int64(Money.scale(for: currency)), currency: currency)
    }

    /// Parses "12", "12.5", "1,240.00" or Arabic-Indic digits. Uses Decimal, never Double.
    public init?(parsing text: String, currency: String = "AED") {
        let cleaned = TextNormalizer.westernDigits(text)
            .replacingOccurrences(of: ",", with: "")
            .trimmingCharacters(in: .whitespaces)
        guard !cleaned.isEmpty, let decimal = Decimal(string: cleaned, locale: Locale(identifier: "en_US_POSIX")) else { return nil }
        var scaled = decimal * Decimal(Money.scale(for: currency))
        var rounded = Decimal()
        NSDecimalRound(&rounded, &scaled, 0, .plain)
        self.init(minorUnits: NSDecimalNumber(decimal: rounded).int64Value, currency: currency)
    }

    public static func scale(for currency: String) -> Int {
        switch currency.uppercased() {
        case "JPY", "KRW": return 1
        case "KWD", "BHD", "OMR", "JOD": return 1000
        default: return 100
        }
    }

    public static func zero(_ currency: String = "AED") -> Money { Money(minorUnits: 0, currency: currency) }

    public var decimalValue: Decimal {
        Decimal(minorUnits) / Decimal(Money.scale(for: currency))
    }

    public var isZero: Bool { minorUnits == 0 }

    /// "AED 12" or "AED 12.50"
    public var formatted: String {
        let scale = Int64(Money.scale(for: currency))
        let sign = minorUnits < 0 ? "-" : ""
        let absMinor = abs(minorUnits)
        let major = absMinor / scale
        let minor = absMinor % scale
        let majorText = Money.groupThousands(major)
        if minor == 0 { return "\(currency) \(sign)\(majorText)" }
        let digits = String(scale).count - 1
        return "\(currency) \(sign)\(majorText).\(String(format: "%0\(digits)lld", minor))"
    }

    private static func groupThousands(_ value: Int64) -> String {
        let s = String(value)
        var out = ""
        for (i, ch) in s.reversed().enumerated() {
            if i > 0 && i % 3 == 0 { out.append(",") }
            out.append(ch)
        }
        return String(out.reversed())
    }

    public static func + (a: Money, b: Money) -> Money {
        precondition(a.currency == b.currency, "Cannot add different currencies without a rate")
        return Money(minorUnits: a.minorUnits + b.minorUnits, currency: a.currency)
    }

    public static func - (a: Money, b: Money) -> Money {
        precondition(a.currency == b.currency, "Cannot subtract different currencies without a rate")
        return Money(minorUnits: a.minorUnits - b.minorUnits, currency: a.currency)
    }

    public static func < (a: Money, b: Money) -> Bool { a.minorUnits < b.minorUnits }
}

public extension Array where Element == Money {
    /// Sums amounts per currency; foreign amounts are never folded into AED.
    func totalsByCurrency() -> [String: Money] {
        var totals: [String: Money] = [:]
        for m in self { totals[m.currency] = (totals[m.currency] ?? .zero(m.currency)) + m }
        return totals
    }
}
