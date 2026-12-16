import Foundation

/// Normalises English, Arabic and mixed text for matching and search. The original text is always
/// stored unchanged; only a normalised copy is indexed.
public enum TextNormalizer {
    /// Converts Arabic-Indic (٠-٩) and Extended Arabic-Indic (۰-۹) digits and separators to ASCII.
    public static func westernDigits(_ text: String) -> String {
        var out = String.UnicodeScalarView()
        for scalar in text.unicodeScalars {
            switch scalar.value {
            case 0x0660...0x0669: out.append(UnicodeScalar(scalar.value - 0x0660 + 0x30)!)
            case 0x06F0...0x06F9: out.append(UnicodeScalar(scalar.value - 0x06F0 + 0x30)!)
            case 0x066B: out.append(".")          // Arabic decimal separator
            case 0x066C: out.append(",")          // Arabic thousands separator
            case 0x060C: out.append(",")          // Arabic comma
            case 0x061F: out.append("?")          // Arabic question mark
            case 0x061B: out.append(";")          // Arabic semicolon
            default: out.append(scalar)
            }
        }
        return String(out)
    }

    /// Removes Arabic diacritics (tashkeel), the superscript alef and tatweel.
    public static func stripArabicMarks(_ text: String) -> String {
        var out = String.UnicodeScalarView()
        for scalar in text.unicodeScalars {
            switch scalar.value {
            case 0x064B...0x065F, 0x0670, 0x0640, 0x06D6...0x06ED: continue
            default: out.append(scalar)
            }
        }
        return String(out)
    }

    /// Folds Arabic letter variants used interchangeably in casual writing.
    public static func foldArabicLetters(_ text: String) -> String {
        var out = String.UnicodeScalarView()
        for scalar in text.unicodeScalars {
            switch scalar.value {
            case 0x0622, 0x0623, 0x0625, 0x0671: out.append(UnicodeScalar(0x0627)!) // آ أ إ ٱ -> ا
            case 0x0649: out.append(UnicodeScalar(0x064A)!)                         // ى -> ي
            case 0x0629: out.append(UnicodeScalar(0x0647)!)                         // ة -> ه
            case 0x0624: out.append(UnicodeScalar(0x0648)!)                         // ؤ -> و
            case 0x0626: out.append(UnicodeScalar(0x064A)!)                         // ئ -> ي
            default: out.append(scalar)
            }
        }
        return String(out)
    }

    /// Full normalisation used by search and matching.
    public static func normalize(_ text: String) -> String {
        let digits = westernDigits(text)
        let plain = foldArabicLetters(stripArabicMarks(digits))
        let folded = plain.folding(options: [.caseInsensitive, .diacriticInsensitive, .widthInsensitive], locale: Locale(identifier: "en_US_POSIX"))
        return folded.lowercased()
    }

    /// Splits normalised text into word tokens (letters or digits), keeping Arabic and Latin words.
    public static func tokens(_ text: String) -> [String] {
        let normalized = normalize(text)
        var tokens: [String] = []
        var current = ""
        for ch in normalized {
            if ch.isLetter || ch.isNumber {
                current.append(ch)
            } else if !current.isEmpty {
                tokens.append(current); current = ""
            }
        }
        if !current.isEmpty { tokens.append(current) }
        return tokens
    }

    static let stopWords: Set<String> = [
        "the", "a", "an", "and", "or", "to", "of", "in", "on", "for", "with", "at", "by", "is", "it", "this", "that",
        "be", "we", "i", "my", "me", "from", "as", "was", "are", "do", "our", "so", "if", "into", "about",
        "في", "من", "على", "الى", "عن", "و", "يا", "ده", "دي", "اللي", "انا", "احنا", "مع", "هو", "هي", "كده", "علي", "ان", "لل"
    ]

    /// Tokens without stop words or one-letter fragments, for similarity.
    public static func keywords(_ text: String) -> Set<String> {
        var result = Set<String>()
        for token in tokens(text) where token.count > 1 && !stopWords.contains(token) {
            result.insert(stem(token))
        }
        return result
    }

    /// Minimal stemming: strips the Arabic definite article and common English plural endings.
    public static func stem(_ token: String) -> String {
        var t = token
        for prefix in ["وال", "بال", "لل", "ال"] where t.hasPrefix(prefix) && t.count > prefix.count + 2 {
            t.removeFirst(prefix.count); break
        }
        if t.allSatisfy({ $0.isASCII }) {
            if t.hasSuffix("ies"), t.count > 4 { t = String(t.dropLast(3)) + "y" }
            else if t.hasSuffix("s"), !t.hasSuffix("ss"), t.count > 3 { t = String(t.dropLast()) }
        }
        return t
    }

    /// Stable fingerprint for duplicate detection (FNV-1a over normalised tokens).
    public static func fingerprint(_ text: String) -> String {
        let joined = tokens(text).joined(separator: " ")
        var hash: UInt64 = 0xcbf29ce484222325
        for byte in joined.utf8 {
            hash ^= UInt64(byte)
            hash = hash &* 0x100000001b3
        }
        return String(format: "%016llx", hash)
    }

    /// True when the string contains Arabic script.
    public static func containsArabic(_ text: String) -> Bool {
        text.unicodeScalars.contains { (0x0600...0x06FF).contains($0.value) || (0x0750...0x077F).contains($0.value) }
    }
}
